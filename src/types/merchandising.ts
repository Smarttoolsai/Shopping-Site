/**
 * Unified Collection, Deals/Campaign, Banner, Seasonal Scheduling,
 * Budget Threshold & Homepage Builder types for BazarMart BD.
 *
 * Security & Honesty invariants:
 * - Public-facing types (PublicCollection, PublicDealCampaign) strictly omit
 *   internalNotes, test visibility flags, supplier costs, and private mappings.
 * - No fabricated ratings, reviews, sold counts, fake urgency, or fake discounts.
 * - Compatible with existing Category, PublicProduct, CouponItem, and StoreSettings.
 */

export type MerchandisingPublishStatus = 'draft' | 'published' | 'archived';
export type MerchandisingVisibility = 'public' | 'admin_only';
export type MerchandisingDeviceVisibility = 'all' | 'desktop' | 'mobile';

export type SeasonKey =
  | 'winter'
  | 'summer'
  | 'rainy'
  | 'ramadan'
  | 'eid'
  | 'wedding'
  | 'back_to_school'
  | 'travel'
  | 'evergreen';

export type CollectionType =
  | 'seasonal'
  | 'festival'
  | 'evergreen'
  | 'curated'
  | 'budget'
  | 'deal'
  | 'editorial'
  | 'internal_test';

export type ProductTagKey = 'featured' | 'bestseller' | 'new' | 'deal' | 'recommended';

export interface CollectionRule {
  /** Include products matching any of these category slugs */
  categorySlugs?: string[];
  /** Include products matching any of these normalized subcategory names */
  subcategories?: string[];
  /** Include products matching any of these tags */
  tags?: ProductTagKey[];
  /** Minimum actual selling price (BDT, inclusive) */
  minPrice?: number;
  /** Maximum actual selling price (BDT, inclusive) */
  maxPrice?: number;
  /** Only include products created/updated within the last N days */
  newArrivalWithinDays?: number;
  /** Only include products with stock > 0 */
  inStockOnly?: boolean;
  /** Only include products with genuine originalPrice > sellingPrice */
  discountedOnly?: boolean;
  /** Optional sort override for rule-resolved items */
  sortBy?: 'manual' | 'newest' | 'price-asc' | 'price-desc' | 'discount';
  /** Maximum number of products returned by this rule (bounded query hygiene) */
  maxItems?: number;
}

export interface StoreCollection {
  id: string;
  name: string;
  nameBn?: string;
  slug: string;
  shortDescription: string;
  shortDescriptionBn?: string;
  longDescription?: string;
  longDescriptionBn?: string;
  type: CollectionType;
  coverImageUrl: string;
  desktopBannerUrl?: string;
  mobileBannerUrl?: string;
  bannerAlt?: string;
  membershipMode: 'manual' | 'rule' | 'hybrid';
  /** Manually selected product IDs in display order */
  productIds: string[];
  rule?: CollectionRule;
  featured: boolean;
  showOnHomepage: boolean;
  homepagePosition: number;
  displayOrder: number;
  isActive: boolean;
  status: MerchandisingPublishStatus;
  visibility: MerchandisingVisibility;
  season?: SeasonKey;
  festivalKey?: string;
  startAt?: string;
  endAt?: string;
  manualScheduleOverride?: 'auto' | 'force_active' | 'force_inactive';
  seoTitle?: string;
  seoDescription?: string;
  canonicalUrl?: string;
  ogImageUrl?: string;
  /** Template marker — templates remain hidden when empty */
  isTemplate?: boolean;
  /** Never exposed to public storefront, HTML renderer, API, or sitemap */
  internalNotes?: string;
  createdAt: string;
  updatedAt: string;
}

export type PublicCollection = Omit<
  StoreCollection,
  'internalNotes' | 'manualScheduleOverride'
>;

export type CampaignType =
  | 'exclusive'
  | 'festival'
  | 'hot'
  | 'daily'
  | 'limited_time'
  | 'seasonal'
  | 'product'
  | 'collection'
  | 'clearance'
  | 'featured'
  | 'test';

export interface DealCampaign {
  id: string;
  name: string;
  nameBn?: string;
  slug: string;
  description: string;
  descriptionBn?: string;
  type: CampaignType;
  productIds: string[];
  collectionIds: string[];
  /** Optional campaign-wide display discount — never diverges from trusted checkout price unless backed by real originalPrice or coupon */
  discountType?: 'none' | 'fixed' | 'percent';
  discountValue?: number;
  /** Optional coupon association using existing coupon system */
  couponCode?: string;
  desktopBannerUrl?: string;
  mobileBannerUrl?: string;
  bannerAlt?: string;
  ctaLabel?: string;
  ctaLabelBn?: string;
  internalDestination?: string;
  startAt?: string;
  endAt?: string;
  /** Only show countdown when campaign has a real future endAt timestamp */
  showCountdown?: boolean;
  manualScheduleOverride?: 'auto' | 'force_active' | 'force_inactive';
  isActive: boolean;
  status: MerchandisingPublishStatus;
  visibility: MerchandisingVisibility;
  /** Internal test campaigns are strictly admin/preview only */
  isInternalTest?: boolean;
  showOnHomepage: boolean;
  displayOrder: number;
  priority: number;
  seoTitle?: string;
  seoDescription?: string;
  ogImageUrl?: string;
  /** Never exposed publicly */
  internalNotes?: string;
  createdAt: string;
  updatedAt: string;
}

