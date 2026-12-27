import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_FEATURE_FLAGS, resolveFeatureFlags } from '../../src/config/featureFlags';
import {
  calculateProductProfitPreviewPaisa,
  findDuplicateSkus,
  isDuplicateSku,
  isPubliclyVisibleProduct,
  validateProductForPublish,
} from '../../src/utils/productValidation';
import {
  hasForbiddenSecretFields,
  validateProductReadiness,
  validateProductSupplierMapping,
} from '../../src/utils/supplierHelpers';
import {
  assertValidCanonicalTransition,
  CANONICAL_ORDER_STATUSES,
  formatCanonicalStatusLabel,
  isValidCanonicalTransition,
  toLegacyCompatibleStatus,
} from '../../src/utils/orderLifecycle';
import {
  DEFAULT_DELIVERY_CHARGE_CONFIG,
  deliveryConfigFromStoreSettings,
} from '../../src/utils/deliveryPricing';
import { applyManualInventoryDelta, buildInventoryRecord } from '../../src/utils/inventoryEngine';
import { sanitizeCustomerOrderResponse } from '../services/commerce/FirestoreTransactionAdapter';
import { SupplierProductService } from '../services/supplier/SupplierProductService';
import { PricingService } from '../services/commerce/PricingService';
import { evaluateCoupon } from '../../src/utils/coupons';
import { assertIntegerPaisa, assertNonNegativePaisa } from '../../src/utils/money';
import type { PublicProduct } from '../../src/types/commerce';

describe('Batch 04 product management, SKU protection & profitability (Sections A, C, M)', () => {
  it('detects duplicate SKUs case-insensitively and blocks publishing incomplete or duplicate products', () => {
    const existing = [
      { id: 'p1', sku: 'bm-001' },
      { id: 'p2', sku: 'BM-001' },
      { id: 'p3', sku: 'BM-002' },
    ];
    const dups = findDuplicateSkus(existing);
    assert.deepEqual(dups.get('BM-001'), ['p1', 'p2']);
    assert.equal(isDuplicateSku('bm-002', existing), true);
    assert.equal(isDuplicateSku('bm-002', existing, 'p3'), false);

    const blocked = validateProductForPublish(
      {
        name: 'Test Item',
        sku: 'bm-002',
        categorySlug: 'fashion',
        sellingPrice: 1000,
        originalPrice: 900, // compare-at lower than selling
        stock: 5,
        description: 'short', // too short
        images: [], // missing image
      },
      existing
    );
    assert.equal(blocked.canPublish, false);
    assert.ok(blocked.blockingErrors.some((e) => e.includes('Duplicate SKU')));
    assert.ok(blocked.blockingErrors.some((e) => e.includes('Compare-at')));
    assert.ok(blocked.blockingErrors.some((e) => e.includes('description')));
    assert.ok(blocked.blockingErrors.some((e) => e.includes('image')));
    assert.equal(blocked.recommendedStatus, 'draft');

    const ready = validateProductForPublish(
      {
        id: 'p_new',
        name: 'Premium Cotton Panjabi',
        sku: 'BM-900',
        categorySlug: 'fashion',
        sellingPrice: 1500,
        originalPrice: 1800,
        supplierCost: 900,
        stock: 0,
        description: 'Breathable pure cotton panjabi suitable for everyday wear.',
        images: [{ url: 'https://example.com/panjabi.jpg', alt: 'Panjabi' }],
      },
      existing
    );
    assert.equal(ready.canPublish, true);
    assert.equal(ready.recommendedStatus, 'out_of_stock');
  });

  it('filters public storefront products strictly to active/out_of_stock non-archived items', () => {
    assert.equal(isPubliclyVisibleProduct({ isArchived: false, status: 'active' }), true);
    assert.equal(isPubliclyVisibleProduct({ isArchived: false, status: 'out_of_stock' }), true);
    assert.equal(isPubliclyVisibleProduct({ isArchived: false }), false); // fail-closed until migrated
    assert.equal(isPubliclyVisibleProduct({ isArchived: false, status: 'draft' }), false);
    assert.equal(isPubliclyVisibleProduct({ isArchived: false, status: 'inactive' }), false);
    assert.equal(isPubliclyVisibleProduct({ isArchived: true, status: 'active' }), false);

    const inactive = validateProductReadiness({
      name: 'Hidden Product',
      sellingPrice: 500,
      stock: 5,
      categorySlug: 'electronics',
      status: 'inactive',
      isArchived: false,
    });
    assert.equal(inactive.status, 'inactive');
  });

  it('computes private profitability preview in exact integer paisa without inventing missing costs', () => {
    const known = calculateProductProfitPreviewPaisa({
      sellingPriceBdt: 1200,
      originalPriceBdt: 1500,
      supplierCostBdt: 700,
      applicableExpensesBdt: 50,
      estimatedCourierCostBdt: 60,
    });
    assert.equal(known.sellingPricePaisa, 120000);
    assert.equal(known.compareAtPricePaisa, 150000);
    assert.equal(known.discountPercent, 20);
    assert.equal(known.supplierCostPaisa, 70000);
    assert.equal(known.totalKnownCostPaisa, 75000);
    assert.equal(known.estimatedProfitPaisa, 45000);
    assert.equal(known.estimatedCourierCostPaisa, 6000); // kept separate
    assert.equal(known.marginPercent, 37.5);
    assert.equal(known.hasMissingCost, false);
    assert.equal(known.isBelowCost, false);

    const missing = calculateProductProfitPreviewPaisa({
      sellingPriceBdt: 1000,
      supplierCostBdt: null,
    });
    assert.equal(missing.hasMissingCost, true);
    assert.equal(missing.estimatedProfitPaisa, null);
    assert.equal(missing.marginPercent, null);

    const loss = calculateProductProfitPreviewPaisa({
      sellingPriceBdt: 500,
      supplierCostBdt: 600,
    });
    assert.equal(loss.isBelowCost, true);
    assert.equal(loss.estimatedProfitPaisa, -10000);
  });
});

