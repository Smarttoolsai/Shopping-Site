import React from 'react';
import {
  ArrowRight,
  Banknote,
  CheckCircle2,
  Flame,
  Headphones,
  PackageCheck,
  RefreshCcw,
  ShieldCheck,
  Truck,
} from 'lucide-react';

export interface HeroMarqueeCardItem {
  id: string;
  title: string;
  subtitle: string;
  image: string;
  to: string;
  badge?: string;
}

interface HeroShowcaseMarqueeProps {
  eyebrow: string;
  headline: string;
  subtitle: string;
  primaryCtaLabel: string;
  primaryCtaTo: string;
  secondaryCtaLabel: string;
  secondaryCtaTo: string;
  items: HeroMarqueeCardItem[];
  lang: 'en' | 'bn';
  onNavigate: (to: string) => void;
}

/**
 * Flagship Hero inspired by continuous-motion showcase platforms (bolt.new style):
 * - Crisp static headline & CTAs so buttons never move beneath the user's finger
 * - Silky 60fps continuous infinite side-by-side photo card rail with soft edge fades
 * - Sleek monochrome-translucent continuous trust ribbon beneath the hero frame
 */
export const HeroShowcaseMarquee: React.FC<HeroShowcaseMarqueeProps> = ({
  eyebrow,
  headline,
  subtitle,
  primaryCtaLabel,
  primaryCtaTo,
  secondaryCtaLabel,
  secondaryCtaTo,
  items,
  lang,
  onNavigate,
}) => {
  // Duplicate items once for seamless -50% infinite loop
  const trackItems = [...items, ...items];

  const trustItems =
    lang === 'bn'
      ? [
          { Icon: Banknote, label: 'ক্যাশ অন ডেলিভারি' },
          { Icon: Truck, label: 'সারা দেশে ডেলিভারি' },
          { Icon: ShieldCheck, label: 'বাছাইকৃত আসল পণ্য' },
          { Icon: RefreshCcw, label: 'সহজ রিটার্ন সাপোর্ট' },
          { Icon: PackageCheck, label: 'নিরাপদ প্যাকেজিং' },
          { Icon: Headphones, label: 'হোয়াটসঅ্যাপ সাপোর্ট' },
          { Icon: CheckCircle2, label: 'দ্রুত অর্ডার নিশ্চিতকরণ' },
        ]
      : [
          { Icon: Banknote, label: 'Cash on Delivery' },
          { Icon: Truck, label: 'Nationwide Delivery' },
          { Icon: ShieldCheck, label: 'Curated Quality' },
          { Icon: RefreshCcw, label: 'Easy Returns' },
          { Icon: PackageCheck, label: 'Secure Packaging' },
          { Icon: Headphones, label: 'WhatsApp Support' },
          { Icon: CheckCircle2, label: 'Fast Confirmation' },
        ];

  const trustTrack = [...trustItems, ...trustItems];

  return (
    <div className="relative rounded-3xl overflow-hidden bg-gradient-to-b from-[#071936] via-[#06152C] to-[#040E1E] shadow-[0_24px_60px_rgba(4,14,31,0.48)] ring-1 ring-white/12 pt-7 sm:pt-10 lg:pt-12 pb-6 sm:pb-8">
      {/* Subtle ambient radial glow matching BazarMart BD Royal Cobalt & Solar Gold */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 w-[540px] h-[280px] rounded-full bg-[#1D6CF2]/22 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-24 right-8 w-[300px] h-[220px] rounded-full bg-[#FFA800]/12 blur-3xl"
      />

      {/* Top Hero Copy Block (Crisp, anchored, high-contrast) */}
      <div className="relative z-10 text-center max-w-2xl mx-auto px-5 sm:px-8 mb-6 sm:mb-8">
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-gradient-to-r from-[#FFD24C] to-[#FFA200] text-[#07162E] text-[10px] sm:text-[11px] font-extrabold uppercase tracking-wide whitespace-nowrap mb-3.5 shadow-[0_4px_16px_rgba(255,168,0,0.3)] max-w-full">
          <Flame className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
          <span className="truncate">{eyebrow}</span>
        </span>
        <h1 className="font-display text-[1.75rem] sm:text-[2.45rem] lg:text-[3rem] font-extrabold text-white leading-[1.12] tracking-tight text-balance mb-3 drop-shadow-[0_2px_14px_rgba(4,14,31,0.45)]">
          {headline}
        </h1>
        <p className="text-[13.5px] sm:text-[15.5px] text-[#CBD5E1] leading-relaxed max-w-xl mx-auto mb-5 sm:mb-6">
          {subtitle}
        </p>
        <div className="flex flex-wrap items-center justify-center gap-2.5 sm:gap-3">
          <button
            type="button"
            onClick={() => onNavigate(primaryCtaTo)}
            className="h-11 sm:h-12 px-5 sm:px-7 rounded-xl btn-bm-gold text-[13.5px] sm:text-[15px] font-extrabold inline-flex items-center gap-2 transition-all whitespace-nowrap btn-press cursor-pointer"
          >
            <span>{primaryCtaLabel}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => onNavigate(secondaryCtaTo)}
            className="h-11 sm:h-12 px-4 sm:px-6 rounded-xl bg-white/10 hover:bg-white/18 backdrop-blur-md text-white border border-white/25 text-[13.5px] sm:text-sm font-semibold transition-all whitespace-nowrap btn-press cursor-pointer"
          >
            {secondaryCtaLabel}
          </button>
        </div>
      </div>

      {/* Continuous Smooth Side-by-Side Showcase Rail (bolt.new style infinite flow) */}
      <div className="relative z-10 hero-marquee-wrap hero-marquee-mask overflow-hidden py-1">
        <div className="animate-hero-marquee gap-3 sm:gap-4 pr-3 sm:pr-4">
          {trackItems.map((item, idx) => (
            <button
              key={`${item.id}-${idx}`}
              type="button"
              onClick={() => onNavigate(item.to)}
              aria-hidden={idx >= items.length ? true : undefined}
              tabIndex={idx >= items.length ? -1 : 0}
              className="group relative w-[205px] sm:w-[248px] lg:w-[280px] aspect-[4/3] rounded-2xl overflow-hidden bg-[#0A2247] border border-white/14 hover:border-[#FFD24C]/65 shadow-[0_12px_28px_rgba(0,0,0,0.34)] transition-all duration-300 shrink-0 text-left cursor-pointer"
            >
              <img
                src={item.image}
                alt={item.title}
                width={280}
                height={210}
                loading={idx < 4 ? 'eager' : 'lazy'}
                decoding="async"
                referrerPolicy="no-referrer"
                className="absolute inset-0 w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-105"
              />
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-t from-[#040E1F]/92 via-[#040E1F]/32 to-transparent"
              />
              {item.badge && (
                <span className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded-full bg-[#07162E]/78 backdrop-blur-md border border-white/15 text-[#FFD24C] text-[10px] font-bold tracking-wide">
                  {item.badge}
                </span>
              )}
              <div className="absolute inset-x-0 bottom-0 p-3 sm:p-3.5 flex items-end justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-display text-[13.5px] sm:text-[15px] font-extrabold text-white leading-tight truncate">
                    {item.title}
                  </p>
                  <p className="text-[10.5px] sm:text-[11.5px] text-[#CBD5E1] line-clamp-1 mt-0.5">
                    {item.subtitle}
                  </p>
                </div>
                <span className="w-7 h-7 rounded-full bg-white/14 group-hover:bg-[#FFD24C] text-white group-hover:text-[#07162E] backdrop-blur-md flex items-center justify-center shrink-0 transition-colors">
                  <ArrowRight className="w-3.5 h-3.5" />
                </span>
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Subtle bolt.new-style monochrome continuous trust marquee strip */}
      <div className="relative z-10 mt-6 sm:mt-7 pt-4 sm:pt-5 border-t border-white/[0.08] trust-marquee-wrap hero-marquee-mask overflow-hidden">
        <div className="animate-trust-marquee gap-8 sm:gap-12 pr-8 sm:pr-12 items-center">
          {trustTrack.map((entry, i) => {
            const Icon = entry.Icon;
            return (
              <span
                key={`${entry.label}-${i}`}
                aria-hidden={i >= trustItems.length ? true : undefined}
                className="inline-flex items-center gap-2 text-white/55 hover:text-white/90 transition-colors whitespace-nowrap shrink-0 select-none"
              >
                <Icon className="w-4 h-4 text-[#FFD24C]/75 shrink-0" />
                <span className="font-display text-[13px] sm:text-[14.5px] font-semibold tracking-tight">
                  {entry.label}
                </span>
              </span>
            );
          })}
        </div>
      </div>
    </div>
  );
};
