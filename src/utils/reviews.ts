import type { Order, ProductReview, RatingSummary } from '../types/commerce';
import { isValidSafeHttpsUrl } from './productMedia';

export const REVIEW_STATUSES_PUBLIC = ['published'] as const;
export const COUNTED_ORDER_STATUSES = ['Confirmed', 'Processing', 'Shipped', 'Delivered'] as const;

export function buildReviewDocId(productId: string, userId: string): string {
  const cleanProd = productId.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 60);
  const cleanUid = userId.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 60);
  return `rev_${cleanProd}_${cleanUid}`;
}

export function sanitizeReviewImages(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const trimmed = item.trim();
    if (!trimmed || trimmed.includes('..') || !isValidSafeHttpsUrl(trimmed)) continue;
    if (seen.has(trimmed)) continue;
    seen.add(trimmed);
    out.push(trimmed);
    if (out.length >= 4) break;
  }
  return out;
}

export function computeRatingSummary(reviews: ReadonlyArray<Pick<ProductReview, 'rating' | 'status'>>): RatingSummary {
  const breakdown: Record<'1' | '2' | '3' | '4' | '5', number> = {
    '1': 0,
    '2': 0,
    '3': 0,
    '4': 0,
    '5': 0,
  };
  let sum = 0;
  let total = 0;
  for (const rev of reviews) {
    if (rev.status !== 'published') continue;
    const stars = Math.round(Number(rev.rating));
    if (stars < 1 || stars > 5) continue;
    const key = String(stars) as '1' | '2' | '3' | '4' | '5';
    breakdown[key] += 1;
    sum += stars;
    total += 1;
  }
  const average = total > 0 ? Math.round((sum / total) * 10) / 10 : 0;
  return { average, total, breakdown };
}

export function computeProductOrderCounts(orders: ReadonlyArray<Pick<Order, 'status' | 'items'>>): Map<string, number> {
  const countedSet = new Set<string>(COUNTED_ORDER_STATUSES);
  const counts = new Map<string, number>();
  for (const order of orders) {
    if (!countedSet.has(order.status)) continue;
    const seenInOrder = new Set<string>();
    for (const item of order.items || []) {
      if (!item.productId || seenInOrder.has(item.productId)) continue;
      seenInOrder.add(item.productId);
      counts.set(item.productId, (counts.get(item.productId) || 0) + 1);
    }
  }
  return counts;
}

export function findVerifiedDeliveredOrderForProduct(
  orders: ReadonlyArray<Order>,
  productId: string
): { order: Order; variantLabel?: string } | null {
  const candidates = orders
    .filter((o) => o.status === 'Delivered')
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  for (const order of candidates) {
    const match = (order.items || []).find((it) => it.productId === productId);
    if (match) {
      return { order, variantLabel: match.variantLabel };
    }
  }
  return null;
}

export type ReviewSortOption = 'newest' | 'helpful' | 'highest' | 'lowest';

export function filterAndSortReviews(
  reviews: ReadonlyArray<ProductReview>,
  opts: {
    starFilter?: number | null;
    verifiedOnly?: boolean;
    withPhotosOnly?: boolean;
    sortBy?: ReviewSortOption;
  }
): ProductReview[] {
  let list = [...reviews];
  if (opts.starFilter && opts.starFilter >= 1 && opts.starFilter <= 5) {
    list = list.filter((r) => Math.round(r.rating) === opts.starFilter);
  }
  if (opts.verifiedOnly) {
    list = list.filter((r) => r.verifiedPurchase);
  }
  if (opts.withPhotosOnly) {
    list = list.filter((r) => Array.isArray(r.images) && r.images.length > 0);
  }
  const sortBy = opts.sortBy || 'newest';
  if (sortBy === 'helpful') {
    list.sort((a, b) => {
      if (b.helpfulCount !== a.helpfulCount) return b.helpfulCount - a.helpfulCount;
      return b.createdAt.localeCompare(a.createdAt);
    });
  } else if (sortBy === 'highest') {
    list.sort((a, b) => {
      if (b.rating !== a.rating) return b.rating - a.rating;
      return b.createdAt.localeCompare(a.createdAt);
    });
  } else if (sortBy === 'lowest') {
    list.sort((a, b) => {
      if (a.rating !== b.rating) return a.rating - b.rating;
      return b.createdAt.localeCompare(a.createdAt);
    });
  } else {
    list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }
  return list;
}

export function getRatingLabel(rating: number, lang: 'bn' | 'en'): string {
  if (rating >= 5) return lang === 'bn' ? 'অসাধারণ!' : 'Excellent!';
  if (rating >= 4) return lang === 'bn' ? 'খুব ভালো' : 'Very Good';
  if (rating >= 3) return lang === 'bn' ? 'মোটামুটি ভালো' : 'Good';
  if (rating >= 2) return lang === 'bn' ? 'মান তেমন নয়' : 'Fair';
  if (rating >= 1) return lang === 'bn' ? 'পছন্দ হয়নি' : 'Poor';
  return lang === 'bn' ? 'রেটিং দিন' : 'Tap to rate';
}

export function maskReviewerDisplayName(name: string): string {
  const cleaned = String(name || '').trim();
  if (!cleaned) return 'Verified Buyer';
  return cleaned.slice(0, 80);
}
