import type {
  CanonicalOrderStatus,
  FinancialAdjustmentRecord,
  OrderFinancialSnapshot,
  OrderFinancialSnapshotItem,
  ProfitLossSummary,
} from '../types/commerce';
import { assertIntegerPaisa, assertNonNegativePaisa, multiplyUnitPricePaisa } from './money';

export const FINANCIAL_SNAPSHOT_VERSION = 1;

/**
 * Module 13: Create an immutable purchase-time private financial snapshot.
 *
 * Rules:
 * - Never recalculate historical profit from current supplier costs.
 * - Never fabricate a supplier cost when missing; record `supplierUnitCostPaisa: null`
 *   and set `hasMissingCost: true` so P&L reports warn honestly.
 * - Delivery charge collected from the customer is included in grossRevenue / netRevenue,
 *   while supplier/courier delivery expense is deducted separately (never double-counted).
 */
export function buildOrderFinancialSnapshot(params: {
  orderId: string;
  orderNumber: string;
  items: Array<{
    productId: string;
    variantId?: string;
    quantity: number;
    sellingUnitPricePaisa: number;
    supplierUnitCostPaisa: number | null;
  }>;
  discountPaisa: number;
  couponCode?: string;
  customerDeliveryChargePaisa: number;
  deliveryCostPaisa: number | null;
  orderStatus?: CanonicalOrderStatus;
  paymentCollected?: boolean;
  nowIso?: string;
}): OrderFinancialSnapshot {
  const nowIso = params.nowIso || new Date().toISOString();
  const discountPaisa = assertNonNegativePaisa(params.discountPaisa, 'discountPaisa');
  const customerDeliveryChargePaisa = assertNonNegativePaisa(
    params.customerDeliveryChargePaisa,
    'customerDeliveryChargePaisa'
  );
  const deliveryCostPaisa =
    params.deliveryCostPaisa === null
      ? null
      : assertNonNegativePaisa(params.deliveryCostPaisa, 'deliveryCostPaisa');

  const snapshotItems: OrderFinancialSnapshotItem[] = [];
  const missingCostProductIds: string[] = [];
  let itemRevenueSum = 0;
  let supplierCostSum = 0;
  let hasMissingCost = false;

  for (const item of params.items) {
    const qty = item.quantity;
    const sellUnit = assertNonNegativePaisa(item.sellingUnitPricePaisa, 'sellingUnitPricePaisa');
    const lineRevenue = multiplyUnitPricePaisa(sellUnit, qty);
    itemRevenueSum += lineRevenue;

    if (item.supplierUnitCostPaisa === null || item.supplierUnitCostPaisa === undefined) {
      hasMissingCost = true;
      if (!missingCostProductIds.includes(item.productId)) {
        missingCostProductIds.push(item.productId);
      }
      snapshotItems.push({
        productId: item.productId,
        ...(item.variantId ? { variantId: item.variantId } : {}),
        quantity: qty,
        sellingUnitPricePaisa: sellUnit,
        lineRevenuePaisa: lineRevenue,
        supplierUnitCostPaisa: null,
        lineSupplierCostPaisa: null,
        missingCost: true,
      });
    } else {
      const costUnit = assertNonNegativePaisa(item.supplierUnitCostPaisa, 'supplierUnitCostPaisa');
      const lineCost = multiplyUnitPricePaisa(costUnit, qty);
      supplierCostSum += lineCost;
      snapshotItems.push({
        productId: item.productId,
        ...(item.variantId ? { variantId: item.variantId } : {}),
        quantity: qty,
        sellingUnitPricePaisa: sellUnit,
        lineRevenuePaisa: lineRevenue,
        supplierUnitCostPaisa: costUnit,
        lineSupplierCostPaisa: lineCost,
        missingCost: false,
      });
    }
  }

  const boundedDiscount = Math.min(discountPaisa, itemRevenueSum);
  // Gross revenue = item selling prices + customer delivery charge
  const grossRevenuePaisa = itemRevenueSum + customerDeliveryChargePaisa;
  // Net revenue = gross revenue - discounts (and later - refunds)
  const netRevenuePaisa = Math.max(0, grossRevenuePaisa - boundedDiscount);

  const supplierCostPaisa = hasMissingCost ? null : supplierCostSum;
  // Gross profit = net product revenue (excluding customer delivery) - supplier cost,
  // or equivalently netRevenue - customerDelivery - supplierCost;
  // Net profit = netRevenue - supplierCost - deliveryCost - returnCharge.
  const productGrossProfitPaisa =
    supplierCostPaisa === null
      ? null
      : assertIntegerPaisa(itemRevenueSum - boundedDiscount - supplierCostPaisa, 'productGrossProfitPaisa');
  const deliveryMarginPaisa =
    deliveryCostPaisa === null
      ? null
      : assertIntegerPaisa(customerDeliveryChargePaisa - deliveryCostPaisa, 'deliveryMarginPaisa');
  // Gross profit = product margin (excluding customer delivery fee) - supplier cost.
  // Delivery margin = customer delivery fee - actual courier/supplier delivery cost.
  // Net profit = productGrossProfit + deliveryMargin - returnCharge (equals netRevenue - supplierCost - deliveryCost - returnCharge).
  const grossProfitPaisa = productGrossProfitPaisa;

  const netProfitPaisa =
    supplierCostPaisa === null || deliveryCostPaisa === null
      ? null
      : assertIntegerPaisa(
          netRevenuePaisa - supplierCostPaisa - deliveryCostPaisa,
          'netProfitPaisa'
        );

  return {
    id: `fin_${params.orderId}`.slice(0, 128),
    orderId: params.orderId,
    orderNumber: params.orderNumber,
    currency: 'BDT',
    calculationVersion: FINANCIAL_SNAPSHOT_VERSION,
    items: snapshotItems,
    grossRevenuePaisa,
    discountPaisa: boundedDiscount,
    ...(params.couponCode ? { couponCode: params.couponCode.toUpperCase() } : {}),
    couponImpactPaisa: params.couponCode ? boundedDiscount : 0,
    customerDeliveryChargePaisa,
    netRevenuePaisa,
    supplierCostPaisa,
    deliveryCostPaisa,
    refundAmountPaisa: 0,
    returnChargePaisa: 0,
    grossProfitPaisa,
    productGrossProfitPaisa,
    deliveryMarginPaisa,
    netProfitPaisa,
    hasMissingCost,
    missingCostProductIds,
    appliedAdjustmentIds: [],
    paymentCollected: Boolean(params.paymentCollected),
    orderStatus: params.orderStatus || 'pending',
    snapshotCreatedAt: nowIso,
    updatedAt: nowIso,
  };
}

