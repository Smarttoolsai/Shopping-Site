import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_FEATURE_FLAGS,
  resolveFeatureFlags,
} from '../config/featureFlags';
import {
  assertIntegerPaisa,
  assertNonNegativePaisa,
  bdtToPaisa,
  computePercentDiscountPaisa,
  formatPaisaAsBDT,
  multiplyUnitPricePaisa,
  paisaToBdt,
  paisaToBdtWhole,
} from './money';
import {
  deriveProductAvailability,
  getDefaultSuppliers,
  hasForbiddenSecretFields,
  resolveEffectiveSupplierCostPaisa,
  resolveHonestConnectionState,
  validateProductReadiness,
  validateProductSupplierMapping,
  validateSupplierConfig,
  validateSupplierId,
} from './supplierHelpers';
import {
  assertValidCanonicalTransition,
  buildOrderEventId,
  canCustomerCancelOrder,
  canRequestOrderReturn,
  filterCustomerSafeTimeline,
  formatCanonicalStatusLabel,
  isValidCanonicalTransition,
  toCanonicalOrderStatus,
  toLegacyCompatibleStatus,
} from './orderLifecycle';
import {
  buildDeliveryChargeSnapshot,
  calculateDeliveryChargePaisa,
  DEFAULT_DELIVERY_CHARGE_CONFIG,
  deliveryConfigFromStoreSettings,
} from './deliveryPricing';
import {
  applyFinancialAdjustmentToSnapshot,
  buildOrderFinancialSnapshot,
  calculateProfitLossSummary,
} from './financialSnapshots';
import {
  applyManualInventoryDelta,
  buildInventoryMovementId,
  buildInventoryRecord,
  computeAvailableQty,
  isReservationExpired,
} from './inventoryEngine';

describe('money helpers (exact integer paisa)', () => {
  it('converts cleanly between BDT and integer paisa', () => {
    assert.equal(bdtToPaisa(1250), 125000);
    assert.equal(bdtToPaisa(19.99), 1999);
    assert.equal(paisaToBdt(1999), 19.99);
    assert.equal(paisaToBdtWhole(125049), 1250);
    assert.equal(paisaToBdtWhole(125050), 1251);
  });

  it('rejects floats, NaN, Infinity, and negative money values', () => {
    assert.throws(() => assertIntegerPaisa(10.5));
    assert.throws(() => assertIntegerPaisa(Number.NaN));
    assert.throws(() => assertIntegerPaisa(Number.POSITIVE_INFINITY));
    assert.throws(() => assertNonNegativePaisa(-1));
    assert.throws(() => bdtToPaisa(Number.NaN));
  });

  it('computes multiplication and percentage discount without float drift', () => {
    assert.equal(multiplyUnitPricePaisa(33333, 3), 99999);
    assert.equal(computePercentDiscountPaisa(100000, 15), 15000);
    assert.equal(computePercentDiscountPaisa(100000, 50, 20000), 20000);
    assert.equal(computePercentDiscountPaisa(100000, 100), 100000);
    assert.throws(() => computePercentDiscountPaisa(100000, 101));
    assert.throws(() => computePercentDiscountPaisa(100000, 0));
  });

  it('formats paisa values cleanly for BDT display', () => {
    assert.equal(formatPaisaAsBDT(145000), '৳1,450');
    assert.equal(formatPaisaAsBDT(145050), '৳1,450.5');
    assert.equal(formatPaisaAsBDT(145050, true), '৳1,450.50');
    assert.equal(formatPaisaAsBDT(-5000), '-৳50');
  });
});

