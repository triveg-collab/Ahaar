import { useEffect } from 'react';
import { ArrowRight, Minus, Plus, Scale, ShoppingBag, Trash2, X } from 'lucide-react';
import { useStore } from '../context/StoreContext.tsx';
import { formatINR } from '../lib/pricing.ts';
import { ProductImage } from './ProductImage.tsx';

interface CartDrawerProps {
  onProceedToCheckout: () => void;
}

export function CartDrawer({ onProceedToCheckout }: CartDrawerProps) {
  const {
    user,
    cart,
    cartCount,
    cartTotalWeightKg,
    cartSubtotal,
    cartStandardDeliveryCharge,
    cartDeliveryCharge,
    cartFinalTotal,
    isFirstOrderEligible,
    settings,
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

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#0B1710]/55 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="Shopping cart"
    >
      <div
        className="fixed inset-0"
        onClick={() => setIsCartOpen(false)}
        aria-hidden="true"
      />

      <aside className="relative z-10 w-full max-w-md bg-[#F5F6F7] dark:bg-[#0E1511] h-full flex flex-col border-l border-[#E5E7EB] dark:border-[#26352C] shadow-2xl">
        {/* Header */}
        <div className="px-5 py-4 bg-white dark:bg-[#131C17] border-b border-[#E5E7EB] dark:border-[#26352C] flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-lg bg-[#E6F4E8] dark:bg-[#1B3123] flex items-center justify-center shrink-0">
              <ShoppingBag className="w-4 h-4 text-[#0C831F] dark:text-[#4ADE80]" aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-base font-bold text-[#111827] dark:text-white leading-tight">
                Your Basket
              </h2>
              <p className="text-[11px] text-[#6B7280] dark:text-[#9CA3AF] tabular-nums">
                {cartCount} {cartCount === 1 ? 'pack' : 'packs'} · {cartTotalWeightKg} kg
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setIsCartOpen(false)}
            aria-label="Close cart drawer"
            className="p-2 rounded-lg text-[#6B7280] dark:text-[#9CA3AF] hover:bg-[#F3F4F6] dark:hover:bg-[#1F2D25] hover:text-[#111827] dark:hover:text-white transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Cart Items */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-5 py-4 space-y-3.5">
          {cart.length === 0 ? (
            <div className="py-16 text-center">
              <ShoppingBag
                className="w-10 h-10 text-[#9CA3AF] mx-auto mb-3"
                aria-hidden="true"
              />
              <p className="text-lg font-bold text-[#111827] dark:text-white mb-1">
                Your basket is empty
              </p>
              <p className="text-sm text-[#6B7280] dark:text-[#9CA3AF] mb-6">
                Add fresh vegetables to schedule {settings.deliveryTimingLabel.toLowerCase()} delivery.
              </p>
              <button
                type="button"
                onClick={() => setIsCartOpen(false)}
                className="px-5 h-10 bg-[#0C831F] hover:bg-[#0A6E1A] text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer"
              >
                Browse Vegetables
              </button>
            </div>
          ) : (
            <>
              {/* Delivery Slot Banner */}
              <div className="px-3.5 py-2.5 bg-[#111827] dark:bg-[#1A2B21] text-white rounded-xl flex items-center justify-between text-xs border border-transparent dark:border-[#2C4535]">
                <span className="font-medium truncate">
                  {settings.deliveryTimingLabel} ·{' '}
                  <span className="text-[#86EFAC] tabular-nums font-semibold">
                    {settings.deliveryWindow}
                  </span>
                </span>
                <button
                  type="button"
                  onClick={clearCart}
                  className="text-white/75 hover:text-white underline underline-offset-2 cursor-pointer shrink-0 ml-3"
                >
                  Clear
                </button>
              </div>

              {/* Weight-Tier Progress Hint */}
              <div className="bg-white dark:bg-[#131C17] border border-[#E5E7EB] dark:border-[#26352C] rounded-xl p-3 space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-[#111827] dark:text-[#E5E7EB]">
                    <Scale className="w-3.5 h-3.5 text-[#0C831F] dark:text-[#4ADE80]" aria-hidden="true" />
                    {remainingBaseKg > 0
                      ? `Add ${remainingBaseKg} kg more within flat ${formatINR(settings.baseCharge)}`
                      : `Above ${weightLimit} kg · extra at +${formatINR(settings.extraChargePerKg)}/kg`}
                  </span>
                  <span className="text-[#6B7280] dark:text-[#9CA3AF] tabular-nums shrink-0">
                    {cartTotalWeightKg} / {weightLimit} kg
                  </span>
                </div>
                <div className="h-1.5 w-full bg-[#E5E7EB] dark:bg-[#26352C] rounded-full overflow-hidden">
                  <div
                    style={{ width: `${weightProgressPct}%` }}
                    className={`h-full rounded-full transition-all duration-300 ${
                      remainingBaseKg > 0 ? 'bg-[#0C831F] dark:bg-[#22C55E]' : 'bg-[#D97706]'
                    }`}
                  />
                </div>
              </div>

              <ul className="space-y-2.5">
                {cart.map((item) => (
                  <li
                    key={item.key}
                    className="bg-white dark:bg-[#131C17] border border-[#E5E7EB] dark:border-[#26352C] rounded-xl p-3 flex gap-3"
                  >
                    <div className="w-16 h-16 rounded-lg overflow-hidden bg-[#F6F4EE] border border-[#EFECE4] dark:border-[#2E3C33] shrink-0">
                      <ProductImage
                        src={item.imageUrl}
                        alt={item.productName}
                        title={item.productName}
                      />
                    </div>

                    <div className="flex-1 min-w-0 flex flex-col justify-between">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h3 className="text-sm font-semibold text-[#111827] dark:text-white truncate">
                            {item.productName}
                          </h3>
                          <p className="text-xs text-[#6B7280] dark:text-[#9CA3AF] truncate">
                            {item.quantityLabel}
                            {item.teluguName ? ` · ${item.teluguName}` : ''}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => removeFromCart(item.key)}
                          aria-label={`Remove ${item.productName}`}
                          className="p-1 text-[#9CA3AF] hover:text-[#DC2626] dark:hover:text-[#F87171] cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>

                      <div className="flex items-center justify-between gap-2 mt-2">
                        <div className="inline-flex items-center border border-[#E5E7EB] dark:border-[#2C3E33] rounded-lg bg-[#F9FAFB] dark:bg-[#1A251F] overflow-hidden">
                          <button
                            type="button"
                            onClick={() => updateCartUnits(item.key, -1)}
                            aria-label="Decrease quantity"
                            className="px-2 py-1 text-[#111827] dark:text-white hover:bg-[#E5E7EB] dark:hover:bg-[#26352C] cursor-pointer"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="px-2.5 text-xs font-bold tabular-nums text-[#111827] dark:text-white">
                            {item.units}
                          </span>
                          <button
                            type="button"
                            onClick={() => updateCartUnits(item.key, 1)}
                            aria-label="Increase quantity"
                            className="px-2 py-1 text-[#111827] dark:text-white hover:bg-[#E5E7EB] dark:hover:bg-[#26352C] cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <span className="text-sm font-bold text-[#111827] dark:text-white tabular-nums">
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
          <div className="bg-white dark:bg-[#131C17] border-t border-[#E5E7EB] dark:border-[#26352C] px-5 py-4 space-y-3.5">
            <div className="space-y-1.5 text-sm">
              <div className="flex justify-between text-[#4B5563] dark:text-[#9CA3AF]">
                <span>Total Weight</span>
                <span className="tabular-nums font-medium text-[#111827] dark:text-white">
                  {cartTotalWeightKg} kg
                </span>
              </div>
              <div className="flex justify-between text-[#4B5563] dark:text-[#9CA3AF]">
                <span>Subtotal</span>
                <span className="tabular-nums font-medium text-[#111827] dark:text-white">
                  {formatINR(cartSubtotal)}
                </span>
              </div>
              <div className="flex justify-between items-start gap-2 text-[#4B5563] dark:text-[#9CA3AF]">
                <span>
                  Delivery &amp; Handling
                  {user && isFirstOrderEligible ? (
                    <span className="block text-[11px] font-semibold text-[#0C831F] dark:text-[#4ADE80]">
                      FREE delivery applied — 1st order offer!
                    </span>
                  ) : !user ? (
                    <span className="block text-[11px] font-medium text-[#0C831F] dark:text-[#4ADE80]">
                      FREE on your 1st order! Sign in at checkout to claim.
                    </span>
                  ) : (
                    <span className="block text-[11px] text-[#6B7280] dark:text-[#7E9084]">
                      {formatINR(settings.baseCharge)} up to {weightLimit} kg · +{formatINR(settings.extraChargePerKg)}/kg extra
                    </span>
                  )}
                </span>
                <span className="tabular-nums font-medium text-[#111827] dark:text-white text-right shrink-0">
                  {user && isFirstOrderEligible ? (
                    <span className="inline-flex items-center gap-1.5">
                      <span className="text-xs line-through text-[#9CA3AF]">
                        {formatINR(cartStandardDeliveryCharge)}
                      </span>
                      <span className="font-bold text-[#0C831F] dark:text-[#4ADE80]">FREE</span>
                    </span>
                  ) : (
                    formatINR(cartDeliveryCharge)
                  )}
                </span>
              </div>
              <div className="pt-2 border-t border-[#E5E7EB] dark:border-[#26352C] flex justify-between items-baseline font-bold text-[#111827] dark:text-white">
                <span>Estimated Total</span>
                <span className="text-lg tabular-nums">{formatINR(cartFinalTotal)}</span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                setIsCartOpen(false);
                onProceedToCheckout();
              }}
              className="w-full h-11 px-5 bg-[#0C831F] hover:bg-[#0A6E1A] text-white text-sm font-bold rounded-xl transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <span>Review &amp; Place Order</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        )}
      </aside>
    </div>
  );
}
