import React, { useEffect, useState } from 'react';
import { ShoppingBag, X } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { useLanguage } from '../context/LanguageContext';
import { ProductVisual } from './ProductVisual';
import { calculateDiscountPercent, formatBDT } from '../utils/commerce';

export const QuickViewModal: React.FC = () => {
  const { quickViewProduct, openQuickView, addToCart, navigate } = useStore();
  const { t } = useLanguage();
  const [selectedVariantId, setSelectedVariantId] = useState<string | undefined>(undefined);

  useEffect(() => {
    if (quickViewProduct) {
      setSelectedVariantId(quickViewProduct.variants[0]?.id);
    }
  }, [quickViewProduct]);

  useEffect(() => {
    if (!quickViewProduct) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') openQuickView(null);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [quickViewProduct, openQuickView]);

  if (!quickViewProduct) return null;
  const discount = calculateDiscountPercent(
    quickViewProduct.sellingPrice,
    quickViewProduct.originalPrice
  );
  const selectedVariant = quickViewProduct.variants.find((v) => v.id === selectedVariantId);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Quick view: ${quickViewProduct.name}`}
    >
      <div
        className="fixed inset-0 bg-[#0B1F3A]/55 backdrop-blur-[2px]"
        onClick={() => openQuickView(null)}
      />
      <div className="relative bg-white rounded-2xl max-w-3xl w-full shadow-2xl overflow-hidden grid grid-cols-1 md:grid-cols-2 border border-[#E2E8F0]">
        <button
          type="button"
          onClick={() => openQuickView(null)}
          aria-label={t.quickView.close}
          className="absolute top-3 right-3 z-10 w-9 h-9 rounded-full bg-white/95 border border-[#E2E8F0] text-[#334155] hover:text-[#0F172A] flex items-center justify-center"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="aspect-[4/3] md:aspect-auto md:h-full bg-[#EEF2F6]">
          <ProductVisual
            image={quickViewProduct.images[0]}
            alt={quickViewProduct.name}
            className="w-full h-full"
          />
        </div>

        <div className="p-6 flex flex-col justify-between gap-5">
          <div className="space-y-3">
            <p className="text-xs text-[#64748B]">
              {quickViewProduct.categoryName} · {quickViewProduct.stock > 0 ? `${quickViewProduct.stock} ${t.quickView.inStockCount}` : t.quickView.outOfStock}
            </p>
            <h2 className="font-display text-xl font-bold text-[#0F172A] leading-snug">
              {quickViewProduct.name}
            </h2>
            <div className="flex items-baseline gap-2.5">
              <span className="text-2xl font-bold text-[#0B1F3A] tabular-nums">
                {formatBDT(quickViewProduct.sellingPrice)}
              </span>
              {quickViewProduct.originalPrice && (
                <span className="text-sm text-[#94A3B8] line-through tabular-nums">
                  {formatBDT(quickViewProduct.originalPrice)}
                </span>
              )}
              {discount > 0 && (
                <span className="text-xs font-semibold text-[#1D4ED8]">{discount}% off</span>
              )}
            </div>
            <p className="text-sm text-[#475569] leading-relaxed line-clamp-3">
              {quickViewProduct.description}
            </p>

            {quickViewProduct.variants.length > 0 && (
              <div className="pt-1">
                <p className="text-xs font-semibold text-[#334155] mb-2">{t.quickView.selectOption}</p>
                <div className="flex flex-wrap gap-2">
                  {quickViewProduct.variants.map((v) => (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => setSelectedVariantId(v.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                        selectedVariantId === v.id
                          ? 'border-[#1D4ED8] bg-[#EFF6FF] text-[#1D4ED8]'
                          : 'border-[#CBD5E1] text-[#334155] hover:border-[#94A3B8]'
                      }`}
                    >
                      {v.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="space-y-2.5">
            <button
              type="button"
              disabled={quickViewProduct.stock <= 0}
              onClick={() => {
                addToCart({
                  productId: quickViewProduct.id,
                  variantId: selectedVariant?.id,
                  variantLabel: selectedVariant?.label,
                  quantity: 1,
                  name: quickViewProduct.name,
                  sellingPrice: quickViewProduct.sellingPrice,
                  originalPrice: quickViewProduct.originalPrice,
                  imageUrl: quickViewProduct.images[0]?.url || '',
                  imageAlt: quickViewProduct.name,
                  slug: quickViewProduct.slug,
                  maxStock: quickViewProduct.stock,
                  svgKind: quickViewProduct.images[0]?.svgKind,
                  variantStyle: quickViewProduct.images[0]?.variantStyle,
                });
                openQuickView(null);
              }}
              className="w-full h-11 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:bg-[#CBD5E1] text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
            >
              <ShoppingBag className="w-4 h-4" />
              <span>{t.product.addToCart}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                const slug = quickViewProduct.slug;
                openQuickView(null);
                navigate(`/product/${slug}`);
              }}
              className="w-full h-10 rounded-lg border border-[#CBD5E1] hover:border-[#1D4ED8] text-[#0F172A] hover:text-[#1D4ED8] text-sm font-semibold transition-colors"
            >
              {t.quickView.viewFullDetails}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