describe('featureFlags safe defaults', () => {
  it('keeps production-sensitive flags disabled by default', () => {
    assert.equal(DEFAULT_FEATURE_FLAGS.secureCheckoutEnabled, false);
    assert.equal(DEFAULT_FEATURE_FLAGS.inventoryReservationEnabled, false);
    assert.equal(DEFAULT_FEATURE_FLAGS.supplierIntegrationEnabled, false);
    assert.equal(DEFAULT_FEATURE_FLAGS.autoSupplierSubmissionEnabled, false);
    assert.equal(DEFAULT_FEATURE_FLAGS.onlinePaymentEnabled, false);
    assert.equal(DEFAULT_FEATURE_FLAGS.manualFulfillmentEnabled, true);
    assert.equal(DEFAULT_FEATURE_FLAGS.legacyCheckoutEnabled, true);
  });

  it('locks autoSupplierSubmissionEnabled and onlinePaymentEnabled off even when env requests true', () => {
    const resolved = resolveFeatureFlags({
      FF_SECURE_CHECKOUT_ENABLED: 'true',
      FF_INVENTORY_RESERVATION_ENABLED: '1',
      FF_AUTO_SUPPLIER_SUBMISSION_ENABLED: 'true',
      FF_ONLINE_PAYMENT_ENABLED: 'true',
    });
    assert.equal(resolved.secureCheckoutEnabled, true);
    assert.equal(resolved.inventoryReservationEnabled, true);
    assert.equal(resolved.autoSupplierSubmissionEnabled, false);
    assert.equal(resolved.onlinePaymentEnabled, false);
  });
});

describe('supplierHelpers (multi-supplier & product mapping)', () => {
  it('validates supplier IDs and provides honest default suppliers', () => {
    assert.equal(validateSupplierId('DropBazarBD'), 'dropbazarbd');
    assert.throws(() => validateSupplierId('invalid id!'));
    const defaults = getDefaultSuppliers('2026-01-01T00:00:00.000Z');
    assert.deepEqual(
      defaults.map((s) => s.id),
      ['manual', 'dropbazarbd', 'shopemart', 'resellkori', 'amardeal', 'bddropshipping']
    );
    assert.equal(defaults.find((s) => s.id === 'dropbazarbd')?.active, false);
    assert.equal(defaults.find((s) => s.id === 'dropbazarbd')?.connectionState, 'pending_backend_api');
    assert.equal(defaults.find((s) => s.id === 'bddropshipping')?.active, false);
    assert.equal(defaults.find((s) => s.id === 'bddropshipping')?.connectionState, 'disabled');
  });

  it('blocks secret/credential fields recursively in supplier configs and mappings', () => {
    const flagged = hasForbiddenSecretFields({
      id: 'dropbazarbd',
      nested: { apiSecret: 'do-not-store', ok: true },
      authorization: 'Bearer x',
    });
    assert.equal(flagged.length, 2);
    assert.throws(() =>
      validateSupplierConfig({
        id: 'dropbazarbd',
        name: 'DropbazarBD',
        active: false,
        fulfillmentMode: 'api_pending',
        apiKey: 'secret',
      })
    );
    assert.throws(() =>
      validateProductSupplierMapping({
        localProductId: 'prod_1',
        primarySupplierId: 'shopemart',
        supplierCostPaisa: 50000,
        access_token: 'nope',
      })
    );
  });

  it('never reports external pending API supplier as connected and forces autoSync false', () => {
    assert.equal(
      resolveHonestConnectionState({
        id: 'dropbazarbd',
        active: true,
        fulfillmentMode: 'api_pending',
      }),
      'pending_backend_api'
    );
    const mapping = validateProductSupplierMapping({
      localProductId: 'prod_1',
      primarySupplierId: 'shopemart',
      externalProductId: 'SM-100',
      supplierCostPaisa: 45000,
      autoSyncStock: true,
      autoSyncPrice: true,
      variantMappings: [
        { localVariantId: 'var_red', localVariantLabel: 'Red', externalSku: 'SM-100-R', supplierCostPaisaOverride: 47000 },
      ],
    });
    assert.equal(mapping.autoSyncStock, false);
    assert.equal(mapping.autoSyncPrice, false);
    assert.equal(mapping.syncStatus, 'pending_api');
    assert.equal(resolveEffectiveSupplierCostPaisa(mapping, 'var_red', { supplierCost: 400 }), 47000);
    assert.equal(resolveEffectiveSupplierCostPaisa(mapping, undefined, { supplierCost: 400 }), 45000);
    // Missing cost returns null instead of inventing a cost
    assert.equal(resolveEffectiveSupplierCostPaisa(null, undefined, { supplierCost: 0 }), null);
  });

  it('derives product availability and readiness warnings cleanly', () => {
    assert.equal(deriveProductAvailability(0), 'out_of_stock');
    assert.equal(deriveProductAvailability(3), 'low_stock');
    assert.equal(deriveProductAvailability(12), 'in_stock');
    assert.equal(deriveProductAvailability(12, true), 'manual_check');

    const ready = validateProductReadiness({
      name: 'Cotton Punjabi',
      sellingPrice: 1200,
      stock: 10,
      categorySlug: 'fashion',
      supplierCost: 0,
      images: [],
      isArchived: false,
      isSampleData: true,
    });
    assert.equal(ready.valid, true);
    assert.equal(ready.status, 'active');
    assert.ok(ready.warnings.some((w) => w.includes('supplier cost')));
    assert.ok(ready.warnings.some((w) => w.includes('Sample/demo')));
  });
});

