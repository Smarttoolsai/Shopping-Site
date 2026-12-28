import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateCartTotals,
  calculateDeliveryCharge,
  calculateDiscountPercent,
  calculateExpectedProfit,
  filterAndSortProducts,
  formatBDT,
  isValidBangladeshMobile,
  normalizeBangladeshMobile,
  updateCartItemQty,
  upsertCartItem,
  validateCheckoutForm,
} from './commerce';
import { evaluateCoupon } from './coupons';
import {
  deliveryZoneToLabel,
  resolveDeliveryCharge,
  resolveDeliveryZone,
} from './deliveryPricing';
import { formatCurrency, formatDate, formatNumber, formatPercentage } from './format';
import {
  buildProductWhatsAppUrl,
  buildWhatsAppUrl,
  getPublicSocialLinks,
  isOfficialSocialProfileUrl,
  SITE_CONFIG,
} from '../config/siteConfig';
import type { CartItem, PublicProduct } from '../types/commerce';

const defaultSettings = {
  deliveryChargeInsideDhaka: 70,
  deliveryChargeOutsideDhaka: 130,
  freeDeliveryThreshold: 5000,
};

test('formatBDT formats currency with taka symbol and integer rounding', () => {
  assert.equal(formatBDT(1450), '৳1,450');
  assert.equal(formatBDT(0), '৳0');
  assert.equal(formatBDT(99.6), '৳100');
});

test('calculateDiscountPercent returns valid discount percentages only', () => {
  assert.equal(calculateDiscountPercent(800, 1000), 20);
  assert.equal(calculateDiscountPercent(1000, 1000), 0);
  assert.equal(calculateDiscountPercent(1200, 1000), 0);
  assert.equal(calculateDiscountPercent(500, undefined), 0);
});

test('calculateExpectedProfit subtracts supplier cost and expenses', () => {
  assert.equal(calculateExpectedProfit(2500, 1650, 150), 700);
  assert.equal(calculateExpectedProfit(1000, 900, 0), 100);
});

test('calculateDeliveryCharge defaults freeDeliveryEnabled to false and blocks threshold <= 0', () => {
  assert.equal(calculateDeliveryCharge(0, 'inside-dhaka', defaultSettings), 0);
  assert.equal(calculateDeliveryCharge(1200, 'inside-dhaka', defaultSettings), 70);
  assert.equal(calculateDeliveryCharge(1200, 'outside-dhaka', defaultSettings), 130);
  // Omitted freeDeliveryEnabled MUST stay disabled (fail closed)
  assert.equal(calculateDeliveryCharge(5000, 'outside-dhaka', defaultSettings), 130);
  assert.equal(
    calculateDeliveryCharge(5000, 'outside-dhaka', {
      ...defaultSettings,
      freeDeliveryEnabled: false,
    }),
    130
  );
  // Explicit threshold 0 NEVER enables free delivery even if freeDeliveryEnabled is true
  assert.equal(
    calculateDeliveryCharge(5000, 'outside-dhaka', {
      deliveryChargeInsideDhaka: 70,
      deliveryChargeOutsideDhaka: 130,
      freeDeliveryThreshold: 0,
      freeDeliveryEnabled: true,
    }),
    130
  );
  // Explicit opt-in with positive threshold still works for admin override
  assert.equal(
    calculateDeliveryCharge(5000, 'outside-dhaka', {
      ...defaultSettings,
      freeDeliveryEnabled: true,
    }),
    0
  );
});

