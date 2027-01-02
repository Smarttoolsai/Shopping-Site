import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  Flame,
  Heart,
  Maximize2,
  Minus,
  Phone,
  Play,
  Plus,
  RefreshCcw,
  Share2,
  ShoppingCart,
  Tag,
  Truck,
  Video,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useSeoMetadata, useStore } from '../context/StoreContext';
import { buildCanonicalUrl, buildProductSeo } from '../utils/seo';
import { useLanguage } from '../context/LanguageContext';
import { ProductVisual } from '../components/ProductVisual';
import { ProductLangToggle } from '../components/ProductLangToggle';
import {
  ProductAiGuideButton,
  ProductAiGuideModal,
} from '../components/ProductAiGuideModal';
import { ProductCard } from '../components/ProductCard';
import { StarRating } from '../components/StarRating';
import { Bell, Ruler } from 'lucide-react';
import { ProductReviewsSection } from '../components/ProductReviewsSection';
import { ProductQASection } from '../components/ProductQASection';
import { RecentlyViewedSection } from '../components/RecentlyViewedSection';
import { SizeChartModal, supportsSizeChart } from '../components/SizeChartModal';
import { SocialIcon } from '../components/SocialIcons';
import { buildProductWhatsAppUrl, SITE_CONFIG } from '../config/siteConfig';
import { fetchPublicProductBySlugOrId, lookupCouponByCode } from '../utils/firestoreDb';
import { hasStockNotification, subscribeStockNotification } from '../utils/growthFeaturesDb';
import { trackAddToCart, trackViewContent } from '../utils/analytics';
import { recordRecentlyViewedId } from '../utils/recentlyViewed';
import { toCustomerSafeError } from '../utils/authErrors';
import { calculateDiscountPercent, formatBDT } from '../utils/commerce';
import { evaluateCoupon } from '../utils/coupons';
import { parseProductVideoUrl, sanitizeSafeHttpsUrl } from '../utils/productMedia';
import {
  getLocalizedProductDescription,
  getLocalizedProductName,
} from '../utils/aiDraftPricing';
import type { CouponItem, PublicProduct, RatingSummary } from '../types/commerce';

function getTouchDistance(touches: React.TouchList): number {
  const dx = touches[0].clientX - touches[1].clientX;
  const dy = touches[0].clientY - touches[1].clientY;
  return Math.hypot(dx, dy);
}

const PDP_HARD_REFRESH_DELAY_MS = 1800;
const PDP_HARD_REFRESH_COOLDOWN_MS = 60_000;
const HARD_REFRESH_PARAM = '_bmr';

function isCrawlerUserAgent(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /bot|crawl|spider|slurp|lighthouse|facebookexternalhit|whatsapp/i.test(
    navigator.userAgent || ''
  );
}

function performOneTimeHardRefresh(guardKey: string): void {
  if (typeof window === 'undefined' || isCrawlerUserAgent()) return;
  try {
    const raw = window.sessionStorage.getItem(guardKey);
    const lastTs = raw ? Number(raw) : 0;
    if (lastTs > 0 && Date.now() - lastTs < PDP_HARD_REFRESH_COOLDOWN_MS) {
      return;
    }
    window.sessionStorage.setItem(guardKey, String(Date.now()));
  } catch {
    // Fallback loop guard when sessionStorage is blocked in strict in-app browsers
    try {
      const current = new URL(window.location.href);
      if (current.searchParams.has(HARD_REFRESH_PARAM)) return;
    } catch {
      return;
    }
  }

  const navigateFresh = () => {
    try {
      const nextUrl = new URL(window.location.href);
      nextUrl.searchParams.set(HARD_REFRESH_PARAM, String(Date.now()));
      window.location.replace(nextUrl.toString());
    } catch {
      window.location.reload();
    }
  };

  try {
    const tasks: Array<Promise<unknown>> = [];
    if ('caches' in window && typeof window.caches.keys === 'function') {
      tasks.push(
        window.caches
          .keys()
          .then((keys) => Promise.all(keys.map((key) => window.caches.delete(key))))
          .catch(() => undefined)
      );
    }
    if (
      'serviceWorker' in navigator &&
      typeof navigator.serviceWorker.getRegistrations === 'function'
    ) {
      tasks.push(
        navigator.serviceWorker
          .getRegistrations()
          .then((regs) => Promise.all(regs.map((r) => r.update().catch(() => undefined))))
          .catch(() => undefined)
      );
    }
    if (tasks.length === 0) {
      navigateFresh();
      return;
    }
    let finished = false;
    const goOnce = () => {
      if (finished) return;
      finished = true;
      navigateFresh();
    };
    const fallbackTimer = window.setTimeout(goOnce, 180);
    void Promise.allSettled(tasks).finally(() => {
      window.clearTimeout(fallbackTimer);
      goOnce();
    });
  } catch {
    navigateFresh();
  }
}

