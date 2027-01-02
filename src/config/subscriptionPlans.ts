export type SubscriptionPlanId = 'monthly' | 'six_months' | 'yearly';

export type SubscriptionStatus = 'free' | 'pending' | 'active' | 'expired';

export type SubscriptionPaymentMethodId =
  | 'bkash'
  | 'nagad'
  | 'rocket'
  | 'card'
  | 'binance_pay'
  | 'crypto_wallet';

export type CardBrandPreference = 'visa' | 'mastercard' | 'any';
export type CryptoAssetSymbol = 'USDT' | 'BTC' | 'BNB';
export type CryptoNetwork = 'TRC20' | 'BEP20' | 'ERC20' | 'BTC' | 'BSC';

export interface SubscriptionPlanFeature {
  en: string;
  bn: string;
  highlight?: boolean;
}

export interface SubscriptionPlan {
  id: SubscriptionPlanId;
  tierLabelEn: string;
  tierLabelBn: string;
  nameEn: string;
  nameBn: string;
  subtitleEn: string;
  subtitleBn: string;
  durationMonths: number;
  durationLabelEn: string;
  durationLabelBn: string;
  /** Regular baseline rate per month (৳350) for transparent savings math. */
  baseMonthlyRateBdt: number;
  /** Discounted effective monthly price. */
  effectiveMonthlyPriceBdt: number;
  /** Exact total billed for the cycle. */
  totalPriceBdt: number;
  /** Regular total without multi-month discount. */
  regularTotalBdt: number;
  /** Exact amount saved compared to monthly plan. */
  savingsBdt: number;
  /** Exact integer savings percentage (0, 20, 30). */
  savingsPercent: number;
  badgeEn?: string;
  badgeBn?: string;
  isPopular?: boolean;
  isProPlus?: boolean;
  /** Gradient theme tokens for the shiny plan card & CTA button */
  cardGradientClass: string;
  borderGradientClass: string;
  buttonGradientClass: string;
  glowShadowClass: string;
  features: SubscriptionPlanFeature[];
}

export const BASE_MONTHLY_PRICE_BDT = 350;

/**
 * Reference exchange rate used strictly for displaying estimated USD / crypto equivalents
 * before live payment gateway quoting is connected.
 */
export const ESTIMATED_BDT_PER_USD = 120;

/**
 * Reference coin prices (USD) used strictly for indicative checkout previews
 * before live exchange/gateway rate locking is connected.
 */
export const ESTIMATED_CRYPTO_USD_PRICES: Record<CryptoAssetSymbol, number> = {
  USDT: 1,
  BTC: 95000,
  BNB: 620,
};

