import type {
  DeliveryAddress,
  OrderItemSnapshot,
  ProductSupplierMappingRecord,
} from '../../../src/types/commerce';
import { assertNonNegativePaisa } from '../../../src/utils/money';
import { validateSupplierId } from '../../../src/utils/supplierHelpers';

/**
 * MODULE 11 — SERVER-SIDE ONLY: Supplier Order Payload Preparation Service.
 *
 * Strictly prepares and validates provider-independent manual fulfillment payloads.
 * NEVER transmits customer PII or orders to any external API in this batch.
 */
export interface PreparedSupplierOrderItem {
  localProductId: string;
  localSku: string;
  variantLabel?: string;
  externalProductId?: string;
  externalSku?: string;
  quantity: number;
  mapped: boolean;
}

export interface PreparedSupplierOrderPayload {
  orderId: string;
  orderNumber: string;
  supplierId: string;
  supplierOrderRef?: string;
  customerDelivery: {
    customerName: string;
    mobile: string;
    division: string;
    district: string;
    upazila: string;
    fullAddress: string;
    instructions?: string;
  };
  items: PreparedSupplierOrderItem[];
  codPayableOnDeliveryPaisa: number;
  currency: 'BDT';
  missingMappings: string[];
  validationErrors: string[];
  mode: 'manual_required';
  transmitted: false;
  message: string;
  preparedAt: string;
}

export function prepareSupplierOrderPayload(params: {
  orderId: string;
  orderNumber: string;
  supplierId: string;
  supplierOrderRef?: string;
  customerName: string;
  mobile: string;
  address: DeliveryAddress;
  items: Array<OrderItemSnapshot & { variantId?: string }>;
  mappingsByProductId: Map<string, ProductSupplierMappingRecord>;
  codPayableOnDeliveryPaisa: number;
  nowIso?: string;
}): PreparedSupplierOrderPayload {
  const validationErrors: string[] = [];
  const missingMappings: string[] = [];
  let supplierId = 'manual';
  try {
    supplierId = validateSupplierId(params.supplierId || 'manual');
  } catch (err) {
    validationErrors.push(err instanceof Error ? err.message : 'Invalid supplier ID.');
  }

  const codPaisa = assertNonNegativePaisa(
    params.codPayableOnDeliveryPaisa,
    'codPayableOnDeliveryPaisa'
  );

  if (!params.customerName.trim() || params.customerName.trim().length < 2) {
    validationErrors.push('Customer name is required for fulfillment.');
  }
  if (!params.mobile.trim() || params.mobile.trim().length < 10) {
    validationErrors.push('Customer mobile number is required for courier delivery.');
  }
  if (!params.address.fullAddress.trim() || !params.address.district.trim()) {
    validationErrors.push('Complete delivery address is required.');
  }
  if (!params.items.length) {
    validationErrors.push('Order contains no line items.');
  }

  const preparedItems: PreparedSupplierOrderItem[] = params.items.map((item) => {
    const mapping = params.mappingsByProductId.get(item.productId);
    const variantMapping =
      mapping && item.variantId
        ? mapping.variantMappings.find((v) => v.localVariantId === item.variantId)
        : undefined;
    const externalProductId = mapping?.externalProductId;
    const externalSku = variantMapping?.externalSku || mapping?.externalSku;
    const mapped =
      supplierId === 'manual' || Boolean(externalProductId || externalSku);

    if (!mapped) {
      missingMappings.push(item.productId);
    }

    return {
      localProductId: item.productId,
      localSku: item.sku,
      ...(item.variantLabel ? { variantLabel: item.variantLabel } : {}),
      ...(externalProductId ? { externalProductId } : {}),
      ...(externalSku ? { externalSku } : {}),
      quantity: item.quantity,
      mapped,
    };
  });

  if (missingMappings.length > 0 && supplierId !== 'manual') {
    validationErrors.push(
      `Missing external supplier mapping for ${missingMappings.length} product(s).`
    );
  }

  return {
    orderId: params.orderId,
    orderNumber: params.orderNumber,
    supplierId,
    ...(params.supplierOrderRef ? { supplierOrderRef: params.supplierOrderRef } : {}),
    customerDelivery: {
      customerName: params.customerName.trim(),
      mobile: params.mobile.trim(),
      division: params.address.division.trim(),
      district: params.address.district.trim(),
      upazila: params.address.upazila.trim(),
      fullAddress: params.address.fullAddress.trim(),
      ...(params.address.instructions?.trim()
        ? { instructions: params.address.instructions.trim() }
        : {}),
    },
    items: preparedItems,
    codPayableOnDeliveryPaisa: codPaisa,
    currency: 'BDT',
    missingMappings,
    validationErrors,
    mode: 'manual_required',
    transmitted: false,
    message:
      validationErrors.length > 0
        ? 'Payload requires review before manual supplier placement. No external call made.'
        : 'Prepared safely for manual supplier fulfillment. Automatic submission is disabled.',
    preparedAt: params.nowIso || new Date().toISOString(),
  };
}
