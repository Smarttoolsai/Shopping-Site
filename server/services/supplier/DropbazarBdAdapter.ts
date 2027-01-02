import crypto from 'node:crypto';
import type {
  Order,
  OrderPaymentStatus,
  OrderStatus,
  ProductSupplierMappingRecord,
  PublicProduct,
} from '../../../src/types/commerce';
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
 * SERVER-SIDE ONLY: DropbazarBD Partner API v1 Client & Adapter.
 *
 * Security & Reliability Guarantees:
 * - Never import this module into browser/frontend code (src/).
 * - Uses a single Bearer API token (`DROPBAZAR_API_TOKEN` or `DROPBAZAR_API_KEY`).
 * - Never logs or returns API tokens or webhook signing secrets.
 * - Base URL strictly validated (`https:` only, host allowlisted to dropbazarbd.com).
 * - Enforces `reseller_price >= supplier_cost` before submitting orders.
 * - Uses `external_order_id` + `Idempotency-Key` header on every order submission.
 * - Verifies webhook signatures on raw body using HMAC-SHA256 + `crypto.timingSafeEqual`.
 * - Caches `/districts` and `/districts/{id}/thanas` (12h TTL) to respect read rate limits.
 * - Falls back safely to `manual_required` on 429, network failures, or missing config.
 */

export const DEFAULT_DROPBAZAR_BASE_URL = 'https://www.dropbazarbd.com/api/v1';
const ALLOWED_DROPBAZAR_HOSTS = new Set(['www.dropbazarbd.com', 'dropbazarbd.com']);
const LOCATION_CACHE_TTL_MS = 12 * 60 * 60 * 1000;
const WEBHOOK_MAX_SKEW_SECONDS = 300;

export interface DropbazarBdConfig {
  baseUrl: string;
  apiToken?: string;
  webhookSecret?: string;
  timeoutMs: number;
  autoOrderEnabled: boolean;
  /** Kept for backwards compatibility in tests/config summaries. */
  specVerified: boolean;
}

export interface DropbazarCategory {
  id: number;
  name: string;
  slug?: string;
  image?: string;
  product_count?: number;
}

export interface DropbazarVariant {
  id: number | string;
  unit?: string;
  attribute?: string;
  price?: number;
  stock?: boolean | number;
  size?: string;
  label?: string;
}

export interface DropbazarProduct {
  id: number;
  title: string;
  thumbnail?: string;
  images?: string[];
  description?: string;
  price: number;
  suggested_price?: number;
  stock: boolean | number;
  categories?: Array<{ id: number; name: string }>;
  variants?: DropbazarVariant[];
  updated_at?: string;
}

export interface DropbazarPost {
  group_id?: string | number;
  id?: string | number;
  title?: string;
  caption?: string;
  boost?: boolean | number;
  images?: string[];
  products?: DropbazarProduct[];
  created_at?: string;
}

export interface DropbazarDistrict {
  id: number;
  name: string;
  bn_name?: string;
}

export interface DropbazarThana {
  id: number;
  district_id?: number;
  name: string;
  bn_name?: string;
}

export interface DropbazarWallet {
  balance: number;
  pending_balance: number;
  available_balance: number;
  status: string;
  currency: string;
}

export interface DropbazarOrderCartItem {
  product_id: number;
  quantity: number;
  reseller_price: number;
  supplier_cost?: number;
  variant?: Record<string, string>;
}

export interface DropbazarOrderPayload {
  external_order_id: string;
  shipping_name: string;
  shipping_phone: string;
  shipping_address: string;
  district_id: number;
  thana_id: number;
  shipping_charge: number;
  adv_charge: 0 | 1;
  discount_amount: number;
  reseller_note?: string;
  cart_items: DropbazarOrderCartItem[];
}

export interface DropbazarOrderRecord {
  id: number | string;
  external_order_id?: string;
  status?: string;
  payment_status?: string;
  total?: number;
  shipping_charge?: number;
  discount_amount?: number;
  collected_amount?: number;
  courier_name?: string;
  consignment_id?: string;
  tracking_code?: string;
  shipping_name?: string;
  shipping_phone?: string;
  shipping_address?: string;
  duplicate?: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface DropbazarStatusMapping {
  canonical:
    | 'placed'
    | 'processing'
    | 'shipped'
    | 'delivered'
    | 'returned'
    | 'cancelled'
    | 'refunded'
    | 'unknown';
  orderStatus: OrderStatus | null;
  paymentStatus?: OrderPaymentStatus;
}

export interface DropbazarWebhookVerificationResult {
  valid: boolean;
  reason?: string;
  timestamp?: number;
}

export type DropbazarWebhookEventType =
  | 'order.placed'
  | 'order.status_changed'
  | 'order.payment_status_changed';

export interface ParsedDropbazarWebhookEvent {
  deliveryId: string;
  event: DropbazarWebhookEventType;
  externalOrderId?: string;
  dropbazarOrderId?: string;
  rawStatus?: string;
  rawPaymentStatus?: string;
  courierName?: string;
  consignmentId?: string;
  trackingCode?: string;
  collectedAmount?: number;
  occurredAt: string;
}

export class DropbazarApiError extends Error {
  readonly statusCode: number;
  readonly code: string;
  readonly retryable: boolean;

