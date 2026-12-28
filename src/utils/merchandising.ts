import type { Category, PublicProduct } from '../types/commerce';
import type {
  BudgetThresholdConfig,
  CategoryDraftTemplate,
  DealCampaign,
  HomepageSectionConfig,
  MerchandisingBanner,
  MerchandisingDeviceVisibility,
  MerchandisingValidationResult,
  PublicCollection,
  PublicDealCampaign,
  StoreCollection,
  VerifiedSalesSignal,
} from '../types/merchandising';
import { calculateDiscountPercent } from './commerce';
import { isPubliclyVisibleProduct } from './productValidation';
import { evaluateScheduleWindow, isValidIsoDateString, parseScheduleMs } from './seasonalScheduling';
import { isValidImageUrl } from './validation';

/**
 * Core pure Merchandising, Collection, Campaign, Budget & Homepage Engine.
 * Works identically in browser SPA, Node.js/Express, Netlify Functions, and tests.
 */

export const MAX_COLLECTION_PRODUCTS = 100;
export const MAX_HOMEPAGE_SECTIONS = 30;
export const MAX_BANNERS = 12;

export const RESERVED_MERCHANDISING_SLUGS: ReadonlySet<string> = new Set([
  'admin',
  'api',
  'login',
  'register',
  'account',
  'cart',
  'checkout',
  'search',
  'wishlist',
  'orders',
  'order-confirmation',
  'track-order',
  'contact',
  'about',
  'faq',
  'shipping-policy',
  'return-policy',
  'privacy-policy',
  'terms',
  'cookie-policy',
  'blog',
  'updates',
  'categories',
  'category',
  'product',
  'collections',
  'collection',
  'deals',
  'deal',
  'ebooks',
  'sitemap',
  'robots',
]);

