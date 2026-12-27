import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  createSerializableInMemoryTransactionAdapter,
  sanitizeCustomerOrderResponse,
  type ServerProductRecord,
} from '../services/commerce/FirestoreTransactionAdapter';
import {
  OrderProcessingService,
  type OrderStoreRepository,
} from '../services/commerce/OrderProcessingService';
import { PricingService } from '../services/commerce/PricingService';
import { validateCodOrderRequest, validatePricingQuoteRequest } from './validation';
import { buildInventoryRecord } from '../../src/utils/inventoryEngine';
import {
  applyFinancialAdjustmentToSnapshot,
  buildOrderFinancialSnapshot,
  calculateProfitLossSummary,
} from '../../src/utils/financialSnapshots';
import { DEFAULT_DELIVERY_CHARGE_CONFIG } from '../../src/utils/deliveryPricing';
import { createOrdersHandler } from '../../netlify/functions/orders';
import { createOrdersCancelHandler } from '../../netlify/functions/orders-cancel';
import { createOrdersReturnHandler } from '../../netlify/functions/orders-return';
import { createPricingQuoteHandler } from '../../netlify/functions/pricing-quote';
import { createHealthHandler } from '../../netlify/functions/health';
import { createAdminSuppliersStatusHandler } from '../../netlify/functions/admin-suppliers-status';
import type { CouponItem, ReturnRequestRecord } from '../../src/types/commerce';
import type { VerifiedCallerIdentity } from './firebaseAdmin';

function makeProduct(overrides: Partial<ServerProductRecord> = {}): ServerProductRecord {
  return {
    id: 'prod_b5_1',
    sku: 'BM-B5-01',
    slug: 'bm-b5-01',
    name: 'Verified Cotton Shirt',
    categorySlug: 'fashion',
    categoryName: 'Fashion',
    subcategory: 'Shirts',
    brand: 'BazarMart BD',
    description: 'Verified test product for isolated concurrency verification.',
    features: ['COD ready'],
    specs: [],
    sellingPrice: 750,
    stock: 20,
    images: [],
    variants: [{ id: 'var_m', type: 'size', label: 'Size M', value: 'M', active: true }],
    tags: [],
    deliveryEstimateDhaka: '1-2 days',
    deliveryEstimateOutside: '3-5 days',
    returnWindowDays: 7,
    isSampleData: false,
    isArchived: false,
    status: 'active',
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
    ...overrides,
  };
}

function makeCaller(uid: string, isAdmin = false): VerifiedCallerIdentity {
  return {
    uid,
    email: `${uid}@example.test`,
    emailVerified: true,
    signInProvider: 'password',
    isAdmin,
  };
}

function makeRepoFromStore(store: ReturnType<typeof createSerializableInMemoryTransactionAdapter>): OrderStoreRepository {
  return {
    async getIdempotencyOrderId(ownerId, key) {
      return store.idempotencyRecords.get(`${ownerId}:${key}`)?.orderId ?? null;
    },
    async saveIdempotency(ownerId, key, orderId, createdAt) {
      store.idempotencyRecords.set(`${ownerId}:${key}`, { orderId, ownerId, payloadHash: '', createdAt });
    },
    async getIdempotencyRecord(ownerId, key) {
      return store.idempotencyRecords.get(`${ownerId}:${key}`) ?? null;
    },
    async saveIdempotencyRecord(ownerId, key, rec) {
      store.idempotencyRecords.set(`${ownerId}:${key}`, rec);
    },
    async getOrder(id) {
      return store.orders.get(id) ?? null;
    },
    async saveOrder(o) {
      store.orders.set(o.id, o);
    },
    async getMapping(pid) {
      return store.mappings.get(pid) ?? null;
    },
    async getLegacySupplierCostBdt(pid) {
      return store.legacyCosts.get(pid) ?? null;
    },
    async getFinancialSnapshot(oid) {
      return store.financialSnapshots.get(oid) ?? null;
    },
    async saveFinancialSnapshot(s) {
      store.financialSnapshots.set(s.orderId, s);
    },
    async getFulfillment(oid) {
      return store.fulfillments.get(oid) ?? null;
    },
    async saveFulfillment(f) {
      store.fulfillments.set(f.orderId, f);
    },
    async getEvent(id) {
      return store.events.get(id) ?? null;
    },
    async saveEvent(e) {
      store.events.set(e.id, e);
    },
    async getAdjustment(id) {
      return store.adjustments.get(id) ?? null;
    },
    async saveAdjustment(a) {
      store.adjustments.set(a.id, a);
    },
    async getReturnRequest(id) {
      return store.returnRequests.get(id) ?? null;
    },
    async saveReturnRequest(r: ReturnRequestRecord) {
      store.returnRequests.set(r.id, r);
    },
  };
}

