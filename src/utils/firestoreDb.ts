import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import type {
  AdminProduct,
  BlogCategory,
  BlogPost,
  Category,
  CategorySeason,
  ContactSubmission,
  CouponItem,
  CustomerProfile,
  Order,
  OrderFinancialSnapshot,
  OrderPaymentStatus,
  OrderStatus,
  PricingMarginType,
  ProductCostRecord,
  ProductReview,
  ProductReviewStatus,
  ProductSupplierMappingRecord,
  PublicProduct,
  RatingSummary,
  StoreSettings,
  SupplierConfigRecord,
} from '../types/commerce';
import {
  DEFAULT_MARGIN_TYPE,
  DEFAULT_MARGIN_VALUE,
  normalizeSeoTags,
} from './aiDraftPricing';
import { buildOrderFinancialSnapshot } from './financialSnapshots';
import { bdtToPaisa } from './money';
import {
  getDefaultSuppliers,
  validateProductSupplierMapping,
  validateSupplierConfig,
} from './supplierHelpers';
import {
  isPubliclyVisibleProduct,
  PUBLIC_VISIBLE_PRODUCT_STATUSES,
} from './productValidation';
import { evaluateCoupon, type CouponEvaluationResult } from './coupons';
import {
  buildDeterministicOrderId,
  formatAuditHistoryNote,
  getStockActionForTransition,
  isValidOrderTransition,
} from './orderWorkflow';
import {
  buildOrderRequestPayload,
  generateOrderNumber,
  isSafeDocumentId,
  isValidImageUrl,
  sanitizeImageUrl,
  slugifyText,
} from './validation';
import { sanitizeSafeHttpsUrl } from './productMedia';
import {
  buildReviewDocId,
  computeProductOrderCounts,
  computeRatingSummary,
  findVerifiedDeliveredOrderForProduct,
  sanitizeReviewImages,
} from './reviews';

const toIso = (value: unknown): string => {
  if (value instanceof Timestamp) return value.toDate().toISOString();
  if (value && typeof value === 'object' && 'toDate' in value && typeof (value as { toDate: () => Date }).toDate === 'function') {
    return (value as { toDate: () => Date }).toDate().toISOString();
  }
  if (typeof value === 'string' && value) return value;
  return new Date().toISOString();
};

const clip = (value: unknown, max: number): string => String(value ?? '').trim().slice(0, max);

const isPermissionDenied = (err: unknown): boolean => {
  const code = err && typeof err === 'object' && 'code' in err ? String((err as { code: unknown }).code) : '';
  const msg = err instanceof Error ? err.message : String(err);
  return code === 'permission-denied' || msg.toLowerCase().includes('missing or insufficient permissions');
};

// Removes undefined fields recursively before Firestore writes
function stripUndefined<T>(obj: T): T {
  if (Array.isArray(obj)) {
    return obj.map((item) => stripUndefined(item)) as unknown as T;
  }
  if (obj && typeof obj === 'object' && !(obj instanceof Date) && !(obj instanceof Timestamp)) {
    const rec = obj as Record<string, unknown>;
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(rec)) {
      if (v === undefined) continue;
      // Preserve FieldValue sentinels (like serverTimestamp()) untouched
      if (v && typeof v === 'object' && '_methodName' in (v as Record<string, unknown>)) {
        out[k] = v;
      } else {
        out[k] = stripUndefined(v);
      }
    }
    return out as T;
  }
  return obj;
}

function mapProductDoc(id: string, d: Record<string, unknown>): PublicProduct {
  return {
    id,
    sku: String(d.sku || ''),
    slug: String(d.slug || id),
    name: String(d.name || ''),
    ...(typeof d.nameBn === 'string' && d.nameBn.trim() ? { nameBn: d.nameBn.trim() } : {}),
    categorySlug: String(d.categorySlug || 'lifestyle-products'),
    categoryName: String(d.categoryName || ''),
    subcategory: String(d.subcategory || ''),
    brand: String(d.brand || 'BazarMart BD'),
    description: String(d.description || ''),
    ...(typeof d.descriptionBn === 'string' && d.descriptionBn.trim()
      ? { descriptionBn: d.descriptionBn.trim() }
      : {}),
    features: Array.isArray(d.features) ? d.features.map(String) : [],
    specs: Array.isArray(d.specs) ? (d.specs as PublicProduct['specs']) : [],
    sellingPrice: Number(d.sellingPrice || 0),
    originalPrice: typeof d.originalPrice === 'number' && d.originalPrice > 0 ? d.originalPrice : undefined,
    stock: Number(d.stock || 0),
    images: Array.isArray(d.images)
      ? (d.images as PublicProduct['images']).filter((img) => img && isValidImageUrl(img.url))
      : [],
    variants: Array.isArray(d.variants) ? (d.variants as PublicProduct['variants']) : [],
    tags: Array.isArray(d.tags) ? (d.tags as PublicProduct['tags']) : [],
    ...(Array.isArray(d.seoTags) ? { seoTags: normalizeSeoTags(d.seoTags) } : {}),
    deliveryEstimateDhaka: String(d.deliveryEstimateDhaka || 'Pending confirmation'),
    deliveryEstimateOutside: String(d.deliveryEstimateOutside || 'Pending confirmation'),
    returnWindowDays: Number(d.returnWindowDays ?? 7),
    isSampleData: Boolean(d.isSampleData),
    isArchived: Boolean(d.isArchived),
    ...(typeof d.status === 'string' &&
    ['draft', 'active', 'inactive', 'out_of_stock', 'archived'].includes(d.status)
      ? { status: d.status as PublicProduct['status'] }
      : {}),
    ...(typeof d.availability === 'string' &&
    ['in_stock', 'low_stock', 'out_of_stock', 'manual_check'].includes(d.availability)
      ? { availability: d.availability as PublicProduct['availability'] }
      : {}),
    ...(typeof d.seoTitle === 'string' && d.seoTitle.trim() ? { seoTitle: d.seoTitle.trim() } : {}),
    ...(typeof d.seoDescription === 'string' && d.seoDescription.trim()
      ? { seoDescription: d.seoDescription.trim() }
      : {}),
    ...(typeof d.canonicalUrlOverride === 'string' && d.canonicalUrlOverride.trim()
      ? { canonicalUrlOverride: d.canonicalUrlOverride.trim() }
      : {}),
    ...(typeof d.primaryImageAlt === 'string' && d.primaryImageAlt.trim()
      ? { primaryImageAlt: d.primaryImageAlt.trim() }
      : {}),
    ...(sanitizeSafeHttpsUrl(d.videoUrl) ? { videoUrl: sanitizeSafeHttpsUrl(d.videoUrl) } : {}),
    ...(typeof d.videoTitle === 'string' && d.videoTitle.trim()
      ? { videoTitle: d.videoTitle.trim() }
      : {}),
    ...(sanitizeSafeHttpsUrl(d.externalLinkUrl)
      ? { externalLinkUrl: sanitizeSafeHttpsUrl(d.externalLinkUrl) }
      : {}),
    ...(typeof d.externalLinkLabel === 'string' && d.externalLinkLabel.trim()
      ? { externalLinkLabel: d.externalLinkLabel.trim() }
      : {}),
    ...(typeof d.orderCount === 'number' && Number.isFinite(d.orderCount) && d.orderCount >= 0
      ? { orderCount: Math.round(d.orderCount) }
      : {}),
    ...(typeof d.ratingAverage === 'number' && Number.isFinite(d.ratingAverage) && d.ratingAverage >= 0
      ? { ratingAverage: Math.round(d.ratingAverage * 10) / 10 }
      : {}),
    ...(typeof d.reviewCount === 'number' && Number.isFinite(d.reviewCount) && d.reviewCount >= 0
      ? { reviewCount: Math.round(d.reviewCount) }
      : {}),
    ...(d.ratingBreakdown && typeof d.ratingBreakdown === 'object'
      ? {
          ratingBreakdown: {
            '1': Math.max(0, Math.round(Number((d.ratingBreakdown as Record<string, unknown>)['1'] || 0))),
            '2': Math.max(0, Math.round(Number((d.ratingBreakdown as Record<string, unknown>)['2'] || 0))),
            '3': Math.max(0, Math.round(Number((d.ratingBreakdown as Record<string, unknown>)['3'] || 0))),
            '4': Math.max(0, Math.round(Number((d.ratingBreakdown as Record<string, unknown>)['4'] || 0))),
            '5': Math.max(0, Math.round(Number((d.ratingBreakdown as Record<string, unknown>)['5'] || 0))),
          },
        }
      : {}),
    ...(d.productType === 'ebook' || d.productType === 'digital' || d.productType === 'physical'
      ? { productType: d.productType }
      : {}),
    ...(d.ebookConfig && typeof d.ebookConfig === 'object'
      ? { ebookConfig: d.ebookConfig as PublicProduct['ebookConfig'] }
      : {}),
    ...(d.digitalAsset && typeof d.digitalAsset === 'object'
      ? { digitalAsset: d.digitalAsset as PublicProduct['digitalAsset'] }
      : {}),
    createdAt: toIso(d.createdAt),
    updatedAt: toIso(d.updatedAt),
  };
}

function normalizeCategorySeason(raw: unknown): CategorySeason | undefined {
  if (
    raw === 'winter' ||
    raw === 'new-year' ||
    raw === 'all-season' ||
    raw === 'summer' ||
    raw === 'monsoon' ||
    raw === 'festive'
  ) {
    return raw;
  }
  return undefined;
}

function mapCategoryDoc(id: string, d: Record<string, unknown>): Category {
  const rawImg = typeof d.imageUrl === 'string' ? d.imageUrl.trim() : '';
  return {
    id,
    slug: String(d.slug || id),
    name: String(d.name || ''),
    ...(typeof d.nameBn === 'string' && d.nameBn.trim() ? { nameBn: d.nameBn.trim() } : {}),
    description: String(d.description || ''),
    ...(typeof d.descriptionBn === 'string' && d.descriptionBn.trim()
      ? { descriptionBn: d.descriptionBn.trim() }
      : {}),
    parentGroup: String(d.parentGroup || 'General'),
    ...(typeof d.parentGroupBn === 'string' && d.parentGroupBn.trim()
      ? { parentGroupBn: d.parentGroupBn.trim() }
      : {}),
    subcategories: Array.isArray(d.subcategories) ? d.subcategories.map(String) : [],
    ...(Array.isArray(d.subcategoriesBn)
      ? { subcategoriesBn: d.subcategoriesBn.map(String).filter(Boolean) }
      : {}),
    featured: Boolean(d.featured),
    ...(typeof d.trending === 'boolean' ? { trending: d.trending } : {}),
    ...(normalizeCategorySeason(d.season) ? { season: normalizeCategorySeason(d.season) } : {}),
    ...(typeof d.displayOrder === 'number' && Number.isFinite(d.displayOrder)
      ? { displayOrder: d.displayOrder }
      : {}),
    ...(rawImg && isValidImageUrl(rawImg) ? { imageUrl: rawImg } : {}),
    bannerSubtitle: String(d.bannerSubtitle || ''),
    ...(typeof d.bannerSubtitleBn === 'string' && d.bannerSubtitleBn.trim()
      ? { bannerSubtitleBn: d.bannerSubtitleBn.trim() }
      : {}),
    ...(Array.isArray(d.sourceSites)
      ? { sourceSites: d.sourceSites.map(String).filter(Boolean) }
      : {}),
    isArchived: Boolean(d.isArchived),
    ...(typeof d.seoTitle === 'string' && d.seoTitle.trim() ? { seoTitle: d.seoTitle.trim() } : {}),
    ...(typeof d.seoDescription === 'string' && d.seoDescription.trim()
      ? { seoDescription: d.seoDescription.trim() }
      : {}),
  };
}

function mapCouponDoc(id: string, d: Record<string, unknown>): CouponItem {
  return {
    id,
    code: String(d.code || '').toUpperCase(),
    type: d.type === 'fixed' ? 'fixed' : 'percent',
    value: Number(d.value || 0),
    maxDiscount: typeof d.maxDiscount === 'number' ? d.maxDiscount : undefined,
    minSubtotal: Number(d.minSubtotal || 0),
    description: String(d.description || ''),
    badgeText: String(d.badgeText || ''),
    isActive: d.isActive !== false,
    publicOnHomepage: Boolean(d.publicOnHomepage),
    expiresAt: typeof d.expiresAt === 'string' && d.expiresAt.trim() ? d.expiresAt.trim() : undefined,
    usageLimit: typeof d.usageLimit === 'number' && d.usageLimit > 0 ? Math.round(d.usageLimit) : undefined,
    createdAt: toIso(d.createdAt),
    updatedAt: toIso(d.updatedAt),
  };
}