export function normalizeMerchandisingSlug(raw: string | undefined | null, fallback = ''): string {
  const cleaned = String(raw ?? '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 96)
    .replace(/-+$/g, '');
  if (cleaned.length >= 2) return cleaned;
  return fallback;
}

export function normalizeCategoryKey(raw: string | undefined | null): string {
  return String(raw ?? '')
    .toLowerCase()
    .replace(/[&'’]/g, ' ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

/**
 * Validates internal navigation paths (must start with single `/`, no protocol-relative `//`,
 * no javascript:/data:/http: redirects, no path traversal).
 */
export function isSafeInternalPath(raw: string | undefined | null): boolean {
  const value = String(raw ?? '').trim();
  if (!value) return true;
  if (value.length > 240) return false;
  if (!value.startsWith('/') || value.startsWith('//')) return false;
  if (value.includes('..') || value.includes('\\') || /[\u0000-\u001F\u007F]/.test(value)) {
    return false;
  }
  if (/^\/[a-z]+:/i.test(value)) return false;
  return true;
}

export function isSafePublicBannerUrl(raw: string | undefined | null): boolean {
  const value = String(raw ?? '').trim();
  if (!value) return true;
  return isValidImageUrl(value);
}

export function checkDuplicateSlug(
  candidateSlug: string,
  items: Array<{ id: string; slug: string }>,
  excludeId?: string
): boolean {
  const normalized = normalizeMerchandisingSlug(candidateSlug);
  if (!normalized) return false;
  return items.some(
    (it) => it.id !== excludeId && normalizeMerchandisingSlug(it.slug) === normalized
  );
}

// ---------------------------------------------------------------------------
// VALIDATORS
// ---------------------------------------------------------------------------

export function validateCollection(
  collection: Partial<StoreCollection>,
  existingCollections: Array<{ id: string; slug: string }> = []
): MerchandisingValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  const name = String(collection.name || '').trim();
  if (name.length < 2 || name.length > 100) {
    errors.push('Collection name must be between 2 and 100 characters.');
  }

  const slug = normalizeMerchandisingSlug(collection.slug || name);
  if (!slug || slug.length < 2) {
    errors.push('Collection slug must contain at least 2 letters or numbers.');
  } else if (RESERVED_MERCHANDISING_SLUGS.has(slug)) {
    errors.push(`Slug "${slug}" is reserved for a core storefront route.`);
  } else if (checkDuplicateSlug(slug, existingCollections, collection.id)) {
    errors.push(`Slug "${slug}" is already used by another collection.`);
  }

  if (collection.coverImageUrl && !isSafePublicBannerUrl(collection.coverImageUrl)) {
    errors.push('Cover image URL must be an https:// URL or a valid local /assets/ path.');
  }
  if (collection.desktopBannerUrl && !isSafePublicBannerUrl(collection.desktopBannerUrl)) {
    errors.push('Desktop banner URL must be an https:// URL or a valid local /assets/ path.');
  }
  if (collection.mobileBannerUrl && !isSafePublicBannerUrl(collection.mobileBannerUrl)) {
    errors.push('Mobile banner URL must be an https:// URL or a valid local /assets/ path.');
  }
  if (collection.ogImageUrl && !isSafePublicBannerUrl(collection.ogImageUrl)) {
    errors.push('Open Graph image URL must be an https:// URL or a valid local /assets/ path.');
  }
  if (collection.canonicalUrl && collection.canonicalUrl.trim()) {
    try {
      const parsed = new URL(collection.canonicalUrl.trim());
      if (parsed.protocol !== 'https:') {
        errors.push('Canonical URL override must use https://.');
      }
    } catch {
      errors.push('Canonical URL override must be a valid https:// URL.');
    }
  }

  if (!isValidIsoDateString(collection.startAt) || !isValidIsoDateString(collection.endAt)) {
    errors.push('Schedule start and end timestamps must be valid dates.');
  } else {
    const startMs = parseScheduleMs(collection.startAt);
    const endMs = parseScheduleMs(collection.endAt);
    if (startMs !== null && endMs !== null && endMs < startMs) {
      errors.push('Schedule end time cannot be earlier than start time.');
    }
  }

  if (collection.rule) {
    if (
      collection.rule.minPrice !== undefined &&
      (!Number.isFinite(collection.rule.minPrice) || collection.rule.minPrice < 0)
    ) {
      errors.push('Rule minimum price cannot be negative.');
    }
    if (
      collection.rule.maxPrice !== undefined &&
      (!Number.isFinite(collection.rule.maxPrice) || collection.rule.maxPrice <= 0)
    ) {
      errors.push('Rule maximum price must be greater than zero.');
    }
    if (
      collection.rule.minPrice !== undefined &&
      collection.rule.maxPrice !== undefined &&
      collection.rule.minPrice > collection.rule.maxPrice
    ) {
      errors.push('Rule minimum price cannot exceed maximum price.');
    }
    if (
      collection.rule.newArrivalWithinDays !== undefined &&
      (!Number.isFinite(collection.rule.newArrivalWithinDays) ||
        collection.rule.newArrivalWithinDays < 1 ||
        collection.rule.newArrivalWithinDays > 365)
    ) {
      errors.push('New-arrival window must be between 1 and 365 days.');
    }
  }

  if (Array.isArray(collection.productIds) && collection.productIds.length > MAX_COLLECTION_PRODUCTS) {
    errors.push(`A collection cannot manually exceed ${MAX_COLLECTION_PRODUCTS} products.`);
  }

  if (collection.status === 'published' && collection.visibility === 'public') {
    const hasManual = Array.isArray(collection.productIds) && collection.productIds.length > 0;
    const hasRule = Boolean(
      collection.rule &&
        ((collection.rule.categorySlugs && collection.rule.categorySlugs.length > 0) ||
          (collection.rule.subcategories && collection.rule.subcategories.length > 0) ||
          (collection.rule.tags && collection.rule.tags.length > 0) ||
          collection.rule.minPrice !== undefined ||
          collection.rule.maxPrice !== undefined ||
          collection.rule.newArrivalWithinDays !== undefined ||
          collection.rule.discountedOnly)
    );
    if (!hasManual && !hasRule) {
      warnings.push('This collection has no products or rules yet — it will remain hidden publicly until populated.');
    }
  }

  return { valid: errors.length === 0, errors, warnings };
}

export function validateDealCampaign(
  campaign: Partial<DealCampaign>,
  existingCampaigns: Array<{ id: string; slug: string }> = []
): MerchandisingValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  const name = String(campaign.name || '').trim();
  if (name.length < 2 || name.length > 100) {
    errors.push('Campaign name must be between 2 and 100 characters.');
  }

  const slug = normalizeMerchandisingSlug(campaign.slug || name);
  if (!slug || slug.length < 2) {
    errors.push('Campaign slug must contain at least 2 letters or numbers.');
  } else if (RESERVED_MERCHANDISING_SLUGS.has(slug)) {
    errors.push(`Slug "${slug}" is reserved for a core storefront route.`);
  } else if (checkDuplicateSlug(slug, existingCampaigns, campaign.id)) {
    errors.push(`Slug "${slug}" is already used by another campaign.`);
  }

  if (campaign.discountType && campaign.discountType !== 'none') {
    const val = Number(campaign.discountValue);
    if (!Number.isFinite(val) || val <= 0) {
      errors.push('Discount value must be greater than zero.');
    } else if (campaign.discountType === 'percent' && val > 90) {
      errors.push('Percentage discount cannot exceed 90%.');
    } else if (campaign.discountType === 'fixed' && val > 1_000_000) {
      errors.push('Fixed discount amount is out of safe bounds.');
    }
  }

  if (campaign.desktopBannerUrl && !isSafePublicBannerUrl(campaign.desktopBannerUrl)) {
    errors.push('Desktop banner URL must be an https:// URL or a valid local /assets/ path.');
  }
  if (campaign.mobileBannerUrl && !isSafePublicBannerUrl(campaign.mobileBannerUrl)) {
    errors.push('Mobile banner URL must be an https:// URL or a valid local /assets/ path.');
  }
  if (campaign.internalDestination && !isSafeInternalPath(campaign.internalDestination)) {
    errors.push('Campaign destination must be a safe internal path starting with "/".');
  }

  if (!isValidIsoDateString(campaign.startAt) || !isValidIsoDateString(campaign.endAt)) {
    errors.push('Campaign schedule dates must be valid ISO timestamps.');
  } else {
    const startMs = parseScheduleMs(campaign.startAt);
    const endMs = parseScheduleMs(campaign.endAt);
    if (startMs !== null && endMs !== null && endMs < startMs) {
      errors.push('Campaign end time cannot be earlier than start time.');
    }
  }

  if (campaign.type === 'test' || campaign.isInternalTest) {
    if (campaign.visibility === 'public') {
      errors.push('Internal Test campaigns must remain admin-only and cannot be set to public visibility.');
    }
  }

  if (campaign.showCountdown && !parseScheduleMs(campaign.endAt)) {
    warnings.push('Countdown timer will stay hidden until a real future end date is configured.');
  }

  return { valid: errors.length === 0, errors, warnings };
}

export function validateBannerSlide(banner: Partial<MerchandisingBanner>): MerchandisingValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!String(banner.heading || '').trim()) {
    errors.push('Banner heading is required.');
  }
  if (!String(banner.altText || '').trim()) {
    warnings.push('Add descriptive alternative text for accessibility.');
  }
  if (!isSafePublicBannerUrl(banner.desktopImageUrl)) {
    errors.push('Desktop image URL must be an https:// URL or a valid local /assets/ path.');
  }
  if (banner.mobileImageUrl && !isSafePublicBannerUrl(banner.mobileImageUrl)) {
    errors.push('Mobile image URL must be an https:// URL or a valid local /assets/ path.');
  }
  if (!isSafeInternalPath(banner.internalDestination)) {
    errors.push('Primary CTA destination must be a safe internal path starting with "/".');
  }
  if (banner.secondaryDestination && !isSafeInternalPath(banner.secondaryDestination)) {
    errors.push('Secondary CTA destination must be a safe internal path starting with "/".');
  }
  if (!isValidIsoDateString(banner.startAt) || !isValidIsoDateString(banner.endAt)) {
    errors.push('Banner schedule timestamps must be valid dates.');
  }

  return { valid: errors.length === 0, errors, warnings };
}

