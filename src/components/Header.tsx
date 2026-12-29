import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpRight,
  ChevronDown,
  ChevronRight,
  Flame,
  Globe,
  Heart,
  MapPin,
  Menu,
  Phone,
  Search,
  ShoppingCart,
  Sparkles,
  Tag,
  TrendingUp,
  User,
  X,
} from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { ProductVisual } from './ProductVisual';
import { SocialIcon } from './SocialIcons';
import { PWAInstallButton } from './PWAInstallButton';
import { useStore } from '../context/StoreContext';
import { useLanguage } from '../context/LanguageContext';
import { buildWhatsAppUrl, SITE_CONFIG } from '../config/siteConfig';
import { calculateDiscountPercent, filterAndSortProducts, formatBDT } from '../utils/commerce';
import { getSearchSuggestions, splitHighlightSegments } from '../utils/smartSearch';
import { MOBILE_SEARCH_EVENT } from './MobileBottomNav';
import { openCartDrawer } from './CartDrawer';
import { getCategoryTitle } from '../config/categoryCatalog';

const MEGA_MENU_GROUPS = [
  {
    key: 'fashion',
    title: 'Winter & Fashion',
    titleBn: 'উইন্টার ও ফ্যাশন',
    links: [
      { label: 'Winter Fashion & Warm Wear', labelBn: 'উইন্টার ফ্যাশন ও শীতবস্ত্র', to: '/category/winter-collection' },
      { label: "Men's Fashion", labelBn: 'মেন্স ফ্যাশন', to: '/category/mens-fashion' },
      { label: "Women's Fashion", labelBn: 'ওমেন্স ফ্যাশন', to: '/category/womens-fashion' },
      { label: 'Couple & Combo Fashion', labelBn: 'কাপল ও কম্বো ফ্যাশন', to: '/category/couple-combo-fashion' },
      { label: 'Unisex Fashion', labelBn: 'ইউনিসেক্স ফ্যাশন', to: '/category/unisex-fashion' },
      { label: 'Kids Collection', labelBn: 'কিডস কালেকশন', to: '/category/kids-collection' },
      { label: 'Modest Fashion & Borka', labelBn: 'মডেস্ট ফ্যাশন ও বোরকা', to: '/category/modest-fashion' },
      { label: 'Footwear & Shoes', labelBn: 'জুতা ও ফুটওয়্যার', to: '/category/footwear' },
    ],
  },
  {
    key: 'home',
    title: 'Home, Warmth & Grocery',
    titleBn: 'ঘর, বেডিং ও গ্রোসারি',
    links: [
      { label: 'Blankets, Comforters & Bedding', labelBn: 'কম্বল, কমফোর্টার ও বেডিং', to: '/category/bedding-blankets' },
      { label: 'Winter & Home Appliances', labelBn: 'উইন্টার ও হোম অ্যাপ্লায়েন্স', to: '/category/winter-appliances' },
      { label: 'Home & Living', labelBn: 'হোম অ্যান্ড লিভিং', to: '/category/home-living' },
      { label: 'Kitchen & Dining', labelBn: 'কিচেন ও ডাইনিং', to: '/category/kitchen-dining' },
      { label: 'Organic Foods & Grocery', labelBn: 'অর্গানিক ফুড ও গ্রোসারি', to: '/category/organic-grocery' },
      { label: 'Tools & Home Cleaning', labelBn: 'টুলস ও ক্লিনিং', to: '/category/tools-cleaning' },
    ],
  },
  {
    key: 'electronics',
    title: 'Tech, Office & Auto',
    titleBn: 'টেক, অফিস ও অটো',
    links: [
      { label: 'Electronics & Audio', labelBn: 'ইলেকট্রনিক্স ও অডিও', to: '/category/electronics' },
      { label: 'Mobile Accessories', labelBn: 'মোবাইল অ্যাক্সেসরিজ', to: '/category/mobile-accessories' },
      { label: 'Computers & Office Tech', labelBn: 'কম্পিউটার ও অফিস টেক', to: '/category/computers-office' },
      { label: 'Cameras & Smart Lighting', labelBn: 'ক্যামেরা ও স্মার্ট লাইটিং', to: '/category/security-lighting' },
      { label: 'Car & Bike Accessories', labelBn: 'কার ও বাইক অ্যাক্সেসরিজ', to: '/category/car-bike-accessories' },
      { label: 'Books & Stationery', labelBn: 'বই ও স্টেশনারি', to: '/category/books-stationery' },
    ],
  },
  {
    key: 'lifestyle',
    title: 'Beauty, Gifts & Lifestyle',
    titleBn: 'বিউটি, গিফট ও লাইফস্টাইল',
    links: [
      { label: 'Beauty & Personal Care', labelBn: 'বিউটি ও পার্সোনাল কেয়ার', to: '/category/beauty-personal-care' },
      { label: 'Makeup & Cosmetics', labelBn: 'মেকআপ ও কসমেটিকস', to: '/category/makeup-cosmetics' },
      { label: 'Fragrance & Attar', labelBn: 'পারফিউম ও আতর', to: '/category/fragrance-perfume' },
      { label: 'New Year Gifts & Combos', labelBn: 'নিউ ইয়ার গিফট ও কম্বো', to: '/category/gift-items' },
      { label: 'Watches & Accessories', labelBn: 'ঘড়ি ও অ্যাক্সেসরিজ', to: '/category/watches-accessories' },
      { label: 'Baby Care & Toys', labelBn: 'বেবি কেয়ার ও খেলনা', to: '/category/baby-care-toys' },
    ],
  },
];

