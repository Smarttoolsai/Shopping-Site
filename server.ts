import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { createServer as createViteServer } from 'vite';
import {
  createRateLimiter,
  extractBearerToken,
  hashPassword,
  isSafeAssetUrl,
  safeEqualString,
  signSessionToken,
  verifyPassword,
  verifySessionToken,
  type SessionPayload,
} from './server/security';
import { generateOrderNumber, loadDb, saveDb, toPublicProduct } from './server/store';
import { verifyFirebaseIdToken } from './server/firebaseToken';
import { supplierService } from './server/services/supplier/SupplierService';
import { supplierProductService } from './server/services/supplier/SupplierProductService';
import { supplierOrderService } from './server/services/supplier/SupplierOrderService';
import { supplierStatusService } from './server/services/supplier/SupplierStatusService';
import { createTrustedV2Router } from './server/backend/apiRouter';
import {
  handleDropbazarAdminRequest,
  handleDropbazarWebhookRequest,
} from './server/services/supplier/dropbazarApiHandlers';
import {
  handleCourierAdminRequest,
  handleNotifyAdminRequest,
  sendNewOrderAdminAlert,
} from './server/services/courierAndNotifyHandlers';
import { handleR2MediaRequest } from './server/services/r2MediaHandler';
import { handleAiProductDraftRequest } from './server/services/aiProductGenerator';
import { handleAiAssistantRequest } from './server/services/aiAssistantService';
import { isInsideDhaka } from './src/config/bangladeshLocations';
import {
  calculateDeliveryCharge,
  calculateExpectedProfit,
  isValidBangladeshMobile,
  isValidEmail,
  normalizeBangladeshMobile,
} from './src/utils/commerce';
import { evaluateCoupon } from './src/utils/coupons';
import { evaluatePasswordPolicy } from './src/utils/validation';
import {
  buildMerchantFeedXml,
  buildSitemapEntries,
  buildSitemapXml,
  resolveSiteOrigin,
} from './src/utils/seo';
import { createFirestorePublicCatalogLoader } from './server/seo/publicCatalogClient';
import { renderSeoPage } from './server/seo/htmlRenderer';
import {
  BLOG_CATEGORIES,
  ORDER_STATUSES,
  type AdminOverviewStats,
  type AdminProduct,
  type BlogCategory,
  type BlogPost,
  type Category,
  type CouponItem,
  type Order,
  type OrderItemSnapshot,
  type OrderStatus,
} from './src/types/commerce';

declare global {
  namespace Express {
    interface Request {
      session?: SessionPayload;
    }
  }
}

const app = express();
const PORT = Number(process.env.PORT || 3000);

app.disable('x-powered-by');
app.set('trust proxy', 1);

// Mount DropbazarBD webhook BEFORE express.json() so HMAC-SHA256 runs on exact raw bytes.
app.post(
  '/api/webhooks/dropshipping/dropbazar',
  express.raw({ type: 'application/json', limit: '1mb' }),
  async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    try {
      const rawBody = Buffer.isBuffer(req.body)
        ? req.body
        : Buffer.from(typeof req.body === 'string' ? req.body : JSON.stringify(req.body || {}));
      const sig = req.headers['x-webhook-signature'];
      const deliveryId = req.headers['x-webhook-id'];
      const result = await handleDropbazarWebhookRequest({
        rawBody,
        signatureHeader: Array.isArray(sig) ? sig[0] : sig,
        webhookIdHeader: Array.isArray(deliveryId) ? deliveryId[0] : deliveryId,
      });
      res.status(result.statusCode).json(result.body);
    } catch {
      res.status(502).json({ received: false, error: 'webhook_processing_error' });
    }
  }
);

app.use(express.json({ limit: '4mb' }));

// DropbazarBD admin proxy (matches Vercel /api/admin/dropbazar serverless endpoint).
app.all('/api/admin/dropbazar', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  const method = (req.method || 'GET').toUpperCase();
  if (method !== 'GET' && method !== 'POST') {
    res.setHeader('Allow', 'GET, POST');
    res.status(405).json({ error: { code: 'METHOD_NOT_ALLOWED', message: 'Use GET or POST.' } });
    return;
  }
  try {
    const query: Record<string, string | undefined> = {};
    for (const [k, v] of Object.entries(req.query || {})) {
      query[k] = typeof v === 'string' ? v : Array.isArray(v) && typeof v[0] === 'string' ? v[0] : undefined;
    }
    const body =
      req.body && typeof req.body === 'object' && !Array.isArray(req.body)
        ? (req.body as Record<string, unknown>)
        : {};
    const action = String(query.action || body.action || 'status');
    const result = await handleDropbazarAdminRequest({
      method,
      action,
      query,
      body,
      authHeader: req.headers.authorization,
    });
    res.status(result.statusCode).json(result.body);
  } catch {
    res.status(502).json({ error: { code: 'UPSTREAM_ERROR', message: 'Supplier request failed unexpectedly.' } });
  }
});

app.all('/api/admin/courier', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  const method = (req.method || 'GET').toUpperCase();
  if (method !== 'GET' && method !== 'POST') {
    res.setHeader('Allow', 'GET, POST');
    res.status(405).json({ error: { code: 'METHOD_NOT_ALLOWED', message: 'Use GET or POST.' } });
    return;
  }
  try {
    const body =
      req.body && typeof req.body === 'object' && !Array.isArray(req.body)
        ? (req.body as Record<string, unknown>)
        : {};
    const action = String(req.query?.action || body.action || 'status');
    const result = await handleCourierAdminRequest({
      method,
      action,
      body,
      authHeader: req.headers.authorization,
    });
    res.status(result.statusCode).json(result.body);
  } catch {
    res.status(502).json({ error: { code: 'COURIER_UNAVAILABLE', message: 'Courier request failed or timed out.' } });
  }
});

app.all('/api/admin/notify', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  const method = (req.method || 'GET').toUpperCase();
  if (method !== 'GET' && method !== 'POST') {
    res.setHeader('Allow', 'GET, POST');
    res.status(405).json({ error: { code: 'METHOD_NOT_ALLOWED', message: 'Use GET or POST.' } });
    return;
  }
  try {
    const body =
      req.body && typeof req.body === 'object' && !Array.isArray(req.body)
        ? (req.body as Record<string, unknown>)
        : {};
    const action = String(req.query?.action || body.action || 'status');
    const result = await handleNotifyAdminRequest({
      method,
      action,
      body,
      authHeader: req.headers.authorization,
    });
    res.status(result.statusCode).json(result.body);
  } catch {
    res.status(502).json({ error: { code: 'NOTIFY_UNAVAILABLE', message: 'Notification request failed unexpectedly.' } });
  }
});

const aiDraftLimiter = createRateLimiter('ai-product-draft', 20, 60_000);
app.post('/api/admin/ai-product-draft', aiDraftLimiter, async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  try {
    const body =
      req.body && typeof req.body === 'object' && !Array.isArray(req.body)
        ? (req.body as Record<string, unknown>)
        : {};
    const result = await handleAiProductDraftRequest({
      method: 'POST',
      body,
      authHeader: req.headers.authorization,
    });
    res.status(result.statusCode).json(result.body);
  } catch {
    res.status(502).json({ error: { code: 'AI_DRAFT_FAILED', message: 'Draft generation failed unexpectedly.' } });
  }
});

const aiAssistantLimiter = createRateLimiter('ai-assistant', 30, 60_000);
app.all('/api/admin/ai-assistant', aiAssistantLimiter, async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  const method = (req.method || 'POST').toUpperCase();
  if (method !== 'GET' && method !== 'POST') {
    res.setHeader('Allow', 'GET, POST');
    res.status(405).json({ error: { code: 'METHOD_NOT_ALLOWED', message: 'Use GET or POST.' } });
    return;
  }
  try {
    const body =
      method === 'POST' && req.body && typeof req.body === 'object' && !Array.isArray(req.body)
        ? (req.body as Record<string, unknown>)
        : undefined;
    const result = await handleAiAssistantRequest({
      method,
      action: typeof req.query.action === 'string' ? req.query.action : undefined,
      body,
      authHeader: req.headers.authorization,
    });
    res.status(result.statusCode).json(result.body);
  } catch {
    res.status(502).json({ error: { code: 'AI_ASSISTANT_FAILED', message: 'Assistant request failed unexpectedly.' } });
  }
});

const mediaUploadLimiter = createRateLimiter('media-upload', 40, 60_000);
app.all('/api/media/upload', mediaUploadLimiter, async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  const method = (req.method || 'GET').toUpperCase();
  if (method !== 'GET' && method !== 'POST') {
    res.setHeader('Allow', 'GET, POST');
    res.status(405).json({ error: { code: 'METHOD_NOT_ALLOWED', message: 'Use GET or POST.' } });
    return;
  }
  try {
    const body =
      req.body && typeof req.body === 'object' && !Array.isArray(req.body)
        ? (req.body as Record<string, unknown>)
        : {};
    const action = String(req.query?.action || body.action || 'status');
    const result = await handleR2MediaRequest({
      method,
      action,
      body,
      authHeader: req.headers.authorization,
    });
    res.status(result.statusCode).json(result.body);
  } catch {
    res.status(502).json({ error: { code: 'MEDIA_UPLOAD_FAILED', message: 'Media upload request failed unexpectedly.' } });
  }
});

