import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SupplierRegistry,
  createDefaultSupplierRegistry,
  normalizeSupplierId,
} from './SupplierRegistry';
import { ManualSupplierAdapter } from './ManualSupplierAdapter';
import { DropbazarBdAdapter, type DropbazarBdConfig } from './DropbazarBdAdapter';
import { ShopeMartAdapter } from './ShopeMartAdapter';
import type { Order, PublicProduct } from '../../../src/types/commerce';

const baseOrder: Order = {
  id: 'ord_reg_1',
  orderNumber: 'BM-2026-REG1',
  ownerId: 'uid_test',
  customerId: 'uid_test',
  customerName: 'Registry Test',
  mobile: '01700000000',
  address: {
    division: 'Dhaka',
    district: 'Dhaka',
    upazila: 'Tejgaon',
    fullAddress: 'House 1, Road 2',
  },
  items: [
    {
      productId: 'prod-1',
      sku: 'BM-1',
      name: 'Sample Item',
      quantity: 1,
      unitPrice: 500,
      lineTotal: 500,
      imageUrl: '',
    },
  ],
  subtotal: 500,
  discountAmount: 0,
  deliveryCharge: 70,
  deliveryZone: 'inside-dhaka',
  total: 570,
  estimatedSubtotal: 500,
  estimatedDiscountAmount: 0,
  estimatedDeliveryCharge: 70,
  estimatedTotal: 570,
  pricingVerified: false,
  paymentMethod: 'COD',
  paymentStatus: 'unpaid_cod_pending',
  status: 'pending_manual_review',
  statusHistory: [],
  supplierSyncStatus: 'manual_required',
  stockDeductedManually: false,
  idempotencyKey: 'idem-reg-1',
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
};

const sampleProduct: PublicProduct = {
  id: 'prod-1',
  sku: 'BM-1',
  slug: 'sample-item',
  name: 'Sample Item',
  categorySlug: 'electronics',
  categoryName: 'Electronics',
  subcategory: 'Audio',
  brand: 'BazarMart BD',
  description: 'Sample',
  features: [],
  specs: [],
  sellingPrice: 500,
  stock: 10,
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

test('Default SupplierRegistry registers manual, shopemart, and dropbazarbd without leaking secrets', () => {
  const registry = createDefaultSupplierRegistry();
  const ids = registry.listAdapters().map((a) => a.id);
  assert.deepEqual(ids, ['manual', 'shopemart', 'dropbazarbd']);

  const statuses = registry.listStatuses();
  assert.equal(statuses.length, 3);
  const manualStatus = statuses.find((s) => s.id === 'manual');
  assert.equal(manualStatus?.configured, true);
  assert.equal(manualStatus?.mode, 'manual_processing');

  // Safe unknown ID fallback always resolves to manual fulfillment
  assert.equal(registry.getAdapter('non-existent'), undefined);
  assert.equal(registry.getAdapterOrManual('non-existent').id, 'manual');
  assert.equal(registry.getAdapterOrManual('../invalid!').id, 'manual');
  assert.equal(normalizeSupplierId('  DropBazarBD  '), 'dropbazarbd');
  assert.equal(normalizeSupplierId('bad id!'), '');
});

test('ManualSupplierAdapter stays manual, prevents duplicate ref resubmission, and never fakes external calls', async () => {
  const manual = new ManualSupplierAdapter();
  assert.equal(manual.isConfigured(), true);
  assert.deepEqual(manual.getMissingEnvVars(), []);
  assert.equal(manual.mapProduct(sampleProduct).mapped, true);

  const submit = await manual.submitOrder(baseOrder);
  assert.equal(submit.submitted, false);
  assert.equal(submit.syncStatus, 'manual_required');
  assert.equal(submit.requiresManualReview, true);

  const dup = await manual.submitOrder({ ...baseOrder, supplierOrderRef: 'MAN-101' });
  assert.equal(dup.duplicatePrevented, true);
  assert.equal(dup.supplierOrderRef, 'MAN-101');
});

test('DropbazarBdAdapter safely stays unconfigured or pending_spec_verification with zero fabricated success', async () => {
  const emptyCfg: DropbazarBdConfig = { timeoutMs: 10000, specVerified: false };
  const filledCfg: DropbazarBdConfig = {
    baseUrl: 'https://example-dropbazar.invalid',
    apiKey: 'placeholder-key',
    apiSecret: 'placeholder-secret',
    timeoutMs: 10000,
    specVerified: false,
  };

  const unconf = new DropbazarBdAdapter(() => emptyCfg);
  assert.equal(unconf.isConfigured(), false);
  assert.deepEqual(unconf.getMissingEnvVars(), [
    'DROPBAZAR_API_BASE_URL',
    'DROPBAZAR_API_KEY',
    'DROPBAZAR_API_SECRET',
  ]);
  const unconfSubmit = await unconf.submitOrder(baseOrder);
  assert.equal(unconfSubmit.submitted, false);
  assert.equal(unconfSubmit.syncStatus, 'not_configured');
  assert.equal(unconfSubmit.requiresManualReview, true);

  const conf = new DropbazarBdAdapter(() => filledCfg);
  assert.equal(conf.isConfigured(), true);
  assert.equal((await conf.checkStock(sampleProduct.id, 'DB-SKU-1')).status, 'requires_spec_confirmation');
  const confSubmit = await conf.submitOrder(baseOrder);
  assert.equal(confSubmit.submitted, false);
  assert.equal(confSubmit.syncStatus, 'manual_required');
  assert.equal(confSubmit.requiresManualReview, true);
  assert.equal(conf.mapProduct(sampleProduct).mapped, false);
  assert.equal(conf.mapProduct(sampleProduct, 'DB-SKU-1').mapped, true);
  assert.equal(conf.normalizeError(new Error('timeout')).fallbackAction, 'manual_required');
});

test('Custom SupplierRegistry validates adapter IDs and isolates registered providers', () => {
  const registry = new SupplierRegistry([new ManualSupplierAdapter()]);
  registry.register(new ShopeMartAdapter(() => ({ timeoutMs: 5000, specVerified: false })));
  assert.equal(registry.listAdapters().length, 2);
  const invalidAdapter = new ManualSupplierAdapter();
  Object.defineProperty(invalidAdapter, 'id', { value: 'Invalid ID!' });
  assert.throws(() => registry.register(invalidAdapter));
});
