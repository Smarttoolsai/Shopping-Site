import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type {
  CouponItem,
  FinancialAdjustmentRecord,
  FulfillmentRecord,
  InventoryMovementRecord,
  InventoryRecord,
  OrderEventRecord,
  OrderFinancialSnapshot,
  ProductSupplierMappingRecord,
  PublicProduct,
  ReturnRequestRecord,
  StockReservationRecord,
} from '../../src/types/commerce';
import { DEFAULT_DELIVERY_CHARGE_CONFIG } from '../../src/utils/deliveryPricing';
import { bdtToPaisa } from '../../src/utils/money';
import { buildInventoryRecord } from '../../src/utils/inventoryEngine';
import {
  ConflictError,
  FeatureDisabledError,
  ForbiddenError,
  toSafeErrorResponse,
  UnauthorizedError,
  ValidationError,
} from './errors';
import { loadServerBackendConfig } from './config';
import { redactSensitiveData } from './logger';
import { validateCodOrderRequest, validatePricingQuoteRequest } from './validation';
import {
  initializeFirebaseAdmin,
  requireEnabledAdmin,
  resetFirebaseAdminCacheForTests,
  verifyCallerIdentity,
  type AuthVerificationDeps,
  type VerifiedCallerIdentity,
} from './firebaseAdmin';
import { PricingService } from '../services/commerce/PricingService';
import { InventoryService, type InventoryStoreAdapter } from '../services/commerce/InventoryService';
import {
  computeOrderPayloadHash,
  OrderProcessingService,
  type IdempotencyRecord,
  type OrderStoreRepository,
  type ServerOrderRecord,
} from '../services/commerce/OrderProcessingService';
import { prepareSupplierOrderPayload } from '../services/supplier/SupplierOrderPayloadService';
import { SupplierService } from '../services/supplier/SupplierService';
import { SupplierProductService } from '../services/supplier/SupplierProductService';
import { SupplierOrderService } from '../services/supplier/SupplierOrderService';
import { SupplierStatusService } from '../services/supplier/SupplierStatusService';

const makeProduct = (overrides: Partial<PublicProduct> = {}): PublicProduct => ({
  id: 'prod_1',
  sku: 'BM-P1',
  slug: 'cotton-punjabi',
  name: 'Cotton Punjabi',
  categorySlug: 'fashion',
  categoryName: 'Fashion',
  subcategory: 'Punjabi',
  brand: 'BazarMart',
  description: 'Breathable cotton punjabi',
  sellingPrice: 1200,
  stock: 10,
  isSampleData: false,
  isArchived: false,
  images: [],
  tags: [],
  features: [],
  specs: [],
  variants: [{ id: 'var_m', type: 'size', label: 'M', value: 'M' }],
  deliveryEstimateDhaka: '1-3 days',
  deliveryEstimateOutside: '3-5 days',
  returnWindowDays: 7,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  ...overrides,
});

function createInMemoryInventoryStore(initial: InventoryRecord[]): InventoryStoreAdapter {
  const inventory = new Map(initial.map((r) => [r.productId, { ...r }]));
  const reservations = new Map<string, StockReservationRecord>();
  const movements = new Map<string, InventoryMovementRecord>();
  return {
    async runTransaction(fn) {
      return fn({
        getInventory: async (id) => (inventory.get(id) ? { ...inventory.get(id)! } : null),
        setInventory: async (rec) => { inventory.set(rec.productId, { ...rec }); },
        getReservation: async (id) => (reservations.get(id) ? { ...reservations.get(id)! } : null),
        setReservation: async (rec) => { reservations.set(rec.id, { ...rec }); },
        setMovement: async (rec) => { movements.set(rec.id, { ...rec }); },
      });
    },
  };
}