/**
 * Module 13 & 16: Apply a financial adjustment idempotently (prevents double-counting).
 */
export function applyFinancialAdjustmentToSnapshot(
  snapshot: OrderFinancialSnapshot,
  adjustment: FinancialAdjustmentRecord
): { snapshot: OrderFinancialSnapshot; duplicatePrevented: boolean } {
  if (snapshot.appliedAdjustmentIds.includes(adjustment.id)) {
    return { snapshot, duplicatePrevented: true };
  }
  const amount = assertNonNegativePaisa(adjustment.amountPaisa, 'adjustment.amountPaisa');
  let refundAmountPaisa = snapshot.refundAmountPaisa;
  let returnChargePaisa = snapshot.returnChargePaisa;
  let deliveryCostPaisa = snapshot.deliveryCostPaisa;
  let supplierCostPaisa = snapshot.supplierCostPaisa;

  switch (adjustment.type) {
    case 'refund':
      refundAmountPaisa += amount;
      break;
    case 'return_delivery_cost':
      returnChargePaisa += amount;
      break;
    case 'delivery_expense_correction':
      deliveryCostPaisa = amount;
      break;
    case 'supplier_cost_correction':
      supplierCostPaisa = amount;
      break;
    case 'cancellation_loss':
    case 'partial_writeoff':
      returnChargePaisa += amount;
      break;
  }

  const netRevenuePaisa = Math.max(
    0,
    snapshot.grossRevenuePaisa - snapshot.discountPaisa - refundAmountPaisa
  );
  const itemNet = Math.max(
    0,
    snapshot.grossRevenuePaisa -
      snapshot.customerDeliveryChargePaisa -
      snapshot.discountPaisa -
      refundAmountPaisa
  );
  const hasMissingCost = supplierCostPaisa === null;
  const productGrossProfitPaisa =
    supplierCostPaisa === null ? null : itemNet - supplierCostPaisa;
  const deliveryMarginPaisa =
    deliveryCostPaisa === null ? null : snapshot.customerDeliveryChargePaisa - deliveryCostPaisa;
  const grossProfitPaisa = productGrossProfitPaisa;
  const netProfitPaisa =
    supplierCostPaisa === null || deliveryCostPaisa === null
      ? null
      : netRevenuePaisa - supplierCostPaisa - deliveryCostPaisa - returnChargePaisa;

  return {
    duplicatePrevented: false,
    snapshot: {
      ...snapshot,
      refundAmountPaisa,
      returnChargePaisa,
      deliveryCostPaisa,
      supplierCostPaisa,
      netRevenuePaisa,
      grossProfitPaisa,
      productGrossProfitPaisa,
      deliveryMarginPaisa,
      netProfitPaisa,
      hasMissingCost,
      appliedAdjustmentIds: [...snapshot.appliedAdjustmentIds, adjustment.id],
      updatedAt: adjustment.createdAt,
    },
  };
}

