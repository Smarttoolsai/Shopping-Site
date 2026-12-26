import type { Order } from '../../../src/types/commerce';
import { shopeMartAdapter } from './ShopeMartAdapter';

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
    const res = await shopeMartAdapter.submitOrder(order);
    return {
      forwarded: res.submitted,
      syncStatus: res.syncStatus,
      referenceId: res.supplierOrderRef,
      message: res.message,
    };
  }
}

export const supplierOrderService = new SupplierOrderService();