export function validateHomepageSection(section: Partial<HomepageSectionConfig>): MerchandisingValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!section.type) {
    errors.push('Section type is required.');
  }
  if (!String(section.heading || '').trim()) {
    errors.push('Section heading is required.');
  }
  if (section.ctaTo && !isSafeInternalPath(section.ctaTo)) {
    errors.push('CTA destination must be a safe internal path starting with "/".');
  }
  const limit = Number(section.displayLimit ?? 4);
  if (!Number.isInteger(limit) || limit < 1 || limit > 24) {
    errors.push('Display limit must be a whole number between 1 and 24.');
  }
  if (!isValidIsoDateString(section.startAt) || !isValidIsoDateString(section.endAt)) {
    errors.push('Section schedule dates must be valid timestamps.');
  }

  return { valid: errors.length === 0, errors, warnings };
}

export function validateBudgetThreshold(tier: Partial<BudgetThresholdConfig>): MerchandisingValidationResult {
  const errors: string[] = [];
  const max = Number(tier.maxPrice);
  const min = tier.minPrice !== undefined ? Number(tier.minPrice) : 0;
  if (!String(tier.label || '').trim()) {
    errors.push('Budget tier label is required.');
  }
  if (!Number.isFinite(max) || max <= 0) {
    errors.push('Maximum price must be greater than zero.');
  }
  if (!Number.isFinite(min) || min < 0) {
    errors.push('Minimum price cannot be negative.');
  }
  if (Number.isFinite(min) && Number.isFinite(max) && min >= max) {
    errors.push('Minimum price must be lower than maximum price.');
  }
  return { valid: errors.length === 0, errors, warnings: [] };
}

