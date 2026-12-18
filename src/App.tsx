import { useEffect, useState } from 'react';
import { AdminDashboard } from './components/AdminDashboard.tsx';
import { AuthModal } from './components/AuthModal.tsx';
import { CartDrawer } from './components/CartDrawer.tsx';
import { CartPopBar } from './components/CartPopBar.tsx';
import { CheckoutView } from './components/CheckoutView.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { MyOrdersView } from './components/MyOrdersView.tsx';
import { Navbar, type AppView } from './components/Navbar.tsx';
import { OrderConfirmationView } from './components/OrderConfirmationView.tsx';
import { StorefrontView } from './components/StorefrontView.tsx';
import { StoreProvider, useStore } from './context/StoreContext.tsx';
import type { Order } from './types/ahar.ts';

function getInitialViewFromUrl(): AppView {
  if (typeof window === 'undefined') return 'store';
  const path = window.location.pathname.toLowerCase();
  const hash = window.location.hash.toLowerCase();
  if (path === '/admin' || path === '/admin/' || hash === '#admin') {
    return 'admin';
  }
  return 'store';
}

function AhaarAppShell() {
  const [activeView, setActiveView] = useState<AppView>(getInitialViewFromUrl);
  const {
    confirmedOrder,
    setConfirmedOrder,
    isAuthModalOpen,
    setIsAuthModalOpen,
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
    const targetPath = view === 'admin' ? '/admin' : '/';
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
    <div className="min-h-screen bg-[#FAFBF9] text-[#142419] flex flex-col">
      <Navbar activeView={activeView} onNavigate={handleNavigate} />

      <main className="flex-1">
        {activeView === 'store' && (
          <StorefrontView
            onOpenAdmin={() => handleNavigate('admin')}
            onOpenOrders={() => handleNavigate('orders')}
          />
        )}

        {activeView === 'checkout' && (
          <CheckoutView
            onBackToShop={() => handleNavigate('store', 'catalog')}
            onOrderConfirmed={handleOrderConfirmed}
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
          />
        )}

        {activeView === 'orders' && (
          <MyOrdersView onBackToShop={() => handleNavigate('store', 'catalog')} />
        )}

        {activeView === 'admin' && <AdminDashboard />}
      </main>

      {showFloatingCartBar && <CartPopBar />}

      <CartDrawer onProceedToCheckout={() => handleNavigate('checkout')} />

      <AuthModal
        isOpen={isAuthModalOpen}
        onClose={() => setIsAuthModalOpen(false)}
        onViewOrders={() => handleNavigate('orders')}
        onOpenAdmin={() => handleNavigate('admin')}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <StoreProvider>
        <AhaarAppShell />
      </StoreProvider>
    </ErrorBoundary>
  );
}
