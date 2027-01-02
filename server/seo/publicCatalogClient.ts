import fs from 'node:fs';
import path from 'node:path';
import type { BlogPost, Category, ProductImage, ProductSpec, ProductVariant, PublicProduct } from '../../src/types/commerce';
import type {
  DealCampaign,
  PublicCollection,
  PublicDealCampaign,
  StoreCollection,
} from '../../src/types/merchandising';
import {
  isCampaignPubliclyActive,
  isCollectionPubliclyVisible,
  sanitizePublicCollection,
  sanitizePublicDealCampaign,
} from '../../src/utils/merchandising';
import { isPubliclyVisibleProduct } from '../../src/utils/productValidation';
import { mergeCategoriesWithCatalog } from '../../src/config/categoryCatalog';
import { mergeBlogPostsWithBuiltIns } from '../../src/config/builtInBlogPosts';

/**
 * Unauthenticated, zero-privilege public catalog loader using the Firestore REST API.
 *
 * Security model:
 * - Reads ONLY publicly readable collections allowed by firestore.rules:
 *     /products  (filtered to isArchived == false && status in ['active', 'out_of_stock'])
 *     /categories (filtered to isArchived == false)
 *     /blogPosts  (filtered to published == true)
 * - Requires ZERO Admin SDK credentials and ZERO service-account private keys.
 * - Cannot access /productCosts, /orders, /users, /admins, or /settings/private.
 * - Applies explicit field allowlisting so supplierCost/applicableExpenses/supplierSku/
 *   supplierSource or any unexpected private fields are NEVER returned.
 * - Never silently falls back from the named database to `(default)`.
 * - Supports FIRESTORE_EMULATOR_HOST for isolated local emulator E2E testing.
 */

const DEFAULT_CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutes — avoids exhausting Firestore free-tier daily read units
const QUOTA_BACKOFF_MS = 5 * 60 * 1000;
const DEFAULT_TIMEOUT_MS = 5_000;

export interface PublicCatalogSnapshot {
  products: PublicProduct[];
  categories: Category[];
  blogPosts: BlogPost[];
  collections?: StoreCollection[];
  campaigns?: DealCampaign[];
  fetchedAt: number;
  source: 'firestore-rest' | 'emulator-rest' | 'custom';
}

export interface PublicCatalogLoader {
  loadCatalog(options?: { bypassCache?: boolean }): Promise<PublicCatalogSnapshot>;
  getProductBySlugOrId?(slugOrId: string, options?: { bypassCache?: boolean }): Promise<PublicProduct | null>;
}

export class CatalogUnavailableError extends Error {
  public readonly statusCode?: number;
  constructor(message: string, statusCode?: number) {
    super(message);
    this.name = 'CatalogUnavailableError';
    this.statusCode = statusCode;
  }
}

interface FirestoreTarget {
  projectId: string;
  databaseId: string;
  emulatorHost?: string;
}

type FirestoreValue = {
  nullValue?: null;
  booleanValue?: boolean;
  integerValue?: string;
  doubleValue?: number;
  timestampValue?: string;
  stringValue?: string;
  arrayValue?: { values?: FirestoreValue[] };
  mapValue?: { fields?: Record<string, FirestoreValue> };
};

interface FirestoreDocument {
  name?: string;
  fields?: Record<string, FirestoreValue>;
  updateTime?: string;
  createTime?: string;
}

function decodeFirestoreValue(val: FirestoreValue | undefined): unknown {
  if (!val) return undefined;
  if ('stringValue' in val) return val.stringValue;
  if ('booleanValue' in val) return val.booleanValue;
  if ('integerValue' in val) return Number(val.integerValue);
  if ('doubleValue' in val) return Number(val.doubleValue);
  if ('timestampValue' in val) return val.timestampValue;
  if ('nullValue' in val) return null;
  if ('arrayValue' in val) {
    return (val.arrayValue?.values || []).map((entry) => decodeFirestoreValue(entry));
  }
  if ('mapValue' in val) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val.mapValue?.fields || {})) {
      out[k] = decodeFirestoreValue(v);
    }
    return out;
  }
  return undefined;
}

function decodeFirestoreFields(fields?: Record<string, FirestoreValue>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (!fields) return out;
  for (const [k, v] of Object.entries(fields)) {
    out[k] = decodeFirestoreValue(v);
  }
  return out;
}

