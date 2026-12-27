export interface CouponDefinition {
  code: string;
  type: 'percent' | 'fixed';
  value: number;
  maxDiscount?: number;
  minSubtotal: number;
  description: string;
  badgeText: string;
  isActive?: boolean;
  expiresAt?: string;
}

export interface AppliedCoupon {
  code: string;
  discountAmount: number;
  description: string;
  badgeText: string;
}

export interface CouponEvaluationResult {
  valid: boolean;
  coupon?: AppliedCoupon;
  error?: string;
}

export const COUPON_DEFINITIONS: CouponDefinition[] = [
  {
    code: 'BAZAR10',
    type: 'percent',
    value: 10,
    maxDiscount: 1000,
    minSubtotal: 0,
    description: '10% off your order (up to ৳1,000)',
    badgeText: '10% OFF',
  },
  {
    code: 'WELCOME100',
    type: 'fixed',
    value: 100,
    minSubtotal: 800,
    description: '৳100 off orders of ৳800 or more',
    badgeText: '৳100 OFF',
  },
  {
    code: 'SAVE200',
    type: 'fixed',
    value: 200,
    minSubtotal: 2000,
    description: '৳200 off orders of ৳2,000 or more',
    badgeText: '৳200 OFF',
  },
];

export function evaluateCoupon(
  rawCode: string,
  subtotal: number,
  customDefinitions?: Array<CouponDefinition & { isActive?: boolean }>,
  lang: 'en' | 'bn' = 'en'
): CouponEvaluationResult {
  const isBn = lang === 'bn';
  const code = (rawCode || '').trim().toUpperCase();
  if (!code) {
    return {
      valid: false,
      error: isBn ? 'অনুগ্রহ করে কুপন কোড লিখুন।' : 'Please enter a coupon code.',
    };
  }

  const list = customDefinitions ?? COUPON_DEFINITIONS;
  const safeSubtotal = Number.isFinite(subtotal) ? Math.max(0, Math.round(subtotal)) : 0;
  const def = list.find((c) => c.code.toUpperCase() === code && c.isActive !== false);
  if (!def) {
    return {
      valid: false,
      error: isBn
        ? `অবৈধ বা নিষ্ক্রিয় কুপন কোড "${code}"।`
        : `Invalid or inactive coupon code "${code}".`,
    };
  }

  if (def.expiresAt) {
    const expMs = Date.parse(def.expiresAt);
    if (Number.isFinite(expMs) && Date.now() > expMs) {
      return {
        valid: false,
        error: isBn
          ? `কুপন কোড "${def.code}"-এর মেয়াদ শেষ হয়ে গেছে।`
          : `Coupon code "${def.code}" has expired.`,
      };
    }
  }

  if (safeSubtotal < def.minSubtotal) {
    return {
      valid: false,
      error: isBn
        ? `${def.code} ব্যবহার করতে কমপক্ষে ৳${def.minSubtotal.toLocaleString('en-BD')} টাকার অর্ডার প্রয়োজন।`
        : `Code ${def.code} requires a minimum order of ৳${def.minSubtotal.toLocaleString('en-BD')}.`,
    };
  }

  let discount = 0;
  if (def.type === 'percent') {
    discount = Math.round((safeSubtotal * def.value) / 100);
    if (typeof def.maxDiscount === 'number') {
      discount = Math.min(discount, def.maxDiscount);
    }
  } else {
    discount = Math.round(def.value);
  }

  discount = Math.min(discount, safeSubtotal);

  return {
    valid: true,
    coupon: {
      code: def.code,
      discountAmount: discount,
      description: def.description,
      badgeText: def.badgeText,
    },
  };
}
