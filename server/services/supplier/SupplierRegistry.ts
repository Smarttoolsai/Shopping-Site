import type { SupplierAdapter } from './ShopeMartAdapter';
import { shopeMartAdapter } from './ShopeMartAdapter';
import { dropbazarBdAdapter } from './DropbazarBdAdapter';
import { manualSupplierAdapter } from './ManualSupplierAdapter';

/**
 * SERVER-SIDE ONLY: Supplier-independent adapter registry.
 *
 * Allows BazarMart BD to support Manual, ShopeMart, DropbazarBD, and future
 * suppliers without coupling core catalog, checkout, or order logic to one vendor.
 * Never returns credentials or secret env var values in status summaries.
 */
export interface SupplierAdapterStatusSummary {
  id: string;
  name: string;
  configured: boolean;
  missingEnvVars: string[];
  mode: 'manual_processing' | 'pending_spec_verification' | 'api_live';
}

const VALID_SUPPLIER_ID_RE = /^[a-z0-9_-]{1,48}$/;

export function normalizeSupplierId(raw?: string | null): string {
  const cleaned = String(raw || '').trim().toLowerCase();
  return VALID_SUPPLIER_ID_RE.test(cleaned) ? cleaned : '';
}

export class SupplierRegistry {
  private readonly adapters = new Map<string, SupplierAdapter>();

  constructor(initialAdapters: SupplierAdapter[] = []) {
    for (const adapter of initialAdapters) {
      this.register(adapter);
    }
  }

  register(adapter: SupplierAdapter): void {
    const id = normalizeSupplierId(adapter.id);
    if (!id) {
      throw new Error(`Invalid supplier adapter id: "${adapter.id}"`);
    }
    this.adapters.set(id, adapter);
  }

  getAdapter(id?: string | null): SupplierAdapter | undefined {
    const normalized = normalizeSupplierId(id);
    if (!normalized) return undefined;
    return this.adapters.get(normalized);
  }

  getAdapterOrManual(id?: string | null): SupplierAdapter {
    return this.getAdapter(id) || this.getAdapter('manual') || manualSupplierAdapter;
  }

  listAdapters(): SupplierAdapter[] {
    return [...this.adapters.values()];
  }

  listStatuses(): SupplierAdapterStatusSummary[] {
    return this.listAdapters().map((adapter) => {
      const missingEnvVars = adapter.getMissingEnvVars();
      const configured = adapter.isConfigured();
      return {
        id: adapter.id,
        name: adapter.name,
        configured,
        missingEnvVars,
        mode:
          adapter.id === 'manual' || !configured
            ? 'manual_processing'
            : adapter.id === 'dropbazarbd'
            ? 'api_live'
            : 'pending_spec_verification',
      };
    });
  }
}

export function createDefaultSupplierRegistry(): SupplierRegistry {
  return new SupplierRegistry([
    manualSupplierAdapter,
    shopeMartAdapter,
    dropbazarBdAdapter,
  ]);
}

export const supplierRegistry = createDefaultSupplierRegistry();