function mapBlogDoc(id: string, d: Record<string, unknown>): BlogPost {
  return {
    id,
    slug: String(d.slug || id),
    title: String(d.title || ''),
    category: (String(d.category || 'Update') as BlogCategory),
    author: String(d.author || 'BazarMart BD Team'),
    excerpt: String(d.excerpt || ''),
    content: String(d.content || ''),
    coverImageUrl: isValidImageUrl(String(d.coverImageUrl || '')) ? String(d.coverImageUrl || '') : '',
    published: Boolean(d.published),
    featured: Boolean(d.featured),
    createdAt: toIso(d.createdAt),
    updatedAt: toIso(d.updatedAt),
  };
}

function mapOrderDoc(id: string, d: Record<string, unknown>): Order {
  const addr = (d.address && typeof d.address === 'object' ? d.address : {}) as Record<string, unknown>;
  return {
    id,
    orderNumber: String(d.orderNumber || id),
    ownerId: typeof d.ownerId === 'string' ? d.ownerId : undefined,
    customerId: typeof d.customerId === 'string' ? d.customerId : undefined,
    customerName: String(d.customerName || ''),
    mobile: String(d.mobile || ''),
    email: typeof d.email === 'string' ? d.email : undefined,
    address: {
      division: String(addr.division || ''),
      district: String(addr.district || ''),
      upazila: String(addr.upazila || ''),
      fullAddress: String(addr.fullAddress || ''),
      instructions: typeof addr.instructions === 'string' ? addr.instructions : undefined,
    },
    items: Array.isArray(d.items) ? (d.items as Order['items']) : [],
    subtotal: Number(d.subtotal || 0),
    couponCode: typeof d.couponCode === 'string' ? d.couponCode : undefined,
    discountAmount: typeof d.discountAmount === 'number' ? d.discountAmount : 0,
    deliveryCharge: Number(d.deliveryCharge || 0),
    deliveryZone: d.deliveryZone === 'outside-dhaka' ? 'outside-dhaka' : 'inside-dhaka',
    total: Number(d.total || 0),
    estimatedSubtotal: typeof d.estimatedSubtotal === 'number' ? d.estimatedSubtotal : Number(d.subtotal || 0),
    estimatedDiscountAmount:
      typeof d.estimatedDiscountAmount === 'number' ? d.estimatedDiscountAmount : Number(d.discountAmount || 0),
    estimatedDeliveryCharge:
      typeof d.estimatedDeliveryCharge === 'number' ? d.estimatedDeliveryCharge : Number(d.deliveryCharge || 0),
    estimatedTotal: typeof d.estimatedTotal === 'number' ? d.estimatedTotal : Number(d.total || 0),
    verifiedSubtotal: typeof d.verifiedSubtotal === 'number' ? d.verifiedSubtotal : undefined,
    verifiedDiscountAmount: typeof d.verifiedDiscountAmount === 'number' ? d.verifiedDiscountAmount : undefined,
    verifiedDeliveryCharge: typeof d.verifiedDeliveryCharge === 'number' ? d.verifiedDeliveryCharge : undefined,
    verifiedTotal: typeof d.verifiedTotal === 'number' ? d.verifiedTotal : undefined,
    pricingVerified: Boolean(d.pricingVerified),
    verifiedBy: typeof d.verifiedBy === 'string' ? d.verifiedBy : undefined,
    verifiedAt: typeof d.verifiedAt === 'string' ? d.verifiedAt : undefined,
    stockDeductedManually: Boolean(d.stockDeductedManually),
    adminReviewNote: typeof d.adminReviewNote === 'string' ? d.adminReviewNote : undefined,
    paymentMethod: 'COD',
    paymentStatus: (typeof d.paymentStatus === 'string' ? d.paymentStatus : 'unpaid_cod_pending') as OrderPaymentStatus,
    status: String(d.status || 'pending_manual_review') as OrderStatus,
    statusHistory: Array.isArray(d.statusHistory) ? (d.statusHistory as Order['statusHistory']) : [],
    supplierSyncStatus: (String(d.supplierSyncStatus || 'manual_required') as Order['supplierSyncStatus']),
    supplierOrderRef: typeof d.supplierOrderRef === 'string' ? d.supplierOrderRef : undefined,
    idempotencyKey: typeof d.idempotencyKey === 'string' ? d.idempotencyKey : undefined,
    createdAt: toIso(d.createdAt),
    updatedAt: toIso(d.updatedAt),
  };
}

// ---------------------------------------------------------------------------
// PUBLIC CATALOG READS (Bounded, no real-time listeners, zero auto-seeding)
// ---------------------------------------------------------------------------

export async function fetchPublicProducts(): Promise<PublicProduct[]> {
  try {
    const q = query(
      collection(db, 'products'),
      where('isArchived', '==', false),
      where('status', 'in', [...PUBLIC_VISIBLE_PRODUCT_STATUSES]),
      limit(120)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapProductDoc(d.id, d.data() as Record<string, unknown>))
      .filter((p) => isPubliclyVisibleProduct(p));
  } catch (err) {
    if (isPermissionDenied(err)) {
      return [];
    }
    handleFirestoreError(err, OperationType.LIST, 'products');
  }
}

export async function fetchPublicProductBySlugOrId(
  slugOrId: string
): Promise<PublicProduct | null> {
  const cleaned = slugOrId.trim().replace(/\/+$/, '').slice(0, 160);
  if (!cleaned) return null;

  const slugCandidates = Array.from(new Set([cleaned, cleaned.toLowerCase()]));
  try {
    for (const candidate of slugCandidates) {
      try {
        const q = query(
          collection(db, 'products'),
          where('isArchived', '==', false),
          where('slug', '==', candidate),
          limit(1)
        );
        const snap = await getDocs(q);
        if (!snap.empty) {
          const d = snap.docs[0];
          const mapped = mapProductDoc(d.id, d.data() as Record<string, unknown>);
          if (isPubliclyVisibleProduct(mapped)) return mapped;
        }
      } catch (err) {
        const code =
          err && typeof err === 'object' && 'code' in err
            ? String((err as { code: unknown }).code)
            : '';
        if (isPermissionDenied(err) || code === 'failed-precondition') {
          continue;
        }
        throw err;
      }
    }

    const idCandidates = Array.from(new Set([cleaned, cleaned.toLowerCase()])).filter((id) =>
      isSafeDocumentId(id)
    );
    for (const id of idCandidates) {
      try {
        const snap = await getDoc(doc(db, 'products', id));
        if (snap.exists()) {
          const mapped = mapProductDoc(snap.id, snap.data() as Record<string, unknown>);
          if (isPubliclyVisibleProduct(mapped)) return mapped;
        }
      } catch (err) {
        if (isPermissionDenied(err)) {
          continue;
        }
        throw err;
      }
    }

    return null;
  } catch (err) {
    if (isPermissionDenied(err)) {
      return null;
    }
    handleFirestoreError(err, OperationType.GET, `products/${cleaned}`);
  }
}

export async function fetchPublicCategories(): Promise<Category[]> {
  try {
    const q = query(collection(db, 'categories'), where('isArchived', '==', false), limit(60));
    const snap = await getDocs(q);
    return snap.docs.map((d) => mapCategoryDoc(d.id, d.data() as Record<string, unknown>));
  } catch (err) {
    if (isPermissionDenied(err)) {
      return [];
    }
    handleFirestoreError(err, OperationType.LIST, 'categories');
  }
}

export async function fetchPublicStoreSettings(): Promise<StoreSettings | null> {
  try {
    const snap = await getDoc(doc(db, 'settings', 'store'));
    if (!snap.exists()) return null;
    return snap.data() as StoreSettings;
  } catch (err) {
    if (isPermissionDenied(err)) {
      return null;
    }
    handleFirestoreError(err, OperationType.GET, 'settings/store');
  }
}

export async function fetchPublicBlogPosts(): Promise<BlogPost[]> {
  try {
    const q = query(collection(db, 'blogPosts'), where('published', '==', true), limit(50));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapBlogDoc(d.id, d.data() as Record<string, unknown>))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch (err) {
    if (isPermissionDenied(err)) {
      return [];
    }
    handleFirestoreError(err, OperationType.LIST, 'blogPosts');
  }
}

export async function fetchHomepageCoupons(): Promise<CouponItem[]> {
  try {
    const q = query(
      collection(db, 'coupons'),
      where('isActive', '==', true),
      where('publicOnHomepage', '==', true),
      limit(20)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => mapCouponDoc(d.id, d.data() as Record<string, unknown>));
  } catch (err) {
    if (isPermissionDenied(err)) {
      return [];
    }
    handleFirestoreError(err, OperationType.LIST, 'coupons');
  }
}

export interface CouponLookupResult extends CouponEvaluationResult {
  couponDef?: CouponItem;
}

// Single-code lookup prevents enumerating hidden coupons while supporting shared codes
export async function lookupCouponByCode(
  rawCode: string,
  subtotal: number,
  lang: 'en' | 'bn' = 'en'
): Promise<CouponLookupResult> {
  const isBn = lang === 'bn';
  const code = rawCode.trim().toUpperCase();
  if (!code || !/^[A-Z0-9_-]{2,32}$/.test(code)) {
    return {
      valid: false,
      error: isBn ? 'অনুগ্রহ করে সঠিক কুপন কোড লিখুন।' : 'Please enter a valid coupon code.',
    };
  }
  try {
    const snap = await getDoc(doc(db, 'couponLookups', code));
    if (!snap.exists()) {
      return {
        valid: false,
        error: isBn
          ? `অবৈধ বা নিষ্ক্রিয় কুপন কোড "${code}"।`
          : `Invalid or inactive coupon code "${code}".`,
      };
    }
    const def = mapCouponDoc(snap.id, snap.data() as Record<string, unknown>);
    if (!def.isActive) {
      return {
        valid: false,
        error: isBn
          ? `কুপন কোড "${code}" বর্তমানে নিষ্ক্রিয়।`
          : `Coupon code "${code}" is currently inactive.`,
      };
    }
    const result = evaluateCoupon(code, subtotal, [def], lang);
    return { ...result, couponDef: def };
  } catch {
    return {
      valid: false,
      error: isBn
        ? `অবৈধ বা নিষ্ক্রিয় কুপন কোড "${code}"।`
        : `Invalid or inactive coupon code "${code}".`,
    };
  }
}

// ---------------------------------------------------------------------------
// CUSTOMER ORDERS & CONTACT MESSAGES
// ---------------------------------------------------------------------------

export interface SubmitOrderResult {
  order: Order;
  duplicatePrevented: boolean;
}

export async function submitCustomerOrderRequest(input: {
  ownerId: string;
  customerName: string;
  mobile: string;
  email?: string;
  address: Order['address'];
  items: Order['items'];
  estimatedSubtotal: number;
  estimatedDeliveryCharge: number;
  estimatedDiscountAmount?: number;
  deliveryZone: 'inside-dhaka' | 'outside-dhaka';
  couponCode?: string;
  idempotencyKey?: string;
}): Promise<SubmitOrderResult> {
  const orderId = input.idempotencyKey
    ? buildDeterministicOrderId(input.ownerId, input.idempotencyKey)
    : `ord_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const orderNumber = generateOrderNumber();
  const basePayload = buildOrderRequestPayload({
    orderId,
    orderNumber,
    ...input,
  });

  const payload = stripUndefined({
    ...basePayload,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  try {
    await setDoc(doc(db, 'orders', orderId), payload);
  } catch (err) {
    // Firestore rules route duplicate creates on the same deterministic orderId to `allow update`
    // (admin-only), producing permission-denied. Confirm whether this order already exists for the owner.
    if (isPermissionDenied(err) && input.idempotencyKey) {
      try {
        const existingOrders = await fetchCustomerOrders(input.ownerId);
        const existing = existingOrders.find(
          (o) => o.id === orderId || (input.idempotencyKey && o.idempotencyKey === input.idempotencyKey)
        );
        if (existing) {
          return { order: existing, duplicatePrevented: true };
        }
      } catch {
        // Fall through to original error handler below
      }
    }
    handleFirestoreError(err, OperationType.CREATE, `orders/${orderId}`);
  }

  return {
    order: mapOrderDoc(orderId, {
      ...basePayload,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    }),
    duplicatePrevented: false,
  };
}

export async function fetchCustomerOrders(uid: string): Promise<Order[]> {
  try {
    const q = query(collection(db, 'orders'), where('ownerId', '==', uid), limit(50));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapOrderDoc(d.id, d.data() as Record<string, unknown>))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'orders');
  }
}

export function subscribeCustomerOrders(
  uid: string,
  onOrders: (orders: Order[]) => void,
  onError: (err: unknown) => void
): () => void {
  const q = query(collection(db, 'orders'), where('ownerId', '==', uid), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      const orders = snap.docs
        .map((d) => mapOrderDoc(d.id, d.data() as Record<string, unknown>))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      onOrders(orders);
    },
    (err) => onError(err)
  );
}

export async function submitContactMessage(input: {
  name: string;
  email: string;
  mobile?: string;
  subject: string;
  message: string;
}): Promise<string> {
  const id = `msg_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const payload: Record<string, unknown> = {
    id,
    name: clip(input.name, 120),
    email: clip(input.email, 180),
    subject: clip(input.subject, 160),
    message: clip(input.message, 2000),
    createdAt: serverTimestamp(),
  };
  if (input.mobile?.trim()) {
    payload.mobile = clip(input.mobile, 24);
  }
  try {
    await setDoc(doc(db, 'contactSubmissions', id), payload);
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `contactSubmissions/${id}`);
  }
}

