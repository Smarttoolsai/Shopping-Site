#!/usr/bin/env node
/**
 * BazarMart BD — Read-Only Migration Bundle Dry-Run Validator
 *
 * Strictly local and read-only: NEVER writes to Firestore, NEVER modifies backups,
 * and NEVER prints secrets. Run before executing the one-time import in
 * /admin -> Data Migration.
 *
 * Usage:
 *   node scripts/validate-migration-bundle.mjs [path-to-bundle.json]
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const bundlePath = path.resolve(process.argv[2] || 'data/migration/firestore-migration-bundle.json');
const SAFE_ID_RE = /^[a-zA-Z0-9_-]{1,128}$/;
const PRIVATE_PRODUCT_FIELDS = ['supplierCost', 'applicableExpenses', 'supplierSku', 'supplierSource'];

const EXPECTED_COUNTS = {
  products: 14,
  productCosts: 14,
  categories: 11,
  coupons: 3,
  couponLookups: 3,
  blogPosts: 2,
  settings: 2,
  orders: 0,
  contactSubmissions: 0,
};

function isValidUrl(raw) {
  const value = String(raw || '').trim();
  if (!value) return true;
  if (value.length > 500) return false;
  if (/^(data:|blob:|javascript:|vbscript:|file:|http:\/\/|\/\/)/i.test(value)) return false;
  if (value.startsWith('/assets/') || value.startsWith('/src/assets/')) {
    return !value.includes('..') && !/\s/.test(value);
  }
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' && parsed.hostname.length > 0;
  } catch {
    return false;
  }
}

if (!fs.existsSync(bundlePath)) {
  console.error(`FAIL: Bundle file not found at ${bundlePath}`);
  process.exit(1);
}

const rawBytes = fs.readFileSync(bundlePath);
const sha256 = crypto.createHash('sha256').update(rawBytes).digest('hex');
const bundle = JSON.parse(rawBytes.toString('utf8'));
const collections = bundle?.collections || {};
const errors = [];
const warnings = [];
const summary = {};

for (const colName of Object.keys(EXPECTED_COUNTS)) {
  const records = Array.isArray(collections[colName]) ? collections[colName] : [];
  const seenIds = new Set();
  const duplicateIds = [];

  for (const rec of records) {
    const id = String(rec?.id || '');
    if (!SAFE_ID_RE.test(id)) {
      errors.push(`${colName}: invalid document id "${id}"`);
      continue;
    }
    if (seenIds.has(id)) duplicateIds.push(id);
    seenIds.add(id);

    if (colName === 'products') {
      for (const field of PRIVATE_PRODUCT_FIELDS) {
        if (field in rec) {
          errors.push(`products/${id}: private field "${field}" leaked into public product document`);
        }
      }
      if ((id.includes('ebook') || rec.categorySlug === 'ebooks') && rec.isArchived !== true) {
        errors.push(`products/${id}: archived eBook must have isArchived === true`);
      }
      for (const img of Array.isArray(rec.images) ? rec.images : []) {
        if (!isValidUrl(img?.url)) {
          errors.push(`products/${id}: invalid image URL "${String(img?.url || '').slice(0, 60)}"`);
        }
      }
    }

    if (colName === 'categories' && rec.slug === 'ebooks' && rec.isArchived !== true) {
      errors.push(`categories/${id}: ebooks category must have isArchived === true`);
    }

    if (colName === 'settings' && id === 'store' && 'deliveryRatesNote' in rec) {
      errors.push('settings/store: private field "deliveryRatesNote" leaked into public store settings');
    }

    if (colName === 'blogPosts' && !isValidUrl(rec.coverImageUrl)) {
      errors.push(`blogPosts/${id}: invalid coverImageUrl "${String(rec.coverImageUrl || '').slice(0, 60)}"`);
    }
  }

  if (duplicateIds.length > 0) {
    errors.push(`${colName}: duplicate IDs found -> ${duplicateIds.join(', ')}`);
  }

  const expected = EXPECTED_COUNTS[colName];
  if (records.length !== expected) {
    warnings.push(`${colName}: count ${records.length} differs from baseline ${expected}`);
  }

  summary[colName] = {
    expected,
    actual: records.length,
    uniqueIds: seenIds.size,
    idempotentSafe: duplicateIds.length === 0,
  };
}

console.log(JSON.stringify({ bundlePath, sha256, dryRun: true, liveWrites: 0, summary, warnings, errors }, null, 2));

if (errors.length > 0) {
  process.exit(1);
}