function extractDocId(docName?: string): string {
  if (!docName) return '';
  const idx = docName.lastIndexOf('/');
  return idx >= 0 ? docName.slice(idx + 1) : docName;
}

export function isSafePublicImageUrl(raw: unknown): boolean {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 600 || trimmed.includes('..')) return false;
  if (trimmed.startsWith('https://')) return true;
  if (/^\/(assets|src\/assets)\/[a-zA-Z0-9_\-./]+$/.test(trimmed)) return true;
  return false;
}

/**
 * Explicit allowlist sanitizer for public product SEO/HTML/sitemap/feed rendering.
 * Private fields (supplierCost, applicableExpenses, supplierSku, supplierSource,
 * margins, customer PII, admin fields) are strictly excluded.
 */
export function sanitizePublicProduct(id: string, raw: Record<string, unknown>): PublicProduct | null {
  if (!id || typeof raw !== 'object') return null;

  const images: ProductImage[] = Array.isArray(raw.images)
    ? raw.images
        .filter((img): img is Record<string, unknown> => Boolean(img && typeof img === 'object'))
        .filter((img) => isSafePublicImageUrl(img.url))
        .slice(0, 6)
        .map((img) => ({
          url: String(img.url).trim(),
          alt: typeof img.alt === 'string' ? img.alt.trim().slice(0, 160) : String(raw.name || ''),
          ...(typeof img.caption === 'string' ? { caption: img.caption.trim().slice(0, 160) } : {}),
        }))
    : [];

  const specs: ProductSpec[] = Array.isArray(raw.specs)
    ? raw.specs
        .filter((s): s is Record<string, unknown> => Boolean(s && typeof s === 'object'))
        .slice(0, 20)
        .map((s) => ({
          label: String(s.label || '').trim().slice(0, 60),
          value: String(s.value || '').trim().slice(0, 140),
        }))
        .filter((s) => s.label && s.value)
    : [];

  const variants: ProductVariant[] = Array.isArray(raw.variants)
    ? raw.variants
        .filter((v): v is Record<string, unknown> => Boolean(v && typeof v === 'object'))
        .slice(0, 16)
        .map((v, idx): ProductVariant => {
          const vType: ProductVariant['type'] =
            v.type === 'size' ? 'size' : v.type === 'edition' ? 'edition' : 'color';
          return {
            id: String(v.id || `var-${idx + 1}`).slice(0, 64),
            label: String(v.label || '').trim().slice(0, 60),
            type: vType,
            value: String(v.value || v.label || '').trim().slice(0, 60),
            ...(typeof v.hex === 'string' && /^#[0-9a-fA-F]{6}$/.test(v.hex.trim())
              ? { hex: v.hex.trim() }
              : {}),
          };
        })
        .filter((v) => v.label)
    : [];

  const status =
    typeof raw.status === 'string' &&
    ['draft', 'active', 'inactive', 'out_of_stock', 'archived'].includes(raw.status)
      ? (raw.status as PublicProduct['status'])
      : undefined;

  const availability =
    typeof raw.availability === 'string' &&
    ['in_stock', 'low_stock', 'out_of_stock', 'manual_check'].includes(raw.availability)
      ? (raw.availability as PublicProduct['availability'])
      : undefined;

  const sellingPrice = Number(raw.sellingPrice);
  const product: PublicProduct = {
    id,
    // Intentionally never expose private/internal SKU values in public SEO responses.
    sku: '',
    slug: typeof raw.slug === 'string' && raw.slug.trim() ? raw.slug.trim() : id,
    name: typeof raw.name === 'string' ? raw.name.trim() : '',
    categorySlug: typeof raw.categorySlug === 'string' ? raw.categorySlug.trim() : '',
    categoryName: typeof raw.categoryName === 'string' ? raw.categoryName.trim() : '',
    subcategory: typeof raw.subcategory === 'string' ? raw.subcategory.trim() : '',
    brand: typeof raw.brand === 'string' ? raw.brand.trim() : '',
    description: typeof raw.description === 'string' ? raw.description.trim() : '',
    features: Array.isArray(raw.features)
      ? raw.features.map((f) => String(f || '').trim()).filter(Boolean).slice(0, 12)
      : [],
    specs,
    sellingPrice: Number.isFinite(sellingPrice) ? sellingPrice : 0,
    ...(typeof raw.originalPrice === 'number' && raw.originalPrice > 0
      ? { originalPrice: raw.originalPrice }
      : {}),
    stock: Math.max(0, Number.isFinite(Number(raw.stock)) ? Number(raw.stock) : 0),
    images,
    variants,
    tags: Array.isArray(raw.tags)
      ? (raw.tags.filter((t) =>
          ['featured', 'bestseller', 'new', 'deal', 'recommended'].includes(String(t))
        ) as PublicProduct['tags'])
      : [],
    deliveryEstimateDhaka:
      typeof raw.deliveryEstimateDhaka === 'string' ? raw.deliveryEstimateDhaka.trim() : '',
    deliveryEstimateOutside:
      typeof raw.deliveryEstimateOutside === 'string' ? raw.deliveryEstimateOutside.trim() : '',
    returnWindowDays: Math.min(365, Math.max(0, Number(raw.returnWindowDays ?? 7) || 7)),
    isSampleData: Boolean(raw.isSampleData),
    isArchived: Boolean(raw.isArchived),
    ...(status ? { status } : {}),
    ...(availability ? { availability } : {}),
    ...(typeof raw.seoTitle === 'string' && raw.seoTitle.trim()
      ? { seoTitle: raw.seoTitle.trim().slice(0, 120) }
      : {}),
    ...(typeof raw.seoDescription === 'string' && raw.seoDescription.trim()
      ? { seoDescription: raw.seoDescription.trim().slice(0, 220) }
      : {}),
    ...(typeof raw.canonicalUrlOverride === 'string' &&
    raw.canonicalUrlOverride.trim().startsWith('https://')
      ? { canonicalUrlOverride: raw.canonicalUrlOverride.trim().slice(0, 300) }
      : {}),
    ...(typeof raw.primaryImageAlt === 'string' && raw.primaryImageAlt.trim()
      ? { primaryImageAlt: raw.primaryImageAlt.trim().slice(0, 160) }
      : {}),
    createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : '',
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : '',
  };

  if (!product.name || product.sellingPrice <= 0) return null;
  if (!isPubliclyVisibleProduct(product) || product.isSampleData) return null;
  return product;
}

