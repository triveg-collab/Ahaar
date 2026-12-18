import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  SEED_CATEGORIES,
  SEED_DELIVERY_AREAS,
  SEED_DELIVERY_SETTINGS,
  SEED_PRODUCTS,
} from '../data/seedCatalog.ts';
import type {
  Category,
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
    products = prodSnap.docs.map((d) => ({ ...(d.data() as Product), id: d.id }));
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

  return {
    categories: categories.length > 0 ? categories : SEED_CATEGORIES,
    products: products.length > 0 ? products : SEED_PRODUCTS,
    deliveryAreas: deliveryAreas.length > 0 ? deliveryAreas : SEED_DELIVERY_AREAS,
    settings: settings || SEED_DELIVERY_SETTINGS,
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
  try {
    const ref = doc(db, 'products', product.id);
    if (isNew) {
      await setDoc(ref, {
        id: product.id,
        name: product.name,
        teluguName: product.teluguName || '',
        categoryId: product.categoryId,
        categoryName: product.categoryName,
        pricePerKg: Number(product.pricePerKg),
        stockKg: Number(product.stockKg),
        isAvailable: Boolean(product.isAvailable),
        isPopular: Boolean(product.isPopular),
        imageUrl: product.imageUrl,
        quantityOptions: product.quantityOptions,
        allowCustomQuantity: Boolean(product.allowCustomQuantity),
        unitLabel: product.unitLabel || 'kg',
        description: product.description || '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        name: product.name,
        teluguName: product.teluguName || '',
        categoryId: product.categoryId,
        categoryName: product.categoryName,
        pricePerKg: Number(product.pricePerKg),
        stockKg: Number(product.stockKg),
        isAvailable: Boolean(product.isAvailable),
        isPopular: Boolean(product.isPopular),
        imageUrl: product.imageUrl,
        quantityOptions: product.quantityOptions,
        allowCustomQuantity: Boolean(product.allowCustomQuantity),
        unitLabel: product.unitLabel || 'kg',
        description: product.description || '',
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
  try {
    const ref = doc(db, 'categories', category.id);
    if (isNew) {
      await setDoc(ref, {
        id: category.id,
        name: category.name,
        slug: category.slug,
        description: category.description || '',
        sortOrder: Number(category.sortOrder),
        isActive: Boolean(category.isActive),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        name: category.name,
        slug: category.slug,
        description: category.description || '',
        sortOrder: Number(category.sortOrder),
        isActive: Boolean(category.isActive),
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
  try {
    const ref = doc(db, 'deliveryAreas', area.id);
    if (isNew) {
      await setDoc(ref, {
        id: area.id,
        name: area.name,
        city: area.city,
        pincode: area.pincode || '',
        deliverySlot: area.deliverySlot || 'Tomorrow Evening',
        isActive: Boolean(area.isActive),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        name: area.name,
        city: area.city,
        pincode: area.pincode || '',
        deliverySlot: area.deliverySlot || 'Tomorrow Evening',
        isActive: Boolean(area.isActive),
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
      baseCharge: Number(settings.baseCharge),
      baseWeightLimitKg: Number(settings.baseWeightLimitKg),
      extraChargePerKg: Number(settings.extraChargePerKg),
      deliveryTimingLabel: settings.deliveryTimingLabel,
      deliveryWindow: settings.deliveryWindow,
      supportPhone: settings.supportPhone || '',
      supportWhatsApp: settings.supportWhatsApp || '',
      supportEmail: settings.supportEmail || '',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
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
    return snap.docs
      .map((d) => ({ ...(d.data() as Order), id: d.id }))
      .sort((a, b) => (b.orderNumber > a.orderNumber ? 1 : -1));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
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
