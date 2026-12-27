import { SITE_CONFIG } from '../../../src/config/siteConfig';
import type { SupplierIntegrationStatus } from '../../../src/types/commerce';
import {
  supplierRegistry,
  type SupplierAdapterStatusSummary,
  type SupplierRegistry,
} from './SupplierRegistry';

/**
 * SERVER-SIDE ONLY: Provider-independent supplier status service.
 * Delegates through SupplierRegistry so ShopeMart, DropbazarBD, Manual, and
 * future suppliers share a single consistent interface with zero secret leaks.
 */
export class SupplierService {
  private readonly registry: SupplierRegistry;

  constructor(registry: SupplierRegistry = supplierRegistry) {
    this.registry = registry;
  }

  getMissingEnvVars(supplierId = 'shopemart'): string[] {
    const adapter = this.registry.getAdapter(supplierId);
    return adapter ? adapter.getMissingEnvVars() : [];
  }

  isConfigured(supplierId = 'shopemart'): boolean {
    const adapter = this.registry.getAdapter(supplierId);
    return adapter ? adapter.isConfigured() : false;
  }

  listProviderStatuses(): SupplierAdapterStatusSummary[] {
    return this.registry.listStatuses();
  }

  getStatus(supplierId = 'shopemart'): SupplierIntegrationStatus {
    const adapter = this.registry.getAdapterOrManual(supplierId);
    const missingEnvVars = adapter.getMissingEnvVars();
    const configured = adapter.isConfigured();
    const isManual = adapter.id === 'manual';
    const isShopeMart = adapter.id === 'shopemart';

    return {
      supplierName: isShopeMart ? SITE_CONFIG.supplierName : adapter.name,
      website: isShopeMart ? SITE_CONFIG.supplierWebsite : '',
      docsUrl: isShopeMart ? SITE_CONFIG.supplierDocsUrl : '',
      configured,
      missingEnvVars,
      mode: isManual || !configured ? 'manual_processing' : 'api_ready',
      message: isManual
        ? 'Manual / In-House fulfillment is active. Orders are processed safely inside BazarMart BD Admin.'
        : configured
        ? `${adapter.name} environment credentials are present, but official endpoint specs must be confirmed before enabling automated calls.`
        : `${adapter.name} API credentials are not configured. Orders remain safely in BazarMart BD for manual supplier processing.`,
      services: [
        {
          name: 'SupplierProductService',
          status: isManual || configured ? 'ready' : 'not_configured',
          capability: 'Product mapping & sync adapter (disabled until official spec is verified)',
        },
        {
          name: 'SupplierOrderService',
          status: isManual || configured ? 'ready' : 'not_configured',
          capability: 'Order forwarding & duplicate-prevention adapter (manual queue active)',
        },
        {
          name: 'SupplierStatusService',
          status: isManual || configured ? 'ready' : 'not_configured',
          capability: 'Shipment & delivery status sync adapter (manual admin updates active)',
        },
      ],
      lastCheckedAt: new Date().toISOString(),
    };
  }
}

export const supplierService = new SupplierService();
