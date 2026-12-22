import { Minus, Plus, ShoppingBag, Trash2, X, ArrowRight } from 'lucide-react';
import { useStore } from '../context/StoreContext.tsx';
import { formatINR } from '../lib/pricing.ts';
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
    isCartOpen,
    setIsCartOpen,
    updateCartUnits,
    removeFromCart,
    clearCart,
  } = useStore();

  if (!isCartOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#0B1710]/50 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="Shopping cart"
    >
      <div
        className="fixed inset-0"
        onClick={() => setIsCartOpen(false)}
        aria-hidden="true"
      />

      <aside className="relative z-10 w-full max-w-md bg-[#FAFBF9] h-full flex flex-col border-l border-[#E2E8DF] shadow-2xl">
        {/* Header */}
        <div className="px-6 py-4 bg-white border-b border-[#E2E8DF] flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-lg bg-[#F2F5F0] flex items-center justify-center shrink-0">
              <ShoppingBag className="w-4 h-4 text-[#1B6E3A]" aria-hidden="true" />
            </span>
            <div>
              <h2 className="font-display text-lg font-semibold text-[#142419] leading-tight">
                Your Basket
              </h2>
              <p className="text-[11px] font-mono text-[#4A5D50] tabular-nums">
                {cartCount} {cartCount === 1 ? 'pack' : 'packs'} · {cartTotalWeightKg} kg
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setIsCartOpen(false)}
            aria-label="Close cart drawer"
            className="p-2 rounded-lg text-[#4A5D50] hover:bg-[#F2F5F0] hover:text-[#142419] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Cart Items */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
          {cart.length === 0 ? (
            <div className="py-16 text-center">
              <ShoppingBag
                className="w-10 h-10 text-[#4A5D50]/50 mx-auto mb-3"
                aria-hidden="true"
              />
              <p className="font-display text-lg font-semibold text-[#142419] mb-1">
                Your basket is empty
              </p>
              <p className="text-sm text-[#4A5D50] mb-6">
                Add fresh vegetables from the catalog to schedule {settings.deliveryTimingLabel.toLowerCase()} delivery.
              </p>
              <button
                type="button"
                onClick={() => setIsCartOpen(false)}
                className="px-5 py-2.5 bg-[#1B6E3A] text-white text-sm font-semibold rounded-xl hover:bg-[#14532D] transition-colors cursor-pointer"
              >
                Browse Vegetables
              </button>
            </div>
          ) : (
            <>
              <div className="px-3.5 py-2.5 bg-[#142419] text-white rounded-xl flex items-center justify-between text-xs">
                <span className="font-medium truncate">
                  {settings.deliveryTimingLabel} ·{' '}
                  <span className="font-mono text-[#A7E0B8] tabular-nums">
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

              <ul className="space-y-3">
                {cart.map((item) => (
                  <li
                    key={item.key}
                    className="bg-white border border-[#E2E8DF] rounded-xl p-3.5 flex gap-3.5"
                  >
                    <div className="w-20 h-20 rounded-lg overflow-hidden bg-[#F2F5F0] shrink-0">
                      <ProductImage
                        src={item.imageUrl}
                        alt={item.productName}
                        title={item.productName}
                      />
                    </div>

                    <div className="flex-1 min-w-0 flex flex-col justify-between">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h3 className="text-sm font-semibold text-[#142419] truncate">
                            {item.productName}
                          </h3>
                          <p className="text-xs text-[#4A5D50]">
                            {item.quantityLabel}
                            {item.teluguName ? ` · ${item.teluguName}` : ''}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => removeFromCart(item.key)}
                          aria-label={`Remove ${item.productName}`}
                          className="p-1 text-[#4A5D50] hover:text-[#993D2D] cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>

                      <div className="flex items-center justify-between gap-2 mt-2">
                        <div className="inline-flex items-center border border-[#E2E8DF] rounded-lg bg-[#FAFBF9]">
                          <button
                            type="button"
                            onClick={() => updateCartUnits(item.key, -1)}
                            aria-label="Decrease quantity"
                            className="px-2 py-1 text-[#142419] hover:bg-[#F2F5F0] cursor-pointer"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="px-2.5 text-xs font-mono font-semibold tabular-nums">
                            {item.units}
                          </span>
                          <button
                            type="button"
                            onClick={() => updateCartUnits(item.key, 1)}
                            aria-label="Increase quantity"
                            className="px-2 py-1 text-[#142419] hover:bg-[#F2F5F0] cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <span className="font-mono text-sm font-semibold text-[#142419] tabular-nums">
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
          <div className="bg-white border-t border-[#E2E8DF] px-6 py-5 space-y-4">
            <div className="space-y-2 text-sm">
              <div className="flex justify-between text-[#4A5D50]">
                <span>Total Weight</span>
                <span className="font-mono tabular-nums text-[#142419]">
                  {cartTotalWeightKg} kg
                </span>
              </div>
              <div className="flex justify-between text-[#4A5D50]">
                <span>Subtotal</span>
                <span className="font-mono tabular-nums text-[#142419]">
                  {formatINR(cartSubtotal)}
                </span>
              </div>
              <div className="flex justify-between text-[#4A5D50]">
                <span>
                  Delivery & Handling
                  <span className="block text-[11px] text-[#4A5D50]/80">
                    {formatINR(settings.baseCharge)} up to {settings.baseWeightLimitKg} kg · +{formatINR(settings.extraChargePerKg)}/kg extra
                  </span>
                </span>
                <span className="font-mono tabular-nums text-[#142419]">
                  {formatINR(cartDeliveryCharge)}
                </span>
              </div>
              <div className="pt-2 border-t border-[#E2E8DF] flex justify-between items-baseline font-semibold text-[#142419]">
                <span>Estimated Total</span>
                <span className="font-mono text-lg tabular-nums">
                  {formatINR(cartFinalTotal)}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                setIsCartOpen(false);
                onProceedToCheckout();
              }}
              className="w-full py-3.5 px-5 bg-[#1B6E3A] text-white text-sm font-semibold rounded-lg hover:bg-[#14532D] transition-colors inline-flex items-center justify-center gap-2 cursor-pointer min-h-[44px]"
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