describe('orderLifecycle (canonical 9-state + timeline safety)', () => {
  it('maps legacy statuses bidirectionally and guards transitions', () => {
    assert.equal(toCanonicalOrderStatus('pending_manual_review'), 'pending');
    assert.equal(toLegacyCompatibleStatus('ready_for_dispatch'), 'Processing');
    assert.equal(isValidCanonicalTransition('pending', 'confirmed'), true);
    assert.equal(isValidCanonicalTransition('delivered', 'pending'), false);
    assert.throws(() => assertValidCanonicalTransition('cancelled', 'delivered'));
    assert.equal(formatCanonicalStatusLabel('pending', 'bn'), 'যাচাইয়ের অপেক্ষায়');
  });

  it('enforces customer cancellation and return windows', () => {
    assert.equal(canCustomerCancelOrder('pending'), true);
    assert.equal(canCustomerCancelOrder('confirmed'), true);
    assert.equal(canCustomerCancelOrder('shipped'), false);

    const now = Date.parse('2026-06-10T00:00:00.000Z');
    assert.equal(
      canRequestOrderReturn('delivered', '2026-06-05T00:00:00.000Z', 7, now).eligible,
      true
    );
    assert.equal(
      canRequestOrderReturn('delivered', '2026-06-01T00:00:00.000Z', 7, now).eligible,
      false
    );
    assert.equal(canRequestOrderReturn('shipped', undefined, 7, now).eligible, false);
  });

  it('filters out admin_only events from customer timelines and generates deterministic event IDs', () => {
    const id1 = buildOrderEventId('ord_123', 'created');
    const id2 = buildOrderEventId('ord_123', 'created');
    assert.equal(id1, id2);

    const safe = filterCustomerSafeTimeline([
      {
        id: 'e2',
        orderId: 'ord_1',
        category: 'fulfillment',
        visibility: 'admin_only',
        actorType: 'system',
        eventKey: 'cost',
        message: 'Supplier cost ৳500 ref SM-99',
        createdAt: '2026-01-01T00:01:00.000Z',
      },
      {
        id: 'e1',
        orderId: 'ord_1',
        category: 'status',
        visibility: 'customer',
        actorType: 'customer',
        eventKey: 'placed',
        message: 'Order placed (COD)',
        createdAt: '2026-01-01T00:00:00.000Z',
      },
    ]);
    assert.equal(safe.length, 1);
    assert.equal(safe[0].id, 'e1');
  });
});

