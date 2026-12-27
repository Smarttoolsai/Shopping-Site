import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, it } from 'node:test';
import { initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, getDocs, limit, query, where } from 'firebase/firestore';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { deleteApp, getApps } from 'firebase-admin/app';
import type { Firestore } from 'firebase-admin/firestore';
import {
  createLiveAuthDeps,
  initializeFirebaseAdmin,
  requireEnabledAdmin,
  resetFirebaseAdminCacheForTests,
  verifyCallerIdentity,
} from './firebaseAdmin';
import {
  buildScopedIdempotencyDocId,
  createFirestoreAdminTransactionAdapter,
  sanitizeCustomerOrderResponse,
} from '../services/commerce/FirestoreTransactionAdapter';
import {
  OrderProcessingService,
  type OrderStoreRepository,
} from '../services/commerce/OrderProcessingService';
import { InventoryService } from '../services/commerce/InventoryService';
import { PricingService } from '../services/commerce/PricingService';
import { DEFAULT_DELIVERY_CHARGE_CONFIG, deliveryConfigFromStoreSettings } from '../../src/utils/deliveryPricing';
import type {
  CouponItem,
  FinancialAdjustmentRecord,
  FulfillmentRecord,
  OrderEventRecord,
  OrderFinancialSnapshot,
  ProductSupplierMappingRecord,
  ReturnRequestRecord,
} from '../../src/types/commerce';
import { DEFAULT_FEATURE_FLAGS } from '../../src/config/featureFlags';
import type { ValidatedCodOrderRequest } from './validation';

const PROJECT_ID = 'demo-bazarmart-bd';

