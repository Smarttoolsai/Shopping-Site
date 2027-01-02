import { auth } from '../firebase';
import type {
  AiProviderId,
  AiProviderPublicStatus,
  AiRoutingDecisionMeta,
  AiRoutingStrategy,
  AssistantActionBundle,
  AssistantCategorySummary,
  AssistantConversationTurn,
  AssistantHistoryEntry,
  AssistantProductSnapshot,
  AssistantSalesSummary,
} from '../types/aiAssistant';
import { MAX_ASSISTANT_ITEMS_PER_COMMAND } from '../types/aiAssistant';
import type { AdminProduct, Category, Order, PricingMarginType } from '../types/commerce';
import { toCanonicalOrderStatus } from './orderLifecycle';

const HISTORY_STORAGE_KEY = 'bazarmart_ai_assistant_history_v1';
const ROUTING_PREF_STORAGE_KEY = 'bazarmart_ai_routing_pref_v1';
const MAX_HISTORY_ENTRIES = 50;

export interface AiRoutingPreference {
  strategy: AiRoutingStrategy;
  preferredProvider?: AiProviderId;
}

export interface AiProvidersStatusResponse {
  providers: AiProviderPublicStatus[];
  configuredCount: number;
  totalCount: number;
  autoFailoverEnabled: boolean;
}

export function loadAiRoutingPreference(): AiRoutingPreference {
  if (typeof window === 'undefined') return { strategy: 'auto' };
  try {
    const raw = window.localStorage.getItem(ROUTING_PREF_STORAGE_KEY);
    if (!raw) return { strategy: 'auto' };
    const parsed = JSON.parse(raw) as Partial<AiRoutingPreference>;
    const strategy: AiRoutingStrategy =
      parsed.strategy === 'fastest' ||
      parsed.strategy === 'quality' ||
      parsed.strategy === 'manual'
        ? parsed.strategy
        : 'auto';
    return {
      strategy,
      preferredProvider: typeof parsed.preferredProvider === 'string' ? parsed.preferredProvider : undefined,
    };
  } catch {
    return { strategy: 'auto' };
  }
}

export function saveAiRoutingPreference(pref: AiRoutingPreference): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(ROUTING_PREF_STORAGE_KEY, JSON.stringify(pref));
  } catch {
    // Ignore storage quota errors
  }
}

export async function fetchAiProvidersStatus(): Promise<AiProvidersStatusResponse> {
  const token = await getAdminToken();
  const res = await fetch('/api/admin/ai-assistant?action=providers', {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });
  const json = (await res.json().catch(() => ({}))) as Partial<AiProvidersStatusResponse> & {
    error?: { message?: string };
  };
  if (!res.ok || !Array.isArray(json.providers)) {
    throw new Error(json.error?.message || `Failed to load AI providers (HTTP ${res.status}).`);
  }
  return {
    providers: json.providers,
    configuredCount: Number(json.configuredCount ?? json.providers.filter((p) => p.configured).length),
    totalCount: Number(json.totalCount ?? json.providers.length),
    autoFailoverEnabled: Boolean(json.autoFailoverEnabled),
  };
}