const orderNotifyLimiter = createRateLimiter('order-notify', 15, 60_000);
app.post('/api/orders/notify-admin', orderNotifyLimiter, async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  try {
    const token = extractBearerToken(req);
    if (!token) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const fbUser = await verifyFirebaseIdToken(token);
    if (!fbUser) {
      res.status(401).json({ error: 'Invalid or expired session token.' });
      return;
    }
    const isPhoneUser =
      typeof fbUser.email === 'string' &&
      /^8801[3-9][0-9]{8}@phone\.bazarmartbd\.com$/i.test(fbUser.email.trim());
    if (!fbUser.emailVerified && !isPhoneUser) {
      res.status(403).json({ error: 'Verified email address required.' });
      return;
    }
    const orderNumber = typeof req.body?.orderNumber === 'string' ? req.body.orderNumber.trim().slice(0, 40) : '';
    if (!orderNumber || !/^[A-Za-z0-9_-]{3,40}$/.test(orderNumber)) {
      res.status(400).json({ error: 'Invalid order number.' });
      return;
    }
    const total = Math.max(0, Math.min(100_000_000, Math.round(Number(req.body?.total) || 0)));
    const itemCount = Math.max(1, Math.min(99, Math.round(Number(req.body?.itemCount) || 1)));
    const deliveryZone = req.body?.deliveryZone === 'inside-dhaka' ? 'inside-dhaka' : 'outside-dhaka';
    const district = typeof req.body?.district === 'string' ? req.body.district.trim().slice(0, 60) : '';
    const sent = await sendNewOrderAdminAlert({ orderNumber, total, itemCount, deliveryZone, district });
    res.status(200).json({ ok: true, sent });
  } catch {
    res.status(502).json({ error: 'Could not dispatch order notification.' });
  }
});

// Security headers (iframe-friendly for AI Studio preview: no X-Frame-Options)
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

const authLimiter = createRateLimiter('auth', 25, 60_000);
const adminAuthLimiter = createRateLimiter('admin-auth', 10, 15 * 60_000);
const orderLimiter = createRateLimiter('orders', 15, 60_000);
const trackLimiter = createRateLimiter('track', 30, 60_000);
const contactLimiter = createRateLimiter('contact', 10, 60_000);
const migrationDownloadLimiter = createRateLimiter('migration-download', 10, 60_000);
const EXPECTED_MIGRATION_BUNDLE_SHA256 =
  '45a79dd48e6f70d447407eb68f63e6ea5bcde1179473514004a80d4f5d4dfc0d';
const MIGRATION_BUNDLE_PATH = path.resolve(
  process.cwd(),
  'data',
  'migration',
  'firestore-migration-bundle.json'
);

async function optionalAuth(req: Request, _res: Response, next: NextFunction): Promise<void> {
  const token = extractBearerToken(req);
  if (token) {
    const payload = verifySessionToken(token);
    if (payload) {
      req.session = payload;
    } else {
      const fbUser = await verifyFirebaseIdToken(token);
      if (fbUser) {
        req.session = {
          sub: `fb:${fbUser.uid}`,
          role: 'customer',
          email: fbUser.email,
          name: fbUser.name,
          exp: fbUser.exp,
        };
      }
    }
  }
  next();
}

function requireCustomerAuth(req: Request, res: Response, next: NextFunction): void {
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({ error: 'Please sign in to continue.' });
    return;
  }
  const payload = verifySessionToken(token);
  if (!payload || payload.role !== 'customer') {
    res.status(401).json({ error: 'Your session expired. Please sign in again.' });
    return;
  }
  req.session = payload;
  next();
}

function requireAdminAuth(req: Request, res: Response, next: NextFunction): void {
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({ error: 'Admin authentication required.' });
    return;
  }
  const payload = verifySessionToken(token);
  if (!payload || payload.role !== 'admin') {
    res.status(403).json({ error: 'Forbidden: admin access required.' });
    return;
  }
  req.session = payload;
  next();
}

function getEnvAdminPasscode(): string {
  return (process.env.ADMIN_PASSCODE || '').trim();
}

function getEnvAdminEmail(): string {
  return (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
}

const DEFAULT_ADMIN_EMAIL = 'login@bazarmartbd.com';
const UPLOADS_DIR = path.resolve(process.cwd(), 'data', 'uploads');

function csvSafeCell(value: unknown): string {
  const str = String(value ?? '');
  const trimmed = str.replace(/\r?\n/g, ' ');
  const neutralized = /^[=+\-@\t\r]/.test(trimmed) ? `'${trimmed}` : trimmed;
  return `"${neutralized.replace(/"/g, '""')}"`;
}

// ==========================================
// PUBLIC CATALOG & SETTINGS ROUTES
// ==========================================

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', service: 'BazarMart BD API' });
});

const seoCatalogLoader = createFirestorePublicCatalogLoader({
  cacheTtlMs: process.env.NODE_ENV === 'production' ? 30_000 : 0,
});

app.get('/sitemap.xml', async (req, res) => {
  const origin = resolveSiteOrigin(process.env.SITE_URL || process.env.VITE_SITE_URL);
  const bypassCache = req.query.fresh === '1';
  try {
    const snapshot = await seoCatalogLoader.loadCatalog({ bypassCache });
    const xml = buildSitemapXml(
      buildSitemapEntries({
        origin,
        products: snapshot.products,
        categories: snapshot.categories,
        blogPosts: snapshot.blogPosts,
        collections: snapshot.collections,
        campaigns: snapshot.campaigns,
      })
    );
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=300, stale-while-revalidate=60');
    res.setHeader('X-Sitemap-Status', 'ok');
    res.setHeader('X-Sitemap-Catalog-Source', snapshot.source);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.status(200).send(xml);
  } catch (err) {
    const reason = err instanceof Error ? err.message : 'Catalog data source unavailable';
    console.warn('[sitemap] Public catalog unavailable:', reason);
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Retry-After', '300');
    res.setHeader('X-Sitemap-Status', 'catalog-unavailable');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res
      .status(503)
      .send(
        '<?xml version="1.0" encoding="UTF-8"?>\n<!-- Sitemap temporarily unavailable: public catalog data source unreachable -->\n'
      );
  }
});

app.get('/merchant-feed.xml', async (_req, res) => {
  if (process.env.FF_MERCHANT_FEED_ENABLED !== 'true') {
    res.setHeader('Cache-Control', 'no-store');
    res.status(503).json({
      error: {
        code: 'FEATURE_DISABLED',
        message: 'Merchant Center product feed is prepared but disabled by default.',
      },
    });
    return;
  }
  const origin = resolveSiteOrigin(process.env.SITE_URL || process.env.VITE_SITE_URL);
  try {
    const snapshot = await seoCatalogLoader.loadCatalog();
    const xml = buildMerchantFeedXml(snapshot.products, { origin });
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=900');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.status(200).send(xml);
  } catch {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Retry-After', '300');
    res.status(503).send('Merchant feed temporarily unavailable.');
  }
});

// Trusted backend foundation routes (feature-flagged; no secrets exposed)
app.use('/api/v2', createTrustedV2Router());

// Isolate legacy JSON-store Express API routes in production unless explicitly enabled.
// Active storefront/admin flows run directly against Firebase Auth & Firestore.
const LEGACY_API_ENABLED =
  process.env.NODE_ENV !== 'production' || process.env.ENABLE_LEGACY_EXPRESS_API === 'true';

app.use('/api', (req, res, next) => {
  if (LEGACY_API_ENABLED || req.path === '/health' || req.path.startsWith('/v2/')) {
    next();
    return;
  }
  res.status(404).json({
    error: 'Legacy Express API is disabled in production. Set ENABLE_LEGACY_EXPRESS_API=true only when needed.',
  });
});

app.get('/api/settings', (_req, res) => {
  const db = loadDb();
  const { deliveryRatesNote: _privateNote, ...publicSettings } = db.settings;
  res.json(publicSettings);
});

app.get('/api/categories', (_req, res) => {
  const db = loadDb();
  // Physical-products focus: hide archived eBooks category publicly without deleting stored records.
  res.json(db.categories.filter((c) => c.slug !== 'ebooks'));
});

app.get('/api/products', (_req, res) => {
  const db = loadDb();
  res.json(db.products.filter((p) => p.categorySlug !== 'ebooks').map(toPublicProduct));
});

app.get('/api/products/:slugOrId', (req, res) => {
  const db = loadDb();
  const key = req.params.slugOrId;
  const found = db.products.find(
    (p) => p.categorySlug !== 'ebooks' && (p.slug === key || p.id === key)
  );
  if (!found) {
    res.status(404).json({ error: 'Product not found.' });
    return;
  }
  res.json(toPublicProduct(found));
});

app.get('/api/coupons', (_req, res) => {
  const db = loadDb();
  res.json(
    db.coupons
      .filter((c) => c.isActive)
      .map((c) => ({
        id: c.id,
        code: c.code,
        type: c.type,
        value: c.value,
        maxDiscount: c.maxDiscount,
        minSubtotal: c.minSubtotal,
        description: c.description,
        badgeText: c.badgeText,
        isActive: c.isActive,
      }))
  );
});

app.post('/api/coupons/validate', trackLimiter, (req, res) => {
  const db = loadDb();
  const code = typeof req.body?.code === 'string' ? req.body.code : '';
  const subtotal = Number(req.body?.subtotal);
  if (!Number.isFinite(subtotal) || subtotal < 0) {
    res.status(400).json({ valid: false, error: 'Invalid order subtotal.' });
    return;
  }
  const result = evaluateCoupon(code, subtotal, db.coupons);
  if (!result.valid) {
    res.status(400).json(result);
    return;
  }
  res.json(result);
});

// ==========================================
// PUBLIC BLOG / UPDATES & SAFE UPLOADS
// ==========================================