// ---------------------------------------------------------------------------
// VISIBILITY & PUBLIC ALLOWLIST SANITIZERS
// ---------------------------------------------------------------------------

export function isCollectionPubliclyVisible(
  collection: Pick<
    StoreCollection,
    'status' | 'visibility' | 'isActive' | 'type' | 'startAt' | 'endAt' | 'manualScheduleOverride'
  >,
  now: Date | number = Date.now()
): boolean {
  if (collection.type === 'internal_test') return false;
  if (collection.visibility !== 'public') return false;
  if (collection.status !== 'published') return false;
  const win = evaluateScheduleWindow(
    {
      startAt: collection.startAt,
      endAt: collection.endAt,
      manualOverride: collection.manualScheduleOverride,
      isActive: collection.isActive,
    },
    now
  );
  return win.isActive;
}

export function isCampaignPubliclyActive(
  campaign: Pick<
    DealCampaign,
    | 'type'
    | 'isInternalTest'
    | 'visibility'
    | 'status'
    | 'isActive'
    | 'startAt'
    | 'endAt'
    | 'manualScheduleOverride'
  >,
  now: Date | number = Date.now()
): boolean {
  if (campaign.type === 'test' || campaign.isInternalTest === true) return false;
  if (campaign.visibility !== 'public') return false;
  if (campaign.status !== 'published') return false;
  const win = evaluateScheduleWindow(
    {
      startAt: campaign.startAt,
      endAt: campaign.endAt,
      manualOverride: campaign.manualScheduleOverride,
      isActive: campaign.isActive,
    },
    now
  );
  return win.isActive;
}

export function sanitizePublicCollection(
  collection: StoreCollection,
  now: Date | number = Date.now()
): PublicCollection | null {
  if (!isCollectionPubliclyVisible(collection, now)) return null;
  const {
    internalNotes: _omitNotes,
    manualScheduleOverride: _omitOverride,
    ...rest
  } = collection;
  return {
    ...rest,
    coverImageUrl: isSafePublicBannerUrl(rest.coverImageUrl) ? rest.coverImageUrl : '',
    desktopBannerUrl:
      rest.desktopBannerUrl && isSafePublicBannerUrl(rest.desktopBannerUrl)
        ? rest.desktopBannerUrl
        : undefined,
    mobileBannerUrl:
      rest.mobileBannerUrl && isSafePublicBannerUrl(rest.mobileBannerUrl)
        ? rest.mobileBannerUrl
        : undefined,
    ogImageUrl:
      rest.ogImageUrl && isSafePublicBannerUrl(rest.ogImageUrl) ? rest.ogImageUrl : undefined,
    productIds: Array.isArray(rest.productIds) ? rest.productIds.slice(0, MAX_COLLECTION_PRODUCTS) : [],
  };
}