// ---------------------------------------------------------------------------
// ADMIN ALLOWLIST CHECK (Self-get on /admins/{uid}; checks enabled === true)
// ---------------------------------------------------------------------------

export type AdminAuthReason =
  | 'authorized'
  | 'signed_out'
  | 'unverified'
  | 'missing_doc'
  | 'disabled'
  | 'permission_denied'
  | 'error';

export interface AdminAuthorizationStatus {
  authorized: boolean;
  reason: AdminAuthReason;
}

export async function getAdminAuthorizationStatus(): Promise<AdminAuthorizationStatus> {
  const user = auth.currentUser;
  if (!user) return { authorized: false, reason: 'signed_out' };
  try {
    await user.getIdToken(false).catch(() => undefined);
    const snap = await getDoc(doc(db, 'admins', user.uid));
    if (!snap.exists()) {
      return { authorized: false, reason: 'missing_doc' };
    }
    const enabled = snap.data()?.enabled === true;
    return enabled
      ? { authorized: true, reason: 'authorized' }
      : { authorized: false, reason: 'disabled' };
  } catch (err) {
    if (isPermissionDenied(err)) {
      return { authorized: false, reason: 'permission_denied' };
    }
    return { authorized: false, reason: 'error' };
  }
}

export async function checkIsAllowlistedAdmin(): Promise<boolean> {
  const status = await getAdminAuthorizationStatus();
  return status.authorized;
}

// ---------------------------------------------------------------------------
// ADMIN DATA OPERATIONS (All gated server-side by firestore.rules isAdmin())
// ---------------------------------------------------------------------------

function sanitizeSupplierSource(raw: unknown): ProductCostRecord['supplierSource'] {
  if (typeof raw === 'string') {
    const cleaned = raw.trim().toLowerCase();
    if (/^[a-z0-9_-]{1,48}$/.test(cleaned)) {
      return cleaned;
    }
  }
  return 'sample-local';
}

export async function adminFetchAllProducts(): Promise<AdminProduct[]> {
  const [prodSnap, costSnap] = await Promise.all([
    getDocs(query(collection(db, 'products'), limit(250))),
    getDocs(query(collection(db, 'productCosts'), limit(250))),
  ]);
  const costMap = new Map<string, ProductCostRecord>();
  for (const d of costSnap.docs) {
    const data = d.data() as Record<string, unknown>;
    costMap.set(d.id, {
      id: d.id,
      supplierCost: Number(data.supplierCost || 0),
      applicableExpenses: Number(data.applicableExpenses || 0),
      supplierSku: typeof data.supplierSku === 'string' ? data.supplierSku : undefined,
      supplierSource: sanitizeSupplierSource(data.supplierSource),
    });
  }
  return prodSnap.docs
    .map((d) => {
      const pub = mapProductDoc(d.id, d.data() as Record<string, unknown>);
      const cost = costMap.get(d.id);
      return {
        ...pub,
        supplierCost: cost?.supplierCost ?? 0,
        applicableExpenses: cost?.applicableExpenses ?? 0,
        supplierSku: cost?.supplierSku,
        supplierSource: cost?.supplierSource ?? 'sample-local',
      };
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function adminSaveProduct(input: {
  id?: string;
  name: string;
  nameBn?: string;
  sku?: string;
  brand?: string;
  subcategory?: string;
  categorySlug: string;
  categoryName: string;
  sellingPrice: number;
  originalPrice?: number;
  supplierCost: number;
  applicableExpenses: number;
  stock: number;
  description: string;
  descriptionBn?: string;
  imageUrl?: string;
  images?: PublicProduct['images'];
  features?: string[];
  specs?: PublicProduct['specs'];
  variants?: PublicProduct['variants'];
  deliveryEstimateDhaka?: string;
  deliveryEstimateOutside?: string;
  returnWindowDays?: number;
  tags: PublicProduct['tags'];
  seoTags?: string[];
  status?: PublicProduct['status'];
  isArchived?: boolean;
  slug?: string;
  seoTitle?: string;
  seoDescription?: string;
  canonicalUrlOverride?: string;
  primaryImageAlt?: string;
  videoUrl?: string;
  videoTitle?: string;
  externalLinkUrl?: string;
  externalLinkLabel?: string;
  supplierSku?: string;
  supplierSource?: string;
  productType?: PublicProduct['productType'];
  ebookConfig?: PublicProduct['ebookConfig'];
  digitalAsset?: PublicProduct['digitalAsset'];
}): Promise<string> {
  const safeUrl = sanitizeImageUrl(input.imageUrl);
  const id = input.id && isSafeDocumentId(input.id) ? input.id : `prod-${Date.now()}`;
  const requestedSlug = typeof input.slug === 'string' && input.slug.trim() ? slugifyText(input.slug, 'product') : '';
  const slug = requestedSlug || slugifyText(input.name, 'product');
  const nowIso = new Date().toISOString();

  const [existingSnap, existingCostSnap] = input.id
    ? await Promise.all([
        getDoc(doc(db, 'products', id)),
        getDoc(doc(db, 'productCosts', id)),
      ])
    : [null, null];
  const existingData = existingSnap?.exists() ? (existingSnap.data() as Record<string, unknown>) : null;
  const existingCostData = existingCostSnap?.exists()
    ? (existingCostSnap.data() as Record<string, unknown>)
    : null;

  const images = Array.isArray(input.images)
    ? input.images
        .map((img) => ({
          url: sanitizeImageUrl(img.url),
          alt: clip(img.alt || input.name, 140),
        }))
        .filter((img) => Boolean(img.url) && isValidImageUrl(img.url))
        .slice(0, 6)
    : safeUrl
    ? [
        {
          url: safeUrl,
          alt: clip(input.name, 140),
        },
        ...(Array.isArray(existingData?.images)
          ? (existingData.images as PublicProduct['images']).slice(1).filter((img) => img && isValidImageUrl(img.url))
          : []),
      ].slice(0, 6)
    : Array.isArray(existingData?.images)
    ? (existingData.images as PublicProduct['images']).filter((img) => img && isValidImageUrl(img.url)).slice(0, 6)
    : [];

  const features = Array.isArray(input.features)
    ? input.features.map((f) => clip(f.trim(), 160)).filter(Boolean).slice(0, 12)
    : Array.isArray(existingData?.features)
    ? (existingData.features as string[]).slice(0, 12)
    : [];

  const specs = Array.isArray(input.specs)
    ? input.specs
        .map((s) => ({ label: clip(s.label.trim(), 60), value: clip(s.value.trim(), 140) }))
        .filter((s) => s.label && s.value)
        .slice(0, 20)
    : Array.isArray(existingData?.specs)
    ? (existingData.specs as PublicProduct['specs']).slice(0, 20)
    : [];

  const variants = Array.isArray(input.variants)
    ? input.variants
        .map((v, idx) =>
          stripUndefined({
            id: isSafeDocumentId(v.id) ? v.id : `var-${idx + 1}`,
            label: clip(v.label.trim(), 60),
            type: v.type === 'size' || v.type === 'edition' ? v.type : ('color' as const),
            value: clip((v.value || v.label).trim(), 60),
            hex: v.hex && /^#[0-9a-fA-F]{6}$/.test(v.hex.trim()) ? v.hex.trim() : undefined,
          })
        )
        .filter((v) => v.label)
        .slice(0, 16)
    : Array.isArray(existingData?.variants)
    ? (existingData.variants as PublicProduct['variants']).slice(0, 16)
    : [];

  const canonicalOverride =
    typeof input.canonicalUrlOverride === 'string' && input.canonicalUrlOverride.trim().startsWith('https://')
      ? clip(input.canonicalUrlOverride.trim(), 300)
      : undefined;

  const publicDoc: Record<string, unknown> = stripUndefined({
    id,
    sku: clip(input.sku || `BM-${id.slice(-6).toUpperCase()}`, 64),
    slug: clip(requestedSlug || existingData?.slug || slug, 140),
    name: clip(input.name, 180),
    nameBn:
      typeof input.nameBn === 'string' && input.nameBn.trim()
        ? clip(input.nameBn.trim(), 180)
        : undefined,
    categorySlug: clip(input.categorySlug, 80),
    categoryName: clip(input.categoryName, 80),
    subcategory: clip(input.subcategory || '', 80),
    brand: clip(input.brand || 'BazarMart BD', 80),
    description: clip(input.description || '', 1500),
    descriptionBn:
      typeof input.descriptionBn === 'string' && input.descriptionBn.trim()
        ? clip(input.descriptionBn.trim(), 1500)
        : undefined,
    features,
    specs,
    sellingPrice: Math.max(1, Math.round(Number(input.sellingPrice) || 1)),
    originalPrice:
      typeof input.originalPrice === 'number' && input.originalPrice > 0
        ? Math.round(input.originalPrice)
        : undefined,
    stock: Math.max(0, Math.round(Number(input.stock) || 0)),
    images,
    variants,
    tags: input.tags.slice(0, 5),
    seoTags:
      input.seoTags !== undefined
        ? normalizeSeoTags(input.seoTags)
        : Array.isArray(existingData?.seoTags)
        ? normalizeSeoTags(existingData.seoTags)
        : undefined,
    deliveryEstimateDhaka: clip(
      input.deliveryEstimateDhaka ?? existingData?.deliveryEstimateDhaka ?? 'Pending confirmation',
      60
    ),
    deliveryEstimateOutside: clip(
      input.deliveryEstimateOutside ?? existingData?.deliveryEstimateOutside ?? 'Pending confirmation',
      60
    ),
    returnWindowDays: Math.min(
      365,
      Math.max(0, Math.round(Number(input.returnWindowDays ?? existingData?.returnWindowDays ?? 7)))
    ),
    seoTitle:
      typeof input.seoTitle === 'string' && input.seoTitle.trim()
        ? clip(input.seoTitle.trim(), 120)
        : undefined,
    seoDescription:
      typeof input.seoDescription === 'string' && input.seoDescription.trim()
        ? clip(input.seoDescription.trim(), 220)
        : undefined,
    canonicalUrlOverride: canonicalOverride,
    primaryImageAlt:
      typeof input.primaryImageAlt === 'string' && input.primaryImageAlt.trim()
        ? clip(input.primaryImageAlt.trim(), 160)
        : undefined,
    videoUrl: sanitizeSafeHttpsUrl(input.videoUrl)
      ? clip(sanitizeSafeHttpsUrl(input.videoUrl), 500)
      : undefined,
    videoTitle:
      typeof input.videoTitle === 'string' && input.videoTitle.trim() && sanitizeSafeHttpsUrl(input.videoUrl)
        ? clip(input.videoTitle.trim(), 120)
        : undefined,
    externalLinkUrl: sanitizeSafeHttpsUrl(input.externalLinkUrl)
      ? clip(sanitizeSafeHttpsUrl(input.externalLinkUrl), 500)
      : undefined,
    externalLinkLabel:
      typeof input.externalLinkLabel === 'string' &&
      input.externalLinkLabel.trim() &&
      sanitizeSafeHttpsUrl(input.externalLinkUrl)
        ? clip(input.externalLinkLabel.trim(), 80)
        : undefined,
    isSampleData: existingData ? Boolean(existingData.isSampleData) : false,
    isArchived: Boolean(input.isArchived) || input.status === 'archived',
    status:
      input.isArchived || input.status === 'archived'
        ? 'archived'
        : input.status || (Math.max(0, Math.round(Number(input.stock) || 0)) === 0 ? 'out_of_stock' : 'active'),
    productType:
      input.productType === 'ebook' || input.productType === 'digital' || input.productType === 'physical'
        ? input.productType
        : existingData?.productType === 'ebook' || existingData?.productType === 'digital'
          ? existingData.productType
          : undefined,
    ebookConfig: input.ebookConfig !== undefined ? input.ebookConfig : existingData?.ebookConfig,
    digitalAsset: input.digitalAsset !== undefined ? input.digitalAsset : existingData?.digitalAsset,
    createdAt: existingData?.createdAt || nowIso,
    updatedAt: serverTimestamp(),
  });

  const costDoc: Record<string, unknown> = stripUndefined({
    id,
    supplierCost: Math.max(0, Math.round(Number(input.supplierCost) || 0)),
    applicableExpenses: Math.max(0, Math.round(Number(input.applicableExpenses) || 0)),
    supplierSku:
      typeof input.supplierSku === 'string' && input.supplierSku.trim()
        ? clip(input.supplierSku.trim(), 80)
        : typeof existingCostData?.supplierSku === 'string'
        ? existingCostData.supplierSku
        : undefined,
    supplierSource: sanitizeSupplierSource(
      input.supplierSource ?? existingCostData?.supplierSource
    ),
    updatedAt: serverTimestamp(),
  });

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'products', id), publicDoc);
    batch.set(doc(db, 'productCosts', id), costDoc);
    await batch.commit();
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `products/${id}`);
  }
}

