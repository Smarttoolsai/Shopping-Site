import React, { useEffect, useState } from 'react';
import { Heart, Minus, Plus, ShoppingCart, X } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { useLanguage } from '../context/LanguageContext';
import { ProductVisual } from './ProductVisual';
import { ProductLangToggle } from './ProductLangToggle';
import {
  ProductAiGuideButton,
  ProductAiGuideModal,
} from './ProductAiGuideModal';
import { openCartDrawer } from './CartDrawer';
import { calculateDiscountPercent, formatBDT } from '../utils/commerce';
import {
  getLocalizedProductDescription,
  getLocalizedProductName,
} from '../utils/aiDraftPricing';

export const QuickViewModal: React.FC = () => {
  const {
    quickViewProduct,
    openQuickView,
    addToCart,
    toggleWishlist,
    isWishlisted,
    settings,
    navigate,
  } = useStore();
  const { t, lang } = useLanguage();
  const [selectedVariantId, setSelectedVariantId] = useState<string | undefined>(undefined);
  const [quantity, setQuantity] = useState(1);
  const [activeImgIdx, setActiveImgIdx] = useState(0);
  const [heartPop, setHeartPop] = useState(false);
  const [productLang, setProductLang] = useState<'en' | 'bn'>(lang);
  const [aiGuideOpen, setAiGuideOpen] = useState(false);

  useEffect(() => {
    setProductLang(lang);
  }, [lang, quickViewProduct?.id]);

  useEffect(() => {
    if (quickViewProduct) {
      setSelectedVariantId(quickViewProduct.variants[0]?.id);
      setQuantity(1);
      setActiveImgIdx(0);
      setAiGuideOpen(false);
    }
  }, [quickViewProduct]);

  useEffect(() => {
    if (!quickViewProduct) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !aiGuideOpen) openQuickView(null);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [quickViewProduct, openQuickView, aiGuideOpen]);

  if (!quickViewProduct) return null;

  const discount = calculateDiscountPercent(
    quickViewProduct.sellingPrice,
    quickViewProduct.originalPrice
  );
  const selectedVariant = quickViewProduct.variants.find((v) => v.id === selectedVariantId);
  const wished = isWishlisted(quickViewProduct.id);
  const activeImage = quickViewProduct.images[activeImgIdx] || quickViewProduct.images[0];
  const inStock = quickViewProduct.stock > 0;
  const displayName = getLocalizedProductName(quickViewProduct, productLang);
  const displayDescription = getLocalizedProductDescription(quickViewProduct, productLang);
  const bnMissing =
    productLang === 'bn' &&
    !quickViewProduct.nameBn?.trim() &&
    !quickViewProduct.descriptionBn?.trim();

  const handleToggleWishlist = () => {
    setHeartPop(false);
    window.requestAnimationFrame(() => setHeartPop(true));
    window.setTimeout(() => setHeartPop(false), 340);
    toggleWishlist(quickViewProduct.id, displayName);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Quick view: ${displayName}`}
    >
      <div
        className="fixed inset-0 bg-[#0F141B]/60 backdrop-blur-[2px] animate-backdrop-in"
        onClick={() => openQuickView(null)}
      />
      <div className="relative bg-white rounded-2xl max-w-3xl w-full max-h-[92vh] overflow-y-auto shadow-2xl grid grid-cols-1 md:grid-cols-2 border border-[#D5D9D9] animate-modal-in">
        <button
          type="button"
          onClick={() => openQuickView(null)}
          aria-label={t.quickView.close}
          className="absolute top-3 right-3 z-10 w-9 h-9 rounded-full bg-white/95 border border-[#D5D9D9] text-[#374151] hover:text-[#0F1111] flex items-center justify-center shadow-sm btn-press cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Image Preview + Thumbnail Switcher */}
        <div className="bg-[#F3F4F6] flex flex-col">
          <div className="relative aspect-[4/3] md:flex-1 bg-[#EEF2F6]">
            <ProductVisual
              image={activeImage}
              alt={displayName}
              className="w-full h-full"
            />
            {discount > 0 && (
              <span className="absolute top-3 left-3 bg-[#CC0C39] text-white text-[11px] font-extrabold px-2 py-0.5 rounded shadow-sm tabular-nums">
                -{discount}% OFF
              </span>
            )}
          </div>
          {quickViewProduct.images.length > 1 && (
            <div className="flex items-center gap-2 p-2.5 bg-white border-t border-[#E5E7EB] overflow-x-auto no-scrollbar">
              {quickViewProduct.images.map((img, idx) => (
                <button
                  key={`${img.url}-${idx}`}
                  type="button"
                  onClick={() => setActiveImgIdx(idx)}
                  aria-label={`View image ${idx + 1}`}
                  className={`w-14 aspect-[4/3] rounded-lg overflow-hidden border-2 shrink-0 transition-all cursor-pointer ${
                    idx === activeImgIdx
                      ? 'border-[#FA8900] ring-1 ring-[#FF9900]/40'
                      : 'border-[#E5E7EB] opacity-75 hover:opacity-100'
                  }`}
                >
                  <ProductVisual image={img} alt={img.alt || displayName} className="w-full h-full" />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Details & Purchase Controls */}
        <div className="p-5 sm:p-6 flex flex-col justify-between gap-4">
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2 pr-8 flex-wrap">
              <p className="text-xs text-[#565959] flex items-center gap-1.5 flex-wrap">
                <span>{quickViewProduct.categoryName}</span>
                <span aria-hidden="true">·</span>
                <span className={inStock ? 'text-[#007600] font-semibold' : 'text-[#CC0C39] font-semibold'}>
                  {inStock
                    ? productLang === 'bn'
                      ? `${quickViewProduct.stock}টি স্টকে আছে`
                      : `${quickViewProduct.stock} in stock`
                    : productLang === 'bn'
                    ? 'স্টক শেষ'
                    : 'Out of stock'}
                </span>
              </p>
              <ProductLangToggle value={productLang} onChange={setProductLang} />
            </div>
            <h2 className="font-display text-lg sm:text-xl font-extrabold text-[#0F1111] leading-snug pr-6">
              {displayName}
            </h2>
            {bnMissing && (
              <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                এই পণ্যের বাংলা বিবরণ এখনো যুক্ত করা হয়নি — ইংরেজি তথ্য দেখানো হচ্ছে।
              </p>
            )}
            <div className="flex items-baseline gap-2.5 flex-wrap">
              <span className="text-2xl font-extrabold text-[#B12704] tabular-nums">
                {formatBDT(quickViewProduct.sellingPrice)}
              </span>
              {quickViewProduct.originalPrice && quickViewProduct.originalPrice > quickViewProduct.sellingPrice && (
                <span className="text-sm text-[#565959] line-through tabular-nums">
                  {formatBDT(quickViewProduct.originalPrice)}
                </span>
              )}
            </div>
            <p className="text-xs sm:text-sm text-[#374151] leading-relaxed line-clamp-3">
              {displayDescription}
            </p>

            {quickViewProduct.variants.length > 0 && (
              <div className="pt-1">
                <p className="text-xs font-bold text-[#0F1111] mb-1.5">
                  {productLang === 'bn' ? 'অপশন নির্বাচন করুন' : 'Select Option'}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {quickViewProduct.variants.map((v) => (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => setSelectedVariantId(v.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all cursor-pointer btn-press ${
                        selectedVariantId === v.id
                          ? 'border-[#FA8900] bg-[#FFFBEB] text-[#92400E] ring-1 ring-[#FF9900]/30'
                          : 'border-[#D5D9D9] text-[#374151] hover:border-[#131921]'
                      }`}
                    >
                      {v.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {inStock && (
              <div className="pt-1 flex items-center gap-3">
                <span className="text-xs font-bold text-[#0F1111]">
                  {productLang === 'bn' ? 'পরিমাণ' : 'Qty'}
                </span>
                <div className="inline-flex items-center border border-[#D5D9D9] rounded-lg h-9 overflow-hidden bg-[#F0F2F2]">
                  <button
                    type="button"
                    aria-label="Decrease quantity"
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    className="w-9 h-full flex items-center justify-center hover:bg-[#E3E6E6]"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <span className="w-9 text-center text-sm font-bold bg-white h-full flex items-center justify-center tabular-nums">
                    {quantity}
                  </span>
                  <button
                    type="button"
                    aria-label="Increase quantity"
                    disabled={quantity >= quickViewProduct.stock}
                    onClick={() => setQuantity((q) => Math.min(quickViewProduct.stock, q + 1))}
                    className="w-9 h-full flex items-center justify-center hover:bg-[#E3E6E6] disabled:opacity-40"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="space-y-2 pt-1">
            <div className="flex items-stretch gap-2">
              <button
                type="button"
                disabled={!inStock}
                onClick={() => {
                  addToCart({
                    productId: quickViewProduct.id,
                    variantId: selectedVariant?.id,
                    variantLabel: selectedVariant?.label,
                    quantity,
                    name: displayName,
                    sellingPrice: quickViewProduct.sellingPrice,
                    originalPrice: quickViewProduct.originalPrice,
                    imageUrl: quickViewProduct.images[0]?.url || '',
                    imageAlt: displayName,
                    slug: quickViewProduct.slug,
                    maxStock: quickViewProduct.stock,
                    svgKind: quickViewProduct.images[0]?.svgKind,
                    variantStyle: quickViewProduct.images[0]?.variantStyle,
                  });
                  openQuickView(null);
                  openCartDrawer();
                }}
                className="flex-1 h-11 rounded-full bg-[#FFD814] hover:bg-[#F7CA00] border border-[#FCD200] disabled:bg-[#D5D9D9] text-[#0F1111] text-sm font-extrabold flex items-center justify-center gap-2 shadow-sm transition-all btn-press cursor-pointer"
              >
                <ShoppingCart className="w-4 h-4" />
                <span>{productLang === 'bn' ? 'কার্টে যোগ করুন' : 'Add to Cart'}</span>
              </button>
              <button
                type="button"
                onClick={handleToggleWishlist}
                aria-label={wished ? 'Remove from wishlist' : 'Add to wishlist'}
                className={`w-11 h-11 rounded-full border flex items-center justify-center transition-all shrink-0 btn-press cursor-pointer ${
                  wished
                    ? 'bg-[#CC0C39] border-[#CC0C39] text-white'
                    : 'bg-white border-[#D5D9D9] text-[#374151] hover:border-[#CC0C39] hover:text-[#CC0C39]'
                }`}
              >
                <Heart
                  className={`w-4 h-4 ${heartPop ? 'animate-heart-pop' : ''}`}
                  fill={wished ? 'currentColor' : 'none'}
                />
              </button>
            </div>
            <ProductAiGuideButton
              compact
              lang={productLang}
              onClick={() => setAiGuideOpen(true)}
            />
            <button
              type="button"
              onClick={() => {
                const slug = quickViewProduct.slug;
                openQuickView(null);
                navigate(`/product/${slug}`);
              }}
              className="w-full h-10 rounded-full border border-[#D5D9D9] hover:border-[#131921] hover:bg-[#F3F4F6] text-[#0F1111] text-xs font-bold transition-colors btn-press cursor-pointer"
            >
              {productLang === 'bn' ? 'সম্পূর্ণ বিবরণ দেখুন' : 'View Full Details'}
            </button>
          </div>
        </div>
      </div>

      <ProductAiGuideModal
        open={aiGuideOpen}
        onClose={() => setAiGuideOpen(false)}
        product={quickViewProduct}
        settings={settings}
        productLang={productLang}
        onChangeLang={setProductLang}
        quantity={quantity}
        selectedVariantLabel={selectedVariant?.label}
        onAddToCart={() => {
          addToCart({
            productId: quickViewProduct.id,
            variantId: selectedVariant?.id,
            variantLabel: selectedVariant?.label,
            quantity,
            name: displayName,
            sellingPrice: quickViewProduct.sellingPrice,
            originalPrice: quickViewProduct.originalPrice,
            imageUrl: quickViewProduct.images[0]?.url || '',
            imageAlt: displayName,
            slug: quickViewProduct.slug,
            maxStock: quickViewProduct.stock,
            svgKind: quickViewProduct.images[0]?.svgKind,
            variantStyle: quickViewProduct.images[0]?.variantStyle,
          });
          openQuickView(null);
          openCartDrawer();
        }}
      />
    </div>
  );
};
