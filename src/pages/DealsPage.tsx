import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Clock, Copy, Flame, Tag } from 'lucide-react';
import { useSeoMetadata, useStore } from '../context/StoreContext';
import { useLanguage } from '../context/LanguageContext';
import { ProductCard } from '../components/ProductCard';
import { PaginationBar } from '../components/PaginationBar';
import { useMerchandisingState } from '../utils/merchandisingStore';
import {
  computeGenuineDiscount,
  isCampaignPubliclyActive,
  resolveCampaignProducts,
  sanitizePublicDealCampaign,
} from '../utils/merchandising';
import { getRemainingCountdown } from '../utils/seasonalScheduling';
import { buildDealSeo, buildDealsIndexSeo } from '../utils/seo';

interface DealsPageProps {
  mode: 'index' | 'detail';
  slug?: string;
}

const CountdownTimer: React.FC<{ endAt: string; lang: 'en' | 'bn' }> = ({ endAt, lang }) => {
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const remaining = getRemainingCountdown(endAt, nowMs);
  if (!remaining || !remaining.active) return null;

  const pad = (n: number) => String(n).padStart(2, '0');
  return (
    <div
      className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#CC0C39] text-white text-xs font-bold tabular-nums shadow-sm"
      aria-live="off"
    >
      <Clock className="w-3.5 h-3.5 shrink-0" />
      <span>{lang === 'bn' ? 'শেষ হতে বাকি:' : 'Ends in:'}</span>
      <span>
        {remaining.days > 0 ? `${remaining.days}d ` : ''}
        {pad(remaining.hours)}:{pad(remaining.minutes)}:{pad(remaining.seconds)}
      </span>
    </div>
  );
};