  constructor(message: string, statusCode: number, code: string, retryable: boolean) {
    super(message);
    this.name = 'DropbazarApiError';
    this.statusCode = statusCode;
    this.code = code;
    this.retryable = retryable;
  }
}

export function validateDropbazarBaseUrl(raw?: string): string {
  const candidate = (raw || DEFAULT_DROPBAZAR_BASE_URL).trim().replace(/\/+$/, '');
  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    throw new Error('Invalid DROPBAZAR_API_BASE_URL format.');
  }
  if (parsed.protocol !== 'https:') {
    throw new Error('DROPBAZAR_API_BASE_URL must use https://.');
  }
  if (!ALLOWED_DROPBAZAR_HOSTS.has(parsed.hostname.toLowerCase())) {
    throw new Error('DROPBAZAR_API_BASE_URL host is not in the DropbazarBD allowlist.');
  }
  return candidate;
}

export function readDropbazarBdConfigFromEnv(
  env: NodeJS.ProcessEnv = process.env
): DropbazarBdConfig {
  const timeoutRaw = Number(env.DROPBAZAR_TIMEOUT_MS);
  const timeoutMs =
    Number.isFinite(timeoutRaw) && timeoutRaw >= 1000 && timeoutRaw <= 30000
      ? Math.round(timeoutRaw)
      : 10000;

  let baseUrl = DEFAULT_DROPBAZAR_BASE_URL;
  if (env.DROPBAZAR_API_BASE_URL?.trim()) {
    try {
      baseUrl = validateDropbazarBaseUrl(env.DROPBAZAR_API_BASE_URL);
    } catch {
      baseUrl = DEFAULT_DROPBAZAR_BASE_URL;
    }
  }

  // Prefer single DROPBAZAR_API_TOKEN; accept DROPBAZAR_API_KEY as an alias.
  const apiToken =
    env.DROPBAZAR_API_TOKEN?.trim() || env.DROPBAZAR_API_KEY?.trim() || undefined;

  return {
    baseUrl,
    apiToken,
    webhookSecret: env.DROPBAZAR_WEBHOOK_SECRET?.trim() || undefined,
    timeoutMs,
    autoOrderEnabled: env.DROPBAZAR_AUTO_ORDER_ENABLED === 'true',
    specVerified: true,
  };
}

/**
 * Exact status mapping per DropbazarBD Partner API v1 documentation.
 */
export function mapDropbazarStatusToBazarMart(rawStatus?: string | null): DropbazarStatusMapping {
  const s = String(rawStatus || '').trim().toLowerCase();
  if (s === 'pending' || s === 'placed') {
    return { canonical: 'placed', orderStatus: 'Pending' };
  }
  if (s === 'accepted' || s === 'collected' || s === 'booked' || s === 'packed' || s === 'processing') {
    return { canonical: 'processing', orderStatus: 'Processing' };
  }
  if (s === 'courier_pending' || s === 'shipped') {
    return { canonical: 'shipped', orderStatus: 'Shipped' };
  }
  if (s === 'delivered' || s === 'courier_delivered' || s === 'partial_delivered') {
    return { canonical: 'delivered', orderStatus: 'Delivered', paymentStatus: 'paid' };
  }
  if (s === 'courier_returned' || s === 'returned') {
    return { canonical: 'returned', orderStatus: 'Returned' };
  }
  if (s === 'cancelled' || s === 'courier_cancelled') {
    return { canonical: 'cancelled', orderStatus: 'Cancelled' };
  }
  if (s === 'refunded') {
    return { canonical: 'refunded', orderStatus: 'Returned', paymentStatus: 'refunded' };
  }
  return { canonical: 'unknown', orderStatus: null };
}

/**
 * Verifies DropbazarBD `X-Webhook-Signature: t=<ts>,v1=<hex>` on the EXACT raw body.
 * Computes HMAC-SHA256(`${t}.${rawBody}`, secret) and compares via `timingSafeEqual`.
 */