app.get('/api/blog', (req, res) => {
  const db = loadDb();
  const category = typeof req.query.category === 'string' ? req.query.category.trim() : '';
  const posts = db.blogPosts
    .filter((p) => p.published)
    .filter((p) => !category || category === 'All' || p.category === category)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  res.json(posts);
});

app.get('/api/blog/:slug', (req, res) => {
  const db = loadDb();
  const post = db.blogPosts.find((p) => p.published && (p.slug === req.params.slug || p.id === req.params.slug));
  if (!post) {
    res.status(404).json({ error: 'Article not found.' });
    return;
  }
  res.json(post);
});

app.get('/api/uploads/:filename', (req, res) => {
  const filename = req.params.filename || '';
  if (!/^[a-f0-9-]+\.(png|jpg|jpeg|webp)$/i.test(filename)) {
    res.status(400).json({ error: 'Invalid file name.' });
    return;
  }
  const resolved = path.resolve(UPLOADS_DIR, filename);
  if (!resolved.startsWith(UPLOADS_DIR + path.sep) || !fs.existsSync(resolved)) {
    res.status(404).json({ error: 'File not found.' });
    return;
  }
  res.setHeader('Cache-Control', 'public, max-age=86400');
  res.sendFile(resolved);
});

// ==========================================
// ORDER CREATION (SERVER-SIDE PRICE VERIFIED) & TRACKING
// ==========================================

app.post('/api/orders', orderLimiter, optionalAuth, (req, res) => {
  const db = loadDb();
  const body = req.body as {
    customerName?: unknown;
    mobile?: unknown;
    email?: unknown;
    address?: {
      division?: unknown;
      district?: unknown;
      upazila?: unknown;
      fullAddress?: unknown;
      instructions?: unknown;
    };
    items?: Array<{ productId?: unknown; variantId?: unknown; quantity?: unknown }>;
    couponCode?: unknown;
    idempotencyKey?: unknown;
  };

  const idempotencyKey =
    typeof body.idempotencyKey === 'string' && body.idempotencyKey.trim().length > 0
      ? body.idempotencyKey.trim().slice(0, 128)
      : undefined;

  if (idempotencyKey) {
    const existing = db.orders.find((o) => o.idempotencyKey === idempotencyKey);
    if (existing) {
      res.status(200).json({ order: existing, duplicatePrevented: true });
      return;
    }
  }

  const customerName = typeof body.customerName === 'string' ? body.customerName.trim() : '';
  const rawMobile = typeof body.mobile === 'string' ? body.mobile.trim() : '';
  const email = typeof body.email === 'string' ? body.email.trim() : '';
  const division = typeof body.address?.division === 'string' ? body.address.division.trim() : '';
  const district = typeof body.address?.district === 'string' ? body.address.district.trim() : '';
  const upazila = typeof body.address?.upazila === 'string' ? body.address.upazila.trim() : '';
  const fullAddress = typeof body.address?.fullAddress === 'string' ? body.address.fullAddress.trim() : '';
  const instructions = typeof body.address?.instructions === 'string' ? body.address.instructions.trim().slice(0, 400) : '';

  if (customerName.length < 2 || customerName.length > 100) {
    res.status(400).json({ error: 'Please provide a valid full name.' });
    return;
  }
  if (!isValidBangladeshMobile(rawMobile)) {
    res.status(400).json({ error: 'Please provide a valid Bangladesh mobile number (01XXXXXXXXX).' });
    return;
  }
  if (email && !isValidEmail(email)) {
    res.status(400).json({ error: 'Please provide a valid email address.' });
    return;
  }
  if (!division || !district || upazila.length < 2 || fullAddress.length < 8) {
    res.status(400).json({ error: 'Please complete all required delivery address fields.' });
    return;
  }
  if (!Array.isArray(body.items) || body.items.length === 0) {
    res.status(400).json({ error: 'Your cart is empty.' });
    return;
  }
  if (body.items.length > 30) {
    res.status(400).json({ error: 'Too many distinct items in one order (maximum 30).' });
    return;
  }

  // Server-authoritative item lookup, stock validation, and price calculation
  const snapshotItems: OrderItemSnapshot[] = [];
  const stockUpdates: Array<{ product: AdminProduct; qty: number }> = [];

  for (const rawItem of body.items) {
    const productId = typeof rawItem.productId === 'string' ? rawItem.productId : '';
    const qty = Number(rawItem.quantity);
    if (!productId || !Number.isInteger(qty) || qty <= 0 || qty > 25) {
      res.status(400).json({ error: 'Invalid cart item or quantity.' });
      return;
    }

    const product = db.products.find((p) => p.id === productId && p.categorySlug !== 'ebooks');
    if (!product) {
      res.status(400).json({ error: 'One of the products in your cart is no longer available.' });
      return;
    }

    const totalRequestedForProduct =
      stockUpdates.filter((u) => u.product.id === product.id).reduce((s, u) => s + u.qty, 0) + qty;
    if (totalRequestedForProduct > product.stock) {
      res.status(400).json({
        error: `Insufficient stock for "${product.name}". Only ${product.stock} available.`,
      });
      return;
    }

    const variantId = typeof rawItem.variantId === 'string' ? rawItem.variantId : undefined;
    const variant = variantId ? product.variants.find((v) => v.id === variantId) : undefined;
    const unitPrice = product.sellingPrice;
    const lineTotal = unitPrice * qty;

    snapshotItems.push({
      productId: product.id,
      sku: product.sku,
      name: product.name,
      variantLabel: variant?.label,
      quantity: qty,
      unitPrice,
      lineTotal,
      imageUrl: product.images[0]?.url || '',
    });

    stockUpdates.push({ product, qty });
  }

  const subtotal = snapshotItems.reduce((sum, it) => sum + it.lineTotal, 0);

  let appliedCouponCode: string | undefined;
  let discountAmount = 0;
  if (typeof body.couponCode === 'string' && body.couponCode.trim()) {
    const couponCheck = evaluateCoupon(body.couponCode, subtotal, db.coupons);
    if (!couponCheck.valid || !couponCheck.coupon) {
      res.status(400).json({ error: couponCheck.error || 'Invalid coupon code.' });
      return;
    }
    appliedCouponCode = couponCheck.coupon.code;
    discountAmount = couponCheck.coupon.discountAmount;
  }

  const deliveryZone: Order['deliveryZone'] = isInsideDhaka(division, district)
    ? 'inside-dhaka'
    : 'outside-dhaka';
  const deliveryCharge = calculateDeliveryCharge(subtotal, deliveryZone, db.settings);
  const total = Math.max(0, subtotal - discountAmount + deliveryCharge);
  const nowIso = new Date().toISOString();
  const orderNumber = generateOrderNumber(db);
  const normalizedMobile = normalizeBangladeshMobile(rawMobile);

  const supplierConfigured = supplierService.isConfigured();

  const order: Order = {
    id: `ord-${crypto.randomUUID()}`,
    orderNumber,
    customerId: req.session?.role === 'customer' ? req.session.sub : undefined,
    customerName,
    mobile: normalizedMobile,
    email: email || undefined,
    address: {
      division,
      district,
      upazila,
      fullAddress,
      instructions: instructions || undefined,
    },
    items: snapshotItems,
    subtotal,
    couponCode: appliedCouponCode,
    discountAmount: discountAmount > 0 ? discountAmount : undefined,
    deliveryCharge,
    deliveryZone,
    total,
    paymentMethod: 'COD',
    status: 'Pending',
    statusHistory: [
      {
        status: 'Pending',
        timestamp: nowIso,
        note: appliedCouponCode
          ? `Order received via Cash on Delivery checkout (Coupon ${appliedCouponCode}: -৳${discountAmount}).`
          : 'Order received via Cash on Delivery checkout.',
        source: 'system',
      },
    ],
    supplierSyncStatus: supplierConfigured ? 'manual_required' : 'not_configured',
    idempotencyKey,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  for (const update of stockUpdates) {
    update.product.stock = Math.max(0, update.product.stock - update.qty);
    update.product.updatedAt = nowIso;
  }

  db.orders.unshift(order);
  saveDb(db);

  void sendNewOrderAdminAlert({
    orderNumber: order.orderNumber,
    total: order.total,
    itemCount: order.items.reduce((s, it) => s + it.quantity, 0),
    deliveryZone: order.deliveryZone,
    district: order.address.district,
  }).catch(() => {});

  res.status(201).json({ order });
});

app.post('/api/orders/track', trackLimiter, (req, res) => {
  const db = loadDb();
  const orderNumber =
    typeof req.body?.orderNumber === 'string' ? req.body.orderNumber.trim().toUpperCase() : '';
  const mobile = typeof req.body?.mobile === 'string' ? normalizeBangladeshMobile(req.body.mobile) : '';

  if (!orderNumber || !isValidBangladeshMobile(mobile)) {
    res.status(400).json({ error: 'Enter a valid order number and the mobile number used at checkout.' });
    return;
  }

  const order = db.orders.find(
    (o) => o.orderNumber.toUpperCase() === orderNumber && normalizeBangladeshMobile(o.mobile) === mobile
  );

  if (!order) {
    res.status(404).json({
      error: 'No matching order found for that order number and mobile number.',
    });
    return;
  }

  // Return sanitized tracking payload (no private internal supplier secrets)
  res.json({
    orderNumber: order.orderNumber,
    status: order.status,
    statusHistory: order.statusHistory,
    items: order.items,
    subtotal: order.subtotal,
    couponCode: order.couponCode,
    discountAmount: order.discountAmount,
    deliveryCharge: order.deliveryCharge,
    total: order.total,
    paymentMethod: order.paymentMethod,
    deliveryZone: order.deliveryZone,
    division: order.address.division,
    district: order.address.district,
    upazila: order.address.upazila,
    createdAt: order.createdAt,
    updatedAt: order.updatedAt,
  });
});

// ==========================================
// CONTACT FORM
// ==========================================

app.post('/api/contact', contactLimiter, (req, res) => {
  const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
  const email = typeof req.body?.email === 'string' ? req.body.email.trim() : '';
  const mobile = typeof req.body?.mobile === 'string' ? req.body.mobile.trim() : '';
  const subject = typeof req.body?.subject === 'string' ? req.body.subject.trim() : '';
  const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';

  if (name.length < 2 || name.length > 120) {
    res.status(400).json({ error: 'Please enter a valid name (2–120 characters).' });
    return;
  }
  if (!email || email.length > 180 || !isValidEmail(email)) {
    res.status(400).json({ error: 'Please enter a valid email address.' });
    return;
  }
  if (mobile.length > 24) {
    res.status(400).json({ error: 'Please enter a valid mobile number.' });
    return;
  }
  if (subject.length < 3 || subject.length > 160) {
    res.status(400).json({ error: 'Please provide a brief subject (3–160 characters).' });
    return;
  }
  if (message.length < 10 || message.length > 2000) {
    res.status(400).json({ error: 'Please enter a message between 10 and 2000 characters.' });
    return;
  }

  const db = loadDb();
  const submission = {
    id: `msg-${crypto.randomUUID()}`,
    name: name.slice(0, 100),
    email: email.slice(0, 150),
    mobile: mobile.slice(0, 20) || undefined,
    subject: subject.slice(0, 160),
    message: message.slice(0, 2000),
    createdAt: new Date().toISOString(),
  };
  db.contactSubmissions.unshift(submission);
  saveDb(db);

  res.status(201).json({
    saved: true,
    emailDelivered: false,
    message:
      'Thank you! Your message has been received by the BazarMart BD support team. For faster replies, reach us anytime on WhatsApp (+880 1766-784315).',
  });
});

// ==========================================
// CUSTOMER ACCOUNT ROUTES
// ==========================================

app.post('/api/auth/register', authLimiter, (req, res) => {
  const fullName = typeof req.body?.fullName === 'string' ? req.body.fullName.trim() : '';
  const mobileRaw = typeof req.body?.mobile === 'string' ? req.body.mobile.trim() : '';
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (fullName.length < 2) {
    res.status(400).json({ error: 'Enter your full name.' });
    return;
  }
  if (!isValidBangladeshMobile(mobileRaw)) {
    res.status(400).json({ error: 'Enter a valid Bangladesh mobile number.' });
    return;
  }
  if (!email || !isValidEmail(email)) {
    res.status(400).json({ error: 'Enter a valid email address.' });
    return;
  }
  const confirmPassword =
    typeof req.body?.confirmPassword === 'string' ? req.body.confirmPassword : undefined;

  if (!evaluatePasswordPolicy(password).valid) {
    res.status(400).json({
      error: 'Password must be at least 8 characters and include at least one letter and one number.',
    });
    return;
  }
  if (confirmPassword !== undefined && confirmPassword !== password) {
    res.status(400).json({ error: 'Passwords do not match.' });
    return;
  }

  const db = loadDb();
  const normalizedMobile = normalizeBangladeshMobile(mobileRaw);
  const exists = db.customers.some((c) => c.email === email || c.mobile === normalizedMobile);
  if (exists) {
    res.status(409).json({ error: 'An account with this email or mobile number already exists.' });
    return;
  }

  const customer = {
    id: `cust-${crypto.randomUUID()}`,
    fullName,
    mobile: normalizedMobile,
    email,
    passwordHash: hashPassword(password),
    savedAddresses: [],
    createdAt: new Date().toISOString(),
  };

  db.customers.push(customer);
  saveDb(db);

  const token = signSessionToken({
    sub: customer.id,
    role: 'customer',
    email: customer.email,
    name: customer.fullName,
  });

  res.status(201).json({
    token,
    profile: {
      id: customer.id,
      fullName: customer.fullName,
      mobile: customer.mobile,
      email: customer.email,
      savedAddresses: customer.savedAddresses,
      createdAt: customer.createdAt,
    },
  });
});

app.post('/api/auth/login', authLimiter, (req, res) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  if (!email || !password) {
    res.status(400).json({ error: 'Email and password are required.' });
    return;
  }
  const db = loadDb();
  const customer = db.customers.find((c) => c.email === email);
  if (!customer || !verifyPassword(password, customer.passwordHash)) {
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }

  const token = signSessionToken({
    sub: customer.id,
    role: 'customer',
    email: customer.email,
    name: customer.fullName,
  });

  res.json({
    token,
    profile: {
      id: customer.id,
      fullName: customer.fullName,
      mobile: customer.mobile,
      email: customer.email,
      savedAddresses: customer.savedAddresses,
      createdAt: customer.createdAt,
    },
  });
});

