import { supplierRegistry, type SupplierRegistry } from './SupplierRegistry';

export interface SupplierSyncResult {
  supplierId: string;
  executed: boolean;
  status: 'not_configured' | 'requires_spec_confirmation';
  message: string;
}

/**
 * SERVER-SIDE ONLY: Provider-independent catalog sync adapter.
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
}

export const supplierProductService = new SupplierProductService();
