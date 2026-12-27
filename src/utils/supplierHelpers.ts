import type {
  AdminProduct,
  ProductAvailability,
  ProductCostRecord,
  ProductStatus,
  ProductSupplierMappingRecord,
  ProductVariant,
  SupplierConfigRecord,
  SupplierConnectionState,
  SupplierFulfillmentMode,
  VariantSupplierMapping,
} from '../types/commerce';
import { bdtToPaisa, assertNonNegativePaisa } from './money';
import { isSafeDocumentId, isValidImageUrl } from './validation';

export const VALID_SUPPLIER_ID_RE = /^[a-z0-9_-]{1,48}$/;

/**
 * Blocks accidental storage of credentials, tokens, or secrets in Firestore documents
 * or frontend supplier configuration forms.
 */
const FORBIDDEN_SECRET_KEY_RE =
  /(api[_-]?key|api[_-]?secret|access[_-]?token|refresh[_-]?token|bearer|client[_-]?secret|webhook[_-]?secret|private[_-]?key|password|passcode|credential|authorization)/i;

export function validateSupplierId(raw: string): string {
  const cleaned = String(raw || '').trim().toLowerCase();
  if (!VALID_SUPPLIER_ID_RE.test(cleaned)) {
    throw new Error(
      'Supplier ID must be 1–48 characters using lowercase letters, numbers, dashes, or underscores.'
    );
  }
  return cleaned;
}

export function isValidSupplierId(raw: string): boolean {
  return VALID_SUPPLIER_ID_RE.test(String(raw || '').trim().toLowerCase());
}

export function hasForbiddenSecretFields(input: Record<string, unknown>): string[] {
  const flagged: string[] = [];
  const visit = (obj: Record<string, unknown>, prefix = '') => {
    for (const [key, value] of Object.entries(obj)) {
      const path = prefix ? `${prefix}.${key}` : key;
      if (FORBIDDEN_SECRET_KEY_RE.test(key)) {
        flagged.push(path);
      }
      if (value && typeof value === 'object' && !Array.isArray(value)) {
        visit(value as Record<string, unknown>, path);
      }
    }
  };
  visit(input);
  return flagged;
}

export function resolveHonestConnectionState(params: {
  id: string;
  active: boolean;
  fulfillmentMode: SupplierFulfillmentMode;
  backendVerified?: boolean;
}): SupplierConnectionState {
  if (!params.active) return 'disabled';
  if (params.id === 'manual' || params.fulfillmentMode === 'manual') {
    return 'manual_ready';
  }
  if (params.fulfillmentMode === 'assisted_manual') {
    return 'manual_ready';
  }
  if (params.fulfillmentMode === 'api_disabled') {
    return 'disabled';
  }
  // Never report an external supplier as connected unless verified by a trusted backend.
  return params.backendVerified === true ? 'not_configured' : 'pending_backend_api';
}

export function getDefaultSuppliers(nowIso: string = new Date().toISOString()): SupplierConfigRecord[] {
  return [
    {
      id: 'manual',
      name: 'Manual / In-House Fulfillment',
      adapterKey: 'manual',
      active: true,
      fulfillmentMode: 'manual',
      connectionState: 'manual_ready',
      supportsCod: true,
      leadTimeDaysMin: 1,
      leadTimeDaysMax: 5,
      notes: 'Default safe fulfillment queue. Staff confirm stock and place orders manually.',
      isBuiltIn: true,
      updatedAt: nowIso,
      createdAt: nowIso,
    },
    {
      id: 'shopemart',
      name: 'ShopeMart Bangladesh',
      adapterKey: 'shopemart',
      active: true,
      fulfillmentMode: 'assisted_manual',
      connectionState: 'pending_backend_api',
      supportsCod: true,
      leadTimeDaysMin: 2,
      leadTimeDaysMax: 5,
      website: 'https://shopemart.com.bd/',
      notes: 'Manual placement active. Live API integration requires verified backend & credentials.',
      isBuiltIn: true,
      updatedAt: nowIso,
      createdAt: nowIso,
    },
    {
      id: 'dropbazarbd',
      name: 'DropbazarBD',
      adapterKey: 'dropbazarbd',
      active: false,
      fulfillmentMode: 'api_pending',
      connectionState: 'pending_backend_api',
      supportsCod: true,
      leadTimeDaysMin: 2,
      leadTimeDaysMax: 6,
      notes: 'Free API eligibility and endpoint specifications are not yet confirmed. No API calls active.',
      isBuiltIn: true,
      updatedAt: nowIso,
      createdAt: nowIso,
    },
  ];
}

