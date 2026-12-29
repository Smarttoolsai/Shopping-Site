import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildReviewDocId,
  computeProductOrderCounts,
  computeRatingSummary,
  filterAndSortReviews,
  findVerifiedDeliveredOrderForProduct,
  sanitizeReviewImages,
} from './reviews';
import type { Order, ProductReview } from '../types/commerce';

const makeReview = (overrides: Partial<ProductReview> = {}): ProductReview => ({
  id: 'rev_p1_u1',
  productId: 'p1',
  productSlug: 'item-1',
  productName: 'Item 1',
  ownerId: 'u1',
  reviewerName: 'Tariq Hasan',
  rating: 5,
  comment: 'Great quality and fast delivery inside Dhaka.',
  images: [],
  verifiedPurchase: true,
  status: 'published',
  helpfulCount: 0,
  createdAt: '2026-12-01T10:00:00.000Z',
  updatedAt: '2026-12-01T10:00:00.000Z',
  ...overrides,
});

describe('reviews helpers', () => {
  it('builds deterministic single-review document IDs', () => {
    assert.equal(buildReviewDocId('prod-123', 'user_abc'), 'rev_prod-123_user_abc');
  });

  it('sanitizes review photo URLs and caps at 4 safe HTTPS links', () => {
    const out = sanitizeReviewImages([
      'https://cdn.example.com/1.jpg',
      'http://insecure.example.com/2.jpg',
      'javascript:alert(1)',
      'https://cdn.example.com/../secret.jpg',
      'https://cdn.example.com/1.jpg',
      'https://cdn.example.com/2.jpg',
      'https://cdn.example.com/3.jpg',
      'https://cdn.example.com/4.jpg',
      'https://cdn.example.com/5.jpg',
    ]);
    assert.deepEqual(out, [
      'https://cdn.example.com/1.jpg',
      'https://cdn.example.com/2.jpg',
      'https://cdn.example.com/3.jpg',
      'https://cdn.example.com/4.jpg',
    ]);
  });

  it('computes accurate rating summary ignoring pending/hidden reviews', () => {
    const summary = computeRatingSummary([
      makeReview({ rating: 5, status: 'published' }),
      makeReview({ rating: 4, status: 'published' }),
      makeReview({ rating: 5, status: 'published' }),
      makeReview({ rating: 1, status: 'pending' }),
      makeReview({ rating: 1, status: 'hidden' }),
    ]);
    assert.equal(summary.total, 3);
    assert.equal(summary.average, 4.7);
    assert.deepEqual(summary.breakdown, { '1': 0, '2': 0, '3': 0, '4': 1, '5': 2 });
  });

  it('counts only Confirmed/Processing/Shipped/Delivered orders once per product per order', () => {
    const counts = computeProductOrderCounts([
      { status: 'Delivered', items: [{ productId: 'p1', sku: '', name: '', quantity: 2, unitPrice: 100, lineTotal: 200, imageUrl: '' }, { productId: 'p1', sku: '', name: '', quantity: 1, unitPrice: 100, lineTotal: 100, imageUrl: '' }] },
      { status: 'Confirmed', items: [{ productId: 'p1', sku: '', name: '', quantity: 1, unitPrice: 100, lineTotal: 100, imageUrl: '' }, { productId: 'p2', sku: '', name: '', quantity: 1, unitPrice: 50, lineTotal: 50, imageUrl: '' }] },
      { status: 'Cancelled', items: [{ productId: 'p1', sku: '', name: '', quantity: 5, unitPrice: 100, lineTotal: 500, imageUrl: '' }] },
      { status: 'pending_manual_review', items: [{ productId: 'p2', sku: '', name: '', quantity: 1, unitPrice: 50, lineTotal: 50, imageUrl: '' }] },
    ]);
    assert.equal(counts.get('p1'), 2);
    assert.equal(counts.get('p2'), 1);
  });

  it('finds latest Delivered order containing the product for verified purchase badge', () => {
    const orders = [
      { id: 'ord-1', status: 'Confirmed', createdAt: '2026-12-20T00:00:00Z', items: [{ productId: 'p1', variantLabel: 'Blue' }] },
      { id: 'ord-2', status: 'Delivered', createdAt: '2026-12-10T00:00:00Z', items: [{ productId: 'p1', variantLabel: 'Black' }] },
      { id: 'ord-3', status: 'Delivered', createdAt: '2026-12-15T00:00:00Z', items: [{ productId: 'p1', variantLabel: 'Red' }] },
    ] as unknown as Order[];
    const match = findVerifiedDeliveredOrderForProduct(orders, 'p1');
    assert.ok(match);
    assert.equal(match.order.id, 'ord-3');
    assert.equal(match.variantLabel, 'Red');
  });

  it('filters and sorts reviews accurately', () => {
    const list = [
      makeReview({ id: 'r1', rating: 3, verifiedPurchase: false, helpfulCount: 2, createdAt: '2026-12-01T00:00:00Z' }),
      makeReview({ id: 'r2', rating: 5, verifiedPurchase: true, images: ['https://cdn.example.com/a.jpg'], helpfulCount: 9, createdAt: '2026-12-02T00:00:00Z' }),
      makeReview({ id: 'r3', rating: 4, verifiedPurchase: true, helpfulCount: 1, createdAt: '2026-12-05T00:00:00Z' }),
    ];
    assert.deepEqual(filterAndSortReviews(list, { withPhotosOnly: true }).map((r) => r.id), ['r2']);
    assert.deepEqual(filterAndSortReviews(list, { verifiedOnly: true, sortBy: 'helpful' }).map((r) => r.id), ['r2', 'r3']);
    assert.deepEqual(filterAndSortReviews(list, { starFilter: 3 }).map((r) => r.id), ['r1']);
    assert.deepEqual(filterAndSortReviews(list, { sortBy: 'lowest' }).map((r) => r.id), ['r1', 'r3', 'r2']);
  });
});
