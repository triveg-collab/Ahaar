import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Clock,
  MapPin,
  Package,
  Phone,
  RefreshCw,
  RotateCcw,
} from 'lucide-react';
import { useStore } from '../context/StoreContext.tsx';
import { resolveFreshProductImage } from '../data/seedCatalog.ts';
import {
  fetchCustomerOrders,
  fetchOrderLineItems,
  getOrderTimestampMs,
  subscribeCustomerOrders,
} from '../lib/firestoreStore.ts';
import { getOrderSnapshot } from '../lib/location.ts';
import { formatINR } from '../lib/pricing.ts';
import type { Order, OrderItem } from '../types/ahar.ts';
import { AuthErrorAlert, GoogleMark } from './AuthModal.tsx';
import { OrderProgressStepper } from './OrderProgressStepper.tsx';
import { ProductImage } from './ProductImage.tsx';

type OrderFilterTab = 'all' | 'active' | 'delivered';

const STATUS_LABELS: Record<string, string> = {
  confirmed: 'Order Confirmed',
  packing: 'Packing Fresh',
  out_for_delivery: 'On the Way',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
};

const STATUS_STYLE: Record<string, string> = {
  confirmed:
    'bg-[#E8F1EA] dark:bg-[#193022] text-[#134A28] dark:text-[#8CE0AA] border-[#BDD6C3] dark:border-[#2C5A3C]',
  packing:
    'bg-[#E8F1EA] dark:bg-[#193022] text-[#134A28] dark:text-[#8CE0AA] border-[#BDD6C3] dark:border-[#2C5A3C]',
  out_for_delivery:
    'bg-[#134A28] dark:bg-[#1F6039] text-white border-[#134A28] dark:border-[#2E7D4F]',
  delivered:
    'bg-[#EDF5EE] dark:bg-[#16291D] text-[#134A28] dark:text-[#8CE0AA] border-[#C5DEC9] dark:border-[#295138]',
  cancelled:
    'bg-[#FEF2F2] dark:bg-[#2C1616] text-[#991B1B] dark:text-[#FCA5A5] border-[#FECACA] dark:border-[#7F1D1D]',
};

function formatPlacedDate(order: Order): string {
  const ms = getOrderTimestampMs(order);
  if (!ms) return 'Recent order';
  try {
    return new Intl.DateTimeFormat('en-IN', {
      day: 'numeric',
      month: 'short',
      hour: 'numeric',
      minute: '2-digit',
    }).format(new Date(ms));
  } catch {
    return 'Recent order';
  }
}

