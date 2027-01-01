import { useEffect, useState } from 'react';
import { APIProvider } from '@vis.gl/react-google-maps';
import { ArrowUp } from 'lucide-react';
import { AdminDashboard } from './components/AdminDashboard.tsx';
import { AuthModal } from './components/AuthModal.tsx';
import { CartDrawer } from './components/CartDrawer.tsx';
import { CartPopBar } from './components/CartPopBar.tsx';
import { CheckoutView } from './components/CheckoutView.tsx';
import { CustomerDashboard } from './components/customer/CustomerDashboard.tsx';
import { CustomBasketView } from './components/CustomBasketView.tsx';
import { AccessGuard, UnauthorizedView } from './components/dashboard/AccessGuard.tsx';
import { DeliveryPartnerDashboard } from './components/delivery/DeliveryPartnerDashboard.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { MobileBottomNav } from './components/MobileBottomNav.tsx';
import { MyAddressesView } from './components/MyAddressesView.tsx';
import { MyOrdersView } from './components/MyOrdersView.tsx';
import { Navbar, type AppView } from './components/Navbar.tsx';
import { OrderConfirmationView } from './components/OrderConfirmationView.tsx';
import { SplashScreen } from './components/SplashScreen.tsx';
import { StorefrontView } from './components/StorefrontView.tsx';
import { StoreProvider, useStore } from './context/StoreContext.tsx';
import { ThemeProvider } from './context/ThemeContext.tsx';
import type { Order, UserRole } from './types/ahar.ts';

function getInitialViewFromUrl(): AppView {
  if (typeof window === 'undefined') return 'store';
  const path = window.location.pathname.toLowerCase();
  const hash = window.location.hash.toLowerCase();
  if (path === '/fresh' || path === '/fresh/' || hash === '#fresh') {
    return 'fresh';
  }
  if (path === '/combos' || path === '/combos/' || hash === '#combos') {
    return 'combos';
  }
  if (path === '/recipes' || path === '/recipes/' || hash === '#recipes') {
    return 'recipes';
  }
  if (path === '/admin' || path === '/admin/' || hash === '#admin') {
    return 'admin';
  }
  if (path === '/account' || path === '/account/' || hash === '#account') {
    return 'account';
  }
  if (path === '/delivery' || path === '/delivery/' || hash === '#delivery') {
    return 'delivery';
  }
  if (path === '/unauthorized' || path === '/unauthorized/' || hash === '#unauthorized') {
    return 'unauthorized';
  }
  if (path === '/orders' || path === '/orders/' || hash === '#orders') {
    return 'orders';
  }
  if (path === '/addresses' || path === '/addresses/' || hash === '#addresses') {
    return 'addresses';
  }
  if (path === '/basket' || path === '/basket/' || hash === '#basket') {
    return 'basket';
  }
  return 'store';
}

function BackToTopButton() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const onScroll = () => setVisible(window.scrollY > 600);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  if (!visible) return null;

  return (
    <button
      type="button"
      onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
      aria-label="Scroll back to top"
      title="Back to top"
      className="hidden md:flex animate-toast-pop fixed bottom-5 left-4 z-30 w-10 h-10 rounded-full bg-white dark:bg-[#141E17] border border-[#DAE4DC] dark:border-[#24382A] text-[#132218] dark:text-[#ECF5EF] hover:border-[#134A28] dark:hover:border-[#6BD496] hover:text-[#134A28] dark:hover:text-[#6BD496] shadow-md items-center justify-center transition-colors cursor-pointer"
    >
      <ArrowUp className="w-4 h-4" aria-hidden="true" />
    </button>
  );
}

