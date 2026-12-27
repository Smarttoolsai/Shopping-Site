import type { Order, PublicProduct } from '../../../src/types/commerce';
import type {
  ShopeMartCancelResult,
  ShopeMartErrorDetails,
  ShopeMartOrderStatusResult,
  ShopeMartOrderSubmissionResult,
  ShopeMartProductMapping,
  ShopeMartStockCheckResult,
  SupplierAdapter,
} from './ShopeMartAdapter';

/**
 * SERVER-SIDE ONLY: DropbazarBD Supplier Adapter Stub.
 *
 * IMPORTANT:
 * - Free API eligibility, official endpoints, auth headers, and webhook specs
 *   for DropbazarBD are NOT confirmed yet.
 * - Never import this module into browser/frontend code (src/).
 * - Never invent endpoints, make live requests, or fabricate success responses.
 * - Always fall back safely to `manual_required` until official docs are verified.
 */
export interface DropbazarBdConfig {
  baseUrl?: string;
  apiKey?: string;
  apiSecret?: string;
  webhookSecret?: string;
  timeoutMs: number;
  specVerified: boolean;
}

const REQUIRED_ENV_VARS = [
  'DROPBAZAR_API_BASE_URL',
  'DROPBAZAR_API_KEY',
  'DROPBAZAR_API_SECRET',
] as const;

export function readDropbazarBdConfigFromEnv(
  env: NodeJS.ProcessEnv = process.env
): DropbazarBdConfig {
  const timeoutRaw = Number(env.DROPBAZAR_TIMEOUT_MS);
  const timeoutMs =
    Number.isFinite(timeoutRaw) && timeoutRaw >= 1000 && timeoutRaw <= 30000
      ? Math.round(timeoutRaw)
      : 10000;

  return {
    baseUrl: env.DROPBAZAR_API_BASE_URL?.trim() || undefined,
    apiKey: env.DROPBAZAR_API_KEY?.trim() || undefined,
    apiSecret: env.DROPBAZAR_API_SECRET?.trim() || undefined,
    webhookSecret: env.DROPBAZAR_WEBHOOK_SECRET?.trim() || undefined,
    timeoutMs,
    // Keep strictly false until official DropbazarBD API eligibility & documentation are confirmed.
    specVerified: env.DROPBAZAR_SPEC_VERIFIED === 'true',
  };
}

export class DropbazarBdAdapter implements SupplierAdapter {
  readonly id = 'dropbazarbd';
  readonly name = 'DropbazarBD';
  private readonly configProvider: () => DropbazarBdConfig;

  constructor(configProvider: () => DropbazarBdConfig = () => readDropbazarBdConfigFromEnv()) {
    this.configProvider = configProvider;
  }

  getMissingEnvVars(): string[] {
    const cfg = this.configProvider();
    const missing: string[] = [];
    if (!cfg.baseUrl) missing.push(REQUIRED_ENV_VARS[0]);
    if (!cfg.apiKey) missing.push(REQUIRED_ENV_VARS[1]);
    if (!cfg.apiSecret) missing.push(REQUIRED_ENV_VARS[2]);
    return missing;
  }

  isConfigured(): boolean {
    return this.getMissingEnvVars().length === 0;
  }

  mapProduct(product: PublicProduct, supplierSku?: string): ShopeMartProductMapping {
    const cleanSku = supplierSku?.trim() || undefined;
    return {
      localProductId: product.id,
      localSku: product.sku,
      supplierSku: cleanSku,
      mapped: Boolean(cleanSku),
    };
  }

  async checkStock(_productId: string, supplierSku?: string): Promise<ShopeMartStockCheckResult> {
    if (!this.isConfigured()) {
      return {
        checked: false,
        available: null,
        status: 'not_configured',
        message: 'DropbazarBD API is not configured. Verify stock manually before confirming orders.',
      };
    }

    return {
      checked: false,
      available: null,
      status: 'requires_spec_confirmation',
      message: `DropbazarBD API eligibility and stock endpoint are not verified yet${
        supplierSku ? ` (SKU: ${supplierSku})` : ''
      }. Verify stock manually.`,
    };
  }

  async submitOrder(order: Order): Promise<ShopeMartOrderSubmissionResult> {
    const idempotencyKey = (order.idempotencyKey || order.orderNumber || order.id).trim();
    if (order.supplierOrderRef) {
      return {
        submitted: false,
        idempotencyKey,
        duplicatePrevented: true,
        syncStatus: order.supplierSyncStatus,
        supplierOrderRef: order.supplierOrderRef,
        requiresManualReview: false,
        message: `Order ${order.orderNumber} already has supplier reference ${order.supplierOrderRef}. Duplicate submission prevented.`,
      };
    }

    if (!this.isConfigured()) {
      return {
        submitted: false,
        idempotencyKey,
        duplicatePrevented: false,
        syncStatus: 'not_configured',
        requiresManualReview: true,
        message: 'DropbazarBD API is not configured. Order safely retained for manual fulfillment.',
      };
    }

    // Even when env vars exist, never call an unverified endpoint or fabricate success.
    return {
      submitted: false,
      idempotencyKey,
      duplicatePrevented: false,
      syncStatus: 'manual_required',
      requiresManualReview: true,
      message:
        'DropbazarBD credentials are present, but API eligibility, endpoints, and auth headers are unverified. Order safely retained for manual fulfillment.',
    };
  }

  async getOrderStatus(order: Order): Promise<ShopeMartOrderStatusResult> {
    if (!this.isConfigured()) {
      return {
        updated: false,
        status: 'not_configured',
        message: `Cannot poll DropbazarBD status for ${order.orderNumber}: API credentials are not configured.`,
      };
    }

    return {
      updated: false,
      status: 'requires_spec_confirmation',
      message: 'DropbazarBD order status endpoint is pending official documentation verification.',
    };
  }

  async cancelOrder(order: Order, reason?: string): Promise<ShopeMartCancelResult> {
    if (!this.isConfigured()) {
      return {
        cancelled: false,
        status: 'not_configured',
        message: `Cannot cancel ${order.orderNumber} on DropbazarBD: API credentials are not configured. Cancel manually if forwarded.`,
      };
    }

    return {
      cancelled: false,
      status: 'requires_spec_confirmation',
      message: `DropbazarBD cancellation endpoint is unverified${
        reason ? ` (reason: ${reason})` : ''
      }. Process cancellation manually.`,
    };
  }

  normalizeError(err: unknown): ShopeMartErrorDetails {
    const rawMsg = err instanceof Error ? err.message : String(err || 'Unknown supplier error');
    const isNetwork = /timeout|ETIMEDOUT|ECONNRESET|ENOTFOUND|fetch failed/i.test(rawMsg);
    return {
      code: isNetwork ? 'SUPPLIER_NETWORK_ERROR' : 'SUPPLIER_INTEGRATION_ERROR',
      message: rawMsg.slice(0, 300),
      retryable: isNetwork,
      fallbackAction: 'manual_required',
    };
  }
}

export const dropbazarBdAdapter = new DropbazarBdAdapter();