export function toAssistantProductSnapshot(p: AdminProduct): AssistantProductSnapshot {
  return {
    id: p.id,
    name: p.name || '',
    ...(p.nameBn ? { nameBn: p.nameBn } : {}),
    ...(p.sku ? { sku: p.sku } : {}),
    ...(p.slug ? { slug: p.slug } : {}),
    ...(p.brand ? { brand: p.brand } : {}),
    ...(p.subcategory ? { subcategory: p.subcategory } : {}),
    categorySlug: p.categorySlug || '',
    categoryName: p.categoryName || '',
    sellingPrice: Number(p.sellingPrice || 0),
    ...(typeof p.originalPrice === 'number' && p.originalPrice > 0
      ? { originalPrice: p.originalPrice }
      : {}),
    supplierCost: Number(p.supplierCost || 0),
    applicableExpenses: Number(p.applicableExpenses || 0),
    stock: Number(p.stock || 0),
    description: p.description || '',
    ...(p.descriptionBn ? { descriptionBn: p.descriptionBn } : {}),
    images: Array.isArray(p.images) ? p.images.slice(0, 6) : [],
    features: Array.isArray(p.features) ? p.features.slice(0, 12) : [],
    specs: Array.isArray(p.specs) ? p.specs.slice(0, 20) : [],
    variants: Array.isArray(p.variants) ? p.variants.slice(0, 16) : [],
    ...(p.deliveryEstimateDhaka ? { deliveryEstimateDhaka: p.deliveryEstimateDhaka } : {}),
    ...(p.deliveryEstimateOutside ? { deliveryEstimateOutside: p.deliveryEstimateOutside } : {}),
    ...(typeof p.returnWindowDays === 'number' ? { returnWindowDays: p.returnWindowDays } : {}),
    tags: Array.isArray(p.tags) ? p.tags.slice(0, 5) : [],
    ...(Array.isArray(p.seoTags) ? { seoTags: p.seoTags.slice(0, 12) } : {}),
    status: p.status || 'draft',
    isArchived: Boolean(p.isArchived) || p.status === 'archived',
    ...(p.seoTitle ? { seoTitle: p.seoTitle } : {}),
    ...(p.seoDescription ? { seoDescription: p.seoDescription } : {}),
    ...(p.canonicalUrlOverride ? { canonicalUrlOverride: p.canonicalUrlOverride } : {}),
    ...(p.primaryImageAlt ? { primaryImageAlt: p.primaryImageAlt } : {}),
    ...(p.videoUrl ? { videoUrl: p.videoUrl } : {}),
    ...(p.videoTitle ? { videoTitle: p.videoTitle } : {}),
    ...(p.externalLinkUrl ? { externalLinkUrl: p.externalLinkUrl } : {}),
    ...(p.externalLinkLabel ? { externalLinkLabel: p.externalLinkLabel } : {}),
    ...(p.supplierSku ? { supplierSku: p.supplierSku } : {}),
    ...(p.supplierSource ? { supplierSource: p.supplierSource } : {}),
  };
}

/**
 * Converts a snapshot into the exact payload shape expected by existing `adminSaveProduct`.
 */
export function snapshotToAdminSaveInput(snap: AssistantProductSnapshot) {
  return {
    id: snap.id,
    name: snap.name,
    nameBn: snap.nameBn,
    sku: snap.sku,
    slug: snap.slug,
    brand: snap.brand,
    subcategory: snap.subcategory,
    categorySlug: snap.categorySlug,
    categoryName: snap.categoryName,
    sellingPrice: snap.sellingPrice,
    originalPrice: snap.originalPrice,
    supplierCost: snap.supplierCost,
    applicableExpenses: snap.applicableExpenses,
    stock: snap.stock,
    description: snap.description,
    descriptionBn: snap.descriptionBn,
    images: snap.images,
    features: snap.features,
    specs: snap.specs,
    variants: snap.variants,
    deliveryEstimateDhaka: snap.deliveryEstimateDhaka,
    deliveryEstimateOutside: snap.deliveryEstimateOutside,
    returnWindowDays: snap.returnWindowDays,
    tags: snap.tags,
    seoTags: snap.seoTags,
    status: snap.status || 'draft',
    isArchived: Boolean(snap.isArchived) || snap.status === 'archived',
    seoTitle: snap.seoTitle,
    seoDescription: snap.seoDescription,
    canonicalUrlOverride: snap.canonicalUrlOverride,
    primaryImageAlt: snap.primaryImageAlt,
    videoUrl: snap.videoUrl,
    videoTitle: snap.videoTitle,
    externalLinkUrl: snap.externalLinkUrl,
    externalLinkLabel: snap.externalLinkLabel,
    supplierSku: snap.supplierSku,
    supplierSource: snap.supplierSource,
  };
}

