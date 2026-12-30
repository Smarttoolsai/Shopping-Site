import React, { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Loader2, Save, Sparkles, X } from 'lucide-react';
import { adminSaveProduct } from '../../utils/firestoreDb';
import {
  generateBulkAiProductDrafts,
  type AiDraftResultPayload,
} from '../../utils/aiProductDraftClient';
import { normalizeSeoTags } from '../../utils/aiDraftPricing';
import { toCustomerSafeError } from '../../utils/authErrors';
import type {
  AdminProduct,
  Category,
  PricingMarginType,
} from '../../types/commerce';

interface EditableBulkDraft {
  product: AdminProduct;
  ok: boolean;
  error?: string;
  nameEn: string;
  nameBn: string;
  descriptionEn: string;
  descriptionBn: string;
  seoTitle: string;
  seoDescription: string;
  slug: string;
  seoTagsText: string;
  categorySlug: string;
  sellingPrice: string;
  spellingFixes: string[];
  warnings: string[];
  saved?: boolean;
  saving?: boolean;
}

interface BulkAiDraftModalProps {
  drafts: AdminProduct[];
  categories: Category[];
  pricingMarginType: PricingMarginType;
  pricingMarginValue: number;
  lang: 'en' | 'bn';
  onClose: () => void;
  onSavedAny: () => Promise<void>;
  showToast: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

/**
 * Bulk AI draft generator for up to 10 selected draft products at a time.
 * Always saves as DRAFT only — never auto-publishes products.
 */
export const BulkAiDraftModal: React.FC<BulkAiDraftModalProps> = ({
  drafts,
  categories,
  pricingMarginType,
  pricingMarginValue,
  lang,
  onClose,
  onSavedAny,
  showToast,
}) => {
  const isBn = lang === 'bn';
  const [generating, setGenerating] = useState(false);
  const [savingAll, setSavingAll] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [items, setItems] = useState<EditableBulkDraft[] | null>(null);

  const activeCategories = useMemo(
    () => categories.filter((c) => !c.isArchived && c.slug !== 'ebooks'),
    [categories]
  );

  const handleGenerate = async () => {
    setGenerating(true);
    setErrorMsg(null);
    try {
      const results = await generateBulkAiProductDrafts({
        products: drafts,
        categories: activeCategories,
        margin: { type: pricingMarginType, value: pricingMarginValue },
      });

      const mapped: EditableBulkDraft[] = drafts.map((prod, idx) => {
        const res: AiDraftResultPayload | undefined =
          results.find((r) => r.id && r.id === prod.id) || results[idx];
        if (!res || !res.ok) {
          return {
            product: prod,
            ok: false,
            error: res?.error || (isBn ? 'AI তৈরি ব্যর্থ হয়েছে।' : 'AI generation failed.'),
            nameEn: prod.name,
            nameBn: prod.nameBn || '',
            descriptionEn: prod.description || '',
            descriptionBn: prod.descriptionBn || '',
            seoTitle: prod.seoTitle || '',
            seoDescription: prod.seoDescription || '',
            slug: prod.slug || '',
            seoTagsText: (prod.seoTags || []).join(', '),
            categorySlug: prod.categorySlug || '',
            sellingPrice: String(prod.sellingPrice || ''),
            spellingFixes: [],
            warnings: [],
          };
        }
        return {
          product: prod,
          ok: true,
          nameEn: res.nameEn || prod.name,
          nameBn: res.nameBn || '',
          descriptionEn: res.descriptionEn || prod.description || '',
          descriptionBn: res.descriptionBn || '',
          seoTitle: res.seoTitle || '',
          seoDescription: res.seoDescription || '',
          slug: res.slug || prod.slug || '',
          seoTagsText: (res.seoTags || []).join(', '),
          categorySlug: res.categorySlug || prod.categorySlug || '',
          sellingPrice:
            typeof res.suggestedSellingPrice === 'number' && res.suggestedSellingPrice > 0
              ? String(res.suggestedSellingPrice)
              : String(prod.sellingPrice || ''),
          spellingFixes: res.spellingFixes || [],
          warnings: res.warnings || [],
        };
      });
      setItems(mapped);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : isBn
          ? 'বাল্ক AI তৈরি করা যায়নি।'
          : 'Bulk AI generation failed.'
      );
    } finally {
      setGenerating(false);
    }
  };