function makeOrderService(
  store: ReturnType<typeof createSerializableInMemoryTransactionAdapter>,
  reserveStock = true
) {
  const pricing = new PricingService({
    getProductById: async (id) => store.products.get(id) ?? null,
    getCouponByCode: async (code) => store.coupons.get(code.toUpperCase()) ?? null,
    getCouponUsageCount: async (code) => store.couponUsage.get(code.toUpperCase())?.usedCount ?? 0,
    getDeliveryConfig: async () => store.deliveryConfig,
  });
  return new OrderProcessingService(makeRepoFromStore(store), pricing, {
    secureCheckoutEnabled: () => true,
    txAdapter: store,
    inventoryReservationEnabled: () => reserveStock,
    reservationTtlMinutes: 30,
  });
}

function validOrderPayload(idempotencyKey: string, extra: Record<string, unknown> = {}) {
  return validateCodOrderRequest({
    items: [{ productId: 'prod_b5_1', variantId: 'var_m', quantity: 1 }],
    deliveryZone: 'outside-dhaka',
    customerName: 'Rahim Uddin',
    mobile: '01712345678',
    address: {
      division: 'Chattogram',
      district: 'Chattogram',
      upazila: 'Kotwali',
      fullAddress: 'House 12, Station Road',
    },
    idempotencyKey,
    ...extra,
  });
}

