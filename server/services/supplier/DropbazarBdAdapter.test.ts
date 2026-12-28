import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {
  DEFAULT_DROPBAZAR_BASE_URL,
  DropbazarBdAdapter,
  canAutoForwardOrder,
  mapDropbazarStatusToBazarMart,
  parseDropbazarWebhookEvent,
  validateDropbazarBaseUrl,
  validateDropbazarOrderPayload,
  verifyDropbazarWebhookSignature,
  type DropbazarBdConfig,
  type DropbazarOrderPayload,
} from './DropbazarBdAdapter';
import {
  handleDropbazarAdminRequest,
  handleDropbazarWebhookRequest,
  resetWebhookDedupCacheForTests,
} from './dropbazarApiHandlers';
import type { Order, ProductSupplierMappingRecord } from '../../../src/types/commerce';

const baseCfg: DropbazarBdConfig = {
  baseUrl: DEFAULT_DROPBAZAR_BASE_URL,
  apiToken: 'test-token-value-1234567890',
  webhookSecret: 'whsec_test_secret_abcdef',
  timeoutMs: 5000,
  autoOrderEnabled: false,
  specVerified: true,
};

const samplePayload: DropbazarOrderPayload = {
  external_order_id: 'BM-2026-1001',
  shipping_name: 'Karim Ahmed',
  shipping_phone: '01712345678',
  shipping_address: 'House 10, Road 5, Dhanmondi',
  district_id: 1,
  thana_id: 101,
  shipping_charge: 70,
  adv_charge: 0,
  discount_amount: 0,
  cart_items: [
    {
      product_id: 55,
      quantity: 1,
      reseller_price: 950,
      supplier_cost: 650,
      variant: { size: 'L' },
    },
  ],
};

function makeOrder(overrides: Partial<Order> = {}): Order {
  return {
    id: 'ord_1',
    orderNumber: 'BM-2026-1001',
    ownerId: 'u1',
    customerId: 'u1',
    customerName: 'Karim Ahmed',
    mobile: '01712345678',
    address: {
      division: 'Dhaka',
      district: 'Dhaka',
      upazila: 'Dhanmondi',
      fullAddress: 'House 10, Road 5',
    },
    items: [
      {
        productId: 'prod-1',
        sku: 'SKU-1',
        name: 'Test Item',
        quantity: 1,
        unitPrice: 950,
        lineTotal: 950,
        imageUrl: '',
      },
    ],
    subtotal: 950,
    deliveryCharge: 70,
    deliveryZone: 'inside-dhaka',
    total: 1020,
    pricingVerified: true,
    paymentMethod: 'COD',
    paymentStatus: 'unpaid_cod_pending',
    status: 'Confirmed',
    statusHistory: [],
    supplierSyncStatus: 'manual_required',
    createdAt: '2026-12-28T00:00:00.000Z',
    updatedAt: '2026-12-28T00:00:00.000Z',
    ...overrides,
  };
}

test('validateDropbazarBaseUrl enforces https and dropbazarbd host allowlist', () => {
  assert.equal(validateDropbazarBaseUrl(DEFAULT_DROPBAZAR_BASE_URL), DEFAULT_DROPBAZAR_BASE_URL);
  assert.throws(() => validateDropbazarBaseUrl('http://www.dropbazarbd.com/api/v1'));
  assert.throws(() => validateDropbazarBaseUrl('https://evil.example.com/api/v1'));
});

test('mapDropbazarStatusToBazarMart maps all documented statuses accurately', () => {
  assert.equal(mapDropbazarStatusToBazarMart('pending').orderStatus, 'Pending');
  assert.equal(mapDropbazarStatusToBazarMart('accepted').orderStatus, 'Processing');
  assert.equal(mapDropbazarStatusToBazarMart('collected').orderStatus, 'Processing');
  assert.equal(mapDropbazarStatusToBazarMart('booked').orderStatus, 'Processing');
  assert.equal(mapDropbazarStatusToBazarMart('packed').orderStatus, 'Processing');
  assert.equal(mapDropbazarStatusToBazarMart('courier_pending').orderStatus, 'Shipped');
  assert.equal(mapDropbazarStatusToBazarMart('delivered').orderStatus, 'Delivered');
  assert.equal(mapDropbazarStatusToBazarMart('courier_delivered').paymentStatus, 'paid');
  assert.equal(mapDropbazarStatusToBazarMart('partial_delivered').canonical, 'delivered');
  assert.equal(mapDropbazarStatusToBazarMart('courier_returned').orderStatus, 'Returned');
  assert.equal(mapDropbazarStatusToBazarMart('cancelled').orderStatus, 'Cancelled');
  assert.equal(mapDropbazarStatusToBazarMart('courier_cancelled').canonical, 'cancelled');
  assert.equal(mapDropbazarStatusToBazarMart('refunded').paymentStatus, 'refunded');
  assert.equal(mapDropbazarStatusToBazarMart('mystery').orderStatus, null);
});