export function validateSupplierConfig(
  raw: Record<string, unknown>,
  nowIso: string = new Date().toISOString()
): SupplierConfigRecord {
  const secretFields = hasForbiddenSecretFields(raw);
  if (secretFields.length > 0) {
    throw new Error(
      `Forbidden credential/secret field(s) rejected: ${secretFields.join(', ')}. Never store API keys or secrets in supplier configuration.`
    );
  }

  const id = validateSupplierId(String(raw.id || ''));
  const name = String(raw.name || '').trim();
  if (name.length < 2 || name.length > 80) {
    throw new Error('Supplier display name must be 2–80 characters.');
  }

  const adapterKey = validateSupplierId(String(raw.adapterKey || id));
  const active = Boolean(raw.active);
  const rawMode = String(raw.fulfillmentMode || (id === 'manual' ? 'manual' : 'assisted_manual'));
  const allowedModes: SupplierFulfillmentMode[] = [
    'manual',
    'assisted_manual',
    'api_pending',
    'api_disabled',
  ];
  const fulfillmentMode = allowedModes.includes(rawMode as SupplierFulfillmentMode)
    ? (rawMode as SupplierFulfillmentMode)
    : 'assisted_manual';

  const supportsCod = raw.supportsCod !== false;
  const leadTimeDaysMin = Math.max(0, Math.min(60, Math.round(Number(raw.leadTimeDaysMin ?? 1))));
  const leadTimeDaysMax = Math.max(
    leadTimeDaysMin,
    Math.min(90, Math.round(Number(raw.leadTimeDaysMax ?? Math.max(leadTimeDaysMin, 5))))
  );

  let website: string | undefined;
  if (typeof raw.website === 'string' && raw.website.trim()) {
    const trimmed = raw.website.trim().slice(0, 300);
    if (!/^https:\/\//i.test(trimmed)) {
      throw new Error('Supplier website URL must start with https://');
    }
    website = trimmed;
  }

  const notes =
    typeof raw.notes === 'string' ? raw.notes.trim().slice(0, 600) || undefined : undefined;

  return {
    id,
    name,
    adapterKey,
    active,
    fulfillmentMode,
    connectionState: resolveHonestConnectionState({ id, active, fulfillmentMode }),
    supportsCod,
    leadTimeDaysMin,
    leadTimeDaysMax,
    website,
    notes,
    isBuiltIn: id === 'manual' || id === 'shopemart' || id === 'dropbazarbd',
    updatedBy: typeof raw.updatedBy === 'string' ? raw.updatedBy.slice(0, 128) : undefined,
    updatedAt: nowIso,
    createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : nowIso,
  };
}

