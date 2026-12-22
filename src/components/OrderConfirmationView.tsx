import { CheckCircle2, Clock, MapPin, MessageSquare, Receipt } from 'lucide-react';
import { formatINR } from '../lib/pricing.ts';
import type { Order } from '../types/ahar.ts';
import { OrderProgressStepper } from './OrderProgressStepper.tsx';

interface OrderConfirmationViewProps {
  order: Order;
  onContinueShopping: () => void;
  onViewOrders: () => void;
}

export function OrderConfirmationView({
  order,
  onContinueShopping,
  onViewOrders,
}: OrderConfirmationViewProps) {
  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-12">
      <div className="bg-white border border-[#E2E8DF] rounded-2xl p-6 sm:p-10 space-y-8 shadow-[0_18px_40px_-28px_rgba(20,36,25,0.25)]">
        {/* Header Confirmation */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-[#E2E8DF]">
          <div className="flex items-start gap-3.5">
            <CheckCircle2 className="w-8 h-8 text-[#1B6E3A] shrink-0 mt-0.5" />
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#1B6E3A] mb-1">
                {order.paymentStatus === 'paid'
                  ? 'Payment Verified & Order Confirmed'
                  : 'Order Placed Successfully'}
              </p>
              <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#142419]">
                Thank you, {order.customerName}
              </h1>
            </div>
          </div>

          <div className="text-left sm:text-right">
            <span className="block text-xs text-[#4A5D50]">Order ID</span>
            <span className="font-mono text-base font-semibold text-[#142419] tabular-nums">
              {order.orderNumber}
            </span>
          </div>
        </div>

        {/* Fulfillment Progress Stepper */}
        <OrderProgressStepper status={order.orderStatus || 'confirmed'} />

        {/* Delivery & Payment Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
          <div className="p-4 bg-[#F2F5F0] rounded-xl space-y-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#1B6E3A]">
              <Clock className="w-4 h-4" aria-hidden="true" />
              <span>Delivery Schedule</span>
            </div>
            <p className="text-sm font-semibold text-[#142419]">
              {order.deliveryTiming}
            </p>
            <div className="flex items-start gap-1.5 text-xs text-[#4A5D50]">
              <MapPin className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                {order.flatNumber}, {order.fullAddress}, near {order.landmark},{' '}
                <strong className="text-[#142419]">{order.deliveryArea}</strong>
              </span>
            </div>
          </div>

          <div className="p-4 bg-[#FAFBF9] border border-[#E2E8DF] rounded-xl space-y-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#142419]">
              <Receipt className="w-4 h-4 text-[#1B6E3A]" aria-hidden="true" />
              <span>Payment Status</span>
            </div>
            <p className="text-xs text-[#4A5D50]">
              Status:{' '}
              <strong className="text-[#1B6E3A] uppercase">
                {order.paymentStatus === 'pending'
                  ? 'Pay on Delivery'
                  : order.paymentStatus}
              </strong>
            </p>
            {order.razorpayPaymentId && order.razorpayPaymentId !== 'pending' && (
              <p className="text-xs font-mono text-[#4A5D50] break-all">
                Ref: {order.razorpayPaymentId}
              </p>
            )}
            <div className="flex items-center gap-1.5 text-xs text-[#4A5D50] pt-1">
              <MessageSquare className="w-3.5 h-3.5 text-[#1B6E3A]" aria-hidden="true" />
              <span>
                WhatsApp confirmation:{' '}
                {order.n8nStatus === 'sent'
                  ? 'Dispatched via n8n'
                  : order.n8nStatus === 'not_configured'
                    ? 'Order logged (n8n webhook ready)'
                    : 'Queued for retry'}
              </span>
            </div>
          </div>
        </div>

        {/* Itemized Products */}
        <div>
          <h2 className="text-sm font-semibold text-[#142419] mb-3">
            Confirmed Basket ({order.totalWeightKg} kg total)
          </h2>
          <div className="border border-[#E2E8DF] rounded-xl overflow-hidden">
            <ul className="divide-y divide-[#E2E8DF]">
              {(order.items || []).map((item) => (
                <li
                  key={item.id}
                  className="px-4 py-3 flex items-center justify-between gap-4 text-sm bg-white"
                >
                  <div>
                    <span className="font-medium text-[#142419]">
                      {item.productName}
                    </span>
                    <span className="text-xs text-[#4A5D50] ml-2">
                      {item.quantityLabel} × {item.units}
                    </span>
                  </div>
                  <span className="font-mono font-semibold text-[#142419] tabular-nums">
                    {formatINR(item.lineTotal)}
                  </span>
                </li>
              ))}
            </ul>
            <div className="bg-[#FAFBF9] px-4 py-3 border-t border-[#E2E8DF] space-y-1.5 text-sm">
              <div className="flex justify-between text-[#4A5D50]">
                <span>Subtotal</span>
                <span className="font-mono tabular-nums">
                  {formatINR(order.subtotal)}
                </span>
              </div>
              <div className="flex justify-between text-[#4A5D50]">
                <span>Delivery & Handling</span>
                <span className="font-mono tabular-nums">
                  {formatINR(order.deliveryCharge)}
                </span>
              </div>
              <div className="flex justify-between font-semibold text-[#142419] pt-1.5 border-t border-[#E2E8DF]">
                <span>
                  {order.paymentStatus === 'paid' ? 'Total Paid' : 'Total Due on Delivery'}
                </span>
                <span className="font-mono text-base tabular-nums">
                  {formatINR(order.finalTotal)}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Post-Order Confirmation Conditions */}
        <div className="bg-[#FAFBF9] border border-[#E2E8DF] rounded-xl p-5 space-y-2.5">
          <h3 className="text-xs font-semibold text-[#142419]">
            Order Confirmation Conditions &amp; Guarantees
          </h3>
          <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-[#4A5D50] leading-relaxed">
            <li className="flex items-start gap-2">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#1B6E3A] shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                Approved area verified: <strong className="text-[#142419]">{order.deliveryArea}</strong>
              </span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#1B6E3A] shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                Slot locked: <strong className="text-[#142419]">{order.deliveryTiming}</strong>
              </span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#1B6E3A] shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                Server-verified pricing &amp; weight charges ({order.totalWeightKg} kg total)
              </span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#1B6E3A] shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                12-hour freshness &amp; replacement guarantee with Order ID
              </span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#1B6E3A] shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                {order.paymentStatus === 'paid'
                  ? 'Payment verified on server — no amount due at doorstep'
                  : `Pay ${formatINR(order.finalTotal)} on delivery (cash/UPI at doorstep)`}
              </span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#1B6E3A] shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                For edits or cancellations, contact support before morning dispatch
              </span>
            </li>
          </ul>
        </div>

        {/* Actions */}
        <div className="flex flex-wrap items-center gap-3 pt-2">
          <button
            type="button"
            onClick={onContinueShopping}
            className="px-6 py-3 bg-[#1B6E3A] text-white text-sm font-semibold rounded-lg hover:bg-[#14532D] transition-colors cursor-pointer"
          >
            Continue Shopping
          </button>
          <button
            type="button"
            onClick={onViewOrders}
            className="px-6 py-3 bg-white border border-[#E2E8DF] text-[#142419] text-sm font-semibold rounded-lg hover:border-[#1B6E3A] transition-colors cursor-pointer"
          >
            View My Orders
          </button>
        </div>
      </div>
    </div>
  );
}
