import { CheckCircle2, ChevronDown, ChevronRight, ShoppingBag, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useStore } from '../context/StoreContext.tsx';
import { formatINR } from '../lib/pricing.ts';

export function CartPopBar() {
  const {
    cartCount,
    cartTotalWeightKg,
    cartSubtotal,
    isCartOpen,
    setIsCartOpen,
    lastAddedItem,
    dismissAddedNotice,
  } = useStore();

  const [bumping, setBumping] = useState(false);
  const [mobileMinimized, setMobileMinimized] = useState(false);

  // Whenever user adds a new item, briefly show the compact bar and bump it
  useEffect(() => {
    if (!lastAddedItem) return;
    setMobileMinimized(false);
    setBumping(true);
    const bumpTimer = window.setTimeout(() => setBumping(false), 240);
    // On narrow mobile screens, auto-tuck into the unobtrusive corner button after 4s so products stay unobstructed
    const tuckTimer = window.setTimeout(() => {
      if (window.innerWidth < 768) {
        setMobileMinimized(true);
      }
    }, 4000);
    return () => {
      window.clearTimeout(bumpTimer);
      window.clearTimeout(tuckTimer);
    };
  }, [lastAddedItem]);

  if (cartCount === 0 || isCartOpen) return null;

  return (
    <>
      {/* Subtle Desktop Toast when an item is added */}
      {lastAddedItem && (
        <div
          role="status"
          aria-live="polite"
          className="hidden md:flex animate-toast-pop fixed bottom-20 left-1/2 -translate-x-1/2 z-40 max-w-sm w-[calc(100%-2rem)] bg-white dark:bg-[#16201B] border border-[#E5E7EB] dark:border-[#2C3E33] rounded-xl px-3 py-2 shadow-lg items-center justify-between gap-2.5"
        >
          <div className="flex items-center gap-2 min-w-0">
            <img
              src={lastAddedItem.imageUrl}
              alt={lastAddedItem.productName}
              referrerPolicy="no-referrer"
              className="w-8 h-8 rounded-lg object-cover bg-[#F6F4EE] border border-[#E5E7EB] dark:border-[#2C3E33] shrink-0"
            />
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#111827] dark:text-white flex items-center gap-1 truncate">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#0C831F] dark:text-[#4ADE80] shrink-0" aria-hidden="true" />
                <span className="truncate">Added {lastAddedItem.productName}</span>
              </p>
              <p className="text-[11px] text-[#6B7280] dark:text-[#9CA3AF] tabular-nums truncate">
                {lastAddedItem.quantityLabel} · {formatINR(lastAddedItem.unitPrice)}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={dismissAddedNotice}
            aria-label="Dismiss notification"
            className="p-1 text-[#6B7280] dark:text-[#9CA3AF] hover:text-[#111827] dark:hover:text-white rounded cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* DESKTOP (md+): Sleek centered bottom floating bar */}
      <div className="hidden md:block animate-cart-enter fixed bottom-4 left-1/2 -translate-x-1/2 z-40 w-[calc(100%-2rem)] max-w-md pointer-events-none">
        <button
          type="button"
          onClick={() => setIsCartOpen(true)}
          aria-label={`View cart with ${cartCount} items totaling ${formatINR(cartSubtotal)}`}
          className={`group pointer-events-auto w-full bg-[#0C831F] hover:bg-[#0A6E1A] text-white rounded-xl px-4 py-3 shadow-[0_14px_30px_-10px_rgba(12,131,31,0.55)] flex items-center justify-between gap-3 transition-all duration-150 cursor-pointer ${
            bumping ? 'animate-cart-bump' : ''
          }`}
        >
          <div className="flex items-center gap-3 text-left min-w-0">
            <span className="w-8 h-8 rounded-lg bg-white/18 flex items-center justify-center shrink-0">
              <ShoppingBag className="w-4 h-4 text-white" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <div className="text-sm font-bold leading-tight tabular-nums whitespace-nowrap">
                {cartCount} {cartCount === 1 ? 'item' : 'items'} · {formatINR(cartSubtotal)}
              </div>
              <div className="text-[11px] text-white/85 leading-tight tabular-nums">
                Basket weight: {cartTotalWeightKg} kg
              </div>
            </div>
          </div>

          <span className="inline-flex items-center gap-1 text-sm font-bold whitespace-nowrap shrink-0">
            <span>View Cart</span>
            <ChevronRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
          </span>
        </button>
      </div>

      {/* MOBILE (< md): Unobtrusive corner cart chip when minimized, or slim dismissible bar */}
      <div className="md:hidden fixed bottom-4 right-4 left-4 z-40 pointer-events-none flex justify-end items-end">
        {mobileMinimized ? (
          <button
            type="button"
            onClick={() => setIsCartOpen(true)}
            aria-label={`Open cart with ${cartCount} items, ${formatINR(cartSubtotal)}`}
            className={`pointer-events-auto relative w-14 h-14 rounded-full bg-[#0C831F] active:scale-95 text-white shadow-[0_10px_24px_-6px_rgba(12,131,31,0.6)] flex items-center justify-center transition-transform cursor-pointer ${
              bumping ? 'animate-cart-bump' : ''
            }`}
          >
            <ShoppingBag className="w-5 h-5" aria-hidden="true" />
            <span className="absolute -top-1 -right-1 min-w-[22px] h-[22px] px-1 rounded-full bg-[#111827] text-white text-[11px] font-bold tabular-nums flex items-center justify-center border-2 border-white">
              {cartCount}
            </span>
          </button>
        ) : (
          <div
            className={`pointer-events-auto animate-cart-enter w-full bg-[#0C831F] text-white rounded-xl pl-3 pr-2 py-2 shadow-[0_12px_28px_-8px_rgba(12,131,31,0.55)] flex items-center justify-between gap-2 ${
              bumping ? 'animate-cart-bump' : ''
            }`}
          >
            <button
              type="button"
              onClick={() => setIsCartOpen(true)}
              className="flex-1 flex items-center justify-between gap-2 text-left min-w-0 py-1 cursor-pointer"
            >
              <div className="flex items-center gap-2 min-w-0">
                <ShoppingBag className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span className="text-xs font-bold tabular-nums truncate">
                  {cartCount} {cartCount === 1 ? 'item' : 'items'} · {formatINR(cartSubtotal)}
                </span>
              </div>
              <span className="inline-flex items-center gap-0.5 text-xs font-bold whitespace-nowrap shrink-0">
                <span>View Cart</span>
                <ChevronRight className="w-4 h-4" aria-hidden="true" />
              </span>
            </button>
            <button
              type="button"
              onClick={() => setMobileMinimized(true)}
              aria-label="Minimize cart bar"
              title="Tuck cart bar to corner"
              className="w-8 h-8 rounded-lg bg-white/15 hover:bg-white/25 flex items-center justify-center shrink-0 cursor-pointer"
            >
              <ChevronDown className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>
    </>
  );
}