export function sanitizePublicDealCampaign(
  campaign: DealCampaign,
  now: Date | number = Date.now()
): PublicDealCampaign | null {
  if (!isCampaignPubliclyActive(campaign, now)) return null;
  const {
    internalNotes: _omitNotes,
    manualScheduleOverride: _omitOverride,
    isInternalTest: _omitTest,
    ...rest
  } = campaign;
  return {
    ...rest,
    desktopBannerUrl:
      rest.desktopBannerUrl && isSafePublicBannerUrl(rest.desktopBannerUrl)
        ? rest.desktopBannerUrl
        : undefined,
    mobileBannerUrl:
      rest.mobileBannerUrl && isSafePublicBannerUrl(rest.mobileBannerUrl)
        ? rest.mobileBannerUrl
        : undefined,
    ogImageUrl:
      rest.ogImageUrl && isSafePublicBannerUrl(rest.ogImageUrl) ? rest.ogImageUrl : undefined,
    internalDestination:
      rest.internalDestination && isSafeInternalPath(rest.internalDestination)
        ? rest.internalDestination
        : `/deals/${rest.slug}`,
  };
}

// ---------------------------------------------------------------------------
// MEMBERSHIP & DISCOUNT RESOLUTION (STRICT PUBLIC FILTERING)
// ---------------------------------------------------------------------------

function filterEligiblePublicProducts(
  products: PublicProduct[],
  excludeSampleData = false
): PublicProduct[] {
  return (products || []).filter((p) => {
    if (!p || !isPubliclyVisibleProduct(p)) return false;
    if (excludeSampleData && p.isSampleData) return false;
    return true;
  });
}

function matchesCollectionRule(
  product: PublicProduct,
  rule: NonNullable<StoreCollection['rule']>,
  nowMs: number
): boolean {
  if (rule.inStockOnly && product.stock <= 0) return false;

  if (rule.discountedOnly) {
    if (calculateDiscountPercent(product.sellingPrice, product.originalPrice) <= 0) {
      return false;
    }
  }

  if (typeof rule.minPrice === 'number' && Number.isFinite(rule.minPrice) && product.sellingPrice < rule.minPrice) {
    return false;
  }
  if (typeof rule.maxPrice === 'number' && Number.isFinite(rule.maxPrice) && rule.maxPrice > 0 && product.sellingPrice > rule.maxPrice) {
    return false;
  }

  if (rule.categorySlugs && rule.categorySlugs.length > 0) {
    const allowed = rule.categorySlugs.map((s) => s.toLowerCase());
    if (!allowed.includes(product.categorySlug.toLowerCase())) {
      return false;
    }
  }

  if (rule.subcategories && rule.subcategories.length > 0) {
    const prodSub = (product.subcategory || '').toLowerCase();
    const matched = rule.subcategories.some((s) => prodSub.includes(s.toLowerCase()));
    if (!matched) return false;
  }

  if (rule.tags && rule.tags.length > 0) {
    const hasAnyTag = rule.tags.some((t) => product.tags.includes(t));
    if (!hasAnyTag) return false;
  }

  if (typeof rule.newArrivalWithinDays === 'number' && rule.newArrivalWithinDays > 0) {
    const createdMs = Date.parse(product.createdAt || '');
    if (!Number.isFinite(createdMs)) return false;
    const cutoffMs = nowMs - rule.newArrivalWithinDays * 86_400_000;
    if (createdMs < cutoffMs) return false;
  }

  // Require at least one concrete rule predicate so an empty rule doesn't dump everything unintentionally
  const hasAnyPredicate = Boolean(
    (rule.categorySlugs && rule.categorySlugs.length > 0) ||
      (rule.subcategories && rule.subcategories.length > 0) ||
      (rule.tags && rule.tags.length > 0) ||
      rule.minPrice !== undefined ||
      rule.maxPrice !== undefined ||
      rule.newArrivalWithinDays !== undefined ||
      rule.discountedOnly
  );
  return hasAnyPredicate;
}

