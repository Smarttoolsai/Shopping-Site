import React, { useEffect, useState } from 'react';
import {
  Archive,
  ChevronLeft,
  ChevronRight,
  Copy,
  ExternalLink,
  Link2,
  Maximize2,
  Pencil,
  RotateCcw,
  Trash2,
  X,
  ZoomIn,
  ZoomOut,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';
import { ProductVisual } from '../ProductVisual';
import { formatBDT } from '../../utils/commerce';
import { formatPaisaAsBDT } from '../../utils/money';
import { calculateProductProfitPreviewPaisa, validateProductForPublish } from '../../utils/productValidation';
import type { AdminProduct } from '../../types/commerce';

interface ProductImageLightboxProps {
  product: AdminProduct;
  initialIndex?: number;
  lang: 'en' | 'bn';
  onClose: () => void;
  onOpenDetails: (product: AdminProduct) => void;
  onEdit: (product: AdminProduct) => void;
  onOpenLivePage: (product: AdminProduct) => void;
}

export const ProductImageLightbox: React.FC<ProductImageLightboxProps> = ({
  product,
  initialIndex = 0,
  lang,
  onClose,
  onOpenDetails,
  onEdit,
  onOpenLivePage,
}) => {
  const images =
    product.images && product.images.length > 0
      ? product.images
      : [{ url: '', alt: product.name, variantStyle: 'studio-svg' as const, svgKind: 'accessory' as const }];
  const [idx, setIdx] = useState(Math.min(Math.max(0, initialIndex), images.length - 1));
  const [zoom, setZoom] = useState<1 | 1.5 | 2>(1);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight' && images.length > 1) {
        setIdx((v) => (v + 1) % images.length);
        setZoom(1);
      }
      if (e.key === 'ArrowLeft' && images.length > 1) {
        setIdx((v) => (v - 1 + images.length) % images.length);
        setZoom(1);
      }
      if (e.key === '+' || e.key === '=') {
        setZoom((z) => (z === 1 ? 1.5 : 2));
      }
      if (e.key === '-') {
        setZoom((z) => (z === 2 ? 1.5 : 1));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [images.length, onClose]);

  const currentImg = images[idx];

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/90 backdrop-blur-sm flex flex-col"
      role="dialog"
      aria-modal="true"
      aria-label={`${product.name} image preview`}
      onClick={onClose}
    >
      {/* Top Bar */}
      <div
        className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-3 border-b border-white/10 bg-slate-950/80 text-white"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="min-w-0">
          <h3 className="font-display text-sm sm:text-base font-bold truncate max-w-[60vw]">
            {product.name}
          </h3>
          <p className="text-xs text-slate-300 tabular-nums">
            <span className="font-mono">{product.sku}</span> · {product.categoryName} ·{' '}
            <span className="font-bold text-amber-300">{formatBDT(product.sellingPrice)}</span> ·{' '}
            {lang === 'bn' ? `ছবি ${idx + 1}/${images.length}` : `Image ${idx + 1} of ${images.length}`}
          </p>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={() => setZoom((z) => (z === 2 ? 1.5 : z === 1.5 ? 1 : 1.5))}
            className="h-8 px-2.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
            title={lang === 'bn' ? 'জুম পরিবর্তন' : 'Toggle zoom'}
          >
            {zoom > 1 ? <ZoomOut className="w-3.5 h-3.5" /> : <ZoomIn className="w-3.5 h-3.5" />}
            <span className="tabular-nums">{zoom}×</span>
          </button>
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenDetails(product);
            }}
            className="h-8 px-2.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold whitespace-nowrap cursor-pointer"
          >
            {lang === 'bn' ? 'ডিটেইলস' : 'Details'}
          </button>
          <button
            type="button"
            onClick={() => {
              onClose();
              onEdit(product);
            }}
            className="h-8 px-2.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
          >
            <Pencil className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{lang === 'bn' ? 'এডিট' : 'Edit'}</span>
          </button>
          <button
            type="button"
            onClick={() => onOpenLivePage(product)}
            className="h-8 px-3 rounded-lg bg-[#FFD814] hover:bg-[#F7CA00] text-[#0F1111] text-xs font-bold inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{lang === 'bn' ? 'মূল পেজ' : 'Live Page'}</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close preview"
            className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Main Stage */}
      <div
        className="flex-1 relative flex items-center justify-center p-4 sm:p-8 overflow-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {images.length > 1 && (
          <button
            type="button"
            aria-label="Previous image"
            onClick={() => {
              setIdx((v) => (v - 1 + images.length) % images.length);
              setZoom(1);
            }}
            className="absolute left-3 sm:left-6 top-1/2 -translate-y-1/2 z-10 w-10 h-10 rounded-full bg-black/50 hover:bg-black/75 border border-white/20 text-white flex items-center justify-center transition-colors cursor-pointer"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
        )}

        <div
          className="relative max-w-4xl w-full flex items-center justify-center rounded-2xl overflow-hidden bg-white shadow-2xl transition-transform duration-200"
          style={{
            transform: `scale(${zoom})`,
            transformOrigin: 'center center',
            maxHeight: '72vh',
          }}
          onDoubleClick={() => setZoom((z) => (z === 1 ? 1.5 : z === 1.5 ? 2 : 1))}
        >
          <ProductVisual
            image={currentImg}
            alt={currentImg?.alt || product.name}
            loading="eager"
            className="w-full h-[55vh] sm:h-[68vh] bg-white"
            imgClassName="object-contain"
          />
        </div>

        {images.length > 1 && (
          <button
            type="button"
            aria-label="Next image"
            onClick={() => {
              setIdx((v) => (v + 1) % images.length);
              setZoom(1);
            }}
            className="absolute right-3 sm:right-6 top-1/2 -translate-y-1/2 z-10 w-10 h-10 rounded-full bg-black/50 hover:bg-black/75 border border-white/20 text-white flex items-center justify-center transition-colors cursor-pointer"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        )}
      </div>

      {/* Thumbnails */}
      {images.length > 1 && (
        <div
          className="px-4 py-3 border-t border-white/10 bg-slate-950/80 flex items-center justify-center gap-2 overflow-x-auto"
          onClick={(e) => e.stopPropagation()}
        >
          {images.map((img, i) => (
            <button
              key={i}
              type="button"
              onClick={() => {
                setIdx(i);
                setZoom(1);
              }}
              className={`w-14 h-14 rounded-lg overflow-hidden border-2 shrink-0 transition-all cursor-pointer ${
                i === idx ? 'border-[#FFD814] opacity-100' : 'border-transparent opacity-60 hover:opacity-100'
              }`}
            >
              <ProductVisual image={img} alt={img.alt || product.name} className="w-full h-full" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

interface ProductDetailDrawerProps {
  product: AdminProduct;
  allProducts: AdminProduct[];
  lang: 'en' | 'bn';
  onClose: () => void;
  onEdit: (product: AdminProduct) => void;
  onDuplicate: (product: AdminProduct) => void;
  onToggleArchive: (product: AdminProduct) => Promise<void>;
  onDelete: (productId: string) => Promise<void>;
  onOpenLivePage: (product: AdminProduct) => void;
  onZoomImage: (product: AdminProduct, imageIndex: number) => void;
  onUpdateStock: (product: AdminProduct, nextStock: number) => Promise<void>;
  showToast: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

export const ProductDetailDrawer: React.FC<ProductDetailDrawerProps> = ({
  product,
  allProducts,
  lang,
  onClose,
  onEdit,
  onDuplicate,
  onToggleArchive,
  onDelete,
  onOpenLivePage,
  onZoomImage,
  onUpdateStock,
  showToast,
}) => {
  const isBn = lang === 'bn';
  const [selectedImgIdx, setSelectedImgIdx] = useState(0);
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  useEffect(() => {
    setSelectedImgIdx(0);
    setConfirmingDelete(false);
  }, [product.id]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const images =
    product.images && product.images.length > 0
      ? product.images
      : [{ url: '', alt: product.name, variantStyle: 'studio-svg' as const, svgKind: 'accessory' as const }];
  const activeImg = images[selectedImgIdx] || images[0];

  const profitPreview = calculateProductProfitPreviewPaisa({
    sellingPriceBdt: product.sellingPrice,
    originalPriceBdt: product.originalPrice ?? null,
    supplierCostBdt: product.supplierCost || null,
    applicableExpensesBdt: product.applicableExpenses || 0,
  });

  const publishCheck = validateProductForPublish(product, allProducts, {
    excludeProductId: product.id,
    requireImageForPublish: true,
  });

  const livePath = `/product/${encodeURIComponent(product.slug || product.id)}`;
  const stockValueSelling = product.sellingPrice * Math.max(0, product.stock);
  const stockValueCost = (product.supplierCost + product.applicableExpenses) * Math.max(0, product.stock);

  const handleCopyUrl = () => {
    const fullUrl = `${window.location.origin}${livePath}`;
    if (navigator.clipboard) {
      navigator.clipboard.writeText(fullUrl).catch(() => undefined);
    }
    showToast(isBn ? 'পণ্যের লিংক কপি করা হয়েছে।' : 'Product URL copied to clipboard.', 'success');
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-[2px] flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label={`${product.name} details`}
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl bg-white h-full shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 flex items-start justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <p className="text-xs text-slate-500 font-mono">
              {product.sku} · {product.categoryName}
              {product.subcategory ? ` / ${product.subcategory}` : ''}
            </p>
            <h2 className="font-display text-lg font-bold text-slate-900 leading-snug mt-0.5">
              {product.name}
            </h2>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleCopyUrl}
              title={isBn ? 'লিংক কপি' : 'Copy storefront URL'}
              className="h-8 px-2.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-700 inline-flex items-center gap-1 cursor-pointer"
            >
              <Link2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{isBn ? 'লিংক' : 'Copy Link'}</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenLivePage(product)}
              className="h-8 px-2.5 rounded-lg bg-[#0F172A] hover:bg-[#1E293B] text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{isBn ? 'মূল পেজ' : 'Live Page'}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close details"
              className="w-8 h-8 rounded-lg border border-slate-200 hover:bg-slate-50 flex items-center justify-center text-slate-600 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-6">
          {/* Gallery */}
          <div className="space-y-2.5">
            <div className="relative group rounded-xl overflow-hidden border border-slate-200 bg-slate-50">
              <button
                type="button"
                onClick={() => onZoomImage(product, selectedImgIdx)}
                className="block w-full text-left cursor-zoom-in"
                aria-label={isBn ? 'ছবি বড় করে দেখুন' : 'Zoom product image'}
              >
                <ProductVisual
                  image={activeImg}
                  alt={activeImg?.alt || product.name}
                  className="w-full h-64 sm:h-72 bg-white"
                  imgClassName="object-contain"
                />
              </button>
              <button
                type="button"
                onClick={() => onZoomImage(product, selectedImgIdx)}
                className="absolute bottom-3 right-3 h-8 px-3 rounded-lg bg-slate-900/80 hover:bg-slate-900 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Maximize2 className="w-3.5 h-3.5" />
                <span>{isBn ? 'বড় করে দেখুন' : 'Enlarge'}</span>
              </button>
            </div>
            {images.length > 1 && (
              <div className="flex items-center gap-2 overflow-x-auto pb-1">
                {images.map((img, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => setSelectedImgIdx(i)}
                    className={`w-14 h-14 rounded-lg overflow-hidden border-2 shrink-0 cursor-pointer ${
                      i === selectedImgIdx ? 'border-[#0B5FD7]' : 'border-slate-200 opacity-70 hover:opacity-100'
                    }`}
                  >
                    <ProductVisual image={img} alt={img.alt || product.name} className="w-full h-full" />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Pricing & Private Profitability */}
          <div className="space-y-2.5">
            <h3 className="text-xs font-semibold text-slate-500">
              {isBn ? 'মূল্য, স্টক ও লাভের হিসাব (অ্যাডমিন-অনলি)' : 'Pricing, Stock & Profitability (Admin-Only)'}
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs tabular-nums">
              <div className="rounded-lg border border-slate-200 p-3">
                <p className="text-slate-500">{isBn ? 'বিক্রয় মূল্য' : 'Selling Price'}</p>
                <p className="text-base font-bold text-slate-900 mt-0.5">{formatBDT(product.sellingPrice)}</p>
                {product.originalPrice && product.originalPrice > product.sellingPrice && (
                  <p className="text-[11px] text-slate-500 line-through">
                    {formatBDT(product.originalPrice)}{' '}
                    <span className="no-underline text-rose-700 font-semibold">
                      (-{profitPreview.discountPercent}%)
                    </span>
                  </p>
                )}
              </div>
              <div className="rounded-lg border border-slate-200 p-3">
                <p className="text-slate-500">{isBn ? 'মোট কস্ট' : 'Unit Cost + Exp'}</p>
                <p className="text-base font-bold text-slate-900 mt-0.5">
                  {profitPreview.hasMissingCost
                    ? isBn ? 'নেই' : 'Missing'
                    : formatBDT(product.supplierCost + product.applicableExpenses)}
                </p>
                <p className="text-[11px] text-slate-500">
                  {formatBDT(product.supplierCost)} + {formatBDT(product.applicableExpenses)}
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 p-3">
                <p className="text-slate-500">{isBn ? 'একক লাভ' : 'Est. Profit / Unit'}</p>
                <p
                  className={`text-base font-bold mt-0.5 ${
                    profitPreview.estimatedProfitPaisa === null
                      ? 'text-amber-700'
                      : profitPreview.estimatedProfitPaisa >= 0
                      ? 'text-emerald-700'
                      : 'text-red-700'
                  }`}
                >
                  {profitPreview.estimatedProfitPaisa !== null
                    ? formatPaisaAsBDT(profitPreview.estimatedProfitPaisa)
                    : '—'}
                </p>
                <p className="text-[11px] text-slate-500">
                  {profitPreview.marginPercent !== null ? `${profitPreview.marginPercent}% margin` : '—'}
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 p-3">
                <p className="text-slate-500">{isBn ? 'স্টক' : 'Stock'}</p>
                <div className="flex items-center gap-1.5 mt-1">
                  <button
                    type="button"
                    onClick={() => void onUpdateStock(product, Math.max(0, product.stock - 1))}
                    className="w-6 h-6 rounded border border-slate-300 hover:bg-slate-100 text-xs font-bold cursor-pointer"
                  >
                    -
                  </button>
                  <span className="min-w-[24px] text-center text-sm font-bold">{product.stock}</span>
                  <button
                    type="button"
                    onClick={() => void onUpdateStock(product, product.stock + 1)}
                    className="w-6 h-6 rounded border border-slate-300 hover:bg-slate-100 text-xs font-bold cursor-pointer"
                  >
                    +
                  </button>
                </div>
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 pt-1 border-t border-slate-100 tabular-nums">
              <span>
                {isBn ? 'স্টকের বিক্রয় মূল্য:' : 'Stock retail value:'}{' '}
                <strong className="text-slate-900">{formatBDT(stockValueSelling)}</strong>
              </span>
              <span>
                {isBn ? 'স্টকের ক্রয় মূল্য:' : 'Stock cost value:'}{' '}
                <strong className="text-slate-900">{formatBDT(stockValueCost)}</strong>
              </span>
            </div>
          </div>

          {/* Publish Readiness */}
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-slate-900 inline-flex items-center gap-1.5">
                {publishCheck.canPublish ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-amber-600" />
                )}
                <span>
                  {product.isArchived
                    ? isBn ? 'আর্কাইভড (লুকানো)' : 'Archived (Hidden)'
                    : publishCheck.canPublish
                    ? isBn ? 'পাবলিশের জন্য প্রস্তুত' : 'Ready for Storefront'
                    : isBn ? 'ড্রাফট — কিছু তথ্য বাকি' : 'Draft — Items Need Attention'}
                </span>
              </span>
              <span className="text-slate-500 capitalize">
                {product.status || 'legacy'}
              </span>
            </div>
            {(publishCheck.blockingErrors.length > 0 || publishCheck.warnings.length > 0) && (
              <ul className="space-y-1 text-[11px] pl-1">
                {publishCheck.blockingErrors.map((err, i) => (
                  <li key={`err-${i}`} className="text-red-700 font-medium">· {err}</li>
                ))}
                {publishCheck.warnings.map((w, i) => (
                  <li key={`warn-${i}`} className="text-amber-800">· {w}</li>
                ))}
              </ul>
            )}
          </div>

          {/* Key Metadata */}
          <dl className="grid grid-cols-2 gap-x-6 gap-y-3 text-xs border-t border-slate-100 pt-4">
            <div>
              <dt className="text-slate-500">{isBn ? 'ব্র্যান্ড' : 'Brand'}</dt>
              <dd className="font-medium text-slate-900 mt-0.5">{product.brand || '—'}</dd>
            </div>
            <div>
              <dt className="text-slate-500">{isBn ? 'সাপ্লায়ার সোর্স' : 'Supplier Source'}</dt>
              <dd className="font-medium text-slate-900 mt-0.5">
                {product.supplierSource}
                {product.supplierSku ? ` · ${product.supplierSku}` : ''}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">{isBn ? 'ডেলিভারি (ঢাকা / বাইরে)' : 'Delivery (Dhaka / Outside)'}</dt>
              <dd className="font-medium text-slate-900 mt-0.5">
                {product.deliveryEstimateDhaka} / {product.deliveryEstimateOutside}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">{isBn ? 'রিটার্ন সময়সীমা' : 'Return Window'}</dt>
              <dd className="font-medium text-slate-900 mt-0.5 tabular-nums">
                {product.returnWindowDays} {isBn ? 'দিন' : 'days'}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">{isBn ? 'ট্যাগ' : 'Tags'}</dt>
              <dd className="font-medium text-slate-900 mt-0.5 capitalize">
                {product.tags.length > 0 ? product.tags.join(' · ') : '—'}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">{isBn ? 'স্লাগ (URL)' : 'Slug'}</dt>
              <dd className="font-mono text-slate-700 mt-0.5 truncate">{product.slug}</dd>
            </div>
          </dl>

          {/* Description */}
          <div className="space-y-1.5 border-t border-slate-100 pt-4">
            <h3 className="text-xs font-semibold text-slate-500">{isBn ? 'বিবরণ' : 'Description'}</h3>
            <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-line">
              {product.description || (isBn ? 'কোনো বিবরণ দেওয়া হয়নি।' : 'No description provided.')}
            </p>
          </div>

          {/* Variants */}
          {product.variants && product.variants.length > 0 && (
            <div className="space-y-2 border-t border-slate-100 pt-4">
              <h3 className="text-xs font-semibold text-slate-500">
                {isBn ? `ভ্যারিয়েন্ট (${product.variants.length})` : `Variants (${product.variants.length})`}
              </h3>
              <div className="flex flex-wrap gap-2">
                {product.variants.map((v) => (
                  <span
                    key={v.id}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-slate-200 bg-slate-50 text-xs text-slate-800"
                  >
                    {v.hex && (
                      <span
                        className="w-3 h-3 rounded-full border border-slate-300"
                        style={{ backgroundColor: v.hex }}
                      />
                    )}
                    <span className="capitalize text-slate-500">{v.type}:</span>
                    <span className="font-medium">{v.label}</span>
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Features */}
          {product.features && product.features.length > 0 && (
            <div className="space-y-1.5 border-t border-slate-100 pt-4">
              <h3 className="text-xs font-semibold text-slate-500">
                {isBn ? 'মূল বৈশিষ্ট্য' : 'Highlights / Features'}
              </h3>
              <ul className="list-disc pl-5 space-y-1 text-xs text-slate-700">
                {product.features.map((f, i) => (
                  <li key={i}>{f}</li>
                ))}
              </ul>
            </div>
          )}

          {/* Specs */}
          {product.specs && product.specs.length > 0 && (
            <div className="space-y-2 border-t border-slate-100 pt-4">
              <h3 className="text-xs font-semibold text-slate-500">
                {isBn ? 'স্পেসিফিকেশন' : 'Specifications'}
              </h3>
              <div className="border border-slate-200 rounded-lg divide-y divide-slate-100 text-xs">
                {product.specs.map((s, i) => (
                  <div key={i} className="grid grid-cols-3 gap-3 px-3 py-2">
                    <span className="font-medium text-slate-500">{s.label}</span>
                    <span className="col-span-2 text-slate-900">{s.value}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* SEO Preview */}
          <div className="space-y-1.5 border-t border-slate-100 pt-4 text-xs">
            <h3 className="font-semibold text-slate-500">{isBn ? 'SEO প্রিভিউ' : 'Search Engine Preview'}</h3>
            <div className="rounded-lg border border-slate-200 p-3 bg-white space-y-0.5">
              <p className="text-sm font-medium text-[#1A0DAB] truncate">
                {product.seoTitle || product.name}
              </p>
              <p className="text-[11px] text-emerald-700 font-mono truncate">
                bazarmartbd.com{livePath}
              </p>
              <p className="text-xs text-slate-600 line-clamp-2">
                {product.seoDescription || product.description || 'Shop quality products online in Bangladesh.'}
              </p>
            </div>
          </div>
        </div>

        {/* Sticky Action Footer */}
        <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onEdit(product)}
            className="h-9 px-4 rounded-lg bg-[#0B5FD7] hover:bg-[#084BB0] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Pencil className="w-3.5 h-3.5" />
            <span>{isBn ? 'কাস্টমাইজ / এডিট' : 'Edit Product'}</span>
          </button>
          <button
            type="button"
            onClick={() => onDuplicate(product)}
            className="h-9 px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Copy className="w-3.5 h-3.5" />
            <span>{isBn ? 'ডুপ্লিকেট' : 'Duplicate'}</span>
          </button>
          <button
            type="button"
            onClick={() => void onToggleArchive(product)}
            className="h-9 px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            {product.isArchived ? (
              <>
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{isBn ? 'পুনরুদ্ধার' : 'Restore'}</span>
              </>
            ) : (
              <>
                <Archive className="w-3.5 h-3.5" />
                <span>{isBn ? 'আর্কাইভ' : 'Archive'}</span>
              </>
            )}
          </button>

          <div className="ml-auto flex items-center gap-1.5">
            {confirmingDelete ? (
              <>
                <button
                  type="button"
                  onClick={() => void onDelete(product.id)}
                  className="h-9 px-3 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-bold cursor-pointer"
                >
                  {isBn ? 'নিশ্চিত মুছুন' : 'Confirm Delete'}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmingDelete(false)}
                  className="h-9 px-2.5 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-700 cursor-pointer"
                >
                  {isBn ? 'বাতিল' : 'Cancel'}
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmingDelete(true)}
                className="h-9 px-3 rounded-lg border border-red-200 bg-white hover:bg-red-50 text-red-700 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{isBn ? 'মুছুন' : 'Delete'}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