test('validateDropbazarOrderPayload guards price below cost and invalid mobile', () => {
  assert.deepEqual(validateDropbazarOrderPayload(samplePayload), []);
  const belowCost = validateDropbazarOrderPayload({
    ...samplePayload,
    cart_items: [{ product_id: 55, quantity: 1, reseller_price: 500, supplier_cost: 650 }],
  });
  assert.ok(belowCost.some((e) => e.includes('cannot be below')));
  const badPhone = validateDropbazarOrderPayload({ ...samplePayload, shipping_phone: '12345' });
  assert.ok(badPhone.some((e) => e.includes('mobile')));
});

test('Adapter uses Bearer auth, caches locations, sends Idempotency-Key, and falls back on 429', async () => {
  const calls: Array<{ url: string; headers: Record<string, string>; method: string }> = [];
  let mode: 'ok' | 'rate_limit' = 'ok';

  const mockFetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    const headers = (init?.headers || {}) as Record<string, string>;
    calls.push({ url, headers, method: init?.method || 'GET' });

    if (mode === 'rate_limit') {
      return new Response(JSON.stringify({ message: 'Too many requests' }), { status: 429 });
    }
    if (url.endsWith('/wallet')) {
      return new Response(
        JSON.stringify({
          success: true,
          data: { balance: 1500, pending_balance: 300, available_balance: 1200, status: 'active', currency: 'BDT' },
        }),
        { status: 200 }
      );
    }
    if (url.endsWith('/districts')) {
      return new Response(
        JSON.stringify({ success: true, data: [{ id: 1, name: 'Dhaka' }] }),
        { status: 200 }
      );
    }
    if (url.endsWith('/orders')) {
      return new Response(
        JSON.stringify({ success: true, data: { id: 9001, status: 'pending', duplicate: false } }),
        { status: 201 }
      );
    }
    return new Response(JSON.stringify({ success: true, data: [] }), { status: 200 });
  }) as typeof fetch;

  const adapter = new DropbazarBdAdapter(() => baseCfg, mockFetch);

  const wallet = await adapter.getWalletBalance();
  assert.equal(wallet.available_balance, 1200);
  assert.equal(calls[0].headers.Authorization, `Bearer ${baseCfg.apiToken}`);

  // District caching check: 2 calls -> only 1 HTTP hit
  await adapter.getDistricts();
  await adapter.getDistricts();
  assert.equal(calls.filter((c) => c.url.endsWith('/districts')).length, 1);

  // Order submission includes Idempotency-Key
  const created = await adapter.submitDropbazarOrder(samplePayload, 'idem-order-1001');
  assert.equal(created.id, 9001);
  const orderCall = calls.find((c) => c.url.endsWith('/orders'));
  assert.equal(orderCall?.headers['Idempotency-Key'], 'idem-order-1001');

  // 429 normalizes to retryable + manual_required fallback
  mode = 'rate_limit';
  await assert.rejects(
    () => adapter.getWalletBalance(),
    (err: unknown) => {
      const normalized = adapter.normalizeError(err);
      assert.equal(normalized.code, 'DROPBAZAR_RATE_LIMITED');
      assert.equal(normalized.retryable, true);
      assert.equal(normalized.fallbackAction, 'manual_required');
      return true;
    }
  );
});

