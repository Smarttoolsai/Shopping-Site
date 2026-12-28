import { supplierRegistry, type SupplierRegistry } from './SupplierRegistry';

export interface SupplierSyncResult {
  supplierId: string;
  executed: boolean;
  status: 'not_configured' | 'requires_spec_confirmation';
  message: string;
}

export interface SupplierStockCheckRequest {
  localProductId: string;
  supplierSku?: string;
  supplierProductId?: string;
}

export interface SupplierStockBatchItemResult {
  localProductId: string;
  supplierSku?: string;
  checked: boolean;
  available: boolean | null;
  supplierStock: number | null;
  status: 'ok' | 'not_configured' | 'requires_spec_confirmation' | 'failed';
  message: string;
}

export interface SupplierStockBatchResult {
  supplierId: string;
  autoSyncEnabled: false;
  executedAt: string;
  results: SupplierStockBatchItemResult[];
}

/**
 * SERVER-SIDE ONLY: Provider-independent catalog & stock sync adapter interface.
 * Intentionally does NOT call external APIs or fabricate undocumented payloads.
 */
export class SupplierProductService {
  private readonly registry: SupplierRegistry;

  constructor(registry: SupplierRegistry = supplierRegistry) {
    this.registry = registry;
  }

  async syncCatalog(supplierId = 'manual'): Promise<SupplierSyncResult> {
    const adapter = this.registry.getAdapterOrManual(supplierId);
    if (!adapter.isConfigured()) {
      return {
        supplierId: adapter.id,
        executed: false,
        status: 'not_configured',
        message: `${adapter.name} API credentials are missing. Catalog synchronization is disabled; manage products in Admin.`,
      };
    }

    return {
      supplierId: adapter.id,
      executed: false,
      status: 'requires_spec_confirmation',
      message:
        adapter.id === 'manual'
          ? 'Manual fulfillment manages products locally inside BazarMart BD Admin.'
          : `${adapter.name} official endpoint mappings must be verified before live catalog syncing is enabled.`,
    };
  }

  async checkSupplierStock(
    supplierId: string,
    request: SupplierStockCheckRequest
  ): Promise<SupplierStockBatchItemResult> {
    const adapter = this.registry.getAdapterOrManual(supplierId);
    const res = await adapter.checkStock(request.localProductId, request.supplierSku);
    return {
      localProductId: request.localProductId,
      ...(request.supplierSku ? { supplierSku: request.supplierSku } : {}),
      checked: res.checked,
      available: res.available,
      supplierStock: typeof res.quantity === 'number' ? res.quantity : null,
      status: res.status,
      message: res.message,
    };
  }

  async syncStockBatch(
    supplierId: string,
    requests: SupplierStockCheckRequest[]
  ): Promise<SupplierStockBatchResult> {
    const adapter = this.registry.getAdapterOrManual(supplierId);
    const bounded = requests.slice(0, 100);
    const results: SupplierStockBatchItemResult[] = [];
    for (const req of bounded) {
      results.push(await this.checkSupplierStock(adapter.id, req));
    }
    return {
      supplierId: adapter.id,
      autoSyncEnabled: false,
      executedAt: new Date().toISOString(),
      results,
    };
  }
}

export const supplierProductService = new SupplierProductService();