export function verifyDropbazarWebhookSignature(params: {
  rawBody: string | Buffer;
  signatureHeader?: string | null;
  secret?: string | null;
  nowSeconds?: number;
  maxSkewSeconds?: number;
}): DropbazarWebhookVerificationResult {
  const secret = String(params.secret || '').trim();
  if (!secret) {
    return { valid: false, reason: 'missing_webhook_secret' };
  }
  const header = String(params.signatureHeader || '').trim();
  if (!header) {
    return { valid: false, reason: 'missing_signature_header' };
  }

  let timestampStr = '';
  let sigHex = '';
  for (const part of header.split(',')) {
    const [k, v] = part.split('=').map((item) => item.trim());
    if (k === 't') timestampStr = v || '';
    if (k === 'v1') sigHex = v || '';
  }

  if (!/^\d{9,13}$/.test(timestampStr) || !/^[0-9a-fA-F]{64}$/.test(sigHex)) {
    return { valid: false, reason: 'malformed_signature_header' };
  }

  const timestamp = Number(timestampStr);
  const nowSeconds = params.nowSeconds ?? Math.floor(Date.now() / 1000);
  const maxSkew = params.maxSkewSeconds ?? WEBHOOK_MAX_SKEW_SECONDS;
  if (Math.abs(nowSeconds - timestamp) > maxSkew) {
    return { valid: false, reason: 'timestamp_out_of_window', timestamp };
  }

  const bodyText = Buffer.isBuffer(params.rawBody)
    ? params.rawBody.toString('utf8')
    : params.rawBody;
  const expectedHex = crypto
    .createHmac('sha256', secret)
    .update(`${timestampStr}.${bodyText}`, 'utf8')
    .digest('hex');

  const expectedBuf = Buffer.from(expectedHex, 'hex');
  const receivedBuf = Buffer.from(sigHex.toLowerCase(), 'hex');
  if (expectedBuf.length !== receivedBuf.length) {
    return { valid: false, reason: 'signature_length_mismatch', timestamp };
  }

  if (!crypto.timingSafeEqual(expectedBuf, receivedBuf)) {
    return { valid: false, reason: 'signature_mismatch', timestamp };
  }

  return { valid: true, timestamp };
}

const VALID_WEBHOOK_EVENTS = new Set<DropbazarWebhookEventType>([
  'order.placed',
  'order.status_changed',
  'order.payment_status_changed',
]);

export function parseDropbazarWebhookEvent(
  payload: unknown,
  webhookIdHeader?: string | null
): ParsedDropbazarWebhookEvent | null {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return null;
  }
  const root = payload as Record<string, unknown>;
  const eventRaw = String(root.event || root.type || '').trim() as DropbazarWebhookEventType;
  if (!VALID_WEBHOOK_EVENTS.has(eventRaw)) {
    return null;
  }

  const data =
    root.data && typeof root.data === 'object' && !Array.isArray(root.data)
      ? (root.data as Record<string, unknown>)
      : root;

  const orderObj =
    data.order && typeof data.order === 'object' && !Array.isArray(data.order)
      ? (data.order as Record<string, unknown>)
      : data;

  const deliveryId = String(
    webhookIdHeader || root.delivery_id || root.id || data.delivery_id || ''
  )
    .trim()
    .slice(0, 128);

  if (!deliveryId || !/^[a-zA-Z0-9._-]{1,128}$/.test(deliveryId) || deliveryId.includes('..')) {
    return null;
  }

  const strOrUndef = (v: unknown, max = 100): string | undefined => {
    if (v === undefined || v === null) return undefined;
    const s = String(v).trim();
    return s ? s.slice(0, max) : undefined;
  };

  const numOrUndef = (v: unknown): number | undefined => {
    if (v === undefined || v === null || v === '') return undefined;
    const n = Number(v);
    return Number.isFinite(n) && n >= 0 ? Math.round(n) : undefined;
  };

  return {
    deliveryId,
    event: eventRaw,
    externalOrderId: strOrUndef(orderObj.external_order_id ?? data.external_order_id, 80),
    dropbazarOrderId: strOrUndef(orderObj.id ?? orderObj.order_id ?? data.order_id, 80),
    rawStatus: strOrUndef(orderObj.status ?? data.status ?? data.new_status, 60),
    rawPaymentStatus: strOrUndef(
      orderObj.payment_status ?? data.payment_status ?? data.new_payment_status,
      60
    ),
    courierName: strOrUndef(orderObj.courier_name ?? data.courier_name, 60),
    consignmentId: strOrUndef(orderObj.consignment_id ?? data.consignment_id, 80),
    trackingCode: strOrUndef(orderObj.tracking_code ?? data.tracking_code, 80),
    collectedAmount: numOrUndef(orderObj.collected_amount ?? data.collected_amount),
    occurredAt:
      strOrUndef(root.timestamp ?? root.created_at ?? data.updated_at, 40) ||
      new Date().toISOString(),
  };
}

