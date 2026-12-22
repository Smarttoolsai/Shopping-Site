import { SITE_CONFIG } from '../../../src/config/siteConfig';
import type { SupplierIntegrationStatus } from '../../../src/types/commerce';

const REQUIRED_ENV_VARS = [
  'SHOPEMART_API_BASE_URL',
  'SHOPEMART_API_KEY',
  'SHOPEMART_API_SECRET',
] as const;

export class SupplierService {
  getMissingEnvVars(): string[] {
    return REQUIRED_ENV_VARS.filter((name) => {
      const value = process.env[name];
      return !value || value.trim().length === 0;
    });
  }

  isConfigured(): boolean {
    return this.getMissingEnvVars().length === 0;
  }

  getStatus(): SupplierIntegrationStatus {
    const missingEnvVars = this.getMissingEnvVars();
    const configured = missingEnvVars.length === 0;
    return {
      supplierName: SITE_CONFIG.supplierName,
      website: SITE_CONFIG.supplierWebsite,
      docsUrl: SITE_CONFIG.supplierDocsUrl,
      configured,
      missingEnvVars,
      mode: configured ? 'api_ready' : 'manual_processing',
      message: configured
        ? 'Environment credentials are present. Confirm official ShopeMart API endpoint paths and authentication headers from the official reseller guide before enabling live requests.'
        : 'ShopeMart Bangladesh API credentials are not configured. Orders are saved safely inside BazarMart BD for manual supplier processing. No automated supplier calls are made.',
      services: [
        {
          name: 'SupplierProductService',
          status: configured ? 'ready' : 'not_configured',
          capability: 'Product mapping & sync adapter (disabled until official spec is verified)',
        },
        {
          name: 'SupplierOrderService',
          status: configured ? 'ready' : 'not_configured',
          capability: 'Order forwarding & duplicate-prevention adapter (manual queue active)',
        },
        {
          name: 'SupplierStatusService',
          status: configured ? 'ready' : 'not_configured',
          capability: 'Shipment & delivery status sync adapter (manual admin updates active)',
        },
      ],
      lastCheckedAt: new Date().toISOString(),
    };
  }
}

export const supplierService = new SupplierService();
