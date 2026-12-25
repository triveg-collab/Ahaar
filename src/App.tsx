import { useEffect, useState } from 'react';
import { ArrowUp } from 'lucide-react';
import { AdminDashboard } from './components/AdminDashboard.tsx';
import { AuthModal } from './components/AuthModal.tsx';
import { CartDrawer } from './components/CartDrawer.tsx';
import { CartPopBar } from './components/CartPopBar.tsx';
import { CheckoutView } from './components/CheckoutView.tsx';
import { CustomBasketView } from './components/CustomBasketView.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { ScreenIdleOverlay, WinterSnowCanvas } from './components/IdlePixelCanvas.tsx';
import { MyAddressesView } from './components/MyAddressesView.tsx';
import { MyOrdersView } from './components/MyOrdersView.tsx';
import { Navbar, type AppView } from './components/Navbar.tsx';
import { OrderConfirmationView } from './components/OrderConfirmationView.tsx';
import { StorefrontView } from './components/StorefrontView.tsx';
import { StoreProvider, useStore } from './context/StoreContext.tsx';
import { ThemeProvider } from './context/ThemeContext.tsx';
import { useIdleState } from './hooks/useIdleState.ts';
import type { Order } from './types/ahar.ts';

function getInitialViewFromUrl(): AppView {
  if (typeof window === 'undefined') return 'store';
  const path = window.location.pathname.toLowerCase();
  const hash = window.location.hash.toLowerCase();
  if (path === '/admin' || path === '/admin/' || hash === '#admin') {
    return 'admin';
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
      className="animate-toast-pop fixed bottom-20 md:bottom-5 left-4 z-30 w-10 h-10 rounded-full bg-white dark:bg-[#1A251F] border border-[#E5E7EB] dark:border-[#2C3E33] text-[#111827] dark:text-[#E5E7EB] hover:border-[#0C831F] dark:hover:border-[#22C55E] hover:text-[#0C831F] dark:hover:text-[#4ADE80] shadow-md flex items-center justify-center transition-colors cursor-pointer"
    >
      <ArrowUp className="w-4 h-4" aria-hidden="true" />
    </button>
  );
}

function AhaarAppShell() {
  const [activeView, setActiveView] = useState<AppView>(getInitialViewFromUrl);
  const {
    confirmedOrder,
    setConfirmedOrder,
    isAuthModalOpen,
    setIsAuthModalOpen,
    isCartOpen,
  } = useStore();

  const idleState = useIdleState({
    timeoutMs: 4000,
    active: activeView === 'store' && !isAuthModalOpen && !isCartOpen,
  });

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
      view === 'admin'
        ? '/admin'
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

  const showFloatingCartBar =
    activeView !== 'checkout' && activeView !== 'confirmation';

  return (
    <div className="min-h-screen bg-[#F5F6F7] dark:bg-[#0B110E] text-[#111827] dark:text-[#F3F4F6] flex flex-col transition-colors duration-200">
      <Navbar
        activeView={activeView}
        onNavigate={handleNavigate}
        idleMusicEnabled={idleState.musicEnabled}
        onToggleIdleMusic={idleState.toggleMusicEnabled}
        snowEnabled={idleState.snowEnabled}
        onToggleSnow={idleState.toggleSnowEnabled}
        animationsEnabled={idleState.animationsEnabled}
        onToggleAnimations={idleState.toggleAnimationsEnabled}
        onPreviewIdle={idleState.triggerPreview}
      />

      <main className="flex-1">
        {activeView === 'store' && (
          <StorefrontView
            onOpenAdmin={() => handleNavigate('admin')}
            onOpenOrders={() => handleNavigate('orders')}
            onOpenBasket={() => handleNavigate('basket')}
            isIdle={idleState.isIdle}
            sceneIndex={idleState.sceneIndex}
            idleFxEnabled={idleState.fxEnabled}
            idleMusicEnabled={idleState.musicEnabled}
            onPreviewIdle={idleState.triggerPreview}
            onDismissIdle={idleState.dismissIdle}
            onToggleIdleMusic={idleState.toggleMusicEnabled}
          />
        )}

        {activeView === 'checkout' && (
          <CheckoutView
            onBackToShop={() => handleNavigate('store', 'catalog')}
            onOrderConfirmed={handleOrderConfirmed}
            onOpenAddresses={() => handleNavigate('addresses')}
          />
        )}

        {activeView === 'confirmation' && confirmedOrder && (
          <OrderConfirmationView
            order={confirmedOrder}
            onContinueShopping={() => handleNavigate('store', 'catalog')}
            onViewOrders={() => handleNavigate('orders')}
          />
        )}

        {activeView === 'confirmation' && !confirmedOrder && (
          <StorefrontView
            onOpenAdmin={() => handleNavigate('admin')}
            onOpenOrders={() => handleNavigate('orders')}
            onOpenBasket={() => handleNavigate('basket')}
            isIdle={false}
            sceneIndex={idleState.sceneIndex}
            idleFxEnabled={idleState.fxEnabled}
            idleMusicEnabled={idleState.musicEnabled}
            onPreviewIdle={idleState.triggerPreview}
            onDismissIdle={idleState.dismissIdle}
            onToggleIdleMusic={idleState.toggleMusicEnabled}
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

        {activeView === 'admin' && <AdminDashboard />}
      </main>

      {showFloatingCartBar && <CartPopBar />}
      <BackToTopButton />

      <WinterSnowCanvas
        enabled={idleState.snowEnabled}
        intensify={idleState.isIdle}
      />

      {activeView === 'store' && (
        <ScreenIdleOverlay
          visible={idleState.isIdle}
          sceneIndex={idleState.sceneIndex}
          onDismiss={idleState.dismissIdle}
          onSceneComplete={idleState.advanceScene}
          musicEnabled={idleState.musicEnabled}
          onToggleMusic={idleState.toggleMusicEnabled}
          snowEnabled={idleState.snowEnabled}
          onToggleSnow={idleState.toggleSnowEnabled}
          onDisableAnimations={idleState.toggleAnimationsEnabled}
        />
      )}

      <CartDrawer onProceedToCheckout={() => handleNavigate('checkout')} />

      <AuthModal
        isOpen={isAuthModalOpen}
        onClose={() => setIsAuthModalOpen(false)}
        onViewOrders={() => handleNavigate('orders')}
        onViewAddresses={() => handleNavigate('addresses')}
        onOpenAdmin={() => handleNavigate('admin')}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <StoreProvider>
          <AhaarAppShell />
        </StoreProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