describe('deliveryPricing (zero advance COD delivery rules)', () => {
  it('calculates inside/outside Dhaka rates and optional free delivery threshold', () => {
    const cfg = {
      ...DEFAULT_DELIVERY_CHARGE_CONFIG,
      insideDhakaPaisa: bdtToPaisa(70),
      outsideDhakaPaisa: bdtToPaisa(130),
      freeDeliveryEnabled: true,
      freeDeliveryThresholdPaisa: bdtToPaisa(2000),
    };
    assert.deepEqual(
      calculateDeliveryChargePaisa({ subtotalPaisa: bdtToPaisa(1000), zone: 'inside-dhaka', config: cfg }),
      { customerDeliveryChargePaisa: 7000, freeDeliveryApplied: false }
    );
    assert.deepEqual(
      calculateDeliveryChargePaisa({ subtotalPaisa: bdtToPaisa(1000), zone: 'outside-dhaka', config: cfg }),
      { customerDeliveryChargePaisa: 13000, freeDeliveryApplied: false }
    );
    assert.deepEqual(
      calculateDeliveryChargePaisa({ subtotalPaisa: bdtToPaisa(2500), zone: 'outside-dhaka', config: cfg }),
      { customerDeliveryChargePaisa: 0, freeDeliveryApplied: true }
    );
  });

  it('keeps supplierDeliveryExpensePaisa null when unconfigured', () => {
    const cfg = deliveryConfigFromStoreSettings({
      deliveryChargeInsideDhaka: 80,
      deliveryChargeOutsideDhaka: 140,
      freeDeliveryEnabled: false,
      deliveryRatesConfirmed: true,
    });
    const snap = buildDeliveryChargeSnapshot({
      subtotalPaisa: bdtToPaisa(500),
      zone: 'inside-dhaka',
      config: cfg,
    });
    assert.equal(snap.customerDeliveryChargePaisa, 8000);
    assert.equal(snap.supplierDeliveryExpensePaisa, null);
  });

  it('prevents threshold 0, missing config, or invalid NaN/negative rates from granting free delivery', () => {
    // Requested example: Product 750 BDT + Delivery 130 BDT = 880 BDT payable on delivery
    const zeroThresholdCfg = deliveryConfigFromStoreSettings({
      deliveryChargeInsideDhaka: 70,
      deliveryChargeOutsideDhaka: 130,
      freeDeliveryEnabled: true,
      freeDeliveryThreshold: 0,
    });
    assert.deepEqual(
      calculateDeliveryChargePaisa({
        subtotalPaisa: bdtToPaisa(750),
        zone: 'outside-dhaka',
        config: zeroThresholdCfg,
      }),
      { customerDeliveryChargePaisa: bdtToPaisa(130), freeDeliveryApplied: false }
    );

    // Invalid NaN / negative values fail safe to 70 / 130 defaults
    const invalidCfg = deliveryConfigFromStoreSettings({
      deliveryChargeInsideDhaka: Number.NaN,
      deliveryChargeOutsideDhaka: -99,
      freeDeliveryThreshold: -10,
      freeDeliveryEnabled: true,
    });
    assert.equal(invalidCfg.insideDhakaPaisa, bdtToPaisa(70));
    assert.equal(invalidCfg.outsideDhakaPaisa, bdtToPaisa(130));
    assert.equal(invalidCfg.freeDeliveryThresholdPaisa, 0);
    assert.deepEqual(
      calculateDeliveryChargePaisa({
        subtotalPaisa: bdtToPaisa(750),
        zone: 'outside-dhaka',
        config: invalidCfg,
      }),
      { customerDeliveryChargePaisa: bdtToPaisa(130), freeDeliveryApplied: false }
    );

    // Missing config defaults freeDeliveryEnabled to false
    const missingCfg = deliveryConfigFromStoreSettings({});
    assert.equal(missingCfg.freeDeliveryEnabled, false);
    assert.equal(missingCfg.insideDhakaPaisa, bdtToPaisa(70));
    assert.equal(missingCfg.outsideDhakaPaisa, bdtToPaisa(130));
  });
});

