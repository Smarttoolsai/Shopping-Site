import {
  DEFAULT_DELIVERY_CHARGE_CONFIG,
  deliveryConfigFromStoreSettings,
} from '../../src/utils/deliveryPricing';
import { InventoryService } from '../services/commerce/InventoryService';
import {
  createFirestoreAdminTransactionAdapter,
  type ServerProductRecord,
} from '../services/commerce/FirestoreTransactionAdapter';
import {
  OrderProcessingService,
  type OrderStoreRepository,
} from '../services/commerce/OrderProcessingService';
import { PricingService } from '../services/commerce/PricingService';
import type { ServerBackendConfig } from './config';
import {
  createLiveAuthDeps,
  initializeFirebaseAdmin,
  type AuthVerificationDeps,
} from './firebaseAdmin';
import type {
  CouponItem,
  FinancialAdjustmentRecord,
  FulfillmentRecord,
  OrderEventRecord,
  OrderFinancialSnapshot,
  ProductSupplierMappingRecord,
  ReturnRequestRecord,
} from '../../src/types/commerce';

export interface ServerCommerceRuntime {
  authDeps: AuthVerificationDeps;
  pricingService: PricingService;
  orderService: OrderProcessingService;
  inventoryService: InventoryService;
}

/**
 * Lazily wires the real Firestore Admin SDK runtime (works identically against
 * production Firestore with IAM OR local Firestore Emulator via FIRESTORE_EMULATOR_HOST).
 * Returns null only if Firebase project/database config or IAM runtime is unavailable.
 */
