import crypto from 'node:crypto';
import type { Firestore } from 'firebase-admin/firestore';
import type {
  CouponItem,
  DeliveryChargeConfig,
  FinancialAdjustmentRecord,
  FulfillmentRecord,
  InventoryMovementRecord,
  InventoryRecord,
  OrderEventRecord,
  OrderFinancialSnapshot,
  ProductSupplierMappingRecord,
  PublicProduct,
  ReturnRequestRecord,
  StockReservationRecord,
} from '../../../src/types/commerce';
import {
  DEFAULT_DELIVERY_CHARGE_CONFIG,
  deliveryConfigFromStoreSettings,
} from '../../../src/utils/deliveryPricing';
import type { IdempotencyRecord, ServerOrderRecord } from './OrderProcessingService';

/**
 * SERVER-SIDE ONLY: Transactional persistence contract for atomic COD checkout,
 * inventory reservations, coupon usage counters, financial snapshots, idempotency,
 * lifecycle transitions, and audit events.
 *
 * Strictly enforces Firestore's read-before-write transaction discipline so the same
 * service logic runs unchanged against:
 *   1. Production Firestore Admin SDK (`createFirestoreAdminTransactionAdapter`)
 *   2. Local Firebase Firestore Emulator (`FIRESTORE_EMULATOR_HOST`)
 *   3. Serializable OCC In-Memory Adapter for deterministic concurrency testing
 */
export interface CouponUsageRecord {
  code: string;
  usedCount: number;
  updatedAt: string;
}

export type ServerProductRecord = PublicProduct & {
  variantPrices?: Record<string, number>;
};

export interface CommerceTransaction {
  getIdempotencyRecord(ownerId: string, idempotencyKey: string): Promise<IdempotencyRecord | null>;
  setIdempotencyRecord(ownerId: string, idempotencyKey: string, record: IdempotencyRecord): Promise<void>;

  getProduct(productId: string): Promise<ServerProductRecord | null>;
  getCouponByCode(code: string): Promise<CouponItem | null>;
  getCouponUsage(code: string): Promise<CouponUsageRecord | null>;
  setCouponUsage(record: CouponUsageRecord): Promise<void>;
  getDeliveryConfig(): Promise<DeliveryChargeConfig>;

  getInventory(productId: string): Promise<InventoryRecord | null>;
  setInventory(record: InventoryRecord): Promise<void>;
  getReservation(reservationId: string): Promise<StockReservationRecord | null>;
  setReservation(record: StockReservationRecord): Promise<void>;
  setMovement(record: InventoryMovementRecord): Promise<void>;

  getMapping(productId: string): Promise<ProductSupplierMappingRecord | null>;
  getLegacySupplierCostBdt(productId: string): Promise<number | null>;

  getOrder(orderId: string): Promise<ServerOrderRecord | null>;
  setOrder(order: ServerOrderRecord): Promise<void>;
  getFinancialSnapshot(orderId: string): Promise<OrderFinancialSnapshot | null>;
  setFinancialSnapshot(snapshot: OrderFinancialSnapshot): Promise<void>;
  getFulfillment(orderId: string): Promise<FulfillmentRecord | null>;
  setFulfillment(record: FulfillmentRecord): Promise<void>;
  getEvent(eventId: string): Promise<OrderEventRecord | null>;
  setEvent(event: OrderEventRecord): Promise<void>;
  getAdjustment(adjustmentId: string): Promise<FinancialAdjustmentRecord | null>;
  setAdjustment(adjustment: FinancialAdjustmentRecord): Promise<void>;
  getReturnRequest(returnId: string): Promise<ReturnRequestRecord | null>;
  setReturnRequest(record: ReturnRequestRecord): Promise<void>;
}

export interface CommerceTransactionAdapter {
  readonly mode: 'firestore_admin' | 'in_memory_serializable';
  runTransaction<T>(fn: (tx: CommerceTransaction) => Promise<T>): Promise<T>;
}

/**
 * Deterministic, collision-resistant Firestore document ID scoped to `(ownerId, key)`
 * so two different customers using the same client idempotencyKey never collide or leak.
 */