describe('Batch 05.4 — Serializable transaction adapter & required concurrency scenarios', () => {
  it('enforces stock=3 with 10 concurrent demands (exactly 3 succeed, 7 fail, zero oversell)', async () => {
    const store = createSerializableInMemoryTransactionAdapter({
      products: [makeProduct({ stock: 3 })],
      inventory: [buildInventoryRecord({ productId: 'prod_b5_1', onHandQty: 3, reservedQty: 0 })],
      legacyCosts: { prod_b5_1: 450 },
    });
    const service = makeOrderService(store, true);

    const outcomes = await Promise.allSettled(
      Array.from({ length: 10 }, (_, idx) =>
        service.createCodOrder(
          makeCaller(`cust_${idx}`),
          validOrderPayload(`idem_demand_${idx}_abc`),
          '2026-12-27T10:00:00.000Z'
        )
      )
    );

    const ok = outcomes.filter((r) => r.status === 'fulfilled');
    const fail = outcomes.filter((r) => r.status === 'rejected');
    assert.equal(ok.length, 3);
    assert.equal(fail.length, 7);
    assert.equal(store.orders.size, 3);
    const inv = store.inventory.get('prod_b5_1')!;
    assert.equal(inv.onHandQty, 3);
    assert.equal(inv.reservedQty, 3);
    assert.equal(inv.availableQty, 0);
    assert.equal(store.transactionConflictsRetried > 0, true);
  });

  it('prevents duplicate orders when the same order is submitted 5x concurrently', async () => {
    const store = createSerializableInMemoryTransactionAdapter({
      products: [makeProduct({ stock: 5 })],
      inventory: [buildInventoryRecord({ productId: 'prod_b5_1', onHandQty: 5, reservedQty: 0 })],
    });
    const service = makeOrderService(store, true);
    const caller = makeCaller('cust_dup');
    const req = validOrderPayload('idem_same_order_12345');

    const results = await Promise.all(
      Array.from({ length: 5 }, () => service.createCodOrder(caller, req, '2026-12-27T10:00:00.000Z'))
    );

    const uniqueIds = new Set(results.map((r) => r.order.id));
    assert.equal(uniqueIds.size, 1);
    assert.equal(results.filter((r) => !r.duplicatePrevented).length, 1);
    assert.equal(results.filter((r) => r.duplicatePrevented).length, 4);
    assert.equal(store.inventory.get('prod_b5_1')!.reservedQty, 1);
  });

  it('allows only 1 winner when 2 customers compete for final 1 item and final 1 coupon', async () => {
    const limitedCoupon: CouponItem = {
      id: 'cpn_last',
      code: 'LASTONE',
      type: 'fixed',
      value: 100,
      minSubtotal: 500,
      usageLimit: 1,
      description: 'Final coupon',
      badgeText: '৳100 OFF',
      isActive: true,
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
    };
    const store = createSerializableInMemoryTransactionAdapter({
      products: [makeProduct({ stock: 5 })],
      inventory: [buildInventoryRecord({ productId: 'prod_b5_1', onHandQty: 5, reservedQty: 0 })],
      coupons: [limitedCoupon],
      couponUsage: [{ code: 'LASTONE', usedCount: 0, updatedAt: '2026-12-01T00:00:00.000Z' }],
    });
    const service = makeOrderService(store, true);

    const couponRace = await Promise.allSettled([
      service.createCodOrder(makeCaller('u1'), validOrderPayload('idem_cpn_race_111', { couponCode: 'LASTONE' }), '2026-12-27T10:00:00.000Z'),
      service.createCodOrder(makeCaller('u2'), validOrderPayload('idem_cpn_race_222', { couponCode: 'LASTONE' }), '2026-12-27T10:00:00.000Z'),
    ]);
    assert.equal(couponRace.filter((r) => r.status === 'fulfilled').length, 1);
    assert.equal(couponRace.filter((r) => r.status === 'rejected').length, 1);
    assert.equal(store.couponUsage.get('LASTONE')!.usedCount, 1);

    // Cancelling the winning order atomically releases BOTH inventory reservation AND coupon usage!
    const winner = couponRace.find((r): r is PromiseFulfilledResult<Awaited<ReturnType<typeof service.createCodOrder>>> => r.status === 'fulfilled')!.value;
    await service.transitionStatus({
      actor: makeCaller(winner.order.ownerId),
      orderId: winner.order.id,
      nextStatus: 'cancelled',
      customerNote: 'Changed mind',
      nowIso: '2026-12-27T10:05:00.000Z',
    });
    assert.equal(store.inventory.get('prod_b5_1')!.reservedQty, 0);
    assert.equal(store.couponUsage.get('LASTONE')!.usedCount, 0);

    // Final single item competition
    const itemStore = createSerializableInMemoryTransactionAdapter({
      products: [makeProduct({ stock: 1 })],
      inventory: [buildInventoryRecord({ productId: 'prod_b5_1', onHandQty: 1, reservedQty: 0 })],
    });
    const itemService = makeOrderService(itemStore, true);
    const itemRace = await Promise.allSettled([
      itemService.createCodOrder(makeCaller('buyer_a'), validOrderPayload('idem_final_item_a'), '2026-12-27T10:00:00.000Z'),
      itemService.createCodOrder(makeCaller('buyer_b'), validOrderPayload('idem_final_item_b'), '2026-12-27T10:00:00.000Z'),
    ]);
    assert.equal(itemRace.filter((r) => r.status === 'fulfilled').length, 1);
    assert.equal(itemRace.filter((r) => r.status === 'rejected').length, 1);
  });

  it('rejects same idempotency key with different payload and rolls back atomically on failure', async () => {
    const store = createSerializableInMemoryTransactionAdapter({
      products: [makeProduct({ stock: 10 })],
      inventory: [buildInventoryRecord({ productId: 'prod_b5_1', onHandQty: 10, reservedQty: 0 })],
    });
    const service = makeOrderService(store, true);
    const caller = makeCaller('cust_payload');

    await service.createCodOrder(caller, validOrderPayload('idem_mismatch_key_1'), '2026-12-27T10:00:00.000Z');
    await assert.rejects(
      () =>
        service.createCodOrder(
          caller,
          validOrderPayload('idem_mismatch_key_1', { customerName: 'Tampered Name' }),
          '2026-12-27T10:01:00.000Z'
        ),
      /different order payload/i
    );

    // Atomic rollback when write fails mid-commit
    store.failOnNextWriteKey = 'idempotencyRecords';
    await assert.rejects(() =>
      service.createCodOrder(caller, validOrderPayload('idem_rollback_key_2'), '2026-12-27T10:02:00.000Z')
    );
    assert.equal(store.orders.size, 1); // only the first order exists
    assert.equal(store.inventory.get('prod_b5_1')!.reservedQty, 1); // second reservation rolled back
  });
});