export async function adminUpdateProductStock(productId: string, stock: number): Promise<void> {
  if (!isSafeDocumentId(productId)) throw new Error('Invalid product ID.');
  try {
    await updateDoc(doc(db, 'products', productId), {
      stock: Math.max(0, Math.round(stock)),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `products/${productId}`);
  }
}

export async function adminUpdateProductQuickFields(
  productId: string,
  patch: {
    status?: PublicProduct['status'];
    isArchived?: boolean;
    categorySlug?: string;
    categoryName?: string;
    subcategory?: string;
    sellingPrice?: number;
    originalPrice?: number;
    stock?: number;
    tags?: PublicProduct['tags'];
  }
): Promise<void> {
  if (!isSafeDocumentId(productId)) throw new Error('Invalid product ID.');
  const payload = stripUndefined({
    status: patch.status,
    isArchived: patch.isArchived,
    categorySlug: patch.categorySlug !== undefined ? clip(patch.categorySlug, 80) : undefined,
    categoryName: patch.categoryName !== undefined ? clip(patch.categoryName, 80) : undefined,
    subcategory: patch.subcategory !== undefined ? clip(patch.subcategory, 80) : undefined,
    sellingPrice:
      patch.sellingPrice !== undefined
        ? Math.max(1, Math.round(Number(patch.sellingPrice) || 1))
        : undefined,
    originalPrice:
      patch.originalPrice !== undefined && patch.originalPrice > 0
        ? Math.round(Number(patch.originalPrice))
        : undefined,
    stock:
      patch.stock !== undefined ? Math.max(0, Math.round(Number(patch.stock) || 0)) : undefined,
    tags: patch.tags !== undefined ? patch.tags.slice(0, 5) : undefined,
    updatedAt: serverTimestamp(),
  });
  try {
    await updateDoc(doc(db, 'products', productId), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `products/${productId}`);
  }
}

export async function adminDeleteProduct(productId: string): Promise<void> {
  if (!isSafeDocumentId(productId)) throw new Error('Invalid product ID.');
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'products', productId));
    batch.delete(doc(db, 'productCosts', productId));
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `products/${productId}`);
  }
}

export async function adminFetchAllCategories(): Promise<Category[]> {
  const snap = await getDocs(query(collection(db, 'categories'), limit(80)));
  return snap.docs.map((d) => mapCategoryDoc(d.id, d.data() as Record<string, unknown>));
}

export interface AdminSaveCategoryInput {
  id?: string;
  slug?: string;
  name: string;
  nameBn?: string;
  description?: string;
  descriptionBn?: string;
  parentGroup: string;
  parentGroupBn?: string;
  subcategories?: string[];
  subcategoriesBn?: string[];
  featured?: boolean;
  trending?: boolean;
  season?: CategorySeason;
  displayOrder?: number;
  imageUrl?: string;
  bannerSubtitle?: string;
  bannerSubtitleBn?: string;
  sourceSites?: string[];
  isArchived?: boolean;
  seoTitle?: string;
  seoDescription?: string;
}

function buildCategoryFirestorePayload(
  id: string,
  input: AdminSaveCategoryInput,
  ex: Record<string, unknown> | null
): Record<string, unknown> {
  const safeImageUrl =
    input.imageUrl !== undefined
      ? sanitizeImageUrl(input.imageUrl)
      : typeof ex?.imageUrl === 'string' && isValidImageUrl(ex.imageUrl)
      ? ex.imageUrl.trim()
      : '';
  const subs =
    input.subcategories !== undefined
      ? input.subcategories.map((s) => clip(s, 60)).filter(Boolean).slice(0, 20)
      : Array.isArray(ex?.subcategories)
      ? (ex.subcategories as string[]).map((s) => clip(s, 60)).filter(Boolean).slice(0, 20)
      : [];
  const subsBn =
    input.subcategoriesBn !== undefined
      ? input.subcategoriesBn.map((s) => clip(s, 60)).filter(Boolean).slice(0, 20)
      : Array.isArray(ex?.subcategoriesBn)
      ? (ex.subcategoriesBn as string[]).map((s) => clip(s, 60)).filter(Boolean).slice(0, 20)
      : undefined;
  const resolvedOrder =
    input.displayOrder !== undefined && Number.isFinite(input.displayOrder)
      ? Math.max(1, Math.min(999, Math.round(input.displayOrder)))
      : typeof ex?.displayOrder === 'number' && Number.isFinite(ex.displayOrder)
      ? Math.round(ex.displayOrder)
      : undefined;
  const resolvedSeason = input.season ?? normalizeCategorySeason(ex?.season);
  const resolvedSites =
    input.sourceSites !== undefined
      ? input.sourceSites.map((s) => clip(s, 80)).filter(Boolean).slice(0, 10)
      : Array.isArray(ex?.sourceSites)
      ? (ex.sourceSites as string[]).map((s) => clip(s, 80)).filter(Boolean).slice(0, 10)
      : undefined;

  return stripUndefined({
    id,
    slug: clip(input.slug || ex?.slug || slugifyText(input.name, 'category'), 80),
    name: clip(input.name, 80),
    nameBn:
      input.nameBn !== undefined
        ? input.nameBn.trim()
          ? clip(input.nameBn.trim(), 120)
          : undefined
        : typeof ex?.nameBn === 'string' && ex.nameBn.trim()
        ? clip(ex.nameBn.trim(), 120)
        : undefined,
    description: clip(input.description !== undefined ? input.description : ex?.description || '', 300),
    descriptionBn:
      input.descriptionBn !== undefined
        ? input.descriptionBn.trim()
          ? clip(input.descriptionBn.trim(), 400)
          : undefined
        : typeof ex?.descriptionBn === 'string' && ex.descriptionBn.trim()
        ? clip(ex.descriptionBn.trim(), 400)
        : undefined,
    parentGroup: clip(input.parentGroup || ex?.parentGroup || 'General', 60),
    parentGroupBn:
      input.parentGroupBn !== undefined
        ? input.parentGroupBn.trim()
          ? clip(input.parentGroupBn.trim(), 80)
          : undefined
        : typeof ex?.parentGroupBn === 'string' && ex.parentGroupBn.trim()
        ? clip(ex.parentGroupBn.trim(), 80)
        : undefined,
    subcategories: subs,
    subcategoriesBn: subsBn && subsBn.length > 0 ? subsBn : undefined,
    featured: input.featured !== undefined ? Boolean(input.featured) : ex ? Boolean(ex.featured) : false,
    trending: input.trending !== undefined ? Boolean(input.trending) : typeof ex?.trending === 'boolean' ? ex.trending : undefined,
    season: resolvedSeason,
    displayOrder: resolvedOrder,
    imageUrl: safeImageUrl || undefined,
    bannerSubtitle: clip(input.bannerSubtitle !== undefined ? input.bannerSubtitle : ex?.bannerSubtitle || '', 160),
    bannerSubtitleBn:
      input.bannerSubtitleBn !== undefined
        ? input.bannerSubtitleBn.trim()
          ? clip(input.bannerSubtitleBn.trim(), 220)
          : undefined
        : typeof ex?.bannerSubtitleBn === 'string' && ex.bannerSubtitleBn.trim()
        ? clip(ex.bannerSubtitleBn.trim(), 220)
        : undefined,
    sourceSites: resolvedSites && resolvedSites.length > 0 ? resolvedSites : undefined,
    isArchived: input.isArchived !== undefined ? Boolean(input.isArchived) : ex ? Boolean(ex.isArchived) : false,
    seoTitle:
      input.seoTitle !== undefined
        ? input.seoTitle.trim()
          ? clip(input.seoTitle.trim(), 120)
          : undefined
        : typeof ex?.seoTitle === 'string' && ex.seoTitle.trim()
        ? clip(ex.seoTitle.trim(), 120)
        : undefined,
    seoDescription:
      input.seoDescription !== undefined
        ? input.seoDescription.trim()
          ? clip(input.seoDescription.trim(), 220)
          : undefined
        : typeof ex?.seoDescription === 'string' && ex.seoDescription.trim()
        ? clip(ex.seoDescription.trim(), 220)
        : undefined,
  });
}

export async function adminSaveCategory(input: AdminSaveCategoryInput): Promise<string> {
  const id =
    input.id && isSafeDocumentId(input.id)
      ? input.id
      : `cat-${slugifyText(input.slug || input.name, 'cat').slice(0, 40)}`;
  const existing = input.id && isSafeDocumentId(input.id) ? await getDoc(doc(db, 'categories', id)) : null;
  const ex = existing?.exists() ? (existing.data() as Record<string, unknown>) : null;
  try {
    await setDoc(doc(db, 'categories', id), buildCategoryFirestorePayload(id, input, ex));
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `categories/${id}`);
  }
}

export async function adminBulkSyncCategories(
  categoriesToSync: Category[],
  existingSlugsOrIds: Set<string>
): Promise<number> {
  const missing = categoriesToSync.filter(
    (cat) =>
      isSafeDocumentId(cat.id) &&
      !existingSlugsOrIds.has(cat.id) &&
      !existingSlugsOrIds.has(cat.slug)
  );
  if (missing.length === 0) return 0;

  let synced = 0;
  try {
    for (let i = 0; i < missing.length; i += 400) {
      const chunk = missing.slice(i, i + 400);
      const batch = writeBatch(db);
      for (const cat of chunk) {
        const ref = doc(db, 'categories', cat.id);
        batch.set(ref, buildCategoryFirestorePayload(cat.id, cat, null));
        synced += 1;
      }
      await batch.commit();
    }
    return synced;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'categories/bulk-sync');
  }
}

export async function adminDeleteCategory(id: string): Promise<void> {
  if (!isSafeDocumentId(id)) throw new Error('Invalid category ID.');
  try {
    await deleteDoc(doc(db, 'categories', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `categories/${id}`);
  }
}

export async function adminFetchAllCoupons(): Promise<CouponItem[]> {
  const snap = await getDocs(query(collection(db, 'coupons'), limit(100)));
  return snap.docs.map((d) => mapCouponDoc(d.id, d.data() as Record<string, unknown>));
}

export async function adminSaveCoupon(input: {
  id?: string;
  code: string;
  type: 'percent' | 'fixed';
  value: number;
  minSubtotal: number;
  maxDiscount?: number;
  badgeText?: string;
  description?: string;
  isActive: boolean;
  publicOnHomepage: boolean;
  expiresAt?: string;
  usageLimit?: number;
}): Promise<string> {
  const code = input.code.trim().toUpperCase();
  if (!/^[A-Z0-9_-]{2,32}$/.test(code)) {
    throw new Error('Coupon code must be 2–32 letters, numbers, dashes, or underscores.');
  }
  const numericValue = Math.round(Number(input.value));
  if (!Number.isFinite(numericValue) || numericValue < 1 || numericValue > 100000) {
    throw new Error('Coupon value must be between 1 and 100,000.');
  }
  if (input.type === 'percent' && numericValue > 100) {
    throw new Error('Percentage coupon discount cannot exceed 100%.');
  }
  const id = input.id && isSafeDocumentId(input.id) ? input.id : `cpn-${code.toLowerCase()}`;
  const nowIso = new Date().toISOString();
  const payload = stripUndefined({
    id,
    code,
    type: input.type,
    value: numericValue,
    minSubtotal: Math.max(0, Math.round(Number(input.minSubtotal) || 0)),
    maxDiscount:
      input.type === 'percent' && typeof input.maxDiscount === 'number' && input.maxDiscount > 0
        ? Math.round(input.maxDiscount)
        : undefined,
    badgeText: clip(
      input.badgeText || (input.type === 'percent' ? `${input.value}% OFF` : `৳${input.value} OFF`),
      40
    ),
    description: clip(input.description || '', 200),
    isActive: Boolean(input.isActive),
    publicOnHomepage: Boolean(input.publicOnHomepage),
    expiresAt: input.expiresAt && input.expiresAt.trim() ? clip(input.expiresAt.trim(), 40) : undefined,
    usageLimit:
      typeof input.usageLimit === 'number' && Number.isFinite(input.usageLimit) && input.usageLimit > 0
        ? Math.round(input.usageLimit)
        : undefined,
    createdAt: nowIso,
    updatedAt: serverTimestamp(),
  });
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'coupons', id), payload);
    batch.set(
      doc(db, 'couponLookups', code),
      stripUndefined({
        id: code,
        code,
        type: input.type,
        value: payload.value,
        minSubtotal: payload.minSubtotal,
        maxDiscount: payload.maxDiscount,
        badgeText: payload.badgeText,
        description: payload.description,
        isActive: payload.isActive,
        updatedAt: serverTimestamp(),
      })
    );
    await batch.commit();
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `coupons/${id}`);
  }
}