function makeOrderReq(overrides: Partial<ValidatedCodOrderRequest> = {}): ValidatedCodOrderRequest {
  return {
    items: [{ productId: 'prod_tx_1', quantity: 1 }],
    deliveryZone: 'inside-dhaka',
    customerName: 'Emulator Test Buyer',
    mobile: '01711223344',
    email: 'buyer@example.com',
    address: {
      division: 'Dhaka',
      district: 'Dhaka',
      upazila: 'Dhanmondi',
      fullAddress: 'House 10, Road 5, Dhanmondi, Dhaka',
    },
    idempotencyKey: `idem-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    ...overrides,
  };
}

function makeFirestoreRepo(db: Firestore): OrderStoreRepository {
  return {
    async getIdempotencyOrderId(ownerId, key) {
      const snap = await db.doc(`idempotencyRecords/${buildScopedIdempotencyDocId(ownerId, key)}`).get();
      return snap.exists ? String(snap.data()?.orderId || '') || null : null;
    },
    async saveIdempotency(ownerId, key, orderId, createdAt) {
      const docId = buildScopedIdempotencyDocId(ownerId, key);
      await db.doc(`idempotencyRecords/${docId}`).set({ key: docId, scope: 'order', ownerId, orderId, createdAt });
    },
    async getIdempotencyRecord(ownerId, key) {
      const docId = buildScopedIdempotencyDocId(ownerId, key);
      const snap = await db.doc(`idempotencyRecords/${docId}`).get();
      return snap.exists
        ? (snap.data() as { orderId: string; ownerId: string; payloadHash: string; createdAt: string })
        : null;
    },
    async saveIdempotencyRecord(ownerId, key, rec) {
      const docId = buildScopedIdempotencyDocId(ownerId, key);
      await db.doc(`idempotencyRecords/${docId}`).set({ ...rec, key: docId, scope: 'order' });
    },
    async getOrder(orderId) {
      const snap = await db.doc(`orders/${orderId}`).get();
      return snap.exists ? ({ id: snap.id, ...(snap.data() as Record<string, unknown>) } as never) : null;
    },
    async saveOrder(order) {
      await db.doc(`orders/${order.id}`).set(order);
    },
    async getMapping(productId) {
      const snap = await db.doc(`productSupplierMappings/${productId}`).get();
      return snap.exists ? (snap.data() as ProductSupplierMappingRecord) : null;
    },
    async getLegacySupplierCostBdt(productId) {
      const snap = await db.doc(`productCosts/${productId}`).get();
      const val = snap.exists ? Number(snap.data()?.supplierCost) : NaN;
      return Number.isFinite(val) ? val : null;
    },
    async getFinancialSnapshot(orderId) {
      const snap = await db.doc(`orderFinancialSnapshots/${orderId}`).get();
      return snap.exists ? (snap.data() as OrderFinancialSnapshot) : null;
    },
    async saveFinancialSnapshot(snapshot) {
      await db.doc(`orderFinancialSnapshots/${snapshot.orderId}`).set(snapshot);
    },
    async getFulfillment(orderId) {
      const snap = await db.doc(`fulfillmentRecords/${`ful_${orderId}`.slice(0, 128)}`).get();
      return snap.exists ? (snap.data() as FulfillmentRecord) : null;
    },
    async saveFulfillment(record) {
      await db.doc(`fulfillmentRecords/${record.id}`).set(record);
    },
    async getEvent(eventId) {
      const snap = await db.doc(`orderEvents/${eventId}`).get();
      return snap.exists ? (snap.data() as OrderEventRecord) : null;
    },
    async saveEvent(event) {
      await db.doc(`orderEvents/${event.id}`).set(event);
    },
    async getAdjustment(adjustmentId) {
      const snap = await db.doc(`financialAdjustments/${adjustmentId}`).get();
      return snap.exists ? (snap.data() as FinancialAdjustmentRecord) : null;
    },
    async saveAdjustment(adjustment) {
      await db.doc(`financialAdjustments/${adjustment.id}`).set(adjustment);
    },
    async getReturnRequest(returnId) {
      const snap = await db.doc(`returnRequests/${returnId}`).get();
      return snap.exists ? (snap.data() as ReturnRequestRecord) : null;
    },
    async saveReturnRequest(record) {
      await db.doc(`returnRequests/${record.id}`).set(record);
    },
  };
}

function makeService(db: Firestore) {
  const txAdapter = createFirestoreAdminTransactionAdapter(db);
  const pricing = new PricingService({
    async getProductById(productId) {
      const snap = await db.doc(`products/${productId}`).get();
      return snap.exists ? ({ id: snap.id, ...(snap.data() as Record<string, unknown>) } as never) : null;
    },
    async getCouponByCode(code) {
      const norm = code.trim().toUpperCase();
      const snap = await db.doc(`coupons/${norm}`).get();
      return snap.exists ? ({ id: snap.id, ...(snap.data() as Record<string, unknown>) } as CouponItem) : null;
    },
    async getCouponUsageCount(code) {
      const norm = code.trim().toUpperCase();
      const snap = await db.doc(`couponUsage/${norm}`).get();
      return snap.exists ? Number(snap.data()?.usedCount ?? 0) : 0;
    },
    async getDeliveryConfig() {
      const snap = await db.doc('settings/store').get();
      if (!snap.exists) return DEFAULT_DELIVERY_CHARGE_CONFIG;
      return deliveryConfigFromStoreSettings(snap.data() as Record<string, unknown>);
    },
  });
  const repo = makeFirestoreRepo(db);
  const service = new OrderProcessingService(repo, pricing, {
    secureCheckoutEnabled: () => true,
    inventoryReservationEnabled: () => true,
    txAdapter,
    reservationTtlMinutes: 30,
  });
  return { txAdapter, pricing, repo, service };
}

async function clearCollection(db: Firestore, name: string) {
  const snap = await db.collection(name).get();
  if (snap.empty) return;
  const batch = db.batch();
  for (const doc of snap.docs) {
    batch.delete(doc.ref);
  }
  await batch.commit();
}

async function clearAll(db: Firestore) {
  const cols = [
    'products',
    'inventory',
    'stockReservations',
    'inventoryMovements',
    'coupons',
    'couponUsage',
    'orders',
    'orderFinancialSnapshots',
    'fulfillmentRecords',
    'orderEvents',
    'financialAdjustments',
    'idempotencyRecords',
    'returnRequests',
    'productSupplierMappings',
    'productCosts',
    'settings',
    'admins',
  ];
  for (const c of cols) {
    await clearCollection(db, c);
  }
}

async function seedBase(db: Firestore, onHandQty = 3) {
  const now = '2026-12-27T12:00:00.000Z';
  await db.doc('products/prod_tx_1').set({
    id: 'prod_tx_1',
    sku: 'TEST-TX-001',
    name: 'Emulator Fixture Shirt',
    sellingPrice: 500,
    status: 'active',
    isArchived: false,
    stock: onHandQty,
    category: 'Clothing',
    images: [],
    variants: [],
  });
  await db.doc('inventory/prod_tx_1').set({
    productId: 'prod_tx_1',
    sku: 'TEST-TX-001',
    onHandQty,
    reservedQty: 0,
    availableQty: onHandQty,
    lowStockThreshold: 1,
    availability: onHandQty > 0 ? 'in_stock' : 'out_of_stock',
    updatedAt: now,
  });
  await db.doc('productSupplierMappings/prod_tx_1').set({
    localProductId: 'prod_tx_1',
    supplierId: 'manual',
    supplierProductId: 'SUP-TX-1',
    supplierCostPaisa: 30000,
    mappingStatus: 'active',
    updatedAt: now,
  });
  await db.doc('settings/store').set({
    deliveryChargeInsideDhaka: 60,
    deliveryChargeOutsideDhaka: 120,
    freeDeliveryEnabled: false,
    freeDeliveryThreshold: 0,
  });
}

describe('Real Firestore Admin SDK Transaction Adapter — Emulator Concurrency Suite (Module 3)', () => {
  let db: Firestore;
  let adminHandle: ReturnType<typeof initializeFirebaseAdmin>;
  let service: OrderProcessingService;
  let txAdapter: ReturnType<typeof createFirestoreAdminTransactionAdapter>;

  before(() => {
    assert.ok(process.env.FIRESTORE_EMULATOR_HOST, 'FIRESTORE_EMULATOR_HOST must be set');
    resetFirebaseAdminCacheForTests();
    // Named DB refusal guard check
    const baseCfg = {
      nodeEnv: 'test' as const,
      firebaseProjectId: PROJECT_ID,
      useEmulators: true,
      logLevel: 'error' as const,
      allowedOrigins: [] as string[],
      featureFlags: { ...DEFAULT_FEATURE_FLAGS },
      reservationTtlMinutes: 30,
    };
    assert.throws(
      () =>
        initializeFirebaseAdmin({
          ...baseCfg,
          firestoreDatabaseId: '',
          allowDefaultDatabase: false,
        }),
      /Named Firestore database ID is required/
    );
    assert.throws(
      () =>
        initializeFirebaseAdmin({
          ...baseCfg,
          firestoreDatabaseId: '(default)',
          allowDefaultDatabase: false,
        }),
      /Silent fallback to \(default\)/
    );
    resetFirebaseAdminCacheForTests();
    adminHandle = initializeFirebaseAdmin({
      ...baseCfg,
      firestoreDatabaseId: '(default)',
      allowDefaultDatabase: true, // Explicit emulator-only opt-in
    });
    db = adminHandle.db;
    const wired = makeService(db);
    service = wired.service;
    txAdapter = wired.txAdapter;
    assert.equal(txAdapter.mode, 'firestore_admin');
  });

  beforeEach(async () => {
    await clearAll(db);
  });

  after(async () => {
    await Promise.all(getApps().map((app) => deleteApp(app)));
    resetFirebaseAdminCacheForTests();
  });

  it('Scenario 1: stock 3, 10 concurrent requests -> exactly 3 succeed, 7 fail, reservedQty=3, availableQty=0', async () => {
    await seedBase(db, 3);
    const results = await Promise.allSettled(
      Array.from({ length: 10 }, (_, i) =>
        service.createCodOrder(
          { uid: `cust_${i}`, emailVerified: true, isAdmin: false },
          makeOrderReq({ idempotencyKey: `idem-s1-${i}` }),
          '2026-12-27T12:00:00.000Z'
        )
      )
    );
    const ok = results.filter((r) => r.status === 'fulfilled');
    const fail = results.filter((r) => r.status === 'rejected');
    assert.equal(ok.length, 3, `Expected 3 successes, got ${ok.length}`);
    assert.equal(fail.length, 7, `Expected 7 failures, got ${fail.length}`);

    const inv = (await db.doc('inventory/prod_tx_1').get()).data()!;
    assert.equal(inv.onHandQty, 3);
    assert.equal(inv.reservedQty, 3);
    assert.equal(inv.availableQty, 0);
    assert.equal((await db.collection('orders').get()).size, 3);
    assert.equal((await db.collection('orderFinancialSnapshots').get()).size, 3);
    assert.equal((await db.collection('stockReservations').get()).size, 3);
    assert.equal((await db.collection('inventoryMovements').get()).size, 3);
    assert.equal((await db.collection('idempotencyRecords').get()).size, 3);
  });

  it('Scenario 2: 2 customers competing for final 1 stock -> exactly 1 succeeds', async () => {
    await seedBase(db, 1);
    const results = await Promise.allSettled([
      service.createCodOrder(
        { uid: 'cust_a', emailVerified: true, isAdmin: false },
        makeOrderReq({ idempotencyKey: 'idem-last-a' }),
        '2026-12-27T12:00:00.000Z'
      ),
      service.createCodOrder(
        { uid: 'cust_b', emailVerified: true, isAdmin: false },
        makeOrderReq({ idempotencyKey: 'idem-last-b' }),
        '2026-12-27T12:00:00.000Z'
      ),
    ]);
    assert.equal(results.filter((r) => r.status === 'fulfilled').length, 1);
    assert.equal(results.filter((r) => r.status === 'rejected').length, 1);
    const inv = (await db.doc('inventory/prod_tx_1').get()).data()!;
    assert.equal(inv.reservedQty, 1);
    assert.equal(inv.availableQty, 0);
  });

  it('Scenario 3 & 10: duplicate concurrent submission & replay -> 1 order, duplicatePrevented=true', async () => {
    await seedBase(db, 5);
    const req = makeOrderReq({ idempotencyKey: 'idem-dup-key' });
    const caller = { uid: 'cust_dup', emailVerified: true, isAdmin: false };
    const concurrent = await Promise.all([
      service.createCodOrder(caller, req, '2026-12-27T12:00:00.000Z'),
      service.createCodOrder(caller, req, '2026-12-27T12:00:00.000Z'),
      service.createCodOrder(caller, req, '2026-12-27T12:00:00.000Z'),
    ]);
    const uniqueOrderIds = new Set(concurrent.map((r) => r.order.id));
    assert.equal(uniqueOrderIds.size, 1);
    assert.equal(concurrent.filter((r) => !r.duplicatePrevented).length, 1);
    assert.equal(concurrent.filter((r) => r.duplicatePrevented).length, 2);

    const replay = await service.createCodOrder(caller, req, '2026-12-27T12:00:05.000Z');
    assert.equal(replay.duplicatePrevented, true);
    assert.equal(replay.order.id, concurrent[0].order.id);
    assert.equal((await db.collection('orders').get()).size, 1);
    const inv = (await db.doc('inventory/prod_tx_1').get()).data()!;
    assert.equal(inv.reservedQty, 1);
    const sanitized = sanitizeCustomerOrderResponse(replay.order);
    assert.equal('supplierCostPaisa' in sanitized, false);
    assert.equal(sanitized.amountDueNowPaisa, 0);
  });

  it('Scenario 4: same idempotency key with different payload -> rejected with ConflictError', async () => {
    await seedBase(db, 5);
    const caller = { uid: 'cust_tamper', emailVerified: true, isAdmin: false };
    await service.createCodOrder(
      caller,
      makeOrderReq({ idempotencyKey: 'idem-conflict', items: [{ productId: 'prod_tx_1', quantity: 1 }] }),
      '2026-12-27T12:00:00.000Z'
    );
    await assert.rejects(
      () =>
        service.createCodOrder(
          caller,
          makeOrderReq({ idempotencyKey: 'idem-conflict', items: [{ productId: 'prod_tx_1', quantity: 2 }] }),
          '2026-12-27T12:00:01.000Z'
        ),
      /different order payload/i
    );
    assert.equal((await db.collection('orders').get()).size, 1);
  });

  it('Scenario 5: concurrent limited-coupon redemption (usageLimit=1) -> 1 winner, usedCount=1', async () => {
    await seedBase(db, 5);
    await db.doc('coupons/ONEONLY').set({
      id: 'ONEONLY',
      code: 'ONEONLY',
      type: 'fixed',
      value: 100,
      minSubtotal: 0,
      usageLimit: 1,
      isActive: true,
      expiresAt: '2099-12-31T23:59:59.000Z',
    });
    await db.doc('couponUsage/ONEONLY').set({
      code: 'ONEONLY',
      usedCount: 0,
      updatedAt: '2026-12-27T12:00:00.000Z',
    });
    const results = await Promise.allSettled([
      service.createCodOrder(
        { uid: 'cust_c1', emailVerified: true, isAdmin: false },
        makeOrderReq({ couponCode: 'ONEONLY', idempotencyKey: 'idem-cpn-1' }),
        '2026-12-27T12:00:00.000Z'
      ),
      service.createCodOrder(
        { uid: 'cust_c2', emailVerified: true, isAdmin: false },
        makeOrderReq({ couponCode: 'ONEONLY', idempotencyKey: 'idem-cpn-2' }),
        '2026-12-27T12:00:00.000Z'
      ),
    ]);
    assert.equal(results.filter((r) => r.status === 'fulfilled').length, 1);
    assert.equal(results.filter((r) => r.status === 'rejected').length, 1);
    const usage = (await db.doc('couponUsage/ONEONLY').get()).data()!;
    assert.equal(usage.usedCount, 1);
  });

  it('Scenario 6: concurrent cancellation attempts -> inventory & coupon released exactly once, never negative', async () => {
    await seedBase(db, 3);
    await db.doc('coupons/RELONE').set({
      id: 'RELONE',
      code: 'RELONE',
      type: 'fixed',
      value: 50,
      minSubtotal: 0,
      usageLimit: 5,
      isActive: true,
    });
    await db.doc('couponUsage/RELONE').set({
      code: 'RELONE',
      usedCount: 0,
      updatedAt: '2026-12-27T12:00:00.000Z',
    });
    const caller = { uid: 'cust_cancel', emailVerified: true, isAdmin: false };
    const created = await service.createCodOrder(
      caller,
      makeOrderReq({ couponCode: 'RELONE', idempotencyKey: 'idem-cancel-1' }),
      '2026-12-27T12:00:00.000Z'
    );
    const results = await Promise.allSettled([
      service.transitionStatus({
        actor: caller,
        orderId: created.order.id,
        nextStatus: 'cancelled',
        nowIso: '2026-12-27T12:05:00.000Z',
      }),
      service.transitionStatus({
        actor: caller,
        orderId: created.order.id,
        nextStatus: 'cancelled',
        nowIso: '2026-12-27T12:05:00.000Z',
      }),
    ]);
    assert.equal(results.filter((r) => r.status === 'fulfilled').length, 1);
    assert.equal(results.filter((r) => r.status === 'rejected').length, 1);
    const inv = (await db.doc('inventory/prod_tx_1').get()).data()!;
    assert.equal(inv.reservedQty, 0);
    assert.equal(inv.availableQty, 3);
    const usage = (await db.doc('couponUsage/RELONE').get()).data()!;
    assert.equal(usage.usedCount, 0);
  });

  it('Scenario 7: concurrent return completion attempts -> check single refund & flag non-tx race honestly', async () => {
    await seedBase(db, 3);
    const buyer = { uid: 'cust_ret', emailVerified: true, isAdmin: false };
    const admin = { uid: 'adm_ret', emailVerified: true, isAdmin: true };
    const created = await service.createCodOrder(
      buyer,
      makeOrderReq({ idempotencyKey: 'idem-ret-1' }),
      '2026-12-27T12:00:00.000Z'
    );
    await service.transitionStatus({ actor: admin, orderId: created.order.id, nextStatus: 'confirmed', nowIso: '2026-12-27T12:01:00.000Z' });
    await service.transitionStatus({ actor: admin, orderId: created.order.id, nextStatus: 'processing', nowIso: '2026-12-27T12:02:00.000Z' });
    await service.transitionStatus({ actor: admin, orderId: created.order.id, nextStatus: 'packed', nowIso: '2026-12-27T12:03:00.000Z' });
    await service.transitionStatus({ actor: admin, orderId: created.order.id, nextStatus: 'shipped', nowIso: '2026-12-27T12:04:00.000Z' });
    await service.transitionStatus({ actor: admin, orderId: created.order.id, nextStatus: 'delivered', markCodCollected: true, nowIso: '2026-12-27T12:05:00.000Z' });
    await service.updateManualFulfillment({
      admin,
      orderId: created.order.id,
      supplierId: 'manual',
      dispatchStatus: 'dispatched',
      deliveryStatus: 'delivered',
      nowIso: '2026-12-27T12:05:00.000Z',
    });
    const reqRet = await service.requestOrderReturn({
      actor: buyer,
      orderId: created.order.id,
      reason: 'Wrong size received in emulator test',
      returnWindowDays: 7,
      idempotencyKey: 'retk1',
      nowIso: '2026-12-27T12:06:00.000Z',
    });

    const concurrentRes = await Promise.allSettled([
      service.resolveReturnRequest({
        admin,
        returnId: reqRet.returnRequest.id,
        orderId: created.order.id,
        decision: 'completed',
        refundStatus: 'processed_manual',
        approvedRefundPaisa: 56000,
        returnDeliveryCostPaisa: 6000,
        nowIso: '2026-12-27T12:10:00.000Z',
      }),
      service.resolveReturnRequest({
        admin,
        returnId: reqRet.returnRequest.id,
        orderId: created.order.id,
        decision: 'completed',
        refundStatus: 'processed_manual',
        approvedRefundPaisa: 56000,
        returnDeliveryCostPaisa: 6000,
        nowIso: '2026-12-27T12:10:00.000Z',
      }),
    ]);

    const adjs = (await db.collection('financialAdjustments').get()).docs.map((d) => d.data());
    const refundAdjs = adjs.filter((a) => a.type === 'refund');
    const retFeeAdjs = adjs.filter((a) => a.type === 'return_delivery_cost');
    // Document exact adjustment counts (deterministic adjustmentId prevents duplicate docs).
    assert.equal(refundAdjs.length, 1, `Expected 1 refund adjustment doc, got ${refundAdjs.length}`);
    assert.equal(retFeeAdjs.length, 1, `Expected 1 return fee adjustment doc, got ${retFeeAdjs.length}`);
    const snap = (await db.doc(`orderFinancialSnapshots/${created.order.id}`).get()).data()!;
    assert.equal(snap.refundAmountPaisa, 56000);
    assert.equal(snap.returnChargePaisa, 6000);
    assert.ok(concurrentRes.some((r) => r.status === 'fulfilled'));
  });

  it('Scenario 8: transaction failure before commit -> zero partial writes persisted', async () => {
    await seedBase(db, 3);
    await assert.rejects(
      () =>
        txAdapter.runTransaction(async (tx) => {
          const inv = await tx.getInventory('prod_tx_1');
          assert.ok(inv);
          await tx.setInventory({ ...inv, reservedQty: 1, availableQty: 2 });
          await tx.setOrder({
            id: 'ord_abort_test',
            orderNumber: 'BM-ABORT-1',
            ownerId: 'cust_abort',
            customerName: 'Abort Test',
            mobile: '01700000000',
            address: { division: 'Dhaka', district: 'Dhaka', upazila: 'Mirpur', fullAddress: 'Test' },
            deliveryZone: 'inside-dhaka',
            pricingSnapshot: {
              currency: 'BDT',
              items: [],
              subtotalPaisa: 0,
              discountPaisa: 0,
              deliveryChargePaisa: 0,
              totalPaisa: 0,
              amountDueNowPaisa: 0,
              codPayableOnDeliveryPaisa: 0,
              deliveryZone: 'inside-dhaka',
              freeDeliveryApplied: false,
              calculatedAt: '2026-12-27T12:00:00.000Z',
              version: 1,
            },
            subtotal: 0,
            discountAmount: 0,
            deliveryCharge: 0,
            total: 0,
            paymentMethod: 'COD',
            paymentStatus: 'unpaid_cod_pending',
            amountDueNowPaisa: 0,
            codPayableOnDeliveryPaisa: 0,
            canonicalStatus: 'pending',
            status: 'pending_manual_review',
            supplierSyncStatus: 'manual_required',
            idempotencyKey: 'idem-abort',
            createdAt: '2026-12-27T12:00:00.000Z',
            updatedAt: '2026-12-27T12:00:00.000Z',
          });
          throw new Error('Simulated pre-commit failure');
        }),
      /Simulated pre-commit failure/
    );
    const inv = (await db.doc('inventory/prod_tx_1').get()).data()!;
    assert.equal(inv.reservedQty, 0);
    assert.equal((await db.doc('orders/ord_abort_test').get()).exists, false);
  });

  it('Scenario 9: transaction failure during retry -> retries on ABORTED and commits cleanly', async () => {
    await seedBase(db, 3);
    let attempts = 0;
    const out = await txAdapter.runTransaction(async (tx) => {
      attempts++;
      const inv = await tx.getInventory('prod_tx_1');
      assert.ok(inv);
      if (attempts === 1) {
        const aborted = Object.assign(new Error('Simulated gRPC ABORTED contention'), { code: 10 });
        throw aborted;
      }
      await tx.setInventory({ ...inv, reservedQty: 1, availableQty: 2 });
      return { attempts };
    });
    assert.equal(out.attempts, 2, `Expected Firestore SDK to retry once after ABORTED, got ${out.attempts}`);
    const inv = (await db.doc('inventory/prod_tx_1').get()).data()!;
    assert.equal(inv.reservedQty, 1);
    assert.equal(inv.availableQty, 2);
  });

  it('Scenario 11: transactional return completion with atomic restock, auth guards & missing snapshot/inventory rollback', async () => {
    await seedBase(db, 3);
    const buyer = { uid: 'cust_rt2', emailVerified: true, isAdmin: false };
    const admin = { uid: 'adm_rt2', emailVerified: true, isAdmin: true };
    const created = await service.createCodOrder(
      buyer,
      makeOrderReq({ idempotencyKey: 'idem-rt2-1' }),
      '2026-12-27T12:00:00.000Z'
    );
    await service.transitionStatus({ actor: admin, orderId: created.order.id, nextStatus: 'confirmed', nowIso: '2026-12-27T12:01:00.000Z' });
    await service.transitionStatus({ actor: admin, orderId: created.order.id, nextStatus: 'processing', nowIso: '2026-12-27T12:02:00.000Z' });
    await service.transitionStatus({ actor: admin, orderId: created.order.id, nextStatus: 'packed', nowIso: '2026-12-27T12:03:00.000Z' });
    await service.transitionStatus({ actor: admin, orderId: created.order.id, nextStatus: 'shipped', nowIso: '2026-12-27T12:04:00.000Z' });
    await service.transitionStatus({ actor: admin, orderId: created.order.id, nextStatus: 'delivered', markCodCollected: true, nowIso: '2026-12-27T12:05:00.000Z' });
    await service.updateManualFulfillment({
      admin,
      orderId: created.order.id,
      supplierId: 'manual',
      dispatchStatus: 'dispatched',
      deliveryStatus: 'delivered',
      nowIso: '2026-12-27T12:05:00.000Z',
    });
    const ret = await service.requestOrderReturn({
      actor: buyer,
      orderId: created.order.id,
      reason: 'Defective item for atomic restock test',
      returnWindowDays: 7,
      idempotencyKey: 'rt2k',
      nowIso: '2026-12-27T12:06:00.000Z',
    });

    // Unauthorized customer rejected
    await assert.rejects(
      () =>
        service.resolveReturnRequest({
          admin: buyer,
          returnId: ret.returnRequest.id,
          orderId: created.order.id,
          decision: 'completed',
          refundStatus: 'processed_manual',
          approvedRefundPaisa: 56000,
        }),
      /enabled admins/i
    );

    // Concurrent completion with atomic restock -> restocks exactly once
    const both = await Promise.all([
      service.resolveReturnRequest({
        admin,
        returnId: ret.returnRequest.id,
        orderId: created.order.id,
        decision: 'completed',
        refundStatus: 'processed_manual',
        approvedRefundPaisa: 56000,
        returnDeliveryCostPaisa: 7000,
        restockItems: true,
        nowIso: '2026-12-27T12:10:00.000Z',
      }),
      service.resolveReturnRequest({
        admin,
        returnId: ret.returnRequest.id,
        orderId: created.order.id,
        decision: 'completed',
        refundStatus: 'processed_manual',
        approvedRefundPaisa: 56000,
        returnDeliveryCostPaisa: 7000,
        restockItems: true,
        nowIso: '2026-12-27T12:10:00.000Z',
      }),
    ]);
    assert.equal(both.filter((r) => r.duplicatePrevented === true).length, 1);
    assert.equal(both.filter((r) => r.duplicatePrevented === false).length, 1);
    const inv = (await db.doc('inventory/prod_tx_1').get()).data()!;
    assert.equal(inv.onHandQty, 4); // 3 + 1 restocked exactly once
    const restockMoves = (await db.collection('inventoryMovements').get()).docs
      .map((d) => d.data())
      .filter((m) => m.type === 'return_restock');
    assert.equal(restockMoves.length, 1);

    // Missing financial snapshot rollback check (no partial return completion)
    const buyer2 = { uid: 'cust_nosnap', emailVerified: true, isAdmin: false };
    const created2 = await service.createCodOrder(
      buyer2,
      makeOrderReq({ idempotencyKey: 'idem-nosnap-1' }),
      '2026-12-27T12:11:00.000Z'
    );
    await service.transitionStatus({ actor: admin, orderId: created2.order.id, nextStatus: 'confirmed', nowIso: '2026-12-27T12:12:00.000Z' });
    await service.transitionStatus({ actor: admin, orderId: created2.order.id, nextStatus: 'processing', nowIso: '2026-12-27T12:13:00.000Z' });
    await service.transitionStatus({ actor: admin, orderId: created2.order.id, nextStatus: 'packed', nowIso: '2026-12-27T12:14:00.000Z' });
    await service.transitionStatus({ actor: admin, orderId: created2.order.id, nextStatus: 'shipped', nowIso: '2026-12-27T12:15:00.000Z' });
    await service.transitionStatus({ actor: admin, orderId: created2.order.id, nextStatus: 'delivered', markCodCollected: true, nowIso: '2026-12-27T12:16:00.000Z' });
    await service.updateManualFulfillment({
      admin,
      orderId: created2.order.id,
      supplierId: 'manual',
      dispatchStatus: 'dispatched',
      deliveryStatus: 'delivered',
      nowIso: '2026-12-27T12:16:00.000Z',
    });
    const ret2 = await service.requestOrderReturn({
      actor: buyer2,
      orderId: created2.order.id,
      reason: 'Missing snapshot rollback test',
      returnWindowDays: 7,
      idempotencyKey: 'nosnapk',
      nowIso: '2026-12-27T12:17:00.000Z',
    });
    await db.doc(`orderFinancialSnapshots/${created2.order.id}`).delete();
    await assert.rejects(
      () =>
        service.resolveReturnRequest({
          admin,
          returnId: ret2.returnRequest.id,
          orderId: created2.order.id,
          decision: 'completed',
          refundStatus: 'processed_manual',
          approvedRefundPaisa: 56000,
        }),
      /Financial snapshot not found/i
    );
    assert.equal((await db.doc(`returnRequests/${ret2.returnRequest.id}`).get()).data()!.status, 'requested');
  });

  it('Scenario 12: idempotent reservation expiry cleanup releases expired holds only', async () => {
    await seedBase(db, 3);
    const invSvc = new InventoryService(
      {
        async runTransaction(fn) {
          return txAdapter.runTransaction((tx) =>
            fn({
              getInventory: tx.getInventory,
              setInventory: tx.setInventory,
              getReservation: tx.getReservation,
              setReservation: tx.setReservation,
              setMovement: tx.setMovement,
            })
          );
        },
      },
      { reservationEnabled: () => true, ttlMinutes: 10 }
    );
    await invSvc.reserveForOrder({
      orderId: 'ord_exp_1',
      idempotencyKey: 'exp1',
      items: [{ productId: 'prod_tx_1', quantity: 2 }],
      actorId: 'sys',
      nowIso: '2026-12-27T12:00:00.000Z',
    });
    await invSvc.reserveForOrder({
      orderId: 'ord_live_1',
      idempotencyKey: 'live1',
      items: [{ productId: 'prod_tx_1', quantity: 1 }],
      actorId: 'sys',
      nowIso: '2026-12-27T12:09:00.000Z',
    });
    const run1 = await invSvc.expireStaleReservations({
      reservationIds: ['res_ord_exp_1', 'res_ord_live_1'],
      actorId: 'cleanup_job',
      nowIso: '2026-12-27T12:15:00.000Z',
    });
    assert.equal(run1.expired, 1);
    assert.equal(run1.skipped, 1);
    const run2 = await invSvc.expireStaleReservations({
      reservationIds: ['res_ord_exp_1', 'res_ord_live_1'],
      actorId: 'cleanup_job',
      nowIso: '2026-12-27T12:15:00.000Z',
    });
    assert.equal(run2.expired, 0);
    assert.equal(run2.skipped, 2);
    const inv = (await db.doc('inventory/prod_tx_1').get()).data()!;
    assert.equal(inv.reservedQty, 1);
    assert.equal(inv.availableQty, 2);
  });
});

describe('Isolated Auth + Firestore Emulator E2E (Module 6 — NOT real Google OAuth)', () => {
  let adminHandle: ReturnType<typeof initializeFirebaseAdmin>;
  let authDeps: ReturnType<typeof createLiveAuthDeps>;
  let testEnv: RulesTestEnvironment;

  before(async () => {
    assert.ok(process.env.FIREBASE_AUTH_EMULATOR_HOST, 'FIREBASE_AUTH_EMULATOR_HOST must be set');
    assert.ok(process.env.FIRESTORE_EMULATOR_HOST, 'FIRESTORE_EMULATOR_HOST must be set');
    resetFirebaseAdminCacheForTests();
    adminHandle = initializeFirebaseAdmin({
      nodeEnv: 'test',
      firebaseProjectId: PROJECT_ID,
      firestoreDatabaseId: '(default)',
      allowDefaultDatabase: true,
      useEmulators: true,
      logLevel: 'error',
      allowedOrigins: [],
      featureFlags: { ...DEFAULT_FEATURE_FLAGS },
      reservationTtlMinutes: 30,
    });
    authDeps = createLiveAuthDeps(adminHandle);
    testEnv = await initializeTestEnvironment({
      projectId: PROJECT_ID,
      firestore: {
        rules: readFileSync(resolve('PROPOSED_commerce_batch01_firestore.rules'), 'utf8'),
      },
    });
  });

  after(async () => {
    await testEnv.cleanup();
  });

  async function mintEmulatorIdToken(uid: string): Promise<string> {
    const customToken = await adminHandle.auth.createCustomToken(uid);
    const host = process.env.FIREBASE_AUTH_EMULATOR_HOST!;
    const res = await fetch(
      `http://${host}/identitytoolkit.googleapis.com/v1/accounts:signInWithCustomToken?key=demo-api-key`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: customToken, returnSecureToken: true }),
      }
    );
    assert.equal(res.ok, true, `Auth emulator token exchange failed: ${res.status}`);
    const body = (await res.json()) as { idToken: string };
    return body.idToken;
  }

  it('verifies customer, disabled admin, and enabled admin tokens end-to-end via Auth Emulator', async () => {
    await clearAll(adminHandle.db);
    await adminHandle.auth.createUser({ uid: 'e2e_cust_a', email: 'cust-a@demo.local', emailVerified: true }).catch(() => {});
    await adminHandle.auth.createUser({ uid: 'e2e_admin_disabled', email: 'disabled@demo.local', emailVerified: true }).catch(() => {});
    await adminHandle.auth.createUser({ uid: 'e2e_admin_enabled', email: 'enabled@demo.local', emailVerified: true }).catch(() => {});

    await adminHandle.db.doc('admins/e2e_admin_disabled').set({ enabled: false });
    await adminHandle.db.doc('admins/e2e_admin_enabled').set({ enabled: true });

    const custToken = await mintEmulatorIdToken('e2e_cust_a');
    const disabledAdminToken = await mintEmulatorIdToken('e2e_admin_disabled');
    const enabledAdminToken = await mintEmulatorIdToken('e2e_admin_enabled');

    const custId = await verifyCallerIdentity(`Bearer ${custToken}`, authDeps);
    assert.equal(custId.uid, 'e2e_cust_a');
    assert.equal(custId.isAdmin, false);
    await assert.rejects(() => requireEnabledAdmin(`Bearer ${custToken}`, authDeps), /enabled admin/);

    const disId = await verifyCallerIdentity(`Bearer ${disabledAdminToken}`, authDeps);
    assert.equal(disId.isAdmin, false);
    await assert.rejects(() => requireEnabledAdmin(`Bearer ${disabledAdminToken}`, authDeps), /enabled admin/);

    const admId = await requireEnabledAdmin(`Bearer ${enabledAdminToken}`, authDeps);
    assert.equal(admId.uid, 'e2e_admin_enabled');
    assert.equal(admId.isAdmin, true);

    await assert.rejects(() => verifyCallerIdentity('Bearer invalid-token-12345678901234', authDeps), /Invalid or expired/);
  });

  it('enforces order isolation, supplier cost privacy & empirically verifies fetchPublicProducts query compatibility', async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const sdb = ctx.firestore();
      await sdb.doc('orders/ord_owner_a').set({ ownerId: 'e2e_cust_a', total: 560 });
      await sdb.doc('orders/ord_owner_b').set({ ownerId: 'e2e_cust_b', total: 700 });
      await sdb.doc('productSupplierMappings/p1').set({ supplierCostPaisa: 30000 });
      await sdb.doc('orderFinancialSnapshots/ord_owner_a').set({ estimatedProfitPaisa: 20000 });
      await sdb.doc('products/p_active').set({ name: 'Active', status: 'active', isArchived: false });
      await sdb.doc('products/p_oos').set({ name: 'OOS', status: 'out_of_stock', isArchived: false });
      await sdb.doc('products/p_draft_unarchived').set({ name: 'Draft', status: 'draft', isArchived: false });
      await sdb.doc('products/p_legacy_nostatus').set({ name: 'Legacy', isArchived: false });
    });

    const custADb = testEnv.authenticatedContext('e2e_cust_a', { email_verified: true }).firestore();
    const otherOrderRead = await custADb.doc('orders/ord_owner_b').get().then(() => 'ALLOWED', (e) => e.code);
    assert.equal(otherOrderRead, 'permission-denied');
    const costRead = await custADb.doc('productSupplierMappings/p1').get().then(() => 'ALLOWED', (e) => e.code);
    assert.equal(costRead, 'permission-denied');
    const finRead = await custADb.doc('orderFinancialSnapshots/ord_owner_a').get().then(() => 'ALLOWED', (e) => e.code);
    assert.equal(finRead, 'permission-denied');

    // Old bypass query where('isArchived', '==', false) MUST now be denied under hardened PROPOSED rules
    const bypassQueryRes = await getDocs(
      query(collection(custADb, 'products'), where('isArchived', '==', false), limit(120))
    ).then(
      (snap) => ({ status: 'ALLOWED' as const, count: snap.size, ids: snap.docs.map((d) => d.id) }),
      (err) => ({ status: 'DENIED' as const, code: err.code })
    );
    assert.equal(bypassQueryRes.status, 'DENIED', `Expected old bypass query to be DENIED, got ${JSON.stringify(bypassQueryRes)}`);

    // Hardened shared query returns ONLY active and out_of_stock products
    const hardenedSnap = await getDocs(
      query(
        collection(custADb, 'products'),
        where('isArchived', '==', false),
        where('status', 'in', ['active', 'out_of_stock']),
        limit(120)
      )
    );
    assert.deepEqual(hardenedSnap.docs.map((d) => d.id).sort(), ['p_active', 'p_oos']);

    // Direct gets on draft and missing-status legacy doc MUST be denied
    const draftGetRes = await custADb.doc('products/p_draft_unarchived').get().then(() => 'ALLOWED', (e) => e.code);
    const legacyGetRes = await custADb.doc('products/p_legacy_nostatus').get().then(() => 'ALLOWED', (e) => e.code);
    assert.equal(draftGetRes, 'permission-denied');
    assert.equal(legacyGetRes, 'permission-denied');
  });
});
