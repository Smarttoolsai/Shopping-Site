import type { Order } from '../../../src/types/commerce';
import { supplierService } from './SupplierService';

export interface SupplierOrderForwardResult {
  forwarded: boolean;
  syncStatus: Order['supplierSyncStatus'];
  message: string;
  referenceId?: string;
}

/**
 * Integration-ready adapter for forwarding orders to ShopeMart Bangladesh.
 * Enforces honest state: never fabricates a successful submission when unconfigured.
 */
export class SupplierOrderService {
  async forwardOrder(order: Order): Promise<SupplierOrderForwardResult> {
    // Duplicate order guard
    if (order.supplierOrderRef) {
      return {
        forwarded: false,
        syncStatus: order.supplierSyncStatus,
        referenceId: order.supplierOrderRef,
        message: `Order ${order.orderNumber} already has supplier reference ${order.supplierOrderRef}. Duplicate submission prevented.`,
      };
    }

    if (!supplierService.isConfigured()) {
      return {
        forwarded: false,
        syncStatus: 'not_configured',
        message:
          'ShopeMart API is not configured. Order queued for manual supplier fulfillment.',
      };
    }

    return {
      forwarded: false,
      syncStatus: 'manual_required',
      message:
        'ShopeMart credentials are set, but official API request schema and endpoint mapping have not been finalized yet. Process manually until verified.',
    };
  }
}

export const supplierOrderService = new SupplierOrderService();
