import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  where,
  type DocumentData,
} from 'firebase/firestore';
import { db } from '../firebase';
import type { Order, OrderReceipt, ReceiptLanguage, ReceiptStage } from '../types/commerce';
import {
  buildDeterministicReceiptId,
  canIssueReceipt,
  createReceiptSnapshotFromOrder,
  deriveFallbackReceiptsFromOrder,
  resolveReceiptLanguage,
} from './receiptEngine';
import { isSafeDocumentId } from './validation';

function isPermissionDeniedError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const code = String((err as { code?: unknown }).code || '');
  return code === 'permission-denied' || code.includes('permission-denied');
}

function toIso(value: unknown, fallback = new Date().toISOString()): string {
  if (!value) return fallback;
  if (typeof value === 'string') return value;
  if (typeof value === 'object' && value !== null && 'toDate' in value) {
    const fn = (value as { toDate?: () => Date }).toDate;
    if (typeof fn === 'function') {
      return fn().toISOString();
    }
  }
  return fallback;
}

function mapReceiptDoc(id: string, data: DocumentData): OrderReceipt {
  const issuedIso = toIso(data.issuedAt || data.createdAt);
  return {
    id,
    receiptNumber: String(data.receiptNumber || ''),
    orderId: String(data.orderId || ''),
    orderNumber: String(data.orderNumber || ''),
    ownerId: String(data.ownerId || ''),
    stage: data.stage === 'delivery' ? 'delivery' : 'confirmation',
    language: data.language === 'en' ? 'en' : 'bn',
    issuer: data.issuer as OrderReceipt['issuer'],
    customerName: String(data.customerName || ''),
    customerMobile: String(data.customerMobile || ''),
    ...(data.customerEmail ? { customerEmail: String(data.customerEmail) } : {}),
    deliveryAddress: data.deliveryAddress as OrderReceipt['deliveryAddress'],
    deliveryZone: data.deliveryZone === 'inside-dhaka' ? 'inside-dhaka' : 'outside-dhaka',
    items: Array.isArray(data.items) ? (data.items as OrderReceipt['items']) : [],
    subtotal: Number(data.subtotal) || 0,
    ...(data.couponCode ? { couponCode: String(data.couponCode) } : {}),
    discountAmount: Number(data.discountAmount) || 0,
    deliveryCharge: Number(data.deliveryCharge) || 0,
    total: Number(data.total) || 0,
    paymentMethod: 'COD',
    paymentStatus: (data.paymentStatus || 'unpaid_cod_pending') as OrderReceipt['paymentStatus'],
    orderStatus: (data.orderStatus || 'Confirmed') as OrderReceipt['orderStatus'],
    pricingVerified: Boolean(data.pricingVerified),
    orderDate: toIso(data.orderDate, issuedIso),
    ...(data.confirmedAt ? { confirmedAt: toIso(data.confirmedAt) } : {}),
    ...(data.deliveredAt ? { deliveredAt: toIso(data.deliveredAt) } : {}),
    issuedAt: issuedIso,
    version: Number(data.version) || 1,
  };
}

export async function adminFetchCustomerPreferredLanguage(ownerId?: string): Promise<ReceiptLanguage> {
  const cleanId = String(ownerId || '').trim();
  if (!cleanId || !isSafeDocumentId(cleanId)) return 'bn';
  try {
    const snap = await getDoc(doc(db, 'users', cleanId));
    if (!snap.exists()) return 'bn';
    const data = snap.data();
    return resolveReceiptLanguage(typeof data.preferredLanguage === 'string' ? data.preferredLanguage : null);
  } catch {
    return 'bn';
  }
}

export interface EnsureReceiptResult {
  receipt: OrderReceipt;
  created: boolean;
  persistedInFirestore: boolean;
  rulesPending: boolean;
}

/**
 * Idempotently creates an immutable receipt snapshot in `/receipts/{receiptId}`.
 * Never overwrites an existing receipt. Gracefully falls back to a verified order
 * snapshot if proposed `/receipts` Firestore rules are not yet manually deployed.
 */
export async function adminEnsureReceiptForOrder(
  order: Order,
  stage: ReceiptStage,
  preferredLangOverride?: ReceiptLanguage
): Promise<EnsureReceiptResult> {
  if (!canIssueReceipt(order.status, stage)) {
    throw new Error(`Order status "${order.status}" is not eligible for a "${stage}" receipt.`);
  }

  const receiptId = buildDeterministicReceiptId(order.id, stage);
  const receiptRef = doc(db, 'receipts', receiptId);

  try {
    const existingSnap = await getDoc(receiptRef);
    if (existingSnap.exists()) {
      return {
        receipt: mapReceiptDoc(existingSnap.id, existingSnap.data()),
        created: false,
        persistedInFirestore: true,
        rulesPending: false,
      };
    }

    const language =
      preferredLangOverride || (await adminFetchCustomerPreferredLanguage(order.ownerId || order.customerId));

    const snapshot = createReceiptSnapshotFromOrder(order, stage, {
      preferredLanguage: language,
    });

    await setDoc(receiptRef, {
      ...snapshot,
      createdAt: serverTimestamp(),
    });

    return {
      receipt: snapshot,
      created: true,
      persistedInFirestore: true,
      rulesPending: false,
    };
  } catch (err) {
    if (isPermissionDeniedError(err)) {
      console.warn(
        `[Receipts] Permission denied when persisting ${stage} receipt for order ${order.id}; returning unsaved preview.`
      );
      const language =
        preferredLangOverride || (await adminFetchCustomerPreferredLanguage(order.ownerId || order.customerId));
      const fallback = createReceiptSnapshotFromOrder(order, stage, {
        preferredLanguage: language,
      });
      return {
        receipt: fallback,
        created: false,
        persistedInFirestore: false,
        rulesPending: true,
      };
    }
    throw err;
  }
}

