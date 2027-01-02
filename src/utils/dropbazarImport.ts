import type { AdminProduct, Category } from '../types/commerce';
import type { DropbazarProductDto } from './dropbazarClient';
import { suggestProductCategory } from './autoCategorizer';

export type SupplierMatchReason = 'id' | 'sku' | 'title' | 'description' | 'category' | null;

export interface SupplierMatchResult {
  matches: boolean;
  matchReason: SupplierMatchReason;
  score: number;
}

const STOP_WORDS = new Set([
  'for',
  'the',
  'and',
  'with',
  'from',
  'this',
  'that',
  'your',
  'our',
  'men',
  'mens',
  'women',
  'womens',
  'product',
  'new',
  'best',
  'original',
  'quality',
  'size',
  'color',
  'pcs',
  'pack',
  'sku',
  'id',
  'এর',
  'জন্য',
  'ও',
  'এবং',
  'থেকে',
  'দিয়ে',
  'দিয়া',
  'নতুন',
  'পণ্য',
]);

/**
 * Extracts a numeric DropbazarBD product ID from inputs like:
 * "5055", "#5055", "DB-5055", "db 5055", "SKU: DB-5055".
 * Returns null for general text queries like "t-shirt 100% cotton".
 */
export function extractNumericSupplierId(rawQuery: string): string | null {
  const q = rawQuery.trim();
  if (!q) return null;
  const direct = q.match(/^(?:sku\s*[:#-]?\s*)?(?:db[-\s_]?)?#?(\d{2,10})$/i);
  return direct ? direct[1] : null;
}

/**
 * Normalizes a text value for case-insensitive matching across English and Bengali.
 */
function norm(value?: string | null): string {
  return String(value || '')
    .toLowerCase()
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Returns distinctive fallback keywords for broadening upstream API searches
 * when a multi-word title or description query returns zero upstream matches.
 */
export function extractSearchFallbackTokens(rawQuery: string, limit = 3): string[] {
  const cleaned = norm(rawQuery)
    .replace(/[^\p{L}\p{N}\s-]/gu, ' ')
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 3 && !STOP_WORDS.has(t));

  const unique: string[] = [];
  for (const token of cleaned) {
    if (!unique.includes(token)) unique.push(token);
  }
  unique.sort((a, b) => b.length - a.length);
  return unique.slice(0, Math.max(1, limit));
}

/**
 * Scores how well a DropbazarBD supplier product matches a search query across
 * Product ID, SKU (DB-XXXX), Title, Description, and Source Category names.
 */
export function matchesSupplierProductQuery(
  dp: DropbazarProductDto,
  rawQuery: string
): SupplierMatchResult {
  const q = norm(rawQuery);
  if (!q) return { matches: true, matchReason: null, score: 0 };

  const idStr = String(dp.id);
  const skuStr = `db-${idStr}`;
  const compactQ = q.replace(/^#/, '').replace(/\s+/g, '');
  if (skuStr === compactQ) {
    return { matches: true, matchReason: 'sku', score: 100 };
  }
  const numericId = extractNumericSupplierId(rawQuery);
  if (numericId && idStr === numericId) {
    return { matches: true, matchReason: 'id', score: 100 };
  }

  const titleNorm = norm(dp.title);
  const descNorm = norm(dp.description);
  const catNorm = norm((dp.categories || []).map((c) => c.name).join(' '));

  if (skuStr.includes(compactQ)) {
    return { matches: true, matchReason: 'sku', score: 95 };
  }
  if (idStr.includes(q.replace(/^#/, ''))) {
    return { matches: true, matchReason: 'id', score: 90 };
  }
  if (titleNorm.includes(q)) {
    return {
      matches: true,
      matchReason: 'title',
      score: titleNorm.startsWith(q) ? 85 : 75,
    };
  }
  if (descNorm.includes(q)) {
    return { matches: true, matchReason: 'description', score: 65 };
  }
  if (catNorm.includes(q)) {
    return { matches: true, matchReason: 'category', score: 55 };
  }

  const tokens = q.split(/\s+/).filter((t) => t.length >= 2);
  if (tokens.length > 1) {
    const combined = `${idStr} ${skuStr} ${titleNorm} ${descNorm} ${catNorm}`;
    const matchedCount = tokens.filter((t) => combined.includes(t)).length;
    if (matchedCount === tokens.length) {
      const allInTitle = tokens.every((t) => titleNorm.includes(t));
      return {
        matches: true,
        matchReason: allInTitle ? 'title' : 'description',
        score: allInTitle ? 72 : 58,
      };
    }
    if (matchedCount >= Math.ceil(tokens.length / 2)) {
      return {
        matches: true,
        matchReason: 'description',
        score: 35 + matchedCount * 5,
      };
    }
  }

  return { matches: false, matchReason: null, score: 0 };
}

/**
 * Strips HTML tags from a supplier description snippet for clean card previews.
 */
export function buildDescriptionSnippet(raw?: string | null, maxLen = 110): string {
  const plain = String(raw || '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/\s+/g, ' ')
    .trim();
  if (!plain) return '';
  return plain.length > maxLen ? `${plain.slice(0, maxLen).trim()}…` : plain;
}

/**
 * Strips common supplier SKU prefixes (e.g. "DB-5055" -> "5055") so external IDs
 * match consistently across product docs, SKUs, and supplier mapping records.
 */
export function normalizeExternalSupplierId(raw?: string | number | null): string {
  const s = String(raw ?? '').trim();
  if (!s) return '';
  const stripped = s.replace(/^db[-\s_]+/i, '').replace(/^#/, '').trim();
  return stripped || s;
}

/**
 * Builds an O(M + P) index of already-imported products for a given supplier
 * across ALL local statuses (active/live, draft, saved, inactive, out_of_stock,
 * archived / isArchived). Reusable for DropbazarBD and future suppliers.
 */
export function buildSupplierLocalProductIndex(
  products: AdminProduct[],
  mappings: Array<{
    localProductId: string;
    primarySupplierId: string;
    externalProductId?: string;
    externalSku?: string;
  }> = [],
  supplierId = 'dropbazarbd',
  extraByExternalId?: Record<string, AdminProduct>
): {
  byExternalId: Map<string, AdminProduct>;
  importedIds: Set<string>;
} {
  const productsById = new Map<string, AdminProduct>();
  const byExternalId = new Map<string, AdminProduct>();
  const importedIds = new Set<string>();

  const registerId = (rawId?: string | number | null, product?: AdminProduct) => {
    const clean = String(rawId ?? '').trim();
    if (!clean) return;
    importedIds.add(clean);
    const normalized = normalizeExternalSupplierId(clean);
    if (normalized) importedIds.add(normalized);
    if (product) {
      byExternalId.set(clean, product);
      if (normalized) byExternalId.set(normalized, product);
    }
  };

  for (const p of products) {
    productsById.set(p.id, p);

    if (p.supplierSource === supplierId && p.supplierSku) {
      registerId(p.supplierSku, p);
    }

    if (supplierId === 'dropbazarbd') {
      if (p.id.startsWith('db-')) {
        registerId(p.id.slice(3), p);
      }
      if (typeof p.sku === 'string') {
        const skuMatch = p.sku.trim().match(/^db[-\s_]?(\d+)$/i);
        if (skuMatch) registerId(skuMatch[1], p);
      }
    }
  }

  for (const m of mappings) {
    if (m.primarySupplierId !== supplierId) continue;
    const linked = productsById.get(m.localProductId);
    if (m.externalProductId) registerId(m.externalProductId, linked);
    if (m.externalSku) registerId(m.externalSku, linked);
  }

  if (extraByExternalId) {
    for (const [extId, prod] of Object.entries(extraByExternalId)) {
      registerId(extId, prod);
    }
  }

  return { byExternalId, importedIds };
}

/**
 * Builds an AdminProduct draft from a DropbazarBD API product.
 * If `targetCategorySlug` is explicitly provided (not empty / '__auto__'),
 * the product is assigned directly to that store category; otherwise Smart
 * Auto-Categorization determines the best matching category.
 */
export function buildDropbazarDraftProduct(
  dp: DropbazarProductDto,
  options: {
    categories?: Category[];
    targetCategorySlug?: string;
    nowIso?: string;
  } = {}
): {
  product: AdminProduct;
  assignedCategoryName: string;
  assignedCategoryNameBn?: string;
  usedAutoCategory: boolean;
} {
  const slugBase =
    dp.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 60) || `dropbazar-${dp.id}`;
  const sellingPrice = Math.max(
    Math.round(dp.suggested_price || dp.price * 1.25),
    Math.round(dp.price)
  );

  const uniqueGalleryUrls: string[] = [];
  for (const rawUrl of [dp.thumbnail, ...(dp.images || [])]) {
    if (typeof rawUrl !== 'string') continue;
    const clean = rawUrl.trim();
    if (!clean.startsWith('https://')) continue;
    if (!uniqueGalleryUrls.includes(clean)) uniqueGalleryUrls.push(clean);
    if (uniqueGalleryUrls.length >= 6) break;
  }

  const autoCat = suggestProductCategory({
    name: dp.title,
    description: dp.description,
    sourceCategoryNames: (dp.categories || []).map((c) => c.name).filter(Boolean),
    categories: options.categories,
  });

  const explicitSlug =
    options.targetCategorySlug && options.targetCategorySlug !== '__auto__'
      ? options.targetCategorySlug.trim()
      : '';
  const explicitCategory = explicitSlug
    ? (options.categories || []).find((c) => c.slug === explicitSlug)
    : undefined;

  const finalCategorySlug = explicitCategory ? explicitCategory.slug : autoCat.categorySlug;
  const finalCategoryName = explicitCategory ? explicitCategory.name : autoCat.categoryName;
  const finalCategoryNameBn = explicitCategory ? explicitCategory.nameBn : autoCat.categoryNameBn;
  const finalSubcategory =
    explicitCategory && explicitCategory.slug !== autoCat.categorySlug
      ? dp.categories?.[0]?.name || 'Imported'
      : autoCat.subcategory || dp.categories?.[0]?.name || 'Imported';

  const newId = `db-${dp.id}`;
  const nowIso = options.nowIso || new Date().toISOString();
  const product: AdminProduct = {
    id: newId,
    sku: `DB-${dp.id}`,
    slug: `${slugBase}-${dp.id}`,
    name: dp.title.slice(0, 180),
    categorySlug: finalCategorySlug,
    categoryName: finalCategoryName,
    subcategory: finalSubcategory,
    brand: 'BazarMart BD',
    description: (dp.description || dp.title).slice(0, 1500),
    features: ['Nationwide Cash on Delivery available across Bangladesh'],
    specs: [],
    sellingPrice,
    supplierCost: Math.round(dp.price),
    applicableExpenses: 0,
    supplierSku: String(dp.id),
    supplierSource: 'dropbazarbd',
    stock: dp.stock ? 20 : 0,
    images: uniqueGalleryUrls.map((url) => ({ url, alt: dp.title.slice(0, 120) })),
    variants: (dp.variants || []).slice(0, 16).map((v, idx) => ({
      id: `dbv-${dp.id}-${v.id ?? idx}`,
      label: String(v.size || v.label || v.attribute || `Option ${idx + 1}`).slice(0, 40),
      type: v.size ? 'size' : 'edition',
      value: String(v.size || v.label || v.attribute || v.id || idx).slice(0, 40),
      active: v.stock !== false && v.stock !== 0,
    })),
    tags: ['new'],
    deliveryEstimateDhaka: '1–2 working days',
    deliveryEstimateOutside: '3–5 working days',
    returnWindowDays: 7,
    isSampleData: false,
    isArchived: true,
    status: 'draft',
    availability: dp.stock ? 'in_stock' : 'out_of_stock',
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  return {
    product,
    assignedCategoryName: finalCategoryName,
    assignedCategoryNameBn: finalCategoryNameBn,
    usedAutoCategory: !explicitCategory,
  };
}