test('Full COD pricing handles exact 750 + 130 = 880 example, multi-item, coupons, missing and invalid delivery config', () => {
  // Requested exact example: Product 750, Delivery 130 (outside Dhaka), Pay now 0, Pay on delivery 880
  const item750: CartItem = {
    productId: 'p-cod-750',
    quantity: 1,
    name: 'Test Item',
    sellingPrice: 750,
    imageUrl: '/test.jpg',
    imageAlt: 'Test Item',
    slug: 'test-item',
    maxStock: 5,
  };
  const codSettings = {
    deliveryChargeInsideDhaka: 70,
    deliveryChargeOutsideDhaka: 130,
    freeDeliveryThreshold: 0,
    freeDeliveryEnabled: false,
  };
  const single = calculateCartTotals([item750], 'outside-dhaka', codSettings);
  assert.equal(single.subtotal, 750);
  assert.equal(single.deliveryCharge, 130);
  assert.equal(single.total, 880);

  // Multiple products with percentage coupon discount
  const secondItem: CartItem = {
    ...item750,
    productId: 'p-cod-500',
    sellingPrice: 500,
    quantity: 2,
  };
  const multi = calculateCartTotals([item750, secondItem], 'outside-dhaka', codSettings);
  assert.equal(multi.subtotal, 1750);
  assert.equal(multi.itemCount, 3);
  assert.equal(multi.deliveryCharge, 130);
  assert.equal(multi.total, 1880);

  const pctCoupon = evaluateCoupon('SAVE10', multi.subtotal, [
    {
      code: 'SAVE10',
      description: '10% off',
      badgeText: '10% OFF',
      type: 'percent',
      value: 10,
      minSubtotal: 500,
      isActive: true,
    },
  ]);
  assert.equal(pctCoupon.valid, true);
  assert.equal(pctCoupon.coupon?.discountAmount, 175);
  const payableAfterPct = Math.max(0, multi.total - (pctCoupon.coupon?.discountAmount || 0));
  assert.equal(payableAfterPct, 1705);

  // Missing delivery config fails safe to standard rates (70 inside / 130 outside)
  assert.equal(calculateDeliveryCharge(750, 'inside-dhaka', {}), 70);
  assert.equal(calculateDeliveryCharge(750, 'outside-dhaka', {}), 130);

  // Invalid (NaN / negative) delivery config fails safe instead of returning NaN or free delivery
  const invalidCfg = {
    deliveryChargeInsideDhaka: Number.NaN,
    deliveryChargeOutsideDhaka: -50,
    freeDeliveryThreshold: Number.NaN,
    freeDeliveryEnabled: true,
  };
  assert.equal(calculateDeliveryCharge(750, 'inside-dhaka', invalidCfg), 70);
  assert.equal(calculateDeliveryCharge(750, 'outside-dhaka', invalidCfg), 130);
});

test('upsertCartItem prevents duplicates and clamps quantity to stock', () => {
  const sample: CartItem = {
    productId: 'p1',
    variantId: 'v-navy',
    variantLabel: 'Navy',
    quantity: 2,
    name: 'Linen Shirt',
    sellingPrice: 1850,
    imageUrl: '/test.jpg',
    imageAlt: 'Linen Shirt',
    slug: 'linen-shirt',
    maxStock: 3,
  };
  const first = upsertCartItem([], sample);
  assert.equal(first.length, 1);
  assert.equal(first[0].quantity, 2);

  const merged = upsertCartItem(first, { ...sample, quantity: 5 });
  assert.equal(merged.length, 1);
  assert.equal(merged[0].quantity, 3);

  const totals = calculateCartTotals(merged, 'inside-dhaka', defaultSettings);
  assert.equal(totals.subtotal, 5550);
  assert.equal(totals.deliveryCharge, 70);
  assert.equal(totals.total, 5620);
  assert.equal(totals.itemCount, 3);

  const removed = updateCartItemQty(merged, 'p1', 'v-navy', 0);
  assert.equal(removed.length, 0);
});

test('Bangladesh mobile normalization and validation', () => {
  assert.equal(normalizeBangladeshMobile('+8801712345678'), '01712345678');
  assert.equal(normalizeBangladeshMobile('8801812-345678'), '01812345678');
  assert.equal(isValidBangladeshMobile('01712345678'), true);
  assert.equal(isValidBangladeshMobile('01212345678'), false);
  assert.equal(isValidBangladeshMobile('12345'), false);
});

test('validateCheckoutForm catches missing and invalid fields', () => {
  const emptyErrors = validateCheckoutForm({
    fullName: '',
    mobile: '123',
    email: 'bad-email',
    division: '',
    district: '',
    upazila: '',
    fullAddress: 'short',
  });
  assert.ok(emptyErrors.fullName);
  assert.ok(emptyErrors.mobile);
  assert.ok(emptyErrors.email);
  assert.ok(emptyErrors.division);
  assert.ok(emptyErrors.district);
  assert.ok(emptyErrors.upazila);
  assert.ok(emptyErrors.fullAddress);

  const okErrors = validateCheckoutForm({
    fullName: 'Farhana Rahman',
    mobile: '01712345678',
    email: '',
    division: 'Dhaka',
    district: 'Dhaka',
    upazila: 'Dhanmondi',
    fullAddress: 'House 12, Road 5, Dhanmondi R/A',
  });
  assert.equal(Object.keys(okErrors).length, 0);
});