export function validateProductSupplierMapping(
  raw: Record<string, unknown>,
  nowIso: string = new Date().toISOString()
): ProductSupplierMappingRecord {
  const secretFields = hasForbiddenSecretFields(raw);
  if (secretFields.length > 0) {
    throw new Error(
      `Forbidden credential/secret field(s) rejected in product mapping: ${secretFields.join(', ')}.`
    );
  }

  const localProductId = String(raw.localProductId || '').trim();
  if (!isSafeDocumentId(localProductId)) {
    throw new Error('Invalid local product ID.');
  }

  const primarySupplierId = validateSupplierId(String(raw.primarySupplierId || 'manual'));
  const externalProductId =
    typeof raw.externalProductId === 'string' && raw.externalProductId.trim()
      ? raw.externalProductId.trim().slice(0, 100)
      : undefined;
  const externalSku =
    typeof raw.externalSku === 'string' && raw.externalSku.trim()
      ? raw.externalSku.trim().slice(0, 100)
      : undefined;

  const supplierCostPaisa = assertNonNegativePaisa(
    Math.round(Number(raw.supplierCostPaisa ?? 0)),
    'supplierCostPaisa'
  );
  if (supplierCostPaisa > 1_000_000_000) {
    throw new Error('Supplier cost exceeds maximum allowed limit.');
  }

  let costOverridePaisa: number | undefined;
  if (raw.costOverridePaisa !== undefined && raw.costOverridePaisa !== null && raw.costOverridePaisa !== '') {
    costOverridePaisa = assertNonNegativePaisa(
      Math.round(Number(raw.costOverridePaisa)),
      'costOverridePaisa'
    );
  }

  let applicableExpensesPaisa: number | undefined;
  if (
    raw.applicableExpensesPaisa !== undefined &&
    raw.applicableExpensesPaisa !== null &&
    raw.applicableExpensesPaisa !== ''
  ) {
    applicableExpensesPaisa = assertNonNegativePaisa(
      Math.round(Number(raw.applicableExpensesPaisa)),
      'applicableExpensesPaisa'
    );
  }

  const rawVariants = Array.isArray(raw.variantMappings) ? raw.variantMappings : [];
  if (rawVariants.length > 24) {
    throw new Error('Too many variant mappings (maximum 24).');
  }
  const seenVariantIds = new Set<string>();
  const variantMappings: VariantSupplierMapping[] = rawVariants.map((entry) => {
    const v = (entry && typeof entry === 'object' ? entry : {}) as Record<string, unknown>;
    const localVariantId = String(v.localVariantId || '').trim();
    if (!isSafeDocumentId(localVariantId)) {
      throw new Error(`Invalid localVariantId "${localVariantId}".`);
    }
    if (seenVariantIds.has(localVariantId)) {
      throw new Error(`Duplicate variant mapping for "${localVariantId}".`);
    }
    seenVariantIds.add(localVariantId);
    const localVariantLabel = String(v.localVariantLabel || localVariantId).trim().slice(0, 80);
    const overrideRaw = v.supplierCostPaisaOverride;
    const override =
      overrideRaw !== undefined && overrideRaw !== null && overrideRaw !== ''
        ? assertNonNegativePaisa(Math.round(Number(overrideRaw)), 'supplierCostPaisaOverride')
        : undefined;
    return {
      localVariantId,
      localVariantLabel,
      ...(typeof v.externalVariantId === 'string' && v.externalVariantId.trim()
        ? { externalVariantId: v.externalVariantId.trim().slice(0, 100) }
        : {}),
      ...(typeof v.externalSku === 'string' && v.externalSku.trim()
        ? { externalSku: v.externalSku.trim().slice(0, 100) }
        : {}),
      ...(override !== undefined ? { supplierCostPaisaOverride: override } : {}),
    };
  });

  let supplierStock: number | undefined;
  if (raw.supplierStock !== undefined && raw.supplierStock !== null && raw.supplierStock !== '') {
    const parsedStock = Number(raw.supplierStock);
    if (!Number.isInteger(parsedStock) || parsedStock < 0 || parsedStock > 1_000_000) {
      throw new Error('Supplier stock must be an integer between 0 and 1,000,000.');
    }
    supplierStock = parsedStock;
  }

  const lastStockCheckedAt =
    typeof raw.lastStockCheckedAt === 'string' && raw.lastStockCheckedAt.trim()
      ? raw.lastStockCheckedAt.trim().slice(0, 40)
      : undefined;

  const supplierActive = raw.supplierActive !== false;
  // Safe defaults: sync flags disabled unless explicitly turned on in a future live integration phase.
  const autoSyncStock = false;
  const autoSyncPrice = false;

  const syncStatus: ProductSupplierMappingRecord['syncStatus'] = !supplierActive
    ? 'disabled'
    : primarySupplierId === 'manual'
    ? 'manual'
    : externalProductId || externalSku
    ? 'pending_api'
    : 'unmapped';

  return {
    localProductId,
    primarySupplierId,
    externalProductId,
    externalSku,
    supplierCostPaisa,
    costOverridePaisa,
    applicableExpensesPaisa,
    ...(supplierStock !== undefined ? { supplierStock } : {}),
    ...(lastStockCheckedAt ? { lastStockCheckedAt } : {}),
    variantMappings,
    supplierActive,
    autoSyncStock,
    autoSyncPrice,
    syncStatus,
    updatedBy: typeof raw.updatedBy === 'string' ? raw.updatedBy.slice(0, 128) : undefined,
    updatedAt: nowIso,
  };
}

/**
 * Resolve effective unit supplier cost in paisa without fabricating missing values.
 * Returns null if neither a valid mapping cost nor a positive legacy cost record is available.
 */
export function resolveEffectiveSupplierCostPaisa(
  mapping?: ProductSupplierMappingRecord | null,
  variantId?: string,
  legacyCost?: Pick<ProductCostRecord, 'supplierCost'> | null
): number | null {
  if (mapping) {
    if (variantId) {
      const vm = mapping.variantMappings.find((v) => v.localVariantId === variantId);
      if (vm && typeof vm.supplierCostPaisaOverride === 'number' && vm.supplierCostPaisaOverride > 0) {
        return vm.supplierCostPaisaOverride;
      }
    }
    if (typeof mapping.costOverridePaisa === 'number' && mapping.costOverridePaisa > 0) {
      return mapping.costOverridePaisa;
    }
    if (mapping.supplierCostPaisa > 0) {
      return mapping.supplierCostPaisa;
    }
  }
  if (legacyCost && typeof legacyCost.supplierCost === 'number' && legacyCost.supplierCost > 0) {
    return bdtToPaisa(legacyCost.supplierCost);
  }
  return null;
}

