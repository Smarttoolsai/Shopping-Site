import type { Order } from '../../../src/types/commerce';
import { supplierRegistry, type SupplierRegistry } from './SupplierRegistry';

export interface SupplierOrderForwardResult {
  supplierId: string;
  forwarded: boolean;
  syncStatus: Order['supplierSyncStatus'];
  duplicatePrevented: boolean;
  requiresManualReview: boolean;
  message: string;
  referenceId?: string;
}

/**
 * SERVER-SIDE ONLY: Provider-independent order forwarding coordinator.
 * Always falls back safely to ManualSupplierAdapter when an unknown ID is given.
 * Never makes automatic external API calls or fabricates supplier references.
 */
export class SupplierOrderService {
  private readonly registry: SupplierRegistry;

  constructor(registry: SupplierRegistry = supplierRegistry) {
    this.registry = registry;
  }

  async forwardOrder(
    order: Order,
    supplierId = 'manual'
  ): Promise<SupplierOrderForwardResult> {
    const adapter = this.registry.getAdapterOrManual(supplierId);
    const res = await adapter.submitOrder(order);
    return {
      supplierId: adapter.id,
      forwarded: res.submitted,
      syncStatus: res.syncStatus,
      duplicatePrevented: res.duplicatePrevented,
      requiresManualReview: res.requiresManualReview,
      referenceId: res.supplierOrderRef,
      message: res.message,
    };
  }
}

export const supplierOrderService = new SupplierOrderService();