export function sanitizePublicCategory(id: string, raw: Record<string, unknown>): Category | null {
  if (!id || raw.isArchived === true) return null;
  const slug = typeof raw.slug === 'string' && raw.slug.trim() ? raw.slug.trim() : id;
  const name = typeof raw.name === 'string' ? raw.name.trim() : '';
  if (!name || slug === 'ebooks') return null;
  const rawImg = typeof raw.imageUrl === 'string' ? raw.imageUrl.trim() : '';
  const validSeason =
    raw.season === 'winter' ||
    raw.season === 'new-year' ||
    raw.season === 'all-season' ||
    raw.season === 'summer' ||
    raw.season === 'monsoon' ||
    raw.season === 'festive'
      ? raw.season
      : undefined;
  return {
    id,
    slug,
    name,
    ...(typeof raw.nameBn === 'string' && raw.nameBn.trim() ? { nameBn: raw.nameBn.trim() } : {}),
    description: typeof raw.description === 'string' ? raw.description.trim() : '',
    ...(typeof raw.descriptionBn === 'string' && raw.descriptionBn.trim()
      ? { descriptionBn: raw.descriptionBn.trim() }
      : {}),
    parentGroup: typeof raw.parentGroup === 'string' ? raw.parentGroup.trim() : 'General',
    ...(typeof raw.parentGroupBn === 'string' && raw.parentGroupBn.trim()
      ? { parentGroupBn: raw.parentGroupBn.trim() }
      : {}),
    subcategories: Array.isArray(raw.subcategories)
      ? raw.subcategories.map((s) => String(s)).slice(0, 20)
      : [],
    ...(Array.isArray(raw.subcategoriesBn)
      ? { subcategoriesBn: raw.subcategoriesBn.map((s) => String(s)).filter(Boolean).slice(0, 20) }
      : {}),
    featured: Boolean(raw.featured),
    ...(typeof raw.trending === 'boolean' ? { trending: raw.trending } : {}),
    ...(validSeason ? { season: validSeason } : {}),
    ...(typeof raw.displayOrder === 'number' && Number.isFinite(raw.displayOrder)
      ? { displayOrder: raw.displayOrder }
      : {}),
    ...(rawImg && isSafePublicImageUrl(rawImg) ? { imageUrl: rawImg } : {}),
    bannerSubtitle: typeof raw.bannerSubtitle === 'string' ? raw.bannerSubtitle.trim() : '',
    ...(typeof raw.bannerSubtitleBn === 'string' && raw.bannerSubtitleBn.trim()
      ? { bannerSubtitleBn: raw.bannerSubtitleBn.trim() }
      : {}),
    isArchived: false,
    ...(typeof raw.seoTitle === 'string' && raw.seoTitle.trim()
      ? { seoTitle: raw.seoTitle.trim().slice(0, 120) }
      : {}),
    ...(typeof raw.seoDescription === 'string' && raw.seoDescription.trim()
      ? { seoDescription: raw.seoDescription.trim().slice(0, 220) }
      : {}),
  };
}