describe('Batch 04 order lifecycle 12-state transitions (Section F)', () => {
  it('supports packed, out_for_delivery, and refunded with EN/BN labels and legacy mapping', () => {
    assert.equal(CANONICAL_ORDER_STATUSES.includes('packed'), true);
    assert.equal(CANONICAL_ORDER_STATUSES.includes('out_for_delivery'), true);
    assert.equal(CANONICAL_ORDER_STATUSES.includes('refunded'), true);

    assert.equal(isValidCanonicalTransition('processing', 'packed'), true);
    assert.equal(isValidCanonicalTransition('packed', 'shipped'), true);
    assert.equal(isValidCanonicalTransition('shipped', 'out_for_delivery'), true);
    assert.equal(isValidCanonicalTransition('out_for_delivery', 'delivered'), true);
    assert.equal(isValidCanonicalTransition('delivered', 'refunded'), true);
    assert.equal(isValidCanonicalTransition('pending', 'refunded'), false);
    assert.throws(() => assertValidCanonicalTransition('refunded', 'processing'));

    assert.equal(toLegacyCompatibleStatus('packed'), 'Processing');
    assert.equal(toLegacyCompatibleStatus('out_for_delivery'), 'Shipped');
    assert.equal(toLegacyCompatibleStatus('refunded'), 'Returned');

    assert.equal(formatCanonicalStatusLabel('packed', 'en'), 'Packed');
    assert.equal(formatCanonicalStatusLabel('out_for_delivery', 'bn'), 'ডেলিভারির পথে');
    assert.equal(formatCanonicalStatusLabel('refunded', 'bn'), 'রিফান্ড সম্পন্ন');
  });
});

describe('Batch 04 multi-supplier stock sync & delivery/COD policy (Sections B, D, N)', () => {
  it('keeps free delivery disabled by default and locks advanceDeliveryEnabled/onlinePayment/autoSubmit off', () => {
    assert.equal(DEFAULT_DELIVERY_CHARGE_CONFIG.freeDeliveryEnabled, false);
    assert.equal(deliveryConfigFromStoreSettings({}).freeDeliveryEnabled, false);
    assert.equal(DEFAULT_FEATURE_FLAGS.advanceDeliveryEnabled, false);
    assert.equal(DEFAULT_FEATURE_FLAGS.onlinePaymentEnabled, false);
    assert.equal(DEFAULT_FEATURE_FLAGS.autoSupplierSubmissionEnabled, false);
    assert.equal(DEFAULT_FEATURE_FLAGS.secureCheckoutEnabled, false);
    assert.equal(DEFAULT_FEATURE_FLAGS.inventoryReservationEnabled, false);

    const resolved = resolveFeatureFlags({
      FF_ADVANCE_DELIVERY_ENABLED: 'true',
      FF_ONLINE_PAYMENT_ENABLED: 'true',
      FF_AUTO_SUPPLIER_SUBMISSION_ENABLED: 'true',
    });
    assert.equal(resolved.advanceDeliveryEnabled, false);
    assert.equal(resolved.onlinePaymentEnabled, false);
    assert.equal(resolved.autoSupplierSubmissionEnabled, false);
  });

  it('validates optional supplierStock in mappings and keeps stock sync honest without external calls', async () => {
    const mapping = validateProductSupplierMapping({
      localProductId: 'prod_1',
      primarySupplierId: 'shopemart',
      externalProductId: 'SM-123',
      supplierCostPaisa: 45000,
      supplierStock: 25,
    });
    assert.equal(mapping.supplierStock, 25);
    assert.equal(mapping.autoSyncStock, false);
    assert.throws(() =>
      validateProductSupplierMapping({
        localProductId: 'prod_1',
        primarySupplierId: 'manual',
        supplierCostPaisa: 1000,
        supplierStock: -5,
      })
    );

    const service = new SupplierProductService();
    const batch = await service.syncStockBatch('manual', [
      { localProductId: 'prod_1', supplierSku: 'BM-1' },
    ]);
    assert.equal(batch.autoSyncEnabled, false);
    assert.equal(batch.results.length, 1);
    assert.equal(batch.results[0].checked, false);
    assert.equal(batch.results[0].supplierStock, null);
  });
});