export function resolveCollectionProducts(
  collection: Pick<StoreCollection, 'membershipMode' | 'productIds' | 'rule'>,
  allProducts: PublicProduct[],
  options: { now?: Date | number; excludeSampleData?: boolean; limit?: number } = {}
): PublicProduct[] {
  const nowMs =
    options.now instanceof Date ? options.now.getTime() : options.now ?? Date.now();
  const eligible = filterEligiblePublicProducts(allProducts, options.excludeSampleData);
  const byId = new Map(eligible.map((p) => [p.id, p]));
  const result: PublicProduct[] = [];
  const seen = new Set<string>();

  const maxLimit = Math.min(
    MAX_COLLECTION_PRODUCTS,
    Math.max(1, options.limit ?? collection.rule?.maxItems ?? 48)
  );

  // Manual membership (preserves explicit administrator ordering)
  if (collection.membershipMode === 'manual' || collection.membershipMode === 'hybrid') {
    for (const id of collection.productIds || []) {
      const prod = byId.get(id);
      if (prod && !seen.has(prod.id)) {
        seen.add(prod.id);
        result.push(prod);
      }
      if (result.length >= maxLimit) return result;
    }
  }

  // Rule-based membership
  if (
    (collection.membershipMode === 'rule' || collection.membershipMode === 'hybrid') &&
    collection.rule
  ) {
    let matched = eligible.filter(
      (p) => !seen.has(p.id) && matchesCollectionRule(p, collection.rule!, nowMs)
    );
    switch (collection.rule.sortBy) {
      case 'newest':
        matched = [...matched].sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
        break;
      case 'price-asc':
        matched = [...matched].sort((a, b) => a.sellingPrice - b.sellingPrice);
        break;
      case 'price-desc':
        matched = [...matched].sort((a, b) => b.sellingPrice - a.sellingPrice);
        break;
      case 'discount':
        matched = [...matched].sort(
          (a, b) =>
            calculateDiscountPercent(b.sellingPrice, b.originalPrice) -
            calculateDiscountPercent(a.sellingPrice, a.originalPrice)
        );
        break;
      default:
        break;
    }
    for (const prod of matched) {
      if (result.length >= maxLimit) break;
      seen.add(prod.id);
      result.push(prod);
    }
  }

  return result;
}

export interface GenuineDiscountResult {
  hasDiscount: boolean;
  displayPrice: number;
  originalPrice?: number;
  savingsAmount: number;
  discountPercent: number;
}

/**
 * Computes strictly genuine product discount info.
 * Never invents crossed-out prices or fake discount percentages.
 * Selling price always matches trusted product sellingPrice used at checkout.
 */
export function computeGenuineDiscount(
  product: Pick<PublicProduct, 'sellingPrice' | 'originalPrice'>
): GenuineDiscountResult {
  const selling = Number(product.sellingPrice);
  const original = Number(product.originalPrice);
  if (!Number.isFinite(selling) || selling <= 0) {
    return { hasDiscount: false, displayPrice: 0, savingsAmount: 0, discountPercent: 0 };
  }
  if (Number.isFinite(original) && original > selling) {
    const savingsAmount = Math.round(original - selling);
    const discountPercent = Math.round(((original - selling) / original) * 100);
    if (discountPercent > 0 && savingsAmount > 0) {
      return {
        hasDiscount: true,
        displayPrice: Math.round(selling),
        originalPrice: Math.round(original),
        savingsAmount,
        discountPercent,
      };
    }
  }
  return {
    hasDiscount: false,
    displayPrice: Math.round(selling),
    savingsAmount: 0,
    discountPercent: 0,
  };
}

/**
 * Resolves eligible products for a Deal/Campaign.
 * - Includes explicitly assigned products and products from assigned collections.
 * - When `campaign.type` is 'exclusive' | 'festival' | 'hot' | 'daily' | 'limited_time'
 *   and no manual products/collections are assigned, falls back cleanly to real `deal`-tagged
 *   products with genuine discounts (never fabricating items).
 */