export function buildScopedIdempotencyDocId(ownerId: string, idempotencyKey: string): string {
  const digest = crypto
    .createHash('sha256')
    .update(`${ownerId}:${idempotencyKey}`)
    .digest('hex')
    .slice(0, 48);
  return `idem_${digest}`;
}

/**
 * Produces a strictly customer-safe representation of a ServerOrderRecord, ensuring
 * no private financial snapshot, supplier cost, or internal staff fields ever leak.
 */
export function sanitizeCustomerOrderResponse(order: ServerOrderRecord): ServerOrderRecord {
  return {
    id: order.id,
    orderNumber: order.orderNumber,
    ownerId: order.ownerId,
    customerName: order.customerName,
    mobile: order.mobile,
    ...(order.email ? { email: order.email } : {}),
    address: {
      division: order.address.division,
      district: order.address.district,
      upazila: order.address.upazila,
      fullAddress: order.address.fullAddress,
      ...(order.address.instructions ? { instructions: order.address.instructions } : {}),
    },
    deliveryZone: order.deliveryZone,
    pricingSnapshot: {
      currency: order.pricingSnapshot.currency,
      items: order.pricingSnapshot.items.map((it) => ({
        productId: it.productId,
        ...(it.variantId ? { variantId: it.variantId } : {}),
        ...(it.variantLabel ? { variantLabel: it.variantLabel } : {}),
        sku: it.sku,
        name: it.name,
        quantity: it.quantity,
        unitPricePaisa: it.unitPricePaisa,
        lineTotalPaisa: it.lineTotalPaisa,
      })),
      subtotalPaisa: order.pricingSnapshot.subtotalPaisa,
      discountPaisa: order.pricingSnapshot.discountPaisa,
      ...(order.pricingSnapshot.couponCode ? { couponCode: order.pricingSnapshot.couponCode } : {}),
      deliveryChargePaisa: order.pricingSnapshot.deliveryChargePaisa,
      totalPaisa: order.pricingSnapshot.totalPaisa,
      amountDueNowPaisa: 0,
      codPayableOnDeliveryPaisa: order.pricingSnapshot.codPayableOnDeliveryPaisa,
      deliveryZone: order.pricingSnapshot.deliveryZone,
      freeDeliveryApplied: order.pricingSnapshot.freeDeliveryApplied,
      calculatedAt: order.pricingSnapshot.calculatedAt,
      version: order.pricingSnapshot.version,
    },
    subtotal: order.subtotal,
    discountAmount: order.discountAmount,
    deliveryCharge: order.deliveryCharge,
    total: order.total,
    paymentMethod: 'COD',
    paymentStatus: order.paymentStatus,
    amountDueNowPaisa: 0,
    codPayableOnDeliveryPaisa: order.codPayableOnDeliveryPaisa,
    canonicalStatus: order.canonicalStatus,
    status: order.status,
    supplierSyncStatus: order.supplierSyncStatus,
    idempotencyKey: order.idempotencyKey,
    createdAt: order.createdAt,
    updatedAt: order.updatedAt,
  };
}

/**
 * Production / Emulator Firestore Admin SDK Transaction Adapter.
 * Uses `db.runTransaction` on the explicitly initialized named database.
 * All writes are buffered and committed atomically by Firestore.
 */
