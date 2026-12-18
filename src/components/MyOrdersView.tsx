import { useEffect, useState } from 'react';
import { AlertCircle, ChevronDown, ChevronUp, Package } from 'lucide-react';
import { useStore } from '../context/StoreContext.tsx';
import { fetchCustomerOrders, fetchOrderLineItems } from '../lib/firestoreStore.ts';
import { formatINR } from '../lib/pricing.ts';
import type { Order, OrderItem } from '../types/ahar.ts';
import { GoogleMark } from './AuthModal.tsx';

const STATUS_LABELS: Record<string, string> = {
  confirmed: 'Confirmed',
  packing: 'Packing Harvest',
  out_for_delivery: 'Out for Delivery',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
};

export function MyOrdersView({ onBackToShop }: { onBackToShop: () => void }) {
  const { user, signingIn, authError, signIn } = useStore();
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [expandedItems, setExpandedItems] = useState<Record<string, OrderItem[]>>({});

  useEffect(() => {
    if (!user) return;
    setLoading(true);
    setError(null);
    fetchCustomerOrders(user.uid)
      .then((rows) => setOrders(rows))
      .catch((err) => {
        console.error(err);
        setError('Unable to load your orders right now.');
      })
      .finally(() => setLoading(false));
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
    try {
      const items = await fetchOrderLineItems(orderId);
      setExpandedItems((prev) => ({ ...prev, [orderId]: items }));
    } catch (err) {
      console.error(err);
    }
  };

  if (!user) {
    return (
      <div className="max-w-lg mx-auto px-4 sm:px-6 py-16 text-center space-y-5">
        <Package className="w-10 h-10 text-[#1B6E3A] mx-auto" />
        <div>
          <h1 className="font-display text-3xl font-semibold text-[#142419] mb-2">
            Sign in to view your orders
          </h1>
          <p className="text-sm text-[#4A5D50]">
            Your order history and delivery receipts are tied securely to your Google account.
          </p>
        </div>
        {authError && (
          <div
            role="alert"
            className="p-3.5 bg-[#FDF4F2] border border-[#993D2D]/30 rounded-xl text-xs text-[#7A2B1E] text-left flex items-start gap-2.5"
          >
            <AlertCircle className="w-4 h-4 text-[#993D2D] shrink-0 mt-0.5" />
            <span>{authError}</span>
          </div>
        )}
        <button
          type="button"
          disabled={signingIn}
          onClick={signIn}
          className="inline-flex items-center justify-center gap-3 px-6 py-3 bg-[#142419] hover:bg-[#1B6E3A] text-white text-sm font-semibold rounded-xl transition-colors cursor-pointer disabled:opacity-60"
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
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-10 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#1B6E3A] mb-1">Order History</p>
          <h1 className="font-display text-3xl font-semibold text-[#142419]">
            My AHAAR Orders
          </h1>
        </div>
        <button
          type="button"
          onClick={onBackToShop}
          className="px-4 py-2 bg-white border border-[#E2E8DF] text-sm font-semibold text-[#142419] rounded-lg hover:border-[#1B6E3A] cursor-pointer"
        >
          Shop Fresh Produce
        </button>
      </div>

      {error && (
        <div className="p-4 bg-[#FDF4F2] border border-[#993D2D]/30 rounded-xl text-sm text-[#7A2B1E]">
          {error}
        </div>
      )}

      {loading ? (
        <div className="space-y-4">
          {[1, 2].map((n) => (
            <div key={n} className="h-32 bg-white border border-[#E2E8DF] rounded-xl animate-pulse" />
          ))}
        </div>
      ) : orders.length === 0 ? (
        <div className="bg-white border border-[#E2E8DF] rounded-xl p-12 text-center">
          <p className="font-display text-xl font-semibold text-[#142419] mb-2">
            No orders placed yet
          </p>
          <p className="text-sm text-[#4A5D50] mb-6">
            Your confirmed vegetable baskets will appear here with live status updates.
          </p>
          <button
            type="button"
            onClick={onBackToShop}
            className="px-5 py-2.5 bg-[#1B6E3A] text-white text-sm font-semibold rounded-lg hover:bg-[#14532D] cursor-pointer"
          >
            Browse Vegetables
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {orders.map((ord) => {
            const lineItems = expandedItems[ord.id];
            return (
              <div
                key={ord.id}
                className="bg-white border border-[#E2E8DF] rounded-xl p-5 sm:p-6 space-y-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2.5 text-xs text-[#4A5D50] mb-1">
                      <span className="font-mono font-semibold text-[#142419]">
                        {ord.orderNumber}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="text-[#1B6E3A] font-semibold">
                        {STATUS_LABELS[ord.orderStatus] || ord.orderStatus}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>Payment: {ord.paymentStatus.toUpperCase()}</span>
                    </div>
                    <p className="text-sm font-medium text-[#142419]">
                      {ord.itemsSummary}
                    </p>
                    <p className="text-xs text-[#4A5D50] mt-1">
                      {ord.deliveryTiming} · {ord.flatNumber}, {ord.deliveryArea}
                    </p>
                  </div>

                  <div className="text-right">
                    <span className="font-mono text-lg font-semibold text-[#142419] tabular-nums block">
                      {formatINR(ord.finalTotal)}
                    </span>
                    <span className="text-xs font-mono text-[#4A5D50] tabular-nums">
                      {ord.totalWeightKg} kg
                    </span>
                  </div>
                </div>

                <div className="pt-3 border-t border-[#E2E8DF] flex items-center justify-between text-xs">
                  <span className="font-mono text-[#4A5D50]">
                    Payment Ref: {ord.razorpayPaymentId}
                  </span>
                  <button
                    type="button"
                    onClick={() => toggleExpand(ord.id)}
                    className="inline-flex items-center gap-1 font-semibold text-[#1B6E3A] hover:underline cursor-pointer"
                  >
                    <span>{lineItems ? 'Hide Items' : 'View Line Items'}</span>
                    {lineItems ? (
                      <ChevronUp className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>

                {lineItems && (
                  <ul className="bg-[#FAFBF9] border border-[#E2E8DF] rounded-lg divide-y divide-[#E2E8DF]">
                    {lineItems.map((it) => (
                      <li
                        key={it.id}
                        className="px-3.5 py-2.5 flex justify-between text-xs"
                      >
                        <span className="text-[#142419]">
                          {it.productName} ({it.quantityLabel} × {it.units})
                        </span>
                        <span className="font-mono font-semibold tabular-nums">
                          {formatINR(it.lineTotal)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