export function serializeCategoriesForAssistant(categories: Category[]): AssistantCategorySummary[] {
  return categories
    .filter((c) => !c.isArchived && c.slug !== 'ebooks')
    .map((c) => ({
      slug: c.slug,
      name: c.name,
      ...(c.nameBn ? { nameBn: c.nameBn } : {}),
      ...(c.season ? { season: c.season } : {}),
      ...(Array.isArray(c.subcategories) && c.subcategories.length > 0
        ? { subcategories: c.subcategories.slice(0, 20) }
        : {}),
    }));
}

/**
 * Computes strictly aggregate unit sales counts per product and category
 * from non-cancelled orders. Zero customer PII, order IDs, or payment details are exported.
 */
export function computeAggregateSalesSummary(
  orders: Order[],
  products: AdminProduct[]
): AssistantSalesSummary {
  const categoryByProductId = new Map<string, string>();
  for (const p of products) {
    if (p.id && p.categorySlug) {
      categoryByProductId.set(p.id, p.categorySlug);
    }
  }
  const byProductId: Record<string, number> = {};
  const byCategorySlug: Record<string, number> = {};

  for (const order of orders) {
    const canonical = toCanonicalOrderStatus(order.status);
    if (canonical === 'cancelled' || canonical === 'returned') continue;
    for (const item of order.items || []) {
      const qty = Math.max(0, Math.round(Number(item.quantity || 0)));
      if (!qty || !item.productId) continue;
      byProductId[item.productId] = (byProductId[item.productId] || 0) + qty;
      const catSlug = categoryByProductId.get(item.productId);
      if (catSlug) {
        byCategorySlug[catSlug] = (byCategorySlug[catSlug] || 0) + qty;
      }
    }
  }
  return { byProductId, byCategorySlug };
}

async function getAdminToken(): Promise<string> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Please sign in as an admin to use the AI Assistant.');
  }
  return user.getIdToken();
}

export async function sendAiAssistantMessage(params: {
  message: string;
  history: AssistantConversationTurn[];
  categories: Category[];
  products: AdminProduct[];
  salesSummary: AssistantSalesSummary;
  margin: { type: PricingMarginType; value: number };
  routingStrategy?: AiRoutingStrategy;
  preferredProvider?: AiProviderId;
  focusedProduct?: AssistantProductSnapshot;
  focusedProductIssues?: string[];
}): Promise<{ reply: string; bundle: AssistantActionBundle; meta?: AiRoutingDecisionMeta }> {
  const token = await getAdminToken();
  const res = await fetch('/api/admin/ai-assistant', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      message: params.message,
      history: params.history.slice(-10),
      categories: serializeCategoriesForAssistant(params.categories),
      storeProducts: params.products.slice(0, 500).map(toAssistantProductSnapshot),
      salesSummary: params.salesSummary,
      margin: params.margin,
      routingStrategy: params.routingStrategy || 'auto',
      ...(params.preferredProvider ? { preferredProvider: params.preferredProvider } : {}),
      ...(params.focusedProduct ? { focusedProduct: params.focusedProduct } : {}),
      ...(params.focusedProductIssues && params.focusedProductIssues.length > 0
        ? { focusedProductIssues: params.focusedProductIssues.slice(0, 12) }
        : {}),
    }),
  });

  const json = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    reply?: string;
    bundle?: AssistantActionBundle;
    meta?: AiRoutingDecisionMeta;
    error?: { message?: string };
  };

  if (!res.ok || !json.bundle) {
    const fallbackMsg =
      !json.error?.message && res.status >= 500
        ? `AI Assistant server error (HTTP ${res.status}). Check server deployment logs and AI API key environment variables.`
        : `AI Assistant request failed (HTTP ${res.status}).`;
    throw new Error(json.error?.message || fallbackMsg);
  }
  return {
    reply: json.reply || '',
    bundle: json.bundle,
    meta: json.meta,
  };
}