export const DealsPage: React.FC<DealsPageProps> = ({ mode, slug }) => {
  const { products, coupons, navigate, setAppliedCouponCode, showToast } = useStore();
  const { lang } = useLanguage();
  const merchandising = useMerchandisingState();
  const now = Date.now();

  const activeCampaigns = useMemo(() => {
    return merchandising.campaigns
      .filter((cmp) => isCampaignPubliclyActive(cmp, now))
      .map((cmp) => {
        const pub = sanitizePublicDealCampaign(cmp, now);
        if (!pub) return null;
        const resolved = resolveCampaignProducts(cmp, merchandising.collections, products, { now });
        return { raw: cmp, campaign: pub, products: resolved };
      })
      .filter((entry): entry is NonNullable<typeof entry> => Boolean(entry && entry.products.length > 0))
      .sort((a, b) => {
        if (a.campaign.displayOrder !== b.campaign.displayOrder) {
          return a.campaign.displayOrder - b.campaign.displayOrder;
        }
        return b.campaign.priority - a.campaign.priority;
      });
  }, [merchandising.campaigns, merchandising.collections, products, now]);

  const dealsGridRef = useRef<HTMLElement | null>(null);
  const [dealsPageSize, setDealsPageSize] = useState(12);
  const [dealsPage, setDealsPage] = useState(1);
  const [dealsLoadedUntil, setDealsLoadedUntil] = useState(1);

  // Honest fallback on /deals index: show ALL genuinely discounted live products (originalPrice > sellingPrice).
  const genuinelyDiscountedProducts = useMemo(() => {
    return products
      .filter((p) => computeGenuineDiscount(p).hasDiscount)
      .sort(
        (a, b) =>
          computeGenuineDiscount(b).discountPercent - computeGenuineDiscount(a).discountPercent
      );
  }, [products]);

  const dealsShowAll = dealsPageSize <= 0;
  const dealsTotalPages = dealsShowAll
    ? 1
    : Math.max(1, Math.ceil(genuinelyDiscountedProducts.length / dealsPageSize));
  const safeDealsPage = Math.min(dealsPage, dealsTotalPages);
  const safeDealsEnd = Math.min(Math.max(dealsLoadedUntil, safeDealsPage), dealsTotalPages);
  const visibleDiscountedProducts = dealsShowAll
    ? genuinelyDiscountedProducts
    : genuinelyDiscountedProducts.slice((safeDealsPage - 1) * dealsPageSize, safeDealsEnd * dealsPageSize);

  const activeDetail = useMemo(() => {
    if (mode !== 'detail' || !slug) return null;
    // Hard privacy lock: test/internal/admin-only/draft/expired campaigns never render publicly.
    const raw = merchandising.campaigns.find(
      (cmp) => cmp.slug === slug && isCampaignPubliclyActive(cmp, now)
    );
    if (!raw) return null;
    const pub = sanitizePublicDealCampaign(raw, now);
    if (!pub) return null;
    let items = resolveCampaignProducts(raw, merchandising.collections, products, { now });
    if (items.length === 0 && pub.type === 'exclusive') {
      items = genuinelyDiscountedProducts.filter((p) => p.tags.includes('deal'));
    }
    return { raw, campaign: pub, products: items };
  }, [
    mode,
    slug,
    merchandising.campaigns,
    merchandising.collections,
    products,
    genuinelyDiscountedProducts,
    now,
  ]);

  const seoMeta = useMemo(() => {
    if (mode === 'detail') {
      return buildDealSeo(
        activeDetail?.campaign || null,
        slug || '',
        activeDetail?.products || [],
        { now }
      );
    }
    return buildDealsIndexSeo(activeCampaigns.map((e) => e.campaign));
  }, [mode, activeDetail, slug, activeCampaigns, now]);

  useSeoMetadata(seoMeta);

  const handleApplyCoupon = (code: string) => {
    setAppliedCouponCode(code);
    if (navigator.clipboard) {
      navigator.clipboard.writeText(code).catch(() => undefined);
    }
    showToast(
      lang === 'bn'
        ? `কুপন ${code} কপি ও যুক্ত হয়েছে।`
        : `Coupon ${code} copied and ready for checkout.`,
      'success'
    );
  };

  if (mode === 'index') {
    return (
      <main className="max-w-[1440px] mx-auto px-3 sm:px-4 lg:px-6 py-8 space-y-8">
        <nav aria-label="Breadcrumb" className="text-xs text-[#565959] flex items-center gap-1.5">
          <button type="button" onClick={() => navigate('/')} className="hover:text-[#007185] hover:underline cursor-pointer">
            {lang === 'bn' ? 'হোম' : 'Home'}
          </button>
          <span aria-hidden="true">/</span>
          <span className="text-[#0F1111] font-semibold">
            {lang === 'bn' ? 'অফার ও ডিলস' : 'Deals & Offers'}
          </span>
        </nav>

        <header className="bg-[#131921] text-white rounded-2xl p-6 sm:p-10 shadow-md flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="space-y-2 max-w-2xl">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#CC0C39] text-white text-[11px] font-extrabold uppercase tracking-wide">
              <Flame className="w-3.5 h-3.5" />
              <span>{lang === 'bn' ? 'সত্যিকারের ছাড় ও অফার' : 'Transparent Offers'}</span>
            </span>
            <h1 className="font-display text-2xl sm:text-4xl font-extrabold tracking-tight">
              {lang === 'bn' ? 'ডিলস ও প্রোমোশনাল ক্যাম্পেইন' : 'Deals & Promotional Campaigns'}
            </h1>
            <p className="text-sm text-[#CBD5E1]">
              {lang === 'bn'
                ? 'আসল মূল্যের পাশাপাশি বিক্রয় মূল্য দেখানো হয়েছে। সারা বাংলাদেশে ক্যাশ অন ডেলিভারি (ডেলিভারি চার্জ চেকআউটে আলাদা দেখানো হয়)।'
                : 'Genuine discounts calculated strictly from original and selling prices. Pay on delivery across Bangladesh — delivery charge shown separately at checkout.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => navigate('/collections')}
            className="self-start md:self-auto h-10 px-5 rounded-lg bg-[#FFD814] hover:bg-[#F7CA00] text-[#0F1111] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <span>{lang === 'bn' ? 'সব কালেকশন দেখুন' : 'Browse Collections'}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </header>

        {/* Active Public Campaigns */}
        {activeCampaigns.length > 0 && (
          <section className="space-y-4">
            <h2 className="font-display text-xl font-extrabold text-[#0F1111]">
              {lang === 'bn' ? 'চলমান ক্যাম্পেইন' : 'Active Campaigns'}
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {activeCampaigns.map(({ campaign, products: cmpItems }) => {
                const name = lang === 'bn' && campaign.nameBn ? campaign.nameBn : campaign.name;
                const desc =
                  lang === 'bn' && campaign.descriptionBn
                    ? campaign.descriptionBn
                    : campaign.description;
                return (
                  <div
                    key={campaign.id}
                    className="bg-white rounded-2xl border border-[#D5D9D9] hover:border-[#F3A847] p-5 sm:p-6 shadow-sm flex flex-col justify-between gap-4 transition-colors"
                  >
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded bg-[#FEF2F2] text-[#CC0C39] text-[11px] font-bold uppercase">
                          {campaign.type.replace('_', ' ')}
                        </span>
                        {campaign.showCountdown && campaign.endAt && (
                          <CountdownTimer endAt={campaign.endAt} lang={lang} />
                        )}
                      </div>
                      <h3 className="font-display text-xl font-extrabold text-[#0F1111]">{name}</h3>
                      <p className="text-sm text-[#565959]">{desc}</p>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#E5E7EB]">
                      <span className="text-xs font-bold text-[#007185] tabular-nums">
                        {lang === 'bn' ? `${cmpItems.length}টি পণ্য` : `${cmpItems.length} products`}
                      </span>
                      <button
                        type="button"
                        onClick={() => navigate(`/deals/${campaign.slug}`)}
                        className="h-9 px-4 rounded-lg bg-[#FFD814] hover:bg-[#F7CA00] text-[#0F1111] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <span>{lang === 'bn' ? 'অফার দেখুন' : 'Shop Campaign'}</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Currently Discounted Live Products */}
        <section ref={dealsGridRef} className="space-y-4 scroll-mt-24">
          <div>
            <h2 className="font-display text-xl font-extrabold text-[#0F1111]">
              {lang === 'bn' ? 'বর্তমানে ছাড়প্রাপ্ত পণ্যসমূহ' : 'Discounted Products'}
            </h2>
            <p className="text-xs text-[#565959] mt-0.5">
              {lang === 'bn'
                ? 'শুধুমাত্র প্রকৃত মূল্যের চেয়ে কম দামে তালিকাভুক্ত পণ্যগুলো এখানে দেখানো হয়েছে।'
                : 'Only products with a genuine original price higher than the active selling price appear here.'}
            </p>
          </div>
          {genuinelyDiscountedProducts.length === 0 ? (
            <div className="bg-white rounded-2xl border border-[#D5D9D9] p-8 text-center text-sm text-[#565959]">
              {lang === 'bn'
                ? 'এই মুহূর্তে কোনো ছাড়প্রাপ্ত পণ্য তালিকাভুক্ত নেই।'
                : 'No discounted products are currently active. Check back soon or browse our collections.'}
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                {visibleDiscountedProducts.map((product) => (
                  <ProductCard key={product.id} product={product} />
                ))}
              </div>
              <PaginationBar
                currentPage={safeDealsPage}
                totalItems={genuinelyDiscountedProducts.length}
                pageSize={dealsPageSize}
                loadedCount={
                  dealsShowAll
                    ? genuinelyDiscountedProducts.length
                    : Math.min(genuinelyDiscountedProducts.length, safeDealsEnd * dealsPageSize)
                }
                onPageChange={(next) => {
                  const clamped = Math.min(Math.max(1, next), dealsTotalPages);
                  setDealsPage(clamped);
                  setDealsLoadedUntil(clamped);
                  dealsGridRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }}
                onPageSizeChange={(nextSize) => {
                  setDealsPageSize(nextSize);
                  setDealsPage(1);
                  setDealsLoadedUntil(1);
                }}
                onLoadMore={() =>
                  setDealsLoadedUntil((prev) =>
                    Math.min(dealsTotalPages, Math.max(prev, safeDealsPage) + 1)
                  )
                }
                pageSizeOptions={[12, 24, 48]}
                lang={lang}
              />
            </>
          )}
        </section>
      </main>
    );
  }

  // Detail View — strictly blocks test/internal/draft/expired/admin-only campaigns
  if (!activeDetail) {
    return (
      <main className="max-w-3xl mx-auto px-4 py-14 text-center">
        <div className="bg-white rounded-2xl border border-[#D5D9D9] p-8 sm:p-10 shadow-sm space-y-3">
          <h1 className="font-display text-2xl font-extrabold text-[#0F1111]">
            {lang === 'bn' ? 'অফারটি পাওয়া যায়নি' : 'Offer Not Found'}
          </h1>
          <p className="text-sm text-[#565959]">
            {lang === 'bn'
              ? 'এই অফারটির মেয়াদ শেষ হয়েছে বা এটি সর্বসাধারণের জন্য উন্মুক্ত নয়।'
              : 'This offer may have expired, been paused, or is not publicly available.'}
          </p>
          <div className="flex flex-wrap justify-center gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => navigate('/deals')}
              className="h-10 px-5 rounded-lg bg-[#FFD814] hover:bg-[#F7CA00] text-[#0F1111] text-xs font-extrabold cursor-pointer"
            >
              {lang === 'bn' ? 'চলমান অফার দেখুন' : 'Browse Active Deals'}
            </button>
            <button
              type="button"
              onClick={() => navigate('/')}
              className="h-10 px-5 rounded-lg border border-[#D5D9D9] hover:border-[#131921] text-[#0F1111] text-xs font-bold cursor-pointer"
            >
              {lang === 'bn' ? 'হোমপেজে ফিরুন' : 'Return Home'}
            </button>
          </div>
        </div>
      </main>
    );
  }

  const { campaign, products: cmpProducts } = activeDetail;
  const title = lang === 'bn' && campaign.nameBn ? campaign.nameBn : campaign.name;
  const desc =
    lang === 'bn' && campaign.descriptionBn ? campaign.descriptionBn : campaign.description;
  const linkedCoupon = campaign.couponCode
    ? coupons.find((c) => c.isActive && c.code.toUpperCase() === campaign.couponCode?.toUpperCase())
    : undefined;

  return (
    <main className="max-w-[1440px] mx-auto px-3 sm:px-4 lg:px-6 py-6 sm:py-8 space-y-6">
      <nav aria-label="Breadcrumb" className="text-xs text-[#565959] flex flex-wrap items-center gap-1.5">
        <button type="button" onClick={() => navigate('/')} className="hover:text-[#007185] hover:underline cursor-pointer">
          {lang === 'bn' ? 'হোম' : 'Home'}
        </button>
        <span aria-hidden="true">/</span>
        <button type="button" onClick={() => navigate('/deals')} className="hover:text-[#007185] hover:underline cursor-pointer">
          {lang === 'bn' ? 'অফার ও ডিলস' : 'Deals'}
        </button>
        <span aria-hidden="true">/</span>
        <span className="text-[#0F1111] font-semibold">{title}</span>
      </nav>

      <section className="relative rounded-2xl overflow-hidden bg-[#131921] text-white p-6 sm:p-10 shadow-md">
        {campaign.desktopBannerUrl && (
          <img
            src={campaign.desktopBannerUrl}
            alt={campaign.bannerAlt || title}
            width={1440}
            height={360}
            loading="eager"
            className="absolute inset-0 w-full h-full object-cover opacity-30"
          />
        )}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-[#131921]/95 via-[#131921]/82 to-[#131921]/50"
        />
        <div className="relative z-10 max-w-2xl space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#FF9900] text-[#131921] text-[11px] font-extrabold uppercase tracking-wide">
              <Flame className="w-3.5 h-3.5" />
              <span>{campaign.type.replace('_', ' ')}</span>
            </span>
            {campaign.showCountdown && campaign.endAt && (
              <CountdownTimer endAt={campaign.endAt} lang={lang} />
            )}
          </div>
          <h1 className="font-display text-2xl sm:text-4xl font-extrabold tracking-tight">{title}</h1>
          <p className="text-sm sm:text-base text-[#E2E8F0]">{desc}</p>
          <p className="text-xs text-[#FDE68A] font-semibold">
            {lang === 'bn'
              ? 'ক্যাশ অন ডেলিভারি — এখন পেমেন্ট ৳০। ডেলিভারি চার্জ চেকআউটে আলাদা দেখানো হয়।'
              : 'Cash on Delivery — Pay now ৳0. Delivery charge is calculated separately at checkout.'}
          </p>
          {linkedCoupon && (
            <button
              type="button"
              onClick={() => handleApplyCoupon(linkedCoupon.code)}
              className="mt-2 inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#FFFBEB] hover:bg-[#FEF3C7] text-[#92400E] border border-dashed border-[#FA8900] text-xs font-extrabold cursor-pointer"
            >
              <Tag className="w-3.5 h-3.5" />
              <span>{linkedCoupon.code}</span>
              <span className="font-normal">({linkedCoupon.badgeText})</span>
              <Copy className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </section>

      {cmpProducts.length === 0 ? (
        <section className="bg-white rounded-2xl border border-[#D5D9D9] p-8 text-center">
          <p className="text-sm font-semibold text-[#0F1111]">
            {lang === 'bn'
              ? 'এই ক্যাম্পেইনে বর্তমানে কোনো পণ্য নেই।'
              : 'No active products are currently assigned to this campaign.'}
          </p>
          <button
            type="button"
            onClick={() => navigate('/deals')}
            className="mt-3 h-9 px-4 rounded-lg bg-[#FFD814] hover:bg-[#F7CA00] text-[#0F1111] text-xs font-bold cursor-pointer"
          >
            {lang === 'bn' ? 'অন্যান্য অফার দেখুন' : 'View Other Deals'}
          </button>
        </section>
      ) : (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          {cmpProducts.map((product) => (
            <ProductCard
              key={product.id}
              product={product}
              campaignBadge={campaign.type === 'exclusive' ? 'Exclusive' : undefined}
            />
          ))}
        </div>
      )}
    </main>
  );
};
