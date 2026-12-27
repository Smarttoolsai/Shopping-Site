import type { Order } from '../types/commerce';
import { paisaToBdtWhole } from './money';

/**
 * Client-side feature-flag gate for trusted server-side COD checkout (/api/v2/orders).
 * Remains `false` by default until Firebase Admin IAM, named-DB rules, and Netlify
 * server environment variables are configured and approved.
 */
export function isSecureCheckoutClientEnabled(): boolean {
  return String(import.meta.env.VITE_FF_SECURE_CHECKOUT_ENABLED || '').toLowerCase() === 'true';
}

/**
 * Controls whether the legacy direct Firestore order-request intake stays available
 * while secure server-side checkout is disabled. Defaults to `true` unless explicitly
 * set to `'false'`. Never acts as a fallback when secure checkout is enabled and fails.
 */
export function isLegacyCheckoutClientEnabled(): boolean {
  const raw = String(import.meta.env.VITE_FF_LEGACY_CHECKOUT_ENABLED ?? '').trim().toLowerCase();
  if (raw === 'false' || raw === '0') return false;
  return true;
}

export interface SecureCodOrderPayload {
  items: Array<{
    productId: string;
    variantId?: string;
    quantity: number;
  }>;
  deliveryZone: 'inside-dhaka' | 'outside-dhaka';
  couponCode?: string;
  customerName: string;
  mobile: string;
  email?: string;
  address: {
    division: string;
    district: string;
    upazila: string;
    fullAddress: string;
    instructions?: string;
  };
  idempotencyKey: string;
}

interface SecureOrderApiResponse {
  order: {
    id: string;
    orderNumber: string;
    ownerId: string;
    customerName: string;
    mobile: string;
    email?: string;
    address: SecureCodOrderPayload['address'];
    deliveryZone: 'inside-dhaka' | 'outside-dhaka';
    pricingSnapshot: {
      items: Array<{
        productId: string;
        sku: string;
        name: string;
        variantLabel?: string;
        quantity: number;
        unitPricePaisa: number;
        lineTotalPaisa: number;
      }>;
      subtotalPaisa: number;
      discountPaisa: number;
      deliveryChargePaisa: number;
      totalPaisa: number;
      couponCode?: string;
    };
    paymentMethod: 'COD';
    paymentStatus: Order['paymentStatus'];
    status: Order['status'];
    supplierSyncStatus: Order['supplierSyncStatus'];
    idempotencyKey: string;
    createdAt: string;
    updatedAt: string;
  };
  duplicatePrevented: boolean;
}

/**
 * Submits a minimal COD order payload (NO client prices, totals, discounts, or costs)
 * to the trusted Netlify Function endpoint using the authenticated user's Firebase ID token.
 *
 * IMPORTANT: Never falls back to legacy client-side Firestore order writes on error.
 */
export async function submitSecureCodOrderRequest(
  idToken: string,
  payload: SecureCodOrderPayload,
  imageByProductId: Map<string, string>
): Promise<{ order: Order; duplicatePrevented: boolean }> {
  const response = await fetch('/api/v2/orders', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify(payload),
  });

  const data = (await response.json().catch(() => null)) as
    | (SecureOrderApiResponse & { error?: { code?: string; message?: string } })
    | null;

  if (!response.ok || !data?.order) {
    const safeMessage =
      data?.error?.message ||
      'Secure checkout is temporarily unavailable. Your cart has been preserved — please try again shortly.';
    const error = new Error(safeMessage) as Error & { code?: string; status?: number };
    error.code = data?.error?.code || 'SECURE_CHECKOUT_ERROR';
    error.status = response.status;
    throw error;
  }

  const srv = data.order;
  const ps = srv.pricingSnapshot;
  const order: Order = {
    id: srv.id,
    orderNumber: srv.orderNumber,
    ownerId: srv.ownerId,
    customerName: srv.customerName,
    mobile: srv.mobile,
    ...(srv.email ? { email: srv.email } : {}),
    address: srv.address,
    items: ps.items.map((it) => ({
      productId: it.productId,
      sku: it.sku,
      name: it.name,
      ...(it.variantLabel ? { variantLabel: it.variantLabel } : {}),
      quantity: it.quantity,
      unitPrice: paisaToBdtWhole(it.unitPricePaisa),
      lineTotal: paisaToBdtWhole(it.lineTotalPaisa),
      imageUrl: imageByProductId.get(it.productId) || '',
    })),
    subtotal: paisaToBdtWhole(ps.subtotalPaisa),
    ...(ps.couponCode ? { couponCode: ps.couponCode } : {}),
    discountAmount: paisaToBdtWhole(ps.discountPaisa),
    deliveryCharge: paisaToBdtWhole(ps.deliveryChargePaisa),
    deliveryZone: srv.deliveryZone,
    total: paisaToBdtWhole(ps.totalPaisa),
    verifiedSubtotal: paisaToBdtWhole(ps.subtotalPaisa),
    verifiedDiscountAmount: paisaToBdtWhole(ps.discountPaisa),
    verifiedDeliveryCharge: paisaToBdtWhole(ps.deliveryChargePaisa),
    verifiedTotal: paisaToBdtWhole(ps.totalPaisa),
    pricingVerified: true,
    paymentMethod: 'COD',
    paymentStatus: srv.paymentStatus,
    status: srv.status,
    statusHistory: [
      {
        status: srv.status,
        timestamp: srv.createdAt,
        note: 'Order placed with Cash on Delivery (৳0 paid now; payable on delivery).',
        source: 'system',
      },
    ],
    supplierSyncStatus: srv.supplierSyncStatus,
    idempotencyKey: srv.idempotencyKey,
    createdAt: srv.createdAt,
    updatedAt: srv.updatedAt,
  };

  return { order, duplicatePrevented: Boolean(data.duplicatePrevented) };
}