app.get('/api/account/me', requireCustomerAuth, (req, res) => {
  const db = loadDb();
  const customer = db.customers.find((c) => c.id === req.session?.sub);
  if (!customer) {
    res.status(404).json({ error: 'Account not found.' });
    return;
  }
  const orders = db.orders.filter(
    (o) => o.customerId === customer.id || normalizeBangladeshMobile(o.mobile) === customer.mobile
  );
  res.json({
    profile: {
      id: customer.id,
      fullName: customer.fullName,
      mobile: customer.mobile,
      email: customer.email,
      savedAddresses: customer.savedAddresses,
      createdAt: customer.createdAt,
    },
    orders,
  });
});

app.get('/api/account/firebase-orders', async (req, res) => {
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({ error: 'Firebase authentication required.' });
    return;
  }
  const fbUser = await verifyFirebaseIdToken(token);
  if (!fbUser) {
    res.status(401).json({ error: 'Invalid or expired Firebase session token.' });
    return;
  }
  const db = loadDb();
  const ownerId = `fb:${fbUser.uid}`;
  const orders = db.orders.filter((o) => o.customerId === ownerId);
  res.json({ orders });
});

app.post('/api/account/addresses', requireCustomerAuth, (req, res) => {
  const db = loadDb();
  const customer = db.customers.find((c) => c.id === req.session?.sub);
  if (!customer) {
    res.status(404).json({ error: 'Account not found.' });
    return;
  }
  const label = typeof req.body?.label === 'string' ? req.body.label.trim() : 'Home';
  const recipientName = typeof req.body?.recipientName === 'string' ? req.body.recipientName.trim() : '';
  const mobileRaw = typeof req.body?.mobile === 'string' ? req.body.mobile.trim() : '';
  const division = typeof req.body?.division === 'string' ? req.body.division.trim() : '';
  const district = typeof req.body?.district === 'string' ? req.body.district.trim() : '';
  const upazila = typeof req.body?.upazila === 'string' ? req.body.upazila.trim() : '';
  const fullAddress = typeof req.body?.fullAddress === 'string' ? req.body.fullAddress.trim() : '';

  if (recipientName.length < 2 || !isValidBangladeshMobile(mobileRaw) || !division || !district || upazila.length < 2 || fullAddress.length < 8) {
    res.status(400).json({ error: 'Please complete all required address fields.' });
    return;
  }

  const entry = {
    id: `addr-${crypto.randomUUID()}`,
    label: label.slice(0, 40) || 'Address',
    recipientName: recipientName.slice(0, 100),
    mobile: normalizeBangladeshMobile(mobileRaw),
    division,
    district,
    upazila,
    fullAddress: fullAddress.slice(0, 300),
  };

  customer.savedAddresses.push(entry);
  saveDb(db);
  res.status(201).json({ savedAddresses: customer.savedAddresses });
});

app.delete('/api/account/addresses/:id', requireCustomerAuth, (req, res) => {
  const db = loadDb();
  const customer = db.customers.find((c) => c.id === req.session?.sub);
  if (!customer) {
    res.status(404).json({ error: 'Account not found.' });
    return;
  }
  customer.savedAddresses = customer.savedAddresses.filter((a) => a.id !== req.params.id);
  saveDb(db);
  res.json({ savedAddresses: customer.savedAddresses });
});

// ==========================================
// ADMIN AUTHENTICATION (ENV PASSCODE OR FIRST-RUN CLAIM)
// ==========================================

app.get('/api/admin/auth-status', (_req, res) => {
  const db = loadDb();
  const envConfigured = getEnvAdminPasscode().length > 0;
  res.json({
    setupRequired: !envConfigured && !db.adminPasswordHash,
    envOverrideActive: envConfigured,
    adminEmailConfigured: Boolean(getEnvAdminEmail() || db.adminEmail),
  });
});

app.post('/api/admin/claim', authLimiter, (req, res) => {
  const db = loadDb();
  if (getEnvAdminPasscode().length > 0 || db.adminPasswordHash) {
    res.status(409).json({ error: 'Admin access is already configured.' });
    return;
  }
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  if (!email || !isValidEmail(email)) {
    res.status(400).json({ error: 'Enter a valid admin email address.' });
    return;
  }
  if (!evaluatePasswordPolicy(password).valid) {
    res.status(400).json({
      error: 'Choose an admin password of at least 8 characters with at least one letter and one number.',
    });
    return;
  }
  db.adminEmail = email;
  db.adminPasswordHash = hashPassword(password);
  saveDb(db);

  const token = signSessionToken(
    { sub: 'admin-owner', role: 'admin', email, name: 'Store Admin' },
    60 * 60 * 12
  );
  res.status(201).json({ token, email });
});