export async function sendProductEditorAiMessage(params: {
  message: string;
  history: AssistantConversationTurn[];
  categories: Category[];
  focusedProduct: AssistantProductSnapshot;
  focusedProductIssues?: string[];
  existingProducts: AdminProduct[];
  margin: { type: PricingMarginType; value: number };
  routingStrategy?: AiRoutingStrategy;
  preferredProvider?: AiProviderId;
}): Promise<{ reply: string; bundle: AssistantActionBundle; meta?: AiRoutingDecisionMeta }> {
  return sendAiAssistantMessage({
    message: params.message,
    history: params.history,
    categories: params.categories,
    products: params.existingProducts.filter((p) => p.id !== params.focusedProduct.id).slice(0, 200),
    salesSummary: { byProductId: {}, byCategorySlug: {} },
    margin: params.margin,
    routingStrategy: params.routingStrategy,
    preferredProvider: params.preferredProvider,
    focusedProduct: params.focusedProduct,
    focusedProductIssues: params.focusedProductIssues,
  });
}

export async function prepareSupplierImportsViaAssistant(params: {
  supplierProductIds: number[];
  categorySlug?: string;
  categories: Category[];
  products: AdminProduct[];
  salesSummary: AssistantSalesSummary;
  margin: { type: PricingMarginType; value: number };
}): Promise<{ reply: string; bundle: AssistantActionBundle }> {
  if (params.supplierProductIds.length === 0) {
    throw new Error('Select at least 1 supplier product to import.');
  }
  if (params.supplierProductIds.length > MAX_ASSISTANT_ITEMS_PER_COMMAND) {
    throw new Error(`Maximum ${MAX_ASSISTANT_ITEMS_PER_COMMAND} products can be imported at once.`);
  }
  const token = await getAdminToken();
  const res = await fetch('/api/admin/ai-assistant', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      directAction: 'prepare_imports',
      supplierProductIds: params.supplierProductIds,
      ...(params.categorySlug ? { categorySlug: params.categorySlug } : {}),
      categories: serializeCategoriesForAssistant(params.categories),
      storeProducts: params.products.slice(0, 500).map(toAssistantProductSnapshot),
      salesSummary: params.salesSummary,
      margin: params.margin,
    }),
  });

  const json = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    reply?: string;
    bundle?: AssistantActionBundle;
    error?: { message?: string };
  };

  if (!res.ok || !json.bundle) {
    throw new Error(json.error?.message || `Import preparation failed (HTTP ${res.status}).`);
  }
  return {
    reply: json.reply || '',
    bundle: json.bundle,
  };
}

// ---------------------------------------------------------------------------
// Edit history with undo (browser localStorage, capped at 50 entries)
// ---------------------------------------------------------------------------

export function loadAiAssistantHistory(): AssistantHistoryEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as AssistantHistoryEntry[]).slice(0, MAX_HISTORY_ENTRIES) : [];
  } catch {
    return [];
  }
}

export function saveAiAssistantHistory(entries: AssistantHistoryEntry[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      HISTORY_STORAGE_KEY,
      JSON.stringify(entries.slice(0, MAX_HISTORY_ENTRIES))
    );
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function appendAiAssistantHistory(
  entry: Omit<AssistantHistoryEntry, 'id' | 'timestamp'>
): AssistantHistoryEntry[] {
  const existing = loadAiAssistantHistory();
  const next: AssistantHistoryEntry[] = [
    {
      ...entry,
      id: `hist-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: new Date().toISOString(),
    },
    ...existing,
  ].slice(0, MAX_HISTORY_ENTRIES);
  saveAiAssistantHistory(next);
  return next;
}

export function markAiAssistantHistoryUndone(entryId: string): AssistantHistoryEntry[] {
  const existing = loadAiAssistantHistory();
  const next = existing.map((item) =>
    item.id === entryId
      ? { ...item, undone: true, undoneAt: new Date().toISOString() }
      : item
  );
  saveAiAssistantHistory(next);
  return next;
}