describe('Batch 05.5, 05.6 & 05.8 — Validation, Netlify runtime hardening & redirects', () => {
  it('explicitly rejects tampered item-level prices/costs and forbidden top-level fields', () => {
    assert.throws(() =>
      validatePricingQuoteRequest({
        items: [{ productId: 'prod_b5_1', quantity: 1, unitPrice: 1 }],
        deliveryZone: 'inside-dhaka',
      })
    );
    assert.throws(() =>
      validateCodOrderRequest({
        items: [{ productId: 'prod_b5_1', quantity: 1, sellingPrice: 10 }],
        deliveryZone: 'inside-dhaka',
        customerName: 'Test User',
        mobile: '01712345678',
        address: { division: 'Dhaka', district: 'Dhaka', upazila: 'Mirpur', fullAddress: 'Road 1, House 2' },
        idempotencyKey: 'idem_tamper_001',
      })
    );
    assert.throws(() =>
      validateCodOrderRequest({
        items: [{ productId: 'prod_b5_1', quantity: 1, supplierCost: 0 }],
        deliveryZone: 'inside-dhaka',
        customerName: 'Test User',
        mobile: '01712345678',
        address: { division: 'Dhaka', district: 'Dhaka', upazila: 'Mirpur', fullAddress: 'Road 1, House 2' },
        idempotencyKey: 'idem_tamper_002',
      })
    );
  });

  it('verifies Netlify redirect precedence in public/_redirects and safe handler CORS/limits/errors', async () => {
    const redirects = fs.readFileSync(path.resolve(process.cwd(), 'public/_redirects'), 'utf8');
    const lines = redirects.split('\n').map((l) => l.trim()).filter(Boolean);
    const spaIdx = lines.findIndex((l) => l.startsWith('/* '));
    assert.ok(spaIdx > 0, 'SPA fallback must appear after API passthrough rules');
    for (const apiPath of [
      '/.netlify/functions/*',
      '/api/v2/health',
      '/api/v2/pricing/quote',
      '/api/v2/orders/cancel',
      '/api/v2/orders/return',
      '/api/v2/orders',
      '/api/v2/admin/suppliers/status',
    ]) {
      const idx = lines.findIndex((l) => l.startsWith(`${apiPath} `));
      assert.ok(idx >= 0 && idx < spaIdx, `${apiPath} must precede /* SPA fallback in public/_redirects`);
    }

    const env = () => ({
      FF_SECURE_CHECKOUT_ENABLED: 'true',
      ALLOWED_CORS_ORIGINS: 'https://bazarmartbd.com',
    });

    const health = createHealthHandler(() => ({ FF_SECURE_CHECKOUT_ENABLED: 'false' }));
    const hRes = await health(new Request('https://bazarmartbd.com/api/v2/health', { method: 'GET' }));
    assert.equal(hRes.status, 200);
    assert.equal(hRes.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(hRes.headers.get('cache-control'), 'no-store');

    const ordersFn = createOrdersHandler({
      envProvider: env,
      disableAutoRuntime: true,
      authDeps: {
        verifyIdToken: async () => ({ uid: 'u1', email_verified: true }),
        getAdminDoc: async () => ({ exists: false }),
      },
      orderService: makeOrderService(createSerializableInMemoryTransactionAdapter()),
    });

    // Disallowed CORS preflight
    const badCors = await ordersFn(
      new Request('https://bazarmartbd.com/api/v2/orders', {
        method: 'OPTIONS',
        headers: { origin: 'https://evil.example' },
      })
    );
    assert.equal(badCors.status, 403);
    assert.equal(badCors.headers.get('access-control-allow-origin'), null);

    // Oversized body (> 64KB) rejected with 413
    const hugeBody = JSON.stringify({ pad: 'A'.repeat(70_000) });
    const bigRes = await ordersFn(
      new Request('https://bazarmartbd.com/api/v2/orders', {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: 'Bearer valid_token_long_enough_123456' },
        body: hugeBody,
      })
    );
    assert.equal(bigRes.status, 413);

    // Malformed JSON rejected with 400 and no stack trace
    const badJsonRes = await ordersFn(
      new Request('https://bazarmartbd.com/api/v2/orders', {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: 'Bearer valid_token_long_enough_123456' },
        body: '{not-json',
      })
    );
    assert.equal(badJsonRes.status, 400);
    const badJsonText = await badJsonRes.text();
    assert.equal(badJsonText.includes('at '), false);

    // Confirm remaining function factories reject wrong methods cleanly (405)
    for (const [fn, url] of [
      [createOrdersCancelHandler({ envProvider: env, disableAutoRuntime: true }), 'https://bazarmartbd.com/api/v2/orders/cancel'],
      [createOrdersReturnHandler({ envProvider: env, disableAutoRuntime: true }), 'https://bazarmartbd.com/api/v2/orders/return'],
      [createPricingQuoteHandler({ envProvider: env, disableAutoRuntime: true }), 'https://bazarmartbd.com/api/v2/pricing/quote'],
      [createAdminSuppliersStatusHandler({ envProvider: env }), 'https://bazarmartbd.com/api/v2/admin/suppliers/status'],
    ] as const) {
      const mRes = await fn(new Request(url, { method: 'DELETE' }));
      assert.equal(mRes.status, 405);
    }
  });
});