export function createFirestoreAdminTransactionAdapter(db: Firestore): CommerceTransactionAdapter {
  return {
    mode: 'firestore_admin',
    async runTransaction<T>(fn: (tx: CommerceTransaction) => Promise<T>): Promise<T> {
      return db.runTransaction(async (fsTx) => {
        const readData = async <R>(path: string): Promise<R | null> => {
          const snap = await fsTx.get(db.doc(path));
          return snap.exists ? ({ id: snap.id, ...(snap.data() as Record<string, unknown>) } as R) : null;
        };

        const tx: CommerceTransaction = {
          async getIdempotencyRecord(ownerId, key) {
            const docId = buildScopedIdempotencyDocId(ownerId, key);
            return readData<IdempotencyRecord>(`idempotencyRecords/${docId}`);
          },
          async setIdempotencyRecord(ownerId, key, record) {
            const docId = buildScopedIdempotencyDocId(ownerId, key);
            fsTx.set(db.doc(`idempotencyRecords/${docId}`), {
              ...record,
              key: docId,
              scope: 'order',
            });
          },
          async getProduct(productId) {
            return readData<ServerProductRecord>(`products/${productId}`);
          },
          async getCouponByCode(code) {
            const normalized = code.trim().toUpperCase();
            const lookup = await readData<CouponItem>(`couponLookups/${normalized}`);
            if (lookup) return lookup;
            return readData<CouponItem>(`coupons/${normalized}`);
          },
          async getCouponUsage(code) {
            const normalized = code.trim().toUpperCase();
            return readData<CouponUsageRecord>(`couponUsage/${normalized}`);
          },
          async setCouponUsage(record) {
            const normalized = record.code.trim().toUpperCase();
            fsTx.set(db.doc(`couponUsage/${normalized}`), {
              ...record,
              code: normalized,
            });
          },
          async getDeliveryConfig() {
            const settings = await readData<Record<string, unknown>>('settings/store');
            if (!settings) return DEFAULT_DELIVERY_CHARGE_CONFIG;
            return deliveryConfigFromStoreSettings(settings);
          },
          async getInventory(productId) {
            return readData<InventoryRecord>(`inventory/${productId}`);
          },
          async setInventory(record) {
            fsTx.set(db.doc(`inventory/${record.productId}`), record);
          },
          async getReservation(reservationId) {
            return readData<StockReservationRecord>(`stockReservations/${reservationId}`);
          },
          async setReservation(record) {
            fsTx.set(db.doc(`stockReservations/${record.id}`), record);
          },
          async setMovement(record) {
            fsTx.set(db.doc(`inventoryMovements/${record.id}`), record);
          },
          async getMapping(productId) {
            return readData<ProductSupplierMappingRecord>(`productSupplierMappings/${productId}`);
          },
          async getLegacySupplierCostBdt(productId) {
            const docData = await readData<{ supplierCost?: number }>(`productCosts/${productId}`);
            return typeof docData?.supplierCost === 'number' && Number.isFinite(docData.supplierCost)
              ? docData.supplierCost
              : null;
          },
          async getOrder(orderId) {
            return readData<ServerOrderRecord>(`orders/${orderId}`);
          },
          async setOrder(order) {
            fsTx.set(db.doc(`orders/${order.id}`), order);
          },
          async getFinancialSnapshot(orderId) {
            return readData<OrderFinancialSnapshot>(`orderFinancialSnapshots/${orderId}`);
          },
          async setFinancialSnapshot(snapshot) {
            fsTx.set(db.doc(`orderFinancialSnapshots/${snapshot.orderId}`), snapshot);
          },
          async getFulfillment(orderId) {
            const docId = `ful_${orderId}`.slice(0, 128);
            return readData<FulfillmentRecord>(`fulfillmentRecords/${docId}`);
          },
          async setFulfillment(record) {
            fsTx.set(db.doc(`fulfillmentRecords/${record.id}`), record);
          },
          async getEvent(eventId) {
            return readData<OrderEventRecord>(`orderEvents/${eventId}`);
          },
          async setEvent(event) {
            fsTx.set(db.doc(`orderEvents/${event.id}`), event);
          },
          async getAdjustment(adjustmentId) {
            return readData<FinancialAdjustmentRecord>(`financialAdjustments/${adjustmentId}`);
          },
          async setAdjustment(adjustment) {
            fsTx.set(db.doc(`financialAdjustments/${adjustment.id}`), adjustment);
          },
          async getReturnRequest(returnId) {
            return readData<ReturnRequestRecord>(`returnRequests/${returnId}`);
          },
          async setReturnRequest(record) {
            fsTx.set(db.doc(`returnRequests/${record.id}`), record);
          },
        };

        return fn(tx);
      });
    },
  };
}

