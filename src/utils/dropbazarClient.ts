import { auth } from '../firebase';

/**
 * Browser-side client for BazarMart BD's secure server proxy (`/api/admin/dropbazar`).
 * Uses the signed-in Firebase admin ID token ONLY.
 * Never stores, accepts, or transmits any DropbazarBD API key or webhook secret.
 */

export interface DropbazarStatusResponse {
  configured: boolean;
  webhookSecretConfigured: boolean;
  autoOrderEnabled: boolean;
  baseUrl: string;
  missingEnvVars: string[];
  webhookUrlPath: string;
  checkedAt: string;
}

export interface DropbazarWalletDto {
  balance: number;
  pending_balance: number;
  available_balance: number;
  status: string;
  currency: string;
}

export interface DropbazarCategoryDto {
  id: number;
  name: string;
  slug?: string;
  image?: string;
  product_count?: number;
}

export interface DropbazarVariantDto {
  id: number | string;
  unit?: string;
  attribute?: string;
  price?: number;
  stock?: boolean | number;
  size?: string;
  label?: string;
}

export interface DropbazarProductDto {
  id: number;
  title: string;
  thumbnail?: string;
  images?: string[];
  description?: string;
  price: number;
  suggested_price?: number;
  stock: boolean | number;
  categories?: Array<{ id: number; name: string }>;
  variants?: DropbazarVariantDto[];
  updated_at?: string;
}

export interface DropbazarPostDto {
  group_id?: string | number;
  id?: string | number;
  title?: string;
  caption?: string;
  boost?: boolean | number;
  images?: string[];
  products?: DropbazarProductDto[];
  created_at?: string;
}

export interface DropbazarDistrictDto {
  id: number;
  name: string;
  bn_name?: string;
}

export interface DropbazarThanaDto {
  id: number;
  district_id?: number;
  name: string;
  bn_name?: string;
}

export interface DropbazarOrderDto {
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

export interface DropbazarOrderPayloadDto {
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
  cart_items: Array<{
    product_id: number;
    quantity: number;
    reseller_price: number;
    supplier_cost?: number;
    variant?: Record<string, string>;
  }>;
}

async function getAdminAuthHeader(): Promise<string> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Please sign in as an enabled admin first.');
  }
  const token = await user.getIdToken();
  return `Bearer ${token}`;
}

async function callProxy<T>(
  action: string,
  options: {
    method?: 'GET' | 'POST';
    query?: Record<string, string | number | boolean | undefined>;
    body?: Record<string, unknown>;
  } = {}
): Promise<T> {
  const authHeader = await getAdminAuthHeader();
  const qs = new URLSearchParams({ action });
  if (options.query) {
    for (const [k, v] of Object.entries(options.query)) {
      if (v !== undefined && v !== '') {
        qs.set(k, String(v));
      }
    }
  }

  const method = options.method || 'GET';
  const res = await fetch(`/api/admin/dropbazar?${qs.toString()}`, {
    method,
    headers: {
      Authorization: authHeader,
      Accept: 'application/json',
      ...(method === 'POST' ? { 'Content-Type': 'application/json' } : {}),
    },
    body: method === 'POST' ? JSON.stringify({ action, ...(options.body || {}) }) : undefined,
  });

  const rawText = await res.text().catch(() => '');
  let data: Record<string, unknown> = {};
  if (rawText) {
    try {
      const parsed = JSON.parse(rawText);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        data = parsed as Record<string, unknown>;
      }
    } catch {
      data = {};
    }
  }
  if (!res.ok) {
    const errObj = data.error as { message?: string } | string | undefined;
    const msg =
      (typeof errObj === 'object' && errObj?.message) ||
      (typeof errObj === 'string' && errObj) ||
      (rawText && rawText.length < 180 ? `${rawText.trim()} (HTTP ${res.status})` : `Request failed (HTTP ${res.status}).`);
    throw new Error(msg);
  }
  return data as T;
}

export const dropbazarClient = {
  getStatus: () => callProxy<DropbazarStatusResponse>('status'),
  getWallet: () => callProxy<{ wallet: DropbazarWalletDto }>('wallet'),
  getCategories: () => callProxy<{ categories: DropbazarCategoryDto[] }>('categories'),
  getProducts: (params: { category_id?: number; search?: string; page?: number; per_page?: number }) =>
    callProxy<{ products: DropbazarProductDto[]; meta?: Record<string, unknown> }>('products', {
      query: params,
    }),
  getProductById: (id: number | string) =>
    callProxy<{ product: DropbazarProductDto }>('product', {
      query: { id: String(id).replace(/[^\d]/g, '') },
    }),
  getPosts: (params: { boost?: boolean; page?: number; per_page?: number }) =>
    callProxy<{ posts: DropbazarPostDto[] }>('posts', {
      query: { boost: params.boost ? '1' : undefined, page: params.page, per_page: params.per_page },
    }),
  getDistricts: (fresh = false) =>
    callProxy<{ districts: DropbazarDistrictDto[] }>('districts', {
      query: { fresh: fresh ? '1' : undefined },
    }),
  getThanas: (districtId: number, fresh = false) =>
    callProxy<{ thanas: DropbazarThanaDto[] }>('thanas', {
      query: { district_id: districtId, fresh: fresh ? '1' : undefined },
    }),
  listOrders: (params: { status?: string; search?: string; page?: number } = {}) =>
    callProxy<{ orders: DropbazarOrderDto[] }>('orders', { query: params }),
  getOrderStatus: (id: string) =>
    callProxy<{
      order: DropbazarOrderDto;
      mapped: { canonical: string; orderStatus: string | null; paymentStatus?: string };
    }>('order-status', { query: { id } }),
  previewOrder: (payload: DropbazarOrderPayloadDto) =>
    callProxy<{ preview: Record<string, unknown> }>('order-preview', {
      method: 'POST',
      body: { payload },
    }),
  submitOrder: (payload: DropbazarOrderPayloadDto, idempotencyKey?: string) =>
    callProxy<{
      order: DropbazarOrderDto;
      mapped: { canonical: string; orderStatus: string | null; paymentStatus?: string };
      duplicate: boolean;
    }>('order-submit', {
      method: 'POST',
      body: { payload, idempotencyKey },
    }),
  cancelOrder: (id: string, reason?: string) =>
    callProxy<{ result: Record<string, unknown> }>('order-cancel', {
      method: 'POST',
      body: { id, reason },
    }),
};
