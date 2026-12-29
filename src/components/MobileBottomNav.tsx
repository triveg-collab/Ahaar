import { CookingPot, Leaf, ReceiptText, ShoppingBag, SunMedium } from 'lucide-react';
import { useStore } from '../context/StoreContext.tsx';
import type { AppView } from './Navbar.tsx';

interface MobileBottomNavProps {
  activeView: AppView;
  onNavigate: (view: AppView, sectionId?: string) => void;
}

/**
 * Floating rounded green bottom dock for mobile thumb navigation.
 * Each button opens its own clean, dedicated page inside the website.
 */
export function MobileBottomNav({ activeView, onNavigate }: MobileBottomNavProps) {
  const { cartCount, setIsCartOpen } = useStore();

  const itemClass = (active: boolean) =>
    `relative flex flex-col items-center justify-center gap-0.5 min-h-[50px] px-1 rounded-xl text-[10.5px] font-medium transition-all cursor-pointer ${
      active
        ? 'text-[#6EC990] font-semibold bg-white/10'
        : 'text-[#CFE0D4] hover:text-white active:scale-95'
    }`;

  return (
    <div className="md:hidden fixed bottom-0 left-0 right-0 z-40 px-3 pb-[calc(8px+env(safe-area-inset-bottom))] pointer-events-none">
      <nav
        aria-label="Mobile quick navigation"
        className="pointer-events-auto max-w-md mx-auto bg-[#133822]/96 dark:bg-[#132118]/96 backdrop-blur-md border border-[#2C5C3D]/70 dark:border-[#294433] rounded-2xl shadow-[0_14px_34px_-10px_rgba(6,20,11,0.65)] p-1"
      >
        <div className="grid grid-cols-5 items-center">
          <button
            type="button"
            onClick={() => onNavigate('store')}
            className={itemClass(activeView === 'store')}
          >
            <SunMedium className="w-[19px] h-[19px]" strokeWidth={activeView === 'store' ? 2.2 : 1.8} aria-hidden="true" />
            <span className="whitespace-nowrap">Today</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('fresh')}
            className={itemClass(activeView === 'fresh')}
          >
            <Leaf className="w-[19px] h-[19px]" strokeWidth={activeView === 'fresh' ? 2.2 : 1.8} aria-hidden="true" />
            <span className="whitespace-nowrap">Fresh</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('combos')}
            className={itemClass(activeView === 'combos')}
          >
            <CookingPot className="w-[19px] h-[19px]" strokeWidth={activeView === 'combos' ? 2.2 : 1.8} aria-hidden="true" />
            <span className="whitespace-nowrap">Combos</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('orders')}
            className={itemClass(activeView === 'orders')}
          >
            <ReceiptText className="w-[19px] h-[19px]" strokeWidth={activeView === 'orders' ? 2.2 : 1.8} aria-hidden="true" />
            <span className="whitespace-nowrap">Orders</span>
          </button>

          <button
            type="button"
            onClick={() => setIsCartOpen(true)}
            aria-label={`Open bag with ${cartCount} items`}
            className={itemClass(false)}
          >
            <span className="relative inline-flex items-center justify-center">
              <ShoppingBag className="w-[19px] h-[19px]" strokeWidth={1.8} aria-hidden="true" />
              {cartCount > 0 && (
                <span className="absolute -top-1.5 -right-2.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#6EC990] text-[#0D2616] text-[10px] font-bold font-mono tabular-nums flex items-center justify-center leading-none">
                  {cartCount > 99 ? '99+' : cartCount}
                </span>
              )}
            </span>
            <span className="whitespace-nowrap">Bag</span>
          </button>
        </div>
      </nav>
    </div>
  );
}
