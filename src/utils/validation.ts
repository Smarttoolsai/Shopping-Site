export const IMAGE_URL_MAX_LEN = 500;

export function isValidImageUrl(raw: string | null | undefined): boolean {
  const value = (raw || '').trim();
  if (!value) return true;
  if (value.length > IMAGE_URL_MAX_LEN) return false;
  if (/^(data:|blob:|javascript:|vbscript:|file:|http:\/\/|\/\/)/i.test(value)) {
    return false;
  }
  if (value.startsWith('/src/assets/') || value.startsWith('/assets/')) {
    return !value.includes('..') && !/\s/.test(value);
  }
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' && parsed.hostname.length > 0;
  } catch {
    return false;
  }
}

export function sanitizeImageUrl(raw: string | null | undefined): string {
  const value = (raw || '').trim();
  if (!value) return '';
  if (!isValidImageUrl(value)) {
    throw new Error(
      'Invalid image URL. Use an https:// URL or a bundled /assets/ or /src/assets/ image path. Base64/data URLs are not allowed.'
    );
  }
  return value;
}

export function isSafeDocumentId(id: string): boolean {
  return typeof id === 'string' && id.length >= 1 && id.length <= 128 && /^[a-zA-Z0-9_-]+$/.test(id);
}

export function slugifyText(input: string, fallbackPrefix = 'item'): string {
  const slug = (input || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 120);
  return slug || `${fallbackPrefix}-${Date.now()}`;
}

export function formatOrderStatusLabel(status: string, lang: 'en' | 'bn' = 'en'): string {
  if (lang === 'bn') {
    switch (status) {
      case 'pending_manual_review':
        return 'ম্যানুয়াল যাচাইয়ের অপেক্ষায়';
      case 'Pending':
        return 'অপেক্ষমাণ';
      case 'Confirmed':
        return 'নিশ্চিত';
      case 'Processing':
        return 'প্রস্তুত হচ্ছে';
      case 'Shipped':
        return 'পাঠানো হয়েছে';
      case 'Delivered':
        return 'ডেলিভারি সম্পন্ন';
      case 'Cancelled':
        return 'বাতিল';
      case 'Returned':
        return 'ফেরত এসেছে';
      default:
        return status;
    }
  }
  switch (status) {
    case 'pending_manual_review':
      return 'Pending Manual Review';
    case 'Pending':
      return 'Pending';
    case 'Confirmed':
      return 'Confirmed';
    case 'Processing':
      return 'Processing';
    case 'Shipped':
      return 'Shipped';
    case 'Delivered':
      return 'Delivered';
    case 'Cancelled':
      return 'Cancelled';
    case 'Returned':
      return 'Returned';
    default:
      return status;
  }
}

export function generateOrderNumber(now: Date = new Date(), randomSuffix?: string): string {
  const year = now.getFullYear();
  const suffix =
    randomSuffix ||
    `${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}-${Math.random()
      .toString(36)
      .slice(2, 6)
      .toUpperCase()}`;
  return `BM-${year}-${suffix}`;
}