function createInMemoryOrderRepo(mappings: ProductSupplierMappingRecord[] = []): OrderStoreRepository & {
  events: OrderEventRecord[];
  idempotencyMap: Map<string, IdempotencyRecord>;
  failNextSnapshotSave: boolean;
} {
  const idem = new Map<string, string>();
  const idemRecords = new Map<string, IdempotencyRecord>();
  const orders = new Map<string, ServerOrderRecord>();
  const maps = new Map(mappings.map((m) => [m.localProductId, m]));
  const fin = new Map<string, OrderFinancialSnapshot>();
  const ful = new Map<string, FulfillmentRecord>();
  const evts = new Map<string, OrderEventRecord>();
  const eventList: OrderEventRecord[] = [];
  const adjs = new Map<string, FinancialAdjustmentRecord>();
  const returns = new Map<string, ReturnRequestRecord>();

  const repo = {
    events: eventList,
    idempotencyMap: idemRecords,
    failNextSnapshotSave: false,
    getIdempotencyOrderId: async (uid: string, key: string) => idem.get(`${uid}:${key}`) || null,
    saveIdempotency: async (uid: string, key: string, orderId: string) => { idem.set(`${uid}:${key}`, orderId); },
    getIdempotencyRecord: async (uid: string, key: string) => idemRecords.get(`${uid}:${key}`) || null,
    saveIdempotencyRecord: async (uid: string, key: string, rec: IdempotencyRecord) => { idemRecords.set(`${uid}:${key}`, rec); },
    getOrder: async (id: string) => orders.get(id) || null,
    saveOrder: async (order: ServerOrderRecord) => { orders.set(order.id, order); },
    getMapping: async (id: string) => maps.get(id) || null,
    getLegacySupplierCostBdt: async () => null,
    getFinancialSnapshot: async (id: string) => fin.get(id) || null,
    saveFinancialSnapshot: async (s: OrderFinancialSnapshot) => {
      if (repo.failNextSnapshotSave) {
        repo.failNextSnapshotSave = false;
        throw new Error('simulated transient snapshot write failure');
      }
      fin.set(s.orderId, s);
    },
    getFulfillment: async (id: string) => ful.get(id) || null,
    saveFulfillment: async (r: FulfillmentRecord) => { ful.set(r.orderId, r); },
    getEvent: async (id: string) => evts.get(id) || null,
    saveEvent: async (e: OrderEventRecord) => {
      evts.set(e.id, e);
      eventList.push(e);
    },
    getAdjustment: async (id: string) => adjs.get(id) || null,
    saveAdjustment: async (a: FinancialAdjustmentRecord) => { adjs.set(a.id, a); },
    getReturnRequest: async (id: string) => returns.get(id) || null,
    saveReturnRequest: async (r: ReturnRequestRecord) => { returns.set(r.id, r); },
  };
  return repo;
}

describe('backend validation, errors & logger PII redaction', () => {
  it('rejects client-supplied financial/status fields in quote and order payloads', () => {
    assert.throws(
      () =>
        validatePricingQuoteRequest({
          items: [{ productId: 'prod_1', quantity: 1 }],
          deliveryZone: 'inside-dhaka',
          total: 1,
        }),
      ValidationError
    );
    assert.throws(
      () =>
        validateCodOrderRequest({
          items: [{ productId: 'prod_1', quantity: 1 }],
          deliveryZone: 'inside-dhaka',
          customerName: 'Rahim',
          mobile: '01712345678',
          address: {
            division: 'Dhaka',
            district: 'Dhaka',
            upazila: 'Mirpur',
            fullAddress: 'House 12, Road 4, Mirpur',
          },
          idempotencyKey: 'idem_key_12345',
          paymentStatus: 'paid',
        }),
      ValidationError
    );
  });

  it('normalizes valid Bangladesh COD order requests safely', () => {
    const valid = validateCodOrderRequest({
      items: [{ productId: 'prod_1', variantId: 'var_m', quantity: 2 }],
      deliveryZone: 'outside-dhaka',
      couponCode: 'save10',
      customerName: 'Karim Uddin',
      mobile: '+8801712345678',
      address: {
        division: 'Chattogram',
        district: 'Chattogram',
        upazila: 'Pahartali',
        fullAddress: 'Road 7, Block B, Pahartali',
      },
      idempotencyKey: 'idem_valid_123456',
    });
    assert.equal(valid.mobile, '01712345678');
    assert.equal(valid.couponCode, 'SAVE10');
  });

  it('converts internal errors safely without leaking stack traces', () => {
    const res = toSafeErrorResponse(new Error('sensitive internal db error'));
    assert.equal(res.statusCode, 500);
    assert.equal(res.body.error.message.includes('sensitive'), false);
    const fd = toSafeErrorResponse(new FeatureDisabledError('secureCheckoutEnabled'));
    assert.equal(fd.statusCode, 503);
  });

  it('redacts sensitive secrets and PII fields in structured logs', () => {
    const sanitized = redactSensitiveData({
      mobile: '01712345678',
      apiSecret: 'super-secret',
      authorization: 'Bearer abc',
      orderId: 'ord_1',
    }) as Record<string, unknown>;
    assert.equal(sanitized.mobile, '[REDACTED]');
    assert.equal(sanitized.apiSecret, '[REDACTED]');
    assert.equal(sanitized.authorization, '[REDACTED]');
    assert.equal(sanitized.orderId, 'ord_1');
  });
});