  const saveOneDraft = async (idx: number): Promise<boolean> => {
    if (!items) return false;
    const entry = items[idx];
    if (!entry || !entry.ok) return false;
    setItems((prev) =>
      prev ? prev.map((it, i) => (i === idx ? { ...it, saving: true } : it)) : prev
    );
    try {
      const p = entry.product;
      const cat = activeCategories.find((c) => c.slug === entry.categorySlug);
      const parsedPrice = Number(entry.sellingPrice);
      await adminSaveProduct({
        id: p.id,
        name: entry.nameEn.trim() || p.name,
        nameBn: entry.nameBn.trim() || undefined,
        sku: p.sku,
        brand: p.brand,
        subcategory: p.subcategory,
        categorySlug: cat?.slug || p.categorySlug,
        categoryName: cat?.name || p.categoryName,
        sellingPrice:
          Number.isFinite(parsedPrice) && parsedPrice > 0 ? Math.round(parsedPrice) : p.sellingPrice,
        originalPrice: p.originalPrice,
        supplierCost: p.supplierCost,
        applicableExpenses: p.applicableExpenses || 0,
        supplierSku: p.supplierSku,
        supplierSource: p.supplierSource,
        stock: p.stock,
        description: entry.descriptionEn.trim(),
        descriptionBn: entry.descriptionBn.trim() || undefined,
        images: p.images,
        features: p.features,
        specs: p.specs,
        variants: p.variants,
        deliveryEstimateDhaka: p.deliveryEstimateDhaka,
        deliveryEstimateOutside: p.deliveryEstimateOutside,
        returnWindowDays: p.returnWindowDays,
        // Never overwrite existing storefront tags; only update seoTags.
        tags: p.tags,
        seoTags: normalizeSeoTags(entry.seoTagsText),
        // Always save as DRAFT — never auto-publish!
        status: 'draft',
        isArchived: false,
        slug: entry.slug.trim() || p.slug,
        seoTitle: entry.seoTitle.trim() || undefined,
        seoDescription: entry.seoDescription.trim() || undefined,
        primaryImageAlt: p.primaryImageAlt,
        canonicalUrlOverride: p.canonicalUrlOverride,
        videoUrl: p.videoUrl,
        videoTitle: p.videoTitle,
        externalLinkUrl: p.externalLinkUrl,
        externalLinkLabel: p.externalLinkLabel,
      });
      setItems((prev) =>
        prev ? prev.map((it, i) => (i === idx ? { ...it, saving: false, saved: true } : it)) : prev
      );
      return true;
    } catch (err) {
      setItems((prev) =>
        prev ? prev.map((it, i) => (i === idx ? { ...it, saving: false } : it)) : prev
      );
      showToast(
        toCustomerSafeError(err, lang, 'ড্রাফট সেভ করা যায়নি।', 'Failed to save draft.'),
        'error'
      );
      return false;
    }
  };

  const handleSaveAll = async () => {
    if (!items) return;
    setSavingAll(true);
    let savedCount = 0;
    for (let i = 0; i < items.length; i++) {
      if (items[i].ok && !items[i].saved) {
        const ok = await saveOneDraft(i);
        if (ok) savedCount += 1;
      }
    }
    setSavingAll(false);
    if (savedCount > 0) {
      await onSavedAny();
      showToast(
        isBn
          ? `${savedCount}টি ড্রাফট সংরক্ষিত হয়েছে (কোনটিই অটো-পাবলিশ হয়নি)।`
          : `Saved ${savedCount} draft(s). None were auto-published.`,
        'success'
      );
    }
  };

