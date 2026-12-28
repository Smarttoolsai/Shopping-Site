import type { Order, PublicProduct } from '../../../src/types/commerce';

/**
 * SERVER-SIDE ONLY: ShopeMart Bangladesh Supplier Integration Adapter
 *
 * Safety contract:
 * - Never import this module into browser/frontend code (src/).
 * - Never invent undocumented endpoints, auth headers, or fake success responses.
 * - Always preserve customer orders in safe `manual_required` review state when
 *   credentials are absent, spec confirmation is pending, or an API call fails.
 */

export interface ShopeMartConfig {
  baseUrl?: string;
  apiKey?: string;
  apiSecret?: string;
  webhookSecret?: string;
  resellerId?: string;
  timeoutMs: number;
  specVerified: boolean;
}

export interface ShopeMartProductMapping {
  localProductId: string;
  localSku: string;
  supplierProductId?: string;
  supplierSku?: string;
  mapped: boolean;
  lastSyncedAt?: string;
}

export interface ShopeMartStockCheckResult {
  checked: boolean;
  available: boolean | null;
  quantity?: number;
  status: 'ok' | 'not_configured' | 'requires_spec_confirmation' | 'failed';
  message: string;
}

export interface ShopeMartOrderSubmissionResult {
  submitted: boolean;
  idempotencyKey: string;
  duplicatePrevented: boolean;
  syncStatus: Order['supplierSyncStatus'];
  supplierOrderRef?: string;
  message: string;
  requiresManualReview: boolean;
}

export interface ShopeMartOrderStatusResult {
  updated: boolean;
  status: 'ok' | 'not_configured' | 'requires_spec_confirmation' | 'failed';
  supplierStatus?: string;
  message: string;
}

export interface ShopeMartCancelResult {
  cancelled: boolean;
  status: 'ok' | 'not_configured' | 'requires_spec_confirmation' | 'failed';
  message: string;
}

export interface ShopeMartErrorDetails {
  code: string;
  message: string;
  retryable: boolean;
  fallbackAction: 'manual_required';
}

export interface SupplierAdapter {
  readonly id: string;
  readonly name: string;
  isConfigured(): boolean;
  getMissingEnvVars(): string[];
  mapProduct(product: PublicProduct, supplierSku?: string): ShopeMartProductMapping;
  checkStock(productId: string, supplierSku?: string): Promise<ShopeMartStockCheckResult>;
  submitOrder(order: Order): Promise<ShopeMartOrderSubmissionResult>;
  getOrderStatus(order: Order): Promise<ShopeMartOrderStatusResult>;
  cancelOrder(order: Order, reason?: string): Promise<ShopeMartCancelResult>;
  normalizeError(err: unknown): ShopeMartErrorDetails;
}

const REQUIRED_ENV_VARS = [
  'SHOPEMART_API_BASE_URL',
  'SHOPEMART_API_KEY',
  'SHOPEMART_API_SECRET',
] as const;

export function readShopeMartConfigFromEnv(env: NodeJS.ProcessEnv = process.env): ShopeMartConfig {
  const timeoutRaw = Number(env.SHOPEMART_TIMEOUT_MS);
  const timeoutMs =
    Number.isFinite(timeoutRaw) && timeoutRaw >= 1000 && timeoutRaw <= 30000
      ? Math.round(timeoutRaw)
      : 10000;

  return {
    baseUrl: env.SHOPEMART_API_BASE_URL?.trim() || undefined,
    apiKey: env.SHOPEMART_API_KEY?.trim() || undefined,
    apiSecret: env.SHOPEMART_API_SECRET?.trim() || undefined,
    webhookSecret: env.SHOPEMART_WEBHOOK_SECRET?.trim() || undefined,
    resellerId: env.SHOPEMART_RESELLER_ID?.trim() || undefined,
    timeoutMs,
    // Keep strictly false until official ShopeMart API docs & endpoint mapping are verified.
    specVerified: env.SHOPEMART_SPEC_VERIFIED === 'true',
  };
}

export class ShopeMartAdapter implements SupplierAdapter {
  readonly id = 'shopemart';
  readonly name = 'ShopeMart Bangladesh';
  private readonly submittedIdempotencyKeys = new Map<string, string>();
  private readonly configProvider: () => ShopeMartConfig;

  constructor(configProvider: () => ShopeMartConfig = () => readShopeMartConfigFromEnv()) {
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
        message: 'ShopeMart API credentials are missing. Verify stock manually before confirming orders.',
      };
    }

    return {
      checked: false,
      available: null,
      status: 'requires_spec_confirmation',
      message: `Official ShopeMart stock endpoint is not confirmed yet${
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

    const existingAttempt = this.submittedIdempotencyKeys.get(idempotencyKey);
    if (existingAttempt) {
      return {
        submitted: false,
        idempotencyKey,
        duplicatePrevented: true,
        syncStatus: 'manual_required',
        requiresManualReview: true,
        message: `Duplicate submission blocked for idempotency key ${idempotencyKey}.`,
      };
    }

    if (!this.isConfigured()) {
      return {
        submitted: false,
        idempotencyKey,
        duplicatePrevented: false,
        syncStatus: 'not_configured',
        requiresManualReview: true,
        message: 'ShopeMart API is not configured. Order safely retained for manual fulfillment.',
      };
    }

    // Even when env vars are set, never call an unverified endpoint or fabricate success.
    return {
      submitted: false,
      idempotencyKey,
      duplicatePrevented: false,
      syncStatus: 'manual_required',
      requiresManualReview: true,
      message:
        'ShopeMart credentials are present, but official endpoint schema and authentication headers are unverified. Order safely retained for manual fulfillment.',
    };
  }

  async getOrderStatus(order: Order): Promise<ShopeMartOrderStatusResult> {
    if (!this.isConfigured()) {
      return {
        updated: false,
        status: 'not_configured',
        message: `Cannot poll ShopeMart status for ${order.orderNumber}: API credentials are not configured.`,
      };
    }

    return {
      updated: false,
      status: 'requires_spec_confirmation',
      message: 'Official ShopeMart status endpoint mapping is pending documentation verification.',
    };
  }

  async cancelOrder(order: Order, reason?: string): Promise<ShopeMartCancelResult> {
    if (!this.isConfigured()) {
      return {
        cancelled: false,
        status: 'not_configured',
        message: `Cannot cancel ${order.orderNumber} on ShopeMart: API credentials are not configured. Cancel manually if forwarded.`,
      };
    }

    return {
      cancelled: false,
      status: 'requires_spec_confirmation',
      message: `Official ShopeMart cancellation endpoint is unverified${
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

export const shopeMartAdapter = new ShopeMartAdapter();
