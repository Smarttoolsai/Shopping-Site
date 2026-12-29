import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  ArrowUp,
  Banknote,
  ChevronLeft,
  ChevronRight,
  Copy,
  Flame,
  Headphones,
  Layers,
  Newspaper,
  Phone,
  RefreshCcw,
  ShieldCheck,
  Tag,
  Truck,
} from 'lucide-react';
import { useSeoMetadata, useStore } from '../context/StoreContext';
import { buildHomepageSeo } from '../utils/seo';
import { useLanguage } from '../context/LanguageContext';
import { ProductCard, ProductCardSkeleton } from '../components/ProductCard';
import { FlashSaleBanner } from '../components/FlashSaleBanner';
import { RecentlyViewedSection } from '../components/RecentlyViewedSection';
import { CategoryVisual } from '../components/CategoryVisual';
import { RevealSection } from '../components/RevealSection';
import { SocialIcon } from '../components/SocialIcons';
import { buildWhatsAppUrl, SITE_CONFIG } from '../config/siteConfig';
import { useAppearanceOverrides } from '../utils/appearance';
import { formatBDT } from '../utils/commerce';
import { useMerchandisingState } from '../utils/merchandisingStore';
import {
  computeGenuineDiscount,
  getNewArrivalProducts,
  getVerifiedBestSellers,
  isCampaignPubliclyActive,
  isCollectionPubliclyVisible,
  resolveBudgetTierProducts,
  resolveCampaignProducts,
  resolveCollectionProducts,
  resolveVisibleHomepageSections,
  sanitizePublicCollection,
} from '../utils/merchandising';
import { resolveActiveSeason } from '../utils/seasonalScheduling';
import type { HomepageSectionConfig } from '../types/merchandising';

