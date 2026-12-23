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
  Category,
  CartItem,
  CheckoutFormInput,
  DeliveryArea,
  DeliverySettings,
  Order,
  OrderItem,
  OrderStatus,
  PaymentStatus,
  Product,
  UserProfile,
} from '../types/ahar.ts';
import { db, handleFirestoreError, OperationType } from './firebase.ts';
import {
  computeDeliveryCharge,
  computeUnitPrice,
  findApprovedDeliveryArea,
  parseWeightGrams,
} from './pricing.ts';

export async function loadStorefrontCatalog(): Promise<{
  categories: Category[];
  products: Product[];
  deliveryAreas: DeliveryArea[];
  settings: DeliverySettings;
  isSeededInDb: boolean;
}> {
  let categories: Category[] = [];
  let products: Product[] = [];
  let deliveryAreas: DeliveryArea[] = [];
  let settings: DeliverySettings | null = null;

  try {
    const catSnap = await getDocs(
      query(collection(db, 'categories'), orderBy('sortOrder', 'asc'), limit(50)),
    );
    categories = catSnap.docs.map((d) => ({ ...(d.data() as Category), id: d.id }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'categories');
  }

  try {
    const prodSnap = await getDocs(query(collection(db, 'products'), limit(100)));
    products = prodSnap.docs.map((d) => {
      const data = { ...(d.data() as Product), id: d.id };
      return {
        ...data,
        imageUrl: resolveFreshProductImage(data.id, data.imageUrl),
        originPlace:
          data.originPlace ||
          PRODUCT_ORIGIN_BY_ID[data.id] ||
          'Visakhapatnam Regional Farms',
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'products');
  }

  try {
    const areaSnap = await getDocs(query(collection(db, 'deliveryAreas'), limit(50)));
    deliveryAreas = areaSnap.docs.map((d) => ({ ...(d.data() as DeliveryArea), id: d.id }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'deliveryAreas');
  }

  try {
    const setSnap = await getDoc(doc(db, 'settings', 'delivery'));
    if (setSnap.exists()) {
      settings = setSnap.data() as DeliverySettings;
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, 'settings/delivery');
  }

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
  const safePayload = {
    name: String(area.name || '').trim().slice(0, 100),
    city: String(area.city || 'Visakhapatnam').trim().slice(0, 80) || 'Visakhapatnam',
    pincode: String(area.pincode || '').trim().slice(0, 12),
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
      deliveryWindow: String(settings.deliveryWindow || '5:30 PM – 10:00 PM').trim().slice(0, 80),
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
  const deliveryInstructions = String(customer.deliveryInstructions || '').trim().slice(0, 300);
  if (fullAddress.length < 5 || !flatNumber || !landmark) {
    throw new Error('Please complete your flat/house number, full address, and landmark.');
  }

  const catalog = await loadStorefrontCatalog();
  const approvedArea = findApprovedDeliveryArea(customer.deliveryArea, catalog.deliveryAreas);
  if (!approvedArea) {
    throw new Error(
      `Sorry, we do not currently deliver to "${customer.deliveryArea || 'this location'}".`,
    );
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
  const deliveryTiming =
    `${catalog.settings.deliveryTimingLabel || 'Tomorrow Evening'} (${catalog.settings.deliveryWindow || '5:30 PM – 10:00 PM'})`.slice(
      0,
      60,
    );
  const itemsSummary = verifiedItems
    .map((i) => `${i.productName} (${i.quantityLabel} x${i.units})`)
    .join(', ')
    .slice(0, 490);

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
    n8nStatus: 'not_configured',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  // Step 1: commit parent order doc first so firestore.rules exists() check on /items passes
  try {
    await setDoc(doc(db, 'orders', orderId), orderDoc);
  } catch (error) {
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
    n8nStatus: 'not_configured',
    items: verifiedItems,
  };
}