describe('financialSnapshots & P&L accuracy', () => {
  it('computes exact COD profit example without inventing missing costs', () => {
    // Example: 2 x ৳1,000 selling price, ৳600 cost each, ৳200 coupon, ৳70 customer delivery, ৳60 actual courier cost
    const snap = buildOrderFinancialSnapshot({
      orderId: 'ord_ex1',
      orderNumber: 'BM-2026-0001',
      items: [
        {
          productId: 'p1',
          quantity: 2,
          sellingUnitPricePaisa: bdtToPaisa(1000),
          supplierUnitCostPaisa: bdtToPaisa(600),
        },
      ],
      discountPaisa: bdtToPaisa(200),
      couponCode: 'SAVE200',
      customerDeliveryChargePaisa: bdtToPaisa(70),
      deliveryCostPaisa: bdtToPaisa(60),
      orderStatus: 'delivered',
      paymentCollected: true,
      nowIso: '2026-05-01T00:00:00.000Z',
    });
    assert.equal(snap.grossRevenuePaisa, 207000); // 2000 + 70
    assert.equal(snap.netRevenuePaisa, 187000);   // 2070 - 200
    assert.equal(snap.supplierCostPaisa, 120000); // 2 * 600
    assert.equal(snap.grossProfitPaisa, 60000);   // (2000 - 200) - 1200
    assert.equal(snap.netProfitPaisa, 61000);     // 1870 - 1200 - 60

    // Missing cost stays null and flags warning
    const missing = buildOrderFinancialSnapshot({
      orderId: 'ord_ex2',
      orderNumber: 'BM-2026-0002',
      items: [
        {
          productId: 'p_unknown',
          quantity: 1,
          sellingUnitPricePaisa: bdtToPaisa(500),
          supplierUnitCostPaisa: null,
        },
      ],
      discountPaisa: 0,
      customerDeliveryChargePaisa: bdtToPaisa(70),
      deliveryCostPaisa: null,
      orderStatus: 'pending',
      paymentCollected: false,
      nowIso: '2026-05-02T00:00:00.000Z',
    });
    assert.equal(missing.hasMissingCost, true);
    assert.deepEqual(missing.missingCostProductIds, ['p_unknown']);
    assert.equal(missing.supplierCostPaisa, null);
    assert.equal(missing.grossProfitPaisa, null);
    assert.equal(missing.netProfitPaisa, null);
  });

  it('applies financial adjustments idempotently and excludes undelivered COD from realized revenue', () => {
    const delivered = buildOrderFinancialSnapshot({
      orderId: 'ord_d',
      orderNumber: 'BM-1',
      items: [{ productId: 'p1', quantity: 1, sellingUnitPricePaisa: 100000, supplierUnitCostPaisa: 60000 }],
      discountPaisa: 0,
      customerDeliveryChargePaisa: 7000,
      deliveryCostPaisa: 6000,
      orderStatus: 'delivered',
      paymentCollected: true,
      nowIso: '2026-05-01T00:00:00.000Z',
    });
    const adj = {
      id: 'adj_1',
      orderId: 'ord_d',
      type: 'refund' as const,
      amountPaisa: 10000,
      reason: 'Minor packaging damage',
      idempotencyKey: 'k1',
      createdBy: 'admin_1',
      createdAt: '2026-05-02T00:00:00.000Z',
    };
    const once = applyFinancialAdjustmentToSnapshot(delivered, adj);
    const twice = applyFinancialAdjustmentToSnapshot(once.snapshot, adj);
    assert.equal(once.duplicatePrevented, false);
    assert.equal(twice.duplicatePrevented, true);
    assert.equal(twice.snapshot.refundAmountPaisa, 10000);
    assert.equal(twice.snapshot.netProfitPaisa, 31000); // 970 - 600 - 60

    const pendingCod = buildOrderFinancialSnapshot({
      orderId: 'ord_p',
      orderNumber: 'BM-2',
      items: [{ productId: 'p1', quantity: 1, sellingUnitPricePaisa: 200000, supplierUnitCostPaisa: 100000 }],
      discountPaisa: 0,
      customerDeliveryChargePaisa: 13000,
      deliveryCostPaisa: 10000,
      orderStatus: 'shipped',
      paymentCollected: false,
      nowIso: '2026-05-03T00:00:00.000Z',
    });

    const summary = calculateProfitLossSummary([twice.snapshot, pendingCod]);
    assert.equal(summary.deliveredCollectedOrders, 1);
    assert.equal(summary.pendingOrders, 1);
    assert.equal(summary.realizedRevenuePaisa, 97000); // Undelivered COD excluded!
    assert.equal(summary.realizedProfitPaisa, 31000);
    assert.equal(summary.pendingProfitPaisa, 103000);
  });

  it('passes 10 independent COD financial math scenarios with explicit productGrossProfit + deliveryMargin breakdown', () => {
    const baseTime = '2026-06-01T00:00:00.000Z';

    // 1. Standard COD (inside Dhaka)
    const s1 = buildOrderFinancialSnapshot({
      orderId: 'sc1', orderNumber: 'BM-SC1',
      items: [{ productId: 'p1', quantity: 1, sellingUnitPricePaisa: 100000, supplierUnitCostPaisa: 60000 }],
      discountPaisa: 0, customerDeliveryChargePaisa: 7000, deliveryCostPaisa: 6000,
      orderStatus: 'delivered', paymentCollected: true, nowIso: baseTime,
    });
    assert.equal(s1.productGrossProfitPaisa, 40000);
    assert.equal(s1.deliveryMarginPaisa, 1000);
    assert.equal(s1.netProfitPaisa, 41000);

    // 2. Free delivery threshold order (merchant absorbs courier cost)
    const s2 = buildOrderFinancialSnapshot({
      orderId: 'sc2', orderNumber: 'BM-SC2',
      items: [{ productId: 'p1', quantity: 3, sellingUnitPricePaisa: 100000, supplierUnitCostPaisa: 60000 }],
      discountPaisa: 0, customerDeliveryChargePaisa: 0, deliveryCostPaisa: 10000,
      orderStatus: 'delivered', paymentCollected: true, nowIso: baseTime,
    });
    assert.equal(s2.productGrossProfitPaisa, 120000);
    assert.equal(s2.deliveryMarginPaisa, -10000);
    assert.equal(s2.netProfitPaisa, 110000);

    // 3. Discounted coupon order (Batch 01 example clarified)
    const s3 = buildOrderFinancialSnapshot({
      orderId: 'sc3', orderNumber: 'BM-SC3',
      items: [{ productId: 'p1', quantity: 2, sellingUnitPricePaisa: 100000, supplierUnitCostPaisa: 60000 }],
      discountPaisa: 20000, couponCode: 'SAVE200', customerDeliveryChargePaisa: 7000, deliveryCostPaisa: 6000,
      orderStatus: 'delivered', paymentCollected: true, nowIso: baseTime,
    });
    assert.equal(s3.productGrossProfitPaisa, 60000);
    assert.equal(s3.deliveryMarginPaisa, 1000);
    assert.equal(s3.netProfitPaisa, 61000);
    assert.equal(s3.productGrossProfitPaisa! + s3.deliveryMarginPaisa!, s3.netProfitPaisa);

    // 4. Multi-quantity outside Dhaka
    const s4 = buildOrderFinancialSnapshot({
      orderId: 'sc4', orderNumber: 'BM-SC4',
      items: [{ productId: 'p1', quantity: 4, sellingUnitPricePaisa: 50000, supplierUnitCostPaisa: 30000 }],
      discountPaisa: 0, customerDeliveryChargePaisa: 13000, deliveryCostPaisa: 12000,
      orderStatus: 'delivered', paymentCollected: true, nowIso: baseTime,
    });
    assert.equal(s4.grossRevenuePaisa, 213000);
    assert.equal(s4.netProfitPaisa, 81000);

    // 5. Multi-product order
    const s5 = buildOrderFinancialSnapshot({
      orderId: 'sc5', orderNumber: 'BM-SC5',
      items: [
        { productId: 'p1', quantity: 1, sellingUnitPricePaisa: 80000, supplierUnitCostPaisa: 50000 },
        { productId: 'p2', quantity: 2, sellingUnitPricePaisa: 40000, supplierUnitCostPaisa: 25000 },
      ],
      discountPaisa: 10000, customerDeliveryChargePaisa: 7000, deliveryCostPaisa: 7000,
      orderStatus: 'delivered', paymentCollected: true, nowIso: baseTime,
    });
    assert.equal(s5.productGrossProfitPaisa, 50000);
    assert.equal(s5.deliveryMarginPaisa, 0);
    assert.equal(s5.netProfitPaisa, 50000);

    // 6. Missing supplier cost stays null (never invents zero-cost profit)
    const s6 = buildOrderFinancialSnapshot({
      orderId: 'sc6', orderNumber: 'BM-SC6',
      items: [
        { productId: 'p1', quantity: 1, sellingUnitPricePaisa: 80000, supplierUnitCostPaisa: 50000 },
        { productId: 'p_missing', quantity: 1, sellingUnitPricePaisa: 40000, supplierUnitCostPaisa: null },
      ],
      discountPaisa: 0, customerDeliveryChargePaisa: 7000, deliveryCostPaisa: 6000,
      orderStatus: 'delivered', paymentCollected: true, nowIso: baseTime,
    });
    assert.equal(s6.hasMissingCost, true);
    assert.equal(s6.productGrossProfitPaisa, null);
    assert.equal(s6.netProfitPaisa, null);
    assert.equal(s6.deliveryMarginPaisa, 1000);

    // 7. Cancelled order with cancellation loss adjustment
    const s7Base = buildOrderFinancialSnapshot({
      orderId: 'sc7', orderNumber: 'BM-SC7',
      items: [{ productId: 'p1', quantity: 1, sellingUnitPricePaisa: 100000, supplierUnitCostPaisa: 60000 }],
      discountPaisa: 0, customerDeliveryChargePaisa: 7000, deliveryCostPaisa: 6000,
      orderStatus: 'cancelled', paymentCollected: false, nowIso: baseTime,
    });
    const s7 = applyFinancialAdjustmentToSnapshot(s7Base, {
      id: 'adj_sc7', orderId: 'sc7', type: 'cancellation_loss', amountPaisa: 3000,
      reason: 'Packaging loss', idempotencyKey: 'k7', createdBy: 'admin_1', createdAt: baseTime,
    }).snapshot;

    // 8. Failed delivery (excluded from realized revenue)
    const s8 = buildOrderFinancialSnapshot({
      orderId: 'sc8', orderNumber: 'BM-SC8',
      items: [{ productId: 'p1', quantity: 1, sellingUnitPricePaisa: 100000, supplierUnitCostPaisa: 60000 }],
      discountPaisa: 0, customerDeliveryChargePaisa: 7000, deliveryCostPaisa: 6000,
      orderStatus: 'failed', paymentCollected: false, nowIso: baseTime,
    });

    // 9. Returned order (loss tracked via deliveryCostPaisa)
    const s9 = buildOrderFinancialSnapshot({
      orderId: 'sc9', orderNumber: 'BM-SC9',
      items: [{ productId: 'p1', quantity: 1, sellingUnitPricePaisa: 100000, supplierUnitCostPaisa: 60000 }],
      discountPaisa: 0, customerDeliveryChargePaisa: 7000, deliveryCostPaisa: 6000,
      orderStatus: 'returned', paymentCollected: false, nowIso: baseTime,
    });

    // 10. Refund + return courier charge applied together
    const s10Base = buildOrderFinancialSnapshot({
      orderId: 'sc10', orderNumber: 'BM-SC10',
      items: [{ productId: 'p1', quantity: 1, sellingUnitPricePaisa: 100000, supplierUnitCostPaisa: 60000 }],
      discountPaisa: 0, customerDeliveryChargePaisa: 7000, deliveryCostPaisa: 6000,
      orderStatus: 'returned', paymentCollected: false, nowIso: baseTime,
    });
    const s10Refunded = applyFinancialAdjustmentToSnapshot(s10Base, {
      id: 'adj_sc10_ref', orderId: 'sc10', type: 'refund', amountPaisa: 100000,
      reason: 'Full product refund', refundStatus: 'processed_manual', idempotencyKey: 'k10r', createdBy: 'admin_1', createdAt: baseTime,
    }).snapshot;
    const s10 = applyFinancialAdjustmentToSnapshot(s10Refunded, {
      id: 'adj_sc10_fee', orderId: 'sc10', type: 'return_delivery_cost', amountPaisa: 8000,
      reason: 'Return courier charge', idempotencyKey: 'k10f', createdBy: 'admin_1', createdAt: baseTime,
    }).snapshot;
    assert.equal(s10.refundAmountPaisa, 100000);
    assert.equal(s10.returnChargePaisa, 8000);
    assert.equal(s10.netRevenuePaisa, 7000); // 1070 - 1000 refund

    const summary = calculateProfitLossSummary([s1, s2, s3, s4, s5, s6, s7, s8, s9, s10]);
    assert.equal(summary.totalOrders, 10);
    assert.equal(summary.deliveredCollectedOrders, 6);
    assert.equal(summary.missingCostOrders, 1);
    assert.equal(summary.cancelledOrders, 2); // sc7 cancelled + sc8 failed
    assert.equal(summary.returnedOrders, 2);  // sc9 + sc10
    assert.equal(summary.cancelledOrderLossPaisa, 3000);
    assert.equal(summary.returnLossPaisa, 6000 + (6000 + 8000));
    assert.equal(summary.realizedProfitPaisa, 41000 + 110000 + 61000 + 81000 + 50000);
  });
});

