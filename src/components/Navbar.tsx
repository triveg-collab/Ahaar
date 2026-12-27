import {
  ChevronDown,
  LogOut,
  Menu,
  Moon,
  Snowflake,
  Sparkles,
  Sprout,
  Sun,
  User as UserIcon,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useStore } from '../context/StoreContext.tsx';
import { useTheme } from '../context/ThemeContext.tsx';
import { useScrollMetrics } from '../hooks/useScrollReveal.tsx';
import { GoogleMark } from './AuthModal.tsx';

export type AppView =
  | 'store'
  | 'checkout'
  | 'confirmation'
  | 'orders'
  | 'addresses'
  | 'basket'
  | 'admin';

interface NavbarProps {
  activeView: AppView;
  onNavigate: (view: AppView, sectionId?: string) => void;
  idleMusicEnabled?: boolean;
  onToggleIdleMusic?: () => void;
  snowEnabled?: boolean;
  onToggleSnow?: () => void;
  animationsEnabled?: boolean;
  onToggleAnimations?: () => void;
  onPreviewIdle?: () => void;
}

export function Navbar({
  activeView,
  onNavigate,
  idleMusicEnabled = true,
  onToggleIdleMusic,
  snowEnabled = true,
  onToggleSnow,
  animationsEnabled = true,
  onToggleAnimations,
  onPreviewIdle,
}: NavbarProps) {
  const { user, setIsAuthModalOpen, isAdmin, signOutUser } = useStore();
  const { isDark, toggleTheme } = useTheme();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [effectsMenuOpen, setEffectsMenuOpen] = useState(false);
  const accountMenuRef = useRef<HTMLDivElement | null>(null);
  const effectsMenuRef = useRef<HTMLDivElement | null>(null);
  const { progress: scrollProgress, scrollY } = useScrollMetrics();

  const isScrolled = scrollY > 12;
  const showAdminNav = isAdmin;
  const hasEffectsControls = Boolean(onToggleSnow || onToggleAnimations || onToggleIdleMusic);
  const anyEffectOn = Boolean(
    (onToggleSnow && snowEnabled) ||
      (onToggleAnimations && animationsEnabled) ||
      (onToggleIdleMusic && idleMusicEnabled),
  );

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (accountMenuRef.current && !accountMenuRef.current.contains(e.target as Node)) {
        setAccountMenuOpen(false);
      }
      if (effectsMenuRef.current && !effectsMenuRef.current.contains(e.target as Node)) {
        setEffectsMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const handleNav = (view: AppView, sectionId?: string) => {
    setMobileMenuOpen(false);
    setAccountMenuOpen(false);
    setEffectsMenuOpen(false);
    onNavigate(view, sectionId);
  };

  const firstName =
    user?.displayName?.trim().split(/\s+/)[0] ||
    user?.email?.split('@')[0] ||
    'Account';

  const navItemClass = (isActive: boolean) =>
    `relative whitespace-nowrap shrink-0 py-1 text-[13px] tracking-[0.01em] transition-colors cursor-pointer ${
      isActive
        ? 'text-[#1E4631] dark:text-[#74B88B] font-semibold after:absolute after:inset-x-0 after:-bottom-1 after:h-[1.5px] after:bg-[#1E4631] dark:after:bg-[#74B88B]'
        : 'text-[#5D655B] dark:text-[#9BA49A] hover:text-[#1C241E] dark:hover:text-[#F3EFE6] font-medium'
    }`;

  return (
    <header
      className={`sticky top-0 z-40 border-b transition-colors duration-200 ${
        isScrolled
          ? 'bg-[#F6F2E9]/95 dark:bg-[#0F1410]/95 backdrop-blur-md border-[#DDD5C4] dark:border-[#2B362C]'
          : 'bg-[#F6F2E9] dark:bg-[#0F1410] border-[#DDD5C4]/80 dark:border-[#2B362C]/80'
      }`}
    >
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 h-16 flex items-center justify-between gap-6 lg:gap-8">
        {/* Zone 1: Editorial Wordmark */}
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            handleNav('store', 'top');
          }}
          className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 group focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#1E4631] dark:focus-visible:outline-[#74B88B]"
        >
          <Sprout
            className="w-5 h-5 text-[#1E4631] dark:text-[#74B88B] transition-transform duration-200 group-hover:rotate-6 shrink-0"
            aria-hidden="true"
          />
          <span className="font-display text-[22px] sm:text-2xl font-semibold tracking-[-0.02em] text-[#1C241E] dark:text-[#F3EFE6]">
            AHAAR
          </span>
        </a>

        {/* Zone 2: Clean Single-Line Navigation Links */}
        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-7"
        >
          <button type="button" onClick={() => handleNav('store', 'catalog')} className={navItemClass(activeView === 'store')}>
            Produce
          </button>
          <button type="button" onClick={() => handleNav('basket')} className={navItemClass(activeView === 'basket')}>
            Basket
          </button>
          <button type="button" onClick={() => handleNav('store', 'recipes')} className={navItemClass(false)}>
            Kitchen
          </button>
          <button type="button" onClick={() => handleNav('store', 'delivery')} className={navItemClass(false)}>
            Delivery
          </button>
          <button type="button" onClick={() => handleNav('orders')} className={navItemClass(activeView === 'orders')}>
            Orders
          </button>
          {showAdminNav && (
            <button type="button" onClick={() => handleNav('admin')} className={navItemClass(activeView === 'admin')}>
              Admin
            </button>
          )}
        </nav>

        {/* Zone 3: Compact Utility Cluster + Primary Account Action */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {hasEffectsControls && (
            <div className="relative" ref={effectsMenuRef} data-idle-control="true">
              <button
                type="button"
                data-idle-control="true"
                onClick={() => {
                  setAccountMenuOpen(false);
                  setEffectsMenuOpen((prev) => !prev);
                }}
                aria-expanded={effectsMenuOpen}
                aria-label="Effects, cartoons and sound settings"
                title="Effects, cartoons & sound"
                className={`inline-flex items-center justify-center w-9 h-9 rounded-full border transition-colors cursor-pointer shrink-0 ${
                  anyEffectOn
                    ? 'border-[#1E4631]/30 dark:border-[#74B88B]/40 text-[#1E4631] dark:text-[#74B88B] bg-[#ECE6D8]/70 dark:bg-[#171E18]'
                    : 'border-[#DDD5C4] dark:border-[#2B362C] text-[#5D655B] dark:text-[#9BA49A] hover:border-[#1E4631] dark:hover:border-[#74B88B]'
                }`}
              >
                <Sparkles className="w-4 h-4" aria-hidden="true" />
              </button>

              {effectsMenuOpen && (
                <div
                  data-idle-control="true"
                  className="animate-toast-pop absolute right-0 mt-2.5 w-64 bg-[#FFFEFA] dark:bg-[#171E18] border border-[#DDD5C4] dark:border-[#2B362C] rounded-xl shadow-xl py-2 z-50"
                >
                  <div className="px-4 py-2 border-b border-[#ECE6D8] dark:border-[#2B362C]">
                    <p className="text-xs font-semibold text-[#1C241E] dark:text-[#F3EFE6]">
                      Ambience &amp; Sound
                    </p>
                    <p className="text-[11px] text-[#5D655B] dark:text-[#9BA49A]">
                      Saved automatically
                    </p>
                  </div>

                  <div className="py-1">
                    {onToggleSnow && (
                      <button
                        type="button"
                        data-idle-control="true"
                        onClick={onToggleSnow}
                        aria-pressed={snowEnabled}
                        className="w-full flex items-center justify-between px-4 py-2.5 text-xs font-medium text-[#1C241E] dark:text-[#F3EFE6] hover:bg-[#F6F2E9] dark:hover:bg-[#1F2820] cursor-pointer"
                      >
                        <span className="inline-flex items-center gap-2.5 text-left">
                          <Snowflake className="w-4 h-4 text-[#5D655B] dark:text-[#9BA49A] shrink-0" aria-hidden="true" />
                          <span>
                            <span className="block font-semibold">Falling Snow</span>
                            <span className="block text-[10.5px] text-[#5D655B] dark:text-[#9BA49A]">Background drift</span>
                          </span>
                        </span>
                        <span className="text-[11px] font-mono font-semibold text-[#1E4631] dark:text-[#74B88B]">
                          {snowEnabled ? 'On' : 'Off'}
                        </span>
                      </button>
                    )}

                    {onToggleAnimations && (
                      <button
                        type="button"
                        data-idle-control="true"
                        onClick={onToggleAnimations}
                        aria-pressed={animationsEnabled}
                        className="w-full flex items-center justify-between px-4 py-2.5 text-xs font-medium text-[#1C241E] dark:text-[#F3EFE6] hover:bg-[#F6F2E9] dark:hover:bg-[#1F2820] cursor-pointer"
                      >
                        <span className="inline-flex items-center gap-2.5 text-left">
                          <Sparkles className="w-4 h-4 text-[#5D655B] dark:text-[#9BA49A] shrink-0" aria-hidden="true" />
                          <span>
                            <span className="block font-semibold">Cartoon Stories</span>
                            <span className="block text-[10.5px] text-[#5D655B] dark:text-[#9BA49A]">Genie &amp; veggies</span>
                          </span>
                        </span>
                        <span className="text-[11px] font-mono font-semibold text-[#1E4631] dark:text-[#74B88B]">
                          {animationsEnabled ? 'On' : 'Off'}
                        </span>
                      </button>
                    )}

                    {onToggleIdleMusic && (
                      <button
                        type="button"
                        data-idle-control="true"
                        onClick={onToggleIdleMusic}
                        aria-pressed={idleMusicEnabled}
                        className="w-full flex items-center justify-between px-4 py-2.5 text-xs font-medium text-[#1C241E] dark:text-[#F3EFE6] hover:bg-[#F6F2E9] dark:hover:bg-[#1F2820] cursor-pointer"
                      >
                        <span className="inline-flex items-center gap-2.5 text-left">
                          {idleMusicEnabled ? (
                            <Volume2 className="w-4 h-4 text-[#1E4631] dark:text-[#74B88B] shrink-0" aria-hidden="true" />
                          ) : (
                            <VolumeX className="w-4 h-4 text-[#5D655B] dark:text-[#9BA49A] shrink-0" aria-hidden="true" />
                          )}
                          <span>
                            <span className="block font-semibold">Animation Sound</span>
                            <span className="block text-[10.5px] text-[#5D655B] dark:text-[#9BA49A]">Music box tones</span>
                          </span>
                        </span>
                        <span className="text-[11px] font-mono font-semibold text-[#1E4631] dark:text-[#74B88B]">
                          {idleMusicEnabled ? 'On' : 'Off'}
                        </span>
                      </button>
                    )}
                  </div>

                  {onPreviewIdle && activeView === 'store' && (
                    <div className="pt-2 px-3 border-t border-[#ECE6D8] dark:border-[#2B362C]">
                      <button
                        type="button"
                        data-idle-control="true"
                        onClick={() => {
                          setEffectsMenuOpen(false);
                          onPreviewIdle();
                        }}
                        className="w-full py-2 px-3 rounded-lg bg-[#1E4631] hover:bg-[#153323] dark:bg-[#2B5C3F] dark:hover:bg-[#214931] text-[#F6F2E9] text-xs font-semibold transition-colors cursor-pointer"
                      >
                        Preview Animation
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {onToggleIdleMusic && (
            <button
              type="button"
              data-idle-control="true"
              onClick={onToggleIdleMusic}
              aria-pressed={idleMusicEnabled}
              aria-label={idleMusicEnabled ? 'Turn animation sound off' : 'Turn animation sound on'}
              title={idleMusicEnabled ? 'Animation sound: On' : 'Animation sound: Off'}
              className="hidden sm:inline-flex items-center justify-center w-9 h-9 rounded-full border border-[#DDD5C4] dark:border-[#2B362C] text-[#5D655B] dark:text-[#9BA49A] hover:text-[#1C241E] dark:hover:text-[#F3EFE6] hover:border-[#1E4631] dark:hover:border-[#74B88B] transition-colors cursor-pointer shrink-0"
            >
              {idleMusicEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            </button>
          )}

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            className="inline-flex items-center justify-center w-9 h-9 rounded-full border border-[#DDD5C4] dark:border-[#2B362C] text-[#1C241E] dark:text-[#E8C97E] hover:border-[#1E4631] dark:hover:border-[#74B88B] transition-colors cursor-pointer shrink-0"
          >
            {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>

          {user ? (
            <div className="relative" ref={accountMenuRef}>
              <button
                type="button"
                onClick={() => setAccountMenuOpen((prev) => !prev)}
                aria-expanded={accountMenuOpen}
                aria-label="Open account options"
                className="inline-flex items-center gap-2 pl-1.5 pr-3 h-9 bg-[#FFFEFA] dark:bg-[#171E18] border border-[#DDD5C4] dark:border-[#2B362C] hover:border-[#1E4631] dark:hover:border-[#74B88B] text-[#1C241E] dark:text-[#F3EFE6] text-xs font-semibold rounded-full transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {user.photoURL ? (
                  <img
                    src={user.photoURL}
                    alt={firstName}
                    referrerPolicy="no-referrer"
                    className="w-6 h-6 rounded-full object-cover"
                  />
                ) : (
                  <span className="w-6 h-6 rounded-full bg-[#1E4631] dark:bg-[#2B5C3F] text-[#F6F2E9] text-[11px] font-semibold flex items-center justify-center">
                    {firstName.charAt(0).toUpperCase()}
                  </span>
                )}
                <span className="hidden sm:inline max-w-[100px] truncate">{firstName}</span>
                <ChevronDown className="w-3.5 h-3.5 text-[#5D655B] dark:text-[#9BA49A]" aria-hidden="true" />
              </button>

              {accountMenuOpen && (
                <div className="animate-toast-pop absolute right-0 mt-2.5 w-60 bg-[#FFFEFA] dark:bg-[#171E18] border border-[#DDD5C4] dark:border-[#2B362C] rounded-xl shadow-xl py-2 z-50">
                  <div className="px-4 py-2.5 border-b border-[#ECE6D8] dark:border-[#2B362C]">
                    <p className="text-xs font-semibold text-[#1C241E] dark:text-[#F3EFE6] truncate">
                      {user.displayName || 'AHAAR Member'}
                    </p>
                    <p className="text-[11px] text-[#5D655B] dark:text-[#9BA49A] truncate">{user.email}</p>
                  </div>

                  <div className="py-1">
                    <button type="button" onClick={() => handleNav('orders')} className="w-full text-left px-4 py-2 text-xs font-medium text-[#1C241E] dark:text-[#F3EFE6] hover:bg-[#F6F2E9] dark:hover:bg-[#1F2820] cursor-pointer">
                      My Orders
                    </button>
                    <button type="button" onClick={() => handleNav('addresses')} className="w-full text-left px-4 py-2 text-xs font-medium text-[#1C241E] dark:text-[#F3EFE6] hover:bg-[#F6F2E9] dark:hover:bg-[#1F2820] cursor-pointer">
                      Saved Addresses
                    </button>
                    <button type="button" onClick={() => handleNav('basket')} className="w-full text-left px-4 py-2 text-xs font-medium text-[#1C241E] dark:text-[#F3EFE6] hover:bg-[#F6F2E9] dark:hover:bg-[#1F2820] cursor-pointer">
                      Custom Basket
                    </button>
                    {showAdminNav && (
                      <button type="button" onClick={() => handleNav('admin')} className="w-full text-left px-4 py-2 text-xs font-semibold text-[#1E4631] dark:text-[#74B88B] hover:bg-[#F6F2E9] dark:hover:bg-[#1F2820] cursor-pointer">
                        Admin Console
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setAccountMenuOpen(false);
                        setIsAuthModalOpen(true);
                      }}
                      className="w-full text-left px-4 py-2 text-xs font-medium text-[#5D655B] dark:text-[#9BA49A] hover:bg-[#F6F2E9] dark:hover:bg-[#1F2820] cursor-pointer"
                    >
                      Account Details
                    </button>
                  </div>

                  <div className="pt-1 border-t border-[#ECE6D8] dark:border-[#2B362C]">
                    <button
                      type="button"
                      onClick={async () => {
                        setAccountMenuOpen(false);
                        await signOutUser();
                      }}
                      className="w-full text-left px-4 py-2 text-xs font-semibold text-[#B42318] dark:text-[#F97066] hover:bg-[#FEF3F2] dark:hover:bg-[#2C1616] inline-flex items-center gap-2 cursor-pointer"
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
              className="inline-flex items-center gap-2 px-4 h-9 bg-[#1E4631] hover:bg-[#153323] dark:bg-[#2B5C3F] dark:hover:bg-[#214931] text-[#F6F2E9] text-xs font-semibold rounded-full transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <GoogleMark />
              <span>Sign In</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className="md:hidden inline-flex items-center justify-center w-9 h-9 rounded-full border border-[#DDD5C4] dark:border-[#2B362C] text-[#1C241E] dark:text-[#F3EFE6] hover:bg-[#ECE6D8] dark:hover:bg-[#171E18] cursor-pointer"
          >
            {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Mobile Menu Drawer */}
      {mobileMenuOpen && (
        <div className="md:hidden animate-toast-pop bg-[#FFFEFA] dark:bg-[#131914] border-t border-[#DDD5C4] dark:border-[#2B362C] px-4 py-4 flex flex-col gap-1">
          <button type="button" onClick={() => handleNav('store', 'catalog')} className="text-left px-3 py-3 text-sm font-medium text-[#1C241E] dark:text-[#F3EFE6] border-b border-[#ECE6D8] dark:border-[#2B362C]">
            Shop Produce
          </button>
          <button type="button" onClick={() => handleNav('basket')} className="text-left px-3 py-3 text-sm font-medium text-[#1C241E] dark:text-[#F3EFE6] border-b border-[#ECE6D8] dark:border-[#2B362C]">
            Build Custom Basket
          </button>
          <button type="button" onClick={() => handleNav('store', 'recipes')} className="text-left px-3 py-3 text-sm font-medium text-[#1C241E] dark:text-[#F3EFE6] border-b border-[#ECE6D8] dark:border-[#2B362C]">
            Andhra Kitchen Recipes
          </button>
          <button type="button" onClick={() => handleNav('store', 'delivery')} className="text-left px-3 py-3 text-sm font-medium text-[#1C241E] dark:text-[#F3EFE6] border-b border-[#ECE6D8] dark:border-[#2B362C]">
            Delivery Areas
          </button>
          <button type="button" onClick={() => handleNav('orders')} className="text-left px-3 py-3 text-sm font-medium text-[#1C241E] dark:text-[#F3EFE6] border-b border-[#ECE6D8] dark:border-[#2B362C]">
            My Orders
          </button>
          <button type="button" onClick={() => handleNav('addresses')} className="text-left px-3 py-3 text-sm font-medium text-[#1C241E] dark:text-[#F3EFE6] border-b border-[#ECE6D8] dark:border-[#2B362C]">
            Saved Addresses
          </button>
          {showAdminNav && (
            <button type="button" onClick={() => handleNav('admin')} className="text-left px-3 py-3 text-sm font-semibold text-[#1E4631] dark:text-[#74B88B] border-b border-[#ECE6D8] dark:border-[#2B362C]">
              Admin Console
            </button>
          )}
          <div className="pt-3 px-3">
            {user ? (
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2 text-xs text-[#5D655B] dark:text-[#9BA49A] truncate">
                  <UserIcon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{user.displayName || user.email}</span>
                </span>
                <button
                  type="button"
                  onClick={async () => {
                    setMobileMenuOpen(false);
                    await signOutUser();
                  }}
                  className="text-xs font-semibold text-[#B42318] dark:text-[#F97066] cursor-pointer"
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
                className="w-full h-11 rounded-full bg-[#1E4631] dark:bg-[#2B5C3F] text-[#F6F2E9] text-sm font-semibold inline-flex items-center justify-center gap-2"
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
        className="h-[1.5px] w-full bg-[#1E4631] dark:bg-[#74B88B] origin-left pointer-events-none transition-transform duration-75"
      />
    </header>
  );
}
