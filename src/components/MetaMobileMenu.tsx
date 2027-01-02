import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Clock,
  Crown,
  Globe,
  Monitor,
  Moon,
  Search,
  Sparkles,
  Sun,
  TrendingUp,
  X,
} from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { ProductVisual } from './ProductVisual';
import { SocialIcon } from './SocialIcons';
import { getCollectionVisualMeta } from './CollectionIconBanner';
import { useStore } from '../context/StoreContext';
import { useLanguage } from '../context/LanguageContext';
import { useTheme, type ThemeMode } from '../context/ThemeContext';
import { buildWhatsAppUrl, getDisplayCopyrightYearRange, SITE_CONFIG } from '../config/siteConfig';
import { calculateDiscountPercent, formatBDT } from '../utils/commerce';
import { getSearchSuggestions, splitHighlightSegments } from '../utils/smartSearch';
import { getCategoryTitle } from '../config/categoryCatalog';
import { useMerchandisingState } from '../utils/merchandisingStore';
import {
  isCollectionPubliclyVisible,
  resolveCollectionProducts,
  sanitizePublicCollection,
} from '../utils/merchandising';

export type MetaMenuInitialView = 'root' | 'search';
type MenuView = 'root' | 'shop' | 'categories' | 'collections' | 'resources' | 'search';

interface MetaMobileMenuProps {
  open: boolean;
  initialView?: MetaMenuInitialView;
  onClose: () => void;
}