describe('Batch 06.5, 07.5 & 07.6 — COD policy, reconciliation (incl. refunded) & idempotent returns', () => {
  it('matches approved COD example (৳750 + ৳130 = ৳880, Pay now ৳0) and reconciles refunded orders accurately', () => {
    assert.equal(DEFAULT_DELIVERY_CHARGE_CONFIG.freeDeliveryEnabled, false);
    assert.equal(DEFAULT_DELIVERY_CHARGE_CONFIG.outsideDhakaPaisa, 13000);

    const delivered = buildOrderFinancialSnapshot({
      orderId: 'ord_d',
      orderNumber: 'BM-D1',
      items: [{ productId: 'p1', quantity: 1, sellingUnitPricePaisa: 75000, supplierUnitCostPaisa: 50000 }],
      discountPaisa: 0,
      customerDeliveryChargePaisa: 13000,
      deliveryCostPaisa: 11000, // delivery profit = ৳20
      orderStatus: 'delivered',
      paymentCollected: true,
      nowIso: '2026-12-27T08:00:00.000Z',
    });
    assert.equal(delivered.grossRevenuePaisa, 88000);
    assert.equal(delivered.deliveryMarginPaisa, 2000);
    assert.equal(delivered.netProfitPaisa, 27000); // 25000 product + 2000 delivery

    const refundedRaw = buildOrderFinancialSnapshot({
      orderId: 'ord_r',
      orderNumber: 'BM-R1',
      items: [{ productId: 'p1', quantity: 1, sellingUnitPricePaisa: 75000, supplierUnitCostPaisa: 50000 }],
      discountPaisa: 0,
      customerDeliveryChargePaisa: 13000,
      deliveryCostPaisa: 15000, // delivery loss = -৳20
      orderStatus: 'refunded',
      paymentCollected: false,
      nowIso: '2026-12-27T09:00:00.000Z',
    });
    const adj = applyFinancialAdjustmentToSnapshot(refundedRaw, {
      id: 'adj_ret_1',
      orderId: 'ord_r',
      type: 'return_delivery_cost',
      amountPaisa: 10000,
      reason: 'Return courier fee',
      idempotencyKey: 'k1',
      createdBy: 'admin_1',
      createdAt: '2026-12-27T10:00:00.000Z',
    });
    const dupAdj = applyFinancialAdjustmentToSnapshot(adj.snapshot, {
      id: 'adj_ret_1',
      orderId: 'ord_r',
      type: 'return_delivery_cost',
      amountPaisa: 10000,
      reason: 'Return courier fee',
      idempotencyKey: 'k1',
      createdBy: 'admin_1',
      createdAt: '2026-12-27T10:00:00.000Z',
    });
    assert.equal(dupAdj.duplicatePrevented, true);

    const missingCost = buildOrderFinancialSnapshot({
      orderId: 'ord_m',
      orderNumber: 'BM-M1',
      items: [{ productId: 'p2', quantity: 1, sellingUnitPricePaisa: 50000, supplierUnitCostPaisa: null }],
      discountPaisa: 0,
      customerDeliveryChargePaisa: 7000,
      deliveryCostPaisa: null,
      orderStatus: 'pending',
      paymentCollected: false,
    });
    assert.equal(missingCost.hasMissingCost, true);
    assert.equal(missingCost.netProfitPaisa, null);

    const summary = calculateProfitLossSummary([delivered, adj.snapshot, missingCost]);
    assert.equal(summary.deliveredCollectedOrders, 1);
    assert.equal(summary.realizedRevenuePaisa, 88000);
    assert.equal(summary.realizedProfitPaisa, 27000);
    // refunded order MUST be counted in returnedOrders, NOT pendingOrders!
    assert.equal(summary.returnedOrders, 1);
    assert.equal(summary.pendingOrders, 1); // only ord_m
    assert.equal(summary.returnLossPaisa, 25000); // 15000 delivery + 10000 return fee
    assert.equal(summary.missingCostOrders, 1);
  });

  it('prevents double-completing a return request and preserves sanitized responses', async () => {
    const store = createSerializableInMemoryTransactionAdapter({
      products: [makeProduct({ stock: 5 })],
      inventory: [buildInventoryRecord({ productId: 'prod_b5_1', onHandQty: 5, reservedQty: 0 })],
      legacyCosts: { prod_b5_1: 450 },
    });
    const service = makeOrderService(store, true);
    const admin = makeCaller('admin_1', true);
    const customer = makeCaller('cust_ret');

    const { order } = await service.createCodOrder(customer, validOrderPayload('idem_ret_order_1'), '2026-12-20T10:00:00.000Z');
    await service.transitionStatus({ actor: admin, orderId: order.id, nextStatus: 'confirmed', nowIso: '2026-12-20T11:00:00.000Z' });
    await service.transitionStatus({ actor: admin, orderId: order.id, nextStatus: 'processing', nowIso: '2026-12-20T12:00:00.000Z' });
    await service.transitionStatus({ actor: admin, orderId: order.id, nextStatus: 'shipped', nowIso: '2026-12-20T13:00:00.000Z' });
    await service.transitionStatus({ actor: admin, orderId: order.id, nextStatus: 'delivered', markCodCollected: true, nowIso: '2026-12-21T10:00:00.000Z' });
    await service.updateManualFulfillment({
      admin,
      orderId: order.id,
      supplierId: 'manual',
      dispatchStatus: 'delivered',
      deliveryStatus: 'delivered',
      nowIso: '2026-12-21T10:00:00.000Z',
    });

    const ret = await service.requestOrderReturn({
      actor: customer,
      orderId: order.id,
      reason: 'Wrong size received',
      returnWindowDays: 7,
      idempotencyKey: 'ret_key_001',
      nowIso: '2026-12-22T10:00:00.000Z',
    });
    const res1 = await service.resolveReturnRequest({
      admin,
      returnId: ret.returnRequest.id,
      orderId: order.id,
      decision: 'completed',
      refundStatus: 'processed_manual',
      approvedRefundPaisa: 88000,
      returnDeliveryCostPaisa: 10000,
      nowIso: '2026-12-23T10:00:00.000Z',
    });
    const res2 = await service.resolveReturnRequest({
      admin,
      returnId: ret.returnRequest.id,
      orderId: order.id,
      decision: 'completed',
      refundStatus: 'processed_manual',
      approvedRefundPaisa: 88000,
      returnDeliveryCostPaisa: 10000,
      nowIso: '2026-12-23T11:00:00.000Z',
    });

    assert.equal(res1.financialSnapshot?.refundAmountPaisa, 88000);
    assert.equal(res2.financialSnapshot?.refundAmountPaisa, 88000); // not doubled!
    assert.equal(res2.financialSnapshot?.returnChargePaisa, 10000); // not doubled!

    const safe = sanitizeCustomerOrderResponse(res2.order) as unknown as Record<string, unknown>;
    assert.equal('supplierCostPaisa' in safe, false);
    assert.equal('financialSnapshot' in safe, false);
  });
});
