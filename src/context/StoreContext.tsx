import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  SEED_CATEGORIES,
  SEED_DELIVERY_AREAS,
  SEED_DELIVERY_SETTINGS,
  SEED_PRODUCTS,
} from '../data/seedCatalog.ts';
import {
  auth,
  authFetch,
  clearWorkspaceAccessToken,
  connectGoogleWorkspace,
  formatFirebaseAuthError,
  getWorkspaceAccessToken,
  isFirestoreOfflineError,
  logOut,
  safeParseJson,
  signInWithGoogle,
  testFirestoreConnection,
} from '../lib/firebase.ts';
import {
  addWishlistItem,
  loadStorefrontCatalog,
  markNotificationRead,
  removeWishlistItem,
  seedFirestoreCatalogIfEmpty,
  subscribeUserNotifications,
  subscribeUserWishlist,
} from '../lib/firestoreStore.ts';
import {
  computeDeliveryCharge,
  computeUnitPrice,
  normalizeDeliverySlot,
} from '../lib/pricing.ts';
import type {
  AppNotification,
  AuthSessionProfile,
  CartItem,
  Category,
  DeliveryArea,
  DeliveryPartner,
  DeliverySettings,
  IntegrationCapabilities,
  Order,
  Product,
  UserRole,
  WishlistItem,
} from '../types/ahar.ts';

const CART_STORAGE_KEY = 'ahaar_cart_v1';
const SLOT_STORAGE_KEY = 'ahaar_delivery_slot_v1';

interface StoreContextValue {
  user: User | null;
  authReady: boolean;
  signingIn: boolean;
  isAdmin: boolean;
  role: UserRole;
  roleResolved: boolean;
  isDeliveryPartner: boolean;
  deliveryPartnerProfile: DeliveryPartner | null;
  adminOtpVerified: boolean;
  adminOtpToken: string | null;
  emailOtpConfigured: boolean;
  emailMode: 'resend' | 'smtp' | 'n8n' | 'gmail_oauth';
  wishlistItems: WishlistItem[];
  wishlistIds: Set<string>;
  toggleWishlist: (product: Product) => Promise<void>;
  notifications: AppNotification[];
  notificationsLoading: boolean;
  unreadNotificationCount: number;
  markNotificationAsRead: (notificationId: string) => Promise<void>;
  markAllNotificationsAsRead: () => Promise<void>;
  authError: string | null;
  isAuthModalOpen: boolean;
  setIsAuthModalOpen: (open: boolean) => void;
  categories: Category[];
  products: Product[];
  deliveryAreas: DeliveryArea[];
  settings: DeliverySettings;
  isSeededInDb: boolean;
  loadingCatalog: boolean;
  catalogError: string | null;
  integrations: IntegrationCapabilities;
  cart: CartItem[];
  cartCount: number;
  cartTotalWeightKg: number;
  cartSubtotal: number;
  cartDeliveryCharge: number;
  cartFinalTotal: number;
  preferredDeliverySlot: string;
  setPreferredDeliverySlot: (slot: string) => void;
  isCartOpen: boolean;
  setIsCartOpen: (open: boolean) => void;
  lastAddedItem: {
    id: string;
    productName: string;
    quantityLabel: string;
    unitPrice: number;
    imageUrl: string;
    timestamp: number;
  } | null;
  dismissAddedNotice: () => void;
  addToCart: (product: Product, quantityLabel: string, weightGrams: number) => void;
  updateCartUnits: (key: string, delta: number) => void;
  removeFromCart: (key: string) => void;
  clearCart: () => void;
  refreshCatalog: () => Promise<void>;
  signIn: () => Promise<void>;
  retryAccess: () => Promise<void>;
  requestAdminOtp: () => Promise<{
    sent: boolean;
    deliveryMethod: string;
    message: string;
  }>;
  verifyAdminOtp: (otp: string) => Promise<void>;
  lockAdminSession: () => void;
  signOutUser: () => Promise<void>;
  confirmedOrder: Order | null;
  setConfirmedOrder: (order: Order | null) => void;
}

const StoreContext = createContext<StoreContextValue | null>(null);

