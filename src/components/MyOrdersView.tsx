import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  MapPin,
  Package,
  Phone,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
} from 'lucide-react';
import { useStore } from '../context/StoreContext.tsx';
import { resolveFreshProductImage } from '../data/seedCatalog.ts';
import {
  fetchCustomerOrders,
  fetchOrderLineItems,
  getOrderTimestampMs,
  subscribeCustomerOrders,
} from '../lib/firestoreStore.ts';
import { getOrderSnapshot, isValidCoordinates } from '../lib/location.ts';
import { formatINR } from '../lib/pricing.ts';
import type { Order, OrderItem } from '../types/ahar.ts';
import { AuthErrorAlert, GoogleMark } from './AuthModal.tsx';
import { OrderProgressStepper } from './OrderProgressStepper.tsx';
import { ProductImage } from './ProductImage.tsx';

type OrderFilterTab = 'all' | 'active' | 'delivered' | 'cancelled';

const STATUS_LABELS: Record<string, string> = {
  confirmed: 'Confirmed',
  packing: 'Packing Harvest',
  out_for_delivery: 'Out for Delivery',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
};

const STATUS_STYLE: Record<string, string> = {
  confirmed: 'bg-[#EFF6FF] dark:bg-[#172554]/50 text-[#1D4ED8] dark:text-[#93C5FD] border-[#BFDBFE] dark:border-[#1E40AF]',
  packing: 'bg-[#FFFBEB] dark:bg-[#451A03]/50 text-[#B45309] dark:text-[#FCD34D] border-[#FDE68A] dark:border-[#92400E]',
  out_for_delivery: 'bg-[#ECE6D8] dark:bg-[#19261D] text-[#1E4631] dark:text-[#74B88B] border-[#B6DEC0] dark:border-[#245335]',
  delivered: 'bg-[#ECE6D8] dark:bg-[#19261D] text-[#1E4631] dark:text-[#86EFAC] border-[#B6DEC0] dark:border-[#245335]',
  cancelled: 'bg-[#FEF2F2] dark:bg-[#2C1616] text-[#991B1B] dark:text-[#FCA5A5] border-[#FECACA] dark:border-[#7F1D1D]',
};

