import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Banknote,
  Bot,
  CheckCircle2,
  Crown,
  ListChecks,
  Lock,
  Package,
  RefreshCcw,
  Ruler,
  ShieldCheck,
  ShoppingCart,
  Sparkles,
  Star,
  Truck,
  X,
} from 'lucide-react';
import type { PublicProduct, StoreSettings } from '../types/commerce';
import { calculateDiscountPercent, formatBDT } from '../utils/commerce';
import {
  getLocalizedProductDescription,
  getLocalizedProductName,
} from '../utils/aiDraftPricing';
import { supportsSizeChart } from './SizeChartModal';
import { buildWhatsAppUrl } from '../config/siteConfig';
import { SocialIcon } from './SocialIcons';
import { ProductLangToggle } from './ProductLangToggle';
import { useStore } from '../context/StoreContext';
import { useSubscriptionState } from '../utils/subscriptionStore';

export type ProductAiTopic =
  | 'all'
  | 'price_delivery'
  | 'size_variants'
  | 'specs_features'
  | 'returns_cod';

interface ChatTurn {
  id: string;
  topic: ProductAiTopic;
  userLabel: string;
}

interface ProductAiGuideButtonProps {
  lang: 'en' | 'bn';
  onClick: () => void;
  compact?: boolean;
  className?: string;
}