  const patchItem = (idx: number, patch: Partial<EditableBulkDraft>) => {
    setItems((prev) => (prev ? prev.map((it, i) => (i === idx ? { ...it, ...patch } : it)) : prev));
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5"
      onClick={() => !generating && !savingAll && onClose()}
    >
      <div
        className="w-full max-w-4xl max-h-[92vh] bg-white rounded-2xl shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900 flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-[#0B5FD7]" />
              <span>
                {isBn
                  ? `বাল্ক AI দিয়ে তৈরি করুন (${drafts.length}টি ড্রাফট)`
                  : `Bulk AI Draft Generation (${drafts.length} draft(s))`}
              </span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {isBn
                ? 'সর্বোচ্চ ১০টি ড্রাফট একসাথে। কোনো পণ্য অটো-পাবলিশ হবে না — রিভিউ করে ড্রাফট হিসেবে সেভ করুন।'
                : 'Max 10 drafts per batch. Products stay Draft only — review and edit before saving.'}
            </p>
          </div>
          <button
            type="button"
            disabled={generating || savingAll}
            onClick={onClose}
            className="w-8 h-8 rounded-lg border border-slate-200 hover:bg-slate-50 flex items-center justify-center text-slate-600 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {!items && (
            <div className="space-y-4">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs space-y-2">
                <p className="font-bold text-slate-900">
                  {isBn ? 'নির্বাচিত ড্রাফট পণ্যসমূহ:' : 'Selected Draft Products:'}
                </p>
                <ul className="space-y-1 text-slate-700 list-disc list-inside">
                  {drafts.map((d) => (
                    <li key={d.id}>
                      {d.name}{' '}
                      <span className="text-slate-500">
                        ({d.supplierCost > 0 ? `Cost ৳${d.supplierCost}` : isBn ? 'কস্ট নেই' : 'no cost'}
                        {d.images?.length ? `, ${d.images.length} img` : ', no img'})
                      </span>
                    </li>
                  ))}
                </ul>
                <p className="text-[11px] text-[#0F766E] pt-1">
                  {isBn
                    ? `প্রাইসিং মার্জিন: ${pricingMarginType === 'fixed' ? `৳${pricingMarginValue}` : `${pricingMarginValue}%`} (১০ টাকার গুণিতকে রাউন্ড আপ)`
                    : `Pricing margin: ${pricingMarginType === 'fixed' ? `৳${pricingMarginValue}` : `${pricingMarginValue}%`} (rounded up to nearest ৳10)`}
                </p>
              </div>

              {errorMsg && (
                <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <button
                type="button"
                disabled={generating}
                onClick={() => void handleGenerate()}
                className="h-10 px-5 rounded-lg bg-[#0B5FD7] hover:bg-[#084BB0] text-white text-sm font-bold inline-flex items-center gap-2 disabled:opacity-60 cursor-pointer"
              >
                {generating ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Sparkles className="w-4 h-4" />
                )}
                <span>
                  {generating
                    ? isBn
                      ? 'AI দিয়ে তৈরি হচ্ছে...'
                      : 'Generating...'
                    : isBn
                    ? 'AI দিয়ে তৈরি করুন'
                    : 'Generate Drafts with AI'}
                </span>
              </button>
            </div>
          )}