export interface InMemoryCommerceSeed {
  products?: ServerProductRecord[];
  coupons?: CouponItem[];
  couponUsage?: CouponUsageRecord[];
  deliveryConfig?: DeliveryChargeConfig;
  inventory?: InventoryRecord[];
  mappings?: ProductSupplierMappingRecord[];
  legacyCosts?: Record<string, number>;
  orders?: ServerOrderRecord[];
  financialSnapshots?: OrderFinancialSnapshot[];
  fulfillments?: FulfillmentRecord[];
  reservations?: StockReservationRecord[];
  returns?: ReturnRequestRecord[];
}

export interface InMemoryCommerceStore extends CommerceTransactionAdapter {
  readonly products: Map<string, ServerProductRecord>;
  readonly coupons: Map<string, CouponItem>;
  readonly couponUsage: Map<string, CouponUsageRecord>;
  readonly inventory: Map<string, InventoryRecord>;
  readonly reservations: Map<string, StockReservationRecord>;
  readonly movements: Map<string, InventoryMovementRecord>;
  readonly mappings: Map<string, ProductSupplierMappingRecord>;
  readonly legacyCosts: Map<string, number>;
  readonly orders: Map<string, ServerOrderRecord>;
  readonly financialSnapshots: Map<string, OrderFinancialSnapshot>;
  readonly fulfillments: Map<string, FulfillmentRecord>;
  readonly events: Map<string, OrderEventRecord>;
  readonly adjustments: Map<string, FinancialAdjustmentRecord>;
  readonly idempotencyRecords: Map<string, IdempotencyRecord>;
  readonly returnRequests: Map<string, ReturnRequestRecord>;
  deliveryConfig: DeliveryChargeConfig;
  transactionAttempts: number;
  transactionConflictsRetried: number;
  failOnNextWriteKey: string | null;
}

function deepClone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

/**
 * Deterministic serializable transactional adapter with Firestore-style:
 *  - Read-before-write assertion (throws if a read happens after a write in the same tx)
 *  - Atomic commit (all buffered writes succeed together or zero writes apply)
 *  - Optimistic concurrency control with version checks & automatic retries
 */