export function escapeCsvCell(value: unknown): string {
  const str = String(value ?? '');
  // Guard against spreadsheet formula injection
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  // Defer revocation so mobile browsers/Safari finish initiating the download
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export interface MigrationBundleCounts {
  products: number;
  productCosts: number;
  categories: number;
  coupons: number;
  couponLookups: number;
  blogPosts: number;
  settings: number;
  orders: number;
  contactSubmissions: number;
}

export interface MigrationBundleValidation {
  valid: boolean;
  errors: string[];
  counts: MigrationBundleCounts;
  hasBase64Image: boolean;
  archivedEbookIds: string[];
}

export function validateMigrationBundle(bundle: unknown): MigrationBundleValidation {
  const errors: string[] = [];
  const emptyCounts: MigrationBundleCounts = {
    products: 0,
    productCosts: 0,
    categories: 0,
    coupons: 0,
    couponLookups: 0,
    blogPosts: 0,
    settings: 0,
    orders: 0,
    contactSubmissions: 0,
  };

  if (!bundle || typeof bundle !== 'object') {
    return { valid: false, errors: ['Migration bundle must be a JSON object.'], counts: emptyCounts, hasBase64Image: false, archivedEbookIds: [] };
  }

  const b = bundle as Record<string, unknown>;
  const collections = (b.collections && typeof b.collections === 'object' ? b.collections : {}) as Record<string, unknown>;

  const products = Array.isArray(collections.products) ? collections.products : [];
  const productCosts = Array.isArray(collections.productCosts) ? collections.productCosts : [];
  const categories = Array.isArray(collections.categories) ? collections.categories : [];
  const coupons = Array.isArray(collections.coupons) ? collections.coupons : [];
  const couponLookups = Array.isArray(collections.couponLookups) ? collections.couponLookups : [];
  const blogPosts = Array.isArray(collections.blogPosts) ? collections.blogPosts : [];
  const settings = Array.isArray(collections.settings) ? collections.settings : [];
  const orders = Array.isArray(collections.orders) ? collections.orders : [];
  const contactSubmissions = Array.isArray(collections.contactSubmissions) ? collections.contactSubmissions : [];

  let hasBase64Image = false;
  const archivedEbookIds: string[] = [];

  const checkDuplicateIds = (arr: unknown[], label: string) => {
    const seen = new Set<string>();
    for (const item of arr) {
      if (!item || typeof item !== 'object') {
        errors.push(`${label}: encountered non-object record.`);
        continue;
      }
      const id = String((item as Record<string, unknown>).id || '');
      if (!isSafeDocumentId(id)) {
        errors.push(`${label}: invalid document id "${id}".`);
        continue;
      }
      if (seen.has(id)) {
        errors.push(`${label}: duplicate document id "${id}".`);
      }
      seen.add(id);
    }
  };

  checkDuplicateIds(products, 'products');
  checkDuplicateIds(productCosts, 'productCosts');
  checkDuplicateIds(categories, 'categories');
  checkDuplicateIds(coupons, 'coupons');
  checkDuplicateIds(couponLookups, 'couponLookups');
  checkDuplicateIds(blogPosts, 'blogPosts');
  checkDuplicateIds(settings, 'settings');
  checkDuplicateIds(orders, 'orders');
  checkDuplicateIds(contactSubmissions, 'contactSubmissions');

  for (const prod of products) {
    if (!prod || typeof prod !== 'object') continue;
    const p = prod as Record<string, unknown>;
    if ('supplierCost' in p || 'applicableExpenses' in p || 'supplierSku' in p || 'supplierSource' in p) {
      errors.push(`products/${String(p.id)}: private supplier fields must be isolated in productCosts.`);
    }
    if (p.categorySlug === 'ebooks' || String(p.id).includes('ebook')) {
      archivedEbookIds.push(String(p.id));
    }
    const imgs = Array.isArray(p.images) ? p.images : [];
    for (const img of imgs) {
      if (img && typeof img === 'object') {
        const u = String((img as Record<string, unknown>).url || '');
        if (/^data:/i.test(u)) hasBase64Image = true;
        if (!isValidImageUrl(u)) {
          errors.push(`products/${String(p.id)}: invalid image URL "${u.slice(0, 60)}".`);
        }
      }
    }
  }

  for (const s of settings) {
    if (!s || typeof s !== 'object') continue;
    const rec = s as Record<string, unknown>;
    if (rec.id === 'store' && 'deliveryRatesNote' in rec) {
      errors.push('settings/store: private deliveryRatesNote must be isolated in settings/private.');
    }
  }

  for (const post of blogPosts) {
    if (!post || typeof post !== 'object') continue;
    const bp = post as Record<string, unknown>;
    const cover = String(bp.coverImageUrl || '');
    if (/^data:/i.test(cover)) hasBase64Image = true;
    if (!isValidImageUrl(cover)) {
      errors.push(`blogPosts/${String(bp.id)}: invalid coverImageUrl "${cover.slice(0, 60)}".`);
    }
  }

  if (hasBase64Image) {
    errors.push('Base64 image data found in migration bundle. Replace with HTTPS URLs or bundled static assets.');
  }

  return {
    valid: errors.length === 0,
    errors,
    counts: {
      products: products.length,
      productCosts: productCosts.length,
      categories: categories.length,
      coupons: coupons.length,
      couponLookups: couponLookups.length,
      blogPosts: blogPosts.length,
      settings: settings.length,
      orders: orders.length,
      contactSubmissions: contactSubmissions.length,
    },
    hasBase64Image,
    archivedEbookIds,
  };
}

export function buildOrderRequestPayload(params: {
  orderId: string;
  orderNumber: string;
  ownerId: string;
  customerName: string;
  mobile: string;
  email?: string;
  address: {
    division: string;
    district: string;
    upazila: string;
    fullAddress: string;
    instructions?: string;
  };
  items: Array<{
    productId: string;
    sku: string;
    name: string;
    variantLabel?: string;
    quantity: number;
    unitPrice: number;
    lineTotal: number;
    imageUrl: string;
  }>;
  estimatedSubtotal: number;
  estimatedDeliveryCharge: number;
  estimatedDiscountAmount?: number;
  deliveryZone: 'inside-dhaka' | 'outside-dhaka';
  couponCode?: string;
  idempotencyKey?: string;
}): Record<string, unknown> {
  const safeItems = params.items.slice(0, 30).map((it) => {
    const qty = Math.max(1, Math.min(99, Math.round(Number(it.quantity) || 1)));
    const unitPrice = Math.max(0, Math.round(Number(it.unitPrice) || 0));
    const entry: Record<string, unknown> = {
      productId: it.productId.trim().slice(0, 128),
      sku: (it.sku || '').trim().slice(0, 64),
      name: it.name.trim().slice(0, 180),
      quantity: qty,
      unitPrice,
      lineTotal: unitPrice * qty,
      imageUrl: isValidImageUrl(it.imageUrl) ? it.imageUrl.trim().slice(0, 500) : '',
    };
    if (it.variantLabel?.trim()) {
      entry.variantLabel = it.variantLabel.trim().slice(0, 80);
    }
    return entry;
  });

  const estSub = Math.max(0, Math.round(Number(params.estimatedSubtotal) || 0));
  const estDel = Math.max(0, Math.round(Number(params.estimatedDeliveryCharge) || 0));
  const estDisc = Math.max(0, Math.min(estSub, Math.round(Number(params.estimatedDiscountAmount) || 0)));
  const estTotal = Math.max(0, estSub + estDel - estDisc);

  const addressObj: Record<string, string> = {
    division: params.address.division.trim().slice(0, 60),
    district: params.address.district.trim().slice(0, 60),
    upazila: params.address.upazila.trim().slice(0, 80),
    fullAddress: params.address.fullAddress.trim().slice(0, 300),
  };
  if (params.address.instructions?.trim()) {
    addressObj.instructions = params.address.instructions.trim().slice(0, 240);
  }

  const docData: Record<string, unknown> = {
    id: params.orderId,
    orderNumber: params.orderNumber.trim().slice(0, 40),
    ownerId: params.ownerId,
    customerId: params.ownerId,
    customerName: params.customerName.trim().slice(0, 120),
    mobile: params.mobile.trim().slice(0, 24),
    address: addressObj,
    items: safeItems,
    subtotal: estSub,
    discountAmount: estDisc,
    deliveryCharge: estDel,
    deliveryZone: params.deliveryZone,
    total: estTotal,
    estimatedSubtotal: estSub,
    estimatedDiscountAmount: estDisc,
    estimatedDeliveryCharge: estDel,
    estimatedTotal: estTotal,
    pricingVerified: false,
    paymentMethod: 'COD',
    paymentStatus: 'unpaid_cod_pending',
    status: 'pending_manual_review',
    supplierSyncStatus: 'manual_required',
    stockDeductedManually: false,
    statusHistory: [
      {
        status: 'pending_manual_review',
        timestamp: new Date().toISOString(),
        note: 'Order request submitted by customer. Awaiting manual verification of prices, stock, and delivery charge.',
        source: 'system',
      },
    ],
  };

  if (params.email?.trim()) {
    docData.email = params.email.trim().slice(0, 180);
  }
  if (params.couponCode?.trim()) {
    docData.couponCode = params.couponCode.trim().toUpperCase().slice(0, 32);
  }
  if (params.idempotencyKey?.trim()) {
    docData.idempotencyKey = params.idempotencyKey.trim().slice(0, 128);
  }

  return docData;
}

export const PASSWORD_MIN_LENGTH = 8;

export interface PasswordPolicyResult {
  minLength: boolean;
  hasLetter: boolean;
  hasNumber: boolean;
  valid: boolean;
}

export function evaluatePasswordPolicy(password: string): PasswordPolicyResult {
  const value = typeof password === 'string' ? password : '';
  const minLength = value.length >= PASSWORD_MIN_LENGTH;
  const hasLetter = /[A-Za-z]/.test(value);
  const hasNumber = /[0-9]/.test(value);
  return {
    minLength,
    hasLetter,
    hasNumber,
    valid: minLength && hasLetter && hasNumber,
  };
}