export type PublicDealCampaign = Omit<
  DealCampaign,
  'internalNotes' | 'manualScheduleOverride' | 'isInternalTest'
>;

export type BannerKind =
  | 'seasonal'
  | 'exclusive_deals'
  | 'festival_deals'
  | 'collection'
  | 'campaign';

export interface MerchandisingBanner {
  id: string;
  kind: BannerKind;
  eyebrow?: string;
  eyebrowBn?: string;
  heading: string;
  headingBn?: string;
  subtitle: string;
  subtitleBn?: string;
  ctaLabel: string;
  ctaLabelBn?: string;
  internalDestination: string;
  secondaryLabel?: string;
  secondaryLabelBn?: string;
  secondaryDestination?: string;
  desktopImageUrl: string;
  mobileImageUrl?: string;
  altText: string;
  width?: number;
  height?: number;
  displayOrder: number;
  season?: SeasonKey;
  startAt?: string;
  endAt?: string;
  status: 'draft' | 'active' | 'archived';
  createdAt: string;
  updatedAt: string;
}

export type HomepageSectionType =
  | 'seasonal_hero'
  | 'trust_strip'
  | 'coupons_strip'
  | 'exclusive_deals'
  | 'shop_by_category'
  | 'festival_deals'
  | 'trending_now'
  | 'explore_collections'
  | 'new_arrivals'
  | 'budget_picks'
  | 'featured_collections'
  | 'everyday_essentials'
  | 'smart_finds'
  | 'editors_picks'
  | 'verified_best_sellers'
  | 'active_campaign_banner'
  | 'existing_featured_products'
  | 'existing_deal_products'
  | 'blog_preview'
  | 'recently_viewed'
  | 'seo_overview'
  | 'customer_support';

export interface HomepageSectionConfig {
  id: string;
  type: HomepageSectionType;
  heading: string;
  headingBn?: string;
  subtitle?: string;
  subtitleBn?: string;
  ctaLabel?: string;
  ctaLabelBn?: string;
  ctaTo?: string;
  /** Optional linked collection or campaign ID */
  collectionId?: string;
  campaignId?: string;
  /** Optional manually selected product IDs */
  productIds?: string[];
  displayLimit: number;
  displayOrder: number;
  priority: number;
  visible: boolean;
  deviceVisibility: MerchandisingDeviceVisibility;
  status: 'draft' | 'active' | 'archived';
  startAt?: string;
  endAt?: string;
  /** Hide section automatically when it resolves zero eligible products/items */
  hideWhenEmpty: boolean;
}

export interface SeasonWindowConfig {
  season: 'winter' | 'summer' | 'rainy';
  label: string;
  labelBn: string;
  /** Month numbers 1–12 in Bangladesh timezone (supports year wraparound like [12, 1, 2]) */
  months: number[];
  enabled: boolean;
}

export interface FestivalEventConfig {
  id: string;
  key: string;
  name: string;
  nameBn: string;
  /** Admin-managed ISO dates (never guessed or hardcoded permanently) */
  startAt?: string;
  endAt?: string;
  enabled: boolean;
  collectionId?: string;
  campaignId?: string;
}

export interface SeasonalScheduleConfig {
  timezone: 'Asia/Dhaka';
  manualSeasonOverride: 'auto' | SeasonKey;
  seasons: SeasonWindowConfig[];
  festivals: FestivalEventConfig[];
}

export interface BudgetThresholdConfig {
  id: string;
  slug: string;
  label: string;
  labelBn: string;
  subtitle: string;
  subtitleBn: string;
  maxPrice: number;
  minPrice?: number;
  enabled: boolean;
  displayOrder: number;
}

export interface CategoryDraftTemplate {
  key: string;
  name: string;
  nameBn: string;
  slug: string;
  parentGroup: string;
  parentSlug?: string;
  description: string;
  isSubcategory: boolean;
}

export interface MerchandisingState {
  version: number;
  collections: StoreCollection[];
  campaigns: DealCampaign[];
  banners: MerchandisingBanner[];
  homepageSections: HomepageSectionConfig[];
  seasonalConfig: SeasonalScheduleConfig;
  budgetThresholds: BudgetThresholdConfig[];
  /** Explicit admin-curated product IDs for Editor's Picks / Trending Now */
  curatedEditorsPickIds: string[];
  curatedTrendingIds: string[];
  updatedAt: string;
}

export interface VerifiedSalesSignal {
  productId: string;
  verifiedUnitsSold: number;
  verifiedOrderCount: number;
}

export interface MerchandisingValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
}
