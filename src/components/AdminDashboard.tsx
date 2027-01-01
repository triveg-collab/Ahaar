import { useEffect, useState } from 'react';
import {
  BarChart3,
  Bell,
  Boxes,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  Edit3,
  ExternalLink,
  FileSpreadsheet,
  FolderTree,
  HeadphonesIcon,
  KeyRound,
  LayoutDashboard,
  Lock,
  Mail,
  MapPin,
  Package,
  Plus,
  RefreshCw,
  Send,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Trash2,
  Truck,
  Unlink,
  Upload,
  Users,
  AlertCircle,
  AlertTriangle,
} from 'lucide-react';
import { STUDIO_IMAGE_OPTIONS } from '../data/seedCatalog.ts';
import { useStore } from '../context/StoreContext.tsx';
import {
  authFetch,
  connectGoogleWorkspace,
  formatFirebaseAuthError,
  getWorkspaceAccessToken,
  safeParseJson,
} from '../lib/firebase.ts';
import {
  createAhaarOrdersSpreadsheet,
  syncOrderRowWithAccessToken,
  WorkspaceAuthExpiredError,
} from '../lib/googleWorkspaceSheets.ts';
import {
  assignOrderToPartnerAdmin,
  deleteAdminGoogleSheetsConfig,
  deleteCategoryDoc,
  deleteDeliveryAreaDoc,
  deleteProductDoc,
  fetchAdminGoogleSheetsConfig,
  fetchAllOrdersAdmin,
  fetchAllSupportTicketsAdmin,
  fetchAllUsersAdmin,
  fetchDeliveryPartnersAdmin,
  fetchOrderLineItems,
  saveAdminGoogleSheetsConfig,
  saveCategoryDoc,
  saveDeliveryAreaDoc,
  saveDeliverySettingsDoc,
  saveProductDoc,
  seedFirestoreCatalogIfEmpty,
  updateOrderSheetsSyncAdmin,
  updateOrderStatusAdmin,
} from '../lib/firestoreStore.ts';
import {
  deliveryStatusToOrderStatus,
  getOrderSnapshot,
  isSafeGoogleMapsUrl,
  isValidCoordinates,
  orderStatusToDeliveryStatus,
  resolveOrderDeliveryStatus,
} from '../lib/location.ts';
import { formatINR } from '../lib/pricing.ts';
import type {
  Category,
  DeliveryArea,
  DeliveryPartner,
  DeliverySettings,
  DeliveryStatus,
  GoogleSheetsConfig,
  Order,
  OrderItem,
  OrderStatus,
  PaymentStatus,
  Product,
  SheetsSyncStatus,
  SupportTicket,
  UserProfile,
} from '../types/ahar.ts';
import { AdminAnalyticsSection } from './admin/AdminAnalyticsSection.tsx';
import {
  AdminCustomersSection,
  AdminPaymentsSection,
} from './admin/AdminCustomersPaymentsSection.tsx';
import { AdminDeliveryPartnersSection } from './admin/AdminDeliveryPartnersSection.tsx';
import { AdminInventorySection } from './admin/AdminInventorySection.tsx';
import { AdminOverviewSection } from './admin/AdminOverviewSection.tsx';
import { AdminSupportSection } from './admin/AdminSupportSection.tsx';
import { AuthErrorAlert, GoogleMark } from './AuthModal.tsx';
import { DashboardLayout, type DashboardNavItem } from './dashboard/DashboardLayout.tsx';
import { NotificationsPanel } from './dashboard/NotificationsPanel.tsx';
import { ProductImage } from './ProductImage.tsx';

type AdminTab =
  | 'overview'
  | 'analytics'
  | 'products'
  | 'categories'
  | 'inventory'
  | 'orders'
  | 'customers'
  | 'payments'
  | 'partners'
  | 'delivery'
  | 'areas'
  | 'settings'
  | 'support'
  | 'notifications';

const PRESET_QUANTITIES = ['250 g', '500 g', '750 g', '1 kg', '2 kg', '5 kg'];

// Shared high-contrast light + dark mode design tokens for the Admin Panel
const ADMIN_CARD =
  'bg-white dark:bg-[#171E18] border border-[#E5E7EB] dark:border-[#2B362C] rounded-2xl retail-card-shadow';
const ADMIN_INPUT =
  'w-full px-3 py-2 text-sm border border-[#E5E7EB] dark:border-[#2B362C] rounded-lg bg-[#F9FAFB] dark:bg-[#1C241E] text-[#111827] dark:text-white placeholder:text-[#9CA3AF] dark:placeholder:text-[#6B7280] focus:outline-none focus:border-[#1E4631] dark:focus:border-[#74B88B] transition-colors';
const ADMIN_SELECT =
  'px-3 py-2 text-xs font-semibold border border-[#E5E7EB] dark:border-[#2B362C] rounded-lg bg-[#F9FAFB] dark:bg-[#1C241E] text-[#111827] dark:text-white focus:outline-none focus:border-[#1E4631] dark:focus:border-[#74B88B] cursor-pointer';
const ADMIN_LABEL =
  'block text-xs font-semibold text-[#111827] dark:text-[#E5E7EB] mb-1';
const ADMIN_HEADING =
  'text-[#111827] dark:text-white font-bold tracking-tight';
const ADMIN_MUTED = 'text-[#4B5563] dark:text-[#9CA3AF]';
const ADMIN_BTN_PRIMARY =
  'inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-[#1E4631] hover:bg-[#153323] text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer disabled:opacity-60';
const ADMIN_BTN_SECONDARY =
  'inline-flex items-center justify-center gap-2 px-4 py-2 border border-[#E5E7EB] dark:border-[#2B362C] bg-white dark:bg-[#1C241E] text-xs font-semibold text-[#111827] dark:text-[#F3F4F6] rounded-lg hover:border-[#1E4631] dark:hover:border-[#74B88B] hover:bg-[#F9FAFB] dark:hover:bg-[#223027] transition-colors cursor-pointer disabled:opacity-60';

function slugifyId(val: string): string {
  const clean = val
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
  return clean || `item-${Date.now()}`;
}

function uniqueId(base: string, existingIds: Set<string>): string {
  if (!existingIds.has(base)) return base;
  const suffix = Math.random().toString(36).slice(2, 6);
  return `${base.slice(0, 70)}-${suffix}`;
}

function formatFriendlyError(err: unknown, fallback: string): string {
  const raw = err instanceof Error ? err.message : fallback;
  if (raw.startsWith('{') && raw.includes('"error"')) {
    try {
      const parsed = JSON.parse(raw) as { error?: string };
      if (parsed.error) return parsed.error;
    } catch {
      // fall through
    }
  }
  return raw || fallback;
}

