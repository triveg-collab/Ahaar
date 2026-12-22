import { CheckCircle2, ChevronRight, ShoppingBag, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useStore } from '../context/StoreContext.tsx';
import { formatINR } from '../lib/pricing.ts';

export function CartPopBar() {
  const {
    cart,
    cartCount,
    cartTotalWeightKg,
    cartSubtotal,
    isCartOpen,
    setIsCartOpen,
    lastAddedItem,
    dismissAddedNotice,
    settings,
  } = useStore();

  const [bumping, setBumping] = useState(false);

  useEffect(() => {
    if (!lastAddedItem) return;
    setBumping(true);
    const t = window.setTimeout(() => setBumping(false), 300);
    return () => window.clearTimeout(t);
  }, [lastAddedItem]);

  if (cartCount === 0 || isCartOpen) return null;

  const previewItems = cart.slice(0, 3);
  const extraCount = Math.max(0, cart.length - 3);

  return (
    <div className="animate-cart-enter fixed bottom-4 left-1/2 z-40 w-[calc(100%-1.5rem)] max-w-lg pointer-events-none space-y-2.5">
      {/* Realistic Live Add-to-Cart Confirmation Pop-Up */}
      {lastAddedItem && (
        <div
          role="status"
          aria-live="polite"
          className="animate-toast-pop pointer-events-auto mx-auto max-w-md bg-white/95 backdrop-blur-md border border-[#DCE5D9] rounded-xl px-3.5 py-2.5 shadow-[0_16px_36px_-14px_rgba(14,27,18,0.32)] flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-lg overflow-hidden bg-[#F2F5F0] border border-[#E2E8DF] shrink-0">
              <img
                src={lastAddedItem.imageUrl}
                alt={lastAddedItem.productName}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#142419] flex items-center gap-1.5 truncate">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#1B6E3A] shrink-0" aria-hidden="true" />
                <span className="truncate">Added {lastAddedItem.productName}</span>
              </p>
              <p className="text-[11px] text-[#4A5D50] font-mono tabular-nums truncate">
                {lastAddedItem.quantityLabel} · {formatINR(lastAddedItem.unitPrice)}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={dismissAddedNotice}
            aria-label="Dismiss added item notification"
            className="p-1 text-[#4A5D50] hover:text-[#142419] rounded-md cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Blinkit-Style Floating Bottom Cart Pop Bar */}
      <button
        type="button"
        onClick={() => setIsCartOpen(true)}
        aria-label={`View cart with ${cartCount} items totaling ${formatINR(cartSubtotal)}`}
        className={`group pointer-events-auto w-full bg-[#101F16]/96 hover:bg-[#162C1E] backdrop-blur-md text-white border border-white/16 rounded-2xl px-4 py-3 shadow-[0_22px_48px_-14px_rgba(8,18,12,0.68)] flex items-center justify-between gap-3 transition-all duration-200 hover:-translate-y-0.5 cursor-pointer ${
          bumping ? 'animate-cart-bump' : ''
        }`}
      >
        {/* Left: Overlapping Product Thumbnails + Live Weight & Subtotal */}
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex items-center -space-x-2.5 shrink-0">
            {previewItems.map((item) => (
              <div
                key={item.key}
                className="w-9 h-9 rounded-lg border-2 border-[#101F16] bg-white overflow-hidden shrink-0 shadow-sm"
              >
                <img
                  src={item.imageUrl}
                  alt={item.productName}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
            ))}
            {extraCount > 0 && (
              <div className="w-9 h-9 rounded-lg border-2 border-[#101F16] bg-[#1B6E3A] text-white text-[11px] font-mono font-bold flex items-center justify-center shrink-0">
                +{extraCount}
              </div>
            )}
          </div>

          <div className="text-left min-w-0">
            <div className="flex items-center gap-1.5 text-xs sm:text-sm font-semibold whitespace-nowrap">
              <span className="tabular-nums">
                {cartCount} {cartCount === 1 ? 'Item' : 'Items'}
              </span>
              <span aria-hidden="true" className="text-white/40">·</span>
              <span className="font-mono tabular-nums text-[#A7E0B8]">
                {formatINR(cartSubtotal)}
              </span>
              <span aria-hidden="true" className="hidden sm:inline text-white/40">·</span>
              <span className="hidden sm:inline font-mono text-[11px] font-normal text-white/75 tabular-nums">
                {cartTotalWeightKg} kg
              </span>
            </div>
            <p className="text-[11px] text-white/75 truncate">
              {settings.deliveryTimingLabel} · {settings.deliveryWindow}
            </p>
          </div>
        </div>

        {/* Right: Crisp Action Button */}
        <div className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#1B6E3A] group-hover:bg-[#228648] transition-colors border border-white/15 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0">
          <ShoppingBag className="w-3.5 h-3.5" aria-hidden="true" />
          <span>View Basket</span>
          <ChevronRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
        </div>
      </button>
    </div>
  );
}