export const Header: React.FC = () => {
  const {
    navigate,
    pathname,
    searchParams,
    products,
    categories,
    blogPosts,
    settings,
    cartCount,
    wishlistIds,
    recentSearches,
    recordSearch,
    clearRecentSearches,
    deliveryLabel,
    setDeliveryLabel,
    customerProfile,
  } = useStore();
  const { lang, setLang, toggleLang, t } = useLanguage();

  const [bannerDismissed, setBannerDismissed] = useState(() => {
    if (typeof window === 'undefined') return false;
    try {
      return window.sessionStorage.getItem('bazarmart_announcement_dismissed') === '1';
    } catch {
      return false;
    }
  });
  const [searchQuery, setSearchQuery] = useState('');
  const [searchCategory, setSearchCategory] = useState('all');
  const [searchFocused, setSearchFocused] = useState(false);
  const [activeOptionIdx, setActiveOptionIdx] = useState(-1);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [megaOpen, setMegaOpen] = useState(false);
  const [expandedMobileGroup, setExpandedMobileGroup] = useState<string | null>('Winter & Fashion');
  const [locationMenuOpen, setLocationMenuOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [cartPop, setCartPop] = useState(false);
  const [trendingIdx, setTrendingIdx] = useState(0);

  const searchBoxRef = useRef<HTMLDivElement>(null);
  const megaRef = useRef<HTMLDivElement>(null);
  const locationRef = useRef<HTMLDivElement>(null);
  const accountRef = useRef<HTMLDivElement>(null);
  const prevCartCountRef = useRef(cartCount);

  useEffect(() => {
    const cleanPath = pathname.replace(/\/+$/, '') || '/';
    if (cleanPath === '/search') {
      const urlQ = searchParams.get('q') || '';
      const urlCat = searchParams.get('category') || 'all';
      setSearchQuery(urlQ);
      setSearchCategory(urlCat);
    } else if (cleanPath.startsWith('/category/')) {
      const catSlug = cleanPath.slice('/category/'.length);
      if (catSlug) setSearchCategory(catSlug);
    } else {
      setSearchCategory('all');
    }
  }, [pathname, searchParams]);

  useEffect(() => {
    if (cartCount > prevCartCountRef.current) {
      setCartPop(false);
      const raf = window.requestAnimationFrame(() => setCartPop(true));
      const timer = window.setTimeout(() => setCartPop(false), 380);
      prevCartCountRef.current = cartCount;
      return () => {
        window.cancelAnimationFrame(raf);
        window.clearTimeout(timer);
      };
    }
    prevCartCountRef.current = cartCount;
  }, [cartCount]);

  useEffect(() => {
    const onOpenMobileSearch = () => setMobileSearchOpen(true);
    window.addEventListener(MOBILE_SEARCH_EVENT, onOpenMobileSearch);
    return () => window.removeEventListener(MOBILE_SEARCH_EVENT, onOpenMobileSearch);
  }, []);

  useEffect(() => {
    const onSlashKey = (e: KeyboardEvent) => {
      if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || target?.isContentEditable) {
        return;
      }
      e.preventDefault();
      if (window.innerWidth < 1024) {
        setMobileSearchOpen(true);
      } else {
        const el = document.getElementById('desktop-search-input');
        el?.focus();
      }
    };
    document.addEventListener('keydown', onSlashKey);
    return () => document.removeEventListener('keydown', onSlashKey);
  }, []);

  const popularProducts = useMemo(() => {
    const featured = products.filter(
      (p) => p.tags.includes('bestseller') || p.tags.includes('deal') || p.tags.includes('featured')
    );
    return (featured.length > 0 ? featured : products).slice(0, 6);
  }, [products]);

  useEffect(() => {
    if (popularProducts.length <= 1) return;
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;
    const id = window.setInterval(() => {
      if (document.hidden) return;
      setTrendingIdx((prev) => (prev + 1) % popularProducts.length);
    }, 3200);
    return () => window.clearInterval(id);
  }, [popularProducts.length]);

  const activeTrendingProduct =
    popularProducts.length > 0 ? popularProducts[trendingIdx % popularProducts.length] : null;

  const scopedProducts = useMemo(() => {
    if (searchCategory === 'all') return products;
    return filterAndSortProducts(products, { categorySlug: searchCategory });
  }, [products, searchCategory]);

  const smartSuggestions = useMemo(() => {
    const q = searchQuery.trim();
    if (!q) return null;
    return getSearchSuggestions(scopedProducts, categories, q, {
      productLimit: 6,
      categoryLimit: 3,
      termLimit: 4,
    });
  }, [scopedProducts, categories, searchQuery]);

  // Also check across ALL departments if a category-scoped query finds zero hits
  const crossCategoryFallbackCount = useMemo(() => {
    const q = searchQuery.trim();
    if (!q || searchCategory === 'all' || !smartSuggestions || smartSuggestions.products.length > 0) {
      return 0;
    }
    return getSearchSuggestions(products, categories, q, { productLimit: 6 }).products.length;
  }, [products, categories, searchQuery, searchCategory, smartSuggestions]);

  const suggestions = smartSuggestions?.products ?? [];

  useEffect(() => {
    setActiveOptionIdx(-1);
  }, [searchQuery, searchCategory, searchFocused]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target as Node)) {
        setSearchFocused(false);
      }
      if (megaRef.current && !megaRef.current.contains(e.target as Node)) {
        setMegaOpen(false);
      }
      if (locationRef.current && !locationRef.current.contains(e.target as Node)) {
        setLocationMenuOpen(false);
      }
      if (accountRef.current && !accountRef.current.contains(e.target as Node)) {
        setAccountMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSearchFocused(false);
        setMegaOpen(false);
        setMobileSearchOpen(false);
        setMobileDrawerOpen(false);
        setLocationMenuOpen(false);
        setAccountMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  const executeSearch = (queryOverride?: string, categoryOverride?: string) => {
    const rawQuery = (queryOverride ?? searchQuery).trim();
    const q = rawQuery || (queryOverride === undefined ? activeTrendingProduct?.name || '' : '');
    const cat = categoryOverride ?? searchCategory;
    if (q) recordSearch(q);
    const params = new URLSearchParams();
    if (q) params.set('q', q);
    if (cat && cat !== 'all') params.set('category', cat);
    setSearchFocused(false);
    setMobileSearchOpen(false);
    setActiveOptionIdx(-1);
    navigate(`/search${params.toString() ? `?${params.toString()}` : ''}`);
  };

  const renderHighlighted = (text: string, query: string, extraTerms?: string[]) => {
    const segments = splitHighlightSegments(text, query, extraTerms);
    return segments.map((seg, i) =>
      seg.highlight ? (
        <mark key={i} className="bg-[#FEF08A] text-[#0F1111] font-bold rounded-[2px] px-0.5">
          {seg.text}
        </mark>
      ) : (
        <span key={i}>{seg.text}</span>
      )
    );
  };

  const formatIntentSummary = (intent: NonNullable<typeof smartSuggestions>['detectedIntent']) => {
    const chips: string[] = [];
    if (intent.minPrice !== undefined && intent.maxPrice !== undefined) {
      chips.push(`${formatBDT(intent.minPrice)} – ${formatBDT(intent.maxPrice)}`);
    } else if (intent.maxPrice !== undefined) {
      chips.push(lang === 'bn' ? `${formatBDT(intent.maxPrice)} এর নিচে` : `Under ${formatBDT(intent.maxPrice)}`);
    } else if (intent.minPrice !== undefined) {
      chips.push(lang === 'bn' ? `${formatBDT(intent.minPrice)} এর উপরে` : `Above ${formatBDT(intent.minPrice)}`);
    }
    if (intent.isBudget) chips.push(lang === 'bn' ? 'বাজেট পছন্দ' : 'Budget friendly');
    if (intent.tag === 'deal') chips.push(lang === 'bn' ? 'অফার ও ডিসকাউন্ট' : 'Deals');
    if (intent.tag === 'bestseller') chips.push(lang === 'bn' ? 'সেরা বিক্রিত' : 'Best Sellers');
    if (intent.tag === 'new') chips.push(lang === 'bn' ? 'নতুন পণ্য' : 'New Arrivals');
    if (intent.inStockOnly) chips.push(lang === 'bn' ? 'স্টকে আছে' : 'In Stock');
    return chips;
  };

  const handleLink = (to: string) => {
    setMegaOpen(false);
    setAccountMenuOpen(false);
    setMobileDrawerOpen(false);
    setMobileSearchOpen(false);
    navigate(to);
  };

  const accountRoute = customerProfile ? '/account' : '/login';

  return (
    <>
      {/* Slim Dismissible Top Announcement Bar */}
      {!bannerDismissed && settings.showAnnouncementBar !== false && (
        <div className="bg-[#040E1F] text-white text-[11px] sm:text-xs py-1.5 px-4 border-b border-white/10">
          <div className="max-w-[1440px] mx-auto flex items-center justify-between gap-3">
            <div className="announcement-marquee-wrap announcement-marquee-mask flex-1 min-w-0 overflow-hidden">
              <div className="animate-marquee text-[#E2E8F0] font-medium">
                {[0, 1, 2, 3].map((idx) => (
                  <span
                    key={idx}
                    aria-hidden={idx > 0 ? true : undefined}
                    className="inline-flex items-center whitespace-nowrap pr-10"
                  >
                    <span>
                      {lang === 'bn' ? t.home.announcementDefault : settings.announcementText}
                    </span>
                    <span aria-hidden="true" className="ml-10 text-[#FFD24C]">
                      ✦
                    </span>
                  </span>
                ))}
              </div>
            </div>
            <div className="flex items-center gap-4 shrink-0">
              <a
                href={SITE_CONFIG.contact.phoneHref}
                className="hidden md:inline-flex items-center gap-1 text-[#FFD24C] hover:text-white transition-colors whitespace-nowrap"
              >
                <Phone className="w-3 h-3" />
                <span>{SITE_CONFIG.contact.phoneDisplay}</span>
              </a>
              <a
                href={buildWhatsAppUrl()}
                target="_blank"
                rel="noopener noreferrer"
                className="hidden sm:inline-flex items-center gap-1 text-[#4ADE80] hover:text-white transition-colors whitespace-nowrap"
              >
                <SocialIcon id="whatsapp" className="w-3 h-3" />
                <span>{t.nav.whatsappHelp}</span>
              </a>
              <button
                type="button"
                onClick={() => {
                  setBannerDismissed(true);
                  try {
                    window.sessionStorage.setItem('bazarmart_announcement_dismissed', '1');
                  } catch {
                    // ignore storage errors
                  }
                }}
                aria-label="Dismiss announcement"
                className="text-white/60 hover:text-white p-0.5 btn-press"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Sticky Midnight Sapphire Header */}
      <header className="sticky top-0 z-40 bg-bm-sapphire text-white shadow-[0_6px_24px_rgba(4,14,31,0.32)]">
        {/* Primary Row */}
        <div className="max-w-[1440px] mx-auto px-3 sm:px-4 lg:px-6 h-[72px] flex items-center justify-between gap-2.5 sm:gap-4 lg:gap-6">
          {/* Left: Clean Hamburger Button + Unobstructed BrandLogo + Deliver to */}
          <div className="flex items-center gap-1.5 sm:gap-2.5 lg:gap-4 shrink-0">
            <button
              type="button"
              data-testid="logo-menu-btn"
              onClick={() => setMobileDrawerOpen(true)}
              aria-label="Open BazarMart BD navigation menu"
              title={lang === 'bn' ? 'মেনু খুলুন' : 'Open Menu'}
              className="inline-flex items-center justify-center w-9 h-9 sm:w-10 sm:h-10 rounded-lg text-white/90 hover:text-white hover:bg-white/10 transition-colors shrink-0 btn-press cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>

            <a
              href="/"
              onClick={(e) => {
                e.preventDefault();
                handleLink('/');
              }}
              aria-label="BazarMart BD Home"
              className="inline-flex items-center justify-center px-1.5 py-1 rounded-lg hover:bg-white/[0.06] transition-colors shrink-0"
            >
              <BrandLogo variant="light" transparent compact={false} />
            </a>

            {/* Delivery Location Selector (Desktop) */}
            <div ref={locationRef} className="relative hidden xl:block">
              <button
                type="button"
                onClick={() => setLocationMenuOpen((v) => !v)}
                className="flex items-center gap-1.5 text-left px-2.5 py-1.5 rounded-lg hover:bg-white/10 transition-all whitespace-nowrap shrink-0 btn-press"
              >
                <MapPin className="w-4 h-4 text-[#FFD24C] shrink-0 mt-1" />
                <span className="leading-tight">
                  <span className="block text-[11px] text-[#CBD5E1]">{t.nav.deliverTo}</span>
                  <span className="block text-xs font-bold text-white">
                    {lang === 'bn'
                      ? deliveryLabel === 'Dhaka City'
                        ? 'ঢাকা শহর'
                        : deliveryLabel === 'Outside Dhaka'
                        ? 'ঢাকার বাইরে'
                        : deliveryLabel
                      : deliveryLabel}
                  </span>
                </span>
              </button>
              {locationMenuOpen && (
                <div className="absolute left-0 top-full mt-1.5 w-64 bg-white text-[#0B192C] border border-[#E2E8F0] rounded-2xl shadow-2xl p-2.5 z-50 animate-menu-in">
                  <p className="px-2.5 py-1.5 text-xs font-bold text-[#07162E]">
                    {lang === 'bn' ? 'আপনার ডেলিভারি জোন নির্বাচন করুন' : 'Choose your delivery zone'}
                  </p>
                  {[
                    {
                      label: 'Dhaka City',
                      display: lang === 'bn' ? 'ঢাকা শহর' : 'Dhaka City',
                      fee: settings.deliveryChargeInsideDhaka,
                    },
                    {
                      label: 'Outside Dhaka',
                      display: lang === 'bn' ? 'ঢাকার বাইরে' : 'Outside Dhaka',
                      fee: settings.deliveryChargeOutsideDhaka,
                    },
                  ].map((zone) => (
                    <button
                      key={zone.label}
                      type="button"
                      onClick={() => {
                        setDeliveryLabel(zone.label);
                        setLocationMenuOpen(false);
                      }}
                      className={`w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-xs transition-colors btn-press ${
                        deliveryLabel === zone.label
                          ? 'bg-[#FFF7ED] text-[#B45309] font-bold ring-1 ring-[#FDBA74]'
                          : 'text-[#0F1111] hover:bg-[#F3F4F6]'
                      }`}
                    >
                      <span>{zone.display}</span>
                      <span className="tabular-nums font-semibold">{formatBDT(zone.fee)}</span>
                    </button>
                  ))}
                  <p className="px-2.5 pt-2 pb-1 text-[11px] text-[#565959] border-t border-[#E5E7EB] mt-1.5">
                    {settings.freeDeliveryEnabled === true && settings.freeDeliveryThreshold > 0
                      ? lang === 'bn'
                        ? `${formatBDT(settings.freeDeliveryThreshold)}+ অর্ডারে ফ্রি ডেলিভারি`
                        : `Free delivery on orders ${formatBDT(settings.freeDeliveryThreshold)}+`
                      : lang === 'bn'
                      ? 'প্রতি অর্ডারে ডেলিভারি চার্জ প্রযোজ্য।'
                      : 'Delivery rates apply per order.'}
                    {settings.deliveryRatesConfirmed === false && (
                      <span className="block text-[10px] font-semibold text-amber-700 mt-0.5">
                        {lang === 'bn' ? 'ডেলিভারি চার্জ চূড়ান্ত যাচাই সাপেক্ষে' : 'Rates pending final confirmation'}
                      </span>
                    )}
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Center: Prominent Amazon-Style Search Bar with Auto-Rotating Trending Hints */}
          <div ref={searchBoxRef} className="hidden lg:block flex-1 max-w-[700px] relative">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                executeSearch();
              }}
              className="flex items-stretch h-10 rounded-xl bg-white ring-2 ring-transparent focus-within:ring-[#FFC83D] overflow-hidden transition-shadow shadow-md"
              role="search"
              aria-label="Site product search"
            >
              <label htmlFor="desktop-search-cat" className="sr-only">
                Search category
              </label>
              <select
                id="desktop-search-cat"
                value={searchCategory}
                onChange={(e) => setSearchCategory(e.target.value)}
                className="bg-[#EEF2F7] hover:bg-[#E2E8F0] text-xs font-medium text-[#0B192C] pl-3 pr-2 border-r border-[#CBD5E1] max-w-[138px] shrink-0 focus:outline-none cursor-pointer transition-colors"
              >
                <option value="all">{t.nav.all}</option>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.slug}>
                    {getCategoryTitle(cat, lang)}
                  </option>
                ))}
              </select>

              <div className="relative flex-1 min-w-0 flex items-center overflow-hidden">
                <label htmlFor="desktop-search-input" className="sr-only">
                  Search products
                </label>
                {!searchQuery && activeTrendingProduct && !searchFocused && (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 px-3.5 flex items-center gap-2 overflow-hidden z-0"
                  >
                    <Flame className="w-3.5 h-3.5 text-[#E11D48] shrink-0" />
                    <span className="text-[11px] font-bold text-[#B45309] shrink-0 whitespace-nowrap">
                      {lang === 'bn' ? 'ট্রেন্ডিং:' : 'Trending:'}
                    </span>
                    <div
                      key={activeTrendingProduct.id}
                      className="min-w-0 flex items-center gap-2 animate-ticker"
                    >
                      <span className="text-sm text-[#334155] font-medium truncate">
                        {activeTrendingProduct.name}
                      </span>
                      <span className="hidden xl:inline text-xs font-bold text-[#C81E3A] tabular-nums shrink-0">
                        {formatBDT(activeTrendingProduct.sellingPrice)}
                      </span>
                    </div>
                  </div>
                )}
                <input
                  id="desktop-search-input"
                  type="search"
                  role="combobox"
                  aria-expanded={searchFocused}
                  aria-controls="desktop-search-listbox"
                  aria-autocomplete="list"
                  aria-activedescendant={
                    activeOptionIdx >= 0 && suggestions[activeOptionIdx]
                      ? `search-opt-${suggestions[activeOptionIdx].product.id}`
                      : undefined
                  }
                  value={searchQuery}
                  onFocus={() => setSearchFocused(true)}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setSearchFocused(true);
                  }}
                  onKeyDown={(e) => {
                    if (!searchFocused || !searchQuery.trim() || suggestions.length === 0) return;
                    if (e.key === 'ArrowDown') {
                      e.preventDefault();
                      setActiveOptionIdx((prev) => (prev + 1) % suggestions.length);
                    } else if (e.key === 'ArrowUp') {
                      e.preventDefault();
                      setActiveOptionIdx((prev) => (prev <= 0 ? suggestions.length - 1 : prev - 1));
                    } else if (e.key === 'Enter' && activeOptionIdx >= 0 && suggestions[activeOptionIdx]) {
                      e.preventDefault();
                      const chosen = suggestions[activeOptionIdx].product;
                      recordSearch(searchQuery);
                      setSearchFocused(false);
                      setActiveOptionIdx(-1);
                      navigate(`/product/${chosen.slug}`);
                    }
                  }}
                  placeholder={
                    !searchFocused && activeTrendingProduct
                      ? ''
                      : activeTrendingProduct
                        ? activeTrendingProduct.name
                        : t.nav.searchPlaceholder
                  }
                  aria-label={
                    activeTrendingProduct
                      ? `${t.nav.searchPlaceholder} — ${activeTrendingProduct.name}`
                      : 'Search BazarMart BD products'
                  }
                  className="w-full h-full px-3.5 text-sm text-[#0F1111] placeholder:text-[#6B7280] focus:outline-none bg-transparent relative z-10"
                />
              </div>

              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search query"
                  className="px-2 text-[#565959] hover:text-[#0F1111] relative z-10"
                >
                  <X className="w-4 h-4" />
                </button>
              )}

              <button
                type="submit"
                aria-label="Submit search"
                className="btn-bm-gold border-0 rounded-none px-4 flex items-center justify-center transition-all shrink-0 btn-press cursor-pointer"
              >
                <Search className="w-5 h-5 stroke-[2.2]" />
              </button>
            </form>

            {/* Auto-Suggest / Smart Typo Correction / Trending / Recent Searches Dropdown */}
            {searchFocused && (
              <div
                id="desktop-search-listbox"
                role="listbox"
                className="absolute left-0 right-0 top-full mt-1.5 bg-white text-[#0F1111] border border-[#D5D9D9] rounded-xl shadow-2xl overflow-hidden z-50 animate-menu-in max-h-[78vh] overflow-y-auto"
              >
                {searchQuery.trim() && smartSuggestions ? (
                  <div className="divide-y divide-[#F1F5F9]">
                    {/* Detected smart intent pills or "Did you mean?" correction */}
                    {(smartSuggestions.didYouMean ||
                      smartSuggestions.detectedIntent.hasIntent ||
                      smartSuggestions.usedFuzzyFallback) && (
                      <div className="px-3.5 py-2 bg-[#F8FAFC] flex flex-wrap items-center gap-2 text-xs">
                        {smartSuggestions.didYouMean && (
                          <button
                            type="button"
                            onClick={() => {
                              const corrected = smartSuggestions.didYouMean!;
                              setSearchQuery(corrected);
                              executeSearch(corrected);
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#FFFBEB] border border-[#FCD34D] text-[#92400E] font-bold hover:bg-[#FEF3C7] transition-colors cursor-pointer"
                          >
                            <Sparkles className="w-3 h-3 shrink-0" />
                            <span>
                              {lang === 'bn' ? 'আপনি কি বোঝাতে চেয়েছেন:' : 'Did you mean:'}{' '}
                              <span className="underline">{smartSuggestions.didYouMean}</span>?
                            </span>
                          </button>
                        )}
                        {!smartSuggestions.didYouMean && smartSuggestions.usedFuzzyFallback && (
                          <span className="inline-flex items-center gap-1 text-[#0369A1] font-semibold">
                            <Sparkles className="w-3 h-3 shrink-0" />
                            {lang === 'bn'
                              ? 'কাছাকাছি ও সমার্থক ফলাফল দেখানো হচ্ছে'
                              : 'Showing smart & related matches'}
                          </span>
                        )}
                        {formatIntentSummary(smartSuggestions.detectedIntent).map((chip) => (
                          <span
                            key={chip}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#EFF6FF] border border-[#BFDBFE] text-[#1D4ED8] text-[11px] font-bold"
                          >
                            <Tag className="w-3 h-3 shrink-0" />
                            <span>{chip}</span>
                          </span>
                        ))}
                      </div>
                    )}

                    {/* Suggested Search Terms */}
                    {smartSuggestions.suggestedTerms.length > 0 && (
                      <div className="px-3.5 py-2 flex flex-wrap items-center gap-1.5">
                        {smartSuggestions.suggestedTerms.map((term) => (
                          <button
                            key={term}
                            type="button"
                            onClick={() => {
                              setSearchQuery(term);
                              executeSearch(term);
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#F3F4F6] hover:bg-[#E5E7EB] text-xs font-medium text-[#1F2937] transition-colors cursor-pointer"
                          >
                            <Search className="w-3 h-3 text-[#6B7280]" />
                            <span>{term}</span>
                            <ArrowUpRight className="w-3 h-3 text-[#9CA3AF]" />
                          </button>
                        ))}
                      </div>
                    )}

                    {/* Matching Category Shortcuts */}
                    {smartSuggestions.categories.length > 0 && (
                      <div className="px-3.5 py-2">
                        <p className="text-[10px] font-bold text-[#6B7280] uppercase tracking-wider mb-1.5">
                          {lang === 'bn' ? 'সংশ্লিষ্ট ক্যাটাগরি' : 'Departments'}
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {smartSuggestions.categories.map(({ category, count }) => (
                            <button
                              key={category.id}
                              type="button"
                              onClick={() => {
                                recordSearch(searchQuery);
                                setSearchFocused(false);
                                navigate(`/category/${category.slug}`);
                              }}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-[#E2E8F0] hover:border-[#60A5FA] hover:bg-[#EFF6FF] text-xs font-semibold text-[#07162E] transition-colors cursor-pointer"
                            >
                              <span>{getCategoryTitle(category, lang)}</span>
                              <span className="text-[10px] text-[#64748B] tabular-nums">({count})</span>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Smart Product Matches with Thumbnails & Highlighting */}
                    {suggestions.length > 0 ? (
                      <div className="py-1">
                        <p className="px-3.5 py-1 text-[10px] font-bold text-[#6B7280] uppercase tracking-wider">
                          {lang === 'bn' ? 'মিল থাকা পণ্য' : 'Matching products'}
                        </p>
                        {suggestions.map((match, idx) => {
                          const p = match.product;
                          const discount = calculateDiscountPercent(p.sellingPrice, p.originalPrice);
                          const isActive = idx === activeOptionIdx;
                          return (
                            <button
                              key={p.id}
                              id={`search-opt-${p.id}`}
                              role="option"
                              aria-selected={isActive}
                              type="button"
                              onMouseEnter={() => setActiveOptionIdx(idx)}
                              onClick={() => {
                                recordSearch(searchQuery);
                                setSearchFocused(false);
                                setActiveOptionIdx(-1);
                                navigate(`/product/${p.slug}`);
                              }}
                              className={`w-full flex items-center gap-3 px-3.5 py-2 text-left transition-colors cursor-pointer ${
                                isActive ? 'bg-[#FFF7ED]' : 'hover:bg-[#F3F4F6]'
                              }`}
                            >
                              <div className="w-11 h-11 rounded-lg overflow-hidden bg-[#EEF2F6] border border-[#E5E7EB] shrink-0">
                                <ProductVisual image={p.images[0]} alt={p.name} className="w-full h-full" />
                              </div>
                              <div className="min-w-0 flex-1">
                                <p className="text-sm font-medium text-[#0F1111] truncate">
                                  {renderHighlighted(p.name, searchQuery, match.matchedTerms)}
                                </p>
                                <div className="flex items-center gap-1.5 text-[11px] text-[#565959]">
                                  <span className="truncate">{p.categoryName}</span>
                                  {match.usedFuzzy && (
                                    <span className="px-1.5 py-0 rounded bg-[#FEF3C7] text-[#92400E] text-[10px] font-semibold shrink-0">
                                      {lang === 'bn' ? 'কাছাকাছি মিল' : 'Close match'}
                                    </span>
                                  )}
                                  {!match.usedFuzzy && match.usedSynonym && (
                                    <span className="px-1.5 py-0 rounded bg-[#E0F2FE] text-[#0369A1] text-[10px] font-semibold shrink-0">
                                      {lang === 'bn' ? 'সমার্থক' : 'Related'}
                                    </span>
                                  )}
                                  {p.stock <= 0 && (
                                    <span className="text-[#E11D48] font-semibold shrink-0">
                                      {t.product.outOfStock}
                                    </span>
                                  )}
                                </div>
                              </div>
                              <div className="text-right shrink-0">
                                <span className="block text-xs font-extrabold text-[#C81E3A] tabular-nums">
                                  {formatBDT(p.sellingPrice)}
                                </span>
                                {discount > 0 && p.originalPrice && (
                                  <span className="flex items-center justify-end gap-1 text-[10px] tabular-nums">
                                    <span className="text-[#526277] line-through">
                                      {formatBDT(p.originalPrice)}
                                    </span>
                                    <span className="font-bold text-[#047857]">-{discount}%</span>
                                  </span>
                                )}
                              </div>
                            </button>
                          );
                        })}
                        <button
                          type="button"
                          onClick={() => executeSearch()}
                          className="w-full px-3.5 py-2.5 text-xs font-bold text-[#0B5FD7] bg-[#EFF6FF] hover:bg-[#DBEAFE] text-left flex items-center justify-between transition-colors cursor-pointer"
                        >
                          <span>
                            {lang === 'bn'
                              ? `“${searchQuery.trim()}” এর সব ফলাফল দেখুন`
                              : `See all results for “${searchQuery.trim()}”`}
                          </span>
                          <ChevronRight className="w-4 h-4" />
                        </button>
                      </div>
                    ) : (
                      <div className="p-4 space-y-2 text-sm text-[#565959]">
                        <p>
                          {lang === 'bn'
                            ? `“${searchQuery.trim()}” এর জন্য সরাসরি মিল পাওয়া যায়নি।`
                            : `No instant matches for “${searchQuery.trim()}”.`}
                        </p>
                        {crossCategoryFallbackCount > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setSearchCategory('all');
                              executeSearch(searchQuery, 'all');
                            }}
                            className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0B5FD7] hover:underline cursor-pointer"
                          >
                            <span>
                              {lang === 'bn'
                                ? `সব ক্যাটাগরিতে ${crossCategoryFallbackCount}টি ফলাফল দেখুন`
                                : `Search all categories (${crossCategoryFallbackCount} found)`}
                            </span>
                            <ChevronRight className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="py-2 divide-y divide-[#F1F5F9]">
                    {recentSearches.length > 0 && (
                      <div className="pb-2">
                        <div className="flex items-center justify-between px-3.5 py-1">
                          <p className="text-[11px] font-bold text-[#526277] uppercase tracking-wider">
                            {lang === 'bn' ? 'সাম্প্রতিক সার্চ' : 'Recent searches'}
                          </p>
                          <button
                            type="button"
                            onClick={clearRecentSearches}
                            className="text-[11px] font-semibold text-[#0B5FD7] hover:underline"
                          >
                            {lang === 'bn' ? 'মুছুন' : 'Clear'}
                          </button>
                        </div>
                        {recentSearches.map((term) => (
                          <button
                            key={term}
                            type="button"
                            onClick={() => {
                              setSearchQuery(term);
                              executeSearch(term);
                            }}
                            className="w-full px-3.5 py-1.5 text-sm text-[#374151] hover:bg-[#F3F4F6] text-left flex items-center gap-2 transition-colors"
                          >
                            <Search className="w-3.5 h-3.5 text-[#9CA3AF]" />
                            <span>{term}</span>
                          </button>
                        ))}
                      </div>
                    )}

                    <div className="pt-2">
                      <p className="px-3.5 py-1 text-[11px] font-bold text-[#E11D48] uppercase tracking-wider flex items-center gap-1.5">
                        <Flame className="w-3.5 h-3.5" />
                        <span>{lang === 'bn' ? 'জনপ্রিয় পছন্দ' : 'Popular Picks'}</span>
                      </p>
                      <div className="mt-0.5">
                        {popularProducts.slice(0, 5).map((p, idx) => {
                          const isSpotlit =
                            activeTrendingProduct?.id === p.id || idx === trendingIdx % 5;
                          return (
                            <button
                              key={p.id}
                              type="button"
                              onClick={() => {
                                recordSearch(p.name);
                                setSearchFocused(false);
                                navigate(`/product/${p.slug}`);
                              }}
                              className={`w-full px-3.5 py-2 text-left flex items-center justify-between gap-3 transition-colors duration-300 ${
                                isSpotlit ? 'bg-[#EFF6FF]' : 'hover:bg-[#EFF6FF]'
                              }`}
                            >
                              <span className="flex items-center gap-2 min-w-0">
                                <TrendingUp
                                  className={`w-3.5 h-3.5 shrink-0 transition-transform duration-300 ${
                                    isSpotlit ? 'text-[#E11D48] scale-110' : 'text-[#0B5FD7]'
                                  }`}
                                />
                                <span
                                  className={`text-sm truncate ${
                                    isSpotlit ? 'font-bold text-[#0B192C]' : 'font-medium text-[#0B192C]'
                                  }`}
                                >
                                  {p.name}
                                </span>
                              </span>
                              <span className="text-xs font-bold text-[#C81E3A] tabular-nums shrink-0">
                                {formatBDT(p.sellingPrice)}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Right: Language Switcher + Account Menu + Wishlist + Cart */}
          <div className="flex items-center gap-1 sm:gap-2.5 shrink-0">
            <button
              type="button"
              data-testid="lang-toggle"
              onClick={toggleLang}
              aria-label={`Switch language to ${lang === 'en' ? 'Bangla' : 'English'}`}
              className="inline-flex items-center gap-1 h-8 px-2 sm:px-2.5 rounded-lg bg-white/10 hover:bg-white/20 border border-white/20 text-[11px] sm:text-xs font-bold text-white transition-all whitespace-nowrap shrink-0 btn-press cursor-pointer"
            >
              <Globe className="w-3.5 h-3.5 text-[#FFD24C] shrink-0" />
              <span>{t.langToggleLabel}</span>
            </button>
            <div className="hidden sm:flex">
              <PWAInstallButton variant="header" />
            </div>

            <div ref={accountRef} className="relative">
              <button
                type="button"
                aria-expanded={accountMenuOpen}
                aria-haspopup="menu"
                onClick={() => {
                  if (window.innerWidth < 1024) {
                    handleLink(accountRoute);
                  } else {
                    setAccountMenuOpen((v) => !v);
                  }
                }}
                aria-label={customerProfile ? t.nav.myAccount : t.nav.helloSignIn}
                className="flex items-center gap-2 px-2 sm:px-3 py-2 rounded-lg hover:bg-white/10 transition-all whitespace-nowrap shrink-0 btn-press"
              >
                <User className="w-5 h-5 sm:w-[18px] sm:h-[18px] text-[#FFD24C] shrink-0" />
                <span className="hidden sm:block text-left leading-tight">
                  <span className="block text-[11px] text-[#CBD5E1]">
                    {customerProfile ? (lang === 'bn' ? 'স্বাগতম,' : 'Hello,') : t.nav.helloSignIn}
                  </span>
                  <span className="inline-flex items-center gap-1 text-xs font-bold text-white">
                    <span>
                      {customerProfile ? customerProfile.fullName.split(' ')[0] : t.nav.account}
                    </span>
                    <ChevronDown
                      className={`hidden lg:inline w-3 h-3 text-[#CBD5E1] transition-transform duration-150 ${
                        accountMenuOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </span>
                </span>
              </button>

              {accountMenuOpen && (
                <div
                  role="menu"
                  aria-label="Account navigation"
                  className="hidden lg:block absolute right-0 top-full mt-1.5 w-60 bg-white text-[#0F1111] border border-[#D5D9D9] rounded-xl shadow-2xl p-2 z-50 animate-menu-in"
                >
                  {!customerProfile && (
                    <div className="p-2 pb-2.5 border-b border-[#E5E7EB] mb-1.5 space-y-1.5">
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => handleLink('/login')}
                        className="w-full h-9 rounded-lg btn-bm-gold text-xs font-extrabold transition-all btn-press cursor-pointer"
                      >
                        {t.auth.signInTab} / {t.auth.createAccountTab}
                      </button>
                    </div>
                  )}
                  {[
                    { label: t.nav.myAccount, to: customerProfile ? '/account' : '/login' },
                    { label: t.nav.myOrders, to: customerProfile ? '/account' : '/track-order' },
                    { label: `${t.nav.myWishlist} (${wishlistIds.length})`, to: '/wishlist' },
                    { label: t.nav.customerSupport, to: '/contact' },
                  ].map((item) => (
                    <button
                      key={item.label}
                      type="button"
                      role="menuitem"
                      onClick={() => handleLink(item.to)}
                      className="w-full text-left px-3 py-2 rounded-lg text-[13px] font-medium text-[#1F2937] hover:bg-[#F3F4F6] hover:text-[#1D4ED8] transition-colors"
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => handleLink('/wishlist')}
              aria-label={`${t.nav.wishlist} (${wishlistIds.length})`}
              className="hidden md:flex items-center gap-1.5 px-3 py-2 rounded-lg hover:bg-white/10 text-xs font-bold transition-all whitespace-nowrap shrink-0 btn-press"
            >
              <Heart className="w-[18px] h-[18px] shrink-0" />
              <span>{t.nav.wishlist}</span>
              {wishlistIds.length > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-gradient-to-br from-[#FFD24C] to-[#FFA200] text-[#07162E] text-[10px] font-extrabold tabular-nums shadow-sm">
                  {wishlistIds.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => openCartDrawer()}
              aria-label={`${t.nav.cart} (${cartCount})`}
              className="flex items-center gap-2 px-2.5 sm:px-3 py-2 rounded-lg hover:bg-white/10 transition-all whitespace-nowrap shrink-0 btn-press cursor-pointer"
            >
              <span className="relative flex items-center">
                <ShoppingCart className="w-6 h-6 text-white shrink-0" />
                <span
                  data-testid="header-cart-count"
                  className={`absolute -top-2 -right-2 min-w-[18px] h-[18px] px-1 rounded-full bg-gradient-to-br from-[#FFD24C] to-[#FFA200] text-[#07162E] text-[11px] font-extrabold flex items-center justify-center tabular-nums leading-none shadow-sm ${
                    cartPop ? 'animate-badge-pop' : ''
                  }`}
                >
                  {cartCount}
                </span>
              </span>
              <span className="hidden sm:inline text-xs font-bold ml-0.5">{t.nav.cart}</span>
            </button>
          </div>
        </div>

        {/* Mobile Always-Visible Compact Search Row (Amazon-style) */}
        <div className="lg:hidden px-3 pb-2.5">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              executeSearch();
            }}
            onClick={() => setMobileSearchOpen(true)}
            className="flex items-stretch h-10 rounded-xl bg-white overflow-hidden shadow-md"
            role="search"
          >
            <div className="flex-1 px-3 flex items-center gap-2 min-w-0 overflow-hidden">
              {activeTrendingProduct ? (
                <>
                  <Flame className="w-4 h-4 text-[#E11D48] shrink-0" />
                  <div
                    key={activeTrendingProduct.id}
                    className="flex items-center gap-1.5 min-w-0 flex-1 animate-ticker"
                  >
                    <span className="text-[11px] font-bold text-[#B45309] shrink-0 whitespace-nowrap">
                      {lang === 'bn' ? 'ট্রেন্ডিং:' : 'Trending:'}
                    </span>
                    <span className="text-[13px] text-[#334155] font-medium truncate">
                      {activeTrendingProduct.name}
                    </span>
                  </div>
                </>
              ) : (
                <>
                  <Search className="w-4 h-4 text-[#526277] shrink-0" />
                  <span className="text-sm text-[#526277] truncate">
                    {t.nav.searchPlaceholder}
                  </span>
                </>
              )}
            </div>
            <span className="bg-gradient-to-r from-[#FFD24C] to-[#FFA200] text-[#07162E] px-3.5 flex items-center justify-center">
              <Search className="w-4 h-4 stroke-[2.2]" />
            </span>
          </form>
        </div>

        {/* Secondary Category Navigation Bar (Sapphire Navy) */}
        <nav
          aria-label="Main navigation"
          className="bg-bm-sapphire-nav text-white border-t border-white/10"
        >
          <div className="max-w-[1440px] mx-auto px-3 sm:px-4 lg:px-6 h-10 flex items-center justify-between gap-4 overflow-x-auto no-scrollbar">
            <div className="flex items-center gap-1 sm:gap-2 text-[13px] font-medium shrink-0">
              <button
                type="button"
                onClick={() => handleLink('/')}
                className="px-2.5 h-8 rounded-lg text-[#F1F5F9] hover:text-white hover:bg-white/10 transition-all whitespace-nowrap shrink-0 btn-press"
              >
                {t.nav.home}
              </button>

              {/* Mega Menu Trigger (Desktop) */}
              <div
                ref={megaRef}
                className="relative hidden lg:block"
                onMouseEnter={() => setMegaOpen(true)}
                onMouseLeave={() => setMegaOpen(false)}
              >
                <button
                  type="button"
                  aria-expanded={megaOpen}
                  aria-controls="catalog-mega-menu"
                  onClick={() => setMegaOpen((v) => !v)}
                  className="inline-flex items-center gap-1.5 px-2.5 h-8 rounded-lg font-bold text-white hover:bg-white/10 transition-all whitespace-nowrap shrink-0 btn-press"
                >
                  <Menu className="w-4 h-4" />
                  <span>{t.nav.allCategories}</span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 transition-transform duration-200 ${megaOpen ? 'rotate-180' : ''}`}
                  />
                </button>

                {megaOpen && (
                  <div
                    id="catalog-mega-menu"
                    className="absolute left-0 top-full pt-1 z-50"
                  >
                    <div className="w-[780px] bg-white text-[#0B192C] border border-[#E2E8F0] rounded-2xl shadow-2xl p-6 grid grid-cols-4 gap-6 animate-menu-in">
                      {MEGA_MENU_GROUPS.map((group) => (
                        <div key={group.key}>
                          <h3 className="text-xs font-bold text-[#07162E] uppercase tracking-wide mb-2.5 pb-1.5 border-b border-[#E2E8F0]">
                            {lang === 'bn' ? group.titleBn : group.title}
                          </h3>
                          <ul className="space-y-2">
                            {group.links.map((link) => (
                              <li key={link.to}>
                                <button
                                  type="button"
                                  onClick={() => handleLink(link.to)}
                                  className="text-[13px] text-[#334155] hover:text-[#0B5FD7] hover:translate-x-0.5 transition-all text-left"
                                >
                                  {lang === 'bn' ? link.labelBn : link.label}
                                </button>
                              </li>
                            ))}
                          </ul>
                        </div>
                      ))}
                      <div className="col-span-4 pt-4 border-t border-[#E2E8F0] flex items-center justify-between text-xs">
                        <span className="text-[#526277]">
                          {lang === 'bn'
                            ? `সারা দেশে ক্যাশ অন ডেলিভারিসহ ${categories.length}টি বিভাগ দেখুন।`
                            : `Browse all ${categories.length} departments with Cash on Delivery nationwide.`}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleLink('/categories')}
                          className="font-bold text-[#0B5FD7] hover:underline"
                        >
                          {t.home.seeAllDepts}
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => handleLink('/categories')}
                className="lg:hidden px-2.5 h-8 rounded-lg text-[#F1F5F9] hover:text-white hover:bg-white/10 transition-all whitespace-nowrap shrink-0 btn-press"
              >
                {t.nav.allCategories}
              </button>

              {[
                { label: lang === 'bn' ? 'অফার ও ডিলস' : 'Deals', to: '/deals' },
                { label: lang === 'bn' ? 'কালেকশন' : 'Collections', to: '/collections' },
                { label: t.nav.bestSellers, to: '/search?tag=bestseller' },
                { label: t.nav.newArrivals, to: '/search?tag=new' },
                ...(blogPosts.length > 0 && settings.showBlogOnHomepage !== false
                  ? [{ label: t.nav.blogUpdates, to: '/blog' }]
                  : []),
                { label: t.nav.trackOrder, to: '/track-order' },
              ].map((item) => (
                <button
                  key={item.to}
                  type="button"
                  onClick={() => handleLink(item.to)}
                  className="px-2.5 h-8 rounded-lg text-[#F1F5F9] hover:text-white hover:bg-white/10 transition-all whitespace-nowrap shrink-0 btn-press"
                >
                  {item.label}
                </button>
              ))}
            </div>

            <div className="hidden lg:flex items-center gap-1 text-[13px] font-medium shrink-0">
              <button
                type="button"
                onClick={() => handleLink('/contact')}
                className="px-2.5 h-8 rounded-lg text-[#DCE6F2] hover:text-white hover:bg-white/10 transition-all whitespace-nowrap shrink-0 btn-press"
              >
                {t.nav.customerSupport}
              </button>
            </div>
          </div>
        </nav>
      </header>

      {/* Mobile Fullscreen Search Overlay with Auto-Suggest & Trending */}
      {mobileSearchOpen && (
        <div
          className="fixed inset-0 z-50 bg-white flex flex-col animate-backdrop-in"
          role="dialog"
          aria-modal="true"
          aria-label="Search products"
        >
          <div className="p-3 bg-bm-sapphire flex items-center gap-2">
            <button
              type="button"
              onClick={() => setMobileSearchOpen(false)}
              aria-label={lang === 'bn' ? 'পেছনে যান ও সার্চ বন্ধ করুন' : 'Go back and close search'}
              title={lang === 'bn' ? 'পেছনে যান' : 'Back'}
              className="w-10 h-11 shrink-0 rounded-lg text-white hover:bg-white/10 active:bg-white/20 flex items-center justify-center transition-colors btn-press cursor-pointer"
            >
              <ArrowLeft className="w-5 h-5 stroke-[2.2]" />
            </button>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                executeSearch();
              }}
              className="flex-1 min-w-0 flex items-center h-11 rounded-lg bg-white overflow-hidden"
            >
              <div className="relative flex-1 min-w-0 h-full flex items-center overflow-hidden pl-3">
                {activeTrendingProduct && !searchQuery ? (
                  <Flame className="w-4 h-4 text-[#FA8900] shrink-0 mr-2" aria-hidden="true" />
                ) : (
                  <Search className="w-4 h-4 text-[#6B7280] shrink-0 mr-2" aria-hidden="true" />
                )}
                <div className="relative flex-1 min-w-0 h-full flex items-center overflow-hidden">
                  {!searchQuery && activeTrendingProduct && (
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 flex items-center overflow-hidden z-0 pr-2"
                    >
                      <span
                        key={activeTrendingProduct.id}
                        className="text-sm text-[#4B5563] font-medium truncate animate-ticker"
                      >
                        {activeTrendingProduct.name}
                      </span>
                    </div>
                  )}
                  <input
                    autoFocus
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={activeTrendingProduct ? '' : t.nav.searchPlaceholder}
                    className="w-full h-full pr-2 text-sm text-[#0F1111] placeholder:text-[#6B7280] focus:outline-none bg-transparent relative z-10"
                  />
                </div>
              </div>
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                  className="px-2 text-[#565959]"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
              <button
                type="submit"
                aria-label="Search"
                className="h-full px-3.5 btn-bm-gold border-0 rounded-none btn-press cursor-pointer"
              >
                <Search className="w-4 h-4 stroke-[2.2]" />
              </button>
            </form>
          </div>
          <div className="p-4 overflow-y-auto flex-1 space-y-5">
            {searchQuery.trim() && smartSuggestions && (
              <div className="space-y-4">
                {(smartSuggestions.didYouMean ||
                  smartSuggestions.detectedIntent.hasIntent ||
                  smartSuggestions.usedFuzzyFallback) && (
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    {smartSuggestions.didYouMean && (
                      <button
                        type="button"
                        onClick={() => {
                          const corrected = smartSuggestions.didYouMean!;
                          setSearchQuery(corrected);
                          executeSearch(corrected);
                        }}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#FFFBEB] border border-[#FCD34D] text-[#92400E] font-bold"
                      >
                        <Sparkles className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          {lang === 'bn' ? 'আপনি কি বোঝাতে চেয়েছেন:' : 'Did you mean:'}{' '}
                          <span className="underline">{smartSuggestions.didYouMean}</span>?
                        </span>
                      </button>
                    )}
                    {formatIntentSummary(smartSuggestions.detectedIntent).map((chip) => (
                      <span
                        key={chip}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#EFF6FF] border border-[#BFDBFE] text-[#1D4ED8] text-[11px] font-bold"
                      >
                        <Tag className="w-3 h-3 shrink-0" />
                        <span>{chip}</span>
                      </span>
                    ))}
                  </div>
                )}

                {smartSuggestions.suggestedTerms.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {smartSuggestions.suggestedTerms.map((term) => (
                      <button
                        key={term}
                        type="button"
                        onClick={() => {
                          setSearchQuery(term);
                          executeSearch(term);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#F3F4F6] text-xs font-medium text-[#1F2937]"
                      >
                        <Search className="w-3 h-3 text-[#6B7280]" />
                        <span>{term}</span>
                      </button>
                    ))}
                  </div>
                )}

                {smartSuggestions.categories.length > 0 && (
                  <div>
                    <p className="text-[11px] font-bold text-[#565959] uppercase tracking-wider mb-1.5">
                      {lang === 'bn' ? 'সংশ্লিষ্ট ক্যাটাগরি' : 'Departments'}
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {smartSuggestions.categories.map(({ category, count }) => (
                        <button
                          key={category.id}
                          type="button"
                          onClick={() => {
                            recordSearch(searchQuery);
                            setMobileSearchOpen(false);
                            navigate(`/category/${category.slug}`);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#E2E8F0] bg-white text-xs font-semibold text-[#07162E]"
                        >
                          <span>{getCategoryTitle(category, lang)}</span>
                          <span className="text-[10px] text-[#64748B] tabular-nums">({count})</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {suggestions.length > 0 ? (
                  <div>
                    <p className="text-xs font-bold text-[#565959] uppercase tracking-wider mb-2">
                      {lang === 'bn' ? 'মিল থাকা পণ্য' : 'Matches'}
                    </p>
                    <div className="divide-y divide-[#F1F5F9]">
                      {suggestions.map((match) => {
                        const p = match.product;
                        const discount = calculateDiscountPercent(p.sellingPrice, p.originalPrice);
                        return (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => {
                              recordSearch(searchQuery);
                              setMobileSearchOpen(false);
                              navigate(`/product/${p.slug}`);
                            }}
                            className="w-full py-2.5 flex items-center gap-3 text-left"
                          >
                            <div className="w-11 h-11 rounded-lg overflow-hidden bg-[#EEF2F6] border border-[#E5E7EB] shrink-0">
                              <ProductVisual image={p.images[0]} alt={p.name} className="w-full h-full" />
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="text-sm font-medium text-[#0F1111] truncate">
                                {renderHighlighted(p.name, searchQuery, match.matchedTerms)}
                              </p>
                              <div className="flex items-center gap-1.5 text-[11px] text-[#565959]">
                                <span className="truncate">{p.categoryName}</span>
                                {match.usedFuzzy && (
                                  <span className="px-1.5 rounded bg-[#FEF3C7] text-[#92400E] text-[10px] font-semibold shrink-0">
                                    {lang === 'bn' ? 'কাছাকাছি মিল' : 'Close match'}
                                  </span>
                                )}
                                {!match.usedFuzzy && match.usedSynonym && (
                                  <span className="px-1.5 rounded bg-[#E0F2FE] text-[#0369A1] text-[10px] font-semibold shrink-0">
                                    {lang === 'bn' ? 'সমার্থক' : 'Related'}
                                  </span>
                                )}
                              </div>
                            </div>
                            <div className="text-right shrink-0">
                              <span className="block text-xs font-extrabold text-[#C81E3A] tabular-nums">
                                {formatBDT(p.sellingPrice)}
                              </span>
                              {discount > 0 && (
                                <span className="text-[10px] font-bold text-[#047857] tabular-nums">
                                  -{discount}%
                                </span>
                              )}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                    <button
                      type="button"
                      onClick={() => executeSearch()}
                      className="mt-2 w-full h-10 rounded-xl bg-[#EFF6FF] text-[#0B5FD7] text-xs font-bold flex items-center justify-center gap-1"
                    >
                      <span>
                        {lang === 'bn'
                          ? `“${searchQuery.trim()}” এর সব ফলাফল দেখুন`
                          : `See all results for “${searchQuery.trim()}”`}
                      </span>
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                ) : (
                  <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-4 text-center space-y-2">
                    <p className="text-sm text-[#475569]">
                      {lang === 'bn'
                        ? `“${searchQuery.trim()}” এর জন্য তাৎক্ষণিক মিল পাওয়া যায়নি।`
                        : `No instant matches for “${searchQuery.trim()}”.`}
                    </p>
                    <button
                      type="button"
                      onClick={() => executeSearch()}
                      className="h-9 px-4 rounded-lg btn-bm-gold text-xs font-extrabold cursor-pointer"
                    >
                      {lang === 'bn' ? 'সব পণ্যে খুঁজুন' : 'Search full catalog'}
                    </button>
                  </div>
                )}
              </div>
            )}

            {!searchQuery.trim() && recentSearches.length > 0 && (
              <div>
                <div className="flex items-center justify-between mb-2">
                  <p className="text-xs font-bold text-[#526277] uppercase tracking-wider">
                    {lang === 'bn' ? 'সাম্প্রতিক সার্চ' : 'Recent searches'}
                  </p>
                  <button
                    type="button"
                    onClick={clearRecentSearches}
                    className="text-xs font-semibold text-[#0B5FD7]"
                  >
                    {lang === 'bn' ? 'মুছুন' : 'Clear'}
                  </button>
                </div>
                <div className="space-y-1">
                  {recentSearches.map((term) => (
                    <button
                      key={term}
                      type="button"
                      onClick={() => {
                        setSearchQuery(term);
                        executeSearch(term);
                      }}
                      className="w-full py-2.5 text-left text-sm text-[#374151] border-b border-[#F1F5F9] flex items-center gap-2"
                    >
                      <Search className="w-3.5 h-3.5 text-[#9CA3AF]" />
                      <span>{term}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {!searchQuery.trim() && (
              <div>
                <p className="text-xs font-bold text-[#E11D48] uppercase tracking-wider mb-2.5 flex items-center gap-1.5">
                  <Flame className="w-3.5 h-3.5" />
                  <span>{lang === 'bn' ? 'জনপ্রিয় পছন্দ' : 'Popular Picks'}</span>
                </p>
                <div className="divide-y divide-[#F1F5F9]">
                  {popularProducts.map((p) => {
                    const isSpotlit = activeTrendingProduct?.id === p.id;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          recordSearch(p.name);
                          setMobileSearchOpen(false);
                          navigate(`/product/${p.slug}`);
                        }}
                        className={`w-full px-2 py-3 rounded-lg flex items-center justify-between gap-3 text-left transition-colors duration-300 ${
                          isSpotlit ? 'bg-[#EFF6FF]' : ''
                        }`}
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <TrendingUp
                            className={`w-4 h-4 shrink-0 transition-transform duration-300 ${
                              isSpotlit ? 'text-[#E11D48] scale-110' : 'text-[#0B5FD7]'
                            }`}
                          />
                          <span
                            className={`text-sm truncate ${
                              isSpotlit ? 'font-bold text-[#0B192C]' : 'font-medium text-[#0B192C]'
                            }`}
                          >
                            {p.name}
                          </span>
                        </span>
                        <span className="text-xs font-bold text-[#C81E3A] tabular-nums shrink-0">
                          {formatBDT(p.sellingPrice)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Amazon-Inspired Slide-Out Navigation Drawer (Mobile & Desktop) */}
      {mobileDrawerOpen && (
        <div
          className="fixed inset-0 z-50 flex"
          role="dialog"
          aria-modal="true"
          aria-label="Navigation menu"
        >
          <div
            className="fixed inset-0 bg-[#040E1F]/65 backdrop-blur-[2px] animate-backdrop-in"
            onClick={() => setMobileDrawerOpen(false)}
          />
          <div className="relative w-[84%] max-w-[340px] bg-white h-full shadow-2xl flex flex-col animate-drawer-in">
            {/* Midnight Sapphire Drawer Header */}
            <div className="px-5 pt-4 pb-5 bg-bm-sapphire text-white">
              <div className="flex items-center justify-between mb-4">
                <button
                  type="button"
                  onClick={() => handleLink(accountRoute)}
                  className="ml-auto inline-flex items-center gap-1.5 text-sm font-semibold text-white hover:text-[#FFD24C] btn-press"
                >
                  <span>{customerProfile ? customerProfile.fullName.split(' ')[0] : t.nav.signIn}</span>
                  <User className="w-5 h-5" />
                </button>
              </div>
              <p className="text-xs text-[#DCE6F2] font-medium">{t.nav.browseTitle}</p>
              <p className="font-display text-2xl font-bold tracking-tight leading-tight">
                {SITE_CONFIG.brandName}
              </p>
            </div>

            <div className="flex-1 overflow-y-auto divide-y-[6px] divide-[#EEF2F7]">
              {/* Language Switcher Row */}
              <div className="py-3 px-5 flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#334155] inline-flex items-center gap-1.5">
                  <Globe className="w-4 h-4 text-[#0B5FD7]" />
                  <span>{t.nav.language}</span>
                </span>
                <div className="grid grid-cols-2 p-0.5 rounded-lg bg-[#F1F5F9] border border-[#E2E8F0]">
                  <button
                    type="button"
                    onClick={() => setLang('en')}
                    className={`px-3 py-1 rounded text-xs font-bold transition-all ${
                      lang === 'en' ? 'bg-[#0A2247] text-white shadow-sm' : 'text-[#334155]'
                    }`}
                  >
                    English
                  </button>
                  <button
                    type="button"
                    onClick={() => setLang('bn')}
                    className={`px-3 py-1 rounded text-xs font-bold transition-all ${
                      lang === 'bn' ? 'bg-[#0A2247] text-white shadow-sm' : 'text-[#334155]'
                    }`}
                  >
                    বাংলা
                  </button>
                </div>
              </div>

              {/* Primary Navigation */}
              <div className="py-3 px-5 space-y-1">
                <p className="font-display text-sm font-bold text-[#0F1111] mb-2">{t.nav.shopSection}</p>
                {[
                  { label: t.nav.home, to: '/' },
                  { label: t.nav.allCategories, to: '/categories' },
                  { label: t.nav.todaysDeals, to: '/search?tag=deal' },
                  { label: t.nav.bestSellers, to: '/search?tag=bestseller' },
                  { label: t.nav.newArrivals, to: '/search?tag=new' },
                  ...(blogPosts.length > 0 && settings.showBlogOnHomepage !== false
                    ? [{ label: t.nav.blogUpdates, to: '/blog' }]
                    : []),
                  { label: t.nav.trackOrder, to: '/track-order' },
                ].map((item) => (
                  <button
                    key={item.to}
                    type="button"
                    onClick={() => handleLink(item.to)}
                    className="w-full py-2.5 text-left text-sm font-medium text-[#0B192C] hover:text-[#0B5FD7] flex items-center justify-between btn-press"
                  >
                    <span>{item.label}</span>
                    <ChevronRight className="w-4 h-4 text-[#94A3B8]" />
                  </button>
                ))}
              </div>

              {/* Top Departments */}
              <div className="py-3 px-5">
                <p className="font-display text-sm font-bold text-[#0B192C] mb-2">
                  {t.nav.topDepartments}
                </p>
                {MEGA_MENU_GROUPS.map((group) => {
                  const isOpen = expandedMobileGroup === group.title;
                  return (
                    <div key={group.key} className="border-b border-[#F1F5F9] last:border-b-0">
                      <button
                        type="button"
                        aria-expanded={isOpen}
                        onClick={() => setExpandedMobileGroup(isOpen ? null : group.title)}
                        className="w-full py-3 flex items-center justify-between text-sm font-medium text-[#0B192C]"
                      >
                        <span>{lang === 'bn' ? group.titleBn : group.title}</span>
                        <ChevronDown
                          className={`w-4 h-4 text-[#526277] transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`}
                        />
                      </button>
                      {isOpen && (
                        <div className="pb-3 pl-2 space-y-2 animate-fade-up">
                          {group.links.map((link) => (
                            <button
                              key={link.to}
                              type="button"
                              onClick={() => handleLink(link.to)}
                              className="block w-full text-left py-1 text-sm text-[#334155] hover:text-[#0B5FD7]"
                            >
                              {lang === 'bn' ? link.labelBn : link.label}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Account & Direct Support */}
              <div className="py-3 px-5 space-y-1">
                <p className="font-display text-sm font-bold text-[#0B192C] mb-2">
                  {t.nav.helpSettings}
                </p>
                <button
                  type="button"
                  onClick={() => handleLink(accountRoute)}
                  className="w-full py-2 text-left text-sm text-[#0B192C] hover:text-[#0B5FD7]"
                >
                  {customerProfile ? t.nav.myAccount : `${t.auth.signInTab} / ${t.auth.createAccountTab}`}
                </button>
                <button
                  type="button"
                  onClick={() => handleLink('/track-order')}
                  className="w-full py-2 text-left text-sm text-[#0B192C] hover:text-[#0B5FD7]"
                >
                  {t.nav.trackOrder}
                </button>
                <button
                  type="button"
                  onClick={() => handleLink('/wishlist')}
                  className="w-full py-2 text-left text-sm text-[#0B192C] hover:text-[#0B5FD7]"
                >
                  {t.nav.myWishlist} ({wishlistIds.length})
                </button>
                <button
                  type="button"
                  onClick={() => handleLink('/contact')}
                  className="w-full py-2 text-left text-sm text-[#0B192C] hover:text-[#0B5FD7]"
                >
                  {t.nav.customerSupport}
                </button>
                <a
                  href={buildWhatsAppUrl()}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full py-2 text-left text-sm font-semibold text-[#047857] flex items-center gap-2"
                >
                  <SocialIcon id="whatsapp" className="w-4 h-4" />
                  <span>WhatsApp ({SITE_CONFIG.contact.whatsappDisplay})</span>
                </a>
                <a
                  href={SITE_CONFIG.contact.phoneHref}
                  className="w-full py-2 text-left text-sm font-semibold text-[#0B5FD7] flex items-center gap-2"
                >
                  <Phone className="w-4 h-4" />
                  <span>
                    {lang === 'bn'
                      ? `কল করুন ${SITE_CONFIG.contact.phoneDisplay}`
                      : `Call ${SITE_CONFIG.contact.phoneDisplay}`}
                  </span>
                </a>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setMobileDrawerOpen(false)}
            aria-label="Close navigation menu"
            className="absolute top-3.5 right-3.5 w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center backdrop-blur-sm btn-press"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      )}
    </>
  );
};
