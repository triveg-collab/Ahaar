import { CheckCircle2, ChevronRight, ShoppingBag, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useStore } from '../context/StoreContext.tsx';
import { formatINR } from '../lib/pricing.ts';

export function CartPopBar() {
  const {
    cartCount,
    cartTotalWeightKg,
    cartSubtotal,
    preferredDeliverySlot,
    isCartOpen,
    setIsCartOpen,
    lastAddedItem,
    dismissAddedNotice,
  } = useStore();

  const [bumping, setBumping] = useState(false);

  useEffect(() => {
    if (!lastAddedItem) return;
    setBumping(true);
    const bumpTimer = window.setTimeout(() => setBumping(false), 240);
    return () => window.clearTimeout(bumpTimer);
  }, [lastAddedItem]);

  if (cartCount === 0 || isCartOpen) return null;

  return (
    <>
      {lastAddedItem && (
        <div
          role="status"
          aria-live="polite"
          className="animate-toast-pop fixed bottom-[82px] md:bottom-20 left-1/2 -translate-x-1/2 z-40 max-w-sm w-[calc(100%-1.5rem)] bg-[#134A28] dark:bg-[#193022] text-white border border-[#6EC990]/35 rounded-2xl pl-2.5 pr-2 py-2 shadow-xl flex items-center justify-between gap-2.5"
        >
          <button
            type="button"
            onClick={() => setIsCartOpen(true)}
            className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
          >
            <img
              src={lastAddedItem.imageUrl}
              alt={lastAddedItem.productName}
              referrerPolicy="no-referrer"
              className="w-9 h-9 rounded-xl object-cover bg-[#E8F1EA] shrink-0"
            />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold flex items-center gap-1 truncate">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#6EC990] shrink-0" aria-hidden="true" />
                <span className="truncate">Added {lastAddedItem.productName}</span>
              </p>
              <p className="text-[11px] font-mono text-[#D5E6DA] tabular-nums truncate">
                {lastAddedItem.quantityLabel} · {formatINR(lastAddedItem.unitPrice)} · Tap to open bag
              </p>
            </div>
          </button>
          <button
            type="button"
            onClick={dismissAddedNotice}
            aria-label="Dismiss notification"
            className="w-8 h-8 flex items-center justify-center text-[#D5E6DA] hover:text-white rounded-full cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Desktop Floating Forest-Green Bag Pill */}
      <div className="hidden md:block animate-cart-enter fixed bottom-5 left-1/2 -translate-x-1/2 z-40 w-[calc(100%-2rem)] max-w-md pointer-events-none">
        <button
          type="button"
          onClick={() => setIsCartOpen(true)}
          aria-label={`View bag with ${cartCount} items totaling ${formatINR(cartSubtotal)}`}
          className={`btn-ahaar-glow group pointer-events-auto w-full text-white rounded-xl pl-3.5 pr-5 py-2.5 border border-[#6BD496]/30 shadow-lg flex items-center justify-between gap-3 cursor-pointer ${
            bumping ? 'animate-cart-bump' : ''
          }`}
        >
          <div className="flex items-center gap-3 text-left min-w-0">
            <span className="w-9 h-9 rounded-full bg-white/12 flex items-center justify-center shrink-0">
              <ShoppingBag className="w-4 h-4 text-[#8CE0AA]" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <div className="text-sm font-semibold leading-tight font-mono tabular-nums whitespace-nowrap">
                {cartCount} {cartCount === 1 ? 'item' : 'items'} · {formatINR(cartSubtotal)}
              </div>
              <div className="text-[11px] text-[#D5E6DA] leading-tight tabular-nums truncate">
                {cartTotalWeightKg} kg · {preferredDeliverySlot}
              </div>
            </div>
          </div>

          <span className="inline-flex items-center gap-1 text-xs font-semibold tracking-wide whitespace-nowrap shrink-0">
            <span>Open Bag</span>
            <ChevronRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
          </span>
        </button>
      </div>
    </>
  );
}
