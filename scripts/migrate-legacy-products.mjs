#!/usr/bin/env node
/**
 * Safe Legacy Product Migration Utility (DRY RUN by default).
 *
 * Inspects products (and optional productCosts) from a JSON export OR an
 * isolated Firestore Emulator / explicitly authorized live database.
 *
 * Safety invariants:
 * - Default mode is strictly DRY RUN (zero writes).
 * - NEVER automatically marks unknown/ambiguous legacy products `active`;
 *   missing/invalid statuses are proposed as `draft` for owner review.
 * - Refuses live Firestore writes unless `--apply` AND `--i-understand-live-write`
 *   are BOTH passed explicitly (or `FIRESTORE_EMULATOR_HOST` is set).
 * - Enforces bounded batch writes (<= 400 docs/batch).
 */
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const VALID_STATUSES = new Set(['draft', 'active', 'inactive', 'out_of_stock', 'archived']);
const MAX_BATCH_SIZE = 400;

export function analyzeLegacyProducts(products = [], productCosts = []) {
  const costMap = new Map(
    productCosts
      .filter((c) => c && typeof c.id === 'string')
      .map((c) => [c.id, c])
  );

  const skuOwners = new Map();
  for (const p of products) {
    const sku = String(p?.sku ?? '').trim().toUpperCase();
    if (!sku) continue;
    const list = skuOwners.get(sku) || [];
    list.push(p.id);
    skuOwners.set(sku, list);
  }

  const duplicateSkus = [];
  for (const [sku, ids] of skuOwners.entries()) {
    if (ids.length > 1) {
      duplicateSkus.push({ sku, productIds: ids });
    }
  }

  const summary = {
    total: products.length,
    missingStatus: 0,
    missingIsArchived: 0,
    invalidStatus: 0,
    missingSku: 0,
    duplicateSkuGroups: duplicateSkus.length,
    missingCostRecord: 0,
    needsUpdate: 0,
    alreadyCompliant: 0,
    proposedActive: 0,
    proposedDraftForReview: 0,
    proposedArchived: 0,
  };

  const proposals = [];

  for (const p of products) {
    if (!p || typeof p.id !== 'string') continue;
    const issues = [];
    const patch = {};

    const hasIsArchived = typeof p.isArchived === 'boolean';
    if (!hasIsArchived) {
      summary.missingIsArchived++;
      issues.push('missing_isArchived');
      patch.isArchived = p.status === 'archived';
    }

    const effectiveArchived = hasIsArchived ? p.isArchived : Boolean(patch.isArchived);
    const hasStatus = typeof p.status === 'string' && p.status.trim().length > 0;
    const rawStatus = hasStatus ? p.status.trim() : '';

    if (!hasStatus) {
      summary.missingStatus++;
      issues.push('missing_status');
      // NEVER blindly mark unknown legacy products active.
      if (effectiveArchived) {
        patch.status = 'archived';
        summary.proposedArchived++;
      } else {
        patch.status = 'draft';
        summary.proposedDraftForReview++;
      }
    } else if (!VALID_STATUSES.has(rawStatus)) {
      summary.invalidStatus++;
      issues.push(`invalid_status:${rawStatus}`);
      patch.status = effectiveArchived ? 'archived' : 'draft';
      if (effectiveArchived) summary.proposedArchived++;
      else summary.proposedDraftForReview++;
    } else if (rawStatus === 'active') {
      summary.proposedActive++;
    }

    const sku = String(p.sku ?? '').trim().toUpperCase();
    if (!sku) {
      summary.missingSku++;
      issues.push('missing_sku');
    } else if ((skuOwners.get(sku) || []).length > 1) {
      issues.push(`duplicate_sku:${sku}`);
    }

    const cost = costMap.get(p.id);
    if (!cost || typeof cost.supplierCost !== 'number' || !Number.isFinite(cost.supplierCost) || cost.supplierCost <= 0) {
      summary.missingCostRecord++;
      issues.push('missing_private_cost');
    }

    const hasPatch = Object.keys(patch).length > 0;
    if (hasPatch) {
      summary.needsUpdate++;
    } else {
      summary.alreadyCompliant++;
    }

    proposals.push({
      id: p.id,
      name: String(p.name || ''),
      currentStatus: hasStatus ? rawStatus : null,
      currentIsArchived: hasIsArchived ? p.isArchived : null,
      issues,
      patch,
      needsUpdate: hasPatch,
    });
  }

  return {
    mode: 'dry_run',
    summary,
    duplicateSkus,
    proposals,
    backupGuidance: [
      'Export Firestore collections (products, productCosts, productSupplierMappings) before any write.',
      'Store timestamped backup outside the repository with owner-only access.',
      'Run against staging or local emulator first and verify public product queries after migration.',
    ],
    rollbackGuidance: [
      'Keep the pre-migration JSON snapshot containing original status/isArchived per product ID.',
      'Restore affected document fields in batches <= 400 if any unintended visibility change occurs.',
    ],
  };
}

