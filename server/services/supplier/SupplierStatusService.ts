import type { Order } from '../../../src/types/commerce';
import { supplierRegistry, type SupplierRegistry } from './SupplierRegistry';

export interface SupplierStatusSyncResult {
  supplierId: string;
  updated: boolean;
  status: 'ok' | 'not_configured' | 'requires_spec_confirmation' | 'failed';
  message: string;
}

/**
 * SERVER-SIDE ONLY: Provider-independent order status polling coordinator.
 * Never makes external network calls while provider specs remain unverified.
 */
export class SupplierStatusService {
  private readonly registry: SupplierRegistry;

  constructor(registry: SupplierRegistry = supplierRegistry) {
    this.registry = registry;
  }

  async checkOrderStatus(
    order: Order,
    supplierId = 'manual'
  ): Promise<SupplierStatusSyncResult> {
    const adapter = this.registry.getAdapterOrManual(supplierId);
    const res = await adapter.getOrderStatus(order);
    return {
      supplierId: adapter.id,
      updated: res.updated,
      status: res.status,
      message: res.message,
    };
  }
}

export const supplierStatusService = new SupplierStatusService();
