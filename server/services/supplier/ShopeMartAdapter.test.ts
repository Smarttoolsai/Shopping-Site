import test from 'node:test';
import assert from 'node:assert/strict';
import { ShopeMartAdapter, type ShopeMartConfig } from './ShopeMartAdapter';
import type { Order, PublicProduct } from '../../../src/types/commerce';

const baseOrder: Order = {
  id: 'ord_test_1',
  orderNumber: 'BM-2026-TEST1',
  ownerId: 'uid_test',
  customerId: 'uid_test',
  customerName: 'Test Buyer',
  mobile: '01700000000',
  address: {
    division: 'Dhaka',
    district: 'Dhaka',
    upazila: 'Tejgaon',
    fullAddress: 'House 1, Road 2',
  },
  items: [
    {
      productId: 'prod-watch-1',
      sku: 'BM-W1',
      name: 'Watch',
      quantity: 1,
      unitPrice: 1500,
      lineTotal: 1500,
      imageUrl: '/src/assets/images/prod_watch_leather_1797880339644.jpg',
    },
  ],
  subtotal: 1500,
  discountAmount: 0,
  deliveryCharge: 70,
  deliveryZone: 'inside-dhaka',
  total: 1570,
  estimatedSubtotal: 1500,
  estimatedDiscountAmount: 0,
  estimatedDeliveryCharge: 70,
  estimatedTotal: 1570,
  pricingVerified: false,
  paymentMethod: 'COD',
  paymentStatus: 'unpaid_cod_pending',
  status: 'pending_manual_review',
  statusHistory: [],
  supplierSyncStatus: 'manual_required',
  stockDeductedManually: false,
  idempotencyKey: 'idem-key-123',
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
};

const sampleProduct: PublicProduct = {
  id: 'prod-watch-1',
  sku: 'BM-W1',
  slug: 'watch-1',
  name: 'Watch 1',
  categorySlug: 'watches-accessories',
  categoryName: 'Watches & Accessories',
  subcategory: 'Classic',
  brand: 'BazarMart BD',
  description: 'Sample watch',
  features: [],
  specs: [],
  sellingPrice: 1500,
  stock: 5,
  images: [],
  variants: [],
  tags: [],
  deliveryEstimateDhaka: 'Pending',
  deliveryEstimateOutside: 'Pending',
  returnWindowDays: 7,
  isSampleData: false,
  isArchived: false,
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
};

const emptyConfig: ShopeMartConfig = { timeoutMs: 10000, specVerified: false };
const filledConfig: ShopeMartConfig = {
  baseUrl: 'https://example-pending.invalid',
  apiKey: 'placeholder-key',
  apiSecret: 'placeholder-secret',
  timeoutMs: 10000,
  specVerified: false,
};

test('Unconfigured adapter reports missing env vars and never fakes success', async () => {
  const adapter = new ShopeMartAdapter(() => emptyConfig);
  assert.equal(adapter.isConfigured(), false);
  assert.deepEqual(adapter.getMissingEnvVars(), [
    'SHOPEMART_API_BASE_URL',
    'SHOPEMART_API_KEY',
    'SHOPEMART_API_SECRET',
  ]);

  const stock = await adapter.checkStock(sampleProduct.id);
  assert.equal(stock.checked, false);
  assert.equal(stock.status, 'not_configured');

  const submit = await adapter.submitOrder(baseOrder);
  assert.equal(submit.submitted, false);
  assert.equal(submit.syncStatus, 'not_configured');
  assert.equal(submit.requiresManualReview, true);

  const status = await adapter.getOrderStatus(baseOrder);
  assert.equal(status.updated, false);
  assert.equal(status.status, 'not_configured');

  const cancel = await adapter.cancelOrder(baseOrder, 'customer requested');
  assert.equal(cancel.cancelled, false);
  assert.equal(cancel.status, 'not_configured');
});

test('Configured adapter still blocks unverified live calls and keeps manual_required', async () => {
  const adapter = new ShopeMartAdapter(() => filledConfig);
  assert.equal(adapter.isConfigured(), true);
  assert.deepEqual(adapter.getMissingEnvVars(), []);

  const submit = await adapter.submitOrder(baseOrder);
  assert.equal(submit.submitted, false);
  assert.equal(submit.syncStatus, 'manual_required');
  assert.equal(submit.requiresManualReview, true);
});

test('Duplicate guard prevents re-submitting orders that already have supplierOrderRef', async () => {
  const adapter = new ShopeMartAdapter(() => filledConfig);
  const submit = await adapter.submitOrder({ ...baseOrder, supplierOrderRef: 'SM-9991' });
  assert.equal(submit.submitted, false);
  assert.equal(submit.duplicatePrevented, true);
  assert.equal(submit.supplierOrderRef, 'SM-9991');
});

test('mapProduct tracks mapping status honestly and normalizeError always falls back to manual_required', () => {
  const adapter = new ShopeMartAdapter(() => emptyConfig);
  assert.equal(adapter.mapProduct(sampleProduct).mapped, false);
  assert.equal(adapter.mapProduct(sampleProduct, 'SM-SKU-01').mapped, true);

  const netErr = adapter.normalizeError(new Error('ETIMEDOUT connecting to supplier'));
  assert.equal(netErr.code, 'SUPPLIER_NETWORK_ERROR');
  assert.equal(netErr.retryable, true);
  assert.equal(netErr.fallbackAction, 'manual_required');

  const genericErr = adapter.normalizeError(new Error('Malformed payload'));
  assert.equal(genericErr.code, 'SUPPLIER_INTEGRATION_ERROR');
  assert.equal(genericErr.retryable, false);
  assert.equal(genericErr.fallbackAction, 'manual_required');
});
