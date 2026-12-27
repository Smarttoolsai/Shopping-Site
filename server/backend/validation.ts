import { isValidBangladeshMobile, isValidEmail, normalizeBangladeshMobile } from '../../src/utils/commerce';
import { isSafeDocumentId } from '../../src/utils/validation';
import { ValidationError } from './errors';

/**
 * SERVER-SIDE ONLY: Strict runtime schema validation for trusted backend routes.
 * Rejects client-supplied financial fields (totals, discounts, costs, profit, paymentStatus).
 */
const FORBIDDEN_CLIENT_ORDER_FIELDS = [
  'total',
  'subtotal',
  'discount',
  'discountAmount',
  'deliveryCharge',
  'supplierCost',
  'profit',
  'netProfit',
  'grossProfit',
  'paymentStatus',
  'pricingVerified',
  'verifiedBy',
  'verifiedTotal',
  'supplierOrderRef',
  'supplierSyncStatus',
  'status',
  'ownerId',
  'customerId',
] as const;

export interface ValidatedQuoteItemInput {
  productId: string;
  variantId?: string;
  quantity: number;
}

export interface ValidatedPricingQuoteRequest {
  items: ValidatedQuoteItemInput[];
  deliveryZone: 'inside-dhaka' | 'outside-dhaka';
  couponCode?: string;
}

export interface ValidatedCodOrderRequest extends ValidatedPricingQuoteRequest {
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

function asRecord(input: unknown, label = 'Request body'): Record<string, unknown> {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new ValidationError(`${label} must be a JSON object.`);
  }
  return input as Record<string, unknown>;
}

function rejectForbiddenFields(obj: Record<string, unknown>, forbidden: readonly string[]): void {
  const found = forbidden.filter((key) => key in obj);
  if (found.length > 0) {
    throw new ValidationError(
      `Client-supplied field(s) are not allowed and are computed server-side: ${found.join(', ')}.`
    );
  }
}

function validateItems(rawItems: unknown): ValidatedQuoteItemInput[] {
  if (!Array.isArray(rawItems) || rawItems.length === 0) {
    throw new ValidationError('Order must contain at least one item.');
  }
  if (rawItems.length > 30) {
    throw new ValidationError('Maximum 30 distinct items are allowed per order.');
  }
  return rawItems.map((entry, idx) => {
    const item = asRecord(entry, `items[${idx}]`);
    rejectForbiddenFields(item, [
      'unitPrice',
      'price',
      'sellingPrice',
      'compareAtPrice',
      'lineTotal',
      'supplierCost',
      'profit',
      'discount',
    ]);
    const productId = typeof item.productId === 'string' ? item.productId.trim() : '';
    if (!isSafeDocumentId(productId)) {
      throw new ValidationError(`Invalid productId at items[${idx}].`);
    }
    const quantity = Number(item.quantity);
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 99) {
      throw new ValidationError(`Quantity at items[${idx}] must be an integer between 1 and 99.`);
    }
    const variantId =
      typeof item.variantId === 'string' && item.variantId.trim()
        ? item.variantId.trim()
        : undefined;
    if (variantId && !isSafeDocumentId(variantId)) {
      throw new ValidationError(`Invalid variantId at items[${idx}].`);
    }
    return { productId, ...(variantId ? { variantId } : {}), quantity };
  });
}

export function validatePricingQuoteRequest(input: unknown): ValidatedPricingQuoteRequest {
  const body = asRecord(input);
  rejectForbiddenFields(body, ['total', 'subtotal', 'discount', 'discountAmount', 'deliveryCharge', 'supplierCost', 'profit']);

  const items = validateItems(body.items);
  const zoneRaw = body.deliveryZone;
  if (zoneRaw !== 'inside-dhaka' && zoneRaw !== 'outside-dhaka') {
    throw new ValidationError('deliveryZone must be "inside-dhaka" or "outside-dhaka".');
  }
  let couponCode: string | undefined;
  if (typeof body.couponCode === 'string' && body.couponCode.trim()) {
    const clean = body.couponCode.trim().toUpperCase();
    if (!/^[A-Z0-9_-]{2,32}$/.test(clean)) {
      throw new ValidationError('Invalid coupon code format.');
    }
    couponCode = clean;
  }

  return { items, deliveryZone: zoneRaw, ...(couponCode ? { couponCode } : {}) };
}

export function validateCodOrderRequest(input: unknown): ValidatedCodOrderRequest {
  const body = asRecord(input);
  rejectForbiddenFields(body, FORBIDDEN_CLIENT_ORDER_FIELDS);

  const quote = validatePricingQuoteRequest({
    items: body.items,
    deliveryZone: body.deliveryZone,
    couponCode: body.couponCode,
  });

  const customerName = typeof body.customerName === 'string' ? body.customerName.trim() : '';
  if (customerName.length < 2 || customerName.length > 120) {
    throw new ValidationError('Customer full name must be 2–120 characters.');
  }

  const rawMobile = typeof body.mobile === 'string' ? body.mobile.trim() : '';
  if (!isValidBangladeshMobile(rawMobile)) {
    throw new ValidationError('Provide a valid Bangladesh mobile number (01XXXXXXXXX).');
  }
  const mobile = normalizeBangladeshMobile(rawMobile);

  let email: string | undefined;
  if (typeof body.email === 'string' && body.email.trim()) {
    const cleanEmail = body.email.trim().toLowerCase();
    if (cleanEmail.length > 180 || !isValidEmail(cleanEmail)) {
      throw new ValidationError('Provide a valid email address.');
    }
    email = cleanEmail;
  }

  const addr = asRecord(body.address, 'address');
  const division = typeof addr.division === 'string' ? addr.division.trim() : '';
  const district = typeof addr.district === 'string' ? addr.district.trim() : '';
  const upazila = typeof addr.upazila === 'string' ? addr.upazila.trim() : '';
  const fullAddress = typeof addr.fullAddress === 'string' ? addr.fullAddress.trim() : '';
  const instructions =
    typeof addr.instructions === 'string' ? addr.instructions.trim().slice(0, 240) : undefined;

  if (division.length < 2 || division.length > 60) {
    throw new ValidationError('Address division must be 2–60 characters.');
  }
  if (district.length < 2 || district.length > 60) {
    throw new ValidationError('Address district must be 2–60 characters.');
  }
  if (upazila.length < 1 || upazila.length > 80) {
    throw new ValidationError('Address upazila must be 1–80 characters.');
  }
  if (fullAddress.length < 6 || fullAddress.length > 300) {
    throw new ValidationError('Full delivery address must be 6–300 characters.');
  }

  const idempotencyKey =
    typeof body.idempotencyKey === 'string' ? body.idempotencyKey.trim() : '';
  if (!/^[a-zA-Z0-9_-]{8,128}$/.test(idempotencyKey)) {
    throw new ValidationError('idempotencyKey must be 8–128 alphanumeric, dash, or underscore characters.');
  }

  return {
    ...quote,
    customerName,
    mobile,
    ...(email ? { email } : {}),
    address: {
      division,
      district,
      upazila,
      fullAddress,
      ...(instructions ? { instructions } : {}),
    },
    idempotencyKey,
  };
}