export function tryCreateFirestoreCommerceRuntime(
  config: ServerBackendConfig
): ServerCommerceRuntime | null {
  try {
    const handle = initializeFirebaseAdmin(config);
    const db = handle.db;
    const authDeps = createLiveAuthDeps(handle);
    const txAdapter = createFirestoreAdminTransactionAdapter(db);

    const pricingService = new PricingService({
      async getProductById(productId) {
        const snap = await db.doc(`products/${productId}`).get();
        return snap.exists
          ? ({ id: snap.id, ...(snap.data() as Record<string, unknown>) } as ServerProductRecord)
          : null;
      },
      async getCouponByCode(code) {
        const normalized = code.trim().toUpperCase();
        const lookup = await db.doc(`couponLookups/${normalized}`).get();
        if (lookup.exists) {
          return { id: lookup.id, ...(lookup.data() as Record<string, unknown>) } as CouponItem;
        }
        const snap = await db.doc(`coupons/${normalized}`).get();
        return snap.exists
          ? ({ id: snap.id, ...(snap.data() as Record<string, unknown>) } as CouponItem)
          : null;
      },
      async getCouponUsageCount(code) {
        const normalized = code.trim().toUpperCase();
        const snap = await db.doc(`couponUsage/${normalized}`).get();
        const count = snap.exists ? Number(snap.data()?.usedCount ?? 0) : 0;
        return Number.isFinite(count) && count >= 0 ? count : 0;
      },
      async getDeliveryConfig() {
        const snap = await db.doc('settings/store').get();
        if (!snap.exists) return DEFAULT_DELIVERY_CHARGE_CONFIG;
        return deliveryConfigFromStoreSettings(snap.data() as Record<string, unknown>);
      },
    });

    const repo: OrderStoreRepository = {
      async getIdempotencyOrderId(ownerId, key) {
        const { buildScopedIdempotencyDocId } = await import(
          '../services/commerce/FirestoreTransactionAdapter'
        );
        const snap = await db.doc(`idempotencyRecords/${buildScopedIdempotencyDocId(ownerId, key)}`).get();
        return snap.exists ? String(snap.data()?.orderId || '') || null : null;
      },
      async saveIdempotency(ownerId, key, orderId, createdAt) {
        const { buildScopedIdempotencyDocId } = await import(
          '../services/commerce/FirestoreTransactionAdapter'
        );
        const docId = buildScopedIdempotencyDocId(ownerId, key);
        await db.doc(`idempotencyRecords/${docId}`).set({
          key: docId,
          scope: 'order',
          ownerId,
          orderId,
          createdAt,
        });
      },
      async getIdempotencyRecord(ownerId, key) {
        const { buildScopedIdempotencyDocId } = await import(
          '../services/commerce/FirestoreTransactionAdapter'
        );
        const docId = buildScopedIdempotencyDocId(ownerId, key);
        const snap = await db.doc(`idempotencyRecords/${docId}`).get();
        return snap.exists
          ? (snap.data() as { orderId: string; ownerId: string; payloadHash: string; createdAt: string })
          : null;
      },
      async saveIdempotencyRecord(ownerId, key, rec) {
        const { buildScopedIdempotencyDocId } = await import(
          '../services/commerce/FirestoreTransactionAdapter'
        );
        const docId = buildScopedIdempotencyDocId(ownerId, key);
        await db.doc(`idempotencyRecords/${docId}`).set({ ...rec, key: docId, scope: 'order' });
      },
      async getOrder(orderId) {
        const snap = await db.doc(`orders/${orderId}`).get();
        return snap.exists ? ({ id: snap.id, ...(snap.data() as Record<string, unknown>) } as never) : null;
      },
      async saveOrder(order) {
        await db.doc(`orders/${order.id}`).set(order);
      },
      async getMapping(productId) {
        const snap = await db.doc(`productSupplierMappings/${productId}`).get();
        return snap.exists ? (snap.data() as ProductSupplierMappingRecord) : null;
      },
      async getLegacySupplierCostBdt(productId) {
        const snap = await db.doc(`productCosts/${productId}`).get();
        const val = snap.exists ? Number(snap.data()?.supplierCost) : NaN;
        return Number.isFinite(val) ? val : null;
      },
      async getFinancialSnapshot(orderId) {
        const snap = await db.doc(`orderFinancialSnapshots/${orderId}`).get();
        return snap.exists ? (snap.data() as OrderFinancialSnapshot) : null;
      },
      async saveFinancialSnapshot(snapshot) {
        await db.doc(`orderFinancialSnapshots/${snapshot.orderId}`).set(snapshot);
      },
      async getFulfillment(orderId) {
        const docId = `ful_${orderId}`.slice(0, 128);
        const snap = await db.doc(`fulfillmentRecords/${docId}`).get();
        return snap.exists ? (snap.data() as FulfillmentRecord) : null;
      },
      async saveFulfillment(record) {
        await db.doc(`fulfillmentRecords/${record.id}`).set(record);
      },
      async getEvent(eventId) {
        const snap = await db.doc(`orderEvents/${eventId}`).get();
        return snap.exists ? (snap.data() as OrderEventRecord) : null;
      },
      async saveEvent(event) {
        await db.doc(`orderEvents/${event.id}`).set(event);
      },
      async getAdjustment(adjustmentId) {
        const snap = await db.doc(`financialAdjustments/${adjustmentId}`).get();
        return snap.exists ? (snap.data() as FinancialAdjustmentRecord) : null;
      },
      async saveAdjustment(adjustment) {
        await db.doc(`financialAdjustments/${adjustment.id}`).set(adjustment);
      },
      async getReturnRequest(returnId) {
        const snap = await db.doc(`returnRequests/${returnId}`).get();
        return snap.exists ? (snap.data() as ReturnRequestRecord) : null;
      },
      async saveReturnRequest(record) {
        await db.doc(`returnRequests/${record.id}`).set(record);
      },
    };

    const orderService = new OrderProcessingService(repo, pricingService, {
      secureCheckoutEnabled: () => config.featureFlags.secureCheckoutEnabled,
      txAdapter,
      inventoryReservationEnabled: () => config.featureFlags.inventoryReservationEnabled,
      reservationTtlMinutes: config.reservationTtlMinutes,
    });

    const inventoryService = new InventoryService(
      {
        async runTransaction(fn) {
          return txAdapter.runTransaction((tx) =>
            fn({
              getInventory: tx.getInventory,
              setInventory: tx.setInventory,
              getReservation: tx.getReservation,
              setReservation: tx.setReservation,
              setMovement: tx.setMovement,
            })
          );
        },
      },
      {
        reservationEnabled: () => config.featureFlags.inventoryReservationEnabled,
        ttlMinutes: config.reservationTtlMinutes,
      }
    );

    return { authDeps, pricingService, orderService, inventoryService };
  } catch {
    return null;
  }
}