export async function adminToggleCouponActive(coupon: CouponItem): Promise<void> {
  const nextActive = !coupon.isActive;
  const code = coupon.code.trim().toUpperCase();
  const numericValue = Math.round(Number(coupon.value));
  if (!Number.isFinite(numericValue) || numericValue < 1 || numericValue > 100000) {
    throw new Error('Coupon value must be between 1 and 100,000.');
  }
  if (coupon.type === 'percent' && numericValue > 100) {
    throw new Error('Percentage coupon discount cannot exceed 100%.');
  }
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'coupons', coupon.id), {
      isActive: nextActive,
      updatedAt: serverTimestamp(),
    });
    batch.set(
      doc(db, 'couponLookups', code),
      stripUndefined({
        id: code,
        code,
        type: coupon.type,
        value: numericValue,
        minSubtotal: Math.max(0, Math.round(Number(coupon.minSubtotal) || 0)),
        maxDiscount:
          coupon.type === 'percent' && typeof coupon.maxDiscount === 'number' && coupon.maxDiscount > 0
            ? Math.round(coupon.maxDiscount)
            : undefined,
        badgeText: clip(coupon.badgeText || '', 40),
        description: clip(coupon.description || '', 200),
        isActive: nextActive,
        updatedAt: serverTimestamp(),
      })
    );
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `coupons/${coupon.id}`);
  }
}

export async function adminSetCouponsHomepageVisibility(showOnHomepage: boolean, coupons: CouponItem[]): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.set(
      doc(db, 'settings', 'store'),
      { showCouponsOnHomepage: showOnHomepage, updatedAt: serverTimestamp() },
      { merge: true }
    );
    for (const c of coupons) {
      batch.update(doc(db, 'coupons', c.id), {
        publicOnHomepage: showOnHomepage,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, 'settings/store');
  }
}

export async function adminDeleteCoupon(coupon: CouponItem): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'coupons', coupon.id));
    batch.delete(doc(db, 'couponLookups', coupon.code.toUpperCase()));
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `coupons/${coupon.id}`);
  }
}

