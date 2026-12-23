import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Edit3,
  KeyRound,
  Lock,
  Mail,
  Plus,
  RefreshCw,
  Send,
  Trash2,
  Upload,
} from 'lucide-react';
import { STUDIO_IMAGE_OPTIONS } from '../data/seedCatalog.ts';
import { useStore } from '../context/StoreContext.tsx';
import { authFetch, safeParseJson } from '../lib/firebase.ts';
import {
  deleteCategoryDoc,
  deleteDeliveryAreaDoc,
  deleteProductDoc,
  fetchAllOrdersAdmin,
  fetchOrderLineItems,
  saveCategoryDoc,
  saveDeliveryAreaDoc,
  saveDeliverySettingsDoc,
  saveProductDoc,
  seedFirestoreCatalogIfEmpty,
  updateOrderStatusAdmin,
} from '../lib/firestoreStore.ts';
import { formatINR } from '../lib/pricing.ts';
import type {
  Category,
  DeliveryArea,
  DeliverySettings,
  Order,
  OrderItem,
  OrderStatus,
  PaymentStatus,
  Product,
} from '../types/ahar.ts';
import { AuthErrorAlert, GoogleMark } from './AuthModal.tsx';
import { ProductImage } from './ProductImage.tsx';

type AdminTab = 'products' | 'categories' | 'orders' | 'areas' | 'settings';

const PRESET_QUANTITIES = ['250 g', '500 g', '750 g', '1 kg', '2 kg', '5 kg'];

