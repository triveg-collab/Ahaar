import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  PRODUCT_ORIGIN_BY_ID,
  SEED_CATEGORIES,
  SEED_DELIVERY_AREAS,
  SEED_DELIVERY_SETTINGS,
  SEED_PRODUCTS,
  resolveFreshProductImage,
} from '../data/seedCatalog.ts';
import type {
  AddressType,
  AppNotification,
  Category,
  CartItem,
  CheckoutFormInput,
  CustomerAddress,
  CustomBasketItem,
  DeliveryArea,
  DeliveryLocation,
  DeliveryPartner,
  DeliverySettings,
  DeliveryStatus,
  GoogleSheetsConfig,
  NotificationCategory,
  Order,
  OrderAddressSnapshot,
  OrderItem,
  OrderStatus,
  PaymentStatus,
  Product,
  SavedCustomBasket,
  SheetsSyncStatus,
  SupportTicket,
  SupportTicketStatus,
  UserProfile,
  UserRole,
  WishlistItem,
} from '../types/ahar.ts';
import {
  db,
  FIREBASE_API_KEY,
  FIRESTORE_REST_BASE_URL,
  handleFirestoreError,
  isFirestoreOfflineError,
  OperationType,
} from './firebase.ts';
import {
  buildGoogleMapsUrl,
  checkAddressGpsConsistency,
  evaluateServiceLocation,
  formatAddressSummary,
  isDuplicateAddress,
  isValidCoordinates,
  orderStatusToDeliveryStatus,
  roundCoord,
  UNAVAILABLE_LOCATION_MESSAGE,
} from './location.ts';
import {
  computeDeliveryCharge,
  computeUnitPrice,
  formatDeliveryTiming,
  normalizeDeliverySlot,
  parseWeightGrams,
  resolveDeliverySlots,
} from './pricing.ts';
import {
  sanitizeOrderPayloadForFirestore,
  summarizeOrderFieldShapes,
  validateOrderPayloadForFirestoreRules,
} from './orderRulesCheck.ts';

type FirestoreRestValue =
  | { stringValue: string }
  | { integerValue: string }
  | { doubleValue: number }
  | { booleanValue: boolean }
  | { nullValue: null }
  | { timestampValue: string }
  | { arrayValue: { values?: FirestoreRestValue[] } }
  | { mapValue: { fields?: Record<string, FirestoreRestValue> } };

interface FirestoreRestDocument {
  name?: string;
  fields?: Record<string, FirestoreRestValue>;
}

function decodeFirestoreValue(value: FirestoreRestValue | undefined): unknown {
  if (!value) return undefined;
  if ('stringValue' in value) return value.stringValue;
  if ('integerValue' in value) return Number(value.integerValue);
  if ('doubleValue' in value) return value.doubleValue;
  if ('booleanValue' in value) return value.booleanValue;
  if ('nullValue' in value) return null;
  if ('timestampValue' in value) return value.timestampValue;
  if ('arrayValue' in value) {
    return (value.arrayValue.values || []).map((v) => decodeFirestoreValue(v));
  }
  if ('mapValue' in value) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value.mapValue.fields || {})) {
      out[k] = decodeFirestoreValue(v);
    }
    return out;
  }
  return undefined;
}

function decodeFirestoreDoc<T extends { id?: string }>(docData: FirestoreRestDocument): T {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(docData.fields || {})) {
    out[k] = decodeFirestoreValue(v);
  }
  const idFromName = docData.name ? docData.name.split('/').pop() : undefined;
  if (!out.id && idFromName) {
    out.id = idFromName;
  }
  return out as T;
}

function normalizeProductDoc(raw: Product): Product {
  return {
    ...raw,
    imageUrl: resolveFreshProductImage(raw.id, raw.imageUrl),
    originPlace:
      raw.originPlace ||
      PRODUCT_ORIGIN_BY_ID[raw.id] ||
      'Visakhapatnam Regional Farms',
  };
}

function buildStorefrontCatalogResult(
  categories: Category[],
  products: Product[],
  deliveryAreas: DeliveryArea[],
  settings: DeliverySettings | null,
): {
  categories: Category[];
  products: Product[];
  deliveryAreas: DeliveryArea[];
  settings: DeliverySettings;
  isSeededInDb: boolean;
} {
  const isSeededInDb = products.length > 0 && deliveryAreas.length > 0;

  const isLegacySeedSettings =
    !!settings &&
    (!settings.deliveryWindow || settings.deliveryWindow.trim() === '5:00 PM – 8:30 PM');

  const resolvedSettings: DeliverySettings = settings
    ? {
        ...settings,
        extraChargePerKg:
          isLegacySeedSettings && settings.extraChargePerKg === 15
            ? SEED_DELIVERY_SETTINGS.extraChargePerKg
            : settings.extraChargePerKg,
        deliveryWindow: isLegacySeedSettings
          ? SEED_DELIVERY_SETTINGS.deliveryWindow
          : settings.deliveryWindow,
      }
    : SEED_DELIVERY_SETTINGS;

  return {
    categories: categories.length > 0 ? categories : SEED_CATEGORIES,
    products: products.length > 0 ? products : SEED_PRODUCTS,
    deliveryAreas: deliveryAreas.length > 0 ? deliveryAreas : SEED_DELIVERY_AREAS,
    settings: resolvedSettings,
    isSeededInDb,
  };
}