          {items && (
            <div className="space-y-4">
              {items.map((item, idx) => (
                <div
                  key={item.product.id}
                  className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-bold text-slate-900">
                      #{idx + 1} · {item.product.name}
                    </p>
                    {item.saved && (
                      <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {isBn ? 'ড্রাফট সংরক্ষিত' : 'Saved as Draft'}
                      </span>
                    )}
                    {!item.ok && (
                      <span className="text-red-700 font-semibold">{item.error}</span>
                    )}
                  </div>

                  {item.ok && (
                    <>
                      {item.spellingFixes.length > 0 && (
                        <p className="text-[11px] text-blue-800 bg-blue-50 border border-blue-200 rounded-lg px-2.5 py-1.5">
                          <strong>{isBn ? 'বানান ঠিক হয়েছে:' : 'Spelling fixed:'}</strong>{' '}
                          {item.spellingFixes.join(', ')}
                        </p>
                      )}
                      {item.warnings.length > 0 && (
                        <div className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-2 text-[11px] text-amber-900 space-y-0.5">
                          {item.warnings.map((w, wi) => (
                            <p key={wi}>· {w}</p>
                          ))}
                        </div>
                      )}

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div>
                          <label className="block font-semibold text-slate-700 mb-0.5">
                            English Title
                          </label>
                          <input
                            value={item.nameEn}
                            onChange={(e) => patchItem(idx, { nameEn: e.target.value })}
                            className="w-full h-9 px-2.5 rounded-lg border border-slate-300 bg-white text-xs"
                          />
                        </div>
                        <div>
                          <label className="block font-semibold text-slate-700 mb-0.5">
                            বাংলা শিরোনাম
                          </label>
                          <input
                            value={item.nameBn}
                            onChange={(e) => patchItem(idx, { nameBn: e.target.value })}
                            className="w-full h-9 px-2.5 rounded-lg border border-slate-300 bg-white text-xs"
                          />
                        </div>
                        <div>
                          <label className="block font-semibold text-slate-700 mb-0.5">
                            Category (existing only)
                          </label>
                          <select
                            value={item.categorySlug}
                            onChange={(e) => patchItem(idx, { categorySlug: e.target.value })}
                            className="w-full h-9 px-2.5 rounded-lg border border-slate-300 bg-white text-xs"
                          >
                            <option value="">{isBn ? 'নির্বাচন করুন...' : 'Select category...'}</option>
                            {activeCategories.map((c) => (
                              <option key={c.id} value={c.slug}>
                                {c.name}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block font-semibold text-slate-700 mb-0.5">
                            {isBn ? 'বিক্রয় মূল্য (৳, রাউন্ড আপ)' : 'Suggested Sale Price (৳)'}
                          </label>
                          <input
                            type="number"
                            min={1}
                            value={item.sellingPrice}
                            onChange={(e) => patchItem(idx, { sellingPrice: e.target.value })}
                            className="w-full h-9 px-2.5 rounded-lg border border-slate-300 bg-white text-xs tabular-nums"
                          />
                        </div>
                        <div>
                          <label className="block font-semibold text-slate-700 mb-0.5">
                            English Description
                          </label>
                          <textarea
                            rows={3}
                            value={item.descriptionEn}
                            onChange={(e) => patchItem(idx, { descriptionEn: e.target.value })}
                            className="w-full p-2 rounded-lg border border-slate-300 bg-white text-xs"
                          />
                        </div>
                        <div>
                          <label className="block font-semibold text-slate-700 mb-0.5">
                            বাংলা বিবরণ
                          </label>
                          <textarea
                            rows={3}
                            value={item.descriptionBn}
                            onChange={(e) => patchItem(idx, { descriptionBn: e.target.value })}
                            className="w-full p-2 rounded-lg border border-slate-300 bg-white text-xs"
                          />
                        </div>
                        <div>
                          <label className="block font-semibold text-slate-700 mb-0.5">
                            URL Slug
                          </label>
                          <input
                            value={item.slug}
                            onChange={(e) => patchItem(idx, { slug: e.target.value })}
                            className="w-full h-9 px-2.5 rounded-lg border border-slate-300 bg-white text-xs font-mono"
                          />
                        </div>
                        <div>
                          <label className="block font-semibold text-slate-700 mb-0.5">
                            SEO Tags (comma-separated, separate from storefront tags)
                          </label>
                          <input
                            value={item.seoTagsText}
                            onChange={(e) => patchItem(idx, { seoTagsText: e.target.value })}
                            className="w-full h-9 px-2.5 rounded-lg border border-slate-300 bg-white text-xs"
                          />
                        </div>
                      </div>

                      <div className="flex justify-end">
                        <button
                          type="button"
                          disabled={item.saving || item.saved}
                          onClick={() => void saveOneDraft(idx).then((ok) => ok && onSavedAny())}
                          className="h-8 px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-800 inline-flex items-center gap-1 disabled:opacity-50 cursor-pointer"
                        >
                          {item.saving ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Save className="w-3.5 h-3.5" />
                          )}
                          <span>{isBn ? 'ড্রাফট সেভ' : 'Save Draft'}</span>
                        </button>
                      </div>
                    </>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex items-center justify-between gap-2">
          <button
            type="button"
            disabled={generating || savingAll}
            onClick={onClose}
            className="h-9 px-4 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 cursor-pointer"
          >
            {isBn ? 'বন্ধ করুন' : 'Close'}
          </button>
          {items && items.some((i) => i.ok && !i.saved) && (
            <button
              type="button"
              disabled={savingAll}
              onClick={() => void handleSaveAll()}
              className="h-9 px-5 rounded-lg bg-[#0F766E] hover:bg-[#0D625C] text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-60 cursor-pointer"
            >
              {savingAll ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
              <span>{isBn ? 'সবগুলো ড্রাফট হিসেবে সেভ করুন' : 'Save All as Drafts'}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