function slugifyId(val: string): string {
  const clean = val
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return clean || `item-${Date.now()}`;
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
        reject(new Error('Selected image is too large. Please choose a smaller photo or a studio image.'));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function AdminDashboard() {
  const {
    user,
    isAdmin,
    adminOtpVerified,
    adminOtpToken,
    emailOtpConfigured,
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
    refreshCatalog,
  } = useStore();

  const [otpInput, setOtpInput] = useState('');
  const [otpRequested, setOtpRequested] = useState(false);
  const [otpMessage, setOtpMessage] = useState<string | null>(null);
  const [otpPreviewCode, setOtpPreviewCode] = useState<string | null>(null);
  const [otpError, setOtpError] = useState<string | null>(null);
  const [otpBusy, setOtpBusy] = useState(false);

  const [activeTab, setActiveTab] = useState<AdminTab>('products');
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [errorNotice, setErrorNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Orders state
  const [orders, setOrders] = useState<Order[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(false);
  const [orderItemsMap, setOrderItemsMap] = useState<Record<string, OrderItem[]>>({});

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
    deliverySlot: 'Tomorrow Evening',
    isActive: true,
  });
  const [editingAreaId, setEditingAreaId] = useState<string | null>(null);

  // Settings editor state
  const [settingsForm, setSettingsForm] = useState<DeliverySettings>(settings);

  useEffect(() => {
    setSettingsForm(settings);
  }, [settings]);

  const loadOrders = async () => {
    if (!isAdmin) return;
    setLoadingOrders(true);
    try {
      const list = await fetchAllOrdersAdmin();
      setOrders(list);
    } catch (err) {
      console.error(err);
      setErrorNotice('Could not load orders.');
    } finally {
      setLoadingOrders(false);
    }
  };

  useEffect(() => {
    if (isAdmin && adminOtpVerified && activeTab === 'orders') {
      loadOrders();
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
        <div className="bg-white dark:bg-[#131C17] border border-[#E5E7EB] dark:border-[#26352C] rounded-2xl p-8 text-center space-y-5 retail-card-shadow">
          <Lock className="w-9 h-9 text-[#0C831F] dark:text-[#4ADE80] mx-auto" />
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.06em] text-[#0C831F] dark:text-[#4ADE80] mb-1">
              Private Access
            </p>
            <h1 className="text-2xl font-bold text-[#111827] dark:text-white tracking-tight">
              Authorized Personnel Only
            </h1>
          </div>
          <p className="text-sm text-[#4B5563] dark:text-[#9CA3AF] leading-relaxed">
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
                className="inline-flex items-center justify-center gap-2.5 px-6 h-11 bg-[#111827] dark:bg-[#0C831F] text-white text-sm font-semibold rounded-xl hover:bg-[#0C831F] dark:hover:bg-[#0A6E1A] cursor-pointer transition-colors"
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
                  className="px-5 h-11 bg-[#0C831F] text-white text-sm font-semibold rounded-lg hover:bg-[#0A6E1A] cursor-pointer transition-colors"
                >
                  Retry Access
                </button>
                <button
                  type="button"
                  onClick={signOutUser}
                  className="px-5 h-11 border border-[#E5E7EB] dark:border-[#26352C] text-[#111827] dark:text-[#F3F4F6] text-sm font-semibold rounded-lg hover:bg-[#F3F4F6] dark:hover:bg-[#1A251F] cursor-pointer transition-colors"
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
        setOtpPreviewCode(res.previewOtp || null);
      } catch (err) {
        setOtpError(err instanceof Error ? err.message : 'Unable to send OTP.');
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
        setOtpPreviewCode(null);
      } catch (err) {
        setOtpError(err instanceof Error ? err.message : 'Verification failed.');
      } finally {
        setOtpBusy(false);
      }
    };

    return (
      <div className="max-w-md mx-auto px-4 sm:px-6 py-16">
        <div className="bg-white border border-[#E2E8DF] rounded-2xl p-8 space-y-6">
          <div className="text-center space-y-2">
            <KeyRound className="w-9 h-9 text-[#1B6E3A] mx-auto" />
            <p className="text-xs font-medium text-[#1B6E3A]">
              Two-Step Admin Verification
            </p>
            <h1 className="font-display text-2xl font-semibold text-[#142419]">
              Verify Email OTP
            </h1>
            <p className="text-xs text-[#4A5D50] leading-relaxed">
              Complete one-time email verification to unlock product, pricing, and order controls.
            </p>
          </div>

          {otpError && (
            <div className="p-3 bg-[#FDF4F2] border border-[#993D2D]/30 rounded-lg text-xs text-[#7A2B1E]">
              {otpError}
            </div>
          )}

          {otpMessage && (
            <div className="p-4 bg-[#F2F5F0] border border-[#1B6E3A]/30 rounded-xl text-xs text-[#142419] space-y-2.5">
              <p className="font-semibold text-[#1B6E3A]">
                {otpPreviewCode ? 'Preview Mode — Email Not Connected Yet' : 'Verification Code Sent'}
              </p>
              <p className="leading-relaxed text-[#4A5D50]">{otpMessage}</p>
              {otpPreviewCode && (
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-[#1B6E3A]/15">
                  <p className="font-mono font-semibold text-sm text-[#1B6E3A]">
                    Preview OTP: {otpPreviewCode}
                  </p>
                  <button
                    type="button"
                    onClick={() => setOtpInput(otpPreviewCode)}
                    className="px-3 py-1.5 bg-[#1B6E3A] text-white text-[11px] font-semibold rounded-md hover:bg-[#14532D] cursor-pointer"
                  >
                    Fill Code
                  </button>
                </div>
              )}
            </div>
          )}

          <button
            type="button"
            disabled={otpBusy}
            onClick={handleSendOtp}
            className="w-full py-2.5 px-4 border border-[#E2E8DF] bg-[#FAFBF9] hover:border-[#1B6E3A] text-xs font-semibold text-[#142419] rounded-lg inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
          >
            <Mail className="w-4 h-4 text-[#1B6E3A]" />
            <span>{otpRequested ? 'Resend 6-Digit Email OTP' : 'Send 6-Digit Email OTP'}</span>
          </button>

          <form onSubmit={handleVerifyOtp} className="space-y-4">
            <div>
              <label
                htmlFor="admin-otp-input"
                className="block text-xs font-semibold text-[#142419] mb-1.5"
              >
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
                className="w-full px-4 py-2.5 text-center font-mono text-lg tracking-[0.35em] bg-[#FAFBF9] border border-[#E2E8DF] rounded-lg text-[#142419] focus:outline-none focus:border-[#1B6E3A]"
              />
            </div>

            <button
              type="submit"
              disabled={otpBusy || otpInput.length !== 6}
              className="w-full py-3 px-4 bg-[#1B6E3A] text-white text-sm font-semibold rounded-lg hover:bg-[#14532D] transition-colors cursor-pointer disabled:opacity-50"
            >
              {otpBusy ? 'Verifying...' : 'Verify & Unlock Admin'}
            </button>
          </form>

          <div className="pt-2 border-t border-[#E2E8DF] text-center">
            <button
              type="button"
              onClick={signOutUser}
              className="text-xs text-[#4A5D50] hover:text-[#142419] underline underline-offset-4 cursor-pointer"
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
    setBusy(true);
    setErrorNotice(null);
    try {
      const cat = categories.find((c) => c.id === editingProduct.categoryId);
      const id = isNewProduct
        ? slugifyId(editingProduct.id || editingProduct.name)
        : editingProduct.id;
      await saveProductDoc(
        {
          ...editingProduct,
          id,
          categoryName: cat?.name || editingProduct.categoryName,
          quantityOptions:
            editingProduct.quantityOptions.length > 0
              ? editingProduct.quantityOptions
              : ['500 g', '1 kg'],
        },
        isNewProduct,
      );
      await refreshCatalog();
      setEditingProduct(null);
      flashSuccess(`Saved "${editingProduct.name}".`);
    } catch (err) {
      setErrorNotice(err instanceof Error ? err.message : 'Failed to save product.');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleAvailability = async (product: Product) => {
    setBusy(true);
    try {
      await saveProductDoc({ ...product, isAvailable: !product.isAvailable }, false);
      await refreshCatalog();
      flashSuccess(
        `${product.name} marked ${!product.isAvailable ? 'available' : 'unavailable'}.`,
      );
    } catch (err) {
      setErrorNotice(err instanceof Error ? err.message : 'Update failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteProduct = async (product: Product) => {
    setBusy(true);
    try {
      await deleteProductDoc(product.id);
      await refreshCatalog();
      flashSuccess(`Deleted "${product.name}".`);
    } catch (err) {
      setErrorNotice(err instanceof Error ? err.message : 'Delete failed.');
    } finally {
      setBusy(false);
    }
  };

  const handlePhotoUpload = async (file: File | undefined) => {
    if (!file || !editingProduct) return;
    try {
      const compressed = await compressImageFileToDataUrl(file);
      setEditingProduct({ ...editingProduct, imageUrl: compressed });
    } catch (err) {
      setErrorNotice(err instanceof Error ? err.message : 'Failed to process image.');
    }
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrorNotice(null);
    try {
      const isNew = !editingCatId;
      const slug = slugifyId(catForm.slug || catForm.name);
      const id = editingCatId || slug;
      await saveCategoryDoc({ ...catForm, id, slug }, isNew);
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
      setErrorNotice(err instanceof Error ? err.message : 'Failed to save category.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveArea = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrorNotice(null);
    try {
      const isNew = !editingAreaId;
      const id = editingAreaId || slugifyId(areaForm.name);
      await saveDeliveryAreaDoc({ ...areaForm, id }, isNew);
      await refreshCatalog();
      setAreaForm({
        id: '',
        name: '',
        city: 'Visakhapatnam',
        pincode: '',
        deliverySlot: 'Tomorrow Evening',
        isActive: true,
      });
      setEditingAreaId(null);
      flashSuccess('Delivery area saved.');
    } catch (err) {
      setErrorNotice(err instanceof Error ? err.message : 'Failed to save delivery area.');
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
      setErrorNotice(err instanceof Error ? err.message : 'Failed to save settings.');
    } finally {
      setBusy(false);
    }
  };

  const handleOrderStatusChange = async (orderId: string, nextStatus: OrderStatus) => {
    try {
      await updateOrderStatusAdmin(orderId, { orderStatus: nextStatus });
      setOrders((prev) =>
        prev.map((o) => (o.id === orderId ? { ...o, orderStatus: nextStatus } : o)),
      );
      flashSuccess('Order status updated.');
    } catch (err) {
      setErrorNotice(err instanceof Error ? err.message : 'Failed to update status.');
    }
  };

  const handlePaymentStatusChange = async (
    orderId: string,
    nextPaymentStatus: PaymentStatus,
  ) => {
    try {
      await updateOrderStatusAdmin(orderId, { paymentStatus: nextPaymentStatus });
      setOrders((prev) =>
        prev.map((o) =>
          o.id === orderId ? { ...o, paymentStatus: nextPaymentStatus } : o,
        ),
      );
      flashSuccess('Payment status updated.');
    } catch (err) {
      setErrorNotice(
        err instanceof Error ? err.message : 'Failed to update payment status.',
      );
    }
  };

  const handleResendWebhook = async (orderId: string) => {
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
      setErrorNotice(err instanceof Error ? err.message : 'Webhook failed.');
    }
  };

  const loadOrderItems = async (orderId: string) => {
    if (orderItemsMap[orderId]) return;
    try {
      const items = await fetchOrderLineItems(orderId);
      setOrderItemsMap((prev) => ({ ...prev, [orderId]: items }));
    } catch (err) {
      setErrorNotice(err instanceof Error ? err.message : 'Could not load order items.');
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[#E2E8DF]">
        <div>
          <p className="text-xs font-medium text-[#1B6E3A] mb-1">
            AHAAR Store Operations · {user.email}
          </p>
          <h1 className="font-display text-3xl font-semibold text-[#142419]">
            Admin Management Panel
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-3">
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
                  setErrorNotice(
                    err instanceof Error ? err.message : 'Failed to sync seed data.',
                  );
                } finally {
                  setBusy(false);
                }
              }}
              className="inline-flex items-center gap-2 px-4 py-2 bg-[#1B6E3A] text-white text-xs font-semibold rounded-lg hover:bg-[#14532D] cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Sync Seed Data to Database</span>
            </button>
          )}
          <button
            type="button"
            onClick={lockAdminSession}
            className="px-4 py-2 border border-[#E2E8DF] bg-white text-xs font-semibold text-[#142419] rounded-lg hover:bg-[#F2F5F0] cursor-pointer"
          >
            Lock Admin
          </button>
          <button
            type="button"
            onClick={signOutUser}
            className="px-4 py-2 border border-[#E2E8DF] bg-white text-xs font-semibold text-[#142419] rounded-lg hover:bg-[#F2F5F0] cursor-pointer"
          >
            Sign Out
          </button>
        </div>
      </div>

      {/* Notices */}
      {statusNotice && (
        <div className="p-3.5 bg-[#F2F5F0] border border-[#1B6E3A]/30 rounded-lg text-sm text-[#142419] flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-[#1B6E3A]" />
          <span>{statusNotice}</span>
        </div>
      )}
      {errorNotice && (
        <div className="p-3.5 bg-[#FDF4F2] border border-[#993D2D]/30 rounded-lg text-sm text-[#7A2B1E]">
          {errorNotice}
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            ['products', `Products (${products.length})`],
            ['categories', `Categories (${categories.length})`],
            ['orders', 'Orders & Customers'],
            ['areas', `Delivery Areas (${deliveryAreas.length})`],
            ['settings', 'Delivery Charges & Settings'],
          ] as [AdminTab, string][]
        ).map(([tabKey, label]) => (
          <button
            key={tabKey}
            type="button"
            onClick={() => setActiveTab(tabKey)}
            className={`px-4 py-2.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === tabKey
                ? 'bg-[#142419] text-white border-[#142419]'
                : 'bg-white text-[#4A5D50] border-[#E2E8DF] hover:text-[#142419]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* TAB 1: PRODUCTS */}
      {activeTab === 'products' && (
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-xl font-semibold text-[#142419]">
              Vegetable Catalog & Stock
            </h2>
            <button
              type="button"
              onClick={startNewProduct}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#1B6E3A] text-white text-xs font-semibold rounded-lg hover:bg-[#14532D] cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add Vegetable</span>
            </button>
          </div>

          {editingProduct && (
            <form
              onSubmit={handleSaveProduct}
              className="bg-white border border-[#E2E8DF] rounded-2xl p-6 space-y-5"
            >
              <div className="flex items-center justify-between border-b border-[#E2E8DF] pb-3">
                <h3 className="font-display text-lg font-semibold text-[#142419]">
                  {isNewProduct ? 'Add New Vegetable' : `Edit ${editingProduct.name}`}
                </h3>
                <button
                  type="button"
                  onClick={() => setEditingProduct(null)}
                  className="text-xs text-[#4A5D50] hover:text-[#142419] cursor-pointer"
                >
                  Cancel
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#142419] mb-1">
                    Product Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={editingProduct.name}
                    onChange={(e) =>
                      setEditingProduct({ ...editingProduct, name: e.target.value })
                    }
                    className="w-full px-3 py-2 text-sm border border-[#E2E8DF] rounded-lg bg-[#FAFBF9]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#142419] mb-1">
                    Telugu / Local Name
                  </label>
                  <input
                    type="text"
                    value={editingProduct.teluguName || ''}
                    onChange={(e) =>
                      setEditingProduct({ ...editingProduct, teluguName: e.target.value })
                    }
                    placeholder="e.g., నాటు టమాటా"
                    className="w-full px-3 py-2 text-sm border border-[#E2E8DF] rounded-lg bg-[#FAFBF9]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#142419] mb-1">
                    Category *
                  </label>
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
                    className="w-full px-3 py-2 text-sm border border-[#E2E8DF] rounded-lg bg-[#FAFBF9]"
                  >
                    {categories.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#142419] mb-1">
                    Price per kg (₹) *
                  </label>
                  <input
                    type="number"
                    required
                    min={1}
                    step="0.5"
                    value={editingProduct.pricePerKg}
                    onChange={(e) =>
                      setEditingProduct({
                        ...editingProduct,
                        pricePerKg: Number(e.target.value),
                      })
                    }
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-[#E2E8DF] rounded-lg bg-[#FAFBF9]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#142419] mb-1">
                    Available Stock (kg) *
                  </label>
                  <input
                    type="number"
                    required
                    min={0}
                    step="0.5"
                    value={editingProduct.stockKg}
                    onChange={(e) =>
                      setEditingProduct({
                        ...editingProduct,
                        stockKg: Number(e.target.value),
                      })
                    }
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-[#E2E8DF] rounded-lg bg-[#FAFBF9]"
                  />
                </div>
                <div className="flex items-end gap-5 pb-2">
                  <label className="inline-flex items-center gap-2 text-xs font-medium text-[#142419] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editingProduct.isAvailable}
                      onChange={(e) =>
                        setEditingProduct({
                          ...editingProduct,
                          isAvailable: e.target.checked,
                        })
                      }
                    />
                    <span>Available</span>
                  </label>
                  <label className="inline-flex items-center gap-2 text-xs font-medium text-[#142419] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editingProduct.isPopular}
                      onChange={(e) =>
                        setEditingProduct({
                          ...editingProduct,
                          isPopular: e.target.checked,
                        })
                      }
                    />
                    <span>Popular</span>
                  </label>
                  <label className="inline-flex items-center gap-2 text-xs font-medium text-[#142419] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editingProduct.allowCustomQuantity}
                      onChange={(e) =>
                        setEditingProduct({
                          ...editingProduct,
                          allowCustomQuantity: e.target.checked,
                        })
                      }
                    />
                    <span>Custom g</span>
                  </label>
                </div>
              </div>

              {/* Quantity Options Configurator */}
              <div className="space-y-2">
                <label className="block text-xs font-semibold text-[#142419]">
                  Configurable Quantity Options
                </label>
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
                        className={`px-3 py-1.5 text-xs font-medium rounded-md border cursor-pointer ${
                          active
                            ? 'bg-[#142419] text-white border-[#142419]'
                            : 'bg-[#FAFBF9] text-[#4A5D50] border-[#E2E8DF]'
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
                        className="px-3 py-1.5 text-xs font-medium rounded-md border bg-[#1B6E3A] text-white border-[#1B6E3A] cursor-pointer"
                      >
                        {customOpt} ×
                      </button>
                    ))}
                </div>
                <div className="flex items-center gap-2 pt-1">
                  <input
                    type="text"
                    value={customOptionInput}
                    onChange={(e) => setCustomOptionInput(e.target.value)}
                    placeholder="Add pack option (e.g., 1.5 kg)"
                    className="px-3 py-1.5 text-xs border border-[#E2E8DF] rounded-lg bg-[#FAFBF9]"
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
                    className="px-3 py-1.5 text-xs font-semibold border border-[#E2E8DF] rounded-lg hover:bg-[#F2F5F0] cursor-pointer"
                  >
                    Add Pack
                  </button>
                </div>
              </div>

              {/* Photo Upload or Studio Preset */}
              <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
                <div className="md:col-span-3 aspect-[4/3] rounded-xl overflow-hidden border border-[#E2E8DF] bg-[#F2F5F0]">
                  <ProductImage
                    src={editingProduct.imageUrl}
                    alt={editingProduct.name || 'Preview'}
                    title={editingProduct.name || 'Product Photo'}
                  />
                </div>
                <div className="md:col-span-9 space-y-3">
                  <div className="flex flex-wrap items-center gap-3">
                    <label className="inline-flex items-center gap-2 px-3.5 py-2 bg-[#FAFBF9] border border-[#E2E8DF] rounded-lg text-xs font-semibold text-[#142419] hover:border-[#1B6E3A] cursor-pointer">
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
                      className="px-3 py-2 text-xs border border-[#E2E8DF] rounded-lg bg-[#FAFBF9]"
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
                    className="w-full px-3 py-2 text-xs border border-[#E2E8DF] rounded-lg bg-[#FAFBF9]"
                  />
                  <input
                    type="text"
                    value={editingProduct.description || ''}
                    onChange={(e) =>
                      setEditingProduct({
                        ...editingProduct,
                        description: e.target.value,
                      })
                    }
                    placeholder="Short product description"
                    className="w-full px-3 py-2 text-xs border border-[#E2E8DF] rounded-lg bg-[#FAFBF9]"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="submit"
                  disabled={busy}
                  className="px-5 py-2.5 bg-[#1B6E3A] text-white text-xs font-semibold rounded-lg hover:bg-[#14532D] cursor-pointer disabled:opacity-60"
                >
                  {busy ? 'Saving...' : 'Save Product'}
                </button>
              </div>
            </form>
          )}

          {/* Product Table */}
          <div className="bg-white border border-[#E2E8DF] rounded-2xl overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-[#E2E8DF] bg-[#FAFBF9] text-xs text-[#4A5D50]">
                  <th className="py-3 px-4 font-semibold">Vegetable</th>
                  <th className="py-3 px-4 font-semibold">Category</th>
                  <th className="py-3 px-4 font-semibold">Price/kg</th>
                  <th className="py-3 px-4 font-semibold">Stock</th>
                  <th className="py-3 px-4 font-semibold">Packs</th>
                  <th className="py-3 px-4 font-semibold">Status</th>
                  <th className="py-3 px-4 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8DF]">
                {products.map((prod) => (
                  <tr key={prod.id} className="hover:bg-[#FAFBF9]">
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3">
                        <div className="w-12 h-9 rounded overflow-hidden bg-[#F2F5F0] shrink-0">
                          <ProductImage
                            src={prod.imageUrl}
                            alt={prod.name}
                            title={prod.name}
                          />
                        </div>
                        <div>
                          <div className="font-semibold text-[#142419]">{prod.name}</div>
                          {prod.teluguName && (
                            <div className="text-xs text-[#4A5D50]">{prod.teluguName}</div>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-xs text-[#4A5D50]">
                      {prod.categoryName}
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums font-semibold text-[#142419]">
                      {formatINR(prod.pricePerKg)}
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums text-xs text-[#4A5D50]">
                      {prod.stockKg} kg
                    </td>
                    <td className="py-3 px-4 text-xs text-[#4A5D50]">
                      {prod.quantityOptions.join(', ')}
                      {prod.allowCustomQuantity ? ' + Custom' : ''}
                    </td>
                    <td className="py-3 px-4">
                      <button
                        type="button"
                        onClick={() => handleToggleAvailability(prod)}
                        className={`text-xs font-semibold cursor-pointer ${
                          prod.isAvailable ? 'text-[#1B6E3A]' : 'text-[#993D2D]'
                        }`}
                      >
                        {prod.isAvailable ? 'Available' : 'Unavailable'}
                      </button>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => {
                          setIsNewProduct(false);
                          setEditingProduct(prod);
                        }}
                        aria-label={`Edit ${prod.name}`}
                        className="p-1.5 text-[#4A5D50] hover:text-[#142419] cursor-pointer mr-1"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteProduct(prod)}
                        aria-label={`Delete ${prod.name}`}
                        className="p-1.5 text-[#4A5D50] hover:text-[#993D2D] cursor-pointer"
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
          <form
            onSubmit={handleSaveCategory}
            className="lg:col-span-4 bg-white border border-[#E2E8DF] rounded-2xl p-6 space-y-4"
          >
            <h2 className="font-display text-lg font-semibold text-[#142419]">
              {editingCatId ? 'Edit Category' : 'Add Category'}
            </h2>
            <div>
              <label className="block text-xs font-semibold text-[#142419] mb-1">
                Category Name *
              </label>
              <input
                type="text"
                required
                value={catForm.name}
                onChange={(e) => setCatForm({ ...catForm, name: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-[#E2E8DF] rounded-lg bg-[#FAFBF9]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#142419] mb-1">
                Display Order
              </label>
              <input
                type="number"
                value={catForm.sortOrder}
                onChange={(e) =>
                  setCatForm({ ...catForm, sortOrder: Number(e.target.value) })
                }
                className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-[#E2E8DF] rounded-lg bg-[#FAFBF9]"
              />
            </div>
            <label className="inline-flex items-center gap-2 text-xs font-medium text-[#142419]">
              <input
                type="checkbox"
                checked={catForm.isActive}
                onChange={(e) => setCatForm({ ...catForm, isActive: e.target.checked })}
              />
              <span>Active on Storefront</span>
            </label>
            <div className="flex gap-2">
              <button
                type="submit"
                disabled={busy}
                className="px-4 py-2 bg-[#1B6E3A] text-white text-xs font-semibold rounded-lg hover:bg-[#14532D] cursor-pointer"
              >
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
                  className="px-4 py-2 border border-[#E2E8DF] text-xs font-semibold rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
              )}
            </div>
          </form>

          <div className="lg:col-span-8 bg-white border border-[#E2E8DF] rounded-2xl overflow-hidden">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-[#E2E8DF] bg-[#FAFBF9] text-xs text-[#4A5D50]">
                  <th className="py-3 px-4 font-semibold">Order</th>
                  <th className="py-3 px-4 font-semibold">Name</th>
                  <th className="py-3 px-4 font-semibold">Status</th>
                  <th className="py-3 px-4 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8DF]">
                {categories.map((cat) => (
                  <tr key={cat.id}>
                    <td className="py-3 px-4 font-mono tabular-nums text-xs">
                      {cat.sortOrder}
                    </td>
                    <td className="py-3 px-4 font-semibold text-[#142419]">
                      {cat.name}
                    </td>
                    <td className="py-3 px-4 text-xs">
                      <span className={cat.isActive ? 'text-[#1B6E3A]' : 'text-[#993D2D]'}>
                        {cat.isActive ? 'Active' : 'Hidden'}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingCatId(cat.id);
                          setCatForm(cat);
                        }}
                        className="p-1.5 text-[#4A5D50] hover:text-[#142419] cursor-pointer mr-1"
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
                          try {
                            await deleteCategoryDoc(cat.id);
                            await refreshCatalog();
                            flashSuccess('Category deleted.');
                          } catch (err) {
                            setErrorNotice(
                              err instanceof Error
                                ? err.message
                                : 'Failed to delete category.',
                            );
                          } finally {
                            setBusy(false);
                          }
                        }}
                        className="p-1.5 text-[#4A5D50] hover:text-[#993D2D] cursor-pointer"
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
          <div className="flex items-center justify-between">
            <h2 className="font-display text-xl font-semibold text-[#142419]">
              Customer Orders & Dispatch
            </h2>
            <button
              type="button"
              onClick={loadOrders}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-[#E2E8DF] bg-white text-xs font-semibold rounded-lg hover:border-[#1B6E3A] cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Refresh</span>
            </button>
          </div>

          {loadingOrders ? (
            <div className="h-40 bg-white border border-[#E2E8DF] rounded-xl animate-pulse" />
          ) : orders.length === 0 ? (
            <div className="bg-white border border-[#E2E8DF] rounded-xl p-10 text-center text-sm text-[#4A5D50]">
              No customer orders have been placed yet.
            </div>
          ) : (
            <div className="space-y-4">
              {orders.map((ord) => (
                <div
                  key={ord.id}
                  className="bg-white border border-[#E2E8DF] rounded-xl p-5 space-y-4"
                >
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[#4A5D50]">
                        <span className="font-mono font-semibold text-[#142419]">
                          {ord.orderNumber}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{ord.customerName}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">{ord.mobileNumber}</span>
                        <span aria-hidden="true">·</span>
                        <span className="text-[#1B6E3A] font-medium">
                          {ord.deliveryArea}
                        </span>
                      </div>
                      <p className="text-xs text-[#4A5D50]">
                        {ord.flatNumber}, {ord.fullAddress} (Landmark: {ord.landmark})
                        {ord.deliveryInstructions ? ` · Note: ${ord.deliveryInstructions}` : ''}
                      </p>
                      <p className="text-sm font-medium text-[#142419]">
                        {ord.itemsSummary}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 shrink-0">
                      <div className="text-right mr-2">
                        <span className="font-mono text-base font-semibold text-[#142419] tabular-nums block">
                          {formatINR(ord.finalTotal)}
                        </span>
                        <span className="text-[11px] font-mono text-[#4A5D50]">
                          {ord.totalWeightKg} kg · {ord.paymentStatus.toUpperCase()}
                        </span>
                      </div>

                      <select
                        aria-label={`Order status for ${ord.orderNumber}`}
                        value={ord.orderStatus}
                        onChange={(e) =>
                          handleOrderStatusChange(ord.id, e.target.value as OrderStatus)
                        }
                        className="px-3 py-2 text-xs font-semibold border border-[#E2E8DF] rounded-lg bg-[#FAFBF9]"
                      >
                        <option value="confirmed">Confirmed</option>
                        <option value="packing">Packing</option>
                        <option value="out_for_delivery">Out for Delivery</option>
                        <option value="delivered">Delivered</option>
                        <option value="cancelled">Cancelled</option>
                      </select>

                      <select
                        aria-label={`Payment status for ${ord.orderNumber}`}
                        value={ord.paymentStatus}
                        onChange={(e) =>
                          handlePaymentStatusChange(
                            ord.id,
                            e.target.value as PaymentStatus,
                          )
                        }
                        className="px-3 py-2 text-xs font-semibold border border-[#E2E8DF] rounded-lg bg-[#FAFBF9]"
                      >
                        <option value="pending">Pay: Pending</option>
                        <option value="paid">Pay: Paid</option>
                        <option value="failed">Pay: Failed</option>
                        <option value="refunded">Pay: Refunded</option>
                      </select>

                      <button
                        type="button"
                        onClick={() => handleResendWebhook(ord.id)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border border-[#E2E8DF] rounded-lg hover:border-[#1B6E3A] cursor-pointer"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>WhatsApp ({ord.n8nStatus})</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => loadOrderItems(ord.id)}
                        className="px-3 py-2 text-xs font-semibold text-[#1B6E3A] hover:underline cursor-pointer"
                      >
                        Items
                      </button>
                    </div>
                  </div>

                  {orderItemsMap[ord.id] && (
                    <div className="bg-[#FAFBF9] border border-[#E2E8DF] rounded-lg p-3 text-xs space-y-1">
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

      {/* TAB 4: DELIVERY AREAS */}
      {activeTab === 'areas' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleSaveArea}
            className="lg:col-span-4 bg-white border border-[#E2E8DF] rounded-2xl p-6 space-y-4"
          >
            <h2 className="font-display text-lg font-semibold text-[#142419]">
              {editingAreaId ? 'Edit Delivery Area' : 'Add Delivery Area'}
            </h2>
            <div>
              <label className="block text-xs font-semibold text-[#142419] mb-1">
                Neighborhood Name *
              </label>
              <input
                type="text"
                required
                value={areaForm.name}
                onChange={(e) => setAreaForm({ ...areaForm, name: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-[#E2E8DF] rounded-lg bg-[#FAFBF9]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#142419] mb-1">
                Pincode
              </label>
              <input
                type="text"
                value={areaForm.pincode || ''}
                onChange={(e) => setAreaForm({ ...areaForm, pincode: e.target.value })}
                className="w-full px-3 py-2 text-sm font-mono border border-[#E2E8DF] rounded-lg bg-[#FAFBF9]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#142419] mb-1">
                Delivery Slot Label
              </label>
              <input
                type="text"
                required
                value={areaForm.deliverySlot}
                onChange={(e) =>
                  setAreaForm({ ...areaForm, deliverySlot: e.target.value })
                }
                className="w-full px-3 py-2 text-sm border border-[#E2E8DF] rounded-lg bg-[#FAFBF9]"
              />
            </div>
            <label className="inline-flex items-center gap-2 text-xs font-medium text-[#142419]">
              <input
                type="checkbox"
                checked={areaForm.isActive}
                onChange={(e) => setAreaForm({ ...areaForm, isActive: e.target.checked })}
              />
              <span>Serviceable (Active)</span>
            </label>
            <div className="flex gap-2">
              <button
                type="submit"
                disabled={busy}
                className="px-4 py-2 bg-[#1B6E3A] text-white text-xs font-semibold rounded-lg hover:bg-[#14532D] cursor-pointer"
              >
                Save Area
              </button>
              {editingAreaId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingAreaId(null);
                    setAreaForm({
                      id: '',
                      name: '',
                      city: 'Visakhapatnam',
                      pincode: '',
                      deliverySlot: 'Tomorrow Evening',
                      isActive: true,
                    });
                  }}
                  className="px-4 py-2 border border-[#E2E8DF] text-xs font-semibold rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
              )}
            </div>
          </form>

          <div className="lg:col-span-8 bg-white border border-[#E2E8DF] rounded-2xl overflow-hidden">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-[#E2E8DF] bg-[#FAFBF9] text-xs text-[#4A5D50]">
                  <th className="py-3 px-4 font-semibold">Area Name</th>
                  <th className="py-3 px-4 font-semibold">Pincode</th>
                  <th className="py-3 px-4 font-semibold">Slot</th>
                  <th className="py-3 px-4 font-semibold">Status</th>
                  <th className="py-3 px-4 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8DF]">
                {deliveryAreas.map((area) => (
                  <tr key={area.id}>
                    <td className="py-3 px-4 font-semibold text-[#142419]">
                      {area.name}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-[#4A5D50]">
                      {area.pincode || '—'}
                    </td>
                    <td className="py-3 px-4 text-xs text-[#4A5D50]">
                      {area.deliverySlot}
                    </td>
                    <td className="py-3 px-4 text-xs">
                      <span
                        className={
                          area.isActive ? 'text-[#1B6E3A] font-medium' : 'text-[#993D2D]'
                        }
                      >
                        {area.isActive ? 'Active' : 'Paused'}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingAreaId(area.id);
                          setAreaForm(area);
                        }}
                        className="p-1.5 text-[#4A5D50] hover:text-[#142419] cursor-pointer mr-1"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          setBusy(true);
                          try {
                            await deleteDeliveryAreaDoc(area.id);
                            await refreshCatalog();
                            flashSuccess('Delivery area removed.');
                          } catch (err) {
                            setErrorNotice(
                              err instanceof Error
                                ? err.message
                                : 'Failed to remove delivery area.',
                            );
                          } finally {
                            setBusy(false);
                          }
                        }}
                        className="p-1.5 text-[#4A5D50] hover:text-[#993D2D] cursor-pointer"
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
          <form
            onSubmit={handleSaveSettings}
            className="lg:col-span-7 bg-white border border-[#E2E8DF] rounded-2xl p-6 space-y-5"
          >
            <h2 className="font-display text-xl font-semibold text-[#142419]">
              Delivery Charges & Support Config
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#142419] mb-1">
                  Base Charge (₹)
                </label>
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
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-[#E2E8DF] rounded-lg bg-[#FAFBF9]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#142419] mb-1">
                  Base Weight Limit (kg)
                </label>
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
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-[#E2E8DF] rounded-lg bg-[#FAFBF9]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#142419] mb-1">
                  Extra Charge / kg (₹)
                </label>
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
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-[#E2E8DF] rounded-lg bg-[#FAFBF9]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#142419] mb-1">
                  Delivery Timing Label
                </label>
                <input
                  type="text"
                  required
                  value={settingsForm.deliveryTimingLabel}
                  onChange={(e) =>
                    setSettingsForm({
                      ...settingsForm,
                      deliveryTimingLabel: e.target.value,
                    })
                  }
                  className="w-full px-3 py-2 text-sm border border-[#E2E8DF] rounded-lg bg-[#FAFBF9]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#142419] mb-1">
                  Delivery Window
                </label>
                <input
                  type="text"
                  required
                  value={settingsForm.deliveryWindow}
                  onChange={(e) =>
                    setSettingsForm({
                      ...settingsForm,
                      deliveryWindow: e.target.value,
                    })
                  }
                  className="w-full px-3 py-2 text-sm border border-[#E2E8DF] rounded-lg bg-[#FAFBF9]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#142419] mb-1">
                  Support Phone
                </label>
                <input
                  type="text"
                  value={settingsForm.supportPhone || ''}
                  onChange={(e) =>
                    setSettingsForm({ ...settingsForm, supportPhone: e.target.value })
                  }
                  className="w-full px-3 py-2 text-sm font-mono border border-[#E2E8DF] rounded-lg bg-[#FAFBF9]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#142419] mb-1">
                  Support WhatsApp
                </label>
                <input
                  type="text"
                  value={settingsForm.supportWhatsApp || ''}
                  onChange={(e) =>
                    setSettingsForm({ ...settingsForm, supportWhatsApp: e.target.value })
                  }
                  className="w-full px-3 py-2 text-sm font-mono border border-[#E2E8DF] rounded-lg bg-[#FAFBF9]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#142419] mb-1">
                  Support Email
                </label>
                <input
                  type="email"
                  value={settingsForm.supportEmail || ''}
                  onChange={(e) =>
                    setSettingsForm({ ...settingsForm, supportEmail: e.target.value })
                  }
                  className="w-full px-3 py-2 text-sm border border-[#E2E8DF] rounded-lg bg-[#FAFBF9]"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={busy}
              className="px-5 py-2.5 bg-[#1B6E3A] text-white text-xs font-semibold rounded-lg hover:bg-[#14532D] cursor-pointer disabled:opacity-60"
            >
              {busy ? 'Saving...' : 'Save Delivery & Support Settings'}
            </button>
          </form>

          <div className="lg:col-span-5 bg-white border border-[#E2E8DF] rounded-2xl p-6 space-y-4">
            <h3 className="font-display text-lg font-semibold text-[#142419]">
              Backend &amp; Security Overview
            </h3>
            <div className="space-y-3 text-sm">
              <div className="p-3.5 bg-[#FAFBF9] border border-[#E2E8DF] rounded-xl">
                <p className="font-semibold text-[#142419] text-xs mb-1">
                  Firestore Database Collections
                </p>
                <p className="text-xs font-mono text-[#4A5D50] leading-relaxed">
                  products · categories · deliveryAreas · settings/delivery · orders (+ items) · users
                </p>
              </div>
              <div className="p-3.5 bg-[#FAFBF9] border border-[#E2E8DF] rounded-xl">
                <p className="font-semibold text-[#142419] text-xs mb-1">
                  Server API Safeguards
                </p>
                <p className="text-xs text-[#4A5D50] leading-relaxed">
                  Every order sent to <span className="font-mono">POST /api/orders/place</span> verifies live Firestore prices, pack weights, stock, approved areas, phone format, and duplicate-submit protection before saving.
                </p>
              </div>
              <div className="p-3.5 bg-[#FAFBF9] border border-[#E2E8DF] rounded-xl">
                <p className="font-semibold text-[#142419] text-xs mb-1">
                  Admin Access &amp; Email OTP
                </p>
                <p className="text-xs text-[#4A5D50]">
                  {emailOtpConfigured
                    ? 'Private admin allowlist + live 6-digit email OTP provider active.'
                    : 'Private admin allowlist active (preview OTP mode until RESEND_API_KEY or N8N_OTP_WEBHOOK_URL is set).'}
                </p>
              </div>
              <div className="p-3.5 bg-[#FAFBF9] border border-[#E2E8DF] rounded-xl">
                <p className="font-semibold text-[#142419] text-xs mb-1">
                  Payment Mode (Razorpay Ready)
                </p>
                <p className="text-xs text-[#4A5D50]">
                  {integrations.razorpayConfigured
                    ? 'Live Razorpay keys are set on the server. Customer checkout is currently set to Pay on Delivery.'
                    : 'Customer checkout runs in Pay on Delivery mode. Server payment routes stay ready whenever you enable Razorpay later.'}
                </p>
              </div>
              <div className="p-3.5 bg-[#FAFBF9] border border-[#E2E8DF] rounded-xl">
                <p className="font-semibold text-[#142419] text-xs mb-1">
                  n8n WhatsApp Order Webhook
                </p>
                <p className="text-xs text-[#4A5D50]">
                  {integrations.n8nConfigured
                    ? 'n8n webhook endpoint is active and dispatches automatically after order confirmation.'
                    : 'Set N8N_WEBHOOK_URL (and optional N8N_WEBHOOK_SECRET) in environment secrets to send WhatsApp confirmations automatically.'}
                </p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
