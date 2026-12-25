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

  const isScrolled = scrollY > 16;
  const showAdminNav = isAdmin;
  const hasEffectsControls = Boolean(onToggleSnow || onToggleAnimations || onToggleIdleMusic);
  const anyEffectOn = Boolean(
    (onToggleSnow && snowEnabled) ||
      (onToggleAnimations && animationsEnabled) ||
      (onToggleIdleMusic && idleMusicEnabled),
  );

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (
        accountMenuRef.current &&
        !accountMenuRef.current.contains(e.target as Node)
      ) {
        setAccountMenuOpen(false);
      }
      if (
        effectsMenuRef.current &&
        !effectsMenuRef.current.contains(e.target as Node)
      ) {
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

  return (
    <header
      className={`sticky top-0 z-40 border-b transition-all duration-200 ${
        isScrolled
          ? 'bg-white dark:bg-[#0F1713] border-[#E5E7EB] dark:border-[#223027] shadow-sm'
          : 'bg-white dark:bg-[#0F1713] border-[#E5E7EB] dark:border-[#223027]'
      }`}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-14 sm:h-16 flex items-center justify-between gap-3 sm:gap-4">
        {/* Zone 1: Brand Mark + Wordmark */}
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            handleNav('store', 'top');
          }}
          className="inline-flex items-center gap-2 whitespace-nowrap shrink-0 group focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#0C831F]"
        >
          <span className="w-8 h-8 rounded-lg bg-[#0C831F] group-hover:bg-[#0A6E1A] transition-colors flex items-center justify-center shrink-0">
            <Sprout className="w-4 h-4 text-white" aria-hidden="true" />
          </span>
          <span className="text-xl sm:text-[22px] font-extrabold tracking-tight text-[#111827] dark:text-white">
            AHAAR
          </span>
        </a>

        {/* Zone 2: Clean Single-Line Navigation Links (Admin strictly hidden from regular users) */}
        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-6 text-sm font-medium text-[#4B5563] dark:text-[#A3B3A8]"
        >
          <button
            type="button"
            onClick={() => handleNav('store', 'collections')}
            className="relative whitespace-nowrap shrink-0 py-1.5 transition-colors hover:text-[#111827] dark:hover:text-white cursor-pointer"
          >
            Categories
          </button>
          <button
            type="button"
            onClick={() => handleNav('store', 'catalog')}
            className={`relative whitespace-nowrap shrink-0 py-1.5 transition-colors hover:text-[#111827] dark:hover:text-white cursor-pointer ${
              activeView === 'store'
                ? 'text-[#0C831F] dark:text-[#4ADE80] font-semibold after:absolute after:inset-x-0 after:-bottom-0.5 after:h-[2px] after:bg-[#0C831F] dark:after:bg-[#4ADE80] after:rounded-full'
                : ''
            }`}
          >
            Shop
          </button>
          <button
            type="button"
            onClick={() => handleNav('store', 'recipes')}
            className="relative whitespace-nowrap shrink-0 py-1.5 transition-colors hover:text-[#111827] dark:hover:text-white cursor-pointer"
          >
            Recipes
          </button>
          <button
            type="button"
            onClick={() => handleNav('store', 'delivery')}
            className="relative whitespace-nowrap shrink-0 py-1.5 transition-colors hover:text-[#111827] dark:hover:text-white cursor-pointer"
          >
            Delivery
          </button>
          <button
            type="button"
            onClick={() => handleNav('basket')}
            className={`relative whitespace-nowrap shrink-0 py-1.5 transition-colors hover:text-[#111827] dark:hover:text-white cursor-pointer ${
              activeView === 'basket'
                ? 'text-[#0C831F] dark:text-[#4ADE80] font-semibold after:absolute after:inset-x-0 after:-bottom-0.5 after:h-[2px] after:bg-[#0C831F] dark:after:bg-[#4ADE80] after:rounded-full'
                : ''
            }`}
          >
            Build Basket
          </button>
          <button
            type="button"
            onClick={() => handleNav('orders')}
            className={`relative whitespace-nowrap shrink-0 py-1.5 transition-colors hover:text-[#111827] dark:hover:text-white cursor-pointer ${
              activeView === 'orders'
                ? 'text-[#0C831F] dark:text-[#4ADE80] font-semibold after:absolute after:inset-x-0 after:-bottom-0.5 after:h-[2px] after:bg-[#0C831F] dark:after:bg-[#4ADE80] after:rounded-full'
                : ''
            }`}
          >
            My Orders
          </button>
          {showAdminNav && (
            <button
              type="button"
              onClick={() => handleNav('admin')}
              className={`relative whitespace-nowrap shrink-0 py-1.5 transition-colors hover:text-[#111827] dark:hover:text-white cursor-pointer ${
                activeView === 'admin'
                  ? 'text-[#0C831F] dark:text-[#4ADE80] font-semibold after:absolute after:inset-x-0 after:-bottom-0.5 after:h-[2px] after:bg-[#0C831F] dark:after:bg-[#4ADE80] after:rounded-full'
                  : 'text-[#0C831F] dark:text-[#4ADE80] font-semibold'
              }`}
            >
              Admin
            </button>
          )}
        </nav>

        {/* Zone 3: Effects Popover + Sound Toggle (sm+) + Theme Toggle + Account Action */}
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
                className={`inline-flex items-center justify-center w-9 h-9 sm:w-10 sm:h-10 rounded-lg border transition-all active:scale-95 cursor-pointer shrink-0 ${
                  anyEffectOn
                    ? 'border-[#0C831F]/40 dark:border-[#4ADE80]/40 bg-[#ECFDF3] dark:bg-[#13261B] text-[#0C831F] dark:text-[#4ADE80] hover:border-[#0C831F] dark:hover:border-[#4ADE80]'
                    : 'border-[#E5E7EB] dark:border-[#2C3E33] bg-white dark:bg-[#16201B] text-[#6B7280] dark:text-[#9CA3AF] hover:border-[#0C831F] dark:hover:border-[#4ADE80]'
                }`}
              >
                <Sparkles className="w-4 h-4" aria-hidden="true" />
              </button>

              {effectsMenuOpen && (
                <div
                  data-idle-control="true"
                  className="animate-toast-pop absolute right-0 mt-2 w-64 bg-white dark:bg-[#16201B] border border-[#E5E7EB] dark:border-[#2C3E33] rounded-xl shadow-xl py-2 z-50"
                >
                  <div className="px-4 py-1.5 border-b border-[#E5E7EB] dark:border-[#26352C]">
                    <p className="text-xs font-bold text-[#111827] dark:text-white">
                      Effects & Sound
                    </p>
                    <p className="text-[11px] text-[#6B7280] dark:text-[#9CA3AF]">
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
                        className="w-full flex items-center justify-between px-4 py-2.5 text-xs font-medium text-[#111827] dark:text-[#E5E7EB] hover:bg-[#F5F6F7] dark:hover:bg-[#1F2D25] cursor-pointer"
                      >
                        <span className="inline-flex items-center gap-2.5 text-left">
                          <Snowflake
                            className={`w-4 h-4 shrink-0 ${
                              snowEnabled ? 'text-[#0284C7] dark:text-[#7DD3FC]' : 'text-[#6B7280] dark:text-[#9CA3AF]'
                            }`}
                            aria-hidden="true"
                          />
                          <span>
                            <span className="block font-semibold">Background Effects</span>
                            <span className="block text-[10.5px] text-[#6B7280] dark:text-[#9CA3AF]">
                              Falling snow
                            </span>
                          </span>
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold tracking-wide shrink-0 ${
                            snowEnabled
                              ? 'bg-[#DCFCE7] text-[#15803D] dark:bg-[#132E1E] dark:text-[#4ADE80]'
                              : 'bg-[#F3F4F6] text-[#6B7280] dark:bg-[#223027] dark:text-[#9CA3AF]'
                          }`}
                        >
                          {snowEnabled ? 'ON' : 'OFF'}
                        </span>
                      </button>
                    )}

                    {onToggleAnimations && (
                      <button
                        type="button"
                        data-idle-control="true"
                        onClick={onToggleAnimations}
                        aria-pressed={animationsEnabled}
                        className="w-full flex items-center justify-between px-4 py-2.5 text-xs font-medium text-[#111827] dark:text-[#E5E7EB] hover:bg-[#F5F6F7] dark:hover:bg-[#1F2D25] cursor-pointer"
                      >
                        <span className="inline-flex items-center gap-2.5 text-left">
                          <Sparkles
                            className={`w-4 h-4 shrink-0 ${
                              animationsEnabled ? 'text-[#0C831F] dark:text-[#4ADE80]' : 'text-[#6B7280] dark:text-[#9CA3AF]'
                            }`}
                            aria-hidden="true"
                          />
                          <span>
                            <span className="block font-semibold">Cartoon Animations</span>
                            <span className="block text-[10.5px] text-[#6B7280] dark:text-[#9CA3AF]">
                              Genie & veggie stories
                            </span>
                          </span>
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold tracking-wide shrink-0 ${
                            animationsEnabled
                              ? 'bg-[#DCFCE7] text-[#15803D] dark:bg-[#132E1E] dark:text-[#4ADE80]'
                              : 'bg-[#F3F4F6] text-[#6B7280] dark:bg-[#223027] dark:text-[#9CA3AF]'
                          }`}
                        >
                          {animationsEnabled ? 'ON' : 'OFF'}
                        </span>
                      </button>
                    )}

                    {onToggleIdleMusic && (
                      <button
                        type="button"
                        data-idle-control="true"
                        onClick={onToggleIdleMusic}
                        aria-pressed={idleMusicEnabled}
                        className="w-full flex items-center justify-between px-4 py-2.5 text-xs font-medium text-[#111827] dark:text-[#E5E7EB] hover:bg-[#F5F6F7] dark:hover:bg-[#1F2D25] cursor-pointer"
                      >
                        <span className="inline-flex items-center gap-2.5 text-left">
                          {idleMusicEnabled ? (
                            <Volume2 className="w-4 h-4 text-[#0C831F] dark:text-[#4ADE80] shrink-0" aria-hidden="true" />
                          ) : (
                            <VolumeX className="w-4 h-4 text-[#6B7280] dark:text-[#9CA3AF] shrink-0" aria-hidden="true" />
                          )}
                          <span>
                            <span className="block font-semibold">Animation Sound</span>
                            <span className="block text-[10.5px] text-[#6B7280] dark:text-[#9CA3AF]">
                              Music box melodies
                            </span>
                          </span>
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold tracking-wide shrink-0 ${
                            idleMusicEnabled
                              ? 'bg-[#DCFCE7] text-[#15803D] dark:bg-[#132E1E] dark:text-[#4ADE80]'
                              : 'bg-[#F3F4F6] text-[#6B7280] dark:bg-[#223027] dark:text-[#9CA3AF]'
                          }`}
                        >
                          {idleMusicEnabled ? 'ON' : 'OFF'}
                        </span>
                      </button>
                    )}
                  </div>

                  {onPreviewIdle && activeView === 'store' && (
                    <div className="pt-1 px-3 border-t border-[#E5E7EB] dark:border-[#26352C]">
                      <button
                        type="button"
                        data-idle-control="true"
                        onClick={() => {
                          setEffectsMenuOpen(false);
                          onPreviewIdle();
                        }}
                        className="w-full py-1.5 px-3 rounded-lg bg-[#0C831F] hover:bg-[#0A6E1A] text-white text-xs font-semibold transition-colors cursor-pointer"
                      >
                        Play Cartoon Preview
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
              title={idleMusicEnabled ? 'Animation sound: ON (tap to mute)' : 'Animation sound: OFF (tap to turn on)'}
              className={`hidden sm:inline-flex items-center justify-center w-10 h-10 rounded-lg border transition-all active:scale-95 cursor-pointer shrink-0 ${
                idleMusicEnabled
                  ? 'border-[#0C831F]/40 dark:border-[#4ADE80]/40 bg-[#ECFDF3] dark:bg-[#13261B] text-[#0C831F] dark:text-[#4ADE80] hover:border-[#0C831F] dark:hover:border-[#4ADE80]'
                  : 'border-[#E5E7EB] dark:border-[#2C3E33] bg-white dark:bg-[#16201B] text-[#6B7280] dark:text-[#9CA3AF] hover:border-[#0C831F] dark:hover:border-[#4ADE80]'
              }`}
            >
              {idleMusicEnabled ? (
                <Volume2 className="w-4 h-4" aria-hidden="true" />
              ) : (
                <VolumeX className="w-4 h-4" aria-hidden="true" />
              )}
            </button>
          )}

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            className="inline-flex items-center justify-center w-9 h-9 sm:w-10 sm:h-10 rounded-lg border border-[#E5E7EB] dark:border-[#2C3E33] bg-white dark:bg-[#16201B] text-[#374151] dark:text-[#FDE047] hover:border-[#0C831F] dark:hover:border-[#4ADE80] transition-all active:scale-95 cursor-pointer shrink-0"
          >
            {isDark ? (
              <Sun className="w-4 h-4" aria-hidden="true" />
            ) : (
              <Moon className="w-4 h-4 text-[#374151]" aria-hidden="true" />
            )}
          </button>

          {user ? (
            <div className="relative" ref={accountMenuRef}>
              <button
                type="button"
                onClick={() => setAccountMenuOpen((prev) => !prev)}
                aria-expanded={accountMenuOpen}
                aria-label="Open account options"
                className="inline-flex items-center gap-2 px-2.5 sm:px-3 py-1.5 bg-white dark:bg-[#16201B] border border-[#E5E7EB] dark:border-[#2C3E33] hover:border-[#0C831F] text-[#111827] dark:text-[#F3F4F6] text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[38px] sm:min-h-[40px]"
              >
                {user.photoURL ? (
                  <img
                    src={user.photoURL}
                    alt={firstName}
                    referrerPolicy="no-referrer"
                    className="w-6 h-6 rounded-full object-cover border border-[#E5E7EB] dark:border-[#2C3E33]"
                  />
                ) : (
                  <span className="w-6 h-6 rounded-full bg-[#0C831F] text-white text-xs font-semibold flex items-center justify-center">
                    {firstName.charAt(0).toUpperCase()}
                  </span>
                )}
                <span className="hidden sm:inline max-w-[110px] truncate">{firstName}</span>
                <ChevronDown className="w-3.5 h-3.5 text-[#6B7280] dark:text-[#9CA3AF]" aria-hidden="true" />
              </button>

              {accountMenuOpen && (
                <div className="animate-toast-pop absolute right-0 mt-2 w-60 bg-white dark:bg-[#16201B] border border-[#E5E7EB] dark:border-[#2C3E33] rounded-xl shadow-xl py-2 z-50">
                  <div className="px-4 py-2.5 border-b border-[#E5E7EB] dark:border-[#26352C]">
                    <p className="text-xs font-semibold text-[#111827] dark:text-white truncate">
                      {user.displayName || 'AHAAR Member'}
                    </p>
                    <p className="text-[11px] text-[#6B7280] dark:text-[#9CA3AF] truncate">{user.email}</p>
                  </div>

                  <div className="py-1">
                    <button
                      type="button"
                      onClick={() => handleNav('orders')}
                      className="w-full text-left px-4 py-2 text-xs font-medium text-[#111827] dark:text-[#E5E7EB] hover:bg-[#F5F6F7] dark:hover:bg-[#1F2D25] cursor-pointer"
                    >
                      My Orders
                    </button>
                    <button
                      type="button"
                      onClick={() => handleNav('addresses')}
                      className="w-full text-left px-4 py-2 text-xs font-medium text-[#111827] dark:text-[#E5E7EB] hover:bg-[#F5F6F7] dark:hover:bg-[#1F2D25] cursor-pointer"
                    >
                      My Addresses
                    </button>
                    <button
                      type="button"
                      onClick={() => handleNav('basket')}
                      className="w-full text-left px-4 py-2 text-xs font-medium text-[#111827] dark:text-[#E5E7EB] hover:bg-[#F5F6F7] dark:hover:bg-[#1F2D25] cursor-pointer"
                    >
                      Build Custom Basket
                    </button>
                    {showAdminNav && (
                      <button
                        type="button"
                        onClick={() => handleNav('admin')}
                        className="w-full text-left px-4 py-2 text-xs font-semibold text-[#0C831F] dark:text-[#4ADE80] hover:bg-[#F5F6F7] dark:hover:bg-[#1F2D25] cursor-pointer"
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
                      className="w-full text-left px-4 py-2 text-xs font-medium text-[#4B5563] dark:text-[#9CA3AF] hover:bg-[#F5F6F7] dark:hover:bg-[#1F2D25] cursor-pointer"
                    >
                      Account Details
                    </button>
                    {onToggleSnow && (
                      <button
                        type="button"
                        data-idle-control="true"
                        onClick={onToggleSnow}
                        aria-pressed={snowEnabled}
                        className="w-full flex items-center justify-between px-4 py-2 text-xs font-medium text-[#111827] dark:text-[#E5E7EB] hover:bg-[#F5F6F7] dark:hover:bg-[#1F2D25] cursor-pointer"
                      >
                        <span className="inline-flex items-center gap-2">
                          <Snowflake
                            className={`w-3.5 h-3.5 ${
                              snowEnabled ? 'text-[#0284C7] dark:text-[#7DD3FC]' : 'text-[#6B7280] dark:text-[#9CA3AF]'
                            }`}
                            aria-hidden="true"
                          />
                          <span>Background Effects</span>
                        </span>
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-bold tracking-wide ${
                            snowEnabled
                              ? 'bg-[#DCFCE7] text-[#15803D] dark:bg-[#132E1E] dark:text-[#4ADE80]'
                              : 'bg-[#F3F4F6] text-[#6B7280] dark:bg-[#223027] dark:text-[#9CA3AF]'
                          }`}
                        >
                          {snowEnabled ? 'ON' : 'OFF'}
                        </span>
                      </button>
                    )}
                    {onToggleAnimations && (
                      <button
                        type="button"
                        data-idle-control="true"
                        onClick={onToggleAnimations}
                        aria-pressed={animationsEnabled}
                        className="w-full flex items-center justify-between px-4 py-2 text-xs font-medium text-[#111827] dark:text-[#E5E7EB] hover:bg-[#F5F6F7] dark:hover:bg-[#1F2D25] cursor-pointer"
                      >
                        <span className="inline-flex items-center gap-2">
                          <Sparkles
                            className={`w-3.5 h-3.5 ${
                              animationsEnabled ? 'text-[#0C831F] dark:text-[#4ADE80]' : 'text-[#6B7280] dark:text-[#9CA3AF]'
                            }`}
                            aria-hidden="true"
                          />
                          <span>Cartoon Animations</span>
                        </span>
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-bold tracking-wide ${
                            animationsEnabled
                              ? 'bg-[#DCFCE7] text-[#15803D] dark:bg-[#132E1E] dark:text-[#4ADE80]'
                              : 'bg-[#F3F4F6] text-[#6B7280] dark:bg-[#223027] dark:text-[#9CA3AF]'
                          }`}
                        >
                          {animationsEnabled ? 'ON' : 'OFF'}
                        </span>
                      </button>
                    )}
                    {onToggleIdleMusic && (
                      <button
                        type="button"
                        data-idle-control="true"
                        onClick={onToggleIdleMusic}
                        aria-pressed={idleMusicEnabled}
                        className="w-full flex items-center justify-between px-4 py-2 text-xs font-medium text-[#111827] dark:text-[#E5E7EB] hover:bg-[#F5F6F7] dark:hover:bg-[#1F2D25] cursor-pointer"
                      >
                        <span className="inline-flex items-center gap-2">
                          {idleMusicEnabled ? (
                            <Volume2 className="w-3.5 h-3.5 text-[#0C831F] dark:text-[#4ADE80]" aria-hidden="true" />
                          ) : (
                            <VolumeX className="w-3.5 h-3.5 text-[#6B7280] dark:text-[#9CA3AF]" aria-hidden="true" />
                          )}
                          <span>Animation Sound</span>
                        </span>
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-bold tracking-wide ${
                            idleMusicEnabled
                              ? 'bg-[#DCFCE7] text-[#15803D] dark:bg-[#132E1E] dark:text-[#4ADE80]'
                              : 'bg-[#F3F4F6] text-[#6B7280] dark:bg-[#223027] dark:text-[#9CA3AF]'
                          }`}
                        >
                          {idleMusicEnabled ? 'ON' : 'OFF'}
                        </span>
                      </button>
                    )}
                  </div>

                  <div className="pt-1 border-t border-[#E5E7EB] dark:border-[#26352C]">
                    <button
                      type="button"
                      onClick={async () => {
                        setAccountMenuOpen(false);
                        await signOutUser();
                      }}
                      className="w-full text-left px-4 py-2 text-xs font-semibold text-[#DC2626] dark:text-[#F87171] hover:bg-[#FEF2F2] dark:hover:bg-[#2C1616] inline-flex items-center gap-2 cursor-pointer"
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
              className="inline-flex items-center gap-2 px-3 py-1.5 bg-white dark:bg-[#16201B] border border-[#E5E7EB] dark:border-[#2C3E33] hover:border-[#0C831F] text-[#111827] dark:text-[#F3F4F6] text-xs sm:text-sm font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[38px] sm:min-h-[40px]"
            >
              <GoogleMark />
              <span>Login</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className="md:hidden inline-flex items-center justify-center w-9 h-9 rounded-lg border border-[#E5E7EB] dark:border-[#2C3E33] text-[#111827] dark:text-white hover:bg-[#F5F6F7] dark:hover:bg-[#16201B] cursor-pointer"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Menu Drawer */}
      {mobileMenuOpen && (
        <div className="md:hidden animate-toast-pop bg-white dark:bg-[#0F1713] border-t border-[#E5E7EB] dark:border-[#223027] px-4 py-3 flex flex-col gap-1">
          <button
            type="button"
            onClick={() => handleNav('store', 'collections')}
            className="text-left px-3 py-2.5 text-sm font-medium text-[#111827] dark:text-[#E5E7EB] rounded-lg hover:bg-[#F5F6F7] dark:hover:bg-[#16201B]"
          >
            Categories
          </button>
          <button
            type="button"
            onClick={() => handleNav('store', 'catalog')}
            className="text-left px-3 py-2.5 text-sm font-medium text-[#111827] dark:text-[#E5E7EB] rounded-lg hover:bg-[#F5F6F7] dark:hover:bg-[#16201B]"
          >
            Shop Vegetables
          </button>
          <button
            type="button"
            onClick={() => handleNav('store', 'recipes')}
            className="text-left px-3 py-2.5 text-sm font-medium text-[#111827] dark:text-[#E5E7EB] rounded-lg hover:bg-[#F5F6F7] dark:hover:bg-[#16201B]"
          >
            Andhra Recipe Ideas
          </button>
          <button
            type="button"
            onClick={() => handleNav('store', 'delivery')}
            className="text-left px-3 py-2.5 text-sm font-medium text-[#111827] dark:text-[#E5E7EB] rounded-lg hover:bg-[#F5F6F7] dark:hover:bg-[#16201B]"
          >
            Delivery Areas
          </button>
          <button
            type="button"
            onClick={() => handleNav('basket')}
            className="text-left px-3 py-2.5 text-sm font-medium text-[#111827] dark:text-[#E5E7EB] rounded-lg hover:bg-[#F5F6F7] dark:hover:bg-[#16201B]"
          >
            Build Your Own Basket
          </button>
          <button
            type="button"
            onClick={() => handleNav('orders')}
            className="text-left px-3 py-2.5 text-sm font-medium text-[#111827] dark:text-[#E5E7EB] rounded-lg hover:bg-[#F5F6F7] dark:hover:bg-[#16201B]"
          >
            My Orders
          </button>
          <button
            type="button"
            onClick={() => handleNav('addresses')}
            className="text-left px-3 py-2.5 text-sm font-medium text-[#111827] dark:text-[#E5E7EB] rounded-lg hover:bg-[#F5F6F7] dark:hover:bg-[#16201B]"
          >
            My Addresses
          </button>
          {showAdminNav && (
            <button
              type="button"
              onClick={() => handleNav('admin')}
              className="text-left px-3 py-2.5 text-sm font-semibold text-[#0C831F] dark:text-[#4ADE80] rounded-lg hover:bg-[#F5F6F7] dark:hover:bg-[#16201B]"
            >
              Admin Dashboard
            </button>
          )}
          {(onToggleSnow || onToggleAnimations || onToggleIdleMusic) && (
            <div className="mt-1 pt-2 border-t border-[#E5E7EB] dark:border-[#223027] flex flex-col gap-0.5">
              <p className="px-3 py-1 text-[11px] font-semibold uppercase tracking-wide text-[#6B7280] dark:text-[#9CA3AF]">
                Effects & Sound
              </p>
              {onToggleSnow && (
                <button
                  type="button"
                  data-idle-control="true"
                  onClick={onToggleSnow}
                  aria-pressed={snowEnabled}
                  className="flex items-center justify-between px-3 py-2.5 text-sm font-medium text-[#111827] dark:text-[#E5E7EB] rounded-lg hover:bg-[#F5F6F7] dark:hover:bg-[#16201B] cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2.5">
                    <Snowflake
                      className={`w-4 h-4 ${
                        snowEnabled ? 'text-[#0284C7] dark:text-[#7DD3FC]' : 'text-[#6B7280] dark:text-[#9CA3AF]'
                      }`}
                      aria-hidden="true"
                    />
                    <span>Background Effects</span>
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-md text-xs font-bold tracking-wide ${
                      snowEnabled
                        ? 'bg-[#DCFCE7] text-[#15803D] dark:bg-[#132E1E] dark:text-[#4ADE80]'
                        : 'bg-[#F3F4F6] text-[#6B7280] dark:bg-[#223027] dark:text-[#9CA3AF]'
                    }`}
                  >
                    {snowEnabled ? 'ON' : 'OFF'}
                  </span>
                </button>
              )}
              {onToggleAnimations && (
                <button
                  type="button"
                  data-idle-control="true"
                  onClick={onToggleAnimations}
                  aria-pressed={animationsEnabled}
                  className="flex items-center justify-between px-3 py-2.5 text-sm font-medium text-[#111827] dark:text-[#E5E7EB] rounded-lg hover:bg-[#F5F6F7] dark:hover:bg-[#16201B] cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2.5">
                    <Sparkles
                      className={`w-4 h-4 ${
                        animationsEnabled ? 'text-[#0C831F] dark:text-[#4ADE80]' : 'text-[#6B7280] dark:text-[#9CA3AF]'
                      }`}
                      aria-hidden="true"
                    />
                    <span>Cartoon Animations</span>
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-md text-xs font-bold tracking-wide ${
                      animationsEnabled
                        ? 'bg-[#DCFCE7] text-[#15803D] dark:bg-[#132E1E] dark:text-[#4ADE80]'
                        : 'bg-[#F3F4F6] text-[#6B7280] dark:bg-[#223027] dark:text-[#9CA3AF]'
                    }`}
                  >
                    {animationsEnabled ? 'ON' : 'OFF'}
                  </span>
                </button>
              )}
              {onToggleIdleMusic && (
                <button
                  type="button"
                  data-idle-control="true"
                  onClick={onToggleIdleMusic}
                  aria-pressed={idleMusicEnabled}
                  className="flex items-center justify-between px-3 py-2.5 text-sm font-medium text-[#111827] dark:text-[#E5E7EB] rounded-lg hover:bg-[#F5F6F7] dark:hover:bg-[#16201B] cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2.5">
                    {idleMusicEnabled ? (
                      <Volume2 className="w-4 h-4 text-[#0C831F] dark:text-[#4ADE80]" aria-hidden="true" />
                    ) : (
                      <VolumeX className="w-4 h-4 text-[#6B7280] dark:text-[#9CA3AF]" aria-hidden="true" />
                    )}
                    <span>Animation Sound</span>
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-md text-xs font-bold tracking-wide ${
                      idleMusicEnabled
                        ? 'bg-[#DCFCE7] text-[#15803D] dark:bg-[#132E1E] dark:text-[#4ADE80]'
                        : 'bg-[#F3F4F6] text-[#6B7280] dark:bg-[#223027] dark:text-[#9CA3AF]'
                    }`}
                  >
                    {idleMusicEnabled ? 'ON' : 'OFF'}
                  </span>
                </button>
              )}
            </div>
          )}
          <div className="mt-1 pt-2 border-t border-[#E5E7EB] dark:border-[#223027]">
            {user ? (
              <div className="flex items-center justify-between gap-2 px-3 py-2">
                <div className="flex items-center gap-2 min-w-0">
                  <UserIcon className="w-4 h-4 text-[#0C831F] dark:text-[#4ADE80] shrink-0" />
                  <span className="text-xs text-[#4B5563] dark:text-[#9CA3AF] truncate">
                    {user.displayName || user.email}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    setMobileMenuOpen(false);
                    await signOutUser();
                  }}
                  className="text-xs font-semibold text-[#DC2626] dark:text-[#F87171] whitespace-nowrap shrink-0 cursor-pointer"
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
                className="w-full text-left px-3 py-2.5 text-sm font-semibold text-[#0C831F] dark:text-[#4ADE80] rounded-lg hover:bg-[#F5F6F7] dark:hover:bg-[#16201B] inline-flex items-center gap-2"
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
        className="h-[2px] w-full bg-[#0C831F] dark:bg-[#4ADE80] origin-left pointer-events-none transition-transform duration-75"
      />
    </header>
  );
}