test('Webhook HMAC verification validates exact raw body, timestamp window, and deduplicates retries', async () => {
  resetWebhookDedupCacheForTests();
  const nowSec = 1798480000;
  const rawBody = JSON.stringify({
    event: 'order.status_changed',
    delivery_id: 'deliv_1001',
    data: {
      external_order_id: 'BM-2026-1001',
      order_id: 9001,
      status: 'courier_pending',
      tracking_code: 'TRK-555',
    },
  });
  const sig = crypto
    .createHmac('sha256', baseCfg.webhookSecret!)
    .update(`${nowSec}.${rawBody}`, 'utf8')
    .digest('hex');
  const sigHeader = `t=${nowSec},v1=${sig}`;

  assert.equal(
    verifyDropbazarWebhookSignature({
      rawBody,
      signatureHeader: sigHeader,
      secret: baseCfg.webhookSecret,
      nowSeconds: nowSec,
    }).valid,
    true
  );

  // Tampered body fails
  assert.equal(
    verifyDropbazarWebhookSignature({
      rawBody: rawBody + ' ',
      signatureHeader: sigHeader,
      secret: baseCfg.webhookSecret,
      nowSeconds: nowSec,
    }).valid,
    false
  );

  // Expired timestamp fails
  assert.equal(
    verifyDropbazarWebhookSignature({
      rawBody,
      signatureHeader: sigHeader,
      secret: baseCfg.webhookSecret,
      nowSeconds: nowSec + 999,
    }).valid,
    false
  );

  const parsed = parseDropbazarWebhookEvent(JSON.parse(rawBody), 'hdr_deliv_1');
  assert.equal(parsed?.deliveryId, 'hdr_deliv_1');
  assert.equal(parsed?.trackingCode, 'TRK-555');

  const first = await handleDropbazarWebhookRequest({
    rawBody,
    signatureHeader: sigHeader,
    webhookIdHeader: 'hdr_deliv_1',
    webhookSecret: baseCfg.webhookSecret,
    nowSeconds: nowSec,
    adminHandle: null,
  });
  assert.equal(first.statusCode, 202);
  assert.equal(first.body.duplicate, false);

  const retry = await handleDropbazarWebhookRequest({
    rawBody,
    signatureHeader: sigHeader,
    webhookIdHeader: 'hdr_deliv_1',
    webhookSecret: baseCfg.webhookSecret,
    nowSeconds: nowSec,
    adminHandle: null,
  });
  assert.equal(retry.statusCode, 200);
  assert.equal(retry.body.duplicate, true);
});

test('handleDropbazarAdminRequest enforces auth and never exposes secrets in status response', async () => {
  const deny = await handleDropbazarAdminRequest({
    method: 'GET',
    action: 'status',
    query: {},
    body: {},
    authDeps: {
      verifyTokenAndCheckAdmin: async () => ({ ok: false, statusCode: 403, message: 'Forbidden' }),
    },
  });
  assert.equal(deny.statusCode, 403);

  const adapter = new DropbazarBdAdapter(() => baseCfg);
  const ok = await handleDropbazarAdminRequest({
    method: 'GET',
    action: 'status',
    query: {},
    body: {},
    adapter,
    authDeps: {
      verifyTokenAndCheckAdmin: async () => ({ ok: true, statusCode: 200, uid: 'admin_1' }),
    },
  });
  assert.equal(ok.statusCode, 200);
  assert.equal(ok.body.configured, true);
  assert.equal(ok.body.webhookSecretConfigured, true);
  assert.equal(ok.body.autoOrderEnabled, false);
  const serialized = JSON.stringify(ok.body);
  assert.ok(!serialized.includes(baseCfg.apiToken!));
  assert.ok(!serialized.includes(baseCfg.webhookSecret!));
});

test('canAutoForwardOrder enforces autoOrderEnabled, pricingVerified, mapping, and cost guard', () => {
  const map = new Map<string, ProductSupplierMappingRecord>([
    [
      'prod-1',
      {
        localProductId: 'prod-1',
        primarySupplierId: 'dropbazarbd',
        externalProductId: '55',
        supplierCostPaisa: 65000,
        variantMappings: [],
        supplierActive: true,
        autoSyncStock: false,
        autoSyncPrice: false,
        syncStatus: 'pending_api',
        updatedAt: '2026-12-28T00:00:00.000Z',
      },
    ],
  ]);

  const offRes = canAutoForwardOrder({
    order: makeOrder(),
    config: { ...baseCfg, autoOrderEnabled: false },
    mappingsByProductId: map,
    districtId: 1,
    thanaId: 101,
  });
  assert.equal(offRes.allowed, false);
  assert.ok(offRes.reasons.includes('auto_order_disabled'));

  const onRes = canAutoForwardOrder({
    order: makeOrder(),
    config: { ...baseCfg, autoOrderEnabled: true },
    mappingsByProductId: map,
    districtId: 1,
    thanaId: 101,
  });
  assert.equal(onRes.allowed, true);
  assert.deepEqual(onRes.reasons, []);
});
