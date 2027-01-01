import {
  ChevronDown,
  Leaf,
  LogOut,
  Menu,
  Moon,
  Sun,
  User as UserIcon,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useStore } from '../context/StoreContext.tsx';
import { useTheme } from '../context/ThemeContext.tsx';
import { useScrollMetrics } from '../hooks/useScrollReveal.tsx';
import { AhaarMark } from './AhaarMark.tsx';
import { GoogleMark } from './AuthModal.tsx';

export type AppView =
  | 'store'
  | 'fresh'
  | 'combos'
  | 'recipes'
  | 'checkout'
  | 'confirmation'
  | 'orders'
  | 'addresses'
  | 'basket'
  | 'account'
  | 'delivery'
  | 'admin'
  | 'unauthorized';

interface NavbarProps {
  activeView: AppView;
  onNavigate: (view: AppView, sectionId?: string) => void;
}

export function Navbar({ activeView, onNavigate }: NavbarProps) {
  const { user, setIsAuthModalOpen, isAdmin, isDeliveryPartner, signOutUser } = useStore();
  const { theme, isDark, isCalm, setTheme, toggleTheme } = useTheme();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const accountMenuRef = useRef<HTMLDivElement | null>(null);
  const { progress: scrollProgress, scrollY } = useScrollMetrics();

  const isScrolled = scrollY > 12;
  const showAdminNav = isAdmin;

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (accountMenuRef.current && !accountMenuRef.current.contains(e.target as Node)) {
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

  const navItemClass = (isActive: boolean) =>
    `relative whitespace-nowrap shrink-0 py-1 text-[13.5px] transition-colors cursor-pointer ${
      isActive
        ? 'text-[#134A28] dark:text-[#6BD496] font-semibold after:absolute after:inset-x-0 after:-bottom-1 after:h-[2px] after:rounded-full after:bg-[#134A28] dark:after:bg-[#6BD496]'
        : 'text-[#4B6152] dark:text-[#99BBA6] hover:text-[#132218] dark:hover:text-[#ECF5EF] font-medium'
    }`;

  return (
    <header
      className={`sticky top-0 z-40 border-b transition-colors duration-200 ${
        isScrolled
          ? 'bg-white dark:bg-[#0D140F] border-[#DAE4DC] dark:border-[#24382A]'
          : 'bg-[#F6F8F5] dark:bg-[#0D140F] border-[#DAE4DC]/80 dark:border-[#24382A]'
      }`}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-14 sm:h-16 flex items-center justify-between gap-4 lg:gap-8">
        {/* Official AHAAR Logo Emblem + Wordmark */}
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            handleNav('store', 'top');
          }}
          className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 group focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#134A28] dark:focus-visible:outline-[#6BD496]"
        >
          <AhaarMark className="w-9 h-9" />
          <span className="font-display text-[22px] sm:text-2xl font-semibold tracking-[0.02em] text-[#134A28] dark:text-[#ECF5EF]">
            AHAAR
          </span>
        </a>

        {/* Primary Desktop Navigation */}
        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-6 lg:gap-7"
        >
          <button type="button" onClick={() => handleNav('store')} className={navItemClass(activeView === 'store')}>
            Today
          </button>
          <button type="button" onClick={() => handleNav('fresh')} className={navItemClass(activeView === 'fresh')}>
            Fresh
          </button>
          <button type="button" onClick={() => handleNav('combos')} className={navItemClass(activeView === 'combos')}>
            Combos
          </button>
          <button type="button" onClick={() => handleNav('basket')} className={navItemClass(activeView === 'basket')}>
            My List
          </button>
          <button type="button" onClick={() => handleNav('recipes')} className={navItemClass(activeView === 'recipes')}>
            Recipes
          </button>
          <button type="button" onClick={() => handleNav('orders')} className={navItemClass(activeView === 'orders')}>
            Orders
          </button>
          {isDeliveryPartner && (
            <button type="button" onClick={() => handleNav('delivery')} className={navItemClass(activeView === 'delivery')}>
              Delivery
            </button>
          )}
          {showAdminNav && (
            <button type="button" onClick={() => handleNav('admin')} className={navItemClass(activeView === 'admin')}>
              Admin
            </button>
          )}
        </nav>

        {/* Right Controls */}
        <div className="flex items-center gap-2 shrink-0">
          {/* Theme Switcher: Dark Green -> Dark -> Light */}
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={
              theme === 'calm'
                ? 'Switch to Dark mode'
                : theme === 'dark'
                  ? 'Switch to Light mode'
                  : 'Switch to Dark Green mode'
            }
            title={
              theme === 'calm'
                ? 'Theme: Dark Green (tap for Dark)'
                : theme === 'dark'
                  ? 'Theme: Dark (tap for Light)'
                  : 'Theme: Light (tap for Dark Green)'
            }
            className="inline-flex items-center justify-center w-9 h-9 rounded-full border border-[#DAE4DC] dark:border-[#24382A] text-[#134A28] dark:text-[#6BD496] hover:border-[#134A28] dark:hover:border-[#6BD496] bg-white dark:bg-[#141E17] transition-colors cursor-pointer shrink-0"
          >
            {isDark ? (
              <Moon className="w-4 h-4" />
            ) : isCalm ? (
              <Leaf className="w-4 h-4" />
            ) : (
              <Sun className="w-4 h-4" />
            )}
          </button>

          {/* Account */}
          {user ? (
            <div className="relative" ref={accountMenuRef}>
              <button
                type="button"
                onClick={() => setAccountMenuOpen((prev) => !prev)}
                aria-expanded={accountMenuOpen}
                aria-label="Open account options"
                className="inline-flex items-center gap-1.5 pl-1 pr-2.5 h-9 bg-white dark:bg-[#141E17] border border-[#DAE4DC] dark:border-[#24382A] hover:border-[#134A28] dark:hover:border-[#6BD496] text-[#132218] dark:text-[#ECF5EF] text-xs font-semibold rounded-full transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {user.photoURL ? (
                  <img
                    src={user.photoURL}
                    alt={firstName}
                    referrerPolicy="no-referrer"
                    className="w-6 h-6 rounded-full object-cover"
                  />
                ) : (
                  <span className="w-6 h-6 rounded-full bg-[#134A28] dark:bg-[#1D6F41] text-white text-[11px] font-semibold flex items-center justify-center">
                    {firstName.charAt(0).toUpperCase()}
                  </span>
                )}
                <span className="hidden sm:inline max-w-[96px] truncate">{firstName}</span>
                <ChevronDown className="w-3.5 h-3.5 text-[#4B6152] dark:text-[#99BBA6]" aria-hidden="true" />
              </button>

              {accountMenuOpen && (
                <div className="animate-toast-pop absolute right-0 mt-2.5 w-60 bg-white dark:bg-[#141E17] border border-[#DAE4DC] dark:border-[#24382A] rounded-xl shadow-xl py-2 z-50">
                  <div className="px-4 py-2.5 border-b border-[#E8EFE9] dark:border-[#24382A]">
                    <p className="text-xs font-semibold text-[#132218] dark:text-[#ECF5EF] truncate">
                      {user.displayName || 'AHAAR Member'}
                    </p>
                    <p className="text-[11px] text-[#4B6152] dark:text-[#99BBA6] truncate">{user.email}</p>
                  </div>

                  <div className="py-1">
                    <button type="button" onClick={() => handleNav('account')} className="w-full text-left px-4 py-2.5 text-xs font-semibold text-[#132218] dark:text-[#ECF5EF] hover:bg-[#F3F7F4] dark:hover:bg-[#1A291F] cursor-pointer">
                      My Account Dashboard
                    </button>
                    <button type="button" onClick={() => handleNav('orders')} className="w-full text-left px-4 py-2.5 text-xs font-medium text-[#132218] dark:text-[#ECF5EF] hover:bg-[#F3F7F4] dark:hover:bg-[#1A291F] cursor-pointer">
                      My Orders
                    </button>
                    <button type="button" onClick={() => handleNav('addresses')} className="w-full text-left px-4 py-2.5 text-xs font-medium text-[#132218] dark:text-[#ECF5EF] hover:bg-[#F3F7F4] dark:hover:bg-[#1A291F] cursor-pointer">
                      Saved Addresses
                    </button>
                    <button type="button" onClick={() => handleNav('basket')} className="w-full text-left px-4 py-2.5 text-xs font-medium text-[#132218] dark:text-[#ECF5EF] hover:bg-[#F3F7F4] dark:hover:bg-[#1A291F] cursor-pointer">
                      My Kitchen List
                    </button>
                    {isDeliveryPartner && (
                      <button type="button" onClick={() => handleNav('delivery')} className="w-full text-left px-4 py-2.5 text-xs font-semibold text-[#134A28] dark:text-[#6BD496] hover:bg-[#F3F7F4] dark:hover:bg-[#1A291F] cursor-pointer">
                        Delivery Portal
                      </button>
                    )}
                    {showAdminNav && (
                      <button type="button" onClick={() => handleNav('admin')} className="w-full text-left px-4 py-2.5 text-xs font-semibold text-[#134A28] dark:text-[#6BD496] hover:bg-[#F3F7F4] dark:hover:bg-[#1A291F] cursor-pointer">
                        Admin Console
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setAccountMenuOpen(false);
                        setIsAuthModalOpen(true);
                      }}
                      className="w-full text-left px-4 py-2.5 text-xs font-medium text-[#4B6152] dark:text-[#99BBA6] hover:bg-[#F3F7F4] dark:hover:bg-[#1A291F] cursor-pointer"
                    >
                      Account Details
                    </button>
                  </div>

                  <div className="pt-1 border-t border-[#E8EFE9] dark:border-[#24382A]">
                    <button
                      type="button"
                      onClick={async () => {
                        setAccountMenuOpen(false);
                        await signOutUser();
                      }}
                      className="w-full text-left px-4 py-2.5 text-xs font-semibold text-[#B42318] dark:text-[#F97066] hover:bg-[#FEF3F2] dark:hover:bg-[#2C1616] inline-flex items-center gap-2 cursor-pointer"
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
              className="btn-ahaar-glow hidden sm:inline-flex items-center gap-2 px-4 h-9 text-white text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
            >
              <GoogleMark />
              <span>Sign In</span>
            </button>
          )}

          {/* Mobile Drawer Trigger */}
          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-label={mobileMenuOpen ? 'Close menu' : 'Open menu'}
            className="md:hidden inline-flex items-center justify-center w-9 h-9 rounded-full border border-[#DAE4DC] dark:border-[#24382A] text-[#132218] dark:text-[#ECF5EF] hover:bg-[#E8F1EA] dark:hover:bg-[#16271C] cursor-pointer"
          >
            {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="md:hidden animate-toast-pop bg-white dark:bg-[#111A14] border-t border-[#DAE4DC] dark:border-[#24382A] px-4 py-4 space-y-4 max-h-[80vh] overflow-y-auto shadow-xl">
          <div className="space-y-0.5">
            <button type="button" onClick={() => handleNav('basket')} className="w-full text-left px-3 py-3 text-sm font-medium text-[#132218] dark:text-[#ECF5EF] rounded-lg hover:bg-[#F3F7F4] dark:hover:bg-[#1A291F]">
              Write My Own List
            </button>
            <button type="button" onClick={() => handleNav('recipes')} className="w-full text-left px-3 py-3 text-sm font-medium text-[#132218] dark:text-[#ECF5EF] rounded-lg hover:bg-[#F3F7F4] dark:hover:bg-[#1A291F]">
              Home Recipes
            </button>
            <button type="button" onClick={() => handleNav('store', 'delivery')} className="w-full text-left px-3 py-3 text-sm font-medium text-[#132218] dark:text-[#ECF5EF] rounded-lg hover:bg-[#F3F7F4] dark:hover:bg-[#1A291F]">
              Vizag Delivery Areas
            </button>
            {user && (
              <button type="button" onClick={() => handleNav('account')} className="w-full text-left px-3 py-3 text-sm font-semibold text-[#132218] dark:text-[#ECF5EF] rounded-lg hover:bg-[#F3F7F4] dark:hover:bg-[#1A291F]">
                My Account Dashboard
              </button>
            )}
            <button type="button" onClick={() => handleNav('addresses')} className="w-full text-left px-3 py-3 text-sm font-medium text-[#132218] dark:text-[#ECF5EF] rounded-lg hover:bg-[#F3F7F4] dark:hover:bg-[#1A291F]">
              Saved Addresses
            </button>
            {isDeliveryPartner && (
              <button type="button" onClick={() => handleNav('delivery')} className="w-full text-left px-3 py-3 text-sm font-semibold text-[#134A28] dark:text-[#6BD496] rounded-lg hover:bg-[#F3F7F4] dark:hover:bg-[#1A291F]">
                Delivery Portal
              </button>
            )}
            {showAdminNav && (
              <button type="button" onClick={() => handleNav('admin')} className="w-full text-left px-3 py-3 text-sm font-semibold text-[#134A28] dark:text-[#6BD496] rounded-lg hover:bg-[#F3F7F4] dark:hover:bg-[#1A291F]">
                Admin Console
              </button>
            )}
          </div>

          <div className="pt-3 border-t border-[#E8EFE9] dark:border-[#24382A] space-y-2">
            <p className="px-3 text-xs font-semibold text-[#4B6152] dark:text-[#99BBA6]">
              Display Mode
            </p>
            <div className="grid grid-cols-3 gap-2 px-1">
              {(
                [
                  { id: 'calm', label: 'Dark Green', icon: <Leaf className="w-4 h-4" /> },
                  { id: 'dark', label: 'Dark', icon: <Moon className="w-4 h-4" /> },
                  { id: 'light', label: 'Light', icon: <Sun className="w-4 h-4" /> },
                ] as const
              ).map((m) => {
                const active = theme === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setTheme(m.id)}
                    aria-pressed={active}
                    className={`min-h-[48px] px-2 rounded-lg border text-[11px] font-semibold flex flex-col items-center justify-center gap-1 cursor-pointer transition-colors ${
                      active
                        ? 'bg-[#134A28] dark:bg-[#1D6F41] text-white border-[#134A28] dark:border-[#1D6F41]'
                        : 'bg-[#F6F8F5] dark:bg-[#16221A] text-[#4B6152] dark:text-[#99BBA6] border-[#DAE4DC] dark:border-[#24382A]'
                    }`}
                  >
                    {m.icon}
                    <span>{m.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="pt-3 border-t border-[#E8EFE9] dark:border-[#24382A]">
            {user ? (
              <div className="flex items-center justify-between gap-2 px-2">
                <span className="inline-flex items-center gap-2 text-xs text-[#4B6152] dark:text-[#99BBA6] truncate">
                  <UserIcon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{user.displayName || user.email}</span>
                </span>
                <button
                  type="button"
                  onClick={async () => {
                    setMobileMenuOpen(false);
                    await signOutUser();
                  }}
                  className="text-xs font-semibold text-[#B42318] dark:text-[#F97066] cursor-pointer px-2 py-1"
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
                className="btn-ahaar-glow w-full h-11 rounded-lg text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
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
        className="h-[2px] w-full bg-[#134A28] dark:bg-[#6BD496] origin-left pointer-events-none transition-transform duration-75"
      />
    </header>
  );
}
