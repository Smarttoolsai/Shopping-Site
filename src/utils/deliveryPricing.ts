import type {
  DeliveryChargeConfig,
  DeliveryChargeSnapshot,
  StoreSettings,
} from '../types/commerce';
import { assertNonNegativePaisa, bdtToPaisa } from './money';

/**
 * Module 15: Configurable delivery-charge engine using exact integer paisa.
 *
 * Fixed business rules:
 * - Zero mandatory advance delivery charge.
 * - Customer pays selling price (minus discount) + customer delivery charge on delivery.
 * - Supplier/courier delivery expense is stored separately from customer delivery charge.
 * - Never invents ShopeMart or DropbazarBD fees (defaults supplier expense to null until configured).
 */
export const DEFAULT_DELIVERY_CHARGE_CONFIG: DeliveryChargeConfig = {
  currency: 'BDT',
  insideDhakaPaisa: bdtToPaisa(70),
  outsideDhakaPaisa: bdtToPaisa(130),
  freeDeliveryEnabled: false,
  freeDeliveryThresholdPaisa: 0,
  supplierDeliveryExpenseInsideDhakaPaisa: 0,
  supplierDeliveryExpenseOutsideDhakaPaisa: 0,
  ratesConfirmed: false,
};

function safeBdtRate(raw: unknown, fallback: number): number {
  const n = typeof raw === 'number' ? raw : typeof raw === 'string' && raw.trim() !== '' ? Number(raw) : NaN;
  if (!Number.isFinite(n) || n < 0) return fallback;
  return Math.round(n);
}

export function deliveryConfigFromStoreSettings(
  settings: Partial<
    Pick<
      StoreSettings,
      | 'deliveryChargeInsideDhaka'
      | 'deliveryChargeOutsideDhaka'
      | 'freeDeliveryEnabled'
      | 'freeDeliveryThreshold'
      | 'deliveryRatesConfirmed'
    >
  >
): DeliveryChargeConfig {
  return {
    currency: 'BDT',
    insideDhakaPaisa: bdtToPaisa(safeBdtRate(settings.deliveryChargeInsideDhaka, 70)),
    outsideDhakaPaisa: bdtToPaisa(safeBdtRate(settings.deliveryChargeOutsideDhaka, 130)),
    freeDeliveryEnabled: settings.freeDeliveryEnabled === true,
    freeDeliveryThresholdPaisa: bdtToPaisa(safeBdtRate(settings.freeDeliveryThreshold, 0)),
    supplierDeliveryExpenseInsideDhakaPaisa: 0,
    supplierDeliveryExpenseOutsideDhakaPaisa: 0,
    ratesConfirmed: Boolean(settings.deliveryRatesConfirmed),
  };
}

export function calculateDeliveryChargePaisa(params: {
  subtotalPaisa: number;
  zone: 'inside-dhaka' | 'outside-dhaka';
  config: DeliveryChargeConfig;
}): { customerDeliveryChargePaisa: number; freeDeliveryApplied: boolean } {
  const subtotal = assertNonNegativePaisa(params.subtotalPaisa, 'subtotalPaisa');
  if (subtotal === 0) {
    return { customerDeliveryChargePaisa: 0, freeDeliveryApplied: false };
  }
  const threshold = assertNonNegativePaisa(
    params.config.freeDeliveryThresholdPaisa,
    'freeDeliveryThresholdPaisa'
  );
  if (params.config.freeDeliveryEnabled === true && threshold > 0 && subtotal >= threshold) {
    return { customerDeliveryChargePaisa: 0, freeDeliveryApplied: true };
  }
  const rate =
    params.zone === 'inside-dhaka'
      ? params.config.insideDhakaPaisa
      : params.config.outsideDhakaPaisa;
  return {
    customerDeliveryChargePaisa: assertNonNegativePaisa(rate, 'customerDeliveryChargePaisa'),
    freeDeliveryApplied: false,
  };
}