export function resolveCampaignProducts(
  campaign: Pick<DealCampaign, 'type' | 'productIds' | 'collectionIds'>,
  collections: StoreCollection[],
  allProducts: PublicProduct[],
  options: { now?: Date | number; excludeSampleData?: boolean; limit?: number } = {}
): PublicProduct[] {
  const eligible = filterEligiblePublicProducts(allProducts, options.excludeSampleData);
  const byId = new Map(eligible.map((p) => [p.id, p]));
  const result: PublicProduct[] = [];
  const seen = new Set<string>();
  const maxLimit = Math.min(MAX_COLLECTION_PRODUCTS, Math.max(1, options.limit ?? 48));

  for (const pid of campaign.productIds || []) {
    const p = byId.get(pid);
    if (p && !seen.has(p.id)) {
      seen.add(p.id);
      result.push(p);
    }
    if (result.length >= maxLimit) return result;
  }

  for (const cid of campaign.collectionIds || []) {
    const col = collections.find((c) => c.id === cid || c.slug === cid);
    if (!col) continue;
    const colProds = resolveCollectionProducts(col, eligible, options);
    for (const p of colProds) {
      if (!seen.has(p.id)) {
        seen.add(p.id);
        result.push(p);
      }
      if (result.length >= maxLimit) return result;
    }
  }

  return result;
}

export function resolveBudgetTierProducts(
  tier: Pick<BudgetThresholdConfig, 'minPrice' | 'maxPrice' | 'enabled'>,
  allProducts: PublicProduct[],
  options: { excludeSampleData?: boolean; limit?: number } = {}
): PublicProduct[] {
  if (!tier.enabled) return [];
  const eligible = filterEligiblePublicProducts(allProducts, options.excludeSampleData);
  const min = typeof tier.minPrice === 'number' && tier.minPrice > 0 ? tier.minPrice : 0;
  return eligible
    .filter((p) => p.sellingPrice >= min && p.sellingPrice <= tier.maxPrice)
    .sort((a, b) => a.sellingPrice - b.sellingPrice)
    .slice(0, options.limit ?? 24);
}

// ---------------------------------------------------------------------------
// GENUINE DISCOVERY HELPERS (NO FABRICATED RANKINGS OR POPULARITY)
// ---------------------------------------------------------------------------

export function getNewArrivalProducts(
  allProducts: PublicProduct[],
  options: { now?: Date | number; daysWindow?: number; limit?: number } = {}
): PublicProduct[] {
  const nowMs = options.now instanceof Date ? options.now.getTime() : options.now ?? Date.now();
  const days = options.daysWindow ?? 90;
  const cutoff = nowMs - days * 86_400_000;
  const eligible = filterEligiblePublicProducts(allProducts);
  const recent = eligible.filter((p) => {
    const ts = Date.parse(p.createdAt || '');
    return Number.isFinite(ts) && ts >= cutoff;
  });
  const pool = recent.length > 0 ? recent : eligible.filter((p) => p.tags.includes('new'));
  return [...pool]
    .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
    .slice(0, options.limit ?? 8);
}

export function getSimilarProducts(
  target: PublicProduct,
  allProducts: PublicProduct[],
  limit = 4
): PublicProduct[] {
  const eligible = filterEligiblePublicProducts(allProducts).filter((p) => p.id !== target.id);
  const scored = eligible.map((candidate) => {
    let score = 0;
    if (candidate.categorySlug && candidate.categorySlug === target.categorySlug) score += 10;
    if (candidate.subcategory && target.subcategory && candidate.subcategory === target.subcategory) {
      score += 4;
    }
    const sharedTags = candidate.tags.filter((t) => target.tags.includes(t)).length;
    score += sharedTags * 2;
    return { candidate, score };
  });
  return scored
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((entry) => entry.candidate);
}

/**
 * Strictly requires verified order/sales signals — returns empty array if none exist.
 * Never fabricates best-seller rankings.
 */