function AhaarAppShell() {
  const [activeView, setActiveView] = useState<AppView>(getInitialViewFromUrl);
  const {
    user,
    role,
    confirmedOrder,
    setConfirmedOrder,
    isAuthModalOpen,
    setIsAuthModalOpen,
    signOutUser,
  } = useStore();

  useEffect(() => {
    const onPopState = () => {
      setActiveView(getInitialViewFromUrl());
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const handleNavigate = (view: AppView, sectionId?: string) => {
    setActiveView(view);
    const targetPath =
      view === 'fresh'
        ? '/fresh'
        : view === 'combos'
          ? '/combos'
          : view === 'recipes'
            ? '/recipes'
            : view === 'admin'
              ? '/admin'
              : view === 'account'
                ? '/account'
                : view === 'delivery'
                  ? '/delivery'
                  : view === 'unauthorized'
                    ? '/unauthorized'
                    : view === 'orders'
                      ? '/orders'
                      : view === 'addresses'
                        ? '/addresses'
                        : view === 'basket'
                          ? '/basket'
                          : '/';
    if (window.location.pathname !== targetPath) {
      window.history.pushState({}, '', targetPath);
    }
    if (view === 'store' && sectionId) {
      requestAnimationFrame(() => {
        const el = document.getElementById(sectionId);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth' });
        } else {
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }
      });
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleOrderConfirmed = (order: Order) => {
    setConfirmedOrder(order);
    setActiveView('confirmation');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleGoToRoleHome = (nextRole: UserRole) => {
    if (nextRole === 'ADMIN') handleNavigate('admin');
    else if (nextRole === 'DELIVERY_PARTNER') handleNavigate('delivery');
    else handleNavigate('account');
  };

  const isStandaloneDashboard =
    activeView === 'account' || activeView === 'admin' || activeView === 'delivery';

  const showFloatingCartBar =
    !isStandaloneDashboard && activeView !== 'checkout' && activeView !== 'confirmation';

  return (
    <div className="relative min-h-screen bg-[#F6F8F5] dark:bg-[#0D140F] calm:bg-[#071810] text-[#132218] dark:text-[#F1F6F2] calm:text-[#ECF5EF] flex flex-col transition-colors duration-200">
      {!isStandaloneDashboard && (
        <Navbar activeView={activeView} onNavigate={handleNavigate} />
      )}

      <main className="flex-1">
        {(activeView === 'store' ||
          activeView === 'fresh' ||
          activeView === 'combos' ||
          activeView === 'recipes') && (
          <StorefrontView
            page={activeView === 'store' ? 'home' : activeView}
            onNavigatePage={(p) =>
              handleNavigate(p === 'home' ? 'store' : p)
            }
            onOpenAdmin={() => handleNavigate('admin')}
            onOpenOrders={() => handleNavigate('orders')}
            onOpenBasket={() => handleNavigate('basket')}
          />
        )}

        {activeView === 'checkout' && (
          <CheckoutView
            onBackToShop={() => handleNavigate('fresh')}
            onOrderConfirmed={handleOrderConfirmed}
            onOpenAddresses={() => handleNavigate('addresses')}
          />
        )}

        {activeView === 'confirmation' && confirmedOrder && (
          <OrderConfirmationView
            order={confirmedOrder}
            onContinueShopping={() => handleNavigate('fresh')}
            onViewOrders={() => handleNavigate('orders')}
          />
        )}

        {activeView === 'confirmation' && !confirmedOrder && (
          <StorefrontView
            onOpenAdmin={() => handleNavigate('admin')}
            onOpenOrders={() => handleNavigate('orders')}
            onOpenBasket={() => handleNavigate('basket')}
          />
        )}

        {activeView === 'orders' && (
          <MyOrdersView onBackToShop={() => handleNavigate('store', 'catalog')} />
        )}

        {activeView === 'addresses' && (
          <MyAddressesView
            onBackToShop={() => handleNavigate('store', 'catalog')}
            onProceedToCheckout={() => handleNavigate('checkout')}
          />
        )}

        {activeView === 'basket' && (
          <CustomBasketView onBackToShop={() => handleNavigate('store', 'catalog')} />
        )}

        {activeView === 'account' && (
          <AccessGuard
            allowedRoles={['CUSTOMER', 'ADMIN']}
            portalTitle="My Account Dashboard"
            onGoHome={() => handleNavigate('store')}
            onGoToRoleHome={handleGoToRoleHome}
          >
            <CustomerDashboard
              onBackToStore={() => handleNavigate('store')}
              onGoToCheckout={() => handleNavigate('checkout')}
            />
          </AccessGuard>
        )}

        {activeView === 'delivery' && (
          <AccessGuard
            allowedRoles={['DELIVERY_PARTNER']}
            portalTitle="Delivery Partner Portal"
            onGoHome={() => handleNavigate('store')}
            onGoToRoleHome={handleGoToRoleHome}
          >
            <DeliveryPartnerDashboard onBackToStore={() => handleNavigate('store')} />
          </AccessGuard>
        )}

        {activeView === 'admin' && (
          <AccessGuard
            allowedRoles={['ADMIN']}
            portalTitle="Admin Console"
            onGoHome={() => handleNavigate('store')}
            onGoToRoleHome={handleGoToRoleHome}
          >
            <AdminDashboard onBackToStore={() => handleNavigate('store')} />
          </AccessGuard>
        )}

        {activeView === 'unauthorized' && (
          <UnauthorizedView
            portalTitle="that portal"
            currentRole={role}
            email={user?.email || ''}
            onGoHome={() => handleNavigate('store')}
            onGoToRoleHome={handleGoToRoleHome}
            onSignOut={() => void signOutUser()}
          />
        )}
      </main>

      {showFloatingCartBar && <CartPopBar />}
      {showFloatingCartBar && (
        <MobileBottomNav activeView={activeView} onNavigate={handleNavigate} />
      )}
      {!isStandaloneDashboard && <BackToTopButton />}

      <CartDrawer onProceedToCheckout={() => handleNavigate('checkout')} />

      <AuthModal
        isOpen={isAuthModalOpen}
        onClose={() => setIsAuthModalOpen(false)}
        onViewOrders={() => handleNavigate('orders')}
        onViewAddresses={() => handleNavigate('addresses')}
        onOpenAccount={() => handleNavigate('account')}
        onOpenDelivery={() => handleNavigate('delivery')}
        onOpenAdmin={() => handleNavigate('admin')}
      />
    </div>
  );
}

const GOOGLE_MAPS_API_KEY = String(import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '').trim();

function MapsQuotaBanner() {
  const [quotaExceeded, setQuotaExceeded] = useState(false);

  useEffect(() => {
    const onQuotaExceeded = () => setQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
  }, []);

  if (!quotaExceeded) return null;

  return (
    <div
      role="status"
      className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm"
    >
      <span>
        Google Maps Platform quota reached. If you are the app owner, visit{' '}
        <a
          href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
          target="_blank"
          rel="noopener noreferrer"
          className="underline font-semibold text-amber-950 hover:text-amber-800"
        >
          maps developer site
        </a>{' '}
        for instructions to update your account.
      </span>
    </div>
  );
}

export default function App() {
  const [showSplash, setShowSplash] = useState(true);

  const shell = (
    <>
      {showSplash && (
        <SplashScreen durationMs={1900} onComplete={() => setShowSplash(false)} />
      )}
      <MapsQuotaBanner />
      <AhaarAppShell />
    </>
  );

  return (
    <ErrorBoundary>
      <ThemeProvider>
        <StoreProvider>
          {GOOGLE_MAPS_API_KEY ? (
            <APIProvider apiKey={GOOGLE_MAPS_API_KEY} language="en" region="IN" libraries={['marker']}>
              {shell}
            </APIProvider>
          ) : (
            shell
          )}
        </StoreProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
