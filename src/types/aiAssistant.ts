import type {
  CategorySeason,
  PricingMarginType,
  ProductImage,
  ProductSpec,
  ProductStatus,
  ProductVariant,
} from './commerce';

export type ProductTag = 'featured' | 'bestseller' | 'new' | 'deal' | 'recommended';

/**
 * Shared types for the Admin AI Assistant.
 * Safe for both client and server imports (contains no secrets or Node-only APIs).
 */

export const MAX_ASSISTANT_ITEMS_PER_COMMAND = 10;

export interface AssistantCategorySummary {
  slug: string;
  name: string;
  nameBn?: string;
  season?: CategorySeason;
  subcategories?: string[];
}

export interface AssistantSalesSummary {
  /** Aggregate units sold per product ID (non-cancelled orders only; zero PII). */
  byProductId: Record<string, number>;
  /** Aggregate units sold per category slug (non-cancelled orders only; zero PII). */
  byCategorySlug: Record<string, number>;
}

export interface AssistantProductSnapshot {
  id: string;
  name: string;
  nameBn?: string;
  sku?: string;
  slug?: string;
  brand?: string;
  subcategory?: string;
  categorySlug: string;
  categoryName: string;
  sellingPrice: number;
  originalPrice?: number;
  supplierCost: number;
  applicableExpenses: number;
  stock: number;
  description: string;
  descriptionBn?: string;
  images: ProductImage[];
  features: string[];
  specs: ProductSpec[];
  variants: ProductVariant[];
  deliveryEstimateDhaka?: string;
  deliveryEstimateOutside?: string;
  returnWindowDays?: number;
  tags: ProductTag[];
  seoTags?: string[];
  status?: ProductStatus;
  isArchived?: boolean;
  seoTitle?: string;
  seoDescription?: string;
  canonicalUrlOverride?: string;
  primaryImageAlt?: string;
  videoUrl?: string;
  videoTitle?: string;
  externalLinkUrl?: string;
  externalLinkLabel?: string;
  supplierSku?: string;
  supplierSource?: string;
}

export interface AssistantSupplierRankBreakdown {
  seasonFit: number; // 0..35
  margin: number; // 0..30
  stock: number; // 0..20
  ownSales: number; // 0..15
}

export interface AssistantSupplierPick {
  supplierProductId: number;
  supplierSku: string;
  title: string;
  description: string;
  supplierCost: number;
  suggestedPriceFromSupplier?: number;
  suggestedSellingPrice: number | null;
  estimatedMarginBdt: number | null;
  estimatedMarginPercent: number | null;
  inStock: boolean;
  supplierStockKnown: boolean;
  supplierStockCount: number | null;
  images: ProductImage[];
  sourceCategories: string[];
  suggestedCategorySlug: string;
  suggestedCategoryName: string;
  variants: ProductVariant[];
  rankScore: number; // 0..100
  breakdown: AssistantSupplierRankBreakdown;
  ownCategoryUnitsSold: number;
  reason: string;
  missingFields: string[];
}

export interface AssistantProposedDraft {
  tempKey: string;
  source: 'supplier' | 'manual';
  supplierProductId?: number;
  product: AssistantProductSnapshot;
  spellingFixes: string[];
  warnings: string[];
  missingFields: string[];
  blockingErrorsForLive: string[];
  canPublishLive: boolean;
  marginApplied?: { type: PricingMarginType; value: number };
  supplierStockKnown?: boolean;
}

export interface AssistantFieldDiff {
  field: string;
  label: string;
  oldValue: string;
  newValue: string;
}

export interface AssistantProposedEdit {
  productId: string;
  productName: string;
  currentStatus: ProductStatus;
  before: AssistantProductSnapshot;
  after: AssistantProductSnapshot;
  diffs: AssistantFieldDiff[];
  warnings: string[];
  missingFields: string[];
  blockingErrorsForLive: string[];
  canSaveLive: boolean;
}

export interface AssistantProposedStatusChange {
  productId: string;
  productName: string;
  action: 'publish' | 'unpublish' | 'archive';
  oldStatus: ProductStatus;
  newStatus: ProductStatus;
  oldIsArchived: boolean;
  newIsArchived: boolean;
  reason: string;
  before: AssistantProductSnapshot;
  after: AssistantProductSnapshot;
  warnings: string[];
  blockingErrors: string[];
  canApply: boolean;
}

export interface AssistantStoreProductMatch {
  id: string;
  name: string;
  nameBn?: string;
  sku?: string;
  slug?: string;
  categorySlug: string;
  categoryName: string;
  sellingPrice: number;
  stock: number;
  status: ProductStatus;
  isArchived: boolean;
  imageUrl?: string;
}

export interface AssistantActionBundle {
  supplierPicks: AssistantSupplierPick[];
  importDrafts: AssistantProposedDraft[];
  createDrafts: AssistantProposedDraft[];
  edits: AssistantProposedEdit[];
  statusChanges: AssistantProposedStatusChange[];
  matchedStoreProducts: AssistantStoreProductMatch[];
  toolsUsed: string[];
  notices: string[];
}

export interface AssistantConversationTurn {
  role: 'user' | 'assistant';
  text: string;
}

export type AiProviderId =
  | 'gemini'
  | 'anthropic'
  | 'openai'
  | 'deepseek'
  | 'grok'
  | 'openrouter'
  | 'opencode'
  | 'codex'
  | 'custom';

export type AiRoutingStrategy = 'auto' | 'fastest' | 'quality' | 'manual';

export type AiTaskProfile =
  | 'assistant_fast'
  | 'assistant_reasoning'
  | 'assistant_tools'
  | 'draft_vision'
  | 'draft_copy';

export type AiProviderProtocol = 'gemini' | 'anthropic' | 'openai-compatible';

export interface AiProviderPublicStatus {
  id: AiProviderId;
  label: string;
  company: string;
  protocol: AiProviderProtocol;
  configured: boolean;
  model: string;
  supportsTools: boolean;
  supportsVision: boolean;
  isLocal: boolean;
  healthState: 'healthy' | 'degraded' | 'cooldown' | 'unconfigured';
  avgLatencyMs: number | null;
  successCount: number;
  failureCount: number;
  cooldownUntil: string | null;
  lastErrorSummary: string | null;
  missingEnvVars: string[];
  strengths: string[];
  baseUrlHost: string | null;
}

export interface AiRoutingDecisionMeta {
  providerId: AiProviderId;
  providerLabel: string;
  model: string;
  strategy: AiRoutingStrategy;
  taskProfile: AiTaskProfile;
  latencyMs: number;
  failoverAttempts: number;
  failedProviders: Array<{ id: AiProviderId; reason: string }>;
  reason: string;
}

export interface AssistantChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: string;
  bundle?: AssistantActionBundle;
  meta?: AiRoutingDecisionMeta;
  error?: boolean;
}

export type AssistantHistoryActionType =
  | 'import'
  | 'create'
  | 'edit'
  | 'publish'
  | 'unpublish'
  | 'archive';

export interface AssistantHistoryEntry {
  id: string;
  timestamp: string;
  actionType: AssistantHistoryActionType;
  productId: string;
  productName: string;
  summary: string;
  before: AssistantProductSnapshot | null;
  after: AssistantProductSnapshot;
  undone?: boolean;
  undoneAt?: string;
}
