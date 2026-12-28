import test from 'node:test';
import assert from 'node:assert/strict';
import type { Order } from '../types/commerce';
import {
  buildDeterministicReceiptId,
  buildReceiptNumber,
  buildReceiptPdfFilename,
  canIssueReceipt,
  createReceiptSnapshotFromOrder,
  deriveFallbackReceiptsFromOrder,
  formatReceiptCurrency,
  formatReceiptPaymentStatus,
  getReceiptLabels,
  resolveReceiptLanguage,
} from './receiptEngine';

function buildSampleOrder(overrides: Partial<Order> = {}): Order {
  return {
    id: 'ord_sample_1001',
    orderNumber: 'BM-2026-1226-ABCD',
    ownerId: 'uid_customer_001',
    customerId: 'uid_customer_001',
    customerName: 'Nusrat Jahan',
    mobile: '01712345678',
    email: 'nusrat@example.com',
    address: {
      division: 'Dhaka',
      district: 'Dhaka',
      upazila: 'Mirpur',
      fullAddress: 'House 12, Road 5, Mirpur 10',
      instructions: 'Call before delivery',
    },
    items: [
      {
        productId: 'prod-101',
        sku: 'BM-101',
        name: 'Wireless Earbuds Pro',
        variantLabel: 'Matte Black',
        quantity: 2,
        unitPrice: 1200,
        lineTotal: 2400,
        imageUrl: 'https://images.unsplash.com/photo-1590658268037-6bf12165a8df',
      },
      {
        productId: 'prod-102',
        sku: 'BM-102',
        name: 'Fast USB-C Charger',
        quantity: 1,
        unitPrice: 600,
        lineTotal: 600,
        imageUrl: '',
      },
    ],
    subtotal: 3000,
    couponCode: 'WELCOME100',
    discountAmount: 100,
    deliveryCharge: 70,
    deliveryZone: 'inside-dhaka',
    total: 2970,
    estimatedSubtotal: 3000,
    estimatedDiscountAmount: 0,
    estimatedDeliveryCharge: 130,
    estimatedTotal: 3130,
    verifiedSubtotal: 3000,
    verifiedDiscountAmount: 100,
    verifiedDeliveryCharge: 70,
    verifiedTotal: 2970,
    pricingVerified: true,
    verifiedAt: '2026-12-26T10:30:00.000Z',
    paymentMethod: 'COD',
    paymentStatus: 'verified_cod',
    status: 'Confirmed',
    statusHistory: [
      {
        status: 'pending_manual_review',
        timestamp: '2026-12-26T09:00:00.000Z',
        note: 'Order placed',
        source: 'system',
      },
      {
        status: 'Confirmed',
        timestamp: '2026-12-26T10:30:00.000Z',
        note: 'Verified and confirmed',
        source: 'admin',
      },
    ],
    supplierSyncStatus: 'manual_required',
    createdAt: '2026-12-26T09:00:00.000Z',
    updatedAt: '2026-12-26T10:30:00.000Z',
    ...overrides,
  };
}

test('pending, cancelled, and returned orders cannot receive confirmed or final delivery receipts', () => {
  for (const status of ['pending_manual_review', 'Pending', 'Cancelled', 'Returned'] as const) {
    assert.equal(canIssueReceipt(status, 'confirmation'), false);
    assert.equal(canIssueReceipt(status, 'delivery'), false);
    const order = buildSampleOrder({ status });
    assert.throws(() => createReceiptSnapshotFromOrder(order, 'confirmation'));
    assert.throws(() => createReceiptSnapshotFromOrder(order, 'delivery'));
    assert.equal(deriveFallbackReceiptsFromOrder(order, 'bn').length, 0);
  }
});

test('confirmed order allows confirmation receipt only and blocks final delivery receipt', () => {
  const order = buildSampleOrder({ status: 'Confirmed' });
  assert.equal(canIssueReceipt('Confirmed', 'confirmation'), true);
  assert.equal(canIssueReceipt('Confirmed', 'delivery'), false);

  const cfm = createReceiptSnapshotFromOrder(order, 'confirmation', {
    preferredLanguage: 'en',
    nowIso: '2026-12-26T10:35:00.000Z',
  });
  assert.equal(cfm.stage, 'confirmation');
  assert.equal(cfm.id, 'rcpt_ord_sample_1001_confirmation');
  assert.equal(cfm.receiptNumber, 'BM-CFM-2026-1226-ABCD');
  assert.equal(cfm.deliveredAt, undefined);
  assert.equal(cfm.confirmedAt, '2026-12-26T10:30:00.000Z');
  assert.throws(() => createReceiptSnapshotFromOrder(order, 'delivery'));

  const derived = deriveFallbackReceiptsFromOrder(order, 'en');
  assert.equal(derived.length, 1);
  assert.equal(derived[0].stage, 'confirmation');
});