export async function adminFetchAllBlogPosts(): Promise<BlogPost[]> {
  const snap = await getDocs(query(collection(db, 'blogPosts'), limit(100)));
  return snap.docs
    .map((d) => mapBlogDoc(d.id, d.data() as Record<string, unknown>))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function adminSaveBlogPost(input: {
  id?: string;
  title: string;
  category: BlogCategory;
  author: string;
  excerpt: string;
  content: string;
  coverImageUrl?: string;
  published: boolean;
  featured: boolean;
}): Promise<string> {
  const safeCover = sanitizeImageUrl(input.coverImageUrl);
  const id = input.id && isSafeDocumentId(input.id) ? input.id : `blog-${Date.now()}`;
  const existing = input.id ? await getDoc(doc(db, 'blogPosts', id)) : null;
  const ex = existing?.exists() ? (existing.data() as Record<string, unknown>) : null;
  try {
    await setDoc(doc(db, 'blogPosts', id), {
      id,
      slug: clip(ex?.slug || slugifyText(input.title, 'post'), 140),
      title: clip(input.title, 180),
      category: input.category,
      author: clip(input.author || 'BazarMart BD Team', 80),
      excerpt: clip(input.excerpt || '', 400),
      content: clip(input.content, 15000),
      coverImageUrl: safeCover,
      published: Boolean(input.published),
      featured: Boolean(input.featured),
      createdAt: ex?.createdAt || new Date().toISOString(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `blogPosts/${id}`);
  }
}

export async function adminDeleteBlogPost(id: string): Promise<void> {
  if (!isSafeDocumentId(id)) throw new Error('Invalid blog post ID.');
  try {
    await deleteDoc(doc(db, 'blogPosts', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `blogPosts/${id}`);
  }
}

export async function adminFetchAllOrders(): Promise<Order[]> {
  const snap = await getDocs(query(collection(db, 'orders'), limit(200)));
  return snap.docs
    .map((d) => mapOrderDoc(d.id, d.data() as Record<string, unknown>))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function adminUpdateOrderReview(
  order: Order,
  updates: {
    status: OrderStatus;
    pricingVerified?: boolean;
    verifiedSubtotal?: number;
    verifiedDeliveryCharge?: number;
    verifiedDiscountAmount?: number;
    verifiedTotal?: number;
    paymentStatus?: OrderPaymentStatus;
    stockDeductedManually?: boolean;
    adminReviewNote?: string;
    supplierSyncStatus?: Order['supplierSyncStatus'];
    supplierOrderRef?: string;
  }
): Promise<{ stockAdjusted: 'deduct' | 'release' | 'none' }> {
  if (!isValidOrderTransition(order.status, updates.status)) {
    throw new Error(
      `Invalid status transition from "${order.status}" to "${updates.status}". Follow the allowed workflow order.`
    );
  }

  const nextPricingVerified = updates.pricingVerified ?? order.pricingVerified ?? false;
  const requiresVerifiedPricing =
    updates.status === 'Confirmed' ||
    updates.status === 'Processing' ||
    updates.status === 'Shipped' ||
    updates.status === 'Delivered';
  if (requiresVerifiedPricing && !nextPricingVerified) {
    throw new Error(
      `Pricing verification is required before changing order status to "${updates.status}".`
    );
  }

  const adminUid = auth.currentUser?.uid || 'admin';
  const adminActor = auth.currentUser?.email || adminUid.slice(0, 10);
  const rawNote =
    updates.adminReviewNote?.trim() ||
    (nextPricingVerified
      ? `Manually verified. Status set to ${updates.status}.`
      : `Status updated to ${updates.status}.`);
  const stampedNote = formatAuditHistoryNote(rawNote, adminActor);

  const stockAction = getStockActionForTransition(
    order.status,
    updates.status,
    Boolean(order.stockDeductedManually)
  );

  // Aggregate quantities per productId so multi-variant items adjust accurately inside one transaction.
  const qtyByProduct = new Map<string, number>();
  for (const item of order.items) {
    if (!item.productId || !isSafeDocumentId(item.productId)) continue;
    const prev = qtyByProduct.get(item.productId) || 0;
    qtyByProduct.set(item.productId, prev + Math.max(0, Math.round(item.quantity || 0)));
  }

  const vSub = typeof updates.verifiedSubtotal === 'number' ? Math.max(0, Math.round(updates.verifiedSubtotal)) : order.verifiedSubtotal;
  const vDel = typeof updates.verifiedDeliveryCharge === 'number' ? Math.max(0, Math.round(updates.verifiedDeliveryCharge)) : order.verifiedDeliveryCharge;
  const vDisc = typeof updates.verifiedDiscountAmount === 'number' ? Math.max(0, Math.round(updates.verifiedDiscountAmount)) : order.verifiedDiscountAmount;
  if (typeof vSub === 'number' && typeof vDisc === 'number' && vDisc > vSub) {
    throw new Error('Discount amount cannot exceed subtotal.');
  }
  const vTot =
    typeof updates.verifiedTotal === 'number'
      ? Math.max(0, Math.round(updates.verifiedTotal))
      : typeof vSub === 'number' && typeof vDel === 'number'
      ? Math.max(0, vSub + vDel - (vDisc || 0))
      : order.verifiedTotal;
  if (
    typeof vSub === 'number' &&
    typeof vDel === 'number' &&
    typeof vDisc === 'number' &&
    typeof vTot === 'number' &&
    vTot !== vSub + vDel - vDisc
  ) {
    throw new Error('Total must equal subtotal + delivery charge - discount.');
  }

  const shouldUseStockTx = stockAction !== 'none' && qtyByProduct.size > 0;

  if (shouldUseStockTx) {
    let appliedAction: 'deduct' | 'release' | 'none' = 'none';
    try {
      await runTransaction(db, async (tx) => {
        const orderRef = doc(db, 'orders', order.id);
        const orderSnap = await tx.get(orderRef);
        if (!orderSnap.exists()) {
          throw new Error('Order no longer exists.');
        }
        const liveOrder = orderSnap.data() as Record<string, unknown>;
        const liveStockFlag = Boolean(liveOrder.stockDeductedManually);

        const productEntries: Array<{
          ref: ReturnType<typeof doc>;
          qty: number;
          currentStock: number;
          currentOrderCount: number;
          name: string;
        }> = [];
        for (const [productId, qty] of qtyByProduct.entries()) {
          if (qty <= 0) continue;
          const pRef = doc(db, 'products', productId);
          const pSnap = await tx.get(pRef);
          if (!pSnap.exists()) continue;
          const pData = pSnap.data() as Record<string, unknown>;
          productEntries.push({
            ref: pRef,
            qty,
            currentStock: Math.max(0, Math.round(Number(pData.stock || 0))),
            currentOrderCount: Math.max(0, Math.round(Number(pData.orderCount || 0))),
            name: String(pData.name || productId),
          });
        }

        let nextStockFlag = updates.stockDeductedManually ?? liveStockFlag;
        let finalHistoryNote = stampedNote;

        if (stockAction === 'deduct' && !liveStockFlag) {
          for (const entry of productEntries) {
            if (entry.currentStock < entry.qty) {
              throw new Error(
                `Insufficient stock for "${entry.name}" (available: ${entry.currentStock}, ordered: ${entry.qty}).`
              );
            }
          }
          for (const entry of productEntries) {
            tx.update(entry.ref, {
              stock: Math.max(0, entry.currentStock - entry.qty),
              orderCount: entry.currentOrderCount + 1,
              updatedAt: serverTimestamp(),
            });
          }
          nextStockFlag = true;
          appliedAction = 'deduct';
          finalHistoryNote = formatAuditHistoryNote(`${rawNote} (stock reserved)`, adminActor);
        } else if (stockAction === 'release' && liveStockFlag) {
          for (const entry of productEntries) {
            tx.update(entry.ref, {
              stock: Math.max(0, entry.currentStock + entry.qty),
              orderCount: Math.max(0, entry.currentOrderCount - 1),
              updatedAt: serverTimestamp(),
            });
          }
          nextStockFlag = false;
          appliedAction = 'release';
          finalHistoryNote = formatAuditHistoryNote(`${rawNote} (stock released)`, adminActor);
        }

        const liveHistory = Array.isArray(liveOrder.statusHistory)
          ? (liveOrder.statusHistory as Order['statusHistory'])
          : order.statusHistory;
        const nextHistory = [
          ...liveHistory.slice(-19),
          {
            status: updates.status,
            timestamp: new Date().toISOString(),
            note: clip(finalHistoryNote, 320),
            source: 'admin' as const,
          },
        ];

        const payload = stripUndefined({
          status: updates.status,
          statusHistory: nextHistory,
          pricingVerified: updates.pricingVerified ?? order.pricingVerified ?? false,
          paymentStatus: updates.paymentStatus ?? order.paymentStatus ?? 'unpaid_cod_pending',
          verifiedSubtotal: vSub,
          verifiedDeliveryCharge: vDel,
          verifiedDiscountAmount: vDisc,
          verifiedTotal: vTot,
          ...(updates.pricingVerified
            ? {
                subtotal: vSub ?? order.subtotal,
                deliveryCharge: vDel ?? order.deliveryCharge,
                discountAmount: vDisc ?? order.discountAmount ?? 0,
                total: vTot ?? order.total,
                verifiedBy: adminUid,
                verifiedAt: new Date().toISOString(),
              }
            : {}),
          stockDeductedManually: nextStockFlag,
          adminReviewNote: clip(updates.adminReviewNote ?? order.adminReviewNote ?? '', 400),
          supplierSyncStatus: updates.supplierSyncStatus ?? order.supplierSyncStatus ?? 'manual_required',
          supplierOrderRef:
            updates.supplierOrderRef !== undefined ? clip(updates.supplierOrderRef, 80) : order.supplierOrderRef,
          updatedAt: serverTimestamp(),
        });

        tx.update(orderRef, payload);
      });
      return { stockAdjusted: appliedAction };
    } catch (err) {
      if (err instanceof Error && err.message.startsWith('Insufficient stock')) {
        throw err;
      }
      handleFirestoreError(err, OperationType.UPDATE, `orders/${order.id}`);
    }
  }

  const nextHistory = [
    ...order.statusHistory.slice(-19),
    {
      status: updates.status,
      timestamp: new Date().toISOString(),
      note: clip(stampedNote, 320),
      source: 'admin' as const,
    },
  ];

  const payload = stripUndefined({
    status: updates.status,
    statusHistory: nextHistory,
    pricingVerified: updates.pricingVerified ?? order.pricingVerified ?? false,
    paymentStatus: updates.paymentStatus ?? order.paymentStatus ?? 'unpaid_cod_pending',
    verifiedSubtotal: vSub,
    verifiedDeliveryCharge: vDel,
    verifiedDiscountAmount: vDisc,
    verifiedTotal: vTot,
    ...(updates.pricingVerified
      ? {
          subtotal: vSub ?? order.subtotal,
          deliveryCharge: vDel ?? order.deliveryCharge,
          discountAmount: vDisc ?? order.discountAmount ?? 0,
          total: vTot ?? order.total,
          verifiedBy: adminUid,
          verifiedAt: new Date().toISOString(),
        }
      : {}),
    stockDeductedManually: updates.stockDeductedManually ?? order.stockDeductedManually ?? false,
    adminReviewNote: clip(updates.adminReviewNote ?? order.adminReviewNote ?? '', 400),
    supplierSyncStatus: updates.supplierSyncStatus ?? order.supplierSyncStatus ?? 'manual_required',
    supplierOrderRef: updates.supplierOrderRef !== undefined ? clip(updates.supplierOrderRef, 80) : order.supplierOrderRef,
    updatedAt: serverTimestamp(),
  });

  try {
    await updateDoc(doc(db, 'orders', order.id), payload);
    return { stockAdjusted: 'none' };
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `orders/${order.id}`);
  }
}

export async function adminDeleteOrder(id: string): Promise<void> {
  if (!isSafeDocumentId(id)) throw new Error('Invalid order ID.');
  try {
    await deleteDoc(doc(db, 'orders', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `orders/${id}`);
  }
}

export async function adminUpdateOrderCourierInfo(
  orderId: string,
  updates: {
    courierProvider?: 'steadfast' | 'pathao' | 'redx' | 'manual' | '';
    courierTrackingCode?: string;
    actualDeliveryCost?: number;
  }
): Promise<void> {
  if (!isSafeDocumentId(orderId)) throw new Error('Invalid order ID.');
  const payload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (updates.courierProvider !== undefined) {
    payload.courierProvider = updates.courierProvider;
  }
  if (updates.courierTrackingCode !== undefined) {
    payload.courierTrackingCode = clip(updates.courierTrackingCode, 80);
  }
  if (updates.actualDeliveryCost !== undefined) {
    const cost = Math.round(Number(updates.actualDeliveryCost));
    if (!Number.isFinite(cost) || cost < 0 || cost > 100000) {
      throw new Error('Enter a valid non-negative courier cost.');
    }
    payload.actualDeliveryCost = cost;
  }
  try {
    await updateDoc(doc(db, 'orders', orderId), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `orders/${orderId}`);
  }
}

export async function adminFetchContacts(): Promise<ContactSubmission[]> {
  const snap = await getDocs(query(collection(db, 'contactSubmissions'), limit(100)));
  return snap.docs
    .map((d) => {
      const data = d.data() as Record<string, unknown>;
      return {
        id: d.id,
        name: String(data.name || ''),
        email: String(data.email || ''),
        mobile: typeof data.mobile === 'string' ? data.mobile : undefined,
        subject: String(data.subject || ''),
        message: String(data.message || ''),
        createdAt: toIso(data.createdAt),
      };
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function adminDeleteContact(id: string): Promise<void> {
  if (!isSafeDocumentId(id)) throw new Error('Invalid contact ID.');
  try {
    await deleteDoc(doc(db, 'contactSubmissions', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `contactSubmissions/${id}`);
  }
}

export async function adminFetchCustomers(): Promise<Array<CustomerProfile & { orderCount: number }>> {
  const [usersSnap, ordersSnap] = await Promise.all([
    getDocs(query(collection(db, 'users'), limit(150))),
    getDocs(query(collection(db, 'orders'), limit(200))),
  ]);
  const counts = new Map<string, number>();
  for (const od of ordersSnap.docs) {
    const owner = String((od.data() as Record<string, unknown>).ownerId || '');
    if (owner) counts.set(owner, (counts.get(owner) || 0) + 1);
  }
  return usersSnap.docs.map((d) => {
    const data = d.data() as Record<string, unknown>;
    return {
      id: d.id,
      fullName: String(data.displayName || 'Customer'),
      email: String(data.email || ''),
      mobile: String(data.mobile || ''),
      savedAddresses: [],
      createdAt: toIso(data.createdAt),
      orderCount: counts.get(d.id) || 0,
    };
  });
}

export async function adminSaveStoreSettings(settings: StoreSettings): Promise<void> {
  const publicSettings = stripUndefined({
    id: 'store',
    storeName: clip(settings.storeName || 'BazarMart BD', 80),
    tagline: clip(settings.tagline || '', 120),
    domain: clip(settings.domain || 'https://bazarmartbd.com', 160),
    currencyCode: 'BDT',
    currencySymbol: '৳',
    deliveryChargeInsideDhaka: Math.max(0, Math.round(Number(settings.deliveryChargeInsideDhaka) || 0)),
    deliveryChargeOutsideDhaka: Math.max(0, Math.round(Number(settings.deliveryChargeOutsideDhaka) || 0)),
    freeDeliveryThreshold: Math.max(0, Math.round(Number(settings.freeDeliveryThreshold) || 0)),
    freeDeliveryEnabled: Boolean(settings.freeDeliveryEnabled),
    deliveryRatesConfirmed: Boolean(settings.deliveryRatesConfirmed),
    defaultReturnDays: Math.max(0, Math.round(Number(settings.defaultReturnDays) || 7)),
    announcementText: clip(settings.announcementText || '', 240),
    showAnnouncementBar: settings.showAnnouncementBar !== false,
    showCouponsOnHomepage: Boolean(settings.showCouponsOnHomepage),
    showBlogOnHomepage: settings.showBlogOnHomepage !== false,
    codEnabled: settings.codEnabled !== false,
    supportPhoneDisplay: clip(settings.supportPhoneDisplay || '', 40),
    supportWhatsAppDisplay: clip(settings.supportWhatsAppDisplay || '', 40),
    supportEmailDisplay: clip(settings.supportEmailDisplay || '', 120),
    isPhoneConfigured: Boolean(settings.isPhoneConfigured),
    isWhatsAppConfigured: Boolean(settings.isWhatsAppConfigured),
    isEmailVerified: Boolean(settings.isEmailVerified),
    gaMeasurementId: String(settings.gaMeasurementId || '').trim().toUpperCase().slice(0, 24),
    metaPixelId: String(settings.metaPixelId || '').trim().replace(/[^0-9]/g, '').slice(0, 24),
    bkashNumber: clip(settings.bkashNumber || '', 24),
    nagadNumber: clip(settings.nagadNumber || '', 24),
    rocketNumber: clip(settings.rocketNumber || '', 24),
    flashSaleTitle: clip(settings.flashSaleTitle || '', 120),
    flashSaleTitleBn: clip(settings.flashSaleTitleBn || '', 120),
    flashSaleEndAt: clip(settings.flashSaleEndAt || '', 40),
    updatedAt: serverTimestamp(),
  });

  const marginType: PricingMarginType =
    settings.pricingMarginType === 'fixed' ? 'fixed' : DEFAULT_MARGIN_TYPE;
  const rawMarginVal = Number(settings.pricingMarginValue);
  const marginValue =
    Number.isFinite(rawMarginVal) && rawMarginVal >= 0 && rawMarginVal <= 1_000_000
      ? Math.round(rawMarginVal * 100) / 100
      : DEFAULT_MARGIN_VALUE;

  const privateSettings = {
    id: 'private',
    deliveryRatesNote: clip(settings.deliveryRatesNote || '', 300),
    pricingMarginType: marginType,
    pricingMarginValue: marginValue,
    updatedAt: serverTimestamp(),
  };

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'settings', 'store'), publicSettings, { merge: true });
    batch.set(doc(db, 'settings', 'private'), privateSettings, { merge: true });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'settings/store');
  }
}

export interface PrivateSettingsRecord {
  deliveryRatesNote: string;
  pricingMarginType: PricingMarginType;
  pricingMarginValue: number;
}

export async function adminFetchPrivateSettings(): Promise<PrivateSettingsRecord> {
  try {
    const snap = await getDoc(doc(db, 'settings', 'private'));
    if (!snap.exists()) {
      return {
        deliveryRatesNote: '',
        pricingMarginType: DEFAULT_MARGIN_TYPE,
        pricingMarginValue: DEFAULT_MARGIN_VALUE,
      };
    }
    const d = snap.data() as Record<string, unknown>;
    const pricingMarginType: PricingMarginType =
      d.pricingMarginType === 'fixed' ? 'fixed' : DEFAULT_MARGIN_TYPE;
    const rawVal = Number(d.pricingMarginValue);
    const pricingMarginValue =
      Number.isFinite(rawVal) && rawVal >= 0 && rawVal <= 1_000_000
        ? rawVal
        : DEFAULT_MARGIN_VALUE;
    return {
      deliveryRatesNote: String(d.deliveryRatesNote || ''),
      pricingMarginType,
      pricingMarginValue,
    };
  } catch {
    return {
      deliveryRatesNote: '',
      pricingMarginType: DEFAULT_MARGIN_TYPE,
      pricingMarginValue: DEFAULT_MARGIN_VALUE,
    };
  }
}

export async function adminFetchPrivateSettingsNote(): Promise<string> {
  const rec = await adminFetchPrivateSettings();
  return rec.deliveryRatesNote;
}

// ---------------------------------------------------------------------------
// ADMIN-ONLY ORDER FINANCIAL SNAPSHOTS (/orderFinancialSnapshots/{orderId})
// Option B: Never expose supplier costs on customer-readable /orders/{orderId}.
// Never overwrite an already-saved supplier cost automatically.
// ---------------------------------------------------------------------------

function mapOrderStatusToCanonical(status: OrderStatus): OrderFinancialSnapshot['orderStatus'] {
  switch (status) {
    case 'Confirmed':
      return 'confirmed';
    case 'Processing':
      return 'processing';
    case 'Shipped':
      return 'shipped';
    case 'Delivered':
      return 'delivered';
    case 'Cancelled':
      return 'cancelled';
    case 'Returned':
      return 'returned';
    case 'Pending':
    case 'pending_manual_review':
    default:
      return 'pending';
  }
}

export async function adminFetchAllOrderFinancialSnapshots(): Promise<{
  snapshots: Map<string, OrderFinancialSnapshot>;
  rulesPending: boolean;
}> {
  const snapshots = new Map<string, OrderFinancialSnapshot>();
  try {
    const snap = await getDocs(query(collection(db, 'orderFinancialSnapshots'), limit(250)));
    for (const docSnap of snap.docs) {
      const data = docSnap.data() as Record<string, unknown>;
      const mapped: OrderFinancialSnapshot = {
        ...(data as unknown as OrderFinancialSnapshot),
        id: docSnap.id,
        orderId: String(data.orderId || docSnap.id),
        snapshotCreatedAt: toIso(data.snapshotCreatedAt),
        updatedAt: toIso(data.updatedAt),
      };
      snapshots.set(docSnap.id, mapped);
    }
    return { snapshots, rulesPending: false };
  } catch (err) {
    if (isPermissionDenied(err)) {
      return { snapshots, rulesPending: true };
    }
    throw err;
  }
}

export async function adminSnapshotOrderCostIfMissing(
  order: Order,
  products: AdminProduct[],
  options?: {
    /** Explicit admin-entered unit costs in BDT (allows intentional overwrite/fill). */
    manualItemCostsBdt?: Record<string, number | null>;
    /** Explicit admin-entered actual delivery cost in BDT. */
    manualDeliveryCostBdt?: number | null;
    /** Force saving even if snapshot already exists (used only for manual admin edits). */
    manualOverride?: boolean;
  }
): Promise<{ snapshot: OrderFinancialSnapshot | null; rulesPending?: boolean }> {
  if (!isSafeDocumentId(order.id)) {
    throw new Error('Invalid order ID.');
  }

  const ref = doc(db, 'orderFinancialSnapshots', order.id);
  let existingData: Record<string, unknown> | null = null;
  try {
    const existingSnap = await getDoc(ref);
    existingData = existingSnap.exists() ? (existingSnap.data() as Record<string, unknown>) : null;
  } catch (err) {
    if (isPermissionDenied(err)) {
      return { snapshot: null, rulesPending: true };
    }
    throw err;
  }

  const existingItems = Array.isArray(existingData?.items)
    ? (existingData.items as OrderFinancialSnapshot['items'])
    : [];
  const productById = new Map(products.map((p) => [p.id, p]));

  const hasSavedMissing = existingItems.some(
    (it) => it.supplierUnitCostPaisa === null || it.supplierUnitCostPaisa === undefined
  );
  if (
    existingData &&
    !options?.manualOverride &&
    !hasSavedMissing &&
    existingItems.length === order.items.length
  ) {
    // Already snapshotted with complete saved costs — NEVER overwrite automatically.
    return {
      snapshot: {
        ...(existingData as unknown as OrderFinancialSnapshot),
        id: order.id,
        orderId: order.id,
        snapshotCreatedAt: toIso(existingData.snapshotCreatedAt),
        updatedAt: toIso(existingData.updatedAt),
      },
    };
  }

  const manualMap = options?.manualItemCostsBdt || {};
  const snapshotItemsInput = order.items.map((item, idx) => {
    const existingItem =
      existingItems.find((e) => e.productId === item.productId) || existingItems[idx];

    // Precedence:
    // 1. Explicit manual override passed by admin right now
    // 2. Previously saved non-null snapshot cost (NEVER overwritten automatically)
    // 3. Current product's private supplierCost (> 0)
    // 4. null (honest missing cost)
    let supplierUnitCostPaisa: number | null = null;
    if (options?.manualOverride && Object.prototype.hasOwnProperty.call(manualMap, item.productId)) {
      const m = manualMap[item.productId];
      supplierUnitCostPaisa =
        typeof m === 'number' && Number.isFinite(m) && m > 0 ? bdtToPaisa(Math.round(m)) : null;
    } else if (
      existingItem &&
      typeof existingItem.supplierUnitCostPaisa === 'number' &&
      Number.isFinite(existingItem.supplierUnitCostPaisa)
    ) {
      supplierUnitCostPaisa = Math.max(0, Math.round(existingItem.supplierUnitCostPaisa));
    } else {
      const prod = productById.get(item.productId);
      if (prod && typeof prod.supplierCost === 'number' && prod.supplierCost > 0) {
        supplierUnitCostPaisa = bdtToPaisa(Math.round(prod.supplierCost));
      }
    }

    return {
      productId: item.productId,
      quantity: Math.max(1, Math.round(Number(item.quantity) || 1)),
      sellingUnitPricePaisa: bdtToPaisa(Math.max(0, Number(item.unitPrice) || 0)),
      supplierUnitCostPaisa,
    };
  });

  const existingDeliveryCostPaisa =
    typeof existingData?.deliveryCostPaisa === 'number' &&
    Number.isFinite(existingData.deliveryCostPaisa)
      ? Math.max(0, Math.round(existingData.deliveryCostPaisa))
      : null;

  let deliveryCostPaisa: number | null = existingDeliveryCostPaisa;
  if (options?.manualOverride && options.manualDeliveryCostBdt !== undefined) {
    deliveryCostPaisa =
      typeof options.manualDeliveryCostBdt === 'number' &&
      Number.isFinite(options.manualDeliveryCostBdt) &&
      options.manualDeliveryCostBdt >= 0
        ? bdtToPaisa(Math.round(options.manualDeliveryCostBdt))
        : null;
  } else if (
    deliveryCostPaisa === null &&
    typeof order.actualDeliveryCost === 'number' &&
    Number.isFinite(order.actualDeliveryCost) &&
    order.actualDeliveryCost >= 0
  ) {
    deliveryCostPaisa = bdtToPaisa(Math.round(order.actualDeliveryCost));
  }

  const built = buildOrderFinancialSnapshot({
    orderId: order.id,
    orderNumber: clip(order.orderNumber || order.id, 40),
    items: snapshotItemsInput,
    discountPaisa: bdtToPaisa(Math.max(0, Number(order.discountAmount) || 0)),
    couponCode: order.couponCode ? clip(order.couponCode, 40) : undefined,
    customerDeliveryChargePaisa: bdtToPaisa(Math.max(0, Number(order.deliveryCharge) || 0)),
    deliveryCostPaisa,
    orderStatus: mapOrderStatusToCanonical(order.status),
    paymentCollected: order.status === 'Delivered' || order.paymentStatus === 'paid',
    nowIso: existingData?.snapshotCreatedAt
      ? toIso(existingData.snapshotCreatedAt)
      : new Date().toISOString(),
  });

  const payload = stripUndefined({
    ...built,
    id: order.id,
    orderId: order.id,
    updatedAt: serverTimestamp(),
  });

  try {
    await setDoc(ref, payload);
    return {
      snapshot: {
        ...built,
        id: order.id,
        orderId: order.id,
        updatedAt: new Date().toISOString(),
      },
    };
  } catch (err) {
    if (isPermissionDenied(err)) {
      return { snapshot: null, rulesPending: true };
    }
    handleFirestoreError(err, OperationType.WRITE, `orderFinancialSnapshots/${order.id}`);
  }
}

// ---------------------------------------------------------------------------
// NON-DESTRUCTIVE ADMIN-TRIGGERED MIGRATION RUNNER
// Skips any existing document ID so live production data is never overwritten.
// ---------------------------------------------------------------------------

export interface MigrationReportRow {
  collection: string;
  sourceCount: number;
  created: number;
  skippedExisting: number;
  liveTotalAfter: number;
}

export async function runNonDestructiveMigration(
  bundle: { collections: Record<string, Array<{ id: string } & Record<string, unknown>>> }
): Promise<MigrationReportRow[]> {
  const orderOfCollections = [
    'categories',
    'products',
    'productCosts',
    'coupons',
    'couponLookups',
    'blogPosts',
    'settings',
    'orders',
    'contactSubmissions',
  ];

  const report: MigrationReportRow[] = [];

  for (const colName of orderOfCollections) {
    const records = Array.isArray(bundle.collections[colName]) ? bundle.collections[colName] : [];
    let created = 0;
    let skippedExisting = 0;

    for (const rec of records) {
      if (!rec?.id || !isSafeDocumentId(rec.id)) continue;
      const ref = doc(db, colName, rec.id);
      const existing = await getDoc(ref);
      if (existing.exists()) {
        skippedExisting += 1;
        continue;
      }
      const data = stripUndefined({
        ...rec,
        updatedAt: serverTimestamp(),
      });
      await setDoc(ref, data);
      created += 1;
    }

    const listForbidden = colName === 'couponLookups' || colName === 'settings';
    let liveTotalAfter = 0;

    if (listForbidden) {
      // Rules explicitly set `allow list: if false` on couponLookups and settings.
      // Verify imported document IDs with direct getDoc() calls instead of collection list.
      for (const rec of records) {
        if (!rec?.id || !isSafeDocumentId(rec.id)) continue;
        const checkSnap = await getDoc(doc(db, colName, rec.id));
        if (checkSnap.exists()) liveTotalAfter += 1;
      }
    } else {
      const verifySnap = await getDocs(query(collection(db, colName), limit(300)));
      liveTotalAfter = verifySnap.size;
    }

    report.push({
      collection: colName,
      sourceCount: records.length,
      created,
      skippedExisting,
      liveTotalAfter,
    });
  }

  return report;
}

// ---------------------------------------------------------------------------
// MULTI-SUPPLIER & PRODUCT SUPPLIER MAPPING (Admin-only; additive Phase 2A-2)
// Falls back safely when proposed rules for these new collections are not yet
// published in live Firebase Console.
// ---------------------------------------------------------------------------

export interface AdminSupplierLoadResult {
  suppliers: SupplierConfigRecord[];
  rulesPending: boolean;
}

export async function adminFetchSuppliers(): Promise<AdminSupplierLoadResult> {
  try {
    const snap = await getDocs(query(collection(db, 'suppliers'), limit(50)));
    if (snap.empty) {
      return { suppliers: getDefaultSuppliers(), rulesPending: false };
    }
    const loaded = snap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      return validateSupplierConfig({ ...data, id: d.id }, toIso(data.updatedAt));
    });
    const byId = new Map(loaded.map((s) => [s.id, s]));
    for (const def of getDefaultSuppliers()) {
      if (!byId.has(def.id)) {
        byId.set(def.id, def);
      }
    }
    return { suppliers: [...byId.values()], rulesPending: false };
  } catch (err) {
    if (isPermissionDenied(err)) {
      return { suppliers: getDefaultSuppliers(), rulesPending: true };
    }
    handleFirestoreError(err, OperationType.LIST, 'suppliers');
  }
}

export async function adminSaveSupplier(
  input: Record<string, unknown>
): Promise<SupplierConfigRecord> {
  const adminUid = auth.currentUser?.uid || 'admin';
  const validated = validateSupplierConfig({ ...input, updatedBy: adminUid });
  const payload = stripUndefined({
    id: validated.id,
    name: validated.name,
    adapterKey: validated.adapterKey,
    active: validated.active,
    fulfillmentMode: validated.fulfillmentMode,
    connectionState: validated.connectionState,
    supportsCod: validated.supportsCod,
    leadTimeDaysMin: validated.leadTimeDaysMin,
    leadTimeDaysMax: validated.leadTimeDaysMax,
    website: validated.website,
    notes: validated.notes,
    isBuiltIn: validated.isBuiltIn,
    updatedBy: adminUid,
    updatedAt: serverTimestamp(),
  });
  try {
    await setDoc(doc(db, 'suppliers', validated.id), payload);
    return validated;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `suppliers/${validated.id}`);
  }
}

export interface AdminMappingLoadResult {
  mappings: ProductSupplierMappingRecord[];
  rulesPending: boolean;
}

export async function adminFetchProductSupplierMappings(): Promise<AdminMappingLoadResult> {
  try {
    const snap = await getDocs(query(collection(db, 'productSupplierMappings'), limit(250)));
    const mappings = snap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      return validateProductSupplierMapping(
        { ...data, localProductId: d.id },
        toIso(data.updatedAt)
      );
    });
    return { mappings, rulesPending: false };
  } catch (err) {
    if (isPermissionDenied(err)) {
      return { mappings: [], rulesPending: true };
    }
    handleFirestoreError(err, OperationType.LIST, 'productSupplierMappings');
  }
}