export const ProductAiGuideButton: React.FC<ProductAiGuideButtonProps> = ({
  lang,
  onClick,
  compact = false,
  className = '',
}) => {
  const isBn = lang === 'bn';
  const { firebaseUser } = useStore();
  const { isActive } = useSubscriptionState(firebaseUser?.uid);

  if (compact) {
    return (
      <button
        type="button"
        onClick={onClick}
        data-testid="quickview-ai-guide-btn"
        className={`w-full h-10 px-4 rounded-full bg-gradient-to-r from-[#07162E] via-[#0B3C8C] to-[#0B5FD7] hover:brightness-110 text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 shadow-sm transition-all btn-press cursor-pointer ${className}`}
      >
        {isActive ? (
          <Sparkles className="w-3.5 h-3.5 text-[#FFD24C] shrink-0" />
        ) : (
          <Lock className="w-3.5 h-3.5 text-[#FFD24C] shrink-0" />
        )}
        <span className="truncate">
          {isBn ? 'AI দিয়ে দাম, সাইজ ও সব তথ্য জানুন' : 'Ask AI: Price, Size & Full Info'}
        </span>
        {!isActive && (
          <span className="text-[10px] font-black uppercase tracking-wider text-[#FFD24C] shrink-0">
            PRO
          </span>
        )}
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={onClick}
      data-testid="pdp-ai-guide-btn"
      className={`group w-full px-4 py-3 rounded-xl bg-gradient-to-r from-[#07162E] via-[#0B357A] to-[#0B5FD7] hover:brightness-110 text-white shadow-[0_8px_22px_rgba(11,95,215,0.22)] ring-1 ring-white/10 flex items-center justify-between gap-3 text-left transition-all btn-press cursor-pointer ${className}`}
    >
      <div className="flex items-center gap-3 min-w-0">
        <span className="w-9 h-9 rounded-lg bg-white/12 border border-white/15 flex items-center justify-center shrink-0">
          {isActive ? (
            <Sparkles className="w-4 h-4 text-[#FFD24C]" />
          ) : (
            <Lock className="w-4 h-4 text-[#FFD24C]" />
          )}
        </span>
        <div className="min-w-0">
          <p className="text-[13.5px] font-extrabold leading-tight truncate flex items-center gap-1.5">
            <span className="truncate">
              {isBn ? 'এই পণ্য সম্পর্কে AI-এর থেকে জানুন' : 'Ask AI about this product'}
            </span>
            {!isActive && (
              <span className="text-[10px] font-black uppercase tracking-wider text-[#FFD24C] shrink-0">
                PRO
              </span>
            )}
          </p>
          <p className="text-[11px] text-blue-100/90 leading-snug truncate mt-0.5">
            {isActive
              ? isBn
                ? 'দাম, সাইজ, ডেলিভারি ও সব তথ্য এক ক্লিকে জানুন'
                : 'Tap to see price, size, delivery & full details instantly'
              : isBn
              ? 'সাবস্ক্রাইবারদের জন্য — আপগ্রেড করে AI আনলক করুন'
              : 'Subscribers only — upgrade to unlock instant AI info'}
          </p>
        </div>
      </div>
      <span className="w-8 h-8 rounded-full bg-white/12 group-hover:bg-[#FFD24C] text-white group-hover:text-[#07162E] flex items-center justify-center shrink-0 transition-colors">
        <ArrowRight className="w-4 h-4" />
      </span>
    </button>
  );
};

interface ProductAiGuideModalProps {
  open: boolean;
  onClose: () => void;
  product: PublicProduct;
  settings: StoreSettings;
  productLang: 'en' | 'bn';
  onChangeLang: (lang: 'en' | 'bn') => void;
  quantity?: number;
  selectedVariantLabel?: string;
  onAddToCart?: () => void;
  onOpenSizeChart?: () => void;
}

const TOPIC_BUTTONS: Array<{
  id: ProductAiTopic;
  en: string;
  bn: string;
}> = [
  { id: 'all', en: 'Full Summary', bn: 'সব তথ্য' },
  { id: 'price_delivery', en: 'Price & Delivery', bn: 'দাম ও ডেলিভারি' },
  { id: 'size_variants', en: 'Size & Variants', bn: 'সাইজ ও ভ্যারিয়েন্ট' },
  { id: 'specs_features', en: 'Details & Specs', bn: 'ফিচার ও বিবরণ' },
  { id: 'returns_cod', en: 'Returns & COD', bn: 'রিটার্ন ও অর্ডার' },
];

export const ProductAiGuideModal: React.FC<ProductAiGuideModalProps> = ({
  open,
  onClose,
  product,
  settings,
  productLang,
  onChangeLang,
  quantity = 1,
  selectedVariantLabel,
  onAddToCart,
  onOpenSizeChart,
}) => {
  const isBn = productLang === 'bn';
  const { navigate, firebaseUser } = useStore();
  const { isActive: hasActiveSub, isPending: hasPendingSub, subscription: subRecord } =
    useSubscriptionState(firebaseUser?.uid);
  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const [thinking, setThinking] = useState(false);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const timerRef = useRef<number | null>(null);

  const displayName = getLocalizedProductName(product, productLang);
  const displayDesc = getLocalizedProductDescription(product, productLang);
  const bnMissing = isBn && !product.nameBn?.trim() && !product.descriptionBn?.trim();

  const discount = calculateDiscountPercent(product.sellingPrice, product.originalPrice);
  const saveAmount =
    product.originalPrice && product.originalPrice > product.sellingPrice
      ? product.originalPrice - product.sellingPrice
      : 0;
  const inStock = product.stock > 0;
  const safeQty = Math.max(1, quantity);
  const itemSubtotal = product.sellingPrice * safeQty;

  const isFreeDelivery =
    settings.freeDeliveryEnabled === true &&
    settings.freeDeliveryThreshold > 0 &&
    itemSubtotal >= settings.freeDeliveryThreshold;

  const insideDhakaCharge = isFreeDelivery ? 0 : settings.deliveryChargeInsideDhaka;
  const outsideDhakaCharge = isFreeDelivery ? 0 : settings.deliveryChargeOutsideDhaka;
  const totalInsideDhaka = itemSubtotal + insideDhakaCharge;
  const totalOutsideDhaka = itemSubtotal + outsideDhakaCharge;

  const sizeVariants = useMemo(
    () => product.variants.filter((v) => v.type === 'size'),
    [product.variants]
  );
  const colorVariants = useMemo(
    () => product.variants.filter((v) => v.type === 'color'),
    [product.variants]
  );
  const editionVariants = useMemo(
    () => product.variants.filter((v) => v.type === 'edition'),
    [product.variants]
  );
  const hasSizeChart = supportsSizeChart(product.categorySlug);

  const primaryImage = product.images[0]?.url || '';
  const whatsappHref = buildWhatsAppUrl(
    isBn
      ? `হ্যালো, BazarMart BD! আমি "${displayName}" (SKU: ${product.sku}, মূল্য: ${formatBDT(product.sellingPrice)}) সম্পর্কে জানতে চাই।`
      : `Hello, BazarMart BD! I have a question about "${displayName}" (SKU: ${product.sku}, Price: ${formatBDT(product.sellingPrice)}).`
  );

  // Always seed with the complete summary whenever opened or product changes (subscribers only)
  useEffect(() => {
    if (!open || !hasActiveSub) return;
    if (timerRef.current) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const initialTurn: ChatTurn = {
      id: `init-${product.id}`,
      topic: 'all',
      userLabel: isBn ? 'এই পণ্যের দাম, সাইজ ও সব তথ্য দেখান' : 'Show price, size & full product info',
    };

    if (prefersReduced) {
      setThinking(false);
      setTurns([initialTurn]);
      return;
    }

    setTurns([]);
    setThinking(true);
    timerRef.current = window.setTimeout(() => {
      setThinking(false);
      setTurns([initialTurn]);
      timerRef.current = null;
    }, 240);

    return () => {
      if (timerRef.current) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [open, product.id, hasActiveSub]);

  // Keep body scroll locked and handle Escape cleanly while open
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  // Auto-scroll to latest preset answer
  useEffect(() => {
    if (!open || turns.length === 0) return;
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [turns, thinking, open]);

  if (!open) return null;

  const getTopicPromptLabel = (topic: ProductAiTopic): string => {
    switch (topic) {
      case 'price_delivery':
        return isBn ? 'দাম ও ডেলিভারি খরচ দেখান' : 'Show price & delivery cost';
      case 'size_variants':
        return isBn ? 'সাইজ ও ভ্যারিয়েন্ট তথ্য দেখান' : 'Show size & variant info';
      case 'specs_features':
        return isBn ? 'স্টক, ফিচার ও বিবরণ দেখান' : 'Show stock, specs & details';
      case 'returns_cod':
        return isBn ? 'রিটার্ন ও অর্ডারের নিয়ম দেখান' : 'Show return & COD policy';
      case 'all':
      default:
        return isBn ? 'এই পণ্যের দাম, সাইজ ও সব তথ্য দেখান' : 'Show price, size & full product info';
    }
  };

  const handleSelectTopic = (topic: ProductAiTopic) => {
    if (thinking) return;
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const nextTurn: ChatTurn = {
      id: `${topic}-${Date.now()}`,
      topic,
      userLabel: getTopicPromptLabel(topic),
    };

    if (prefersReduced) {
      setTurns((prev) => [...prev.slice(-5), nextTurn]);
      return;
    }

    setThinking(true);
    if (timerRef.current) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => {
      setThinking(false);
      setTurns((prev) => [...prev.slice(-5), nextTurn]);
      timerRef.current = null;
    }, 180);
  };

  const renderPriceSection = () => (
    <div className="space-y-2">
      <div className="flex items-center gap-1.5 text-[12px] font-extrabold text-[#0B192C] dark:text-slate-100">
        <Banknote className="w-4 h-4 text-[#0B5FD7] dark:text-[#60A5FA] shrink-0" />
        <span>{isBn ? 'দাম ও ডেলিভারি হিসাব' : 'Price & Delivery Breakdown'}</span>
      </div>
      <div className="divide-y divide-slate-100 dark:divide-slate-700/70 text-[12.5px]">
        <div className="py-1.5 flex items-center justify-between gap-2">
          <span className="text-slate-600 dark:text-slate-300">{isBn ? 'বিক্রয় মূল্য' : 'Selling Price'}</span>
          <div className="flex items-baseline gap-1.5 tabular-nums">
            <strong className="text-[14px] font-extrabold text-[#B12704] dark:text-[#FDA4AF]">
              {formatBDT(product.sellingPrice)}
            </strong>
            {product.originalPrice && product.originalPrice > product.sellingPrice && (
              <span className="text-[11px] text-slate-400 line-through">
                {formatBDT(product.originalPrice)}
              </span>
            )}
            {discount > 0 && (
              <span className="text-[11px] font-bold text-[#CC0C39] dark:text-[#FB7185]">
                (-{discount}%)
              </span>
            )}
          </div>
        </div>
        {saveAmount > 0 && (
          <div className="py-1.5 flex items-center justify-between gap-2">
            <span className="text-slate-600 dark:text-slate-300">{isBn ? 'সাশ্রয় (প্রতি পিস)' : 'You Save (per item)'}</span>
            <span className="font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
              {formatBDT(saveAmount)}
            </span>
          </div>
        )}
        <div className="py-1.5 flex items-center justify-between gap-2">
          <span className="text-slate-600 dark:text-slate-300">
            {isBn ? `ঢাকার ভিতরে (${product.deliveryEstimateDhaka || '১–২ দিন'})` : `Inside Dhaka (${product.deliveryEstimateDhaka || '1–2 days'})`}
          </span>
          <span className="font-bold text-[#0B192C] dark:text-slate-100 tabular-nums">
            {insideDhakaCharge === 0 ? (isBn ? 'ফ্রি' : 'Free') : formatBDT(insideDhakaCharge)}
          </span>
        </div>
        <div className="py-1.5 flex items-center justify-between gap-2">
          <span className="text-slate-600 dark:text-slate-300">
            {isBn ? `ঢাকার বাইরে (${product.deliveryEstimateOutside || '৩–৫ দিন'})` : `Outside Dhaka (${product.deliveryEstimateOutside || '3–5 days'})`}
          </span>
          <span className="font-bold text-[#0B192C] dark:text-slate-100 tabular-nums">
            {outsideDhakaCharge === 0 ? (isBn ? 'ফ্রি' : 'Free') : formatBDT(outsideDhakaCharge)}
          </span>
        </div>
        <div className="py-1.5 flex items-center justify-between gap-2 text-[12px]">
          <span className="text-slate-600 dark:text-slate-300">
            {isBn
              ? `মোট আনুমানিক (${safeQty} পিস · ঢাকা)`
              : `Est. Total (${safeQty}× · Dhaka)`}
          </span>
          <span className="font-extrabold text-[#0B5FD7] dark:text-[#60A5FA] tabular-nums">
            {formatBDT(totalInsideDhaka)}
          </span>
        </div>
        <div className="py-1.5 flex items-center justify-between gap-2 text-[12px]">
          <span className="text-slate-600 dark:text-slate-300">
            {isBn
              ? `মোট আনুমানিক (${safeQty} পিস · ঢাকার বাইরে)`
              : `Est. Total (${safeQty}× · Outside)`}
          </span>
          <span className="font-extrabold text-[#0B5FD7] dark:text-[#60A5FA] tabular-nums">
            {formatBDT(totalOutsideDhaka)}
          </span>
        </div>
      </div>
      {settings.freeDeliveryEnabled === true && settings.freeDeliveryThreshold > 0 && !isFreeDelivery && (
        <p className="text-[11px] text-emerald-700 dark:text-emerald-400">
          {isBn
            ? `${formatBDT(settings.freeDeliveryThreshold)} বা তার বেশি অর্ডারে ফ্রি ডেলিভারি পাওয়া যাবে।`
            : `Free delivery is available on orders of ${formatBDT(settings.freeDeliveryThreshold)} or more.`}
        </p>
      )}
    </div>
  );

  const renderSizeSection = () => (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-[12px] font-extrabold text-[#0B192C] dark:text-slate-100">
          <Ruler className="w-4 h-4 text-[#0B5FD7] dark:text-[#60A5FA] shrink-0" />
          <span>{isBn ? 'সাইজ ও ভ্যারিয়েন্ট তথ্য' : 'Size & Variant Information'}</span>
        </div>
        {hasSizeChart && onOpenSizeChart && (
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenSizeChart();
            }}
            className="text-[11px] font-bold text-[#0B5FD7] dark:text-[#60A5FA] hover:underline cursor-pointer"
          >
            {isBn ? 'সাইজ চার্ট দেখুন' : 'Open Size Chart'}
          </button>
        )}
      </div>

      {product.variants.length > 0 ? (
        <div className="space-y-2 text-[12.5px]">
          {sizeVariants.length > 0 && (
            <div>
              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                {isBn ? 'উপলব্ধ সাইজ:' : 'Available Sizes:'}
              </p>
              <p className="font-bold text-[#0B192C] dark:text-slate-100">
                {sizeVariants.map((v) => v.label).join(' · ')}
              </p>
            </div>
          )}
          {colorVariants.length > 0 && (
            <div>
              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                {isBn ? 'উপলব্ধ কালার:' : 'Available Colors:'}
              </p>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                {colorVariants.map((v) => (
                  <span key={v.id} className="inline-flex items-center gap-1.5 font-semibold text-[#0B192C] dark:text-slate-100">
                    {v.hex && (
                      <span
                        className="w-2.5 h-2.5 rounded-full border border-black/20 dark:border-white/30 shrink-0"
                        style={{ backgroundColor: v.hex }}
                        aria-hidden="true"
                      />
                    )}
                    <span>{v.label}</span>
                  </span>
                ))}
              </div>
            </div>
          )}
          {editionVariants.length > 0 && (
            <div>
              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                {isBn ? 'অন্যান্য অপশন:' : 'Other Options:'}
              </p>
              <p className="font-bold text-[#0B192C] dark:text-slate-100">
                {editionVariants.map((v) => v.label).join(' · ')}
              </p>
            </div>
          )}
          {selectedVariantLabel && (
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {isBn
                ? `আপনার বর্তমান নির্বাচিত অপশন: ${selectedVariantLabel}`
                : `Currently selected option: ${selectedVariantLabel}`}
            </p>
          )}
        </div>
      ) : (
        <p className="text-[12.5px] text-slate-600 dark:text-slate-300 leading-relaxed">
          {isBn
            ? 'এই পণ্যটির আলাদা সাইজ বা কালার অপশন তালিকাভুক্ত নেই — এটি স্ট্যান্ডার্ড সিঙ্গেল ভ্যারিয়েন্ট হিসেবে পাওয়া যাচ্ছে। সঠিক মাপ জানতে চাইলে অর্ডারের আগে হোয়াটসঅ্যাপে আমাদের টিমকে জিজ্ঞাসা করতে পারেন।'
            : 'No separate size or color variants are listed for this product — it is offered as a standard single variant. For exact measurements, message our team on WhatsApp before ordering.'}
        </p>
      )}
    </div>
  );

  const renderSpecsSection = () => (
    <div className="space-y-2.5">
      <div className="flex items-center gap-1.5 text-[12px] font-extrabold text-[#0B192C] dark:text-slate-100">
        <ListChecks className="w-4 h-4 text-[#0B5FD7] dark:text-[#60A5FA] shrink-0" />
        <span>{isBn ? 'পণ্যের বিবরণ, স্টক ও ফিচার' : 'Description, Stock & Specs'}</span>
      </div>

      <div className="text-[12px] text-slate-600 dark:text-slate-300 flex flex-wrap items-center gap-x-2 gap-y-1">
        <span>
          {isBn ? 'স্টক:' : 'Stock:'}{' '}
          <strong className={inStock ? 'text-emerald-700 dark:text-emerald-400' : 'text-[#CC0C39] dark:text-[#FB7185]'}>
            {inStock
              ? isBn
                ? `উপলব্ধ (${product.stock}টি)`
                : `In Stock (${product.stock})`
              : isBn
              ? 'স্টক শেষ'
              : 'Out of Stock'}
          </strong>
        </span>
        <span aria-hidden="true">·</span>
        <span>{isBn ? 'ব্র্যান্ড:' : 'Brand:'} <strong className="text-[#0B192C] dark:text-slate-100">{product.brand}</strong></span>
        <span aria-hidden="true">·</span>
        <span>SKU: <strong className="font-mono text-[#0B192C] dark:text-slate-100">{product.sku}</strong></span>
      </div>

      {((product.reviewCount ?? 0) > 0 || (product.orderCount ?? 0) > 0) && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px]">
          {(product.reviewCount ?? 0) > 0 && (
            <span className="inline-flex items-center gap-1 text-[#0B192C] dark:text-slate-100 font-bold tabular-nums">
              <Star className="w-3.5 h-3.5 text-[#F59E0B]" fill="currentColor" />
              <span>{(product.ratingAverage ?? 0).toFixed(1)}</span>
              <span className="text-slate-500 dark:text-slate-400 font-normal">
                ({isBn ? `${product.reviewCount}টি রিভিউ` : `${product.reviewCount} reviews`})
              </span>
            </span>
          )}
          {(product.orderCount ?? 0) > 0 && (
            <span className="text-[#0B5FD7] dark:text-[#60A5FA] font-semibold tabular-nums">
              {isBn ? `${product.orderCount}টি অর্ডার সম্পন্ন` : `${product.orderCount} orders placed`}
            </span>
          )}
        </div>
      )}

      {displayDesc && (
        <div className="space-y-1">
          <p className="text-[12.5px] text-slate-700 dark:text-slate-200 leading-relaxed whitespace-pre-line">
            {displayDesc}
          </p>
          {bnMissing && (
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              এই পণ্যের বাংলা বিবরণ এখনো যুক্ত করা হয়নি — ইংরেজি তথ্য দেখানো হচ্ছে।
            </p>
          )}
        </div>
      )}

      {product.features && product.features.length > 0 && (
        <ul className="space-y-1 pt-0.5">
          {product.features.slice(0, 6).map((feat, i) => (
            <li key={i} className="flex items-start gap-2 text-[12px] text-slate-700 dark:text-slate-200">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
              <span>{feat}</span>
            </li>
          ))}
        </ul>
      )}

      {product.specs && product.specs.length > 0 && (
        <div className="divide-y divide-slate-100 dark:divide-slate-700/70 pt-1 text-[12px]">
          {product.specs.slice(0, 8).map((spec, i) => (
            <div key={i} className="py-1.5 flex items-start justify-between gap-4">
              <span className="text-slate-500 dark:text-slate-400 shrink-0">{spec.label}</span>
              <span className="text-right font-semibold text-[#0B192C] dark:text-slate-100">{spec.value}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );

  const renderReturnsSection = () => (
    <div className="space-y-2 text-[12.5px]">
      <div className="flex items-center gap-1.5 text-[12px] font-extrabold text-[#0B192C] dark:text-slate-100">
        <RefreshCcw className="w-4 h-4 text-[#0B5FD7] dark:text-[#60A5FA] shrink-0" />
        <span>{isBn ? 'অর্ডার, পেমেন্ট ও রিটার্ন নিয়ম' : 'Order, Payment & Return Policy'}</span>
      </div>
      <ul className="space-y-1.5 text-slate-700 dark:text-slate-200">
        <li className="flex items-start gap-2">
          <Banknote className="w-3.5 h-3.5 text-amber-600 dark:text-[#FFD24C] shrink-0 mt-0.5" />
          <span>
            {isBn
              ? 'ক্যাশ অন ডেলিভারি (COD): পণ্য হাতে পেয়ে দেখে মূল্য পরিশোধ করার সুবিধা।'
              : 'Cash on Delivery (COD): Inspect your parcel and pay upon delivery.'}
          </span>
        </li>
        <li className="flex items-start gap-2">
          <Truck className="w-3.5 h-3.5 text-[#0B5FD7] dark:text-[#60A5FA] shrink-0 mt-0.5" />
          <span>
            {isBn
              ? `ডেলিভারি সময়: ঢাকায় ${product.deliveryEstimateDhaka || '১–২ দিন'}, ঢাকার বাইরে ${product.deliveryEstimateOutside || '৩–৫ দিন'}।`
              : `Estimated Delivery: ${product.deliveryEstimateDhaka || '1–2 days'} inside Dhaka, ${product.deliveryEstimateOutside || '3–5 days'} outside Dhaka.`}
          </span>
        </li>
        <li className="flex items-start gap-2">
          <Package className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
          <span>
            {isBn
              ? `রিটার্ন সুবিধা: পণ্য পাওয়ার ${product.returnWindowDays || settings.defaultReturnDays || 7} দিনের মধ্যে ত্রুটি বা ভিন্ন পণ্যের ক্ষেত্রে রিটার্ন/এক্সচেঞ্জ আবেদন করা যাবে।`
              : `Return Window: Request a return or exchange within ${product.returnWindowDays || settings.defaultReturnDays || 7} days for damaged or mismatched items.`}
          </span>
        </li>
        <li className="flex items-start gap-2">
          <ShieldCheck className="w-3.5 h-3.5 text-[#0B5FD7] dark:text-[#60A5FA] shrink-0 mt-0.5" />
          <span>
            {isBn
              ? 'অর্ডার পাঠানোর আগে আমাদের টিম ফোন বা হোয়াটসঅ্যাপে অর্ডারটি নিশ্চিত করে।'
              : 'Our support team confirms every order by phone or WhatsApp before dispatch.'}
          </span>
        </li>
      </ul>
    </div>
  );

  const renderTurnContent = (topic: ProductAiTopic) => {
    if (topic === 'price_delivery') return renderPriceSection();
    if (topic === 'size_variants') return renderSizeSection();
    if (topic === 'specs_features') return renderSpecsSection();
    if (topic === 'returns_cod') return renderReturnsSection();
    return (
      <div className="space-y-4">
        <p className="text-[12.5px] text-slate-700 dark:text-slate-200 leading-relaxed">
          {isBn
            ? `**${displayName}** সম্পর্কে যাচাইকৃত সম্পূর্ণ তথ্য নিচে সাজিয়ে দেওয়া হলো:`
                .replace(/\*\*/g, '')
            : `Here is the verified summary for ${displayName}:`}
        </p>
        {renderPriceSection()}
        <div className="border-t border-slate-100 dark:border-slate-700/70 pt-3.5">
          {renderSizeSection()}
        </div>
        <div className="border-t border-slate-100 dark:border-slate-700/70 pt-3.5">
          {renderSpecsSection()}
        </div>
        <div className="border-t border-slate-100 dark:border-slate-700/70 pt-3.5">
          {renderReturnsSection()}
        </div>
      </div>
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={isBn ? 'AI প্রোডাক্ট গাইড' : 'AI Product Guide'}
    >
      <div
        className="fixed inset-0 bg-[#040E1F]/65 backdrop-blur-[2px] animate-backdrop-in"
        onClick={onClose}
      />

      <div className="relative w-full sm:max-w-lg max-h-[90vh] sm:max-h-[85vh] bg-white dark:bg-[#0B1628] rounded-t-3xl sm:rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-700/80 flex flex-col overflow-hidden animate-modal-in">
        {/* Header */}
        <div className="px-4 py-3.5 bg-gradient-to-r from-[#07162E] to-[#0B3C8C] text-white flex items-center gap-3 shrink-0">
          {primaryImage ? (
            <img
              src={primaryImage}
              alt={displayName}
              className="w-10 h-10 rounded-lg object-cover border border-white/20 shrink-0 bg-white/10"
            />
          ) : (
            <span className="w-10 h-10 rounded-lg bg-white/15 flex items-center justify-center shrink-0">
              <Bot className="w-5 h-5 text-[#FFD24C]" />
            </span>
          )}
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-[#FFD24C] shrink-0" />
              <p className="text-[12.5px] font-extrabold tracking-tight truncate">
                {isBn ? 'AI প্রোডাক্ট অ্যাসিস্ট্যান্ট' : 'AI Product Assistant'}
              </p>
            </div>
            <p className="text-[11px] text-blue-100/90 truncate">{displayName}</p>
          </div>
          <ProductLangToggle value={productLang} onChange={onChangeLang} />
          <button
            type="button"
            onClick={onClose}
            aria-label={isBn ? 'বন্ধ করুন' : 'Close'}
            className="w-8 h-8 rounded-full bg-white/12 hover:bg-white/22 text-white flex items-center justify-center shrink-0 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {!hasActiveSub ? (
          /* Free Plan Upgrade Gate */
          <div className="flex-1 overflow-y-auto px-5 py-6 bg-[#F7F9FC] dark:bg-[#071120] flex flex-col justify-between gap-5">
            <div className="space-y-4 text-center">
              <div className="relative mx-auto w-16 h-16 rounded-2xl animate-sub-gradient flex items-center justify-center text-white shadow-lg">
                <Lock className="w-7 h-7" />
              </div>

              <div className="space-y-1.5">
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#B45309] dark:text-[#FCD34D]">
                  {isBn ? 'ফ্রি প্ল্যানে লকড' : 'Locked on Free Plan'}
                </p>
                <h3 className="text-xl font-extrabold text-[#0F172A] dark:text-white leading-snug">
                  {isBn
                    ? 'AI প্রোডাক্ট অ্যাসিস্ট্যান্ট ব্যবহার করতে আপগ্রেড করুন'
                    : 'Upgrade to unlock the AI Product Assistant'}
                </h3>
                <p className="text-[13px] text-slate-600 dark:text-slate-300 leading-relaxed max-w-sm mx-auto">
                  {isBn
                    ? 'ফ্রি প্ল্যানে AI-কে প্রশ্ন করার সুবিধা বন্ধ আছে। সাবস্ক্রিপশন নিলে যেকোনো পণ্যের দাম, সাইজ ও সম্পূর্ণ বিবরণ জানার পাশাপাশি সব ই-বুক ও PDF আনলিমিটেড পড়তে পারবেন।'
                    : 'Asking AI is unavailable on the Free plan. Subscribe to get instant product answers plus unlimited access to all eBooks and PDFs.'}
                </p>
              </div>

              {hasPendingSub && subRecord && (
                <div className="rounded-xl border border-amber-300 dark:border-amber-500/40 bg-amber-50 dark:bg-amber-950/35 px-4 py-3 text-left text-[12px] text-amber-900 dark:text-amber-200">
                  <p className="font-extrabold">
                    {isBn ? 'আপনার সাবস্ক্রিপশন রিকোয়েস্ট ভেরিফিকেশনে আছে' : 'Subscription request pending verification'}
                  </p>
                  <p className="mt-0.5 font-mono text-[11px] opacity-90">
                    {isBn ? 'রেফারেন্স আইডি:' : 'Reference:'} {subRecord.referenceId}
                  </p>
                </div>
              )}

              <div className="rounded-2xl bg-white dark:bg-[#0F1F38] border border-slate-200 dark:border-slate-700/80 p-4 text-left space-y-2.5 shadow-sm">
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  {isBn ? 'সাবস্ক্রাইব করলে যা পাবেন' : 'Included with Subscription'}
                </p>
                <ul className="space-y-2 text-[12.5px] text-slate-700 dark:text-slate-200">
                  {[
                    isBn
                      ? 'যেকোনো পণ্যের দাম, ডেলিভারি ও সাইজ সম্পর্কে AI গাইড'
                      : 'Instant AI guide for any product price, delivery & size',
                    isBn
                      ? 'সকল ই-বুক ও PDF আনলিমিটেড রিডিং অ্যাক্সেস'
                      : 'Unlimited reading across all eBooks and PDFs',
                    isBn
                      ? '১ মাস ৳৩৫০ · ৬ মাস ৳২৮০/মাস (২০% সেভ) · ১ বছর ৳২৪৫/মাস (৩০% সেভ)'
                      : '1 Month ৳350 · 6 Months ৳280/mo (20% off) · 1 Year ৳245/mo (30% off)',
                    isBn
                      ? 'বিকাশ, নগদ, রকেট, ভিসা/মাস্টারকার্ড ও ক্রিপ্টো পেমেন্ট সাপোর্ট'
                      : 'bKash, Nagad, Rocket, Visa/Mastercard & Crypto ready',
                  ].map((item, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="space-y-2.5 pt-2">
              <button
                type="button"
                data-testid="ai-upgrade-cta-btn"
                onClick={() => {
                  onClose();
                  navigate('/subscription');
                }}
                className="w-full h-12 px-5 rounded-xl sub-gloss-btn text-white text-sm font-extrabold inline-flex items-center justify-center gap-2 shadow-lg cursor-pointer"
              >
                <Crown className="w-4 h-4" />
                <span>{isBn ? 'সাবস্ক্রিপশন প্ল্যান দেখুন ও আপগ্রেড করুন' : 'View Plans & Upgrade Now'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>

              <a
                href={whatsappHref}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full h-10 px-4 rounded-xl bg-white dark:bg-[#0F1F38] border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold inline-flex items-center justify-center gap-2 hover:border-[#25D366] transition-colors"
              >
                <SocialIcon id="whatsapp" className="w-3.5 h-3.5 text-[#25D366] shrink-0" />
                <span>{isBn ? 'হোয়াটসঅ্যাপে সাহায্য নিন' : 'Need help? Chat on WhatsApp'}</span>
              </a>
            </div>
          </div>
        ) : (
          <>
            {/* Scrollable Answer Feed */}
            <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4 bg-[#F7F9FC] dark:bg-[#071120]">
              {turns.map((turn) => (
            <div key={turn.id} className="space-y-2.5">
              {/* Preset User Tap Bubble */}
              <div className="flex justify-end">
                <div className="max-w-[85%] rounded-2xl rounded-br-sm bg-[#0B5FD7] text-white px-3.5 py-2 text-[12px] font-semibold shadow-sm">
                  {getTopicPromptLabel(turn.topic)}
                </div>
              </div>

              {/* Assistant Verified Response Card */}
              <div className="flex items-start gap-2.5">
                <span className="w-7 h-7 rounded-full bg-[#07162E] dark:bg-[#1E3A8A] text-[#FFD24C] flex items-center justify-center shrink-0 mt-0.5 shadow-sm">
                  <Sparkles className="w-3.5 h-3.5" />
                </span>
                <div className="flex-1 min-w-0 rounded-2xl rounded-tl-sm bg-white dark:bg-[#0F1F38] border border-slate-200 dark:border-slate-700/80 p-3.5 shadow-sm">
                  {renderTurnContent(turn.topic)}
                </div>
              </div>
            </div>
          ))}

          {thinking && (
            <div className="flex items-center gap-2.5">
              <span className="w-7 h-7 rounded-full bg-[#07162E] dark:bg-[#1E3A8A] text-[#FFD24C] flex items-center justify-center shrink-0">
                <Sparkles className="w-3.5 h-3.5 animate-pulse" />
              </span>
              <div className="rounded-2xl rounded-tl-sm bg-white dark:bg-[#0F1F38] border border-slate-200 dark:border-slate-700/80 px-3.5 py-2.5 text-[12px] text-slate-600 dark:text-slate-300 flex items-center gap-2">
                <span>{isBn ? 'পণ্যের তথ্য সাজানো হচ্ছে...' : 'Checking product details...'}</span>
              </div>
            </div>
          )}

          <div ref={scrollEndRef} />
        </div>

        {/* One-Tap Topic Buttons (Strictly NO Free-Text Input!) */}
        <div className="shrink-0 bg-white dark:bg-[#0B1628] border-t border-slate-200 dark:border-slate-700/80 px-4 pt-3 pb-4 space-y-3">
          <div className="flex flex-wrap gap-1.5" role="group" aria-label={isBn ? 'তথ্য নির্বাচন করুন' : 'Choose a product topic'}>
            {TOPIC_BUTTONS.map((btn) => (
              <button
                key={btn.id}
                type="button"
                disabled={thinking}
                onClick={() => handleSelectTopic(btn.id)}
                data-testid={`ai-topic-${btn.id}`}
                className="px-3 py-1.5 rounded-lg text-[11.5px] font-bold bg-[#EFF4FB] dark:bg-white/[0.07] hover:bg-[#0B5FD7] hover:text-white dark:hover:bg-[#0B5FD7] text-[#0B357A] dark:text-slate-100 border border-[#D4E2F7] dark:border-white/10 disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
              >
                {isBn ? btn.bn : btn.en}
              </button>
            ))}
          </div>

          <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
            {isBn
              ? 'সঠিক তথ্য নিশ্চিত করতে নিজস্ব প্রশ্ন টাইপ করা বন্ধ রাখা হয়েছে — উপরের বাটনে ক্লিক করে সব জানুন।'
              : 'Custom typing is disabled for verified accuracy — tap any button above to view product details.'}
          </p>

          <div className="flex items-stretch gap-2">
            {onAddToCart && (
              <button
                type="button"
                disabled={!inStock}
                onClick={() => {
                  onClose();
                  onAddToCart();
                }}
                className="flex-1 h-10 px-4 rounded-xl btn-bm-gold disabled:bg-slate-200 disabled:text-slate-500 disabled:shadow-none text-[12.5px] font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <ShoppingCart className="w-3.5 h-3.5" />
                <span>
                  {!inStock
                    ? isBn
                      ? 'স্টক শেষ'
                      : 'Out of Stock'
                    : isBn
                    ? 'কার্টে যোগ করুন'
                    : 'Add to Cart'}
                </span>
              </button>
            )}
            <a
              href={whatsappHref}
              target="_blank"
              rel="noopener noreferrer"
              className="h-10 px-3.5 rounded-xl bg-[#25D366] hover:bg-[#1EBE5B] text-white text-[12px] font-bold inline-flex items-center justify-center gap-1.5 shrink-0 transition-colors"
            >
              <SocialIcon id="whatsapp" className="w-3.5 h-3.5 shrink-0" />
              <span>{isBn ? 'হোয়াটসঅ্যাপ' : 'WhatsApp'}</span>
            </a>
          </div>
        </div>
          </>
        )}
      </div>
    </div>
  );
};
