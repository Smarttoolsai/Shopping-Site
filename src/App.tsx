import React, { Suspense, lazy } from 'react';
import { Analytics } from '@vercel/analytics/react';
import { StoreProvider, useStore } from './context/StoreContext';
import { LanguageProvider, useLanguage } from './context/LanguageContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Header } from './components/Header';
import { Footer } from './components/Footer';
import { FloatingWhatsApp } from './components/FloatingWhatsApp';
import { QuickViewModal } from './components/QuickViewModal';
import { ToastContainer } from './components/ToastContainer';
import { HomePage } from './pages/HomePage';
import { CatalogPage } from './pages/CatalogPage';
import { ProductDetailPage } from './pages/ProductDetailPage';
import { CartPage } from './pages/CartPage';
import { CheckoutPage } from './pages/CheckoutPage';
import { OrderConfirmationPage } from './pages/OrderConfirmationPage';
import { OrderTrackingPage } from './pages/OrderTrackingPage';
import { AccountPage } from './pages/AccountPage';
import type { InfoPageKind } from './pages/InfoPolicyPage';

const AdminDashboardPage = lazy(() =>
  import('./pages/AdminDashboardPage').then((m) => ({ default: m.AdminDashboardPage }))
);
const ContactPage = lazy(() =>
  import('./pages/ContactPage').then((m) => ({ default: m.ContactPage }))
);
const BlogPage = lazy(() =>
  import('./pages/BlogPage').then((m) => ({ default: m.BlogPage }))
);
const InfoPolicyPage = lazy(() =>
  import('./pages/InfoPolicyPage').then((m) => ({ default: m.InfoPolicyPage }))
);

const RouteLoadingFallback: React.FC = () => {
  const { lang } = useLanguage();
  return (
    <div className="min-h-[50vh] flex items-center justify-center px-4 py-16">
      <div className="flex flex-col items-center gap-3 text-center">
        <div
          aria-hidden="true"
          className="w-8 h-8 rounded-full border-2 border-[#D5D9D9] border-t-[#FA8900] animate-spin"
        />
        <p className="text-sm font-medium text-[#565959]">
          {lang === 'bn' ? 'পেজ লোড হচ্ছে...' : 'Loading page...'}
        </p>
      </div>
    </div>
  );
};

const INFO_ROUTES = new Set<InfoPageKind>([
  'about',
  'faq',
  'shipping-policy',
  'return-policy',
  'privacy-policy',
  'terms',
  'cookie-policy',
]);

const AppRouter: React.FC = () => {
  const { pathname, customerToken, customerProfile, firebaseUser } = useStore();
  const clean = pathname.replace(/\/+$/, '') || '/';
  const isAuthenticated = Boolean(firebaseUser || (customerToken && customerProfile));
  const isAuthScreen =
    (clean === '/login' || clean === '/register' || clean === '/account') && !isAuthenticated;

  let page: React.ReactNode;

  if (clean === '/') {
    page = <HomePage />;
  } else if (clean === '/categories') {
    page = <CatalogPage mode="categories-dir" />;
  } else if (clean.startsWith('/category/')) {
    const slug = decodeURIComponent(clean.slice('/category/'.length));
    page =
      slug === 'ebooks' ? (
        <CatalogPage mode="categories-dir" />
      ) : (
        <CatalogPage mode="category" categorySlug={slug} />
      );
  } else if (clean === '/search') {
    page = <CatalogPage mode="search" />;
  } else if (clean === '/wishlist') {
    page = <CatalogPage mode="wishlist" />;
  } else if (clean.startsWith('/product/')) {
    const slug = clean.slice('/product/'.length);
    page = <ProductDetailPage slug={decodeURIComponent(slug)} />;
  } else if (clean === '/cart') {
    page = <CartPage />;
  } else if (clean === '/checkout') {
    page = <CheckoutPage />;
  } else if (clean === '/order-confirmation') {
    page = <OrderConfirmationPage />;
  } else if (clean === '/track-order') {
    page = <OrderTrackingPage />;
  } else if (clean === '/login') {
    page = <AccountPage initialMode="login" />;
  } else if (clean === '/register') {
    page = <AccountPage initialMode="register" />;
  } else if (clean === '/account') {
    page = <AccountPage initialMode="login" />;
  } else if (clean === '/admin') {
    page = <AdminDashboardPage />;
  } else if (clean === '/blog' || clean === '/updates') {
    page = <BlogPage />;
  } else if (clean.startsWith('/blog/')) {
    const slug = clean.slice('/blog/'.length);
    page = <BlogPage slug={decodeURIComponent(slug)} />;
  } else if (clean === '/ebooks') {
    page = <CatalogPage mode="categories-dir" />;
  } else if (clean === '/contact') {
    page = <ContactPage />;
  } else if (INFO_ROUTES.has(clean.slice(1) as InfoPageKind)) {
    page = <InfoPolicyPage kind={clean.slice(1) as InfoPageKind} />;
  } else {
    page = <HomePage />;
  }

  if (isAuthScreen) {
    return (
      <div className="h-dvh w-full overflow-hidden bg-[#131921] text-[#0F1111]">
        {page}
        <ToastContainer />
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#EAEDED] text-[#0F1111]">
      <Header />
      <div className="flex-1">
        <Suspense fallback={<RouteLoadingFallback />}>{page}</Suspense>
      </div>
      <Footer />
      {!clean.startsWith('/product/') &&
        clean !== '/cart' &&
        clean !== '/checkout' &&
        clean !== '/admin' && <FloatingWhatsApp />}
      <QuickViewModal />
      <ToastContainer />
    </div>
  );
};

export default function App() {
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = React.useState(false);

  React.useEffect(() => {
    const onQuotaExceeded = () => setMapsQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
  }, []);

  return (
    <ErrorBoundary>
      {mapsQuotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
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
      )}
      <LanguageProvider>
        <StoreProvider>
          <AppRouter />
          <Analytics />
        </StoreProvider>
      </LanguageProvider>
    </ErrorBoundary>
  );
}
