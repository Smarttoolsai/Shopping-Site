import type {
  InventoryMovementRecord,
  InventoryRecord,
  StockReservationRecord,
} from '../../../src/types/commerce';
import {
  applyManualInventoryDelta,
  buildInventoryMovementId,
  computeAvailableQty,
  DEFAULT_RESERVATION_TTL_MINUTES,
  isReservationExpired,
} from '../../../src/utils/inventoryEngine';
import { deriveProductAvailability } from '../../../src/utils/supplierHelpers';
import { ConflictError, FeatureDisabledError, NotFoundError } from '../../backend/errors';

/**
 * MODULE 05 — SERVER-SIDE ONLY: Transaction-safe Inventory Service.
 *
 * Designed to execute inside a trusted server transaction (Firestore Admin SDK transaction
 * in production, or in-memory fake in local unit tests).
 * Inactive by default behind `inventoryReservationEnabled = false`.
 */
export interface InventoryTxContext {
  getInventory(productId: string): Promise<InventoryRecord | null>;
  setInventory(record: InventoryRecord): Promise<void>;
  getReservation(reservationId: string): Promise<StockReservationRecord | null>;
  setReservation(record: StockReservationRecord): Promise<void>;
  setMovement(record: InventoryMovementRecord): Promise<void>;
}

export interface InventoryStoreAdapter {
  runTransaction<T>(fn: (tx: InventoryTxContext) => Promise<T>): Promise<T>;
}

export class InventoryService {
  private readonly store: InventoryStoreAdapter;
  private readonly reservationEnabled: () => boolean;
  private readonly ttlMinutes: number;

  constructor(
    store: InventoryStoreAdapter,
    options: { reservationEnabled?: () => boolean; ttlMinutes?: number } = {}
  ) {
    this.store = store;
    this.reservationEnabled = options.reservationEnabled || (() => false);
    this.ttlMinutes = options.ttlMinutes ?? DEFAULT_RESERVATION_TTL_MINUTES;
  }

  private assertEnabled(): void {
    if (!this.reservationEnabled()) {
      throw new FeatureDisabledError('inventoryReservationEnabled');
    }
  }