export async function adminSaveProductSupplierMapping(
  input: Record<string, unknown>
): Promise<ProductSupplierMappingRecord> {
  const adminUid = auth.currentUser?.uid || 'admin';
  const validated = validateProductSupplierMapping({ ...input, updatedBy: adminUid });
  const payload = stripUndefined({
    localProductId: validated.localProductId,
    primarySupplierId: validated.primarySupplierId,
    externalProductId: validated.externalProductId,
    externalSku: validated.externalSku,
    supplierCostPaisa: validated.supplierCostPaisa,
    costOverridePaisa: validated.costOverridePaisa,
    applicableExpensesPaisa: validated.applicableExpensesPaisa,
    supplierStock: validated.supplierStock,
    lastStockCheckedAt: validated.lastStockCheckedAt,
    variantMappings: validated.variantMappings,
    supplierActive: validated.supplierActive,
    autoSyncStock: false,
    autoSyncPrice: false,
    syncStatus: validated.syncStatus,
    updatedBy: adminUid,
    updatedAt: serverTimestamp(),
  });
  try {
    await setDoc(doc(db, 'productSupplierMappings', validated.localProductId), payload);
    return validated;
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.WRITE,
      `productSupplierMappings/${validated.localProductId}`
    );
  }
}

// ---------------------------------------------------------------------------
// Customer Product Reviews, Verified Purchase Badges & Rating Sync
// ---------------------------------------------------------------------------
function mapReviewDoc(id: string, d: Record<string, unknown>): ProductReview {
  const rawStatus = String(d.status || 'pending');
  const status: ProductReviewStatus =
    rawStatus === 'published' || rawStatus === 'hidden' ? rawStatus : 'pending';
  return {
    id,
    productId: String(d.productId || ''),
    productSlug: String(d.productSlug || ''),
    productName: String(d.productName || ''),
    ownerId: String(d.ownerId || ''),
    reviewerName: String(d.reviewerName || 'Customer'),
    rating: Math.min(5, Math.max(1, Math.round(Number(d.rating || 5)))),
    ...(typeof d.title === 'string' && d.title.trim() ? { title: d.title.trim() } : {}),
    comment: String(d.comment || ''),
    images: sanitizeReviewImages(d.images),
    ...(typeof d.variantLabel === 'string' && d.variantLabel.trim()
      ? { variantLabel: d.variantLabel.trim() }
      : {}),
    ...(typeof d.orderId === 'string' && d.orderId.trim() ? { orderId: d.orderId.trim() } : {}),
    ...(typeof d.orderNumber === 'string' && d.orderNumber.trim()
      ? { orderNumber: d.orderNumber.trim() }
      : {}),
    verifiedPurchase: Boolean(d.verifiedPurchase),
    status,
    helpfulCount: Math.max(0, Math.round(Number(d.helpfulCount || 0))),
    ...(typeof d.adminReply === 'string' && d.adminReply.trim()
      ? { adminReply: d.adminReply.trim() }
      : {}),
    ...(typeof d.adminRepliedAt === 'string' && d.adminRepliedAt.trim()
      ? { adminRepliedAt: d.adminRepliedAt.trim() }
      : {}),
    createdAt: toIso(d.createdAt),
    updatedAt: toIso(d.updatedAt),
  };
}