async function compressImageFileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image format.'));
      img.onload = () => {
        const maxDim = 640;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const ratio = Math.min(maxDim / width, maxDim / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context unavailable.'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const qualities = [0.8, 0.65, 0.5, 0.38];
        for (const q of qualities) {
          const dataUrl = canvas.toDataURL('image/jpeg', q);
          if (dataUrl.length <= 340000) {
            resolve(dataUrl);
            return;
          }
        }
        reject(
          new Error(
            'Selected image is too large. Please choose a smaller photo or a studio image.',
          ),
        );
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

function InlineErrorAlert({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <div
      role="alert"
      className="p-3.5 bg-[#FEF2F2] dark:bg-[#2C1616] border border-[#FECACA] dark:border-[#7F1D1D] rounded-xl text-xs sm:text-sm text-[#991B1B] dark:text-[#FCA5A5] flex items-start gap-2.5"
    >
      <AlertCircle className="w-4 h-4 text-[#DC2626] dark:text-[#F87171] shrink-0 mt-0.5" />
      <span className="leading-relaxed">{message}</span>
    </div>
  );
}

export function AdminDashboard({ onBackToStore }: { onBackToStore?: () => void } = {}) {
  const {
    user,
    isAdmin,
    adminOtpVerified,
    adminOtpToken,
    emailOtpConfigured,
    emailMode,
    authError,
    signIn,
    retryAccess,
    requestAdminOtp,
    verifyAdminOtp,
    lockAdminSession,
    signOutUser,
    categories,
    products,
    deliveryAreas,
    settings,
    isSeededInDb,
    integrations,
    notifications,
    notificationsLoading,
    unreadNotificationCount,
    markNotificationAsRead,
    markAllNotificationsAsRead,
    refreshCatalog,
  } = useStore();

  const [otpInput, setOtpInput] = useState('');
  const [otpRequested, setOtpRequested] = useState(false);
  const [otpMessage, setOtpMessage] = useState<string | null>(null);
  const [otpError, setOtpError] = useState<string | null>(null);
  const [otpBusy, setOtpBusy] = useState(false);

  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [errorNotice, setErrorNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Orders & directory state
  const [orders, setOrders] = useState<Order[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(false);
  const [usersList, setUsersList] = useState<UserProfile[]>([]);
  const [partners, setPartners] = useState<DeliveryPartner[]>([]);
  const [supportTickets, setSupportTickets] = useState<SupportTicket[]>([]);
  const [assigningOrderId, setAssigningOrderId] = useState<string | null>(null);
  const [orderItemsMap, setOrderItemsMap] = useState<Record<string, OrderItem[]>>({});
  const [deliveryStatusFilter, setDeliveryStatusFilter] = useState<'All' | DeliveryStatus>('All');
  const [groupByArea, setGroupByArea] = useState(false);
  const [syncingSheetsOrderId, setSyncingSheetsOrderId] = useState<string | null>(null);
  const [batchSyncingSheets, setBatchSyncingSheets] = useState(false);
  const [sheetsConfig, setSheetsConfig] = useState<GoogleSheetsConfig | null>(null);
  const [loadingSheetsConfig, setLoadingSheetsConfig] = useState(false);
  const [workspaceConnected, setWorkspaceConnected] = useState(false);
  const [creatingSheet, setCreatingSheet] = useState(false);
  const [copiedSheetLink, setCopiedSheetLink] = useState(false);
  const [sheetConfirmModal, setSheetConfirmModal] = useState<'replace' | 'unlink' | null>(null);

  // Product editor state
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [isNewProduct, setIsNewProduct] = useState(false);
  const [customOptionInput, setCustomOptionInput] = useState('');

  // Category editor state
  const [catForm, setCatForm] = useState<Category>({
    id: '',
    name: '',
    slug: '',
    description: '',
    sortOrder: 1,
    isActive: true,
  });
  const [editingCatId, setEditingCatId] = useState<string | null>(null);

  // Delivery area editor state
  const [areaForm, setAreaForm] = useState<DeliveryArea>({
    id: '',
    name: '',
    city: 'Visakhapatnam',
    pincode: '',
    aliases: [],
    deliverySlot: 'Tomorrow Evening',
    isActive: true,
  });
  const [areaAliasesInput, setAreaAliasesInput] = useState('');
  const [editingAreaId, setEditingAreaId] = useState<string | null>(null);

  // Settings editor state
  const [settingsForm, setSettingsForm] = useState<DeliverySettings>(settings);

  useEffect(() => {
    setSettingsForm(settings);
  }, [settings]);

  const loadOrders = async () => {
    if (!isAdmin) return;
    setLoadingOrders(true);
    setErrorNotice(null);
    try {
      const list = await fetchAllOrdersAdmin();
      setOrders(list);
    } catch (err) {
      setErrorNotice(formatFriendlyError(err, 'Could not load orders.'));
    } finally {
      setLoadingOrders(false);
    }
  };

  const loadSheetsConfig = async () => {
    if (!isAdmin) return;
    setLoadingSheetsConfig(true);
    try {
      const cfg = await fetchAdminGoogleSheetsConfig();
      setSheetsConfig(cfg);
      setWorkspaceConnected(Boolean(getWorkspaceAccessToken()));
    } catch {
      // Non-fatal if admin hasn't linked a spreadsheet yet
    } finally {
      setLoadingSheetsConfig(false);
    }
  };

  const loadDirectoryData = async () => {
    if (!isAdmin) return;
    const [uRes, pRes, tRes] = await Promise.allSettled([
      fetchAllUsersAdmin(),
      fetchDeliveryPartnersAdmin(),
      fetchAllSupportTicketsAdmin(),
    ]);
    if (uRes.status === 'fulfilled') setUsersList(uRes.value);
    if (pRes.status === 'fulfilled') setPartners(pRes.value);
    if (tRes.status === 'fulfilled') setSupportTickets(tRes.value);
  };

  useEffect(() => {
    if (isAdmin && adminOtpVerified) {
      void loadSheetsConfig();
      void loadOrders();
      void loadDirectoryData();
    }
  }, [isAdmin, adminOtpVerified]);

  useEffect(() => {
    if (
      isAdmin &&
      adminOtpVerified &&
      (activeTab === 'orders' ||
        activeTab === 'delivery' ||
        activeTab === 'overview' ||
        activeTab === 'analytics' ||
        activeTab === 'payments' ||
        activeTab === 'customers')
    ) {
      void loadOrders();
    }
    if (
      isAdmin &&
      adminOtpVerified &&
      (activeTab === 'customers' || activeTab === 'partners' || activeTab === 'support' || activeTab === 'overview')
    ) {
      void loadDirectoryData();
    }
  }, [isAdmin, adminOtpVerified, activeTab]);

  const flashSuccess = (msg: string) => {
    setErrorNotice(null);
    setStatusNotice(msg);
    setTimeout(() => setStatusNotice(null), 4000);
  };

  if (!user || !isAdmin) {
    return (
      <div className="max-w-lg mx-auto px-4 sm:px-6 py-16">
        <div className={`${ADMIN_CARD} p-8 text-center space-y-5`}>
          <Lock className="w-9 h-9 text-[#1E4631] dark:text-[#74B88B] mx-auto" />
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.06em] text-[#1E4631] dark:text-[#74B88B] mb-1">
              Private Access
            </p>
            <h1 className={`text-2xl ${ADMIN_HEADING}`}>Authorized Personnel Only</h1>
          </div>
          <p className={`text-sm ${ADMIN_MUTED} leading-relaxed`}>
            {!user
              ? 'Sign in with your authorized Google account to continue to verification.'
              : 'This account does not have permission to access store administration.'}
          </p>
          <AuthErrorAlert error={authError} />
          <div className="flex flex-wrap justify-center gap-3">
            {!user ? (
              <button
                type="button"
                onClick={signIn}
                className="inline-flex items-center justify-center gap-2.5 px-6 h-11 bg-[#111827] dark:bg-[#1E4631] text-white text-sm font-semibold rounded-xl hover:bg-[#1E4631] dark:hover:bg-[#153323] cursor-pointer transition-colors"
              >
                <span className="w-5 h-5 rounded-full bg-white flex items-center justify-center shrink-0">
                  <GoogleMark />
                </span>
                <span>Continue with Google</span>
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={retryAccess}
                  className="px-5 h-11 bg-[#1E4631] text-white text-sm font-semibold rounded-lg hover:bg-[#153323] cursor-pointer transition-colors"
                >
                  Retry Access
                </button>
                <button
                  type="button"
                  onClick={signOutUser}
                  className={`${ADMIN_BTN_SECONDARY} h-11 px-5 text-sm`}
                >
                  Switch Account
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    );
  }

  if (!adminOtpVerified) {
    const handleSendOtp = async () => {
      setOtpBusy(true);
      setOtpError(null);
      setOtpMessage(null);
      try {
        const res = await requestAdminOtp();
        setOtpRequested(true);
        setOtpMessage(res.message);
      } catch (err) {
        setOtpError(formatFriendlyError(err, 'Unable to send OTP.'));
      } finally {
        setOtpBusy(false);
      }
    };

    const handleVerifyOtp = async (e: React.FormEvent) => {
      e.preventDefault();
      setOtpBusy(true);
      setOtpError(null);
      try {
        await verifyAdminOtp(otpInput.trim());
        setOtpInput('');
      } catch (err) {
        setOtpError(formatFriendlyError(err, 'Verification failed.'));
      } finally {
        setOtpBusy(false);
      }
    };

    const emailProviderLabel =
      emailMode === 'resend'
        ? 'Resend Email'
        : emailMode === 'smtp'
          ? 'SMTP Mail Server'
          : emailMode === 'n8n'
            ? 'n8n Email Webhook'
            : 'your authorized Gmail';

    return (
      <div className="max-w-md mx-auto px-4 sm:px-6 py-16">
        <div className={`${ADMIN_CARD} p-8 space-y-6`}>
          <div className="text-center space-y-2">
            <KeyRound className="w-9 h-9 text-[#1E4631] dark:text-[#74B88B] mx-auto" />
            <p className="text-xs font-semibold uppercase tracking-[0.06em] text-[#1E4631] dark:text-[#74B88B]">
              Two-Step Admin Verification
            </p>
            <h1 className={`text-2xl ${ADMIN_HEADING}`}>Verify Email OTP</h1>
            <p className={`text-xs ${ADMIN_MUTED} leading-relaxed`}>
              We send a real 6-digit verification code directly to your inbox via{' '}
              {emailProviderLabel}. The code is never shown on screen.
            </p>
          </div>

          <InlineErrorAlert message={otpError} />

          {otpMessage && (
            <div className="p-4 bg-[#E8F2EA] dark:bg-[#19261D] border border-[#BBF7D0] dark:border-[#1E5631] rounded-xl text-xs text-[#111827] dark:text-[#F3F4F6] space-y-1.5">
              <p className="font-semibold text-[#1E4631] dark:text-[#74B88B]">
                Real Verification Code Sent
              </p>
              <p className={`leading-relaxed ${ADMIN_MUTED}`}>{otpMessage}</p>
            </div>
          )}

          <button
            type="button"
            disabled={otpBusy}
            onClick={handleSendOtp}
            className={`${ADMIN_BTN_SECONDARY} w-full py-2.5`}
          >
            <Mail className="w-4 h-4 text-[#1E4631] dark:text-[#74B88B]" />
            <span>
              {otpBusy && !otpInput
                ? 'Sending Real OTP...'
                : otpRequested
                  ? 'Resend Real 6-Digit Email OTP'
                  : 'Send Real 6-Digit Email OTP'}
            </span>
          </button>

          <form onSubmit={handleVerifyOtp} className="space-y-4">
            <div>
              <label htmlFor="admin-otp-input" className={ADMIN_LABEL}>
                6-Digit Verification Code
              </label>
              <input
                id="admin-otp-input"
                type="text"
                inputMode="numeric"
                maxLength={6}
                required
                value={otpInput}
                onChange={(e) => setOtpInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="Enter 6-digit code"
                className={`${ADMIN_INPUT} text-center font-mono text-lg tracking-[0.35em] py-2.5`}
              />
            </div>

            <button
              type="submit"
              disabled={otpBusy || otpInput.length !== 6}
              className={`${ADMIN_BTN_PRIMARY} w-full py-3 text-sm`}
            >
              {otpBusy ? 'Verifying...' : 'Verify & Unlock Admin'}
            </button>
          </form>

          <div className="pt-2 border-t border-[#E5E7EB] dark:border-[#2B362C] text-center">
            <button
              type="button"
              onClick={signOutUser}
              className={`text-xs ${ADMIN_MUTED} hover:text-[#111827] dark:hover:text-white underline underline-offset-4 cursor-pointer`}
            >
              Sign out
            </button>
          </div>
        </div>
      </div>
    );
  }

  const startNewProduct = () => {
    const defaultCat = categories[0];
    setErrorNotice(null);
    setIsNewProduct(true);
    setEditingProduct({
      id: '',
      name: '',
      teluguName: '',
      categoryId: defaultCat?.id || 'daily-staples',
      categoryName: defaultCat?.name || 'Daily Staples',
      pricePerKg: 50,
      stockKg: 25,
      isAvailable: true,
      isPopular: false,
      imageUrl: STUDIO_IMAGE_OPTIONS[0].url,
      quantityOptions: ['250 g', '500 g', '750 g', '1 kg', '2 kg'],
      allowCustomQuantity: true,
      unitLabel: 'kg',
      description: '',
    });
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProduct) return;
    setErrorNotice(null);

    const trimmedName = editingProduct.name.trim();
    if (!trimmedName) {
      setErrorNotice('Please enter a product name.');
      return;
    }
    const priceNum = Number(editingProduct.pricePerKg);
    if (!Number.isFinite(priceNum) || priceNum < 1 || priceNum > 100000) {
      setErrorNotice('Price per kg must be between ₹1 and ₹1,00,000.');
      return;
    }
    const stockNum = Number(editingProduct.stockKg);
    if (!Number.isFinite(stockNum) || stockNum < 0 || stockNum > 100000) {
      setErrorNotice('Stock must be between 0 and 1,00,000 kg.');
      return;
    }
    const cat = categories.find((c) => c.id === editingProduct.categoryId);
    if (!cat) {
      setErrorNotice('Please select a valid category.');
      return;
    }

    setBusy(true);
    try {
      const existingIds = new Set(products.map((p) => p.id));
      const id = isNewProduct
        ? uniqueId(slugifyId(editingProduct.id || trimmedName), existingIds)
        : editingProduct.id;

      await saveProductDoc(
        {
          ...editingProduct,
          id,
          name: trimmedName,
          pricePerKg: priceNum,
          stockKg: stockNum,
          categoryId: cat.id,
          categoryName: cat.name,
          quantityOptions:
            editingProduct.quantityOptions.length > 0
              ? editingProduct.quantityOptions
              : ['500 g', '1 kg'],
        },
        isNewProduct,
      );
      await refreshCatalog();
      setEditingProduct(null);
      flashSuccess(`Saved "${trimmedName}".`);
    } catch (err) {
      setErrorNotice(formatFriendlyError(err, 'Failed to save product.'));
    } finally {
      setBusy(false);
    }
  };

  const handleToggleAvailability = async (product: Product) => {
    setBusy(true);
    setErrorNotice(null);
    try {
      await saveProductDoc({ ...product, isAvailable: !product.isAvailable }, false);
      await refreshCatalog();
      flashSuccess(
        `${product.name} marked ${!product.isAvailable ? 'available' : 'unavailable'}.`,
      );
    } catch (err) {
      setErrorNotice(formatFriendlyError(err, 'Update failed.'));
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteProduct = async (product: Product) => {
    setBusy(true);
    setErrorNotice(null);
    try {
      await deleteProductDoc(product.id);
      if (editingProduct?.id === product.id) {
        setEditingProduct(null);
      }
      await refreshCatalog();
      flashSuccess(`Deleted "${product.name}".`);
    } catch (err) {
      setErrorNotice(formatFriendlyError(err, 'Delete failed.'));
    } finally {
      setBusy(false);
    }
  };

  const handlePhotoUpload = async (file: File | undefined) => {
    if (!file || !editingProduct) return;
    setErrorNotice(null);
    try {
      const compressed = await compressImageFileToDataUrl(file);
      setEditingProduct({ ...editingProduct, imageUrl: compressed });
    } catch (err) {
      setErrorNotice(formatFriendlyError(err, 'Failed to process image.'));
    }
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorNotice(null);
    const trimmedName = catForm.name.trim();
    if (!trimmedName) {
      setErrorNotice('Please enter a category name.');
      return;
    }
    setBusy(true);
    try {
      const isNew = !editingCatId;
      const baseSlug = slugifyId(catForm.slug || trimmedName);
      const existingIds = new Set(categories.map((c) => c.id));
      const slug = isNew ? uniqueId(baseSlug, existingIds) : baseSlug;
      const id = editingCatId || slug;
      await saveCategoryDoc(
        {
          ...catForm,
          id,
          name: trimmedName,
          slug,
          sortOrder: Math.min(1000, Math.max(0, Number(catForm.sortOrder) || 0)),
        },
        isNew,
      );
      await refreshCatalog();
      setCatForm({
        id: '',
        name: '',
        slug: '',
        description: '',
        sortOrder: categories.length + 1,
        isActive: true,
      });
      setEditingCatId(null);
      flashSuccess('Category saved.');
    } catch (err) {
      setErrorNotice(formatFriendlyError(err, 'Failed to save category.'));
    } finally {
      setBusy(false);
    }
  };

  const handleSaveArea = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorNotice(null);
    const trimmedName = areaForm.name.trim();
    if (!trimmedName) {
      setErrorNotice('Please enter a neighborhood name.');
      return;
    }
    setBusy(true);
    try {
      const isNew = !editingAreaId;
      const existingIds = new Set(deliveryAreas.map((a) => a.id));
      const id = editingAreaId || uniqueId(slugifyId(trimmedName), existingIds);
      const parsedAliases = areaAliasesInput
        .split(',')
        .map((a) => a.trim())
        .filter(Boolean)
        .slice(0, 10);
      await saveDeliveryAreaDoc(
        {
          ...areaForm,
          id,
          name: trimmedName,
          pincode: (areaForm.pincode || '').slice(0, 12),
          aliases: parsedAliases,
        },
        isNew,
      );
      await refreshCatalog();
      setAreaForm({
        id: '',
        name: '',
        city: 'Visakhapatnam',
        pincode: '',
        aliases: [],
        deliverySlot: 'Tomorrow Evening',
        isActive: true,
      });
      setAreaAliasesInput('');
      setEditingAreaId(null);
      flashSuccess('Delivery area saved.');
    } catch (err) {
      setErrorNotice(formatFriendlyError(err, 'Failed to save delivery area.'));
    } finally {
      setBusy(false);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrorNotice(null);
    try {
      await saveDeliverySettingsDoc(settingsForm);
      await refreshCatalog();
      flashSuccess('Delivery charges and store settings updated.');
    } catch (err) {
      setErrorNotice(formatFriendlyError(err, 'Failed to save settings.'));
    } finally {
      setBusy(false);
    }
  };

  const handleOrderStatusChange = async (orderId: string, nextStatus: OrderStatus) => {
    setErrorNotice(null);
    const nextDeliveryStatus = orderStatusToDeliveryStatus(nextStatus);
    try {
      await updateOrderStatusAdmin(orderId, {
        orderStatus: nextStatus,
        deliveryStatus: nextDeliveryStatus,
      });
      setOrders((prev) =>
        prev.map((o) =>
          o.id === orderId
            ? { ...o, orderStatus: nextStatus, deliveryStatus: nextDeliveryStatus }
            : o,
        ),
      );
      flashSuccess('Order status updated.');
    } catch (err) {
      setErrorNotice(formatFriendlyError(err, 'Failed to update status.'));
    }
  };

  const handleDeliveryStatusChange = async (
    orderId: string,
    nextDeliveryStatus: DeliveryStatus,
  ) => {
    setErrorNotice(null);
    const nextOrderStatus = deliveryStatusToOrderStatus(nextDeliveryStatus);
    try {
      await updateOrderStatusAdmin(orderId, {
        deliveryStatus: nextDeliveryStatus,
        orderStatus: nextOrderStatus,
      });
      setOrders((prev) =>
        prev.map((o) =>
          o.id === orderId
            ? { ...o, deliveryStatus: nextDeliveryStatus, orderStatus: nextOrderStatus }
            : o,
        ),
      );
      flashSuccess(`Delivery status set to ${nextDeliveryStatus}.`);
    } catch (err) {
      setErrorNotice(formatFriendlyError(err, 'Failed to update delivery status.'));
    }
  };

  const handleAssignPartner = async (orderId: string, partnerId: string) => {
    const partner = partners.find((p) => p.id === partnerId);
    if (!partner) return;
    setAssigningOrderId(orderId);
    setErrorNotice(null);
    try {
      const tomorrow = new Date(Date.now() + 86400000);
      const isoDate = `${tomorrow.getFullYear()}-${String(tomorrow.getMonth() + 1).padStart(2, '0')}-${String(tomorrow.getDate()).padStart(2, '0')}`;
      await assignOrderToPartnerAdmin(orderId, partner, isoDate);
      setOrders((prev) =>
        prev.map((o) =>
          o.id === orderId
            ? {
                ...o,
                assignedPartnerId: partner.id,
                assignedPartnerUid: partner.uid || '',
                assignedPartnerEmail: partner.email.toLowerCase(),
                assignedPartnerName: partner.name,
                assignedPartnerActive: partner.isActive,
                deliveryDate: isoDate,
                deliveryStatus: 'Assigned',
                orderStatus: 'confirmed',
              }
            : o,
        ),
      );
      flashSuccess(`Order assigned to ${partner.name}.`);
    } catch (err) {
      setErrorNotice(formatFriendlyError(err, 'Failed to assign delivery partner.'));
    } finally {
      setAssigningOrderId(null);
    }
  };

  const handlePaymentStatusChange = async (
    orderId: string,
    nextPaymentStatus: PaymentStatus,
  ) => {
    const current = orders.find((o) => o.id === orderId);
    if (nextPaymentStatus === 'paid' && current?.paymentStatus !== 'paid') {
      setErrorNotice(
        'Payment status can only become Paid after verified payment gateway confirmation.',
      );
      return;
    }
    setErrorNotice(null);
    try {
      await updateOrderStatusAdmin(orderId, { paymentStatus: nextPaymentStatus });
      setOrders((prev) =>
        prev.map((o) =>
          o.id === orderId ? { ...o, paymentStatus: nextPaymentStatus } : o,
        ),
      );
      flashSuccess('Payment status updated.');
    } catch (err) {
      setErrorNotice(formatFriendlyError(err, 'Failed to update payment status.'));
    }
  };

  const handleResendWebhook = async (orderId: string) => {
    setErrorNotice(null);
    try {
      const headers: Record<string, string> = {};
      if (adminOtpToken) {
        headers['X-Admin-OTP-Token'] = adminOtpToken;
      }
      const res = await authFetch(`/api/orders/${orderId}/resend-webhook`, {
        method: 'POST',
        headers,
      });
      const { data, isJson } = await safeParseJson<{
        n8nStatus?: 'sent' | 'not_configured' | 'failed';
        error?: string;
      }>(res);
      if (!res.ok || !isJson || !data?.n8nStatus) {
        throw new Error(data?.error || 'Webhook trigger failed.');
      }
      const nextN8nStatus = data.n8nStatus;
      await updateOrderStatusAdmin(orderId, { n8nStatus: nextN8nStatus });
      setOrders((prev) =>
        prev.map((o) => (o.id === orderId ? { ...o, n8nStatus: nextN8nStatus } : o)),
      );
      flashSuccess(`n8n WhatsApp webhook status: ${nextN8nStatus}`);
    } catch (err) {
      setErrorNotice(formatFriendlyError(err, 'Webhook failed.'));
    }
  };

  const handleConnectAndCreateSheet = async () => {
    setErrorNotice(null);
    setCreatingSheet(true);
    try {
      const { user: wsUser, accessToken } = await connectGoogleWorkspace();
      setWorkspaceConnected(true);
      const created = await createAhaarOrdersSpreadsheet(
        accessToken,
        wsUser.email || user.email || '',
      );
      await saveAdminGoogleSheetsConfig(created);
      setSheetsConfig(created);
      setSheetConfirmModal(null);
      flashSuccess('Created your AHAAR Orders Google Spreadsheet with all 8 columns.');
    } catch (err) {
      setErrorNotice(formatFirebaseAuthError(err));
    } finally {
      setCreatingSheet(false);
    }
  };

  const handleReconnectWorkspace = async () => {
    setErrorNotice(null);
    setCreatingSheet(true);
    try {
      await connectGoogleWorkspace();
      setWorkspaceConnected(true);
      flashSuccess('Connected to Google Sheets. Ready to sync orders.');
    } catch (err) {
      setErrorNotice(formatFirebaseAuthError(err));
    } finally {
      setCreatingSheet(false);
    }
  };

  const handleUnlinkSheet = async () => {
    setErrorNotice(null);
    setCreatingSheet(true);
    try {
      await deleteAdminGoogleSheetsConfig();
      setSheetsConfig(null);
      setSheetConfirmModal(null);
      flashSuccess('Unlinked spreadsheet from AHAAR (the file remains safe in your Google Drive).');
    } catch (err) {
      setErrorNotice(formatFriendlyError(err, 'Could not unlink spreadsheet.'));
    } finally {
      setCreatingSheet(false);
    }
  };

  const handleCopySheetLink = async () => {
    if (!sheetsConfig?.spreadsheetUrl) return;
    try {
      await navigator.clipboard.writeText(sheetsConfig.spreadsheetUrl);
      setCopiedSheetLink(true);
      setTimeout(() => setCopiedSheetLink(false), 2500);
    } catch {
      setErrorNotice('Could not copy link automatically. Please select and copy the URL directly.');
    }
  };

  const handleSyncOrderToSheets = async (orderId: string) => {
    setErrorNotice(null);
    setSyncingSheetsOrderId(orderId);
    try {
      const targetOrder = orders.find((o) => o.id === orderId);
      const wsToken = getWorkspaceAccessToken();

      // Primary path when admin has connected Google Sheets in this session
      if (sheetsConfig && wsToken && targetOrder) {
        try {
          const result = await syncOrderRowWithAccessToken(wsToken, sheetsConfig, targetOrder);
          const nextAttempts = Math.min(1000, Number(targetOrder.sheetsSyncAttempts || 0) + 1);
          const nextFields = {
            sheetsSyncStatus: result.status,
            sheetsSyncedAt: result.syncedAt,
            sheetsSyncError: result.error,
            sheetsSyncAttempts: nextAttempts,
            sheetsRowNumber: result.rowNumber,
          };
          await updateOrderSheetsSyncAdmin(orderId, nextFields);
          setOrders((prev) =>
            prev.map((o) => (o.id === orderId ? { ...o, ...nextFields } : o)),
          );
          flashSuccess(
            result.duplicatePrevented
              ? `Order already present in Google Sheets${result.rowNumber ? ` (Row ${result.rowNumber})` : ''} — duplicate prevented.`
              : `Order synced to Google Sheets${result.rowNumber ? ` (Row ${result.rowNumber})` : ''}.`,
          );
          return;
        } catch (wsErr) {
          if (wsErr instanceof WorkspaceAuthExpiredError) {
            setWorkspaceConnected(false);
            throw wsErr;
          }
          const msg = wsErr instanceof Error ? wsErr.message : 'Google Sheets sync failed.';
          const nextAttempts = Math.min(1000, Number(targetOrder.sheetsSyncAttempts || 0) + 1);
          const failFields = {
            sheetsSyncStatus: 'FAILED' as SheetsSyncStatus,
            sheetsSyncedAt: '',
            sheetsSyncError: msg.slice(0, 240),
            sheetsSyncAttempts: nextAttempts,
            sheetsRowNumber: null,
          };
          await updateOrderSheetsSyncAdmin(orderId, failFields).catch(() => {});
          setOrders((prev) =>
            prev.map((o) => (o.id === orderId ? { ...o, ...failFields } : o)),
          );
          throw new Error(msg);
        }
      }

      // If admin has a linked sheet but needs a fresh session token, and server secrets aren't set, prompt cleanly
      if (sheetsConfig && !integrations.googleSheetsConfigured) {
        const { accessToken } = await connectGoogleWorkspace();
        setWorkspaceConnected(true);
        if (targetOrder) {
          const result = await syncOrderRowWithAccessToken(accessToken, sheetsConfig, targetOrder);
          const nextAttempts = Math.min(1000, Number(targetOrder.sheetsSyncAttempts || 0) + 1);
          const nextFields = {
            sheetsSyncStatus: result.status,
            sheetsSyncedAt: result.syncedAt,
            sheetsSyncError: result.error,
            sheetsSyncAttempts: nextAttempts,
            sheetsRowNumber: result.rowNumber,
          };
          await updateOrderSheetsSyncAdmin(orderId, nextFields);
          setOrders((prev) =>
            prev.map((o) => (o.id === orderId ? { ...o, ...nextFields } : o)),
          );
          flashSuccess(
            result.duplicatePrevented
              ? `Order already present in Google Sheets${result.rowNumber ? ` (Row ${result.rowNumber})` : ''} — duplicate prevented.`
              : `Order synced to Google Sheets${result.rowNumber ? ` (Row ${result.rowNumber})` : ''}.`,
          );
          return;
        }
      }

      // Fallback to server-side Service Account / Webhook endpoint
      const headers: Record<string, string> = {};
      if (adminOtpToken) {
        headers['X-Admin-OTP-Token'] = adminOtpToken;
      }
      const res = await authFetch(`/api/orders/${orderId}/sync-sheets`, {
        method: 'POST',
        headers,
      });
      const { data, isJson } = await safeParseJson<{
        sheetsSyncStatus?: SheetsSyncStatus;
        sheetsSyncedAt?: string;
        sheetsSyncError?: string;
        sheetsSyncAttempts?: number;
        sheetsRowNumber?: number | null;
        duplicatePrevented?: boolean;
        persisted?: boolean;
        error?: string;
      }>(res);
      if (!res.ok || !isJson || !data?.sheetsSyncStatus) {
        throw new Error(data?.error || 'Google Sheets sync failed.');
      }
      const nextFields = {
        sheetsSyncStatus: data.sheetsSyncStatus,
        sheetsSyncedAt: data.sheetsSyncedAt || '',
        sheetsSyncError: data.sheetsSyncError || '',
        sheetsSyncAttempts: Number(data.sheetsSyncAttempts || 0),
        sheetsRowNumber:
          typeof data.sheetsRowNumber === 'number' ? data.sheetsRowNumber : null,
      };
      if (!data.persisted) {
        await updateOrderSheetsSyncAdmin(orderId, nextFields).catch(() => {});
      }
      setOrders((prev) =>
        prev.map((o) => (o.id === orderId ? { ...o, ...nextFields } : o)),
      );
      if (nextFields.sheetsSyncStatus === 'SYNCED') {
        flashSuccess(
          data.duplicatePrevented
            ? `Order already present in Google Sheets${nextFields.sheetsRowNumber ? ` (Row ${nextFields.sheetsRowNumber})` : ''} — duplicate prevented.`
            : `Order synced to Google Sheets${nextFields.sheetsRowNumber ? ` (Row ${nextFields.sheetsRowNumber})` : ''}.`,
        );
      } else {
        setErrorNotice(
          nextFields.sheetsSyncError ||
            `Google Sheets sync status: ${nextFields.sheetsSyncStatus}`,
        );
      }
    } catch (err) {
      setErrorNotice(formatFriendlyError(err, 'Google Sheets sync failed.'));
    } finally {
      setSyncingSheetsOrderId(null);
    }
  };

  const handleBatchSyncSheets = async () => {
    setErrorNotice(null);
    setBatchSyncingSheets(true);
    try {
      // Use connected Google Workspace sheet when configured (prompting reconnect if token cleared)
      if (sheetsConfig && !integrations.googleSheetsConfigured) {
        let token = getWorkspaceAccessToken();
        if (!token) {
          const connected = await connectGoogleWorkspace();
          token = connected.accessToken;
          setWorkspaceConnected(true);
        }
        const unsynced = orders.filter((o) => o.sheetsSyncStatus !== 'SYNCED');
        if (unsynced.length === 0) {
          flashSuccess('All loaded orders are already synced to Google Sheets.');
          return;
        }
        let synced = 0;
        let failed = 0;
        for (const ord of unsynced) {
          try {
            const result = await syncOrderRowWithAccessToken(token, sheetsConfig, ord);
            const nextFields = {
              sheetsSyncStatus: result.status,
              sheetsSyncedAt: result.syncedAt,
              sheetsSyncError: result.error,
              sheetsSyncAttempts: Math.min(1000, Number(ord.sheetsSyncAttempts || 0) + 1),
              sheetsRowNumber: result.rowNumber,
            };
            await updateOrderSheetsSyncAdmin(ord.id, nextFields);
            setOrders((prev) =>
              prev.map((o) => (o.id === ord.id ? { ...o, ...nextFields } : o)),
            );
            synced += 1;
          } catch (rowErr) {
            if (rowErr instanceof WorkspaceAuthExpiredError) {
              setWorkspaceConnected(false);
              throw rowErr;
            }
            const msg = rowErr instanceof Error ? rowErr.message : 'Sync failed';
            const failFields = {
              sheetsSyncStatus: 'FAILED' as SheetsSyncStatus,
              sheetsSyncedAt: '',
              sheetsSyncError: msg.slice(0, 240),
              sheetsSyncAttempts: Math.min(1000, Number(ord.sheetsSyncAttempts || 0) + 1),
              sheetsRowNumber: null,
            };
            await updateOrderSheetsSyncAdmin(ord.id, failFields).catch(() => {});
            setOrders((prev) =>
              prev.map((o) => (o.id === ord.id ? { ...o, ...failFields } : o)),
            );
            failed += 1;
          }
        }
        flashSuccess(`Google Sheets sync complete: ${synced} synced, ${failed} failed.`);
        return;
      }

      const headers: Record<string, string> = {};
      if (adminOtpToken) {
        headers['X-Admin-OTP-Token'] = adminOtpToken;
      }
      const res = await authFetch('/api/orders/sync-sheets-batch', {
        method: 'POST',
        headers,
      });
      const { data, isJson } = await safeParseJson<{
        totalChecked?: number;
        synced?: number;
        failed?: number;
        pending?: number;
        skipped?: number;
        updates?: {
          orderId: string;
          sheetsSyncStatus: SheetsSyncStatus;
          sheetsSyncedAt: string;
          sheetsSyncError: string;
          sheetsSyncAttempts: number;
          sheetsRowNumber: number | null;
        }[];
        error?: string;
      }>(res);
      if (!res.ok || !isJson || !data) {
        throw new Error(data?.error || 'Batch Google Sheets sync failed.');
      }
      if (Array.isArray(data.updates) && data.updates.length > 0) {
        const updateMap = new Map(data.updates.map((u) => [u.orderId, u]));
        setOrders((prev) =>
          prev.map((o) => {
            const match = updateMap.get(o.id);
            return match ? { ...o, ...match } : o;
          }),
        );
      }
      flashSuccess(
        `Google Sheets batch sync: ${data.synced || 0} synced, ${data.failed || 0} failed, ${data.pending || 0} pending (${data.skipped || 0} already synced/skipped).`,
      );
    } catch (err) {
      setErrorNotice(formatFriendlyError(err, 'Batch Google Sheets sync failed.'));
    } finally {
      setBatchSyncingSheets(false);
    }
  };

  const renderGoogleSheetConnectionCard = () => (
    <div className={`${ADMIN_CARD} p-5 space-y-3`}>
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <FileSpreadsheet className="w-4 h-4 text-[#1E4631] dark:text-[#74B88B] shrink-0" aria-hidden="true" />
            <h3 className="text-sm font-bold text-[#111827] dark:text-white">
              AHAAR Orders Google Spreadsheet
            </h3>
            {sheetsConfig ? (
              <span className="px-2 py-0.5 rounded bg-[#E8F2EA] dark:bg-[#19261D] text-[#1E4631] dark:text-[#74B88B] text-[10.5px] font-semibold">
                {workspaceConnected ? 'Live Connected' : 'Linked (Reconnect to Sync)'}
              </span>
            ) : (
              <span className="px-2 py-0.5 rounded bg-[#FFFBEB] dark:bg-[#451A03]/50 text-[#B45309] dark:text-[#FCD34D] text-[10.5px] font-semibold">
                Not Created Yet
              </span>
            )}
          </div>

          {loadingSheetsConfig ? (
            <p className={`text-xs ${ADMIN_MUTED}`}>Checking linked spreadsheet...</p>
          ) : sheetsConfig ? (
            <div className="space-y-1">
              <p className={`text-xs ${ADMIN_MUTED}`}>
                Tab: <strong className="font-mono text-[#111827] dark:text-white">{sheetsConfig.tabName}</strong>
                {sheetsConfig.connectedByEmail ? ` · Owner: ${sheetsConfig.connectedByEmail}` : ''}
              </p>
              <a
                href={sheetsConfig.spreadsheetUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-mono text-[#1E4631] dark:text-[#74B88B] hover:underline break-all"
              >
                <span>{sheetsConfig.spreadsheetUrl}</span>
                <ExternalLink className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              </a>
            </div>
          ) : (
            <p className={`text-xs ${ADMIN_MUTED} leading-relaxed`}>
              Click below to connect your Google Drive and automatically create <strong>AHAAR Orders – Delivery Records</strong> with the exact 8 delivery columns. Your link is stored privately for verified admins only.
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {!sheetsConfig ? (
            <button
              type="button"
              disabled={creatingSheet}
              onClick={handleConnectAndCreateSheet}
              className="inline-flex items-center justify-center gap-2.5 px-4 py-2.5 bg-white dark:bg-[#1C241E] border border-[#D1D5DB] dark:border-[#2B362C] rounded-lg text-xs font-semibold text-[#111827] dark:text-white hover:border-[#1E4631] dark:hover:border-[#74B88B] transition-colors cursor-pointer disabled:opacity-60"
            >
              <GoogleMark className="w-4 h-4 shrink-0" />
              <span>
                {creatingSheet ? 'Creating Spreadsheet...' : 'Create AHAAR Sheet in Google Drive'}
              </span>
            </button>
          ) : (
            <>
              <a
                href={sheetsConfig.spreadsheetUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={ADMIN_BTN_PRIMARY}
              >
                <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Open Spreadsheet</span>
              </a>
              <button
                type="button"
                onClick={handleCopySheetLink}
                className={ADMIN_BTN_SECONDARY}
              >
                {copiedSheetLink ? (
                  <Check className="w-3.5 h-3.5 text-[#1E4631] dark:text-[#74B88B]" aria-hidden="true" />
                ) : (
                  <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                <span>{copiedSheetLink ? 'Copied' : 'Copy Link'}</span>
              </button>
              {!workspaceConnected && (
                <button
                  type="button"
                  disabled={creatingSheet}
                  onClick={handleReconnectWorkspace}
                  className={ADMIN_BTN_SECONDARY}
                >
                  <GoogleMark className="w-3.5 h-3.5 shrink-0" />
                  <span>{creatingSheet ? 'Connecting...' : 'Reconnect Google'}</span>
                </button>
              )}
              <button
                type="button"
                disabled={creatingSheet}
                onClick={() => setSheetConfirmModal('replace')}
                className={ADMIN_BTN_SECONDARY}
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>New Sheet</span>
              </button>
              <button
                type="button"
                disabled={creatingSheet}
                onClick={() => setSheetConfirmModal('unlink')}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 border border-[#FECACA] dark:border-[#7F1D1D] bg-[#FEF2F2] dark:bg-[#2C1616] text-xs font-semibold text-[#DC2626] dark:text-[#FCA5A5] rounded-lg hover:bg-[#FEE2E2] dark:hover:bg-[#3A1C1C] transition-colors cursor-pointer disabled:opacity-60"
              >
                <Unlink className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Unlink</span>
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );

  const renderSheetsStatusBadge = (ord: Order) => {
    const status: SheetsSyncStatus = ord.sheetsSyncStatus || 'PENDING';
    if (status === 'SYNCED') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#E8F2EA] dark:bg-[#19261D] text-[#1E4631] dark:text-[#74B88B] text-[10.5px] font-semibold">
          <FileSpreadsheet className="w-3 h-3" aria-hidden="true" />
          <span>
            Sheet: Synced{ord.sheetsRowNumber ? ` (Row ${ord.sheetsRowNumber})` : ''}
          </span>
        </span>
      );
    }
    if (status === 'FAILED') {
      return (
        <span
          title={ord.sheetsSyncError || 'Sync failed'}
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#FEF2F2] dark:bg-[#2C1616] text-[#DC2626] dark:text-[#FCA5A5] text-[10.5px] font-semibold"
        >
          <FileSpreadsheet className="w-3 h-3" aria-hidden="true" />
          <span>
            Sheet: Failed{ord.sheetsSyncAttempts ? ` (${ord.sheetsSyncAttempts}x)` : ''}
          </span>
        </span>
      );
    }
    return (
      <span
        title={ord.sheetsSyncError || 'Waiting for Google Sheets sync'}
        className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#FFFBEB] dark:bg-[#451A03]/50 text-[#B45309] dark:text-[#FCD34D] text-[10.5px] font-semibold"
      >
        <FileSpreadsheet className="w-3 h-3" aria-hidden="true" />
        <span>Sheet: Pending</span>
      </span>
    );
  };

  const loadOrderItems = async (orderId: string) => {
    if (orderItemsMap[orderId]) return;
    setErrorNotice(null);
    try {
      const items = await fetchOrderLineItems(orderId);
      setOrderItemsMap((prev) => ({ ...prev, [orderId]: items }));
    } catch (err) {
      setErrorNotice(formatFriendlyError(err, 'Could not load order items.'));
    }
  };

  const lowStockCount = products.filter((p) => p.isAvailable && Number(p.stockKg || 0) <= 5).length;
  const openTicketsCount = supportTickets.filter((t) => t.status !== 'resolved').length;
  const activePartners = partners.filter((p) => p.isActive);

  const navItems: DashboardNavItem[] = [
    { id: 'overview', label: 'Overview', icon: <LayoutDashboard className="w-4 h-4" />, group: 'Overview' },
    { id: 'analytics', label: 'Sales Reports', icon: <BarChart3 className="w-4 h-4" />, group: 'Overview' },
    { id: 'products', label: 'Products', icon: <ShoppingBag className="w-4 h-4" />, badge: products.length, group: 'Catalog' },
    { id: 'categories', label: 'Categories', icon: <FolderTree className="w-4 h-4" />, badge: categories.length, group: 'Catalog' },
    { id: 'inventory', label: 'Inventory', icon: <Boxes className="w-4 h-4" />, badge: lowStockCount || undefined, group: 'Catalog' },
    { id: 'orders', label: 'Orders', icon: <Package className="w-4 h-4" />, badge: orders.length || undefined, group: 'Operations' },
    { id: 'customers', label: 'Customers', icon: <Users className="w-4 h-4" />, group: 'Operations' },
    { id: 'payments', label: 'Payments', icon: <CreditCard className="w-4 h-4" />, group: 'Operations' },
    { id: 'partners', label: 'Delivery Partners', icon: <Truck className="w-4 h-4" />, badge: activePartners.length || undefined, group: 'Operations' },
    { id: 'delivery', label: 'Delivery Dispatch', icon: <MapPin className="w-4 h-4" />, group: 'Operations' },
    { id: 'areas', label: 'Areas & Slots', icon: <MapPin className="w-4 h-4" />, badge: deliveryAreas.length, group: 'Operations' },
    { id: 'settings', label: 'Business Settings', icon: <Settings className="w-4 h-4" />, group: 'Business' },
    { id: 'support', label: 'Support Inbox', icon: <HeadphonesIcon className="w-4 h-4" />, badge: openTicketsCount || undefined, group: 'Business' },
    { id: 'notifications', label: 'Notifications', icon: <Bell className="w-4 h-4" />, badge: unreadNotificationCount || undefined, group: 'Business' },
  ];

  const pageMeta: Record<AdminTab, { title: string; subtitle: string }> = {
    overview: { title: 'Business Overview', subtitle: 'Live KPIs, order activity, and low-stock alerts for AHAAR Visakhapatnam.' },
    analytics: { title: 'Sales Reports & Analytics', subtitle: 'Revenue, area demand, and evening slot performance.' },
    products: { title: 'Product Management', subtitle: 'Add, edit, price, and organize your fresh vegetable catalog.' },
    categories: { title: 'Category Management', subtitle: 'Control storefront categories and display ordering.' },
    inventory: { title: 'Inventory & Stock Alerts', subtitle: 'Update stock levels quickly and monitor low-stock items.' },
    orders: { title: 'Order Management', subtitle: 'Assign delivery partners, track fulfillment, and sync Google Sheets.' },
    customers: { title: 'Customer Directory', subtitle: 'View customers and aggregated order history.' },
    payments: { title: 'Online Payments', subtitle: 'Gateway-verified payment ledger with manual Paid overrides blocked.' },
    partners: { title: 'Delivery Partner Management', subtitle: 'Authorize Google accounts and manage delivery staff access.' },
    delivery: { title: 'Delivery Dispatch', subtitle: 'Group orders by area, assign partners, and monitor delivery status.' },
    areas: { title: 'Delivery Areas & Zones', subtitle: 'Manage approved Visakhapatnam localities and pincodes.' },
    settings: { title: 'Business Settings & Slots', subtitle: 'Configure delivery fees, evening time slots, and support contacts.' },
    support: { title: 'Customer Support', subtitle: 'Reply to customer tickets and resolve delivery requests.' },
    notifications: { title: 'Notifications', subtitle: 'System alerts, support inquiries, and operational updates.' },
  };

  return (
    <DashboardLayout
      portalLabel="Admin Console"
      roleLabel="Store Administrator"
      userName={user.displayName || 'AHAAR Admin'}
      userEmail={user.email || ''}
      userPhotoUrl={user.photoURL}
      navItems={navItems}
      activeTab={activeTab}
      onSelectTab={(id) => {
        setErrorNotice(null);
        setActiveTab(id as AdminTab);
      }}
      pageTitle={pageMeta[activeTab].title}
      pageSubtitle={pageMeta[activeTab].subtitle}
      unreadCount={unreadNotificationCount}
      onOpenNotifications={() => setActiveTab('notifications')}
      onGoToStore={onBackToStore}
      onSignOut={() => void signOutUser()}
      headerActions={
        <div className="flex items-center gap-2">
          {!isSeededInDb && (
            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                setErrorNotice(null);
                try {
                  await seedFirestoreCatalogIfEmpty();
                  await refreshCatalog();
                  flashSuccess('Initial catalog synced to Firestore database.');
                } catch (err) {
                  setErrorNotice(formatFriendlyError(err, 'Failed to sync seed data.'));
                } finally {
                  setBusy(false);
                }
              }}
              className={`${ADMIN_BTN_PRIMARY} h-10 text-xs whitespace-nowrap`}
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Sync Seed Data</span>
            </button>
          )}
          <button
            type="button"
            onClick={lockAdminSession}
            className="h-10 px-3 rounded-lg border border-[#DAE4DC] dark:border-[#24382A] bg-white dark:bg-[#141E17] text-xs font-semibold text-[#132218] dark:text-[#ECF5EF] cursor-pointer whitespace-nowrap"
          >
            Lock Admin
          </button>
        </div>
      }
    >
      <div className="space-y-6 pb-16">
      {/* Notices */}
      {statusNotice && (
        <div className="p-3.5 bg-[#E8F2EA] dark:bg-[#19261D] border border-[#BBF7D0] dark:border-[#1E5631] rounded-xl text-sm text-[#166534] dark:text-[#86EFAC] flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-[#1E4631] dark:text-[#74B88B] shrink-0" />
          <span>{statusNotice}</span>
        </div>
      )}
      <InlineErrorAlert message={errorNotice} />

      {activeTab === 'overview' && (
        <AdminOverviewSection
          orders={orders}
          products={products}
          partners={partners}
          tickets={supportTickets}
          onNavigateTab={(tab) => setActiveTab(tab as AdminTab)}
        />
      )}

      {activeTab === 'analytics' && <AdminAnalyticsSection orders={orders} />}

      {activeTab === 'inventory' && (
        <AdminInventorySection products={products} onRefreshCatalog={refreshCatalog} />
      )}

      {activeTab === 'customers' && (
        <AdminCustomersSection users={usersList} orders={orders} />
      )}

      {activeTab === 'payments' && (
        <AdminPaymentsSection orders={orders} integrations={integrations} />
      )}

      {activeTab === 'partners' && (
        <AdminDeliveryPartnersSection
          partners={partners}
          orders={orders}
          areas={deliveryAreas}
          onReload={loadDirectoryData}
        />
      )}

      {activeTab === 'support' && (
        <AdminSupportSection tickets={supportTickets} onReload={loadDirectoryData} />
      )}

      {activeTab === 'notifications' && (
        <NotificationsPanel
          notifications={notifications}
          loading={notificationsLoading}
          onMarkRead={(id) => void markNotificationAsRead(id)}
          onMarkAllRead={() => void markAllNotificationsAsRead()}
        />
      )}

      {/* TAB 1: PRODUCTS */}
      {activeTab === 'products' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className={`text-xl ${ADMIN_HEADING}`}>Vegetable Catalog &amp; Stock</h2>
            <button type="button" onClick={startNewProduct} className={ADMIN_BTN_PRIMARY}>
              <Plus className="w-4 h-4" />
              <span>Add Vegetable</span>
            </button>
          </div>

          {editingProduct && (
            <form onSubmit={handleSaveProduct} className={`${ADMIN_CARD} p-5 sm:p-6 space-y-5`}>
              <div className="flex items-center justify-between border-b border-[#E5E7EB] dark:border-[#2B362C] pb-3">
                <h3 className={`text-lg ${ADMIN_HEADING}`}>
                  {isNewProduct ? 'Add New Vegetable' : `Edit ${editingProduct.name}`}
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    setEditingProduct(null);
                    setErrorNotice(null);
                  }}
                  className={`text-xs font-medium ${ADMIN_MUTED} hover:text-[#111827] dark:hover:text-white cursor-pointer`}
                >
                  Cancel
                </button>
              </div>

              <InlineErrorAlert message={errorNotice} />

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                <div>
                  <label className={ADMIN_LABEL}>Product Name *</label>
                  <input
                    type="text"
                    required
                    maxLength={100}
                    value={editingProduct.name}
                    onChange={(e) =>
                      setEditingProduct({ ...editingProduct, name: e.target.value })
                    }
                    className={ADMIN_INPUT}
                  />
                </div>
                <div>
                  <label className={ADMIN_LABEL}>Telugu / Local Name</label>
                  <input
                    type="text"
                    maxLength={100}
                    value={editingProduct.teluguName || ''}
                    onChange={(e) =>
                      setEditingProduct({ ...editingProduct, teluguName: e.target.value })
                    }
                    placeholder="e.g., నాటు టమాటా"
                    className={ADMIN_INPUT}
                  />
                </div>
                <div>
                  <label className={ADMIN_LABEL}>Category *</label>
                  <select
                    value={editingProduct.categoryId}
                    onChange={(e) => {
                      const c = categories.find((x) => x.id === e.target.value);
                      setEditingProduct({
                        ...editingProduct,
                        categoryId: e.target.value,
                        categoryName: c?.name || '',
                      });
                    }}
                    className={ADMIN_INPUT}
                  >
                    {categories.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className={ADMIN_LABEL}>Price per kg (₹) *</label>
                  <input
                    type="number"
                    required
                    min={1}
                    max={100000}
                    step="0.5"
                    value={Number.isFinite(editingProduct.pricePerKg) ? editingProduct.pricePerKg : ''}
                    onChange={(e) =>
                      setEditingProduct({
                        ...editingProduct,
                        pricePerKg: e.target.value === '' ? 0 : Number(e.target.value),
                      })
                    }
                    className={`${ADMIN_INPUT} font-mono tabular-nums`}
                  />
                  {editingProduct.pricePerKg > 500 && (
                    <p className="text-[11px] text-[#B45309] dark:text-[#FCD34D] mt-1">
                      Double-check price: {formatINR(editingProduct.pricePerKg)} per kg looks unusually high.
                    </p>
                  )}
                </div>
                <div>
                  <label className={ADMIN_LABEL}>Available Stock (kg) *</label>
                  <input
                    type="number"
                    required
                    min={0}
                    max={100000}
                    step="0.5"
                    value={Number.isFinite(editingProduct.stockKg) ? editingProduct.stockKg : ''}
                    onChange={(e) =>
                      setEditingProduct({
                        ...editingProduct,
                        stockKg: e.target.value === '' ? 0 : Number(e.target.value),
                      })
                    }
                    className={`${ADMIN_INPUT} font-mono tabular-nums`}
                  />
                </div>
                <div className="flex flex-wrap items-end gap-4 pb-2">
                  <label className="inline-flex items-center gap-2 text-xs font-medium text-[#111827] dark:text-[#E5E7EB] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editingProduct.isAvailable}
                      onChange={(e) =>
                        setEditingProduct({
                          ...editingProduct,
                          isAvailable: e.target.checked,
                        })
                      }
                      className="accent-[#1E4631]"
                    />
                    <span>Available</span>
                  </label>
                  <label className="inline-flex items-center gap-2 text-xs font-medium text-[#111827] dark:text-[#E5E7EB] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editingProduct.isPopular}
                      onChange={(e) =>
                        setEditingProduct({
                          ...editingProduct,
                          isPopular: e.target.checked,
                        })
                      }
                      className="accent-[#1E4631]"
                    />
                    <span>Popular</span>
                  </label>
                  <label className="inline-flex items-center gap-2 text-xs font-medium text-[#111827] dark:text-[#E5E7EB] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editingProduct.allowCustomQuantity}
                      onChange={(e) =>
                        setEditingProduct({
                          ...editingProduct,
                          allowCustomQuantity: e.target.checked,
                        })
                      }
                      className="accent-[#1E4631]"
                    />
                    <span>Custom g</span>
                  </label>
                </div>
              </div>

              {/* Quantity Options Configurator */}
              <div className="space-y-2">
                <label className={ADMIN_LABEL}>Configurable Quantity Options</label>
                <div className="flex flex-wrap gap-2">
                  {PRESET_QUANTITIES.map((opt) => {
                    const active = editingProduct.quantityOptions.includes(opt);
                    return (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => {
                          const next = active
                            ? editingProduct.quantityOptions.filter((x) => x !== opt)
                            : [...editingProduct.quantityOptions, opt];
                          setEditingProduct({
                            ...editingProduct,
                            quantityOptions: next,
                          });
                        }}
                        className={`px-3 py-1.5 text-xs font-medium rounded-md border cursor-pointer transition-colors ${
                          active
                            ? 'bg-[#1E4631] text-white border-[#1E4631]'
                            : 'bg-[#F9FAFB] dark:bg-[#1C241E] text-[#4B5563] dark:text-[#D1D5DB] border-[#E5E7EB] dark:border-[#2B362C] hover:border-[#1E4631]'
                        }`}
                      >
                        {opt}
                      </button>
                    );
                  })}
                  {editingProduct.quantityOptions
                    .filter((o) => !PRESET_QUANTITIES.includes(o))
                    .map((customOpt) => (
                      <button
                        key={customOpt}
                        type="button"
                        onClick={() =>
                          setEditingProduct({
                            ...editingProduct,
                            quantityOptions: editingProduct.quantityOptions.filter(
                              (x) => x !== customOpt,
                            ),
                          })
                        }
                        className="px-3 py-1.5 text-xs font-medium rounded-md border bg-[#1E4631] text-white border-[#1E4631] cursor-pointer"
                      >
                        {customOpt} ×
                      </button>
                    ))}
                </div>
                <div className="flex items-center gap-2 pt-1 max-w-sm">
                  <input
                    type="text"
                    maxLength={40}
                    value={customOptionInput}
                    onChange={(e) => setCustomOptionInput(e.target.value)}
                    placeholder="Add pack option (e.g., 1.5 kg)"
                    className={`${ADMIN_INPUT} py-1.5 text-xs`}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const val = customOptionInput.trim();
                      if (!val || editingProduct.quantityOptions.includes(val)) return;
                      if (editingProduct.quantityOptions.length >= 10) {
                        setErrorNotice('A product can have up to 10 pack options.');
                        return;
                      }
                      setEditingProduct({
                        ...editingProduct,
                        quantityOptions: [...editingProduct.quantityOptions, val],
                      });
                      setCustomOptionInput('');
                    }}
                    className={`${ADMIN_BTN_SECONDARY} py-1.5 px-3 whitespace-nowrap shrink-0`}
                  >
                    Add Pack
                  </button>
                </div>
              </div>

              {/* Photo Upload or Studio Preset */}
              <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
                <div className="md:col-span-3 aspect-[4/3] rounded-xl overflow-hidden border border-[#E5E7EB] dark:border-[#2B362C] bg-[#F3F4F6] dark:bg-[#1C241E]">
                  <ProductImage
                    src={editingProduct.imageUrl}
                    alt={editingProduct.name || 'Preview'}
                    title={editingProduct.name || 'Product Photo'}
                  />
                </div>
                <div className="md:col-span-9 space-y-3">
                  <div className="flex flex-wrap items-center gap-3">
                    <label className={`${ADMIN_BTN_SECONDARY} py-2`}>
                      <Upload className="w-3.5 h-3.5" />
                      <span>Upload Photo</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="sr-only"
                        onChange={(e) => handlePhotoUpload(e.target.files?.[0])}
                      />
                    </label>
                    <select
                      aria-label="Choose studio photograph"
                      value={
                        STUDIO_IMAGE_OPTIONS.some((o) => o.url === editingProduct.imageUrl)
                          ? editingProduct.imageUrl
                          : ''
                      }
                      onChange={(e) => {
                        if (e.target.value) {
                          setEditingProduct({
                            ...editingProduct,
                            imageUrl: e.target.value,
                          });
                        }
                      }}
                      className={ADMIN_SELECT}
                    >
                      <option value="">Choose studio photo...</option>
                      {STUDIO_IMAGE_OPTIONS.map((opt) => (
                        <option key={opt.url} value={opt.url}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <input
                    type="text"
                    value={editingProduct.imageUrl}
                    onChange={(e) =>
                      setEditingProduct({ ...editingProduct, imageUrl: e.target.value })
                    }
                    placeholder="Or paste HTTPS image URL"
                    className={`${ADMIN_INPUT} text-xs`}
                  />
                  <input
                    type="text"
                    maxLength={400}
                    value={editingProduct.description || ''}
                    onChange={(e) =>
                      setEditingProduct({
                        ...editingProduct,
                        description: e.target.value,
                      })
                    }
                    placeholder="Short product description"
                    className={`${ADMIN_INPUT} text-xs`}
                  />
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setEditingProduct(null);
                    setErrorNotice(null);
                  }}
                  className={ADMIN_BTN_SECONDARY}
                >
                  Cancel
                </button>
                <button type="submit" disabled={busy} className={ADMIN_BTN_PRIMARY}>
                  {busy ? 'Saving...' : 'Save Product'}
                </button>
              </div>
            </form>
          )}

          {/* Product Table */}
          <div className={`${ADMIN_CARD} overflow-x-auto`}>
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-[#E5E7EB] dark:border-[#2B362C] bg-[#F9FAFB] dark:bg-[#1C241E] text-xs text-[#4B5563] dark:text-[#9CA3AF]">
                  <th className="py-3 px-4 font-semibold">Vegetable</th>
                  <th className="py-3 px-4 font-semibold">Category</th>
                  <th className="py-3 px-4 font-semibold">Price/kg</th>
                  <th className="py-3 px-4 font-semibold">Stock</th>
                  <th className="py-3 px-4 font-semibold">Packs</th>
                  <th className="py-3 px-4 font-semibold">Status</th>
                  <th className="py-3 px-4 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB] dark:divide-[#2B362C]">
                {products.map((prod) => (
                  <tr
                    key={prod.id}
                    className="hover:bg-[#F9FAFB] dark:hover:bg-[#1C241E]/60 transition-colors"
                  >
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3">
                        <div className="w-12 h-9 rounded-md overflow-hidden bg-[#F3F4F6] dark:bg-[#1C241E] shrink-0">
                          <ProductImage
                            src={prod.imageUrl}
                            alt={prod.name}
                            title={prod.name}
                          />
                        </div>
                        <div>
                          <div className="font-semibold text-[#111827] dark:text-white">
                            {prod.name}
                          </div>
                          {prod.teluguName && (
                            <div className={`text-xs ${ADMIN_MUTED}`}>{prod.teluguName}</div>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className={`py-3 px-4 text-xs ${ADMIN_MUTED}`}>{prod.categoryName}</td>
                    <td className="py-3 px-4 font-mono tabular-nums font-semibold text-[#111827] dark:text-white">
                      {formatINR(prod.pricePerKg)}
                    </td>
                    <td className={`py-3 px-4 font-mono tabular-nums text-xs ${ADMIN_MUTED}`}>
                      {prod.stockKg} kg
                    </td>
                    <td className={`py-3 px-4 text-xs ${ADMIN_MUTED}`}>
                      {prod.quantityOptions.join(', ')}
                      {prod.allowCustomQuantity ? ' + Custom' : ''}
                    </td>
                    <td className="py-3 px-4">
                      <button
                        type="button"
                        onClick={() => handleToggleAvailability(prod)}
                        className={`text-xs font-semibold cursor-pointer ${
                          prod.isAvailable
                            ? 'text-[#1E4631] dark:text-[#74B88B]'
                            : 'text-[#DC2626] dark:text-[#F87171]'
                        }`}
                      >
                        {prod.isAvailable ? 'Available' : 'Unavailable'}
                      </button>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => {
                          setErrorNotice(null);
                          setIsNewProduct(false);
                          setEditingProduct(prod);
                        }}
                        aria-label={`Edit ${prod.name}`}
                        className={`p-1.5 ${ADMIN_MUTED} hover:text-[#111827] dark:hover:text-white cursor-pointer mr-1`}
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteProduct(prod)}
                        aria-label={`Delete ${prod.name}`}
                        className={`p-1.5 ${ADMIN_MUTED} hover:text-[#DC2626] dark:hover:text-[#F87171] cursor-pointer`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: CATEGORIES */}
      {activeTab === 'categories' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form onSubmit={handleSaveCategory} className={`lg:col-span-4 ${ADMIN_CARD} p-6 space-y-4`}>
            <h2 className={`text-lg ${ADMIN_HEADING}`}>
              {editingCatId ? 'Edit Category' : 'Add Category'}
            </h2>
            <div>
              <label className={ADMIN_LABEL}>Category Name *</label>
              <input
                type="text"
                required
                maxLength={80}
                value={catForm.name}
                onChange={(e) => setCatForm({ ...catForm, name: e.target.value })}
                className={ADMIN_INPUT}
              />
            </div>
            <div>
              <label className={ADMIN_LABEL}>Display Order</label>
              <input
                type="number"
                min={0}
                max={1000}
                value={catForm.sortOrder}
                onChange={(e) =>
                  setCatForm({ ...catForm, sortOrder: Number(e.target.value) })
                }
                className={`${ADMIN_INPUT} font-mono tabular-nums`}
              />
            </div>
            <label className="inline-flex items-center gap-2 text-xs font-medium text-[#111827] dark:text-[#E5E7EB] cursor-pointer">
              <input
                type="checkbox"
                checked={catForm.isActive}
                onChange={(e) => setCatForm({ ...catForm, isActive: e.target.checked })}
                className="accent-[#1E4631]"
              />
              <span>Active on Storefront</span>
            </label>
            <div className="flex gap-2">
              <button type="submit" disabled={busy} className={ADMIN_BTN_PRIMARY}>
                Save Category
              </button>
              {editingCatId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingCatId(null);
                    setCatForm({
                      id: '',
                      name: '',
                      slug: '',
                      description: '',
                      sortOrder: categories.length + 1,
                      isActive: true,
                    });
                  }}
                  className={ADMIN_BTN_SECONDARY}
                >
                  Cancel
                </button>
              )}
            </div>
          </form>

          <div className={`lg:col-span-8 ${ADMIN_CARD} overflow-x-auto`}>
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-[#E5E7EB] dark:border-[#2B362C] bg-[#F9FAFB] dark:bg-[#1C241E] text-xs text-[#4B5563] dark:text-[#9CA3AF]">
                  <th className="py-3 px-4 font-semibold">Order</th>
                  <th className="py-3 px-4 font-semibold">Name</th>
                  <th className="py-3 px-4 font-semibold">Status</th>
                  <th className="py-3 px-4 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB] dark:divide-[#2B362C]">
                {categories.map((cat) => (
                  <tr key={cat.id} className="hover:bg-[#F9FAFB] dark:hover:bg-[#1C241E]/60">
                    <td className={`py-3 px-4 font-mono tabular-nums text-xs ${ADMIN_MUTED}`}>
                      {cat.sortOrder}
                    </td>
                    <td className="py-3 px-4 font-semibold text-[#111827] dark:text-white">
                      {cat.name}
                    </td>
                    <td className="py-3 px-4 text-xs">
                      <span
                        className={
                          cat.isActive
                            ? 'text-[#1E4631] dark:text-[#74B88B] font-medium'
                            : 'text-[#DC2626] dark:text-[#F87171]'
                        }
                      >
                        {cat.isActive ? 'Active' : 'Hidden'}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => {
                          setErrorNotice(null);
                          setEditingCatId(cat.id);
                          setCatForm(cat);
                        }}
                        className={`p-1.5 ${ADMIN_MUTED} hover:text-[#111827] dark:hover:text-white cursor-pointer mr-1`}
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          const linkedCount = products.filter(
                            (p) => p.categoryId === cat.id,
                          ).length;
                          if (linkedCount > 0) {
                            setErrorNotice(
                              `Cannot delete "${cat.name}" while ${linkedCount} product(s) still use it. Move those products first.`,
                            );
                            return;
                          }
                          setBusy(true);
                          setErrorNotice(null);
                          try {
                            await deleteCategoryDoc(cat.id);
                            await refreshCatalog();
                            flashSuccess('Category deleted.');
                          } catch (err) {
                            setErrorNotice(
                              formatFriendlyError(err, 'Failed to delete category.'),
                            );
                          } finally {
                            setBusy(false);
                          }
                        }}
                        className={`p-1.5 ${ADMIN_MUTED} hover:text-[#DC2626] dark:hover:text-[#F87171] cursor-pointer`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: ORDERS & CUSTOMERS */}
      {activeTab === 'orders' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className={`text-xl ${ADMIN_HEADING}`}>Customer Orders &amp; Dispatch</h2>
              <p className={`text-xs ${ADMIN_MUTED}`}>
                Firebase Firestore is the primary source of truth; Google Sheets stores the secondary delivery record.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={batchSyncingSheets || orders.length === 0}
                onClick={handleBatchSyncSheets}
                className={ADMIN_BTN_SECONDARY}
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>
                  {batchSyncingSheets
                    ? 'Syncing Sheets...'
                    : `Sync Pending to Sheets (${orders.filter((o) => o.sheetsSyncStatus !== 'SYNCED').length})`}
                </span>
              </button>
              <button type="button" onClick={loadOrders} className={ADMIN_BTN_SECONDARY}>
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Refresh</span>
              </button>
            </div>
          </div>

          {renderGoogleSheetConnectionCard()}

          {loadingOrders ? (
            <div className="h-40 bg-white dark:bg-[#171E18] border border-[#E5E7EB] dark:border-[#2B362C] rounded-2xl animate-pulse" />
          ) : orders.length === 0 ? (
            <div className={`${ADMIN_CARD} p-10 text-center text-sm ${ADMIN_MUTED}`}>
              No customer orders have been placed yet.
            </div>
          ) : (
            <div className="space-y-4">
              {orders.map((ord) => (
                <div key={ord.id} className={`${ADMIN_CARD} p-5 space-y-4`}>
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div className="space-y-1">
                      <div className={`flex flex-wrap items-center gap-2 text-xs ${ADMIN_MUTED}`}>
                        <span className="font-mono font-semibold text-[#111827] dark:text-white">
                          {ord.orderNumber}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="text-[#111827] dark:text-[#E5E7EB] font-medium">
                          {ord.customerName}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">{ord.mobileNumber}</span>
                        <span aria-hidden="true">·</span>
                        <span className="text-[#1E4631] dark:text-[#74B88B] font-semibold">
                          {ord.deliveryArea}
                        </span>
                        {renderSheetsStatusBadge(ord)}
                      </div>
                      <p className={`text-xs ${ADMIN_MUTED}`}>
                        {ord.flatNumber}, {ord.fullAddress} (Landmark: {ord.landmark})
                        {ord.deliveryInstructions ? ` · Note: ${ord.deliveryInstructions}` : ''}
                      </p>
                      <p className="text-sm font-medium text-[#111827] dark:text-[#F3F4F6]">
                        {ord.itemsSummary}
                      </p>
                      {ord.sheetsSyncStatus !== 'SYNCED' && ord.sheetsSyncError && (
                        <p className="text-[11px] text-[#B45309] dark:text-[#FCD34D]">
                          Sheets note: {ord.sheetsSyncError}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                      <div className="text-right mr-2">
                        <span className="font-mono text-base font-bold text-[#111827] dark:text-white tabular-nums block">
                          {formatINR(ord.finalTotal)}
                        </span>
                        <span className={`text-[11px] font-mono ${ADMIN_MUTED}`}>
                          {ord.totalWeightKg} kg · {ord.paymentStatus.toUpperCase()}
                        </span>
                      </div>

                      <select
                        aria-label={`Order status for ${ord.orderNumber}`}
                        value={ord.orderStatus}
                        onChange={(e) =>
                          handleOrderStatusChange(ord.id, e.target.value as OrderStatus)
                        }
                        className={ADMIN_SELECT}
                      >
                        <option value="confirmed">Confirmed</option>
                        <option value="packing">Packing</option>
                        <option value="out_for_delivery">Out for Delivery</option>
                        <option value="delivered">Delivered</option>
                        <option value="cancelled">Cancelled</option>
                      </select>

                      <select
                        aria-label={`Assign delivery partner for ${ord.orderNumber}`}
                        disabled={assigningOrderId === ord.id}
                        value={ord.assignedPartnerId || ''}
                        onChange={(e) => {
                          if (e.target.value) {
                            void handleAssignPartner(ord.id, e.target.value);
                          }
                        }}
                        className={ADMIN_SELECT}
                      >
                        <option value="">
                          {ord.assignedPartnerName ? `Partner: ${ord.assignedPartnerName}` : 'Assign Partner'}
                        </option>
                        {activePartners.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name} ({p.assignedArea || 'Vizag'})
                          </option>
                        ))}
                      </select>

                      {ord.paymentStatus === 'paid' ? (
                        <span className="px-3 py-2 text-xs font-semibold rounded-lg bg-[#E8F5EC] dark:bg-[#132B1D] text-[#134A28] dark:text-[#6BD496]">
                          Paid (Verified)
                        </span>
                      ) : (
                        <select
                          aria-label={`Payment status for ${ord.orderNumber}`}
                          value={ord.paymentStatus}
                          onChange={(e) =>
                            handlePaymentStatusChange(
                              ord.id,
                              e.target.value as PaymentStatus,
                            )
                          }
                          className={ADMIN_SELECT}
                        >
                          <option value="pending">Pay: Pending</option>
                          <option value="failed">Pay: Failed</option>
                          <option value="refunded">Pay: Refunded</option>
                        </select>
                      )}

                      <button
                        type="button"
                        onClick={() => handleResendWebhook(ord.id)}
                        className={`${ADMIN_BTN_SECONDARY} py-2 px-3`}
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>WhatsApp ({ord.n8nStatus})</span>
                      </button>

                      <button
                        type="button"
                        disabled={syncingSheetsOrderId === ord.id}
                        onClick={() => handleSyncOrderToSheets(ord.id)}
                        className={`${ADMIN_BTN_SECONDARY} py-2 px-3`}
                      >
                        <FileSpreadsheet className="w-3.5 h-3.5" />
                        <span>
                          {syncingSheetsOrderId === ord.id
                            ? 'Syncing...'
                            : ord.sheetsSyncStatus === 'SYNCED'
                              ? 'Verify Sheet'
                              : 'Retry Sheet'}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => loadOrderItems(ord.id)}
                        className="px-3 py-2 text-xs font-semibold text-[#1E4631] dark:text-[#74B88B] hover:underline cursor-pointer"
                      >
                        Items
                      </button>
                    </div>
                  </div>

                  {orderItemsMap[ord.id] && (
                    <div className="bg-[#F9FAFB] dark:bg-[#1C241E] border border-[#E5E7EB] dark:border-[#2B362C] rounded-xl p-3 text-xs space-y-1.5 text-[#111827] dark:text-[#E5E7EB]">
                      {orderItemsMap[ord.id].map((it) => (
                        <div key={it.id} className="flex justify-between">
                          <span>
                            {it.productName} ({it.quantityLabel} × {it.units})
                          </span>
                          <span className="font-mono tabular-nums font-semibold">
                            {formatINR(it.lineTotal)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 3B: DELIVERY MANAGEMENT */}
      {activeTab === 'delivery' && (() => {
        const statuses: ('All' | DeliveryStatus)[] = [
          'All',
          'Pending',
          'Accepted',
          'Out for Delivery',
          'Delivered',
          'Cancelled',
        ];
        const filteredDeliveryOrders =
          deliveryStatusFilter === 'All'
            ? orders
            : orders.filter((o) => resolveOrderDeliveryStatus(o) === deliveryStatusFilter);

        const groupedByArea: Record<string, Order[]> = {};
        for (const ord of filteredDeliveryOrders) {
          const areaKey = getOrderSnapshot(ord).area || ord.deliveryArea || 'Unassigned';
          if (!groupedByArea[areaKey]) groupedByArea[areaKey] = [];
          groupedByArea[areaKey].push(ord);
        }

        const renderDeliveryCard = (ord: Order) => {
          const snap = getOrderSnapshot(ord);
          const currentDeliveryStatus = resolveOrderDeliveryStatus(ord);
          const hasCoords = isValidCoordinates(snap.latitude, snap.longitude);
          const hasMaps = isSafeGoogleMapsUrl(snap.googleMapsUrl);
          return (
            <div key={ord.id} className={`${ADMIN_CARD} p-5 space-y-3`}>
              <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                <div className="space-y-1.5 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-mono font-bold text-[#111827] dark:text-white">
                      {ord.orderNumber}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-[#E8F2EA] dark:bg-[#19261D] text-[#1E4631] dark:text-[#74B88B] font-semibold">
                      {snap.area || ord.deliveryArea}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-[#F3F4F6] dark:bg-[#1C241E] text-[#374151] dark:text-[#D1D5DB] uppercase text-[10.5px] font-bold">
                      {snap.addressType || 'home'}
                    </span>
                    {snap.locationMismatchWarning && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#FFFBEB] dark:bg-[#451A03]/50 text-[#B45309] dark:text-[#FCD34D] text-[10.5px] font-semibold">
                        <AlertTriangle className="w-3 h-3" aria-hidden="true" />
                        <span>Verify Address / GPS</span>
                      </span>
                    )}
                    {renderSheetsStatusBadge(ord)}
                  </div>

                  <div className={`grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1 text-xs ${ADMIN_MUTED}`}>
                    <p>
                      Customer: <strong className="text-[#111827] dark:text-white">{ord.customerName}</strong> ({ord.mobileNumber})
                    </p>
                    <p>
                      Receiver: <strong className="text-[#111827] dark:text-white">{snap.receiverName}</strong> ({snap.receiverMobile})
                      {snap.alternateMobile ? (
                        <span className="text-[#1E4631] dark:text-[#74B88B] font-medium">
                          {' '}· Alt: {snap.alternateMobile}
                        </span>
                      ) : null}
                    </p>
                  </div>

                  <p className="text-xs text-[#374151] dark:text-[#D1D5DB] leading-relaxed">
                    <MapPin className="w-3.5 h-3.5 inline-block mr-1 text-[#1E4631] dark:text-[#74B88B] -mt-0.5" aria-hidden="true" />
                    {snap.fullFormattedAddress}
                  </p>

                  <div className="flex flex-wrap items-center gap-2 text-xs pt-0.5">
                    {hasCoords || hasMaps ? (
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#1E4631] dark:text-[#74B88B]">
                        <ShieldCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>Location stored privately in database &amp; Google Sheet</span>
                      </span>
                    ) : (
                      <span className="text-[11px] text-[#6B7280] dark:text-[#9CA3AF]">
                        No GPS pin attached
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <select
                    aria-label={`Delivery status for ${ord.orderNumber}`}
                    value={currentDeliveryStatus}
                    onChange={(e) =>
                      handleDeliveryStatusChange(ord.id, e.target.value as DeliveryStatus)
                    }
                    className={ADMIN_SELECT}
                  >
                    <option value="Pending">Pending</option>
                    <option value="Accepted">Accepted</option>
                    <option value="Out for Delivery">Out for Delivery</option>
                    <option value="Delivered">Delivered</option>
                    <option value="Cancelled">Cancelled</option>
                  </select>

                  <select
                    aria-label={`Assign delivery partner for ${ord.orderNumber}`}
                    disabled={assigningOrderId === ord.id}
                    value={ord.assignedPartnerId || ''}
                    onChange={(e) => {
                      if (e.target.value) {
                        void handleAssignPartner(ord.id, e.target.value);
                      }
                    }}
                    className={ADMIN_SELECT}
                  >
                    <option value="">
                      {ord.assignedPartnerName ? `Partner: ${ord.assignedPartnerName}` : 'Assign Partner'}
                    </option>
                    {activePartners.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>

                  {ord.paymentStatus === 'paid' ? (
                    <span className="px-3 py-2 text-xs font-semibold rounded-lg bg-[#E8F5EC] dark:bg-[#132B1D] text-[#134A28] dark:text-[#6BD496]">
                      Paid (Verified)
                    </span>
                  ) : (
                    <select
                      aria-label={`Payment status for ${ord.orderNumber}`}
                      value={ord.paymentStatus}
                      onChange={(e) =>
                        handlePaymentStatusChange(ord.id, e.target.value as PaymentStatus)
                      }
                      className={ADMIN_SELECT}
                    >
                      <option value="pending">Pay: Pending</option>
                      <option value="failed">Pay: Failed</option>
                      <option value="refunded">Pay: Refunded</option>
                    </select>
                  )}

                  <button
                    type="button"
                    onClick={() => handleResendWebhook(ord.id)}
                    className={`${ADMIN_BTN_SECONDARY} py-2 px-3`}
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>WhatsApp</span>
                  </button>

                  <button
                    type="button"
                    disabled={syncingSheetsOrderId === ord.id}
                    onClick={() => handleSyncOrderToSheets(ord.id)}
                    className={`${ADMIN_BTN_SECONDARY} py-2 px-3`}
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5" />
                    <span>
                      {syncingSheetsOrderId === ord.id
                        ? 'Syncing...'
                        : ord.sheetsSyncStatus === 'SYNCED'
                          ? 'Verify Sheet'
                          : 'Retry Sheet'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => loadOrderItems(ord.id)}
                    className="px-3 py-2 text-xs font-semibold text-[#1E4631] dark:text-[#74B88B] hover:underline cursor-pointer"
                  >
                    Items
                  </button>
                </div>
              </div>

              {orderItemsMap[ord.id] && (
                <div className="bg-[#F9FAFB] dark:bg-[#1C241E] border border-[#E5E7EB] dark:border-[#2B362C] rounded-xl p-3 text-xs space-y-1.5 text-[#111827] dark:text-[#E5E7EB]">
                  {orderItemsMap[ord.id].map((it) => (
                    <div key={it.id} className="flex justify-between">
                      <span>
                        {it.productName} ({it.quantityLabel} × {it.units})
                      </span>
                      <span className="font-mono tabular-nums font-semibold">
                        {formatINR(it.lineTotal)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        };

        return (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className={`text-xl ${ADMIN_HEADING}`}>Delivery Management</h2>
                <p className={`text-xs ${ADMIN_MUTED}`}>
                  Uses permanent address snapshots captured at order time — unaffected if customers later edit saved addresses.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={batchSyncingSheets || orders.length === 0}
                  onClick={handleBatchSyncSheets}
                  className={ADMIN_BTN_SECONDARY}
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  <span>
                    {batchSyncingSheets
                      ? 'Syncing Sheets...'
                      : `Sync Pending (${orders.filter((o) => o.sheetsSyncStatus !== 'SYNCED').length})`}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setGroupByArea((prev) => !prev)}
                  className={ADMIN_BTN_SECONDARY}
                >
                  {groupByArea ? 'Flat List View' : 'Group by Area'}
                </button>
                <button type="button" onClick={loadOrders} className={ADMIN_BTN_SECONDARY}>
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Refresh</span>
                </button>
              </div>
            </div>

            {/* Future-Ready Delivery Map View Placeholder */}
            <div className="p-4 rounded-2xl bg-[#EFF6FF]/60 dark:bg-[#172554]/25 border border-[#BFDBFE] dark:border-[#1E3A8A] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-0.5 text-xs">
                <p className="font-bold text-[#111827] dark:text-white inline-flex items-center gap-1.5">
                  <MapPin className="w-4 h-4 text-[#1D4ED8] dark:text-[#93C5FD]" aria-hidden="true" />
                  <span>Delivery Map View (Ready for Future Upgrade)</span>
                </p>
                <p className="text-[#4B5563] dark:text-[#9CA3AF]">
                  Exact location coordinates and Google Maps links are kept hidden on the website and stored directly in Firebase Firestore and your linked Google Spreadsheet. To enable a live interactive multi-stop map inside this panel later, add a restricted <code className="font-mono">VITE_GOOGLE_MAPS_API_KEY</code> and enable the Google Maps JavaScript API in Google Cloud.
                </p>
              </div>
            </div>

            {/* Delivery Status Filter Pills */}
            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
              {statuses.map((st) => {
                const count =
                  st === 'All'
                    ? orders.length
                    : orders.filter((o) => resolveOrderDeliveryStatus(o) === st).length;
                const active = deliveryStatusFilter === st;
                return (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setDeliveryStatusFilter(st)}
                    className={`px-3.5 h-9 rounded-full text-xs font-semibold border whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? 'bg-[#1E4631] text-white border-[#1E4631]'
                        : 'bg-white dark:bg-[#171E18] text-[#4B5563] dark:text-[#D1D5DB] border-[#E5E7EB] dark:border-[#2B362C] hover:border-[#1E4631]'
                    }`}
                  >
                    {st} ({count})
                  </button>
                );
              })}
            </div>

            {loadingOrders ? (
              <div className="h-40 bg-white dark:bg-[#171E18] border border-[#E5E7EB] dark:border-[#2B362C] rounded-2xl animate-pulse" />
            ) : filteredDeliveryOrders.length === 0 ? (
              <div className={`${ADMIN_CARD} p-10 text-center text-sm ${ADMIN_MUTED}`}>
                No orders match the selected delivery status.
              </div>
            ) : groupByArea ? (
              <div className="space-y-6">
                {Object.entries(groupedByArea)
                  .sort(([a], [b]) => a.localeCompare(b))
                  .map(([areaName, list]) => (
                    <div key={areaName} className="space-y-3">
                      <h3 className="text-sm font-bold text-[#111827] dark:text-white flex items-center gap-2">
                        <MapPin className="w-4 h-4 text-[#1E4631] dark:text-[#74B88B]" />
                        <span>
                          {areaName} ({list.length})
                        </span>
                      </h3>
                      <div className="space-y-3">{list.map(renderDeliveryCard)}</div>
                    </div>
                  ))}
              </div>
            ) : (
              <div className="space-y-3">{filteredDeliveryOrders.map(renderDeliveryCard)}</div>
            )}
          </div>
        );
      })()}

      {/* TAB 4: DELIVERY AREAS */}
      {activeTab === 'areas' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form onSubmit={handleSaveArea} className={`lg:col-span-4 ${ADMIN_CARD} p-6 space-y-4`}>
            <h2 className={`text-lg ${ADMIN_HEADING}`}>
              {editingAreaId ? 'Edit Delivery Area' : 'Add Delivery Area'}
            </h2>
            <div>
              <label className={ADMIN_LABEL}>Neighborhood Name *</label>
              <input
                type="text"
                required
                maxLength={100}
                value={areaForm.name}
                onChange={(e) => setAreaForm({ ...areaForm, name: e.target.value })}
                className={ADMIN_INPUT}
              />
            </div>
            <div>
              <label className={ADMIN_LABEL}>Pincode</label>
              <input
                type="text"
                maxLength={12}
                value={areaForm.pincode || ''}
                onChange={(e) => setAreaForm({ ...areaForm, pincode: e.target.value })}
                className={`${ADMIN_INPUT} font-mono`}
              />
            </div>
            <div>
              <label className={ADMIN_LABEL}>Spelling Aliases (comma-separated)</label>
              <input
                type="text"
                value={areaAliasesInput}
                onChange={(e) => setAreaAliasesInput(e.target.value)}
                placeholder="e.g., MBP Colony, MVP"
                className={ADMIN_INPUT}
              />
              <p className={`text-[11px] mt-1 ${ADMIN_MUTED}`}>
                Helps match slight customer spelling differences cleanly.
              </p>
            </div>
            <div>
              <label className={ADMIN_LABEL}>Delivery Slot Label</label>
              <input
                type="text"
                required
                maxLength={60}
                value={areaForm.deliverySlot}
                onChange={(e) =>
                  setAreaForm({ ...areaForm, deliverySlot: e.target.value })
                }
                className={ADMIN_INPUT}
              />
            </div>
            <label className="inline-flex items-center gap-2 text-xs font-medium text-[#111827] dark:text-[#E5E7EB] cursor-pointer">
              <input
                type="checkbox"
                checked={areaForm.isActive}
                onChange={(e) => setAreaForm({ ...areaForm, isActive: e.target.checked })}
                className="accent-[#1E4631]"
              />
              <span>Serviceable (Active)</span>
            </label>
            <div className="flex gap-2">
              <button type="submit" disabled={busy} className={ADMIN_BTN_PRIMARY}>
                Save Area
              </button>
              {editingAreaId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingAreaId(null);
                    setAreaAliasesInput('');
                    setAreaForm({
                      id: '',
                      name: '',
                      city: 'Visakhapatnam',
                      pincode: '',
                      aliases: [],
                      deliverySlot: 'Tomorrow Evening',
                      isActive: true,
                    });
                  }}
                  className={ADMIN_BTN_SECONDARY}
                >
                  Cancel
                </button>
              )}
            </div>
          </form>

          <div className={`lg:col-span-8 ${ADMIN_CARD} overflow-x-auto`}>
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-[#E5E7EB] dark:border-[#2B362C] bg-[#F9FAFB] dark:bg-[#1C241E] text-xs text-[#4B5563] dark:text-[#9CA3AF]">
                  <th className="py-3 px-4 font-semibold">Area Name</th>
                  <th className="py-3 px-4 font-semibold">Pincode</th>
                  <th className="py-3 px-4 font-semibold">Slot</th>
                  <th className="py-3 px-4 font-semibold">Status</th>
                  <th className="py-3 px-4 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB] dark:divide-[#2B362C]">
                {deliveryAreas.map((area) => (
                  <tr key={area.id} className="hover:bg-[#F9FAFB] dark:hover:bg-[#1C241E]/60">
                    <td className="py-3 px-4">
                      <div className="font-semibold text-[#111827] dark:text-white">
                        {area.name}
                      </div>
                      {area.aliases && area.aliases.length > 0 && (
                        <div className={`text-[11px] font-normal mt-0.5 ${ADMIN_MUTED}`}>
                          Aliases: {area.aliases.join(', ')}
                        </div>
                      )}
                    </td>
                    <td className={`py-3 px-4 font-mono text-xs ${ADMIN_MUTED}`}>
                      {area.pincode || '—'}
                    </td>
                    <td className={`py-3 px-4 text-xs ${ADMIN_MUTED}`}>{area.deliverySlot}</td>
                    <td className="py-3 px-4 text-xs">
                      <span
                        className={
                          area.isActive
                            ? 'text-[#1E4631] dark:text-[#74B88B] font-medium'
                            : 'text-[#DC2626] dark:text-[#F87171]'
                        }
                      >
                        {area.isActive ? 'Active' : 'Paused'}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => {
                          setErrorNotice(null);
                          setEditingAreaId(area.id);
                          setAreaForm(area);
                          setAreaAliasesInput((area.aliases || []).join(', '));
                        }}
                        className={`p-1.5 ${ADMIN_MUTED} hover:text-[#111827] dark:hover:text-white cursor-pointer mr-1`}
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          setBusy(true);
                          setErrorNotice(null);
                          try {
                            await deleteDeliveryAreaDoc(area.id);
                            await refreshCatalog();
                            flashSuccess('Delivery area removed.');
                          } catch (err) {
                            setErrorNotice(
                              formatFriendlyError(err, 'Failed to remove delivery area.'),
                            );
                          } finally {
                            setBusy(false);
                          }
                        }}
                        className={`p-1.5 ${ADMIN_MUTED} hover:text-[#DC2626] dark:hover:text-[#F87171] cursor-pointer`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 5: DELIVERY CHARGES & SETTINGS */}
      {activeTab === 'settings' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form onSubmit={handleSaveSettings} className={`lg:col-span-7 ${ADMIN_CARD} p-6 space-y-5`}>
            <h2 className={`text-xl ${ADMIN_HEADING}`}>Delivery Charges &amp; Support Config</h2>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className={ADMIN_LABEL}>Base Charge (₹)</label>
                <input
                  type="number"
                  required
                  min={0}
                  max={5000}
                  step="0.01"
                  value={settingsForm.baseCharge}
                  onChange={(e) =>
                    setSettingsForm({
                      ...settingsForm,
                      baseCharge: Number(e.target.value),
                    })
                  }
                  className={`${ADMIN_INPUT} font-mono tabular-nums`}
                />
              </div>
              <div>
                <label className={ADMIN_LABEL}>Base Weight Limit (kg)</label>
                <input
                  type="number"
                  required
                  min={0.5}
                  max={100}
                  step="0.5"
                  value={settingsForm.baseWeightLimitKg}
                  onChange={(e) =>
                    setSettingsForm({
                      ...settingsForm,
                      baseWeightLimitKg: Number(e.target.value),
                    })
                  }
                  className={`${ADMIN_INPUT} font-mono tabular-nums`}
                />
              </div>
              <div>
                <label className={ADMIN_LABEL}>Extra Charge / kg (₹)</label>
                <input
                  type="number"
                  required
                  min={0}
                  max={1000}
                  step="0.01"
                  value={settingsForm.extraChargePerKg}
                  onChange={(e) =>
                    setSettingsForm({
                      ...settingsForm,
                      extraChargePerKg: Number(e.target.value),
                    })
                  }
                  className={`${ADMIN_INPUT} font-mono tabular-nums`}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className={ADMIN_LABEL}>Delivery Timing Label</label>
                <input
                  type="text"
                  required
                  maxLength={80}
                  value={settingsForm.deliveryTimingLabel}
                  onChange={(e) =>
                    setSettingsForm({
                      ...settingsForm,
                      deliveryTimingLabel: e.target.value,
                    })
                  }
                  className={ADMIN_INPUT}
                />
              </div>
              <div>
                <label className={ADMIN_LABEL}>Delivery Window</label>
                <input
                  type="text"
                  required
                  maxLength={80}
                  value={settingsForm.deliveryWindow}
                  onChange={(e) =>
                    setSettingsForm({
                      ...settingsForm,
                      deliveryWindow: e.target.value,
                    })
                  }
                  className={ADMIN_INPUT}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className={ADMIN_LABEL}>Support Phone</label>
                <input
                  type="text"
                  maxLength={30}
                  value={settingsForm.supportPhone || ''}
                  onChange={(e) =>
                    setSettingsForm({ ...settingsForm, supportPhone: e.target.value })
                  }
                  className={`${ADMIN_INPUT} font-mono`}
                />
              </div>
              <div>
                <label className={ADMIN_LABEL}>Support WhatsApp</label>
                <input
                  type="text"
                  maxLength={30}
                  value={settingsForm.supportWhatsApp || ''}
                  onChange={(e) =>
                    setSettingsForm({ ...settingsForm, supportWhatsApp: e.target.value })
                  }
                  className={`${ADMIN_INPUT} font-mono`}
                />
              </div>
              <div>
                <label className={ADMIN_LABEL}>Support Email</label>
                <input
                  type="email"
                  maxLength={120}
                  value={settingsForm.supportEmail || ''}
                  onChange={(e) =>
                    setSettingsForm({ ...settingsForm, supportEmail: e.target.value })
                  }
                  className={ADMIN_INPUT}
                />
              </div>
            </div>

            <button type="submit" disabled={busy} className={ADMIN_BTN_PRIMARY}>
              {busy ? 'Saving...' : 'Save Delivery & Support Settings'}
            </button>
          </form>

          <div className={`lg:col-span-5 ${ADMIN_CARD} p-6 space-y-4`}>
            <h3 className={`text-lg ${ADMIN_HEADING}`}>Backend &amp; Security Overview</h3>
            <div className="space-y-3 text-sm">
              <div className="p-3.5 bg-[#F9FAFB] dark:bg-[#1C241E] border border-[#E5E7EB] dark:border-[#2B362C] rounded-xl">
                <p className="font-semibold text-[#111827] dark:text-white text-xs mb-1">
                  Firestore Database Collections
                </p>
                <p className={`text-xs font-mono ${ADMIN_MUTED} leading-relaxed`}>
                  products · categories · deliveryAreas · settings/delivery · orders (+ items) · users
                </p>
              </div>
              <div className="p-3.5 bg-[#F9FAFB] dark:bg-[#1C241E] border border-[#E5E7EB] dark:border-[#2B362C] rounded-xl">
                <p className="font-semibold text-[#111827] dark:text-white text-xs mb-1">
                  Server API Safeguards
                </p>
                <p className={`text-xs ${ADMIN_MUTED} leading-relaxed`}>
                  Every order verifies live Firestore prices, pack weights, stock, approved areas, and phone format before saving — with direct Firestore fallback protection.
                </p>
              </div>
              <div className="p-3.5 bg-[#F9FAFB] dark:bg-[#1C241E] border border-[#E5E7EB] dark:border-[#2B362C] rounded-xl">
                <p className="font-semibold text-[#111827] dark:text-white text-xs mb-1">
                  Admin Access &amp; Email OTP
                </p>
                <p className={`text-xs ${ADMIN_MUTED} leading-relaxed`}>
                  {emailOtpConfigured
                    ? `Private admin allowlist + live 6-digit email OTP active via ${
                        emailMode === 'resend'
                          ? 'Resend API (with customer order confirmation emails)'
                          : emailMode === 'smtp'
                            ? 'SMTP mail server (with customer order confirmation emails)'
                            : 'n8n email webhook'
                      }.`
                    : 'Private admin allowlist + live 6-digit email OTP active via your authorized Gmail account. Add SMTP_* or RESEND_API_KEY in server secrets for unattended email and automatic customer order confirmations.'}
                </p>
              </div>
              <div className="p-3.5 bg-[#F9FAFB] dark:bg-[#1C241E] border border-[#E5E7EB] dark:border-[#2B362C] rounded-xl">
                <p className="font-semibold text-[#111827] dark:text-white text-xs mb-1">
                  Payment Mode (Razorpay Ready)
                </p>
                <p className={`text-xs ${ADMIN_MUTED}`}>
                  {integrations.razorpayConfigured
                    ? 'Live Razorpay keys are set on the server. Customer checkout is currently set to Pay on Delivery.'
                    : 'Customer checkout runs in Pay on Delivery mode. Server payment routes stay ready whenever you enable Razorpay later.'}
                </p>
              </div>
              <div className="p-3.5 bg-[#F9FAFB] dark:bg-[#1C241E] border border-[#E5E7EB] dark:border-[#2B362C] rounded-xl">
                <p className="font-semibold text-[#111827] dark:text-white text-xs mb-1">
                  n8n WhatsApp Order Webhook
                </p>
                <p className={`text-xs ${ADMIN_MUTED}`}>
                  {integrations.n8nConfigured
                    ? 'n8n webhook endpoint is active and dispatches automatically after order confirmation.'
                    : 'Set N8N_WEBHOOK_URL (and optional N8N_WEBHOOK_SECRET) in environment secrets to send WhatsApp confirmations automatically.'}
                </p>
              </div>
              <div className="p-3.5 bg-[#F9FAFB] dark:bg-[#1C241E] border border-[#E5E7EB] dark:border-[#2B362C] rounded-xl">
                <p className="font-semibold text-[#111827] dark:text-white text-xs mb-1 inline-flex items-center gap-1.5">
                  <FileSpreadsheet className="w-3.5 h-3.5 text-[#1E4631] dark:text-[#74B88B]" aria-hidden="true" />
                  <span>Google Sheets Dual-Storage Sync</span>
                </p>
                <p className={`text-xs ${ADMIN_MUTED} leading-relaxed`}>
                  {integrations.googleSheetsConfigured
                    ? `Active (${integrations.googleSheetsMode === 'service_account' ? 'Service Account API v4' : 'HTTPS Webhook'}). Every order saves to Firebase Firestore first, then appends one deduplicated row keyed by Order Number.`
                    : 'Not configured yet. Orders still save safely in Firebase Firestore with status PENDING. Add GOOGLE_SHEETS_SPREADSHEET_ID, GOOGLE_SHEETS_CLIENT_EMAIL, and GOOGLE_SHEETS_PRIVATE_KEY (or GOOGLE_SHEETS_WEBHOOK_URL) on the server to activate automatic syncing.'}
                </p>
                <p className={`text-[11px] font-mono ${ADMIN_MUTED} mt-1.5`}>
                  Columns: Order Number · Customer Name · Customer Mobile Number · Delivery Address · Area · Latitude · Longitude · Google Maps Link
                </p>
                <div className="mt-3">
                  {sheetsConfig ? (
                    <a
                      href={sheetsConfig.spreadsheetUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1E4631] dark:text-[#74B88B] hover:underline"
                    >
                      <span>Open linked AHAAR Orders spreadsheet</span>
                      <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                    </a>
                  ) : (
                    <button
                      type="button"
                      disabled={creatingSheet}
                      onClick={handleConnectAndCreateSheet}
                      className="inline-flex items-center gap-2 px-3 py-1.5 bg-white dark:bg-[#171E18] border border-[#D1D5DB] dark:border-[#2B362C] rounded-lg text-xs font-semibold text-[#111827] dark:text-white hover:border-[#1E4631] cursor-pointer disabled:opacity-60"
                    >
                      <GoogleMark className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        {creatingSheet ? 'Creating Sheet...' : 'Create AHAAR Sheet in Google Drive'}
                      </span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Explicit Confirmation Modal before replacing or unlinking Google Spreadsheet */}
      {sheetConfirmModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60"
        >
          <div className={`${ADMIN_CARD} max-w-md w-full p-6 space-y-4`}>
            <h3 className={`text-lg ${ADMIN_HEADING}`}>
              {sheetConfirmModal === 'unlink'
                ? 'Unlink Google Spreadsheet?'
                : 'Create a New AHAAR Spreadsheet?'}
            </h3>
            <p className={`text-xs ${ADMIN_MUTED} leading-relaxed`}>
              {sheetConfirmModal === 'unlink'
                ? 'This only removes the spreadsheet link from the AHAAR Admin Panel. Your existing Google Sheet and all previously synced rows remain untouched in your Google Drive.'
                : 'This will create a brand-new AHAAR Orders spreadsheet in your Google Drive and replace the active link in AHAAR. Your previous spreadsheet stays untouched in Google Drive.'}
            </p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={creatingSheet}
                onClick={() => setSheetConfirmModal(null)}
                className={ADMIN_BTN_SECONDARY}
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={creatingSheet}
                onClick={
                  sheetConfirmModal === 'unlink'
                    ? handleUnlinkSheet
                    : handleConnectAndCreateSheet
                }
                className={
                  sheetConfirmModal === 'unlink'
                    ? 'inline-flex items-center justify-center gap-2 px-4 py-2 bg-[#DC2626] hover:bg-[#B91C1C] text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer disabled:opacity-60'
                    : ADMIN_BTN_PRIMARY
                }
              >
                {creatingSheet
                  ? 'Working...'
                  : sheetConfirmModal === 'unlink'
                    ? 'Confirm Unlink'
                    : 'Confirm & Create'}
              </button>
            </div>
          </div>
        </div>
      )}
      </div>
    </DashboardLayout>
  );
}
