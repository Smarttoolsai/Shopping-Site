import type { CartItem, PublicProduct, StoreSettings } from '../types/commerce';
import { smartSearchProducts } from './smartSearch';

export function formatBDT(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return `৳${safe.toLocaleString('en-BD')}`;
}

export function calculateDiscountPercent(
  sellingPrice: number,
  originalPrice?: number
): number {
  if (!originalPrice || originalPrice <= sellingPrice || sellingPrice <= 0) {
    return 0;
  }
  return Math.round(((originalPrice - sellingPrice) / originalPrice) * 100);
}

export function calculateExpectedProfit(
  sellingPrice: number,
  supplierCost: number,
  applicableExpenses = 0
): number {
  return Math.round(sellingPrice - supplierCost - applicableExpenses);
}

function sanitizeDeliveryRateBdt(value: unknown, fallback: number): number {
  const num = typeof value === 'number' ? value : typeof value === 'string' && value.trim() !== '' ? Number(value) : NaN;
  if (!Number.isFinite(num) || num < 0) return fallback;
  return Math.round(num);
}

export function calculateDeliveryCharge(
  subtotal: number,
  zone: 'inside-dhaka' | 'outside-dhaka',
  settings: Partial<
    Pick<
      StoreSettings,
      'deliveryChargeInsideDhaka' | 'deliveryChargeOutsideDhaka' | 'freeDeliveryThreshold' | 'freeDeliveryEnabled'
    >
  > = {}
): number {
  if (!Number.isFinite(subtotal) || subtotal <= 0) return 0;
  const threshold = sanitizeDeliveryRateBdt(settings.freeDeliveryThreshold, 0);
  if (settings.freeDeliveryEnabled === true && threshold > 0 && subtotal >= threshold) {
    return 0;
  }
  return zone === 'inside-dhaka'
    ? sanitizeDeliveryRateBdt(settings.deliveryChargeInsideDhaka, 70)
    : sanitizeDeliveryRateBdt(settings.deliveryChargeOutsideDhaka, 130);
}

export function calculateCartTotals(
  items: CartItem[],
  zone: 'inside-dhaka' | 'outside-dhaka',
  settings: Partial<
    Pick<
      StoreSettings,
      'deliveryChargeInsideDhaka' | 'deliveryChargeOutsideDhaka' | 'freeDeliveryThreshold' | 'freeDeliveryEnabled'
    >
  > = {}
): { subtotal: number; deliveryCharge: number; total: number; itemCount: number } {
  const subtotal = items.reduce((sum, item) => {
    const price = Number.isFinite(item.sellingPrice) && item.sellingPrice > 0 ? item.sellingPrice : 0;
    const qty = Number.isFinite(item.quantity) && item.quantity > 0 ? Math.floor(item.quantity) : 0;
    return sum + price * qty;
  }, 0);
  const itemCount = items.reduce((sum, item) => {
    const qty = Number.isFinite(item.quantity) && item.quantity > 0 ? Math.floor(item.quantity) : 0;
    return sum + qty;
  }, 0);
  const deliveryCharge = calculateDeliveryCharge(subtotal, zone, settings);
  return {
    subtotal,
    deliveryCharge,
    total: subtotal + deliveryCharge,
    itemCount,
  };
}

export function upsertCartItem(items: CartItem[], next: CartItem): CartItem[] {
  const safeMax = Math.max(0, next.maxStock);
  if (safeMax === 0) return items;

  const keyIndex = items.findIndex(
    (it) => it.productId === next.productId && (it.variantId || '') === (next.variantId || '')
  );

  if (keyIndex === -1) {
    const qty = Math.min(Math.max(1, next.quantity), safeMax);
    return [...items, { ...next, quantity: qty, maxStock: safeMax }];
  }

  return items.map((it, idx) => {
    if (idx !== keyIndex) return it;
    const mergedQty = Math.min(it.quantity + Math.max(1, next.quantity), safeMax);
    return {
      ...it,
      sellingPrice: next.sellingPrice,
      originalPrice: next.originalPrice,
      maxStock: safeMax,
      quantity: mergedQty,
    };
  });
}

export function updateCartItemQty(
  items: CartItem[],
  productId: string,
  variantId: string | undefined,
  quantity: number
): CartItem[] {
  if (quantity <= 0) {
    return items.filter(
      (it) => !(it.productId === productId && (it.variantId || '') === (variantId || ''))
    );
  }
  return items.map((it) => {
    if (it.productId === productId && (it.variantId || '') === (variantId || '')) {
      return { ...it, quantity: Math.min(quantity, Math.max(1, it.maxStock)) };
    }
    return it;
  });
}

export function normalizeBangladeshMobile(input: string): string {
  const digits = input.replace(/[^\d+]/g, '');
  if (digits.startsWith('+8801')) return '0' + digits.slice(4);
  if (digits.startsWith('8801')) return '0' + digits.slice(3);
  return digits;
}

export function isValidBangladeshMobile(input: string): boolean {
  const normalized = normalizeBangladeshMobile(input);
  return /^01[3-9]\d{8}$/.test(normalized);
}

export function isValidEmail(input: string): boolean {
  if (!input.trim()) return true; // optional where specified
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.trim());
}

export interface CheckoutFormInput {
  fullName: string;
  mobile: string;
  email: string;
  division: string;
  district: string;
  upazila: string;
  fullAddress: string;
}

