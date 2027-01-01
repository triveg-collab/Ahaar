import { useState, type ReactNode } from 'react';
import {
  Bell,
  Leaf,
  LogOut,
  Menu,
  Moon,
  Store,
  Sun,
  X,
} from 'lucide-react';
import { useTheme } from '../../context/ThemeContext.tsx';
import { AhaarMark } from '../AhaarMark.tsx';

export interface DashboardNavItem {
  id: string;
  label: string;
  icon: ReactNode;
  badge?: number;
  group?: string;
}

interface DashboardLayoutProps {
  portalLabel: string;
  roleLabel: string;
  userName: string;
  userEmail: string;
  userPhotoUrl?: string | null;
  navItems: DashboardNavItem[];
  activeTab: string;
  onSelectTab: (tabId: string) => void;
  pageTitle: string;
  pageSubtitle?: string;
  headerActions?: ReactNode;
  unreadCount?: number;
  onOpenNotifications?: () => void;
  onGoToStore?: () => void;
  onSignOut: () => void;
  children: ReactNode;
}

export function DashboardLayout({
  portalLabel,
  roleLabel,
  userName,
  userEmail,
  userPhotoUrl,
  navItems,
  activeTab,
  onSelectTab,
  pageTitle,
  pageSubtitle,
  headerActions,
  unreadCount = 0,
  onOpenNotifications,
  onGoToStore,
  onSignOut,
  children,
}: DashboardLayoutProps) {
  const { theme, isDark, isCalm, toggleTheme } = useTheme();
  const [mobileOpen, setMobileOpen] = useState(false);

  const groupedItems = navItems.reduce<{ group: string; items: DashboardNavItem[] }[]>(
    (acc, item) => {
      const group = item.group || '';
      const existing = acc.find((entry) => entry.group === group);
      if (existing) {
        existing.items.push(item);
      } else {
        acc.push({ group, items: [item] });
      }
      return acc;
    },
    [],
  );

  const handleSelect = (tabId: string) => {
    setMobileOpen(false);
    onSelectTab(tabId);
  };

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full">
      {/* Brand Lockup */}
      <div className="h-16 px-5 flex items-center justify-between border-b border-[#DAE4DC] dark:border-[#24382A] shrink-0">
        <button
          type="button"
          onClick={() => (onGoToStore ? onGoToStore() : handleSelect(navItems[0]?.id || 'overview'))}
          className="inline-flex items-center gap-2.5 cursor-pointer min-w-0"
        >
          <AhaarMark className="w-8 h-8 shrink-0" />
          <div className="text-left min-w-0">
            <span className="block font-display text-lg font-semibold leading-none text-[#134A28] dark:text-[#ECF5EF] tracking-[0.01em] truncate">
              AHAAR
            </span>
            <span className="block text-[11px] font-medium text-[#5B7262] dark:text-[#99BBA6] mt-0.5 truncate">
              {portalLabel}
            </span>
          </div>
        </button>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          aria-label="Close navigation"
          className="lg:hidden p-2 rounded-lg text-[#4B6152] dark:text-[#99BBA6] hover:bg-[#EDF3EE] dark:hover:bg-[#1A291F] cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Navigation List */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5" aria-label={portalLabel}>
        {groupedItems.map((section, idx) => (
          <div key={section.group || idx} className="space-y-1">
            {section.group && (
              <p className="px-3 pb-1 text-[11px] font-semibold tracking-wide text-[#6B8071] dark:text-[#7E9E89]">
                {section.group}
              </p>
            )}
            {section.items.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelect(item.id)}
                  aria-current={active ? 'page' : undefined}
                  className={`w-full flex items-center justify-between gap-2.5 px-3 py-2.5 min-h-[42px] rounded-lg text-[13.5px] transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-[#134A28] dark:bg-[#1D6F41] text-white font-semibold'
                      : 'text-[#3B5242] dark:text-[#B4D0BE] hover:bg-[#EBF2EC] dark:hover:bg-[#16271C] font-medium'
                  }`}
                >
                  <span className="inline-flex items-center gap-2.5 min-w-0 truncate">
                    <span className="shrink-0 w-4 h-4 flex items-center justify-center">
                      {item.icon}
                    </span>
                    <span className="truncate">{item.label}</span>
                  </span>
                  {typeof item.badge === 'number' && item.badge > 0 && (
                    <span
                      className={`font-mono text-[11px] font-semibold tabular-nums px-1.5 py-0.5 rounded-md shrink-0 ${
                        active
                          ? 'bg-white/20 text-white'
                          : 'bg-[#E3ECE5] dark:bg-[#1F3A2B] text-[#134A28] dark:text-[#6BD496]'
                      }`}
                    >
                      {item.badge > 99 ? '99+' : item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        ))}
      </nav>

      {/* Bottom Profile & Store Switcher */}
      <div className="p-3 border-t border-[#DAE4DC] dark:border-[#24382A] space-y-2 shrink-0">
        {onGoToStore && (
          <button
            type="button"
            onClick={onGoToStore}
            className="w-full flex items-center gap-2.5 px-3 py-2 min-h-[40px] rounded-lg text-xs font-semibold text-[#134A28] dark:text-[#6BD496] hover:bg-[#EBF2EC] dark:hover:bg-[#16271C] transition-colors cursor-pointer"
          >
            <Store className="w-4 h-4 shrink-0" />
            <span>Back to Storefront</span>
          </button>
        )}

        <div className="flex items-center gap-2.5 px-2.5 py-2 rounded-lg bg-[#F3F7F4] dark:bg-[#142319] border border-[#E2EAE3] dark:border-[#1F3A2B]">
          {userPhotoUrl ? (
            <img
              src={userPhotoUrl}
              alt={userName}
              referrerPolicy="no-referrer"
              className="w-8 h-8 rounded-full object-cover shrink-0"
            />
          ) : (
            <span className="w-8 h-8 rounded-full bg-[#134A28] dark:bg-[#1D6F41] text-white text-xs font-semibold flex items-center justify-center shrink-0">
              {(userName || userEmail || 'U').charAt(0).toUpperCase()}
            </span>
          )}
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-[#132218] dark:text-[#ECF5EF] truncate">
              {userName || 'AHAAR User'}
            </p>
            <p className="text-[11px] text-[#5B7262] dark:text-[#99BBA6] truncate">
              {roleLabel}
            </p>
          </div>
          <button
            type="button"
            onClick={onSignOut}
            aria-label="Sign out"
            title="Sign out"
            className="p-1.5 rounded-md text-[#B42318] dark:text-[#F97066] hover:bg-[#FEF3F2] dark:hover:bg-[#2C1616] cursor-pointer shrink-0"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#F6F8F5] dark:bg-[#0D140F] text-[#132218] dark:text-[#ECF5EF]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-[248px] lg:shrink-0 lg:sticky lg:top-0 lg:h-screen bg-white dark:bg-[#101A13] border-r border-[#DAE4DC] dark:border-[#24382A]">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Drawer Overlay */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-[1px]"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-[272px] max-w-[85vw] bg-white dark:bg-[#101A13] border-r border-[#DAE4DC] dark:border-[#24382A] h-full shadow-2xl">
            {renderSidebarContent()}
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Header */}
        <header className="sticky top-0 z-30 h-16 px-4 sm:px-6 lg:px-8 bg-white dark:bg-[#101A13] border-b border-[#DAE4DC] dark:border-[#24382A] flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open sidebar menu"
              className="lg:hidden inline-flex items-center justify-center w-10 h-10 rounded-lg border border-[#DAE4DC] dark:border-[#24382A] text-[#132218] dark:text-[#ECF5EF] cursor-pointer shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-[11px] text-[#5B7262] dark:text-[#99BBA6] whitespace-nowrap">
                <span>{portalLabel}</span>
                <span aria-hidden="true">/</span>
                <span className="truncate font-medium text-[#132218] dark:text-[#ECF5EF]">
                  {pageTitle}
                </span>
              </div>
              <h1 className="text-base sm:text-lg font-semibold text-[#132218] dark:text-[#ECF5EF] truncate leading-tight">
                {pageTitle}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {headerActions}

            {onOpenNotifications && (
              <button
                type="button"
                onClick={onOpenNotifications}
                aria-label="Open notifications"
                className="relative inline-flex items-center justify-center w-10 h-10 rounded-lg border border-[#DAE4DC] dark:border-[#24382A] text-[#132218] dark:text-[#ECF5EF] hover:border-[#134A28] dark:hover:border-[#6BD496] bg-white dark:bg-[#141E17] cursor-pointer shrink-0"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#B42318] text-white font-mono text-[10px] font-bold flex items-center justify-center tabular-nums">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>
            )}

            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle color theme"
              title={`Theme: ${theme === 'calm' ? 'Dark Green' : theme === 'dark' ? 'Dark' : 'Light'}`}
              className="inline-flex items-center justify-center w-10 h-10 rounded-lg border border-[#DAE4DC] dark:border-[#24382A] text-[#134A28] dark:text-[#6BD496] hover:border-[#134A28] dark:hover:border-[#6BD496] bg-white dark:bg-[#141E17] cursor-pointer shrink-0"
            >
              {isDark ? (
                <Moon className="w-4 h-4" />
              ) : isCalm ? (
                <Leaf className="w-4 h-4" />
              ) : (
                <Sun className="w-4 h-4" />
              )}
            </button>
          </div>
        </header>

        {/* Main Workspace Body */}
        <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6">
          {pageSubtitle && (
            <p className="text-sm text-[#5B7262] dark:text-[#99BBA6] mb-5">
              {pageSubtitle}
            </p>
          )}
          {children}
        </main>
      </div>
    </div>
  );
}