/**
 * Safety gate for future automated order forwarding (`DROPBAZAR_AUTO_ORDER_ENABLED=true`).
 * Returns whether an order meets every requirement to auto-forward without human click.
 */
export function canAutoForwardOrder(params: {
  order: Order;
  config: DropbazarBdConfig;
  mappingsByProductId: Map<string, ProductSupplierMappingRecord>;
  districtId?: number;
  thanaId?: number;
}): { allowed: boolean; reasons: string[] } {
  const reasons: string[] = [];
  if (!params.config.autoOrderEnabled) {
    reasons.push('auto_order_disabled');
  }
  if (!params.config.apiToken) {
    reasons.push('api_token_missing');
  }
  if (params.order.supplierOrderRef) {
    reasons.push('already_submitted');
  }
  if (!params.order.pricingVerified) {
    reasons.push('pricing_not_verified');
  }
  if (!params.districtId || !params.thanaId) {
    reasons.push('location_ids_missing');
  }
  if (!params.order.items.length) {
    reasons.push('empty_items');
  }
  for (const item of params.order.items) {
    const mapping = params.mappingsByProductId.get(item.productId);
    if (!mapping || mapping.primarySupplierId !== 'dropbazarbd' || !mapping.externalProductId) {
      reasons.push(`unmapped_product:${item.productId}`);
      continue;
    }
    const costBdt = Math.round((mapping.costOverridePaisa ?? mapping.supplierCostPaisa) / 100);
    if (costBdt > 0 && item.unitPrice < costBdt) {
      reasons.push(`price_below_cost:${item.productId}`);
    }
  }
  return { allowed: reasons.length === 0, reasons };
}

function normalizePhoneForDropbazar(raw: string): string {
  const digits = String(raw || '').replace(/\D+/g, '');
  if (digits.startsWith('880') && digits.length === 13) return `0${digits.slice(3)}`;
  return digits;
}

export function validateDropbazarOrderPayload(payload: DropbazarOrderPayload): string[] {
  const errors: string[] = [];
  if (!payload.external_order_id || !/^[a-zA-Z0-9_-]{3,80}$/.test(payload.external_order_id)) {
    errors.push('external_order_id must be 3–80 alphanumeric, dash, or underscore characters.');
  }
  if (!payload.shipping_name || payload.shipping_name.trim().length < 2) {
    errors.push('Customer shipping name is required.');
  }
  const phone = normalizePhoneForDropbazar(payload.shipping_phone);
  if (!/^01[3-9]\d{8}$/.test(phone)) {
    errors.push('Valid 11-digit Bangladesh mobile number (01XXXXXXXXX) is required.');
  }
  if (!payload.shipping_address || payload.shipping_address.trim().length < 5) {
    errors.push('Complete shipping address is required.');
  }
  if (!Number.isInteger(payload.district_id) || payload.district_id <= 0) {
    errors.push('Valid DropbazarBD district_id is required.');
  }
  if (!Number.isInteger(payload.thana_id) || payload.thana_id <= 0) {
    errors.push('Valid DropbazarBD thana_id is required.');
  }
  if (!Number.isFinite(payload.shipping_charge) || payload.shipping_charge < 0) {
    errors.push('shipping_charge must be a non-negative number.');
  }
  if (!Number.isFinite(payload.discount_amount) || payload.discount_amount < 0) {
    errors.push('discount_amount must be a non-negative number.');
  }
  if (!Array.isArray(payload.cart_items) || payload.cart_items.length === 0) {
    errors.push('At least one cart item is required.');
  } else {
    for (const [idx, item] of payload.cart_items.entries()) {
      if (!Number.isInteger(item.product_id) || item.product_id <= 0) {
        errors.push(`Item #${idx + 1}: valid numeric DropbazarBD product_id is required.`);
      }
      if (!Number.isInteger(item.quantity) || item.quantity <= 0 || item.quantity > 99) {
        errors.push(`Item #${idx + 1}: quantity must be an integer between 1 and 99.`);
      }
      if (!Number.isFinite(item.reseller_price) || item.reseller_price <= 0) {
        errors.push(`Item #${idx + 1}: reseller_price must be greater than 0.`);
      }
      if (
        typeof item.supplier_cost === 'number' &&
        item.supplier_cost > 0 &&
        item.reseller_price < item.supplier_cost
      ) {
        errors.push(
          `Item #${idx + 1}: reseller_price (৳${item.reseller_price}) cannot be below DropbazarBD cost (৳${item.supplier_cost}).`
        );
      }
    }
  }
  return errors;
}