test('delivered order produces final delivery receipt while keeping confirmation receipt distinct', () => {
  const confirmedOrder = buildSampleOrder({ status: 'Confirmed' });
  const cfm = createReceiptSnapshotFromOrder(confirmedOrder, 'confirmation', {
    preferredLanguage: 'bn',
    nowIso: '2026-12-26T10:35:00.000Z',
  });

  const deliveredOrder = buildSampleOrder({
    status: 'Delivered',
    updatedAt: '2026-12-28T15:00:00.000Z',
    statusHistory: [
      ...confirmedOrder.statusHistory,
      {
        status: 'Delivered',
        timestamp: '2026-12-28T15:00:00.000Z',
        note: 'Delivered to customer',
        source: 'admin',
      },
    ],
  });

  const dlv = createReceiptSnapshotFromOrder(deliveredOrder, 'delivery', {
    preferredLanguage: 'bn',
    nowIso: '2026-12-28T15:05:00.000Z',
  });

  assert.notEqual(cfm.id, dlv.id);
  assert.notEqual(cfm.receiptNumber, dlv.receiptNumber);
  assert.equal(dlv.id, 'rcpt_ord_sample_1001_delivery');
  assert.equal(dlv.receiptNumber, 'BM-DLV-2026-1226-ABCD');
  assert.equal(dlv.confirmedAt, '2026-12-26T10:30:00.000Z');
  assert.equal(dlv.deliveredAt, '2026-12-28T15:00:00.000Z');
  assert.equal(cfm.deliveredAt, undefined);
  assert.equal(cfm.orderStatus, 'Confirmed');

  const derived = deriveFallbackReceiptsFromOrder(deliveredOrder, 'bn');
  assert.equal(derived.length, 2);
  assert.equal(derived[0].stage, 'confirmation');
  assert.equal(derived[1].stage, 'delivery');
});

test('language selection honors persisted customer preference and defaults to bn', () => {
  assert.equal(resolveReceiptLanguage('en'), 'en');
  assert.equal(resolveReceiptLanguage('bn'), 'bn');
  assert.equal(resolveReceiptLanguage(undefined), 'bn');
  assert.equal(resolveReceiptLanguage(null), 'bn');
  assert.equal(resolveReceiptLanguage('fr'), 'bn');

  const order = buildSampleOrder();
  const bnReceipt = createReceiptSnapshotFromOrder(order, 'confirmation', { preferredLanguage: undefined });
  const enReceipt = createReceiptSnapshotFromOrder(order, 'confirmation', { preferredLanguage: 'en' });
  assert.equal(bnReceipt.language, 'bn');
  assert.equal(enReceipt.language, 'en');

  assert.equal(getReceiptLabels('bn').confirmationTitle, 'অর্ডার কনফার্মেশন রশিদ');
  assert.equal(getReceiptLabels('en').confirmationTitle, 'Order Confirmation Receipt');
  assert.equal(buildReceiptPdfFilename(bnReceipt, 'en'), 'BazarMart-BD-BM-2026-1226-ABCD-confirmation-en.pdf');
});

test('receipt snapshot stays immutable even if source order or item fields mutate later', () => {
  const order = buildSampleOrder();
  const snapshot = createReceiptSnapshotFromOrder(order, 'confirmation', { preferredLanguage: 'bn' });

  order.customerName = 'Mutated Customer';
  order.items[0].name = 'Changed Product Name';
  order.items[0].unitPrice = 99999;
  order.total = 99999;
  order.address.fullAddress = 'Changed Address';

  assert.equal(snapshot.customerName, 'Nusrat Jahan');
  assert.equal(snapshot.items[0].name, 'Wireless Earbuds Pro');
  assert.equal(snapshot.items[0].unitPrice, 1200);
  assert.equal(snapshot.total, 2970);
  assert.equal(snapshot.deliveryAddress.fullAddress, 'House 12, Road 5, Mirpur 10');
});

test('deterministic IDs and receipt numbers prevent duplicates on repeated generation', () => {
  const id1 = buildDeterministicReceiptId('ord_sample_1001', 'confirmation');
  const id2 = buildDeterministicReceiptId('ord_sample_1001', 'confirmation');
  assert.equal(id1, id2);
  assert.equal(
    buildReceiptNumber('BM-2026-1226-ABCD', 'confirmation'),
    buildReceiptNumber('bm-2026-1226-abcd', 'confirmation')
  );
  assert.equal(
    buildDeterministicReceiptId('ord_sample_1001', 'confirmation') ===
      buildDeterministicReceiptId('ord_sample_1001', 'delivery'),
    false
  );
});