export function sanitizePublicBlogPost(id: string, raw: Record<string, unknown>): BlogPost | null {
  if (!id || raw.published !== true) return null;
  const title = typeof raw.title === 'string' ? raw.title.trim() : '';
  const slug = typeof raw.slug === 'string' && raw.slug.trim() ? raw.slug.trim() : id;
  if (!title) return null;
  return {
    id,
    slug,
    title,
    category: (typeof raw.category === 'string' ? raw.category : 'Update') as BlogPost['category'],
    author: typeof raw.author === 'string' && raw.author.trim() ? raw.author.trim() : 'BazarMart BD',
    excerpt: typeof raw.excerpt === 'string' ? raw.excerpt.trim() : '',
    content: typeof raw.content === 'string' ? raw.content.trim() : '',
    coverImageUrl: isSafePublicImageUrl(raw.coverImageUrl) ? String(raw.coverImageUrl).trim() : '',
    published: true,
    featured: Boolean(raw.featured),
    createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : '',
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : '',
  };
}

/**
 * Explicit allowlist sanitizer for public collection SEO/HTML/sitemap rendering.
 * Never returns draft, inactive, archived, admin-only, expired, or internal notes.
 */
export function sanitizePublicCollectionForSeo(
  collection: StoreCollection | null | undefined,
  now: Date | number = Date.now()
): PublicCollection | null {
  if (!collection || !isCollectionPubliclyVisible(collection, now)) return null;
  return sanitizePublicCollection(collection);
}

/**
 * Explicit allowlist sanitizer for public deal campaign SEO/HTML/sitemap rendering.
 * Strictly blocks test/internal/draft/inactive/archived/expired campaigns.
 */
export function sanitizePublicCampaignForSeo(
  campaign: DealCampaign | null | undefined,
  now: Date | number = Date.now()
): PublicDealCampaign | null {
  if (!campaign || !isCampaignPubliclyActive(campaign, now)) return null;
  return sanitizePublicDealCampaign(campaign);
}

let cachedFileConfig: { projectId?: string; firestoreDatabaseId?: string } | null | undefined;

function readAppletConfig(): { projectId?: string; firestoreDatabaseId?: string } | null {
  if (cachedFileConfig !== undefined) return cachedFileConfig;
  const candidates = [
    path.resolve(process.cwd(), 'firebase-applet-config.json'),
    path.resolve(process.cwd(), 'dist', 'firebase-applet-config.json'),
  ];
  for (const candidate of candidates) {
    try {
      if (fs.existsSync(candidate)) {
        cachedFileConfig = JSON.parse(fs.readFileSync(candidate, 'utf8'));
        return cachedFileConfig || null;
      }
    } catch {
      // Ignore unreadable candidate and continue
    }
  }
  cachedFileConfig = null;
  return null;
}