describe('firebaseAdmin auth guards (Google + manual enabled admin)', () => {
  const token = 'a'.repeat(40);
  const makeDeps = (
    emailVerified: boolean,
    provider: string,
    adminDoc: { exists: boolean; data?: Record<string, unknown> }
  ): AuthVerificationDeps => ({
    verifyIdToken: async () => ({
      uid: 'uid_test_1',
      email: 'admin@bazarmartbd.com',
      email_verified: emailVerified,
      firebase: { sign_in_provider: provider },
    }),
    getAdminDoc: async () => adminDoc,
  });

  it('allows enabled Google admin AND enabled unverified manual email/password admin identically', async () => {
    const googleAdmin = await requireEnabledAdmin(
      `Bearer ${token}`,
      makeDeps(true, 'google.com', { exists: true, data: { enabled: true } })
    );
    const manualAdmin = await requireEnabledAdmin(
      `Bearer ${token}`,
      makeDeps(false, 'password', { exists: true, data: { enabled: true } })
    );
    assert.equal(googleAdmin.isAdmin, true);
    assert.equal(manualAdmin.isAdmin, true);
  });

  it('rejects disabled admin, string "true" admin, missing token, and unverified customer', async () => {
    await assert.rejects(
      () => requireEnabledAdmin(undefined, makeDeps(true, 'google.com', { exists: true, data: { enabled: true } })),
      UnauthorizedError
    );
    await assert.rejects(
      () => requireEnabledAdmin(`Bearer ${token}`, makeDeps(true, 'password', { exists: true, data: { enabled: false } })),
      ForbiddenError
    );
    await assert.rejects(
      () => requireEnabledAdmin(`Bearer ${token}`, makeDeps(true, 'password', { exists: true, data: { enabled: 'true' } })),
      ForbiddenError
    );
    await assert.rejects(
      () =>
        verifyCallerIdentity(
          `Bearer ${token}`,
          makeDeps(false, 'password', { exists: false }),
          { requireVerifiedEmail: true }
        ),
      ForbiddenError
    );
  });

  it('refuses missing or (default) Firestore database ID unless explicitly allowed', () => {
    resetFirebaseAdminCacheForTests();
    const baseCfg = loadServerBackendConfig({
      FIREBASE_PROJECT_ID: 'gen-lang-client-0683149712',
    } as NodeJS.ProcessEnv);
    assert.ok(baseCfg.firestoreDatabaseId.length > 0);
    assert.notEqual(baseCfg.firestoreDatabaseId, '(default)');

    assert.throws(
      () => initializeFirebaseAdmin({ ...baseCfg, firestoreDatabaseId: '', allowDefaultDatabase: false }),
      /Named Firestore database ID is required/
    );
    assert.throws(
      () => initializeFirebaseAdmin({ ...baseCfg, firestoreDatabaseId: '(default)', allowDefaultDatabase: false }),
      /Silent fallback to \(default\)/
    );
  });
});

