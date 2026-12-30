import type { PricingMarginType, ProductVariant, PublicProduct } from '../types/commerce';

export const DEFAULT_MARGIN_TYPE: PricingMarginType = 'percent';
export const DEFAULT_MARGIN_VALUE = 30;
export const MAX_SEO_TAGS = 12;
export const MAX_SEO_TAG_LENGTH = 40;

/**
 * Calculates sale price from private supplier cost + admin margin, rounded UP to nearest 10 taka.
 * Returns null if supplierCost is missing, non-finite, or <= 0.
 */
export function calculateRoundedSalePrice(
  supplierCost: number | null | undefined,
  marginType: PricingMarginType = DEFAULT_MARGIN_TYPE,
  marginValue: number = DEFAULT_MARGIN_VALUE
): number | null {
  const cost = Number(supplierCost);
  if (!Number.isFinite(cost) || cost <= 0) {
    return null;
  }

  const safeMargin = Number(marginValue);
  const effectiveMargin = Number.isFinite(safeMargin) && safeMargin >= 0 ? safeMargin : 0;

  const rawPrice =
    marginType === 'fixed'
      ? cost + effectiveMargin
      : cost + (cost * effectiveMargin) / 100;

  if (!Number.isFinite(rawPrice) || rawPrice <= 0) {
    return null;
  }

  // Round UP to the nearest 10 BDT. Guard against floating-point noise like 130.00000000000003.
  const stabilized = Math.round(rawPrice * 100) / 100;
  return Math.ceil(stabilized / 10) * 10;
}

const SIZE_REQUIRED_PATTERN =
  /\b(apparel|clothing|fashion|wear|mens|men|womens|women|kids|kid|boy|girl|baby|panjabi|punjabi|kurta|kameez|salwar|saree|sari|lehenga|t-?shirt|polo|shirt|hoodie|sweater|jacket|coat|blazer|trouser|pant|jeans|legging|short|joggers?|shoe|shoes|footwear|sandal|sneaker|boot|heel|loafer|slipper|dress|abaya|borka|hijab|innerwear|lingerie|sock|winter-?fashion)\b/i;

/**
 * Determines whether a category requires explicit size variants before publishing live.
 * Uses only category slug/name heuristics — never invents sizes automatically.
 */
export function isSizeRequiredCategory(
  categorySlug?: string | null,
  categoryName?: string | null
): boolean {
  const combined = `${categorySlug ?? ''} ${categoryName ?? ''}`.replace(/[-_]/g, ' ').trim();
  if (!combined) return false;
  return SIZE_REQUIRED_PATTERN.test(combined);
}

/**
 * Returns true if the product already defines at least one active size variant.
 */
export function hasSizeVariant(variants?: ProductVariant[] | null): boolean {
  if (!Array.isArray(variants) || variants.length === 0) return false;
  return variants.some(
    (v) =>
      v &&
      v.type === 'size' &&
      v.active !== false &&
      String(v.label || v.value || '').trim().length > 0
  );
}

/**
 * Normalizes, deduplicates, trims, and bounds `seoTags` (separate from storefront `tags`).
 */
export function normalizeSeoTags(raw: unknown): string[] {
  let list: unknown[] = [];
  if (Array.isArray(raw)) {
    list = raw;
  } else if (typeof raw === 'string') {
    list = raw.split(',');
  } else {
    return [];
  }

  const out: string[] = [];
  const seen = new Set<string>();
  for (const item of list) {
    const cleaned = String(item ?? '')
      .replace(/[\r\n\t]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, MAX_SEO_TAG_LENGTH);
    if (!cleaned) continue;
    const key = cleaned.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(cleaned);
    if (out.length >= MAX_SEO_TAGS) break;
  }
  return out;
}

/**
 * Localized product title helper: uses `nameBn` in Bangla mode when non-empty,
 * otherwise falls back to English `name`.
 */
export function getLocalizedProductName(
  product: Pick<PublicProduct, 'name' | 'nameBn'>,
  lang: 'en' | 'bn'
): string {
  if (lang === 'bn') {
    const bn = String(product.nameBn ?? '').trim();
    if (bn) return bn;
  }
  return String(product.name ?? '');
}

/**
 * Localized product description helper: uses `descriptionBn` in Bangla mode when non-empty,
 * otherwise falls back to English `description`.
 */
export function getLocalizedProductDescription(
  product: Pick<PublicProduct, 'description' | 'descriptionBn'>,
  lang: 'en' | 'bn'
): string {
  if (lang === 'bn') {
    const bn = String(product.descriptionBn ?? '').trim();
    if (bn) return bn;
  }
  return String(product.description ?? '');
}