export function resolveFirestorePublicTarget(env: NodeJS.ProcessEnv = process.env): FirestoreTarget {
  const fileCfg = readAppletConfig();
  const projectId = (
    env.FIREBASE_PROJECT_ID ||
    env.VITE_FIREBASE_PROJECT_ID ||
    fileCfg?.projectId ||
    ''
  ).trim();
  const databaseId = (
    env.FIREBASE_FIRESTORE_DATABASE_ID ||
    env.VITE_FIREBASE_DATABASE_ID ||
    fileCfg?.firestoreDatabaseId ||
    ''
  ).trim();
  const emulatorHost = (env.FIRESTORE_EMULATOR_HOST || '').trim() || undefined;

  if (!projectId) {
    throw new CatalogUnavailableError('Firebase project ID is not configured for public SEO catalog reads.');
  }
  if (!databaseId) {
    throw new CatalogUnavailableError(
      'Named Firestore database ID is not configured (refusing silent fallback to "(default)").'
    );
  }
  if (databaseId === '(default)' && !emulatorHost) {
    throw new CatalogUnavailableError(
      'Refusing to read "(default)" database in production; configure the named Firestore database ID.'
    );
  }
  return { projectId, databaseId, emulatorHost };
}

function buildRestRunQueryUrl(target: FirestoreTarget): string {
  const base = target.emulatorHost
    ? `http://${target.emulatorHost}`
    : 'https://firestore.googleapis.com';
  return `${base}/v1/projects/${encodeURIComponent(target.projectId)}/databases/${encodeURIComponent(
    target.databaseId
  )}/documents:runQuery`;
}

async function runPublicFirestoreQuery(
  target: FirestoreTarget,
  structuredQuery: Record<string, unknown>,
  timeoutMs = DEFAULT_TIMEOUT_MS
): Promise<Array<{ id: string; data: Record<string, unknown> }>> {
  const url = buildRestRunQueryUrl(target);
  let res: Response;
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({ structuredQuery }),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Network error';
    throw new CatalogUnavailableError(`Public Firestore REST request failed: ${msg}`);
  }

  if (!res.ok) {
    throw new CatalogUnavailableError(
      `Public Firestore REST query returned HTTP ${res.status}.`,
      res.status
    );
  }

  let payload: unknown;
  try {
    payload = await res.json();
  } catch {
    throw new CatalogUnavailableError('Public Firestore REST returned invalid JSON.');
  }

  if (!Array.isArray(payload)) {
    throw new CatalogUnavailableError('Public Firestore REST returned unexpected response shape.');
  }

  const rows: Array<{ id: string; data: Record<string, unknown> }> = [];
  for (const row of payload) {
    if (!row || typeof row !== 'object') continue;
    const doc = (row as { document?: FirestoreDocument }).document;
    if (!doc?.name) continue;
    const id = extractDocId(doc.name);
    const data = decodeFirestoreFields(doc.fields);
    if (!data.updatedAt && typeof doc.updateTime === 'string') {
      data.updatedAt = doc.updateTime;
    }
    if (!data.createdAt && typeof doc.createTime === 'string') {
      data.createdAt = doc.createTime;
    }
    rows.push({ id, data });
  }
  return rows;
}

interface CacheEntry {
  snapshot: PublicCatalogSnapshot;
  expiresAt: number;
}

const catalogCache = new Map<string, CacheEntry>();
const inFlightLoads = new Map<string, Promise<PublicCatalogSnapshot>>();
const quotaBackoffUntil = new Map<string, number>();

export function invalidatePublicCatalogCache(): void {
  catalogCache.clear();
  quotaBackoffUntil.clear();
}

export function getPublicCatalogCacheState(): { entries: number } {
  return { entries: catalogCache.size };
}

