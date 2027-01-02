import React, { useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Bot,
  Check,
  ChevronDown,
  Crown,
  Download,
  Lock,
  ShieldCheck,
  Sparkles,
  Tag,
  Wallet,
  X,
  Zap,
} from 'lucide-react';
import { usePageSeo, useStore } from '../context/StoreContext';
import { useLanguage } from '../context/LanguageContext';
import {
  SUBSCRIPTION_PLANS,
  FREE_VS_SUBSCRIBER_ROWS,
  estimateUsdFromBdt,
  type SubscriptionPlan,
} from '../config/subscriptionPlans';
import { useSubscriptionState } from '../utils/subscriptionStore';
import { formatBDT } from '../utils/commerce';
import {
  BinancePayLogo,
  BkashLogo,
  BnbLogo,
  BtcLogo,
  MastercardLogo,
  NagadLogo,
  RocketLogo,
  UsdtLogo,
  VisaLogo,
} from '../components/PaymentMethodLogos';

const HERO_IMG = '/src/assets/images/sub_hero_library_1798909013030.jpg';
const AI_IMG = '/src/assets/images/sub_ai_companion_1798909013768.jpg';
const PAY_IMG = '/src/assets/images/sub_crypto_global_1798909014168.jpg';

export const SubscriptionPage: React.FC = () => {
  const { navigate, firebaseUser } = useStore();
  const { lang } = useLanguage();
  const isBn = lang === 'bn';
  const { subscription, isActive, isPending } = useSubscriptionState(firebaseUser?.uid);
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);

  usePageSeo(
    isBn ? 'সাবস্ক্রিপশন প্ল্যান — ই-বুক ও AI অ্যাক্সেস' : 'Subscription Plans — Unlimited eBooks & AI',
    isBn
      ? 'BazarMart BD সাবস্ক্রিপশন নিয়ে সব ই-বুক, পিডিএফ আনলিমিটেড পড়ুন এবং প্রতিটি পণ্যে AI অ্যাসিস্ট্যান্ট আনলক করুন।'
      : 'Subscribe to BazarMart BD for unlimited eBooks, PDFs, and full AI Product Assistant access on every product.',
    { canonicalPath: '/subscription', robots: 'index, follow' }
  );

  const handleChoosePlan = (plan: SubscriptionPlan) => {
    navigate(`/subscription/checkout?plan=${plan.id}`);
  };

  const faqItems = [
    {
      qEn: 'Do I have to buy every eBook or PDF separately with a subscription?',
      qBn: 'সাবস্ক্রিপশন নিলে কি আলাদা করে প্রতিটি ই-বুক বা পিডিএফ কিনতে হবে?',
      aEn: 'No. While your subscription is active, all eBooks and digital PDFs in our reader catalog unlock automatically with zero per-page charges.',
      aBn: 'না। আপনার সাবস্ক্রিপশন সক্রিয় থাকা অবস্থায় আমাদের রিডার ক্যাটালগের সব ই-বুক ও পিডিএফ কোনো পেজ-প্রতি চার্জ ছাড়াই আনলিমিটেড পড়তে পারবেন।',
    },
    {
      qEn: 'What happens when a Free plan user clicks Ask AI?',
      qBn: 'ফ্রি প্ল্যানে কেউ AI-কে প্রশ্ন করলে কী হবে?',
      aEn: 'On the Free plan, the AI Product Assistant is locked and prompts you to upgrade. Upgrading to Monthly, 6 Months, or 1 Year Pro Plus unlocks instant AI guidance on every product.',
      aBn: 'ফ্রি প্ল্যানে AI প্রোডাক্ট অ্যাসিস্ট্যান্ট বন্ধ থাকে এবং আপগ্রেড করার অপশন দেখায়। যেকোনো পেইড প্ল্যান নিলেই প্রতিটি পণ্যে AI গাইড আনলক হয়ে যাবে।',
    },
    {
      qEn: 'Which payment methods are supported?',
      qBn: 'কোন কোন পেমেন্ট মেথডে সাবস্ক্রিপশন নেওয়া যাবে?',
      aEn: 'Our checkout supports bKash, Nagad, Rocket, Visa & Mastercard, plus Crypto payments via Binance Pay, USDT, BTC, and BNB.',
      aBn: 'চেকআউটে বিকাশ, নগদ, রকেট, ভিসা ও মাস্টারকার্ড এবং ক্রিপ্টো পেমেন্ট (বাইন্যান্স পে, USDT, BTC, BNB) সমর্থিত।',
    },
    {
      qEn: 'Will my card or wallet be auto-charged?',
      qBn: 'আমার কার্ড বা ওয়ালেট থেকে কি নিজে নিজে টাকা কেটে নেওয়া হবে?',
      aEn: 'Never. There are zero hidden or surprise auto-debits. You confirm every payment explicitly before activation.',
      aBn: 'কখনোই না। কোনো লুকানো বা স্বয়ংক্রিয় চার্জ নেই। আপনি নিজে নিশ্চিত করার পরই কেবল পেমেন্ট ও অ্যাক্টিভেশন হবে।',
    },
  ];

  const activePlan =
    subscription.planId
      ? SUBSCRIPTION_PLANS.find((p) => p.id === subscription.planId) || null
      : null;

  return (
    <div className="min-h-screen bg-[#F3F6FB] dark:bg-[#070D19] text-[#0B192C] dark:text-[#F1F5F9]">
      {/* Hero Banner — Animated Deep Gradient + Generated Library Artwork */}
      <section className="relative overflow-hidden bg-gradient-to-br from-[#040E1F] via-[#0B2552] to-[#1E1B4B] animate-sub-gradient text-white">
        <div
          aria-hidden="true"
          className="absolute inset-0 opacity-35 mix-blend-screen pointer-events-none"
        >
          <img
            src={HERO_IMG}
            alt=""
            className="w-full h-full object-cover object-center"
            referrerPolicy="no-referrer"
          />
        </div>
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-[#040E1F]/95 via-[#07162E]/82 to-[#040E1F]/60 pointer-events-none"
        />

        <div className="relative max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16 lg:py-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
            <div className="lg:col-span-7 space-y-5">
              <div className="flex items-center gap-2 text-xs sm:text-[13px] font-semibold text-[#FFD24C]">
                <Crown className="w-4 h-4 shrink-0" />
                <span>
                  {isBn
                    ? 'BazarMart BD মেম্বারশিপ · ই-বুক, পিডিএফ ও AI অ্যাক্সেস'
                    : 'BazarMart BD Membership · eBooks, PDFs & AI Access'}
                </span>
              </div>

              <h1 className="font-display text-3xl sm:text-4xl lg:text-[46px] font-extrabold leading-[1.15] tracking-tight text-balance">
                {isBn ? (
                  <>
                    এক সাবস্ক্রিপশনে{' '}
                    <span className="bg-gradient-to-r from-[#FFD24C] via-[#F97316] to-[#F472B6] bg-clip-text text-transparent">
                      আনলিমিটেড ই-বুক
                    </span>{' '}
                    ও স্মার্ট AI গাইড
                  </>
                ) : (
                  <>
                    One Pass for{' '}
                    <span className="bg-gradient-to-r from-[#FFD24C] via-[#FB923C] to-[#F472B6] bg-clip-text text-transparent">
                      Unlimited eBooks
                    </span>{' '}
                    &amp; Smart AI
                  </>
                )}
              </h1>

              <p className="text-sm sm:text-base text-[#CBD5E1] leading-relaxed max-w-xl">
                {isBn
                  ? 'প্রতিটি বই বা পিডিএফ আলাদা করে কিনতে চান না? মাত্র ৳২৪৫/মাস থেকে আমাদের প্ল্যান বেছে নিন এবং সব ডিজিটাল বই, পিডিএফ ও প্রোডাক্ট AI অ্যাসিস্ট্যান্ট আনলক করুন।'
                  : 'Prefer reading regularly without buying every book or PDF separately? Unlock our entire digital library plus the AI Product Assistant starting from ৳245/month.'}
              </p>

              {/* Inline Status Banner if Active or Pending */}
              {(isActive || isPending) && (
                <div className="rounded-2xl border border-white/20 bg-white/10 backdrop-blur-md p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-1">
                    <p className="text-xs font-extrabold text-[#FFD24C] flex items-center gap-1.5">
                      <Check className="w-4 h-4" />
                      <span>
                        {isActive
                          ? isBn
                            ? `আপনার ${activePlan?.nameBn || 'সাবস্ক্রিপশন'} সক্রিয় আছে`
                            : `Your ${activePlan?.nameEn || 'subscription'} is active`
                          : isBn
                          ? `পেন্ডিং রিকোয়েস্ট: ${subscription.referenceId || ''}`
                          : `Pending Request: ${subscription.referenceId || ''}`}
                      </span>
                    </p>
                    <p className="text-xs text-[#E2E8F0]">
                      {isActive
                        ? isBn
                          ? 'আপনি এখন সব ই-বুক ও AI প্রোডাক্ট গাইড ব্যবহার করতে পারবেন।'
                          : 'You now have full access to all eBooks and the AI Product Guide.'
                        : isBn
                        ? 'পেমেন্ট যাচাই সম্পন্ন হলেই আপনার প্ল্যান সক্রিয় হবে।'
                        : 'Your plan activates as soon as payment verification completes.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate('/category/ebooks-digital-books')}
                    className="h-9 px-4 rounded-xl bg-white text-[#07162E] text-xs font-extrabold whitespace-nowrap shrink-0 cursor-pointer btn-press"
                  >
                    {isBn ? 'লাইব্রেরিতে যান' : 'Open Library'}
                  </button>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <a
                  href="#plans"
                  className="sub-gloss-btn h-12 px-6 rounded-xl bg-gradient-to-r from-[#FFE066] via-[#FFB703] to-[#F59E0B] text-[#07162E] text-sm font-extrabold inline-flex items-center gap-2 shadow-[0_12px_30px_rgba(245,158,11,0.35)] hover:brightness-105 transition-all btn-press whitespace-nowrap"
                >
                  <span>{isBn ? 'প্ল্যানগুলো দেখুন' : 'View Plans'}</span>
                  <ArrowRight className="w-4 h-4" />
                </a>
                <button
                  type="button"
                  onClick={() => navigate('/category/ebooks-digital-books')}
                  className="h-12 px-5 rounded-xl border border-white/25 bg-white/10 hover:bg-white/18 text-white text-sm font-bold inline-flex items-center gap-2 backdrop-blur-sm transition-colors cursor-pointer whitespace-nowrap"
                >
                  <BookOpen className="w-4 h-4 text-[#FFD24C]" />
                  <span>{isBn ? 'ই-বুক ক্যাটালগ দেখুন' : 'Browse eBooks'}</span>
                </button>
              </div>
            </div>

            {/* Right Showcase Image Card */}
            <div className="lg:col-span-5">
              <div className="p-[2px] rounded-2xl bg-gradient-to-br from-[#FFD24C] via-[#38BDF8] to-[#A855F7] animate-sub-border shadow-[0_24px_60px_rgba(0,0,0,0.45)]">
                <div className="rounded-[14px] overflow-hidden bg-[#07162E]">
                  <div className="aspect-[16/10] w-full overflow-hidden">
                    <img
                      src={HERO_IMG}
                      alt={isBn ? 'ডিজিটাল লাইব্রেরি প্রিভিউ' : 'Digital reading library illustration'}
                      className="w-full h-full object-cover"
                      referrerPolicy="no-referrer"
                    />
                  </div>
                  <div className="p-4 grid grid-cols-3 gap-3 text-center border-t border-white/10">
                    <div>
                      <p className="font-display text-lg font-extrabold text-[#FFD24C] tabular-nums">
                        {formatBDT(245)}
                      </p>
                      <p className="text-[11px] text-[#CBD5E1]">
                        {isBn ? 'সর্বনিম্ন / মাস' : 'From / month'}
                      </p>
                    </div>
                    <div className="border-x border-white/10 px-2">
                      <p className="font-display text-lg font-extrabold text-[#38BDF8] tabular-nums">
                        30%
                      </p>
                      <p className="text-[11px] text-[#CBD5E1]">
                        {isBn ? 'বার্ষিক ছাড়' : 'Yearly savings'}
                      </p>
                    </div>
                    <div>
                      <p className="font-display text-lg font-extrabold text-[#F472B6]">
                        AI + PDF
                      </p>
                      <p className="text-[11px] text-[#CBD5E1]">
                        {isBn ? 'ফুল অ্যাক্সেস' : 'Full unlock'}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Three Shiny Animated-Gradient Plan Cards */}
      <section id="plans" className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
        <div className="text-center max-w-2xl mx-auto space-y-2.5 mb-10 sm:mb-12">
          <p className="text-xs font-extrabold uppercase tracking-widest text-[#0B5FD7] dark:text-[#60A5FA]">
            {isBn ? 'সহজ ও স্বচ্ছ মূল্য তালিকা' : 'Simple & Transparent Pricing'}
          </p>
          <h2 className="font-display text-2xl sm:text-4xl font-extrabold tracking-tight text-balance">
            {isBn
              ? 'আপনার পড়ার ধরন অনুযায়ী প্ল্যান বেছে নিন'
              : 'Choose the plan that fits how you read'}
          </h2>
          <p className="text-sm text-[#475569] dark:text-[#94A3B8]">
            {isBn
              ? 'মাসিক স্ট্যান্ডার্ড মূল্য ৳৩৫০ — দীর্ঘমেয়াদি প্ল্যান নিলে প্রতি মাসে সর্বোচ্চ ৩০% (৳১,২৬০) পর্যন্ত সাশ্রয় করুন।'
              : 'Base monthly rate is ৳350 — switch to 6 months or 1 year Pro Plus to save up to 30% (৳1,260).'}
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 lg:gap-7 items-stretch">
          {SUBSCRIPTION_PLANS.map((plan) => {
            const isDarkCard = Boolean(plan.isPopular);
            const approxUsd = estimateUsdFromBdt(plan.totalPriceBdt);
            const isCurrentActive = isActive && subscription.planId === plan.id;

            return (
              <div
                key={plan.id}
                className={`relative p-[2px] rounded-3xl bg-gradient-to-br ${plan.borderGradientClass} animate-sub-border ${plan.glowShadowClass} transition-transform duration-200 hover:-translate-y-1 flex flex-col ${
                  plan.isPopular ? 'lg:-mt-3 lg:mb-3' : ''
                }`}
              >
                {/* Plan Inner Card */}
                <div
                  className={`flex-1 rounded-[22px] bg-gradient-to-br ${plan.cardGradientClass} animate-sub-gradient p-6 sm:p-7 flex flex-col justify-between gap-6`}
                >
                  <div className="space-y-5">
                    {/* Top Row: Label + Icon */}
                    <div className="flex items-start justify-between gap-3">
                      <div className="space-y-1">
                        <p
                          className={`text-xs font-extrabold uppercase tracking-wider ${
                            isDarkCard
                              ? 'text-[#FFD24C]'
                              : plan.isProPlus
                              ? 'text-[#C026D3] dark:text-[#F0ABFC]'
                              : 'text-[#0284C7] dark:text-[#38BDF8]'
                          }`}
                        >
                          {isBn ? plan.badgeBn || plan.tierLabelBn : plan.badgeEn || plan.tierLabelEn}
                        </p>
                        <h3 className="font-display text-2xl font-extrabold tracking-tight">
                          {isBn ? plan.nameBn : plan.nameEn}
                        </h3>
                      </div>

                      <span
                        className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${
                          isDarkCard
                            ? 'bg-gradient-to-br from-[#FFD24C] to-[#F59E0B] text-[#07162E]'
                            : plan.isProPlus
                            ? 'bg-gradient-to-br from-[#F59E0B] via-[#EC4899] to-[#7C3AED] text-white'
                            : 'bg-gradient-to-br from-[#0EA5E9] to-[#2563EB] text-white'
                        }`}
                      >
                        {plan.isProPlus ? (
                          <Crown className="w-5 h-5" />
                        ) : plan.isPopular ? (
                          <Zap className="w-5 h-5" />
                        ) : (
                          <BookOpen className="w-5 h-5" />
                        )}
                      </span>
                    </div>

                    <p
                      className={`text-xs sm:text-[13.5px] leading-relaxed ${
                        isDarkCard ? 'text-[#DBEAFE]' : 'text-[#475569] dark:text-[#CBD5E1]'
                      }`}
                    >
                      {isBn ? plan.subtitleBn : plan.subtitleEn}
                    </p>

                    {/* Price Block with Exact Savings Math */}
                    <div
                      className={`rounded-2xl p-4 border ${
                        isDarkCard
                          ? 'bg-white/10 border-white/15'
                          : 'bg-white/80 dark:bg-black/25 border-[#E2E8F0] dark:border-white/10'
                      }`}
                    >
                      <div className="flex items-baseline gap-1.5 tabular-nums">
                        <span className="font-display text-4xl font-extrabold tracking-tight">
                          {formatBDT(plan.effectiveMonthlyPriceBdt)}
                        </span>
                        <span
                          className={`text-xs font-semibold ${
                            isDarkCard ? 'text-[#BFDBFE]' : 'text-[#64748B] dark:text-[#94A3B8]'
                          }`}
                        >
                          /{isBn ? 'মাস' : 'month'}
                        </span>
                      </div>

                      <div className="mt-2 space-y-1 text-xs tabular-nums">
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={
                              isDarkCard ? 'text-[#E2E8F0]' : 'text-[#475569] dark:text-[#CBD5E1]'
                            }
                          >
                            {isBn
                              ? `মোট বিল (${plan.durationLabelBn}):`
                              : `Total billed (${plan.durationLabelEn}):`}
                          </span>
                          <span className="font-extrabold">
                            {formatBDT(plan.totalPriceBdt)}
                            {plan.savingsBdt > 0 && (
                              <span
                                className={`ml-1.5 font-normal line-through ${
                                  isDarkCard ? 'text-[#93C5FD]' : 'text-[#94A3B8]'
                                }`}
                              >
                                {formatBDT(plan.regularTotalBdt)}
                              </span>
                            )}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={
                              isDarkCard ? 'text-[#BFDBFE]' : 'text-[#64748B] dark:text-[#94A3B8]'
                            }
                          >
                            {isBn ? 'আনুমানিক USD (ক্রিপ্টো):' : 'Approx. USD (crypto):'}
                          </span>
                          <span className="font-semibold">~${approxUsd.toFixed(2)}</span>
                        </div>
                        {plan.savingsPercent > 0 ? (
                          <p
                            className={`pt-1 font-extrabold flex items-center gap-1.5 ${
                              isDarkCard
                                ? 'text-[#FFD24C]'
                                : 'text-[#047857] dark:text-[#34D399]'
                            }`}
                          >
                            <Tag className="w-3.5 h-3.5 shrink-0" />
                            <span>
                              {isBn
                                ? `সাশ্রয় ${formatBDT(plan.savingsBdt)} (${plan.savingsPercent}% ছাড়)`
                                : `Save ${formatBDT(plan.savingsBdt)} (${plan.savingsPercent}% OFF)`}
                            </span>
                          </p>
                        ) : (
                          <p
                            className={`pt-1 font-semibold ${
                              isDarkCard ? 'text-[#BFDBFE]' : 'text-[#64748B] dark:text-[#94A3B8]'
                            }`}
                          >
                            {isBn ? 'স্ট্যান্ডার্ড মাসিক বেস রেট' : 'Standard monthly base rate'}
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Feature List */}
                    <ul className="space-y-2.5 text-xs sm:text-[13px]">
                      {plan.features.map((feat, idx) => (
                        <li key={idx} className="flex items-start gap-2.5 leading-snug">
                          <span
                            className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 mt-0.5 ${
                              isDarkCard
                                ? feat.highlight
                                  ? 'bg-[#FFD24C] text-[#07162E]'
                                  : 'bg-white/15 text-[#FFD24C]'
                                : feat.highlight
                                ? plan.isProPlus
                                  ? 'bg-[#EC4899]/15 text-[#C026D3] dark:text-[#F0ABFC]'
                                  : 'bg-[#0B5FD7]/15 text-[#0B5FD7] dark:text-[#60A5FA]'
                                : 'bg-[#ECFDF5] text-[#059669] dark:bg-emerald-500/20 dark:text-[#34D399]'
                            }`}
                          >
                            <Check className="w-3 h-3 stroke-[3]" />
                          </span>
                          <span
                            className={
                              feat.highlight
                                ? 'font-bold'
                                : isDarkCard
                                ? 'text-[#E2E8F0]'
                                : 'text-[#334155] dark:text-[#CBD5E1]'
                            }
                          >
                            {isBn ? feat.bn : feat.en}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  {/* Shiny Gradient CTA Button */}
                  <button
                    type="button"
                    data-testid={`choose-plan-${plan.id}`}
                    onClick={() => handleChoosePlan(plan)}
                    className={`sub-gloss-btn w-full h-12 px-5 rounded-xl bg-gradient-to-r ${plan.buttonGradientClass} text-sm font-extrabold inline-flex items-center justify-center gap-2 shadow-lg transition-all cursor-pointer btn-press`}
                  >
                    <span>
                      {isCurrentActive
                        ? isBn
                          ? 'প্ল্যান রিনিউ / পরিবর্তন করুন'
                          : 'Renew / Manage Plan'
                        : isBn
                        ? plan.isProPlus
                          ? 'প্রো প্লাস আপগ্রেড করুন'
                          : 'এই প্ল্যানটি বেছে নিন'
                        : plan.isProPlus
                        ? 'Upgrade to Pro Plus'
                        : 'Choose This Plan'}
                    </span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Benefits Visual Showcase (2 Balanced Split Features) */}
      <section className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 pb-12 sm:pb-16 space-y-6">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
          {/* AI Companion Benefit */}
          <div className="rounded-3xl overflow-hidden bg-white dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-white/10 shadow-sm flex flex-col">
            <div className="aspect-[16/10] w-full overflow-hidden bg-[#07162E]">
              <img
                src={AI_IMG}
                alt={isBn ? 'AI প্রোডাক্ট অ্যাসিস্ট্যান্ট সুবিধা' : 'AI product assistant illustration'}
                className="w-full h-full object-cover"
                referrerPolicy="no-referrer"
              />
            </div>
            <div className="p-6 flex-1 flex flex-col justify-between gap-4">
              <div className="space-y-2">
                <p className="text-xs font-extrabold uppercase tracking-wider text-[#0B5FD7] dark:text-[#60A5FA] flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{isBn ? 'এক্সক্লুসিভ AI ফিচার' : 'Exclusive AI Feature'}</span>
                </p>
                <h3 className="font-display text-xl font-extrabold">
                  {isBn
                    ? 'যেকোনো পণ্য সম্পর্কে AI-এর কাছে জানুন'
                    : 'Ask AI about any product on BazarMart BD'}
                </h3>
                <p className="text-sm text-[#475569] dark:text-[#94A3B8] leading-relaxed">
                  {isBn
                    ? 'ফ্রি প্ল্যানে প্রোডাক্ট AI গাইড লক করা থাকে। সাবস্ক্রিপশন নিলে প্রতিটি পণ্যের দাম, ডেলিভারি হিসাব, সাইজ, কালার, ফিচার ও রিটার্ন নিয়ম এক ক্লিকে AI-এর মাধ্যমে জানতে পারবেন।'
                    : 'Free accounts see an upgrade prompt when tapping Ask AI. Subscribers unlock instant, verified AI breakdowns covering pricing, delivery, sizes, specs, and COD returns on every product.'}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-4 text-xs font-semibold text-[#334155] dark:text-[#CBD5E1]">
                <span className="inline-flex items-center gap-1.5">
                  <Bot className="w-4 h-4 text-[#0B5FD7] dark:text-[#60A5FA]" />
                  {isBn ? 'তাৎক্ষণিক বিশ্লেষণ' : 'Instant breakdown'}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Download className="w-4 h-4 text-[#059669] dark:text-[#34D399]" />
                  {isBn ? 'সব ই-বুক ও পিডিএফ' : 'All eBooks & PDFs'}
                </span>
              </div>
            </div>
          </div>

          {/* Flexible Local & Crypto Payments */}
          <div className="rounded-3xl overflow-hidden bg-white dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-white/10 shadow-sm flex flex-col">
            <div className="aspect-[16/10] w-full overflow-hidden bg-[#07162E]">
              <img
                src={PAY_IMG}
                alt={isBn ? 'নিরাপদ পেমেন্ট ও ক্রিপ্টো ওয়ালেট' : 'Secure local and crypto payments illustration'}
                className="w-full h-full object-cover"
                referrerPolicy="no-referrer"
              />
            </div>
            <div className="p-6 flex-1 flex flex-col justify-between gap-4">
              <div className="space-y-2">
                <p className="text-xs font-extrabold uppercase tracking-wider text-[#B45309] dark:text-[#FFD24C] flex items-center gap-1.5">
                  <Wallet className="w-3.5 h-3.5" />
                  <span>{isBn ? 'বাংলাদেশ ও গ্লোবাল পেমেন্ট' : 'Local & Crypto Payments'}</span>
                </p>
                <h3 className="font-display text-xl font-extrabold">
                  {isBn
                    ? 'বিকাশ, নগদ, রকেট, কার্ড ও ক্রিপ্টো পেমেন্ট সাপোর্ট'
                    : 'Pay via bKash, Nagad, Rocket, Cards & Crypto'}
                </h3>
                <p className="text-sm text-[#475569] dark:text-[#94A3B8] leading-relaxed">
                  {isBn
                    ? 'আপনার সুবিধামতো দেশীয় মোবাইল ব্যাংকিং, ভিসা/মাস্টারকার্ড অথবা আন্তর্জাতিক ক্রিপ্টো ওয়ালেট (বাইন্যান্স পে, USDT, BTC, BNB) দিয়ে সাবস্ক্রিপশন চেকআউট করুন।'
                    : 'Pay easily using Bangladesh mobile banking (bKash, Nagad, Rocket), Visa & Mastercard, or crypto wallets (Binance Pay, USDT, BTC, BNB).'}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[#334155] dark:text-[#CBD5E1]">
                <ShieldCheck className="w-4 h-4 text-[#059669] dark:text-[#34D399]" />
                <span>
                  {isBn
                    ? 'কোনো অটো-ডেবিট নেই · সম্পূর্ণ স্বচ্ছ রসিদ ও রেফারেন্স আইডি'
                    : 'No auto-debit · Transparent reference ID for every request'}
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Free Plan vs Subscriber Comparison */}
      <section className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 pb-12 sm:pb-16">
        <div className="rounded-3xl bg-white dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-white/10 overflow-hidden shadow-sm">
          <div className="p-6 sm:p-7 border-b border-[#E2E8F0] dark:border-white/10">
            <h2 className="font-display text-xl sm:text-2xl font-extrabold">
              {isBn ? 'ফ্রি প্ল্যান বনাম সাবস্ক্রিপশন তুলনা' : 'Free Plan vs Subscriber Access'}
            </h2>
            <p className="text-xs sm:text-sm text-[#475569] dark:text-[#94A3B8] mt-1">
              {isBn
                ? 'এক নজরে দেখে নিন সাবস্ক্রিপশন নিলে কী কী বাড়তি সুবিধা আনলক হয়।'
                : 'See exactly what unlocks when you upgrade from the Free plan.'}
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[540px]">
              <thead>
                <tr className="bg-[#F8FAFC] dark:bg-[#162033] text-xs font-extrabold text-[#334155] dark:text-[#CBD5E1] border-b border-[#E2E8F0] dark:border-white/10">
                  <th className="py-3.5 px-5">{isBn ? 'সুবিধা' : 'Feature'}</th>
                  <th className="py-3.5 px-5">{isBn ? 'ফ্রি প্ল্যান' : 'Free Plan'}</th>
                  <th className="py-3.5 px-5 text-[#0B5FD7] dark:text-[#FFD24C]">
                    {isBn ? 'সাবস্ক্রাইবার (১মাস / ৬মাস / প্রো প্লাস)' : 'Subscriber (1M / 6M / Pro Plus)'}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF2F6] dark:divide-white/10 text-xs sm:text-[13px]">
                {FREE_VS_SUBSCRIBER_ROWS.map((row, idx) => (
                  <tr key={idx}>
                    <td className="py-3.5 px-5 font-semibold text-[#0B192C] dark:text-white">
                      {isBn ? row.featureBn : row.featureEn}
                    </td>
                    <td className="py-3.5 px-5 text-[#64748B] dark:text-[#94A3B8]">
                      <span className="inline-flex items-center gap-1.5">
                        {idx === 1 ? (
                          <Lock className="w-3.5 h-3.5 text-[#E11D48] shrink-0" />
                        ) : (
                          <X className="w-3.5 h-3.5 text-[#94A3B8] shrink-0" />
                        )}
                        <span>{isBn ? row.freeBn : row.freeEn}</span>
                      </span>
                    </td>
                    <td className="py-3.5 px-5 font-bold text-[#047857] dark:text-[#34D399]">
                      <span className="inline-flex items-center gap-1.5">
                        <Check className="w-4 h-4 shrink-0" />
                        <span>{isBn ? row.subBn : row.subEn}</span>
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Supported Payment Logos Strip */}
      <section className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 pb-12 sm:pb-16">
        <div className="rounded-3xl bg-white dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-white/10 p-6 sm:p-8 text-center space-y-5 shadow-sm">
          <div className="space-y-1">
            <h2 className="font-display text-lg sm:text-xl font-extrabold">
              {isBn ? 'সমর্থিত পেমেন্ট মেথডসমূহ' : 'Supported Payment Methods'}
            </h2>
            <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
              {isBn
                ? 'বিকাশ, নগদ, রকেট, ভিসা/মাস্টারকার্ড এবং ক্রিপ্টো ওয়ালেট (বাইন্যান্স পে, USDT, BTC, BNB)'
                : 'bKash, Nagad, Rocket, Visa, Mastercard, Binance Pay & Crypto (USDT, BTC, BNB)'}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3">
            {[
              { id: 'bkash', node: <BkashLogo className="h-7 w-auto" /> },
              { id: 'nagad', node: <NagadLogo className="h-7 w-auto" /> },
              { id: 'rocket', node: <RocketLogo className="h-8 w-auto" /> },
              { id: 'visa', node: <VisaLogo className="h-5 w-auto" /> },
              { id: 'mc', node: <MastercardLogo className="h-7 w-auto" /> },
              { id: 'binance', node: <BinancePayLogo className="h-5 w-auto" /> },
            ].map((item) => (
              <div
                key={item.id}
                className="keep-light h-12 px-4 rounded-xl bg-white border border-[#E2E8F0] flex items-center justify-center shadow-2xs"
              >
                {item.node}
              </div>
            ))}
            <div className="keep-light h-12 px-4 rounded-xl bg-white border border-[#E2E8F0] flex items-center gap-2 shadow-2xs">
              <UsdtLogo className="w-6 h-6" />
              <BtcLogo className="w-6 h-6" />
              <BnbLogo className="w-6 h-6" />
              <span className="text-[11px] font-extrabold text-[#0B192C]">USDT / BTC / BNB</span>
            </div>
          </div>
        </div>
      </section>

      {/* FAQ Section */}
      <section className="max-w-[900px] mx-auto px-4 sm:px-6 lg:px-8 pb-16">
        <h2 className="font-display text-xl sm:text-2xl font-extrabold text-center mb-6">
          {isBn ? 'সাধারণ প্রশ্নোত্তর' : 'Frequently Asked Questions'}
        </h2>
        <div className="rounded-3xl bg-white dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-white/10 divide-y divide-[#EEF2F6] dark:divide-white/10 overflow-hidden shadow-sm">
          {faqItems.map((item, idx) => {
            const isOpen = openFaqIdx === idx;
            return (
              <div key={idx}>
                <button
                  type="button"
                  onClick={() => setOpenFaqIdx(isOpen ? null : idx)}
                  aria-expanded={isOpen}
                  className="w-full px-5 sm:px-6 py-4 flex items-center justify-between gap-4 text-left hover:bg-[#F8FAFC] dark:hover:bg-white/[0.03] transition-colors cursor-pointer"
                >
                  <span className="text-sm font-bold text-[#0B192C] dark:text-white">
                    {isBn ? item.qBn : item.qEn}
                  </span>
                  <ChevronDown
                    className={`w-4 h-4 text-[#64748B] shrink-0 transition-transform ${
                      isOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {isOpen && (
                  <p className="px-5 sm:px-6 pb-4 text-xs sm:text-[13.5px] text-[#475569] dark:text-[#94A3B8] leading-relaxed">
                    {isBn ? item.aBn : item.aEn}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