export const HomePage: React.FC = () => {
  const {
    products,
    coupons,
    blogPosts,
    settings,
    catalogLoading,
    catalogError,
    recentlyViewedIds,
    refreshCatalog,
    navigate,
    showToast,
    setAppliedCouponCode,
  } = useStore();
  const { t, lang } = useLanguage();
  const appearanceOverrides = useAppearanceOverrides();
  const merchandising = useMerchandisingState();
  const now = Date.now();

  const activeSeason = useMemo(
    () => resolveActiveSeason(merchandising.seasonalConfig, now),
    [merchandising.seasonalConfig, now]
  );

  const defaultHeroSlides = useMemo(
    () => [
      {
        id: 'winter-2026',
        eyebrow:
          lang === 'bn'
            ? 'উইন্টার ২০২৬ ও নিউ ইয়ার ২০২৭ কালেকশন'
            : 'Winter 2026 & New Year 2027 Collection',
        headline:
          lang === 'bn'
            ? 'শীতের উষ্ণতা ও নতুন বছরের স্টাইল এক ঠিকানায়'
            : 'Warm winter essentials & fresh New Year picks',
        subtitle:
          lang === 'bn'
            ? 'হুডি, জ্যাকেট, সোয়েটার, কমফোর্টার, রুম হিটার ও গিফট কম্বো — সারা বাংলাদেশে ক্যাশ অন ডেলিভারি।'
            : 'Hoodies, jackets, comforters, heaters, and gift sets delivered with Cash on Delivery across Bangladesh.',
        ctaLabel: lang === 'bn' ? 'উইন্টার কালেকশন দেখুন' : 'Shop Winter Collection',
        ctaTo: '/category/winter-collection',
        secondaryLabel: lang === 'bn' ? 'সব ক্যাটাগরি' : 'All Categories',
        secondaryTo: '/categories',
        image: '/src/assets/images/cat_winter_fashion_1798434071194.jpg',
        imageAlt:
          lang === 'bn'
            ? 'উইন্টার ২০২৬ হুডি, প্যাডেড জ্যাকেট, সোয়েটার ও শাল কালেকশন'
            : 'Winter 2026 hoodies, padded jackets, sweaters, and wool scarves',
      },
      {
        id: 'electronics',
        eyebrow: t.home.heroSlide2Badge,
        headline: t.home.heroSlide2Title,
        subtitle: t.home.heroSlide2Desc,
        ctaLabel: t.home.heroSlide2Cta,
        ctaTo: '/category/electronics',
        secondaryLabel: lang === 'bn' ? 'সব কালেকশন' : 'All Collections',
        secondaryTo: '/collections',
        image: '/src/assets/images/prod_electronics_audio_1797880339626.jpg',
        imageAlt:
          lang === 'bn'
            ? 'ম্যাট ব্ল্যাক ওয়্যারলেস ওভার-ইয়ার হেডফোন এবং চার্জিং কেস'
            : 'Matte black wireless over-ear headphones and compact charging case',
      },
      {
        id: 'home-living',
        eyebrow: t.home.heroSlide3Badge,
        headline: t.home.heroSlide3Title,
        subtitle: t.home.heroSlide3Desc,
        ctaLabel: t.home.heroSlide3Cta,
        ctaTo: '/category/home-living',
        secondaryLabel: t.nav.newArrivals,
        secondaryTo: '/search?tag=new',
        image: '/src/assets/images/prod_home_kitchen_1797880340244.jpg',
        imageAlt:
          lang === 'bn'
            ? 'ন্যাচারাল ওক ট্রে-তে ম্যাট স্লেট সিরামিক কফি সেট এবং স্টিল টাম্বলার'
            : 'Matte slate ceramic pour-over coffee set and steel tumbler on natural oak tray',
      },
    ],
    [t, lang]
  );

  // Precedence: Appearance overrides -> Active season merchandising banners -> Default slides
  const heroSlides = useMemo(() => {
    if (appearanceOverrides.heroSlides && appearanceOverrides.heroSlides.length > 0) {
      return appearanceOverrides.heroSlides.map((s, idx) => ({
        id: s.id || `custom-${idx}`,
        eyebrow: s.eyebrow || t.home.heroSlide1Badge,
        headline: s.headline,
        subtitle: s.subtitle,
        ctaLabel: s.ctaLabel || t.home.heroSlide1Cta,
        ctaTo: s.ctaTo || '/search',
        secondaryLabel: s.secondaryLabel || (lang === 'bn' ? 'অফার ও ডিলস' : 'Explore Deals'),
        secondaryTo: s.secondaryTo || '/deals',
        image: s.imageUrl || defaultHeroSlides[idx % defaultHeroSlides.length].image,
        imageAlt: s.headline,
      }));
    }

    const activeBanners = merchandising.banners
      .filter((b) => b.status === 'active' && b.desktopImageUrl)
      .filter((b) => !b.season || b.season === 'evergreen' || b.season === activeSeason)
      .sort((a, b) => a.displayOrder - b.displayOrder);

    if (activeBanners.length > 0) {
      return activeBanners.map((b) => ({
        id: b.id,
        eyebrow: (lang === 'bn' && b.eyebrowBn ? b.eyebrowBn : b.eyebrow) || t.home.heroSlide1Badge,
        headline: lang === 'bn' && b.headingBn ? b.headingBn : b.heading,
        subtitle: lang === 'bn' && b.subtitleBn ? b.subtitleBn : b.subtitle,
        ctaLabel: lang === 'bn' && b.ctaLabelBn ? b.ctaLabelBn : b.ctaLabel,
        ctaTo: b.internalDestination || '/collections',
        secondaryLabel:
          (lang === 'bn' && b.secondaryLabelBn ? b.secondaryLabelBn : b.secondaryLabel) ||
          (lang === 'bn' ? 'অফার দেখুন' : 'View Deals'),
        secondaryTo: b.secondaryDestination || '/deals',
        image: b.desktopImageUrl,
        imageAlt: b.altText || b.heading,
      }));
    }

    return defaultHeroSlides;
  }, [appearanceOverrides.heroSlides, merchandising.banners, activeSeason, defaultHeroSlides, lang, t]);

  const categoryTiles = useMemo(
    () => [
      {
        slug: 'winter-collection',
        title: lang === 'bn' ? 'উইন্টার ফ্যাশন' : 'Winter Wear',
        subtitle: lang === 'bn' ? 'হুডি, জ্যাকেট ও শাল' : 'Hoodies, jackets & shawls',
        image: '/src/assets/images/cat_winter_fashion_1798434071194.jpg',
      },
      {
        slug: 'mens-fashion',
        title: t.home.deptMens,
        subtitle: lang === 'bn' ? 'শার্ট, পাঞ্জাবি ও জগার্স' : 'Shirts, panjabi & joggers',
        image: '/src/assets/images/prod_fashion_mens_1797880337027.jpg',
      },
      {
        slug: 'womens-fashion',
        title: t.home.deptWomens,
        subtitle: lang === 'bn' ? 'থ্রি-পিস, শাড়ি ও কুর্তি' : 'Three-piece, saree & kurtis',
        image: '/src/assets/images/prod_fashion_womens_1797880335944.jpg',
      },
      {
        slug: 'kids-collection',
        title: lang === 'bn' ? 'কিডস কালেকশন' : 'Kids Collection',
        subtitle: lang === 'bn' ? 'শীতের সেট ও শিশুদের পোশাক' : 'Warm sets & kids wear',
        image: '/src/assets/images/cat_kids_collection_1798434071446.jpg',
      },
      {
        slug: 'bedding-blankets',
        title: lang === 'bn' ? 'কম্বল ও বেডিং' : 'Blankets & Bedding',
        subtitle: lang === 'bn' ? 'কমফোর্টার ও বেডশিট' : 'Comforters & bedsheets',
        image: '/src/assets/images/cat_bedding_comforter_1798434072341.jpg',
      },
      {
        slug: 'winter-appliances',
        title: lang === 'bn' ? 'উইন্টার অ্যাপ্লায়েন্স' : 'Winter Appliances',
        subtitle: lang === 'bn' ? 'হিটার, কেটলি ও গিজার' : 'Heaters, kettles & geysers',
        image: '/src/assets/images/cat_winter_appliances_1798434072907.jpg',
      },
    ],
    [t, lang]
  );

  const [heroIdx, setHeroIdx] = useState(0);
  const [showBackToTop, setShowBackToTop] = useState(false);
  const touchStartXRef = useRef<number | null>(null);

  const homepageSeo = buildHomepageSeo();
  useSeoMetadata(homepageSeo);

  const slideCount = heroSlides.length;

  useEffect(() => {
    if (heroIdx >= slideCount) setHeroIdx(0);
  }, [heroIdx, slideCount]);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced || slideCount <= 1) return;
    const id = window.setInterval(() => {
      if (document.hidden) return;
      setHeroIdx((prev) => (prev + 1) % slideCount);
    }, 6500);
    return () => window.clearInterval(id);
  }, [slideCount]);

  useEffect(() => {
    const onScroll = () => setShowBackToTop(window.scrollY > 680);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const handleHeroTouchStart = (e: React.TouchEvent) => {
    touchStartXRef.current = e.touches[0]?.clientX ?? null;
  };

  const handleHeroTouchEnd = (e: React.TouchEvent) => {
    const startX = touchStartXRef.current;
    touchStartXRef.current = null;
    if (startX === null) return;
    const endX = e.changedTouches[0]?.clientX ?? startX;
    const delta = endX - startX;
    if (Math.abs(delta) < 42) return;
    setHeroIdx((prev) =>
      delta < 0 ? (prev + 1) % heroSlides.length : (prev - 1 + heroSlides.length) % heroSlides.length
    );
  };

  const handleCopyCoupon = (code: string) => {
    setAppliedCouponCode(code);
    if (navigator.clipboard) {
      navigator.clipboard.writeText(code).catch(() => undefined);
    }
    showToast(t.common.couponCopied.replace('{code}', code), 'success');
  };

  const activeSlide = heroSlides[heroIdx] || heroSlides[0];
  const hasDemoItems = products.some((p) => p.isSampleData);

  // Ordered, scheduled, visible homepage sections
  const visibleSections = useMemo(
    () => resolveVisibleHomepageSections(merchandising.homepageSections, { now }),
    [merchandising.homepageSections, now]
  );

  // Precompute public non-empty collections for Explore Collections section
  const activePublicCollections = useMemo(() => {
    return merchandising.collections
      .filter((col) => isCollectionPubliclyVisible(col, now))
      .map((col) => {
        const pub = sanitizePublicCollection(col, now);
        if (!pub) return null;
        const items = resolveCollectionProducts(col, products, { now });
        return { collection: pub, products: items };
      })
      .filter((entry): entry is NonNullable<typeof entry> => Boolean(entry && entry.products.length > 0))
      .sort((a, b) => a.collection.displayOrder - b.collection.displayOrder);
  }, [merchandising.collections, products, now]);

  // Budget tiers that genuinely contain >= 1 real active product
  const populatedBudgetTiers = useMemo(() => {
    return [...merchandising.budgetThresholds]
      .filter((tier) => tier.enabled)
      .sort((a, b) => a.displayOrder - b.displayOrder)
      .map((tier) => ({
        tier,
        count: resolveBudgetTierProducts(tier, products).length,
      }))
      .filter((entry) => entry.count > 0);
  }, [merchandising.budgetThresholds, products]);

  // Exclusive deals: linked campaign products OR real deal-tagged discounted products
  const exclusiveDealsData = useMemo(() => {
    const cmp = merchandising.campaigns.find(
      (c) => c.slug === 'exclusive-deals' && isCampaignPubliclyActive(c, now)
    );
    const assigned = cmp
      ? resolveCampaignProducts(cmp, merchandising.collections, products, { now })
      : [];
    const fallback = products.filter(
      (p) => p.tags.includes('deal') && computeGenuineDiscount(p).hasDiscount
    );
    const items = assigned.length > 0 ? assigned : fallback;
    return { campaign: cmp, products: items };
  }, [merchandising.campaigns, merchandising.collections, products, now]);

  const featuredProducts = useMemo(
    () => products.filter((p) => p.tags.includes('featured')),
    [products]
  );

  const newArrivals = useMemo(
    () => getNewArrivalProducts(products, { now, limit: 8 }),
    [products, now]
  );

  const recentlyViewedProducts = useMemo(
    () =>
      recentlyViewedIds
        .map((id) => products.find((p) => p.id === id && !p.isArchived))
        .filter((p): p is NonNullable<typeof p> => Boolean(p))
        .slice(0, 4),
    [recentlyViewedIds, products]
  );

  const resolveLinkedCollectionProducts = (section: HomepageSectionConfig) => {
    if (section.productIds && section.productIds.length > 0) {
      const byId = new Map(products.map((p) => [p.id, p]));
      return section.productIds
        .map((id) => byId.get(id))
        .filter((p): p is NonNullable<typeof p> => Boolean(p))
        .slice(0, section.displayLimit);
    }
    if (section.collectionId) {
      const col = merchandising.collections.find(
        (c) =>
          (c.id === section.collectionId || c.slug === section.collectionId) &&
          isCollectionPubliclyVisible(c, now)
      );
      if (col) {
        return resolveCollectionProducts(col, products, { now, limit: section.displayLimit });
      }
    }
    return [];
  };

  const renderSection = (section: HomepageSectionConfig) => {
    const heading = lang === 'bn' && section.headingBn ? section.headingBn : section.heading;
    const subtitle = lang === 'bn' && section.subtitleBn ? section.subtitleBn : section.subtitle;
    const ctaLabel = lang === 'bn' && section.ctaLabelBn ? section.ctaLabelBn : section.ctaLabel;
    const ctaTo = section.ctaTo;

    switch (section.type) {
      case 'seasonal_hero':
        return (
          <section key={section.id} className="bg-bm-hero-stage border-b border-white/10">
            <div className="max-w-[1440px] mx-auto px-3 sm:px-4 lg:px-6 pt-3 sm:pt-4 pb-6">
              <div
                onTouchStart={handleHeroTouchStart}
                onTouchEnd={handleHeroTouchEnd}
                onKeyDown={(e) => {
                  if (heroSlides.length <= 1) return;
                  if (e.key === 'ArrowLeft') {
                    setHeroIdx((i) => (i - 1 + heroSlides.length) % heroSlides.length);
                  } else if (e.key === 'ArrowRight') {
                    setHeroIdx((i) => (i + 1) % heroSlides.length);
                  }
                }}
                tabIndex={0}
                aria-roledescription="carousel"
                aria-label={lang === 'bn' ? 'প্রধান প্রোমোশনাল ব্যানার' : 'Featured storefront banner'}
                className="relative rounded-3xl overflow-hidden bg-[#0A2247] min-h-[340px] sm:min-h-[390px] lg:min-h-[440px] flex items-center shadow-[0_24px_60px_rgba(4,14,31,0.45)] ring-1 ring-white/10 touch-pan-y focus:outline-none focus:ring-2 focus:ring-[#FFC83D]"
              >
                {heroSlides.map((slide, idx) => {
                  const isActive = idx === heroIdx;
                  return (
                    <img
                      key={slide.id}
                      src={slide.image}
                      alt={slide.imageAlt}
                      width={1440}
                      height={440}
                      decoding="async"
                      loading={idx === 0 ? 'eager' : 'lazy'}
                      aria-hidden={!isActive}
                      referrerPolicy="no-referrer"
                      className={`absolute inset-0 w-full h-full object-cover object-center lg:object-right transition-[opacity,transform] duration-700 ease-out ${
                        isActive ? 'opacity-100 scale-100' : 'opacity-0 scale-105 pointer-events-none'
                      }`}
                    />
                  );
                })}
                <div
                  className="absolute inset-0 bg-gradient-to-r from-[#051126]/95 via-[#092042]/78 to-[#0B2A55]/28 lg:from-[#051126]/92 lg:via-[#092042]/68 lg:to-[#0C2C59]/14"
                  aria-hidden="true"
                />

                <div
                  key={`copy-${activeSlide.id}`}
                  className="relative z-10 max-w-xl px-6 sm:px-10 lg:px-14 py-9 sm:py-12 text-white animate-fade-up"
                >
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md bg-gradient-to-r from-[#FFD24C] to-[#FFA200] text-[#07162E] text-[10px] sm:text-[11px] font-extrabold uppercase tracking-wide whitespace-nowrap mb-3.5 shadow-md max-w-full">
                    <Flame className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
                    <span className="truncate">{activeSlide.eyebrow}</span>
                  </span>
                  <h1 className="font-display text-[1.85rem] sm:text-[2.5rem] lg:text-[3.1rem] font-extrabold leading-[1.1] tracking-tight text-balance mb-3.5 drop-shadow-[0_2px_12px_rgba(4,14,31,0.35)]">
                    {activeSlide.headline}
                  </h1>
                  <p className="text-sm sm:text-base text-[#E2E8F0] leading-relaxed max-w-md mb-6">
                    {activeSlide.subtitle}
                  </p>
                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={() => navigate(activeSlide.ctaTo)}
                      className="h-12 px-6 sm:px-7 rounded-xl btn-bm-gold text-sm sm:text-[15px] font-extrabold inline-flex items-center gap-2 transition-all whitespace-nowrap btn-press cursor-pointer"
                    >
                      <span>{activeSlide.ctaLabel}</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => navigate(activeSlide.secondaryTo)}
                      className="h-12 px-5 sm:px-6 rounded-xl bg-white/14 hover:bg-white/24 backdrop-blur-md text-white border border-white/35 text-sm font-semibold transition-all whitespace-nowrap btn-press cursor-pointer"
                    >
                      {activeSlide.secondaryLabel}
                    </button>
                  </div>
                </div>

                {heroSlides.length > 1 && (
                  <>
                    <button
                      type="button"
                      aria-label={lang === 'bn' ? 'আগের স্লাইড' : 'Previous slide'}
                      onClick={() => setHeroIdx((i) => (i - 1 + heroSlides.length) % heroSlides.length)}
                      className="hidden sm:flex absolute left-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-[#051126]/55 hover:bg-[#051126]/80 backdrop-blur-sm text-white border border-white/15 items-center justify-center z-10 transition-colors btn-press cursor-pointer"
                    >
                      <ChevronLeft className="w-5 h-5" />
                    </button>
                    <button
                      type="button"
                      aria-label={lang === 'bn' ? 'পরের স্লাইড' : 'Next slide'}
                      onClick={() => setHeroIdx((i) => (i + 1) % heroSlides.length)}
                      className="hidden sm:flex absolute right-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-[#051126]/55 hover:bg-[#051126]/80 backdrop-blur-sm text-white border border-white/15 items-center justify-center z-10 transition-colors btn-press cursor-pointer"
                    >
                      <ChevronRight className="w-5 h-5" />
                    </button>
                    <div className="absolute bottom-3.5 left-1/2 -translate-x-1/2 z-10 flex items-center gap-2">
                      {heroSlides.map((s, idx) => (
                        <button
                          key={s.id}
                          type="button"
                          aria-label={lang === 'bn' ? `স্লাইড ${idx + 1} দেখুন` : `Show slide ${idx + 1}`}
                          aria-current={idx === heroIdx ? 'true' : undefined}
                          onClick={() => setHeroIdx(idx)}
                          className={`h-2 rounded-full transition-all cursor-pointer ${
                            idx === heroIdx ? 'w-7 bg-gradient-to-r from-[#FFD24C] to-[#FFA200] shadow-sm' : 'w-2 bg-white/50 hover:bg-white/80'
                          }`}
                        />
                      ))}
                    </div>
                  </>
                )}
              </div>

              {/* Trust & Shopping Benefits Strip (Full COD — no free-delivery claim or online payment icons) */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mt-4">
                {[
                  {
                    icon: Banknote,
                    title: t.home.trustCodTitle,
                    desc: t.home.trustCodDesc,
                  },
                  {
                    icon: Truck,
                    title: t.home.trustDeliveryTitle,
                    desc:
                      lang === 'bn'
                        ? t.home.trustDeliveryDesc
                        : `Dhaka ${formatBDT(settings.deliveryChargeInsideDhaka)} · Outside ${formatBDT(settings.deliveryChargeOutsideDhaka)}`,
                  },
                  {
                    icon: RefreshCcw,
                    title:
                      lang === 'bn'
                        ? t.home.trustReturnTitle
                        : `${settings.defaultReturnDays}-Day Easy Return`,
                    desc: t.home.trustReturnDesc,
                  },
                  {
                    icon: ShieldCheck,
                    title: t.home.trustSupportTitle,
                    desc: t.home.trustSupportDesc,
                  },
                ].map(({ icon: Icon, title, desc }) => (
                  <div
                    key={title}
                    className="bg-white/[0.07] hover:bg-white/[0.11] backdrop-blur-sm border border-white/15 hover:border-[#FFD24C]/45 rounded-2xl p-3.5 flex items-start gap-3 transition-all"
                  >
                    <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#FFD24C]/25 to-[#FFA200]/15 text-[#FFD24C] border border-[#FFD24C]/25 flex items-center justify-center shrink-0">
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <h2 className="text-xs sm:text-sm font-bold text-white leading-tight">{title}</h2>
                      <p className="text-xs text-[#DCE6F2] mt-0.5 leading-snug">{desc}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </section>
        );

      case 'coupons_strip':
        if (settings.showCouponsOnHomepage !== true || coupons.length === 0) return null;
        return (
          <section
            key={section.id}
            className="max-w-[1440px] mx-auto px-3 sm:px-4 lg:px-6 pt-6"
            data-testid="homepage-coupons-section"
          >
            <div className="bg-white rounded-2xl border border-[#E2E8F0] p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 shadow-[0_4px_18px_rgba(7,22,46,0.05)]">
              <div className="flex items-center gap-3 shrink-0">
                <div className="w-10 h-10 rounded-xl bg-[#FFF1F2] text-[#E11D48] flex items-center justify-center shrink-0">
                  <Tag className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="font-display text-base font-extrabold text-[#0B192C]">
                    {t.home.couponsHeading}
                  </h2>
                  <p className="text-xs text-[#526277]">{t.home.couponsSubtitle}</p>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 flex-1 lg:max-w-2xl">
                {coupons.slice(0, section.displayLimit).map((coupon) => (
                  <button
                    key={coupon.code}
                    type="button"
                    onClick={() => handleCopyCoupon(coupon.code)}
                    className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border border-dashed border-[#F59E0B] bg-[#FFFBEB] hover:bg-[#FEF3C7] text-left transition-colors btn-press cursor-pointer"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-extrabold text-[#C81E3A] font-mono tracking-wide">
                        {coupon.code}
                      </p>
                      <p className="text-xs text-[#78350F] truncate">{coupon.badgeText}</p>
                    </div>
                    <Copy className="w-3.5 h-3.5 text-[#B45309] shrink-0" />
                  </button>
                ))}
              </div>
            </div>
          </section>
        );

      case 'exclusive_deals': {
        const dealItems = exclusiveDealsData.products.slice(0, section.displayLimit);
        if (dealItems.length === 0) return null;
        return (
          <RevealSection key={section.id} delayMs={35}>
            <section className="max-w-[1440px] mx-auto px-3 sm:px-4 lg:px-6 pt-8">
              <div className="flex items-end justify-between gap-4 mb-4">
                <div className="flex items-center gap-2.5">
                  <span className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-gradient-to-br from-[#E11D48] to-[#BE123C] text-white shadow-sm shrink-0">
                    <Flame className="w-4 h-4" />
                  </span>
                  <div>
                    <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[#0B192C] tracking-tight">
                      {heading}
                    </h2>
                    <p className="text-xs text-[#526277]">
                      {hasDemoItems ? t.common.manualStockNotice : subtitle}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => navigate(ctaTo || '/deals')}
                  className="text-xs sm:text-sm font-bold text-[#0B5FD7] hover:text-[#C81E3A] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {ctaLabel || (lang === 'bn' ? 'সব অফার দেখুন' : 'See all deals')} →
                </button>
              </div>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                {dealItems.map((product) => (
                  <ProductCard key={product.id} product={product} campaignBadge="Exclusive" />
                ))}
              </div>
            </section>
          </RevealSection>
        );
      }

      case 'festival_deals': {
        const cmp = merchandising.campaigns.find(
          (c) =>
            (c.id === section.campaignId || c.type === 'festival') &&
            isCampaignPubliclyActive(c, now)
        );
        if (!cmp) return null;
        const items = resolveCampaignProducts(cmp, merchandising.collections, products, {
          now,
          limit: section.displayLimit,
        });
        if (items.length === 0) return null;
        return (
          <RevealSection key={section.id} delayMs={35}>
            <section className="max-w-[1440px] mx-auto px-3 sm:px-4 lg:px-6 pt-8">
              <div className="flex items-end justify-between gap-4 mb-4">
                <div>
                  <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[#0B192C] tracking-tight">
                    {lang === 'bn' && cmp.nameBn ? cmp.nameBn : cmp.name}
                  </h2>
                  <p className="text-xs text-[#526277]">
                    {lang === 'bn' && cmp.descriptionBn ? cmp.descriptionBn : cmp.description}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => navigate(`/deals/${cmp.slug}`)}
                  className="text-xs sm:text-sm font-bold text-[#0B5FD7] hover:text-[#C81E3A] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {ctaLabel || (lang === 'bn' ? 'সব দেখুন' : 'View campaign')} →
                </button>
              </div>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                {items.map((product) => (
                  <ProductCard key={product.id} product={product} campaignBadge="Festival" />
                ))}
              </div>
            </section>
          </RevealSection>
        );
      }

      case 'shop_by_category':
        return (
          <RevealSection key={section.id}>
            <section className="max-w-[1440px] mx-auto px-3 sm:px-4 lg:px-6 pt-8">
              <div className="bg-white rounded-2xl border border-[#E2E8F0] p-5 sm:p-6 shadow-[0_4px_18px_rgba(7,22,46,0.05)]">
                <div className="flex items-end justify-between gap-4 mb-5">
                  <div>
                    <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[#0B192C] tracking-tight">
                      {t.home.deptHeading}
                    </h2>
                    <p className="text-xs sm:text-sm text-[#526277] mt-0.5">{t.home.deptSubtitle}</p>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <button
                      type="button"
                      onClick={() => navigate('/collections')}
                      className="hidden sm:inline text-xs sm:text-sm font-bold text-[#0B5FD7] hover:text-[#C81E3A] hover:underline whitespace-nowrap cursor-pointer"
                    >
                      {lang === 'bn' ? 'কালেকশন' : 'Collections'}
                    </button>
                    <button
                      type="button"
                      onClick={() => navigate('/categories')}
                      className="text-xs sm:text-sm font-bold text-[#0B5FD7] hover:text-[#C81E3A] hover:underline whitespace-nowrap cursor-pointer"
                    >
                      {t.home.seeAllDepts}
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 sm:gap-4">
                  {categoryTiles.map((cat) => (
                    <button
                      key={cat.slug}
                      type="button"
                      onClick={() => navigate(`/category/${cat.slug}`)}
                      className="group bg-[#F8FAFC] hover:bg-white rounded-xl border border-[#E2E8F0] hover:border-[#60A5FA]/80 overflow-hidden text-left transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_12px_28px_rgba(7,22,46,0.09)] btn-press cursor-pointer"
                    >
                      <div className="aspect-[4/3] bg-[#EEF2F7] overflow-hidden">
                        <CategoryVisual
                          slug={cat.slug}
                          title={cat.title}
                          imageUrl={cat.image}
                          className="w-full h-full"
                        />
                      </div>
                      <div className="p-3">
                        <h3 className="text-sm sm:text-[15px] font-bold text-[#0B192C] group-hover:text-[#0B5FD7] transition-colors">
                          {cat.title}
                        </h3>
                        <p className="text-xs text-[#526277] mt-0.5 truncate">{cat.subtitle}</p>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </section>
          </RevealSection>
        );

      case 'explore_collections': {
        const list = activePublicCollections.slice(0, section.displayLimit);
        if (list.length === 0) return null;
        return (
          <RevealSection key={section.id} delayMs={30}>
            <section className="max-w-[1440px] mx-auto px-3 sm:px-4 lg:px-6 pt-8">
              <div className="flex items-end justify-between gap-4 mb-4">
                <div className="flex items-center gap-2.5">
                  <span className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-gradient-to-br from-[#0A2247] to-[#1D4ED8] text-[#FFD24C] shadow-sm shrink-0">
                    <Layers className="w-4 h-4" />
                  </span>
                  <div>
                    <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[#0B192C] tracking-tight">
                      {heading}
                    </h2>
                    {subtitle && <p className="text-xs text-[#526277]">{subtitle}</p>}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => navigate('/collections')}
                  className="text-xs sm:text-sm font-bold text-[#0B5FD7] hover:text-[#C81E3A] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {ctaLabel || (lang === 'bn' ? 'সব কালেকশন' : 'Browse all')} →
                </button>
              </div>
              <div className="grid grid-cols-2 md:grid-cols-3 gap-3 sm:gap-4">
                {list.map(({ collection, products: items }) => {
                  const title = lang === 'bn' && collection.nameBn ? collection.nameBn : collection.name;
                  return (
                    <a
                      key={collection.id}
                      href={`/collections/${collection.slug}`}
                      onClick={(e) => {
                        e.preventDefault();
                        navigate(`/collections/${collection.slug}`);
                      }}
                      className="group bg-white rounded-2xl border border-[#E2E8F0] hover:border-[#60A5FA]/80 overflow-hidden shadow-[0_4px_16px_rgba(7,22,46,0.05)] hover:shadow-[0_14px_32px_rgba(7,22,46,0.1)] transition-all flex flex-col"
                    >
                      <div className="aspect-[16/9] bg-[#EEF2F7] overflow-hidden relative">
                        <img
                          src={collection.coverImageUrl || '/src/assets/images/hero_marketplace_banner_1797880336526.jpg'}
                          alt={collection.bannerAlt || title}
                          width={480}
                          height={270}
                          loading="lazy"
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                        <span className="absolute bottom-2 right-2 bg-[#07162E]/88 backdrop-blur-sm text-white text-[10px] font-bold px-2.5 py-0.5 rounded-md tabular-nums">
                          {items.length} {lang === 'bn' ? 'টি পণ্য' : 'items'}
                        </span>
                      </div>
                      <div className="p-3 sm:p-4">
                        <h3 className="font-display text-sm sm:text-base font-extrabold text-[#0B192C] group-hover:text-[#0B5FD7] transition-colors truncate">
                          {title}
                        </h3>
                        <p className="text-[11px] text-[#526277] line-clamp-1 mt-0.5">
                          {lang === 'bn' && collection.shortDescriptionBn
                            ? collection.shortDescriptionBn
                            : collection.shortDescription}
                        </p>
                      </div>
                    </a>
                  );
                })}
              </div>
            </section>
          </RevealSection>
        );
      }

      case 'budget_picks': {
        if (populatedBudgetTiers.length === 0) return null;
        return (
          <RevealSection key={section.id} delayMs={25}>
            <section className="max-w-[1440px] mx-auto px-3 sm:px-4 lg:px-6 pt-6">
              <div className="bg-white rounded-2xl border border-[#E2E8F0] p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-3.5 shadow-[0_4px_18px_rgba(7,22,46,0.05)]">
                <div className="shrink-0">
                  <h2 className="font-display text-base sm:text-lg font-extrabold text-[#0B192C]">
                    {heading}
                  </h2>
                  <p className="text-xs text-[#526277]">
                    {subtitle ||
                      (lang === 'bn'
                        ? 'আসল বিক্রয় মূল্য অনুযায়ী ফিল্টার করা। ডেলিভারি চার্জ আলাদা।'
                        : 'Filtered by actual selling price. Delivery charge calculated separately.')}
                  </p>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 sm:gap-2.5 flex-1 md:max-w-2xl">
                  {populatedBudgetTiers.slice(0, section.displayLimit).map(({ tier, count }) => (
                    <button
                      key={tier.id}
                      type="button"
                      onClick={() => navigate(`/search?max=${tier.maxPrice}`)}
                      className="px-3 py-2.5 rounded-xl bg-[#F8FAFC] hover:bg-[#EFF6FF] border border-[#E2E8F0] hover:border-[#60A5FA] text-left transition-all btn-press cursor-pointer"
                    >
                      <span className="block text-xs sm:text-[13px] font-extrabold text-[#0B192C] tabular-nums whitespace-nowrap">
                        {lang === 'bn' ? tier.labelBn : tier.label}
                      </span>
                      <span className="block text-[10.5px] text-[#526277] truncate mt-0.5 tabular-nums">
                        {lang === 'bn' ? `${count}টি পণ্য` : `${count} ${count === 1 ? 'item' : 'items'}`}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </section>
          </RevealSection>
        );
      }

      case 'existing_featured_products':
        return (
          <section key={section.id} className="max-w-[1440px] mx-auto px-3 sm:px-4 lg:px-6 pt-10">
            <div className="flex items-end justify-between gap-4 mb-4">
              <div>
                <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[#0B192C] tracking-tight">
                  {t.home.featuredHeading}
                </h2>
                <p className="text-xs text-[#526277] mt-0.5">{t.home.featuredSubtitle}</p>
              </div>
              <button
                type="button"
                onClick={() => navigate(ctaTo || '/search?tag=featured')}
                className="text-xs sm:text-sm font-bold text-[#0B5FD7] hover:text-[#C81E3A] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                {t.home.viewAll}
              </button>
            </div>

            {catalogLoading ? (
              <div
                className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4"
                aria-busy="true"
                aria-label="Loading products"
              >
                {Array.from({ length: 4 }).map((_, i) => (
                  <ProductCardSkeleton key={i} />
                ))}
              </div>
            ) : featuredProducts.length === 0 ? (
              <div className="bg-white rounded-2xl border border-[#E2E8F0] p-6 sm:p-8 text-center space-y-3 shadow-sm">
                <h3 className="font-display text-lg font-extrabold text-[#0B192C]">
                  {lang === 'bn'
                    ? 'পণ্য তালিকা এই মুহূর্তে লোড হচ্ছে না'
                    : 'Products are temporarily unavailable'}
                </h3>
                <p className="text-xs sm:text-sm text-[#526277] max-w-xl mx-auto leading-relaxed">
                  {lang === 'bn'
                    ? 'অনুগ্রহ করে কিছুক্ষণ পর আবার চেষ্টা করুন অথবা অর্ডার ও সহায়তার জন্য সরাসরি WhatsApp-এ যোগাযোগ করুন।'
                    : 'Please try again in a moment, or reach out on WhatsApp for product info and quick orders.'}
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => void refreshCatalog()}
                    className="h-9 px-4 rounded-lg btn-bm-gold text-xs font-extrabold btn-press cursor-pointer"
                  >
                    {lang === 'bn' ? 'আবার চেষ্টা করুন' : 'Retry'}
                  </button>
                  <a
                    href={buildWhatsAppUrl()}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="h-9 px-4 rounded-lg bg-[#25D366] hover:bg-[#1EBE5D] text-white text-xs font-bold inline-flex items-center gap-1.5"
                  >
                    <SocialIcon id="whatsapp" className="w-3.5 h-3.5" />
                    <span>{t.nav.whatsappHelp}</span>
                  </a>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                {featuredProducts.slice(0, section.displayLimit).map((product) => (
                  <ProductCard key={product.id} product={product} />
                ))}
              </div>
            )}
          </section>
        );

      case 'new_arrivals': {
        const items = newArrivals.slice(0, section.displayLimit);
        if (items.length === 0) return null;
        return (
          <RevealSection key={section.id} delayMs={35}>
            <section className="max-w-[1440px] mx-auto px-3 sm:px-4 lg:px-6 pt-10">
              <div className="flex items-end justify-between gap-4 mb-4">
                <div>
                  <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[#0B192C] tracking-tight">
                    {heading}
                  </h2>
                  {subtitle && <p className="text-xs text-[#526277] mt-0.5">{subtitle}</p>}
                </div>
                <button
                  type="button"
                  onClick={() => navigate('/search?tag=new')}
                  className="text-xs sm:text-sm font-bold text-[#0B5FD7] hover:text-[#C81E3A] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {ctaLabel || t.nav.newArrivals} →
                </button>
              </div>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                {items.map((product) => (
                  <ProductCard key={product.id} product={product} showNewBadge />
                ))}
              </div>
            </section>
          </RevealSection>
        );
      }

      case 'trending_now':
      case 'everyday_essentials':
      case 'smart_finds':
      case 'editors_picks': {
        let items = resolveLinkedCollectionProducts(section);
        if (items.length === 0 && section.type === 'trending_now' && merchandising.curatedTrendingIds.length > 0) {
          const byId = new Map(products.map((p) => [p.id, p]));
          items = merchandising.curatedTrendingIds
            .map((id) => byId.get(id))
            .filter((p): p is NonNullable<typeof p> => Boolean(p))
            .slice(0, section.displayLimit);
        }
        if (items.length === 0 && section.type === 'editors_picks' && merchandising.curatedEditorsPickIds.length > 0) {
          const byId = new Map(products.map((p) => [p.id, p]));
          items = merchandising.curatedEditorsPickIds
            .map((id) => byId.get(id))
            .filter((p): p is NonNullable<typeof p> => Boolean(p))
            .slice(0, section.displayLimit);
        }
        if (items.length === 0) return null;
        return (
          <RevealSection key={section.id} delayMs={35}>
            <section className="max-w-[1440px] mx-auto px-3 sm:px-4 lg:px-6 pt-10">
              <div className="flex items-end justify-between gap-4 mb-4">
                <div>
                  <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[#0B192C] tracking-tight">
                    {heading}
                  </h2>
                  {subtitle && <p className="text-xs text-[#526277] mt-0.5">{subtitle}</p>}
                </div>
                {ctaTo && (
                  <button
                    type="button"
                    onClick={() => navigate(ctaTo)}
                    className="text-xs sm:text-sm font-bold text-[#0B5FD7] hover:text-[#C81E3A] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {ctaLabel || (lang === 'bn' ? 'সব দেখুন' : 'View all')} →
                  </button>
                )}
              </div>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                {items.map((product) => (
                  <ProductCard key={product.id} product={product} />
                ))}
              </div>
            </section>
          </RevealSection>
        );
      }

      case 'verified_best_sellers': {
        // Strictly honest: never fabricates best-seller rankings without verified sales signals
        const verified = getVerifiedBestSellers(products, [], section.displayLimit);
        const manualBest = resolveLinkedCollectionProducts(section);
        const items = verified.length > 0 ? verified : manualBest;
        if (items.length === 0) return null;
        return (
          <RevealSection key={section.id} delayMs={35}>
            <section className="max-w-[1440px] mx-auto px-3 sm:px-4 lg:px-6 pt-10">
              <div className="flex items-end justify-between gap-4 mb-4">
                <div>
                  <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[#0B192C] tracking-tight">
                    {heading}
                  </h2>
                  {subtitle && <p className="text-xs text-[#526277] mt-0.5">{subtitle}</p>}
                </div>
              </div>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                {items.map((product) => (
                  <ProductCard key={product.id} product={product} />
                ))}
              </div>
            </section>
          </RevealSection>
        );
      }

      case 'blog_preview':
        if (settings.showBlogOnHomepage === false || blogPosts.length === 0) return null;
        return (
          <section key={section.id} className="max-w-[1440px] mx-auto px-3 sm:px-4 lg:px-6 pt-10">
            <div className="flex items-end justify-between gap-4 mb-4">
              <div className="flex items-center gap-2.5">
                <span className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-gradient-to-br from-[#0A2247] to-[#0B5FD7] text-white shadow-sm shrink-0">
                  <Newspaper className="w-4 h-4" />
                </span>
                <div>
                  <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[#0B192C] tracking-tight">
                    {t.home.blogHeading}
                  </h2>
                  <p className="text-xs text-[#526277]">{t.home.blogSubtitle}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => navigate('/blog')}
                className="text-xs sm:text-sm font-bold text-[#0B5FD7] hover:text-[#C81E3A] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                {t.home.viewAllArticles}
              </button>
            </div>
            {(() => {
              const visiblePosts = blogPosts.slice(0, section.displayLimit);
              const gridCls =
                visiblePosts.length === 1
                  ? 'grid grid-cols-1 max-w-2xl gap-4'
                  : visiblePosts.length === 2
                    ? 'grid grid-cols-1 md:grid-cols-2 gap-4'
                    : 'grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4';
              return (
                <div className={gridCls}>
                  {visiblePosts.map((post) => (
                <button
                  key={post.id}
                  type="button"
                  onClick={() => navigate(`/blog/${post.slug}`)}
                  className="group bg-white rounded-2xl border border-[#E2E8F0] hover:border-[#60A5FA]/80 overflow-hidden shadow-[0_4px_16px_rgba(7,22,46,0.05)] hover:shadow-[0_14px_32px_rgba(7,22,46,0.1)] transition-all text-left flex flex-col cursor-pointer"
                >
                  {post.coverImageUrl && (
                    <div className="aspect-[16/9] bg-[#EEF2F7] overflow-hidden">
                      <img
                        src={post.coverImageUrl}
                        alt={post.title}
                        width={480}
                        height={270}
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                    </div>
                  )}
                  <div className="p-4 sm:p-5 flex-1 flex flex-col gap-1.5">
                    <span className="text-[11px] font-bold text-[#0B5FD7] uppercase tracking-wide">
                      {post.category}
                    </span>
                    <h3 className="font-display text-base font-extrabold text-[#0B192C] group-hover:text-[#0B5FD7] line-clamp-2 transition-colors">
                      {post.title}
                    </h3>
                    <p className="text-xs text-[#526277] line-clamp-2 flex-1">{post.excerpt}</p>
                  </div>
                </button>
              ))}
                </div>
              );
            })()}
          </section>
        );

      case 'recently_viewed':
        if (recentlyViewedProducts.length === 0) return null;
        return (
          <RevealSection key={section.id}>
            <section className="max-w-[1440px] mx-auto px-3 sm:px-4 lg:px-6 pt-10">
              <div className="flex items-end justify-between gap-4 mb-4">
                <div>
                  <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[#0B192C] tracking-tight">
                    {t.pdp.recentlyViewed}
                  </h2>
                  <p className="text-xs text-[#526277] mt-0.5">
                    {lang === 'bn'
                      ? 'আপনি সম্প্রতি যে পণ্যগুলো দেখেছেন সেখানে দ্রুত ফিরে যান।'
                      : 'Quickly pick up right where you left off.'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => navigate('/search')}
                  className="text-xs sm:text-sm font-bold text-[#0B5FD7] hover:text-[#C81E3A] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {t.home.viewAll}
                </button>
              </div>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                {recentlyViewedProducts.map((product) => (
                  <ProductCard key={product.id} product={product} />
                ))}
              </div>
            </section>
          </RevealSection>
        );

      case 'seo_overview':
        return (
          <section key={section.id} className="max-w-[1440px] mx-auto px-3 sm:px-4 lg:px-6 pt-10">
            <div className="bg-white rounded-2xl border border-[#E2E8F0] p-5 sm:p-7 space-y-3 shadow-[0_4px_18px_rgba(7,22,46,0.04)]">
              <h2 className="font-display text-lg sm:text-xl font-extrabold text-[#0B192C] tracking-tight">
                {lang === 'bn'
                  ? 'বাংলাদেশে নির্ভরযোগ্য অনলাইন শপিং — বাজারমার্ট বিডি'
                  : 'Online Shopping in Bangladesh with Cash on Delivery'}
              </h2>
              <p className="text-sm text-[#334155] leading-relaxed max-w-4xl">
                {lang === 'bn'
                  ? 'BazarMart BD-তে দৈনন্দিন প্রয়োজনীয় পণ্য, ইলেকট্রনিক্স, ফ্যাশন, ঘড়ি, বিউটি ও হোম লিভিং পণ্য ক্যাশ অন ডেলিভারিতে অর্ডার করুন। ঢাকা ও সারা বাংলাদেশে ডেলিভারি সুবিধা এবং সরাসরি কাস্টমার সাপোর্ট।'
                  : 'BazarMart BD connects shoppers across Bangladesh with electronics, fashion, watches, beauty, and everyday lifestyle essentials. Browse available products with transparent pricing and convenient Cash on Delivery.'}
              </p>
              <nav aria-label="Explore store sections" className="flex flex-wrap gap-x-4 gap-y-2 text-xs sm:text-sm font-semibold pt-1">
                {[
                  { label: lang === 'bn' ? 'কালেকশনসমূহ' : 'Collections', to: '/collections' },
                  { label: lang === 'bn' ? 'অফার ও ডিলস' : 'Deals & Offers', to: '/deals' },
                  { label: t.nav.allCategories, to: '/categories' },
                  { label: lang === 'bn' ? 'আমাদের সম্পর্কে' : 'About BazarMart BD', to: '/about' },
                  { label: lang === 'bn' ? 'ডেলিভারি তথ্য' : 'Shipping Policy', to: '/shipping-policy' },
                  { label: lang === 'bn' ? 'রিটার্ন নীতিমালা' : 'Return Policy', to: '/return-policy' },
                  { label: lang === 'bn' ? 'সাধারণ প্রশ্ন' : 'FAQ', to: '/faq' },
                  { label: lang === 'bn' ? 'যোগাযোগ' : 'Contact Us', to: '/contact' },
                ].map((link) => (
                  <a
                    key={link.to}
                    href={link.to}
                    onClick={(e) => {
                      e.preventDefault();
                      navigate(link.to);
                    }}
                    className="text-[#0B5FD7] hover:text-[#C81E3A] hover:underline"
                  >
                    {link.label}
                  </a>
                ))}
              </nav>
            </div>
          </section>
        );

      case 'customer_support':
        return (
          <RevealSection key={section.id}>
            <section className="max-w-[1440px] mx-auto px-3 sm:px-4 lg:px-6 pt-10">
              <div className="bg-white rounded-2xl border border-[#E2E8F0] p-6 sm:p-8 lg:p-10 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center shadow-[0_6px_22px_rgba(7,22,46,0.06)]">
                <div className="lg:col-span-7 space-y-2.5">
                  <div className="inline-flex items-center gap-2 text-xs font-bold text-[#0B5FD7] uppercase tracking-wide">
                    <Headphones className="w-4 h-4" />
                    <span>{t.home.supportBadge}</span>
                  </div>
                  <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[#0B192C] tracking-tight">
                    {t.home.supportHeading}
                  </h2>
                  <p className="text-sm text-[#334155] leading-relaxed max-w-2xl">
                    {t.home.supportDesc}
                  </p>
                </div>
                <div className="lg:col-span-5 flex flex-wrap lg:justify-end gap-2.5">
                  <a
                    href={buildWhatsAppUrl()}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="h-11 px-5 rounded-xl bg-[#25D366] hover:bg-[#1EBE5D] text-white text-sm font-bold inline-flex items-center gap-2 shadow-sm transition-all whitespace-nowrap btn-press"
                  >
                    <SocialIcon id="whatsapp" className="w-4 h-4" />
                    <span>{t.home.whatsappSupportBtn}</span>
                  </a>
                  <a
                    href={SITE_CONFIG.contact.phoneHref}
                    className="h-11 px-5 rounded-xl btn-bm-cobalt text-sm font-bold inline-flex items-center gap-2 transition-all whitespace-nowrap btn-press"
                  >
                    <Phone className="w-4 h-4" />
                    <span>{t.home.callNowBtn}</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => navigate('/track-order')}
                    className="h-11 px-5 rounded-xl border border-[#CBD5E1] hover:border-[#0B5FD7] hover:bg-[#EFF6FF] text-[#07162E] text-sm font-bold transition-all whitespace-nowrap btn-press cursor-pointer"
                  >
                    {t.nav.trackOrder}
                  </button>
                </div>
              </div>
            </section>
          </RevealSection>
        );

      default:
        return null;
    }
  };

  return (
    <main className="pb-12">
      {catalogError && (
        <section className="max-w-[1440px] mx-auto px-3 sm:px-4 lg:px-6 pt-4">
          <div className="bg-white border border-red-200 rounded-xl p-5 flex items-center justify-between gap-4">
            <p className="text-sm text-red-700">{catalogError}</p>
            <button
              type="button"
              onClick={() => void refreshCatalog()}
              className="px-4 py-2 rounded-lg btn-bm-gold text-xs font-extrabold btn-press cursor-pointer"
            >
              {t.common.retry}
            </button>
          </div>
        </section>
      )}

      <div className="max-w-[1440px] mx-auto px-3 sm:px-4 lg:px-6 pt-4">
        <FlashSaleBanner />
      </div>

      {visibleSections.map((section) => renderSection(section))}

      <div className="max-w-[1440px] mx-auto px-3 sm:px-4 lg:px-6 pt-8">
        <RecentlyViewedSection />
      </div>

      {showBackToTop && (
        <div className="max-w-[1440px] mx-auto px-3 sm:px-4 lg:px-6 pt-8 flex justify-end">
          <button
            type="button"
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg bg-white border border-[#CBD5E1] hover:border-[#0B5FD7] hover:bg-[#EFF6FF] text-xs font-bold text-[#07162E] shadow-sm transition-colors cursor-pointer"
          >
            <ArrowUp className="w-3.5 h-3.5" />
            <span>{lang === 'bn' ? 'উপরে যান' : 'Back to top'}</span>
          </button>
        </div>
      )}
    </main>
  );
};