export function createFirestorePublicCatalogLoader(options: {
  envProvider?: () => NodeJS.ProcessEnv;
  cacheTtlMs?: number;
  timeoutMs?: number;
} = {}): PublicCatalogLoader {
  const envProvider = options.envProvider || (() => process.env);

  const loadCatalog = async (callOpts?: { bypassCache?: boolean }): Promise<PublicCatalogSnapshot> => {
    const env = envProvider();
    const target = resolveFirestorePublicTarget(env);
    const envTtl = env.SEO_CACHE_TTL_MS !== undefined ? Number(env.SEO_CACHE_TTL_MS) : undefined;
    const ttlMs =
      options.cacheTtlMs !== undefined
        ? options.cacheTtlMs
        : envTtl !== undefined && Number.isFinite(envTtl) && envTtl >= 0
        ? envTtl
        : DEFAULT_CACHE_TTL_MS;
    const cacheKey = `${target.emulatorHost || 'prod'}|${target.projectId}|${target.databaseId}`;
    const now = Date.now();
    const cachedHit = catalogCache.get(cacheKey);

    if (!callOpts?.bypassCache && ttlMs > 0) {
      if (cachedHit && cachedHit.expiresAt > now) {
        return cachedHit.snapshot;
      }
      const backoff = quotaBackoffUntil.get(cacheKey) || 0;
      if (backoff > now && cachedHit) {
        return cachedHit.snapshot;
      }
    }

    const existingFlight = inFlightLoads.get(cacheKey);
    if (!callOpts?.bypassCache && existingFlight) {
      return existingFlight;
    }

    const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;

    const loadPromise = (async () => {
      try {
        // These exact equality/in filters satisfy both current firestore.rules AND
        // hardened PROPOSED_commerce_batch01_firestore.rules without any admin creds.
        const [prodRows, catRows, blogRows] = await Promise.all([
          runPublicFirestoreQuery(
            target,
            {
              from: [{ collectionId: 'products' }],
              where: {
                compositeFilter: {
                  op: 'AND',
                  filters: [
                    {
                      fieldFilter: {
                        field: { fieldPath: 'isArchived' },
                        op: 'EQUAL',
                        value: { booleanValue: false },
                      },
                    },
                    {
                      fieldFilter: {
                        field: { fieldPath: 'status' },
                        op: 'IN',
                        value: {
                          arrayValue: {
                            values: [{ stringValue: 'active' }, { stringValue: 'out_of_stock' }],
                          },
                        },
                      },
                    },
                  ],
                },
              },
              limit: 500,
            },
            timeoutMs
          ),
          runPublicFirestoreQuery(
            target,
            {
              from: [{ collectionId: 'categories' }],
              where: {
                fieldFilter: {
                  field: { fieldPath: 'isArchived' },
                  op: 'EQUAL',
                  value: { booleanValue: false },
                },
              },
              limit: 120,
            },
            timeoutMs
          ),
          runPublicFirestoreQuery(
            target,
            {
              from: [{ collectionId: 'blogPosts' }],
              where: {
                fieldFilter: {
                  field: { fieldPath: 'published' },
                  op: 'EQUAL',
                  value: { booleanValue: true },
                },
              },
              limit: 120,
            },
            timeoutMs
          ),
        ]);

        const products = prodRows
          .map((row) => sanitizePublicProduct(row.id, row.data))
          .filter((p): p is PublicProduct => Boolean(p));

        const rawCategories = catRows
          .map((row) => sanitizePublicCategory(row.id, row.data))
          .filter((c): c is Category => Boolean(c));
        const archivedSlugs = new Set(
          catRows
            .filter((row) => row.data.isArchived === true)
            .map((row) => (typeof row.data.slug === 'string' ? row.data.slug.trim() : row.id))
        );
        const categories = mergeCategoriesWithCatalog(rawCategories).filter(
          (cat) => !archivedSlugs.has(cat.slug)
        );

        const rawBlogPosts = blogRows
          .map((row) => sanitizePublicBlogPost(row.id, row.data))
          .filter((post): post is BlogPost => Boolean(post));
        const blogPosts = mergeBlogPostsWithBuiltIns(rawBlogPosts);

        const snapshot: PublicCatalogSnapshot = {
          products,
          categories,
          blogPosts,
          fetchedAt: Date.now(),
          source: target.emulatorHost ? 'emulator-rest' : 'firestore-rest',
        };

        if (ttlMs > 0) {
          catalogCache.set(cacheKey, { snapshot, expiresAt: Date.now() + ttlMs });
        }
        quotaBackoffUntil.delete(cacheKey);
        return snapshot;
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (/429|quota|resource[-_ ]exhausted/i.test(msg)) {
          quotaBackoffUntil.set(cacheKey, Date.now() + QUOTA_BACKOFF_MS);
        }
        if (cachedHit) {
          return cachedHit.snapshot;
        }
        throw err;
      } finally {
        inFlightLoads.delete(cacheKey);
      }
    })();

    inFlightLoads.set(cacheKey, loadPromise);
    return loadPromise;
  };

  return {
    loadCatalog,
    async getProductBySlugOrId(slugOrId: string, callOpts?: { bypassCache?: boolean }) {
      const snapshot = await loadCatalog(callOpts);
      return (
        snapshot.products.find((p) => p.slug === slugOrId) ||
        snapshot.products.find((p) => p.id === slugOrId) ||
        null
      );
    },
  };
}
