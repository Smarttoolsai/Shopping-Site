import type {
  CanonicalOrderStatus,
  OrderEventRecord,
  OrderStatus,
} from '../types/commerce';

/**
 * Module 09: Controlled canonical order lifecycle with explicit legacy compatibility.
 * Never rewrites legacy orders silently.
 */
export const CANONICAL_ORDER_STATUSES: CanonicalOrderStatus[] = [
  'pending',
  'confirmed',
  'processing',
  'packed',
  'ready_for_dispatch',
  'shipped',
  'out_for_delivery',
  'delivered',
  'cancelled',
  'returned',
  'refunded',
  'failed',
];

const LEGACY_TO_CANONICAL_MAP: Record<OrderStatus, CanonicalOrderStatus> = {
  pending_manual_review: 'pending',
  Pending: 'pending',
  Confirmed: 'confirmed',
  Processing: 'processing',
  Shipped: 'shipped',
  Delivered: 'delivered',
  Cancelled: 'cancelled',
  Returned: 'returned',
};

const CANONICAL_TO_LEGACY_MAP: Record<CanonicalOrderStatus, OrderStatus> = {
  pending: 'pending_manual_review',
  confirmed: 'Confirmed',
  processing: 'Processing',
  packed: 'Processing',
  ready_for_dispatch: 'Processing',
  shipped: 'Shipped',
  out_for_delivery: 'Shipped',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
  returned: 'Returned',
  refunded: 'Returned',
  failed: 'Cancelled',
};

export function toCanonicalOrderStatus(
  status: OrderStatus | CanonicalOrderStatus
): CanonicalOrderStatus {
  if ((CANONICAL_ORDER_STATUSES as string[]).includes(status)) {
    return status as CanonicalOrderStatus;
  }
  return LEGACY_TO_CANONICAL_MAP[status as OrderStatus] || 'pending';
}

export function toLegacyCompatibleStatus(status: CanonicalOrderStatus): OrderStatus {
  return CANONICAL_TO_LEGACY_MAP[status] || 'pending_manual_review';
}

export const CANONICAL_ORDER_TRANSITIONS: Record<CanonicalOrderStatus, CanonicalOrderStatus[]> = {
  pending: ['pending', 'confirmed', 'cancelled', 'failed'],
  confirmed: ['confirmed', 'processing', 'cancelled', 'failed'],
  processing: ['processing', 'packed', 'ready_for_dispatch', 'shipped', 'cancelled', 'failed'],
  packed: ['packed', 'ready_for_dispatch', 'shipped', 'cancelled', 'failed'],
  ready_for_dispatch: ['ready_for_dispatch', 'shipped', 'cancelled', 'failed'],
  shipped: ['shipped', 'out_for_delivery', 'delivered', 'returned', 'failed'],
  out_for_delivery: ['out_for_delivery', 'delivered', 'returned', 'failed'],
  delivered: ['delivered', 'returned', 'refunded'],
  cancelled: ['cancelled', 'refunded'],
  returned: ['returned', 'refunded'],
  refunded: ['refunded'],
  failed: ['failed', 'cancelled'],
};

export function isValidCanonicalTransition(
  from: OrderStatus | CanonicalOrderStatus,
  to: OrderStatus | CanonicalOrderStatus
): boolean {
  const canonicalFrom = toCanonicalOrderStatus(from);
  const canonicalTo = toCanonicalOrderStatus(to);
  return CANONICAL_ORDER_TRANSITIONS[canonicalFrom].includes(canonicalTo);
}

export function assertValidCanonicalTransition(
  from: OrderStatus | CanonicalOrderStatus,
  to: OrderStatus | CanonicalOrderStatus
): void {
  if (!isValidCanonicalTransition(from, to)) {
    throw new Error(
      `Invalid order status transition from "${toCanonicalOrderStatus(from)}" to "${toCanonicalOrderStatus(to)}".`
    );
  }
}

/**
 * Module 12 & 16: Customer cancellation & return eligibility rules.
 */
export function canCustomerCancelOrder(
  status: OrderStatus | CanonicalOrderStatus
): boolean {
  const canonical = toCanonicalOrderStatus(status);
  return canonical === 'pending' || canonical === 'confirmed';
}

export function canRequestOrderReturn(
  status: OrderStatus | CanonicalOrderStatus,
  deliveredAtIso: string | undefined,
  returnWindowDays: number,
  nowMs: number = Date.now()
): { eligible: boolean; reason?: string } {
  const canonical = toCanonicalOrderStatus(status);
  if (canonical !== 'delivered') {
    return { eligible: false, reason: 'Returns can only be requested for delivered orders.' };
  }
  if (!deliveredAtIso) {
    return { eligible: true };
  }
  const deliveredMs = Date.parse(deliveredAtIso);
  if (!Number.isFinite(deliveredMs)) {
    return { eligible: true };
  }
  const windowMs = Math.max(0, Math.round(returnWindowDays)) * 24 * 60 * 60 * 1000;
  if (nowMs > deliveredMs + windowMs) {
    return {
      eligible: false,
      reason: `Return window of ${Math.max(0, Math.round(returnWindowDays))} day(s) has expired.`,
    };
  }
  return { eligible: true };
}

/**
 * Module 17: Deterministic event ID to prevent duplicate timeline entries.
 */
export function buildOrderEventId(orderId: string, eventKey: string): string {
  const cleanOrder = orderId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 60) || 'ord';
  const cleanKey = eventKey.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 56) || 'evt';
  return `evt_${cleanOrder}_${cleanKey}`.slice(0, 128);
}

/**
 * Module 12 & 17: Filter events for customer display — never expose admin-only
 * or private supplier notes, references, or costs.
 */
export function filterCustomerSafeTimeline(
  events: OrderEventRecord[]
): OrderEventRecord[] {
  return events
    .filter((evt) => evt.visibility === 'customer')
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

export function formatCanonicalStatusLabel(
  status: CanonicalOrderStatus | OrderStatus,
  lang: 'en' | 'bn' = 'en'
): string {
  const c = toCanonicalOrderStatus(status);
  if (lang === 'bn') {
    switch (c) {
      case 'pending': return 'যাচাইয়ের অপেক্ষায়';
      case 'confirmed': return 'নিশ্চিত';
      case 'processing': return 'প্রস্তুত হচ্ছে';
      case 'packed': return 'প্যাক করা হয়েছে';
      case 'ready_for_dispatch': return 'পাঠানোর জন্য প্রস্তুত';
      case 'shipped': return 'পাঠানো হয়েছে';
      case 'out_for_delivery': return 'ডেলিভারির পথে';
      case 'delivered': return 'ডেলিভারি সম্পন্ন';
      case 'cancelled': return 'বাতিল';
      case 'returned': return 'ফেরত এসেছে';
      case 'refunded': return 'রিফান্ড সম্পন্ন';
      case 'failed': return 'ব্যর্থ';
    }
  }
  switch (c) {
    case 'pending': return 'Pending Review';
    case 'confirmed': return 'Confirmed';
    case 'processing': return 'Processing';
    case 'packed': return 'Packed';
    case 'ready_for_dispatch': return 'Ready for Dispatch';
    case 'shipped': return 'Shipped';
    case 'out_for_delivery': return 'Out for Delivery';
    case 'delivered': return 'Delivered';
    case 'cancelled': return 'Cancelled';
    case 'returned': return 'Returned';
    case 'refunded': return 'Refunded';
    case 'failed': return 'Failed';
  }
}
