import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const sourcePath = path.resolve('data/store.json');
const outDir = path.resolve('data/migration');
const outPath = path.join(outDir, 'firestore-migration-bundle.json');

if (!fs.existsSync(sourcePath)) {
  console.error('Missing data/store.json');
  process.exit(1);
}

const raw = fs.readFileSync(sourcePath, 'utf8');
const sha256 = crypto.createHash('sha256').update(raw).digest('hex');
const store = JSON.parse(raw);

const isBase64 = (url) => typeof url === 'string' && /^data:/i.test(url.trim());

const products = [];
const productCosts = [];

for (const p of store.products || []) {
  const isArchived = p.categorySlug === 'ebooks' || String(p.id).includes('ebook');
  const images = Array.isArray(p.images)
    ? p.images.filter((img) => img && !isBase64(img.url))
    : [];
  const {
    supplierCost = 0,
    applicableExpenses = 0,
    supplierSku,
    supplierSource = 'sample-local',
    ...publicFields
  } = p;

  products.push({
    ...publicFields,
    images,
    isArchived,
  });

  const normalizedSupplierSource =
    typeof supplierSource === 'string' && /^[a-z0-9_-]{1,48}$/.test(supplierSource.trim().toLowerCase())
      ? supplierSource.trim().toLowerCase()
      : 'sample-local';

  productCosts.push({
    id: p.id,
    supplierCost: Math.max(0, Math.round(Number(supplierCost) || 0)),
    applicableExpenses: Math.max(0, Math.round(Number(applicableExpenses) || 0)),
    ...(supplierSku ? { supplierSku: String(supplierSku) } : {}),
    supplierSource: normalizedSupplierSource,
  });
}

const categories = (store.categories || []).map((c) => ({
  ...c,
  isArchived: c.slug === 'ebooks' || c.id === 'cat-ebooks',
}));

const showCouponsOnHomepage = Boolean(store.settings?.showCouponsOnHomepage);
const coupons = (store.coupons || []).map((c) => ({
  ...c,
  code: String(c.code || '').toUpperCase(),
  publicOnHomepage: showCouponsOnHomepage,
}));

const couponLookups = coupons.map((c) => ({
  id: c.code,
  code: c.code,
  type: c.type,
  value: c.value,
  minSubtotal: c.minSubtotal ?? 0,
  ...(typeof c.maxDiscount === 'number' ? { maxDiscount: c.maxDiscount } : {}),
  badgeText: c.badgeText || '',
  description: c.description || '',
  isActive: c.isActive !== false,
}));

const blogPosts = (store.blogPosts || []).map((b) => ({
  ...b,
  coverImageUrl: isBase64(b.coverImageUrl) ? '' : b.coverImageUrl || '',
}));

const { deliveryRatesNote = '', ...publicStoreSettings } = store.settings || {};
const settings = [
  {
    id: 'store',
    ...publicStoreSettings,
    showCouponsOnHomepage,
  },
  {
    id: 'private',
    deliveryRatesNote,
  },
];

const orders = (store.orders || []).map((o) => ({
  ...o,
  pricingVerified: Boolean(o.pricingVerified),
  stockDeductedManually: Boolean(o.stockDeductedManually),
  paymentStatus: o.paymentStatus || 'unpaid_cod_pending',
  supplierSyncStatus: o.supplierSyncStatus || 'manual_required',
}));

const contactSubmissions = store.contactSubmissions || [];

const bundle = {
  schemaVersion: '1.0-option1-starter',
  generatedAt: new Date().toISOString(),
  sourceFile: 'data/store.json',
  sourceSha256: sha256,
  note: 'Keep this file private (do NOT place in src/ or public/). Import via /admin -> Data Migration using an allowlisted admin account.',
  summary: {
    products: products.length,
    archivedProducts: products.filter((p) => p.isArchived).map((p) => p.id),
    productCosts: productCosts.length,
    categories: categories.length,
    archivedCategories: categories.filter((c) => c.isArchived).map((c) => c.id),
    coupons: coupons.length,
    couponLookups: couponLookups.length,
    blogPosts: blogPosts.length,
    settings: settings.length,
    orders: orders.length,
    contactSubmissions: contactSubmissions.length,
    legacyCustomersInJson: (store.customers || []).length,
  },
  collections: {
    products,
    productCosts,
    categories,
    coupons,
    couponLookups,
    blogPosts,
    settings,
    orders,
    contactSubmissions,
  },
};

fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(outPath, JSON.stringify(bundle, null, 2), 'utf8');
console.log('MIGRATION_BUNDLE_CREATED=' + outPath);
console.log('SUMMARY=' + JSON.stringify(bundle.summary));
console.log('SOURCE_SHA256=' + sha256);
