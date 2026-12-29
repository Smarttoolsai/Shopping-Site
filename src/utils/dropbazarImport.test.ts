import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  buildDescriptionSnippet,
  buildDropbazarDraftProduct,
  extractNumericSupplierId,
  extractSearchFallbackTokens,
  matchesSupplierProductQuery,
} from './dropbazarImport.ts';
import type { Category } from '../types/commerce.ts';

const MOCK_CATEGORIES: Category[] = [
  {
    id: 'cat-1',
    slug: 'mens-fashion',
    name: "Men's Fashion",
    nameBn: 'মেন্স ফ্যাশন',
    description: 'Shirts, Panjabi, T-Shirts',
    parentGroup: 'Fashion',
    subcategories: ['T-Shirts', 'Shirts'],
    featured: true,
    bannerSubtitle: '',
  },
  {
    id: 'cat-2',
    slug: 'electronics',
    name: 'Electronics & Audio',
    nameBn: 'ইলেকট্রনিক্স ও অডিও',
    description: 'Gadgets & Headphones',
    parentGroup: 'Tech',
    subcategories: ['Headphones'],
    featured: true,
    bannerSubtitle: '',
  },
];

const SAMPLE_DP = {
  id: 5055,
  title: 'Polyester Full Sleeve T-Shirt For Mens',
  description: 'Breathable export quality winter fabric with stylish collar design.',
  thumbnail: 'https://cdn.example.com/thumb.jpg',
  images: [
    'https://cdn.example.com/thumb.jpg',
    'https://cdn.example.com/2.jpg',
    'https://cdn.example.com/3.jpg',
    'https://cdn.example.com/4.jpg',
    'https://cdn.example.com/5.jpg',
    'https://cdn.example.com/6.jpg',
    'https://cdn.example.com/7.jpg',
  ],
  price: 120,
  suggested_price: 250,
  stock: true,
  categories: [{ id: 10, name: 'Mens Wear' }],
  variants: [{ id: 1, size: 'L', stock: true }],
};

test('extractNumericSupplierId extracts ID from numeric, hash, and DB-SKU queries', () => {
  assert.equal(extractNumericSupplierId('5055'), '5055');
  assert.equal(extractNumericSupplierId('#5055'), '5055');
  assert.equal(extractNumericSupplierId('DB-5055'), '5055');
  assert.equal(extractNumericSupplierId('sku: db 5055'), '5055');
  assert.equal(extractNumericSupplierId('cotton t-shirt 100'), null);
  assert.equal(extractNumericSupplierId(''), null);
});

test('matchesSupplierProductQuery matches ID, SKU, title, description, and category', () => {
  assert.equal(matchesSupplierProductQuery(SAMPLE_DP, '5055').matchReason, 'id');
  assert.equal(matchesSupplierProductQuery(SAMPLE_DP, 'DB-5055').matchReason, 'sku');
  assert.equal(matchesSupplierProductQuery(SAMPLE_DP, 'Full Sleeve').matchReason, 'title');
  assert.equal(matchesSupplierProductQuery(SAMPLE_DP, 'breathable export').matchReason, 'description');
  assert.equal(matchesSupplierProductQuery(SAMPLE_DP, 'Mens Wear').matchReason, 'category');
  assert.equal(matchesSupplierProductQuery(SAMPLE_DP, 'smartwatch bluetooth').matches, false);
});

test('extractSearchFallbackTokens keeps longest meaningful tokens without stop words', () => {
  const tokens = extractSearchFallbackTokens('best quality breathable cotton shirt for men');
  assert.ok(tokens.includes('breathable'));
  assert.ok(tokens.includes('cotton'));
  assert.ok(!tokens.includes('for'));
  assert.ok(!tokens.includes('best'));
});

test('buildDropbazarDraftProduct respects explicit targetCategorySlug and caps images at 6', () => {
  const explicit = buildDropbazarDraftProduct(SAMPLE_DP, {
    categories: MOCK_CATEGORIES,
    targetCategorySlug: 'electronics',
    nowIso: '2026-12-29T00:00:00.000Z',
  });
  assert.equal(explicit.usedAutoCategory, false);
  assert.equal(explicit.product.categorySlug, 'electronics');
  assert.equal(explicit.product.categoryName, 'Electronics & Audio');
  assert.equal(explicit.product.images.length, 6);
  assert.equal(explicit.product.sku, 'DB-5055');
  assert.equal(explicit.product.status, 'draft');
  assert.equal(explicit.product.isArchived, true);
});

test('buildDropbazarDraftProduct auto-categorizes when targetCategorySlug is __auto__', () => {
  const auto = buildDropbazarDraftProduct(SAMPLE_DP, {
    categories: MOCK_CATEGORIES,
    targetCategorySlug: '__auto__',
  });
  assert.equal(auto.usedAutoCategory, true);
  assert.equal(auto.product.categorySlug, 'mens-fashion');
});

test('buildDescriptionSnippet strips HTML and truncates cleanly', () => {
  const snippet = buildDescriptionSnippet('<p>Hello&nbsp;<b>World</b> &amp; friends!</p>', 40);
  assert.equal(snippet, 'Hello World & friends!');
});
