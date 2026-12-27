import test from 'node:test';
import assert from 'node:assert/strict';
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

function buildSyntheticValidMigrationBundle() {
  const products = Array.from({ length: 14 }, (_, idx) => {
    const num = idx + 1;
    if (num === 13) {
      return {
        id: 'prod-ebook-101',
        sku: 'BM-EBK-101',
        name: 'Synthetic Archived Guide One',
        categorySlug: 'ebooks',
        isArchived: true,
        images: [{ url: '/src/assets/sample-guide-1.jpg', alt: 'Synthetic guide cover 1' }],
      };
    }
    if (num === 14) {
      return {
        id: 'prod-ebook-102',
        sku: 'BM-EBK-102',
        name: 'Synthetic Archived Guide Two',
        categorySlug: 'ebooks',
        isArchived: true,
        images: [{ url: 'https://images.unsplash.com/photo-1544947950-fa07a98d237f?auto=format&fit=crop', alt: 'Synthetic guide cover 2' }],
      };
    }
    return {
      id: `prod-synth-${100 + num}`,
      sku: `BM-SYN-${100 + num}`,
      name: `Synthetic Product ${num}`,
      categorySlug: 'electronics',
      isArchived: false,
      images: [
        {
          url:
            num % 2 === 0
              ? `https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&sig=${num}`
              : `/assets/synthetic/product-${num}.webp`,
          alt: `Synthetic product ${num}`,
        },
      ],
    };
  });

  const productCosts = products.map((p, idx) => ({
    id: p.id,
    supplierCost: 500 + idx * 50,
    applicableExpenses: 40,
    supplierSource: 'sample-local',
  }));

  const categories = Array.from({ length: 11 }, (_, idx) => ({
    id: `cat-synth-${idx + 1}`,
    slug: `category-${idx + 1}`,
    name: `Synthetic Category ${idx + 1}`,
    isArchived: idx === 10,
  }));

  const coupons = [
    { id: 'cpn-synth-1', code: 'SYNTH10', type: 'percent', value: 10, isActive: true, publicOnHomepage: true },
    { id: 'cpn-synth-2', code: 'SYNTH100', type: 'fixed', value: 100, isActive: true, publicOnHomepage: true },
    { id: 'cpn-synth-3', code: 'SYNTHVIP', type: 'percent', value: 15, isActive: false, publicOnHomepage: false },
  ];

  const couponLookups = coupons.map((c) => ({
    id: c.code,
    code: c.code,
    type: c.type,
    value: c.value,
    isActive: c.isActive,
  }));

  const blogPosts = [
    {
      id: 'blog-synth-1',
      title: 'Synthetic Buying Guide',
      coverImageUrl: 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop',
      published: true,
    },
    {
      id: 'blog-synth-2',
      title: 'Synthetic Store Update',
      coverImageUrl: '/src/assets/synthetic-blog.jpg',
      published: true,
    },
  ];

  const settings = [
    {
      id: 'store',
      storeName: 'BazarMart BD',
      currencyCode: 'BDT',
      deliveryChargeInsideDhaka: 70,
      deliveryChargeOutsideDhaka: 130,
    },
    {
      id: 'private',
      deliveryRatesNote: 'Synthetic internal courier verification note.',
    },
  ];

  return {
    schemaVersion: 1,
    generatedAt: '2026-12-26T00:00:00.000Z',
    collections: {
      products,
      productCosts,
      categories,
      coupons,
      couponLookups,
      blogPosts,
      settings,
      orders: [],
      contactSubmissions: [],
    },
  };
}

test('synthetic firestore-migration-bundle passes full validation with expected counts, isolated costs, and archived ebooks', () => {
  const bundle = buildSyntheticValidMigrationBundle();
  const res = validateMigrationBundle(bundle);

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

test('validateMigrationBundle rejects leaked deliveryRatesNote, duplicate IDs, and unsafe image URLs', () => {
  const bundle = buildSyntheticValidMigrationBundle();
  bundle.collections.settings[0] = {
    ...bundle.collections.settings[0],
    deliveryRatesNote: 'leaked internal note',
  } as (typeof bundle.collections.settings)[0];
  bundle.collections.categories.push({ ...bundle.collections.categories[0] });
  bundle.collections.blogPosts[0] = {
    ...bundle.collections.blogPosts[0],
    coverImageUrl: 'http://insecure.example.com/banner.jpg',
  };
  bundle.collections.products[0].images[0].url = 'javascript:alert(1)';

  const res = validateMigrationBundle(bundle);
  assert.equal(res.valid, false);
  assert.ok(res.errors.some((e) => e.includes('settings/store') && e.includes('deliveryRatesNote')));
  assert.ok(res.errors.some((e) => e.includes('duplicate document id')));
  assert.ok(res.errors.some((e) => e.includes('coverImageUrl')));
  assert.ok(res.errors.some((e) => e.includes('invalid image URL')));
});