describe('Batch 04 security regression suite (Section K)', () => {
  it('ignores client-supplied prices/delivery charges and computes trusted COD totals server-side', async () => {
    const product: PublicProduct = {
      id: 'prod_sec_1',
      sku: 'SEC-001',
      slug: 'sec-001',
      name: 'Verified Product',
      categorySlug: 'electronics',
      categoryName: 'Electronics',
      subcategory: '',
      brand: 'BazarMart BD',
      description: 'Trusted catalog product.',
      features: [],
      specs: [],
      sellingPrice: 1200,
      stock: 10,
      images: [],
      variants: [],
      tags: [],
      deliveryEstimateDhaka: '1-2 days',
      deliveryEstimateOutside: '3-5 days',
      returnWindowDays: 7,
      isSampleData: false,
      isArchived: false,
      status: 'active',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    };
    const inactiveProduct: PublicProduct = {
      ...product,
      id: 'prod_sec_inactive',
      sku: 'SEC-INACTIVE',
      status: 'inactive',
    };

    const pricing = new PricingService({
      async getProductById(id) {
        if (id === product.id) return product;
        if (id === inactiveProduct.id) return inactiveProduct;
        return null;
      },
      async getCouponByCode() {
        return null;
      },
      async getDeliveryConfig() {
        return DEFAULT_DELIVERY_CHARGE_CONFIG;
      },
    });

    const quote = await pricing.calculateQuote({
      items: [{ productId: 'prod_sec_1', quantity: 2 }],
      deliveryZone: 'inside-dhaka',
    });
    assert.equal(quote.subtotalPaisa, 240000);
    assert.equal(quote.deliveryChargePaisa, 7000);
    assert.equal(quote.totalPaisa, 247000);
    assert.equal(quote.amountDueNowPaisa, 0);
    assert.equal(quote.codPayableOnDeliveryPaisa, 247000);

    await assert.rejects(() =>
      pricing.calculateQuote({
        items: [{ productId: 'prod_sec_inactive', quantity: 1 }],
        deliveryZone: 'inside-dhaka',
      })
    );
  });

  it('rejects coupon abuse, unsafe/negative money, unauthorized inventory drops, and secret fields', () => {
    const expired = evaluateCoupon('OLD10', 1000, [
      {
        code: 'OLD10',
        type: 'percent',
        value: 10,
        minSubtotal: 0,
        description: 'Expired',
        badgeText: '10% OFF',
        isActive: true,
        expiresAt: '2020-01-01T00:00:00.000Z',
      },
    ]);
    assert.equal(expired.valid, false);

    assert.throws(() => assertNonNegativePaisa(-100));
    assert.throws(() => assertIntegerPaisa(12.34));
    assert.throws(() => assertIntegerPaisa(Number.MAX_SAFE_INTEGER + 10));

    const inv = buildInventoryRecord({ productId: 'p_inv', onHandQty: 5, reservedQty: 3 });
    assert.throws(() => applyManualInventoryDelta(inv, -3, 'Over-reduce', 'admin_1'));

    assert.ok(hasForbiddenSecretFields({ apiKey: 'x', webhookSecret: 'y' }).length >= 2);
  });

  it('sanitizes customer order responses so private supplier cost and internal fields never leak', () => {
    const taintedOrder = {
      id: 'ord_leak',
      orderNumber: 'BM-LEAK-1',
      ownerId: 'u1',
      customerName: 'Test Buyer',
      mobile: '01700000000',
      address: {
        division: 'Dhaka',
        district: 'Dhaka',
        upazila: 'Dhanmondi',
        fullAddress: 'Road 10',
      },
      deliveryZone: 'inside-dhaka',
      pricingSnapshot: {
        currency: 'BDT',
        items: [],
        subtotalPaisa: 100000,
        discountPaisa: 0,
        deliveryChargePaisa: 7000,
        totalPaisa: 107000,
        amountDueNowPaisa: 0,
        codPayableOnDeliveryPaisa: 107000,
        deliveryZone: 'inside-dhaka',
        freeDeliveryApplied: false,
        calculatedAt: '2026-01-01T00:00:00.000Z',
        version: 1,
      },
      paymentMethod: 'COD',
      paymentStatus: 'unpaid_cod_pending',
      status: 'pending_manual_review',
      supplierSyncStatus: 'manual_required',
      idempotencyKey: 'idem_1',
      supplierOrderRef: 'SECRET-SM-999',
      adminReviewNote: 'Private margin note',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    };
    const sanitized = sanitizeCustomerOrderResponse(
      taintedOrder as unknown as Parameters<typeof sanitizeCustomerOrderResponse>[0]
    ) as unknown as Record<string, unknown>;

    assert.equal('supplierOrderRef' in sanitized, false);
    assert.equal('adminReviewNote' in sanitized, false);
    assert.equal('supplierCostPaisa' in sanitized, false);
    assert.equal('financialSnapshot' in sanitized, false);
  });
});