export const MetaMobileMenu: React.FC<MetaMobileMenuProps> = ({
  open,
  initialView = 'root',
  onClose,
}) => {
  const {
    navigate,
    products,
    categories,
    blogPosts,
    settings,
    wishlistIds,
    recentSearches,
    recordSearch,
    clearRecentSearches,
    customerProfile,
  } = useStore();
  const { lang, setLang } = useLanguage();
  const { theme, resolvedTheme, setTheme } = useTheme();
  const merchandising = useMerchandisingState();

  const [rendered, setRendered] = useState(open);
  const [isClosing, setIsClosing] = useState(false);
  const [view, setView] = useState<MenuView>(initialView);
  const [prevView, setPrevView] = useState<MenuView>('root');
  const [direction, setDirection] = useState<'forward' | 'back'>('forward');
  const [query, setQuery] = useState('');
  const searchInputRef = useRef<HTMLInputElement>(null);
  const closeTimerRef = useRef<number | null>(null);
  const isClosingRef = useRef(false);
  const wasOpenRef = useRef(false);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const finishClose = useCallback((notifyParent: boolean) => {
    if (closeTimerRef.current) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    isClosingRef.current = false;
    wasOpenRef.current = false;
    setIsClosing(false);
    setRendered(false);
    if (notifyParent) {
      onCloseRef.current();
    }
  }, []);

  // Sync mount/open lifecycle strictly on `open` transitions so closing state never re-triggers open
  useEffect(() => {
    if (open && !wasOpenRef.current) {
      wasOpenRef.current = true;
      isClosingRef.current = false;
      if (closeTimerRef.current) {
        window.clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
      setRendered(true);
      setIsClosing(false);
      setView(initialView);
      setPrevView('root');
      setDirection('forward');
      if (initialView === 'search') {
        window.setTimeout(() => searchInputRef.current?.focus(), 140);
      }
    } else if (!open && wasOpenRef.current && !isClosingRef.current) {
      isClosingRef.current = true;
      setIsClosing(true);
      closeTimerRef.current = window.setTimeout(() => {
        finishClose(false);
      }, 240);
    }
  }, [open, initialView, finishClose]);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current) {
        window.clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
    };
  }, []);

  // Lock page scroll while full-screen menu is mounted
  useEffect(() => {
    if (!rendered) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [rendered]);

  // Focus input when entering search subview
  useEffect(() => {
    if (rendered && view === 'search') {
      const id = window.setTimeout(() => searchInputRef.current?.focus(), 100);
      return () => window.clearTimeout(id);
    }
  }, [rendered, view]);

  const requestClose = useCallback(() => {
    if (isClosingRef.current) return;
    isClosingRef.current = true;
    setIsClosing(true);
    if (closeTimerRef.current) window.clearTimeout(closeTimerRef.current);
    closeTimerRef.current = window.setTimeout(() => {
      finishClose(true);
    }, 240);
  }, [finishClose]);

  useEffect(() => {
    if (!rendered) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        requestClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [rendered, requestClose]);

  const goSub = (next: MenuView) => {
    setPrevView(view);
    setDirection('forward');
    setView(next);
  };

  const goBack = () => {
    setDirection('back');
    if (view === 'search' && prevView !== 'search') {
      setView(prevView);
    } else {
      setView('root');
      setPrevView('root');
    }
  };

  const goRoute = (to: string) => {
    requestClose();
    window.setTimeout(() => navigate(to), 40);
  };

  const submitSearch = (override?: string) => {
    const q = (override ?? query).trim();
    if (q) recordSearch(q);
    const params = new URLSearchParams();
    if (q) params.set('q', q);
    requestClose();
    window.setTimeout(() => navigate(`/search${params.toString() ? `?${params.toString()}` : ''}`), 40);
  };

  const visibleCollections = useMemo(() => {
    const now = Date.now();
    return merchandising.collections
      .filter((col) => isCollectionPubliclyVisible(col, now))
      .map((col) => {
        const safe = sanitizePublicCollection(col);
        const items = resolveCollectionProducts(safe, products);
        return { collection: safe, count: items.length };
      })
      .filter((entry) => entry.count > 0)
      .slice(0, 12);
  }, [merchandising.collections, products]);

  const popularProducts = useMemo(() => {
    const featured = products.filter(
      (p) => p.tags.includes('bestseller') || p.tags.includes('deal') || p.tags.includes('featured')
    );
    return (featured.length > 0 ? featured : products).slice(0, 6);
  }, [products]);

  const quickPages = useMemo(
    () => [
      { label: 'Home', labelBn: 'হোম', to: '/' },
      { label: 'Deals & Offers', labelBn: 'অফার ও ডিলস', to: '/deals' },
      { label: 'Collections', labelBn: 'কালেকশন', to: '/collections' },
      { label: 'Subscription Plans', labelBn: 'সাবস্ক্রিপশন প্ল্যান', to: '/subscription' },
      { label: 'Best Sellers', labelBn: 'সেরা বিক্রিত', to: '/search?tag=bestseller' },
      { label: 'New Arrivals', labelBn: 'নতুন পণ্য', to: '/search?tag=new' },
      { label: 'Track Order', labelBn: 'অর্ডার ট্র্যাক করুন', to: '/track-order' },
      { label: 'Wishlist', labelBn: 'উইশলিস্ট', to: '/wishlist' },
      ...(blogPosts.length > 0 && settings.showBlogOnHomepage !== false
        ? [{ label: 'Blog & Updates', labelBn: 'ব্লগ ও আপডেট', to: '/blog' }]
        : []),
      { label: 'Shipping Policy', labelBn: 'ডেলিভারি পলিসি', to: '/shipping-policy' },
      { label: 'Return Policy', labelBn: 'রিটার্ন পলিসি', to: '/return-policy' },
      { label: 'FAQ & Help', labelBn: 'প্রশ্নোত্তর ও সাহায্য', to: '/faq' },
      { label: 'Contact Support', labelBn: 'যোগাযোগ ও সাপোর্ট', to: '/contact' },
    ],
    [blogPosts.length, settings.showBlogOnHomepage]
  );

  const smartResults = useMemo(() => {
    const q = query.trim();
    if (!q) return null;
    return getSearchSuggestions(products, categories, q, {
      productLimit: 8,
      categoryLimit: 4,
      termLimit: 4,
    });
  }, [products, categories, query]);

  const matchedPages = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return quickPages.filter(
      (p) => p.label.toLowerCase().includes(q) || p.labelBn.toLowerCase().includes(q)
    );
  }, [query, quickPages]);

  const renderHighlight = (text: string, q: string) => {
    const segs = splitHighlightSegments(text, q);
    return segs.map((seg, i) =>
      seg.highlight ? (
        <mark
          key={i}
          className="bg-[#FFD24C]/40 dark:bg-[#FFD24C]/25 text-[#07162E] dark:text-[#FEF08A] font-bold rounded-[3px] px-0.5"
        >
          {seg.text}
        </mark>
      ) : (
        <span key={i}>{seg.text}</span>
      )
    );
  };

  if (!rendered) return null;

  const isDark = resolvedTheme === 'dark';
  const accountRoute = customerProfile ? '/account' : '/login';
  const subAnimClass = direction === 'forward' ? 'animate-meta-sub-in' : 'animate-meta-back-in';

  const viewTitleMap: Record<Exclude<MenuView, 'root' | 'search'>, string> = {
    shop: lang === 'bn' ? 'শপ করুন' : 'Shop',
    categories: lang === 'bn' ? 'ক্যাটাগরি' : 'Categories',
    collections: lang === 'bn' ? 'কালেকশন' : 'Collections',
    resources: lang === 'bn' ? 'রিসোর্স ও হেল্প' : 'Resources & Help',
  };

  const themeOptions: Array<{ id: ThemeMode; label: string; Icon: React.FC<{ className?: string }> }> = [
    { id: 'light', label: lang === 'bn' ? 'লাইট' : 'Light', Icon: Sun },
    { id: 'dark', label: lang === 'bn' ? 'ডার্ক' : 'Dark', Icon: Moon },
    { id: 'system', label: lang === 'bn' ? 'সিস্টেম' : 'System', Icon: Monitor },
  ];

  // Shared surface tokens matching the crisp dev.meta.ai minimal aesthetic with BazarMart BD accents
  const circleBtn =
    'w-10 h-10 rounded-full flex items-center justify-center border border-[#E2E8F0] dark:border-white/12 bg-white dark:bg-[#1C2333] text-[#0B192C] dark:text-[#F1F5F9] hover:bg-[#F1F5F9] dark:hover:bg-[#273147] transition-colors shrink-0 btn-press cursor-pointer';
  const groupCard =
    'rounded-2xl bg-white dark:bg-[#141A26] border border-[#E2E8F0] dark:border-white/10 divide-y divide-[#EEF2F6] dark:divide-white/[0.07] overflow-hidden shadow-[0_2px_12px_rgba(7,22,46,0.04)] dark:shadow-none';
  const rowBtn =
    'w-full flex items-center justify-between gap-3 px-4 py-3.5 text-left text-[15px] font-semibold text-[#0B192C] dark:text-[#F1F5F9] hover:bg-[#F8FAFC] dark:hover:bg-white/[0.04] active:bg-[#F1F5F9] dark:active:bg-white/[0.08] transition-colors cursor-pointer';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={lang === 'bn' ? 'নেভিগেশন মেনু' : 'Navigation menu'}
      className={`fixed inset-0 z-[60] flex flex-col bg-[#F5F7FB] dark:bg-[#090D14] text-[#0B192C] dark:text-[#F1F5F9] ${
        isClosing ? 'animate-meta-menu-out' : 'animate-meta-menu-in'
      }`}
    >
      {/* Top Bar */}
      <div className="shrink-0 h-[64px] px-4 flex items-center justify-between gap-2.5 border-b border-[#E2E8F0]/80 dark:border-white/[0.08] bg-[#F5F7FB]/95 dark:bg-[#090D14]/95 backdrop-blur-md">
        {view === 'root' ? (
          <>
            <button
              type="button"
              onClick={() => goRoute('/')}
              aria-label="BazarMart BD Home"
              className="inline-flex items-center py-1 rounded-lg cursor-pointer"
            >
              <BrandLogo variant={isDark ? 'light' : 'dark'} transparent compact />
            </button>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => goSub('search')}
                aria-label={lang === 'bn' ? 'সার্চ খুলুন' : 'Open search'}
                className={circleBtn}
              >
                <Search className="w-[18px] h-[18px]" />
              </button>
              <button
                type="button"
                onClick={requestClose}
                aria-label={lang === 'bn' ? 'মেনু বন্ধ করুন' : 'Close menu'}
                className={circleBtn}
              >
                <X className="w-[19px] h-[19px]" />
              </button>
            </div>
          </>
        ) : view === 'search' ? (
          <>
            <button
              type="button"
              onClick={goBack}
              aria-label={lang === 'bn' ? 'পেছনে যান' : 'Back'}
              className={circleBtn}
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                submitSearch();
              }}
              className="flex-1 min-w-0 flex items-center gap-2 h-10 px-3.5 rounded-full bg-white dark:bg-[#1C2333] border border-[#CBD5E1] dark:border-white/15 focus-within:border-[#0B5FD7] dark:focus-within:border-[#60A5FA] transition-colors"
              role="search"
            >
              <Search className="w-4 h-4 text-[#64748B] dark:text-[#94A3B8] shrink-0" />
              <input
                ref={searchInputRef}
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={lang === 'bn' ? 'পণ্য, ক্যাটাগরি বা ব্র্যান্ড খুঁজুন...' : 'Search products, categories, brands...'}
                className="flex-1 min-w-0 bg-transparent text-[14px] text-[#0B192C] dark:text-[#F1F5F9] placeholder:text-[#64748B] dark:placeholder:text-[#94A3B8] focus:outline-none"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label="Clear search"
                  className="text-[#64748B] hover:text-[#0B192C] dark:text-[#94A3B8] dark:hover:text-white p-0.5 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </form>
            <button
              type="button"
              onClick={requestClose}
              aria-label={lang === 'bn' ? 'বন্ধ করুন' : 'Close'}
              className={circleBtn}
            >
              <X className="w-[19px] h-[19px]" />
            </button>
          </>
        ) : (
          <>
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={goBack}
                aria-label={lang === 'bn' ? 'পেছনে যান' : 'Back'}
                className={circleBtn}
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <h2 className="font-display text-[17px] font-bold tracking-tight truncate">
                {viewTitleMap[view]}
              </h2>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => goSub('search')}
                aria-label={lang === 'bn' ? 'সার্চ খুলুন' : 'Open search'}
                className={circleBtn}
              >
                <Search className="w-[18px] h-[18px]" />
              </button>
              <button
                type="button"
                onClick={requestClose}
                aria-label={lang === 'bn' ? 'মেনু বন্ধ করুন' : 'Close menu'}
                className={circleBtn}
              >
                <X className="w-[19px] h-[19px]" />
              </button>
            </div>
          </>
        )}
      </div>

      {/* Scrollable Content */}
      <div className="flex-1 overflow-y-auto px-4 py-5 pb-8">
        <div className="max-w-lg mx-auto w-full">
          {/* ROOT VIEW */}
          {view === 'root' && (
            <div className={`space-y-4 ${subAnimClass}`}>
              <div className={groupCard}>
                <button type="button" onClick={() => goSub('shop')} className={rowBtn}>
                  <span>{lang === 'bn' ? 'শপ করুন' : 'Shop'}</span>
                  <ChevronRight className="w-4 h-4 text-[#64748B] dark:text-[#94A3B8]" />
                </button>
                <button type="button" onClick={() => goSub('categories')} className={rowBtn}>
                  <span>{lang === 'bn' ? 'ক্যাটাগরি' : 'Categories'}</span>
                  <ChevronRight className="w-4 h-4 text-[#64748B] dark:text-[#94A3B8]" />
                </button>
                <button type="button" onClick={() => goSub('collections')} className={rowBtn}>
                  <span>{lang === 'bn' ? 'কালেকশন' : 'Collections'}</span>
                  <ChevronRight className="w-4 h-4 text-[#64748B] dark:text-[#94A3B8]" />
                </button>
                <button type="button" onClick={() => goSub('resources')} className={rowBtn}>
                  <span>{lang === 'bn' ? 'রিসোর্স ও হেল্প' : 'Resources & Help'}</span>
                  <ChevronRight className="w-4 h-4 text-[#64748B] dark:text-[#94A3B8]" />
                </button>
                <button
                  type="button"
                  onClick={() => goRoute('/subscription')}
                  data-testid="menu-subscription-btn"
                  className={rowBtn}
                >
                  <span className="inline-flex items-center gap-2 min-w-0">
                    <span className="w-6 h-6 rounded-md bg-gradient-to-br from-[#F59E0B] via-[#EC4899] to-[#6366F1] text-white flex items-center justify-center shrink-0 shadow-xs">
                      <Crown className="w-3.5 h-3.5" />
                    </span>
                    <span className="truncate font-bold">
                      {lang === 'bn' ? 'সাবস্ক্রিপশন (ই-বুক ও AI)' : 'Subscription (eBooks & AI)'}
                    </span>
                  </span>
                  <span className="inline-flex items-center gap-1.5 shrink-0">
                    <span className="text-[11px] font-extrabold text-[#B45309] dark:text-[#FCD34D] tabular-nums">
                      {lang === 'bn' ? '৳২৪৫/মাস' : '৳245/mo'}
                    </span>
                    <ChevronRight className="w-4 h-4 text-[#64748B] dark:text-[#94A3B8]" />
                  </span>
                </button>

                {/* Inline Language Switcher Row */}
                <div className="w-full flex items-center justify-between gap-3 px-4 py-3">
                  <span className="inline-flex items-center gap-2 text-[15px] font-semibold">
                    <Globe className="w-4 h-4 text-[#0B5FD7] dark:text-[#60A5FA]" />
                    <span>{lang === 'bn' ? 'ভাষা' : 'Language'}</span>
                  </span>
                  <div
                    role="group"
                    aria-label="Website language"
                    className="inline-flex items-center p-0.5 rounded-full bg-[#EEF2F6] dark:bg-[#0D1117] border border-[#CBD5E1]/70 dark:border-white/10"
                  >
                    <button
                      type="button"
                      aria-pressed={lang === 'en'}
                      onClick={() => setLang('en')}
                      className={`h-7 px-3 rounded-full text-xs font-bold transition-all cursor-pointer ${
                        lang === 'en'
                          ? 'bg-[#0B5FD7] text-white shadow-xs'
                          : 'text-[#475569] dark:text-[#94A3B8]'
                      }`}
                    >
                      EN
                    </button>
                    <button
                      type="button"
                      aria-pressed={lang === 'bn'}
                      onClick={() => setLang('bn')}
                      className={`h-7 px-3 rounded-full text-xs font-bold transition-all cursor-pointer ${
                        lang === 'bn'
                          ? 'bg-[#0B5FD7] text-white shadow-xs'
                          : 'text-[#475569] dark:text-[#94A3B8]'
                      }`}
                    >
                      বাংলা
                    </button>
                  </div>
                </div>

                <button type="button" onClick={() => goRoute(accountRoute)} className={rowBtn}>
                  <span className="inline-flex items-center gap-2">
                    <span>
                      {customerProfile
                        ? lang === 'bn'
                          ? 'আমার অ্যাকাউন্ট'
                          : 'My Account'
                        : lang === 'bn'
                        ? 'সাইন ইন / অ্যাকাউন্ট'
                        : 'Sign in / Account'}
                    </span>
                    {wishlistIds.length > 0 && (
                      <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-[#EFF6FF] dark:bg-[#0B5FD7]/20 text-[#0B5FD7] dark:text-[#60A5FA] tabular-nums">
                        {wishlistIds.length} ♥
                      </span>
                    )}
                  </span>
                  <ArrowUpRight className="w-4 h-4 text-[#64748B] dark:text-[#94A3B8]" />
                </button>
              </div>

              {/* Stacked Pill CTAs (matching dev.meta.ai hierarchy, preserving BazarMart BD cobalt + WhatsApp) */}
              <div className="space-y-2.5 pt-2">
                <a
                  href={buildWhatsAppUrl()}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={requestClose}
                  className="w-full h-12 rounded-full border border-[#CBD5E1] dark:border-white/15 bg-white dark:bg-[#141A26] hover:bg-[#F8FAFC] dark:hover:bg-[#1C2333] text-[#0B192C] dark:text-[#F1F5F9] text-[14px] font-bold flex items-center justify-center gap-2 transition-colors btn-press"
                >
                  <SocialIcon id="whatsapp" className="w-4 h-4 text-[#25D366]" />
                  <span>{lang === 'bn' ? 'হোয়াটসঅ্যাপ সাপোর্ট' : 'WhatsApp Support'}</span>
                </a>
                <button
                  type="button"
                  onClick={() => goRoute('/deals')}
                  className="w-full h-12 rounded-full bg-[#0B5FD7] hover:bg-[#084BB0] text-white text-[14px] font-bold flex items-center justify-center gap-2 shadow-[0_8px_22px_rgba(11,95,215,0.28)] transition-colors btn-press cursor-pointer"
                >
                  <span>{lang === 'bn' ? 'কেনাকাটা শুরু করুন' : 'Start Shopping'}</span>
                </button>
              </div>

              {/* 3-Way Light / Dark / System Theme Switcher */}
              <div className="pt-3 flex justify-center">
                <div
                  role="group"
                  aria-label={lang === 'bn' ? 'থিম নির্বাচন করুন' : 'Select theme'}
                  className="inline-flex items-center p-1 rounded-full bg-[#E9EEF5] dark:bg-[#141A26] border border-[#CBD5E1]/70 dark:border-white/10"
                >
                  {themeOptions.map(({ id, label, Icon }) => {
                    const active = theme === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setTheme(id)}
                        className={`h-8 px-3.5 rounded-full text-xs font-bold inline-flex items-center gap-1.5 transition-all cursor-pointer ${
                          active
                            ? 'bg-white dark:bg-[#273147] text-[#0B192C] dark:text-white shadow-xs'
                            : 'text-[#526277] dark:text-[#94A3B8] hover:text-[#0B192C] dark:hover:text-white'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        <span>{label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Quiet Footer */}
              <footer className="pt-5 text-center space-y-2 text-[12px] text-[#64748B] dark:text-[#94A3B8]">
                <div className="flex items-center justify-center flex-wrap gap-x-4 gap-y-1">
                  <button type="button" onClick={() => goRoute('/terms')} className="hover:underline cursor-pointer">
                    {lang === 'bn' ? 'শর্তাবলী' : 'Terms'}
                  </button>
                  <button type="button" onClick={() => goRoute('/privacy-policy')} className="hover:underline cursor-pointer">
                    {lang === 'bn' ? 'প্রাইভেসি' : 'Privacy'}
                  </button>
                  <button type="button" onClick={() => goRoute('/return-policy')} className="hover:underline cursor-pointer">
                    {lang === 'bn' ? 'রিটার্ন' : 'Returns'}
                  </button>
                  <button type="button" onClick={() => goRoute('/contact')} className="hover:underline cursor-pointer">
                    {lang === 'bn' ? 'হেল্প' : 'Help'}
                  </button>
                </div>
                <p>
                  {SITE_CONFIG.brandName} © {getDisplayCopyrightYearRange()}
                </p>
              </footer>
            </div>
          )}

          {/* SHOP SUBVIEW */}
          {view === 'shop' && (
            <div className={`space-y-4 ${subAnimClass}`}>
              <div className={groupCard}>
                {[
                  { label: 'All Products', labelBn: 'সকল পণ্য', to: '/search' },
                  { label: 'Deals & Offers', labelBn: 'অফার ও ডিলস', to: '/deals' },
                  { label: 'Best Sellers', labelBn: 'সেরা বিক্রিত', to: '/search?tag=bestseller' },
                  { label: 'New Arrivals', labelBn: 'নতুন সংযোজন', to: '/search?tag=new' },
                  { label: 'Wishlist', labelBn: `উইশলিস্ট (${wishlistIds.length})`, to: '/wishlist' },
                  { label: 'Track Order', labelBn: 'অর্ডার ট্র্যাক করুন', to: '/track-order' },
                ].map((item) => (
                  <button key={item.to} type="button" onClick={() => goRoute(item.to)} className={rowBtn}>
                    <span>{lang === 'bn' ? item.labelBn : item.label}</span>
                    <ArrowUpRight className="w-4 h-4 text-[#64748B] dark:text-[#94A3B8]" />
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* CATEGORIES SUBVIEW */}
          {view === 'categories' && (
            <div className={`space-y-4 ${subAnimClass}`}>
              <div className={groupCard}>
                <button type="button" onClick={() => goRoute('/categories')} className={rowBtn}>
                  <span className="text-[#0B5FD7] dark:text-[#60A5FA]">
                    {lang === 'bn' ? 'সব ক্যাটাগরি ডিরেক্টরি দেখুন' : 'Browse all categories'}
                  </span>
                  <ArrowUpRight className="w-4 h-4 text-[#0B5FD7] dark:text-[#60A5FA]" />
                </button>
                {categories.map((cat) => (
                  <button
                    key={cat.slug}
                    type="button"
                    onClick={() => goRoute(`/category/${cat.slug}`)}
                    className={rowBtn}
                  >
                    <span className="truncate">{getCategoryTitle(cat, lang)}</span>
                    <ChevronRight className="w-4 h-4 text-[#64748B] dark:text-[#94A3B8] shrink-0" />
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* COLLECTIONS SUBVIEW (with matched icons!) */}
          {view === 'collections' && (
            <div className={`space-y-4 ${subAnimClass}`}>
              <div className={groupCard}>
                <button type="button" onClick={() => goRoute('/collections')} className={rowBtn}>
                  <span className="text-[#0B5FD7] dark:text-[#60A5FA]">
                    {lang === 'bn' ? 'সব কালেকশন দেখুন' : 'View all collections'}
                  </span>
                  <ArrowUpRight className="w-4 h-4 text-[#0B5FD7] dark:text-[#60A5FA]" />
                </button>
                {visibleCollections.map(({ collection, count }) => {
                  const meta = getCollectionVisualMeta(collection.slug, collection.name, collection.type);
                  const Icon = meta.Icon;
                  const title = lang === 'bn' && collection.nameBn ? collection.nameBn : collection.name;
                  return (
                    <button
                      key={collection.id}
                      type="button"
                      onClick={() => goRoute(`/collections/${collection.slug}`)}
                      className={rowBtn}
                    >
                      <span className="inline-flex items-center gap-3 min-w-0">
                        <span
                          className={`w-8 h-8 rounded-xl inline-flex items-center justify-center shrink-0 ${meta.iconBoxClass}`}
                        >
                          <Icon className="w-4 h-4" />
                        </span>
                        <span className="truncate">{title}</span>
                      </span>
                      <span className="inline-flex items-center gap-1.5 shrink-0">
                        <span className="text-[11px] font-bold text-[#64748B] dark:text-[#94A3B8] tabular-nums">
                          {count}
                        </span>
                        <ChevronRight className="w-4 h-4 text-[#64748B] dark:text-[#94A3B8]" />
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* RESOURCES & HELP SUBVIEW */}
          {view === 'resources' && (
            <div className={`space-y-4 ${subAnimClass}`}>
              <div className={groupCard}>
                {[
                  { label: 'Track Your Order', labelBn: 'অর্ডার ট্র্যাক করুন', to: '/track-order' },
                  { label: 'Shipping & Delivery', labelBn: 'ডেলিভারি তথ্য', to: '/shipping-policy' },
                  { label: 'Return & Refund Policy', labelBn: 'রিটার্ন ও রিফান্ড পলিসি', to: '/return-policy' },
                  { label: 'FAQ', labelBn: 'সাধারণ প্রশ্নোত্তর', to: '/faq' },
                  ...(blogPosts.length > 0 && settings.showBlogOnHomepage !== false
                    ? [{ label: 'Blog & Updates', labelBn: 'ব্লগ ও আপডেট', to: '/blog' }]
                    : []),
                  { label: 'About BazarMart BD', labelBn: 'আমাদের সম্পর্কে', to: '/about' },
                  { label: 'Contact Support', labelBn: 'যোগাযোগ ও সাপোর্ট', to: '/contact' },
                ].map((item) => (
                  <button key={item.to} type="button" onClick={() => goRoute(item.to)} className={rowBtn}>
                    <span>{lang === 'bn' ? item.labelBn : item.label}</span>
                    <ArrowUpRight className="w-4 h-4 text-[#64748B] dark:text-[#94A3B8]" />
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* DEDICATED FULL-SCREEN SEARCH VIEW */}
          {view === 'search' && (
            <div className={`space-y-5 ${subAnimClass}`}>
              {!query.trim() ? (
                <>
                  {recentSearches.length > 0 && (
                    <section className="space-y-2.5">
                      <div className="flex items-center justify-between px-1">
                        <h3 className="text-xs font-bold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8]">
                          {lang === 'bn' ? 'সাম্প্রতিক সার্চ' : 'Recent searches'}
                        </h3>
                        <button
                          type="button"
                          onClick={clearRecentSearches}
                          className="text-xs font-semibold text-[#0B5FD7] dark:text-[#60A5FA] hover:underline cursor-pointer"
                        >
                          {lang === 'bn' ? 'মুছে ফেলুন' : 'Clear'}
                        </button>
                      </div>
                      <div className={groupCard}>
                        {recentSearches.slice(0, 5).map((term) => (
                          <button
                            key={term}
                            type="button"
                            onClick={() => {
                              setQuery(term);
                              submitSearch(term);
                            }}
                            className={rowBtn}
                          >
                            <span className="inline-flex items-center gap-2.5 min-w-0">
                              <Clock className="w-4 h-4 text-[#64748B] dark:text-[#94A3B8] shrink-0" />
                              <span className="truncate font-medium">{term}</span>
                            </span>
                            <ChevronRight className="w-4 h-4 text-[#64748B] dark:text-[#94A3B8] shrink-0" />
                          </button>
                        ))}
                      </div>
                    </section>
                  )}

                  {popularProducts.length > 0 && (
                    <section className="space-y-2.5">
                      <div className="flex items-center gap-1.5 px-1">
                        <TrendingUp className="w-3.5 h-3.5 text-[#0B5FD7] dark:text-[#60A5FA]" />
                        <h3 className="text-xs font-bold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8]">
                          {lang === 'bn' ? 'জনপ্রিয় পণ্য' : 'Popular right now'}
                        </h3>
                      </div>
                      <div className={groupCard}>
                        {popularProducts.map((p) => {
                          const disc = calculateDiscountPercent(p.sellingPrice, p.originalPrice);
                          return (
                            <button
                              key={p.id}
                              type="button"
                              onClick={() => goRoute(`/product/${p.slug}`)}
                              className="w-full flex items-center gap-3 px-3.5 py-2.5 text-left hover:bg-[#F8FAFC] dark:hover:bg-white/[0.04] transition-colors cursor-pointer"
                            >
                              <div className="w-12 h-12 rounded-xl overflow-hidden bg-[#EEF2F7] dark:bg-[#1C2333] shrink-0">
                                <ProductVisual image={p.images[0]} alt={p.name} className="w-full h-full" />
                              </div>
                              <div className="flex-1 min-w-0">
                                <p className="text-[13px] font-semibold truncate">{p.name}</p>
                                <div className="flex items-center gap-2 mt-0.5">
                                  <span className="text-xs font-extrabold text-[#C81E3A] dark:text-[#FB7185] tabular-nums">
                                    {formatBDT(p.sellingPrice)}
                                  </span>
                                  {disc > 0 && (
                                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#E11D48]/10 text-[#E11D48] dark:text-[#FDA4AF] tabular-nums">
                                      -{disc}%
                                    </span>
                                  )}
                                </div>
                              </div>
                              <ChevronRight className="w-4 h-4 text-[#64748B] dark:text-[#94A3B8] shrink-0" />
                            </button>
                          );
                        })}
                      </div>
                    </section>
                  )}
                </>
              ) : (
                <>
                  {/* Did You Mean */}
                  {smartResults?.didYouMean && (
                    <button
                      type="button"
                      onClick={() => setQuery(smartResults.didYouMean!)}
                      className="w-full flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#EFF6FF] dark:bg-[#0B5FD7]/15 border border-[#BFDBFE] dark:border-[#60A5FA]/30 text-xs font-semibold text-[#0B5FD7] dark:text-[#93C5FD] cursor-pointer"
                    >
                      <Sparkles className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        {lang === 'bn' ? 'আপনি কি বোঝাতে চেয়েছেন:' : 'Did you mean:'}{' '}
                        <strong className="underline">{smartResults.didYouMean}</strong>?
                      </span>
                    </button>
                  )}

                  {/* Matched Categories */}
                  {smartResults && smartResults.categories.length > 0 && (
                    <section className="space-y-2">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8] px-1">
                        {lang === 'bn' ? 'ক্যাটাগরি' : 'Categories'}
                      </h3>
                      <div className={groupCard}>
                        {smartResults.categories.map((entry) => {
                          const cat = entry.category;
                          return (
                            <button
                              key={cat.slug}
                              type="button"
                              onClick={() => goRoute(`/category/${cat.slug}`)}
                              className={rowBtn}
                            >
                              <span className="truncate">
                                {renderHighlight(getCategoryTitle(cat, lang), query)}
                              </span>
                              <ArrowUpRight className="w-4 h-4 text-[#64748B] dark:text-[#94A3B8] shrink-0" />
                            </button>
                          );
                        })}
                      </div>
                    </section>
                  )}

                  {/* Matched Pages */}
                  {matchedPages.length > 0 && (
                    <section className="space-y-2">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8] px-1">
                        {lang === 'bn' ? 'পেজ ও শর্টকাট' : 'Pages'}
                      </h3>
                      <div className={groupCard}>
                        {matchedPages.slice(0, 4).map((p) => (
                          <button key={p.to} type="button" onClick={() => goRoute(p.to)} className={rowBtn}>
                            <span>{renderHighlight(lang === 'bn' ? p.labelBn : p.label, query)}</span>
                            <ArrowUpRight className="w-4 h-4 text-[#64748B] dark:text-[#94A3B8]" />
                          </button>
                        ))}
                      </div>
                    </section>
                  )}

                  {/* Matched Products */}
                  {smartResults && smartResults.products.length > 0 ? (
                    <section className="space-y-2">
                      <div className="flex items-center justify-between px-1">
                        <h3 className="text-xs font-bold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8]">
                          {lang === 'bn' ? 'পণ্যসমূহ' : 'Products'}
                        </h3>
                        <button
                          type="button"
                          onClick={() => submitSearch()}
                          className="text-xs font-bold text-[#0B5FD7] dark:text-[#60A5FA] hover:underline cursor-pointer"
                        >
                          {lang === 'bn' ? 'সব দেখুন →' : 'See all →'}
                        </button>
                      </div>
                      <div className={groupCard}>
                        {smartResults.products.map((match) => {
                          const p = match.product;
                          const disc = calculateDiscountPercent(p.sellingPrice, p.originalPrice);
                          return (
                            <button
                              key={p.id}
                              type="button"
                              onClick={() => goRoute(`/product/${p.slug}`)}
                              className="w-full flex items-center gap-3 px-3.5 py-2.5 text-left hover:bg-[#F8FAFC] dark:hover:bg-white/[0.04] transition-colors cursor-pointer"
                            >
                              <div className="w-12 h-12 rounded-xl overflow-hidden bg-[#EEF2F7] dark:bg-[#1C2333] shrink-0">
                                <ProductVisual image={p.images[0]} alt={p.name} className="w-full h-full" />
                              </div>
                              <div className="flex-1 min-w-0">
                                <p className="text-[13px] font-semibold line-clamp-1">
                                  {renderHighlight(p.name, query)}
                                </p>
                                <div className="flex items-center gap-2 mt-0.5">
                                  <span className="text-xs font-extrabold text-[#C81E3A] dark:text-[#FB7185] tabular-nums">
                                    {formatBDT(p.sellingPrice)}
                                  </span>
                                  {disc > 0 && (
                                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#E11D48]/10 text-[#E11D48] dark:text-[#FDA4AF] tabular-nums">
                                      -{disc}%
                                    </span>
                                  )}
                                </div>
                              </div>
                              <ChevronRight className="w-4 h-4 text-[#64748B] dark:text-[#94A3B8] shrink-0" />
                            </button>
                          );
                        })}
                      </div>
                    </section>
                  ) : (
                    matchedPages.length === 0 &&
                    (!smartResults || smartResults.categories.length === 0) && (
                      <div className="py-10 text-center space-y-2">
                        <p className="text-sm font-bold">
                          {lang === 'bn'
                            ? `"${query}" এর কোনো ফলাফল পাওয়া যায়নি`
                            : `No results found for "${query}"`}
                        </p>
                        <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                          {lang === 'bn'
                            ? 'অন্য কোনো শব্দ বা ক্যাটাগরি লিখে চেষ্টা করুন।'
                            : 'Try another keyword or browse our categories.'}
                        </p>
                      </div>
                    )
                  )}
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