describe('PricingService (authoritative paisa quote + COD zero upfront)', () => {
  it('computes exact coupon + delivery charge and enforces 0 upfront COD', async () => {
    const coupon: CouponItem = {
      id: 'c1',
      code: 'SAVE10',
      type: 'percent',
      value: 10,
      maxDiscount: 200,
      minSubtotal: 500,
      description: '10% off',
      badgeText: '10%',
      isActive: true,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    };
    const svc = new PricingService({
      getProductById: async (id) => (id === 'prod_1' ? makeProduct() : null),
      getCouponByCode: async (code) => (code === 'SAVE10' ? coupon : null),
      getDeliveryConfig: async () => DEFAULT_DELIVERY_CHARGE_CONFIG,
    });
    const quote = await svc.calculateQuote(
      { items: [{ productId: 'prod_1', variantId: 'var_m', quantity: 2 }], deliveryZone: 'inside-dhaka', couponCode: 'SAVE10' },
      '2026-05-01T00:00:00.000Z'
    );
    assert.equal(quote.subtotalPaisa, 240000);
    assert.equal(quote.discountPaisa, 20000); // capped by maxDiscount=200
    assert.equal(quote.deliveryChargePaisa, 7000);
    assert.equal(quote.totalPaisa, 227000);
    assert.equal(quote.amountDueNowPaisa, 0);
    assert.equal(quote.codPayableOnDeliveryPaisa, 227000);
  });

  it('rejects insufficient stock and invalid variants', async () => {
    const svc = new PricingService({
      getProductById: async () => makeProduct({ stock: 1 }),
      getCouponByCode: async () => null,
      getDeliveryConfig: async () => DEFAULT_DELIVERY_CHARGE_CONFIG,
    });
    await assert.rejects(
      () => svc.calculateQuote({ items: [{ productId: 'prod_1', quantity: 2 }], deliveryZone: 'inside-dhaka' }),
      ValidationError
    );
    await assert.rejects(
      () => svc.calculateQuote({ items: [{ productId: 'prod_1', variantId: 'var_invalid', quantity: 1 }], deliveryZone: 'inside-dhaka' }),
      ValidationError
    );
  });

  it('rejects inactive variants and exhausted coupon usageLimit', async () => {
    const svc = new PricingService({
      getProductById: async () =>
        makeProduct({
          variants: [{ id: 'var_off', type: 'size', label: 'XL', value: 'XL', active: false }],
        }),
      getCouponByCode: async () => ({
        id: 'c_lim',
        code: 'LIMITED',
        type: 'fixed',
        value: 100,
        minSubtotal: 0,
        description: 'Limited coupon',
        badgeText: '100',
        isActive: true,
        usageLimit: 5,
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      }),
      getCouponUsageCount: async () => 5,
      getDeliveryConfig: async () => DEFAULT_DELIVERY_CHARGE_CONFIG,
    });
    await assert.rejects(
      () => svc.calculateQuote({ items: [{ productId: 'prod_1', variantId: 'var_off', quantity: 1 }], deliveryZone: 'inside-dhaka' }),
      ValidationError
    );
    await assert.rejects(
      () => svc.calculateQuote({ items: [{ productId: 'prod_1', quantity: 1 }], deliveryZone: 'inside-dhaka', couponCode: 'LIMITED' }),
      /usage limit/
    );
  });
});

