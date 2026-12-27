import crypto from 'node:crypto';
import type {
  CanonicalOrderStatus,
  FinancialAdjustmentRecord,
  FinancialAdjustmentType,
  FulfillmentRecord,
  FulfillmentStatus,
  OrderEventRecord,
  OrderFinancialSnapshot,
  PricingSnapshot,
  ProductSupplierMappingRecord,
  RefundStatus,
  ReturnRequestRecord,
} from '../../../src/types/commerce';
import {
  applyFinancialAdjustmentToSnapshot,
  buildOrderFinancialSnapshot,
} from '../../../src/utils/financialSnapshots';
import { assertNonNegativePaisa, paisaToBdtWhole } from '../../../src/utils/money';
import {
  assertValidCanonicalTransition,
  buildOrderEventId,
  canCustomerCancelOrder,
  canRequestOrderReturn,
  toLegacyCompatibleStatus,
} from '../../../src/utils/orderLifecycle';
import { resolveEffectiveSupplierCostPaisa, validateSupplierId } from '../../../src/utils/supplierHelpers';
import {
  ConflictError,
  FeatureDisabledError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from '../../backend/errors';
import type { VerifiedCallerIdentity } from '../../backend/firebaseAdmin';
import type { ValidatedCodOrderRequest } from '../../backend/validation';
import type { PricingService } from './PricingService';

/**
 * MODULES 08, 09, 10, 13, 16, 17 — SERVER-SIDE ONLY:
 * Trusted COD Order Processing, Lifecycle, Manual Fulfillment,
 * Financial Snapshots, Adjustments, and Separated Event Audit Service.
 *
 * Disabled by default behind `secureCheckoutEnabled = false`.
 */
export interface ServerOrderRecord {
  id: string;
  orderNumber: string;
  ownerId: string;
  customerName: string;
  mobile: string;
  email?: string;
  address: ValidatedCodOrderRequest['address'];
  deliveryZone: 'inside-dhaka' | 'outside-dhaka';
  pricingSnapshot: PricingSnapshot;
  // Backward-compatible BDT fields mirrored from exact paisa pricingSnapshot
  subtotal: number;
  discountAmount: number;
  deliveryCharge: number;
  total: number;
  paymentMethod: 'COD';
  paymentStatus: 'unpaid_cod_pending' | 'verified_cod' | 'paid' | 'refunded';
  amountDueNowPaisa: 0;
  codPayableOnDeliveryPaisa: number;
  canonicalStatus: CanonicalOrderStatus;
  status: string;
  supplierSyncStatus: 'manual_required' | 'not_configured';
  idempotencyKey: string;
  createdAt: string;
  updatedAt: string;
}

export interface IdempotencyRecord {
  orderId: string;
  ownerId: string;
  payloadHash: string;
  createdAt: string;
}

/**
 * Deterministic SHA-256 fingerprint of an order creation request.
 * Prevents reusing the same idempotency key with tampered/different payload fields.
 */
export function computeOrderPayloadHash(req: ValidatedCodOrderRequest): string {
  const canonical = JSON.stringify({
    items: req.items
      .map((item) => ({
        productId: item.productId,
        variantId: item.variantId || '',
        quantity: item.quantity,
      }))
      .sort((a, b) =>
        `${a.productId}:${a.variantId}:${a.quantity}`.localeCompare(
          `${b.productId}:${b.variantId}:${b.quantity}`
        )
      ),
    deliveryZone: req.deliveryZone,
    couponCode: (req.couponCode || '').trim().toUpperCase(),
    customerName: req.customerName.trim(),
    mobile: req.mobile.trim(),
    email: (req.email || '').trim().toLowerCase(),
    address: {
      division: req.address.division.trim(),
      district: req.address.district.trim(),
      upazila: req.address.upazila.trim(),
      fullAddress: req.address.fullAddress.trim(),
      instructions: (req.address.instructions || '').trim(),
    },
  });
  return crypto.createHash('sha256').update(canonical).digest('hex');
}

export interface OrderStoreRepository {
  getIdempotencyOrderId(ownerId: string, idempotencyKey: string): Promise<string | null>;
  saveIdempotency(ownerId: string, idempotencyKey: string, orderId: string, createdAt: string): Promise<void>;
  getIdempotencyRecord?(ownerId: string, idempotencyKey: string): Promise<IdempotencyRecord | null>;
  saveIdempotencyRecord?(ownerId: string, idempotencyKey: string, record: IdempotencyRecord): Promise<void>;
  getOrder(orderId: string): Promise<ServerOrderRecord | null>;
  saveOrder(order: ServerOrderRecord): Promise<void>;
  getMapping(productId: string): Promise<ProductSupplierMappingRecord | null>;
  getLegacySupplierCostBdt(productId: string): Promise<number | null>;
  getFinancialSnapshot(orderId: string): Promise<OrderFinancialSnapshot | null>;
  saveFinancialSnapshot(snapshot: OrderFinancialSnapshot): Promise<void>;
  getFulfillment(orderId: string): Promise<FulfillmentRecord | null>;
  saveFulfillment(record: FulfillmentRecord): Promise<void>;
  getEvent(eventId: string): Promise<OrderEventRecord | null>;
  saveEvent(event: OrderEventRecord): Promise<void>;
  getAdjustment(adjustmentId: string): Promise<FinancialAdjustmentRecord | null>;
  saveAdjustment(adjustment: FinancialAdjustmentRecord): Promise<void>;
  getReturnRequest?(returnId: string): Promise<ReturnRequestRecord | null>;
  saveReturnRequest?(record: ReturnRequestRecord): Promise<void>;
}

export class OrderProcessingService {
  private readonly repo: OrderStoreRepository;
  private readonly pricing: PricingService;
  private readonly secureCheckoutEnabled: () => boolean;

  constructor(
    repo: OrderStoreRepository,
    pricing: PricingService,
    options: { secureCheckoutEnabled?: () => boolean } = {}
  ) {
    this.repo = repo;
    this.pricing = pricing;
    this.secureCheckoutEnabled = options.secureCheckoutEnabled || (() => false);
  }

  async createCodOrder(
    caller: VerifiedCallerIdentity,
    req: ValidatedCodOrderRequest,
    nowIso: string = new Date().toISOString()
  ): Promise<{
    order: ServerOrderRecord;
    financialSnapshot: OrderFinancialSnapshot;
    duplicatePrevented: boolean;
  }> {
    if (!this.secureCheckoutEnabled()) {
      throw new FeatureDisabledError('secureCheckoutEnabled');
    }

    const payloadHash = computeOrderPayloadHash(req);

    // Idempotency guard prevents duplicate orders on retries/double-clicks
    // and rejects reusing the same key with a different request payload or another user.
    const existingRecord = this.repo.getIdempotencyRecord
      ? await this.repo.getIdempotencyRecord(caller.uid, req.idempotencyKey)
      : null;
    if (existingRecord) {
      if (existingRecord.ownerId !== caller.uid) {
        throw new ForbiddenError('Idempotency key belongs to another account.');
      }
      if (existingRecord.payloadHash !== payloadHash) {
        throw new ConflictError(
          'This idempotency key was already used with a different order payload.'
        );
      }
      const existingOrder = await this.repo.getOrder(existingRecord.orderId);
      const existingFin = await this.repo.getFinancialSnapshot(existingRecord.orderId);
      if (existingOrder && existingFin) {
        return {
          order: existingOrder,
          financialSnapshot: existingFin,
          duplicatePrevented: true,
        };
      }
    } else {
      const existingOrderId = await this.repo.getIdempotencyOrderId(caller.uid, req.idempotencyKey);
      if (existingOrderId) {
        const existingOrder = await this.repo.getOrder(existingOrderId);
        if (existingOrder && existingOrder.ownerId !== caller.uid) {
          throw new ForbiddenError('Idempotency key belongs to another account.');
        }
        const existingFin = await this.repo.getFinancialSnapshot(existingOrderId);
        if (existingOrder && existingFin) {
          return {
            order: existingOrder,
            financialSnapshot: existingFin,
            duplicatePrevented: true,
          };
        }
      }
    }

    // Authoritative server-side price calculation (zero client trust).
    const pricingSnapshot = await this.pricing.calculateQuote(
      {
        items: req.items,
        deliveryZone: req.deliveryZone,
        couponCode: req.couponCode,
      },
      nowIso
    );

    const orderId = `ord_${crypto.randomUUID().replace(/-/g, '').slice(0, 20)}`;
    const orderNumber = `BM-${nowIso.slice(0, 4)}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

    const order: ServerOrderRecord = {
      id: orderId,
      orderNumber,
      ownerId: caller.uid,
      customerName: req.customerName,
      mobile: req.mobile,
      ...(req.email ? { email: req.email } : {}),
      address: req.address,
      deliveryZone: req.deliveryZone,
      pricingSnapshot,
      subtotal: paisaToBdtWhole(pricingSnapshot.subtotalPaisa),
      discountAmount: paisaToBdtWhole(pricingSnapshot.discountPaisa),
      deliveryCharge: paisaToBdtWhole(pricingSnapshot.deliveryChargePaisa),
      total: paisaToBdtWhole(pricingSnapshot.totalPaisa),
      paymentMethod: 'COD',
      // Unpaid until legitimate collection confirmation on delivery.
      paymentStatus: 'unpaid_cod_pending',
      amountDueNowPaisa: 0,
      codPayableOnDeliveryPaisa: pricingSnapshot.codPayableOnDeliveryPaisa,
      canonicalStatus: 'pending',
      status: toLegacyCompatibleStatus('pending'),
      // Never auto-submit to external supplier.
      supplierSyncStatus: 'manual_required',
      idempotencyKey: req.idempotencyKey,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    // Build immutable purchase-time private financial snapshot (never invents missing cost).
    const finItems = [];
    for (const item of pricingSnapshot.items) {
      const mapping = await this.repo.getMapping(item.productId);
      const legacyCostBdt = await this.repo.getLegacySupplierCostBdt(item.productId);
      const unitCostPaisa = resolveEffectiveSupplierCostPaisa(
        mapping,
        item.variantId,
        legacyCostBdt !== null ? { supplierCost: legacyCostBdt } : null
      );
      finItems.push({
        productId: item.productId,
        ...(item.variantId ? { variantId: item.variantId } : {}),
        quantity: item.quantity,
        sellingUnitPricePaisa: item.unitPricePaisa,
        supplierUnitCostPaisa: unitCostPaisa,
      });
    }

    const financialSnapshot = buildOrderFinancialSnapshot({
      orderId,
      orderNumber,
      items: finItems,
      discountPaisa: pricingSnapshot.discountPaisa,
      couponCode: pricingSnapshot.couponCode,
      customerDeliveryChargePaisa: pricingSnapshot.deliveryChargePaisa,
      // Delivery expense stays null until real courier/supplier fee is recorded.
      deliveryCostPaisa: null,
      orderStatus: 'pending',
      paymentCollected: false,
      nowIso,
    });

    // Persist order and financial snapshot BEFORE committing the idempotency key
    // so a transient write failure never poisons future legitimate retries.
    // (In production Firestore Admin adapter, wrap all 3 writes in a single transaction.)
    await this.repo.saveOrder(order);
    await this.repo.saveFinancialSnapshot(financialSnapshot);
    if (this.repo.saveIdempotencyRecord) {
      await this.repo.saveIdempotencyRecord(caller.uid, req.idempotencyKey, {
        orderId,
        ownerId: caller.uid,
        payloadHash,
        createdAt: nowIso,
      });
    } else {
      await this.repo.saveIdempotency(caller.uid, req.idempotencyKey, orderId, nowIso);
    }

    // Separate customer-safe and admin-only audit events.
    await this.recordEventOnce({
      orderId,
      category: 'status',
      visibility: 'customer',
      actorType: 'customer',
      actorId: caller.uid,
      eventKey: 'order_created_customer',
      toStatus: 'pending',
      message: 'Order placed with Cash on Delivery (৳0 paid now; payable on delivery).',
      createdAt: nowIso,
    });

    await this.recordEventOnce({
      orderId,
      category: 'fulfillment',
      visibility: 'admin_only',
      actorType: 'system',
      eventKey: 'order_queued_manual',
      message: financialSnapshot.hasMissingCost
        ? `Queued for manual fulfillment. Missing supplier cost for: ${financialSnapshot.missingCostProductIds.join(', ')}.`
        : 'Queued for manual fulfillment. Financial snapshot captured.',
      createdAt: nowIso,
    });

    return { order, financialSnapshot, duplicatePrevented: false };
  }

  async transitionStatus(params: {
    actor: VerifiedCallerIdentity;
    orderId: string;
    nextStatus: CanonicalOrderStatus;
    customerNote?: string;
    internalNote?: string;
    markCodCollected?: boolean;
    nowIso?: string;
  }): Promise<ServerOrderRecord> {
    const nowIso = params.nowIso || new Date().toISOString();
    const order = await this.repo.getOrder(params.orderId);
    if (!order) throw new NotFoundError('Order not found.');

    const isOwner = order.ownerId === params.actor.uid;
    if (!params.actor.isAdmin) {
      if (!isOwner || params.nextStatus !== 'cancelled' || !canCustomerCancelOrder(order.canonicalStatus)) {
        throw new ForbiddenError('You are not authorized to change this order status.');
      }
    }

    assertValidCanonicalTransition(order.canonicalStatus, params.nextStatus);
    const prevStatus = order.canonicalStatus;
    const updatedPaymentStatus =
      params.actor.isAdmin && params.markCodCollected && params.nextStatus === 'delivered'
        ? 'paid'
        : order.paymentStatus;

    const updated: ServerOrderRecord = {
      ...order,
      canonicalStatus: params.nextStatus,
      status: toLegacyCompatibleStatus(params.nextStatus),
      paymentStatus: updatedPaymentStatus,
      updatedAt: nowIso,
    };
    await this.repo.saveOrder(updated);

    const snapshot = await this.repo.getFinancialSnapshot(order.id);
    if (snapshot) {
      await this.repo.saveFinancialSnapshot({
        ...snapshot,
        orderStatus: params.nextStatus,
        paymentCollected: updatedPaymentStatus === 'paid',
        updatedAt: nowIso,
      });
    }

    await this.recordEventOnce({
      orderId: order.id,
      category: 'status',
      visibility: 'customer',
      actorType: params.actor.isAdmin ? 'admin' : 'customer',
      actorId: params.actor.uid,
      eventKey: `status_${prevStatus}_to_${params.nextStatus}_${nowIso.replace(/[^0-9]/g, '').slice(0, 14)}`,
      fromStatus: prevStatus,
      toStatus: params.nextStatus,
      message: params.customerNote?.trim().slice(0, 240) || `Order status updated to ${params.nextStatus}.`,
      createdAt: nowIso,
    });

    if (params.actor.isAdmin && params.internalNote?.trim()) {
      await this.recordEventOnce({
        orderId: order.id,
        category: 'note',
        visibility: 'admin_only',
        actorType: 'admin',
        actorId: params.actor.uid,
        eventKey: `note_${nowIso.replace(/[^0-9]/g, '').slice(0, 14)}`,
        message: params.internalNote.trim().slice(0, 400),
        createdAt: nowIso,
      });
    }

    return updated;
  }

  async updateManualFulfillment(params: {
    admin: VerifiedCallerIdentity;
    orderId: string;
    supplierId: string;
    supplierOrderRef?: string;
    courierName?: string;
    trackingNumber?: string;
    dispatchStatus: FulfillmentStatus;
    deliveryStatus: FulfillmentRecord['deliveryStatus'];
    internalNotes?: string;
    nowIso?: string;
  }): Promise<FulfillmentRecord> {
    if (!params.admin.isAdmin) {
      throw new ForbiddenError('Only enabled admins can update manual fulfillment.');
    }
    const nowIso = params.nowIso || new Date().toISOString();
    const order = await this.repo.getOrder(params.orderId);
    if (!order) throw new NotFoundError('Order not found.');

    const record: FulfillmentRecord = {
      id: `ful_${order.id}`.slice(0, 128),
      orderId: order.id,
      supplierId: validateSupplierId(params.supplierId),
      ...(params.supplierOrderRef?.trim()
        ? { supplierOrderRef: params.supplierOrderRef.trim().slice(0, 100) }
        : {}),
      ...(params.courierName?.trim() ? { courierName: params.courierName.trim().slice(0, 80) } : {}),
      ...(params.trackingNumber?.trim()
        ? { trackingNumber: params.trackingNumber.trim().slice(0, 100) }
        : {}),
      dispatchStatus: params.dispatchStatus,
      deliveryStatus: params.deliveryStatus,
      ...(params.internalNotes?.trim()
        ? { internalNotes: params.internalNotes.trim().slice(0, 600) }
        : {}),
      ...(params.dispatchStatus === 'dispatched' ? { dispatchedAt: nowIso } : {}),
      ...(params.deliveryStatus === 'delivered' ? { deliveredAt: nowIso } : {}),
      updatedBy: params.admin.uid,
      updatedAt: nowIso,
    };

    await this.repo.saveFulfillment(record);
    await this.recordEventOnce({
      orderId: order.id,
      category: 'fulfillment',
      visibility: 'admin_only',
      actorType: 'admin',
      actorId: params.admin.uid,
      eventKey: `ful_${record.supplierId}_${record.dispatchStatus}_${nowIso.replace(/[^0-9]/g, '').slice(0, 14)}`,
      message: `Manual fulfillment updated (supplier: ${record.supplierId}, dispatch: ${record.dispatchStatus}).`,
      createdAt: nowIso,
    });

    return record;
  }

  async recordFinancialAdjustment(params: {
    admin: VerifiedCallerIdentity;
    orderId: string;
    type: FinancialAdjustmentType;
    amountPaisa: number;
    reason: string;
    idempotencyKey: string;
    refundStatus?: RefundStatus;
    nowIso?: string;
  }): Promise<{
    adjustment: FinancialAdjustmentRecord;
    snapshot: OrderFinancialSnapshot;
    duplicatePrevented: boolean;
  }> {
    if (!params.admin.isAdmin) {
      throw new ForbiddenError('Only enabled admins can record financial adjustments.');
    }
    const nowIso = params.nowIso || new Date().toISOString();
    const adjustmentId = `adj_${params.orderId}_${params.idempotencyKey}`.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);

    const existingAdj = await this.repo.getAdjustment(adjustmentId);
    const snapshot = await this.repo.getFinancialSnapshot(params.orderId);
    if (!snapshot) throw new NotFoundError('Financial snapshot not found for this order.');

    if (existingAdj) {
      return { adjustment: existingAdj, snapshot, duplicatePrevented: true };
    }

    const safeAmountPaisa = (() => {
      try {
        return assertNonNegativePaisa(params.amountPaisa, 'amountPaisa');
      } catch {
        throw new ValidationError('Financial adjustment amount must be a non-negative integer in paisa.');
      }
    })();

    const adjustment: FinancialAdjustmentRecord = {
      id: adjustmentId,
      orderId: params.orderId,
      type: params.type,
      amountPaisa: safeAmountPaisa,
      reason: params.reason.trim().slice(0, 300),
      ...(params.refundStatus ? { refundStatus: params.refundStatus } : {}),
      idempotencyKey: params.idempotencyKey,
      createdBy: params.admin.uid,
      createdAt: nowIso,
    };

    const applied = applyFinancialAdjustmentToSnapshot(snapshot, adjustment);
    await this.repo.saveAdjustment(adjustment);
    await this.repo.saveFinancialSnapshot(applied.snapshot);

    await this.recordEventOnce({
      orderId: params.orderId,
      category: 'financial_adjustment',
      visibility: 'admin_only',
      actorType: 'admin',
      actorId: params.admin.uid,
      eventKey: adjustmentId,
      message: `Financial adjustment recorded (${params.type}).`,
      createdAt: nowIso,
    });

    return {
      adjustment,
      snapshot: applied.snapshot,
      duplicatePrevented: applied.duplicatePrevented,
    };
  }

  /**
   * Module 16: Request a return for a delivered order within the return window.
   * Does NOT issue automatic refunds or call external supplier APIs.
   */
  async requestOrderReturn(params: {
    actor: VerifiedCallerIdentity;
    orderId: string;
    reason: string;
    returnWindowDays: number;
    idempotencyKey: string;
    nowIso?: string;
  }): Promise<{ returnRequest: ReturnRequestRecord; duplicatePrevented: boolean }> {
    const nowIso = params.nowIso || new Date().toISOString();
    const order = await this.repo.getOrder(params.orderId);
    if (!order) throw new NotFoundError('Order not found.');
    if (!params.actor.isAdmin && order.ownerId !== params.actor.uid) {
      throw new ForbiddenError('You are not authorized to request a return for this order.');
    }

    const fulfillment = await this.repo.getFulfillment(order.id);
    const check = canRequestOrderReturn(
      order.canonicalStatus,
      fulfillment?.deliveredAt,
      params.returnWindowDays,
      Date.parse(nowIso)
    );
    if (!check.eligible) {
      throw new ValidationError(check.reason || 'This order is not eligible for return.');
    }

    const cleanReason = params.reason.trim();
    if (cleanReason.length < 5) {
      throw new ValidationError('Please provide a brief return reason (at least 5 characters).');
    }

    const returnId = `ret_${order.id}_${params.idempotencyKey}`.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
    if (this.repo.getReturnRequest) {
      const existing = await this.repo.getReturnRequest(returnId);
      if (existing) {
        return { returnRequest: existing, duplicatePrevented: true };
      }
    }

    const record: ReturnRequestRecord = {
      id: returnId,
      orderId: order.id,
      requestedBy: params.actor.uid,
      reason: cleanReason.slice(0, 400),
      status: 'requested',
      refundStatus: 'pending_manual',
      requestedRefundPaisa: order.paymentStatus === 'paid' ? order.pricingSnapshot.totalPaisa : 0,
      returnDeliveryCostPaisa: null,
      restockItems: false,
      idempotencyKey: params.idempotencyKey,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    if (this.repo.saveReturnRequest) {
      await this.repo.saveReturnRequest(record);
    }

    await this.recordEventOnce({
      orderId: order.id,
      category: 'status',
      visibility: 'customer',
      actorType: params.actor.isAdmin ? 'admin' : 'customer',
      actorId: params.actor.uid,
      eventKey: `return_requested_${returnId}`,
      message: 'Return request submitted for manual review.',
      createdAt: nowIso,
    });

    return { returnRequest: record, duplicatePrevented: false };
  }

  /**
   * Module 16: Admin manual resolution for a return request.
   * Records idempotent return delivery cost and/or refund adjustments when approved/completed.
   */
  async resolveReturnRequest(params: {
    admin: VerifiedCallerIdentity;
    returnId: string;
    orderId: string;
    decision: 'approved' | 'rejected' | 'completed';
    refundStatus: RefundStatus;
    approvedRefundPaisa?: number;
    returnDeliveryCostPaisa?: number;
    restockItems?: boolean;
    adminNote?: string;
    nowIso?: string;
  }): Promise<{
    returnRequest: ReturnRequestRecord;
    order: ServerOrderRecord;
    financialSnapshot: OrderFinancialSnapshot | null;
  }> {
    if (!params.admin.isAdmin) {
      throw new ForbiddenError('Only enabled admins can resolve return requests.');
    }
    const nowIso = params.nowIso || new Date().toISOString();
    const order = await this.repo.getOrder(params.orderId);
    if (!order) throw new NotFoundError('Order not found.');

    const existing = this.repo.getReturnRequest
      ? await this.repo.getReturnRequest(params.returnId)
      : null;
    if (!existing || existing.orderId !== order.id) {
      throw new NotFoundError('Return request not found for this order.');
    }

    const safeRefundPaisa =
      typeof params.approvedRefundPaisa === 'number'
        ? assertNonNegativePaisa(params.approvedRefundPaisa, 'approvedRefundPaisa')
        : existing.requestedRefundPaisa;
    if (safeRefundPaisa > order.pricingSnapshot.totalPaisa) {
      throw new ValidationError('Refund amount cannot exceed the original order total.');
    }

    const safeReturnCourierPaisa =
      typeof params.returnDeliveryCostPaisa === 'number'
        ? assertNonNegativePaisa(params.returnDeliveryCostPaisa, 'returnDeliveryCostPaisa')
        : existing.returnDeliveryCostPaisa;

    const updatedRecord: ReturnRequestRecord = {
      ...existing,
      status: params.decision,
      refundStatus: params.refundStatus,
      requestedRefundPaisa: safeRefundPaisa,
      returnDeliveryCostPaisa: safeReturnCourierPaisa,
      restockItems: Boolean(params.restockItems),
      ...(params.adminNote?.trim() ? { adminNote: params.adminNote.trim().slice(0, 400) } : {}),
      updatedAt: nowIso,
    };

    if (this.repo.saveReturnRequest) {
      await this.repo.saveReturnRequest(updatedRecord);
    }

    let updatedOrder = order;
    let snapshot = await this.repo.getFinancialSnapshot(order.id);

    if (params.decision === 'completed') {
      if (order.canonicalStatus !== 'returned') {
        updatedOrder = await this.transitionStatus({
          actor: params.admin,
          orderId: order.id,
          nextStatus: 'returned',
          customerNote: 'Order return completed after manual review.',
          internalNote: params.adminNote,
          nowIso,
        });
      }
      if (params.refundStatus === 'processed_manual' && safeRefundPaisa > 0) {
        updatedOrder = { ...updatedOrder, paymentStatus: 'refunded', updatedAt: nowIso };
        await this.repo.saveOrder(updatedOrder);
        if (snapshot) {
          const res = await this.recordFinancialAdjustment({
            admin: params.admin,
            orderId: order.id,
            type: 'refund',
            amountPaisa: safeRefundPaisa,
            reason: `Manual refund for return ${existing.id}`,
            idempotencyKey: `refund_${existing.id}`,
            refundStatus: 'processed_manual',
            nowIso,
          });
          snapshot = res.snapshot;
        }
      }
      if (safeReturnCourierPaisa !== null && safeReturnCourierPaisa > 0 && snapshot) {
        const res = await this.recordFinancialAdjustment({
          admin: params.admin,
          orderId: order.id,
          type: 'return_delivery_cost',
          amountPaisa: safeReturnCourierPaisa,
          reason: `Return courier fee for ${existing.id}`,
          idempotencyKey: `retfee_${existing.id}`,
          nowIso,
        });
        snapshot = res.snapshot;
      }
    }

    return { returnRequest: updatedRecord, order: updatedOrder, financialSnapshot: snapshot };
  }

  private async recordEventOnce(input: Omit<OrderEventRecord, 'id'>): Promise<void> {
    const id = buildOrderEventId(input.orderId, input.eventKey);
    const existing = await this.repo.getEvent(id);
    if (existing) return;
    await this.repo.saveEvent({ ...input, id });
  }
}
