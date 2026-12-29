import React, { useEffect, useMemo, useState } from 'react';
import { Check, Scale, ShoppingCart, Trash2, X } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { useLanguage } from '../context/LanguageContext';
import { ProductVisual } from './ProductVisual';
import { calculateDiscountPercent, formatBDT } from '../utils/commerce';
import type { PublicProduct } from '../types/commerce';

const COMPARE_STORAGE_KEY = 'bazarmart_compare_ids_v1';
const COMPARE_EVENT = 'bazarmart:compare-changed';
const MAX_COMPARE_ITEMS = 3;

function readCompareIds(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(COMPARE_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === 'string').slice(0, MAX_COMPARE_ITEMS) : [];
  } catch {
    return [];
  }
}

function writeCompareIds(ids: string[]) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(COMPARE_STORAGE_KEY, JSON.stringify(ids.slice(0, MAX_COMPARE_ITEMS)));
    window.dispatchEvent(new CustomEvent(COMPARE_EVENT));
  } catch {
    // Ignore storage quota errors
  }
}

export function toggleCompareProduct(
  productId: string,
  name: string,
  showToast: (msg: string, tone?: 'success' | 'info' | 'error') => void,
  lang: 'en' | 'bn'
) {
  const current = readCompareIds();
  if (current.includes(productId)) {
    writeCompareIds(current.filter((id) => id !== productId));
    showToast(
      lang === 'bn' ? `তুলনা তালিকা থেকে “${name}” সরানো হয়েছে।` : `Removed “${name}” from compare.`,
      'info'
    );
    return;
  }
  if (current.length >= MAX_COMPARE_ITEMS) {
    showToast(
      lang === 'bn'
        ? `একবারে সর্বোচ্চ ${MAX_COMPARE_ITEMS}টি পণ্য তুলনা করা যায়।`
        : `You can compare up to ${MAX_COMPARE_ITEMS} products at a time.`,
      'info'
    );
    return;
  }
  writeCompareIds([...current, productId]);
  showToast(
    lang === 'bn' ? `তুলনায় যোগ হয়েছে: “${name}”` : `Added to compare: “${name}”`,
    'success'
  );
}