function formatPlacedDate(order: Order): string {
  const ms = getOrderTimestampMs(order);
  if (!ms) return 'Recent order';
  try {
    return new Intl.DateTimeFormat('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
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

  // Real-time Firestore listener so Admin updates reflect immediately without refreshing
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
        // Graceful one-shot fallback if real-time stream is briefly blocked
        fetchCustomerOrders(user.uid)
          .then((rows) => {
            setOrders(rows);
            setError(null);
          })
          .catch(() => {
            setError('Unable to load your orders right now. Please tap Refresh.');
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
      setError('Unable to fetch item details for this order.');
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
      let skippedCount = 0;

      for (const it of items) {
        const liveProduct = products.find((p) => p.id === it.productId);
        if (!liveProduct || !liveProduct.isAvailable || liveProduct.stockKg <= 0) {
          skippedCount += 1;
          continue;
        }
        const unitCount = Math.max(1, Math.min(20, Number(it.units) || 1));
        for (let i = 0; i < unitCount; i += 1) {
          addToCart(liveProduct, it.quantityLabel, it.weightGrams);
        }
        addedCount += 1;
      }

      if (addedCount > 0) {
        setReorderNotice(
          skippedCount > 0
            ? `Added ${addedCount} available item${addedCount === 1 ? '' : 's'} to your basket (${skippedCount} currently out of stock).`
            : `Added ${addedCount} item${addedCount === 1 ? '' : 's'} from ${order.orderNumber} to your basket.`,
        );
        setIsCartOpen(true);
      } else {
        setReorderNotice('None of the items from this order are currently in stock.');
      }
    } catch {
      setError('Unable to reorder this basket right now.');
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
    const cancelled = orders.filter((o) => o.orderStatus === 'cancelled').length;
    return { all: orders.length, active, delivered, cancelled };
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
    if (activeTab === 'cancelled') {
      return orders.filter((o) => o.orderStatus === 'cancelled');
    }
    return orders;
  }, [orders, activeTab]);

  if (!user) {
    return (
      <div className="max-w-lg mx-auto px-4 sm:px-6 py-16 text-center space-y-5">
        <div className="w-14 h-14 rounded-2xl bg-[#ECE6D8] dark:bg-[#19261D] text-[#1E4631] dark:text-[#74B88B] mx-auto flex items-center justify-center">
          <Package className="w-7 h-7" aria-hidden="true" />
        </div>
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#111827] dark:text-white mb-2">
            Sign in to view your orders
          </h1>
          <p className="text-sm text-[#4B5563] dark:text-[#9CA3AF] leading-relaxed">
            Track live delivery progress, check receipts, and reorder past baskets tied to your Google account.
          </p>
        </div>
        <AuthErrorAlert error={authError} />
        <button
          type="button"
          disabled={signingIn}
          onClick={signIn}
          className="inline-flex items-center justify-center gap-3 px-6 h-11 bg-[#111827] dark:bg-[#1E4631] hover:bg-[#1E4631] dark:hover:bg-[#153323] text-white text-sm font-semibold rounded-xl transition-colors cursor-pointer disabled:opacity-60"
        >
          <span className="w-5 h-5 rounded-full bg-white flex items-center justify-center shrink-0">
            <GoogleMark />
          </span>
          <span>{signingIn ? 'Opening Google Sign-In...' : 'Continue with Google'}</span>
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-5 pb-24">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-medium text-[#1C241E] dark:text-[#F3EFE6] tracking-[-0.02em]">
            My Orders
          </h1>
          <p className="text-xs sm:text-sm text-[#6B7280] dark:text-[#9CA3AF] mt-0.5">
            Signed in as {user.email} · Live status updates automatically
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={refreshing}
            onClick={handleManualRefresh}
            className="inline-flex items-center gap-1.5 px-3.5 h-10 bg-white dark:bg-[#171E18] border border-[#E5E7EB] dark:border-[#2B362C] hover:border-[#1E4631] dark:hover:border-[#74B88B] text-xs font-semibold text-[#111827] dark:text-[#F3F4F6] rounded-lg transition-colors cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={onBackToShop}
            className="px-4 h-10 bg-[#1E4631] hover:bg-[#153323] text-white text-xs sm:text-sm font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            Shop Vegetables
          </button>
        </div>
      </div>

      {/* Filter Tabs */}
      {orders.length > 0 && (
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
          {(
            [
              { id: 'all', label: `All (${counts.all})` },
              { id: 'active', label: `Active (${counts.active})` },
              { id: 'delivered', label: `Delivered (${counts.delivered})` },
              { id: 'cancelled', label: `Cancelled (${counts.cancelled})` },
            ] as { id: OrderFilterTab; label: string }[]
          ).map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-3.5 h-9 rounded-full text-xs font-semibold border whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#111827] dark:bg-[#1E4631] text-white border-[#111827] dark:border-[#1E4631]'
                    : 'bg-white dark:bg-[#171E18] text-[#4B5563] dark:text-[#D1D5DB] border-[#E5E7EB] dark:border-[#2B362C] hover:border-[#1E4631] dark:hover:border-[#74B88B]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      )}

      {reorderNotice && (
        <div className="p-3.5 bg-[#ECE6D8] dark:bg-[#19261D] border border-[#BBF7D0] dark:border-[#1E5631] rounded-xl text-xs sm:text-sm font-medium text-[#166534] dark:text-[#86EFAC]">
          {reorderNotice}
        </div>
      )}

      {error && (
        <div className="p-3.5 bg-[#FEF2F2] dark:bg-[#2C1616] border border-[#FECACA] dark:border-[#7F1D1D] rounded-xl flex items-center justify-between gap-3 text-sm text-[#991B1B] dark:text-[#FCA5A5]">
          <span>{error}</span>
          <button
            type="button"
            onClick={handleManualRefresh}
            className="px-3 h-8 bg-white dark:bg-[#1C241E] border border-[#FCA5A5] dark:border-[#7F1D1D] text-xs font-semibold text-[#991B1B] dark:text-[#FCA5A5] rounded-lg cursor-pointer shrink-0"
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
              className="h-44 bg-white dark:bg-[#171E18] border border-[#E5E7EB] dark:border-[#2B362C] rounded-2xl animate-pulse"
            />
          ))}
        </div>
      ) : orders.length === 0 ? (
        <div className="bg-white dark:bg-[#171E18] border border-[#E5E7EB] dark:border-[#2B362C] rounded-2xl p-10 sm:p-12 text-center space-y-3">
          <Package className="w-10 h-10 text-[#9CA3AF] dark:text-[#6B7280] mx-auto" aria-hidden="true" />
          <h2 className="text-lg font-bold text-[#111827] dark:text-white">No orders placed yet</h2>
          <p className="text-sm text-[#6B7280] dark:text-[#9CA3AF] max-w-sm mx-auto">
            Once you confirm a fresh vegetable basket, it will appear right here with live status updates from packing to doorstep delivery.
          </p>
          <div className="pt-2">
            <button
              type="button"
              onClick={onBackToShop}
              className="px-5 h-10 bg-[#1E4631] hover:bg-[#153323] text-white text-sm font-semibold rounded-lg cursor-pointer"
            >
              Browse Vegetables
            </button>
          </div>
        </div>
      ) : filteredOrders.length === 0 ? (
        <div className="bg-white dark:bg-[#171E18] border border-[#E5E7EB] dark:border-[#2B362C] rounded-2xl p-8 text-center">
          <p className="text-sm font-semibold text-[#111827] dark:text-white mb-1">
            No {activeTab} orders right now
          </p>
          <button
            type="button"
            onClick={() => setActiveTab('all')}
            className="text-xs font-semibold text-[#1E4631] dark:text-[#74B88B] hover:underline cursor-pointer"
          >
            Show all orders
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredOrders.map((ord) => {
            const lineItems = expandedItems[ord.id];
            const isLoadingItems = Boolean(loadingItemsFor[ord.id]);
            const statusClass =
              STATUS_STYLE[ord.orderStatus] ||
              'bg-[#F3F4F6] dark:bg-[#1C241E] text-[#374151] dark:text-[#D1D5DB] border-[#E5E7EB] dark:border-[#2B362C]';

            return (
              <article
                key={ord.id}
                className="bg-white dark:bg-[#171E18] border border-[#DDD5C4] dark:border-[#2B362C] rounded-2xl p-4 sm:p-5 space-y-4 retail-card-shadow"
              >
                {/* Top Row: Order Number, Status, Timestamp, Total */}
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs sm:text-sm font-bold text-[#111827] dark:text-white">
                        {ord.orderNumber}
                      </span>
                      <span
                        className={`px-2 py-0.5 text-[11px] font-semibold rounded-md border ${statusClass}`}
                      >
                        {STATUS_LABELS[ord.orderStatus] || ord.orderStatus}
                      </span>
                      <span className="text-[11px] font-medium text-[#6B7280] dark:text-[#9CA3AF]">
                        {formatPlacedDate(ord)}
                      </span>
                    </div>
                    <p className="text-sm font-medium text-[#111827] dark:text-[#F3F4F6] leading-snug">
                      {ord.itemsSummary}
                    </p>
                    {(() => {
                      const snap = getOrderSnapshot(ord);
                      const hasCoords = isValidCoordinates(snap.latitude, snap.longitude);
                      const typeLabel =
                        snap.addressType === 'office'
                          ? 'Work'
                          : snap.addressType === 'other'
                            ? 'Other'
                            : 'Home';
                      const showReceiver =
                        Boolean(snap.alternateMobile) ||
                        (snap.receiverName &&
                          (snap.receiverName !== ord.customerName ||
                            snap.receiverMobile !== ord.mobileNumber));
                      return (
                        <div className="space-y-1">
                          <p className="inline-flex items-start gap-1 text-xs text-[#6B7280] dark:text-[#9CA3AF]">
                            <MapPin className="w-3.5 h-3.5 text-[#2B5C3F] dark:text-[#74B88B] shrink-0 mt-0.5" aria-hidden="true" />
                            <span>
                              <strong className="text-[#1C241E] dark:text-[#E5EBE7]">{typeLabel}:</strong>{' '}
                              {snap.fullFormattedAddress ||
                                `${ord.flatNumber}${snap.buildingName ? `, ${snap.buildingName}` : ''}, ${ord.deliveryArea}${ord.landmark ? ` (Near ${ord.landmark})` : ''}`}{' '}
                              · <span className="font-mono text-[#2B5C3F] dark:text-[#E8C97E]">{ord.deliveryTiming}</span>
                            </span>
                          </p>
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px]">
                            {showReceiver && (
                              <span className="text-[#4F5D55] dark:text-[#C5D4CA]">
                                Receiver: <strong>{snap.receiverName}</strong> ({snap.receiverMobile})
                                {snap.alternateMobile ? ` · Alt: ${snap.alternateMobile}` : ''}
                              </span>
                            )}
                            {(snap.deliveryInstructions || ord.deliveryInstructions) && (
                              <span className="text-[#5C6961] dark:text-[#98A89E]">
                                Note: {snap.deliveryInstructions || ord.deliveryInstructions}
                              </span>
                            )}
                            {hasCoords && (
                              <span className="inline-flex items-center gap-1 font-mono tabular-nums text-[10.5px] text-[#2B5C3F] dark:text-[#74B88B]">
                                <ShieldCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                                <span>
                                  {snap.locationConfirmed ? 'Pinned' : 'Coords'}: {(snap.latitude as number).toFixed(5)}, {(snap.longitude as number).toFixed(5)}
                                </span>
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })()}
                  </div>

                  <div className="text-right shrink-0">
                    <span className="text-lg font-bold text-[#111827] dark:text-white tabular-nums block leading-tight">
                      {formatINR(ord.finalTotal)}
                    </span>
                    <span className="text-[11px] text-[#6B7280] dark:text-[#9CA3AF] tabular-nums">
                      {ord.totalWeightKg} kg · {ord.itemCount} {ord.itemCount === 1 ? 'item' : 'items'}
                    </span>
                  </div>
                </div>

                {/* Live Progress Stepper */}
                <OrderProgressStepper status={ord.orderStatus} />

                {/* Price Breakdown Bar */}
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] sm:text-xs text-[#4B5563] dark:text-[#9CA3AF] bg-[#F9FAFB] dark:bg-[#1C241E] border border-[#F3F4F6] dark:border-[#2B362C] rounded-lg px-3 py-2 tabular-nums">
                  <span>
                    Items: <strong className="text-[#111827] dark:text-white">{formatINR(ord.subtotal)}</strong>
                  </span>
                  <span>
                    Delivery:{' '}
                    {ord.deliveryCharge === 0 ? (
                      <strong className="text-[#1E4631] dark:text-[#74B88B]">FREE</strong>
                    ) : (
                      <strong className="text-[#111827] dark:text-white">{formatINR(ord.deliveryCharge)}</strong>
                    )}
                  </span>
                  <span>
                    Payment:{' '}
                    <strong className="text-[#111827] dark:text-white uppercase">
                      {ord.paymentStatus === 'pending' ? 'On Delivery' : ord.paymentStatus}
                    </strong>
                  </span>
                </div>

                {/* Actions Row */}
                <div className="pt-2 border-t border-[#F3F4F6] dark:border-[#2B362C] flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={reorderingId === ord.id}
                      onClick={() => handleReorder(ord)}
                      className="inline-flex items-center gap-1.5 px-3 h-8 rounded-lg bg-[#1E4631] hover:bg-[#153323] text-white font-semibold transition-colors cursor-pointer disabled:opacity-60"
                    >
                      <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{reorderingId === ord.id ? 'Adding...' : 'Reorder'}</span>
                    </button>
                    <a
                      href={`tel:${(settings.supportPhone || '+91 891 255 0140').replace(/\s+/g, '')}`}
                      className="inline-flex items-center gap-1 px-3 h-8 rounded-lg border border-[#E5E7EB] dark:border-[#2B362C] hover:border-[#1E4631] dark:hover:border-[#74B88B] text-[#374151] dark:text-[#D1D5DB] font-semibold transition-colors"
                    >
                      <Phone className="w-3 h-3 text-[#1E4631] dark:text-[#74B88B]" aria-hidden="true" />
                      <span>Help</span>
                    </a>
                  </div>

                  <button
                    type="button"
                    onClick={() => toggleExpand(ord.id)}
                    className="inline-flex items-center gap-1 font-semibold text-[#1E4631] dark:text-[#74B88B] hover:underline cursor-pointer h-8 px-2"
                  >
                    <span>
                      {isLoadingItems
                        ? 'Loading...'
                        : lineItems
                          ? 'Hide Items'
                          : 'View Items'}
                    </span>
                    {lineItems ? (
                      <ChevronUp className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>

                {/* Expanded Line Items with Real Matched Studio Photos */}
                {lineItems && (
                  <ul className="bg-[#F9FAFB] dark:bg-[#1C241E] border border-[#E5E7EB] dark:border-[#2B362C] rounded-xl divide-y divide-[#E5E7EB] dark:divide-[#2B362C] overflow-hidden">
                    {lineItems.map((it) => {
                      const prod = products.find((p) => p.id === it.productId);
                      const thumbUrl = resolveFreshProductImage(
                        it.productId,
                        prod?.imageUrl || '',
                      );
                      return (
                        <li
                          key={it.id}
                          className="px-3 py-2.5 flex items-center justify-between gap-3 text-xs"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className="w-9 h-9 rounded-lg overflow-hidden bg-[#F6F4EE] dark:bg-[#EDE9DE] border border-[#E5E7EB] dark:border-[#2B362C] shrink-0">
                              <ProductImage
                                src={thumbUrl}
                                alt={it.productName}
                                title={it.productName}
                              />
                            </div>
                            <div className="min-w-0">
                              <p className="font-semibold text-[#111827] dark:text-[#F3F4F6] truncate">
                                {it.productName}
                                {it.teluguName ? ` · ${it.teluguName}` : ''}
                              </p>
                              <p className="text-[11px] text-[#6B7280] dark:text-[#9CA3AF] tabular-nums">
                                {it.quantityLabel} × {it.units} ({formatINR(it.unitPrice)} each)
                              </p>
                            </div>
                          </div>
                          <span className="font-semibold text-[#111827] dark:text-white tabular-nums shrink-0">
                            {formatINR(it.lineTotal)}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