describe('InventoryService (feature flag + oversell guard + release)', () => {
  it('fails closed when inventoryReservationEnabled is false', async () => {
    const svc = new InventoryService(
      createInMemoryInventoryStore([buildInventoryRecord({ productId: 'prod_1', onHandQty: 5 })]),
      { reservationEnabled: () => false }
    );
    await assert.rejects(
      () =>
        svc.reserveForOrder({
          orderId: 'ord_1',
          idempotencyKey: 'idem_123456',
          items: [{ productId: 'prod_1', quantity: 2 }],
          actorId: 'cust_1',
        }),
      FeatureDisabledError
    );
  });

  it('reserves atomically, blocks oversell, and releases expired reservations cleanly', async () => {
    const store = createInMemoryInventoryStore([
      buildInventoryRecord({ productId: 'prod_1', onHandQty: 5 }),
    ]);
    const svc = new InventoryService(store, { reservationEnabled: () => true, ttlMinutes: 15 });

    const r1 = await svc.reserveForOrder({
      orderId: 'ord_1',
      idempotencyKey: 'idem_111111',
      items: [{ productId: 'prod_1', quantity: 3 }],
      actorId: 'cust_1',
      nowIso: '2026-05-01T10:00:00.000Z',
    });
    assert.equal(r1.status, 'active');

    // Second order asking for 3 more fails (only 2 available)
    await assert.rejects(
      () =>
        svc.reserveForOrder({
          orderId: 'ord_2',
          idempotencyKey: 'idem_222222',
          items: [{ productId: 'prod_1', quantity: 3 }],
          actorId: 'cust_2',
          nowIso: '2026-05-01T10:01:00.000Z',
        }),
      /Insufficient available stock/
    );

    // Not yet expired
    const premature = await svc.releaseReservation({
      reservationId: r1.id,
      reason: 'Cleanup check',
      actorId: 'system',
      expired: true,
      nowIso: '2026-05-01T10:05:00.000Z',
    });
    assert.equal(premature.released, false);

    // Expired release restores availability
    const released = await svc.releaseReservation({
      reservationId: r1.id,
      reason: 'TTL expired',
      actorId: 'system',
      expired: true,
      nowIso: '2026-05-01T10:20:00.000Z',
    });
    assert.equal(released.released, true);
    assert.equal(released.reservation.status, 'expired');
  });

  it('prevents overselling under 10 concurrent reservations for stock=3 and commits active reservations once', async () => {
    const baseStore = createInMemoryInventoryStore([
      buildInventoryRecord({ productId: 'prod_race', onHandQty: 3 }),
    ]);
    // Serialize in-memory transactions to emulate Firestore optimistic locking contention
    let chain = Promise.resolve();
    const atomicStore: InventoryStoreAdapter = {
      runTransaction<T>(fn: Parameters<InventoryStoreAdapter['runTransaction']>[0]): Promise<T> {
        const next = chain.then(() => baseStore.runTransaction(fn)) as Promise<T>;
        chain = next.then(() => undefined, () => undefined);
        return next;
      },
    };
    const svc = new InventoryService(atomicStore, { reservationEnabled: () => true });

    const attempts = await Promise.allSettled(
      Array.from({ length: 10 }, (_, idx) =>
        svc.reserveForOrder({
          orderId: `ord_race_${idx}`,
          idempotencyKey: `idem_race_${idx}`,
          items: [{ productId: 'prod_race', quantity: 1 }],
          actorId: `cust_${idx}`,
        })
      )
    );
    const winners = attempts.filter((r) => r.status === 'fulfilled');
    const losers = attempts.filter((r) => r.status === 'rejected');
    assert.equal(winners.length, 3);
    assert.equal(losers.length, 7);
    assert.ok(losers.every((l) => l.status === 'rejected' && l.reason instanceof ConflictError));

    const firstWinner = (winners[0] as PromiseFulfilledResult<StockReservationRecord>).value;
    const commit1 = await svc.commitReservation({
      reservationId: firstWinner.id,
      reason: 'Dispatched manually',
      actorId: 'admin_1',
    });
    const commit2 = await svc.commitReservation({
      reservationId: firstWinner.id,
      reason: 'Duplicate dispatch click',
      actorId: 'admin_1',
    });
    assert.equal(commit1.committed, true);
    assert.equal(commit1.reservation.status, 'committed');
    assert.equal(commit2.committed, false);
  });
});

