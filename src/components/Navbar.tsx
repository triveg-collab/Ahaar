import { ShoppingBag, Menu, X } from 'lucide-react';
import { useState } from 'react';
import { useStore } from '../context/StoreContext.tsx';

export type AppView = 'store' | 'checkout' | 'confirmation' | 'orders' | 'admin';

interface NavbarProps {
  activeView: AppView;
  onNavigate: (view: AppView, sectionId?: string) => void;
}

export function Navbar({ activeView, onNavigate }: NavbarProps) {
  const { cartCount, setIsCartOpen, isAdmin } = useStore();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const showAdminNav = isAdmin;

  const handleNav = (view: AppView, sectionId?: string) => {
    setMobileMenuOpen(false);
    onNavigate(view, sectionId);
  };

  return (
    <header className="sticky top-0 z-40 bg-[#FAFBF9]/95 backdrop-blur-sm border-b border-[#E2E8DF]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Brand Wordmark */}
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            handleNav('store', 'top');
          }}
          className="font-display text-2xl font-bold tracking-tight text-[#142419] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#1B6E3A]"
        >
          AHAAR
        </a>

        {/* Zone 2: Clean Single-Line Navigation Links (Admin completely hidden from regular users) */}
        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-7 text-sm font-medium text-[#4A5D50]"
        >
          <button
            type="button"
            onClick={() => handleNav('store', 'catalog')}
            className={`whitespace-nowrap shrink-0 py-1 transition-colors hover:text-[#142419] hover:underline underline-offset-4 cursor-pointer ${
              activeView === 'store' ? 'text-[#142419]' : ''
            }`}
          >
            Shop
          </button>
          <button
            type="button"
            onClick={() => handleNav('store', 'delivery')}
            className="whitespace-nowrap shrink-0 py-1 transition-colors hover:text-[#142419] hover:underline underline-offset-4 cursor-pointer"
          >
            Delivery
          </button>
          <button
            type="button"
            onClick={() => handleNav('orders')}
            className={`whitespace-nowrap shrink-0 py-1 transition-colors hover:text-[#142419] hover:underline underline-offset-4 cursor-pointer ${
              activeView === 'orders' ? 'text-[#142419] underline' : ''
            }`}
          >
            My Orders
          </button>
          <button
            type="button"
            onClick={() => handleNav('store', 'support')}
            className="whitespace-nowrap shrink-0 py-1 transition-colors hover:text-[#142419] hover:underline underline-offset-4 cursor-pointer"
          >
            Support
          </button>
          {showAdminNav && (
            <button
              type="button"
              onClick={() => handleNav('admin')}
              className={`whitespace-nowrap shrink-0 py-1 transition-colors hover:text-[#142419] hover:underline underline-offset-4 cursor-pointer ${
                activeView === 'admin' ? 'text-[#142419] underline' : ''
              }`}
            >
              Admin
            </button>
          )}
        </nav>

        {/* Zone 3: Single Primary Action */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => setIsCartOpen(true)}
            aria-label={`Open shopping cart with ${cartCount} items`}
            className="inline-flex items-center gap-2 px-4 py-2 bg-[#1B6E3A] text-white text-sm font-semibold rounded-lg hover:bg-[#14532D] transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[40px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1B6E3A]"
          >
            <ShoppingBag className="w-4 h-4" aria-hidden="true" />
            <span className="tabular-nums">Cart ({cartCount})</span>
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className="md:hidden inline-flex items-center justify-center w-11 h-11 rounded-lg border border-[#E2E8DF] text-[#142419] hover:bg-[#F2F5F0] cursor-pointer"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Menu Drawer */}
      {mobileMenuOpen && (
        <div className="md:hidden bg-[#FAFBF9] border-t border-[#E2E8DF] px-4 py-3 flex flex-col gap-1">
          <button
            type="button"
            onClick={() => handleNav('store', 'catalog')}
            className="text-left px-3 py-2.5 text-sm font-medium text-[#142419] rounded-lg hover:bg-[#F2F5F0]"
          >
            Shop Vegetables
          </button>
          <button
            type="button"
            onClick={() => handleNav('store', 'delivery')}
            className="text-left px-3 py-2.5 text-sm font-medium text-[#142419] rounded-lg hover:bg-[#F2F5F0]"
          >
            Delivery Areas
          </button>
          <button
            type="button"
            onClick={() => handleNav('orders')}
            className="text-left px-3 py-2.5 text-sm font-medium text-[#142419] rounded-lg hover:bg-[#F2F5F0]"
          >
            My Orders
          </button>
          <button
            type="button"
            onClick={() => handleNav('store', 'support')}
            className="text-left px-3 py-2.5 text-sm font-medium text-[#142419] rounded-lg hover:bg-[#F2F5F0]"
          >
            Customer Support
          </button>
          {showAdminNav && (
            <button
              type="button"
              onClick={() => handleNav('admin')}
              className="text-left px-3 py-2.5 text-sm font-medium text-[#142419] rounded-lg hover:bg-[#F2F5F0]"
            >
              Admin Dashboard
            </button>
          )}
        </div>
      )}
    </header>
  );
}