export class DropbazarBdAdapter implements SupplierAdapter {
  readonly id = 'dropbazarbd';
  readonly name = 'DropbazarBD';
  private readonly configProvider: () => DropbazarBdConfig;
  private readonly fetchImpl: typeof fetch;
  private districtsCache: { data: DropbazarDistrict[]; expiresAt: number } | null = null;
  private thanasCache = new Map<number, { data: DropbazarThana[]; expiresAt: number }>();

  constructor(
    configProvider: () => DropbazarBdConfig = () => readDropbazarBdConfigFromEnv(),
    fetchImpl: typeof fetch = fetch
  ) {
    this.configProvider = configProvider;
    this.fetchImpl = fetchImpl;
  }

  getConfigSummary(): {
    configured: boolean;
    webhookSecretConfigured: boolean;
    autoOrderEnabled: boolean;
    baseUrl: string;
    missingEnvVars: string[];
  } {
    const cfg = this.configProvider();
    return {
      configured: Boolean(cfg.apiToken),
      webhookSecretConfigured: Boolean(cfg.webhookSecret),
      autoOrderEnabled: cfg.autoOrderEnabled,
      baseUrl: cfg.baseUrl,
      missingEnvVars: this.getMissingEnvVars(),
    };
  }

  getMissingEnvVars(): string[] {
    const cfg = this.configProvider();
    const missing: string[] = [];
    if (!cfg.apiToken) missing.push('DROPBAZAR_API_TOKEN');
    return missing;
  }

  isConfigured(): boolean {
    return this.getMissingEnvVars().length === 0;
  }

  clearLocationCache(): void {
    this.districtsCache = null;
    this.thanasCache.clear();
  }

  private async requestJson<T>(
    path: string,
    init: {
      method?: 'GET' | 'POST';
      body?: unknown;
      idempotencyKey?: string;
      preserveEnvelope?: boolean;
    } = {}
  ): Promise<T> {
    const cfg = this.configProvider();
    if (!cfg.apiToken) {
      throw new DropbazarApiError(
        'DropbazarBD API token is not configured on the server.',
        503,
        'DROPBAZAR_NOT_CONFIGURED',
        false
      );
    }

    const url = `${cfg.baseUrl.replace(/\/+$/, '')}${path.startsWith('/') ? path : `/${path}`}`;
    const headers: Record<string, string> = {
      Authorization: `Bearer ${cfg.apiToken}`,
      Accept: 'application/json',
    };
    if (init.method === 'POST') {
      headers['Content-Type'] = 'application/json';
    }
    if (init.idempotencyKey) {
      headers['Idempotency-Key'] = init.idempotencyKey.slice(0, 128);
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), cfg.timeoutMs);

