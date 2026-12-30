import type { AdminProduct, ProductStatus, PublicProduct } from '../types/commerce';
import { hasSizeVariant, isSizeRequiredCategory } from './aiDraftPricing';
import { bdtToPaisa } from './money';
import { isSafeDocumentId, isValidImageUrl } from './validation';

/**
 * Pure product validation, duplicate-SKU protection, public visibility filtering,
 * and private integer-paisa profitability preview helpers (Batch 04 Sections A, C, M).
 *
 * Never fabricates missing supplier costs or courier charges.
 */

export function normalizeSku(raw: string | undefined | null): string {
  return String(raw ?? '').trim().toUpperCase();
}

export function findDuplicateSkus(
  products: Array<{ id: string; sku?: string }>
): Map<string, string[]> {
  const bySku = new Map<string, string[]>();
  for (const p of products) {
    const sku = normalizeSku(p.sku);
    if (!sku) continue;
    const list = bySku.get(sku) || [];
    list.push(p.id);
    bySku.set(sku, list);
  }
  const duplicates = new Map<string, string[]>();
  for (const [sku, ids] of bySku.entries()) {
    if (ids.length > 1) {
      duplicates.set(sku, ids);
    }
  }
  return duplicates;
}

export function isDuplicateSku(
  candidateSku: string | undefined | null,
  existingProducts: Array<{ id: string; sku?: string }>,
  excludeProductId?: string
): boolean {
  const sku = normalizeSku(candidateSku);
  if (!sku) return false;
  return existingProducts.some(
    (p) => p.id !== excludeProductId && normalizeSku(p.sku) === sku
  );
}

export const PUBLIC_VISIBLE_PRODUCT_STATUSES: ReadonlyArray<ProductStatus> = Object.freeze([
  'active',
  'out_of_stock',
]);

/**
 * Strict fail-closed public storefront filter:
 * - Always hides archived products (`isArchived === true`).
 * - Always hides missing-status legacy documents until explicitly migrated.
 * - Only exposes `active` and `out_of_stock` statuses publicly (note: `out_of_stock`
 *   products remain non-purchasable in PricingService and checkout).
 */
export function isPubliclyVisibleProduct(
  product: Pick<PublicProduct, 'isArchived' | 'status'>
): boolean {
  if (product.isArchived) return false;
  if (!product.status) return false;
  return PUBLIC_VISIBLE_PRODUCT_STATUSES.includes(product.status);
}

export interface ProductProfitPreviewPaisa {
  sellingPricePaisa: number;
  compareAtPricePaisa: number | null;
  discountPercent: number | null;
  supplierCostPaisa: number | null;
  applicableExpensesPaisa: number;
  estimatedCourierCostPaisa: number | null;
  totalKnownCostPaisa: number | null;
  estimatedProfitPaisa: number | null;
  marginPercent: number | null;
  hasMissingCost: boolean;
  isBelowCost: boolean;
  compareAtInvalid: boolean;
}

/**
 * Integer-paisa admin profitability preview.
 * Keep strictly inside admin-only UI; never expose cost fields on public storefront pages.
 */
