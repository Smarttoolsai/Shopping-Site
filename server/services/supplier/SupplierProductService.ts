import { supplierService } from './SupplierService';

export interface SupplierSyncResult {
  executed: boolean;
  status: 'not_configured' | 'requires_spec_confirmation';
  message: string;
}

/**
 * Integration-ready adapter for syncing products from ShopeMart Bangladesh.
 * Intentionally does NOT fabricate undocumented endpoints, auth headers, or payloads.
 */
export class SupplierProductService {
  async syncCatalog(): Promise<SupplierSyncResult> {
    if (!supplierService.isConfigured()) {
      return {
        executed: false,
        status: 'not_configured',
        message:
          'ShopeMart API credentials are missing. Catalog synchronization is disabled; manage sample/local products in Admin.',
      };
    }

    return {
      executed: false,
      status: 'requires_spec_confirmation',
      message:
        'Credentials are present, but official ShopeMart endpoint mappings must be verified from the official documentation before live syncing is enabled.',
    };
  }
}

export const supplierProductService = new SupplierProductService();