    try {
      const response = await this.fetchImpl(url, {
        method: init.method || 'GET',
        headers,
        body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
        signal: controller.signal,
      });

      const text = await response.text();
      let parsed: Record<string, unknown> | null = null;
      if (text) {
        try {
          parsed = JSON.parse(text) as Record<string, unknown>;
        } catch {
          parsed = null;
        }
      }

      if (!response.ok) {
        const msg =
          (parsed?.message && typeof parsed.message === 'string' && parsed.message) ||
          (parsed?.error && typeof parsed.error === 'string' && parsed.error) ||
          `DropbazarBD API returned HTTP ${response.status}.`;
        const retryable = response.status === 429 || response.status >= 500;
        const code =
          response.status === 429
            ? 'DROPBAZAR_RATE_LIMITED'
            : response.status === 401
            ? 'DROPBAZAR_UNAUTHORIZED'
            : response.status === 403
            ? 'DROPBAZAR_FORBIDDEN'
            : response.status === 404
            ? 'DROPBAZAR_NOT_FOUND'
            : response.status === 422
            ? 'DROPBAZAR_VALIDATION_ERROR'
            : 'DROPBAZAR_API_ERROR';
        throw new DropbazarApiError(msg.slice(0, 300), response.status, code, retryable);
      }

      if (!init.preserveEnvelope && parsed && 'data' in parsed && parsed.data !== undefined) {
        return parsed.data as T;
      }
      return (parsed as unknown as T) ?? ({} as T);
    } catch (err) {
      if (err instanceof DropbazarApiError) throw err;
      const isAbort = err instanceof Error && err.name === 'AbortError';
      throw new DropbazarApiError(
        isAbort
          ? 'DropbazarBD request timed out.'
          : err instanceof Error
          ? err.message.slice(0, 200)
          : 'Network error contacting DropbazarBD.',
        502,
        isAbort ? 'DROPBAZAR_TIMEOUT' : 'DROPBAZAR_NETWORK_ERROR',
        true
      );
    } finally {
      clearTimeout(timer);
    }
  }

  async getCategories(): Promise<DropbazarCategory[]> {
    const data = await this.requestJson<DropbazarCategory[] | { categories?: DropbazarCategory[] }>(
      '/categories'
    );
    if (Array.isArray(data)) return data;
    return Array.isArray(data?.categories) ? data.categories : [];
  }

  async getProducts(params: {
    category_id?: number;
    search?: string;
    updated_since?: string;
    page?: number;
    per_page?: number;
  } = {}): Promise<{ items: DropbazarProduct[]; meta?: Record<string, unknown> }> {
    const qs = new URLSearchParams();
    if (params.category_id && Number.isInteger(params.category_id)) {
      qs.set('category_id', String(params.category_id));
    }
    if (params.search?.trim()) qs.set('search', params.search.trim().slice(0, 120));
    if (params.updated_since?.trim()) qs.set('updated_since', params.updated_since.trim().slice(0, 40));
    if (params.page && params.page > 0) qs.set('page', String(Math.floor(params.page)));
    const perPage = Math.max(1, Math.min(100, Math.floor(params.per_page || 24)));
    qs.set('per_page', String(perPage));

    const data = await this.requestJson<
      DropbazarProduct[] | {
        data?: DropbazarProduct[] | { data?: DropbazarProduct[]; products?: DropbazarProduct[]; current_page?: number; last_page?: number; total?: number; per_page?: number; next_page_url?: string | null };
        products?: DropbazarProduct[];
        meta?: Record<string, unknown>;
        links?: Record<string, unknown>;
        current_page?: number;
        last_page?: number;
        total?: number;
        per_page?: number;
        next_page_url?: string | null;
      }
    >(`/products?${qs.toString()}`, { preserveEnvelope: true });

    if (Array.isArray(data)) {
      return {
        items: data,
        meta: {
          current_page: params.page || 1,
          per_page: perPage,
          has_more: data.length >= perPage,
        },
      };
    }

    const nestedData =
      data?.data && !Array.isArray(data.data) && typeof data.data === 'object'
        ? data.data
        : undefined;
    const items = Array.isArray(data?.products)
      ? data.products
      : Array.isArray(data?.data)
      ? data.data
      : Array.isArray(nestedData?.data)
      ? nestedData.data
      : Array.isArray(nestedData?.products)
      ? nestedData.products
      : [];

    const rawMeta = (data?.meta && typeof data.meta === 'object' ? data.meta : {}) as Record<string, unknown>;
    const rawLinks = (data?.links && typeof data.links === 'object' ? data.links : {}) as Record<string, unknown>;
    const currentPage = Number(
      rawMeta.current_page ?? data?.current_page ?? nestedData?.current_page ?? params.page ?? 1
    );
    const lastPageRaw = rawMeta.last_page ?? data?.last_page ?? nestedData?.last_page;
    const totalRaw = rawMeta.total ?? data?.total ?? nestedData?.total;
    const perPageOut = Number(
      rawMeta.per_page ?? data?.per_page ?? nestedData?.per_page ?? perPage
    );
    const lastPage =
      lastPageRaw !== undefined && Number.isFinite(Number(lastPageRaw)) && Number(lastPageRaw) > 0
        ? Number(lastPageRaw)
        : undefined;
    const total =
      totalRaw !== undefined && Number.isFinite(Number(totalRaw)) && Number(totalRaw) >= 0
        ? Number(totalRaw)
        : undefined;
    const nextLink = rawLinks.next ?? data?.next_page_url ?? nestedData?.next_page_url;
    const hasMore =
      typeof lastPage === 'number'
        ? currentPage < lastPage
        : nextLink !== undefined
        ? Boolean(nextLink)
        : items.length >= perPage;

    return {
      items,
      meta: {
        ...rawMeta,
        current_page: Number.isFinite(currentPage) && currentPage > 0 ? currentPage : 1,
        per_page: Number.isFinite(perPageOut) && perPageOut > 0 ? perPageOut : perPage,
        ...(lastPage !== undefined ? { last_page: lastPage } : {}),
        ...(total !== undefined ? { total } : {}),
        has_more: hasMore,
      },
    };
  }

  async getProductById(productId: number | string): Promise<DropbazarProduct> {
    const cleanId = encodeURIComponent(String(productId).trim());
    return this.requestJson<DropbazarProduct>(`/products/${cleanId}`);
  }

  async getPosts(params: { boost?: boolean; page?: number; per_page?: number } = {}): Promise<DropbazarPost[]> {
    const qs = new URLSearchParams();
    if (params.boost) qs.set('boost', '1');
    if (params.page && params.page > 0) qs.set('page', String(Math.floor(params.page)));
    const perPage = Math.max(1, Math.min(50, Math.floor(params.per_page || 20)));
    qs.set('per_page', String(perPage));

    const data = await this.requestJson<DropbazarPost[] | { posts?: DropbazarPost[]; data?: DropbazarPost[] }>(
      `/posts?${qs.toString()}`
    );
    if (Array.isArray(data)) return data;
    if (Array.isArray(data?.posts)) return data.posts;
    if (Array.isArray(data?.data)) return data.data;
    return [];
  }

  async getDistricts(bypassCache = false): Promise<DropbazarDistrict[]> {
    if (!bypassCache && this.districtsCache && this.districtsCache.expiresAt > Date.now()) {
      return this.districtsCache.data;
    }
    const data = await this.requestJson<DropbazarDistrict[] | { districts?: DropbazarDistrict[] }>(
      '/districts'
    );
    const list = Array.isArray(data)
      ? data
      : Array.isArray(data?.districts)
      ? data.districts
      : [];
    this.districtsCache = { data: list, expiresAt: Date.now() + LOCATION_CACHE_TTL_MS };
    return list;
  }

  async getThanas(districtId: number, bypassCache = false): Promise<DropbazarThana[]> {
    const cached = this.thanasCache.get(districtId);
    if (!bypassCache && cached && cached.expiresAt > Date.now()) {
      return cached.data;
    }
    const data = await this.requestJson<DropbazarThana[] | { thanas?: DropbazarThana[] }>(
      `/districts/${encodeURIComponent(String(districtId))}/thanas`
    );
    const list = Array.isArray(data)
      ? data
      : Array.isArray(data?.thanas)
      ? data.thanas
      : [];
    this.thanasCache.set(districtId, { data: list, expiresAt: Date.now() + LOCATION_CACHE_TTL_MS });
    return list;
  }

  async getWalletBalance(): Promise<DropbazarWallet> {
    const data = await this.requestJson<Partial<DropbazarWallet>>('/wallet');
    return {
      balance: Number(data.balance ?? 0),
      pending_balance: Number(data.pending_balance ?? 0),
      available_balance: Number(data.available_balance ?? 0),
      status: String(data.status || 'active'),
      currency: String(data.currency || 'BDT'),
    };
  }

  async previewOrder(payload: DropbazarOrderPayload): Promise<Record<string, unknown>> {
    const errors = validateDropbazarOrderPayload(payload);
    if (errors.length > 0) {
      throw new DropbazarApiError(errors[0], 422, 'DROPBAZAR_VALIDATION_ERROR', false);
    }
    const body = {
      ...payload,
      shipping_phone: normalizePhoneForDropbazar(payload.shipping_phone),
      cart_items: payload.cart_items.map(({ supplier_cost: _cost, ...item }) => ({
        product_id: item.product_id,
        quantity: item.quantity,
        reseller_price: Math.round(item.reseller_price),
        ...(item.variant && Object.keys(item.variant).length > 0 ? { variant: item.variant } : {}),
      })),
    };
    return this.requestJson<Record<string, unknown>>('/orders/preview', {
      method: 'POST',
      body,
    });
  }

  async submitDropbazarOrder(
    payload: DropbazarOrderPayload,
    idempotencyKey?: string
  ): Promise<DropbazarOrderRecord> {
    const errors = validateDropbazarOrderPayload(payload);
    if (errors.length > 0) {
      throw new DropbazarApiError(errors[0], 422, 'DROPBAZAR_VALIDATION_ERROR', false);
    }
    const body = {
      ...payload,
      shipping_phone: normalizePhoneForDropbazar(payload.shipping_phone),
      shipping_charge: Math.round(payload.shipping_charge),
      discount_amount: Math.round(payload.discount_amount),
      cart_items: payload.cart_items.map(({ supplier_cost: _cost, ...item }) => ({
        product_id: item.product_id,
        quantity: item.quantity,
        reseller_price: Math.round(item.reseller_price),
        ...(item.variant && Object.keys(item.variant).length > 0 ? { variant: item.variant } : {}),
      })),
    };
    return this.requestJson<DropbazarOrderRecord>('/orders', {
      method: 'POST',
      body,
      idempotencyKey: idempotencyKey || payload.external_order_id,
    });
  }

  async listOrders(params: {
    status?: string;
    search?: string;
    date_from?: string;
    date_to?: string;
    page?: number;
  } = {}): Promise<DropbazarOrderRecord[]> {
    const qs = new URLSearchParams();
    if (params.status?.trim()) qs.set('status', params.status.trim().slice(0, 40));
    if (params.search?.trim()) qs.set('search', params.search.trim().slice(0, 80));
    if (params.date_from?.trim()) qs.set('date_from', params.date_from.trim().slice(0, 20));
    if (params.date_to?.trim()) qs.set('date_to', params.date_to.trim().slice(0, 20));
    if (params.page && params.page > 0) qs.set('page', String(Math.floor(params.page)));
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    const data = await this.requestJson<DropbazarOrderRecord[] | { orders?: DropbazarOrderRecord[]; data?: DropbazarOrderRecord[] }>(
      `/orders${suffix}`
    );
    if (Array.isArray(data)) return data;
    if (Array.isArray(data?.orders)) return data.orders;
    if (Array.isArray(data?.data)) return data.data;
    return [];
  }

  async getOrderById(orderId: string | number): Promise<DropbazarOrderRecord> {
    return this.requestJson<DropbazarOrderRecord>(`/orders/${encodeURIComponent(String(orderId).trim())}`);
  }

  async cancelOrderById(orderId: string | number, reason?: string): Promise<Record<string, unknown>> {
    return this.requestJson<Record<string, unknown>>(
      `/orders/${encodeURIComponent(String(orderId).trim())}/cancel`,
      {
        method: 'POST',
        body: reason ? { reason: reason.trim().slice(0, 240) } : {},
      }
    );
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

  async checkStock(productId: string, supplierSku?: string): Promise<ShopeMartStockCheckResult> {
    if (!this.isConfigured()) {
      return {
        checked: false,
        available: null,
        status: 'not_configured',
        message: 'DropbazarBD API token is not configured. Verify stock manually before confirming orders.',
      };
    }

    const targetId = (supplierSku || productId || '').trim();
    if (!targetId) {
      return {
        checked: false,
        available: null,
        status: 'failed',
        message: 'Missing DropbazarBD product ID for stock check.',
      };
    }

    try {
      const prod = await this.getProductById(targetId);
      const inStock = Boolean(prod.stock);
      return {
        checked: true,
        available: inStock,
        ...(typeof prod.stock === 'number' ? { quantity: prod.stock } : {}),
        status: 'ok',
        message: inStock
          ? `DropbazarBD product "${prod.title}" is in stock (cost: ৳${prod.price}).`
          : `DropbazarBD product "${prod.title}" is currently out of stock.`,
      };
    } catch (err) {
      const normalized = this.normalizeError(err);
      return {
        checked: false,
        available: null,
        status: 'failed',
        message: normalized.message,
      };
    }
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
        message: 'DropbazarBD API token is not configured. Order safely retained for manual fulfillment.',
      };
    }

    // Generic SupplierAdapter.submitOrder does not carry district_id/thana_id mappings.
    // Use `submitDropbazarOrder` from the admin review flow (or future auto-forward worker)
    // so every submission is validated with district/thana IDs and reseller_price >= cost.
    return {
      submitted: false,
      idempotencyKey,
      duplicatePrevented: false,
      syncStatus: 'manual_required',
      requiresManualReview: true,
      message:
        'DropbazarBD API is ready. Use the 1-Click Send to DropbazarBD review modal to select District/Thana and confirm wholesale cost before sending.',
    };
  }

  async getOrderStatus(order: Order): Promise<ShopeMartOrderStatusResult> {
    if (!this.isConfigured()) {
      return {
        updated: false,
        status: 'not_configured',
        message: `Cannot poll DropbazarBD status for ${order.orderNumber}: API token is not configured.`,
      };
    }
    if (!order.supplierOrderRef) {
      return {
        updated: false,
        status: 'failed',
        message: `Order ${order.orderNumber} has no DropbazarBD order reference yet.`,
      };
    }
    try {
      const record = await this.getOrderById(order.supplierOrderRef);
      return {
        updated: true,
        status: 'ok',
        supplierStatus: record.status,
        message: `DropbazarBD status: ${record.status || 'unknown'}`,
      };
    } catch (err) {
      return {
        updated: false,
        status: 'failed',
        message: this.normalizeError(err).message,
      };
    }
  }

  async cancelOrder(order: Order, reason?: string): Promise<ShopeMartCancelResult> {
    if (!this.isConfigured()) {
      return {
        cancelled: false,
        status: 'not_configured',
        message: `Cannot cancel ${order.orderNumber} on DropbazarBD: API token is not configured.`,
      };
    }
    if (!order.supplierOrderRef) {
      return {
        cancelled: false,
        status: 'failed',
        message: `Order ${order.orderNumber} has no DropbazarBD order reference yet.`,
      };
    }
    try {
      await this.cancelOrderById(order.supplierOrderRef, reason);
      return {
        cancelled: true,
        status: 'ok',
        message: `Order ${order.orderNumber} cancelled on DropbazarBD.`,
      };
    } catch (err) {
      return {
        cancelled: false,
        status: 'failed',
        message: this.normalizeError(err).message,
      };
    }
  }

  normalizeError(err: unknown): ShopeMartErrorDetails {
    if (err instanceof DropbazarApiError) {
      return {
        code: err.code,
        message: err.message,
        retryable: err.retryable,
        fallbackAction: 'manual_required',
      };
    }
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