app.post('/api/admin/login', adminAuthLimiter, (req, res) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  if (!email || !password) {
    res.status(400).json({ error: 'Enter both your admin email and password.' });
    return;
  }
  const envPass = getEnvAdminPasscode();
  const envEmail = getEnvAdminEmail();
  const db = loadDb();

  const expectedEmail = envEmail || db.adminEmail || DEFAULT_ADMIN_EMAIL;
  const emailValid = safeEqualString(email, expectedEmail.toLowerCase());

  let passValid = false;
  if (envPass.length > 0) {
    passValid = safeEqualString(password, envPass);
  } else if (db.adminPasswordHash) {
    passValid = verifyPassword(password, db.adminPasswordHash);
  } else {
    res.status(400).json({ error: 'Admin setup is required first.' });
    return;
  }

  if (!emailValid || !passValid) {
    res.status(401).json({ error: 'Invalid admin email or password.' });
    return;
  }

  const token = signSessionToken(
    { sub: 'admin-owner', role: 'admin', email: expectedEmail, name: 'Store Admin' },
    60 * 60 * 12
  );
  res.json({ token, email: expectedEmail });
});

app.post('/api/admin/change-credentials', requireAdminAuth, (req, res) => {
  const db = loadDb();
  if (getEnvAdminPasscode().length > 0) {
    res.status(400).json({
      error: 'Credentials are currently overridden by ADMIN_PASSCODE in server environment secrets.',
    });
    return;
  }
  const currentPassword = typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
  const newEmail = typeof req.body?.newEmail === 'string' ? req.body.newEmail.trim().toLowerCase() : '';
  const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';

  if (!db.adminPasswordHash || !verifyPassword(currentPassword, db.adminPasswordHash)) {
    res.status(401).json({ error: 'Current password is incorrect.' });
    return;
  }
  if (newEmail && !isValidEmail(newEmail)) {
    res.status(400).json({ error: 'Enter a valid email address.' });
    return;
  }
  if (newPassword && !evaluatePasswordPolicy(newPassword).valid) {
    res.status(400).json({
      error: 'New password must be at least 8 characters with at least one letter and one number.',
    });
    return;
  }
  if (newEmail) db.adminEmail = newEmail;
  if (newPassword) db.adminPasswordHash = hashPassword(newPassword);
  saveDb(db);
  res.json({ updated: true, email: db.adminEmail });
});

// ==========================================
// PROTECTED ADMIN ROUTES
// ==========================================

app.get('/api/admin/overview', requireAdminAuth, (_req, res) => {
  const db = loadDb();
  const nonCancelled = db.orders.filter((o) => o.status !== 'Cancelled' && o.status !== 'Returned');
  const totalRevenue = nonCancelled.reduce((sum, o) => sum + o.total, 0);

  let estimatedProfit = 0;
  for (const order of nonCancelled) {
    for (const item of order.items) {
      const prod = db.products.find((p) => p.id === item.productId);
      if (prod) {
        estimatedProfit +=
          calculateExpectedProfit(item.unitPrice, prod.supplierCost, prod.applicableExpenses) *
          item.quantity;
      }
    }
  }

  const stats: AdminOverviewStats = {
    totalOrders: db.orders.length,
    pendingOrders: db.orders.filter((o) => o.status === 'Pending').length,
    deliveredOrders: db.orders.filter((o) => o.status === 'Delivered').length,
    totalRevenue,
    estimatedProfit,
    totalProducts: db.products.length,
    lowStockProducts: db.products.filter((p) => p.stock <= 5).length,
    totalCustomers: db.customers.length,
    totalBlogPosts: db.blogPosts.length,
    publishedBlogPosts: db.blogPosts.filter((p) => p.published).length,
    activeCoupons: db.coupons.filter((c) => c.isActive).length,
    totalEbooks: db.products.filter((p) => p.categorySlug === 'ebooks').length,
    totalContacts: db.contactSubmissions.length,
  };

  res.json({
    stats,
    recentOrders: db.orders.slice(0, 8),
    supplierStatus: supplierService.getStatus(),
    contactSubmissions: db.contactSubmissions,
    adminEmail: db.adminEmail || getEnvAdminEmail() || DEFAULT_ADMIN_EMAIL,
  });
});

app.post('/api/admin/upload-image', requireAdminAuth, (req, res) => {
  const dataUrl = typeof req.body?.dataUrl === 'string' ? req.body.dataUrl : '';
  const match = /^data:image\/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
  if (!match) {
    res.status(400).json({ error: 'Upload a valid PNG, JPEG, or WebP image.' });
    return;
  }
  const extRaw = match[1].toLowerCase();
  const ext = extRaw === 'jpeg' ? 'jpg' : extRaw;
  const buf = Buffer.from(match[2], 'base64');
  if (buf.length === 0 || buf.length > 2 * 1024 * 1024) {
    res.status(400).json({ error: 'Image must be smaller than 2 MB.' });
    return;
  }
  // Magic byte validation
  const isPng = buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
  const isJpg = buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  const isWebp = buf.length > 12 && buf.slice(0, 4).toString('ascii') === 'RIFF' && buf.slice(8, 12).toString('ascii') === 'WEBP';
  if ((ext === 'png' && !isPng) || (ext === 'jpg' && !isJpg) || (ext === 'webp' && !isWebp)) {
    res.status(400).json({ error: 'Uploaded file signature does not match image format.' });
    return;
  }
  if (!fs.existsSync(UPLOADS_DIR)) {
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  }
  const filename = `${crypto.randomUUID()}.${ext}`;
  const dest = path.resolve(UPLOADS_DIR, filename);
  if (!dest.startsWith(UPLOADS_DIR + path.sep)) {
    res.status(400).json({ error: 'Invalid upload destination.' });
    return;
  }
  fs.writeFileSync(dest, buf);
  res.status(201).json({ url: `/api/uploads/${filename}`, size: buf.length });
});

app.get('/api/admin/products', requireAdminAuth, (_req, res) => {
  const db = loadDb();
  res.json(db.products);
});

