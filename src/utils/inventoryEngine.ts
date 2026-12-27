import type {
  InventoryMovementRecord,
  InventoryMovementType,
  InventoryRecord,
  StockReservationRecord,
} from '../types/commerce';
import { deriveProductAvailability } from './supplierHelpers';
import { isSafeDocumentId } from './validation';

/**
 * Module 05: Inventory-safe pure calculation helpers.
 * Note: Client code MUST NOT perform insecure stock locking; actual reservations
 * execute strictly inside server transactions when `inventoryReservationEnabled` is true.
 */

export const DEFAULT_RESERVATION_TTL_MINUTES = 30;
export const DEFAULT_LOW_STOCK_THRESHOLD = 5;

export function computeAvailableQty(onHandQty: number, reservedQty: number): number {
  return Math.max(0, Math.round(onHandQty) - Math.max(0, Math.round(reservedQty)));
}

export function buildInventoryRecord(params: {
  productId: string;
  onHandQty: number;
  reservedQty?: number;
  lowStockThreshold?: number;
  isArchived?: boolean;
  updatedBy?: string;
  nowIso?: string;
}): InventoryRecord {
  if (!isSafeDocumentId(params.productId)) {
    throw new Error('Invalid productId for inventory record.');
  }
  const onHandQty = Math.max(0, Math.round(params.onHandQty));
  const reservedQty = Math.max(0, Math.min(onHandQty, Math.round(params.reservedQty ?? 0)));
  const lowStockThreshold = Math.max(
    0,
    Math.round(params.lowStockThreshold ?? DEFAULT_LOW_STOCK_THRESHOLD)
  );
  const availableQty = computeAvailableQty(onHandQty, reservedQty);

  return {
    productId: params.productId,
    onHandQty,
    reservedQty,
    availableQty,
    lowStockThreshold,
    availability: deriveProductAvailability(availableQty, Boolean(params.isArchived), lowStockThreshold),
    ...(params.updatedBy ? { updatedBy: params.updatedBy } : {}),
    updatedAt: params.nowIso || new Date().toISOString(),
  };
}

export function applyManualInventoryDelta(
  current: InventoryRecord,
  deltaQty: number,
  reason: string,
  actorId: string,
  nowIso: string = new Date().toISOString()
): { next: InventoryRecord; movement: InventoryMovementRecord } {
  if (!Number.isInteger(deltaQty) || deltaQty === 0) {
    throw new Error('Inventory adjustment delta must be a non-zero integer.');
  }
  const nextOnHand = current.onHandQty + deltaQty;
  if (nextOnHand < 0) {
    throw new Error(
      `Cannot reduce stock below zero (current on-hand: ${current.onHandQty}, delta: ${deltaQty}).`
    );
  }
  if (nextOnHand < current.reservedQty) {
    throw new Error(
      `Cannot reduce on-hand stock below currently reserved quantity (${current.reservedQty}).`
    );
  }
  const cleanReason = reason.trim().slice(0, 240);
  if (cleanReason.length < 3) {
    throw new Error('Provide a brief reason for the inventory adjustment.');
  }
  const next: InventoryRecord = {
    ...current,
    onHandQty: nextOnHand,
    availableQty: computeAvailableQty(nextOnHand, current.reservedQty),
    availability: deriveProductAvailability(
      computeAvailableQty(nextOnHand, current.reservedQty),
      false,
      current.lowStockThreshold
    ),
    updatedBy: actorId,
    updatedAt: nowIso,
  };
  const movement: InventoryMovementRecord = {
    id: `mov_${current.productId}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`.slice(0, 128),
    productId: current.productId,
    type: 'manual_adjustment',
    deltaQty,
    onHandAfter: next.onHandQty,
    reservedAfter: next.reservedQty,
    reason: cleanReason,
    actorType: 'admin',
    actorId,
    createdAt: nowIso,
  };
  return { next, movement };
}

export function buildInventoryMovementId(
  type: InventoryMovementType,
  productId: string,
  referenceId: string
): string {
  const safeProd = productId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40);
  const safeRef = referenceId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48);
  const safeType = type.replace(/[^a-z_]/g, '').slice(0, 20);
  return `mov_${safeType}_${safeProd}_${safeRef}`.slice(0, 128);
}

export function isReservationExpired(
  reservation: Pick<StockReservationRecord, 'status' | 'expiresAt'>,
  nowMs: number = Date.now()
): boolean {
  if (reservation.status !== 'active') return false;
  const expiresMs = Date.parse(reservation.expiresAt);
  if (!Number.isFinite(expiresMs)) return false;
  return nowMs >= expiresMs;
}