export function useCompareIds(): string[] {
  const [ids, setIds] = useState<string[]>(() => readCompareIds());

  useEffect(() => {
    const sync = () => setIds(readCompareIds());
    window.addEventListener(COMPARE_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(COMPARE_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  return ids;
}

export const CompareBar: React.FC = () => {
  const { products, addToCart, navigate, pathname } = useStore();
  const { t, lang } = useLanguage();
  const compareIds = useCompareIds();
  const [modalOpen, setModalOpen] = useState(false);

  const items = useMemo(() => {
    const map = new Map(products.map((p) => [p.id, p]));
    return compareIds.map((id) => map.get(id)).filter((p): p is PublicProduct => Boolean(p));
  }, [compareIds, products]);

  useEffect(() => {
    if (items.length === 0 && modalOpen) setModalOpen(false);
  }, [items.length, modalOpen]);

  useEffect(() => {
    if (!modalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setModalOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [modalOpen]);

  if (items.length === 0) return null;

  const cleanPath = pathname.replace(/\/+$/, '') || '/';
  const isShoppingRoute =
    cleanPath === '/' ||
    cleanPath === '/categories' ||
    cleanPath.startsWith('/category/') ||
    cleanPath === '/collections' ||
    cleanPath.startsWith('/collections/') ||
    cleanPath === '/deals' ||
    cleanPath.startsWith('/deals/') ||
    cleanPath === '/search' ||
    cleanPath === '/wishlist' ||
    cleanPath.startsWith('/product/');
  if (!isShoppingRoute) return null;

  const isProductPage = cleanPath.startsWith('/product/');
  const lowestPrice = Math.min(...items.map((p) => p.sellingPrice));

  const handleAdd = (p: PublicProduct) => {
    if (p.stock <= 0) return;
    const primary = p.images[0];
    const defVar = p.variants[0];
    addToCart({
      productId: p.id,
      variantId: defVar?.id,
      variantLabel: defVar?.label,
      quantity: 1,
      name: p.name,
      sellingPrice: p.sellingPrice,
      originalPrice: p.originalPrice,
      imageUrl: primary?.url || '',
      imageAlt: primary?.alt || p.name,
      slug: p.slug,
      maxStock: p.stock,
      svgKind: primary?.svgKind,
      variantStyle: primary?.variantStyle,
    });
  };

  return (
    <>
      {/* Compact Floating Compare Tray */}
      <div
        className={`fixed left-2.5 sm:left-4 lg:left-5 lg:right-auto lg:bottom-5 z-30 flex items-center gap-2.5 bg-[#131921] text-white border border-white/15 rounded-2xl px-3 py-2 shadow-2xl animate-toast-in ${
          isProductPage
            ? 'right-2.5 sm:right-auto bottom-[calc(var(--mobile-nav-top)+4.75rem)]'
            : 'right-[4.25rem] sm:right-auto bottom-[calc(var(--mobile-nav-top)+0.75rem)]'
        }`}
        role="region"
        aria-label={lang === 'bn' ? 'পণ্য তুলনা তালিকা' : 'Product comparison tray'}
      >
        <div className="flex items-center gap-1.5 shrink-0 pr-1 border-r border-white/15">
          <Scale className="w-4 h-4 text-[#FFD814]" />
          <span className="text-[11px] font-bold tabular-nums">
            {items.length}/{MAX_COMPARE_ITEMS}
          </span>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar flex-1 min-w-0">
          {items.map((p) => (
            <div
              key={p.id}
              className="relative w-9 h-9 rounded-lg overflow-hidden bg-white shrink-0 border border-white/20"
            >
              <ProductVisual image={p.images[0]} alt={p.name} className="w-full h-full" />
              <button
                type="button"
                aria-label={
                  lang === 'bn' ? `${p.name} তুলনা থেকে সরান` : `Remove ${p.name} from compare`
                }
                onClick={() => writeCompareIds(compareIds.filter((id) => id !== p.id))}
                className="absolute inset-0 bg-black/55 opacity-0 hover:opacity-100 focus:opacity-100 flex items-center justify-center transition-opacity cursor-pointer"
              >
                <X className="w-3.5 h-3.5 text-white" />
              </button>
            </div>
          ))}
        </div>

        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="h-8 px-3 rounded-lg bg-[#FFD814] hover:bg-[#F7CA00] text-[#0F1111] text-[11px] font-extrabold whitespace-nowrap shrink-0 btn-press cursor-pointer"
        >
          {lang === 'bn' ? 'তুলনা করুন' : 'Compare'}
        </button>

        <button
          type="button"
          aria-label={lang === 'bn' ? 'তুলনা তালিকা খালি করুন' : 'Clear compare list'}
          onClick={() => writeCompareIds([])}
          className="w-7 h-7 rounded-lg hover:bg-white/10 text-[#CBD5E1] hover:text-white flex items-center justify-center shrink-0 cursor-pointer"
        >
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Side-by-Side Comparison Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-[55] flex items-center justify-center p-3 sm:p-5"
          role="dialog"
          aria-modal="true"
          aria-label={lang === 'bn' ? 'পণ্য তুলনা' : 'Product comparison'}
        >
          <div
            className="fixed inset-0 bg-[#0F141B]/65 backdrop-blur-[2px] animate-backdrop-in"
            onClick={() => setModalOpen(false)}
          />
          <div className="relative z-10 w-full max-w-4xl max-h-[88vh] bg-white rounded-2xl border border-[#D5D9D9] shadow-2xl flex flex-col overflow-hidden animate-modal-in">
            <div className="px-5 py-4 bg-[#131921] text-white flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2">
                <Scale className="w-5 h-5 text-[#FFD814]" />
                <h2 className="font-display text-base sm:text-lg font-extrabold">
                  {lang === 'bn' ? 'পণ্য তুলনা করুন' : 'Compare Products'}
                </h2>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => writeCompareIds([])}
                  className="h-8 px-3 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold cursor-pointer"
                >
                  {t.common.clearAll}
                </button>
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  aria-label={lang === 'bn' ? 'বন্ধ করুন' : 'Close comparison'}
                  className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="overflow-auto flex-1 p-4 sm:p-6">
              <table className="w-full min-w-[540px] border-collapse text-sm">
                <thead>
                  <tr>
                    <th className="w-32 text-left text-xs font-bold text-[#565959] pb-3 align-bottom">
                      {lang === 'bn' ? 'বৈশিষ্ট্য' : 'Feature'}
                    </th>
                    {items.map((p) => (
                      <th key={p.id} className="px-3 pb-4 align-top text-left">
                        <div className="relative">
                          <button
                            type="button"
                            aria-label={
                              lang === 'bn' ? `${p.name} সরান` : `Remove ${p.name}`
                            }
                            onClick={() => writeCompareIds(compareIds.filter((id) => id !== p.id))}
                            className="absolute top-1.5 right-1.5 z-10 w-6 h-6 rounded-full bg-white/95 border border-[#D5D9D9] text-[#565959] hover:text-[#CC0C39] flex items-center justify-center shadow-sm cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setModalOpen(false);
                              navigate(`/product/${p.slug}`);
                            }}
                            className="block w-full aspect-[4/3] rounded-xl overflow-hidden bg-[#F3F4F6] border border-[#E5E7EB] mb-2.5 cursor-pointer"
                          >
                            <ProductVisual image={p.images[0]} alt={p.name} className="w-full h-full" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setModalOpen(false);
                              navigate(`/product/${p.slug}`);
                            }}
                            className="font-display text-xs sm:text-sm font-bold text-[#0F1111] hover:text-[#007185] line-clamp-2 text-left leading-snug cursor-pointer"
                          >
                            {p.name}
                          </button>
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E7EB] text-xs sm:text-sm">
                  <tr>
                    <td className="py-3 font-bold text-[#374151]">
                      {lang === 'bn' ? 'দাম' : 'Price'}
                    </td>
                    {items.map((p) => {
                      const isBestPrice = items.length > 1 && p.sellingPrice === lowestPrice;
                      return (
                        <td key={p.id} className="px-3 py-3">
                          <span className="text-base font-extrabold text-[#B12704] tabular-nums">
                            {formatBDT(p.sellingPrice)}
                          </span>
                          {p.originalPrice && p.originalPrice > p.sellingPrice && (
                            <span className="ml-2 text-xs text-[#6B7280] line-through tabular-nums">
                              {formatBDT(p.originalPrice)}
                            </span>
                          )}
                          {isBestPrice && (
                            <span className="text-[11px] font-bold text-[#007600] mt-0.5 flex items-center gap-1">
                              <Check className="w-3 h-3" />
                              {lang === 'bn' ? 'সবচেয়ে কম দাম' : 'Lowest price'}
                            </span>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                  <tr>
                    <td className="py-3 font-bold text-[#374151]">
                      {lang === 'bn' ? 'ছাড়' : 'Discount'}
                    </td>
                    {items.map((p) => {
                      const pct = calculateDiscountPercent(p.sellingPrice, p.originalPrice);
                      return (
                        <td key={p.id} className="px-3 py-3 tabular-nums font-semibold text-[#007600]">
                          {pct > 0 ? `-${pct}% OFF` : '—'}
                        </td>
                      );
                    })}
                  </tr>
                  <tr>
                    <td className="py-3 font-bold text-[#374151]">
                      {lang === 'bn' ? 'ক্যাটাগরি' : 'Category'}
                    </td>
                    {items.map((p) => (
                      <td key={p.id} className="px-3 py-3 text-[#374151]">
                        {p.categoryName}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-3 font-bold text-[#374151]">
                      {lang === 'bn' ? 'ব্র্যান্ড' : 'Brand'}
                    </td>
                    {items.map((p) => (
                      <td key={p.id} className="px-3 py-3 text-[#374151]">
                        {p.brand || '—'}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-3 font-bold text-[#374151]">
                      {lang === 'bn' ? 'স্টক' : 'Stock'}
                    </td>
                    {items.map((p) => (
                      <td
                        key={p.id}
                        className={`px-3 py-3 font-semibold ${
                          p.stock > 0 ? 'text-[#007600]' : 'text-[#CC0C39]'
                        }`}
                      >
                        {p.stock > 0
                          ? p.stock <= 5
                            ? lang === 'bn'
                              ? `মাত্র ${p.stock}টি বাকি`
                              : `Only ${p.stock} left`
                            : t.product.inStock
                          : t.product.outOfStock}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-3 font-bold text-[#374151]">
                      {lang === 'bn' ? 'অপশন' : 'Options'}
                    </td>
                    {items.map((p) => (
                      <td key={p.id} className="px-3 py-3 text-[#565959]">
                        {p.variants.length > 0
                          ? p.variants.map((v) => v.label).join(', ')
                          : lang === 'bn'
                            ? 'স্ট্যান্ডার্ড'
                            : 'Standard'}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-4 font-bold text-[#374151]" />
                    {items.map((p) => (
                      <td key={p.id} className="px-3 py-4">
                        <button
                          type="button"
                          disabled={p.stock <= 0}
                          onClick={() => handleAdd(p)}
                          className="w-full h-9 px-3 rounded-lg bg-[#FFD814] hover:bg-[#F7CA00] border border-[#FCD200] text-[#0F1111] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 disabled:bg-[#D5D9D9] disabled:text-[#6B7280] btn-press cursor-pointer"
                        >
                          <ShoppingCart className="w-3.5 h-3.5" />
                          <span>{p.stock > 0 ? t.product.addToCart : t.product.outOfStock}</span>
                        </button>
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