export function validateCheckoutForm(
  input: CheckoutFormInput,
  lang: 'en' | 'bn' = 'en'
): Partial<Record<keyof CheckoutFormInput, string>> {
  const isBn = lang === 'bn';
  const errors: Partial<Record<keyof CheckoutFormInput, string>> = {};
  if (input.fullName.trim().length < 2) {
    errors.fullName = isBn
      ? 'আপনার পূর্ণ নাম লিখুন (কমপক্ষে ২টি অক্ষর)।'
      : 'Please enter your full name (at least 2 characters).';
  }
  if (!isValidBangladeshMobile(input.mobile)) {
    errors.mobile = isBn
      ? 'সঠিক বাংলাদেশি মোবাইল নম্বর দিন (যেমন 017XXXXXXXX)।'
      : 'Enter a valid Bangladesh mobile number (e.g. 017XXXXXXXX).';
  }
  if (input.email.trim() && !isValidEmail(input.email)) {
    errors.email = isBn
      ? 'সঠিক ইমেইল দিন অথবা ঘরটি ফাঁকা রাখুন।'
      : 'Enter a valid email address or leave this blank.';
  }
  if (!input.division.trim()) {
    errors.division = isBn ? 'বিভাগ নির্বাচন করুন।' : 'Select a division.';
  }
  if (!input.district.trim()) {
    errors.district = isBn ? 'জেলা নির্বাচন করুন।' : 'Select a district.';
  }
  if (input.upazila.trim().length < 2) {
    errors.upazila = isBn ? 'আপনার উপজেলা বা থানা লিখুন।' : 'Enter your upazila or thana.';
  }
  if (input.fullAddress.trim().length < 8) {
    errors.fullAddress = isBn
      ? 'সম্পূর্ণ ডেলিভারি ঠিকানা লিখুন (বাসা, রোড, এলাকা)।'
      : 'Enter your full delivery address (house, road, area).';
  }
  return errors;
}

export type ProductSortOption =
  | 'featured'
  | 'bestseller'
  | 'price-asc'
  | 'price-desc'
  | 'discount'
  | 'newest';

export function filterAndSortProducts(
  products: PublicProduct[],
  opts: {
    query?: string;
    categorySlug?: string;
    tag?: string;
    minPrice?: number;
    maxPrice?: number;
    inStockOnly?: boolean;
    sort?: ProductSortOption;
  }
): PublicProduct[] {
  const q = (opts.query || '').trim();
  const cat = (opts.categorySlug || '').trim().toLowerCase();

  let result = products.filter((p) => {
    if (cat && cat !== 'all') {
      const matchesCat =
        p.categorySlug.toLowerCase() === cat ||
        p.subcategory.toLowerCase().includes(cat.replace(/-/g, ' '));
      if (cat === 'fashion') {
        if (
          ![
            'fashion-clothing',
            'mens-fashion',
            'womens-fashion',
            'couple-combo-fashion',
            'unisex-fashion',
            'family-combo-sets',
            'kids-collection',
          ].includes(p.categorySlug)
        ) {
          return false;
        }
      } else if (cat === 'electronics-group') {
        if (!['electronics', 'mobile-accessories'].includes(p.categorySlug)) {
          return false;
        }
      } else if (cat === 'home-group') {
        if (!['home-living', 'kitchen-dining'].includes(p.categorySlug)) {
          return false;
        }
      } else if (!matchesCat) {
        return false;
      }
    }

    if (opts.tag && !p.tags.includes(opts.tag as PublicProduct['tags'][number])) {
      return false;
    }

    if (opts.inStockOnly && p.stock <= 0) {
      return false;
    }

    if (typeof opts.minPrice === 'number' && opts.minPrice >= 0 && p.sellingPrice < opts.minPrice) {
      return false;
    }
    if (typeof opts.maxPrice === 'number' && opts.maxPrice > 0 && p.sellingPrice > opts.maxPrice) {
      return false;
    }

    return true;
  });

  const scoreMap = new Map<string, number>();
  if (q) {
    const searchRes = smartSearchProducts(result, q);
    result = searchRes.products;
    for (const m of searchRes.matches) {
      scoreMap.set(m.product.id, m.score);
    }
  }

  const sort = opts.sort || 'featured';
  result = [...result].sort((a, b) => {
    switch (sort) {
      case 'bestseller': {
        const aBest = a.tags.includes('bestseller') ? 1 : 0;
        const bBest = b.tags.includes('bestseller') ? 1 : 0;
        if (aBest !== bBest) return bBest - aBest;
        return b.createdAt.localeCompare(a.createdAt);
      }
      case 'price-asc':
        return a.sellingPrice - b.sellingPrice;
      case 'price-desc':
        return b.sellingPrice - a.sellingPrice;
      case 'discount':
        return (
          calculateDiscountPercent(b.sellingPrice, b.originalPrice) -
          calculateDiscountPercent(a.sellingPrice, a.originalPrice)
        );
      case 'newest':
        return b.createdAt.localeCompare(a.createdAt);
      default: {
        if (q) {
          const scoreDiff = (scoreMap.get(b.id) || 0) - (scoreMap.get(a.id) || 0);
          if (scoreDiff !== 0) return scoreDiff;
        }
        const aFeat = a.tags.includes('featured') ? 1 : 0;
        const bFeat = b.tags.includes('featured') ? 1 : 0;
        return bFeat - aFeat;
      }
    }
  });

  return result;
}
