import React, { useState } from 'react';
import { Check, Eye, Heart, Scale, ShoppingCart } from 'lucide-react';
import type { PublicProduct } from '../types/commerce';
import { ProductVisual } from './ProductVisual';
import { StarRating } from './StarRating';
import { toggleCompareProduct, useCompareIds } from './CompareBar';
import { useStore } from '../context/StoreContext';
import { useLanguage } from '../context/LanguageContext';
import { calculateDiscountPercent, formatBDT } from '../utils/commerce';
import { getLocalizedProductName } from '../utils/aiDraftPricing';

interface ProductCardProps {
  product: PublicProduct;
  campaignBadge?: string;
  showNewBadge?: boolean;
}

function getDealLabel(
  tags: PublicProduct['tags'],
  labels: { hotSeller: string; topDeal: string; newArrival: string; featured: string }
): { label: string; style: string } | null {
  if (tags.includes('bestseller')) {
    return { label: labels.hotSeller, style: 'bg-gradient-to-r from-[#FFC83D] to-[#FFA200] text-[#07162E]' };
  }
  if (tags.includes('deal')) {
    return { label: labels.topDeal, style: 'bg-gradient-to-r from-[#F97316] to-[#EA580C] text-white' };
  }
  if (tags.includes('new')) {
    return { label: labels.newArrival, style: 'bg-gradient-to-r from-[#0A2247] to-[#113970] text-white' };
  }
  if (tags.includes('featured')) {
    return { label: labels.featured, style: 'bg-gradient-to-r from-[#0B5FD7] to-[#1D4ED8] text-white' };
  }
  return null;
}