test('evaluateCoupon validates percentage, fixed, min subtotal, and invalid codes', () => {
  const ten = evaluateCoupon('bazar10', 3850);
  assert.equal(ten.valid, true);
  assert.equal(ten.coupon?.code, 'BAZAR10');
  assert.equal(ten.coupon?.discountAmount, 385);

  const capped = evaluateCoupon('BAZAR10', 25000);
  assert.equal(capped.valid, true);
  assert.equal(capped.coupon?.discountAmount, 1000);

  const tooLow = evaluateCoupon('SAVE200', 1200);
  assert.equal(tooLow.valid, false);
  assert.ok(tooLow.error);

  const fixedOk = evaluateCoupon('SAVE200', 2400);
  assert.equal(fixedOk.valid, true);
  assert.equal(fixedOk.coupon?.discountAmount, 200);

  const welcomeOk = evaluateCoupon('WELCOME100', 800);
  assert.equal(welcomeOk.valid, true);
  assert.equal(welcomeOk.coupon?.discountAmount, 100);

  const bad = evaluateCoupon('FAKE99', 5000);
  assert.equal(bad.valid, false);
});

test('WhatsApp URL helpers target +8801766784315 with encoded message', () => {
  const general = buildWhatsAppUrl();
  assert.ok(general.startsWith('https://wa.me/8801766784315?text='));
  assert.ok(decodeURIComponent(general).includes('Assalamualaikum'));

  const productUrl = buildProductWhatsAppUrl({
    name: 'Meridian Watch',
    sku: 'BM-WATCH-001',
    sellingPrice: 3850,
    slug: 'meridian-watch',
  });
  assert.ok(productUrl.startsWith('https://wa.me/8801766784315?text='));
  const decoded = decodeURIComponent(productUrl);
  assert.ok(decoded.includes('Meridian Watch'));
  assert.ok(decoded.includes('BM-WATCH-001'));
  assert.ok(decoded.includes('3,850'));
});

test('filterAndSortProducts supports bestseller sorting and SITE_CONFIG exposes all 5 social platforms', () => {
  const baseProd = (id: string, tags: PublicProduct['tags'], createdAt: string): PublicProduct => ({
    id,
    sku: id,
    slug: id,
    name: id,
    categorySlug: 'electronics',
    categoryName: 'Electronics',
    subcategory: 'Audio',
    brand: 'Test',
    description: 'Test',
    features: [],
    specs: [],
    sellingPrice: 1000,
    stock: 5,
    images: [],
    variants: [],
    tags,
    deliveryEstimateDhaka: '1-2 days',
    deliveryEstimateOutside: '3-5 days',
    returnWindowDays: 7,
    isSampleData: true,
    createdAt,
    updatedAt: createdAt,
  });
  const sorted = filterAndSortProducts(
    [
      baseProd('regular', ['new'], '2026-02-01'),
      baseProd('top-seller', ['bestseller'], '2026-01-01'),
    ],
    { sort: 'bestseller' }
  );
  assert.equal(sorted[0].id, 'top-seller');

  const ids = SITE_CONFIG.socialLinks.map((s) => s.id);
  assert.deepEqual(ids, ['facebook', 'instagram', 'youtube', 'tiktok', 'whatsapp']);
});

test('resolveDeliveryZone preserves selected Outside Dhaka zone when address fields are blank and updates on explicit selection', () => {
  // Cart/Header Outside Dhaka selection must NOT reset to Inside Dhaka when checkout starts blank
  assert.equal(
    resolveDeliveryZone({ selectedZone: 'Outside Dhaka', division: '', district: '' }),
    'outside-dhaka'
  );
  assert.equal(
    resolveDeliveryZone({ selectedZone: 'outside-dhaka', division: '', district: '' }),
    'outside-dhaka'
  );
  assert.equal(
    resolveDeliveryZone({ selectedZone: 'Dhaka City', division: '', district: '' }),
    'inside-dhaka'
  );
  // Explicit division + district overrides prior selection accurately
  assert.equal(
    resolveDeliveryZone({ selectedZone: 'Outside Dhaka', division: 'Dhaka', district: 'Dhaka' }),
    'inside-dhaka'
  );
  assert.equal(
    resolveDeliveryZone({ selectedZone: 'Dhaka City', division: 'Dhaka', district: 'Gazipur' }),
    'outside-dhaka'
  );
  assert.equal(
    resolveDeliveryZone({ selectedZone: 'Dhaka City', division: 'Chattogram', district: 'Chattogram' }),
    'outside-dhaka'
  );
  assert.equal(deliveryZoneToLabel('inside-dhaka'), 'Dhaka City');
  assert.equal(deliveryZoneToLabel('outside-dhaka'), 'Outside Dhaka');
});