export interface FetchOrderReceiptsResult {
  receipts: OrderReceipt[];
  persistedReceiptIds: string[];
  rulesPending: boolean;
}

/**
 * Fetches persisted immutable receipts for an order. Falls back safely to read-only
 * verified order snapshots when `/receipts` rules have not been deployed yet.
 * Tracks `persistedReceiptIds` so UI accurately distinguishes saved official receipts
 * from unsaved derived previews.
 */
export async function fetchOrderReceiptsForOrder(
  order: Order,
  options: { isAdmin?: boolean; fallbackLanguage?: ReceiptLanguage } = {}
): Promise<FetchOrderReceiptsResult> {
  if (!canIssueReceipt(order.status, 'confirmation') && !canIssueReceipt(order.status, 'delivery')) {
    return { receipts: [], persistedReceiptIds: [], rulesPending: false };
  }

  const ownerId = String(order.ownerId || order.customerId || '').trim();
  const baseQuery = options.isAdmin
    ? query(collection(db, 'receipts'), where('orderId', '==', order.id), limit(10))
    : query(
        collection(db, 'receipts'),
        where('orderId', '==', order.id),
        where('ownerId', '==', ownerId),
        limit(10)
      );

  try {
    const snap = await getDocs(baseQuery);
    const list = snap.docs
      .map((d) => mapReceiptDoc(d.id, d.data()))
      .sort((a, b) => (a.stage === b.stage ? 0 : a.stage === 'confirmation' ? -1 : 1));
    const persistedReceiptIds = list.map((r) => r.id);

    // If order is eligible for a stage that wasn't saved yet, supplement with derived view without mutating DB
    const existingStages = new Set(list.map((r) => r.stage));
    const derived = deriveFallbackReceiptsFromOrder(order, options.fallbackLanguage || 'bn');
    for (const d of derived) {
      if (!existingStages.has(d.stage)) {
        list.push(d);
      }
    }

    return { receipts: list, persistedReceiptIds, rulesPending: false };
  } catch (err) {
    if (isPermissionDeniedError(err)) {
      console.warn(
        `[Receipts] Permission denied when reading receipts for order ${order.id}; showing unsaved preview.`
      );
      return {
        receipts: deriveFallbackReceiptsFromOrder(order, options.fallbackLanguage || 'bn'),
        persistedReceiptIds: [],
        rulesPending: true,
      };
    }
    console.error(`[Receipts] Failed to fetch receipts for order ${order.id}:`, err);
    return {
      receipts: deriveFallbackReceiptsFromOrder(order, options.fallbackLanguage || 'bn'),
      persistedReceiptIds: [],
      rulesPending: false,
    };
  }
}

export async function adminFetchAllReceiptsMap(): Promise<{
  byOrderId: Record<string, OrderReceipt[]>;
  persistedReceiptIds: string[];
  rulesPending: boolean;
}> {
  try {
    const snap = await getDocs(query(collection(db, 'receipts'), limit(500)));
    const byOrderId: Record<string, OrderReceipt[]> = {};
    const persistedReceiptIds: string[] = [];
    for (const docSnap of snap.docs) {
      const receipt = mapReceiptDoc(docSnap.id, docSnap.data());
      persistedReceiptIds.push(receipt.id);
      if (!byOrderId[receipt.orderId]) {
        byOrderId[receipt.orderId] = [];
      }
      byOrderId[receipt.orderId].push(receipt);
    }
    for (const key of Object.keys(byOrderId)) {
      byOrderId[key].sort((a, b) => (a.stage === b.stage ? 0 : a.stage === 'confirmation' ? -1 : 1));
    }
    return { byOrderId, persistedReceiptIds, rulesPending: false };
  } catch (err) {
    if (isPermissionDeniedError(err)) {
      console.warn('[Receipts] Permission denied when listing /receipts; rules may not be deployed yet.');
      return { byOrderId: {}, persistedReceiptIds: [], rulesPending: true };
    }
    console.error('[Receipts] Failed to list /receipts:', err);
    return { byOrderId: {}, persistedReceiptIds: [], rulesPending: false };
  }
}
