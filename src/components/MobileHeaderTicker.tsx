import React, { useEffect, useMemo, useState } from 'react';
import { ChevronRight, ShieldCheck, Sparkles, Tag, Truck } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { useLanguage } from '../context/LanguageContext';
import { calculateDiscountPercent, formatBDT } from '../utils/commerce';

interface TickerSlide {
  id: string;
  label: string;
  accent?: string;
  to: string;
  tone: 'deal' | 'offer' | 'price' | 'trust' | 'delivery';
}

/**
 * Ultra-refined frosted highlight ticker pill for the center gap of the minimal mobile header.
 * Cycles strictly real store offers, genuine discounts, price highlights, and delivery trust cues.
 */
export const MobileHeaderTicker: React.FC = () => {
  const { products, coupons, settings, navigate } = useStore();
  const { lang } = useLanguage();
  const [idx, setIdx] = useState(0);

  const slides = useMemo<TickerSlide[]>(() => {
    const list: TickerSlide[] = [];

    // 1. Real maximum genuine discount across catalog products
    let maxDiscount = 0;
    let lowestPrice = Infinity;
    let under499Count = 0;
    let newCount = 0;

    for (const p of products) {
      if (p.stock > 0 && p.sellingPrice > 0 && p.sellingPrice < lowestPrice) {
        lowestPrice = p.sellingPrice;
      }
      if (p.stock > 0 && p.sellingPrice <= 499) {
        under499Count += 1;
      }
      if (p.tags?.includes('new')) {
        newCount += 1;
      }
      const d = calculateDiscountPercent(p.sellingPrice, p.originalPrice);
      if (d > maxDiscount) maxDiscount = d;
    }

    if (maxDiscount >= 5) {
      list.push({
        id: 'max-discount',
        tone: 'deal',
        label: lang === 'bn' ? 'অফার ও ডিলস' : 'Special Deals',
        accent: lang === 'bn' ? `${maxDiscount}% ছাড়` : `-${maxDiscount}%`,
        to: '/deals',
      });
    }

    // 2. Real active coupon code (only when enabled on storefront)
    if (settings.showCouponsOnHomepage === true) {
      const activeCoupon = coupons.find((c) => c.isActive && c.code);
      if (activeCoupon) {
        list.push({
          id: `coupon-${activeCoupon.code}`,
          tone: 'offer',
          label: lang === 'bn' ? `কোড ${activeCoupon.code}` : `Use ${activeCoupon.code}`,
          accent: activeCoupon.badgeText || (lang === 'bn' ? 'অফার' : 'OFF'),
          to: '/deals',
        });
      }
    }

    // 3. Real price-tier / lowest real product price highlight
    if (under499Count > 0) {
      list.push({
        id: 'under-499',
        tone: 'price',
        label: lang === 'bn' ? 'সেরা বাজেট পিকস' : 'Budget Picks',
        accent: lang === 'bn' ? '≤ ৳৪৯৯' : '≤ ৳499',
        to: '/collections/under-499',
      });
    } else if (Number.isFinite(lowestPrice)) {
      list.push({
        id: 'starting-price',
        tone: 'price',
        label: lang === 'bn' ? 'পণ্য শুরু মাত্র' : 'Starting from',
        accent: formatBDT(lowestPrice),
        to: '/search',
      });
    }

    // 4. Free delivery threshold (only when genuinely enabled)
    if (settings.freeDeliveryEnabled === true && settings.freeDeliveryThreshold > 0) {
      list.push({
        id: 'free-delivery',
        tone: 'delivery',
        label:
          lang === 'bn'
            ? `${formatBDT(settings.freeDeliveryThreshold)}+ ফ্রি ডেলিভারি`
            : `Free ship ${formatBDT(settings.freeDeliveryThreshold)}+`,
        to: '/shipping-policy',
      });
    }

    // 5. New arrivals highlight
    if (newCount > 0) {
      list.push({
        id: 'new-arrivals',
        tone: 'offer',
        label: lang === 'bn' ? 'নতুন কালেকশন এসেছে' : 'New Arrivals Live',
        to: '/search?tag=new',
      });
    }

    // 6. Evergreen luxury trust badge
    list.push({
      id: 'cod-trust',
      tone: 'trust',
      label: lang === 'bn' ? 'ক্যাশ অন ডেলিভারি' : 'Cash on Delivery',
      accent: lang === 'bn' ? 'সারা দেশ' : 'BD Wide',
      to: '/shipping-policy',
    });

    return list;
  }, [products, coupons, settings, lang]);

  useEffect(() => {
    if (slides.length <= 1) return;
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    const timer = window.setInterval(() => {
      if (document.hidden) return;
      setIdx((prev) => (prev + 1) % slides.length);
    }, 3600);
    return () => window.clearInterval(timer);
  }, [slides.length]);

  const active = slides[idx % slides.length];
  if (!active) return null;

  const renderIcon = (tone: TickerSlide['tone']) => {
    switch (tone) {
      case 'deal':
        return (
          <span className="relative flex h-2 w-2 shrink-0" aria-hidden="true">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#E11D48] opacity-65" />
            <span className="relative inline-flex rounded-full h-2 w-2 bg-[#E11D48]" />
          </span>
        );
      case 'offer':
        return <Sparkles className="w-3.5 h-3.5 text-[#D97706] dark:text-[#FFD24C] shrink-0" />;
      case 'price':
        return <Tag className="w-3.5 h-3.5 text-[#0B5FD7] dark:text-[#60A5FA] shrink-0" />;
      case 'delivery':
        return <Truck className="w-3.5 h-3.5 text-[#0B5FD7] dark:text-[#60A5FA] shrink-0" />;
      case 'trust':
      default:
        return <ShieldCheck className="w-3.5 h-3.5 text-[#059669] dark:text-[#34D399] shrink-0" />;
    }
  };

  const accentBadgeClass =
    active.tone === 'deal'
      ? 'bg-[#E11D48]/10 text-[#C81E3A] dark:bg-[#FB7185]/18 dark:text-[#FDA4AF]'
      : active.tone === 'trust'
      ? 'bg-[#059669]/10 text-[#047857] dark:bg-[#34D399]/18 dark:text-[#6EE7B7]'
      : active.tone === 'price'
      ? 'bg-[#0B5FD7]/10 text-[#0B5FD7] dark:bg-[#60A5FA]/18 dark:text-[#93C5FD]'
      : 'bg-[#F59E0B]/14 text-[#B45309] dark:bg-[#FFD24C]/18 dark:text-[#FDE68A]';

  return (
    <button
      type="button"
      onClick={() => navigate(active.to)}
      aria-label={active.accent ? `${active.label} ${active.accent}` : active.label}
      className="relative overflow-hidden luxury-pill-sheen flex-1 min-w-0 max-w-[260px] h-[34px] px-3 rounded-full flex items-center justify-between gap-1.5 bg-[#F4F7FC]/95 dark:bg-white/[0.07] hover:bg-[#EAF1FB] dark:hover:bg-white/[0.11] border border-[#DCE5F2] dark:border-white/[0.14] shadow-[inset_0_1px_0_rgba(255,255,255,0.8),0_2px_8px_rgba(7,22,46,0.04)] dark:shadow-none transition-colors btn-press cursor-pointer"
    >
      <div
        key={active.id}
        className="flex-1 min-w-0 flex items-center gap-1.5 animate-luxury-ticker"
      >
        {renderIcon(active.tone)}
        <span className="text-[11.5px] font-bold text-[#0B192C] dark:text-[#F1F5F9] truncate tracking-[-0.01em]">
          {active.label}
        </span>
        {active.accent && (
          <span
            className={`shrink-0 text-[10px] font-extrabold px-1.5 py-[2px] rounded-full tabular-nums leading-none ${accentBadgeClass}`}
          >
            {active.accent}
          </span>
        )}
      </div>
      <ChevronRight className="w-3.5 h-3.5 text-[#64748B] dark:text-[#94A3B8] shrink-0" />
    </button>
  );
};