export function createSerializableInMemoryTransactionAdapter(
  seed: InMemoryCommerceSeed = {},
  options: { maxRetries?: number; enforceReadBeforeWrite?: boolean } = {}
): InMemoryCommerceStore {
  const maxRetries = options.maxRetries ?? 15;
  const enforceReadBeforeWrite = options.enforceReadBeforeWrite ?? true;

  const versionMap = new Map<string, number>();
  const bumpVersion = (fullKey: string) => {
    versionMap.set(fullKey, (versionMap.get(fullKey) || 0) + 1);
  };
  const getVersion = (fullKey: string) => versionMap.get(fullKey) || 0;

  const store: InMemoryCommerceStore = {
    mode: 'in_memory_serializable',
    products: new Map((seed.products || []).map((p) => [p.id, deepClone(p)])),
    coupons: new Map((seed.coupons || []).map((c) => [c.code.trim().toUpperCase(), deepClone(c)])),
    couponUsage: new Map((seed.couponUsage || []).map((u) => [u.code.trim().toUpperCase(), deepClone(u)])),
    inventory: new Map((seed.inventory || []).map((i) => [i.productId, deepClone(i)])),
    reservations: new Map((seed.reservations || []).map((r) => [r.id, deepClone(r)])),
    movements: new Map(),
    mappings: new Map((seed.mappings || []).map((m) => [m.localProductId, deepClone(m)])),
    legacyCosts: new Map(Object.entries(seed.legacyCosts || {})),
    orders: new Map((seed.orders || []).map((o) => [o.id, deepClone(o)])),
    financialSnapshots: new Map((seed.financialSnapshots || []).map((s) => [s.orderId, deepClone(s)])),
    fulfillments: new Map((seed.fulfillments || []).map((f) => [f.orderId, deepClone(f)])),
    events: new Map(),
    adjustments: new Map(),
    idempotencyRecords: new Map(),
    returnRequests: new Map((seed.returns || []).map((r) => [r.id, deepClone(r)])),
    deliveryConfig: seed.deliveryConfig ? deepClone(seed.deliveryConfig) : DEFAULT_DELIVERY_CHARGE_CONFIG,
    transactionAttempts: 0,
    transactionConflictsRetried: 0,
    failOnNextWriteKey: null,

    async runTransaction<T>(fn: (tx: CommerceTransaction) => Promise<T>): Promise<T> {
      for (let attempt = 1; attempt <= maxRetries; attempt++) {
        store.transactionAttempts++;
        const readVersions = new Map<string, number>();
        const stagedWrites = new Map<string, { collection: string; key: string; value: unknown }>();
        let hasWritten = false;

        const recordRead = <R>(collection: string, key: string, value: R | null): R | null => {
          if (enforceReadBeforeWrite && hasWritten) {
            throw new Error(
              `Firestore transaction violation: attempted read "${collection}/${key}" after a write.`
            );
          }
          const fullKey = `${collection}/${key}`;
          if (!readVersions.has(fullKey)) {
            readVersions.set(fullKey, getVersion(fullKey));
          }
          // Yield to microtask queue so concurrent callers genuinely interleave reads.
          return value !== null ? deepClone(value) : null;
        };

        const stageWrite = (collection: string, key: string, value: unknown): void => {
          hasWritten = true;
          stagedWrites.set(`${collection}/${key}`, {
            collection,
            key,
            value: deepClone(value),
          });
        };

        const tx: CommerceTransaction = {
          async getIdempotencyRecord(ownerId, key) {
            const docId = buildScopedIdempotencyDocId(ownerId, key);
            await Promise.resolve();
            return recordRead('idempotencyRecords', docId, store.idempotencyRecords.get(docId) || null);
          },
          async setIdempotencyRecord(ownerId, key, record) {
            const docId = buildScopedIdempotencyDocId(ownerId, key);
            stageWrite('idempotencyRecords', docId, record);
          },
          async getProduct(productId) {
            await Promise.resolve();
            return recordRead('products', productId, store.products.get(productId) || null);
          },
          async getCouponByCode(code) {
            const normalized = code.trim().toUpperCase();
            await Promise.resolve();
            return recordRead('coupons', normalized, store.coupons.get(normalized) || null);
          },
          async getCouponUsage(code) {
            const normalized = code.trim().toUpperCase();
            await Promise.resolve();
            return recordRead('couponUsage', normalized, store.couponUsage.get(normalized) || null);
          },
          async setCouponUsage(record) {
            const normalized = record.code.trim().toUpperCase();
            stageWrite('couponUsage', normalized, { ...record, code: normalized });
          },
          async getDeliveryConfig() {
            await Promise.resolve();
            return recordRead('settings', 'store', store.deliveryConfig) || DEFAULT_DELIVERY_CHARGE_CONFIG;
          },
          async getInventory(productId) {
            await Promise.resolve();
            return recordRead('inventory', productId, store.inventory.get(productId) || null);
          },
          async setInventory(record) {
            stageWrite('inventory', record.productId, record);
          },
          async getReservation(reservationId) {
            await Promise.resolve();
            return recordRead('stockReservations', reservationId, store.reservations.get(reservationId) || null);
          },
          async setReservation(record) {
            stageWrite('stockReservations', record.id, record);
          },
          async setMovement(record) {
            stageWrite('inventoryMovements', record.id, record);
          },
          async getMapping(productId) {
            await Promise.resolve();
            return recordRead('productSupplierMappings', productId, store.mappings.get(productId) || null);
          },
          async getLegacySupplierCostBdt(productId) {
            await Promise.resolve();
            const val = store.legacyCosts.get(productId);
            return recordRead('productCosts', productId, typeof val === 'number' ? val : null);
          },
          async getOrder(orderId) {
            await Promise.resolve();
            return recordRead('orders', orderId, store.orders.get(orderId) || null);
          },
          async setOrder(order) {
            stageWrite('orders', order.id, order);
          },
          async getFinancialSnapshot(orderId) {
            await Promise.resolve();
            return recordRead('orderFinancialSnapshots', orderId, store.financialSnapshots.get(orderId) || null);
          },
          async setFinancialSnapshot(snapshot) {
            stageWrite('orderFinancialSnapshots', snapshot.orderId, snapshot);
          },
          async getFulfillment(orderId) {
            await Promise.resolve();
            return recordRead('fulfillmentRecords', orderId, store.fulfillments.get(orderId) || null);
          },
          async setFulfillment(record) {
            stageWrite('fulfillmentRecords', record.orderId, record);
          },
          async getEvent(eventId) {
            await Promise.resolve();
            return recordRead('orderEvents', eventId, store.events.get(eventId) || null);
          },
          async setEvent(event) {
            stageWrite('orderEvents', event.id, event);
          },
          async getAdjustment(adjustmentId) {
            await Promise.resolve();
            return recordRead('financialAdjustments', adjustmentId, store.adjustments.get(adjustmentId) || null);
          },
          async setAdjustment(adjustment) {
            stageWrite('financialAdjustments', adjustment.id, adjustment);
          },
          async getReturnRequest(returnId) {
            await Promise.resolve();
            return recordRead('returnRequests', returnId, store.returnRequests.get(returnId) || null);
          },
          async setReturnRequest(record) {
            stageWrite('returnRequests', record.id, record);
          },
        };

        const result = await fn(tx);

        // Optimistic concurrency check: abort & retry if any read doc changed concurrently.
        let conflicted = false;
        for (const [fullKey, seenVersion] of readVersions.entries()) {
          if (getVersion(fullKey) !== seenVersion) {
            conflicted = true;
            break;
          }
        }
        if (conflicted) {
          store.transactionConflictsRetried++;
          if (attempt === maxRetries) {
            throw new Error(`Transaction aborted after ${maxRetries} optimistic concurrency retries.`);
          }
          continue;
        }

        // Check simulated write failure BEFORE applying ANY staged write (atomic rollback).
        if (store.failOnNextWriteKey) {
          const target = store.failOnNextWriteKey;
          for (const entry of stagedWrites.values()) {
            if (entry.collection === target || `${entry.collection}/${entry.key}` === target) {
              store.failOnNextWriteKey = null;
              throw new Error(`Simulated atomic commit failure on "${target}".`);
            }
          }
        }

        // Commit all staged writes atomically (synchronous JS tick = indivisible).
        for (const [fullKey, entry] of stagedWrites.entries()) {
          switch (entry.collection) {
            case 'idempotencyRecords':
              store.idempotencyRecords.set(entry.key, entry.value as IdempotencyRecord);
              break;
            case 'couponUsage':
              store.couponUsage.set(entry.key, entry.value as CouponUsageRecord);
              break;
            case 'inventory':
              store.inventory.set(entry.key, entry.value as InventoryRecord);
              break;
            case 'stockReservations':
              store.reservations.set(entry.key, entry.value as StockReservationRecord);
              break;
            case 'inventoryMovements':
              store.movements.set(entry.key, entry.value as InventoryMovementRecord);
              break;
            case 'orders':
              store.orders.set(entry.key, entry.value as ServerOrderRecord);
              break;
            case 'orderFinancialSnapshots':
              store.financialSnapshots.set(entry.key, entry.value as OrderFinancialSnapshot);
              break;
            case 'fulfillmentRecords':
              store.fulfillments.set(entry.key, entry.value as FulfillmentRecord);
              break;
            case 'orderEvents':
              store.events.set(entry.key, entry.value as OrderEventRecord);
              break;
            case 'financialAdjustments':
              store.adjustments.set(entry.key, entry.value as FinancialAdjustmentRecord);
              break;
            case 'returnRequests':
              store.returnRequests.set(entry.key, entry.value as ReturnRequestRecord);
              break;
          }
          bumpVersion(fullKey);
        }

        return result;
      }
      throw new Error('Unexpected transaction loop termination.');
    },
  };

  return store;
}