app.post('/api/admin/products', requireAdminAuth, (req, res) => {
  const db = loadDb();
  const b = req.body as Partial<AdminProduct> & { imageUrl?: string };
  const name = typeof b.name === 'string' ? b.name.trim() : '';
  const sku = typeof b.sku === 'string' && b.sku.trim() ? b.sku.trim().toUpperCase() : `BM-${Date.now().toString().slice(-5)}`;
  const categorySlug = typeof b.categorySlug === 'string' ? b.categorySlug : 'lifestyle-products';
  const category = db.categories.find((c) => c.slug === categorySlug);
  const sellingPrice = Number(b.sellingPrice);
  const originalPrice = b.originalPrice ? Number(b.originalPrice) : undefined;
  const supplierCost = Number(b.supplierCost ?? 0);
  const applicableExpenses = Number(b.applicableExpenses ?? 0);
  const stock = Number(b.stock ?? 0);

  if (name.length < 2) {
    res.status(400).json({ error: 'Product name is required.' });
    return;
  }
  if (!Number.isFinite(sellingPrice) || sellingPrice <= 0) {
    res.status(400).json({ error: 'Selling price must be greater than zero.' });
    return;
  }
  if (!Number.isFinite(supplierCost) || supplierCost < 0 || !Number.isFinite(applicableExpenses) || applicableExpenses < 0) {
    res.status(400).json({ error: 'Costs and expenses cannot be negative.' });
    return;
  }
  if (!Number.isInteger(stock) || stock < 0) {
    res.status(400).json({ error: 'Stock must be a non-negative integer.' });
    return;
  }

  const imageUrl = typeof b.imageUrl === 'string' && b.imageUrl.trim() ? b.imageUrl.trim() : '';
  if (imageUrl && !isSafeAssetUrl(imageUrl)) {
    res.status(400).json({ error: 'Image URL must use https:// or a safe relative / path.' });
    return;
  }

  const slugBase = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  const nowIso = new Date().toISOString();

  const newProduct: AdminProduct = {
    id: `prod-${crypto.randomUUID().slice(0, 8)}`,
    sku,
    slug: `${slugBase}-${Math.floor(Math.random() * 900 + 100)}`,
    name,
    categorySlug: category?.slug || 'lifestyle-products',
    categoryName: category?.name || 'Lifestyle Products',
    subcategory: typeof b.subcategory === 'string' && b.subcategory.trim() ? b.subcategory.trim() : 'General',
    brand: typeof b.brand === 'string' && b.brand.trim() ? b.brand.trim() : 'BazarMart Studio',
    description: typeof b.description === 'string' && b.description.trim() ? b.description.trim() : 'Quality product available with nationwide Cash on Delivery.',
    features: Array.isArray(b.features) && b.features.length > 0 ? b.features.filter((f) => typeof f === 'string' && f.trim()) : ['Standard Cash on Delivery available across Bangladesh'],
    specs: Array.isArray(b.specs) ? b.specs : [],
    sellingPrice: Math.round(sellingPrice),
    originalPrice: originalPrice && originalPrice > sellingPrice ? Math.round(originalPrice) : undefined,
    supplierCost: Math.round(supplierCost),
    applicableExpenses: Math.round(applicableExpenses),
    supplierSku: typeof b.supplierSku === 'string' ? b.supplierSku.trim() : undefined,
    supplierSource: 'sample-local',
    stock,
    images: imageUrl
      ? [{ url: imageUrl, alt: name, caption: 'Primary product image' }]
      : [{ url: '', alt: name, variantStyle: 'studio-svg', svgKind: 'accessory', caption: 'Placeholder visual' }],
    variants: Array.isArray(b.variants) ? b.variants : [],
    tags: Array.isArray(b.tags) ? b.tags : ['new'],
    deliveryEstimateDhaka: '1–2 working days',
    deliveryEstimateOutside: '3–5 working days',
    returnWindowDays: db.settings.defaultReturnDays,
    isSampleData: true,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  db.products.unshift(newProduct);
  saveDb(db);
  res.status(201).json(newProduct);
});

app.put('/api/admin/products/:id', requireAdminAuth, (req, res) => {
  const db = loadDb();
  const idx = db.products.findIndex((p) => p.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Product not found.' });
    return;
  }
  const current = db.products[idx];
  const b = req.body as Partial<AdminProduct> & { imageUrl?: string };

  const sellingPrice = b.sellingPrice !== undefined ? Number(b.sellingPrice) : current.sellingPrice;
  const stock = b.stock !== undefined ? Number(b.stock) : current.stock;
  const supplierCost = b.supplierCost !== undefined ? Number(b.supplierCost) : current.supplierCost;
  const applicableExpenses =
    b.applicableExpenses !== undefined ? Number(b.applicableExpenses) : current.applicableExpenses;

  if (!Number.isFinite(sellingPrice) || sellingPrice <= 0 || !Number.isInteger(stock) || stock < 0) {
    res.status(400).json({ error: 'Invalid price or stock quantity.' });
    return;
  }

  let images = current.images;
  if (typeof b.imageUrl === 'string' && b.imageUrl.trim()) {
    if (!isSafeAssetUrl(b.imageUrl.trim())) {
      res.status(400).json({ error: 'Invalid image URL.' });
      return;
    }
    images = [{ url: b.imageUrl.trim(), alt: b.name || current.name, caption: 'Primary image' }, ...current.images.slice(1)];
  }

  const category =
    typeof b.categorySlug === 'string'
      ? db.categories.find((c) => c.slug === b.categorySlug)
      : undefined;

  const allowedTags = ['featured', 'bestseller', 'new', 'deal', 'recommended'] as const;
  const nextTags = Array.isArray(b.tags)
    ? b.tags.filter((t): t is (typeof allowedTags)[number] => allowedTags.includes(t as (typeof allowedTags)[number]))
    : current.tags;

  const updated: AdminProduct = {
    ...current,
    name: typeof b.name === 'string' && b.name.trim() ? b.name.trim() : current.name,
    sku: typeof b.sku === 'string' && b.sku.trim() ? b.sku.trim().toUpperCase() : current.sku,
    brand: typeof b.brand === 'string' && b.brand.trim() ? b.brand.trim() : current.brand,
    subcategory: typeof b.subcategory === 'string' && b.subcategory.trim() ? b.subcategory.trim() : current.subcategory,
    categorySlug: category ? category.slug : current.categorySlug,
    categoryName: category ? category.name : current.categoryName,
    description: typeof b.description === 'string' ? b.description.trim() : current.description,
    sellingPrice: Math.round(sellingPrice),
    originalPrice:
      b.originalPrice !== undefined
        ? Number(b.originalPrice) > sellingPrice
          ? Math.round(Number(b.originalPrice))
          : undefined
        : current.originalPrice,
    supplierCost: Math.max(0, Math.round(supplierCost)),
    applicableExpenses: Math.max(0, Math.round(applicableExpenses)),
    stock,
    tags: nextTags,
    images,
    updatedAt: new Date().toISOString(),
  };

  db.products[idx] = updated;
  saveDb(db);
  res.json(updated);
});

app.delete('/api/admin/products/:id', requireAdminAuth, (req, res) => {
  const db = loadDb();
  const next = db.products.filter((p) => p.id !== req.params.id);
  if (next.length === db.products.length) {
    res.status(404).json({ error: 'Product not found.' });
    return;
  }
  db.products = next;
  saveDb(db);
  res.json({ deleted: true });
});

app.post('/api/admin/categories', requireAdminAuth, (req, res) => {
  const db = loadDb();
  const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
  const description = typeof req.body?.description === 'string' ? req.body.description.trim() : '';
  const parentGroup = typeof req.body?.parentGroup === 'string' ? req.body.parentGroup.trim() : 'General';
  if (name.length < 2) {
    res.status(400).json({ error: 'Category name is required.' });
    return;
  }
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  if (db.categories.some((c) => c.slug === slug)) {
    res.status(409).json({ error: 'Category already exists.' });
    return;
  }
  const cat: Category = {
    id: `cat-${crypto.randomUUID().slice(0, 8)}`,
    slug,
    name,
    description: description || `Curated selection of ${name}.`,
    parentGroup,
    subcategories: [],
    featured: false,
    bannerSubtitle: description || `Explore ${name} at BazarMart BD.`,
  };
  db.categories.push(cat);
  saveDb(db);
  res.status(201).json(cat);
});

app.put('/api/admin/categories/:id', requireAdminAuth, (req, res) => {
  const db = loadDb();
  const cat = db.categories.find((c) => c.id === req.params.id);
  if (!cat) {
    res.status(404).json({ error: 'Category not found.' });
    return;
  }
  const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
  const parentGroup = typeof req.body?.parentGroup === 'string' ? req.body.parentGroup.trim() : '';
  const description = typeof req.body?.description === 'string' ? req.body.description.trim() : undefined;
  if (name.length >= 2) cat.name = name;
  if (parentGroup) cat.parentGroup = parentGroup;
  if (description !== undefined) cat.description = description;
  if (typeof req.body?.featured === 'boolean') cat.featured = req.body.featured;
  saveDb(db);
  res.json(cat);
});

app.delete('/api/admin/categories/:id', requireAdminAuth, (req, res) => {
  const db = loadDb();
  const cat = db.categories.find((c) => c.id === req.params.id);
  if (!cat) {
    res.status(404).json({ error: 'Category not found.' });
    return;
  }
  db.categories = db.categories.filter((c) => c.id !== req.params.id);
  saveDb(db);
  res.json({ deleted: true });
});

// ==========================================
// ADMIN COUPONS MANAGEMENT
// ==========================================

app.get('/api/admin/coupons', requireAdminAuth, (_req, res) => {
  const db = loadDb();
  res.json({
    coupons: db.coupons,
    showOnHomepage: Boolean(db.settings.showCouponsOnHomepage),
  });
});

app.patch('/api/admin/coupons/homepage-visibility', requireAdminAuth, (req, res) => {
  const db = loadDb();
  db.settings.showCouponsOnHomepage = Boolean(req.body?.showOnHomepage);
  saveDb(db);
  res.json({ showOnHomepage: db.settings.showCouponsOnHomepage, settings: db.settings });
});

app.post('/api/admin/coupons', requireAdminAuth, (req, res) => {
  const db = loadDb();
  const code = typeof req.body?.code === 'string' ? req.body.code.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '') : '';
  const type = req.body?.type === 'percent' ? 'percent' : 'fixed';
  const value = Number(req.body?.value);
  const minSubtotal = Number(req.body?.minSubtotal ?? 0);
  const maxDiscount = req.body?.maxDiscount !== undefined && req.body?.maxDiscount !== '' ? Number(req.body.maxDiscount) : undefined;
  const description = typeof req.body?.description === 'string' ? req.body.description.trim() : '';
  const badgeText = typeof req.body?.badgeText === 'string' && req.body.badgeText.trim()
    ? req.body.badgeText.trim()
    : type === 'percent'
      ? `${value}% OFF`
      : `৳${Math.round(value)} OFF`;

  if (code.length < 3 || code.length > 24) {
    res.status(400).json({ error: 'Coupon code must be 3 to 24 letters or numbers.' });
    return;
  }
  if (!Number.isFinite(value) || value <= 0 || (type === 'percent' && value > 95)) {
    res.status(400).json({ error: 'Enter a valid discount value.' });
    return;
  }
  if (db.coupons.some((c) => c.code === code)) {
    res.status(409).json({ error: `Coupon code "${code}" already exists.` });
    return;
  }
  const nowIso = new Date().toISOString();
  const item: CouponItem = {
    id: `cpn-${crypto.randomUUID().slice(0, 8)}`,
    code,
    type,
    value: Math.round(value),
    maxDiscount: maxDiscount && Number.isFinite(maxDiscount) && maxDiscount > 0 ? Math.round(maxDiscount) : undefined,
    minSubtotal: Number.isFinite(minSubtotal) && minSubtotal >= 0 ? Math.round(minSubtotal) : 0,
    description: description || (type === 'percent' ? `${Math.round(value)}% off your order` : `৳${Math.round(value)} off your order`),
    badgeText,
    isActive: req.body?.isActive !== false,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  db.coupons.unshift(item);
  saveDb(db);
  res.status(201).json(item);
});

app.put('/api/admin/coupons/:id', requireAdminAuth, (req, res) => {
  const db = loadDb();
  const item = db.coupons.find((c) => c.id === req.params.id);
  if (!item) {
    res.status(404).json({ error: 'Coupon not found.' });
    return;
  }
  if (typeof req.body?.isActive === 'boolean') item.isActive = req.body.isActive;
  if (req.body?.type === 'percent' || req.body?.type === 'fixed') item.type = req.body.type;
  if (req.body?.value !== undefined) {
    const v = Number(req.body.value);
    if (!Number.isFinite(v) || v <= 0 || (item.type === 'percent' && v > 95)) {
      res.status(400).json({ error: 'Invalid discount value.' });
      return;
    }
    item.value = Math.round(v);
  }
  if (req.body?.minSubtotal !== undefined) {
    const ms = Number(req.body.minSubtotal);
    if (Number.isFinite(ms) && ms >= 0) item.minSubtotal = Math.round(ms);
  }
  if (req.body?.maxDiscount !== undefined) {
    const md = Number(req.body.maxDiscount);
    item.maxDiscount = Number.isFinite(md) && md > 0 ? Math.round(md) : undefined;
  }
  if (typeof req.body?.description === 'string') item.description = req.body.description.trim();
  if (typeof req.body?.badgeText === 'string' && req.body.badgeText.trim()) item.badgeText = req.body.badgeText.trim();
  item.updatedAt = new Date().toISOString();
  saveDb(db);
  res.json(item);
});

app.delete('/api/admin/coupons/:id', requireAdminAuth, (req, res) => {
  const db = loadDb();
  const next = db.coupons.filter((c) => c.id !== req.params.id);
  if (next.length === db.coupons.length) {
    res.status(404).json({ error: 'Coupon not found.' });
    return;
  }
  db.coupons = next;
  saveDb(db);
  res.json({ deleted: true });
});

// ==========================================
// ADMIN BLOG / UPDATES MANAGEMENT
// ==========================================

app.get('/api/admin/blog', requireAdminAuth, (_req, res) => {
  const db = loadDb();
  const posts = [...db.blogPosts].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
  res.json(posts);
});

app.post('/api/admin/blog', requireAdminAuth, (req, res) => {
  const db = loadDb();
  const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
  const excerpt = typeof req.body?.excerpt === 'string' ? req.body.excerpt.trim() : '';
  const content = typeof req.body?.content === 'string' ? req.body.content.trim() : '';
  const author = typeof req.body?.author === 'string' && req.body.author.trim() ? req.body.author.trim() : 'BazarMart BD Team';
  const rawCat = typeof req.body?.category === 'string' ? req.body.category.trim() : 'Update';
  const category: BlogCategory = BLOG_CATEGORIES.includes(rawCat as BlogCategory) ? (rawCat as BlogCategory) : 'Update';
  const coverImageUrl = typeof req.body?.coverImageUrl === 'string' ? req.body.coverImageUrl.trim() : '';

  if (title.length < 3 || content.length < 10) {
    res.status(400).json({ error: 'Article title and content are required.' });
    return;
  }
  if (coverImageUrl && !isSafeAssetUrl(coverImageUrl)) {
    res.status(400).json({ error: 'Cover image URL must use https:// or a safe relative / path.' });
    return;
  }

  const slugBase = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 64) || 'update';
  const slug = `${slugBase}-${Math.floor(Math.random() * 900 + 100)}`;
  const nowIso = new Date().toISOString();

  const post: BlogPost = {
    id: `blog-${crypto.randomUUID().slice(0, 8)}`,
    slug,
    title: title.slice(0, 180),
    category,
    author: author.slice(0, 80),
    excerpt: (excerpt || content.slice(0, 160)).slice(0, 320),
    content: content.slice(0, 20000),
    coverImageUrl,
    published: req.body?.published !== false,
    featured: Boolean(req.body?.featured),
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  db.blogPosts.unshift(post);
  saveDb(db);
  res.status(201).json(post);
});

app.put('/api/admin/blog/:id', requireAdminAuth, (req, res) => {
  const db = loadDb();
  const post = db.blogPosts.find((p) => p.id === req.params.id);
  if (!post) {
    res.status(404).json({ error: 'Article not found.' });
    return;
  }
  if (typeof req.body?.title === 'string' && req.body.title.trim().length >= 3) {
    post.title = req.body.title.trim().slice(0, 180);
  }
  if (typeof req.body?.category === 'string' && BLOG_CATEGORIES.includes(req.body.category as BlogCategory)) {
    post.category = req.body.category as BlogCategory;
  }
  if (typeof req.body?.author === 'string' && req.body.author.trim()) {
    post.author = req.body.author.trim().slice(0, 80);
  }
  if (typeof req.body?.excerpt === 'string') post.excerpt = req.body.excerpt.trim().slice(0, 320);
  if (typeof req.body?.content === 'string' && req.body.content.trim().length >= 5) {
    post.content = req.body.content.trim().slice(0, 20000);
  }
  if (typeof req.body?.coverImageUrl === 'string') {
    const trimmed = req.body.coverImageUrl.trim();
    if (trimmed && !isSafeAssetUrl(trimmed)) {
      res.status(400).json({ error: 'Invalid cover image URL.' });
      return;
    }
    post.coverImageUrl = trimmed;
  }
  if (typeof req.body?.published === 'boolean') post.published = req.body.published;
  if (typeof req.body?.featured === 'boolean') post.featured = req.body.featured;
  post.updatedAt = new Date().toISOString();
  saveDb(db);
  res.json(post);
});

app.delete('/api/admin/blog/:id', requireAdminAuth, (req, res) => {
  const db = loadDb();
  const next = db.blogPosts.filter((p) => p.id !== req.params.id);
  if (next.length === db.blogPosts.length) {
    res.status(404).json({ error: 'Article not found.' });
    return;
  }
  db.blogPosts = next;
  saveDb(db);
  res.json({ deleted: true });
});

app.delete('/api/admin/contacts/:id', requireAdminAuth, (req, res) => {
  const db = loadDb();
  db.contactSubmissions = db.contactSubmissions.filter((c) => c.id !== req.params.id);
  saveDb(db);
  res.json({ deleted: true });
});

app.get('/api/admin/orders/export-csv', requireAdminAuth, (_req, res) => {
  const db = loadDb();
  const header = ['Order Number', 'Date', 'Customer', 'Mobile', 'District', 'Status', 'Subtotal', 'Discount', 'Delivery', 'Total', 'Coupon', 'Items'].join(',');
  const rows = db.orders.map((o) =>
    [
      csvSafeCell(o.orderNumber),
      csvSafeCell(o.createdAt.slice(0, 10)),
      csvSafeCell(o.customerName),
      csvSafeCell(o.mobile),
      csvSafeCell(o.address.district),
      csvSafeCell(o.status),
      csvSafeCell(o.subtotal),
      csvSafeCell(o.discountAmount || 0),
      csvSafeCell(o.deliveryCharge),
      csvSafeCell(o.total),
      csvSafeCell(o.couponCode || ''),
      csvSafeCell(o.items.map((it) => `${it.name} x${it.quantity}`).join('; ')),
    ].join(',')
  );
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="bazarmart-orders.csv"');
  res.send([header, ...rows].join('\n'));
});

app.get('/api/admin/orders', requireAdminAuth, (_req, res) => {
  const db = loadDb();
  res.json(db.orders);
});

app.delete('/api/admin/orders/:id', requireAdminAuth, (req, res) => {
  const db = loadDb();
  const next = db.orders.filter((o) => o.id !== req.params.id);
  if (next.length === db.orders.length) {
    res.status(404).json({ error: 'Order not found.' });
    return;
  }
  db.orders = next;
  saveDb(db);
  res.json({ deleted: true });
});

app.patch('/api/admin/orders/:id/status', requireAdminAuth, (req, res) => {
  const db = loadDb();
  const order = db.orders.find((o) => o.id === req.params.id);
  if (!order) {
    res.status(404).json({ error: 'Order not found.' });
    return;
  }
  const nextStatus = req.body?.status as OrderStatus;
  const note = typeof req.body?.note === 'string' ? req.body.note.trim().slice(0, 300) : '';
  const supplierOrderRef =
    typeof req.body?.supplierOrderRef === 'string' ? req.body.supplierOrderRef.trim().slice(0, 80) : undefined;

  if (!ORDER_STATUSES.includes(nextStatus)) {
    res.status(400).json({ error: 'Invalid order status.' });
    return;
  }

  const nowIso = new Date().toISOString();
  order.status = nextStatus;
  if (supplierOrderRef !== undefined) {
    order.supplierOrderRef = supplierOrderRef || undefined;
    order.supplierSyncStatus = supplierOrderRef ? 'manual_required' : order.supplierSyncStatus;
  }
  order.statusHistory.push({
    status: nextStatus,
    timestamp: nowIso,
    note: note || `Status updated to ${nextStatus} by store admin.`,
    source: 'admin',
  });
  order.updatedAt = nowIso;
  saveDb(db);
  res.json(order);
});

app.post('/api/admin/orders/:id/forward-supplier', requireAdminAuth, async (req, res) => {
  const db = loadDb();
  const order = db.orders.find((o) => o.id === req.params.id);
  if (!order) {
    res.status(404).json({ error: 'Order not found.' });
    return;
  }
  const result = await supplierOrderService.forwardOrder(order);
  order.supplierSyncStatus = result.syncStatus;
  order.updatedAt = new Date().toISOString();
  saveDb(db);
  res.json({ order, result });
});

app.post('/api/admin/orders/:id/check-supplier-status', requireAdminAuth, async (req, res) => {
  const db = loadDb();
  const order = db.orders.find((o) => o.id === req.params.id);
  if (!order) {
    res.status(404).json({ error: 'Order not found.' });
    return;
  }
  const result = await supplierStatusService.checkOrderStatus(order);
  res.json(result);
});

app.get('/api/admin/customers', requireAdminAuth, (_req, res) => {
  const db = loadDb();
  // Never leak passwordHash
  res.json(
    db.customers.map((c) => ({
      id: c.id,
      fullName: c.fullName,
      mobile: c.mobile,
      email: c.email,
      savedAddressCount: c.savedAddresses.length,
      orderCount: db.orders.filter(
        (o) => o.customerId === c.id || normalizeBangladeshMobile(o.mobile) === c.mobile
      ).length,
      createdAt: c.createdAt,
    }))
  );
});

app.get('/api/admin/supplier/status', requireAdminAuth, (_req, res) => {
  res.json(supplierService.getStatus());
});

app.post('/api/admin/supplier/sync-catalog', requireAdminAuth, async (_req, res) => {
  const result = await supplierProductService.syncCatalog();
  res.json(result);
});

app.put('/api/admin/settings', requireAdminAuth, (req, res) => {
  const db = loadDb();
  const b = req.body as Partial<typeof db.settings>;
  const inside = Number(b.deliveryChargeInsideDhaka);
  const outside = Number(b.deliveryChargeOutsideDhaka);
  const free = Number(b.freeDeliveryThreshold);
  const retDays = Number(b.defaultReturnDays);

  if (Number.isFinite(inside) && inside >= 0) db.settings.deliveryChargeInsideDhaka = Math.round(inside);
  if (Number.isFinite(outside) && outside >= 0) db.settings.deliveryChargeOutsideDhaka = Math.round(outside);
  if (Number.isFinite(free) && free >= 0) db.settings.freeDeliveryThreshold = Math.round(free);
  if (typeof b.freeDeliveryEnabled === 'boolean') {
    db.settings.freeDeliveryEnabled = b.freeDeliveryEnabled;
  }
  if (typeof b.deliveryRatesConfirmed === 'boolean') {
    db.settings.deliveryRatesConfirmed = b.deliveryRatesConfirmed;
  }
  if (typeof b.deliveryRatesNote === 'string') {
    db.settings.deliveryRatesNote = b.deliveryRatesNote.trim().slice(0, 240);
  }
  if (Number.isFinite(retDays) && retDays >= 0) db.settings.defaultReturnDays = Math.round(retDays);
  if (typeof b.announcementText === 'string' && b.announcementText.trim()) {
    db.settings.announcementText = b.announcementText.trim().slice(0, 200);
  }
  if (typeof b.showAnnouncementBar === 'boolean') {
    db.settings.showAnnouncementBar = b.showAnnouncementBar;
  }
  if (typeof b.showCouponsOnHomepage === 'boolean') {
    db.settings.showCouponsOnHomepage = b.showCouponsOnHomepage;
  }
  if (typeof b.showBlogOnHomepage === 'boolean') {
    db.settings.showBlogOnHomepage = b.showBlogOnHomepage;
  }
  saveDb(db);
  res.json(db.settings);
});

// ==========================================
// TEMPORARY AUTHENTICATED MIGRATION BUNDLE DOWNLOAD
// Strictly requires: verified Firebase ID token + email_verified === true +
// live Firestore /admins/{uid}.enabled === true (checked using caller token).
// Never exposes the bundle publicly or modifies its contents.
// ==========================================

app.get('/api/admin/migration-bundle', migrationDownloadLimiter, async (req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');

  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({ error: 'Verified Firebase admin sign-in required.' });
    return;
  }

  const fbUser = await verifyFirebaseIdToken(token);
  if (!fbUser) {
    res.status(401).json({ error: 'Invalid or expired Firebase ID token.' });
    return;
  }
  if (!fbUser.emailVerified) {
    res.status(403).json({ error: 'Verified email address required.' });
    return;
  }
  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(fbUser.uid)) {
    res.status(403).json({ error: 'Invalid user identifier.' });
    return;
  }

  let projectId = '';
  let databaseId = '';
  try {
    const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as {
      projectId?: string;
      firestoreDatabaseId?: string;
    };
    projectId = (cfg.projectId || '').trim();
    databaseId = (cfg.firestoreDatabaseId || '').trim();
  } catch {
    res.status(500).json({ error: 'Firebase configuration unavailable.' });
    return;
  }
  if (!projectId || !databaseId) {
    res.status(500).json({ error: 'Firebase configuration incomplete.' });
    return;
  }

  // Authorize against live Firestore /admins/{uid} using the caller's own Bearer ID token
  try {
    const adminUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      projectId
    )}/databases/${encodeURIComponent(databaseId)}/documents/admins/${encodeURIComponent(
      fbUser.uid
    )}`;
    const adminRes = await fetch(adminUrl, {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(8000),
    });
    if (adminRes.status !== 200) {
      res.status(403).json({ error: 'Admin allowlist document not found or inaccessible.' });
      return;
    }
    const adminDoc = (await adminRes.json()) as {
      fields?: { enabled?: { booleanValue?: boolean } };
    };
    if (adminDoc.fields?.enabled?.booleanValue !== true) {
      res.status(403).json({ error: 'Admin account is not enabled.' });
      return;
    }
  } catch {
    res.status(502).json({ error: 'Could not verify admin allowlist status.' });
    return;
  }

  try {
    const dataDir = path.resolve(process.cwd(), 'data', 'migration');
    if (
      !MIGRATION_BUNDLE_PATH.startsWith(dataDir + path.sep) ||
      !fs.existsSync(MIGRATION_BUNDLE_PATH)
    ) {
      res.status(404).json({ error: 'Migration bundle not found.' });
      return;
    }
    const bytes = fs.readFileSync(MIGRATION_BUNDLE_PATH);
    const actualSha256 = crypto.createHash('sha256').update(bytes).digest('hex');
    if (actualSha256 !== EXPECTED_MIGRATION_BUNDLE_SHA256) {
      res.status(500).json({
        error: 'Bundle integrity check failed (SHA-256 mismatch). Download aborted.',
      });
      return;
    }

    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="firestore-migration-bundle.json"'
    );
    res.setHeader('X-Bundle-SHA256', actualSha256);
    res.setHeader('Content-Length', String(bytes.length));
    res.status(200).send(bytes);
  } catch {
    res.status(500).json({ error: 'Failed to read migration bundle.' });
  }
});

// JSON error fallback for unknown API routes
app.all('/api/*', (_req, res) => {
  res.status(404).json({ error: 'API route not found.' });
});

async function startServer() {
  // Never expose local data/, backups, migration bundles, env files, or server source directly over HTTP
  app.use((req, res, next) => {
    let rawPath = req.path || '';
    try {
      rawPath = decodeURIComponent(rawPath);
    } catch {
      res.status(400).json({ error: 'Invalid path.' });
      return;
    }
    const normalized = rawPath.replace(/\\/g, '/').replace(/\/+/g, '/').toLowerCase();
    const blocked =
      normalized === '/data' ||
      normalized.startsWith('/data/') ||
      normalized.includes('/data/') ||
      normalized === '/server' ||
      normalized.startsWith('/server/') ||
      normalized.includes('/server/') ||
      normalized.startsWith('/.env') ||
      normalized.includes('/.env') ||
      normalized === '/.git' ||
      normalized.startsWith('/.git/') ||
      normalized === '/.github' ||
      normalized.startsWith('/.github/') ||
      normalized.startsWith('/@fs/');
    if (blocked) {
      res.status(403).json({ error: 'Forbidden.' });
      return;
    }
    next();
  });

  const shouldRenderSeoHtml = (req: Request): boolean => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return false;
    const p = req.path || '/';
    if (
      p.startsWith('/api/') ||
      p.startsWith('/@') ||
      p.startsWith('/node_modules/') ||
      p.startsWith('/src/') ||
      p.startsWith('/assets/') ||
      p.startsWith('/.netlify/')
    ) {
      return false;
    }
    if (/\.[a-z0-9]{1,8}$/i.test(p)) return false;
    return true;
  };

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'custom',
    });
    app.use(vite.middlewares);
    app.use(async (req, res, next) => {
      if (!shouldRenderSeoHtml(req)) {
        next();
        return;
      }
      try {
        const indexPath = path.resolve(process.cwd(), 'index.html');
        const templateHtml = fs.readFileSync(indexPath, 'utf8');
        const origin = resolveSiteOrigin(process.env.SITE_URL || process.env.VITE_SITE_URL);
        const rawSearch = req.originalUrl.includes('?')
          ? req.originalUrl.slice(req.originalUrl.indexOf('?'))
          : '';
        const rendered = await renderSeoPage({
          templateHtml,
          pathname: req.path,
          search: rawSearch,
          origin,
          catalogLoader: seoCatalogLoader,
          cacheControlPublic: 'no-store',
          bypassCache: req.query.fresh === '1',
        });
        for (const [k, v] of Object.entries(rendered.headers)) {
          res.setHeader(k, v);
        }
        if (rendered.status >= 300 && rendered.status < 400) {
          res.status(rendered.status).end();
          return;
        }
        const transformed = await vite.transformIndexHtml(req.originalUrl, rendered.body);
        res.status(rendered.status).send(transformed);
      } catch (err) {
        next(err);
      }
    });
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir, { index: false }));
      app.get('*', async (req, res, next) => {
        if (!shouldRenderSeoHtml(req)) {
          res.status(404).end();
          return;
        }
        try {
          const indexPath = path.join(distDir, 'index.html');
          const templateHtml = fs.readFileSync(indexPath, 'utf8');
          const origin = resolveSiteOrigin(process.env.SITE_URL || process.env.VITE_SITE_URL);
          const rawSearch = req.originalUrl.includes('?')
            ? req.originalUrl.slice(req.originalUrl.indexOf('?'))
            : '';
          const rendered = await renderSeoPage({
            templateHtml,
            pathname: req.path,
            search: rawSearch,
            origin,
            catalogLoader: seoCatalogLoader,
            bypassCache: req.query.fresh === '1',
          });
          for (const [k, v] of Object.entries(rendered.headers)) {
            res.setHeader(k, v);
          }
          if (rendered.status >= 300 && rendered.status < 400) {
            res.status(rendered.status).end();
            return;
          }
          res.status(rendered.status).send(rendered.body);
        } catch (err) {
          next(err);
        }
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`BazarMart BD server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
