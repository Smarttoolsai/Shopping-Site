import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Banknote,
  ChevronLeft,
  ChevronRight,
  Copy,
  Flame,
  Headphones,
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
import { ProductCard } from '../components/ProductCard';
import { RevealSection } from '../components/RevealSection';
import { SocialIcon } from '../components/SocialIcons';
import { buildWhatsAppUrl, SITE_CONFIG } from '../config/siteConfig';
import { useAppearanceOverrides } from '../utils/appearance';
import { formatBDT } from '../utils/commerce';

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

  const defaultHeroSlides = [
    {
      id: 'fashion',
      eyebrow: t.home.heroSlide1Badge,
      headline: t.home.heroSlide1Title,
      subtitle: t.home.heroSlide1Desc,
      ctaLabel: t.home.heroSlide1Cta,
      ctaTo: '/category/fashion',
      secondaryLabel: t.nav.todaysDeals,
      secondaryTo: '/search?tag=deal',
      image: '/src/assets/images/prod_fashion_mens_1797880337027.jpg',
      imageAlt:
        lang === 'bn'
          ? 'অফ-হোয়াইট কটন ট্রাউজারের সাথে রয়্যাল নেভি লিনেন শার্ট'
          : 'Tailored royal navy linen shirt paired with crisp off-white cotton trousers',
    },
    {
      id: 'electronics',
      eyebrow: t.home.heroSlide2Badge,
      headline: t.home.heroSlide2Title,
      subtitle: t.home.heroSlide2Desc,
      ctaLabel: t.home.heroSlide2Cta,
      ctaTo: '/category/electronics',
      secondaryLabel: t.nav.todaysDeals,
      secondaryTo: '/search?tag=deal',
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
  ];

  const heroSlides =
    appearanceOverrides.heroSlides && appearanceOverrides.heroSlides.length > 0
      ? appearanceOverrides.heroSlides.map((s, idx) => ({
          id: s.id || `custom-${idx}`,
          eyebrow: s.eyebrow || t.home.heroSlide1Badge,
          headline: s.headline,
          subtitle: s.subtitle,
          ctaLabel: s.ctaLabel || t.home.heroSlide1Cta,
          ctaTo: s.ctaTo || '/search',
          secondaryLabel: s.secondaryLabel || t.nav.todaysDeals,
          secondaryTo: s.secondaryTo || '/search?tag=deal',
          image: s.imageUrl || defaultHeroSlides[idx % defaultHeroSlides.length].image,
          imageAlt: s.headline,
        }))
      : defaultHeroSlides;

  const categoryTiles = [
    {
      slug: 'mens-fashion',
      title: t.home.deptMens,
      subtitle: t.home.deptMensSub,
      image: '/src/assets/images/prod_fashion_mens_1797880337027.jpg',
    },
    {
      slug: 'womens-fashion',
      title: t.home.deptWomens,
      subtitle: t.home.deptWomensSub,
      image: '/src/assets/images/prod_fashion_womens_1797880335944.jpg',
    },
    {
      slug: 'electronics',
      title: t.home.deptElectronics,
      subtitle: t.home.deptElectronicsSub,
      image: '/src/assets/images/prod_electronics_audio_1797880339626.jpg',
    },
    {
      slug: 'watches-accessories',
      title: t.home.deptWatches,
      subtitle: t.home.deptWatchesSub,
      image: '/src/assets/images/prod_watch_leather_1797880339644.jpg',
    },
    {
      slug: 'kitchen-dining',
      title: t.home.deptHome,
      subtitle: t.home.deptHomeSub,
      image: '/src/assets/images/prod_home_kitchen_1797880340244.jpg',
    },
    {
      slug: 'lifestyle-products',
      title: t.home.deptEbooks,
      subtitle: t.home.deptEbooksSub,
      image: '/src/assets/images/hero_marketplace_banner_1797880336526.jpg',
      imgClass: 'object-right',
    },
  ];

  const [heroIdx, setHeroIdx] = useState(0);
  const touchStartXRef = useRef<number | null>(null);

  const homepageSeo = buildHomepageSeo();
  useSeoMetadata(homepageSeo);

  const slideCount = heroSlides.length;

  useEffect(() => {
    if (heroIdx >= slideCount) {
      setHeroIdx(0);
    }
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

  const activeSlide = heroSlides[heroIdx] || heroSlides[0];
  const hasDemoItems = products.some((p) => p.isSampleData);

  // Deduplicate products across homepage rows so visitors see fresh items in each section
  const shownIds = new Set<string>();
  const pickUnique = (tag: string, limit = 4) => {
    const tagged = products.filter((p) => p.tags.includes(tag as never));
    const uniqueFirst = tagged.filter((p) => !shownIds.has(p.id));
    const selected = (uniqueFirst.length >= Math.min(limit, tagged.length) ? uniqueFirst : [...uniqueFirst, ...tagged.filter((p) => shownIds.has(p.id))]).slice(0, limit);
    selected.forEach((p) => shownIds.add(p.id));
    return selected;
  };

  const dealsProducts = pickUnique('deal', 4);
  const featuredProducts = pickUnique('featured', 4);
  const bestSellers = pickUnique('bestseller', 4);
  const newArrivals = pickUnique('new', 4);

  const recentlyViewedProducts = recentlyViewedIds
    .map((id) => products.find((p) => p.id === id && !p.isArchived))
    .filter((p): p is NonNullable<typeof p> => Boolean(p))
    .slice(0, 4);

  const handleCopyCoupon = (code: string) => {
    setAppliedCouponCode(code);
    if (navigator.clipboard) {
      navigator.clipboard.writeText(code).catch(() => undefined);
    }
    showToast(t.common.couponCopied.replace('{code}', code), 'success');
  };

  return (
    <main className="pb-12">
      {/* Amazon-Inspired Hero Carousel Banner */}
      <section className="bg-[#131921]">
        <div className="max-w-[1440px] mx-auto px-3 sm:px-4 lg:px-6 pt-3 sm:pt-4 pb-5">
          <div
            onTouchStart={handleHeroTouchStart}
            onTouchEnd={handleHeroTouchEnd}
            className="relative rounded-2xl overflow-hidden bg-[#232F3E] min-h-[340px] sm:min-h-[390px] lg:min-h-[440px] flex items-center shadow-xl touch-pan-y"
          >
            {heroSlides.map((slide, idx) => {
              const isActive = idx === heroIdx;
              return (
                <img
                  key={slide.id}
                  src={slide.image}
                  alt={slide.imageAlt}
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
              className="absolute inset-0 bg-gradient-to-r from-[#131921]/95 via-[#131921]/82 to-[#131921]/45 lg:from-[#131921]/92 lg:via-[#131921]/70 lg:to-[#131921]/18"
              aria-hidden="true"
            />

            <div
              key={`copy-${activeSlide.id}`}
              className="relative z-10 max-w-xl px-6 sm:px-10 lg:px-14 py-9 sm:py-12 text-white animate-fade-up"
            >
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#FF9900] text-[#131921] text-[10px] sm:text-[11px] font-extrabold uppercase tracking-wide whitespace-nowrap mb-3.5 shadow-sm max-w-full">
                <Flame className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
                <span className="truncate">{activeSlide.eyebrow}</span>
              </span>
              <h1 className="font-display text-[1.85rem] sm:text-[2.5rem] lg:text-[3.1rem] font-extrabold leading-[1.1] tracking-tight text-balance mb-3.5">
                {activeSlide.headline}
              </h1>
              <p className="text-sm sm:text-base text-[#E2E8F0] leading-relaxed max-w-md mb-6">
                {activeSlide.subtitle}
              </p>
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => navigate(activeSlide.ctaTo)}
                  className="h-11 px-6 rounded-lg bg-[#FFD814] hover:bg-[#F7CA00] text-[#0F1111] text-sm font-extrabold inline-flex items-center gap-2 shadow-md transition-all whitespace-nowrap btn-press"
                >
                  <span>{activeSlide.ctaLabel}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => navigate(activeSlide.secondaryTo)}
                  className="h-11 px-5 rounded-lg bg-white/15 hover:bg-white/25 text-white border border-white/30 text-sm font-semibold transition-all whitespace-nowrap btn-press"
                >
                  {activeSlide.secondaryLabel}
                </button>
              </div>
            </div>

            {/* Carousel Controls */}
            <button
              type="button"
              aria-label={lang === 'bn' ? 'আগের স্লাইড' : 'Previous slide'}
              onClick={() => setHeroIdx((i) => (i - 1 + heroSlides.length) % heroSlides.length)}
              className="hidden sm:flex absolute left-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-black/35 hover:bg-black/60 text-white items-center justify-center z-10 transition-colors btn-press cursor-pointer"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <button
              type="button"
              aria-label={lang === 'bn' ? 'পরের স্লাইড' : 'Next slide'}
              onClick={() => setHeroIdx((i) => (i + 1) % heroSlides.length)}
              className="hidden sm:flex absolute right-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-black/35 hover:bg-black/60 text-white items-center justify-center z-10 transition-colors btn-press cursor-pointer"
            >
              <ChevronRight className="w-5 h-5" />
            </button>

            <div className="absolute bottom-3.5 left-1/2 -translate-x-1/2 z-10 flex items-center gap-2">
              {heroSlides.map((s, idx) => (
                <button
                  key={s.id}
                  type="button"
                  aria-label={lang === 'bn' ? `স্লাইড ${idx + 1} দেখুন` : `Show slide ${idx + 1}`}
                  onClick={() => setHeroIdx(idx)}
                  className={`h-2 rounded-full transition-all cursor-pointer ${
                    idx === heroIdx ? 'w-7 bg-[#FF9900]' : 'w-2 bg-white/50 hover:bg-white/80'
                  }`}
                />
              ))}
            </div>
          </div>

          {/* Trust & Shopping Benefits Strip */}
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
                    : `Dhaka ${formatBDT(settings.deliveryChargeInsideDhaka)} · Outside ${formatBDT(settings.deliveryChargeOutsideDhaka)}${
                        settings.deliveryRatesConfirmed === false ? ' (pending confirmation)' : ''
                      }`,
              },
              {
                icon: RefreshCcw,
                title: lang === 'bn' ? t.home.trustReturnTitle : `${settings.defaultReturnDays}-Day Easy Return`,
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
                className="bg-[#232F3E] border border-white/10 rounded-xl p-3.5 flex items-start gap-3"
              >
                <div className="w-9 h-9 rounded-lg bg-[#FF9900]/15 text-[#FF9900] flex items-center justify-center shrink-0">
                  <Icon className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-xs sm:text-sm font-bold text-white leading-tight">{title}</h2>
                  <p className="text-[11px] text-[#CBD5E1] mt-0.5 leading-snug">{desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Admin-Controlled Coupon Voucher Strip (Hidden by default until turned ON in Admin Panel) */}
      {settings.showCouponsOnHomepage === true && coupons.length > 0 && (
        <section className="max-w-[1440px] mx-auto px-3 sm:px-4 lg:px-6 pt-6" data-testid="homepage-coupons-section">
          <div className="bg-white rounded-2xl border border-[#D5D9D9] p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 shadow-sm">
            <div className="flex items-center gap-3 shrink-0">
              <div className="w-10 h-10 rounded-xl bg-[#FEF2F2] text-[#CC0C39] flex items-center justify-center shrink-0">
                <Tag className="w-5 h-5" />
              </div>
              <div>
                <h2 className="font-display text-base font-extrabold text-[#0F1111]">
                  {t.home.couponsHeading}
                </h2>
                <p className="text-xs text-[#565959]">
                  {t.home.couponsSubtitle}
                </p>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 flex-1 lg:max-w-2xl">
              {coupons.slice(0, 6).map((coupon) => (
                <button
                  key={coupon.code}
                  type="button"
                  onClick={() => handleCopyCoupon(coupon.code)}
                  className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border border-dashed border-[#FA8900] bg-[#FFFBEB] hover:bg-[#FEF3C7] text-left transition-colors btn-press"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-extrabold text-[#B12704] font-mono tracking-wide">
                      {coupon.code}
                    </p>
                    <p className="text-[11px] text-[#78350F] truncate">{coupon.badgeText}</p>
                  </div>
                  <Copy className="w-3.5 h-3.5 text-[#B45309] shrink-0" />
                </button>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Catalog Load Error State */}
      {catalogError && (
        <section className="max-w-[1440px] mx-auto px-3 sm:px-4 lg:px-6 pt-6">
          <div className="bg-white border border-red-200 rounded-xl p-5 flex items-center justify-between gap-4">
            <p className="text-sm text-red-700">{catalogError}</p>
            <button
              type="button"
              onClick={() => void refreshCatalog()}
              className="px-4 py-2 rounded-lg bg-[#FFD814] text-[#0F1111] text-xs font-bold btn-press"
            >
              {t.common.retry}
            </button>
          </div>
        </section>
      )}

      {/* Shop by Category */}
      <RevealSection>
        <section className="max-w-[1440px] mx-auto px-3 sm:px-4 lg:px-6 pt-8">
          <div className="bg-white rounded-2xl border border-[#D5D9D9] p-5 sm:p-6 shadow-sm">
            <div className="flex items-end justify-between gap-4 mb-5">
              <div>
                <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[#0F1111] tracking-tight">
                  {t.home.deptHeading}
                </h2>
                <p className="text-xs sm:text-sm text-[#565959] mt-0.5">
                  {t.home.deptSubtitle}
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigate('/categories')}
                className="text-xs sm:text-sm font-bold text-[#007185] hover:text-[#B12704] hover:underline whitespace-nowrap shrink-0"
              >
                {t.home.seeAllDepts}
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 sm:gap-4">
              {categoryTiles.map((cat) => (
                <button
                  key={cat.slug}
                  type="button"
                  onClick={() => navigate(`/category/${cat.slug}`)}
                  className="group bg-[#F9FAFB] hover:bg-white rounded-xl border border-[#E5E7EB] hover:border-[#F3A847] overflow-hidden text-left transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md btn-press"
                >
                  <div className="aspect-[4/3] bg-[#EEF2F6] overflow-hidden">
                    <img
                      src={cat.image}
                      alt={cat.title}
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      className={`w-full h-full object-cover group-hover:scale-105 transition-transform duration-300 ${
                        'imgClass' in cat && cat.imgClass ? cat.imgClass : ''
                      }`}
                    />
                  </div>
                  <div className="p-3">
                    <h3 className="text-sm font-bold text-[#0F1111] group-hover:text-[#007185] transition-colors">
                      {cat.title}
                    </h3>
                    <p className="text-[11px] text-[#565959] mt-0.5 truncate">{cat.subtitle}</p>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </section>
      </RevealSection>

      {/* Shop by Budget Quick Selector */}
      <RevealSection delayMs={25}>
        <section className="max-w-[1440px] mx-auto px-3 sm:px-4 lg:px-6 pt-6">
          <div className="bg-white rounded-2xl border border-[#D5D9D9] p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-3.5 shadow-sm">
            <div className="shrink-0">
              <h2 className="font-display text-base sm:text-lg font-extrabold text-[#0F1111]">
                {lang === 'bn' ? 'বাজেট অনুযায়ী কেনাকাটা' : 'Shop by Budget'}
              </h2>
              <p className="text-xs text-[#565959]">
                {lang === 'bn'
                  ? 'আপনার পছন্দের দামের মধ্যে সেরা পণ্য খুঁজে নিন।'
                  : 'Find curated picks that fit your target price range.'}
              </p>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-2.5 flex-1 md:max-w-2xl">
              {[
                {
                  label: lang === 'bn' ? '৳১,০০০ এর নিচে' : 'Under ৳1,000',
                  sub: lang === 'bn' ? 'ডেইলি এসেনশিয়াল' : 'Everyday value',
                  to: '/search?max=1000',
                },
                {
                  label: lang === 'bn' ? '৳১,০০০ – ৳১,৫০০' : '৳1,000 – ৳1,500',
                  sub: lang === 'bn' ? 'জনপ্রিয় গিফট' : 'Popular gifts',
                  to: '/search?min=1000&max=1500',
                },
                {
                  label: lang === 'bn' ? '৳১,৫০০ – ৳২,৫০০' : '৳1,500 – ৳2,500',
                  sub: lang === 'bn' ? 'ফ্যাশন ও হোম' : 'Apparel & home',
                  to: '/search?min=1500&max=2500',
                },
                {
                  label: lang === 'bn' ? '৳২,৫০০+' : '৳2,500+',
                  sub: lang === 'bn' ? 'প্রিমিয়াম কালেকশন' : 'Premium picks',
                  to: '/search?min=2500',
                },
              ].map((tier) => (
                <button
                  key={tier.to}
                  type="button"
                  onClick={() => navigate(tier.to)}
                  className="px-3 py-2.5 rounded-xl bg-[#F9FAFB] hover:bg-[#FFFBEB] border border-[#E5E7EB] hover:border-[#F3A847] text-left transition-all btn-press cursor-pointer"
                >
                  <span className="block text-xs sm:text-[13px] font-extrabold text-[#0F1111] tabular-nums whitespace-nowrap">
                    {tier.label}
                  </span>
                  <span className="block text-[10.5px] text-[#565959] truncate mt-0.5">
                    {tier.sub}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </section>
      </RevealSection>

      {/* Today's Deals Grid */}
      {dealsProducts.length > 0 && (
        <RevealSection delayMs={40}>
          <section className="max-w-[1440px] mx-auto px-3 sm:px-4 lg:px-6 pt-8">
            <div className="flex items-end justify-between gap-4 mb-4">
              <div className="flex items-center gap-2.5">
                <span className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-[#CC0C39] text-white shrink-0">
                  <Flame className="w-4 h-4" />
                </span>
                <div>
                  <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[#0F1111] tracking-tight">
                    {lang === 'bn' ? 'আজকের সেরা অফার' : "Today's Top Deals"}
                  </h2>
                  <p className="text-xs text-[#565959]">
                    {hasDemoItems
                      ? t.common.manualStockNotice
                      : lang === 'bn'
                      ? 'আসল মূল্যের পাশাপাশি বিক্রয় মূল্য ও সাশ্রয় দেখানো হয়েছে।'
                      : 'Clear savings with original prices displayed alongside selling prices.'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => navigate('/search?tag=deal')}
                className="text-xs sm:text-sm font-bold text-[#007185] hover:text-[#B12704] hover:underline whitespace-nowrap shrink-0"
              >
                {lang === 'bn' ? 'সব অফার দেখুন →' : 'See all deals →'}
              </button>
            </div>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
              {dealsProducts.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
          </section>
        </RevealSection>
      )}

      {/* Featured Products */}
      <section className="max-w-[1440px] mx-auto px-3 sm:px-4 lg:px-6 pt-10">
        <div className="flex items-end justify-between gap-4 mb-4">
          <div>
            <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[#0F1111] tracking-tight">
              {t.home.featuredHeading}
            </h2>
            <p className="text-xs text-[#565959] mt-0.5">
              {t.home.featuredSubtitle}
            </p>
          </div>
          <button
            type="button"
            onClick={() => navigate('/search?tag=featured')}
            className="text-xs sm:text-sm font-bold text-[#007185] hover:text-[#B12704] hover:underline whitespace-nowrap shrink-0"
          >
            {t.home.viewAll}
          </button>
        </div>

        {catalogLoading ? (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4" aria-busy="true" aria-label="Loading products">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="bg-white rounded-xl border border-[#D5D9D9] overflow-hidden">
                <div className="aspect-[4/3] skeleton-shimmer" />
                <div className="p-3 sm:p-4 space-y-2.5">
                  <div className="h-3 w-1/2 rounded skeleton-shimmer" />
                  <div className="h-4 w-5/6 rounded skeleton-shimmer" />
                  <div className="h-5 w-1/3 rounded skeleton-shimmer" />
                  <div className="h-8 sm:h-9 w-full rounded-lg skeleton-shimmer" />
                </div>
              </div>
            ))}
          </div>
        ) : featuredProducts.length === 0 ? (
          <div className="bg-white rounded-2xl border border-[#D5D9D9] p-6 sm:p-8 text-center space-y-3 shadow-sm">
            <h3 className="font-display text-lg font-extrabold text-[#0F1111]">
              {lang === 'bn' ? 'পণ্য তালিকা এই মুহূর্তে লোড হচ্ছে না' : 'Products are temporarily unavailable'}
            </h3>
            <p className="text-xs sm:text-sm text-[#565959] max-w-xl mx-auto leading-relaxed">
              {lang === 'bn'
                ? 'অনুগ্রহ করে কিছুক্ষণ পর আবার চেষ্টা করুন অথবা অর্ডার ও সহায়তার জন্য সরাসরি WhatsApp-এ যোগাযোগ করুন।'
                : 'Please try again in a moment, or reach out on WhatsApp for product info and quick orders.'}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => void refreshCatalog()}
                className="h-9 px-4 rounded-lg bg-[#FFD814] hover:bg-[#F7CA00] text-[#0F1111] text-xs font-bold btn-press"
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
            {featuredProducts.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        )}
      </section>

      {/* Best Sellers */}
      {bestSellers.length > 0 && (
        <RevealSection delayMs={40}>
          <section className="max-w-[1440px] mx-auto px-3 sm:px-4 lg:px-6 pt-10">
            <div className="flex items-end justify-between gap-4 mb-4">
              <div>
                <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[#0F1111] tracking-tight">
                  {lang === 'bn' ? 'সেরা বিক্রিত ও জনপ্রিয় পণ্য' : 'Best Sellers & Popular Picks'}
                </h2>
                <p className="text-xs text-[#565959] mt-0.5">
                  {lang === 'bn'
                    ? 'ক্যাশ অন ডেলিভারিতে দ্রুত অর্ডারের জন্য জনপ্রিয় পণ্যসমূহ।'
                    : 'Everyday favorites ready for quick Cash on Delivery checkout.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigate('/search?tag=bestseller')}
                className="text-xs sm:text-sm font-bold text-[#007185] hover:text-[#B12704] hover:underline whitespace-nowrap shrink-0"
              >
                {lang === 'bn' ? 'সব দেখুন →' : 'Explore all →'}
              </button>
            </div>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
              {bestSellers.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
          </section>
        </RevealSection>
      )}

      {/* New Arrivals */}
      {newArrivals.length > 0 && (
        <RevealSection delayMs={40}>
          <section className="max-w-[1440px] mx-auto px-3 sm:px-4 lg:px-6 pt-10">
            <div className="flex items-end justify-between gap-4 mb-4">
              <div>
                <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[#0F1111] tracking-tight">
                  {t.nav.newArrivals}
                </h2>
                <p className="text-xs text-[#565959] mt-0.5">
                  {lang === 'bn'
                    ? 'ফ্যাশন, হোমওয়ার, স্কিনকেয়ার ও টেকনোলজিতে নতুন সংযোজন।'
                    : 'Fresh additions across apparel, homeware, skincare, and mobile tech.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigate('/search?tag=new')}
                className="text-xs sm:text-sm font-bold text-[#007185] hover:text-[#B12704] hover:underline whitespace-nowrap shrink-0"
              >
                {lang === 'bn' ? 'নতুন দেখুন →' : 'Browse new →'}
              </button>
            </div>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
              {newArrivals.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
          </section>
        </RevealSection>
      )}

      {/* Blog & Updates Preview Section */}
      {settings.showBlogOnHomepage !== false && blogPosts.length > 0 && (
        <section className="max-w-[1440px] mx-auto px-3 sm:px-4 lg:px-6 pt-10">
          <div className="flex items-end justify-between gap-4 mb-4">
            <div className="flex items-center gap-2.5">
              <span className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-[#146EB4] text-white shrink-0">
                <Newspaper className="w-4 h-4" />
              </span>
              <div>
                <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[#0F1111] tracking-tight">
                  {t.home.blogHeading}
                </h2>
                <p className="text-xs text-[#565959]">
                  {t.home.blogSubtitle}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => navigate('/blog')}
              className="text-xs sm:text-sm font-bold text-[#007185] hover:text-[#B12704] hover:underline whitespace-nowrap shrink-0"
            >
              {t.home.viewAllArticles}
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {blogPosts.slice(0, 3).map((post) => (
              <button
                key={post.id}
                type="button"
                onClick={() => navigate(`/blog/${post.slug}`)}
                className="group bg-white rounded-2xl border border-[#D5D9D9] hover:border-[#F3A847] overflow-hidden shadow-sm hover:shadow-md transition-all text-left flex flex-col"
              >
                {post.coverImageUrl && (
                  <div className="aspect-[16/9] bg-[#EEF2F6] overflow-hidden">
                    <img
                      src={post.coverImageUrl}
                      alt={post.title}
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                  </div>
                )}
                <div className="p-4 sm:p-5 flex-1 flex flex-col gap-1.5">
                  <span className="text-[11px] font-bold text-[#007185] uppercase tracking-wide">
                    {post.category}
                  </span>
                  <h3 className="font-display text-base font-extrabold text-[#0F1111] group-hover:text-[#007185] line-clamp-2 transition-colors">
                    {post.title}
                  </h3>
                  <p className="text-xs text-[#565959] line-clamp-2 flex-1">{post.excerpt}</p>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Recently Viewed Products Rail */}
      {recentlyViewedProducts.length > 0 && (
        <RevealSection>
          <section className="max-w-[1440px] mx-auto px-3 sm:px-4 lg:px-6 pt-10">
            <div className="flex items-end justify-between gap-4 mb-4">
              <div>
                <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[#0F1111] tracking-tight">
                  {t.pdp.recentlyViewed}
                </h2>
                <p className="text-xs text-[#565959] mt-0.5">
                  {lang === 'bn'
                    ? 'আপনি সম্প্রতি যে পণ্যগুলো দেখেছেন সেখানে দ্রুত ফিরে যান।'
                    : 'Quickly pick up right where you left off.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigate('/search')}
                className="text-xs sm:text-sm font-bold text-[#007185] hover:text-[#B12704] hover:underline whitespace-nowrap shrink-0"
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
      )}

      {/* Bangladesh Storefront Overview & Semantic Internal Links */}
      <section className="max-w-[1440px] mx-auto px-3 sm:px-4 lg:px-6 pt-10">
        <div className="bg-white rounded-2xl border border-[#D5D9D9] p-5 sm:p-7 space-y-3">
          <h2 className="font-display text-lg sm:text-xl font-extrabold text-[#0F1111] tracking-tight">
            {lang === 'bn'
              ? 'বাংলাদেশে নির্ভরযোগ্য অনলাইন শপিং — বাজারমার্ট বিডি'
              : 'Online Shopping in Bangladesh with Cash on Delivery'}
          </h2>
          <p className="text-sm text-[#374151] leading-relaxed max-w-4xl">
            {lang === 'bn'
              ? 'BazarMart BD-তে দৈনন্দিন প্রয়োজনীয় পণ্য, ইলেকট্রনিক্স, ফ্যাশন, ঘড়ি, বিউটি ও হোম লিভিং পণ্য ক্যাশ অন ডেলিভারিতে অর্ডার করুন। ঢাকা ও সারা বাংলাদেশে ডেলিভারি সুবিধা এবং সরাসরি কাস্টমার সাপোর্ট।'
              : 'BazarMart BD connects shoppers across Bangladesh with electronics, fashion, watches, beauty, and everyday lifestyle essentials. Browse available products with transparent pricing and convenient Cash on Delivery.'}
          </p>
          <nav aria-label="Explore store sections" className="flex flex-wrap gap-x-4 gap-y-2 text-xs sm:text-sm font-semibold pt-1">
            <a
              href="/categories"
              onClick={(e) => {
                e.preventDefault();
                navigate('/categories');
              }}
              className="text-[#007185] hover:text-[#B12704] hover:underline"
            >
              {t.nav.allCategories}
            </a>
            <a
              href="/about"
              onClick={(e) => {
                e.preventDefault();
                navigate('/about');
              }}
              className="text-[#007185] hover:text-[#B12704] hover:underline"
            >
              {lang === 'bn' ? 'আমাদের সম্পর্কে' : 'About BazarMart BD'}
            </a>
            <a
              href="/shipping-policy"
              onClick={(e) => {
                e.preventDefault();
                navigate('/shipping-policy');
              }}
              className="text-[#007185] hover:text-[#B12704] hover:underline"
            >
              {lang === 'bn' ? 'ডেলিভারি তথ্য' : 'Shipping Policy'}
            </a>
            <a
              href="/return-policy"
              onClick={(e) => {
                e.preventDefault();
                navigate('/return-policy');
              }}
              className="text-[#007185] hover:text-[#B12704] hover:underline"
            >
              {lang === 'bn' ? 'রিটার্ন নীতিমালা' : 'Return Policy'}
            </a>
            <a
              href="/faq"
              onClick={(e) => {
                e.preventDefault();
                navigate('/faq');
              }}
              className="text-[#007185] hover:text-[#B12704] hover:underline"
            >
              {lang === 'bn' ? 'সাধারণ প্রশ্ন' : 'FAQ'}
            </a>
            <a
              href="/contact"
              onClick={(e) => {
                e.preventDefault();
                navigate('/contact');
              }}
              className="text-[#007185] hover:text-[#B12704] hover:underline"
            >
              {lang === 'bn' ? 'যোগাযোগ' : 'Contact Us'}
            </a>
          </nav>
        </div>
      </section>

      {/* Direct Customer Service Callout */}
      <RevealSection>
        <section className="max-w-[1440px] mx-auto px-3 sm:px-4 lg:px-6 pt-10">
          <div className="bg-white rounded-2xl border border-[#D5D9D9] p-6 sm:p-8 lg:p-10 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center shadow-sm">
            <div className="lg:col-span-7 space-y-2.5">
              <div className="inline-flex items-center gap-2 text-xs font-bold text-[#007185] uppercase tracking-wide">
                <Headphones className="w-4 h-4" />
                <span>{t.home.supportBadge}</span>
              </div>
              <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[#0F1111] tracking-tight">
                {t.home.supportHeading}
              </h2>
              <p className="text-sm text-[#374151] leading-relaxed max-w-2xl">
                {t.home.supportDesc}
              </p>
            </div>
            <div className="lg:col-span-5 flex flex-wrap lg:justify-end gap-2.5">
              <a
                href={buildWhatsAppUrl()}
                target="_blank"
                rel="noopener noreferrer"
                className="h-11 px-5 rounded-lg bg-[#25D366] hover:bg-[#1EBE5B] text-white text-sm font-bold inline-flex items-center gap-2 shadow-sm transition-all whitespace-nowrap btn-press"
              >
                <SocialIcon id="whatsapp" className="w-4 h-4" />
                <span>{t.home.whatsappSupportBtn}</span>
              </a>
              <a
                href={SITE_CONFIG.contact.phoneHref}
                className="h-11 px-5 rounded-lg bg-[#232F3E] hover:bg-[#131921] text-white text-sm font-bold inline-flex items-center gap-2 shadow-sm transition-all whitespace-nowrap btn-press"
              >
                <Phone className="w-4 h-4" />
                <span>{t.home.callNowBtn}</span>
              </a>
              <button
                type="button"
                onClick={() => navigate('/track-order')}
                className="h-11 px-5 rounded-lg border border-[#D5D9D9] hover:border-[#131921] text-[#0F1111] text-sm font-bold transition-all whitespace-nowrap btn-press"
              >
                {t.nav.trackOrder}
              </button>
            </div>
          </div>
        </section>
      </RevealSection>
    </main>
  );
};