export const SUBSCRIPTION_PLANS: SubscriptionPlan[] = [
  {
    id: 'monthly',
    tierLabelEn: 'Flexible Start',
    tierLabelBn: 'সহজ শুরু',
    nameEn: 'Monthly Reader',
    nameBn: 'মাসিক প্ল্যান',
    subtitleEn: 'Try unlimited eBooks, PDFs & AI Product Guide for 1 month.',
    subtitleBn: '১ মাসের জন্য সব ই-বুক, পিডিএফ ও AI প্রোডাক্ট গাইড আনলক করুন।',
    durationMonths: 1,
    durationLabelEn: '1 Month',
    durationLabelBn: '১ মাস',
    baseMonthlyRateBdt: 350,
    effectiveMonthlyPriceBdt: 350,
    totalPriceBdt: 350,
    regularTotalBdt: 350,
    savingsBdt: 0,
    savingsPercent: 0,
    badgeEn: 'Starter',
    badgeBn: 'স্টার্টার',
    cardGradientClass:
      'from-[#EFF6FF] via-[#FFFFFF] to-[#E0F2FE] dark:from-[#0E1E38] dark:via-[#0F2442] dark:to-[#0A2B4C]',
    borderGradientClass: 'from-[#38BDF8] via-[#2563EB] to-[#0EA5E9]',
    buttonGradientClass:
      'from-[#0EA5E9] via-[#2563EB] to-[#1D4ED8] text-white hover:brightness-110',
    glowShadowClass: 'shadow-[0_18px_42px_rgba(37,99,235,0.18)]',
    features: [
      {
        en: 'Unlimited reading of all eBooks & PDFs',
        bn: 'সকল ই-বুক ও পিডিএফ আনলিমিটেড পড়ার সুবিধা',
        highlight: true,
      },
      {
        en: 'AI Product Assistant unlocked on every product',
        bn: 'যেকোনো পণ্য সম্পর্কে AI-এর কাছে প্রশ্ন করার সুবিধা',
        highlight: true,
      },
      {
        en: 'No per-page fee — read at your own pace',
        bn: 'কোনো পেজ-প্রতি বাড়তি চার্জ নেই — নিজের গতিতে পড়ুন',
      },
      {
        en: 'Instant reading progress sync in browser',
        bn: 'ব্রাউজারে পড়ার অগ্রগতি স্বয়ংক্রিয়ভাবে সংরক্ষণ',
      },
      {
        en: 'Light, Sepia & Dark KDP reader modes',
        bn: 'লাইট, সেপিয়া ও ডার্ক KDP রিডার মোড',
      },
    ],
  },
  {
    id: 'six_months',
    tierLabelEn: 'Most Chosen',
    tierLabelBn: 'সবচেয়ে জনপ্রিয়',
    nameEn: '6 Months Pass',
    nameBn: '৬ মাসের প্ল্যান',
    subtitleEn: 'Our sweet-spot plan for regular readers & smart shoppers.',
    subtitleBn: 'নিয়মিত পাঠক ও স্মার্ট ক্রেতাদের জন্য সবচেয়ে সেরা ভ্যালু প্ল্যান।',
    durationMonths: 6,
    durationLabelEn: '6 Months',
    durationLabelBn: '৬ মাস',
    baseMonthlyRateBdt: 350,
    effectiveMonthlyPriceBdt: 280,
    totalPriceBdt: 1680,
    regularTotalBdt: 2100,
    savingsBdt: 420,
    savingsPercent: 20,
    badgeEn: 'Popular Choice',
    badgeBn: 'পপুলার চয়েস',
    isPopular: true,
    cardGradientClass:
      'from-[#0A1F44] via-[#0B3C8C] to-[#1E3A8A] text-white',
    borderGradientClass: 'from-[#FFD24C] via-[#F97316] to-[#38BDF8]',
    buttonGradientClass:
      'from-[#FFE066] via-[#FFB703] to-[#F59E0B] text-[#07162E] hover:brightness-105',
    glowShadowClass: 'shadow-[0_24px_60px_rgba(11,60,140,0.42)]',
    features: [
      {
        en: 'Everything in Monthly Reader included',
        bn: 'মাসিক প্ল্যানের সকল সুবিধা অন্তর্ভুক্ত',
      },
      {
        en: 'Unlimited AI Product Q&A (price, size, specs)',
        bn: 'সব পণ্যে আনলিমিটেড AI অ্যাসিস্ট্যান্ট (দাম, সাইজ, ফিচার)',
        highlight: true,
      },
      {
        en: 'Save ৳420 (20% OFF vs monthly billing)',
        bn: 'মাসিক প্ল্যানের তুলনায় ৳৪২০ সাশ্রয় (২০% ছাড়)',
        highlight: true,
      },
      {
        en: 'Early access to newly released eBooks & guides',
        bn: 'নতুন ই-বুক ও গাইডে সবার আগে অ্যাক্সেস',
      },
      {
        en: 'Exclusive subscriber discount coupons',
        bn: 'সাবস্ক্রাইবারদের জন্য বিশেষ ডিসকাউন্ট কুপন',
      },
      {
        en: 'Priority WhatsApp help desk support',
        bn: 'অগ্রাধিকারমূলক হোয়াটসঅ্যাপ সাপোর্ট',
      },
    ],
  },
  {
    id: 'yearly',
    tierLabelEn: 'Maximum Value',
    tierLabelBn: 'সর্বোচ্চ সাশ্রয় ও সুবিধা',
    nameEn: '1 Year Pro Plus',
    nameBn: '১ বছর প্রো প্লাস',
    subtitleEn: 'All-access annual pass with maximum savings & VIP perks.',
    subtitleBn: 'সর্বোচ্চ ছাড়, অফলাইন সুবিধা ও ভিআইপি পার্কসহ ১ বছরের ফুল অ্যাক্সেস।',
    durationMonths: 12,
    durationLabelEn: '1 Year',
    durationLabelBn: '১ বছর',
    baseMonthlyRateBdt: 350,
    effectiveMonthlyPriceBdt: 245,
    totalPriceBdt: 2940,
    regularTotalBdt: 4200,
    savingsBdt: 1260,
    savingsPercent: 30,
    badgeEn: 'Pro Plus · Best Value',
    badgeBn: 'প্রো প্লাস · সেরা সাশ্রয়',
    isProPlus: true,
    cardGradientClass:
      'from-[#FFF7ED] via-[#FFFFFF] to-[#FDF2F8] dark:from-[#23123A] dark:via-[#1E1B4B] dark:to-[#3B1734]',
    borderGradientClass: 'from-[#F59E0B] via-[#EC4899] to-[#8B5CF6]',
    buttonGradientClass:
      'from-[#F59E0B] via-[#EC4899] to-[#7C3AED] text-white hover:brightness-110',
    glowShadowClass: 'shadow-[0_22px_52px_rgba(124,58,237,0.26)]',
    features: [
      {
        en: 'Everything in 6 Months Pass included',
        bn: '৬ মাসের প্ল্যানের সকল সুবিধা অন্তর্ভুক্ত',
      },
      {
        en: 'Save ৳1,260 (30% OFF — only ৳245/month)',
        bn: '৳১,২৬০ সাশ্রয় (৩০% ছাড় — প্রতি মাসে মাত্র ৳২৪৫)',
        highlight: true,
      },
      {
        en: 'VIP AI Product Guide with instant comparison',
        bn: 'ভিআইপি AI প্রোডাক্ট গাইড ও তাৎক্ষণিক তথ্য বিশ্লেষণ',
        highlight: true,
      },
      {
        en: 'Downloadable PDF & digital toolkit bonuses',
        bn: 'নির্বাচিত পিডিএফ ও ডিজিটাল টুলকিট ডাউনলোড সুবিধা',
      },
      {
        en: 'Dedicated VIP WhatsApp concierge line',
        bn: 'ডেডিকেটেড ভিআইপি হোয়াটসঅ্যাপ সাপোর্ট লাইন',
      },
      {
        en: 'Member-only festive voucher drops every quarter',
        bn: 'প্রতি প্রান্তিকে মেম্বার-ওনলি ফেস্টিভ ডিসকাউন্ট ভাউচার',
      },
      {
        en: '12-month price lock — protected from rate hikes',
        bn: '১২ মাসের প্রাইস লক — মূল্য বৃদ্ধিতেও খরচ বাড়বে না',
      },
    ],
  },
];

