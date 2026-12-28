import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, Globe, Share2 } from 'lucide-react';
import {
  buildCanonicalUrl,
  formatProductDescription,
  formatProductTitle,
  getDescriptionGuidance,
  getTitleGuidance,
  isValidCanonicalOverride,
  normalizeSeoSlug,
  toAbsoluteUrl,
  validateSeoSlug,
} from '../utils/seo';

export interface AdminProductSeoValue {
  slug: string;
  seoTitle: string;
  seoDescription: string;
  primaryImageAlt: string;
  canonicalUrlOverride: string;
}

interface AdminProductSeoFieldsProps {
  value: AdminProductSeoValue;
  onChange: (patch: Partial<AdminProductSeoValue>) => void;
  productName: string;
  productDescription: string;
  categoryName: string;
  sellingPrice: number;
  primaryImageUrl?: string;
  productId?: string;
  existingSlugs: Array<{ id: string; slug: string }>;
  lang: 'en' | 'bn';
}

const guidanceTone = (status: 'empty' | 'short' | 'optimal' | 'long') => {
  if (status === 'optimal') return 'text-emerald-700';
  if (status === 'long') return 'text-amber-700';
  if (status === 'short') return 'text-sky-700';
  return 'text-[#565959]';
};

export const AdminProductSeoFields: React.FC<AdminProductSeoFieldsProps> = ({
  value,
  onChange,
  productName,
  productDescription,
  categoryName,
  sellingPrice,
  primaryImageUrl,
  productId,
  existingSlugs,
  lang,
}) => {
  const [open, setOpen] = useState(
    Boolean(
      value.seoTitle ||
        value.seoDescription ||
        value.primaryImageAlt ||
        value.canonicalUrlOverride
    )
  );

  const slugCheck = useMemo(
    () => validateSeoSlug(value.slug, existingSlugs, productId),
    [value.slug, existingSlugs, productId]
  );

  const effectiveSlug = value.slug.trim()
    ? slugCheck.normalized || normalizeSeoSlug(value.slug, 'product')
    : normalizeSeoSlug(productName, 'product');

  const previewTitle = formatProductTitle({
    name: productName || 'Product Name',
    seoTitle: value.seoTitle || undefined,
  });
  const previewDescription = formatProductDescription({
    name: productName || 'Product Name',
    description: productDescription,
    categoryName,
    sellingPrice: Number.isFinite(sellingPrice) ? sellingPrice : 0,
    seoDescription: value.seoDescription || undefined,
  });
  const canonicalValid = isValidCanonicalOverride(value.canonicalUrlOverride);
  const previewUrl =
    value.canonicalUrlOverride.trim() && canonicalValid
      ? value.canonicalUrlOverride.trim()
      : buildCanonicalUrl(`/product/${effectiveSlug}`);
  const previewImage = toAbsoluteUrl(primaryImageUrl);

  const titleGuidance = getTitleGuidance(value.seoTitle);
  const descGuidance = getDescriptionGuidance(value.seoDescription);

  return (
    <div className="sm:col-span-2 lg:col-span-3 rounded-xl border border-[#D5D9D9] bg-[#F8FAFC] overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="w-full px-4 py-3 flex items-center justify-between text-left hover:bg-[#F1F5F9] transition-colors"
      >
        <div className="flex items-center gap-2">
          <Globe className="w-4 h-4 text-[#007185]" />
          <span className="text-xs font-bold text-[#0F1111]">
            {lang === 'bn'
              ? 'SEO ও সোশ্যাল প্রিভিউ (ঐচ্ছিক)'
              : 'SEO & Social Preview (Optional)'}
          </span>
        </div>
        {open ? (
          <ChevronUp className="w-4 h-4 text-[#565959]" />
        ) : (
          <ChevronDown className="w-4 h-4 text-[#565959]" />
        )}
      </button>

      {open && (
        <div className="px-4 pb-4 pt-2 border-t border-[#E2E8F0] space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-[#374151] mb-1">
                {lang === 'bn' ? 'প্রোডাক্ট URL স্লাগ' : 'URL Slug'}
              </label>
              <input
                type="text"
                value={value.slug}
                onChange={(e) => onChange({ slug: e.target.value })}
                placeholder={normalizeSeoSlug(productName, 'product-slug')}
                className="w-full h-9 px-3 rounded-lg border border-[#D5D9D9] bg-white text-xs text-[#0F1111] focus:outline-none focus:border-[#007185]"
              />
              {!slugCheck.valid ? (
                <p className="text-[11px] text-[#B12704] mt-1 font-medium">{slugCheck.error}</p>
              ) : (
                <p className="text-[11px] text-[#565959] mt-1 truncate">
                  /product/{effectiveSlug}
                </p>
              )}
            </div>

            <div>
              <label className="block text-[11px] font-bold text-[#374151] mb-1">
                {lang === 'bn' ? 'প্রধান ছবির Alt টেক্সট' : 'Primary Image Alt Text'}
              </label>
              <input
                type="text"
                maxLength={160}
                value={value.primaryImageAlt}
                onChange={(e) => onChange({ primaryImageAlt: e.target.value })}
                placeholder={productName || 'Descriptive image text'}
                className="w-full h-9 px-3 rounded-lg border border-[#D5D9D9] bg-white text-xs text-[#0F1111] focus:outline-none focus:border-[#007185]"
              />
              <p className="text-[11px] text-[#565959] mt-1">
                {lang === 'bn'
                  ? 'ছবির সংক্ষিপ্ত বর্ণনা (অ্যাক্সেসিবিলিটি ও সার্চের জন্য)।'
                  : 'Clear visual description for accessibility and image search.'}
              </p>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-[11px] font-bold text-[#374151] mb-1">
                {lang === 'bn' ? 'SEO টাইটেল (ঐচ্ছিক)' : 'SEO Title Override (Optional)'}
              </label>
              <input
                type="text"
                maxLength={120}
                value={value.seoTitle}
                onChange={(e) => onChange({ seoTitle: e.target.value })}
                placeholder={`${productName || 'Product Name'} | BazarMart BD`}
                className="w-full h-9 px-3 rounded-lg border border-[#D5D9D9] bg-white text-xs text-[#0F1111] focus:outline-none focus:border-[#007185]"
              />
              <p className={`text-[11px] mt-1 ${guidanceTone(titleGuidance.status)}`}>
                {titleGuidance.message}
              </p>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-[11px] font-bold text-[#374151] mb-1">
                {lang === 'bn'
                  ? 'মেটা ডেসক্রিপশন (ঐচ্ছিক)'
                  : 'Meta Description Override (Optional)'}
              </label>
              <textarea
                rows={2}
                maxLength={220}
                value={value.seoDescription}
                onChange={(e) => onChange({ seoDescription: e.target.value })}
                placeholder={previewDescription}
                className="w-full px-3 py-2 rounded-lg border border-[#D5D9D9] bg-white text-xs text-[#0F1111] focus:outline-none focus:border-[#007185]"
              />
              <p className={`text-[11px] mt-1 ${guidanceTone(descGuidance.status)}`}>
                {descGuidance.message}
              </p>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-[11px] font-bold text-[#374151] mb-1">
                {lang === 'bn'
                  ? 'ক্যানোনিকাল URL ওভাররাইড (ঐচ্ছিক, https://)'
                  : 'Canonical URL Override (Optional, https://)'}
              </label>
              <input
                type="url"
                maxLength={300}
                value={value.canonicalUrlOverride}
                onChange={(e) => onChange({ canonicalUrlOverride: e.target.value })}
                placeholder={buildCanonicalUrl(`/product/${effectiveSlug}`)}
                className="w-full h-9 px-3 rounded-lg border border-[#D5D9D9] bg-white text-xs text-[#0F1111] focus:outline-none focus:border-[#007185]"
              />
              {!canonicalValid && (
                <p className="text-[11px] text-[#B12704] mt-1 font-medium">
                  Must be a valid https:// URL or left empty.
                </p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
            <div className="rounded-lg border border-[#E2E8F0] bg-white p-3 space-y-1">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#565959]">
                Google Search Preview
              </p>
              <p className="text-[11px] text-[#006621] truncate">{previewUrl}</p>
              <p className="text-sm font-semibold text-[#1A0DAB] line-clamp-1">{previewTitle}</p>
              <p className="text-xs text-[#4D5156] line-clamp-2">{previewDescription}</p>
            </div>

            <div className="rounded-lg border border-[#E2E8F0] bg-white overflow-hidden flex flex-col">
              <div className="px-3 py-1.5 bg-[#F1F5F9] border-b border-[#E2E8F0] flex items-center gap-1.5">
                <Share2 className="w-3 h-3 text-[#565959]" />
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#565959]">
                  Social Share Card Preview
                </span>
              </div>
              <div className="p-2.5 flex items-center gap-3">
                <div className="w-16 h-16 rounded-md bg-[#F3F4F6] border border-[#E5E7EB] overflow-hidden shrink-0">
                  <img
                    src={previewImage}
                    alt={value.primaryImageAlt || productName || 'Preview'}
                    className="w-full h-full object-cover"
                    referrerPolicy="no-referrer"
                  />
                </div>
                <div className="min-w-0 flex-1 space-y-0.5">
                  <p className="text-[10px] uppercase text-[#565959] truncate">bazarmartbd.com</p>
                  <p className="text-xs font-bold text-[#0F1111] line-clamp-1">{previewTitle}</p>
                  <p className="text-[11px] text-[#565959] line-clamp-2">{previewDescription}</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