export const ProductDetailPage: React.FC<{ slug: string }> = ({ slug }) => {
  const {
    products,
    catalogLoading,
    catalogError,
    refreshCatalog,
    coupons,
    settings,
    navigate,
    addToCart,
    toggleWishlist,
    isWishlisted,
    recentlyViewedIds,
    recordProductView,
    appliedCouponCode,
    setAppliedCouponCode,
    clearCoupon,
    searchParams,
    showToast,
    firebaseUser,
    customerProfile,
  } = useStore();
  const { t, lang } = useLanguage();
  const autoOpenReview = searchParams.get('review') === '1';

  const cleanedSlug = slug.trim().replace(/\/+$/, '');
  const normalizedSlug = cleanedSlug.toLowerCase();

  const catalogProduct = useMemo(() => {
    if (!normalizedSlug) return undefined;
    return products.find(
      (p) =>
        p.slug.trim().toLowerCase() === normalizedSlug ||
        p.id.trim().toLowerCase() === normalizedSlug
    );
  }, [products, normalizedSlug]);

  const [directRetryTick, setDirectRetryTick] = useState(0);
  const [directLookup, setDirectLookup] = useState<{
    key: string;
    product: PublicProduct | null;
    loading: boolean;
    error: string | null;
  }>({ key: '', product: null, loading: false, error: null });

  const lookupKey = `${normalizedSlug}::${directRetryTick}`;
  const needsDirectLookup =
    !catalogLoading && !catalogError && !catalogProduct && normalizedSlug.length > 0;

  useEffect(() => {
    if (!needsDirectLookup) return;
    let cancelled = false;
    setDirectLookup({ key: lookupKey, product: null, loading: true, error: null });
    void fetchPublicProductBySlugOrId(cleanedSlug)
      .then((found) => {
        if (cancelled) return;
        setDirectLookup({ key: lookupKey, product: found, loading: false, error: null });
      })
      .catch((err) => {
        if (cancelled) return;
        const msg =
          err instanceof Error && err.message
            ? err.message
            : 'Failed to load product details.';
        setDirectLookup({ key: lookupKey, product: null, loading: false, error: msg });
      });
    return () => {
      cancelled = true;
    };
  }, [needsDirectLookup, cleanedSlug, lookupKey]);

  const currentDirect = directLookup.key === lookupKey ? directLookup : null;
  const product = catalogProduct || currentDirect?.product || undefined;
  const isResolvingProduct =
    !product &&
    (catalogLoading || (needsDirectLookup && (!currentDirect || currentDirect.loading)));
  const productLoadError = !product ? catalogError || currentDirect?.error || null : null;

  // One-time 1.8s automatic hard-refresh watchdog if no product shows on a shared/direct link.
  // Guarded per slug via sessionStorage (and URL param fallback) to avoid infinite reload loops.
  useEffect(() => {
    if (!normalizedSlug || typeof window === 'undefined') return;
    const guardKey = `bm_pdp_hard_refresh:${normalizedSlug}`;

    if (product) {
      try {
        window.sessionStorage.removeItem(guardKey);
      } catch {
        // ignore storage restrictions
      }
      try {
        const url = new URL(window.location.href);
        if (url.searchParams.has(HARD_REFRESH_PARAM)) {
          url.searchParams.delete(HARD_REFRESH_PARAM);
          window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`);
        }
      } catch {
        // ignore malformed URL errors
      }
      return;
    }

    if (isCrawlerUserAgent()) return;
    const timer = window.setTimeout(() => {
      performOneTimeHardRefresh(guardKey);
    }, PDP_HARD_REFRESH_DELAY_MS);
    return () => {
      window.clearTimeout(timer);
    };
  }, [normalizedSlug, product]);

  const productSeo = useMemo(() => {
    if (product) return buildProductSeo(product);
    if (isResolvingProduct) {
      return {
        title: 'BazarMart BD',
        description:
          lang === 'bn'
            ? 'পণ্যটির বিস্তারিত তথ্য লোড হচ্ছে — BazarMart BD।'
            : 'Loading product details on BazarMart BD.',
        canonicalUrl: buildCanonicalUrl(`/product/${cleanedSlug || slug}`),
        robots: 'index, follow',
        ogType: 'website' as const,
        ogImage: 'https://bazarmartbd.com/assets/aistudio/BazarMart_BD_Blue_Shopping_Logo_c186b9a0.png',
        ogImageAlt: 'BazarMart BD',
        ogLocale: lang === 'bn' ? 'bn_BD' : 'en_US',
        twitterCard: 'summary_large_image' as const,
      };
    }
    if (productLoadError) {
      return {
        title: 'BazarMart BD',
        description:
          lang === 'bn'
            ? 'পণ্যটি লোড করতে সমস্যা হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।'
            : 'Could not load product details right now. Please try again.',
        canonicalUrl: buildCanonicalUrl(`/product/${cleanedSlug || slug}`),
        robots: 'noindex, follow',
        ogType: 'website' as const,
        ogImage: 'https://bazarmartbd.com/assets/aistudio/BazarMart_BD_Blue_Shopping_Logo_c186b9a0.png',
        ogImageAlt: 'BazarMart BD',
        ogLocale: lang === 'bn' ? 'bn_BD' : 'en_US',
        twitterCard: 'summary_large_image' as const,
      };
    }
    return {
      title: 'Product Not Found | BazarMart BD',
      description: 'The requested product could not be found on BazarMart BD.',
      canonicalUrl: buildCanonicalUrl(`/product/${cleanedSlug || slug}`),
      robots: 'noindex, nofollow',
      ogType: 'website' as const,
      ogImage: 'https://bazarmartbd.com/assets/aistudio/BazarMart_BD_Blue_Shopping_Logo_c186b9a0.png',
      ogImageAlt: 'BazarMart BD',
      ogLocale: 'bn_BD',
      twitterCard: 'summary_large_image' as const,
    };
  }, [product, isResolvingProduct, productLoadError, cleanedSlug, slug, lang]);
  useSeoMetadata(productSeo);

  const [activeImageIdx, setActiveImageIdx] = useState(0);
  const [selectedVariantId, setSelectedVariantId] = useState<string | undefined>(undefined);
  const [quantity, setQuantity] = useState(1);

  // Interactive Zoom + Touch Pinch-to-Zoom + Pan State
  const [zoomLevel, setZoomLevel] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [hoverLens, setHoverLens] = useState<{ active: boolean; x: number; y: number }>({
    active: false,
    x: 50,
    y: 50,
  });
  const [fullscreenOpen, setFullscreenOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<'description' | 'specs' | 'delivery' | 'returns'>('description');
  const [liveReviewSummary, setLiveReviewSummary] = useState<RatingSummary | null>(null);

  // Coupon state on PDP (caches definition per code to avoid Firestore reads on every qty click)
  const [couponInput, setCouponInput] = useState(appliedCouponCode || '');
  const [couponLoading, setCouponLoading] = useState(false);
  const [couponError, setCouponError] = useState('');
  const [couponDef, setCouponDef] = useState<CouponItem | null>(null);

  // Gesture refs for pinch, pan, swipe & double-tap
  const touchStartX = useRef<number | null>(null);
  const pinchStartDist = useRef<number | null>(null);
  const pinchStartZoom = useRef<number>(1);
  const panStart = useRef<{ x: number; y: number; originX: number; originY: number } | null>(null);
  const lastTapTime = useRef<number>(0);

  const [sizeChartOpen, setSizeChartOpen] = useState(false);
  const [aiGuideOpen, setAiGuideOpen] = useState(false);
  const [notifyContact, setNotifyContact] = useState('');
  const [notifySaved, setNotifySaved] = useState(false);
  const [notifyBusy, setNotifyBusy] = useState(false);
  const [productLang, setProductLang] = useState<'en' | 'bn'>(lang);

  useEffect(() => {
    setProductLang(lang);
  }, [lang, product?.id]);

  useEffect(() => {
    setActiveImageIdx(0);
    setZoomLevel(1);
    setPan({ x: 0, y: 0 });
    setQuantity(1);
    setLiveReviewSummary(null);
    setNotifySaved(false);
    if (product) {
      setSelectedVariantId(product.variants[0]?.id);
      recordProductView(product.id);
      recordRecentlyViewedId(product.id);
      trackViewContent({
        id: product.id,
        name: product.name,
        category: product.categoryName,
        price: product.sellingPrice,
      });
      if (product.stock <= 0 && firebaseUser) {
        void hasStockNotification(product.id).then(setNotifySaved);
      }
      if (customerProfile?.mobile || customerProfile?.email) {
        setNotifyContact(customerProfile.mobile || customerProfile.email || '');
      }
    }
    if (autoOpenReview) {
      window.setTimeout(() => {
        const el = document.getElementById('product-reviews');
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 280);
    }
  }, [product?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Fetch coupon definition once per applied code; re-evaluate locally on product/qty/language changes
  useEffect(() => {
    if (!product) return;
    const code = (appliedCouponCode || '').trim().toUpperCase();
    if (!code) {
      setCouponDef(null);
      return;
    }
    setCouponInput(code);
    if (couponDef && couponDef.code.toUpperCase() === code) return;
    let cancelled = false;
    void lookupCouponByCode(code, product.sellingPrice * quantity, lang)
      .then((evalResult) => {
        if (cancelled) return;
        if (evalResult.couponDef) {
          setCouponDef(evalResult.couponDef);
          setCouponError(evalResult.valid ? '' : evalResult.error || '');
        } else {
          setCouponDef(null);
          setCouponError(evalResult.error || '');
        }
      })
      .catch(() => {
        if (cancelled) return;
        setCouponDef(null);
      });
    return () => {
      cancelled = true;
    };
  }, [appliedCouponCode, product, quantity, lang, couponDef]);

  const couponEval = useMemo(() => {
    if (!product) return null;
    const code = (appliedCouponCode || '').trim().toUpperCase();
    if (!code || !couponDef || couponDef.code.toUpperCase() !== code) return null;
    return evaluateCoupon(code, product.sellingPrice * quantity, [couponDef], lang);
  }, [appliedCouponCode, couponDef, product, quantity, lang]);

  const couponInfo = couponEval?.valid && couponEval.coupon ? couponEval.coupon : null;
  const displayedCouponError = couponEval
    ? couponEval.valid
      ? ''
      : couponEval.error || ''
    : couponError;

  useEffect(() => {
    if (!fullscreenOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setFullscreenOpen(false);
        setZoomLevel(1);
        setPan({ x: 0, y: 0 });
      }
      if (!product) return;
      if (e.key === 'ArrowRight') {
        setActiveImageIdx((i) => (i + 1) % product.images.length);
        setZoomLevel(1);
        setPan({ x: 0, y: 0 });
      }
      if (e.key === 'ArrowLeft') {
        setActiveImageIdx((i) => (i - 1 + product.images.length) % product.images.length);
        setZoomLevel(1);
        setPan({ x: 0, y: 0 });
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [fullscreenOpen, product]);

  const relatedProducts = useMemo(() => {
    if (!product) return [];
    const sameCat = products.filter(
      (p) => p.id !== product.id && p.categorySlug === product.categorySlug
    );
    const others = products.filter(
      (p) => p.id !== product.id && p.categorySlug !== product.categorySlug
    );
    return [...sameCat, ...others].slice(0, 4);
  }, [products, product]);

  const recentlyViewedProducts = useMemo(() => {
    if (!product) return [];
    return recentlyViewedIds
      .filter((id) => id !== product.id)
      .map((id) => products.find((p) => p.id === id))
      .filter((p): p is NonNullable<typeof p> => Boolean(p))
      .slice(0, 4);
  }, [recentlyViewedIds, products, product]);

  if (isResolvingProduct) {
    return (
      <main
        className="max-w-[1440px] mx-auto px-4 lg:px-6 py-5 lg:py-8"
        aria-busy="true"
        role="status"
      >
        <span className="sr-only">
          {lang === 'bn' ? 'পণ্যের তথ্য লোড হচ্ছে...' : 'Loading product details...'}
        </span>
        <div className="h-4 w-56 max-w-full rounded skeleton-shimmer mb-5" />
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8">
          <div className="lg:col-span-6 space-y-3">
            <div className="aspect-[4/3] w-full rounded-2xl skeleton-shimmer" />
            <div className="grid grid-cols-4 gap-2.5">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="aspect-square rounded-xl skeleton-shimmer" />
              ))}
            </div>
          </div>
          <div className="lg:col-span-6 space-y-4">
            <div className="h-4 w-28 rounded skeleton-shimmer" />
            <div className="h-7 w-11/12 rounded skeleton-shimmer" />
            <div className="h-7 w-2/3 rounded skeleton-shimmer" />
            <div className="h-5 w-44 rounded skeleton-shimmer" />
            <div className="h-20 w-full rounded-xl skeleton-shimmer" />
            <div className="grid grid-cols-2 gap-3 pt-1">
              <div className="h-12 w-full rounded-xl skeleton-shimmer" />
              <div className="h-12 w-full rounded-xl skeleton-shimmer" />
            </div>
            <div className="h-11 w-full rounded-xl skeleton-shimmer" />
            <div className="h-28 w-full rounded-xl skeleton-shimmer" />
          </div>
        </div>
      </main>
    );
  }

  if (productLoadError && !product) {
    return (
      <main className="max-w-[1440px] mx-auto px-4 lg:px-6 py-16 text-center space-y-4">
        <h1 className="font-display text-2xl font-bold text-[#0F1111] dark:text-slate-100">
          {lang === 'bn' ? 'পণ্যটি লোড করা যায়নি' : 'Could not load product'}
        </h1>
        <p className="text-sm text-[#565959] dark:text-slate-400 max-w-md mx-auto">
          {lang === 'bn'
            ? 'ইন্টারনেট সংযোগের কারণে তথ্য লোড হতে সমস্যা হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।'
            : 'There was a connection issue while loading this product. Please try again.'}
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
          <button
            type="button"
            onClick={() => {
              if (catalogError) {
                void refreshCatalog();
              } else {
                setDirectRetryTick((n) => n + 1);
              }
            }}
            className="h-10 px-5 rounded-lg bg-[#0B5FD7] hover:bg-[#094DB0] text-white text-sm font-bold inline-flex items-center gap-2 btn-press"
          >
            <RefreshCcw className="w-4 h-4" />
            <span>{lang === 'bn' ? 'আবার চেষ্টা করুন' : 'Retry'}</span>
          </button>
          <button
            type="button"
            onClick={() => navigate('/search')}
            className="h-10 px-5 rounded-lg bg-[#FFD814] text-[#0F1111] text-sm font-bold btn-press"
          >
            {t.catalog.viewCatalog}
          </button>
        </div>
      </main>
    );
  }

  if (!product) {
    return (
      <main className="max-w-[1440px] mx-auto px-4 lg:px-6 py-16 text-center space-y-4">
        <h1 className="font-display text-2xl font-bold text-[#0F1111] dark:text-slate-100">
          {t.pdp.notFoundTitle}
        </h1>
        <p className="text-sm text-[#565959] dark:text-slate-400">
          {t.pdp.notFoundDesc}
        </p>
        <button
          type="button"
          onClick={() => navigate('/search')}
          className="h-10 px-5 rounded-lg bg-[#FFD814] text-[#0F1111] text-sm font-bold btn-press"
        >
          {t.catalog.viewCatalog}
        </button>
      </main>
    );
  }

  const images = product.images.length > 0 ? product.images : [{ url: '', alt: product.name }];
  const activeImage = images[activeImageIdx] || images[0];
  const discount = calculateDiscountPercent(product.sellingPrice, product.originalPrice);
  const saveAmount =
    product.originalPrice && product.originalPrice > product.sellingPrice
      ? Math.round(product.originalPrice - product.sellingPrice)
      : 0;
  const selectedVariant = product.variants.find((v) => v.id === selectedVariantId);
  const wished = isWishlisted(product.id);
  const inStock = product.stock > 0;
  const isRealPhoto = Boolean(activeImage.url) && activeImage.variantStyle !== 'studio-svg';
  const lineSubtotal = product.sellingPrice * quantity;
  const discountedPreview = couponInfo ? Math.max(0, lineSubtotal - couponInfo.discountAmount) : lineSubtotal;
  const productWhatsAppHref = buildProductWhatsAppUrl(product);
  const parsedVideo = parseProductVideoUrl(product.videoUrl);
  const safeExternalLinkUrl = sanitizeSafeHttpsUrl(product.externalLinkUrl);
  const externalLinkLabel =
    product.externalLinkLabel?.trim() ||
    (lang === 'bn' ? 'অতিরিক্ত তথ্য / লিংক দেখুন' : 'View More Info');
  const displayedRatingAvg = liveReviewSummary ? liveReviewSummary.average : Number(product.ratingAverage || 0);
  const displayedReviewCount = liveReviewSummary ? liveReviewSummary.total : Number(product.reviewCount || 0);
  const displayedOrderCount = Math.max(0, Number(product.orderCount || 0));

  const resetZoom = () => {
    setZoomLevel(1);
    setPan({ x: 0, y: 0 });
  };

  const clampZoom = (value: number) => Math.max(1, Math.min(3.5, value));

  const clampPan = (x: number, y: number, zoom: number) => {
    const maxOffset = Math.max(0, (zoom - 1) * 140);
    return {
      x: Math.max(-maxOffset, Math.min(maxOffset, x)),
      y: Math.max(-maxOffset, Math.min(maxOffset, y)),
    };
  };

  // Multi-touch Pinch-to-Zoom + Pan + Swipe + Double-Tap handler
  const handleGestureStart = (e: React.TouchEvent) => {
    if (e.touches.length === 2) {
      pinchStartDist.current = getTouchDistance(e.touches);
      pinchStartZoom.current = zoomLevel;
      touchStartX.current = null;
      panStart.current = null;
    } else if (e.touches.length === 1) {
      const now = Date.now();
      if (now - lastTapTime.current < 280) {
        if (zoomLevel > 1) {
          resetZoom();
        } else {
          setZoomLevel(2);
          setPan({ x: 0, y: 0 });
        }
        lastTapTime.current = 0;
        return;
      }
      lastTapTime.current = now;

      if (zoomLevel > 1) {
        panStart.current = {
          x: e.touches[0].clientX,
          y: e.touches[0].clientY,
          originX: pan.x,
          originY: pan.y,
        };
      } else {
        touchStartX.current = e.touches[0].clientX;
      }
    }
  };

  const handleGestureMove = (e: React.TouchEvent) => {
    if (e.touches.length === 2 && pinchStartDist.current) {
      e.preventDefault();
      const dist = getTouchDistance(e.touches);
      const scaleFactor = dist / pinchStartDist.current;
      const nextZoom = clampZoom(+(pinchStartZoom.current * scaleFactor).toFixed(2));
      setZoomLevel(nextZoom);
      if (nextZoom <= 1.02) {
        setPan({ x: 0, y: 0 });
      }
    } else if (e.touches.length === 1 && panStart.current && zoomLevel > 1) {
      e.preventDefault();
      const dx = e.touches[0].clientX - panStart.current.x;
      const dy = e.touches[0].clientY - panStart.current.y;
      setPan(clampPan(panStart.current.originX + dx, panStart.current.originY + dy, zoomLevel));
    }
  };

  const handleGestureEnd = (e: React.TouchEvent) => {
    if (e.touches.length < 2) {
      pinchStartDist.current = null;
    }
    if (zoomLevel <= 1.05) {
      resetZoom();
    }
    if (touchStartX.current !== null && images.length > 1 && zoomLevel <= 1.05) {
      const dx = e.changedTouches[0].clientX - touchStartX.current;
      if (Math.abs(dx) > 45) {
        setActiveImageIdx((i) =>
          dx < 0 ? (i + 1) % images.length : (i - 1 + images.length) % images.length
        );
      }
    }
    touchStartX.current = null;
    panStart.current = null;
  };

  const handleApplyCoupon = async (overrideCode?: string) => {
    const codeToCheck = (overrideCode ?? couponInput).trim().toUpperCase();
    if (!codeToCheck) {
      setCouponError(t.common.enterCoupon);
      return;
    }
    setCouponLoading(true);
    setCouponError('');
    try {
      const res = await lookupCouponByCode(codeToCheck, lineSubtotal, lang);
      if (res.valid && res.coupon && res.couponDef) {
        setCouponDef(res.couponDef);
        setCouponInput(res.coupon.code);
        setAppliedCouponCode(res.coupon.code);
        showToast(
          `${t.common.couponApplied.replace('{code}', res.coupon.code)} (-${formatBDT(res.coupon.discountAmount)})`,
          'success'
        );
      } else {
        setCouponDef(res.couponDef ?? null);
        setCouponError(res.error || t.common.invalidCoupon);
      }
    } catch (err) {
      const msg =
        err && typeof err === 'object' && 'message' in err
          ? String((err as { message: string }).message)
          : t.common.couponCheckFailed;
      setCouponDef(null);
      setCouponError(msg);
    } finally {
      setCouponLoading(false);
    }
  };

  const handleAddToCart = (redirectToCheckout = false) => {
    if (!inStock) return;
    addToCart(
      {
        productId: product.id,
        variantId: selectedVariant?.id,
        variantLabel: selectedVariant?.label,
        quantity,
        name: product.name,
        sellingPrice: product.sellingPrice,
        originalPrice: product.originalPrice,
        imageUrl: images[0]?.url || '',
        imageAlt: product.name,
        slug: product.slug,
        maxStock: product.stock,
        svgKind: images[0]?.svgKind,
        variantStyle: images[0]?.variantStyle,
      },
      !redirectToCheckout
    );
    trackAddToCart({
      id: product.id,
      name: product.name,
      category: product.categoryName,
      price: product.sellingPrice,
      quantity,
    });
    if (redirectToCheckout) navigate('/checkout');
  };

  const displayProductName = getLocalizedProductName(product, productLang);
  const displayProductDesc = getLocalizedProductDescription(product, productLang);
  const bnTranslationMissing =
    productLang === 'bn' && !product.nameBn?.trim() && !product.descriptionBn?.trim();

  const sectionTabs = [
    { id: 'description', label: productLang === 'bn' ? 'বিবরণ' : 'Overview' },
    { id: 'specs', label: productLang === 'bn' ? 'স্পেসিফিকেশন' : 'Specifications' },
    { id: 'delivery', label: productLang === 'bn' ? 'ডেলিভারি' : 'Delivery' },
    { id: 'returns', label: productLang === 'bn' ? 'রিটার্ন পলিসি' : 'Return Policy' },
  ] as const;

  return (
    <main className="max-w-[1440px] mx-auto px-3 sm:px-4 lg:px-6 py-5 lg:py-8 pb-24 lg:pb-12">
      {/* Breadcrumb */}
      <nav aria-label="Breadcrumb" className="text-xs text-[#565959] mb-4 flex flex-wrap items-center gap-1.5">
        <button type="button" onClick={() => navigate('/')} className="hover:text-[#007185] hover:underline">
          {t.nav.home}
        </button>
        <span>/</span>
        <button
          type="button"
          onClick={() => navigate(`/category/${product.categorySlug}`)}
          className="hover:text-[#007185] hover:underline"
        >
          {product.categoryName}
        </button>
        <span>/</span>
        <span className="text-[#0F1111] font-semibold truncate max-w-[300px]">
          {displayProductName}
        </span>
      </nav>

      {/* Main Split: Gallery (Left) + Contiguous Purchase Module (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
        {/* Image Gallery Column with Touch Pinch-to-Zoom & Pan */}
        <section className="lg:col-span-7 space-y-3 lg:sticky lg:top-32">
          <div className="bg-white rounded-2xl border border-[#D5D9D9] p-3 relative overflow-hidden shadow-sm">
            <div
              className={`relative aspect-[4/3] rounded-xl overflow-hidden bg-[#F3F4F6] select-none ${
                zoomLevel > 1 ? 'touch-none cursor-grab active:cursor-grabbing' : 'touch-pan-y cursor-crosshair'
              }`}
              onTouchStart={handleGestureStart}
              onTouchMove={handleGestureMove}
              onTouchEnd={handleGestureEnd}
              onDoubleClick={() => {
                if (zoomLevel > 1) {
                  resetZoom();
                } else {
                  setZoomLevel(2);
                }
              }}
              onMouseMove={(e) => {
                if (!isRealPhoto) return;
                const rect = e.currentTarget.getBoundingClientRect();
                const x = ((e.clientX - rect.left) / rect.width) * 100;
                const y = ((e.clientY - rect.top) / rect.height) * 100;
                setHoverLens({ active: true, x, y });
              }}
              onMouseLeave={() => setHoverLens((prev) => ({ ...prev, active: false }))}
            >
              <div
                className="w-full h-full transition-transform duration-150 ease-out will-change-transform"
                style={{
                  transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoomLevel})`,
                  transformOrigin: pan.x !== 0 || pan.y !== 0 ? 'center center' : `${hoverLens.x}% ${hoverLens.y}%`,
                }}
              >
                <ProductVisual
                  image={activeImage}
                  alt={activeImage.alt || product.name}
                  className="w-full h-full pointer-events-none"
                  loading="eager"
                />
              </div>

              {/* Badges on Main Image */}
              {discount > 0 && zoomLevel === 1 && (
                <span className="absolute top-3 left-3 bg-[#CC0C39] text-white text-xs font-extrabold px-2.5 py-1 rounded shadow-md tabular-nums pointer-events-none">
                  -{discount}% OFF
                </span>
              )}

              {/* Desktop Magnifying Glass Zoom Preview */}
              {isRealPhoto && hoverLens.active && zoomLevel === 1 && (
                <div
                  aria-hidden="true"
                  className="hidden lg:block pointer-events-none absolute w-44 h-44 rounded-full border-2 border-white shadow-2xl overflow-hidden"
                  style={{
                    left: `clamp(0px, calc(${hoverLens.x}% - 88px), calc(100% - 176px))`,
                    top: `clamp(0px, calc(${hoverLens.y}% - 88px), calc(100% - 176px))`,
                    backgroundImage: `url("${activeImage.url.replace(/"/g, '%22').replace(/\\/g, '%5C')}")`,
                    backgroundSize: '260%',
                    backgroundPosition: `${hoverLens.x}% ${hoverLens.y}%`,
                    backgroundRepeat: 'no-repeat',
                  }}
                />
              )}

              {/* Prev / Next arrows for multiple images */}
              {images.length > 1 && zoomLevel === 1 && (
                <>
                  <button
                    type="button"
                    aria-label="Previous image"
                    onClick={(e) => {
                      e.stopPropagation();
                      setActiveImageIdx((i) => (i - 1 + images.length) % images.length);
                    }}
                    className="absolute left-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-white/95 hover:bg-white border border-[#D5D9D9] flex items-center justify-center text-[#0F1111] shadow-md btn-press"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    aria-label="Next image"
                    onClick={(e) => {
                      e.stopPropagation();
                      setActiveImageIdx((i) => (i + 1) % images.length);
                    }}
                    className="absolute right-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-white/95 hover:bg-white border border-[#D5D9D9] flex items-center justify-center text-[#0F1111] shadow-md btn-press"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </>
              )}
            </div>

            {/* Gallery Toolbar: Pinch/Double-Tap hint + Zoom Controls + Fullscreen */}
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 px-1">
              <p className="text-xs text-[#565959]">
                {zoomLevel > 1
                  ? lang === 'bn'
                    ? 'সরাতে ড্র্যাগ করুন · রিসেট করতে ডাবল-ট্যাপ করুন'
                    : 'Drag to pan · Double-tap to reset'
                  : lang === 'bn'
                  ? 'জুম ইন/আউট করতে পিঞ্চ বা ডাবল-ট্যাপ করুন'
                  : 'Pinch or double-tap to zoom in/out'}
              </p>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  aria-label="Zoom out"
                  disabled={zoomLevel <= 1}
                  onClick={() => {
                    const next = clampZoom(+(zoomLevel - 0.5).toFixed(1));
                    setZoomLevel(next);
                    if (next <= 1) setPan({ x: 0, y: 0 });
                  }}
                  className="w-8 h-8 rounded-lg border border-[#D5D9D9] flex items-center justify-center text-[#0F1111] hover:border-[#FF9900] disabled:opacity-40 btn-press"
                >
                  <ZoomOut className="w-3.5 h-3.5" />
                </button>
                <span className="text-xs font-mono font-semibold tabular-nums text-[#374151] min-w-[40px] text-center">
                  {Math.round(zoomLevel * 100)}%
                </span>
                <button
                  type="button"
                  aria-label="Zoom in"
                  disabled={zoomLevel >= 3.5}
                  onClick={() => setZoomLevel((z) => clampZoom(+(z + 0.5).toFixed(1)))}
                  className="w-8 h-8 rounded-lg border border-[#D5D9D9] flex items-center justify-center text-[#0F1111] hover:border-[#FF9900] disabled:opacity-40 btn-press"
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                </button>
                {zoomLevel > 1 && (
                  <button
                    type="button"
                    onClick={resetZoom}
                    className="h-8 px-2 rounded-lg border border-[#D5D9D9] text-xs font-semibold text-[#007185] hover:bg-[#F3F4F6] btn-press"
                  >
                    {lang === 'bn' ? 'রিসেট' : 'Reset'}
                  </button>
                )}
                <button
                  type="button"
                  aria-label="Open fullscreen image view"
                  onClick={() => setFullscreenOpen(true)}
                  className="h-8 px-2.5 rounded-lg border border-[#D5D9D9] flex items-center gap-1.5 text-xs font-semibold text-[#0F1111] hover:border-[#FF9900] hover:text-[#B45309] btn-press"
                >
                  <Maximize2 className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">{lang === 'bn' ? 'ফুলস্ক্রিন' : 'Fullscreen'}</span>
                </button>
              </div>
            </div>
          </div>

          {/* Thumbnails + Video Jump Button */}
          {(images.length > 1 || parsedVideo) && (
            <div className="flex items-center gap-2.5 overflow-x-auto pb-1 no-scrollbar">
              {images.length > 1 &&
                images.map((img, idx) => (
                  <button
                    key={`${img.caption}-${idx}`}
                    type="button"
                    aria-label={`View thumbnail ${idx + 1}: ${img.caption || product.name}`}
                    onClick={() => {
                      setActiveImageIdx(idx);
                      resetZoom();
                    }}
                    className={`w-24 aspect-[4/3] rounded-xl overflow-hidden border-2 shrink-0 transition-all btn-press ${
                      idx === activeImageIdx
                        ? 'border-[#FF9900] shadow-md ring-2 ring-[#FF9900]/25'
                        : 'border-[#D5D9D9] hover:border-[#F3A847]'
                    }`}
                  >
                    <ProductVisual image={img} alt={img.alt || product.name} className="w-full h-full" />
                  </button>
                ))}
              {parsedVideo && (
                <button
                  type="button"
                  onClick={() => {
                    const el = document.getElementById('pdp-product-video');
                    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
                  }}
                  className="w-24 aspect-[4/3] rounded-xl border-2 border-[#0B5FD7]/40 bg-gradient-to-br from-[#07162E] to-[#1E3A8A] text-white shrink-0 flex flex-col items-center justify-center gap-1 hover:border-[#0B5FD7] shadow-sm transition-all btn-press cursor-pointer"
                >
                  <Play className="w-5 h-5 fill-current text-[#FFD24C]" />
                  <span className="text-[10px] font-bold leading-none">
                    {lang === 'bn' ? 'ভিডিও দেখুন' : 'Watch Video'}
                  </span>
                </button>
              )}
            </div>
          )}
        </section>

        {/* Purchase Module Column */}
        <section className="lg:col-span-5 bg-white rounded-2xl border border-[#D5D9D9] p-5 sm:p-7 space-y-5 shadow-sm">
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-2">
              {product.tags.includes('bestseller') && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#FF9900] text-[#131921] text-[11px] font-extrabold uppercase tracking-wide">
                  <Flame className="w-3 h-3" />
                  {t.common.hotSeller}
                </span>
              )}
              {product.tags.includes('deal') && (
                <span className="px-2 py-0.5 rounded bg-[#CC0C39] text-white text-[11px] font-extrabold uppercase tracking-wide">
                  {t.common.topDeal}
                </span>
              )}
              <span className="text-xs text-[#565959]">
                {product.brand} · SKU {product.sku}
              </span>
              <ProductLangToggle value={productLang} onChange={setProductLang} className="ml-auto" />
            </div>
            <h1 className="font-display text-2xl sm:text-[26px] font-extrabold text-[#0F1111] leading-tight text-balance">
              {displayProductName}
            </h1>
            {bnTranslationMissing && (
              <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8] mt-1">
                এই পণ্যের বাংলা শিরোনাম/বিবরণ এখনো যুক্ত হয়নি — ইংরেজি তথ্য দেখানো হচ্ছে।
              </p>
            )}
            {(displayedReviewCount > 0 || displayedOrderCount > 0) && (
              <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs">
                {displayedReviewCount > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      const el = document.getElementById('product-reviews');
                      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    }}
                    className="inline-flex items-center gap-1.5 hover:underline cursor-pointer"
                  >
                    <StarRating value={displayedRatingAvg} size="sm" />
                    <span className="font-extrabold text-[#0F1111] tabular-nums">
                      {displayedRatingAvg.toFixed(1)}
                    </span>
                    <span className="text-[#007185] font-semibold tabular-nums">
                      ({lang === 'bn' ? `${displayedReviewCount}টি রিভিউ` : `${displayedReviewCount} ${displayedReviewCount === 1 ? 'review' : 'reviews'}`})
                    </span>
                  </button>
                )}
                {displayedOrderCount > 0 && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#EFF6FF] border border-[#BFDBFE] text-[#1D4ED8] font-bold tabular-nums">
                    {lang === 'bn' ? `${displayedOrderCount} বার অর্ডার হয়েছে` : `${displayedOrderCount} orders`}
                  </span>
                )}
              </div>
            )}
          </div>

          {/* Price Block (Amazon-style deal callout) */}
          <div className="pt-4 border-t border-[#E5E7EB] space-y-1.5">
            <div className="flex flex-wrap items-baseline gap-2.5">
              {discount > 0 && (
                <span className="text-xl font-semibold text-[#CC0C39] tabular-nums">
                  -{discount}%
                </span>
              )}
              <span className="font-display text-3xl font-extrabold text-[#B12704] tabular-nums">
                {formatBDT(product.sellingPrice)}
              </span>
              {product.originalPrice && product.originalPrice > product.sellingPrice && (
                <span className="text-sm text-[#565959] line-through tabular-nums">
                  {formatBDT(product.originalPrice)}
                </span>
              )}
            </div>
            {saveAmount > 0 && (
              <p className="text-xs font-bold text-[#007600] tabular-nums">
                {lang === 'bn'
                  ? `প্রতি ইউনিটে সাশ্রয় ${formatBDT(saveAmount)}`
                  : `You save ${formatBDT(saveAmount)} on every unit`}
              </p>
            )}
            <div className="flex flex-wrap items-center gap-2 pt-1">
              {product.productType === 'ebook' ? (
                <span className="px-2 py-0.5 rounded bg-[#FEF3C7] border border-[#FDE68A] text-[#92400E] text-[11px] font-bold inline-flex items-center gap-1">
                  <BookOpen className="w-3 h-3" />
                  {productLang === 'bn' ? 'KDP স্টাইল ই-বুক (ফ্রি প্রিভিউ ও পেজ-প্রতি পড়া)' : 'KDP-Style eBook'}
                </span>
              ) : product.productType === 'digital' ? (
                <span className="px-2 py-0.5 rounded bg-[#EFF6FF] border border-[#BFDBFE] text-[#1D4ED8] text-[11px] font-bold inline-flex items-center gap-1">
                  <Download className="w-3 h-3" />
                  {productLang === 'bn'
                    ? `ডিজিটাল প্রোডাক্ট (${(product.digitalAsset?.assetType || 'file').toUpperCase()})`
                    : `Digital Asset (${(product.digitalAsset?.assetType || 'file').toUpperCase()})`}
                </span>
              ) : (
                <span className="px-2 py-0.5 rounded bg-[#FEF3C7] border border-[#FDE68A] text-[#92400E] text-[11px] font-bold">
                  {productLang === 'bn' ? 'ক্যাশ অন ডেলিভারি সুবিধা' : 'Cash on Delivery Available'}
                </span>
              )}
              {inStock ? (
                <span className="text-xs font-bold text-[#007600]">
                  {product.productType === 'ebook' || product.productType === 'digital'
                    ? productLang === 'bn'
                      ? 'ডিজিটাল অ্যাক্সেস চালু'
                      : 'Instant Digital Access'
                    : `${productLang === 'bn' ? 'স্টকে আছে' : 'In Stock'} (${product.stock})`}
                </span>
              ) : (
                <span className="text-xs font-bold text-[#CC0C39]">
                  {productLang === 'bn' ? 'স্টক শেষ' : 'Out of Stock'}
                </span>
              )}
            </div>
            <p className="text-[11px] text-[#6B7280]">
              {product.productType === 'ebook'
                ? productLang === 'bn'
                  ? 'প্রথম কয়েক পেজ ফ্রি পড়ুন, যত পেজ পড়বেন তত টাকা দিন অথবা একবারে পুরো বই কিনুন।'
                  : 'Read free preview pages in our Kindle-style reader, unlock pay-per-page, or own the full eBook.'
                : product.productType === 'digital'
                ? product.digitalAsset?.deliveryNote ||
                  (productLang === 'bn'
                    ? 'অর্ডার নিশ্চিতকরণের পর ডাউনলোড লিংক ও ব্যবহারের নির্দেশনা প্রদান করা হবে।'
                    : 'Download link and usage instructions are provided promptly after order confirmation.')
                : productLang === 'bn'
                ? 'অর্ডার নিশ্চিত করার আগে আমাদের টিম ফোন বা হোয়াটসঅ্যাপে যোগাযোগ করে।'
                : 'Our team confirms every order promptly before dispatch via phone or WhatsApp.'}
            </p>
          </div>

          {/* Amazon KDP-Style eBook Interactive Choice Box */}
          {product.productType === 'ebook' && product.ebookConfig && (
            <div className="rounded-2xl border-2 border-[#F59E0B]/70 bg-[#FFFBEB] dark:bg-amber-950/30 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#92400E] dark:text-amber-300">
                  <BookOpen className="w-4 h-4" />
                  <span>
                    {productLang === 'bn'
                      ? 'Amazon KDP-স্টাইল পড়ার ও কেনার অপশন'
                      : 'Amazon KDP-Style Read & Buy Options'}
                  </span>
                </div>
                <span className="text-[11px] font-bold text-[#78350F] dark:text-amber-200">
                  {product.ebookConfig.totalPages} {productLang === 'bn' ? 'পেজ' : 'pages'} ·{' '}
                  {product.ebookConfig.freePreviewPages} {productLang === 'bn' ? 'ফ্রি প্রিভিউ' : 'free'}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                {product.ebookConfig.pricingMode !== 'full_only' && (
                  <div className="rounded-xl bg-white dark:bg-slate-900 border border-[#FCD34D]/80 dark:border-amber-700/60 p-3">
                    <p className="text-[10px] font-extrabold uppercase tracking-wide text-[#0B5FD7] dark:text-sky-400">
                      {productLang === 'bn' ? 'যত পেজ পড়বেন তত টাকা' : 'Pay-Per-Page'}
                    </p>
                    <p className="text-lg font-extrabold text-[#0F172A] dark:text-slate-100 tabular-nums mt-0.5">
                      {formatBDT(product.ebookConfig.pricePerPage)}
                      <span className="text-[11px] font-semibold text-[#64748B] dark:text-slate-400">
                        /{productLang === 'bn' ? 'পেজ' : 'page'}
                      </span>
                    </p>
                  </div>
                )}
                {product.ebookConfig.pricingMode !== 'per_page_only' && (
                  <div className="rounded-xl bg-white dark:bg-slate-900 border border-[#FCD34D]/80 dark:border-amber-700/60 p-3">
                    <p className="text-[10px] font-extrabold uppercase tracking-wide text-[#92400E] dark:text-amber-400">
                      {productLang === 'bn' ? 'একবারে পুরো বই' : 'Full Book Ownership'}
                    </p>
                    <p className="text-lg font-extrabold text-[#0F172A] dark:text-slate-100 tabular-nums mt-0.5">
                      {formatBDT(product.ebookConfig.fullPrice || product.sellingPrice)}
                    </p>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => navigate(`/reader/${encodeURIComponent(product.slug)}`)}
                className="w-full h-11 px-4 rounded-xl bg-[#FFD814] hover:bg-[#F7CA00] border border-[#E0B100] text-[#0F1111] text-sm font-extrabold flex items-center justify-center gap-2 transition-all btn-press cursor-pointer"
              >
                <BookOpen className="w-4 h-4" />
                <span>
                  {productLang === 'bn'
                    ? `ফ্রি প্রিভিউ পড়ুন (KDP Reader · পেজ ১–${product.ebookConfig.freePreviewPages})`
                    : `Read Free Preview (KDP Reader · Pages 1–${product.ebookConfig.freePreviewPages})`}
                </span>
              </button>
            </div>
          )}

          {/* Digital Product Meta Card */}
          {product.productType === 'digital' && product.digitalAsset && (
            <div className="rounded-2xl border border-[#BFDBFE] dark:border-sky-800/70 bg-[#EFF6FF] dark:bg-sky-950/30 p-3.5 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
              <span className="font-bold text-[#1E3A8A] dark:text-sky-300">
                {productLang === 'bn' ? 'ফরম্যাট:' : 'Format:'}{' '}
                {product.digitalAsset.assetType.toUpperCase()}
              </span>
              {product.digitalAsset.fileSizeLabel && (
                <span className="font-bold text-[#1E3A8A] dark:text-sky-300">
                  {product.digitalAsset.fileSizeLabel}
                </span>
              )}
              <span className="font-bold text-[#1E3A8A] dark:text-sky-300 capitalize">
                {productLang === 'bn' ? 'লাইসেন্স:' : 'License:'}{' '}
                {product.digitalAsset.licenseType || 'personal'}
              </span>
            </div>
          )}

          {/* Variants */}
          {product.variants.length > 0 && (
            <div className="pt-1 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold text-[#0F1111]">
                  {product.variants[0].type === 'size'
                    ? productLang === 'bn'
                      ? 'সাইজ নির্বাচন করুন'
                      : 'Select Size'
                    : productLang === 'bn'
                    ? 'অপশন নির্বাচন করুন'
                    : 'Select Option'}
                  :{' '}
                  <span className="font-medium text-[#565959]">{selectedVariant?.label}</span>
                </p>
                {supportsSizeChart(product.categorySlug) && (
                  <button
                    type="button"
                    onClick={() => setSizeChartOpen(true)}
                    className="inline-flex items-center gap-1 text-xs font-bold text-[#0B5FD7] hover:underline cursor-pointer"
                  >
                    <Ruler className="w-3.5 h-3.5" />
                    {productLang === 'bn' ? 'সাইজ চার্ট' : 'Size Chart'}
                  </button>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                {product.variants.map((v) => {
                  const active = selectedVariantId === v.id;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => setSelectedVariantId(v.id)}
                      className={`h-10 px-4 rounded-lg border-2 text-xs font-bold inline-flex items-center gap-2 transition-all btn-press ${
                        active
                          ? 'border-[#FA8900] bg-[#FFFBEB] text-[#0F1111]'
                          : 'border-[#D5D9D9] text-[#374151] hover:border-[#9CA3AF]'
                      }`}
                    >
                      {v.hex && (
                        <span
                          className="w-3.5 h-3.5 rounded-full border border-black/20"
                          style={{ backgroundColor: v.hex }}
                          aria-hidden="true"
                        />
                      )}
                      <span>{v.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Quantity Selector */}
          <div className="flex items-center gap-4">
            <label className="text-xs font-bold text-[#0F1111]">
              {productLang === 'bn' ? 'পরিমাণ' : 'Quantity'}
            </label>
            <div className="inline-flex items-center border border-[#D5D9D9] rounded-lg overflow-hidden h-9 bg-[#F0F2F2]">
              <button
                type="button"
                aria-label="Decrease quantity"
                disabled={quantity <= 1}
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                className="w-9 h-full flex items-center justify-center text-[#0F1111] hover:bg-[#E3E6E6] disabled:opacity-40 btn-press"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <span
                className="w-11 text-center text-sm font-bold bg-white h-full flex items-center justify-center tabular-nums"
                data-testid="pdp-quantity"
              >
                {quantity}
              </span>
              <button
                type="button"
                aria-label="Increase quantity"
                disabled={!inStock || quantity >= product.stock}
                onClick={() => setQuantity((q) => Math.min(product.stock, q + 1))}
                className="w-9 h-full flex items-center justify-center text-[#0F1111] hover:bg-[#E3E6E6] disabled:opacity-40 btn-press"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
            <span className="text-xs text-[#565959] tabular-nums">
              {t.cart.subtotal}: <strong className="text-[#0F1111]">{formatBDT(lineSubtotal)}</strong>
            </span>
          </div>

          {/* Coupon Code Box with Apply Button */}
          <div className="rounded-xl border border-dashed border-[#FA8900] bg-[#FFFBEB] p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-extrabold text-[#92400E] flex items-center gap-1.5">
                <Tag className="w-3.5 h-3.5 text-[#FA8900]" />
                <span>{t.cart.haveCoupon}</span>
              </p>
              {(couponInfo || appliedCouponCode) && (
                <button
                  type="button"
                  onClick={() => {
                    clearCoupon();
                    setCouponInput('');
                    setCouponDef(null);
                    setCouponError('');
                  }}
                  className="text-[11px] font-bold text-[#CC0C39] hover:underline"
                >
                  {t.common.remove}
                </button>
              )}
            </div>
            <div className="flex items-stretch gap-2">
              <input
                type="text"
                data-testid="pdp-coupon-input"
                value={couponInput}
                onChange={(e) => {
                  setCouponInput(e.target.value.toUpperCase());
                  setCouponError('');
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    void handleApplyCoupon();
                  }
                }}
                placeholder={t.cart.couponPlaceholder}
                className="flex-1 min-w-0 h-9 px-3 rounded-lg border border-[#FDBA74] bg-white text-xs font-mono font-bold text-[#0F1111] placeholder:font-sans placeholder:font-normal placeholder:text-[#9CA3AF] focus:outline-none focus:ring-2 focus:ring-[#FF9900]"
              />
              <button
                type="button"
                data-testid="pdp-coupon-apply"
                disabled={couponLoading}
                onClick={() => void handleApplyCoupon()}
                className="h-9 px-4 rounded-lg bg-[#232F3E] hover:bg-[#131921] text-white text-xs font-bold whitespace-nowrap disabled:opacity-60 btn-press"
              >
                {couponLoading ? (lang === 'bn' ? 'যাচাই...' : 'Checking...') : t.common.apply}
              </button>
            </div>
            {displayedCouponError && <p className="text-[11px] font-semibold text-[#CC0C39]">{displayedCouponError}</p>}
            {couponInfo && (
              <div className="flex items-center justify-between gap-2 text-xs text-[#007600] font-bold bg-[#ECFDF5] border border-[#A7F3D0] rounded-lg px-2.5 py-1.5">
                <span className="flex items-center gap-1">
                  <Check className="w-3.5 h-3.5" />
                  <span>
                    {couponInfo.code} (-{formatBDT(couponInfo.discountAmount)})
                  </span>
                </span>
                <span className="tabular-nums">
                  {lang === 'bn' ? 'মোট:' : 'Total:'} {formatBDT(discountedPreview)}
                </span>
              </div>
            )}
            {settings.showCouponsOnHomepage === true && coupons.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] text-[#78350F] font-semibold">Available:</span>
                {coupons.slice(0, 6).map((c) => (
                  <button
                    key={c.code}
                    type="button"
                    onClick={() => void handleApplyCoupon(c.code)}
                    className="text-[11px] font-mono font-bold px-2 py-0.5 rounded bg-white border border-[#FDBA74] text-[#B45309] hover:bg-[#FEF3C7] transition-colors btn-press"
                  >
                    {c.code} ({c.badgeText})
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Primary Actions (BazarMart Gold + Cobalt) */}
          <div className="space-y-2.5 pt-1">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={!inStock}
                onClick={() => handleAddToCart(false)}
                className="h-12 px-5 rounded-xl btn-bm-gold disabled:bg-[#E2E8F0] disabled:text-[#64748B] disabled:shadow-none text-sm font-extrabold flex items-center justify-center gap-2 transition-all btn-press cursor-pointer"
              >
                <ShoppingCart className="w-4 h-4" />
                <span>{productLang === 'bn' ? 'কার্টে যোগ করুন' : 'Add to Cart'}</span>
              </button>
              <button
                type="button"
                disabled={!inStock}
                onClick={() => handleAddToCart(true)}
                className="h-12 px-5 rounded-xl btn-bm-cobalt disabled:bg-[#E2E8F0] disabled:text-[#64748B] disabled:shadow-none text-sm font-extrabold transition-all btn-press cursor-pointer"
              >
                {productLang === 'bn' ? 'এখনই কিনুন' : 'Buy Now'}
              </button>
            </div>

            {/* Product-Specific WhatsApp Customer Support & Call */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <a
                href={productWhatsAppHref}
                target="_blank"
                rel="noopener noreferrer"
                data-testid="pdp-whatsapp-support"
                className="h-11 px-4 rounded-xl bg-[#25D366] hover:bg-[#1EBE5B] text-white text-[13px] font-bold flex items-center justify-center gap-2 shadow-sm transition-all btn-press"
              >
                <SocialIcon id="whatsapp" className="w-4 h-4 shrink-0" />
                <span>{productLang === 'bn' ? 'হোয়াটসঅ্যাপে জিজ্ঞাসা করুন' : 'Ask on WhatsApp'}</span>
              </a>
              <a
                href={SITE_CONFIG.contact.phoneHref}
                className="h-11 px-4 rounded-xl bg-[#232F3E] hover:bg-[#131921] text-white text-[13px] font-bold flex items-center justify-center gap-2 shadow-sm transition-all btn-press"
              >
                <Phone className="w-4 h-4 shrink-0" />
                <span>
                  {productLang === 'bn'
                    ? `কল ${SITE_CONFIG.contact.phoneDisplay}`
                    : `Call ${SITE_CONFIG.contact.phoneDisplay}`}
                </span>
              </a>
            </div>

            {/* One-Tap No-Typing AI Product Guide */}
            <ProductAiGuideButton
              lang={productLang}
              onClick={() => setAiGuideOpen(true)}
            />

            {!inStock && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 space-y-2.5">
                <div className="flex items-center gap-1.5 text-xs font-bold text-amber-900">
                  <Bell className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>
                    {lang === 'bn'
                      ? 'স্টক শেষ — পুনরায় স্টকে এলে জানান'
                      : 'Out of Stock — Notify Me When Available'}
                  </span>
                </div>
                {notifySaved ? (
                  <p className="text-xs font-semibold text-emerald-700">
                    {lang === 'bn'
                      ? 'ধন্যবাদ! পণ্যটি স্টকে এলেই আমরা আপনাকে জানাব।'
                      : 'You are subscribed! We will notify you once restocked.'}
                  </p>
                ) : (
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={notifyContact}
                      onChange={(e) => setNotifyContact(e.target.value)}
                      placeholder={lang === 'bn' ? 'মোবাইল নম্বর বা ইমেইল' : 'Mobile number or email'}
                      className="flex-1 h-9 px-3 rounded-lg border border-amber-300 bg-white text-xs text-[#0F1111]"
                    />
                    <button
                      type="button"
                      disabled={notifyBusy}
                      onClick={async () => {
                        if (!firebaseUser) {
                          navigate('/account');
                          return;
                        }
                        setNotifyBusy(true);
                        try {
                          await subscribeStockNotification({
                            productId: product.id,
                            productSlug: product.slug || product.id,
                            productName: product.name,
                            contact: notifyContact,
                          });
                          setNotifySaved(true);
                          showToast(
                            lang === 'bn' ? 'স্টক অ্যালার্ট চালু হয়েছে!' : 'Restock alert saved!',
                            'success'
                          );
                        } catch (err) {
                          showToast(
                            toCustomerSafeError(err, lang, 'অ্যালার্ট সেভ করা যায়নি।', 'Could not save alert.'),
                            'error'
                          );
                        } finally {
                          setNotifyBusy(false);
                        }
                      }}
                      className="h-9 px-3.5 rounded-lg bg-[#131921] text-white text-xs font-bold shrink-0 cursor-pointer disabled:opacity-60"
                    >
                      {firebaseUser
                        ? lang === 'bn' ? 'জানান' : 'Notify Me'
                        : lang === 'bn' ? 'লগইন করুন' : 'Sign In'}
                    </button>
                  </div>
                )}
              </div>
            )}

            {inStock && product.stock <= 5 && (
              <p className="text-xs font-bold text-[#B45309] bg-[#FFFBEB] border border-[#FDE68A] rounded-lg px-3 py-2 flex items-center gap-1.5">
                <Flame className="w-3.5 h-3.5 text-[#D97706] shrink-0" />
                <span>
                  {lang === 'bn'
                    ? `স্টক সীমিত — আর মাত্র ${product.stock}টি বাকি আছে!`
                    : `Low stock — only ${product.stock} left in stock.`}
                </span>
              </p>
            )}

            <div className="grid grid-cols-[1fr_auto] gap-2">
              <button
                type="button"
                onClick={() => toggleWishlist(product.id, product.name)}
                className="w-full h-9 rounded-lg border border-[#D5D9D9] hover:border-[#131921] text-xs font-semibold text-[#374151] hover:text-[#0F1111] flex items-center justify-center gap-2 transition-colors btn-press cursor-pointer"
              >
                <Heart className="w-3.5 h-3.5" fill={wished ? '#CC0C39' : 'none'} color={wished ? '#CC0C39' : 'currentColor'} />
                <span>
                  {wished
                    ? lang === 'bn'
                      ? 'উইশলিস্টে সংরক্ষিত'
                      : 'Saved to Wishlist'
                    : lang === 'bn'
                    ? 'উইশলিস্টে রাখুন'
                    : 'Add to Wishlist'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const shareUrl = window.location.href;
                  if (navigator.share) {
                    navigator
                      .share({ title: product.name, text: product.name, url: shareUrl })
                      .catch(() => undefined);
                    return;
                  }
                  if (navigator.clipboard) {
                    navigator.clipboard
                      .writeText(shareUrl)
                      .then(() =>
                        showToast(
                          lang === 'bn' ? 'পণ্যের লিংক কপি হয়েছে!' : 'Product link copied!',
                          'success'
                        )
                      )
                      .catch(() =>
                        showToast(
                          lang === 'bn' ? 'লিংক কপি করা যায়নি।' : 'Could not copy link.',
                          'error'
                        )
                      );
                  }
                }}
                aria-label={lang === 'bn' ? 'পণ্যটি শেয়ার করুন' : 'Share this product'}
                className="h-9 px-3.5 rounded-lg border border-[#D5D9D9] hover:border-[#131921] text-xs font-semibold text-[#374151] hover:text-[#0F1111] inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap btn-press cursor-pointer"
              >
                <Share2 className="w-3.5 h-3.5 shrink-0" />
                <span>{lang === 'bn' ? 'শেয়ার' : 'Share'}</span>
              </button>
            </div>

            {safeExternalLinkUrl && (
              <a
                href={safeExternalLinkUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full h-9 rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] hover:bg-[#DBEAFE] text-[#1D4ED8] text-xs font-bold flex items-center justify-center gap-1.5 transition-colors btn-press"
              >
                <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{externalLinkLabel}</span>
              </a>
            )}
          </div>

          {/* Delivery & Return Info */}
          <div className="pt-4 border-t border-[#E5E7EB] space-y-2.5 text-xs text-[#374151]">
            <div className="flex items-start gap-2.5">
              <Truck className="w-4 h-4 text-[#007185] shrink-0 mt-0.5" />
              <div>
                <p className="font-bold text-[#0F1111]">
                  {lang === 'bn' ? 'সারাদেশে দ্রুত ডেলিভারি' : 'Fast Delivery across Bangladesh'}
                </p>
                <p className="mt-0.5">
                  Inside Dhaka: {product.deliveryEstimateDhaka} ({formatBDT(settings.deliveryChargeInsideDhaka)}) · Outside Dhaka: {product.deliveryEstimateOutside} ({formatBDT(settings.deliveryChargeOutsideDhaka)})
                  {settings.deliveryRatesConfirmed === false && (
                    <span className="block text-[11px] font-semibold text-amber-700 mt-0.5">
                      {lang === 'bn'
                        ? 'অর্ডার নিশ্চিত করার সময় চূড়ান্ত ডেলিভারি চার্জ জানানো হবে।'
                        : 'Final delivery charge is confirmed before dispatch.'}
                    </span>
                  )}
                </p>
              </div>
            </div>
            <div className="flex items-start gap-2.5">
              <RefreshCcw className="w-4 h-4 text-[#007185] shrink-0 mt-0.5" />
              <div>
                <p className="font-bold text-[#0F1111]">{product.returnWindowDays}-Day Return Policy</p>
                <p className="mt-0.5">
                  Easy review and replacement support for defective, damaged, or wrong items.
                </p>
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* Optional Product Video Showcase */}
      {parsedVideo && (
        <section
          id="pdp-product-video"
          className="mt-8 bg-white rounded-2xl border border-[#D5D9D9] p-5 sm:p-6 shadow-sm space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-[#EFF6FF] border border-[#BFDBFE] text-[#0B5FD7] flex items-center justify-center shrink-0">
                <Video className="w-4 h-4" />
              </div>
              <div>
                <h2 className="font-display text-lg font-extrabold text-[#0F1111]">
                  {product.videoTitle || (lang === 'bn' ? 'পণ্যের ভিডিও' : 'Product Video')}
                </h2>
                <p className="text-xs text-[#565959]">{parsedVideo.platformLabel}</p>
              </div>
            </div>
            <a
              href={parsedVideo.originalUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="h-8 px-3 rounded-lg border border-[#CBD5E1] hover:border-[#0B5FD7] text-xs font-semibold text-[#0F1111] hover:text-[#0B5FD7] inline-flex items-center gap-1.5 transition-colors"
            >
              <span>{lang === 'bn' ? 'নতুন ট্যাবে খুলুন' : 'Open Video'}</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>

          {(parsedVideo.kind === 'youtube' || parsedVideo.kind === 'vimeo') && parsedVideo.embedUrl ? (
            <div className="max-w-3xl aspect-video w-full rounded-xl overflow-hidden bg-slate-950 border border-[#E2E8F0]">
              <iframe
                src={parsedVideo.embedUrl}
                title={product.videoTitle || product.name}
                loading="lazy"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
                className="w-full h-full border-0"
              />
            </div>
          ) : parsedVideo.kind === 'direct' ? (
            <video
              src={parsedVideo.originalUrl}
              controls
              preload="metadata"
              className="max-w-3xl w-full max-h-[480px] rounded-xl bg-slate-950 border border-[#E2E8F0]"
            />
          ) : (
            <div className="max-w-2xl rounded-xl border border-[#BFDBFE] bg-[#F8FAFC] p-4 flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-[#334155]">
                {lang === 'bn'
                  ? `এই ভিডিওটি ${parsedVideo.platformLabel}-এ সরাসরি দেখতে নিচের বাটনে ক্লিক করুন।`
                  : `Watch this product video directly on ${parsedVideo.platformLabel}.`}
              </p>
              <a
                href={parsedVideo.originalUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="h-10 px-4 rounded-xl bg-[#0B5FD7] hover:bg-[#084BB0] text-white text-xs font-bold inline-flex items-center gap-2 transition-colors btn-press"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>{lang === 'bn' ? 'ভিডিও দেখুন' : 'Watch Video'}</span>
              </a>
            </div>
          )}
        </section>
      )}

      {/* Tabbed Detail Sections */}
      <section className="mt-10 bg-white rounded-2xl border border-[#D5D9D9] overflow-hidden shadow-sm">
        <div
          role="tablist"
          aria-label="Product information sections"
          className="flex items-center gap-1 overflow-x-auto border-b border-[#E5E7EB] px-4 lg:px-6 no-scrollbar bg-[#F9FAFB]"
        >
          {sectionTabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`px-4 py-3.5 text-sm font-bold border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                activeTab === tab.id
                  ? 'border-[#FA8900] text-[#0F1111] bg-white'
                  : 'border-transparent text-[#565959] hover:text-[#0F1111]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="p-6 lg:p-8 text-sm text-[#374151] leading-relaxed animate-fade-up" key={activeTab}>
          {activeTab === 'description' && (
            <div className="max-w-3xl space-y-4">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="text-xs font-semibold text-[#64748B] dark:text-[#94A3B8]">
                  {productLang === 'bn'
                    ? 'শুধুমাত্র এই পণ্যের বিবরণ বাংলায় দেখছেন'
                    : 'Viewing this product in English'}
                </span>
                <ProductLangToggle value={productLang} onChange={setProductLang} />
              </div>
              <p className="whitespace-pre-line">{displayProductDesc}</p>
              {product.features.length > 0 && (
                <div>
                  <h2 className="font-display text-base font-bold text-[#0F1111] mb-2">
                    {productLang === 'bn' ? 'প্রধান বৈশিষ্ট্য' : 'Key Highlights'}
                  </h2>
                  <ul className="list-disc pl-5 space-y-1.5">
                    {product.features.map((feat) => (
                      <li key={feat}>{feat}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          {activeTab === 'specs' && (
            <div className="max-w-2xl overflow-hidden rounded-xl border border-[#D5D9D9]">
              <table className="w-full text-sm">
                <tbody className="divide-y divide-[#E5E7EB]">
                  {product.specs.map((spec) => (
                    <tr key={spec.label}>
                      <th className="py-3 px-4 bg-[#F3F4F6] text-left font-bold text-[#374151] w-2/5">
                        {spec.label}
                      </th>
                      <td className="py-3 px-4 text-[#0F1111]">{spec.value}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {activeTab === 'delivery' && (
            <div className="max-w-3xl space-y-3">
              <p>
                {lang === 'bn'
                  ? 'ডেলিভারির আগে আমাদের টিম প্রতিটি ক্যাশ অন ডেলিভারি অর্ডার দ্রুত যাচাই ও নিশ্চিত করে। আপনার ডেলিভারি এলাকা অনুযায়ী চার্জ স্বয়ংক্রিয়ভাবে হিসাব হয়।'
                  : 'Cash on Delivery orders are confirmed promptly by the BazarMart BD support team before dispatch. Shipping rates calculate automatically based on your delivery zone.'}
              </p>
              <ul className="list-disc pl-5 space-y-1.5">
                <li>
                  {lang === 'bn' ? 'ঢাকা শহরের ভিতরে:' : 'Inside Dhaka City:'}{' '}
                  {formatBDT(settings.deliveryChargeInsideDhaka)} ({product.deliveryEstimateDhaka})
                </li>
                <li>
                  {lang === 'bn' ? 'ঢাকার বাইরে:' : 'Outside Dhaka:'}{' '}
                  {formatBDT(settings.deliveryChargeOutsideDhaka)} ({product.deliveryEstimateOutside})
                </li>
                {settings.freeDeliveryEnabled === true && settings.freeDeliveryThreshold > 0 && (
                  <li>
                    {lang === 'bn'
                      ? `${formatBDT(settings.freeDeliveryThreshold)} বা তার বেশি অর্ডারে স্বয়ংক্রিয়ভাবে ফ্রি ডেলিভারি প্রযোজ্য।`
                      : `Free delivery applies automatically on orders of ${formatBDT(settings.freeDeliveryThreshold)} or more.`}
                  </li>
                )}
              </ul>
              {settings.deliveryRatesConfirmed === false && (
                <p className="text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                  {lang === 'bn'
                    ? 'উপরে দেখানো ডেলিভারি চার্জ ও সময় কুরিয়ার পার্টনারের সাথে চূড়ান্ত যাচাই সাপেক্ষে।'
                    : 'Delivery charges and timelines shown above are provisional and pending final courier confirmation.'}
                </p>
              )}
            </div>
          )}

          {activeTab === 'returns' && (
            <div className="max-w-3xl space-y-3">
              <p>
                BazarMart BD provides a {product.returnWindowDays}-day return review window for products that arrive damaged, defective, or different from the confirmed order details.
              </p>
              <button
                type="button"
                onClick={() => navigate('/return-policy')}
                className="font-bold text-[#007185] hover:underline"
              >
                Read full Return &amp; Refund Policy →
              </button>
            </div>
          )}
        </div>
      </section>

      {/* Customer Reviews & Ratings (Amazon / Daraz-grade) */}
      <ProductReviewsSection
        product={product}
        autoOpenForm={autoOpenReview}
        onSummaryChange={setLiveReviewSummary}
      />

      {/* Product Q&A */}
      <div className="mt-8">
        <ProductQASection product={product} />
      </div>

      {/* Related Products */}
      <section className="mt-12">
        <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[#0F1111] mb-4">
          {t.pdp.relatedProducts}
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {relatedProducts.map((p) => (
            <ProductCard key={p.id} product={p} />
          ))}
        </div>
      </section>

      {/* Recently Viewed Products */}
      <div className="mt-8">
        <RecentlyViewedSection excludeProductId={product.id} />
      </div>

      {sizeChartOpen && (
        <SizeChartModal
          categorySlug={product.categorySlug}
          lang={lang}
          onClose={() => setSizeChartOpen(false)}
        />
      )}

      {/* Mobile Sticky Bottom Buy Bar */}
      <div className="fixed inset-x-0 bottom-[var(--mobile-nav-top)] z-30 bg-white/95 backdrop-blur-md border-t border-[#CBD5E1] px-3 py-2 lg:hidden shadow-[0_-4px_16px_rgba(7,22,46,0.08)]">
        <div className="max-w-2xl mx-auto flex items-center justify-between gap-2.5">
          <div className="min-w-0">
            <p className="text-[11px] text-[#526277] truncate">
              {getLocalizedProductName(product, lang)}
            </p>
            <p className="text-base font-extrabold text-[#C81E3A] tabular-nums">
              {formatBDT(product.sellingPrice)}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <a
              href={productWhatsAppHref}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Ask about this product on WhatsApp"
              className="w-10 h-10 rounded-xl bg-[#25D366] text-white flex items-center justify-center shadow-sm btn-press"
            >
              <SocialIcon id="whatsapp" className="w-5 h-5" />
            </a>
            <button
              type="button"
              disabled={!inStock}
              onClick={() => handleAddToCart(false)}
              className="h-10 px-5 rounded-xl btn-bm-gold text-sm font-extrabold shrink-0 disabled:bg-[#E2E8F0] disabled:text-[#64748B] disabled:shadow-none btn-press cursor-pointer"
            >
              {t.product.addToCart}
            </button>
          </div>
        </div>
      </div>

      {/* Fullscreen Pinch-Zoom Lightbox Modal */}
      {fullscreenOpen && (
        <div
          className="fixed inset-0 z-[70] bg-[#0F141B]/95 flex flex-col p-4 animate-backdrop-in"
          role="dialog"
          aria-modal="true"
          aria-label="Fullscreen product gallery"
        >
          <div className="flex items-center justify-between text-white pb-3 gap-3">
            <span className="text-sm font-semibold truncate">
              {displayProductName} ({activeImageIdx + 1}/{images.length})
            </span>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                aria-label="Zoom out fullscreen"
                disabled={zoomLevel <= 1}
                onClick={() => {
                  const next = clampZoom(+(zoomLevel - 0.5).toFixed(1));
                  setZoomLevel(next);
                  if (next <= 1) setPan({ x: 0, y: 0 });
                }}
                className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center disabled:opacity-40"
              >
                <ZoomOut className="w-4 h-4" />
              </button>
              <span className="text-xs font-mono tabular-nums min-w-[40px] text-center">
                {Math.round(zoomLevel * 100)}%
              </span>
              <button
                type="button"
                aria-label="Zoom in fullscreen"
                disabled={zoomLevel >= 3.5}
                onClick={() => setZoomLevel((z) => clampZoom(+(z + 0.5).toFixed(1)))}
                className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center disabled:opacity-40"
              >
                <ZoomIn className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setFullscreenOpen(false);
                  resetZoom();
                }}
                aria-label="Close fullscreen gallery"
                className="w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center ml-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>
          <div
            className="flex-1 flex items-center justify-center relative min-h-0 touch-none overflow-hidden"
            onTouchStart={handleGestureStart}
            onTouchMove={handleGestureMove}
            onTouchEnd={handleGestureEnd}
          >
            {images.length > 1 && zoomLevel <= 1 && (
              <button
                type="button"
                aria-label="Previous image"
                onClick={() => {
                  setActiveImageIdx((i) => (i - 1 + images.length) % images.length);
                  resetZoom();
                }}
                className="w-11 h-11 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center absolute left-2 z-10"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
            )}
            <div
              className="max-w-4xl w-full max-h-[82vh] aspect-[4/3] rounded-xl overflow-hidden bg-white transition-transform duration-150 ease-out"
              style={{
                transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoomLevel})`,
              }}
            >
              <ProductVisual image={activeImage} alt={activeImage.alt || product.name} className="w-full h-full pointer-events-none" />
            </div>
            {images.length > 1 && zoomLevel <= 1 && (
              <button
                type="button"
                aria-label="Next image"
                onClick={() => {
                  setActiveImageIdx((i) => (i + 1) % images.length);
                  resetZoom();
                }}
                className="w-11 h-11 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center absolute right-2 z-10"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            )}
          </div>
          <p className="text-center text-xs text-white/70 pt-2">
            Pinch with two fingers or use +/- to zoom in and out · Drag to pan when zoomed
          </p>
        </div>
      )}

      <ProductAiGuideModal
        open={aiGuideOpen}
        onClose={() => setAiGuideOpen(false)}
        product={product}
        settings={settings}
        productLang={productLang}
        onChangeLang={setProductLang}
        quantity={quantity}
        selectedVariantLabel={selectedVariant?.label}
        onAddToCart={() => handleAddToCart(false)}
        onOpenSizeChart={() => setSizeChartOpen(true)}
      />
    </main>
  );
};
