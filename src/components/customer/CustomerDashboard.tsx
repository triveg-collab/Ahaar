import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Bell,
  CheckCircle2,
  ClipboardList,
  CreditCard,
  Heart,
  HeadphonesIcon,
  LayoutDashboard,
  Mail,
  MapPin,
  Package,
  Phone,
  Plus,
  ShoppingBag,
  Trash2,
  User as UserIcon,
} from 'lucide-react';
import { useStore } from '../../context/StoreContext.tsx';
import {
  createSupportTicket,
  fetchUserProfile,
  saveUserProfile,
  subscribeCustomerOrders,
  subscribeCustomerSupportTickets,
} from '../../lib/firestoreStore.ts';
import { formatINR } from '../../lib/pricing.ts';
import type { Order, SupportTicket, UserProfile } from '../../types/ahar.ts';
import { CustomBasketView } from '../CustomBasketView.tsx';
import { DashboardLayout, type DashboardNavItem } from '../dashboard/DashboardLayout.tsx';
import { NotificationsPanel } from '../dashboard/NotificationsPanel.tsx';
import { MyAddressesView } from '../MyAddressesView.tsx';
import { MyOrdersView } from '../MyOrdersView.tsx';
import { ProductImage } from '../ProductImage.tsx';

type CustomerTab =
  | 'overview'
  | 'orders'
  | 'payments'
  | 'addresses'
  | 'wishlist'
  | 'basket'
  | 'profile'
  | 'notifications'
  | 'support';

interface CustomerDashboardProps {
  initialTab?: CustomerTab;
  onBackToStore: () => void;
  onGoToCheckout: () => void;
}

const ORDER_DATE_FMT = new Intl.DateTimeFormat('en-IN', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});

function formatDate(value: unknown): string {
  if (!value) return 'Recent';
  let date: Date | null = null;
  if (typeof value === 'string') {
    const ms = Date.parse(value);
    if (!Number.isNaN(ms)) date = new Date(ms);
  } else if (typeof value === 'object' && value !== null && 'toDate' in value) {
    date = (value as { toDate: () => Date }).toDate();
  }
  if (!date) return 'Recent';
  try {
    return ORDER_DATE_FMT.format(date);
  } catch {
    return 'Recent';
  }
}