export function buildDeliveryChargeSnapshot(params: {
  subtotalPaisa: number;
  zone: 'inside-dhaka' | 'outside-dhaka';
  config: DeliveryChargeConfig;
  manualOverridePaisa?: number;
  overrideReason?: string;
  overrideBy?: string;
}): DeliveryChargeSnapshot {
  const base = calculateDeliveryChargePaisa(params);
  const manualOverrideApplied = typeof params.manualOverridePaisa === 'number';
  const customerDeliveryChargePaisa = manualOverrideApplied
    ? assertNonNegativePaisa(params.manualOverridePaisa!, 'manualOverridePaisa')
    : base.customerDeliveryChargePaisa;

  const configuredExpense =
    params.zone === 'inside-dhaka'
      ? params.config.supplierDeliveryExpenseInsideDhakaPaisa
      : params.config.supplierDeliveryExpenseOutsideDhakaPaisa;

  return {
    zone: params.zone,
    customerDeliveryChargePaisa,
    // Keep null when no real carrier/supplier expense is configured (do not fabricate fees).
    supplierDeliveryExpensePaisa: configuredExpense > 0 ? configuredExpense : null,
    freeDeliveryApplied: manualOverrideApplied ? false : base.freeDeliveryApplied,
    manualOverrideApplied,
    ...(manualOverrideApplied && params.overrideReason?.trim()
      ? { overrideReason: params.overrideReason.trim().slice(0, 240) }
      : {}),
    ...(manualOverrideApplied && params.overrideBy?.trim()
      ? { overrideBy: params.overrideBy.trim().slice(0, 128) }
      : {}),
    currency: 'BDT',
    version: 1,
  };
}

export type DeliveryZone = 'inside-dhaka' | 'outside-dhaka';

/**
 * Shared delivery zone resolver used across Header, Cart, CartDrawer, and Checkout.
 * - If a valid division AND district are explicitly provided, they determine the zone.
 * - Otherwise preserves the customer's previously selected zone (`inside-dhaka` / `outside-dhaka`).
 */
export function resolveDeliveryZone(params: {
  selectedZone?: DeliveryZone | string | null;
  division?: string | null;
  district?: string | null;
}): DeliveryZone {
  const div = (params.division || '').trim().toLowerCase();
  const dist = (params.district || '').trim().toLowerCase();
  if (div && dist) {
    return div === 'dhaka' && dist === 'dhaka' ? 'inside-dhaka' : 'outside-dhaka';
  }
  if (params.selectedZone === 'outside-dhaka' || params.selectedZone === 'Outside Dhaka') {
    return 'outside-dhaka';
  }
  if (params.selectedZone === 'inside-dhaka' || params.selectedZone === 'Dhaka City') {
    return 'inside-dhaka';
  }
  return 'inside-dhaka';
}

export function deliveryZoneToLabel(zone: DeliveryZone): 'Dhaka City' | 'Outside Dhaka' {
  return zone === 'inside-dhaka' ? 'Dhaka City' : 'Outside Dhaka';
}

/**
 * Convenience BDT wrapper over calculateDeliveryChargePaisa ensuring strict Full COD defaults.
 */
export function resolveDeliveryCharge(params: {
  zone: DeliveryZone;
  subtotal: number;
  freeDeliveryEnabled?: boolean;
  deliveryConfig?: Partial<
    Pick<
      StoreSettings,
      | 'deliveryChargeInsideDhaka'
      | 'deliveryChargeOutsideDhaka'
      | 'freeDeliveryEnabled'
      | 'freeDeliveryThreshold'
      | 'deliveryRatesConfirmed'
    >
  >;
}): number {
  const safeSubtotal = Number.isFinite(params.subtotal) && params.subtotal > 0 ? params.subtotal : 0;
  const cfg = deliveryConfigFromStoreSettings({
    ...(params.deliveryConfig || {}),
    freeDeliveryEnabled:
      params.freeDeliveryEnabled !== undefined
        ? params.freeDeliveryEnabled === true
        : params.deliveryConfig?.freeDeliveryEnabled === true,
  });
  const res = calculateDeliveryChargePaisa({
    subtotalPaisa: bdtToPaisa(safeSubtotal),
    zone: params.zone,
    config: cfg,
  });
  return Math.round(res.customerDeliveryChargePaisa / 100);
}