describe('inventoryEngine', () => {
  it('computes available stock, blocks negative/under-reserved edits, and checks TTL expiry', () => {
    assert.equal(computeAvailableQty(10, 4), 6);
    const rec = buildInventoryRecord({
      productId: 'prod_1',
      onHandQty: 10,
      reservedQty: 4,
      lowStockThreshold: 5,
    });
    assert.equal(rec.availableQty, 6);
    assert.equal(rec.availability, 'in_stock');

    assert.throws(() => applyManualInventoryDelta(rec, -7, 'Shrinkage', 'admin_1'));
    const adjusted = applyManualInventoryDelta(rec, -2, 'Damaged unit', 'admin_1');
    assert.equal(adjusted.next.onHandQty, 8);
    assert.equal(adjusted.next.availableQty, 4);
    assert.equal(adjusted.next.availability, 'low_stock');
    assert.equal(adjusted.movement.type, 'manual_adjustment');

    assert.ok(buildInventoryMovementId('reservation_hold', 'prod_1', 'res_1').startsWith('mov_'));
    assert.equal(
      isReservationExpired(
        { status: 'active', expiresAt: '2026-01-01T00:30:00.000Z' },
        Date.parse('2026-01-01T00:31:00.000Z')
      ),
      true
    );
    assert.equal(
      isReservationExpired(
        { status: 'released', expiresAt: '2026-01-01T00:30:00.000Z' },
        Date.parse('2026-01-01T00:31:00.000Z')
      ),
      false
    );
  });
});