export function CustomerDashboard({
  initialTab = 'overview',
  onBackToStore,
  onGoToCheckout,
}: CustomerDashboardProps) {
  const {
    user,
    products,
    settings,
    integrations,
    cartCount,
    setIsCartOpen,
    wishlistItems,
    toggleWishlist,
    addToCart,
    notifications,
    notificationsLoading,
    unreadNotificationCount,
    markNotificationAsRead,
    markAllNotificationsAsRead,
    signOutUser,
  } = useStore();

  const [activeTab, setActiveTab] = useState<CustomerTab>(initialTab);
  const [orders, setOrders] = useState<Order[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(true);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);

  const [profileExists, setProfileExists] = useState(false);
  const [profileForm, setProfileForm] = useState({
    displayName: user?.displayName || '',
    mobileNumber: '',
    deliveryArea: '',
    flatNumber: '',
    fullAddress: '',
    landmark: '',
  });
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileMessage, setProfileMessage] = useState<string | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);

  const [ticketForm, setTicketForm] = useState({
    orderNumber: '',
    subject: '',
    message: '',
    mobileNumber: '',
  });
  const [ticketSaving, setTicketSaving] = useState(false);
  const [ticketMessage, setTicketMessage] = useState<string | null>(null);
  const [ticketError, setTicketError] = useState<string | null>(null);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    if (!user) return;
    setOrdersLoading(true);
    const unsubOrders = subscribeCustomerOrders(
      user.uid,
      (rows) => {
        setOrders(rows);
        setOrdersLoading(false);
      },
      () => setOrdersLoading(false),
    );
    const unsubTickets = subscribeCustomerSupportTickets(
      user.uid,
      (rows) => setTickets(rows),
      () => {},
    );
    fetchUserProfile(user.uid)
      .then((profile: UserProfile | null) => {
        if (profile) {
          setProfileExists(true);
          setProfileForm({
            displayName: profile.displayName || user.displayName || '',
            mobileNumber: profile.mobileNumber || '',
            deliveryArea: profile.deliveryArea || '',
            flatNumber: profile.flatNumber || '',
            fullAddress: profile.fullAddress || '',
            landmark: profile.landmark || '',
          });
          setTicketForm((prev) => ({
            ...prev,
            mobileNumber: prev.mobileNumber || profile.mobileNumber || '',
          }));
        } else {
          setProfileExists(false);
          setProfileForm((prev) => ({
            ...prev,
            displayName: prev.displayName || user.displayName || '',
          }));
        }
      })
      .catch(() => {});

    return () => {
      unsubOrders();
      unsubTickets();
    };
  }, [user]);

  const metrics = useMemo(() => {
    const activeCount = orders.filter(
      (o) => o.orderStatus !== 'delivered' && o.orderStatus !== 'cancelled',
    ).length;
    const deliveredCount = orders.filter((o) => o.orderStatus === 'delivered').length;
    const totalSpent = orders
      .filter((o) => o.orderStatus !== 'cancelled')
      .reduce((sum, o) => sum + Number(o.finalTotal || 0), 0);
    const paidCount = orders.filter((o) => o.paymentStatus === 'paid').length;
    return { activeCount, deliveredCount, totalSpent, paidCount };
  }, [orders]);

  const productMap = useMemo(
    () => new Map(products.map((p) => [p.id, p])),
    [products],
  );

  const navItems: DashboardNavItem[] = [
    { id: 'overview', label: 'Overview', icon: <LayoutDashboard className="w-4 h-4" />, group: 'Account' },
    { id: 'orders', label: 'My Orders', icon: <Package className="w-4 h-4" />, badge: metrics.activeCount || undefined, group: 'Account' },
    { id: 'payments', label: 'Payments', icon: <CreditCard className="w-4 h-4" />, group: 'Account' },
    { id: 'addresses', label: 'Saved Addresses', icon: <MapPin className="w-4 h-4" />, group: 'Shopping' },
    { id: 'wishlist', label: 'Wishlist', icon: <Heart className="w-4 h-4" />, badge: wishlistItems.length || undefined, group: 'Shopping' },
    { id: 'basket', label: 'Kitchen List', icon: <ClipboardList className="w-4 h-4" />, group: 'Shopping' },
    { id: 'profile', label: 'Profile', icon: <UserIcon className="w-4 h-4" />, group: 'Preferences' },
    { id: 'notifications', label: 'Notifications', icon: <Bell className="w-4 h-4" />, badge: unreadNotificationCount || undefined, group: 'Preferences' },
    { id: 'support', label: 'Support', icon: <HeadphonesIcon className="w-4 h-4" />, group: 'Preferences' },
  ];

  const tabMeta: Record<CustomerTab, { title: string; subtitle: string }> = {
    overview: { title: 'My Account', subtitle: 'Track your harvest orders, payments, saved addresses, and favourites.' },
    orders: { title: 'My Orders', subtitle: 'View order details and live delivery status updates.' },
    payments: { title: 'Payment History', subtitle: 'Review payment status across all orders linked to your account.' },
    addresses: { title: 'Saved Addresses', subtitle: 'Manage Visakhapatnam delivery locations for faster checkout.' },
    wishlist: { title: 'Wishlist & Favourites', subtitle: 'Quickly re-order vegetables you buy every week.' },
    basket: { title: 'My Kitchen List', subtitle: 'Build and save reusable household shopping lists.' },
    profile: { title: 'Profile & Information', subtitle: 'Keep your contact details accurate for smooth evening deliveries.' },
    notifications: { title: 'Notifications', subtitle: 'Important updates about your orders and support requests.' },
    support: { title: 'Customer Support', subtitle: 'Reach our Visakhapatnam team or raise a support request.' },
  };

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    if (!user?.email) return;
    setProfileSaving(true);
    setProfileError(null);
    setProfileMessage(null);
    try {
      await saveUserProfile(
        user.uid,
        {
          displayName: profileForm.displayName.trim(),
          email: user.email,
          mobileNumber: profileForm.mobileNumber.trim(),
          deliveryArea: profileForm.deliveryArea.trim(),
          flatNumber: profileForm.flatNumber.trim(),
          fullAddress: profileForm.fullAddress.trim(),
          landmark: profileForm.landmark.trim(),
        },
        profileExists,
      );
      setProfileExists(true);
      setProfileMessage('Your profile information has been saved.');
    } catch (err) {
      setProfileError(err instanceof Error ? err.message : 'Unable to save profile.');
    } finally {
      setProfileSaving(false);
    }
  };

  const handleSubmitTicket = async (e: FormEvent) => {
    e.preventDefault();
    if (!user?.email) return;
    if (ticketForm.subject.trim().length < 3 || ticketForm.message.trim().length < 10) {
      setTicketError('Please add a brief subject and at least 10 characters describing your request.');
      return;
    }
    setTicketSaving(true);
    setTicketError(null);
    setTicketMessage(null);
    try {
      await createSupportTicket({
        userId: user.uid,
        userEmail: user.email,
        customerName: profileForm.displayName.trim() || user.displayName || user.email.split('@')[0],
        mobileNumber: ticketForm.mobileNumber.trim(),
        orderNumber: ticketForm.orderNumber.trim(),
        subject: ticketForm.subject.trim(),
        message: ticketForm.message.trim(),
      });
      setTicketForm((prev) => ({ ...prev, orderNumber: '', subject: '', message: '' }));
      setTicketMessage('Support request submitted. Our team will respond right here.');
    } catch (err) {
      setTicketError(err instanceof Error ? err.message : 'Could not submit support request.');
    } finally {
      setTicketSaving(false);
    }
  };

  if (!user) return null;

  return (
    <DashboardLayout
      portalLabel="Customer Portal"
      roleLabel="Customer Account"
      userName={profileForm.displayName || user.displayName || user.email?.split('@')[0] || 'Customer'}
      userEmail={user.email || ''}
      userPhotoUrl={user.photoURL}
      navItems={navItems}
      activeTab={activeTab}
      onSelectTab={(id) => setActiveTab(id as CustomerTab)}
      pageTitle={tabMeta[activeTab].title}
      pageSubtitle={tabMeta[activeTab].subtitle}
      unreadCount={unreadNotificationCount}
      onOpenNotifications={() => setActiveTab('notifications')}
      onGoToStore={onBackToStore}
      onSignOut={() => void signOutUser()}
      headerActions={
        <button
          type="button"
          onClick={() => setIsCartOpen(true)}
          className="inline-flex items-center gap-2 px-3.5 h-10 rounded-lg bg-[#134A28] dark:bg-[#1D6F41] text-white text-xs font-semibold hover:opacity-95 cursor-pointer whitespace-nowrap"
        >
          <ShoppingBag className="w-4 h-4" />
          <span>Bag</span>
          {cartCount > 0 && (
            <span className="font-mono tabular-nums px-1.5 py-0.5 rounded bg-white/20 text-[11px]">
              {cartCount}
            </span>
          )}
        </button>
      }
    >
      {activeTab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white dark:bg-[#141E17] border border-[#DAE4DC] dark:border-[#24382A] rounded-xl p-5">
              <p className="text-xs font-medium text-[#5B7262] dark:text-[#99BBA6]">Total Orders</p>
              <p className="font-mono text-2xl font-bold text-[#132218] dark:text-[#ECF5EF] tabular-nums mt-1.5">
                {orders.length}
              </p>
              <p className="text-[11px] text-[#5B7262] dark:text-[#99BBA6] mt-1 tabular-nums">
                {metrics.deliveredCount} delivered
              </p>
            </div>
            <div className="bg-white dark:bg-[#141E17] border border-[#DAE4DC] dark:border-[#24382A] rounded-xl p-5">
              <p className="text-xs font-medium text-[#5B7262] dark:text-[#99BBA6]">Active Deliveries</p>
              <p className="font-mono text-2xl font-bold text-[#134A28] dark:text-[#6BD496] tabular-nums mt-1.5">
                {metrics.activeCount}
              </p>
              <p className="text-[11px] text-[#5B7262] dark:text-[#99BBA6] mt-1">
                In progress
              </p>
            </div>
            <div className="bg-white dark:bg-[#141E17] border border-[#DAE4DC] dark:border-[#24382A] rounded-xl p-5">
              <p className="text-xs font-medium text-[#5B7262] dark:text-[#99BBA6]">Total Ordered</p>
              <p className="font-mono text-2xl font-bold text-[#132218] dark:text-[#ECF5EF] tabular-nums mt-1.5">
                {formatINR(metrics.totalSpent)}
              </p>
              <p className="text-[11px] text-[#5B7262] dark:text-[#99BBA6] mt-1 tabular-nums">
                {metrics.paidCount} paid online
              </p>
            </div>
            <div className="bg-white dark:bg-[#141E17] border border-[#DAE4DC] dark:border-[#24382A] rounded-xl p-5">
              <p className="text-xs font-medium text-[#5B7262] dark:text-[#99BBA6]">Wishlist Items</p>
              <p className="font-mono text-2xl font-bold text-[#132218] dark:text-[#ECF5EF] tabular-nums mt-1.5">
                {wishlistItems.length}
              </p>
              <p className="text-[11px] text-[#5B7262] dark:text-[#99BBA6] mt-1">
                Saved favourites
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 bg-white dark:bg-[#141E17] border border-[#DAE4DC] dark:border-[#24382A] rounded-xl overflow-hidden">
              <div className="px-5 py-4 border-b border-[#E5ECE6] dark:border-[#203326] flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-[#132218] dark:text-[#ECF5EF]">
                  Recent Orders
                </h2>
                <button
                  type="button"
                  onClick={() => setActiveTab('orders')}
                  className="text-xs font-semibold text-[#134A28] dark:text-[#6BD496] hover:underline cursor-pointer"
                >
                  View all orders
                </button>
              </div>
              {ordersLoading ? (
                <div className="p-6 text-sm text-[#5B7262] dark:text-[#99BBA6]">Loading orders...</div>
              ) : orders.length === 0 ? (
                <div className="p-8 text-center space-y-3">
                  <Package className="w-7 h-7 mx-auto text-[#7B8F80]" />
                  <p className="text-sm font-semibold text-[#132218] dark:text-[#ECF5EF]">
                    No orders yet
                  </p>
                  <button
                    type="button"
                    onClick={onBackToStore}
                    className="px-4 py-2 rounded-lg bg-[#134A28] dark:bg-[#1D6F41] text-white text-xs font-semibold cursor-pointer"
                  >
                    Browse Fresh Vegetables
                  </button>
                </div>
              ) : (
                <div className="divide-y divide-[#E5ECE6] dark:divide-[#203326]">
                  {orders.slice(0, 5).map((order) => (
                    <div key={order.id} className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-mono text-sm font-semibold text-[#132218] dark:text-[#ECF5EF] tabular-nums">
                          {order.orderNumber}
                        </p>
                        <p className="text-xs text-[#5B7262] dark:text-[#99BBA6] truncate">
                          {formatDate(order.createdAt)} · {order.itemCount} items · {order.deliveryArea}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="font-mono text-sm font-bold text-[#132218] dark:text-[#ECF5EF] tabular-nums">
                          {formatINR(order.finalTotal)}
                        </p>
                        <p className="text-[11px] font-semibold text-[#134A28] dark:text-[#6BD496] capitalize">
                          {order.deliveryStatus || order.orderStatus.replace(/_/g, ' ')}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-white dark:bg-[#141E17] border border-[#DAE4DC] dark:border-[#24382A] rounded-xl p-5 space-y-4">
              <h2 className="text-sm font-semibold text-[#132218] dark:text-[#ECF5EF]">Quick Actions</h2>
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={onBackToStore}
                  className="w-full px-4 py-2.5 rounded-lg bg-[#134A28] dark:bg-[#1D6F41] text-white text-xs font-semibold text-left hover:opacity-95 cursor-pointer"
                >
                  Shop Fresh Harvest
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('addresses')}
                  className="w-full px-4 py-2.5 rounded-lg border border-[#DAE4DC] dark:border-[#24382A] text-xs font-semibold text-[#132218] dark:text-[#ECF5EF] text-left hover:border-[#134A28] dark:hover:border-[#6BD496] cursor-pointer"
                >
                  Manage Delivery Addresses
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('wishlist')}
                  className="w-full px-4 py-2.5 rounded-lg border border-[#DAE4DC] dark:border-[#24382A] text-xs font-semibold text-[#132218] dark:text-[#ECF5EF] text-left hover:border-[#134A28] dark:hover:border-[#6BD496] cursor-pointer"
                >
                  View Saved Wishlist ({wishlistItems.length})
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('support')}
                  className="w-full px-4 py-2.5 rounded-lg border border-[#DAE4DC] dark:border-[#24382A] text-xs font-semibold text-[#132218] dark:text-[#ECF5EF] text-left hover:border-[#134A28] dark:hover:border-[#6BD496] cursor-pointer"
                >
                  Contact Support
                </button>
              </div>
              {cartCount > 0 && (
                <button
                  type="button"
                  onClick={onGoToCheckout}
                  className="w-full px-4 py-2.5 rounded-lg bg-[#EDF4EF] dark:bg-[#183022] text-[#134A28] dark:text-[#6BD496] text-xs font-semibold cursor-pointer"
                >
                  Proceed to Checkout ({cartCount} items)
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'orders' && <MyOrdersView onBackToShop={onBackToStore} />}

      {activeTab === 'payments' && (
        <div className="space-y-4">
          <div className="p-4 rounded-xl bg-[#F0F7F2] dark:bg-[#12261B] border border-[#CFE0D4] dark:border-[#1F4431] text-xs text-[#2B4635] dark:text-[#BFE4CE]">
            {integrations.razorpayConfigured
              ? 'Online payments are securely verified through Razorpay before orders are marked as paid.'
              : 'Online payment gateway verification is not yet connected on this server. Current orders use Pay on Delivery and remain pending until confirmed.'}
          </div>

          <div className="bg-white dark:bg-[#141E17] border border-[#DAE4DC] dark:border-[#24382A] rounded-xl overflow-x-auto">
            <table className="w-full text-left text-xs min-w-[640px]">
              <thead className="border-b border-[#E5ECE6] dark:border-[#203326] text-[#5B7262] dark:text-[#99BBA6]">
                <tr>
                  <th className="px-4 py-3 font-semibold">Order</th>
                  <th className="px-4 py-3 font-semibold">Date</th>
                  <th className="px-4 py-3 font-semibold">Method</th>
                  <th className="px-4 py-3 font-semibold">Reference</th>
                  <th className="px-4 py-3 font-semibold text-right">Amount</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5ECE6] dark:divide-[#203326]">
                {orders.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-[#5B7262] dark:text-[#99BBA6]">
                      No payment records yet.
                    </td>
                  </tr>
                ) : (
                  orders.map((order) => (
                    <tr key={order.id}>
                      <td className="px-4 py-3 font-mono font-semibold text-[#132218] dark:text-[#ECF5EF] tabular-nums">
                        {order.orderNumber}
                      </td>
                      <td className="px-4 py-3 text-[#4B6152] dark:text-[#B4D0BE] tabular-nums">
                        {formatDate(order.createdAt)}
                      </td>
                      <td className="px-4 py-3 text-[#4B6152] dark:text-[#B4D0BE] capitalize">
                        {(order.paymentProvider || 'pay_on_delivery').replace(/_/g, ' ')}
                      </td>
                      <td className="px-4 py-3 font-mono text-[11px] text-[#5B7262] dark:text-[#99BBA6]">
                        {order.razorpayPaymentId && order.razorpayPaymentId !== 'pending'
                          ? order.razorpayPaymentId
                          : 'Awaiting settlement'}
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-semibold text-[#132218] dark:text-[#ECF5EF] tabular-nums">
                        {formatINR(order.finalTotal)}
                      </td>
                      <td className="px-4 py-3 font-semibold capitalize">
                        <span
                          className={
                            order.paymentStatus === 'paid'
                              ? 'text-[#134A28] dark:text-[#6BD496]'
                              : order.paymentStatus === 'failed'
                                ? 'text-[#B42318] dark:text-[#F97066]'
                                : 'text-[#92400E] dark:text-[#FCD34D]'
                          }
                        >
                          {order.paymentStatus}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'addresses' && (
        <MyAddressesView onBackToShop={onBackToStore} onProceedToCheckout={onGoToCheckout} />
      )}

      {activeTab === 'wishlist' && (
        <div className="space-y-4">
          {wishlistItems.length === 0 ? (
            <div className="p-10 bg-white dark:bg-[#141E17] border border-[#DAE4DC] dark:border-[#24382A] rounded-xl text-center space-y-3">
              <Heart className="w-7 h-7 mx-auto text-[#7B8F80]" />
              <p className="text-sm font-semibold text-[#132218] dark:text-[#ECF5EF]">
                Your wishlist is empty
              </p>
              <p className="text-xs text-[#5B7262] dark:text-[#99BBA6]">
                Tap the heart icon on any vegetable card to save it here for quick reordering.
              </p>
              <button
                type="button"
                onClick={onBackToStore}
                className="px-4 py-2 rounded-lg bg-[#134A28] dark:bg-[#1D6F41] text-white text-xs font-semibold cursor-pointer"
              >
                Explore Storefront
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {wishlistItems.map((item) => {
                const liveProduct = productMap.get(item.productId || item.id);
                const available = liveProduct ? liveProduct.isAvailable && liveProduct.stockKg > 0 : false;
                return (
                  <div
                    key={item.id}
                    className="bg-white dark:bg-[#141E17] border border-[#DAE4DC] dark:border-[#24382A] rounded-xl overflow-hidden flex flex-col"
                  >
                    <div className="aspect-[16/10] bg-[#EDF3EE] dark:bg-[#1C2A20] overflow-hidden">
                      <ProductImage
                        src={liveProduct?.imageUrl || item.imageUrl || ''}
                        alt={liveProduct?.name || item.productName}
                        title={liveProduct?.name || item.productName}
                      />
                    </div>
                    <div className="p-4 flex-1 flex flex-col gap-3">
                      <div>
                        <h3 className="text-sm font-semibold text-[#132218] dark:text-[#ECF5EF]">
                          {liveProduct?.name || item.productName}
                        </h3>
                        <p className="text-xs text-[#5B7262] dark:text-[#99BBA6]">
                          {liveProduct?.teluguName || item.teluguName} ·{' '}
                          <span className="font-mono tabular-nums">
                            {formatINR(liveProduct?.pricePerKg ?? item.pricePerKg)}/kg
                          </span>
                        </p>
                      </div>
                      <div className="mt-auto flex items-center gap-2">
                        <button
                          type="button"
                          disabled={!liveProduct || !available}
                          onClick={() => {
                            if (liveProduct) addToCart(liveProduct, '500 g', 500);
                          }}
                          className="flex-1 h-9 px-3 rounded-lg bg-[#134A28] dark:bg-[#1D6F41] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-45"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>{available ? 'Add 500 g' : 'Out of stock'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (liveProduct) {
                              void toggleWishlist(liveProduct);
                            }
                          }}
                          aria-label={`Remove ${item.productName} from wishlist`}
                          className="w-9 h-9 rounded-lg border border-[#DAE4DC] dark:border-[#24382A] text-[#B42318] dark:text-[#F97066] hover:bg-[#FEF2F2] dark:hover:bg-[#2C1616] flex items-center justify-center cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {activeTab === 'basket' && <CustomBasketView onBackToShop={onBackToStore} />}

      {activeTab === 'profile' && (
        <form
          onSubmit={handleSaveProfile}
          className="max-w-2xl bg-white dark:bg-[#141E17] border border-[#DAE4DC] dark:border-[#24382A] rounded-xl p-6 space-y-5"
        >
          <div className="flex items-center gap-3.5 pb-4 border-b border-[#E5ECE6] dark:border-[#203326]">
            {user.photoURL ? (
              <img
                src={user.photoURL}
                alt={profileForm.displayName || 'Customer'}
                referrerPolicy="no-referrer"
                className="w-12 h-12 rounded-full object-cover"
              />
            ) : (
              <div className="w-12 h-12 rounded-full bg-[#134A28] dark:bg-[#1D6F41] text-white font-semibold flex items-center justify-center">
                {(profileForm.displayName || user.email || 'U').charAt(0).toUpperCase()}
              </div>
            )}
            <div className="min-w-0">
              <p className="text-sm font-semibold text-[#132218] dark:text-[#ECF5EF] truncate">
                {profileForm.displayName || user.displayName || 'AHAAR Customer'}
              </p>
              <p className="text-xs text-[#5B7262] dark:text-[#99BBA6] truncate">{user.email}</p>
            </div>
          </div>

          {profileMessage && (
            <div className="p-3 rounded-lg bg-[#E8F5EC] dark:bg-[#132B1D] text-xs font-medium text-[#134A28] dark:text-[#6BD496] inline-flex items-center gap-2 w-full">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{profileMessage}</span>
            </div>
          )}
          {profileError && (
            <div className="p-3 rounded-lg bg-[#FEF2F2] dark:bg-[#2C1616] text-xs text-[#B42318] dark:text-[#FCA5A5]">
              {profileError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="space-y-1.5 text-xs font-medium text-[#3B5242] dark:text-[#B4D0BE]">
              <span>Full Name</span>
              <input
                type="text"
                value={profileForm.displayName}
                onChange={(e) => setProfileForm((p) => ({ ...p, displayName: e.target.value }))}
                className="w-full h-10 px-3 rounded-lg border border-[#DAE4DC] dark:border-[#24382A] bg-[#F6F8F5] dark:bg-[#1A291F] text-sm text-[#132218] dark:text-[#ECF5EF]"
              />
            </label>
            <label className="space-y-1.5 text-xs font-medium text-[#3B5242] dark:text-[#B4D0BE]">
              <span>Mobile Number</span>
              <input
                type="tel"
                value={profileForm.mobileNumber}
                onChange={(e) => setProfileForm((p) => ({ ...p, mobileNumber: e.target.value }))}
                placeholder="10-digit mobile number"
                className="w-full h-10 px-3 rounded-lg border border-[#DAE4DC] dark:border-[#24382A] bg-[#F6F8F5] dark:bg-[#1A291F] text-sm text-[#132218] dark:text-[#ECF5EF] font-mono"
              />
            </label>
            <label className="space-y-1.5 text-xs font-medium text-[#3B5242] dark:text-[#B4D0BE]">
              <span>Preferred Area</span>
              <input
                type="text"
                value={profileForm.deliveryArea}
                onChange={(e) => setProfileForm((p) => ({ ...p, deliveryArea: e.target.value }))}
                placeholder="e.g., MVP Colony"
                className="w-full h-10 px-3 rounded-lg border border-[#DAE4DC] dark:border-[#24382A] bg-[#F6F8F5] dark:bg-[#1A291F] text-sm text-[#132218] dark:text-[#ECF5EF]"
              />
            </label>
            <label className="space-y-1.5 text-xs font-medium text-[#3B5242] dark:text-[#B4D0BE]">
              <span>House / Flat No.</span>
              <input
                type="text"
                value={profileForm.flatNumber}
                onChange={(e) => setProfileForm((p) => ({ ...p, flatNumber: e.target.value }))}
                placeholder="e.g., Flat 302"
                className="w-full h-10 px-3 rounded-lg border border-[#DAE4DC] dark:border-[#24382A] bg-[#F6F8F5] dark:bg-[#1A291F] text-sm text-[#132218] dark:text-[#ECF5EF]"
              />
            </label>
          </div>

          <label className="block space-y-1.5 text-xs font-medium text-[#3B5242] dark:text-[#B4D0BE]">
            <span>Street / Address</span>
            <input
              type="text"
              value={profileForm.fullAddress}
              onChange={(e) => setProfileForm((p) => ({ ...p, fullAddress: e.target.value }))}
              className="w-full h-10 px-3 rounded-lg border border-[#DAE4DC] dark:border-[#24382A] bg-[#F6F8F5] dark:bg-[#1A291F] text-sm text-[#132218] dark:text-[#ECF5EF]"
            />
          </label>

          <label className="block space-y-1.5 text-xs font-medium text-[#3B5242] dark:text-[#B4D0BE]">
            <span>Landmark</span>
            <input
              type="text"
              value={profileForm.landmark}
              onChange={(e) => setProfileForm((p) => ({ ...p, landmark: e.target.value }))}
              className="w-full h-10 px-3 rounded-lg border border-[#DAE4DC] dark:border-[#24382A] bg-[#F6F8F5] dark:bg-[#1A291F] text-sm text-[#132218] dark:text-[#ECF5EF]"
            />
          </label>

          <div className="pt-2">
            <button
              type="submit"
              disabled={profileSaving}
              className="px-5 h-10 rounded-lg bg-[#134A28] dark:bg-[#1D6F41] text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
            >
              {profileSaving ? 'Saving...' : 'Save Profile Changes'}
            </button>
          </div>
        </form>
      )}

      {activeTab === 'notifications' && (
        <NotificationsPanel
          notifications={notifications}
          loading={notificationsLoading}
          onMarkRead={(id) => void markNotificationAsRead(id)}
          onMarkAllRead={() => void markAllNotificationsAsRead()}
        />
      )}

      {activeTab === 'support' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-6">
            <form
              onSubmit={handleSubmitTicket}
              className="bg-white dark:bg-[#141E17] border border-[#DAE4DC] dark:border-[#24382A] rounded-xl p-6 space-y-4"
            >
              <h2 className="text-sm font-semibold text-[#132218] dark:text-[#ECF5EF]">
                Raise a Support Request
              </h2>
              {ticketMessage && (
                <div className="p-3 rounded-lg bg-[#E8F5EC] dark:bg-[#132B1D] text-xs text-[#134A28] dark:text-[#6BD496]">
                  {ticketMessage}
                </div>
              )}
              {ticketError && (
                <div className="p-3 rounded-lg bg-[#FEF2F2] dark:bg-[#2C1616] text-xs text-[#B42318] dark:text-[#FCA5A5]">
                  {ticketError}
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="space-y-1 text-xs font-medium text-[#3B5242] dark:text-[#B4D0BE]">
                  <span>Order Number (optional)</span>
                  <input
                    type="text"
                    value={ticketForm.orderNumber}
                    onChange={(e) => setTicketForm((p) => ({ ...p, orderNumber: e.target.value }))}
                    placeholder="e.g., AHR-261230-1A2B"
                    className="w-full h-10 px-3 rounded-lg border border-[#DAE4DC] dark:border-[#24382A] bg-[#F6F8F5] dark:bg-[#1A291F] text-sm font-mono text-[#132218] dark:text-[#ECF5EF]"
                  />
                </label>
                <label className="space-y-1 text-xs font-medium text-[#3B5242] dark:text-[#B4D0BE]">
                  <span>Contact Mobile</span>
                  <input
                    type="tel"
                    value={ticketForm.mobileNumber}
                    onChange={(e) => setTicketForm((p) => ({ ...p, mobileNumber: e.target.value }))}
                    placeholder="10-digit mobile"
                    className="w-full h-10 px-3 rounded-lg border border-[#DAE4DC] dark:border-[#24382A] bg-[#F6F8F5] dark:bg-[#1A291F] text-sm font-mono text-[#132218] dark:text-[#ECF5EF]"
                  />
                </label>
              </div>
              <label className="block space-y-1 text-xs font-medium text-[#3B5242] dark:text-[#B4D0BE]">
                <span>Subject</span>
                <input
                  type="text"
                  required
                  value={ticketForm.subject}
                  onChange={(e) => setTicketForm((p) => ({ ...p, subject: e.target.value }))}
                  placeholder="e.g., Change evening delivery time"
                  className="w-full h-10 px-3 rounded-lg border border-[#DAE4DC] dark:border-[#24382A] bg-[#F6F8F5] dark:bg-[#1A291F] text-sm text-[#132218] dark:text-[#ECF5EF]"
                />
              </label>
              <label className="block space-y-1 text-xs font-medium text-[#3B5242] dark:text-[#B4D0BE]">
                <span>Message</span>
                <textarea
                  rows={4}
                  required
                  value={ticketForm.message}
                  onChange={(e) => setTicketForm((p) => ({ ...p, message: e.target.value }))}
                  placeholder="Share details so our team can help quickly."
                  className="w-full p-3 rounded-lg border border-[#DAE4DC] dark:border-[#24382A] bg-[#F6F8F5] dark:bg-[#1A291F] text-sm text-[#132218] dark:text-[#ECF5EF]"
                />
              </label>
              <button
                type="submit"
                disabled={ticketSaving}
                className="px-5 h-10 rounded-lg bg-[#134A28] dark:bg-[#1D6F41] text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
              >
                {ticketSaving ? 'Submitting...' : 'Submit Support Request'}
              </button>
            </form>

            <div className="bg-white dark:bg-[#141E17] border border-[#DAE4DC] dark:border-[#24382A] rounded-xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-[#E5ECE6] dark:border-[#203326]">
                <h3 className="text-sm font-semibold text-[#132218] dark:text-[#ECF5EF]">
                  My Support Requests ({tickets.length})
                </h3>
              </div>
              {tickets.length === 0 ? (
                <p className="p-6 text-xs text-[#5B7262] dark:text-[#99BBA6]">
                  No support requests submitted yet.
                </p>
              ) : (
                <div className="divide-y divide-[#E5ECE6] dark:divide-[#203326]">
                  {tickets.map((tkt) => (
                    <div key={tkt.id} className="p-5 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-sm font-semibold text-[#132218] dark:text-[#ECF5EF]">
                          {tkt.subject}
                        </p>
                        <span className="text-[11px] font-semibold capitalize text-[#134A28] dark:text-[#6BD496]">
                          {tkt.status.replace('_', ' ')}
                        </span>
                      </div>
                      <p className="text-xs text-[#4B6152] dark:text-[#B4D0BE] leading-relaxed">
                        {tkt.message}
                      </p>
                      {tkt.adminReply && (
                        <div className="p-3 rounded-lg bg-[#F0F7F2] dark:bg-[#12261B] border border-[#CFE0D4] dark:border-[#1F4431] text-xs text-[#132218] dark:text-[#ECF5EF]">
                          <strong className="text-[#134A28] dark:text-[#6BD496]">Team Reply: </strong>
                          {tkt.adminReply}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="bg-white dark:bg-[#141E17] border border-[#DAE4DC] dark:border-[#24382A] rounded-xl p-5 space-y-4 h-fit">
            <h2 className="text-sm font-semibold text-[#132218] dark:text-[#ECF5EF]">
              Direct Contact
            </h2>
            <div className="space-y-3 text-xs text-[#4B6152] dark:text-[#B4D0BE]">
              {settings.supportPhone && (
                <a
                  href={`tel:${settings.supportPhone}`}
                  className="flex items-center gap-2.5 p-3 rounded-lg bg-[#F6F8F5] dark:bg-[#1A291F] hover:text-[#134A28] dark:hover:text-[#6BD496]"
                >
                  <Phone className="w-4 h-4 shrink-0" />
                  <span className="font-mono">{settings.supportPhone}</span>
                </a>
              )}
              {settings.supportEmail && (
                <a
                  href={`mailto:${settings.supportEmail}`}
                  className="flex items-center gap-2.5 p-3 rounded-lg bg-[#F6F8F5] dark:bg-[#1A291F] hover:text-[#134A28] dark:hover:text-[#6BD496]"
                >
                  <Mail className="w-4 h-4 shrink-0" />
                  <span className="truncate">{settings.supportEmail}</span>
                </a>
              )}
              {settings.supportWhatsApp && (
                <a
                  href={`https://wa.me/${settings.supportWhatsApp.replace(/\D/g, '')}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block text-center py-2.5 px-4 rounded-lg bg-[#134A28] dark:bg-[#1D6F41] text-white font-semibold"
                >
                  Message on WhatsApp
                </a>
              )}
              <p className="text-[11px] text-[#5B7262] dark:text-[#99BBA6] pt-1">
                Daily support available for evening delivery orders.
              </p>
            </div>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}
