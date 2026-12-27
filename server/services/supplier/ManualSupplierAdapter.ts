import type { Order, PublicProduct } from '../../../src/types/commerce';
import type {
  ShopeMartCancelResult,
  ShopeMartErrorDetails,
  ShopeMartOrderStatusResult,
  ShopeMartOrderSubmissionResult,
  ShopeMartProductMapping,
  ShopeMartStockCheckResult,
  SupplierAdapter,
} from './ShopeMartAdapter';

/**
 * SERVER-SIDE ONLY: Manual / In-House Fulfillment Supplier Adapter.
 *
 * Always available as the safe default when no external supplier API is active,
 * unconfigured, or awaiting official documentation verification.
 * Performs zero network requests and never fabricates external order references.
 */
export class ManualSupplierAdapter implements SupplierAdapter {
  readonly id = 'manual';
  readonly name = 'Manual / In-House Fulfillment';

  isConfigured(): boolean {
    return true;
  }

  getMissingEnvVars(): string[] {
    return [];
  }

  mapProduct(product: PublicProduct, supplierSku?: string): ShopeMartProductMapping {
    const cleanSku = supplierSku?.trim() || product.sku?.trim() || undefined;
    return {
      localProductId: product.id,
      localSku: product.sku,
      supplierSku: cleanSku,
      mapped: Boolean(cleanSku),
    };
  }

  async checkStock(_productId: string, supplierSku?: string): Promise<ShopeMartStockCheckResult> {
    return {
      checked: false,
      available: null,
      status: 'requires_spec_confirmation',
      message: `Manual fulfillment uses local inventory${
        supplierSku ? ` (SKU: ${supplierSku})` : ''
      }. Confirm stock before order approval.`,
    };
  }

  async submitOrder(order: Order): Promise<ShopeMartOrderSubmissionResult> {
    const idempotencyKey = (order.idempotencyKey || order.orderNumber || order.id).trim();
    if (order.supplierOrderRef) {
      return {
        submitted: false,
        idempotencyKey,
        duplicatePrevented: true,
        syncStatus: order.supplierSyncStatus,
        supplierOrderRef: order.supplierOrderRef,
        requiresManualReview: false,
        message: `Order ${order.orderNumber} already has manual reference ${order.supplierOrderRef}.`,
      };
    }

    return {
      submitted: false,
      idempotencyKey,
      duplicatePrevented: false,
      syncStatus: 'manual_required',
      requiresManualReview: true,
      message: 'Manual fulfillment active. Process this order directly and record any supplier reference in Admin.',
    };
  }

  async getOrderStatus(order: Order): Promise<ShopeMartOrderStatusResult> {
    return {
      updated: false,
      status: 'requires_spec_confirmation',
      message: `Order ${order.orderNumber} is fulfilled manually. Update status from the Admin Orders tab.`,
    };
  }

  async cancelOrder(order: Order, reason?: string): Promise<ShopeMartCancelResult> {
    return {
      cancelled: false,
      status: 'requires_spec_confirmation',
      message: `Order ${order.orderNumber} uses manual fulfillment${
        reason ? ` (reason: ${reason})` : ''
      }. Cancel directly with your supplier or courier if already placed.`,
    };
  }

  normalizeError(err: unknown): ShopeMartErrorDetails {
    const rawMsg = err instanceof Error ? err.message : String(err || 'Unknown manual fulfillment error');
    return {
      code: 'MANUAL_FULFILLMENT_ERROR',
      message: rawMsg.slice(0, 300),
      retryable: false,
      fallbackAction: 'manual_required',
    };
  }
}

export const manualSupplierAdapter = new ManualSupplierAdapter();