  async reserveForOrder(params: {
    orderId: string;
    idempotencyKey: string;
    items: Array<{ productId: string; variantId?: string; quantity: number }>;
    actorId: string;
    nowIso?: string;
  }): Promise<StockReservationRecord> {
    this.assertEnabled();
    const nowIso = params.nowIso || new Date().toISOString();
    const reservationId = `res_${params.orderId}`.slice(0, 128);
    const expiresAt = new Date(Date.parse(nowIso) + this.ttlMinutes * 60_000).toISOString();

    return this.store.runTransaction(async (tx) => {
      const existing = await tx.getReservation(reservationId);
      if (existing) {
        return existing;
      }

      const qtyByProduct = new Map<string, number>();
      for (const item of params.items) {
        qtyByProduct.set(item.productId, (qtyByProduct.get(item.productId) || 0) + item.quantity);
      }

      // Check availability across every product before mutating any record (atomic oversell guard).
      const loaded = new Map<string, InventoryRecord>();
      for (const [productId, needed] of qtyByProduct.entries()) {
        const inv = await tx.getInventory(productId);
        if (!inv) {
          throw new NotFoundError(`Inventory record missing for product "${productId}".`);
        }
        const available = computeAvailableQty(inv.onHandQty, inv.reservedQty);
        if (available < needed) {
          throw new ConflictError(
            `Insufficient available stock for "${productId}" (available: ${available}, requested: ${needed}).`
          );
        }
        loaded.set(productId, inv);
      }

      for (const [productId, needed] of qtyByProduct.entries()) {
        const inv = loaded.get(productId)!;
        const nextReserved = inv.reservedQty + needed;
        const nextAvailable = computeAvailableQty(inv.onHandQty, nextReserved);
        await tx.setInventory({
          ...inv,
          reservedQty: nextReserved,
          availableQty: nextAvailable,
          availability: deriveProductAvailability(nextAvailable, false, inv.lowStockThreshold),
          updatedAt: nowIso,
        });
        await tx.setMovement({
          id: buildInventoryMovementId('reservation_hold', productId, reservationId),
          productId,
          type: 'reservation_hold',
          deltaQty: -needed,
          onHandAfter: inv.onHandQty,
          reservedAfter: nextReserved,
          orderId: params.orderId,
          reservationId,
          reason: `Stock reserved for order ${params.orderId}`,
          actorType: 'system',
          actorId: params.actorId,
          createdAt: nowIso,
        });
      }

      const reservation: StockReservationRecord = {
        id: reservationId,
        orderId: params.orderId,
        idempotencyKey: params.idempotencyKey,
        items: params.items,
        status: 'active',
        expiresAt,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      await tx.setReservation(reservation);
      return reservation;
    });
  }

  async releaseReservation(params: {
    reservationId: string;
    reason: string;
    actorId: string;
    expired?: boolean;
    nowIso?: string;
  }): Promise<{ released: boolean; reservation: StockReservationRecord }> {
    this.assertEnabled();
    const nowIso = params.nowIso || new Date().toISOString();

    return this.store.runTransaction(async (tx) => {
      const reservation = await tx.getReservation(params.reservationId);
      if (!reservation) {
        throw new NotFoundError(`Reservation "${params.reservationId}" not found.`);
      }
      if (reservation.status !== 'active') {
        return { released: false, reservation };
      }
      if (params.expired && !isReservationExpired(reservation, Date.parse(nowIso))) {
        return { released: false, reservation };
      }

      const qtyByProduct = new Map<string, number>();
      for (const item of reservation.items) {
        qtyByProduct.set(item.productId, (qtyByProduct.get(item.productId) || 0) + item.quantity);
      }

      for (const [productId, qty] of qtyByProduct.entries()) {
        const inv = await tx.getInventory(productId);
        if (!inv) continue;
        const nextReserved = Math.max(0, inv.reservedQty - qty);
        const nextAvailable = computeAvailableQty(inv.onHandQty, nextReserved);
        await tx.setInventory({
          ...inv,
          reservedQty: nextReserved,
          availableQty: nextAvailable,
          availability: deriveProductAvailability(nextAvailable, false, inv.lowStockThreshold),
          updatedAt: nowIso,
        });
        await tx.setMovement({
          id: buildInventoryMovementId(
            params.expired ? 'reservation_expiry' : 'reservation_release',
            productId,
            reservation.id
          ),
          productId,
          type: params.expired ? 'reservation_expiry' : 'reservation_release',
          deltaQty: qty,
          onHandAfter: inv.onHandQty,
          reservedAfter: nextReserved,
          orderId: reservation.orderId,
          reservationId: reservation.id,
          reason: params.reason.slice(0, 240),
          actorType: params.expired ? 'system' : 'admin',
          actorId: params.actorId,
          createdAt: nowIso,
        });
      }

      const updated: StockReservationRecord = {
        ...reservation,
        status: params.expired ? 'expired' : 'released',
        updatedAt: nowIso,
      };
      await tx.setReservation(updated);
      return { released: true, reservation: updated };
    });
  }

  /**
   * Atomically converts an active stock reservation into a committed deduction
   * when an order is dispatched or confirmed for manual fulfillment.
   *
   * Note for manual/dropshipping items whose supplier stock is unknown:
   * Keep those products at availability `manual_check` instead of inventing stock
   * counts or creating automatic reservations.
   */
  async commitReservation(params: {
    reservationId: string;
    reason: string;
    actorId: string;
    nowIso?: string;
  }): Promise<{ committed: boolean; reservation: StockReservationRecord }> {
    this.assertEnabled();
    const nowIso = params.nowIso || new Date().toISOString();

    return this.store.runTransaction(async (tx) => {
      const reservation = await tx.getReservation(params.reservationId);
      if (!reservation) {
        throw new NotFoundError(`Reservation "${params.reservationId}" not found.`);
      }
      if (reservation.status === 'committed') {
        return { committed: false, reservation };
      }
      if (reservation.status !== 'active') {
        throw new ConflictError(
          `Reservation "${reservation.id}" cannot be committed from status "${reservation.status}".`
        );
      }

      const qtyByProduct = new Map<string, number>();
      for (const item of reservation.items) {
        qtyByProduct.set(item.productId, (qtyByProduct.get(item.productId) || 0) + item.quantity);
      }

      for (const [productId, qty] of qtyByProduct.entries()) {
        const inv = await tx.getInventory(productId);
        if (!inv) {
          throw new NotFoundError(`Inventory record missing for product "${productId}".`);
        }
        if (inv.onHandQty < qty) {
          throw new ConflictError(
            `Cannot commit reservation for "${productId}": on-hand stock (${inv.onHandQty}) is below reserved quantity (${qty}).`
          );
        }
        const nextOnHand = inv.onHandQty - qty;
        const nextReserved = Math.max(0, inv.reservedQty - qty);
        const nextAvailable = computeAvailableQty(nextOnHand, nextReserved);
        await tx.setInventory({
          ...inv,
          onHandQty: nextOnHand,
          reservedQty: nextReserved,
          availableQty: nextAvailable,
          availability: deriveProductAvailability(nextAvailable, false, inv.lowStockThreshold),
          updatedAt: nowIso,
        });
        await tx.setMovement({
          id: buildInventoryMovementId('order_deduct', productId, reservation.id),
          productId,
          type: 'order_deduct',
          deltaQty: -qty,
          onHandAfter: nextOnHand,
          reservedAfter: nextReserved,
          orderId: reservation.orderId,
          reservationId: reservation.id,
          reason: params.reason.slice(0, 240),
          actorType: 'admin',
          actorId: params.actorId,
          createdAt: nowIso,
        });
      }

      const updated: StockReservationRecord = {
        ...reservation,
        status: 'committed',
        updatedAt: nowIso,
      };
      await tx.setReservation(updated);
      return { committed: true, reservation: updated };
    });
  }

  async manualAdjust(params: {
    productId: string;
    deltaQty: number;
    reason: string;
    actorId: string;
    nowIso?: string;
  }): Promise<{ inventory: InventoryRecord; movement: InventoryMovementRecord }> {
    return this.store.runTransaction(async (tx) => {
      const current = await tx.getInventory(params.productId);
      if (!current) {
        throw new NotFoundError(`Inventory record missing for product "${params.productId}".`);
      }
      const { next, movement } = applyManualInventoryDelta(
        current,
        params.deltaQty,
        params.reason,
        params.actorId,
        params.nowIso
      );
      await tx.setInventory(next);
      await tx.setMovement(movement);
      return { inventory: next, movement };
    });
  }

  /**
   * Idempotent expiry-cleanup helper for an explicit bounded list of candidate
   * reservation IDs. Does NOT start any scheduled job or full-collection scan.
   */
  async expireStaleReservations(params: {
    reservationIds: string[];
    actorId: string;
    nowIso?: string;
    maxBatchSize?: number;
  }): Promise<{
    checked: number;
    expired: number;
    skipped: number;
    errors: Array<{ reservationId: string; message: string }>;
  }> {
    this.assertEnabled();
    const limit = Math.max(1, Math.min(params.maxBatchSize ?? 100, 400));
    const uniqueIds = [...new Set(params.reservationIds.filter(Boolean))].slice(0, limit);
    const nowIso = params.nowIso || new Date().toISOString();

    let expired = 0;
    let skipped = 0;
    const errors: Array<{ reservationId: string; message: string }> = [];

    for (const reservationId of uniqueIds) {
      try {
        const res = await this.releaseReservation({
          reservationId,
          reason: 'Reservation expired before confirmation.',
          actorId: params.actorId,
          expired: true,
          nowIso,
        });
        if (res.released) {
          expired++;
        } else {
          skipped++;
        }
      } catch (err) {
        errors.push({
          reservationId,
          message: err instanceof Error ? err.message : 'Unknown error releasing reservation',
        });
      }
    }

    return {
      checked: uniqueIds.length,
      expired,
      skipped,
      errors,
    };
  }
}