/**
 * Module 14: Aggregate P&L strictly from immutable order snapshots.
 *
 * - Undelivered COD orders are NEVER treated as collected/realized revenue.
 * - Pending profit is separated from realized profit.
 * - Orders with missing supplier cost are flagged in `missingCostOrders` and excluded
 *   from inflated profit claims.
 */
export function calculateProfitLossSummary(
  snapshots: OrderFinancialSnapshot[],
  dateRange?: { fromIso?: string; toIso?: string }
): ProfitLossSummary {
  const fromMs = dateRange?.fromIso ? Date.parse(dateRange.fromIso) : -Infinity;
  const toMs = dateRange?.toIso ? Date.parse(dateRange.toIso) : Infinity;

  const filtered = snapshots.filter((s) => {
    const t = Date.parse(s.snapshotCreatedAt);
    if (!Number.isFinite(t)) return true;
    return t >= fromMs && t <= toMs;
  });

  const summary: ProfitLossSummary = {
    currency: 'BDT',
    totalOrders: filtered.length,
    deliveredCollectedOrders: 0,
    pendingOrders: 0,
    cancelledOrders: 0,
    returnedOrders: 0,
    missingCostOrders: 0,
    grossRevenuePaisa: 0,
    netRevenuePaisa: 0,
    realizedRevenuePaisa: 0,
    totalSupplierCostPaisa: 0,
    totalDeliveryExpensePaisa: 0,
    totalRefundsPaisa: 0,
    totalReturnChargesPaisa: 0,
    pendingProfitPaisa: 0,
    realizedProfitPaisa: 0,
    cancelledOrderLossPaisa: 0,
    returnLossPaisa: 0,
  };

  for (const s of filtered) {
    if (s.hasMissingCost) summary.missingCostOrders += 1;
    summary.grossRevenuePaisa += s.grossRevenuePaisa;
    summary.netRevenuePaisa += s.netRevenuePaisa;
    summary.totalRefundsPaisa += s.refundAmountPaisa;
    summary.totalReturnChargesPaisa += s.returnChargePaisa;
    if (s.supplierCostPaisa !== null) summary.totalSupplierCostPaisa += s.supplierCostPaisa;
    if (s.deliveryCostPaisa !== null) summary.totalDeliveryExpensePaisa += s.deliveryCostPaisa;

    const profitEstimate =
      s.netProfitPaisa !== null ? s.netProfitPaisa : s.grossProfitPaisa;

    if (s.orderStatus === 'cancelled' || s.orderStatus === 'failed') {
      summary.cancelledOrders += 1;
      summary.cancelledOrderLossPaisa += s.returnChargePaisa;
      continue;
    }

    if (s.orderStatus === 'returned' || s.orderStatus === 'refunded') {
      summary.returnedOrders += 1;
      summary.returnLossPaisa +=
        s.returnChargePaisa + (s.deliveryCostPaisa ?? 0);
      continue;
    }

    if (s.orderStatus === 'delivered' && s.paymentCollected) {
      summary.deliveredCollectedOrders += 1;
      summary.realizedRevenuePaisa += s.netRevenuePaisa;
      if (profitEstimate !== null) {
        summary.realizedProfitPaisa += profitEstimate;
      }
      continue;
    }

    summary.pendingOrders += 1;
    if (profitEstimate !== null) {
      summary.pendingProfitPaisa += profitEstimate;
    }
  }

  return summary;
}