test('resolveDeliveryCharge verifies both exact Full COD scenarios (750+70=820 and 750+130=880)', () => {
  const cfg = {
    deliveryChargeInsideDhaka: 70,
    deliveryChargeOutsideDhaka: 130,
    freeDeliveryEnabled: false,
    freeDeliveryThreshold: 0,
  };
  const insideFee = resolveDeliveryCharge({
    zone: 'inside-dhaka',
    subtotal: 750,
    freeDeliveryEnabled: false,
    deliveryConfig: cfg,
  });
  assert.equal(insideFee, 70);
  assert.equal(750 + insideFee, 820); // Pay now: 0, Pay on delivery: 820

  const outsideFee = resolveDeliveryCharge({
    zone: 'outside-dhaka',
    subtotal: 750,
    freeDeliveryEnabled: false,
    deliveryConfig: cfg,
  });
  assert.equal(outsideFee, 130);
  assert.equal(750 + outsideFee, 880); // Pay now: 0, Pay on delivery: 880

  // Threshold 0 never grants free delivery even if flag is true
  assert.equal(
    resolveDeliveryCharge({
      zone: 'outside-dhaka',
      subtotal: 750,
      freeDeliveryEnabled: true,
      deliveryConfig: { ...cfg, freeDeliveryThreshold: 0 },
    }),
    130
  );
});

test('isOfficialSocialProfileUrl and getPublicSocialLinks omit generic placeholder root URLs', () => {
  assert.equal(isOfficialSocialProfileUrl('https://instagram.com/'), false);
  assert.equal(isOfficialSocialProfileUrl('https://youtube.com/'), false);
  assert.equal(isOfficialSocialProfileUrl('https://tiktok.com/'), false);
  assert.equal(isOfficialSocialProfileUrl('https://www.facebook.com/'), false);
  assert.equal(isOfficialSocialProfileUrl('http://instagram.com/bazarmartbd'), false);
  assert.equal(isOfficialSocialProfileUrl('javascript:alert(1)'), false);
  assert.equal(isOfficialSocialProfileUrl('https://www.facebook.com/share/1DpzsEKLCk/'), true);
  assert.equal(isOfficialSocialProfileUrl('https://www.instagram.com/bazarmart_bd/'), true);
  assert.equal(isOfficialSocialProfileUrl('https://youtube.com/@bazarmartbd?si=oTtyL_CkmehJ41tx'), true);
  assert.equal(isOfficialSocialProfileUrl('https://www.tiktok.com/@bazarmartbd'), true);

  const defaultPublic = getPublicSocialLinks();
  assert.deepEqual(
    defaultPublic.map((s) => s.id),
    ['facebook', 'instagram', 'youtube', 'tiktok', 'whatsapp']
  );

  const withOverride = getPublicSocialLinks({
    instagram: 'https://www.instagram.com/bazarmart_bd/',
  });
  assert.deepEqual(
    withOverride.map((s) => s.id),
    ['facebook', 'instagram', 'youtube', 'tiktok', 'whatsapp']
  );
  assert.equal(
    withOverride.find((s) => s.id === 'instagram')?.href,
    'https://www.instagram.com/bazarmart_bd/'
  );
});

test('format utilities localize numbers, currency, percentage, and dates for bn and en', () => {
  assert.equal(formatNumber(1234, 'en'), '1,234');
  assert.ok(formatNumber(1234, 'bn').length > 0);
  assert.equal(formatCurrency(880, 'en'), '৳880');
  assert.ok(formatCurrency(880, 'bn').startsWith('৳'));
  assert.equal(formatPercentage(15, 'en'), '15% OFF');
  assert.ok(formatPercentage(15, 'bn').includes('ছাড়'));
  assert.ok(formatDate('2026-12-27T00:00:00Z', 'en').includes('2026'));
  assert.ok(formatDate('2026-12-27T00:00:00Z', 'bn').length > 0);
  assert.equal(formatDate('invalid-date', 'bn'), '');
});