describe('OrderProcessingService (COD, idempotency, lifecycle, fulfillment, adjustments)', () => {
  const customer: VerifiedCallerIdentity = { uid: 'cust_1', emailVerified: true, isAdmin: false };
  const admin: VerifiedCallerIdentity = { uid: 'admin_1', emailVerified: false, isAdmin: true };
  const validReq = {
    items: [{ productId: 'prod_1', variantId: 'var_m', quantity: 1 }],
    deliveryZone: 'inside-dhaka' as const,
    customerName: 'Nusrat Jahan',
    mobile: '01712345678',
    address: {
      division: 'Dhaka',
      district: 'Dhaka',
      upazila: 'Dhanmondi',
      fullAddress: 'House 5, Road 10, Dhanmondi',
    },
    idempotencyKey: 'idem_order_001',
  };

  it('returns 503 FeatureDisabledError when secureCheckoutEnabled is false', async () => {
    const pricing = new PricingService({
      getProductById: async () => makeProduct(),
      getCouponByCode: async () => null,
      getDeliveryConfig: async () => DEFAULT_DELIVERY_CHARGE_CONFIG,
    });
    const svc = new OrderProcessingService(createInMemoryOrderRepo(), pricing, {
      secureCheckoutEnabled: () => false,
    });
    await assert.rejects(() => svc.createCodOrder(customer, validReq), FeatureDisabledError);
  });

  it('deduplicates retries, separates events, tracks manual fulfillment, and applies adjustments idempotently', async () => {
    const repo = createInMemoryOrderRepo([
      {
        localProductId: 'prod_1',
        primarySupplierId: 'shopemart',
        supplierCostPaisa: bdtToPaisa(700),
        variantMappings: [],
        supplierActive: true,
        autoSyncStock: false,
        autoSyncPrice: false,
        syncStatus: 'pending_api',
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
    ]);
    const pricing = new PricingService({
      getProductById: async () => makeProduct(),
      getCouponByCode: async () => null,
      getDeliveryConfig: async () => DEFAULT_DELIVERY_CHARGE_CONFIG,
    });
    const svc = new OrderProcessingService(repo, pricing, {
      secureCheckoutEnabled: () => true,
    });

    const first = await svc.createCodOrder(customer, validReq, '2026-05-01T10:00:00.000Z');
    const second = await svc.createCodOrder(customer, validReq, '2026-05-01T10:00:05.000Z');
    assert.equal(first.duplicatePrevented, false);
    assert.equal(second.duplicatePrevented, true);
    assert.equal(first.order.id, second.order.id);
    assert.equal(first.order.amountDueNowPaisa, 0);
    assert.equal(first.order.codPayableOnDeliveryPaisa, 127000);
    assert.equal(first.financialSnapshot.supplierCostPaisa, 70000);
    assert.equal(first.financialSnapshot.deliveryCostPaisa, null);

    // Events are strictly separated
    assert.ok(repo.events.some((e) => e.visibility === 'customer'));
    assert.ok(repo.events.some((e) => e.visibility === 'admin_only'));

    // Customer cannot mark order delivered
    await assert.rejects(
      () => svc.transitionStatus({ actor: customer, orderId: first.order.id, nextStatus: 'delivered' }),
      ForbiddenError
    );

    // Admin advances order through manual fulfillment and marks COD collected
    await svc.updateManualFulfillment({
      admin,
      orderId: first.order.id,
      supplierId: 'shopemart',
      supplierOrderRef: 'SM-MAN-101',
      dispatchStatus: 'supplier_placed',
      deliveryStatus: 'pending',
    });
    await svc.transitionStatus({ actor: admin, orderId: first.order.id, nextStatus: 'confirmed' });
    await svc.transitionStatus({ actor: admin, orderId: first.order.id, nextStatus: 'processing' });
    await svc.transitionStatus({ actor: admin, orderId: first.order.id, nextStatus: 'shipped' });
    const delivered = await svc.transitionStatus({
      actor: admin,
      orderId: first.order.id,
      nextStatus: 'delivered',
      markCodCollected: true,
    });
    assert.equal(delivered.paymentStatus, 'paid');

    const adj1 = await svc.recordFinancialAdjustment({
      admin,
      orderId: first.order.id,
      type: 'delivery_expense_correction',
      amountPaisa: 6000,
      reason: 'Actual courier invoice',
      idempotencyKey: 'courier_inv_1',
    });
    const adj2 = await svc.recordFinancialAdjustment({
      admin,
      orderId: first.order.id,
      type: 'delivery_expense_correction',
      amountPaisa: 6000,
      reason: 'Actual courier invoice',
      idempotencyKey: 'courier_inv_1',
    });
    assert.equal(adj1.duplicatePrevented, false);
    assert.equal(adj2.duplicatePrevented, true);
    assert.equal(adj2.snapshot.netProfitPaisa, 51000); // 1270 - 700 - 60
  });

  it('rejects payload-hash mismatch (409), isolates idempotency across users, avoids poisoning on write failure, and runs return/refund workflow', async () => {
    const repo = createInMemoryOrderRepo([
      {
        localProductId: 'prod_1',
        primarySupplierId: 'manual',
        supplierCostPaisa: bdtToPaisa(700),
        variantMappings: [],
        supplierActive: true,
        autoSyncStock: false,
        autoSyncPrice: false,
        syncStatus: 'manual',
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
    ]);
    const pricing = new PricingService({
      getProductById: async () => makeProduct(),
      getCouponByCode: async () => null,
      getDeliveryConfig: async () => DEFAULT_DELIVERY_CHARGE_CONFIG,
    });
    const svc = new OrderProcessingService(repo, pricing, {
      secureCheckoutEnabled: () => true,
    });

    // Transient write failure must NOT leave a poisoned idempotency key
    repo.failNextSnapshotSave = true;
    await assert.rejects(
      () => svc.createCodOrder(customer, validReq, '2026-05-01T10:00:00.000Z'),
      /simulated transient snapshot write failure/
    );
    assert.equal(repo.idempotencyMap.size, 0);

    // Retry with same key now succeeds
    const created = await svc.createCodOrder(customer, validReq, '2026-05-01T10:01:00.000Z');
    assert.equal(created.duplicatePrevented, false);
    assert.equal(
      repo.idempotencyMap.get(`${customer.uid}:${validReq.idempotencyKey}`)?.payloadHash,
      computeOrderPayloadHash(validReq)
    );

    // Same key with DIFFERENT payload -> ConflictError (409)
    await assert.rejects(
      () =>
        svc.createCodOrder(
          customer,
          { ...validReq, deliveryZone: 'outside-dhaka' },
          '2026-05-01T10:02:00.000Z'
        ),
      ConflictError
    );

    // Different user reusing the same key string gets their own independent order
    const otherCustomer: VerifiedCallerIdentity = { uid: 'cust_2', emailVerified: true, isAdmin: false };
    const secondUserOrder = await svc.createCodOrder(otherCustomer, validReq, '2026-05-01T10:03:00.000Z');
    assert.notEqual(secondUserOrder.order.id, created.order.id);

    // Deliver order, submit return request, and complete manual refund + return courier fee
    await svc.transitionStatus({ actor: admin, orderId: created.order.id, nextStatus: 'confirmed', nowIso: '2026-05-01T11:00:00.000Z' });
    await svc.transitionStatus({ actor: admin, orderId: created.order.id, nextStatus: 'processing', nowIso: '2026-05-01T12:00:00.000Z' });
    await svc.transitionStatus({ actor: admin, orderId: created.order.id, nextStatus: 'shipped', nowIso: '2026-05-01T13:00:00.000Z' });
    await svc.transitionStatus({ actor: admin, orderId: created.order.id, nextStatus: 'delivered', markCodCollected: true, nowIso: '2026-05-02T10:00:00.000Z' });

    await assert.rejects(
      () =>
        svc.requestOrderReturn({
          actor: otherCustomer,
          orderId: created.order.id,
          reason: 'Not my order',
          returnWindowDays: 7,
          idempotencyKey: 'ret_bad',
          nowIso: '2026-05-03T10:00:00.000Z',
        }),
      ForbiddenError
    );

    const retReq = await svc.requestOrderReturn({
      actor: customer,
      orderId: created.order.id,
      reason: 'Size did not fit properly',
      returnWindowDays: 7,
      idempotencyKey: 'ret_001',
      nowIso: '2026-05-03T10:00:00.000Z',
    });
    assert.equal(retReq.returnRequest.refundStatus, 'pending_manual');

    const resolved = await svc.resolveReturnRequest({
      admin,
      returnId: retReq.returnRequest.id,
      orderId: created.order.id,
      decision: 'completed',
      refundStatus: 'processed_manual',
      approvedRefundPaisa: 120000,
      returnDeliveryCostPaisa: 8000,
      restockItems: true,
      adminNote: 'Refunded via manual bank transfer',
      nowIso: '2026-05-04T10:00:00.000Z',
    });
    assert.equal(resolved.order.canonicalStatus, 'returned');
    assert.equal(resolved.order.paymentStatus, 'refunded');
    assert.equal(resolved.financialSnapshot?.refundAmountPaisa, 120000);
    assert.equal(resolved.financialSnapshot?.returnChargePaisa, 8000);
  });
});

describe('SupplierOrderPayloadService & refactored Supplier*Service delegation', () => {
  it('prepares manual payload without transmitting externally and flags missing mappings', () => {
    const payload = prepareSupplierOrderPayload({
      orderId: 'ord_1',
      orderNumber: 'BM-2026-0009',
      supplierId: 'dropbazarbd',
      customerName: 'Ayesha',
      mobile: '01712345678',
      address: {
        division: 'Dhaka',
        district: 'Dhaka',
        upazila: 'Uttara',
        fullAddress: 'Sector 7, Uttara',
      },
      items: [
        {
          productId: 'prod_unmapped',
          sku: 'BM-U1',
          name: 'Watch',
          quantity: 1,
          unitPrice: 900,
          lineTotal: 900,
          imageUrl: '',
        },
      ],
      mappingsByProductId: new Map(),
      codPayableOnDeliveryPaisa: 97000,
    });
    assert.equal(payload.mode, 'manual_required');
    assert.equal(payload.transmitted, false);
    assert.deepEqual(payload.missingMappings, ['prod_unmapped']);
    assert.ok(payload.validationErrors.length > 0);
  });

  it('delegates legacy SupplierService / Product / Order / Status services cleanly through registry', async () => {
    const svc = new SupplierService();
    const productSvc = new SupplierProductService();
    const orderSvc = new SupplierOrderService();
    const statusSvc = new SupplierStatusService();

    const status = svc.getStatus();
    assert.equal(status.configured, false);
    assert.equal(status.mode, 'manual_processing');

    const prodRes = await productSvc.syncCatalog('shopemart');
    assert.equal(prodRes.executed, false);
    assert.equal(prodRes.status, 'not_configured');

    const sampleOrder = {
      id: 'ord_1',
      orderNumber: 'BM-1',
      ownerId: 'cust_1',
      customerName: 'Test',
      mobile: '01712345678',
      address: { division: 'Dhaka', district: 'Dhaka', upazila: 'Mirpur', fullAddress: 'Dhaka' },
      items: [
        {
          productId: 'prod_1',
          sku: 'BM-1',
          name: 'Test Item',
          quantity: 1,
          unitPrice: 500,
          lineTotal: 500,
          imageUrl: '',
        },
      ],
      subtotal: 500,
      discountAmount: 0,
      deliveryCharge: 70,
      deliveryZone: 'inside-dhaka' as const,
      total: 570,
      pricingVerified: false,
      paymentMethod: 'COD' as const,
      paymentStatus: 'unpaid_cod_pending' as const,
      status: 'pending_manual_review' as const,
      supplierSyncStatus: 'manual_required' as const,
      stockDeductedManually: false,
      statusHistory: [],
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    };

    const orderRes = await orderSvc.forwardOrder(sampleOrder, 'unknown_supplier');
    assert.equal(orderRes.supplierId, 'manual');
    assert.equal(orderRes.forwarded, false);
    assert.equal(orderRes.requiresManualReview, true);

    const trackRes = await statusSvc.checkOrderStatus(sampleOrder, 'shopemart');
    assert.equal(trackRes.updated, false);
    assert.equal(trackRes.status, 'not_configured');
  });
});