test('COD payment status is preserved accurately and never auto-switched to paid', () => {
  const pendingCod = buildSampleOrder({ status: 'Confirmed', paymentStatus: 'unpaid_cod_pending' });
  const cfmPending = createReceiptSnapshotFromOrder(pendingCod, 'confirmation');
  assert.equal(cfmPending.paymentStatus, 'unpaid_cod_pending');

  const deliveredVerifiedCod = buildSampleOrder({ status: 'Delivered', paymentStatus: 'verified_cod' });
  const dlvCod = createReceiptSnapshotFromOrder(deliveredVerifiedCod, 'delivery');
  assert.equal(dlvCod.paymentStatus, 'verified_cod');
  assert.match(formatReceiptPaymentStatus(dlvCod.paymentStatus, 'en'), /Pending/i);
  assert.match(formatReceiptPaymentStatus(dlvCod.paymentStatus, 'bn'), /প্রদেয় বাকি/);

  const paidOrder = buildSampleOrder({ status: 'Delivered', paymentStatus: 'paid' });
  const dlvPaid = createReceiptSnapshotFromOrder(paidOrder, 'delivery');
  assert.equal(dlvPaid.paymentStatus, 'paid');
});

test('verified totals override client estimates and discount is capped at subtotal', () => {
  const order = buildSampleOrder({
    estimatedSubtotal: 5000,
    estimatedDeliveryCharge: 200,
    estimatedDiscountAmount: 0,
    estimatedTotal: 5200,
    verifiedSubtotal: 3000,
    verifiedDeliveryCharge: 100,
    verifiedDiscountAmount: 99999, // exceeds subtotal, must be capped
    verifiedTotal: undefined,
  });

  const receipt = createReceiptSnapshotFromOrder(order, 'confirmation', { preferredLanguage: 'en' });
  assert.equal(receipt.subtotal, 3000);
  assert.equal(receipt.discountAmount, 3000);
  assert.equal(receipt.deliveryCharge, 100);
  assert.equal(receipt.total, 100);
  assert.equal(formatReceiptCurrency(2970, 'en'), '৳2,970');
  assert.equal(formatReceiptCurrency(2970, 'bn'), '৳২,৯৭০');
});

test('receipt includes authentic BazarMart BD business details without fake tax/registration claims', () => {
  const order = buildSampleOrder();
  const receipt = createReceiptSnapshotFromOrder(order, 'confirmation', { preferredLanguage: 'en' });
  assert.equal(receipt.issuer.brandName, 'BazarMart BD');
  assert.equal(receipt.issuer.website, 'https://bazarmartbd.com');
  assert.equal(receipt.issuer.phoneDisplay, '+880 1766-784315');
  assert.equal(receipt.issuer.whatsappDisplay, '+880 1766-784315');
  assert.equal(receipt.issuer.address.includes('Tejgaon'), true);
  assert.equal('vatNumber' in receipt.issuer, false);
  assert.equal('tinNumber' in receipt.issuer, false);
  assert.equal('registrationNumber' in receipt.issuer, false);
});

test('orderId exceeding 105 characters is rejected instead of silently truncated', () => {
  const longId = 'o'.repeat(106);
  assert.throws(() => buildDeterministicReceiptId(longId, 'confirmation'));
  const maxValidId = 'o'.repeat(105);
  assert.equal(buildDeterministicReceiptId(maxValidId, 'confirmation'), `rcpt_${maxValidId}_confirmation`);
});

test('receiptNumber always satisfies Firestore rules regex format', () => {
  const pattern = /^BM-(CFM|DLV)-[A-Z0-9-]{1,40}$/;
  const longOrderNumber = `BM-${'X'.repeat(80)}`;
  assert.match(buildReceiptNumber(longOrderNumber, 'confirmation'), pattern);
  assert.match(buildReceiptNumber(longOrderNumber, 'delivery'), pattern);
  assert.match(buildReceiptNumber('!!!', 'confirmation'), pattern);
});

test('unverified orders ignore draft verified* totals so receipts match persisted order.total', () => {
  const order = buildSampleOrder({
    pricingVerified: false,
    subtotal: 2000,
    discountAmount: 0,
    deliveryCharge: 70,
    total: 2070,
    verifiedSubtotal: 1500,
    verifiedDiscountAmount: 100,
    verifiedDeliveryCharge: 130,
    verifiedTotal: 1530,
  });
  const receipt = createReceiptSnapshotFromOrder(order, 'confirmation', { preferredLanguage: 'en' });
  assert.equal(receipt.subtotal, 2000);
  assert.equal(receipt.discountAmount, 0);
  assert.equal(receipt.deliveryCharge, 70);
  assert.equal(receipt.total, 2070);
});

test('receipt item name is capped at 180 characters matching order payload and Firestore rules', () => {
  const longName = 'A'.repeat(240);
  const order = buildSampleOrder({
    items: [
      {
        ...buildSampleOrder().items[0],
        name: longName,
      },
    ],
  });
  const receipt = createReceiptSnapshotFromOrder(order, 'confirmation', { preferredLanguage: 'en' });
  assert.equal(receipt.items[0].name.length, 180);
  assert.equal(receipt.items[0].name, 'A'.repeat(180));
});