export const ProductCard: React.FC<ProductCardProps> = ({
  product,
  campaignBadge,
  showNewBadge = false,
}) => {
  const { navigate, addToCart, toggleWishlist, isWishlisted, openQuickView, showToast } = useStore();
  const { t, lang } = useLanguage();
  const compareIds = useCompareIds();
  const [justAdded, setJustAdded] = useState(false);
  const [heartPop, setHeartPop] = useState(false);

  const discount = calculateDiscountPercent(product.sellingPrice, product.originalPrice);
  const saveAmount =
    product.originalPrice && product.originalPrice > product.sellingPrice
      ? Math.round(product.originalPrice - product.sellingPrice)
      : 0;
  const dealTag = getDealLabel(product.tags, t.common);
  const wished = isWishlisted(product.id);
  const compared = compareIds.includes(product.id);
  const inStock = product.stock > 0;
  const displayName = getLocalizedProductName(product, lang);
  const primaryImage = product.images[0];
  const defaultVariant = product.variants[0];

  const handleToggleWishlist = (e: React.MouseEvent) => {
    e.stopPropagation();
    setHeartPop(false);
    window.requestAnimationFrame(() => setHeartPop(true));
    window.setTimeout(() => setHeartPop(false), 340);
    toggleWishlist(product.id, displayName);
  };

  const handleAdd = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!inStock) return;
    addToCart({
      productId: product.id,
      variantId: defaultVariant?.id,
      variantLabel: defaultVariant?.label,
      quantity: 1,
      name: displayName,
      sellingPrice: product.sellingPrice,
      originalPrice: product.originalPrice,
      imageUrl: primaryImage?.url || '',
      imageAlt: primaryImage?.alt || displayName,
      slug: product.slug,
      maxStock: product.stock,
      svgKind: primaryImage?.svgKind,
      variantStyle: primaryImage?.variantStyle,
    });
    setJustAdded(true);
    window.setTimeout(() => setJustAdded(false), 1200);
  };

  return (
    <article className="group bg-white rounded-2xl border border-[#E2E8F0] hover:border-[#60A5FA]/70 shadow-[0_2px_10px_rgba(7,22,46,0.04)] hover:shadow-[0_14px_32px_rgba(11,45,92,0.12)] transition-all duration-200 flex flex-col h-full overflow-hidden hover:-translate-y-0.5">
      {/* Image Zone */}
      <div className="relative aspect-[4/3] w-full bg-[#F1F5F9] overflow-hidden">
        <button
          type="button"
          onClick={() => navigate(`/product/${product.slug}`)}
          aria-label={`View details for ${displayName}`}
          className="w-full h-full block text-left relative"
        >
          <ProductVisual
            image={primaryImage}
            alt={displayName}
            className="w-full h-full"
            imgClassName="group-hover:scale-105 transition-transform duration-300"
          />
          {product.images.length > 1 && product.images[1]?.url && (
            <div className="hidden md:block absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-300 pointer-events-none">
              <ProductVisual
                image={product.images[1]}
                alt={`${displayName} alternate view`}
                className="w-full h-full"
                imgClassName="scale-100 group-hover:scale-105 transition-transform duration-500"
              />
            </div>
          )}
        </button>

        {/* Top-left Genuine Discount, Campaign & Tag Badges */}
        <div className="absolute top-2.5 left-2.5 flex flex-col items-start gap-1.5 pointer-events-none">
          {discount > 0 && (
            <span className="bg-gradient-to-r from-[#E11D48] to-[#BE123C] text-white text-[11px] font-extrabold px-2.5 py-0.5 rounded-md shadow-sm tabular-nums tracking-tight">
              -{discount}%
            </span>
          )}
          {campaignBadge ? (
            <span className="bg-[#07162E]/92 text-[#FFD24C] text-[11px] font-bold tracking-wide px-2 py-0.5 rounded-md shadow-sm max-w-[140px] truncate backdrop-blur-sm">
              {campaignBadge}
            </span>
          ) : dealTag ? (
            <span
              className={`${dealTag.style} text-[11px] font-bold tracking-wide px-2 py-0.5 rounded-md shadow-sm`}
            >
              {dealTag.label}
            </span>
          ) : showNewBadge ? (
            <span className="bg-gradient-to-r from-[#0A2247] to-[#113970] text-white text-[11px] font-bold tracking-wide px-2 py-0.5 rounded-md shadow-sm">
              {t.common.newArrival}
            </span>
          ) : null}
        </div>

        {/* Quick Icon Actions */}
        <div className="absolute top-2 right-2 flex flex-col gap-1.5">
          <button
            type="button"
            onClick={handleToggleWishlist}
            aria-label={
              wished
                ? lang === 'bn'
                  ? `উইশলিস্ট থেকে ${displayName} সরান`
                  : `Remove ${displayName} from wishlist`
                : lang === 'bn'
                  ? `উইশলিস্টে ${displayName} যোগ করুন`
                  : `Save ${displayName} to wishlist`
            }
            className={`w-8 h-8 rounded-full flex items-center justify-center border shadow-sm transition-all btn-press cursor-pointer ${
              wished
                ? 'bg-gradient-to-br from-[#E11D48] to-[#BE123C] border-[#BE123C] text-white'
                : 'bg-white/95 border-[#E2E8F0] text-[#334155] hover:text-[#E11D48] hover:border-[#FDA4AF]'
            }`}
          >
            <Heart
              className={`w-4 h-4 ${heartPop ? 'animate-heart-pop' : ''}`}
              fill={wished ? 'currentColor' : 'none'}
            />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              openQuickView(product);
            }}
            aria-label={lang === 'bn' ? `দ্রুত দেখুন: ${displayName}` : `Quick view ${displayName}`}
            className="w-8 h-8 rounded-full bg-white/95 border border-[#E2E8F0] text-[#334155] hover:text-[#0B5FD7] hover:border-[#60A5FA] flex items-center justify-center shadow-sm transition-all opacity-100 md:opacity-0 md:group-hover:opacity-100 focus:opacity-100 btn-press cursor-pointer"
          >
            <Eye className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              toggleCompareProduct(product.id, displayName, showToast, lang);
            }}
            aria-label={
              compared
                ? lang === 'bn'
                  ? `তুলনা থেকে ${displayName} সরান`
                  : `Remove ${displayName} from compare`
                : lang === 'bn'
                  ? `তুলনায় ${displayName} যোগ করুন`
                  : `Compare ${displayName}`
            }
            aria-pressed={compared}
            className={`hidden sm:flex w-8 h-8 rounded-full border items-center justify-center shadow-sm transition-all btn-press cursor-pointer ${
              compared
                ? 'bg-[#07162E] border-[#07162E] text-[#FFD24C] opacity-100'
                : 'bg-white/95 border-[#E2E8F0] text-[#334155] hover:text-[#07162E] hover:border-[#0B5FD7] opacity-0 group-hover:opacity-100 focus:opacity-100'
            }`}
          >
            <Scale className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Subtle Cash on Delivery Ribbon */}
        <span className="hidden sm:inline-block absolute bottom-2 left-2.5 bg-[#FEF3C7]/95 text-[#92400E] text-[11px] font-bold px-2 py-0.5 rounded border border-[#FDE68A] pointer-events-none">
          {t.product.cashOnDelivery}
        </span>
      </div>

      {/* Metadata & Details */}
      <div className="p-3 sm:p-4 flex flex-col flex-1">
        <div className="flex items-center gap-1.5 text-[11px] text-[#526277] mb-1">
          <span className="truncate">{product.categoryName}</span>
          <span aria-hidden="true" className="hidden sm:inline">·</span>
          <span
            className={`hidden sm:inline shrink-0 font-semibold ${
              inStock ? 'text-[#047857]' : 'text-[#BE123C]'
            }`}
          >
            {inStock ? t.product.inStock : t.product.outOfStock}
          </span>
        </div>

        <h3 className="font-display text-[13.5px] sm:text-[15px] font-semibold text-[#0B192C] leading-snug line-clamp-2 mb-2 sm:mb-2.5">
          <a
            href={`/product/${product.slug}`}
            onClick={(e) => {
              e.preventDefault();
              navigate(`/product/${product.slug}`);
            }}
            className="hover:text-[#0B5FD7] transition-colors"
          >
            {displayName}
          </a>
        </h3>

        {((product.reviewCount || 0) > 0 || (product.orderCount || 0) > 0) && (
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] mb-2 tabular-nums">
            {(product.reviewCount || 0) > 0 && (
              <span className="inline-flex items-center gap-1">
                <StarRating value={product.ratingAverage || 0} size="xs" />
                <span className="font-bold text-[#0F172A]">
                  {(product.ratingAverage || 0).toFixed(1)}
                </span>
                <span className="text-[#64748B]">({product.reviewCount})</span>
              </span>
            )}
            {(product.orderCount || 0) > 0 && (
              <span className="text-[#0B5FD7] font-semibold">
                {lang === 'bn' ? `${product.orderCount}টি অর্ডার` : `${product.orderCount} sold`}
              </span>
            )}
          </div>
        )}

        <div className="mt-auto space-y-2.5">
          <div>
            <div className="flex flex-wrap items-baseline gap-1.5 sm:gap-2">
              <span className="text-[16px] sm:text-[19px] font-extrabold text-[#C81E3A] tabular-nums">
                {formatBDT(product.sellingPrice)}
              </span>
              {product.originalPrice && product.originalPrice > product.sellingPrice && (
                <span className="text-xs text-[#64748B] line-through tabular-nums">
                  {formatBDT(product.originalPrice)}
                </span>
              )}
            </div>
            {saveAmount > 0 && (
              <p className="text-[11px] font-semibold text-[#047857] tabular-nums mt-0.5">
                {t.product.saveAmount} {formatBDT(saveAmount)}
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto] gap-1.5 sm:gap-2">
            <button
              type="button"
              disabled={!inStock}
              onClick={handleAdd}
              className={`h-9 sm:h-10 px-3 rounded-xl disabled:bg-[#E2E8F0] disabled:text-[#64748B] disabled:border-transparent disabled:shadow-none disabled:cursor-not-allowed text-xs sm:text-[13px] font-extrabold flex items-center justify-center gap-1.5 transition-all whitespace-nowrap btn-press cursor-pointer ${
                justAdded
                  ? 'bg-[#047857] text-white shadow-sm'
                  : 'btn-bm-gold'
              }`}
            >
              {justAdded ? (
                <>
                  <Check className="w-4 h-4 shrink-0" />
                  <span>{t.common.added}</span>
                </>
              ) : (
                <>
                  <ShoppingCart className="w-4 h-4 shrink-0" />
                  <span>{inStock ? t.product.addToCart : t.product.outOfStock}</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => navigate(`/product/${product.slug}`)}
              className="hidden sm:flex h-10 px-3.5 rounded-xl border border-[#CBD5E1] hover:border-[#0B5FD7] hover:bg-[#EFF6FF] text-[#0B192C] hover:text-[#0B5FD7] text-xs font-semibold items-center justify-center transition-colors whitespace-nowrap btn-press cursor-pointer"
            >
              {t.product.details}
            </button>
          </div>
        </div>
      </div>
    </article>
  );
};

export const ProductCardSkeleton: React.FC = () => (
  <div
    aria-hidden="true"
    className="bg-white rounded-2xl border border-[#E2E8F0] flex flex-col h-full overflow-hidden animate-pulse"
  >
    <div className="aspect-[4/3] w-full bg-[#E5E7EB]" />
    <div className="p-2.5 sm:p-4 flex flex-col flex-1 gap-2.5">
      <div className="h-2.5 w-1/2 rounded bg-[#E5E7EB]" />
      <div className="space-y-1.5">
        <div className="h-3.5 w-full rounded bg-[#E5E7EB]" />
        <div className="h-3.5 w-3/4 rounded bg-[#E5E7EB]" />
      </div>
      <div className="mt-auto space-y-2.5 pt-2">
        <div className="h-5 w-1/3 rounded bg-[#E5E7EB]" />
        <div className="h-8 sm:h-9 w-full rounded-lg bg-[#E5E7EB]" />
      </div>
    </div>
  </div>
);