export const FREE_VS_SUBSCRIBER_ROWS: Array<{
  featureEn: string;
  featureBn: string;
  freeEn: string;
  freeBn: string;
  subEn: string;
  subBn: string;
}> = [
  {
    featureEn: 'eBooks & Digital Library',
    featureBn: 'ই-বুক ও ডিজিটাল লাইব্রেরি',
    freeEn: 'Free preview pages only',
    freeBn: 'শুধু ফ্রি প্রিভিউ পেজ',
    subEn: 'Unlimited full books & PDFs',
    subBn: 'সকল বই ও পিডিএফ আনলিমিটেড',
  },
  {
    featureEn: 'Ask AI about any product',
    featureBn: 'যেকোনো পণ্য সম্পর্কে AI সহায়তা',
    freeEn: 'Locked (Upgrade required)',
    freeBn: 'বন্ধ (আপগ্রেড প্রয়োজন)',
    subEn: 'Instant AI price, size & spec guide',
    subBn: 'তাৎক্ষণিক AI দাম, সাইজ ও ফিচার গাইড',
  },
  {
    featureEn: 'Per-page reading charges',
    featureBn: 'পেজ-প্রতি বাড়তি চার্জ',
    freeEn: 'Pay per page or buy full book',
    freeBn: 'প্রতি পেজে চার্জ / বই কিনতে হয়',
    subEn: 'Zero extra charges',
    subBn: 'কোনো বাড়তি চার্জ নেই',
  },
  {
    featureEn: 'New digital releases & guides',
    featureBn: 'নতুন ই-বুক ও গাইড',
    freeEn: 'Standard catalog timing',
    freeBn: 'সাধারণ সময়সূচি',
    subEn: 'Early access (6M & Pro Plus)',
    subBn: 'সবার আগে অ্যাক্সেস (৬ মাস ও প্রো প্লাস)',
  },
  {
    featureEn: 'Member coupons & priority support',
    featureBn: 'সাবস্ক্রাইবার কুপন ও সাপোর্ট',
    freeEn: 'Standard support',
    freeBn: 'সাধারণ সাপোর্ট',
    subEn: 'VIP WhatsApp + exclusive deals',
    subBn: 'ভিআইপি হোয়াটসঅ্যাপ + বিশেষ কুপন',
  },
];

export interface CryptoCoinOption {
  symbol: CryptoAssetSymbol;
  name: string;
  networks: CryptoNetwork[];
  defaultNetwork: CryptoNetwork;
  accentColor: string;
}

export const CRYPTO_COIN_OPTIONS: CryptoCoinOption[] = [
  {
    symbol: 'USDT',
    name: 'Tether USD',
    networks: ['TRC20', 'BEP20', 'ERC20'],
    defaultNetwork: 'TRC20',
    accentColor: '#26A17B',
  },
  {
    symbol: 'BTC',
    name: 'Bitcoin',
    networks: ['BTC'],
    defaultNetwork: 'BTC',
    accentColor: '#F7931A',
  },
  {
    symbol: 'BNB',
    name: 'BNB Smart Chain',
    networks: ['BSC', 'BEP20'],
    defaultNetwork: 'BEP20',
    accentColor: '#F0B90B',
  },
];

export function getSubscriptionPlanById(id: string | null | undefined): SubscriptionPlan {
  const normalized = (id || '').trim().toLowerCase();
  return (
    SUBSCRIPTION_PLANS.find((plan) => plan.id === normalized) ||
    SUBSCRIPTION_PLANS.find((plan) => plan.id === 'six_months')!
  );
}

export function estimateUsdFromBdt(bdt: number): number {
  if (!Number.isFinite(bdt) || bdt <= 0) return 0;
  return Number((bdt / ESTIMATED_BDT_PER_USD).toFixed(2));
}

export function estimateCryptoFromBdt(bdt: number, symbol: CryptoAssetSymbol): string {
  const usd = estimateUsdFromBdt(bdt);
  const coinUsd = ESTIMATED_CRYPTO_USD_PRICES[symbol] || 1;
  const amount = usd / coinUsd;
  if (symbol === 'USDT') return amount.toFixed(2);
  if (symbol === 'BTC') return amount.toFixed(6);
  return amount.toFixed(4);
}
