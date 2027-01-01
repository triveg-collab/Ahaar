import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bell,
  CalendarClock,
  CheckCircle2,
  History,
  MapPin,
  Navigation,
  Phone,
  RefreshCw,
  Truck,
  User as UserIcon,
} from 'lucide-react';
import { useStore } from '../../context/StoreContext.tsx';
import { authFetch, safeParseJson } from '../../lib/firebase.ts';
import { subscribePartnerOrders } from '../../lib/firestoreStore.ts';
import { buildGoogleMapsNavigationUrl } from '../../lib/location.ts';
import { formatINR } from '../../lib/pricing.ts';
import type { DeliveryStatus, Order } from '../../types/ahar.ts';
import { DashboardLayout, type DashboardNavItem } from '../dashboard/DashboardLayout.tsx';
import { NotificationsPanel } from '../dashboard/NotificationsPanel.tsx';

type PartnerTab = 'today' | 'upcoming' | 'history' | 'notifications' | 'profile';

interface DeliveryPartnerDashboardProps {
  onBackToStore: () => void;
}

function getTodayIso(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

export function DeliveryPartnerDashboard({ onBackToStore }: DeliveryPartnerDashboardProps) {
  const {
    user,
    deliveryPartnerProfile,
    notifications,
    notificationsLoading,
    unreadNotificationCount,
    markNotificationAsRead,
    markAllNotificationsAsRead,
    signOutUser,
  } = useStore();

  const [activeTab, setActiveTab] = useState<PartnerTab>('today');
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);
  const [failedOrderId, setFailedOrderId] = useState<string | null>(null);
  const [failedReason, setFailedReason] = useState('');
  const [actionMessage, setActionMessage] = useState<string | null>(null);

  const loadViaApiFallback = useCallback(async () => {
    try {
      const res = await authFetch('/api/delivery/orders');
      const { data } = await safeParseJson<{ orders?: Order[]; error?: string }>(res);
      if (res.ok && Array.isArray(data?.orders)) {
        setOrders(data.orders);
        setError(null);
      } else if (data?.error) {
        setError(data.error);
      }
    } catch {
      setError('Unable to load assigned deliveries right now.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!deliveryPartnerProfile?.email) {
      setLoading(false);
      return;
    }
    setLoading(true);
    const unsub = subscribePartnerOrders(
      deliveryPartnerProfile.email,
      (rows) => {
        setOrders(rows);
        setError(null);
        setLoading(false);
      },
      () => {
        void loadViaApiFallback();
      },
    );
    return unsub;
  }, [deliveryPartnerProfile?.email, loadViaApiFallback]);

  const todayIso = getTodayIso();

  const grouped = useMemo(() => {
    const isCompleted = (o: Order) =>
      o.deliveryStatus === 'Delivered' ||
      o.deliveryStatus === 'Failed Delivery' ||
      o.deliveryStatus === 'Cancelled' ||
      o.orderStatus === 'delivered' ||
      o.orderStatus === 'cancelled';

    const active = orders.filter((o) => !isCompleted(o));
    const history = orders.filter(isCompleted);
    const today = active.filter((o) => !o.deliveryDate || o.deliveryDate <= todayIso);
    const upcoming = active.filter((o) => Boolean(o.deliveryDate && o.deliveryDate > todayIso));

    const completedToday = history.filter((o) => {
      if (o.deliveryStatus !== 'Delivered' && o.orderStatus !== 'delivered') return false;
      const d = o.deliveredAt || '';
      return d.startsWith(todayIso);
    }).length;

    return { today, upcoming, history, completedToday, pendingTotal: active.length };
  }, [orders, todayIso]);

  const handleStatusUpdate = async (
    order: Order,
    nextStatus: DeliveryStatus,
    reason?: string,
  ) => {
    if (nextStatus === 'Failed Delivery' && (!reason || reason.trim().length < 3)) {
      setError('Please enter a short reason before marking a delivery as failed.');
      return;
    }
    setBusyOrderId(order.id);
    setError(null);
    setActionMessage(null);
    try {
      const res = await authFetch(`/api/delivery/orders/${encodeURIComponent(order.id)}/status`, {
        method: 'POST',
        body: JSON.stringify({
          deliveryStatus: nextStatus,
          ...(reason ? { failedReason: reason.trim() } : {}),
        }),
      });
      const { data } = await safeParseJson<{ error?: string; ok?: boolean }>(res);
      if (!res.ok) {
        throw new Error(data?.error || 'Could not update delivery status.');
      }
      setActionMessage(`Order ${order.orderNumber} updated to "${nextStatus}".`);
      setFailedOrderId(null);
      setFailedReason('');
      setOrders((prev) =>
        prev.map((row) =>
          row.id === order.id
            ? {
                ...row,
                deliveryStatus: nextStatus,
                ...(nextStatus === 'Delivered'
                  ? { orderStatus: 'delivered', deliveredAt: new Date().toISOString() }
                  : {}),
                ...(nextStatus === 'Failed Delivery' && reason
                  ? { failedReason: reason.trim() }
                  : {}),
              }
            : row,
        ),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Status update failed.');
    } finally {
      setBusyOrderId(null);
    }
  };

  const navItems: DashboardNavItem[] = [
    {
      id: 'today',
      label: "Today's Deliveries",
      icon: <Truck className="w-4 h-4" />,
      badge: grouped.today.length || undefined,
      group: 'Deliveries',
    },
    {
      id: 'upcoming',
      label: 'Upcoming',
      icon: <CalendarClock className="w-4 h-4" />,
      badge: grouped.upcoming.length || undefined,
      group: 'Deliveries',
    },
    {
      id: 'history',
      label: 'History',
      icon: <History className="w-4 h-4" />,
      group: 'Deliveries',
    },
    {
      id: 'notifications',
      label: 'Notifications',
      icon: <Bell className="w-4 h-4" />,
      badge: unreadNotificationCount || undefined,
      group: 'Account',
    },
    {
      id: 'profile',
      label: 'My Profile',
      icon: <UserIcon className="w-4 h-4" />,
      group: 'Account',
    },
  ];

  const renderOrderCard = (order: Order, readOnly = false) => {
    const snap = order.deliveryAddressSnapshot;
    const recipientName = snap?.receiverName || order.customerName;
    const recipientPhone = snap?.receiverMobile || order.mobileNumber;
    const addressLine =
      snap?.fullFormattedAddress ||
      [order.flatNumber, order.fullAddress, order.landmark, order.deliveryArea]
        .filter(Boolean)
        .join(', ');
    const mapsUrl = buildGoogleMapsNavigationUrl({
      latitude: snap?.latitude ?? order.deliveryLocation?.latitude ?? null,
      longitude: snap?.longitude ?? order.deliveryLocation?.longitude ?? null,
      formattedAddress: addressLine,
    });
    const busy = busyOrderId === order.id;

    return (
      <article
        key={order.id}
        className="bg-white dark:bg-[#141E17] border border-[#DAE4DC] dark:border-[#24382A] rounded-xl p-5 space-y-4"
      >
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <p className="font-mono text-base font-bold text-[#132218] dark:text-[#ECF5EF] tabular-nums">
              {order.orderNumber}
            </p>
            <p className="text-xs text-[#5B7262] dark:text-[#99BBA6] mt-0.5">
              {order.deliveryDate || 'Tomorrow'} · {order.preferredDeliverySlot}
            </p>
          </div>
          <span className="text-xs font-semibold px-2.5 py-1 rounded-md bg-[#E8F5EC] dark:bg-[#132B1D] text-[#134A28] dark:text-[#6BD496]">
            {order.deliveryStatus || 'Assigned'}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div className="space-y-1">
            <p className="font-semibold text-[#132218] dark:text-[#ECF5EF]">{recipientName}</p>
            <div className="flex flex-wrap items-center gap-3">
              <a
                href={`tel:${recipientPhone}`}
                className="inline-flex items-center gap-1.5 font-mono text-[#134A28] dark:text-[#6BD496] font-semibold hover:underline"
              >
                <Phone className="w-3.5 h-3.5" />
                <span>{recipientPhone}</span>
              </a>
              <a
                href={`https://wa.me/${recipientPhone.replace(/\D/g, '').length === 10 ? `91${recipientPhone.replace(/\D/g, '')}` : recipientPhone.replace(/\D/g, '')}`}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[#4B6152] dark:text-[#B4D0BE] hover:underline"
              >
                WhatsApp
              </a>
            </div>
          </div>

          <div className="flex items-start gap-1.5 text-[#4B6152] dark:text-[#B4D0BE]">
            <MapPin className="w-4 h-4 shrink-0 mt-0.5 text-[#134A28] dark:text-[#6BD496]" />
            <span>{addressLine}</span>
          </div>
        </div>

        <div className="p-3 rounded-lg bg-[#F6F8F5] dark:bg-[#101A13] text-xs space-y-1">
          <p className="text-[#132218] dark:text-[#ECF5EF] font-medium">{order.itemsSummary}</p>
          <p className="font-mono tabular-nums text-[#5B7262] dark:text-[#99BBA6]">
            {order.totalWeightKg} kg · {formatINR(order.finalTotal)} · Payment: {order.paymentStatus}
          </p>
          {order.deliveryInstructions && (
            <p className="text-[#92400E] dark:text-[#FCD34D]">
              Note: {order.deliveryInstructions}
            </p>
          )}
          {order.failedReason && (
            <p className="text-[#B42318] dark:text-[#F97066]">
              Failed reason: {order.failedReason}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-1">
          <a
            href={mapsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-1.5 px-4 min-h-[44px] rounded-lg border border-[#134A28] dark:border-[#6BD496] text-[#134A28] dark:text-[#6BD496] text-xs font-semibold hover:bg-[#EDF5EF] dark:hover:bg-[#162C1E]"
          >
            <Navigation className="w-4 h-4" />
            <span>Navigate in Google Maps</span>
          </a>

          {!readOnly && (
            <>
              {(order.deliveryStatus === 'Assigned' || !order.deliveryStatus) && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleStatusUpdate(order, 'Accepted')}
                  className="px-4 min-h-[44px] rounded-lg bg-[#134A28] dark:bg-[#1D6F41] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  Accept Delivery
                </button>
              )}
              {order.deliveryStatus === 'Accepted' && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleStatusUpdate(order, 'Picked Up')}
                  className="px-4 min-h-[44px] rounded-lg bg-[#134A28] dark:bg-[#1D6F41] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  Mark Picked Up
                </button>
              )}
              {order.deliveryStatus === 'Picked Up' && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleStatusUpdate(order, 'Out for Delivery')}
                  className="px-4 min-h-[44px] rounded-lg bg-[#134A28] dark:bg-[#1D6F41] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  Out for Delivery
                </button>
              )}
              {order.deliveryStatus === 'Out for Delivery' && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleStatusUpdate(order, 'Delivered')}
                  className="inline-flex items-center gap-1.5 px-4 min-h-[44px] rounded-lg bg-[#134A28] dark:bg-[#1D6F41] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Mark Delivered</span>
                </button>
              )}
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setFailedOrderId((curr) => (curr === order.id ? null : order.id));
                  setFailedReason('');
                }}
                className="px-4 min-h-[44px] rounded-lg border border-[#FECACA] dark:border-[#7F1D1D] text-[#B42318] dark:text-[#F97066] text-xs font-semibold cursor-pointer"
              >
                Failed Delivery
              </button>
            </>
          )}
        </div>

        {!readOnly && failedOrderId === order.id && (
          <div className="p-3.5 rounded-lg bg-[#FEF2F2] dark:bg-[#2C1616] border border-[#FECACA] dark:border-[#7F1D1D] space-y-2.5">
            <label className="block text-xs font-semibold text-[#7F1D1D] dark:text-[#FCA5A5]">
              Required reason for failed delivery
            </label>
            <input
              type="text"
              value={failedReason}
              onChange={(e) => setFailedReason(e.target.value)}
              placeholder="e.g., Customer unreachable after 3 calls"
              className="w-full h-10 px-3 rounded-lg border border-[#FECACA] dark:border-[#7F1D1D] bg-white dark:bg-[#141E17] text-xs text-[#132218] dark:text-[#ECF5EF]"
            />
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleStatusUpdate(order, 'Failed Delivery', failedReason)}
                className="px-4 h-9 rounded-lg bg-[#B42318] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                Confirm Failed Delivery
              </button>
              <button
                type="button"
                onClick={() => setFailedOrderId(null)}
                className="px-3 h-9 text-xs text-[#4B6152] dark:text-[#B4D0BE] cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </article>
    );
  };

  return (
    <DashboardLayout
      portalLabel="Delivery Partner Portal"
      roleLabel={deliveryPartnerProfile?.assignedArea || 'Delivery Staff'}
      userName={deliveryPartnerProfile?.name || user?.displayName || 'Delivery Partner'}
      userEmail={deliveryPartnerProfile?.email || user?.email || ''}
      userPhotoUrl={user?.photoURL}
      navItems={navItems}
      activeTab={activeTab}
      onSelectTab={(id) => setActiveTab(id as PartnerTab)}
      pageTitle={
        activeTab === 'today'
          ? "Today's Deliveries"
          : activeTab === 'upcoming'
            ? 'Upcoming Deliveries'
            : activeTab === 'history'
              ? 'Delivery History'
              : activeTab === 'notifications'
                ? 'Notifications'
                : 'Partner Profile'
      }
      pageSubtitle="You only see orders assigned specifically to your delivery account."
      unreadCount={unreadNotificationCount}
      onOpenNotifications={() => setActiveTab('notifications')}
      onGoToStore={onBackToStore}
      onSignOut={() => void signOutUser()}
      headerActions={
        <button
          type="button"
          onClick={() => void loadViaApiFallback()}
          aria-label="Refresh deliveries"
          className="inline-flex items-center gap-1.5 px-3 h-10 rounded-lg border border-[#DAE4DC] dark:border-[#24382A] bg-white dark:bg-[#141E17] text-xs font-semibold text-[#132218] dark:text-[#ECF5EF] cursor-pointer"
        >
          <RefreshCw className="w-4 h-4" />
          <span className="hidden sm:inline">Refresh</span>
        </button>
      }
    >
      <div className="space-y-5">
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
          <div className="bg-white dark:bg-[#141E17] border border-[#DAE4DC] dark:border-[#24382A] rounded-xl p-4">
            <p className="text-xs text-[#5B7262] dark:text-[#99BBA6]">Completed Today</p>
            <p className="font-mono text-2xl font-bold text-[#134A28] dark:text-[#6BD496] tabular-nums mt-1">
              {grouped.completedToday}
            </p>
          </div>
          <div className="bg-white dark:bg-[#141E17] border border-[#DAE4DC] dark:border-[#24382A] rounded-xl p-4">
            <p className="text-xs text-[#5B7262] dark:text-[#99BBA6]">Active Assigned</p>
            <p className="font-mono text-2xl font-bold text-[#132218] dark:text-[#ECF5EF] tabular-nums mt-1">
              {grouped.pendingTotal}
            </p>
          </div>
          <div className="col-span-2 sm:col-span-1 bg-white dark:bg-[#141E17] border border-[#DAE4DC] dark:border-[#24382A] rounded-xl p-4">
            <p className="text-xs text-[#5B7262] dark:text-[#99BBA6]">Total Completed</p>
            <p className="font-mono text-2xl font-bold text-[#132218] dark:text-[#ECF5EF] tabular-nums mt-1">
              {grouped.history.length}
            </p>
          </div>
        </div>

        {actionMessage && (
          <div className="p-3 rounded-xl bg-[#E8F5EC] dark:bg-[#132B1D] border border-[#B7DEC4] dark:border-[#1F4431] text-xs font-medium text-[#134A28] dark:text-[#6BD496]">
            {actionMessage}
          </div>
        )}
        {error && (
          <div className="p-3 rounded-xl bg-[#FEF2F2] dark:bg-[#2C1616] border border-[#FECACA] dark:border-[#7F1D1D] text-xs text-[#B42318] dark:text-[#FCA5A5]">
            {error}
          </div>
        )}

        {activeTab === 'today' &&
          (loading ? (
            <div className="p-8 text-sm text-[#5B7262] dark:text-[#99BBA6]">Loading deliveries...</div>
          ) : grouped.today.length === 0 ? (
            <div className="p-10 bg-white dark:bg-[#141E17] border border-[#DAE4DC] dark:border-[#24382A] rounded-xl text-center space-y-2">
              <Truck className="w-7 h-7 mx-auto text-[#7B8F80]" />
              <p className="text-sm font-semibold text-[#132218] dark:text-[#ECF5EF]">
                No deliveries assigned for today
              </p>
              <p className="text-xs text-[#5B7262] dark:text-[#99BBA6]">
                When the store admin assigns an order to you, it will appear here right away.
              </p>
            </div>
          ) : (
            <div className="space-y-4">{grouped.today.map((o) => renderOrderCard(o))}</div>
          ))}

        {activeTab === 'upcoming' &&
          (grouped.upcoming.length === 0 ? (
            <div className="p-10 bg-white dark:bg-[#141E17] border border-[#DAE4DC] dark:border-[#24382A] rounded-xl text-center text-xs text-[#5B7262] dark:text-[#99BBA6]">
              No upcoming deliveries scheduled yet.
            </div>
          ) : (
            <div className="space-y-4">{grouped.upcoming.map((o) => renderOrderCard(o))}</div>
          ))}

        {activeTab === 'history' &&
          (grouped.history.length === 0 ? (
            <div className="p-10 bg-white dark:bg-[#141E17] border border-[#DAE4DC] dark:border-[#24382A] rounded-xl text-center text-xs text-[#5B7262] dark:text-[#99BBA6]">
              Completed and failed deliveries will appear here.
            </div>
          ) : (
            <div className="space-y-4">
              {grouped.history.map((o) => renderOrderCard(o, true))}
            </div>
          ))}

        {activeTab === 'notifications' && (
          <NotificationsPanel
            notifications={notifications}
            loading={notificationsLoading}
            onMarkRead={(id) => void markNotificationAsRead(id)}
            onMarkAllRead={() => void markAllNotificationsAsRead()}
          />
        )}

        {activeTab === 'profile' && deliveryPartnerProfile && (
          <div className="max-w-xl bg-white dark:bg-[#141E17] border border-[#DAE4DC] dark:border-[#24382A] rounded-xl p-6 space-y-4 text-xs">
            <h2 className="text-sm font-semibold text-[#132218] dark:text-[#ECF5EF]">
              Delivery Partner Details
            </h2>
            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <dt className="text-[#5B7262] dark:text-[#99BBA6]">Name</dt>
                <dd className="font-semibold text-[#132218] dark:text-[#ECF5EF] mt-0.5">
                  {deliveryPartnerProfile.name}
                </dd>
              </div>
              <div>
                <dt className="text-[#5B7262] dark:text-[#99BBA6]">Authorized Email</dt>
                <dd className="font-medium text-[#132218] dark:text-[#ECF5EF] mt-0.5">
                  {deliveryPartnerProfile.email}
                </dd>
              </div>
              <div>
                <dt className="text-[#5B7262] dark:text-[#99BBA6]">Mobile</dt>
                <dd className="font-mono font-semibold text-[#132218] dark:text-[#ECF5EF] mt-0.5">
                  {deliveryPartnerProfile.phone}
                </dd>
              </div>
              <div>
                <dt className="text-[#5B7262] dark:text-[#99BBA6]">Vehicle</dt>
                <dd className="font-medium text-[#132218] dark:text-[#ECF5EF] mt-0.5">
                  {deliveryPartnerProfile.vehicleType}
                  {deliveryPartnerProfile.vehicleNumber
                    ? ` · ${deliveryPartnerProfile.vehicleNumber}`
                    : ''}
                </dd>
              </div>
              <div>
                <dt className="text-[#5B7262] dark:text-[#99BBA6]">Assigned Zone</dt>
                <dd className="font-medium text-[#132218] dark:text-[#ECF5EF] mt-0.5">
                  {deliveryPartnerProfile.assignedArea || 'All Vizag areas'}
                </dd>
              </div>
              <div>
                <dt className="text-[#5B7262] dark:text-[#99BBA6]">Account Status</dt>
                <dd className="font-semibold text-[#134A28] dark:text-[#6BD496] mt-0.5">
                  {deliveryPartnerProfile.isActive ? 'Active' : 'Inactive'}
                </dd>
              </div>
            </dl>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