function loadPersistedCart(): CartItem[] {
  try {
    const raw = window.localStorage.getItem(CART_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function loadPersistedSlot(): string {
  try {
    const raw = window.localStorage.getItem(SLOT_STORAGE_KEY);
    return raw ? String(raw).trim() : '7:00 PM – 9:00 PM';
  } catch {
    return '7:00 PM – 9:00 PM';
  }
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [role, setRole] = useState<UserRole>('CUSTOMER');
  const [roleResolved, setRoleResolved] = useState(false);
  const [isDeliveryPartner, setIsDeliveryPartner] = useState(false);
  const [deliveryPartnerProfile, setDeliveryPartnerProfile] = useState<DeliveryPartner | null>(null);
  const [adminOtpVerified, setAdminOtpVerified] = useState(false);
  const [adminOtpToken, setAdminOtpToken] = useState<string | null>(null);
  const adminOtpTokenRef = useRef<string | null>(null);
  const otpChallengeTokenRef = useRef<string | null>(null);
  const [emailOtpConfigured, setEmailOtpConfigured] = useState(false);
  const [emailMode, setEmailMode] = useState<'resend' | 'smtp' | 'n8n' | 'gmail_oauth'>('gmail_oauth');
  const [wishlistItems, setWishlistItems] = useState<WishlistItem[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [notificationsLoading, setNotificationsLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);

  const [categories, setCategories] = useState<Category[]>(SEED_CATEGORIES);
  const [products, setProducts] = useState<Product[]>(SEED_PRODUCTS);
  const [deliveryAreas, setDeliveryAreas] = useState<DeliveryArea[]>(SEED_DELIVERY_AREAS);
  const [settings, setSettings] = useState<DeliverySettings>(SEED_DELIVERY_SETTINGS);
  const [isSeededInDb, setIsSeededInDb] = useState(false);
  const [loadingCatalog, setLoadingCatalog] = useState(true);
  const [catalogError, setCatalogError] = useState<string | null>(null);

  const [integrations, setIntegrations] = useState<IntegrationCapabilities>({
    razorpayConfigured: false,
    n8nConfigured: false,
    googleSheetsConfigured: false,
    googleSheetsMode: 'none',
  });

  const [cart, setCart] = useState<CartItem[]>(loadPersistedCart);
  const [preferredDeliverySlot, setPreferredDeliverySlotState] = useState<string>(loadPersistedSlot);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [confirmedOrder, setConfirmedOrder] = useState<Order | null>(null);
  const [lastAddedItem, setLastAddedItem] = useState<StoreContextValue['lastAddedItem']>(null);
  const addedTimerRef = useRef<number | null>(null);

  const dismissAddedNotice = useCallback(() => {
    if (addedTimerRef.current) {
      window.clearTimeout(addedTimerRef.current);
      addedTimerRef.current = null;
    }
    setLastAddedItem(null);
  }, []);

  const refreshCatalog = useCallback(async () => {
    setLoadingCatalog(true);
    setCatalogError(null);
    try {
      const data = await loadStorefrontCatalog();
      setCategories(data.categories);
      setProducts(data.products);
      setDeliveryAreas(data.deliveryAreas);
      setSettings(data.settings);
      setIsSeededInDb(data.isSeededInDb);

      const liveMap = new Map(data.products.map((p) => [p.id, p]));
      setCart((prev) =>
        prev.map((item) => {
          const liveProduct = liveMap.get(item.productId);
          if (!liveProduct) return item;
          return {
            ...item,
            productName: liveProduct.name,
            teluguName: liveProduct.teluguName,
            imageUrl: liveProduct.imageUrl,
            pricePerKg: liveProduct.pricePerKg,
            unitPrice: computeUnitPrice(liveProduct.pricePerKg, item.weightGrams),
          };
        }),
      );
    } catch (err) {
      if (isFirestoreOfflineError(err)) {
        console.warn('Firestore temporarily unreachable; keeping cached storefront catalog.');
      } else {
        console.error('Failed to load Firestore catalog:', err);
        setCatalogError('Showing cached catalog while connecting to store database.');
      }
    } finally {
      setLoadingCatalog(false);
    }
  }, []);

  const checkServerAdminStatus = useCallback(
    async (otpTokenOverride?: string | null) => {
      try {
        const headers: Record<string, string> = {};
        const tokenToUse =
          otpTokenOverride !== undefined ? otpTokenOverride : adminOtpTokenRef.current;
        if (tokenToUse) {
          headers['X-Admin-OTP-Token'] = tokenToUse;
        }
        const res = await authFetch('/api/auth/me', { headers });
        if (!res.ok) {
          setIsAdmin(false);
          setIsDeliveryPartner(false);
          setDeliveryPartnerProfile(null);
          setRole('CUSTOMER');
          setAdminOtpVerified(false);
          setRoleResolved(true);
          return false;
        }
        const { data } = await safeParseJson<
          AuthSessionProfile & {
            emailDeliveryConfigured?: boolean;
            emailMode?: 'resend' | 'smtp' | 'n8n' | 'gmail_oauth';
          }
        >(res);
        const resolvedRole: UserRole =
          data?.role === 'ADMIN' || data?.role === 'DELIVERY_PARTNER'
            ? data.role
            : 'CUSTOMER';
        const adminOk = resolvedRole === 'ADMIN' || Boolean(data?.isAdmin);
        const partnerOk =
          resolvedRole === 'DELIVERY_PARTNER' || Boolean(data?.isDeliveryPartner);
        setRole(resolvedRole);
        setIsAdmin(adminOk);
        setIsDeliveryPartner(partnerOk);
        setDeliveryPartnerProfile(data?.deliveryPartner || null);
        setAdminOtpVerified(Boolean(data?.otpVerified));
        setEmailOtpConfigured(Boolean(data?.emailDeliveryConfigured));
        if (data?.emailMode) {
          setEmailMode(data.emailMode);
        }
        setRoleResolved(true);
        return adminOk;
      } catch {
        setIsAdmin(false);
        setIsDeliveryPartner(false);
        setDeliveryPartnerProfile(null);
        setRole('CUSTOMER');
        setAdminOtpVerified(false);
        setRoleResolved(true);
        return false;
      }
    },
    [],
  );

  useEffect(() => {
    testFirestoreConnection();
    refreshCatalog();
    fetch('/api/config/integrations')
      .then(async (r) => {
        if (!r.ok) return null;
        const parsed = await safeParseJson<IntegrationCapabilities>(r);
        return parsed.isJson ? parsed.data : null;
      })
      .then((data) => {
        if (data) setIntegrations(data);
      })
      .catch(() => {});
  }, [refreshCatalog]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (nextUser) {
        setRoleResolved(false);
        const adminOk = await checkServerAdminStatus();
        if (adminOk) {
          try {
            const didSeed = await seedFirestoreCatalogIfEmpty();
            if (didSeed) {
              await refreshCatalog();
            }
          } catch (err) {
            console.error('Auto-seed skipped:', err);
          }
        }
      } else {
        setRole('CUSTOMER');
        setIsAdmin(false);
        setIsDeliveryPartner(false);
        setDeliveryPartnerProfile(null);
        setAdminOtpVerified(false);
        setRoleResolved(true);
        setWishlistItems([]);
        setNotifications([]);
        adminOtpTokenRef.current = null;
        setAdminOtpToken(null);
      }
    });
    return unsub;
  }, [checkServerAdminStatus, refreshCatalog]);

  useEffect(() => {
    if (!user) {
      setWishlistItems([]);
      return;
    }
    const unsub = subscribeUserWishlist(
      user.uid,
      (items) => setWishlistItems(items),
      () => {},
    );
    return unsub;
  }, [user]);

  useEffect(() => {
    if (!user || !roleResolved) {
      setNotifications([]);
      setNotificationsLoading(false);
      return;
    }
    setNotificationsLoading(true);
    const unsub = subscribeUserNotifications(
      { uid: user.uid, email: user.email, isAdmin },
      (rows) => {
        setNotifications(rows);
        setNotificationsLoading(false);
      },
      () => {
        setNotificationsLoading(false);
      },
    );
    return unsub;
  }, [user, roleResolved, isAdmin]);

  useEffect(() => {
    try {
      window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {
      // Ignore storage quota errors
    }
  }, [cart]);

  useEffect(() => {
    setPreferredDeliverySlotState((prev) => normalizeDeliverySlot(prev, settings));
  }, [settings]);

  const setPreferredDeliverySlot = useCallback(
    (slot: string) => {
      const normalized = normalizeDeliverySlot(slot, settings);
      setPreferredDeliverySlotState(normalized);
      try {
        window.localStorage.setItem(SLOT_STORAGE_KEY, normalized);
      } catch {
        // Ignore storage quota errors
      }
    },
    [settings],
  );

  const addToCart = useCallback(
    (product: Product, quantityLabel: string, weightGrams: number) => {
      if (!product.isAvailable || product.stockKg <= 0) return;
      const key = `${product.id}__${quantityLabel}__${weightGrams}`;
      const unitPrice = computeUnitPrice(product.pricePerKg, weightGrams);

      setCart((prev) => {
        const existing = prev.find((i) => i.key === key);
        if (existing) {
          return prev.map((i) =>
            i.key === key
              ? { ...i, units: Math.min(50, i.units + 1), unitPrice, pricePerKg: product.pricePerKg }
              : i,
          );
        }
        return [
          ...prev,
          {
            key,
            productId: product.id,
            productName: product.name,
            teluguName: product.teluguName,
            imageUrl: product.imageUrl,
            quantityLabel,
            weightGrams,
            units: 1,
            pricePerKg: product.pricePerKg,
            unitPrice,
          },
        ];
      });

      if (addedTimerRef.current) {
        window.clearTimeout(addedTimerRef.current);
      }
      setLastAddedItem({
        id: `${key}-${Date.now()}`,
        productName: product.name,
        quantityLabel,
        unitPrice,
        imageUrl: product.imageUrl,
        timestamp: Date.now(),
      });
      addedTimerRef.current = window.setTimeout(() => {
        setLastAddedItem(null);
        addedTimerRef.current = null;
      }, 2600);
    },
    [],
  );

  const updateCartUnits = useCallback((key: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) =>
          item.key === key ? { ...item, units: item.units + delta } : item,
        )
        .filter((item) => item.units > 0),
    );
  }, []);

  const removeFromCart = useCallback((key: string) => {
    setCart((prev) => prev.filter((item) => item.key !== key));
  }, []);

  const clearCart = useCallback(() => {
    setCart([]);
  }, []);

  const signIn = useCallback(async () => {
    setAuthError(null);
    setSigningIn(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      setAuthError(formatFirebaseAuthError(err));
    } finally {
      setSigningIn(false);
    }
  }, []);

  const retryAccess = useCallback(async () => {
    setAuthError(null);
    setSigningIn(true);
    try {
      const current = auth.currentUser;
      if (!current) {
        await signInWithGoogle();
        return;
      }
      await current.getIdToken(true);
      const adminOk = await checkServerAdminStatus(adminOtpToken);
      if (adminOk) {
        const didSeed = await seedFirestoreCatalogIfEmpty();
        if (didSeed) {
          await refreshCatalog();
        }
      }
    } catch (err) {
      setAuthError(formatFirebaseAuthError(err));
    } finally {
      setSigningIn(false);
    }
  }, [adminOtpToken, checkServerAdminStatus, refreshCatalog]);

  const requestAdminOtp = useCallback(async () => {
    const sendRequest = async (googleToken: string | null) => {
      const headers: Record<string, string> = {};
      if (googleToken) {
        headers['X-Google-Access-Token'] = googleToken;
      }
      const res = await authFetch('/api/admin/otp/request', {
        method: 'POST',
        headers,
      });
      const parsed = await safeParseJson<{
        error?: string;
        challengeToken?: string;
        sent?: boolean;
        deliveryMethod?: string;
        message?: string;
        requiresGmailAuth?: boolean;
      }>(res);
      return { res, ...parsed };
    };

    let currentToken = getWorkspaceAccessToken();
    let result = await sendRequest(currentToken);

    if (
      !result.res.ok &&
      result.data?.requiresGmailAuth &&
      (result.res.status === 400 || result.res.status === 401)
    ) {
      if (currentToken) {
        clearWorkspaceAccessToken();
      }
      try {
        const connected = await connectGoogleWorkspace();
        currentToken = connected.accessToken;
      } catch (err) {
        throw new Error(formatFirebaseAuthError(err));
      }
      result = await sendRequest(currentToken);
    }

    if (!result.res.ok || !result.isJson || !result.data?.sent) {
      throw new Error(
        result.data?.error || 'Could not send real verification code to your email right now.',
      );
    }

    otpChallengeTokenRef.current =
      typeof result.data.challengeToken === 'string' ? result.data.challengeToken : null;

    return {
      sent: true,
      deliveryMethod: result.data.deliveryMethod || 'gmail_oauth',
      message:
        result.data.message ||
        'A real 6-digit verification code has been sent to your authorized email inbox.',
    };
  }, []);

  const verifyAdminOtp = useCallback(async (otp: string) => {
    const res = await authFetch('/api/admin/otp/verify', {
      method: 'POST',
      body: JSON.stringify({
        otp,
        challengeToken: otpChallengeTokenRef.current || undefined,
      }),
    });
    const { data, isJson } = await safeParseJson<{
      error?: string;
      verified?: boolean;
      adminOtpToken?: string;
    }>(res);
    if (!res.ok || !isJson || !data?.verified || !data.adminOtpToken) {
      throw new Error(data?.error || 'Verification failed.');
    }
    otpChallengeTokenRef.current = null;
    adminOtpTokenRef.current = data.adminOtpToken;
    setAdminOtpToken(data.adminOtpToken);
    setAdminOtpVerified(true);
  }, []);

  const lockAdminSession = useCallback(() => {
    adminOtpTokenRef.current = null;
    setAdminOtpToken(null);
    setAdminOtpVerified(false);
  }, []);

  const signOutUser = useCallback(async () => {
    setAuthError(null);
    adminOtpTokenRef.current = null;
    setAdminOtpToken(null);
    setAdminOtpVerified(false);
    setIsAdmin(false);
    setIsDeliveryPartner(false);
    setDeliveryPartnerProfile(null);
    setRole('CUSTOMER');
    setWishlistItems([]);
    setNotifications([]);
    await logOut();
  }, []);

  const wishlistIds = useMemo(
    () => new Set(wishlistItems.map((item) => item.productId || item.id)),
    [wishlistItems],
  );

  const toggleWishlist = useCallback(
    async (product: Product) => {
      if (!user) {
        setIsAuthModalOpen(true);
        return;
      }
      if (wishlistIds.has(product.id)) {
        await removeWishlistItem(user.uid, product.id);
      } else {
        await addWishlistItem(user.uid, product);
      }
    },
    [user, wishlistIds],
  );

  const unreadNotificationCount = useMemo(
    () => notifications.filter((n) => !n.isRead).length,
    [notifications],
  );

  const markNotificationAsRead = useCallback(async (notificationId: string) => {
    await markNotificationRead(notificationId);
  }, []);

  const markAllNotificationsAsRead = useCallback(async () => {
    const unread = notifications.filter((n) => !n.isRead);
    await Promise.allSettled(unread.map((n) => markNotificationRead(n.id)));
  }, [notifications]);

  const totals = useMemo(() => {
    const cartCount = cart.reduce((acc, item) => acc + item.units, 0);
    const totalGrams = cart.reduce(
      (acc, item) => acc + item.weightGrams * item.units,
      0,
    );
    const cartTotalWeightKg = Number((totalGrams / 1000).toFixed(2));
    const cartSubtotal = cart.reduce(
      (acc, item) => acc + item.unitPrice * item.units,
      0,
    );
    const cartDeliveryCharge = computeDeliveryCharge(cartTotalWeightKg, settings);
    const cartFinalTotal =
      cartSubtotal > 0 ? Math.round((cartSubtotal + cartDeliveryCharge) * 100) / 100 : 0;

    return {
      cartCount,
      cartTotalWeightKg,
      cartSubtotal,
      cartDeliveryCharge,
      cartFinalTotal,
    };
  }, [cart, settings]);

  const value: StoreContextValue = {
    user,
    authReady,
    signingIn,
    isAdmin,
    role,
    roleResolved,
    isDeliveryPartner,
    deliveryPartnerProfile,
    adminOtpVerified,
    adminOtpToken,
    emailOtpConfigured,
    emailMode,
    wishlistItems,
    wishlistIds,
    toggleWishlist,
    notifications,
    notificationsLoading,
    unreadNotificationCount,
    markNotificationAsRead,
    markAllNotificationsAsRead,
    authError,
    isAuthModalOpen,
    setIsAuthModalOpen,
    categories,
    products,
    deliveryAreas,
    settings,
    isSeededInDb,
    loadingCatalog,
    catalogError,
    integrations,
    cart,
    ...totals,
    preferredDeliverySlot,
    setPreferredDeliverySlot,
    isCartOpen,
    setIsCartOpen,
    lastAddedItem,
    dismissAddedNotice,
    addToCart,
    updateCartUnits,
    removeFromCart,
    clearCart,
    refreshCatalog,
    signIn,
    retryAccess,
    requestAdminOtp,
    verifyAdminOtp,
    lockAdminSession,
    signOutUser,
    confirmedOrder,
    setConfirmedOrder,
  };

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore(): StoreContextValue {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used inside StoreProvider');
  return ctx;
}
