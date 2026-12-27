import { CheckCircle2, ChevronDown, ChevronRight, ShoppingBag, X } from 'lucide-react';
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
  const [mobileMinimized, setMobileMinimized] = useState(false);

  useEffect(() => {
    if (!lastAddedItem) return;
    setMobileMinimized(false);
    setBumping(true);
    const bumpTimer = window.setTimeout(() => setBumping(false), 240);
    const tuckTimer = window.setTimeout(() => {
      if (window.innerWidth < 768) setMobileMinimized(true);
    }, 4000);
    return () => {
      window.clearTimeout(bumpTimer);
      window.clearTimeout(tuckTimer);
    };
  }, [lastAddedItem]);

  if (cartCount === 0 || isCartOpen) return null;

  return (
    <>
      {lastAddedItem && (
        <div
          role="status"
          aria-live="polite"
          className="hidden md:flex animate-toast-pop fixed bottom-20 left-1/2 -translate-x-1/2 z-40 max-w-sm w-[calc(100%-2rem)] bg-[#FFFEFA] dark:bg-[#171E18] border border-[#DDD5C4] dark:border-[#2B362C] rounded-full pl-2 pr-3 py-1.5 shadow-lg items-center justify-between gap-2.5"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src={lastAddedItem.imageUrl}
              alt={lastAddedItem.productName}
              referrerPolicy="no-referrer"
              className="w-8 h-8 rounded-full object-cover bg-[#ECE6D8] shrink-0"
            />
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#1C241E] dark:text-[#F3EFE6] flex items-center gap-1 truncate">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#1E4631] dark:text-[#E8C97E] shrink-0" aria-hidden="true" />
                <span className="truncate">Added {lastAddedItem.productName}</span>
              </p>
              <p className="text-[11px] font-mono text-[#5D655B] dark:text-[#9BA49A] tabular-nums truncate">
                {lastAddedItem.quantityLabel} · {formatINR(lastAddedItem.unitPrice)}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={dismissAddedNotice}
            aria-label="Dismiss notification"
            className="p-1 text-[#5D655B] dark:text-[#9BA49A] hover:text-[#1C241E] dark:hover:text-[#F3EFE6] rounded-full cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Desktop Floating Pill Bar */}
      <div className="hidden md:block animate-cart-enter fixed bottom-5 left-1/2 -translate-x-1/2 z-40 w-[calc(100%-2rem)] max-w-md pointer-events-none">
        <button
          type="button"
          onClick={() => setIsCartOpen(true)}
          aria-label={`View basket with ${cartCount} items totaling ${formatINR(cartSubtotal)}`}
          className={`group pointer-events-auto w-full bg-[#1E4631] hover:bg-[#153323] dark:bg-[#2B5C3F] dark:hover:bg-[#214931] text-[#F6F2E9] rounded-full pl-3.5 pr-5 py-2.5 shadow-[0_14px_30px_-10px_rgba(15,20,16,0.55)] border border-white/10 flex items-center justify-between gap-3 transition-colors cursor-pointer ${
            bumping ? 'animate-cart-bump' : ''
          }`}
        >
          <div className="flex items-center gap-3 text-left min-w-0">
            <span className="w-9 h-9 rounded-full bg-white/12 flex items-center justify-center shrink-0">
              <ShoppingBag className="w-4 h-4 text-[#E8C97E]" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <div className="text-sm font-semibold leading-tight font-mono tabular-nums whitespace-nowrap">
                {cartCount} {cartCount === 1 ? 'item' : 'items'} · {formatINR(cartSubtotal)}
              </div>
              <div className="text-[11px] text-[#DCE6DA] leading-tight tabular-nums truncate">
                {cartTotalWeightKg} kg · {preferredDeliverySlot}
              </div>
            </div>
          </div>

          <span className="inline-flex items-center gap-1 text-xs font-semibold tracking-wide whitespace-nowrap shrink-0">
            <span>View Basket</span>
            <ChevronRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
          </span>
        </button>
      </div>

      {/* Mobile Bottom Cart Bar / Corner Chip */}
      <div className="md:hidden fixed bottom-4 right-4 left-4 z-40 pointer-events-none flex justify-end items-end">
        {mobileMinimized ? (
          <button
            type="button"
            onClick={() => setIsCartOpen(true)}
            aria-label={`Open basket with ${cartCount} items, ${formatINR(cartSubtotal)}`}
            className={`pointer-events-auto relative w-14 h-14 rounded-full bg-[#1E4631] dark:bg-[#2B5C3F] text-[#F6F2E9] shadow-[0_10px_24px_-6px_rgba(15,20,16,0.6)] flex items-center justify-center cursor-pointer ${
              bumping ? 'animate-cart-bump' : ''
            }`}
          >
            <ShoppingBag className="w-5 h-5" aria-hidden="true" />
            <span className="absolute -top-1 -right-1 min-w-[22px] h-[22px] px-1 rounded-full bg-[#E8C97E] text-[#1C241E] text-[11px] font-bold font-mono tabular-nums flex items-center justify-center border-2 border-[#F6F2E9] dark:border-[#0F1410]">
              {cartCount}
            </span>
          </button>
        ) : (
          <div
            className={`pointer-events-auto animate-cart-enter w-full bg-[#1E4631] dark:bg-[#2B5C3F] text-[#F6F2E9] rounded-full pl-4 pr-2 py-2 shadow-[0_12px_28px_-8px_rgba(15,20,16,0.55)] flex items-center justify-between gap-2 ${
              bumping ? 'animate-cart-bump' : ''
            }`}
          >
            <button
              type="button"
              onClick={() => setIsCartOpen(true)}
              className="flex-1 flex items-center justify-between gap-2 text-left min-w-0 py-1 cursor-pointer"
            >
              <div className="flex items-center gap-2 min-w-0">
                <ShoppingBag className="w-4 h-4 text-[#E8C97E] shrink-0" aria-hidden="true" />
                <span className="text-xs font-mono font-semibold tabular-nums truncate">
                  {cartCount} · {formatINR(cartSubtotal)}
                </span>
              </div>
              <span className="inline-flex items-center gap-0.5 text-xs font-semibold whitespace-nowrap shrink-0">
                <span>Basket</span>
                <ChevronRight className="w-4 h-4" aria-hidden="true" />
              </span>
            </button>
            <button
              type="button"
              onClick={() => setMobileMinimized(true)}
              aria-label="Minimize cart bar"
              className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center shrink-0 cursor-pointer"
            >
              <ChevronDown className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>
    </>
  );
}
