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
import { buildProductWhatsAppUrl, buildWhatsAppUrl, SITE_CONFIG } from '../config/siteConfig';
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

test('calculateDeliveryCharge respects zone, free delivery threshold, and freeDeliveryEnabled toggle', () => {
  assert.equal(calculateDeliveryCharge(0, 'inside-dhaka', defaultSettings), 0);
  assert.equal(calculateDeliveryCharge(1200, 'inside-dhaka', defaultSettings), 70);
  assert.equal(calculateDeliveryCharge(1200, 'outside-dhaka', defaultSettings), 130);
  assert.equal(calculateDeliveryCharge(5000, 'outside-dhaka', defaultSettings), 0);
  assert.equal(
    calculateDeliveryCharge(5000, 'outside-dhaka', {
      ...defaultSettings,
      freeDeliveryEnabled: false,
    }),
    130
  );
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
  assert.equal(totals.deliveryCharge, 0);
  assert.equal(totals.total, 5550);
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

test('WhatsApp URL helpers target +8801822044467 with encoded message', () => {
  const general = buildWhatsAppUrl();
  assert.ok(general.startsWith('https://wa.me/8801822044467?text='));
  assert.ok(decodeURIComponent(general).includes('Assalamualaikum'));

  const productUrl = buildProductWhatsAppUrl({
    name: 'Meridian Watch',
    sku: 'BM-WATCH-001',
    sellingPrice: 3850,
    slug: 'meridian-watch',
  });
  assert.ok(productUrl.startsWith('https://wa.me/8801822044467?text='));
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