function parseArgs(argv) {
  const args = {
    input: '',
    apply: false,
    allowLiveWrite: false,
    batchSize: 200,
    projectId: process.env.FIREBASE_PROJECT_ID || '',
    databaseId: process.env.FIREBASE_FIRESTORE_DATABASE_ID || '',
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--input') args.input = argv[++i] || '';
    else if (a === '--apply') args.apply = true;
    else if (a === '--i-understand-live-write') args.allowLiveWrite = true;
    else if (a === '--batch-size') args.batchSize = Math.min(MAX_BATCH_SIZE, Math.max(1, Number(argv[++i] || 200)));
    else if (a === '--project') args.projectId = argv[++i] || '';
    else if (a === '--database') args.databaseId = argv[++i] || '';
  }
  return args;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.input) {
    const raw = JSON.parse(readFileSync(args.input, 'utf8'));
    const products = Array.isArray(raw) ? raw : Array.isArray(raw.products) ? raw.products : [];
    const productCosts = Array.isArray(raw.productCosts) ? raw.productCosts : [];
    const report = analyzeLegacyProducts(products, productCosts);
    console.log(JSON.stringify(report, null, 2));
    if (args.apply) {
      console.error('Refusing --apply when reading from a static --input JSON file (dry-run only).');
      process.exit(1);
    }
    return;
  }

  const isEmulator = Boolean(process.env.FIRESTORE_EMULATOR_HOST);
  if (args.apply && !isEmulator && !args.allowLiveWrite) {
    console.error(
      'SAFETY BLOCK: --apply against a non-emulator database requires explicit --i-understand-live-write.'
    );
    process.exit(1);
  }
  if (!args.projectId) {
    console.error('Usage: node scripts/migrate-legacy-products.mjs --input <export.json>  (DRY RUN)');
    console.error('   or: FIRESTORE_EMULATOR_HOST=... node scripts/migrate-legacy-products.mjs --project <id> --database <db> [--apply]');
    process.exit(1);
  }
  if (!args.databaseId && !isEmulator) {
    console.error('Named Firestore database ID (--database or FIREBASE_FIRESTORE_DATABASE_ID) is required.');
    process.exit(1);
  }

  const { initializeApp, getApps } = await import('firebase-admin/app');
  const { getFirestore } = await import('firebase-admin/firestore');
  const app = getApps().length ? getApps()[0] : initializeApp({ projectId: args.projectId });
  const db = args.databaseId && args.databaseId !== '(default)' ? getFirestore(app, args.databaseId) : getFirestore(app);

  const [prodSnap, costSnap] = await Promise.all([
    db.collection('products').get(),
    db.collection('productCosts').get(),
  ]);
  const products = prodSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
  const productCosts = costSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
  const report = analyzeLegacyProducts(products, productCosts);
  report.mode = args.apply ? 'apply' : 'dry_run';

  if (!args.apply) {
    console.log(JSON.stringify(report, null, 2));
    return;
  }

  const toUpdate = report.proposals.filter((p) => p.needsUpdate);
  let applied = 0;
  const failures = [];
  for (let i = 0; i < toUpdate.length; i += args.batchSize) {
    const chunk = toUpdate.slice(i, i + args.batchSize);
    const batch = db.batch();
    for (const item of chunk) {
      batch.update(db.doc(`products/${item.id}`), item.patch);
    }
    try {
      await batch.commit();
      applied += chunk.length;
    } catch (err) {
      failures.push({ offset: i, count: chunk.length, error: err instanceof Error ? err.message : String(err) });
    }
  }

  console.log(JSON.stringify({ ...report, applied, failures }, null, 2));
  if (failures.length > 0) process.exit(1);
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  main().catch((err) => {
    console.error('Migration failed:', err instanceof Error ? err.message : String(err));
    process.exit(1);
  });
}
