import { useEffect } from 'react';
import { ArrowRight, Clock, Minus, Plus, Scale, ShoppingBag, Trash2, X } from 'lucide-react';
import { useStore } from '../context/StoreContext.tsx';
import { DELIVERY_SLOT_META, formatINR, resolveDeliverySlots } from '../lib/pricing.ts';
import { ProductImage } from './ProductImage.tsx';

interface CartDrawerProps {
  onProceedToCheckout: () => void;
}

export function CartDrawer({ onProceedToCheckout }: CartDrawerProps) {
  const {
    cart,
    cartCount,
    cartTotalWeightKg,
    cartSubtotal,
    cartDeliveryCharge,
    cartFinalTotal,
    settings,
    preferredDeliverySlot,
    setPreferredDeliverySlot,
    isCartOpen,
    setIsCartOpen,
    updateCartUnits,
    removeFromCart,
    clearCart,
  } = useStore();

  useEffect(() => {
    if (!isCartOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsCartOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isCartOpen, setIsCartOpen]);

  if (!isCartOpen) return null;

  const weightLimit = settings.baseWeightLimitKg || 5;
  const remainingBaseKg = Math.max(0, Math.round((weightLimit - cartTotalWeightKg) * 100) / 100);
  const weightProgressPct = Math.min(100, (cartTotalWeightKg / weightLimit) * 100);
  const deliverySlots = resolveDeliverySlots(settings);

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#040D08]/65 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="Shopping cart"
    >
      <div className="fixed inset-0" onClick={() => setIsCartOpen(false)} aria-hidden="true" />

      <aside className="relative z-10 w-full max-w-md bg-[#F6F8F5] dark:bg-[#0D140F] h-full flex flex-col border-l border-[#DAE4DC] dark:border-[#24382A] shadow-2xl">
        {/* Header */}
        <div className="px-6 py-5 bg-white dark:bg-[#141E17] border-b border-[#DAE4DC] dark:border-[#24382A] flex items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl font-medium text-[#132218] dark:text-[#ECF5EF] leading-tight">
              Your Basket
            </h2>
            <p className="text-xs font-mono text-[#5B7262] dark:text-[#99BBA6] tabular-nums mt-0.5">
              {cartCount} {cartCount === 1 ? 'pack' : 'packs'} · {cartTotalWeightKg} kg
            </p>
          </div>
          <button
            type="button"
            onClick={() => setIsCartOpen(false)}
            aria-label="Close cart drawer"
            className="w-9 h-9 rounded-full inline-flex items-center justify-center text-[#5B7262] dark:text-[#99BBA6] hover:bg-[#E8F1EA] dark:hover:bg-[#1A291F] hover:text-[#132218] dark:hover:text-[#ECF5EF] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Cart Body */}
        <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-5 space-y-6">
          {cart.length === 0 ? (
            <div className="py-20 text-center">
              <ShoppingBag className="w-9 h-9 text-[#7B8F80] dark:text-[#668572] mx-auto mb-4" aria-hidden="true" />
              <p className="font-display text-2xl text-[#132218] dark:text-[#ECF5EF] mb-1.5">
                Your basket is empty
              </p>
              <p className="text-sm text-[#5B7262] dark:text-[#99BBA6] mb-7 max-w-xs mx-auto">
                Add fresh vegetables to schedule {settings.deliveryTimingLabel.toLowerCase()} delivery.
              </p>
              <button
                type="button"
                onClick={() => setIsCartOpen(false)}
                className="btn-ahaar-glow px-6 h-11 rounded-lg text-sm font-semibold cursor-pointer"
              >
                Browse Produce
              </button>
            </div>
          ) : (
            <>
              {/* Delivery Slot Selection */}
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#132218] dark:text-[#ECF5EF]">
                    <Clock className="w-3.5 h-3.5 text-[#134A28] dark:text-[#6BD496]" aria-hidden="true" />
                    <span>{settings.deliveryTimingLabel} Slot</span>
                  </span>
                  <button
                    type="button"
                    onClick={clearCart}
                    className="text-xs font-medium text-[#5B7262] dark:text-[#99BBA6] hover:text-[#B42318] dark:hover:text-[#F97066] underline underline-offset-4 cursor-pointer shrink-0"
                  >
                    Clear all
                  </button>
                </div>

                <div className="grid grid-cols-1 gap-2" role="radiogroup" aria-label="Preferred evening delivery time slot">
                  {deliverySlots.map((slot) => {
                    const active = preferredDeliverySlot === slot;
                    const meta = DELIVERY_SLOT_META[slot];
                    return (
                      <button
                        key={slot}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => setPreferredDeliverySlot(slot)}
                        className={`w-full min-h-[44px] px-4 py-2.5 rounded-lg border text-left flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#134A28] dark:bg-[#1D6F41] border-[#134A28] dark:border-[#1D6F41] text-white'
                            : 'bg-white dark:bg-[#141E17] border-[#DAE4DC] dark:border-[#24382A] text-[#132218] dark:text-[#ECF5EF] hover:border-[#134A28]/60 dark:hover:border-[#6BD496]/60'
                        }`}
                      >
                        <div className="min-w-0">
                          <span className="block text-xs font-mono font-semibold tabular-nums">
                            {slot}
                          </span>
                          {meta && (
                            <span
                              className={`block text-[10.5px] ${
                                active ? 'text-white/85' : 'text-[#5B7262] dark:text-[#99BBA6]'
                              }`}
                            >
                              {meta.label} · {meta.hint}
                            </span>
                          )}
                        </div>
                        <span
                          className={`w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 ${
                            active
                              ? 'border-[#6BD496] bg-[#6BD496]'
                              : 'border-[#7B8F80] dark:border-[#526E5C]'
                          }`}
                        >
                          {active && <span className="w-1.5 h-1.5 rounded-full bg-[#0A1E14]" />}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Weight Progress */}
              <div className="py-3 border-t border-b border-[#DAE4DC] dark:border-[#24382A] space-y-2">
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="inline-flex items-center gap-1.5 font-medium text-[#132218] dark:text-[#ECF5EF]">
                    <Scale className="w-3.5 h-3.5 text-[#134A28] dark:text-[#6BD496]" aria-hidden="true" />
                    {remainingBaseKg > 0
                      ? `${remainingBaseKg} kg left in flat ${formatINR(settings.baseCharge)} tier`
                      : `Above ${weightLimit} kg · extra +${formatINR(settings.extraChargePerKg)}/kg`}
                  </span>
                  <span className="font-mono text-[#5B7262] dark:text-[#99BBA6] tabular-nums shrink-0">
                    {cartTotalWeightKg}/{weightLimit} kg
                  </span>
                </div>
                <div className="h-1.5 w-full bg-[#DAE4DC] dark:bg-[#1E3B2B] rounded-full overflow-hidden">
                  <div
                    style={{ width: `${weightProgressPct}%` }}
                    className={`h-full rounded-full transition-all duration-300 ${
                      remainingBaseKg > 0 ? 'bg-[#134A28] dark:bg-[#6BD496]' : 'bg-[#2A824D] dark:bg-[#4FA872]'
                    }`}
                  />
                </div>
              </div>

              {/* Itemized List */}
              <ul className="divide-y divide-[#DAE4DC] dark:divide-[#24382A]">
                {cart.map((item) => (
                  <li key={item.key} className="py-3.5 first:pt-0 flex gap-3.5">
                    <div className="w-16 h-16 rounded-lg overflow-hidden bg-[#EDF3EE] dark:bg-[#1C2A20] border border-[#DAE4DC] dark:border-[#24382A] shrink-0">
                      <ProductImage src={item.imageUrl} alt={item.productName} title={item.productName} />
                    </div>

                    <div className="flex-1 min-w-0 flex flex-col justify-between">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h3 className="text-sm font-semibold text-[#132218] dark:text-[#ECF5EF] truncate">
                            {item.productName}
                          </h3>
                          <p className="text-xs text-[#5B7262] dark:text-[#99BBA6] truncate">
                            {item.quantityLabel}
                            {item.teluguName ? ` · ${item.teluguName}` : ''}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => removeFromCart(item.key)}
                          aria-label={`Remove ${item.productName}`}
                          className="w-8 h-8 -mr-1.5 -mt-1 inline-flex items-center justify-center rounded-full text-[#7B8F80] hover:text-[#B42318] dark:hover:text-[#F97066] cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>

                      <div className="flex items-center justify-between gap-2 mt-2.5">
                        <div className="inline-flex items-center border border-[#DAE4DC] dark:border-[#24382A] rounded-lg bg-white dark:bg-[#1A291F] overflow-hidden">
                          <button
                            type="button"
                            onClick={() => updateCartUnits(item.key, -1)}
                            aria-label="Decrease quantity"
                            className="w-8 h-8 inline-flex items-center justify-center text-[#132218] dark:text-[#ECF5EF] hover:bg-[#E8F1EA] dark:hover:bg-[#24382A] cursor-pointer"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="px-2.5 font-mono text-xs font-semibold tabular-nums text-[#132218] dark:text-[#ECF5EF]">
                            {item.units}
                          </span>
                          <button
                            type="button"
                            onClick={() => updateCartUnits(item.key, 1)}
                            aria-label="Increase quantity"
                            className="w-8 h-8 inline-flex items-center justify-center text-[#132218] dark:text-[#ECF5EF] hover:bg-[#E8F1EA] dark:hover:bg-[#24382A] cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <span className="text-sm font-mono font-semibold text-[#132218] dark:text-[#ECF5EF] tabular-nums">
                          {formatINR(item.unitPrice * item.units)}
                        </span>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>

        {/* Summary Footer */}
        {cart.length > 0 && (
          <div className="bg-white dark:bg-[#141E17] border-t border-[#DAE4DC] dark:border-[#24382A] px-6 py-5 space-y-4">
            <div className="space-y-1.5 text-sm">
              <div className="flex justify-between text-[#5B7262] dark:text-[#99BBA6]">
                <span>Total Weight</span>
                <span className="font-mono tabular-nums font-medium text-[#132218] dark:text-[#ECF5EF]">
                  {cartTotalWeightKg} kg
                </span>
              </div>
              <div className="flex justify-between text-[#5B7262] dark:text-[#99BBA6]">
                <span>Preferred Slot</span>
                <span className="font-mono tabular-nums font-medium text-[#134A28] dark:text-[#6BD496] text-xs">
                  {preferredDeliverySlot}
                </span>
              </div>
              <div className="flex justify-between text-[#5B7262] dark:text-[#99BBA6]">
                <span>Subtotal</span>
                <span className="font-mono tabular-nums font-medium text-[#132218] dark:text-[#ECF5EF]">
                  {formatINR(cartSubtotal)}
                </span>
              </div>
              <div className="flex justify-between items-start gap-2 text-[#5B7262] dark:text-[#99BBA6]">
                <span>
                  Delivery
                  <span className="block text-[11px] opacity-80">
                    {formatINR(settings.baseCharge)} up to {weightLimit} kg · +{formatINR(settings.extraChargePerKg)}/kg extra
                  </span>
                </span>
                <span className="font-mono tabular-nums font-medium text-[#132218] dark:text-[#ECF5EF] shrink-0">
                  {formatINR(cartDeliveryCharge)}
                </span>
              </div>
              <div className="pt-2.5 border-t border-[#DAE4DC] dark:border-[#24382A] flex justify-between items-baseline font-semibold text-[#132218] dark:text-[#ECF5EF]">
                <span>Estimated Total</span>
                <span className="font-mono text-lg tabular-nums">{formatINR(cartFinalTotal)}</span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                setIsCartOpen(false);
                onProceedToCheckout();
              }}
              className="btn-ahaar-glow w-full h-11 px-5 rounded-lg text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <span>Proceed to Checkout</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        )}
      </aside>
    </div>
  );
}
