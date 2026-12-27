import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { PublicProduct } from '../../src/types/commerce';
import { DEFAULT_DELIVERY_CHARGE_CONFIG } from '../../src/utils/deliveryPricing';
import { PricingService } from '../../server/services/commerce/PricingService';
import {
  OrderProcessingService,
  type OrderStoreRepository,
  type ServerOrderRecord,
} from '../../server/services/commerce/OrderProcessingService';
import type { AuthVerificationDeps } from '../../server/backend/firebaseAdmin';
import healthHandler from './health';
import { createPricingQuoteHandler } from './pricing-quote';
import { createOrdersHandler } from './orders';
import { createOrdersCancelHandler } from './orders-cancel';
import { createOrdersReturnHandler } from './orders-return';
import { createAdminSuppliersStatusHandler } from './admin-suppliers-status';

const VALID_TOKEN = 't'.repeat(40);
const BASE_ENV = {
  FIREBASE_PROJECT_ID: 'demo-bazarmart-bd',
  FIREBASE_FIRESTORE_DATABASE_ID: 'ai-studio-bazarmartbd-test',
  ALLOWED_CORS_ORIGINS: 'https://bazarmartbd.com',
  FF_SECURE_CHECKOUT_ENABLED: 'true',
} as NodeJS.ProcessEnv;

const DISABLED_ENV = {
  ...BASE_ENV,
  FF_SECURE_CHECKOUT_ENABLED: 'false',
} as NodeJS.ProcessEnv;

