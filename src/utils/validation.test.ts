import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  buildOrderRequestPayload,
  escapeCsvCell,
  generateOrderNumber,
  isSafeDocumentId,
  isValidImageUrl,
  sanitizeImageUrl,
  slugifyText,
  validateMigrationBundle,
} from './validation';

test('isValidImageUrl accepts HTTPS and bundled static asset paths and blocks unsafe or base64 URLs', () => {
  assert.equal(isValidImageUrl(''), true);
  assert.equal(isValidImageUrl('https://images.unsplash.com/photo-123?auto=format&fit=crop'), true);
  assert.equal(isValidImageUrl('/src/assets/hero.jpg'), true);
  assert.equal(isValidImageUrl('/assets/products/watch.webp'), true);

  assert.equal(isValidImageUrl('data:image/png;base64,iVBORw0KGgo='), false);
  assert.equal(isValidImageUrl('blob:https://bazarmartbd.com/abc'), false);
  assert.equal(isValidImageUrl('javascript:alert(1)'), false);
  assert.equal(isValidImageUrl('http://example.com/img.jpg'), false);
  assert.equal(isValidImageUrl('//evil.com/img.jpg'), false);
  assert.equal(isValidImageUrl('/assets/../secret.json'), false);
  assert.equal(isValidImageUrl('/src/assets/bad file.png'), false);

  assert.throws(() => sanitizeImageUrl('data:image/jpeg;base64,abc'), /Base64\/data URLs/);
});

test('isSafeDocumentId, slugifyText, and generateOrderNumber produce safe values', () => {
  assert.equal(isSafeDocumentId('prod-101'), true);
  assert.equal(isSafeDocumentId('prod_ebook_101'), true);
  assert.equal(isSafeDocumentId('../admins/abc'), false);
  assert.equal(isSafeDocumentId('bad/id'), false);
  assert.equal(isSafeDocumentId(''), false);

  assert.equal(slugifyText('  Meridian Classic Watch!  '), 'meridian-classic-watch');
  const orderNum = generateOrderNumber(new Date('2026-12-26T00:00:00Z'), '1226-ABCD');
  assert.equal(orderNum, 'BM-2026-1226-ABCD');
});

test('escapeCsvCell neutralizes formula injection and escapes quotes', () => {
  assert.equal(escapeCsvCell('=CMD|"/c calc"!A0'), '"\'=CMD|""/c calc""!A0"');
  assert.equal(escapeCsvCell('+8801712345678'), '"\'+8801712345678"');
  assert.equal(escapeCsvCell('@SUM(A1:A2)'), '"\'@SUM(A1:A2)"');
  assert.equal(escapeCsvCell('Normal "quoted" text'), '"Normal ""quoted"" text"');
});

test('buildOrderRequestPayload enforces pending_manual_review and unverified pricing invariants', () => {
  const payload = buildOrderRequestPayload({
    orderId: 'ord_test_1',
    orderNumber: 'BM-2026-TEST',
    ownerId: 'uid_abc123',
    customerName: 'Amina Rahman',
    mobile: '01712345678',
    email: 'amina@example.com',
    address: {
      division: 'Dhaka',
      district: 'Dhaka',
      upazila: 'Mirpur',
      fullAddress: 'House 10, Road 4, Mirpur 10',
    },
    items: [
      {
        productId: 'prod-101',
        sku: 'BM-101',
        name: 'Test Item',
        quantity: 2,
        unitPrice: 1500,
        lineTotal: 999999, // deliberately tampered; payload must recompute unitPrice * qty
        imageUrl: 'javascript:alert(1)', // deliberately unsafe; payload must blank it
      },
    ],
    estimatedSubtotal: 3000,
    estimatedDeliveryCharge: 70,
    estimatedDiscountAmount: 100,
    deliveryZone: 'inside-dhaka',
    couponCode: 'bazar10',
  });

  assert.equal(payload.status, 'pending_manual_review');
  assert.equal(payload.pricingVerified, false);
  assert.equal(payload.paymentStatus, 'unpaid_cod_pending');
  assert.equal(payload.paymentMethod, 'COD');
  assert.equal(payload.stockDeductedManually, false);
  assert.equal(payload.supplierSyncStatus, 'manual_required');
  assert.equal(payload.ownerId, 'uid_abc123');
  assert.equal(payload.couponCode, 'BAZAR10');
  assert.equal(payload.estimatedTotal, 2970);

  const items = payload.items as Array<Record<string, unknown>>;
  assert.equal(items[0].lineTotal, 3000);
  assert.equal(items[0].imageUrl, '');
});

test('validateMigrationBundle rejects base64 images and exposed supplierCost fields', () => {
  const badBundle = {
    collections: {
      products: [
        {
          id: 'prod-1',
          supplierCost: 500,
          images: [{ url: 'data:image/png;base64,abc', alt: 'bad' }],
        },
      ],
      categories: [],
      coupons: [],
      couponLookups: [],
      blogPosts: [],
      settings: [],
      orders: [],
      contactSubmissions: [],
      productCosts: [],
    },
  };
  const res = validateMigrationBundle(badBundle);
  assert.equal(res.valid, false);
  assert.equal(res.hasBase64Image, true);
  assert.ok(res.errors.some((e) => e.includes('productCosts')));
  assert.ok(res.errors.some((e) => e.includes('Base64')));
});

test('real local firestore-migration-bundle.json passes full validation with expected counts and archived ebooks', () => {
  const bundlePath = path.resolve(process.cwd(), 'data/migration/firestore-migration-bundle.json');
  assert.ok(fs.existsSync(bundlePath), 'Expected data/migration/firestore-migration-bundle.json to exist');
  const parsed = JSON.parse(fs.readFileSync(bundlePath, 'utf8'));
  const res = validateMigrationBundle(parsed);

  assert.equal(res.valid, true, `Validation errors: ${res.errors.join('; ')}`);
  assert.equal(res.hasBase64Image, false);
  assert.equal(res.counts.products, 14);
  assert.equal(res.counts.productCosts, 14);
  assert.equal(res.counts.categories, 11);
  assert.equal(res.counts.coupons, 3);
  assert.equal(res.counts.couponLookups, 3);
  assert.equal(res.counts.blogPosts, 2);
  assert.equal(res.counts.settings, 2);
  assert.ok(res.archivedEbookIds.includes('prod-ebook-101'));
  assert.ok(res.archivedEbookIds.includes('prod-ebook-102'));
});