export interface ProductReviewsLoadResult {
  reviews: ProductReview[];
  summary: RatingSummary;
  rulesPending: boolean;
}

export async function fetchProductReviews(productId: string): Promise<ProductReviewsLoadResult> {
  if (!isSafeDocumentId(productId)) {
    return { reviews: [], summary: computeRatingSummary([]), rulesPending: false };
  }
  try {
    const snap = await getDocs(
      query(
        collection(db, 'productReviews'),
        where('productId', '==', productId),
        where('status', '==', 'published'),
        limit(80)
      )
    );
    const reviews = snap.docs
      .map((d) => mapReviewDoc(d.id, d.data() as Record<string, unknown>))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return {
      reviews,
      summary: computeRatingSummary(reviews),
      rulesPending: false,
    };
  } catch (err) {
    if (isPermissionDenied(err)) {
      return { reviews: [], summary: computeRatingSummary([]), rulesPending: true };
    }
    handleFirestoreError(err, OperationType.LIST, `productReviews?productId=${productId}`);
  }
}

export async function fetchCustomerOwnReview(
  productId: string,
  userId: string
): Promise<ProductReview | null> {
  if (!isSafeDocumentId(productId) || !isSafeDocumentId(userId)) return null;
  const reviewId = buildReviewDocId(productId, userId);
  try {
    const snap = await getDoc(doc(db, 'productReviews', reviewId));
    if (!snap.exists()) return null;
    return mapReviewDoc(snap.id, snap.data() as Record<string, unknown>);
  } catch (err) {
    if (isPermissionDenied(err)) return null;
    return null;
  }
}

export async function fetchHasVotedHelpful(reviewId: string, userId: string): Promise<boolean> {
  if (!isSafeDocumentId(reviewId) || !isSafeDocumentId(userId)) return false;
  try {
    const snap = await getDoc(doc(db, 'productReviews', reviewId, 'helpfulVotes', userId));
    return snap.exists();
  } catch {
    return false;
  }
}

export async function submitProductReview(input: {
  productId: string;
  productSlug: string;
  productName: string;
  userId: string;
  reviewerName: string;
  rating: number;
  title?: string;
  comment: string;
  images?: string[];
  existingReview?: ProductReview | null;
}): Promise<ProductReview> {
  if (!isSafeDocumentId(input.productId) || !isSafeDocumentId(input.userId)) {
    throw new Error('Invalid product or user identifier.');
  }
  const cleanRating = Math.min(5, Math.max(1, Math.round(Number(input.rating))));
  const cleanComment = clip(input.comment, 1200);
  if (cleanComment.length < 10) {
    throw new Error('Review comment must be at least 10 characters.');
  }
  const cleanTitle = clip(input.title || '', 120);
  const cleanImages = sanitizeReviewImages(input.images);
  const cleanName = clip(input.reviewerName || 'Customer', 80);
  const reviewId = buildReviewDocId(input.productId, input.userId);
  const reviewRef = doc(db, 'productReviews', reviewId);

  if (input.existingReview) {
    const patch = stripUndefined({
      rating: cleanRating,
      ...(cleanTitle ? { title: cleanTitle } : {}),
      comment: cleanComment,
      images: cleanImages,
      updatedAt: serverTimestamp(),
    });
    try {
      await updateDoc(reviewRef, patch);
      return {
        ...input.existingReview,
        rating: cleanRating,
        title: cleanTitle || undefined,
        comment: cleanComment,
        images: cleanImages,
        updatedAt: new Date().toISOString(),
      };
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `productReviews/${reviewId}`);
    }
  }

  // Check if customer has a real Delivered order containing this product
  let verifiedOrderMatch: { order: Order; variantLabel?: string } | null = null;
  try {
    const customerOrders = await fetchCustomerOrders(input.userId);
    verifiedOrderMatch = findVerifiedDeliveredOrderForProduct(customerOrders, input.productId);
  } catch {
    verifiedOrderMatch = null;
  }

  const verifiedPurchase = Boolean(verifiedOrderMatch);
  const status: ProductReviewStatus = verifiedPurchase ? 'published' : 'pending';
  const payload = stripUndefined({
    id: reviewId,
    productId: input.productId,
    productSlug: clip(input.productSlug || input.productId, 140),
    productName: clip(input.productName, 180),
    ownerId: input.userId,
    reviewerName: cleanName.length >= 2 ? cleanName : 'Customer',
    rating: cleanRating,
    ...(cleanTitle ? { title: cleanTitle } : {}),
    comment: cleanComment,
    images: cleanImages,
    ...(verifiedOrderMatch?.variantLabel
      ? { variantLabel: clip(verifiedOrderMatch.variantLabel, 80) }
      : {}),
    ...(verifiedOrderMatch
      ? {
          orderId: verifiedOrderMatch.order.id,
          orderNumber: clip(verifiedOrderMatch.order.orderNumber, 40),
        }
      : {}),
    verifiedPurchase,
    status,
    helpfulCount: 0,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  try {
    await setDoc(reviewRef, payload);
    const nowIso = new Date().toISOString();
    return {
      id: reviewId,
      productId: input.productId,
      productSlug: input.productSlug,
      productName: input.productName,
      ownerId: input.userId,
      reviewerName: cleanName,
      rating: cleanRating,
      title: cleanTitle || undefined,
      comment: cleanComment,
      images: cleanImages,
      variantLabel: verifiedOrderMatch?.variantLabel,
      orderId: verifiedOrderMatch?.order.id,
      orderNumber: verifiedOrderMatch?.order.orderNumber,
      verifiedPurchase,
      status,
      helpfulCount: 0,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `productReviews/${reviewId}`);
  }
}

export async function voteReviewHelpful(reviewId: string, userId: string): Promise<void> {
  if (!isSafeDocumentId(reviewId) || !isSafeDocumentId(userId)) {
    throw new Error('Invalid review or user ID.');
  }
  const voteRef = doc(db, 'productReviews', reviewId, 'helpfulVotes', userId);
  const reviewRef = doc(db, 'productReviews', reviewId);
  try {
    const batch = writeBatch(db);
    batch.set(voteRef, { voterId: userId, createdAt: serverTimestamp() });
    batch.update(reviewRef, { helpfulCount: increment(1) });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `productReviews/${reviewId}/helpfulVotes/${userId}`);
  }
}

export async function deleteProductReview(reviewId: string): Promise<void> {
  if (!isSafeDocumentId(reviewId)) throw new Error('Invalid review ID.');
  try {
    await deleteDoc(doc(db, 'productReviews', reviewId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `productReviews/${reviewId}`);
  }
}

export interface AdminReviewsLoadResult {
  reviews: ProductReview[];
  rulesPending: boolean;
}

export async function adminFetchAllReviews(): Promise<AdminReviewsLoadResult> {
  try {
    const snap = await getDocs(query(collection(db, 'productReviews'), limit(250)));
    const reviews = snap.docs
      .map((d) => mapReviewDoc(d.id, d.data() as Record<string, unknown>))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return { reviews, rulesPending: false };
  } catch (err) {
    if (isPermissionDenied(err)) {
      return { reviews: [], rulesPending: true };
    }
    handleFirestoreError(err, OperationType.LIST, 'productReviews');
  }
}

async function syncSingleProductRatingSummary(productId: string): Promise<RatingSummary> {
  const snap = await getDocs(
    query(
      collection(db, 'productReviews'),
      where('productId', '==', productId),
      where('status', '==', 'published'),
      limit(200)
    )
  );
  const reviews = snap.docs.map((d) => mapReviewDoc(d.id, d.data() as Record<string, unknown>));
  const summary = computeRatingSummary(reviews);
  await updateDoc(doc(db, 'products', productId), {
    ratingAverage: summary.average,
    reviewCount: summary.total,
    ratingBreakdown: summary.breakdown,
    updatedAt: serverTimestamp(),
  });
  return summary;
}

export async function adminModerateReview(
  review: ProductReview,
  patch: {
    status?: ProductReviewStatus;
    adminReply?: string;
  }
): Promise<RatingSummary> {
  if (!isSafeDocumentId(review.id)) throw new Error('Invalid review ID.');
  const nowIso = new Date().toISOString();
  const payload = stripUndefined({
    ...(patch.status ? { status: patch.status } : {}),
    ...(patch.adminReply !== undefined
      ? {
          adminReply: clip(patch.adminReply, 600),
          adminRepliedAt: nowIso,
        }
      : {}),
    updatedAt: serverTimestamp(),
  });
  try {
    await updateDoc(doc(db, 'productReviews', review.id), payload);
    return await syncSingleProductRatingSummary(review.productId);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `productReviews/${review.id}`);
  }
}

export async function adminDeleteReviewAndSync(review: ProductReview): Promise<RatingSummary> {
  await deleteProductReview(review.id);
  return await syncSingleProductRatingSummary(review.productId);
}

export async function adminSyncAllOrderCountsAndRatings(): Promise<{
  productsUpdated: number;
  totalOrdersScanned: number;
  totalPublishedReviews: number;
}> {
  const [productsSnap, ordersSnap, reviewsSnap] = await Promise.all([
    getDocs(query(collection(db, 'products'), limit(500))),
    getDocs(query(collection(db, 'orders'), limit(500))),
    getDocs(query(collection(db, 'productReviews'), limit(500))),
  ]);

  const orders = ordersSnap.docs.map((d) => mapOrderDoc(d.id, d.data() as Record<string, unknown>));
  const orderCounts = computeProductOrderCounts(orders);

  const reviewsByProduct = new Map<string, ProductReview[]>();
  let totalPublishedReviews = 0;
  for (const docSnap of reviewsSnap.docs) {
    const rev = mapReviewDoc(docSnap.id, docSnap.data() as Record<string, unknown>);
    if (rev.status === 'published') totalPublishedReviews += 1;
    const list = reviewsByProduct.get(rev.productId) || [];
    list.push(rev);
    reviewsByProduct.set(rev.productId, list);
  }

  let productsUpdated = 0;
  let batch = writeBatch(db);
  let batchOps = 0;

  for (const pSnap of productsSnap.docs) {
    const productId = pSnap.id;
    const existingData = pSnap.data() as Record<string, unknown>;
    const nextOrderCount = orderCounts.get(productId) || 0;
    const summary = computeRatingSummary(reviewsByProduct.get(productId) || []);

    const changed =
      Number(existingData.orderCount || 0) !== nextOrderCount ||
      Number(existingData.ratingAverage || 0) !== summary.average ||
      Number(existingData.reviewCount || 0) !== summary.total;

    if (!changed) continue;

    batch.update(doc(db, 'products', productId), {
      orderCount: nextOrderCount,
      ratingAverage: summary.average,
      reviewCount: summary.total,
      ratingBreakdown: summary.breakdown,
      updatedAt: serverTimestamp(),
    });
    batchOps += 1;
    productsUpdated += 1;

    if (batchOps >= 400) {
      await batch.commit();
      batch = writeBatch(db);
      batchOps = 0;
    }
  }

  if (batchOps > 0) {
    await batch.commit();
  }

  return {
    productsUpdated,
    totalOrdersScanned: orders.length,
    totalPublishedReviews,
  };
}


