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

    const isDropbazar = adapter.id === 'dropbazarbd';

    return {
      supplierName: isShopeMart ? SITE_CONFIG.supplierName : adapter.name,
      website: isShopeMart
        ? SITE_CONFIG.supplierWebsite
        : isDropbazar
        ? 'https://www.dropbazarbd.com'
        : '',
      docsUrl: isShopeMart
        ? SITE_CONFIG.supplierDocsUrl
        : isDropbazar
        ? 'https://www.dropbazarbd.com/api/v1'
        : '',
      configured,
      missingEnvVars,
      mode: isManual || !configured ? 'manual_processing' : 'api_ready',
      message: isManual
        ? 'Manual / In-House fulfillment is active. Orders are processed safely inside BazarMart BD Admin.'
        : configured && isDropbazar
        ? 'DropbazarBD Partner API v1 is configured server-side. Review & 1-click order forwarding is active.'
        : configured
        ? `${adapter.name} environment credentials are present, but official endpoint specs must be confirmed before enabling automated calls.`
        : `${adapter.name} API credentials are not configured. Orders remain safely in BazarMart BD for manual supplier processing.`,
      services: [
        {
          name: 'SupplierProductService',
          status: isManual || configured ? 'ready' : 'not_configured',
          capability: isDropbazar
            ? 'Live catalog, post & location browsing with server-side caching'
            : 'Product mapping & sync adapter (disabled until official spec is verified)',
        },
        {
          name: 'SupplierOrderService',
          status: isManual || configured ? 'ready' : 'not_configured',
          capability: isDropbazar
            ? 'Order preview, idempotent submission & optional auto-forward flag'
            : 'Order forwarding & duplicate-prevention adapter (manual queue active)',
        },
        {
          name: 'SupplierStatusService',
          status: isManual || configured ? 'ready' : 'not_configured',
          capability: isDropbazar
            ? 'Live status polling & HMAC-verified webhook synchronization'
            : 'Shipment & delivery status sync adapter (manual admin updates active)',
        },
      ],
      lastCheckedAt: new Date().toISOString(),
    };
  }
}

export const supplierService = new SupplierService();
