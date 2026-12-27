/**
 * Centralized feature flags for BazarMart BD.
 *
 * Production-sensitive modules default strictly to `false` until:
 *   1. Updated Firestore rules are reviewed and published.
 *   2. A trusted backend runtime (e.g., Netlify Functions or Cloud Functions) is configured.
 *   3. Official supplier API eligibility and documentation are verified.
 */
export interface CommerceFeatureFlags {
  secureCheckoutEnabled: boolean;
  inventoryReservationEnabled: boolean;
  supplierIntegrationEnabled: boolean;
  autoSupplierSubmissionEnabled: boolean;
  onlinePaymentEnabled: boolean;
  advanceDeliveryEnabled: boolean;
  manualFulfillmentEnabled: boolean;
  legacyCheckoutEnabled: boolean;
}

export const DEFAULT_FEATURE_FLAGS: Readonly<CommerceFeatureFlags> = Object.freeze({
  secureCheckoutEnabled: false,
  inventoryReservationEnabled: false,
  supplierIntegrationEnabled: false,
  autoSupplierSubmissionEnabled: false,
  onlinePaymentEnabled: false,
  advanceDeliveryEnabled: false,
  manualFulfillmentEnabled: true,
  legacyCheckoutEnabled: true,
});

function parseBoolEnv(value: string | undefined, fallback: boolean): boolean {
  if (value === undefined || value.trim() === '') return fallback;
  const normalized = value.trim().toLowerCase();
  if (normalized === 'true' || normalized === '1') return true;
  if (normalized === 'false' || normalized === '0') return false;
  return fallback;
}

/**
 * Resolve runtime feature flags from an explicit env map (server-only overrides).
 * Note: `autoSupplierSubmissionEnabled`, `onlinePaymentEnabled`, and
 * `advanceDeliveryEnabled` are locked to false in this batch regardless of
 * accidental env toggles.
 */
export function resolveFeatureFlags(
  env: Record<string, string | undefined> = {}
): CommerceFeatureFlags {
  return {
    secureCheckoutEnabled: parseBoolEnv(
      env.FF_SECURE_CHECKOUT_ENABLED,
      DEFAULT_FEATURE_FLAGS.secureCheckoutEnabled
    ),
    inventoryReservationEnabled: parseBoolEnv(
      env.FF_INVENTORY_RESERVATION_ENABLED,
      DEFAULT_FEATURE_FLAGS.inventoryReservationEnabled
    ),
    supplierIntegrationEnabled: parseBoolEnv(
      env.FF_SUPPLIER_INTEGRATION_ENABLED,
      DEFAULT_FEATURE_FLAGS.supplierIntegrationEnabled
    ),
    // Explicitly locked off until live supplier API specs & owner approval exist.
    autoSupplierSubmissionEnabled: false,
    // Explicitly locked off; COD is the primary and only active payment method.
    onlinePaymentEnabled: false,
    // Explicitly locked off; full product + delivery charge collected on delivery.
    advanceDeliveryEnabled: false,
    manualFulfillmentEnabled: parseBoolEnv(
      env.FF_MANUAL_FULFILLMENT_ENABLED,
      DEFAULT_FEATURE_FLAGS.manualFulfillmentEnabled
    ),
    legacyCheckoutEnabled: parseBoolEnv(
      env.FF_LEGACY_CHECKOUT_ENABLED,
      DEFAULT_FEATURE_FLAGS.legacyCheckoutEnabled
    ),
  };
}

export interface FeatureFlagActivationItem {
  flag: keyof CommerceFeatureFlags;
  defaultValue: boolean;
  prerequisites: string[];
}

export const FEATURE_FLAG_ACTIVATION_GUIDE: FeatureFlagActivationItem[] = [
  {
    flag: 'secureCheckoutEnabled',
    defaultValue: false,
    prerequisites: [
      'Deploy trusted backend runtime (Netlify Functions or Cloud Functions) with IAM access.',
      'Publish reviewed Firestore rules locking direct customer /orders writes.',
      'Verify server-side pricing, coupon, idempotency, and COD calculations in staging.',
    ],
  },
  {
    flag: 'inventoryReservationEnabled',
    defaultValue: false,
    prerequisites: [
      'Publish reviewed rules for /inventory, /inventoryMovements, and /stockReservations.',
      'Enable secureCheckoutEnabled so reservations execute inside server transactions.',
      'Configure scheduled cleanup for expired stock reservations.',
    ],
  },
  {
    flag: 'supplierIntegrationEnabled',
    defaultValue: false,
    prerequisites: [
      'Confirm official API eligibility and endpoint specifications for ShopeMart or DropbazarBD.',
      'Store API credentials strictly in server-side environment secrets.',
      'Verify read-only stock checks before enabling any write workflow.',
    ],
  },
  {
    flag: 'autoSupplierSubmissionEnabled',
    defaultValue: false,
    prerequisites: [
      'Complete sandbox end-to-end order submission, duplicate guard, and failure rollback tests.',
      'Obtain explicit owner sign-off for automated order forwarding.',
    ],
  },
  {
    flag: 'onlinePaymentEnabled',
    defaultValue: false,
    prerequisites: [
      'Select an authorized Bangladesh payment gateway and complete merchant onboarding.',
      'Implement signed webhook verification and refund reconciliation.',
    ],
  },
  {
    flag: 'advanceDeliveryEnabled',
    defaultValue: false,
    prerequisites: [
      'Obtain explicit owner policy change approving optional advance delivery collection.',
      'Enable onlinePaymentEnabled with verified payment reconciliation before charging anything upfront.',
      'Publish updated /settings/store rules allowing advanceDeliveryEnabled.',
    ],
  },
];