export function MyOrdersView({ onBackToShop }: { onBackToShop: () => void }) {
  const {
    user,
    signingIn,
    authError,
    signIn,
    products,
    settings,
    addToCart,
    setIsCartOpen,
  } = useStore();

  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<OrderFilterTab>('all');
  const [expandedItems, setExpandedItems] = useState<Record<string, OrderItem[]>>({});
  const [loadingItemsFor, setLoadingItemsFor] = useState<Record<string, boolean>>({});
  const [reorderingId, setReorderingId] = useState<string | null>(null);
  const [reorderNotice, setReorderNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!user) {
      setOrders([]);
      setLoading(false);
      setError(null);
      return;
    }

    setLoading(true);
    setError(null);

    const unsubscribe = subscribeCustomerOrders(
      user.uid,
      (rows) => {
        setOrders(rows);
        setLoading(false);
        setError(null);
      },
      () => {
        fetchCustomerOrders(user.uid)
          .then((rows) => {
            setOrders(rows);
            setError(null);
          })
          .catch(() => {
            setError('Could not load your orders right now. Please tap Refresh.');
          })
          .finally(() => setLoading(false));
      },
    );

    return () => unsubscribe();
  }, [user]);

  const handleManualRefresh = useCallback(async () => {
    if (!user) return;
    setRefreshing(true);
    setError(null);
    try {
      const rows = await fetchCustomerOrders(user.uid);
      setOrders(rows);
    } catch {
      setError('Could not refresh orders. Please try again.');
    } finally {
      setRefreshing(false);
    }
  }, [user]);

  const toggleExpand = async (orderId: string) => {
    if (expandedItems[orderId]) {
      setExpandedItems((prev) => {
        const copy = { ...prev };
        delete copy[orderId];
        return copy;
      });
      return;
    }
    setLoadingItemsFor((prev) => ({ ...prev, [orderId]: true }));
    try {
      const items = await fetchOrderLineItems(orderId);
      setExpandedItems((prev) => ({ ...prev, [orderId]: items }));
    } catch {
      setError('Unable to load item details right now.');
    } finally {
      setLoadingItemsFor((prev) => ({ ...prev, [orderId]: false }));
    }
  };

  const handleReorder = async (order: Order) => {
    setReorderingId(order.id);
    setReorderNotice(null);
    try {
      const items = expandedItems[order.id] || (await fetchOrderLineItems(order.id));
      let addedCount = 0;

      for (const it of items) {
        const liveProduct = products.find((p) => p.id === it.productId);
        if (!liveProduct || !liveProduct.isAvailable || liveProduct.stockKg <= 0) continue;
        const unitCount = Math.max(1, Math.min(20, Number(it.units) || 1));
        for (let i = 0; i < unitCount; i += 1) {
          addToCart(liveProduct, it.quantityLabel, it.weightGrams);
        }
        addedCount += 1;
      }

      if (addedCount > 0) {
        setReorderNotice(`Added ${addedCount} item${addedCount === 1 ? '' : 's'} to your bag.`);
        setIsCartOpen(true);
      } else {
        setReorderNotice('Items from this order are currently restocking.');
      }
    } catch {
      setError('Unable to reorder right now.');
    } finally {
      setReorderingId(null);
    }
  };

  const counts = useMemo(() => {
    const active = orders.filter(
      (o) =>
        o.orderStatus === 'confirmed' ||
        o.orderStatus === 'packing' ||
        o.orderStatus === 'out_for_delivery',
    ).length;
    const delivered = orders.filter((o) => o.orderStatus === 'delivered').length;
    return { all: orders.length, active, delivered };
  }, [orders]);

  const filteredOrders = useMemo(() => {
    if (activeTab === 'active') {
      return orders.filter(
        (o) =>
          o.orderStatus === 'confirmed' ||
          o.orderStatus === 'packing' ||
          o.orderStatus === 'out_for_delivery',
      );
    }
    if (activeTab === 'delivered') {
      return orders.filter((o) => o.orderStatus === 'delivered');
    }
    return orders;
  }, [orders, activeTab]);

  if (!user) {
    return (
      <div className="max-w-md mx-auto px-4 sm:px-6 py-16 text-center space-y-5">
        <div className="w-16 h-16 rounded-2xl bg-[#E8F1EA] dark:bg-[#192D1F] text-[#134A28] dark:text-[#6EC990] mx-auto flex items-center justify-center">
          <Package className="w-8 h-8" aria-hidden="true" />
        </div>
        <div className="space-y-2">
          <h1 className="font-display text-3xl font-medium text-[#132218] dark:text-[#F1F6F2]">
            Your Orders
          </h1>
          <p className="text-sm text-[#4B6152] dark:text-[#9CB2A2] leading-relaxed">
            Sign in to check live delivery updates, view bills, or reorder in one tap.
          </p>
        </div>
        <AuthErrorAlert error={authError} />
        <button
          type="button"
          disabled={signingIn}
          onClick={signIn}
          className="btn-ahaar-glow inline-flex items-center justify-center gap-3 px-6 h-12 text-white text-sm font-semibold rounded-2xl cursor-pointer disabled:opacity-60"
        >
          <span className="w-5 h-5 rounded-full bg-white flex items-center justify-center shrink-0">
            <GoogleMark />
          </span>
          <span>{signingIn ? 'Opening Google Sign-In...' : 'Sign in with Google'}</span>
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-6 sm:py-10 space-y-6 pb-28">
      {/* Clean Simple Header */}
      <div className="flex items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-medium text-[#132218] dark:text-[#F1F6F2]">
            My Orders
          </h1>
          <p className="text-sm text-[#4B6152] dark:text-[#9CB2A2] mt-1">
            Simple live tracking from packing to your door.
          </p>
        </div>

        <button
          type="button"
          disabled={refreshing}
          onClick={handleManualRefresh}
          aria-label="Refresh orders"
          className="inline-flex items-center gap-1.5 px-3.5 h-10 bg-white dark:bg-[#141E17] border border-[#D9E4DA] dark:border-[#24382A] text-xs font-semibold text-[#134A28] dark:text-[#6EC990] rounded-xl cursor-pointer shrink-0 disabled:opacity-60"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} aria-hidden="true" />
          <span className="hidden sm:inline">Refresh</span>
        </button>
      </div>

      {/* Simple 3-Tab Filter */}
      {orders.length > 0 && (
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
          {(
            [
              { id: 'all', label: `All (${counts.all})` },
              { id: 'active', label: `On the Way (${counts.active})` },
              { id: 'delivered', label: `Delivered (${counts.delivered})` },
            ] as { id: OrderFilterTab; label: string }[]
          ).map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-4 h-10 rounded-full text-xs sm:text-sm font-semibold border whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#134A28] dark:bg-[#1F6039] text-white border-[#134A28] dark:border-[#2E7D4F]'
                    : 'bg-white dark:bg-[#141E17] text-[#4B6152] dark:text-[#9CB2A2] border-[#D9E4DA] dark:border-[#24382A]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      )}

      {reorderNotice && (
        <div className="p-3.5 bg-[#E8F1EA] dark:bg-[#193022] border border-[#BBD4C0] dark:border-[#2B593B] rounded-2xl text-sm font-medium text-[#134A28] dark:text-[#8CE0AA]">
          {reorderNotice}
        </div>
      )}

      {error && (
        <div className="p-4 bg-[#FEF2F2] dark:bg-[#2C1616] border border-[#FECACA] dark:border-[#7F1D1D] rounded-2xl flex items-center justify-between gap-3 text-sm text-[#991B1B] dark:text-[#FCA5A5]">
          <span>{error}</span>
          <button
            type="button"
            onClick={handleManualRefresh}
            className="px-3.5 h-9 bg-white dark:bg-[#141E17] border border-[#FCA5A5] text-xs font-semibold rounded-xl cursor-pointer shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      {loading ? (
        <div className="space-y-4">
          {[1, 2].map((n) => (
            <div
              key={n}
              className="h-44 bg-white dark:bg-[#141E17] border border-[#D9E4DA] dark:border-[#24382A] rounded-3xl animate-pulse"
            />
          ))}
        </div>
      ) : orders.length === 0 ? (
        <div className="bg-white dark:bg-[#141E17] border border-[#D9E4DA] dark:border-[#24382A] rounded-3xl p-10 sm:p-14 text-center space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-[#E8F1EA] dark:bg-[#192D1F] text-[#134A28] dark:text-[#6EC990] mx-auto flex items-center justify-center">
            <Package className="w-7 h-7" aria-hidden="true" />
          </div>
          <div className="space-y-1.5">
            <h2 className="font-display text-2xl font-medium text-[#132218] dark:text-[#F1F6F2]">
              No orders yet
            </h2>
            <p className="text-sm text-[#4B6152] dark:text-[#9CB2A2] max-w-sm mx-auto">
              Place your first fresh vegetable order and track it peacefully right here.
            </p>
          </div>
          <button
            type="button"
            onClick={onBackToShop}
            className="btn-ahaar-glow px-6 h-11 text-white text-sm font-semibold rounded-xl cursor-pointer"
          >
            Shop Fresh Vegetables
          </button>
        </div>
      ) : filteredOrders.length === 0 ? (
        <div className="bg-white dark:bg-[#141E17] border border-[#D9E4DA] dark:border-[#24382A] rounded-3xl p-10 text-center space-y-2">
          <p className="text-sm font-semibold text-[#132218] dark:text-[#F1F6F2]">
            No orders in this list right now
          </p>
          <button
            type="button"
            onClick={() => setActiveTab('all')}
            className="text-sm font-semibold text-[#134A28] dark:text-[#6EC990] underline underline-offset-4 cursor-pointer"
          >
            Show all orders
          </button>
        </div>
      ) : (
        <div className="space-y-5">
          {filteredOrders.map((ord) => {
            const lineItems = expandedItems[ord.id];
            const isLoadingItems = Boolean(loadingItemsFor[ord.id]);
            const snap = getOrderSnapshot(ord);
            const statusClass =
              STATUS_STYLE[ord.orderStatus] ||
              'bg-[#E8F1EA] dark:bg-[#192D1F] text-[#134A28] dark:text-[#8CE0AA] border-[#D9E4DA] dark:border-[#24382A]';

            return (
              <article
                key={ord.id}
                className="bg-white dark:bg-[#141E17] border border-[#D9E4DA] dark:border-[#24382A] rounded-3xl p-5 sm:p-6 space-y-5 retail-card-shadow"
              >
                {/* Row 1: Status + Order ID + Clear Total */}
                <div className="flex items-start justify-between gap-4">
                  <div className="space-y-2 min-w-0">
                    <span
                      className={`inline-block px-3 py-1 text-xs font-semibold rounded-full border ${statusClass}`}
                    >
                      {STATUS_LABELS[ord.orderStatus] || ord.orderStatus}
                    </span>
                    <div className="text-xs sm:text-sm text-[#4B6152] dark:text-[#9CB2A2] font-medium">
                      <span className="font-mono font-bold text-[#132218] dark:text-[#F1F6F2]">
                        {ord.orderNumber}
                      </span>{' '}
                      · {formatPlacedDate(ord)}
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <div className="font-mono text-2xl font-bold text-[#132218] dark:text-[#F1F6F2] tabular-nums leading-none">
                      {formatINR(ord.finalTotal)}
                    </div>
                    <div className="text-xs text-[#4B6152] dark:text-[#9CB2A2] mt-1 tabular-nums">
                      {ord.itemCount} {ord.itemCount === 1 ? 'item' : 'items'} · {ord.totalWeightKg} kg
                    </div>
                  </div>
                </div>

                {/* Row 2: Simple Progress Tracker */}
                {ord.orderStatus !== 'cancelled' && (
                  <OrderProgressStepper status={ord.orderStatus} />
                )}

                {/* Row 3: Delivery Time & Address (Clean 2-line Card) */}
                <div className="p-4 rounded-2xl bg-[#F4F8F4] dark:bg-[#1A291F] border border-[#D9E4DA] dark:border-[#2A4231] space-y-2 text-sm">
                  <div className="flex items-center gap-2 text-[#134A28] dark:text-[#6EC990] font-semibold">
                    <Clock className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{ord.deliveryTiming}</span>
                  </div>
                  <div className="flex items-start gap-2 text-[#334A3B] dark:text-[#C5D8CB] leading-snug">
                    <MapPin className="w-4 h-4 shrink-0 mt-0.5 text-[#5B7262] dark:text-[#8CA894]" aria-hidden="true" />
                    <span>
                      {snap.fullFormattedAddress ||
                        `${ord.flatNumber}, ${ord.deliveryArea}`}
                    </span>
                  </div>
                </div>

                {/* Row 4: Clean Action Buttons */}
                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      disabled={reorderingId === ord.id}
                      onClick={() => handleReorder(ord)}
                      className="btn-ahaar-glow inline-flex items-center gap-1.5 px-4 h-10 rounded-xl text-white text-xs sm:text-sm font-semibold cursor-pointer disabled:opacity-60"
                    >
                      <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{reorderingId === ord.id ? 'Adding...' : 'Order Again'}</span>
                    </button>
                    <a
                      href={`tel:${(settings.supportPhone || '+91 891 255 0140').replace(/\s+/g, '')}`}
                      className="inline-flex items-center gap-1.5 px-3.5 h-10 rounded-xl border border-[#D9E4DA] dark:border-[#24382A] text-xs sm:text-sm font-semibold text-[#132218] dark:text-[#F1F6F2] hover:border-[#134A28] dark:hover:border-[#6EC990] transition-colors"
                    >
                      <Phone className="w-3.5 h-3.5 text-[#134A28] dark:text-[#6EC990]" aria-hidden="true" />
                      <span>Help</span>
                    </a>
                  </div>

                  <button
                    type="button"
                    onClick={() => toggleExpand(ord.id)}
                    className="inline-flex items-center gap-1 text-xs sm:text-sm font-semibold text-[#134A28] dark:text-[#6EC990] cursor-pointer h-10 px-2"
                  >
                    <span>
                      {isLoadingItems ? 'Loading...' : lineItems ? 'Hide items' : 'See items'}
                    </span>
                    {lineItems ? (
                      <ChevronUp className="w-4 h-4" aria-hidden="true" />
                    ) : (
                      <ChevronDown className="w-4 h-4" aria-hidden="true" />
                    )}
                  </button>
                </div>

                {/* Expandable Clean Item List */}
                {lineItems && (
                  <div className="pt-2 space-y-3">
                    <ul className="divide-y divide-[#D9E4DA] dark:divide-[#24382A] border border-[#D9E4DA] dark:border-[#24382A] rounded-2xl overflow-hidden bg-[#F4F8F4] dark:bg-[#19261D]">
                      {lineItems.map((it) => {
                        const prod = products.find((p) => p.id === it.productId);
                        const thumbUrl = resolveFreshProductImage(
                          it.productId,
                          prod?.imageUrl || '',
                        );
                        return (
                          <li
                            key={it.id}
                            className="px-4 py-3 flex items-center justify-between gap-3 text-sm"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <div className="w-11 h-11 rounded-xl overflow-hidden bg-white dark:bg-[#243429] border border-[#D9E4DA] dark:border-[#2C4032] shrink-0">
                                <ProductImage
                                  src={thumbUrl}
                                  alt={it.productName}
                                  title={it.productName}
                                />
                              </div>
                              <div className="min-w-0">
                                <p className="font-semibold text-[#132218] dark:text-[#F1F6F2] truncate">
                                  {it.productName}
                                </p>
                                <p className="text-xs text-[#4B6152] dark:text-[#9CB2A2] tabular-nums">
                                  {it.quantityLabel} × {it.units}
                                </p>
                              </div>
                            </div>
                            <span className="font-mono font-semibold text-[#132218] dark:text-[#F1F6F2] tabular-nums shrink-0">
                              {formatINR(it.lineTotal)}
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                    <div className="flex flex-wrap justify-between gap-2 text-xs text-[#4B6152] dark:text-[#9CB2A2] px-1">
                      <span>
                        Items {formatINR(ord.subtotal)} · Delivery {formatINR(ord.deliveryCharge)}
                      </span>
                      <span className="font-semibold text-[#132218] dark:text-[#F1F6F2]">
                        {ord.paymentStatus === 'pending' ? 'Pay on Delivery' : `Payment: ${ord.paymentStatus}`}
                      </span>
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