export function calculateProductProfitPreviewPaisa(params: {
  sellingPriceBdt: number;
  originalPriceBdt?: number | null;
  supplierCostBdt?: number | null;
  applicableExpensesBdt?: number | null;
  estimatedCourierCostBdt?: number | null;
}): ProductProfitPreviewPaisa {
  const sellingPricePaisa =
    Number.isFinite(params.sellingPriceBdt) && params.sellingPriceBdt > 0
      ? bdtToPaisa(params.sellingPriceBdt)
      : 0;

  const hasCompareAt =
    typeof params.originalPriceBdt === 'number' &&
    Number.isFinite(params.originalPriceBdt) &&
    params.originalPriceBdt > 0;
  const compareAtPricePaisa = hasCompareAt ? bdtToPaisa(params.originalPriceBdt!) : null;
  const compareAtInvalid =
    compareAtPricePaisa !== null && sellingPricePaisa > 0 && compareAtPricePaisa < sellingPricePaisa;

  const discountPercent =
    compareAtPricePaisa !== null && sellingPricePaisa > 0 && compareAtPricePaisa > sellingPricePaisa
      ? Math.round(((compareAtPricePaisa - sellingPricePaisa) / compareAtPricePaisa) * 100)
      : null;

  const hasSupplierCost =
    typeof params.supplierCostBdt === 'number' &&
    Number.isFinite(params.supplierCostBdt) &&
    params.supplierCostBdt > 0;
  const supplierCostPaisa = hasSupplierCost ? bdtToPaisa(params.supplierCostBdt!) : null;

  const applicableExpensesPaisa =
    typeof params.applicableExpensesBdt === 'number' &&
    Number.isFinite(params.applicableExpensesBdt) &&
    params.applicableExpensesBdt > 0
      ? bdtToPaisa(params.applicableExpensesBdt)
      : 0;

  const hasCourier =
    typeof params.estimatedCourierCostBdt === 'number' &&
    Number.isFinite(params.estimatedCourierCostBdt) &&
    params.estimatedCourierCostBdt > 0;
  const estimatedCourierCostPaisa = hasCourier
    ? bdtToPaisa(params.estimatedCourierCostBdt!)
    : null;

  if (supplierCostPaisa === null) {
    return {
      sellingPricePaisa,
      compareAtPricePaisa,
      discountPercent,
      supplierCostPaisa: null,
      applicableExpensesPaisa,
      estimatedCourierCostPaisa,
      totalKnownCostPaisa: null,
      estimatedProfitPaisa: null,
      marginPercent: null,
      hasMissingCost: true,
      isBelowCost: false,
      compareAtInvalid,
    };
  }

  // Note: Courier cost is tracked separately from product unit margin unless explicitly included
  // in applicableExpenses so customers paying courier fees never double-count cost.
  const totalKnownCostPaisa = supplierCostPaisa + applicableExpensesPaisa;
  const estimatedProfitPaisa = sellingPricePaisa - totalKnownCostPaisa;
  const marginPercent =
    sellingPricePaisa > 0
      ? Math.round((estimatedProfitPaisa / sellingPricePaisa) * 1000) / 10
      : null;

  return {
    sellingPricePaisa,
    compareAtPricePaisa,
    discountPercent,
    supplierCostPaisa,
    applicableExpensesPaisa,
    estimatedCourierCostPaisa,
    totalKnownCostPaisa,
    estimatedProfitPaisa,
    marginPercent,
    hasMissingCost: false,
    isBelowCost: sellingPricePaisa > 0 && estimatedProfitPaisa < 0,
    compareAtInvalid,
  };
}

export interface PublishValidationResult {
  canPublish: boolean;
  blockingErrors: string[];
  warnings: string[];
  recommendedStatus: ProductStatus;
}

/**
 * Onboarding / Publish readiness gate (Batch 04 Section M).
 * Blocks publishing incomplete, duplicate-SKU, or invalid-pricing products while keeping
 * draft saving permitted.
 */
