import type { OrderStatus } from '../types/commerce';
import { isSafeDocumentId } from './validation';

/**
 * Normalize legacy 'Pending' status to canonical 'pending_manual_review'.
 */
export function normalizeOrderStatus(status: OrderStatus): OrderStatus {
  return status === 'Pending' ? 'pending_manual_review' : status;
}

/**
 * Allowed forward/terminal status transitions that align with existing
 * Firestore security rules:
 * ['pending_manual_review', 'Pending', 'Confirmed', 'Processing', 'Shipped', 'Delivered', 'Cancelled', 'Returned']
 *
 * Prevents invalid jumps (e.g., Pending -> Delivered directly or reviving Cancelled/Delivered arbitrarily).
 */
export const ALLOWED_ORDER_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  pending_manual_review: ['pending_manual_review', 'Confirmed', 'Cancelled'],
  Pending: ['pending_manual_review', 'Pending', 'Confirmed', 'Cancelled'],
  Confirmed: ['Confirmed', 'Processing', 'Cancelled'],
  Processing: ['Processing', 'Shipped', 'Cancelled'],
  Shipped: ['Shipped', 'Delivered', 'Returned'],
  Delivered: ['Delivered', 'Returned'],
  Cancelled: ['Cancelled'],
  Returned: ['Returned'],
};

export function getAllowedNextOrderStatuses(current: OrderStatus): OrderStatus[] {
  return ALLOWED_ORDER_TRANSITIONS[current] || [current];
}

export function isValidOrderTransition(from: OrderStatus, to: OrderStatus): boolean {
  if (from === to) return true;
  const allowed = getAllowedNextOrderStatuses(from);
  return allowed.includes(to);
}

/**
 * Generate a safe, deterministic Firestore document ID from owner UID + idempotency key.
 * This ensures repeated submits / network retries / page refreshes map to the exact same
 * order document instead of creating duplicates.
 */
export function buildDeterministicOrderId(ownerId: string, idempotencyKey: string): string {
  const safeUid = ownerId.replace(/[^a-zA-Z0-9]/g, '').slice(0, 12) || 'user';
  const safeKey = idempotencyKey.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
  if (safeKey.length >= 8) {
    const candidate = `ord_${safeUid}_${safeKey}`.slice(0, 105);
    if (isSafeDocumentId(candidate)) {
      return candidate;
    }
  }
  const fallback = `ord_${safeUid}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  return fallback.slice(0, 105);
}

/**
 * Fold optional Area/Village and Landmark into the existing Firestore-rule-compliant
 * address fields (`fullAddress` and `instructions`) so no extra keys are added to
 * `order.address` (which strictly enforces `hasOnly(['division','district','upazila','fullAddress','instructions'])`).
 */
export function composeDeliveryAddress(params: {
  areaOrVillage?: string;
  fullAddress: string;
  landmark?: string;
  instructions?: string;
}): { fullAddress: string; instructions: string } {
  const area = (params.areaOrVillage || '').trim();
  const baseAddress = params.fullAddress.trim();
  const landmark = (params.landmark || '').trim();
  const note = (params.instructions || '').trim();

  const fullAddress =
    area && !baseAddress.toLowerCase().includes(area.toLowerCase())
      ? `${area}, ${baseAddress}`.slice(0, 300)
      : baseAddress.slice(0, 300);

  const instructionParts: string[] = [];
  if (landmark) instructionParts.push(`Landmark: ${landmark}`);
  if (note) instructionParts.push(note);

  return {
    fullAddress,
    instructions: instructionParts.join(' | ').slice(0, 240),
  };
}

/**
 * Compute a stable cart signature so a pending checkout idempotency key is reused
 * across accidental double-clicks or reloads for the same cart, and regenerated
 * only when the customer changes the cart or after a confirmed submission.
 */
export function computeCartSignature(
  items: Array<{ productId: string; variantId?: string; quantity: number; sellingPrice: number }>,
  couponCode?: string | null
): string {
  const normalized = [...items]
    .map((i) => `${i.productId}:${i.variantId || ''}:${i.quantity}:${Math.round(i.sellingPrice)}`)
    .sort()
    .join('|');
  return `${normalized}::${(couponCode || '').trim().toUpperCase()}`;
}

/**
 * Create a collision-resistant idempotency token suitable for Firestore doc IDs.
 */
export function createIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID().replace(/[^a-zA-Z0-9-]/g, '');
  }
  return `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}_${Math.random()
    .toString(36)
    .slice(2, 8)}`;
}

/**
 * Check whether an order should display a pricing-change notice comparing original
 * estimate vs admin-verified total.
 */
export function hasVerifiedPriceChange(order: {
  pricingVerified?: boolean;
  estimatedTotal?: number;
  total: number;
}): boolean {
  if (!order.pricingVerified) return false;
  if (typeof order.estimatedTotal !== 'number') return false;
  return Math.round(order.estimatedTotal) !== Math.round(order.total);
}

/**
 * Determine whether moving from `current` to `next` should deduct or release stock.
 */
export function getStockActionForTransition(
  currentStatus: OrderStatus,
  nextStatus: OrderStatus,
  stockAlreadyDeducted: boolean
): 'deduct' | 'release' | 'none' {
  const normCurrent = normalizeOrderStatus(currentStatus);
  const normNext = normalizeOrderStatus(nextStatus);

  if (
    !stockAlreadyDeducted &&
    normCurrent === 'pending_manual_review' &&
    (normNext === 'Confirmed' || normNext === 'Processing' || normNext === 'Shipped')
  ) {
    return 'deduct';
  }
  if (stockAlreadyDeducted && (normNext === 'Cancelled' || normNext === 'Returned')) {
    return 'release';
  }
  return 'none';
}

/**
 * Format an actor-stamped status history note for audit transparency.
 */
export function formatAuditHistoryNote(note: string, actorLabel?: string): string {
  const cleanNote = note.trim();
  const cleanActor = (actorLabel || '').trim();
  if (!cleanActor) return cleanNote.slice(0, 400);
  if (!cleanNote) return `Updated by ${cleanActor}`.slice(0, 400);
  return `${cleanNote} [by ${cleanActor}]`.slice(0, 400);
}