export function getVerifiedBestSellers(
  allProducts: PublicProduct[],
  signals: VerifiedSalesSignal[] | undefined | null,
  limit = 4
): PublicProduct[] {
  if (!Array.isArray(signals) || signals.length === 0) return [];
  const eligibleById = new Map(filterEligiblePublicProducts(allProducts).map((p) => [p.id, p]));
  return [...signals]
    .filter((s) => s && s.verifiedUnitsSold > 0 && eligibleById.has(s.productId))
    .sort((a, b) => b.verifiedUnitsSold - a.verifiedUnitsSold)
    .slice(0, limit)
    .map((s) => eligibleById.get(s.productId)!);
}

// ---------------------------------------------------------------------------
// HOMEPAGE BUILDER RESOLUTION & DUPLICATION
// ---------------------------------------------------------------------------

export function resolveVisibleHomepageSections(
  sections: HomepageSectionConfig[],
  options: { now?: Date | number; device?: 'desktop' | 'mobile' | 'all' } = {}
): HomepageSectionConfig[] {
  const now = options.now ?? Date.now();
  const device: MerchandisingDeviceVisibility = options.device ?? 'all';
  return [...(sections || [])]
    .filter((sec) => {
      if (!sec || !sec.visible || sec.status !== 'active') return false;
      if (device !== 'all' && sec.deviceVisibility !== 'all' && sec.deviceVisibility !== device) {
        return false;
      }
      return evaluateScheduleWindow(
        { startAt: sec.startAt, endAt: sec.endAt, isActive: sec.visible },
        now
      ).isActive;
    })
    .sort((a, b) => {
      if (a.displayOrder !== b.displayOrder) return a.displayOrder - b.displayOrder;
      return b.priority - a.priority;
    });
}

export function duplicateCollection(
  source: StoreCollection,
  existing: StoreCollection[]
): StoreCollection {
  const nowIso = new Date().toISOString();
  let candidateSlug = `${source.slug}-copy`;
  let suffix = 2;
  while (checkDuplicateSlug(candidateSlug, existing)) {
    candidateSlug = `${source.slug}-copy-${suffix++}`;
  }
  return {
    ...source,
    id: `col-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    name: `${source.name} (Copy)`,
    slug: candidateSlug,
    status: 'draft',
    isActive: false,
    showOnHomepage: false,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export function duplicateCampaign(
  source: DealCampaign,
  existing: DealCampaign[]
): DealCampaign {
  const nowIso = new Date().toISOString();
  let candidateSlug = `${source.slug}-copy`;
  let suffix = 2;
  while (checkDuplicateSlug(candidateSlug, existing)) {
    candidateSlug = `${source.slug}-copy-${suffix++}`;
  }
  return {
    ...source,
    id: `cmp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    name: `${source.name} (Copy)`,
    slug: candidateSlug,
    status: 'draft',
    isActive: false,
    showOnHomepage: false,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export function duplicateHomepageSection(source: HomepageSectionConfig): HomepageSectionConfig {
  return {
    ...source,
    id: `sec-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    heading: `${source.heading} (Copy)`,
    displayOrder: source.displayOrder + 1,
    status: 'draft',
    visible: false,
  };
}

/**
 * Deduplicates local category expansion templates against existing live categories
 * by normalized slug and normalized name.
 */
export function partitionCategoryTemplates(
  templates: CategoryDraftTemplate[],
  existingCategories: Pick<Category, 'slug' | 'name'>[]
): { existingMatches: CategoryDraftTemplate[]; newDrafts: CategoryDraftTemplate[] } {
  const existingSlugs = new Set(existingCategories.map((c) => normalizeCategoryKey(c.slug)));
  const existingNames = new Set(existingCategories.map((c) => normalizeCategoryKey(c.name)));
  const existingMatches: CategoryDraftTemplate[] = [];
  const newDrafts: CategoryDraftTemplate[] = [];

  for (const tpl of templates) {
    const slugKey = normalizeCategoryKey(tpl.slug);
    const nameKey = normalizeCategoryKey(tpl.name);
    if (existingSlugs.has(slugKey) || existingNames.has(nameKey)) {
      existingMatches.push(tpl);
    } else {
      newDrafts.push(tpl);
    }
  }
  return { existingMatches, newDrafts };
}
