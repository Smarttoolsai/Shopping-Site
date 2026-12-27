import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type {
  CouponItem,
  PublicProduct,
  FulfillmentRecord,
} from '../../src/types/commerce';
import { DEFAULT_DELIVERY_CHARGE_CONFIG } from '../../src/utils/deliveryPricing';
import { buildInventoryRecord } from '../../src/utils/inventoryEngine';
import { bdtToPaisa } from '../../src/utils/money';
import {
  buildScopedIdempotencyDocId,
  createSerializableInMemoryTransactionAdapter,
  sanitizeCustomerOrderResponse,
} from '../services/commerce/FirestoreTransactionAdapter';
import { PricingService } from '../services/commerce/PricingService';
import {
  OrderProcessingService,
  type OrderStoreRepository,
} from '../services/commerce/OrderProcessingService';
import {
  ConflictError,
  ForbiddenError,
  ValidationError,
} from './errors';
import {
  requireEnabledAdmin,
  verifyCallerIdentity,
  type AuthVerificationDeps,
  type VerifiedCallerIdentity,
} from './firebaseAdmin';
import { validateCodOrderRequest } from './validation';

const NOOP_REPO: OrderStoreRepository = {
  getIdempotencyOrderId: async () => null,
  saveIdempotency: async () => {},
  getOrder: async () => null,
  saveOrder: async () => {},
  getMapping: async () => null,
  getLegacySupplierCostBdt: async () => null,
  getFinancialSnapshot: async () => null,
  saveFinancialSnapshot: async () => {},
  getFulfillment: async () => null,
  saveFulfillment: async () => {},
  getEvent: async () => null,
  saveEvent: async () => {},
  getAdjustment: async () => null,
  saveAdjustment: async () => {},
};

const makeProduct = (id: string, price: number, stock: number): PublicProduct => ({
  id,
  sku: `BM-${id.toUpperCase()}`,
  slug: `slug-${id}`,
  name: `Product ${id}`,
  categorySlug: 'fashion',
  categoryName: 'Fashion',
  subcategory: 'Mens',
  brand: 'BazarMart',
  description: 'Test product',
  sellingPrice: price,
  stock,
  images: [],
  variants: [],
  tags: [],
  features: [],
  specs: [],
  deliveryEstimateDhaka: '1-3 days',
  deliveryEstimateOutside: '3-5 days',
  returnWindowDays: 7,
  isSampleData: false,
  isArchived: false,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
});

const makeCustomer = (uid: string, emailVerified = true): VerifiedCallerIdentity => ({
  uid,
  email: `${uid}@example.com`,
  emailVerified,
  signInProvider: 'google.com',
  isAdmin: false,
});

const makeOrderReq = (overrides: Record<string, unknown> = {}) =>
  validateCodOrderRequest({
    items: [{ productId: 'prod_a', quantity: 1 }],
    deliveryZone: 'inside-dhaka',
    customerName: 'Tanvir Ahmed',
    mobile: '01712345678',
    address: {
      division: 'Dhaka',
      district: 'Dhaka',
      upazila: 'Mirpur',
      fullAddress: 'House 10, Road 4, Mirpur 10',
    },
    idempotencyKey: `idem_${Math.random().toString(36).slice(2, 14)}`,
    ...overrides,
  });

const makeServiceFromStore = (
  store: ReturnType<typeof createSerializableInMemoryTransactionAdapter>,
  opts: { reserve?: boolean; secure?: boolean } = {}
) => {
  const pricing = new PricingService({
    getProductById: async (id) => store.products.get(id) || null,
    getCouponByCode: async (code) => store.coupons.get(code.toUpperCase()) || null,
    getCouponUsageCount: async (code) => store.couponUsage.get(code.toUpperCase())?.usedCount ?? 0,
    getDeliveryConfig: async () => store.deliveryConfig,
  });
  return new OrderProcessingService(NOOP_REPO, pricing, {
    secureCheckoutEnabled: () => opts.secure ?? true,
    txAdapter: store,
    inventoryReservationEnabled: () => opts.reserve ?? true,
    reservationTtlMinutes: 30,
  });
};