async function fetchCollectionViaRest<T extends { id?: string }>(
  collectionName: string,
  pageSize: number,
): Promise<T[]> {
  const url = `${FIRESTORE_REST_BASE_URL}/${collectionName}?pageSize=${pageSize}&key=${encodeURIComponent(FIREBASE_API_KEY)}`;
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Firestore REST ${collectionName} failed: ${res.status}`);
  }
  const json = (await res.json()) as { documents?: FirestoreRestDocument[] };
  return (json.documents || []).map((d) => decodeFirestoreDoc<T>(d));
}

async function fetchSettingsViaRest(): Promise<DeliverySettings | null> {
  const url = `${FIRESTORE_REST_BASE_URL}/settings/delivery?key=${encodeURIComponent(FIREBASE_API_KEY)}`;
  const res = await fetch(url);
  if (res.status === 404) return null;
  if (!res.ok) {
    throw new Error(`Firestore REST settings/delivery failed: ${res.status}`);
  }
  const json = (await res.json()) as FirestoreRestDocument;
  return decodeFirestoreDoc<DeliverySettings & { id?: string }>(json);
}

async function loadStorefrontCatalogViaRest(): Promise<{
  categories: Category[];
  products: Product[];
  deliveryAreas: DeliveryArea[];
  settings: DeliverySettings;
  isSeededInDb: boolean;
}> {
  const [catRes, prodRes, areaRes, setRes] = await Promise.allSettled([
    fetchCollectionViaRest<Category>('categories', 50),
    fetchCollectionViaRest<Product>('products', 100),
    fetchCollectionViaRest<DeliveryArea>('deliveryAreas', 50),
    fetchSettingsViaRest(),
  ]);

  const categories =
    catRes.status === 'fulfilled'
      ? [...catRes.value].sort((a, b) => (Number(a.sortOrder) || 0) - (Number(b.sortOrder) || 0))
      : [];
  const products =
    prodRes.status === 'fulfilled'
      ? prodRes.value.map((p) => normalizeProductDoc(p))
      : [];
  const deliveryAreas = areaRes.status === 'fulfilled' ? areaRes.value : [];
  const settings = setRes.status === 'fulfilled' ? setRes.value : null;

  return buildStorefrontCatalogResult(categories, products, deliveryAreas, settings);
}

export async function loadStorefrontCatalog(): Promise<{
  categories: Category[];
  products: Product[];
  deliveryAreas: DeliveryArea[];
  settings: DeliverySettings;
  isSeededInDb: boolean;
}> {
  const [catRes, prodRes, areaRes, setRes] = await Promise.allSettled([
    getDocs(query(collection(db, 'categories'), orderBy('sortOrder', 'asc'), limit(50))),
    getDocs(query(collection(db, 'products'), limit(100))),
    getDocs(query(collection(db, 'deliveryAreas'), limit(50))),
    getDoc(doc(db, 'settings', 'delivery')),
  ]);

  const checks: Array<{
    result: PromiseSettledResult<unknown>;
    op: OperationType;
    path: string;
  }> = [
    { result: catRes, op: OperationType.LIST, path: 'categories' },
    { result: prodRes, op: OperationType.LIST, path: 'products' },
    { result: areaRes, op: OperationType.LIST, path: 'deliveryAreas' },
    { result: setRes, op: OperationType.GET, path: 'settings/delivery' },
  ];

  let sawOffline = false;
  for (const check of checks) {
    if (check.result.status === 'rejected') {
      if (isFirestoreOfflineError(check.result.reason)) {
        sawOffline = true;
      } else {
        handleFirestoreError(check.result.reason, check.op, check.path);
      }
    }
  }

  const categories: Category[] =
    catRes.status === 'fulfilled'
      ? catRes.value.docs.map((d) => ({ ...(d.data() as Category), id: d.id }))
      : [];
  const products: Product[] =
    prodRes.status === 'fulfilled'
      ? prodRes.value.docs.map((d) => normalizeProductDoc({ ...(d.data() as Product), id: d.id }))
      : [];
  const deliveryAreas: DeliveryArea[] =
    areaRes.status === 'fulfilled'
      ? areaRes.value.docs.map((d) => ({ ...(d.data() as DeliveryArea), id: d.id }))
      : [];
  const settings: DeliverySettings | null =
    setRes.status === 'fulfilled' && setRes.value.exists()
      ? (setRes.value.data() as DeliverySettings)
      : null;

  if (sawOffline || (products.length === 0 && !settings)) {
    try {
      return await loadStorefrontCatalogViaRest();
    } catch {
      // Fall back to whatever partial cached results exist or seeded defaults
    }
  }

  return buildStorefrontCatalogResult(categories, products, deliveryAreas, settings);
}

export async function seedFirestoreCatalogIfEmpty(): Promise<boolean> {
  try {
    const existingProducts = await getDocs(query(collection(db, 'products'), limit(1)));
    const existingAreas = await getDocs(query(collection(db, 'deliveryAreas'), limit(1)));
    if (!existingProducts.empty && !existingAreas.empty) {
      return false;
    }

    const catBatch = writeBatch(db);
    for (const cat of SEED_CATEGORIES) {
      catBatch.set(doc(db, 'categories', cat.id), {
        id: cat.id,
        name: cat.name,
        slug: cat.slug,
        description: cat.description || '',
        sortOrder: cat.sortOrder,
        isActive: cat.isActive,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await catBatch.commit();

    const batch = writeBatch(db);
    for (const prod of SEED_PRODUCTS) {
      batch.set(doc(db, 'products', prod.id), {
        id: prod.id,
        name: prod.name,
        teluguName: prod.teluguName || '',
        categoryId: prod.categoryId,
        categoryName: prod.categoryName,
        pricePerKg: prod.pricePerKg,
        stockKg: prod.stockKg,
        isAvailable: prod.isAvailable,
        isPopular: prod.isPopular,
        imageUrl: prod.imageUrl,
        quantityOptions: prod.quantityOptions,
        allowCustomQuantity: prod.allowCustomQuantity,
        unitLabel: prod.unitLabel,
        description: prod.description || '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    for (const area of SEED_DELIVERY_AREAS) {
      batch.set(doc(db, 'deliveryAreas', area.id), {
        id: area.id,
        name: area.name,
        city: area.city,
        pincode: area.pincode || '',
        deliverySlot: area.deliverySlot,
        isActive: area.isActive,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    batch.set(doc(db, 'settings', 'delivery'), {
      ...SEED_DELIVERY_SETTINGS,
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'products');
  }
}

export async function saveProductDoc(
  product: Omit<Product, 'createdAt' | 'updatedAt'>,
  isNew: boolean,
): Promise<void> {
  const path = `products/${product.id}`;
  const cleanOptions = (Array.isArray(product.quantityOptions) ? product.quantityOptions : [])
    .map((o) => String(o || '').trim().slice(0, 40))
    .filter(Boolean)
    .slice(0, 10);
  const safePayload = {
    name: String(product.name || '').trim().slice(0, 100),
    teluguName: String(product.teluguName || '').trim().slice(0, 100),
    categoryId: String(product.categoryId || '').trim().slice(0, 128),
    categoryName: String(product.categoryName || '').trim().slice(0, 80),
    pricePerKg: Math.min(100000, Math.max(0.5, Number(product.pricePerKg) || 1)),
    stockKg: Math.min(100000, Math.max(0, Number(product.stockKg) || 0)),
    isAvailable: Boolean(product.isAvailable),
    isPopular: Boolean(product.isPopular),
    imageUrl: String(product.imageUrl || '').trim(),
    quantityOptions: cleanOptions.length > 0 ? cleanOptions : ['500 g', '1 kg'],
    allowCustomQuantity: Boolean(product.allowCustomQuantity),
    unitLabel: String(product.unitLabel || 'kg').trim().slice(0, 32) || 'kg',
    description: String(product.description || '').trim().slice(0, 400),
  };

  if (safePayload.imageUrl.length > 350000) {
    throw new Error('Image is too large for database storage. Choose a smaller photo or studio image.');
  }

  try {
    const ref = doc(db, 'products', product.id);
    if (isNew) {
      await setDoc(ref, {
        id: product.id,
        ...safePayload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        ...safePayload,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    if (msg.includes('No document to update') || msg.includes('not-found')) {
      throw new Error(
        'This item is not yet synced in Firestore. Click "Sync Seed Data to Database" at the top, then try saving again.',
      );
    }
    if (msg.toLowerCase().includes('permission') || msg.toLowerCase().includes('insufficient')) {
      throw new Error(
        'Permission denied by Firestore rules. Verify your admin sign-in and ensure the selected category exists in the database.',
      );
    }
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function deleteProductDoc(productId: string): Promise<void> {
  const path = `products/${productId}`;
  try {
    await deleteDoc(doc(db, 'products', productId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveCategoryDoc(
  category: Omit<Category, 'createdAt' | 'updatedAt'>,
  isNew: boolean,
): Promise<void> {
  const path = `categories/${category.id}`;
  const safePayload = {
    name: String(category.name || '').trim().slice(0, 80),
    slug: String(category.slug || '')
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 80) || 'category',
    description: String(category.description || '').trim().slice(0, 240),
    sortOrder: Math.min(1000, Math.max(0, Number(category.sortOrder) || 0)),
    isActive: Boolean(category.isActive),
  };
  try {
    const ref = doc(db, 'categories', category.id);
    if (isNew) {
      await setDoc(ref, {
        id: category.id,
        ...safePayload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        ...safePayload,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function deleteCategoryDoc(categoryId: string): Promise<void> {
  const path = `categories/${categoryId}`;
  try {
    await deleteDoc(doc(db, 'categories', categoryId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveDeliveryAreaDoc(
  area: Omit<DeliveryArea, 'createdAt' | 'updatedAt'>,
  isNew: boolean,
): Promise<void> {
  const path = `deliveryAreas/${area.id}`;
  const cleanAliases = (Array.isArray(area.aliases) ? area.aliases : [])
    .map((a) => String(a || '').trim().slice(0, 100))
    .filter(Boolean)
    .slice(0, 10);
  const safePayload = {
    name: String(area.name || '').trim().slice(0, 100),
    city: String(area.city || 'Visakhapatnam').trim().slice(0, 80) || 'Visakhapatnam',
    pincode: String(area.pincode || '').trim().slice(0, 12),
    aliases: cleanAliases,
    deliverySlot: String(area.deliverySlot || 'Tomorrow Evening').trim().slice(0, 60) || 'Tomorrow Evening',
    isActive: Boolean(area.isActive),
  };
  try {
    const ref = doc(db, 'deliveryAreas', area.id);
    if (isNew) {
      await setDoc(ref, {
        id: area.id,
        ...safePayload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        ...safePayload,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function deleteDeliveryAreaDoc(areaId: string): Promise<void> {
  const path = `deliveryAreas/${areaId}`;
  try {
    await deleteDoc(doc(db, 'deliveryAreas', areaId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveDeliverySettingsDoc(
  settings: Omit<DeliverySettings, 'updatedAt'>,
): Promise<void> {
  const path = 'settings/delivery';
  try {
    await setDoc(doc(db, 'settings', 'delivery'), {
      baseCharge: Math.round(Math.min(5000, Math.max(0, Number(settings.baseCharge) || 0)) * 100) / 100,
      baseWeightLimitKg: Math.min(100, Math.max(0.5, Number(settings.baseWeightLimitKg) || 5)),
      extraChargePerKg: Math.round(Math.min(1000, Math.max(0, Number(settings.extraChargePerKg) || 0)) * 100) / 100,
      deliveryTimingLabel: String(settings.deliveryTimingLabel || 'Tomorrow Evening').trim().slice(0, 80),
      deliveryWindow: String(settings.deliveryWindow || '5:00 PM – 10:00 PM').trim().slice(0, 80),
      deliverySlots: resolveDeliverySlots(settings),
      supportPhone: String(settings.supportPhone || '').trim().slice(0, 30),
      supportWhatsApp: String(settings.supportWhatsApp || '').trim().slice(0, 30),
      supportEmail: String(settings.supportEmail || '').trim().slice(0, 120),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function getOrderTimestampMs(order: Order): number {
  const raw = order.createdAt as
    | { toMillis?: () => number; seconds?: number }
    | string
    | number
    | undefined;
  if (!raw) return 0;
  if (typeof raw === 'number') return raw;
  if (typeof raw === 'string') {
    const parsed = Date.parse(raw);
    return Number.isNaN(parsed) ? 0 : parsed;
  }
  if (typeof raw.toMillis === 'function') {
    return raw.toMillis();
  }
  if (typeof raw.seconds === 'number') {
    return raw.seconds * 1000;
  }
  return 0;
}

function sortOrdersNewestFirst(rows: Order[]): Order[] {
  return [...rows].sort((a, b) => {
    const ta = getOrderTimestampMs(a);
    const tb = getOrderTimestampMs(b);
    if (ta !== tb) return tb - ta;
    return b.orderNumber.localeCompare(a.orderNumber);
  });
}

export async function fetchCustomerOrders(uid: string): Promise<Order[]> {
  const path = 'orders';
  try {
    const q = query(
      collection(db, path),
      where('userId', '==', uid),
      limit(50),
    );
    const snap = await getDocs(q);
    return sortOrdersNewestFirst(
      snap.docs.map((d) => ({ ...(d.data() as Order), id: d.id })),
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export function subscribeCustomerOrders(
  uid: string,
  onOrders: (orders: Order[]) => void,
  onError: (err: unknown) => void,
): () => void {
  const q = query(
    collection(db, 'orders'),
    where('userId', '==', uid),
    limit(50),
  );
  return onSnapshot(
    q,
    (snap) => {
      const rows = sortOrdersNewestFirst(
        snap.docs.map((d) => ({ ...(d.data() as Order), id: d.id })),
      );
      onOrders(rows);
    },
    (err) => {
      console.error('Real-time orders listener error:', err);
      onError(err);
    },
  );
}

export async function fetchAllOrdersAdmin(): Promise<Order[]> {
  const path = 'orders';
  try {
    const q = query(collection(db, path), limit(100));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ ...(d.data() as Order), id: d.id }))
      .sort((a, b) => (b.orderNumber > a.orderNumber ? 1 : -1));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchOrderLineItems(orderId: string): Promise<OrderItem[]> {
  const path = `orders/${orderId}/items`;
  try {
    const snap = await getDocs(query(collection(db, 'orders', orderId, 'items'), limit(50)));
    return snap.docs.map((d) => ({ ...(d.data() as OrderItem), id: d.id }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function updateOrderStatusAdmin(
  orderId: string,
  updates: {
    orderStatus?: OrderStatus;
    deliveryStatus?: DeliveryStatus;
    paymentStatus?: PaymentStatus;
    n8nStatus?: 'sent' | 'not_configured' | 'failed';
  },
): Promise<void> {
  const path = `orders/${orderId}`;
  try {
    await updateDoc(doc(db, 'orders', orderId), {
      ...updates,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateOrderSheetsSyncAdmin(
  orderId: string,
  fields: {
    sheetsSyncStatus: SheetsSyncStatus;
    sheetsSyncedAt: string;
    sheetsSyncError: string;
    sheetsSyncAttempts: number;
    sheetsRowNumber: number | null;
  },
): Promise<void> {
  const path = `orders/${orderId}`;
  try {
    await updateDoc(doc(db, 'orders', orderId), {
      sheetsSyncStatus: fields.sheetsSyncStatus,
      sheetsSyncedAt: fields.sheetsSyncedAt.slice(0, 40),
      sheetsSyncError: fields.sheetsSyncError.slice(0, 240),
      sheetsSyncAttempts: Math.min(1000, Math.max(0, Math.round(fields.sheetsSyncAttempts))),
      sheetsRowNumber: fields.sheetsRowNumber,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchAdminGoogleSheetsConfig(): Promise<GoogleSheetsConfig | null> {
  const path = 'adminConfig/googleSheets';
  try {
    const snap = await getDoc(doc(db, 'adminConfig', 'googleSheets'));
    return snap.exists() ? (snap.data() as GoogleSheetsConfig) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveAdminGoogleSheetsConfig(
  config: Omit<GoogleSheetsConfig, 'updatedAt'>,
): Promise<void> {
  const path = 'adminConfig/googleSheets';
  try {
    await setDoc(doc(db, 'adminConfig', 'googleSheets'), {
      spreadsheetId: String(config.spreadsheetId || '').trim().slice(0, 120),
      spreadsheetUrl: String(config.spreadsheetUrl || '').trim().slice(0, 300),
      tabName: String(config.tabName || 'Orders').trim().slice(0, 64) || 'Orders',
      title: String(config.title || 'AHAAR Orders').trim().slice(0, 120),
      connectedByEmail: String(config.connectedByEmail || '').trim().slice(0, 160),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteAdminGoogleSheetsConfig(): Promise<void> {
  const path = 'adminConfig/googleSheets';
  try {
    await deleteDoc(doc(db, 'adminConfig', 'googleSheets'));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchUserProfile(uid: string): Promise<UserProfile | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    return snap.exists() ? (snap.data() as UserProfile) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveUserProfile(
  uid: string,
  data: Partial<UserProfile> & { email: string },
  existsAlready: boolean,
): Promise<void> {
  const path = `users/${uid}`;
  try {
    const ref = doc(db, 'users', uid);
    if (existsAlready) {
      await updateDoc(ref, {
        displayName: data.displayName || '',
        email: data.email,
        mobileNumber: data.mobileNumber || '',
        deliveryArea: data.deliveryArea || '',
        fullAddress: data.fullAddress || '',
        flatNumber: data.flatNumber || '',
        landmark: data.landmark || '',
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        uid,
        displayName: data.displayName || '',
        email: data.email,
        mobileNumber: data.mobileNumber || '',
        deliveryArea: data.deliveryArea || '',
        fullAddress: data.fullAddress || '',
        flatNumber: data.flatNumber || '',
        landmark: data.landmark || '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function checkIsUserAdmin(): Promise<{
  isAdmin: boolean;
  otpVerified: boolean;
}> {
  return { isAdmin: false, otpVerified: false };
}

// ============================================================
// CUSTOMER ADDRESSES (users/{uid}/addresses/{addressId})
// ============================================================

export async function fetchUserAddresses(uid: string): Promise<CustomerAddress[]> {
  const path = `users/${uid}/addresses`;
  try {
    const snap = await getDocs(query(collection(db, 'users', uid, 'addresses'), limit(30)));
    const rows = snap.docs.map((d) => ({ ...(d.data() as CustomerAddress), id: d.id }));
    return rows.sort((a, b) => Number(Boolean(b.isDefault)) - Number(Boolean(a.isDefault)));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveUserAddress(
  uid: string,
  input: Omit<CustomerAddress, 'createdAt' | 'updatedAt' | 'userId'>,
  isNew: boolean,
  existingList: CustomerAddress[],
): Promise<CustomerAddress> {
  const receiverName = String(input.receiverName || '').trim().slice(0, 120);
  const receiverMobile = String(input.receiverMobile || '')
    .replace(/[^0-9+\-\s]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 15);
  const digits = receiverMobile.replace(/\D/g, '');
  const alternateMobile = String(input.alternateMobile || '')
    .replace(/[^0-9+\-\s]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 15);
  const altDigits = alternateMobile.replace(/\D/g, '');
  const houseFlatNumber = String(input.houseFlatNumber || '').trim().slice(0, 80);
  const buildingName = String(input.buildingName || '').trim().slice(0, 120);
  const streetRoad = String(input.streetRoad || '').trim().slice(0, 220);
  const area = String(input.area || '').trim().slice(0, 100);
  const city = String(input.city || 'Visakhapatnam').trim().slice(0, 80);
  const state = String(input.state || 'Andhra Pradesh').trim().slice(0, 80);
  const pincode = String(input.pincode || '').replace(/\D/g, '').slice(0, 6);
  const landmark = String(input.landmark || '').trim().slice(0, 120);
  const deliveryInstructions = String(input.deliveryInstructions || '').trim().slice(0, 300);
  const addressType: AddressType =
    input.addressType === 'office' || input.addressType === 'other' ? input.addressType : 'home';

  if (receiverName.length < 2) throw new Error('Please enter receiver name (at least 2 characters).');
  if (digits.length < 10 || digits.length > 13 || !/^[0-9+\-\s]{10,15}$/.test(receiverMobile)) {
    throw new Error('Please enter a valid 10-digit receiver mobile number.');
  }
  if (
    alternateMobile &&
    (altDigits.length < 10 || altDigits.length > 13 || !/^[0-9+\-\s]{10,15}$/.test(alternateMobile))
  ) {
    throw new Error('Please enter a valid 10-digit alternative mobile number, or leave it blank.');
  }
  if (!houseFlatNumber) throw new Error('Please enter House / Flat number.');
  if (streetRoad.length < 3) throw new Error('Please enter Street / Road name.');
  if (area.length < 2) throw new Error('Please enter Area / Locality.');
  if (city.length < 2) throw new Error('Please enter City / Town.');
  if (state.length < 2) throw new Error('Please enter State.');
  if (pincode && !/^[0-9]{6}$/.test(pincode)) {
    throw new Error('Please enter a valid 6-digit pincode, or leave it blank.');
  }

  if (
    isDuplicateAddress(
      { receiverMobile, houseFlatNumber, area, pincode },
      existingList,
      isNew ? undefined : input.id,
    )
  ) {
    throw new Error('This address already exists in your saved addresses.');
  }

  const hasValidCoords = isValidCoordinates(input.latitude, input.longitude);
  const latitude = hasValidCoords ? roundCoord(input.latitude as number) : null;
  const longitude = hasValidCoords ? roundCoord(input.longitude as number) : null;
  const googleMapsUrl = hasValidCoords ? buildGoogleMapsUrl(latitude, longitude) : '';
  const consistency = checkAddressGpsConsistency({ area, city, latitude, longitude });
  const formattedAddress = String(
    input.formattedAddress ||
      formatAddressSummary({
        houseFlatNumber,
        buildingName,
        streetRoad,
        landmark,
        area,
        city,
        state,
        pincode,
      }),
  )
    .trim()
    .slice(0, 580);

  const shouldBeDefault =
    Boolean(input.isDefault) || (isNew && existingList.length === 0);

  const addressId = isNew
    ? `addr_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`
    : input.id;

  const payload = {
    id: addressId,
    userId: uid,
    receiverName,
    receiverMobile,
    alternateMobile,
    houseFlatNumber,
    buildingName,
    streetRoad,
    area,
    city,
    state,
    pincode,
    landmark,
    deliveryInstructions,
    formattedAddress,
    latitude,
    longitude,
    googleMapsUrl,
    addressType,
    isDefault: shouldBeDefault,
    locationConfirmed: hasValidCoords && Boolean(input.locationConfirmed),
    locationMismatchWarning: consistency.mismatch,
  };

  const path = `users/${uid}/addresses/${addressId}`;
  try {
    const ref = doc(db, 'users', uid, 'addresses', addressId);
    if (isNew) {
      await setDoc(ref, {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        receiverName: payload.receiverName,
        receiverMobile: payload.receiverMobile,
        alternateMobile: payload.alternateMobile,
        houseFlatNumber: payload.houseFlatNumber,
        buildingName: payload.buildingName,
        streetRoad: payload.streetRoad,
        area: payload.area,
        city: payload.city,
        state: payload.state,
        pincode: payload.pincode,
        landmark: payload.landmark,
        deliveryInstructions: payload.deliveryInstructions,
        formattedAddress: payload.formattedAddress,
        latitude: payload.latitude,
        longitude: payload.longitude,
        googleMapsUrl: payload.googleMapsUrl,
        addressType: payload.addressType,
        isDefault: payload.isDefault,
        locationConfirmed: payload.locationConfirmed,
        locationMismatchWarning: payload.locationMismatchWarning,
        updatedAt: serverTimestamp(),
      });
    }

    // Clear previous defaults independently so a legacy doc never aborts saving the new address
    if (shouldBeDefault) {
      await Promise.allSettled(
        existingList
          .filter((item) => item.id !== addressId && item.isDefault)
          .map((item) =>
            updateDoc(doc(db, 'users', uid, 'addresses', item.id), {
              isDefault: false,
              updatedAt: serverTimestamp(),
            }),
          ),
      );
    }
    return payload;
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function setDefaultUserAddress(
  uid: string,
  addressId: string,
  existingList: CustomerAddress[],
): Promise<void> {
  const path = `users/${uid}/addresses/${addressId}`;
  try {
    const batch = writeBatch(db);
    for (const item of existingList) {
      const nextDefault = item.id === addressId;
      if (item.isDefault !== nextDefault) {
        batch.update(doc(db, 'users', uid, 'addresses', item.id), {
          isDefault: nextDefault,
          updatedAt: serverTimestamp(),
        });
      }
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteUserAddress(
  uid: string,
  addressId: string,
  existingList: CustomerAddress[],
): Promise<void> {
  const path = `users/${uid}/addresses/${addressId}`;
  try {
    const deletingDefault = existingList.find((a) => a.id === addressId)?.isDefault;
    const remaining = existingList.filter((a) => a.id !== addressId);
    const batch = writeBatch(db);
    batch.delete(doc(db, 'users', uid, 'addresses', addressId));
    if (deletingDefault && remaining.length > 0) {
      batch.update(doc(db, 'users', uid, 'addresses', remaining[0].id), {
        isDefault: true,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ============================================================
// SAVED CUSTOM BASKETS (users/{uid}/baskets/{basketId})
// ============================================================

export async function fetchUserBaskets(uid: string): Promise<SavedCustomBasket[]> {
  const path = `users/${uid}/baskets`;
  try {
    const snap = await getDocs(query(collection(db, 'users', uid, 'baskets'), limit(25)));
    return snap.docs.map((d) => ({ ...(d.data() as SavedCustomBasket), id: d.id }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveUserBasket(
  uid: string,
  name: string,
  items: CustomBasketItem[],
  basketId?: string,
): Promise<SavedCustomBasket> {
  const cleanName = String(name || '').trim().slice(0, 80);
  if (cleanName.length < 2) {
    throw new Error('Give your custom basket a short name (at least 2 characters).');
  }
  const cleanItems = items
    .slice(0, 40)
    .map((it) => ({
      productId: String(it.productId || '').trim().slice(0, 64),
      productName: String(it.productName || '').trim().slice(0, 100),
      teluguName: String(it.teluguName || '').trim().slice(0, 100),
      unit: it.unit,
      amount: Number(it.amount) || 1,
      weightGrams: Math.max(100, Math.min(20000, Math.round(Number(it.weightGrams) || 250))),
      quantityLabel: String(it.quantityLabel || '').trim().slice(0, 40),
    }))
    .filter((it) => it.productId && it.productName);

  if (cleanItems.length === 0) {
    throw new Error('Add at least one vegetable to save your basket.');
  }

  const totalGrams = cleanItems.reduce((sum, it) => sum + it.weightGrams, 0);
  const totalWeightKg = Number(Math.max(0.1, totalGrams / 1000).toFixed(2));
  const id = basketId || `bsk_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const path = `users/${uid}/baskets/${id}`;
  const isNew = !basketId;

  const payload = {
    id,
    userId: uid,
    name: cleanName,
    items: cleanItems,
    itemCount: cleanItems.length,
    totalWeightKg,
  };

  try {
    const ref = doc(db, 'users', uid, 'baskets', id);
    if (isNew) {
      await setDoc(ref, {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        name: payload.name,
        items: payload.items,
        itemCount: payload.itemCount,
        totalWeightKg: payload.totalWeightKg,
        updatedAt: serverTimestamp(),
      });
    }
    return payload;
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function deleteUserBasket(uid: string, basketId: string): Promise<void> {
  const path = `users/${uid}/baskets/${basketId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'baskets', basketId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

function generateClientOrderNumber(): string {
  const now = new Date();
  const yymmdd = `${String(now.getFullYear()).slice(-2)}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`;
  const rand = Math.floor(0x1000 + Math.random() * 0xefff)
    .toString(16)
    .toUpperCase()
    .slice(0, 4);
  return `AHR-${yymmdd}-${rand}`;
}

/**
 * Direct Firestore order commit used strictly as a resilient fallback if /api/orders/place
 * fails with a serverless error (e.g., Vercel cold-start/crash).
 * Re-validates prices, stock, pack sizes, and approved Visakhapatnam delivery area
 * against fresh Firestore docs and writes strictly within firestore.rules constraints.
 */
export async function placeVerifiedDirectOrder(params: {
  uid: string;
  userEmail: string;
  items: CartItem[];
  customer: CheckoutFormInput;
}): Promise<Order> {
  const { uid, userEmail, items, customer } = params;

  if (!items || items.length === 0) {
    throw new Error('Your cart is empty.');
  }
  if (items.length > 50) {
    throw new Error('Too many line items in a single order.');
  }

  const customerName = String(customer.customerName || '').trim().slice(0, 120);
  const rawMobile = String(customer.mobileNumber || '').trim();
  const sanitizedMobile = rawMobile
    .replace(/[^0-9+\-\s]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  const digitsOnly = sanitizedMobile.replace(/\D/g, '');
  if (customerName.length < 2) {
    throw new Error('Please enter a valid customer name.');
  }
  if (
    digitsOnly.length < 10 ||
    digitsOnly.length > 13 ||
    !/^[0-9+\-\s]{10,15}$/.test(sanitizedMobile)
  ) {
    throw new Error('Please enter a valid 10-digit mobile number.');
  }
  const fullAddress = String(customer.fullAddress || '').trim().slice(0, 300);
  const flatNumber = String(customer.flatNumber || '').trim().slice(0, 80);
  const landmark = String(customer.landmark || '').trim().slice(0, 120);
  const buildingName = String(customer.buildingName || '').trim().slice(0, 120);
  const deliveryInstructions = String(customer.deliveryInstructions || '').trim().slice(0, 300);
  if (fullAddress.length < 5 || !flatNumber) {
    throw new Error('Please complete your house/flat number and street/road address.');
  }

  const catalog = await loadStorefrontCatalog();
  const serviceEval = evaluateServiceLocation({
    inputArea: customer.deliveryArea,
    inputPincode: customer.pincode,
    latitude: customer.latitude,
    longitude: customer.longitude,
    areas: catalog.deliveryAreas,
  });
  const approvedArea = serviceEval.status === 'exact' ? serviceEval.matchedArea : undefined;
  if (!approvedArea) {
    throw new Error(UNAVAILABLE_LOCATION_MESSAGE);
  }

  const productMap = new Map(catalog.products.map((p) => [p.id, p]));
  let subtotal = 0;
  let totalGrams = 0;
  const verifiedItems: OrderItem[] = [];

  for (let idx = 0; idx < items.length; idx++) {
    const line = items[idx];
    const product = productMap.get(line.productId);
    if (!product) {
      throw new Error(`Product "${line.productName}" was not found.`);
    }
    if (!product.isAvailable || product.stockKg <= 0) {
      throw new Error(`${product.name} is currently unavailable. Please remove it from your cart.`);
    }
    const units = Number(line.units || 0);
    if (!Number.isInteger(units) || units < 1 || units > 50) {
      throw new Error(`Invalid quantity for ${product.name}.`);
    }

    const weightGrams = parseWeightGrams(line.quantityLabel, line.weightGrams);
    if (!Number.isFinite(weightGrams) || weightGrams < 50 || weightGrams > 20000) {
      throw new Error(`Invalid weight selected for ${product.name}. Please choose between 50 g and 20 kg.`);
    }
    const lineWeightKg = (weightGrams * units) / 1000;
    if (lineWeightKg > product.stockKg) {
      throw new Error(`Only ${product.stockKg} kg of ${product.name} is available right now.`);
    }

    const unitPrice = computeUnitPrice(product.pricePerKg, weightGrams);
    const lineTotal = unitPrice * units;
    subtotal += lineTotal;
    totalGrams += weightGrams * units;

    const itemRand = Math.random().toString(36).slice(2, 8);
    verifiedItems.push({
      id: `item_${idx + 1}_${itemRand}`,
      productId: product.id,
      productName: product.name,
      teluguName: product.teluguName || '',
      quantityLabel:
        line.quantityLabel.toLowerCase() === 'custom'
          ? `${weightGrams} g`
          : line.quantityLabel.slice(0, 40),
      weightGrams,
      units,
      unitPrice,
      lineTotal,
    });
  }

  const totalWeightKg = Number((totalGrams / 1000).toFixed(2));
  const deliveryCharge = computeDeliveryCharge(totalWeightKg, catalog.settings);
  const finalTotal = Math.round((subtotal + deliveryCharge) * 100) / 100;
  const orderRand = Math.random().toString(36).slice(2, 10);
  const orderId = `ord_${Date.now()}_${orderRand}`;
  const orderNumber = generateClientOrderNumber();
  const preferredDeliverySlot = normalizeDeliverySlot(
    customer.preferredDeliverySlot,
    catalog.settings,
  );
  const deliveryTiming = formatDeliveryTiming(
    catalog.settings.deliveryTimingLabel,
    preferredDeliverySlot,
  );
  const itemsSummary = verifiedItems
    .map((i) => `${i.productName} (${i.quantityLabel} x${i.units})`)
    .join(', ')
    .slice(0, 490);

  const receiverName = String(customer.receiverName || customerName).trim().slice(0, 120);
  const rawReceiverMobile = String(customer.receiverMobile || sanitizedMobile)
    .replace(/[^0-9+\-\s]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 15);
  const receiverDigits = rawReceiverMobile.replace(/\D/g, '');
  if (
    rawReceiverMobile &&
    (receiverDigits.length < 10 ||
      receiverDigits.length > 13 ||
      !/^[0-9+\-\s]{10,15}$/.test(rawReceiverMobile))
  ) {
    throw new Error('Please enter a valid 10-digit receiver mobile number.');
  }
  const receiverMobile = receiverDigits.length >= 10 ? rawReceiverMobile : sanitizedMobile;
  const rawAlternateMobile = String(customer.alternateMobile || '')
    .replace(/[^0-9+\-\s]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 15);
  const altMobileDigits = rawAlternateMobile.replace(/\D/g, '');
  if (
    rawAlternateMobile &&
    (altMobileDigits.length < 10 ||
      altMobileDigits.length > 13 ||
      !/^[0-9+\-\s]{10,15}$/.test(rawAlternateMobile))
  ) {
    throw new Error('Please enter a valid 10-digit alternative mobile number, or leave it blank.');
  }
  const alternateMobile = rawAlternateMobile;
  const city = String(customer.city || approvedArea.city || 'Visakhapatnam').trim().slice(0, 80);
  const state = String(customer.state || 'Andhra Pradesh').trim().slice(0, 80);
  const pincode = String(customer.pincode || approvedArea.pincode || '')
    .replace(/\D/g, '')
    .slice(0, 10);
  const addressType: AddressType =
    customer.addressType === 'office' || customer.addressType === 'other'
      ? customer.addressType
      : 'home';

  const hasValidCoords = isValidCoordinates(customer.latitude, customer.longitude);
  const lat = hasValidCoords ? roundCoord(customer.latitude as number) : null;
  const lng = hasValidCoords ? roundCoord(customer.longitude as number) : null;
  const googleMapsUrl = hasValidCoords ? buildGoogleMapsUrl(lat, lng) : '';
  const consistency = checkAddressGpsConsistency({
    area: approvedArea.name,
    city,
    latitude: lat,
    longitude: lng,
  });
  const pinConfirmed = hasValidCoords && Boolean(customer.locationConfirmed);

  const snapshotCreatedAt = new Date().toISOString();
  const deliveryAddressSnapshot: OrderAddressSnapshot = {
    addressId: String(customer.selectedAddressId || '').slice(0, 128),
    receiverName: receiverName.length >= 2 ? receiverName : customerName,
    receiverMobile,
    ...(alternateMobile ? { alternateMobile } : {}),
    houseFlatNumber: flatNumber,
    buildingName,
    streetRoad: fullAddress,
    area: approvedArea.name,
    city,
    state,
    pincode,
    landmark,
    deliveryInstructions,
    fullFormattedAddress: formatAddressSummary({
      houseFlatNumber: flatNumber,
      buildingName,
      streetRoad: fullAddress,
      landmark,
      area: approvedArea.name,
      city,
      state,
      pincode,
    }).slice(0, 580),
    addressType,
    latitude: lat,
    longitude: lng,
    googleMapsUrl,
    locationConfirmed: pinConfirmed,
    locationMismatchWarning: Boolean(customer.locationMismatchWarning || consistency.mismatch),
    snapshotCreatedAt,
  };

  const deliveryLocation: DeliveryLocation | null = hasValidCoords
    ? {
        latitude: lat as number,
        longitude: lng as number,
        source: customer.locationSource || (customer.selectedAddressId ? 'saved_address' : 'manual'),
        confirmed: pinConfirmed,
      }
    : null;

  const deliveryStatus: DeliveryStatus = orderStatusToDeliveryStatus('confirmed');

  const orderDoc: Record<string, unknown> = {
    id: orderId,
    orderNumber,
    userId: uid,
    userEmail: (userEmail || '').slice(0, 160),
    customerName,
    mobileNumber: sanitizedMobile,
    deliveryArea: approvedArea.name,
    fullAddress,
    flatNumber,
    landmark,
    deliveryInstructions,
    deliveryTiming,
    preferredDeliverySlot,
    itemCount: verifiedItems.length,
    itemsSummary,
    totalWeightKg,
    subtotal,
    deliveryCharge,
    finalTotal,
    paymentStatus: 'pending',
    paymentProvider: 'pay_on_delivery',
    razorpayOrderId: 'deferred',
    razorpayPaymentId: 'pending',
    orderStatus: 'confirmed',
    deliveryStatus,
    deliveryAddressSnapshot,
    deliveryLocation,
    googleMapsUrl,
    n8nStatus: 'not_configured',
    sheetsSyncStatus: 'PENDING',
    sheetsSyncedAt: '',
    sheetsSyncError: '',
    sheetsSyncAttempts: 0,
    sheetsRowNumber: null,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const sanitizedOrderDoc = sanitizeOrderPayloadForFirestore(orderDoc);
  const preflight = validateOrderPayloadForFirestoreRules(orderId, sanitizedOrderDoc);
  if (!preflight.ok) {
    console.error('Order preflight validation failed:', JSON.stringify(preflight.violations));
    throw new Error(
      `Some order details could not be validated (${preflight.violations[0].field}). Please review your name, mobile number, and delivery address.`,
    );
  }

  // Step 1: commit parent order doc first so firestore.rules exists() check on /items passes
  try {
    await setDoc(doc(db, 'orders', orderId), sanitizedOrderDoc);
  } catch (error) {
    console.error(
      'Order create rejected; field shapes:',
      JSON.stringify(summarizeOrderFieldShapes(sanitizedOrderDoc)),
    );
    handleFirestoreError(error, OperationType.CREATE, `orders/${orderId}`);
  }

  // Step 2: commit line items subcollection
  try {
    const batch = writeBatch(db);
    for (const item of verifiedItems) {
      batch.set(doc(db, 'orders', orderId, 'items', item.id), {
        id: item.id,
        productId: item.productId,
        productName: item.productName,
        teluguName: item.teluguName || '',
        quantityLabel: item.quantityLabel,
        weightGrams: item.weightGrams,
        units: item.units,
        unitPrice: item.unitPrice,
        lineTotal: item.lineTotal,
        createdAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (err) {
    console.warn('Order items subcollection write warning:', err);
  }

  return {
    id: orderId,
    orderNumber,
    userId: uid,
    userEmail,
    customerName,
    mobileNumber: sanitizedMobile,
    deliveryArea: approvedArea.name,
    fullAddress,
    flatNumber,
    landmark,
    deliveryInstructions,
    deliveryTiming,
    preferredDeliverySlot,
    itemCount: verifiedItems.length,
    itemsSummary,
    totalWeightKg,
    subtotal,
    deliveryCharge,
    finalTotal,
    paymentStatus: 'pending',
    paymentProvider: 'pay_on_delivery',
    razorpayOrderId: 'deferred',
    razorpayPaymentId: 'pending',
    orderStatus: 'confirmed',
    deliveryStatus,
    deliveryAddressSnapshot,
    deliveryLocation,
    googleMapsUrl,
    n8nStatus: 'not_configured',
    sheetsSyncStatus: 'PENDING',
    sheetsSyncedAt: '',
    sheetsSyncError: '',
    sheetsSyncAttempts: 0,
    sheetsRowNumber: null,
    items: verifiedItems,
  };
}

// --- Customer Directory (Admin) ---

export async function fetchAllUsersAdmin(): Promise<UserProfile[]> {
  try {
    const snap = await getDocs(query(collection(db, 'users'), limit(200)));
    return snap.docs.map((d) => ({ uid: d.id, ...d.data() } as UserProfile));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'users');
  }
}

// --- Customer Wishlist Helpers ---
export function subscribeUserWishlist(
  uid: string,
  onData: (items: WishlistItem[]) => void,
  onError?: (err: unknown) => void,
): () => void {
  const q = query(collection(db, 'users', uid, 'wishlist'), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => ({ id: d.id, ...d.data() } as WishlistItem)));
    },
    (err) => onError?.(err),
  );
}

export async function addWishlistItem(uid: string, product: Product): Promise<void> {
  try {
    await setDoc(doc(db, 'users', uid, 'wishlist', product.id), {
      id: product.id,
      userId: uid,
      productId: product.id,
      productName: product.name.slice(0, 100),
      teluguName: (product.teluguName || '').slice(0, 100),
      imageUrl: (product.imageUrl || '').slice(0, 350000),
      pricePerKg: Math.max(0, Number(product.pricePerKg || 0)),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `users/${uid}/wishlist/${product.id}`);
  }
}

export async function removeWishlistItem(uid: string, productId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'users', uid, 'wishlist', productId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `users/${uid}/wishlist/${productId}`);
  }
}

// --- Quick Admin Stock Update ---
export async function updateProductStockAdmin(
  productId: string,
  stockKg: number,
  isAvailable: boolean,
): Promise<void> {
  try {
    await updateDoc(doc(db, 'products', productId), {
      stockKg: Math.max(0, Math.min(100000, Number(stockKg) || 0)),
      isAvailable: Boolean(isAvailable),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `products/${productId}`);
  }
}

// --- Delivery Partner Management (Admin) ---
export async function fetchDeliveryPartnersAdmin(): Promise<DeliveryPartner[]> {
  try {
    const snap = await getDocs(query(collection(db, 'deliveryPartners'), limit(100)));
    return snap.docs.map((d) => ({ id: d.id, ...d.data() } as DeliveryPartner));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'deliveryPartners');
  }
}

export async function saveDeliveryPartnerAdmin(
  input: Omit<DeliveryPartner, 'id' | 'createdAt' | 'updatedAt'> & { id?: string },
): Promise<string> {
  const id =
    input.id && /^[a-zA-Z0-9_-]{1,128}$/.test(input.id)
      ? input.id
      : `dp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const ref = doc(db, 'deliveryPartners', id);
  const existing = await getDoc(ref);
  const payload = {
    email: String(input.email || '').trim().toLowerCase().slice(0, 160),
    name: String(input.name || '').trim().slice(0, 120),
    phone: String(input.phone || '').trim().slice(0, 15),
    vehicleType: String(input.vehicleType || 'Two-Wheeler').trim().slice(0, 40),
    vehicleNumber: String(input.vehicleNumber || '').trim().slice(0, 30),
    assignedArea: String(input.assignedArea || '').trim().slice(0, 100),
    isActive: Boolean(input.isActive),
    updatedAt: serverTimestamp(),
  };
  try {
    if (existing.exists()) {
      await updateDoc(ref, payload);
    } else {
      await setDoc(ref, {
        id,
        ...payload,
        uid: '',
        createdAt: serverTimestamp(),
      });
    }
    return id;
  } catch (err) {
    handleFirestoreError(
      err,
      existing.exists() ? OperationType.UPDATE : OperationType.CREATE,
      `deliveryPartners/${id}`,
    );
  }
}

export async function toggleDeliveryPartnerActiveAdmin(
  partner: DeliveryPartner,
  isActive: boolean,
): Promise<void> {
  try {
    await updateDoc(doc(db, 'deliveryPartners', partner.id), {
      isActive,
      updatedAt: serverTimestamp(),
    });
    // Keep assigned orders synced so list queries revoke access immediately when deactivated
    const q = query(
      collection(db, 'orders'),
      where('assignedPartnerEmail', '==', partner.email.toLowerCase()),
      limit(100),
    );
    const snap = await getDocs(q);
    if (!snap.empty) {
      const batch = writeBatch(db);
      for (const orderDoc of snap.docs) {
        batch.update(orderDoc.ref, {
          assignedPartnerActive: isActive,
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `deliveryPartners/${partner.id}`);
  }
}

export async function deleteDeliveryPartnerAdmin(partnerId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'deliveryPartners', partnerId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `deliveryPartners/${partnerId}`);
  }
}

export async function assignOrderToPartnerAdmin(
  orderId: string,
  partner: DeliveryPartner,
  deliveryDate: string,
): Promise<void> {
  try {
    await updateDoc(doc(db, 'orders', orderId), {
      assignedPartnerId: partner.id,
      assignedPartnerUid: partner.uid || '',
      assignedPartnerEmail: partner.email.trim().toLowerCase(),
      assignedPartnerName: partner.name.trim().slice(0, 120),
      assignedPartnerActive: partner.isActive,
      deliveryDate: deliveryDate.trim().slice(0, 20),
      deliveryStatus: 'Assigned',
      orderStatus: 'confirmed',
      updatedAt: serverTimestamp(),
    });
    await createAppNotification({
      recipientUid: partner.uid || '',
      recipientEmail: partner.email.trim().toLowerCase(),
      recipientRole: 'DELIVERY_PARTNER',
      title: 'New delivery assigned',
      message: `Order ${orderId} has been assigned to you${deliveryDate ? ` for ${deliveryDate}` : ''}.`,
      category: 'delivery',
      relatedOrderId: orderId,
    }).catch(() => {});
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `orders/${orderId}`);
  }
}

export function subscribePartnerOrders(
  partnerEmail: string,
  onData: (orders: Order[]) => void,
  onError?: (err: unknown) => void,
): () => void {
  const email = partnerEmail.trim().toLowerCase();
  const q = query(
    collection(db, 'orders'),
    where('assignedPartnerEmail', '==', email),
    where('assignedPartnerActive', '==', true),
    limit(150),
  );
  return onSnapshot(
    q,
    (snap) => {
      const rows = snap.docs
        .map((d) => ({ id: d.id, ...d.data() } as Order))
        .sort((a, b) => getOrderTimestampMs(b) - getOrderTimestampMs(a));
      onData(rows);
    },
    (err) => onError?.(err),
  );
}

// --- Notifications Helpers ---
export async function createAppNotification(input: {
  recipientUid?: string;
  recipientEmail?: string;
  recipientRole: UserRole;
  title: string;
  message: string;
  category: NotificationCategory;
  relatedOrderId?: string;
}): Promise<string> {
  const id = `ntf_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  try {
    await setDoc(doc(db, 'notifications', id), {
      id,
      ...(input.recipientUid ? { recipientUid: input.recipientUid } : {}),
      ...(input.recipientEmail ? { recipientEmail: input.recipientEmail.trim().toLowerCase() } : {}),
      recipientRole: input.recipientRole,
      title: input.title.trim().slice(0, 120),
      message: input.message.trim().slice(0, 400),
      category: input.category,
      ...(input.relatedOrderId ? { relatedOrderId: input.relatedOrderId } : {}),
      isRead: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `notifications/${id}`);
  }
}

export function subscribeUserNotifications(
  params: { uid: string; email?: string | null; isAdmin?: boolean },
  onData: (rows: AppNotification[]) => void,
  onError?: (err: unknown) => void,
): () => void {
  const q = params.isAdmin
    ? query(collection(db, 'notifications'), limit(100))
    : params.email
      ? query(
          collection(db, 'notifications'),
          where('recipientEmail', '==', params.email.trim().toLowerCase()),
          limit(100),
        )
      : query(
          collection(db, 'notifications'),
          where('recipientUid', '==', params.uid),
          limit(100),
        );
  return onSnapshot(
    q,
    (snap) => {
      const rows = snap.docs
        .map((d) => ({ id: d.id, ...d.data() } as AppNotification))
        .sort((a, b) => {
          const toMs = (v: unknown) => {
            if (!v) return 0;
            if (typeof v === 'string') return Date.parse(v) || 0;
            if (typeof v === 'object' && v !== null && 'toMillis' in v) {
              return (v as { toMillis: () => number }).toMillis();
            }
            return 0;
          };
          return toMs(b.createdAt) - toMs(a.createdAt);
        });
      onData(rows);
    },
    (err) => onError?.(err),
  );
}

export async function markNotificationRead(notificationId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'notifications', notificationId), {
      isRead: true,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `notifications/${notificationId}`);
  }
}

// --- Support Tickets Helpers ---
export function subscribeCustomerSupportTickets(
  uid: string,
  onData: (tickets: SupportTicket[]) => void,
  onError?: (err: unknown) => void,
): () => void {
  const q = query(
    collection(db, 'supportTickets'),
    where('userId', '==', uid),
    limit(100),
  );
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => ({ id: d.id, ...d.data() } as SupportTicket)));
    },
    (err) => onError?.(err),
  );
}

export async function fetchAllSupportTicketsAdmin(): Promise<SupportTicket[]> {
  try {
    const snap = await getDocs(query(collection(db, 'supportTickets'), limit(200)));
    return snap.docs.map((d) => ({ id: d.id, ...d.data() } as SupportTicket));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'supportTickets');
  }
}

export async function createSupportTicket(input: {
  userId: string;
  userEmail: string;
  customerName: string;
  mobileNumber?: string;
  orderNumber?: string;
  subject: string;
  message: string;
}): Promise<string> {
  const id = `tkt_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  try {
    await setDoc(doc(db, 'supportTickets', id), {
      id,
      userId: input.userId,
      userEmail: input.userEmail.trim().toLowerCase().slice(0, 160),
      customerName: input.customerName.trim().slice(0, 120),
      ...(input.mobileNumber ? { mobileNumber: input.mobileNumber.trim().slice(0, 15) } : {}),
      ...(input.orderNumber ? { orderNumber: input.orderNumber.trim().slice(0, 40) } : {}),
      subject: input.subject.trim().slice(0, 120),
      message: input.message.trim().slice(0, 1000),
      status: 'open',
      adminReply: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await createAppNotification({
      recipientRole: 'ADMIN',
      title: `New support ticket: ${input.subject.trim().slice(0, 60)}`,
      message: `${input.customerName} submitted a support request${input.orderNumber ? ` for ${input.orderNumber}` : ''}.`,
      category: 'support',
    }).catch(() => {});
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `supportTickets/${id}`);
  }
}

export async function updateSupportTicketAdmin(
  ticket: SupportTicket,
  status: SupportTicketStatus,
  adminReply: string,
): Promise<void> {
  try {
    await updateDoc(doc(db, 'supportTickets', ticket.id), {
      status,
      adminReply: adminReply.trim().slice(0, 1000),
      updatedAt: serverTimestamp(),
    });
    await createAppNotification({
      recipientUid: ticket.userId,
      recipientEmail: ticket.userEmail,
      recipientRole: 'CUSTOMER',
      title: `Support update: ${ticket.subject.slice(0, 60)}`,
      message: adminReply.trim()
        ? adminReply.trim().slice(0, 380)
        : `Your support ticket status is now "${status.replace('_', ' ')}".`,
      category: 'support',
    }).catch(() => {});
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `supportTickets/${ticket.id}`);
  }
}

