import React, { Suspense, lazy } from 'react';
import { StoreProvider, useStore } from './context/StoreContext';
import { LanguageProvider, useLanguage } from './context/LanguageContext';
import { ThemeProvider } from './context/ThemeContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Header } from './components/Header';
import { Footer } from './components/Footer';
import { FloatingWhatsApp } from './components/FloatingWhatsApp';
import { MobileBottomNav } from './components/MobileBottomNav';
import { CartDrawer } from './components/CartDrawer';
import { ScrollProgressBar } from './components/ScrollProgressBar';
import { QuickViewModal } from './components/QuickViewModal';
import { CompareBar } from './components/CompareBar';
import { ToastContainer } from './components/ToastContainer';
import { OfflineIndicator } from './components/OfflineIndicator';
import { initAnalytics, trackPageView } from './utils/analytics';
import { HomePage } from './pages/HomePage';
import { CatalogPage } from './pages/CatalogPage';
import { ProductDetailPage } from './pages/ProductDetailPage';
import type { InfoPageKind } from './pages/InfoPolicyPage';

const CartPage = lazy(() =>
  import('./pages/CartPage').then((m) => ({ default: m.CartPage }))
);
const CheckoutPage = lazy(() =>
  import('./pages/CheckoutPage').then((m) => ({ default: m.CheckoutPage }))
);
const OrderConfirmationPage = lazy(() =>
  import('./pages/OrderConfirmationPage').then((m) => ({ default: m.OrderConfirmationPage }))
);
const OrderTrackingPage = lazy(() =>
  import('./pages/OrderTrackingPage').then((m) => ({ default: m.OrderTrackingPage }))
);
const AccountPage = lazy(() =>
  import('./pages/AccountPage').then((m) => ({ default: m.AccountPage }))
);
const NotFoundPage = lazy(() =>
  import('./pages/NotFoundPage').then((m) => ({ default: m.NotFoundPage }))
);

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
const CollectionsPage = lazy(() =>
  import('./pages/CollectionsPage').then((m) => ({ default: m.CollectionsPage }))
);
const DealsPage = lazy(() =>
  import('./pages/DealsPage').then((m) => ({ default: m.DealsPage }))
);
const SitemapPage = lazy(() =>
  import('./pages/SitemapPage').then((m) => ({ default: m.SitemapPage }))
);
const EbookReaderPage = lazy(() =>
  import('./pages/EbookReaderPage').then((m) => ({ default: m.EbookReaderPage }))
);
const SubscriptionPage = lazy(() =>
  import('./pages/SubscriptionPage').then((m) => ({ default: m.SubscriptionPage }))
);
const SubscriptionCheckoutPage = lazy(() =>
  import('./pages/SubscriptionCheckoutPage').then((m) => ({ default: m.SubscriptionCheckoutPage }))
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

function safeDecodeSegment(raw: string): string {
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

const AppRouter: React.FC = () => {
  const { pathname, customerToken, customerProfile, firebaseUser, settings } = useStore();
  const clean = pathname.replace(/\/+$/, '') || '/';
  const isAuthenticated = Boolean(firebaseUser || (customerToken && customerProfile));

  React.useEffect(() => {
    initAnalytics(settings);
  }, [settings?.gaMeasurementId, settings?.metaPixelId]);

  React.useEffect(() => {
    trackPageView(clean);
  }, [clean]);
  const isAuthScreen =
    (clean === '/login' || clean === '/register' || clean === '/account') && !isAuthenticated;

  let page: React.ReactNode;

  if (clean === '/') {
    page = <HomePage />;
  } else if (clean === '/categories') {
    page = <CatalogPage mode="categories-dir" />;
  } else if (clean.startsWith('/category/')) {
    const slug = safeDecodeSegment(clean.slice('/category/'.length));
    page =
      slug === 'ebooks' ? (
        <CatalogPage mode="category" categorySlug="ebooks-digital-books" />
      ) : (
        <CatalogPage mode="category" categorySlug={slug} />
      );
  } else if (clean === '/collections') {
    page = <CollectionsPage mode="index" />;
  } else if (clean.startsWith('/collections/')) {
    const slug = safeDecodeSegment(clean.slice('/collections/'.length));
    page = <CollectionsPage mode="detail" slug={slug} />;
  } else if (clean === '/deals') {
    page = <DealsPage mode="index" />;
  } else if (clean.startsWith('/deals/')) {
    const slug = safeDecodeSegment(clean.slice('/deals/'.length));
    page = <DealsPage mode="detail" slug={slug} />;
  } else if (clean === '/search') {
    page = <CatalogPage mode="search" />;
  } else if (clean === '/wishlist') {
    page = <CatalogPage mode="wishlist" />;
  } else if (clean.startsWith('/product/')) {
    const slug = clean.slice('/product/'.length);
    page = <ProductDetailPage slug={safeDecodeSegment(slug)} />;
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
  } else if (clean === '/admin' || clean.startsWith('/admin/')) {
    page = <AdminDashboardPage />;
  } else if (clean === '/blog' || clean === '/updates') {
    page = <BlogPage />;
  } else if (clean.startsWith('/blog/')) {
    const slug = clean.slice('/blog/'.length);
    page = <BlogPage slug={safeDecodeSegment(slug)} />;
  } else if (clean === '/ebooks') {
    page = <CatalogPage mode="category" categorySlug="ebooks-digital-books" />;
  } else if (clean.startsWith('/reader/')) {
    const slug = clean.slice('/reader/'.length);
    page = <EbookReaderPage slug={safeDecodeSegment(slug)} />;
  } else if (clean === '/subscription') {
    page = <SubscriptionPage />;
  } else if (clean === '/subscription/checkout') {
    page = <SubscriptionCheckoutPage />;
  } else if (clean === '/contact') {
    page = <ContactPage />;
  } else if (clean === '/sitemap') {
    page = <SitemapPage />;
  } else if (INFO_ROUTES.has(clean.slice(1) as InfoPageKind)) {
    page = <InfoPolicyPage kind={clean.slice(1) as InfoPageKind} />;
  } else {
    page = <NotFoundPage />;
  }

  const isAdminRoute = clean === '/admin' || clean.startsWith('/admin/');
  const isReaderRoute = clean.startsWith('/reader/');
  const footerVariant: 'full' | 'minimal' | 'none' =
    clean === '/search' ||
    clean === '/cart' ||
    clean === '/checkout' ||
    clean === '/subscription/checkout' ||
    clean === '/wishlist' ||
    isReaderRoute
      ? 'none'
      : clean === '/' ||
          clean === '/account' ||
          clean === '/contact' ||
          clean === '/sitemap' ||
          clean === '/subscription' ||
          clean === '/blog' ||
          clean === '/updates' ||
          clean.startsWith('/blog/') ||
          INFO_ROUTES.has(clean.slice(1) as InfoPageKind)
        ? 'full'
        : 'minimal';

  if (isAuthScreen) {
    return (
      <div className="h-dvh w-full overflow-hidden bg-[#131921] text-[#0F1111]">
        <Suspense fallback={<RouteLoadingFallback />}>{page}</Suspense>
        <ToastContainer />
      </div>
    );
  }

  if (isReaderRoute) {
    return (
      <div className="min-h-screen flex flex-col">
        <Suspense fallback={<RouteLoadingFallback />}>{page}</Suspense>
        <ToastContainer />
      </div>
    );
  }

  if (isAdminRoute) {
    return (
      <div className="min-h-screen flex flex-col bg-[#F1F5F9] text-[#0F1111]">
        <div className="flex-1">
          <Suspense fallback={<RouteLoadingFallback />}>{page}</Suspense>
        </div>
        <ToastContainer />
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#EAEDED] dark:bg-[#0B0F17] text-[#0F1111] dark:text-[#F1F5F9] pb-[calc(var(--mobile-nav-top)+1rem)] lg:pb-0 transition-colors duration-200">
      <ScrollProgressBar />
      <Header />
      <div className="flex-1">
        <Suspense fallback={<RouteLoadingFallback />}>{page}</Suspense>
      </div>
      {footerVariant !== 'none' && <Footer variant={footerVariant} />}
      <FloatingWhatsApp />
      <MobileBottomNav />
      <CartDrawer />
      <CompareBar />
      <QuickViewModal />
      <OfflineIndicator />
      <ToastContainer />
    </div>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <LanguageProvider>
          <StoreProvider>
            <AppRouter />
          </StoreProvider>
        </LanguageProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
