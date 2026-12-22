import type { Order } from '../../../src/types/commerce';
import { supplierService } from './SupplierService';

export interface SupplierStatusSyncResult {
  updated: boolean;
  status: 'not_configured' | 'requires_spec_confirmation';
  message: string;
}

/**
 * Integration-ready adapter for retrieving verified order statuses from ShopeMart Bangladesh.
 */
export class SupplierStatusService {
  async checkOrderStatus(order: Order): Promise<SupplierStatusSyncResult> {
    if (!supplierService.isConfigured()) {
      return {
        updated: false,
        status: 'not_configured',
        message: `Order ${order.orderNumber} cannot poll ShopeMart because API credentials are not configured.`,
      };
    }
    return {
      updated: false,
      status: 'requires_spec_confirmation',
      message:
        'Verify official ShopeMart order status endpoint documentation before enabling automated status polling.',
    };
  }
}

export const supplierStatusService = new SupplierStatusService();