const SAMPLE_PRODUCT: PublicProduct = {
  id: 'prod_1',
  sku: 'BM-1',
  slug: 'item-1',
  name: 'Cotton Punjabi',
  categorySlug: 'fashion',
  categoryName: 'Fashion',
  subcategory: 'Punjabi',
  brand: 'BazarMart',
  description: 'Sample',
  sellingPrice: 1000,
  stock: 10,
  images: [],
  variants: [],
  tags: [],
  features: [],
  specs: [],
  deliveryEstimateDhaka: '1-3 days',
  deliveryEstimateOutside: '3-5 days',
  returnWindowDays: 7,
  isSampleData: false,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

function makeAuthDeps(opts: {
  uid?: string;
  emailVerified?: boolean;
  adminEnabled?: boolean | string;
} = {}): AuthVerificationDeps {
  return {
    verifyIdToken: async () => ({
      uid: opts.uid || 'cust_1',
      email: 'user@example.com',
      email_verified: opts.emailVerified ?? true,
      firebase: { sign_in_provider: 'google.com' },
    }),
    getAdminDoc: async () =>
      opts.adminEnabled !== undefined
        ? { exists: true, data: { enabled: opts.adminEnabled } }
        : { exists: false },
  };
}

function makeOrderRepo(): OrderStoreRepository {
  const idem = new Map<string, { orderId: string; ownerId: string; payloadHash: string; createdAt: string }>();
  const orders = new Map<string, ServerOrderRecord>();
  const fin = new Map<string, never>();
  return {
    getIdempotencyOrderId: async (uid, key) => idem.get(`${uid}:${key}`)?.orderId || null,
    saveIdempotency: async () => {},
    getIdempotencyRecord: async (uid, key) => idem.get(`${uid}:${key}`) || null,
    saveIdempotencyRecord: async (uid, key, rec) => { idem.set(`${uid}:${key}`, rec); },
    getOrder: async (id) => orders.get(id) || null,
    saveOrder: async (o) => { orders.set(o.id, o); },
    getMapping: async () => null,
    getLegacySupplierCostBdt: async () => 600,
    getFinancialSnapshot: async (id) => (fin as Map<string, unknown>).get(id) as never || null,
    saveFinancialSnapshot: async (s) => { (fin as Map<string, unknown>).set(s.orderId, s); },
    getFulfillment: async () => null,
    saveFulfillment: async () => {},
    getEvent: async () => null,
    saveEvent: async () => {},
    getAdjustment: async () => null,
    saveAdjustment: async () => {},
  };
}

const VALID_ORDER_BODY = {
  items: [{ productId: 'prod_1', quantity: 1 }],
  deliveryZone: 'inside-dhaka',
  customerName: 'Amina Rahman',
  mobile: '01712345678',
  address: {
    division: 'Dhaka',
    district: 'Dhaka',
    upazila: 'Mirpur',
    fullAddress: 'Road 4, House 12, Mirpur',
  },
  idempotencyKey: 'idem_fn_test_001',
};

describe('Netlify Functions (Web Request/Response security & behavior)', () => {
  it('health returns 200 secret-free JSON with no-store & nosniff headers and rejects POST (405)', async () => {
    const res = await healthHandler(new Request('https://bazarmartbd.com/api/v2/health'));
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('cache-control'), 'no-store');
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
    const text = await res.text();
    const json = JSON.parse(text) as Record<string, unknown>;
    assert.equal(json.status, 'ok');
    assert.equal(json.namedDatabaseConfigured, true);
    assert.equal(/secret|privateKey|apiKey|password/i.test(text), false);

    const postRes = await healthHandler(
      new Request('https://bazarmartbd.com/api/v2/health', { method: 'POST' })
    );
    assert.equal(postRes.status, 405);
  });

  it('enforces safe CORS without wildcard "*" and rejects disallowed preflight origins (403)', async () => {
    const handler = createOrdersHandler({ envProvider: () => BASE_ENV });

    const allowedPreflight = await handler(
      new Request('https://bazarmartbd.com/api/v2/orders', {
        method: 'OPTIONS',
        headers: { Origin: 'https://bazarmartbd.com' },
      })
    );
    assert.equal(allowedPreflight.status, 204);
    assert.equal(allowedPreflight.headers.get('access-control-allow-origin'), 'https://bazarmartbd.com');

    const deniedPreflight = await handler(
      new Request('https://bazarmartbd.com/api/v2/orders', {
        method: 'OPTIONS',
        headers: { Origin: 'https://evil.example' },
      })
    );
    assert.equal(deniedPreflight.status, 403);
    assert.equal(deniedPreflight.headers.get('access-control-allow-origin'), null);
  });

  it('returns 503 when FF_SECURE_CHECKOUT_ENABLED is false across checkout functions', async () => {
    const orders = createOrdersHandler({ envProvider: () => DISABLED_ENV });
    const quote = createPricingQuoteHandler({ envProvider: () => DISABLED_ENV });
    const cancel = createOrdersCancelHandler({ envProvider: () => DISABLED_ENV });

    for (const [fn, url] of [
      [orders, 'https://bazarmartbd.com/api/v2/orders'],
      [quote, 'https://bazarmartbd.com/api/v2/pricing/quote'],
      [cancel, 'https://bazarmartbd.com/api/v2/orders/cancel'],
    ] as const) {
      const res = await fn(
        new Request(url, {
          method: 'POST',
          headers: { 'content-type': 'application/json', authorization: `Bearer ${VALID_TOKEN}` },
          body: JSON.stringify(VALID_ORDER_BODY),
        })
      );
      assert.equal(res.status, 503);
      const body = (await res.json()) as { error: { code: string } };
      assert.equal(body.error.code, 'FEATURE_DISABLED');
    }
  });

  it('enforces 401 (no token), 415 (bad content-type), 413 (oversize), 400 (tampered total), and 501 (pending adapter)', async () => {
    const ordersPending = createOrdersHandler({ envProvider: () => BASE_ENV, disableAutoRuntime: true });

    // Missing token -> 401 before parsing
    const r401 = await ordersPending(
      new Request('https://bazarmartbd.com/api/v2/orders', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(VALID_ORDER_BODY),
      })
    );
    assert.equal(r401.status, 401);

    // Valid token but no IAM adapter -> 501
    const r501 = await ordersPending(
      new Request('https://bazarmartbd.com/api/v2/orders', {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${VALID_TOKEN}` },
        body: JSON.stringify(VALID_ORDER_BODY),
      })
    );
    assert.equal(r501.status, 501);

    // With live-shaped mock deps: check 415, 413, 400, 403, and 201/200
    const pricing = new PricingService({
      getProductById: async () => SAMPLE_PRODUCT,
      getCouponByCode: async () => null,
      getDeliveryConfig: async () => DEFAULT_DELIVERY_CHARGE_CONFIG,
    });
    const orderService = new OrderProcessingService(makeOrderRepo(), pricing, {
      secureCheckoutEnabled: () => true,
    });
    const ordersLive = createOrdersHandler({
      envProvider: () => BASE_ENV,
      authDeps: makeAuthDeps({ emailVerified: true }),
      orderService,
    });

    const r415 = await ordersLive(
      new Request('https://bazarmartbd.com/api/v2/orders', {
        method: 'POST',
        headers: { 'content-type': 'text/plain', authorization: `Bearer ${VALID_TOKEN}` },
        body: JSON.stringify(VALID_ORDER_BODY),
      })
    );
    assert.equal(r415.status, 415);

    const r413 = await ordersLive(
      new Request('https://bazarmartbd.com/api/v2/orders', {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${VALID_TOKEN}` },
        body: JSON.stringify({ pad: 'x'.repeat(70 * 1024) }),
      })
    );
    assert.equal(r413.status, 413);

    const r400 = await ordersLive(
      new Request('https://bazarmartbd.com/api/v2/orders', {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${VALID_TOKEN}` },
        body: JSON.stringify({ ...VALID_ORDER_BODY, total: 1 }),
      })
    );
    assert.equal(r400.status, 400);

    // Create succeeds (201) and duplicate retry deduplicates (200)
    const r201 = await ordersLive(
      new Request('https://bazarmartbd.com/api/v2/orders', {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${VALID_TOKEN}` },
        body: JSON.stringify(VALID_ORDER_BODY),
      })
    );
    assert.equal(r201.status, 201);
    const created = (await r201.json()) as { order: { amountDueNowPaisa: number; codPayableOnDeliveryPaisa: number }; duplicatePrevented: boolean };
    assert.equal(created.duplicatePrevented, false);
    assert.equal(created.order.amountDueNowPaisa, 0);
    assert.equal(created.order.codPayableOnDeliveryPaisa, 107000);

    const r200 = await ordersLive(
      new Request('https://bazarmartbd.com/api/v2/orders', {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${VALID_TOKEN}` },
        body: JSON.stringify(VALID_ORDER_BODY),
      })
    );
    assert.equal(r200.status, 200);
    assert.equal(((await r200.json()) as { duplicatePrevented: boolean }).duplicatePrevented, true);

    // Unverified customer rejected (403)
    const ordersUnverified = createOrdersHandler({
      envProvider: () => BASE_ENV,
      authDeps: makeAuthDeps({ emailVerified: false }),
      orderService,
    });
    const r403 = await ordersUnverified(
      new Request('https://bazarmartbd.com/api/v2/orders', {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${VALID_TOKEN}` },
        body: JSON.stringify(VALID_ORDER_BODY),
      })
    );
    assert.equal(r403.status, 403);
  });

  it('protects admin-suppliers-status with enabled admin check and returns zero secrets', async () => {
    const custHandler = createAdminSuppliersStatusHandler({
      envProvider: () => BASE_ENV,
      authDeps: makeAuthDeps({ adminEnabled: false }),
    });
    const denied = await custHandler(
      new Request('https://bazarmartbd.com/api/v2/admin/suppliers/status', {
        headers: { authorization: `Bearer ${VALID_TOKEN}` },
      })
    );
    assert.equal(denied.status, 403);

    const adminHandler = createAdminSuppliersStatusHandler({
      envProvider: () => BASE_ENV,
      authDeps: makeAuthDeps({ adminEnabled: true, emailVerified: false }),
    });
    const ok = await adminHandler(
      new Request('https://bazarmartbd.com/api/v2/admin/suppliers/status', {
        headers: { authorization: `Bearer ${VALID_TOKEN}` },
      })
    );
    assert.equal(ok.status, 200);
    const text = await ok.text();
    assert.equal(/apiKey|apiSecret|webhookSecret/i.test(text), false);
    assert.equal(text.includes('stack'), false);
  });

  it('pricing-quote fails closed without verifier (401), succeeds with authDeps, and orders-cancel/return enforce auth', async () => {
    const quoteNoVerifier = createPricingQuoteHandler({
      envProvider: () => BASE_ENV,
      disableAutoRuntime: true,
      pricingService: new PricingService({
        getProductById: async () => SAMPLE_PRODUCT,
        getCouponByCode: async () => null,
        getDeliveryConfig: async () => DEFAULT_DELIVERY_CHARGE_CONFIG,
      }),
    });
    const qFailClosed = await quoteNoVerifier(
      new Request('https://bazarmartbd.com/api/v2/pricing/quote', {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${VALID_TOKEN}` },
        body: JSON.stringify({ items: [{ productId: 'prod_1', quantity: 1 }], deliveryZone: 'inside-dhaka' }),
      })
    );
    assert.equal(qFailClosed.status, 401);

    const quote = createPricingQuoteHandler({
      envProvider: () => BASE_ENV,
      disableAutoRuntime: true,
      authDeps: makeAuthDeps({ emailVerified: true }),
      pricingService: new PricingService({
        getProductById: async () => SAMPLE_PRODUCT,
        getCouponByCode: async () => null,
        getDeliveryConfig: async () => DEFAULT_DELIVERY_CHARGE_CONFIG,
      }),
    });
    const q401 = await quote(
      new Request('https://bazarmartbd.com/api/v2/pricing/quote', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ items: [{ productId: 'prod_1', quantity: 1 }], deliveryZone: 'inside-dhaka' }),
      })
    );
    assert.equal(q401.status, 401);

    const q200 = await quote(
      new Request('https://bazarmartbd.com/api/v2/pricing/quote', {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${VALID_TOKEN}` },
        body: JSON.stringify({ items: [{ productId: 'prod_1', quantity: 1 }], deliveryZone: 'inside-dhaka' }),
      })
    );
    assert.equal(q200.status, 200);
    assert.equal(((await q200.json()) as { quote: { totalPaisa: number } }).quote.totalPaisa, 107000);

    const cancel = createOrdersCancelHandler({
      envProvider: () => BASE_ENV,
      disableAutoRuntime: true,
      authDeps: makeAuthDeps({ emailVerified: false }),
      orderService: new OrderProcessingService(
        makeOrderRepo(),
        new PricingService({
          getProductById: async () => SAMPLE_PRODUCT,
          getCouponByCode: async () => null,
          getDeliveryConfig: async () => DEFAULT_DELIVERY_CHARGE_CONFIG,
        }),
        { secureCheckoutEnabled: () => true }
      ),
    });
    const c403 = await cancel(
      new Request('https://bazarmartbd.com/api/v2/orders/cancel', {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${VALID_TOKEN}` },
        body: JSON.stringify({ orderId: 'ord_1', reason: 'Changed mind' }),
      })
    );
    assert.equal(c403.status, 403);

    const retDisabled = createOrdersReturnHandler({
      envProvider: () => DISABLED_ENV,
      disableAutoRuntime: true,
    });
    const ret503 = await retDisabled(
      new Request('https://bazarmartbd.com/api/v2/orders/return', {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${VALID_TOKEN}` },
        body: JSON.stringify({ orderId: 'ord_1', reason: 'Damaged item', idempotencyKey: 'ret_idem_001' }),
      })
    );
    assert.equal(ret503.status, 503);

    const retUnverified = createOrdersReturnHandler({
      envProvider: () => BASE_ENV,
      disableAutoRuntime: true,
      authDeps: makeAuthDeps({ emailVerified: false }),
      orderService: new OrderProcessingService(
        makeOrderRepo(),
        new PricingService({
          getProductById: async () => SAMPLE_PRODUCT,
          getCouponByCode: async () => null,
          getDeliveryConfig: async () => DEFAULT_DELIVERY_CHARGE_CONFIG,
        }),
        { secureCheckoutEnabled: () => true }
      ),
    });
    const ret403 = await retUnverified(
      new Request('https://bazarmartbd.com/api/v2/orders/return', {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${VALID_TOKEN}` },
        body: JSON.stringify({ orderId: 'ord_1', reason: 'Damaged item', idempotencyKey: 'ret_idem_001' }),
      })
    );
    assert.equal(ret403.status, 403);
  });
});
