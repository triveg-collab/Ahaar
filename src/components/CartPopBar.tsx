import { ChevronRight, ShoppingBag } from 'lucide-react';
import { useStore } from '../context/StoreContext.tsx';
import { formatINR } from '../lib/pricing.ts';

export function CartPopBar() {
  const {
    cart,
    cartCount,
    cartSubtotal,
    isCartOpen,
    setIsCartOpen,
    settings,
  } = useStore();

  if (cartCount === 0 || isCartOpen) return null;

  const previewItems = cart.slice(0, 3);

  return (
    <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 w-[calc(100%-2rem)] max-w-md pointer-events-none">
      <button
        type="button"
        onClick={() => setIsCartOpen(true)}
        aria-label={`View cart with ${cartCount} items totaling ${formatINR(cartSubtotal)}`}
        className="pointer-events-auto w-full bg-[#1B6E3A] hover:bg-[#14532D] text-white rounded-xl px-4 py-2.5 shadow-[0_14px_32px_-8px_rgba(20,36,25,0.45)] flex items-center justify-between gap-3 transition-transform duration-200 hover:-translate-y-0.5 cursor-pointer"
      >
        {/* Left: Item Thumbnails Stack + Count & Subtotal */}
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex items-center -space-x-2 shrink-0">
            {previewItems.map((item) => (
              <div
                key={item.key}
                className="w-8 h-8 rounded-lg border-2 border-[#1B6E3A] bg-white overflow-hidden shrink-0"
              >
                <img
                  src={item.imageUrl}
                  alt={item.productName}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
            ))}
          </div>

          <div className="text-left min-w-0">
            <div className="flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap">
              <span className="tabular-nums">
                {cartCount} {cartCount === 1 ? 'Item' : 'Items'}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums text-sm">
                {formatINR(cartSubtotal)}
              </span>
            </div>
            <p className="text-[11px] text-white/85 truncate">
              {settings.deliveryTimingLabel} delivery
            </p>
          </div>
        </div>

        {/* Right: View Cart CTA */}
        <div className="inline-flex items-center gap-1.5 pl-3 border-l border-white/20 text-xs font-semibold whitespace-nowrap shrink-0">
          <ShoppingBag className="w-3.5 h-3.5" aria-hidden="true" />
          <span>View Cart</span>
          <ChevronRight className="w-4 h-4" aria-hidden="true" />
        </div>
      </button>
    </div>
  );
}