export function deriveProductAvailability(
  stock: number,
  isArchived = false,
  lowStockThreshold = 5
): ProductAvailability {
  if (isArchived) return 'manual_check';
  if (stock <= 0) return 'out_of_stock';
  if (stock <= lowStockThreshold) return 'low_stock';
  return 'in_stock';
}

export interface ProductReadinessValidation {
  valid: boolean;
  errors: string[];
  warnings: string[];
  status: ProductStatus;
  availability: ProductAvailability;
}

/**
 * Module 04: Validates product readiness without breaking legacy/sample products.
 */
export function validateProductReadiness(
  product: Partial<AdminProduct>,
  knownCategorySlugs?: string[],
  existingSkus?: string[]
): ProductReadinessValidation {
  const errors: string[] = [];
  const warnings: string[] = [];

  const name = String(product.name || '').trim();
  if (name.length < 2 || name.length > 180) {
    errors.push('Product name must be 2–180 characters.');
  }

  const sellingPrice = Number(product.sellingPrice);
  if (!Number.isFinite(sellingPrice) || sellingPrice <= 0) {
    errors.push('Selling price must be greater than zero.');
  }

  if (
    typeof product.originalPrice === 'number' &&
    product.originalPrice > 0 &&
    Number.isFinite(sellingPrice) &&
    product.originalPrice < sellingPrice
  ) {
    errors.push('Compare-at (original) price cannot be lower than selling price.');
  }

  const stock = Number(product.stock ?? 0);
  if (!Number.isInteger(stock) || stock < 0) {
    errors.push('Stock quantity must be a non-negative integer.');
  }

  const normalizedSku = String(product.sku || '').trim().toUpperCase();
  if (
    normalizedSku &&
    Array.isArray(existingSkus) &&
    existingSkus.some((s) => String(s || '').trim().toUpperCase() === normalizedSku)
  ) {
    errors.push(`Duplicate SKU "${normalizedSku}" already exists.`);
  }

  const categorySlug = String(product.categorySlug || '').trim();
  if (!categorySlug) {
    errors.push('Category is required.');
  } else if (knownCategorySlugs && knownCategorySlugs.length > 0 && !knownCategorySlugs.includes(categorySlug)) {
    warnings.push(`Category "${categorySlug}" is not in the active category list.`);
  }

  const images = Array.isArray(product.images) ? product.images : [];
  if (images.length === 0) {
    warnings.push('No product image uploaded yet.');
  }
  if (images.length > 6) {
    errors.push('Maximum 6 images are allowed per product.');
  }
  for (let i = 0; i < images.length; i++) {
    const img = images[i];
    if (img && img.url && !isValidImageUrl(img.url)) {
      errors.push(`Image #${i + 1} uses an unsupported or unsafe URL.`);
    }
  }

  const variants = Array.isArray(product.variants) ? (product.variants as ProductVariant[]) : [];
  const variantIds = new Set<string>();
  for (const v of variants) {
    if (!v.label?.trim()) {
      errors.push('All variants must have a label.');
    }
    if (!isSafeDocumentId(v.id)) {
      errors.push(`Variant ID "${v.id}" contains invalid characters.`);
    }
    if (variantIds.has(v.id)) {
      errors.push(`Duplicate variant ID "${v.id}".`);
    }
    variantIds.add(v.id);
  }

  if (!product.supplierCost || product.supplierCost <= 0) {
    warnings.push('Private supplier cost is missing (profit reports will flag this product).');
  }
  if (product.isSampleData) {
    warnings.push('Sample/demo product — replace or archive before live marketing.');
  }

  const isArchived = Boolean(product.isArchived) || product.status === 'archived';
  const status: ProductStatus = isArchived
    ? 'archived'
    : product.status === 'inactive'
    ? 'inactive'
    : product.status === 'draft' || errors.length > 0
    ? 'draft'
    : Math.max(0, Math.round(stock)) === 0
    ? 'out_of_stock'
    : 'active';

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    status,
    availability: deriveProductAvailability(Math.max(0, Math.round(stock)), isArchived),
  };
}
