import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDeterministicOrderId,
  composeDeliveryAddress,
  computeCartSignature,
  getAllowedNextOrderStatuses,
  getStockActionForTransition,
  hasVerifiedPriceChange,
  isValidOrderTransition,
  normalizeOrderStatus,
} from './orderWorkflow';
import { isSafeDocumentId } from './validation';

test('order status transition validation prevents invalid jumps', () => {
  assert.equal(normalizeOrderStatus('Pending'), 'pending_manual_review');
  assert.equal(normalizeOrderStatus('Confirmed'), 'Confirmed');

  // Allowed forward flow
  assert.equal(isValidOrderTransition('pending_manual_review', 'Confirmed'), true);
  assert.equal(isValidOrderTransition('pending_manual_review', 'Cancelled'), true);
  assert.equal(isValidOrderTransition('Confirmed', 'Processing'), true);
  assert.equal(isValidOrderTransition('Processing', 'Shipped'), true);
  assert.equal(isValidOrderTransition('Shipped', 'Delivered'), true);
  assert.equal(isValidOrderTransition('Delivered', 'Returned'), true);

  // Blocked jumps
  assert.equal(isValidOrderTransition('pending_manual_review', 'Delivered'), false);
  assert.equal(isValidOrderTransition('pending_manual_review', 'Shipped'), false);
  assert.equal(isValidOrderTransition('Cancelled', 'Confirmed'), false);
  assert.equal(isValidOrderTransition('Delivered', 'Confirmed'), false);
  assert.deepEqual(getAllowedNextOrderStatuses('Cancelled'), ['Cancelled']);
});

test('buildDeterministicOrderId generates safe, identical IDs for same key', () => {
  const id1 = buildDeterministicOrderId('uid_ABC123xyz', '550e8400-e29b-41d4-a716-446655440000');
  const id2 = buildDeterministicOrderId('uid_ABC123xyz', '550e8400-e29b-41d4-a716-446655440000');
  const id3 = buildDeterministicOrderId('uid_ABC123xyz', '660e8400-e29b-41d4-a716-446655440001');

  assert.equal(id1, id2);
  assert.notEqual(id1, id3);
  assert.equal(isSafeDocumentId(id1), true);
  assert.ok(id1.startsWith('ord_'));
  assert.ok(id1.length <= 128);
});

test('composeDeliveryAddress folds area and landmark safely within schema limits', () => {
  const result = composeDeliveryAddress({
    areaOrVillage: 'Uttara Sector 7',
    fullAddress: 'House 14, Road 9',
    landmark: 'Near Azampur Bus Stand',
    instructions: 'Call before delivery',
  });
  assert.equal(result.fullAddress, 'Uttara Sector 7, House 14, Road 9');
  assert.equal(result.instructions, 'Landmark: Near Azampur Bus Stand | Call before delivery');

  const noDupe = composeDeliveryAddress({
    areaOrVillage: 'Dhanmondi',
    fullAddress: 'House 5, Road 27, Dhanmondi',
  });
  assert.equal(noDupe.fullAddress, 'House 5, Road 27, Dhanmondi');
  assert.equal(noDupe.instructions, '');
});

test('computeCartSignature is stable regardless of item ordering', () => {
  const a = computeCartSignature(
    [
      { productId: 'p2', quantity: 1, sellingPrice: 500 },
      { productId: 'p1', variantId: 'v1', quantity: 2, sellingPrice: 1000 },
    ],
    'bazar10'
  );
  const b = computeCartSignature(
    [
      { productId: 'p1', variantId: 'v1', quantity: 2, sellingPrice: 1000 },
      { productId: 'p2', quantity: 1, sellingPrice: 500 },
    ],
    'BAZAR10'
  );
  assert.equal(a, b);
});

test('stock action helper deducts only on confirm and releases on cancel/return', () => {
  assert.equal(getStockActionForTransition('pending_manual_review', 'Confirmed', false), 'deduct');
  assert.equal(getStockActionForTransition('pending_manual_review', 'Confirmed', true), 'none');
  assert.equal(getStockActionForTransition('Confirmed', 'Processing', true), 'none');
  assert.equal(getStockActionForTransition('Confirmed', 'Cancelled', true), 'release');
  assert.equal(getStockActionForTransition('Confirmed', 'Cancelled', false), 'none');
  assert.equal(getStockActionForTransition('Shipped', 'Returned', true), 'release');
});

test('hasVerifiedPriceChange detects mismatch between estimate and verified total', () => {
  assert.equal(hasVerifiedPriceChange({ pricingVerified: false, estimatedTotal: 1000, total: 1200 }), false);
  assert.equal(hasVerifiedPriceChange({ pricingVerified: true, estimatedTotal: 1000, total: 1000 }), false);
  assert.equal(hasVerifiedPriceChange({ pricingVerified: true, estimatedTotal: 1000, total: 1150 }), true);
});
