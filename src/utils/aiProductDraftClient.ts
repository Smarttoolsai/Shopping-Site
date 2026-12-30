import { auth } from '../firebase';
import type { AiRoutingDecisionMeta } from '../types/aiAssistant';
import type { AdminProduct, Category, PricingMarginType } from '../types/commerce';

export interface AiDraftResultPayload {
  id?: string;
  ok: boolean;
  error?: string;
  nameEn?: string;
  nameBn?: string;
  descriptionEn?: string;
  descriptionBn?: string;
  seoTitle?: string;
  seoDescription?: string;
  slug?: string;
  seoTags?: string[];
  categorySlug?: string;
  categoryName?: string;
  spellingFixes?: string[];
  warnings?: string[];
  suggestedSellingPrice?: number | null;
  marginApplied?: { type: PricingMarginType; value: number };
  aiMeta?: AiRoutingDecisionMeta;
}

function serializeProductForAi(product: Partial<AdminProduct>) {
  return {
    id: product.id || undefined,
    name: product.name || '',
    description: product.description || '',
    categorySlug: product.categorySlug || '',
    categoryName: product.categoryName || '',
    brand: product.brand || '',
    features: Array.isArray(product.features) ? product.features.slice(0, 12) : [],
    specs: Array.isArray(product.specs) ? product.specs.slice(0, 20) : [],
    variants: Array.isArray(product.variants) ? product.variants.slice(0, 16) : [],
    images: Array.isArray(product.images)
      ? product.images
          .filter((i) => i && i.url && /^https:\/\//i.test(i.url.trim()))
          .slice(0, 4)
          .map((i) => ({ url: i.url.trim(), alt: i.alt || '' }))
      : [],
    supplierCost:
      typeof product.supplierCost === 'number' &&
      Number.isFinite(product.supplierCost) &&
      product.supplierCost > 0
        ? product.supplierCost
        : null,
    stock: typeof product.stock === 'number' ? product.stock : 0,
  };
}

function serializeCategories(categories: Category[]) {
  return categories
    .filter((c) => !c.isArchived && c.slug !== 'ebooks')
    .map((c) => ({
      slug: c.slug,
      name: c.name,
      ...(c.nameBn ? { nameBn: c.nameBn } : {}),
    }));
}

async function getAdminIdToken(): Promise<string> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Please sign in as an admin to use AI draft generation.');
  }
  return user.getIdToken();
}

export async function generateSingleAiProductDraft(params: {
  product: Partial<AdminProduct>;
  categories: Category[];
  margin: { type: PricingMarginType; value: number };
}): Promise<AiDraftResultPayload> {
  const token = await getAdminIdToken();
  const res = await fetch('/api/admin/ai-product-draft', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      product: serializeProductForAi(params.product),
      categories: serializeCategories(params.categories),
      margin: params.margin,
    }),
  });

  const json = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    result?: AiDraftResultPayload;
    error?: { message?: string };
  };

  if (!res.ok || !json.result) {
    throw new Error(json.error?.message || `AI generation failed (HTTP ${res.status}).`);
  }
  return json.result;
}

export async function generateBulkAiProductDrafts(params: {
  products: AdminProduct[];
  categories: Category[];
  margin: { type: PricingMarginType; value: number };
}): Promise<AiDraftResultPayload[]> {
  if (params.products.length === 0) {
    throw new Error('Select at least 1 draft product.');
  }
  if (params.products.length > 10) {
    throw new Error('Maximum 10 draft products can be generated at a time.');
  }

  const token = await getAdminIdToken();
  const res = await fetch('/api/admin/ai-product-draft', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      items: params.products.map(serializeProductForAi),
      categories: serializeCategories(params.categories),
      margin: params.margin,
    }),
  });

  const json = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    results?: AiDraftResultPayload[];
    error?: { message?: string };
  };

  if (!res.ok || !Array.isArray(json.results)) {
    throw new Error(json.error?.message || `Bulk AI generation failed (HTTP ${res.status}).`);
  }
  return json.results;
}