export function validateProductForPublish(
  draft: Partial<AdminProduct>,
  existingProducts: Array<{ id: string; sku?: string }> = [],
  options?: {
    excludeProductId?: string;
    requireImageForPublish?: boolean;
    validCategorySlugs?: string[];
    requireSizesForApparel?: boolean;
  }
): PublishValidationResult {
  const blockingErrors: string[] = [];
  const warnings: string[] = [];

  const name = String(draft.name || '').trim();
  if (name.length < 2 || name.length > 180) {
    blockingErrors.push('Product name must be 2–180 characters.');
  }

  const sellingPrice = Number(draft.sellingPrice);
  if (!Number.isFinite(sellingPrice) || sellingPrice <= 0) {
    blockingErrors.push('Selling price must be greater than zero.');
  }

  if (
    draft.originalPrice !== undefined &&
    draft.originalPrice !== null &&
    Number(draft.originalPrice) > 0 &&
    Number(draft.originalPrice) < sellingPrice
  ) {
    blockingErrors.push('Compare-at (original) price cannot be lower than selling price.');
  }

  const stock = Number(draft.stock ?? 0);
  if (!Number.isInteger(stock) || stock < 0) {
    blockingErrors.push('Stock quantity must be a non-negative integer.');
  }

  const categorySlug = String(draft.categorySlug || '').trim();
  if (!categorySlug) {
    blockingErrors.push('Select a product category before publishing.');
  } else if (
    Array.isArray(options?.validCategorySlugs) &&
    options.validCategorySlugs.length > 0 &&
    !options.validCategorySlugs.includes(categorySlug)
  ) {
    blockingErrors.push(
      `Category "${categorySlug}" does not exist. Choose one of the existing store categories.`
    );
  }

  const sku = normalizeSku(draft.sku);
  if (sku && isDuplicateSku(sku, existingProducts, options?.excludeProductId ?? draft.id)) {
    blockingErrors.push(`Duplicate SKU "${sku}" is already used by another product.`);
  }
  if (!sku) {
    warnings.push('No SKU entered — a fallback SKU will be generated automatically.');
  }

  const description = String(draft.description || '').trim();
  if (description.length < 10) {
    blockingErrors.push('Add a meaningful product description (at least 10 characters) before publishing.');
  }

  const images = Array.isArray(draft.images) ? draft.images.filter((i) => i && i.url?.trim()) : [];
  if (images.length > 6) {
    blockingErrors.push('Maximum 6 images are allowed per product.');
  }
  for (let i = 0; i < images.length; i++) {
    if (!isValidImageUrl(images[i].url)) {
      blockingErrors.push(`Image #${i + 1} uses an unsupported or unsafe URL.`);
    }
  }
  if (images.length === 0) {
    if (options?.requireImageForPublish !== false) {
      blockingErrors.push('Upload or link at least 1 valid product image before publishing.');
    } else {
      warnings.push('No product image uploaded yet.');
    }
  }

  const variants = Array.isArray(draft.variants) ? draft.variants : [];
  const seenVariantIds = new Set<string>();
  for (const v of variants) {
    if (!v.label?.trim()) {
      blockingErrors.push('All variants must have a label.');
    }
    if (!isSafeDocumentId(v.id)) {
      blockingErrors.push(`Variant ID "${v.id}" contains invalid characters.`);
    }
    if (seenVariantIds.has(v.id)) {
      blockingErrors.push(`Duplicate variant ID "${v.id}".`);
    }
    seenVariantIds.add(v.id);
  }

  if (
    options?.requireSizesForApparel &&
    isSizeRequiredCategory(categorySlug, draft.categoryName) &&
    !hasSizeVariant(variants)
  ) {
    blockingErrors.push(
      'This category requires at least one size variant before going live. Add real sizes manually or from supplier data.'
    );
  }

  const profitPreview = calculateProductProfitPreviewPaisa({
    sellingPriceBdt: sellingPrice,
    originalPriceBdt: draft.originalPrice,
    supplierCostBdt: draft.supplierCost,
    applicableExpensesBdt: draft.applicableExpenses,
  });
  if (profitPreview.hasMissingCost) {
    warnings.push('Private supplier cost is missing (profit reports will flag this product honestly).');
  } else if (profitPreview.isBelowCost) {
    warnings.push('Selling price is below combined supplier cost + expenses (negative margin).');
  }

  if (stock === 0) {
    warnings.push('Stock is 0 — product will appear as Out of Stock until restocked.');
  }

  const isArchived = Boolean(draft.isArchived) || draft.status === 'archived';
  const recommendedStatus: ProductStatus = isArchived
    ? 'archived'
    : draft.status === 'inactive'
      ? 'inactive'
      : blockingErrors.length > 0
        ? 'draft'
        : stock === 0
          ? 'out_of_stock'
          : 'active';

  return {
    canPublish: blockingErrors.length === 0,
    blockingErrors,
    warnings,
    recommendedStatus,
  };
}