describe('Batch 03 Atomic Firestore Transaction Adapter & Concurrency Tests', () => {
  it('creates order, financial snapshot, reservation, movement, couponUsage, idempotency, and separated events atomically', async () => {
    const coupon: CouponItem = {
      id: 'c1',
      code: 'SAVE10',
      type: 'percent',
      value: 10,
      maxDiscount: 200,
      minSubtotal: 500,
      description: '10% off orders above 500',
      badgeText: '10% OFF',
      isActive: true,
      publicOnHomepage: true,
      usageLimit: 5,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    };
    const store = createSerializableInMemoryTransactionAdapter({
      products: [makeProduct('prod_a', 1000, 10)],
      inventory: [buildInventoryRecord({ productId: 'prod_a', onHandQty: 10, lowStockThreshold: 2 })],
      coupons: [coupon],
      legacyCosts: { prod_a: 600 },
      deliveryConfig: DEFAULT_DELIVERY_CHARGE_CONFIG,
    });
    const service = makeServiceFromStore(store);

    const res = await service.createCodOrder(
      makeCustomer('cust_1'),
      makeOrderReq({ couponCode: 'SAVE10', idempotencyKey: 'idem_atomic_001' }),
      '2026-12-27T10:00:00.000Z'
    );

    assert.equal(res.duplicatePrevented, false);
    assert.equal(res.order.paymentMethod, 'COD');
    assert.equal(res.order.amountDueNowPaisa, 0);
    assert.equal(res.order.subtotal, 1000);
    assert.equal(res.order.discountAmount, 100);
    assert.equal(res.order.deliveryCharge, 70);
    assert.equal(res.order.total, 970);
    assert.equal(res.order.codPayableOnDeliveryPaisa, 97000);

    // Verify all collections committed together
    assert.equal(store.orders.size, 1);
    assert.equal(store.financialSnapshots.size, 1);
    assert.equal(store.reservations.size, 1);
    assert.equal(store.movements.size, 1);
    assert.equal(store.idempotencyRecords.size, 1);
    assert.equal(store.couponUsage.get('SAVE10')?.usedCount, 1);
    assert.equal(store.inventory.get('prod_a')?.reservedQty, 1);
    assert.equal(store.inventory.get('prod_a')?.availableQty, 9);

    const events = [...store.events.values()];
    assert.equal(events.filter((e) => e.visibility === 'customer').length, 1);
    assert.equal(events.filter((e) => e.visibility === 'admin_only').length, 1);

    // Verify financial snapshot accuracy (gross 1070, net 970, cogs 600, delivery cost null until real courier fee)
    const snap = store.financialSnapshots.get(res.order.id)!;
    assert.equal(snap.grossRevenuePaisa, 107000);
    assert.equal(snap.netRevenuePaisa, 97000);
    assert.equal(snap.supplierCostPaisa, 60000);
    assert.equal(snap.deliveryCostPaisa, null);
    assert.equal(snap.hasMissingCost, false);
    assert.equal(snap.paymentCollected, false);
  });

  it('prevents overselling under 20 concurrent checkout attempts competing for 3 units', async () => {
    const store = createSerializableInMemoryTransactionAdapter({
      products: [makeProduct('prod_hot', 800, 100)],
      inventory: [buildInventoryRecord({ productId: 'prod_hot', onHandQty: 3, lowStockThreshold: 1 })],
    });
    const service = makeServiceFromStore(store, { reserve: true });

    const attempts = Array.from({ length: 20 }, (_, i) =>
      service.createCodOrder(
        makeCustomer(`user_${i}`),
        makeOrderReq({
          items: [{ productId: 'prod_hot', quantity: 1 }],
          idempotencyKey: `idem_race_stock_${i.toString().padStart(2, '0')}`,
        }),
        '2026-12-27T10:00:00.000Z'
      )
    );
    const settled = await Promise.allSettled(attempts);
    const fulfilled = settled.filter((r) => r.status === 'fulfilled');
    const rejected = settled.filter((r) => r.status === 'rejected');

    assert.equal(fulfilled.length, 3, 'Exactly 3 orders must succeed for 3 units on hand');
    assert.equal(rejected.length, 17, '17 concurrent requests must fail with ConflictError');
    for (const rej of rejected) {
      assert.equal(rej.reason instanceof ConflictError, true);
    }
    assert.equal(store.inventory.get('prod_hot')?.reservedQty, 3);
    assert.equal(store.inventory.get('prod_hot')?.availableQty, 0);
    assert.equal(store.orders.size, 3);
    assert.ok(store.transactionConflictsRetried > 0, 'OCC retries should engage under contention');
  });

  it('enforces coupon usageLimit under 10 concurrent checkouts competing for 2 redemptions', async () => {
    const limitedCoupon: CouponItem = {
      id: 'c_lim',
      code: 'FLASH2',
      type: 'fixed',
      value: 150,
      minSubtotal: 500,
      description: 'Flash 150 BDT off',
      badgeText: 'FLASH',
      isActive: true,
      publicOnHomepage: false,
      usageLimit: 2,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    };
    const store = createSerializableInMemoryTransactionAdapter({
      products: [makeProduct('prod_a', 1000, 50)],
      inventory: [buildInventoryRecord({ productId: 'prod_a', onHandQty: 50 })],
      coupons: [limitedCoupon],
    });
    const service = makeServiceFromStore(store, { reserve: true });

    const settled = await Promise.allSettled(
      Array.from({ length: 10 }, (_, i) =>
        service.createCodOrder(
          makeCustomer(`coupon_user_${i}`),
          makeOrderReq({
            couponCode: 'FLASH2',
            idempotencyKey: `idem_coupon_race_${i.toString().padStart(2, '0')}`,
          }),
          '2026-12-27T10:00:00.000Z'
        )
      )
    );

    const ok = settled.filter((r) => r.status === 'fulfilled');
    const bad = settled.filter((r) => r.status === 'rejected');
    assert.equal(ok.length, 2, 'Only 2 orders may redeem a usageLimit=2 coupon');
    assert.equal(bad.length, 8);
    assert.equal(store.couponUsage.get('FLASH2')?.usedCount, 2);
    assert.equal(store.orders.size, 2);
    assert.equal(store.inventory.get('prod_a')?.reservedQty, 2);
  });

  it('prevents duplicate orders under 10 concurrent retries with the same idempotency key and isolates cross-user keys', async () => {
    const store = createSerializableInMemoryTransactionAdapter({
      products: [makeProduct('prod_a', 1000, 50)],
      inventory: [buildInventoryRecord({ productId: 'prod_a', onHandQty: 50 })],
    });
    const service = makeServiceFromStore(store, { reserve: true });
    const sharedReq = makeOrderReq({ idempotencyKey: 'idem_shared_exact_001' });

    // 10 simultaneous calls from the SAME user with the SAME key
    const results = await Promise.all(
      Array.from({ length: 10 }, () =>
        service.createCodOrder(makeCustomer('same_user'), sharedReq, '2026-12-27T10:00:00.000Z')
      )
    );

    const orderIds = new Set(results.map((r) => r.order.id));
    assert.equal(orderIds.size, 1, 'All 10 concurrent retries must return the exact same orderId');
    assert.equal(results.filter((r) => !r.duplicatePrevented).length, 1);
    assert.equal(results.filter((r) => r.duplicatePrevented).length, 9);
    assert.equal(store.orders.size, 1);
    assert.equal(store.inventory.get('prod_a')?.reservedQty, 1);

    // Same key with DIFFERENT payload from same user -> 409 ConflictError
    await assert.rejects(
      () =>
        service.createCodOrder(
          makeCustomer('same_user'),
          makeOrderReq({
            items: [{ productId: 'prod_a', quantity: 2 }],
            idempotencyKey: 'idem_shared_exact_001',
          }),
          '2026-12-27T10:00:00.000Z'
        ),
      ConflictError
    );

    // Same key from DIFFERENT user -> isolated scoped doc ID, creates a separate order safely
    const otherRes = await service.createCodOrder(
      makeCustomer('different_user'),
      sharedReq,
      '2026-12-27T10:00:00.000Z'
    );
    assert.equal(otherRes.duplicatePrevented, false);
    assert.notEqual(otherRes.order.id, results[0].order.id);
    assert.notEqual(
      buildScopedIdempotencyDocId('same_user', 'idem_shared_exact_001'),
      buildScopedIdempotencyDocId('different_user', 'idem_shared_exact_001')
    );
    assert.equal(store.orders.size, 2);
  });

  it('rolls back EVERY staged write when commit fails midway (zero partial state, idempotency unpoisoned)', async () => {
    const store = createSerializableInMemoryTransactionAdapter({
      products: [makeProduct('prod_a', 1000, 10)],
      inventory: [buildInventoryRecord({ productId: 'prod_a', onHandQty: 10 })],
      coupons: [
        {
          id: 'c_rb',
          code: 'ROLLBACK10',
          type: 'fixed',
          value: 100,
          minSubtotal: 0,
          description: 'Rollback test coupon',
          badgeText: 'TEST',
          isActive: true,
          publicOnHomepage: true,
          usageLimit: 5,
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      ],
    });
    const service = makeServiceFromStore(store, { reserve: true });
    const req = makeOrderReq({ couponCode: 'ROLLBACK10', idempotencyKey: 'idem_rollback_001' });

    // Force failure during atomic commit on orderFinancialSnapshots
    store.failOnNextWriteKey = 'orderFinancialSnapshots';
    await assert.rejects(
      () => service.createCodOrder(makeCustomer('cust_rb'), req, '2026-12-27T10:00:00.000Z'),
      /Simulated atomic commit failure/
    );

    // Zero partial writes allowed
    assert.equal(store.orders.size, 0);
    assert.equal(store.financialSnapshots.size, 0);
    assert.equal(store.reservations.size, 0);
    assert.equal(store.movements.size, 0);
    assert.equal(store.idempotencyRecords.size, 0);
    assert.equal(store.inventory.get('prod_a')?.reservedQty, 0);
    assert.equal(store.couponUsage.get('ROLLBACK10'), undefined);

    // Legitimate retry succeeds cleanly
    const retry = await service.createCodOrder(makeCustomer('cust_rb'), req, '2026-12-27T10:00:01.000Z');
    assert.equal(retry.duplicatePrevented, false);
    assert.equal(store.orders.size, 1);
    assert.equal(store.inventory.get('prod_a')?.reservedQty, 1);
    assert.equal(store.couponUsage.get('ROLLBACK10')?.usedCount, 1);
  });

  it('does not reserve item #1 if item #2 fails availability check (multi-item atomicity)', async () => {
    const store = createSerializableInMemoryTransactionAdapter({
      products: [makeProduct('prod_1', 500, 10), makeProduct('prod_2', 700, 10)],
      inventory: [
        buildInventoryRecord({ productId: 'prod_1', onHandQty: 10 }),
        buildInventoryRecord({ productId: 'prod_2', onHandQty: 0 }),
      ],
    });
    const service = makeServiceFromStore(store, { reserve: true });

    await assert.rejects(
      () =>
        service.createCodOrder(
          makeCustomer('cust_multi'),
          makeOrderReq({
            items: [
              { productId: 'prod_1', quantity: 2 },
              { productId: 'prod_2', quantity: 1 },
            ],
            idempotencyKey: 'idem_multi_fail_01',
          }),
          '2026-12-27T10:00:00.000Z'
        ),
      ConflictError
    );

    assert.equal(store.inventory.get('prod_1')?.reservedQty, 0);
    assert.equal(store.inventory.get('prod_2')?.reservedQty, 0);
    assert.equal(store.orders.size, 0);
  });

  it('releases active stock reservation atomically when customer cancels a pending order', async () => {
    const store = createSerializableInMemoryTransactionAdapter({
      products: [makeProduct('prod_a', 1000, 10)],
      inventory: [buildInventoryRecord({ productId: 'prod_a', onHandQty: 10 })],
    });
    const service = makeServiceFromStore(store, { reserve: true });

    const created = await service.createCodOrder(
      makeCustomer('cust_cancel'),
      makeOrderReq({ items: [{ productId: 'prod_a', quantity: 2 }], idempotencyKey: 'idem_cancel_rel_01' }),
      '2026-12-27T10:00:00.000Z'
    );
    assert.equal(store.inventory.get('prod_a')?.reservedQty, 2);

    const cancelled = await service.transitionStatus({
      actor: makeCustomer('cust_cancel'),
      orderId: created.order.id,
      nextStatus: 'cancelled',
      customerNote: 'Changed my mind',
      nowIso: '2026-12-27T10:05:00.000Z',
    });

    assert.equal(cancelled.canonicalStatus, 'cancelled');
    assert.equal(store.inventory.get('prod_a')?.reservedQty, 0);
    assert.equal(store.inventory.get('prod_a')?.availableQty, 10);
    assert.equal(store.reservations.get(`res_${created.order.id}`)?.status, 'released');
  });

  it('sanitizes customer order response to strip any leaked internal/cost properties', async () => {
    const store = createSerializableInMemoryTransactionAdapter({
      products: [makeProduct('prod_a', 1000, 10)],
      legacyCosts: { prod_a: 420 },
    });
    const service = makeServiceFromStore(store, { reserve: false });
    const created = await service.createCodOrder(
      makeCustomer('cust_san'),
      makeOrderReq({ idempotencyKey: 'idem_sanitize_001' }),
      '2026-12-27T10:00:00.000Z'
    );
    const poisoned = {
      ...created.order,
      supplierCost: 420,
      internalNotes: 'secret note',
      financialSnapshot: created.financialSnapshot,
    } as unknown as typeof created.order;
    const sanitized = sanitizeCustomerOrderResponse(poisoned);
    const json = JSON.stringify(sanitized);

    assert.equal(json.includes('supplierCost'), false);
    assert.equal(json.includes('internalNotes'), false);
    assert.equal(json.includes('financialSnapshot'), false);
    assert.equal(json.includes('missingCostProductIds'), false);
    assert.equal(sanitized.amountDueNowPaisa, 0);
    assert.equal(sanitized.codPayableOnDeliveryPaisa, 107000);
  });

  it('preserves null/missing supplier cost honestly and supports return/refund/delivery scenarios', async () => {
    const store = createSerializableInMemoryTransactionAdapter({
      products: [makeProduct('prod_nocost', 1500, 10)],
      deliveryConfig: DEFAULT_DELIVERY_CHARGE_CONFIG,
    });
    const service = makeServiceFromStore(store, { reserve: false });
    const created = await service.createCodOrder(
      makeCustomer('cust_fin'),
      makeOrderReq({
        items: [{ productId: 'prod_nocost', quantity: 1 }],
        deliveryZone: 'outside-dhaka',
        idempotencyKey: 'idem_fin_missing_cost',
      }),
      '2026-12-27T10:00:00.000Z'
    );

    assert.equal(created.order.deliveryCharge, 130);
    assert.equal(created.order.total, 1630);
    assert.equal(created.financialSnapshot.hasMissingCost, true);
    assert.equal(created.financialSnapshot.supplierCostPaisa, null);
    assert.equal(created.financialSnapshot.grossProfitPaisa, null);
    assert.deepEqual(created.financialSnapshot.missingCostProductIds, ['prod_nocost']);

    // Free delivery threshold scenario (explicitly enable threshold config)
    store.deliveryConfig = {
      ...DEFAULT_DELIVERY_CHARGE_CONFIG,
      freeDeliveryEnabled: true,
      freeDeliveryThresholdPaisa: 250000,
    };
    const freeRes = await service.createCodOrder(
      makeCustomer('cust_free'),
      makeOrderReq({
        items: [{ productId: 'prod_nocost', quantity: 2 }],
        deliveryZone: 'inside-dhaka',
        idempotencyKey: 'idem_fin_free_del',
      }),
      '2026-12-27T10:00:00.000Z'
    );
    assert.equal(freeRes.order.pricingSnapshot.freeDeliveryApplied, true);
    assert.equal(freeRes.order.deliveryCharge, 0);
    assert.equal(freeRes.order.total, 3000);
  });

  it('handles return request validation and idempotent manual refund adjustments', async () => {
    const store = createSerializableInMemoryTransactionAdapter({
      products: [makeProduct('prod_a', 1000, 10)],
      legacyCosts: { prod_a: 600 },
    });
    const repo: OrderStoreRepository = {
      ...NOOP_REPO,
      getOrder: async (id) => store.orders.get(id) || null,
      saveOrder: async (o) => { store.orders.set(o.id, o); },
      getFinancialSnapshot: async (id) => store.financialSnapshots.get(id) || null,
      saveFinancialSnapshot: async (s) => { store.financialSnapshots.set(s.orderId, s); },
      getFulfillment: async (id) => store.fulfillments.get(id) || null,
      saveFulfillment: async (f) => { store.fulfillments.set(f.orderId, f); },
      getEvent: async (id) => store.events.get(id) || null,
      saveEvent: async (e) => { store.events.set(e.id, e); },
      getAdjustment: async (id) => store.adjustments.get(id) || null,
      saveAdjustment: async (a) => { store.adjustments.set(a.id, a); },
      getReturnRequest: async (id) => store.returnRequests.get(id) || null,
      saveReturnRequest: async (r) => { store.returnRequests.set(r.id, r); },
    };
    const pricing = new PricingService({
      getProductById: async (id) => store.products.get(id) || null,
      getCouponByCode: async () => null,
      getDeliveryConfig: async () => store.deliveryConfig,
    });
    const service = new OrderProcessingService(repo, pricing, {
      secureCheckoutEnabled: () => true,
      txAdapter: store,
      inventoryReservationEnabled: () => false,
    });
    const admin: VerifiedCallerIdentity = {
      uid: 'admin_1',
      email: 'admin@bazarmartbd.com',
      emailVerified: false,
      signInProvider: 'password',
      isAdmin: true,
    };

    const created = await service.createCodOrder(
      makeCustomer('cust_ret'),
      makeOrderReq({ idempotencyKey: 'idem_ret_order_01' }),
      '2026-12-20T10:00:00.000Z'
    );
    await service.transitionStatus({ actor: admin, orderId: created.order.id, nextStatus: 'confirmed', nowIso: '2026-12-20T11:00:00.000Z' });
    await service.transitionStatus({ actor: admin, orderId: created.order.id, nextStatus: 'processing', nowIso: '2026-12-20T12:00:00.000Z' });
    await service.transitionStatus({ actor: admin, orderId: created.order.id, nextStatus: 'shipped', nowIso: '2026-12-20T13:00:00.000Z' });
    await service.transitionStatus({ actor: admin, orderId: created.order.id, nextStatus: 'delivered', markCodCollected: true, nowIso: '2026-12-22T10:00:00.000Z' });

    const ful: FulfillmentRecord = {
      id: `ful_${created.order.id}`,
      orderId: created.order.id,
      supplierId: 'manual',
      dispatchStatus: 'dispatched',
      deliveryStatus: 'delivered',
      deliveredAt: '2026-12-22T10:00:00.000Z',
      updatedBy: 'admin_1',
      updatedAt: '2026-12-22T10:00:00.000Z',
    };
    store.fulfillments.set(created.order.id, ful);

    const retReq = await service.requestOrderReturn({
      actor: makeCustomer('cust_ret'),
      orderId: created.order.id,
      reason: 'Size did not fit properly',
      returnWindowDays: 7,
      idempotencyKey: 'ret_key_001',
      nowIso: '2026-12-24T10:00:00.000Z',
    });
    assert.equal(retReq.duplicatePrevented, false);

    // Reject refund exceeding order total
    await assert.rejects(
      () =>
        service.resolveReturnRequest({
          admin,
          returnId: retReq.returnRequest.id,
          orderId: created.order.id,
          decision: 'completed',
          refundStatus: 'processed_manual',
          approvedRefundPaisa: bdtToPaisa(9999),
          nowIso: '2026-12-25T10:00:00.000Z',
        }),
      ValidationError
    );

    const resolved = await service.resolveReturnRequest({
      admin,
      returnId: retReq.returnRequest.id,
      orderId: created.order.id,
      decision: 'completed',
      refundStatus: 'processed_manual',
      approvedRefundPaisa: 100000,
      returnDeliveryCostPaisa: 7000,
      nowIso: '2026-12-25T10:00:00.000Z',
    });
    assert.equal(resolved.order.canonicalStatus, 'returned');
    assert.equal(resolved.order.paymentStatus, 'refunded');
    assert.equal(resolved.financialSnapshot?.refundAmountPaisa, 100000);
    assert.equal(resolved.financialSnapshot?.returnChargePaisa, 7000);
  });

  it('regresses Google admin, manual password admin, disabled admin, and customer auth invariants', async () => {
    const token = 'z'.repeat(40);
    const makeDeps = (provider: string, emailVerified: boolean, adminDoc: { exists: boolean; data?: Record<string, unknown> }): AuthVerificationDeps => ({
      verifyIdToken: async () => ({
        uid: 'u1',
        email: 'login@bazarmartbd.com',
        email_verified: emailVerified,
        firebase: { sign_in_provider: provider },
      }),
      getAdminDoc: async () => adminDoc,
    });

    const gAdmin = await requireEnabledAdmin(`Bearer ${token}`, makeDeps('google.com', true, { exists: true, data: { enabled: true } }));
    const mAdmin = await requireEnabledAdmin(`Bearer ${token}`, makeDeps('password', false, { exists: true, data: { enabled: true } }));
    assert.equal(gAdmin.isAdmin, true);
    assert.equal(mAdmin.isAdmin, true);

    await assert.rejects(
      () => requireEnabledAdmin(`Bearer ${token}`, makeDeps('password', true, { exists: true, data: { enabled: 'true' } })),
      ForbiddenError
    );
    await assert.rejects(
      () => requireEnabledAdmin(`Bearer ${token}`, makeDeps('google.com', true, { exists: true, data: { enabled: false } })),
      ForbiddenError
    );
    await assert.rejects(
      () => verifyCallerIdentity(`Bearer ${token}`, makeDeps('password', false, { exists: false }), { requireVerifiedEmail: true }),
      ForbiddenError
    );
  });
});
