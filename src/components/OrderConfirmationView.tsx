import { useState } from 'react';
import {
  Check,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  MapPin,
  MessageSquare,
  Receipt,
  Share2,
} from 'lucide-react';
import { getOrderSnapshot, isSafeGoogleMapsUrl, isValidCoordinates } from '../lib/location.ts';
import { formatINR } from '../lib/pricing.ts';
import type { Order } from '../types/ahar.ts';
import { AddressMapPreview } from './AddressMapPreview.tsx';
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
  const [copiedId, setCopiedId] = useState(false);

  const handleCopyOrderId = () => {
    try {
      navigator.clipboard?.writeText(order.orderNumber).catch(() => {});
      setCopiedId(true);
      window.setTimeout(() => setCopiedId(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const whatsappReceiptText = encodeURIComponent(
    `AHAAR Order Confirmed!\nOrder ID: ${order.orderNumber}\nSlot: ${order.deliveryTiming}\nArea: ${order.deliveryArea}\nItems: ${order.itemsSummary}\nTotal (${order.totalWeightKg} kg): ${formatINR(order.finalTotal)} (Pay on Delivery)`,
  );

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8 sm:py-12 pb-24">
      <div className="bg-white dark:bg-[#171E18] border border-[#DDD5C4] dark:border-[#2B362C] rounded-2xl p-6 sm:p-10 space-y-8 retail-card-shadow">
        {/* Header Confirmation */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-[#DDD5C4] dark:border-[#2B362C]">
          <div className="flex items-start gap-3.5">
            <CheckCircle2 className="w-8 h-8 text-[#2B5C3F] dark:text-[#74B88B] shrink-0 mt-0.5" />
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#134A28] dark:text-[#6EC990] mb-1">
                {order.paymentStatus === 'paid'
                  ? 'Payment Verified & Order Confirmed'
                  : 'Order Placed Successfully'}
              </p>
              <h1 className="font-display text-3xl sm:text-4xl font-medium text-[#1C241E] dark:text-[#F3EFE6] tracking-[-0.02em]">
                Thank you, {order.customerName}
              </h1>
            </div>
          </div>

          <div className="text-left sm:text-right">
            <span className="block text-xs text-[#6B7280] dark:text-[#9CA3AF]">Order ID</span>
            <button
              type="button"
              onClick={handleCopyOrderId}
              className="inline-flex items-center gap-1.5 font-mono text-base font-bold text-[#111827] dark:text-white hover:text-[#1E4631] dark:hover:text-[#74B88B] tabular-nums transition-colors cursor-pointer"
              title="Tap to copy Order ID"
            >
              <span>{order.orderNumber}</span>
              {copiedId ? (
                <Check className="w-4 h-4 text-[#1E4631] dark:text-[#74B88B]" />
              ) : (
                <Copy className="w-3.5 h-3.5 text-[#6B7280] dark:text-[#9CA3AF]" />
              )}
            </button>
            {copiedId && (
              <span className="block text-[11px] font-medium text-[#1E4631] dark:text-[#74B88B]">
                Copied!
              </span>
            )}
          </div>
        </div>

        {/* Fulfillment Progress Stepper */}
        <OrderProgressStepper status={order.orderStatus || 'confirmed'} />

        {/* Delivery & Payment Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          <div className="p-4 bg-[#F2F5F0] dark:bg-[#13221A] border border-[#D4E1D6] dark:border-[#233E2F] rounded-xl space-y-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#134A28] dark:text-[#6EC990]">
              <Clock className="w-4 h-4" aria-hidden="true" />
              <span>Evening Delivery Schedule</span>
            </div>
            <p className="text-sm font-semibold font-mono text-[#1C241E] dark:text-white">
              {order.deliveryTiming}
            </p>
            {order.preferredDeliverySlot && !order.deliveryTiming.includes(order.preferredDeliverySlot) && (
              <p className="text-xs font-mono text-[#2B5C3F] dark:text-[#74B88B]">
                Preferred slot: {order.preferredDeliverySlot}
              </p>
            )}
            {(() => {
              const snap = getOrderSnapshot(order);
              const hasMaps = isSafeGoogleMapsUrl(snap.googleMapsUrl);
              const hasCoords = isValidCoordinates(snap.latitude, snap.longitude);
              const typeLabel =
                snap.addressType === 'office'
                  ? 'Work'
                  : snap.addressType === 'other'
                    ? 'Other'
                    : 'Home';
              return (
                <div className="space-y-2">
                  <div className="flex items-start gap-1.5 text-xs text-[#4B5563] dark:text-[#D1D5DB]">
                    <MapPin className="w-3.5 h-3.5 text-[#1E4631] dark:text-[#74B88B] shrink-0 mt-0.5" aria-hidden="true" />
                    <span>
                      <strong className="text-[#111827] dark:text-white">{typeLabel}:</strong>{' '}
                      {snap.fullFormattedAddress ||
                        `${order.flatNumber}${snap.buildingName ? `, ${snap.buildingName}` : ''}, ${order.fullAddress}${order.landmark ? `, near ${order.landmark}` : ''}, ${order.deliveryArea}`}
                    </span>
                  </div>
                  {(snap.receiverName !== order.customerName ||
                    snap.receiverMobile !== order.mobileNumber ||
                    snap.alternateMobile) && (
                    <p className="text-[11px] text-[#4B5563] dark:text-[#D1D5DB]">
                      Receiver: <strong className="text-[#111827] dark:text-white">{snap.receiverName}</strong> ({snap.receiverMobile})
                      {snap.alternateMobile ? ` · Alt: ${snap.alternateMobile}` : ''}
                    </p>
                  )}
                  {(snap.deliveryInstructions || order.deliveryInstructions) && (
                    <p className="text-[11px] text-[#4B5563] dark:text-[#D1D5DB]">
                      Instructions: {snap.deliveryInstructions || order.deliveryInstructions}
                    </p>
                  )}
                  {hasCoords && (
                    <>
                      <AddressMapPreview
                        latitude={snap.latitude}
                        longitude={snap.longitude}
                        area={snap.area}
                        label={typeLabel}
                        heightClass="h-24"
                      />
                      <p className="font-mono tabular-nums text-[10.5px] text-[#5C6961] dark:text-[#98A89E]">
                        {snap.locationConfirmed ? 'Pinned Coordinates Saved' : 'Coordinates Saved'} · Lat: {(snap.latitude as number).toFixed(6)} · Lng:{' '}
                        {(snap.longitude as number).toFixed(6)}
                      </p>
                    </>
                  )}
                  {hasMaps && (
                    <a
                      href={snap.googleMapsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#1E4631] dark:text-[#74B88B] hover:underline"
                    >
                      <span>Open Delivery Pin in Google Maps</span>
                      <ExternalLink className="w-3 h-3" aria-hidden="true" />
                    </a>
                  )}
                </div>
              );
            })()}
          </div>

          <div className="p-4 bg-[#F9FAFB] dark:bg-[#1C241E] border border-[#E5E7EB] dark:border-[#2B362C] rounded-xl space-y-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#111827] dark:text-white">
              <Receipt className="w-4 h-4 text-[#1E4631] dark:text-[#74B88B]" aria-hidden="true" />
              <span>Payment Status</span>
            </div>
            <p className="text-xs text-[#4B5563] dark:text-[#9CA3AF]">
              Status:{' '}
              <strong className="text-[#1E4631] dark:text-[#74B88B] uppercase">
                {order.paymentStatus === 'pending'
                  ? 'Pay on Delivery'
                  : order.paymentStatus}
              </strong>
            </p>
            {order.razorpayPaymentId && order.razorpayPaymentId !== 'pending' && (
              <p className="text-xs font-mono text-[#6B7280] dark:text-[#9CA3AF] break-all">
                Ref: {order.razorpayPaymentId}
              </p>
            )}
            <div className="flex items-center gap-1.5 text-xs text-[#4B5563] dark:text-[#9CA3AF] pt-1">
              <MessageSquare className="w-3.5 h-3.5 text-[#1E4631] dark:text-[#74B88B]" aria-hidden="true" />
              <span>
                WhatsApp confirmation:{' '}
                {order.n8nStatus === 'sent'
                  ? 'Sent to your WhatsApp'
                  : order.n8nStatus === 'not_configured'
                    ? 'Confirmed — check My Orders for live status'
                    : 'Delivery update scheduled'}
              </span>
            </div>
          </div>
        </div>

        {/* Itemized Products */}
        <div>
          <h2 className="text-sm font-bold text-[#111827] dark:text-white mb-3">
            Confirmed Basket ({order.totalWeightKg} kg total)
          </h2>
          <div className="border border-[#E5E7EB] dark:border-[#2B362C] rounded-xl overflow-hidden">
            <ul className="divide-y divide-[#E5E7EB] dark:divide-[#2B362C]">
              {(order.items || []).map((item) => (
                <li
                  key={item.id}
                  className="px-4 py-3 flex items-center justify-between gap-4 text-sm bg-white dark:bg-[#171E18]"
                >
                  <div>
                    <span className="font-medium text-[#111827] dark:text-[#F3F4F6]">
                      {item.productName}
                    </span>
                    <span className="text-xs text-[#6B7280] dark:text-[#9CA3AF] ml-2">
                      {item.quantityLabel} × {item.units}
                    </span>
                  </div>
                  <span className="font-semibold text-[#111827] dark:text-white tabular-nums">
                    {formatINR(item.lineTotal)}
                  </span>
                </li>
              ))}
            </ul>
            <div className="bg-[#F9FAFB] dark:bg-[#1C241E] px-4 py-3 border-t border-[#E5E7EB] dark:border-[#2B362C] space-y-1.5 text-sm">
              <div className="flex justify-between text-[#4B5563] dark:text-[#9CA3AF]">
                <span>Subtotal</span>
                <span className="font-medium text-[#111827] dark:text-[#F3F4F6] tabular-nums">
                  {formatINR(order.subtotal)}
                </span>
              </div>
              <div className="flex justify-between text-[#4B5563] dark:text-[#9CA3AF]">
                <span>Delivery &amp; Handling</span>
                <span className="font-medium text-[#111827] dark:text-[#F3F4F6] tabular-nums">
                  {order.deliveryCharge === 0 ? (
                    <span className="font-bold text-[#1E4631] dark:text-[#74B88B]">FREE</span>
                  ) : (
                    formatINR(order.deliveryCharge)
                  )}
                </span>
              </div>
              <div className="flex justify-between font-bold text-[#111827] dark:text-white pt-1.5 border-t border-[#E5E7EB] dark:border-[#2B362C]">
                <span>
                  {order.paymentStatus === 'paid' ? 'Total Paid' : 'Total Due on Delivery'}
                </span>
                <span className="text-base tabular-nums">
                  {formatINR(order.finalTotal)}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Post-Order Confirmation Conditions */}
        <div className="bg-[#F9FAFB] dark:bg-[#1C241E] border border-[#E5E7EB] dark:border-[#2B362C] rounded-xl p-5 space-y-2.5">
          <h3 className="text-xs font-bold text-[#111827] dark:text-white">
            Order Confirmation Conditions &amp; Guarantees
          </h3>
          <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-[#4B5563] dark:text-[#D1D5DB] leading-relaxed">
            <li className="flex items-start gap-2">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#1E4631] dark:text-[#74B88B] shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                Approved area verified: <strong className="text-[#111827] dark:text-white">{order.deliveryArea}</strong>
              </span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#1E4631] dark:text-[#74B88B] shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                Slot locked: <strong className="text-[#111827] dark:text-white">{order.deliveryTiming}</strong>
              </span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#1E4631] dark:text-[#74B88B] shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                Server-verified pricing &amp; weight charges ({order.totalWeightKg} kg total)
              </span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#1E4631] dark:text-[#74B88B] shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                12-hour freshness &amp; replacement guarantee with Order ID
              </span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#1E4631] dark:text-[#74B88B] shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                {order.paymentStatus === 'paid'
                  ? 'Payment verified on server — no amount due at doorstep'
                  : `Pay ${formatINR(order.finalTotal)} on delivery (cash/UPI at doorstep)`}
              </span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#1E4631] dark:text-[#74B88B] shrink-0 mt-0.5" aria-hidden="true" />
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
            className="px-6 h-11 bg-[#1E4631] hover:bg-[#153323] dark:bg-[#2B5C3F] dark:hover:bg-[#214931] text-white text-sm font-semibold rounded-xl transition-colors cursor-pointer"
          >
            Continue Shopping
          </button>
          <button
            type="button"
            onClick={onViewOrders}
            className="px-6 h-11 bg-white dark:bg-[#1C241E] border border-[#D8D2C5] dark:border-[#2C3D34] text-[#1C241E] dark:text-[#F1F5F2] text-sm font-semibold rounded-xl hover:border-[#2B5C3F] dark:hover:border-[#74B88B] transition-colors cursor-pointer"
          >
            View My Orders
          </button>
          <a
            href={`https://wa.me/?text=${whatsappReceiptText}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 px-5 h-11 bg-[#ECE6D8] dark:bg-[#19261D] border border-[#BBF7D0] dark:border-[#1E5631] text-[#1E4631] dark:text-[#74B88B] text-sm font-semibold rounded-xl hover:bg-[#DCFCE7] dark:hover:bg-[#1B4229] transition-colors"
          >
            <Share2 className="w-4 h-4" aria-hidden="true" />
            <span>Save to WhatsApp</span>
          </a>
        </div>
      </div>
    </div>
  );
}
