import {
  ChevronDown,
  LogOut,
  Menu,
  Sprout,
  User as UserIcon,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useStore } from '../context/StoreContext.tsx';
import { useScrollMetrics } from '../hooks/useScrollReveal.tsx';
import { GoogleMark } from './AuthModal.tsx';

export type AppView = 'store' | 'checkout' | 'confirmation' | 'orders' | 'admin';

interface NavbarProps {
  activeView: AppView;
  onNavigate: (view: AppView, sectionId?: string) => void;
}

export function Navbar({ activeView, onNavigate }: NavbarProps) {
  const {
    user,
    setIsAuthModalOpen,
    isAdmin,
    signOutUser,
  } = useStore();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const accountMenuRef = useRef<HTMLDivElement | null>(null);
  const { progress: scrollProgress, scrollY } = useScrollMetrics();

  const isScrolled = scrollY > 16;
  const showAdminNav = isAdmin;

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (
        accountMenuRef.current &&
        !accountMenuRef.current.contains(e.target as Node)
      ) {
        setAccountMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const handleNav = (view: AppView, sectionId?: string) => {
    setMobileMenuOpen(false);
    setAccountMenuOpen(false);
    onNavigate(view, sectionId);
  };

  const firstName =
    user?.displayName?.trim().split(/\s+/)[0] ||
    user?.email?.split('@')[0] ||
    'Account';

  return (
    <header
      className={`sticky top-0 z-40 border-b transition-all duration-200 ${
        isScrolled
          ? 'bg-[#FAFBF9]/95 backdrop-blur-md border-[#DCE5D9] shadow-[0_8px_28px_-20px_rgba(20,36,25,0.28)]'
          : 'bg-[#FAFBF9] border-[#E2E8DF]'
      }`}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-6">
        {/* Zone 1: Brand Mark + Wordmark */}
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            handleNav('store', 'top');
          }}
          className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 group focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#1B6E3A]"
        >
          <span className="w-8 h-8 rounded-lg bg-[#142419] group-hover:bg-[#1B6E3A] transition-colors flex items-center justify-center shrink-0">
            <Sprout className="w-4 h-4 text-[#A7E0B8]" aria-hidden="true" />
          </span>
          <span className="font-display text-2xl font-bold tracking-tight text-[#142419]">
            AHAAR
          </span>
        </a>

        {/* Zone 2: Clean Single-Line Navigation Links (Admin strictly hidden from regular users) */}
        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-7 text-sm font-medium text-[#4A5D50]"
        >
          <button
            type="button"
            onClick={() => handleNav('store', 'collections')}
            className="relative whitespace-nowrap shrink-0 py-1.5 transition-colors hover:text-[#142419] cursor-pointer"
          >
            Collections
          </button>
          <button
            type="button"
            onClick={() => handleNav('store', 'catalog')}
            className={`relative whitespace-nowrap shrink-0 py-1.5 transition-colors hover:text-[#142419] cursor-pointer ${
              activeView === 'store'
                ? 'text-[#142419] font-semibold after:absolute after:inset-x-0 after:-bottom-0.5 after:h-[2px] after:bg-[#1B6E3A] after:rounded-full'
                : ''
            }`}
          >
            Shop
          </button>
          <button
            type="button"
            onClick={() => handleNav('store', 'delivery')}
            className="relative whitespace-nowrap shrink-0 py-1.5 transition-colors hover:text-[#142419] cursor-pointer"
          >
            Delivery
          </button>
          <button
            type="button"
            onClick={() => handleNav('orders')}
            className={`relative whitespace-nowrap shrink-0 py-1.5 transition-colors hover:text-[#142419] cursor-pointer ${
              activeView === 'orders'
                ? 'text-[#142419] font-semibold after:absolute after:inset-x-0 after:-bottom-0.5 after:h-[2px] after:bg-[#1B6E3A] after:rounded-full'
                : ''
            }`}
          >
            My Orders
          </button>
          <button
            type="button"
            onClick={() => handleNav('store', 'support')}
            className="relative whitespace-nowrap shrink-0 py-1.5 transition-colors hover:text-[#142419] cursor-pointer"
          >
            Support
          </button>
          {showAdminNav && (
            <button
              type="button"
              onClick={() => handleNav('admin')}
              className={`relative whitespace-nowrap shrink-0 py-1.5 transition-colors hover:text-[#142419] cursor-pointer ${
                activeView === 'admin'
                  ? 'text-[#1B6E3A] font-semibold after:absolute after:inset-x-0 after:-bottom-0.5 after:h-[2px] after:bg-[#1B6E3A] after:rounded-full'
                  : 'text-[#1B6E3A] font-semibold'
              }`}
            >
              Admin
            </button>
          )}
        </nav>

        {/* Zone 3: Primary Account Action (Cart now lives in the floating bottom bar) */}
        <div className="flex items-center gap-2.5 shrink-0">
          {user ? (
            <div className="relative" ref={accountMenuRef}>
              <button
                type="button"
                onClick={() => setAccountMenuOpen((prev) => !prev)}
                aria-expanded={accountMenuOpen}
                aria-label="Open account options"
                className="inline-flex items-center gap-2 px-3 py-1.5 bg-white border border-[#E2E8DF] hover:border-[#1B6E3A] text-[#142419] text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[40px]"
              >
                {user.photoURL ? (
                  <img
                    src={user.photoURL}
                    alt={firstName}
                    referrerPolicy="no-referrer"
                    className="w-6 h-6 rounded-full object-cover border border-[#E2E8DF]"
                  />
                ) : (
                  <span className="w-6 h-6 rounded-full bg-[#1B6E3A] text-white text-xs font-semibold flex items-center justify-center">
                    {firstName.charAt(0).toUpperCase()}
                  </span>
                )}
                <span className="hidden sm:inline max-w-[110px] truncate">{firstName}</span>
                <ChevronDown className="w-3.5 h-3.5 text-[#4A5D50]" aria-hidden="true" />
              </button>

              {accountMenuOpen && (
                <div className="absolute right-0 mt-2 w-60 bg-white border border-[#E2E8DF] rounded-xl shadow-lg py-2 z-50">
                  <div className="px-4 py-2.5 border-b border-[#E2E8DF]">
                    <p className="text-xs font-semibold text-[#142419] truncate">
                      {user.displayName || 'AHAAR Member'}
                    </p>
                    <p className="text-[11px] text-[#4A5D50] truncate">{user.email}</p>
                  </div>

                  <div className="py-1">
                    <button
                      type="button"
                      onClick={() => handleNav('orders')}
                      className="w-full text-left px-4 py-2 text-xs font-medium text-[#142419] hover:bg-[#F2F5F0] cursor-pointer"
                    >
                      My Orders
                    </button>
                    {showAdminNav && (
                      <button
                        type="button"
                        onClick={() => handleNav('admin')}
                        className="w-full text-left px-4 py-2 text-xs font-semibold text-[#1B6E3A] hover:bg-[#F2F5F0] cursor-pointer"
                      >
                        Open Admin Panel
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setAccountMenuOpen(false);
                        setIsAuthModalOpen(true);
                      }}
                      className="w-full text-left px-4 py-2 text-xs font-medium text-[#4A5D50] hover:bg-[#F2F5F0] cursor-pointer"
                    >
                      Account Details
                    </button>
                  </div>

                  <div className="pt-1 border-t border-[#E2E8DF]">
                    <button
                      type="button"
                      onClick={async () => {
                        setAccountMenuOpen(false);
                        await signOutUser();
                      }}
                      className="w-full text-left px-4 py-2 text-xs font-semibold text-[#993D2D] hover:bg-[#FDF4F2] inline-flex items-center gap-2 cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Sign Out</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setIsAuthModalOpen(true)}
              className="inline-flex items-center gap-2 px-3.5 py-2 bg-white border border-[#E2E8DF] hover:border-[#1B6E3A] text-[#142419] text-sm font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[40px]"
            >
              <GoogleMark />
              <span>Login</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className="md:hidden inline-flex items-center justify-center w-10 h-10 rounded-lg border border-[#E2E8DF] text-[#142419] hover:bg-[#F2F5F0] cursor-pointer"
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
            onClick={() => handleNav('store', 'collections')}
            className="text-left px-3 py-2.5 text-sm font-medium text-[#142419] rounded-lg hover:bg-[#F2F5F0]"
          >
            Vegetable Slots
          </button>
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
              className="text-left px-3 py-2.5 text-sm font-semibold text-[#1B6E3A] rounded-lg hover:bg-[#F2F5F0]"
            >
              Admin Dashboard
            </button>
          )}
          <div className="mt-1 pt-2 border-t border-[#E2E8DF]">
            {user ? (
              <div className="flex items-center justify-between gap-2 px-3 py-2">
                <div className="flex items-center gap-2 min-w-0">
                  <UserIcon className="w-4 h-4 text-[#1B6E3A] shrink-0" />
                  <span className="text-xs text-[#4A5D50] truncate">
                    {user.displayName || user.email}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    setMobileMenuOpen(false);
                    await signOutUser();
                  }}
                  className="text-xs font-semibold text-[#993D2D] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Sign Out
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setIsAuthModalOpen(true);
                }}
                className="w-full text-left px-3 py-2.5 text-sm font-semibold text-[#1B6E3A] rounded-lg hover:bg-[#F2F5F0] inline-flex items-center gap-2"
              >
                <GoogleMark />
                <span>Sign in with Google</span>
              </button>
            )}
          </div>
        </div>
      )}
      <div
        aria-hidden="true"
        style={{ transform: `scaleX(${scrollProgress})` }}
        className="h-[2px] w-full bg-[#1B6E3A] origin-left pointer-events-none transition-transform duration-75"
      />
    </header>
  );
}
