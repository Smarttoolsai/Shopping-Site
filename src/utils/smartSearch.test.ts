import test from 'node:test';
import assert from 'node:assert/strict';
import type { Category, PublicProduct } from '../types/commerce';
import {
  damerauLevenshtein,
  diceSimilarity,
  getSearchSuggestions,
  normalizeText,
  parseSearchIntent,
  phoneticKey,
  simpleSmartTextMatch,
  smartSearchProducts,
  splitHighlightSegments,
} from './smartSearch';

function makeProduct(overrides: Partial<PublicProduct> & Pick<PublicProduct, 'id' | 'name' | 'sku' | 'categorySlug' | 'categoryName'>): PublicProduct {
  return {
    slug: overrides.id,
    brand: 'BazarMart',
    subcategory: '',
    description: '',
    sellingPrice: 1500,
    originalPrice: undefined,
    stock: 10,
    tags: [],
    features: [],
    variants: [],
    specs: [],
    images: [],
    deliveryEstimateDhaka: '1-2 days',
    deliveryEstimateOutside: '3-5 days',
    returnWindowDays: 7,
    isSampleData: true,
    isArchived: false,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

function makeCategory(id: string, name: string, slug: string, subcategories: string[]): Category {
  return {
    id,
    name,
    slug,
    subcategories,
    description: `${name} collection`,
    parentGroup: 'General',
    featured: true,
    bannerSubtitle: `Shop ${name}`,
  };
}

const SAMPLE_CATEGORIES: Category[] = [
  makeCategory('c1', 'Watches & Accessories', 'watches-accessories', ['Chronograph', 'Smart Watches']),
  makeCategory('c2', 'Electronics', 'electronics', ['Audio & Gadgets', 'Headphones']),
  makeCategory('c3', 'Mobile Accessories', 'mobile-accessories', ['Charging Cases', 'Cables']),
  makeCategory('c4', "Men's Fashion", 'mens-fashion', ['Shirts', 'Trousers']),
  makeCategory('c5', "Women's Fashion", 'womens-fashion', ['Scarves', 'Tunics']),
  makeCategory('c6', 'Kitchen & Dining', 'kitchen-dining', ['Coffee & Tea', 'Drinkware']),
  makeCategory('c7', 'Home & Living', 'home-living', ['Serving Trays', 'Decor']),
  makeCategory('c8', 'Beauty & Personal Care', 'beauty-personal-care', ['Skincare', 'Serums']),
];

const SAMPLE_PRODUCTS: PublicProduct[] = [
  makeProduct({
    id: 'p-watch',
    name: 'Heritage Leather Chronograph Watch',
    sku: 'BM-WATCH-001',
    brand: 'Kronos',
    categorySlug: 'watches-accessories',
    categoryName: 'Watches & Accessories',
    subcategory: 'Chronograph',
    description: 'Classic analog wristwatch with full-grain leather strap and sapphire mineral dial.',
    sellingPrice: 3850,
    originalPrice: 4600,
    stock: 12,
    tags: ['bestseller', 'featured', 'deal'],
    features: ['Water resistant 5ATM', 'Leather strap'],
  }),
  makeProduct({
    id: 'p-headphone',
    name: 'QuietWave ANC Wireless Over-Ear Headphones',
    sku: 'BM-AUD-002',
    brand: 'QuietWave',
    categorySlug: 'electronics',
    categoryName: 'Electronics',
    subcategory: 'Headphones',
    description: 'Bluetooth 5.3 active noise cancelling studio audio headphones with 40h battery.',
    sellingPrice: 4990,
    originalPrice: 5990,
    stock: 8,
    tags: ['bestseller', 'deal'],
    features: ['Bluetooth 5.3', 'USB-C fast charge'],
  }),
  makeProduct({
    id: 'p-shirt',
    name: 'Breathable Oxford Linen Shirt',
    sku: 'BM-MEN-003',
    brand: 'Dhaka Loom',
    categorySlug: 'mens-fashion',
    categoryName: "Men's Fashion",
    subcategory: 'Shirts',
    description: 'Tailored casual cotton-linen shirt for men, ideal for summer wear.',
    sellingPrice: 1650,
    stock: 20,
    tags: ['new', 'featured'],
    variants: [{ id: 'v1', label: 'Navy Blue / L', type: 'color', value: 'Navy Blue', hex: '#1e3a8a' }],
  }),
  makeProduct({
    id: 'p-trouser',
    name: 'Relaxed Cotton Chino Trousers',
    sku: 'BM-MEN-004',
    brand: 'Dhaka Loom',
    categorySlug: 'mens-fashion',
    categoryName: "Men's Fashion",
    subcategory: 'Trousers',
    description: 'Soft brushed cotton stretch trousers for everyday comfort.',
    sellingPrice: 1450,
    stock: 15,
    tags: ['new'],
  }),
  makeProduct({
    id: 'p-scarf',
    name: 'Ivory Herringbone Travel Scarf',
    sku: 'BM-WMN-005',
    brand: 'Nila Studio',
    categorySlug: 'womens-fashion',
    categoryName: "Women's Fashion",
    subcategory: 'Scarves',
    description: 'Lightweight cotton-silk blend scarf and shawl for women.',
    sellingPrice: 980,
    stock: 0,
    tags: ['featured'],
  }),
  makeProduct({
    id: 'p-coffee',
    name: 'Ceramic Pour-Over Coffee Set',
    sku: 'BM-KIT-006',
    brand: 'ClayCraft',
    categorySlug: 'kitchen-dining',
    categoryName: 'Kitchen & Dining',
    subcategory: 'Coffee & Tea',
    description: 'Handcrafted ceramic dripper and matching mug for rich morning brews.',
    sellingPrice: 1850,
    stock: 9,
    tags: ['bestseller'],
  }),
  makeProduct({
    id: 'p-tumbler',
    name: 'Double-Wall Stainless Steel Travel Tumbler',
    sku: 'BM-KIT-007',
    brand: 'AeroSip',
    categorySlug: 'kitchen-dining',
    categoryName: 'Kitchen & Dining',
    subcategory: 'Drinkware',
    description: 'Insulated vacuum water flask keeps drinks cold 24h and hot 12h.',
    sellingPrice: 890,
    stock: 25,
    tags: ['deal'],
  }),
  makeProduct({
    id: 'p-tray',
    name: 'Solid Oak Serving Tray',
    sku: 'BM-HOM-008',
    brand: 'TimberHaus',
    categorySlug: 'home-living',
    categoryName: 'Home & Living',
    subcategory: 'Serving Trays',
    description: 'Natural wooden organizer tray for dining table or living room decor.',
    sellingPrice: 1290,
    stock: 6,
    tags: [],
  }),
  makeProduct({
    id: 'p-serum',
    name: 'HydraGlow Vitamin C Facial Serum',
    sku: 'BM-BTY-009',
    brand: 'HydraGlow',
    categorySlug: 'beauty-personal-care',
    categoryName: 'Beauty & Personal Care',
    subcategory: 'Serums',
    description: 'Brightening skincare serum with hyaluronic acid for daily glow.',
    sellingPrice: 1150,
    originalPrice: 1400,
    stock: 18,
    tags: ['bestseller', 'deal'],
  }),
  makeProduct({
    id: 'p-cable',
    name: 'Braided 60W USB-C Charging Cable',
    sku: 'BM-MOB-010',
    brand: 'VoltEdge',
    categorySlug: 'mobile-accessories',
    categoryName: 'Mobile Accessories',
    subcategory: 'Cables',
    description: 'Durable nylon braided Type-C fast charging cord for phones and laptops.',
    sellingPrice: 490,
    stock: 40,
    tags: ['bestseller'],
  }),
];

test('normalizeText converts Bengali digits and cleans punctuation', () => {
  assert.equal(normalizeText('১৫০০ টাকার নিচে!'), '1500 টাকার নিচে');
  assert.equal(normalizeText('USB-C  Cable’s'), 'usb c cables');
});

test('core distance and phonetic helpers handle transpositions and Banglish', () => {
  assert.equal(damerauLevenshtein('wacth', 'watch'), 1);
  assert.equal(phoneticKey('hedfone'), phoneticKey('headphone'));
  assert.ok(diceSimilarity('chronograph', 'chrongraph') >= 0.6);
});

test('exact, multi-word out-of-order, and compact SKU search', () => {
  assert.equal(smartSearchProducts(SAMPLE_PRODUCTS, 'chronograph').products[0]?.id, 'p-watch');
  assert.equal(smartSearchProducts(SAMPLE_PRODUCTS, 'shirt linen oxford').products[0]?.id, 'p-shirt');
  assert.equal(smartSearchProducts(SAMPLE_PRODUCTS, 'bmwatch001').products[0]?.id, 'p-watch');
});

test('typo tolerance catches transpositions, missing vowels, repeats, phonetic, and compound words', () => {
  assert.equal(smartSearchProducts(SAMPLE_PRODUCTS, 'wacth').products[0]?.id, 'p-watch');
  assert.equal(smartSearchProducts(SAMPLE_PRODUCTS, 'wtch').products[0]?.id, 'p-watch');
  assert.equal(smartSearchProducts(SAMPLE_PRODUCTS, 'waaatch').products[0]?.id, 'p-watch');
  assert.equal(smartSearchProducts(SAMPLE_PRODUCTS, 'shrt').products[0]?.id, 'p-shirt');
  assert.equal(smartSearchProducts(SAMPLE_PRODUCTS, 'hedfone').products[0]?.id, 'p-headphone');
  assert.equal(smartSearchProducts(SAMPLE_PRODUCTS, 'blututh').products[0]?.id, 'p-headphone');
  assert.equal(smartSearchProducts(SAMPLE_PRODUCTS, 'cofffee').products[0]?.id, 'p-coffee');
  assert.equal(smartSearchProducts(SAMPLE_PRODUCTS, 'trosur').products[0]?.id, 'p-trouser');
  assert.equal(smartSearchProducts(SAMPLE_PRODUCTS, 'serm').products[0]?.id, 'p-serum');
  assert.equal(smartSearchProducts(SAMPLE_PRODUCTS, 'tamblar').products[0]?.id, 'p-tumbler');
  assert.equal(smartSearchProducts(SAMPLE_PRODUCTS, 'cabel').products[0]?.id, 'p-cable');
  assert.equal(smartSearchProducts(SAMPLE_PRODUCTS, 'usbc').products[0]?.id, 'p-cable');
  assert.equal(smartSearchProducts(SAMPLE_PRODUCTS, 'overear').products[0]?.id, 'p-headphone');
  assert.equal(smartSearchProducts(SAMPLE_PRODUCTS, 'pourover').products[0]?.id, 'p-coffee');
});

test('Bengali and Banglish queries including nukta spelling variants work accurately', () => {
  assert.equal(smartSearchProducts(SAMPLE_PRODUCTS, 'ghori').products[0]?.id, 'p-watch');
  assert.equal(smartSearchProducts(SAMPLE_PRODUCTS, 'ঘড়ি').products[0]?.id, 'p-watch');
  assert.equal(smartSearchProducts(SAMPLE_PRODUCTS, 'ঘড়ি').products[0]?.id, 'p-watch');
  assert.equal(smartSearchProducts(SAMPLE_PRODUCTS, 'হেডফন').products[0]?.id, 'p-headphone');
  assert.equal(smartSearchProducts(SAMPLE_PRODUCTS, 'হেডফোন').products[0]?.id, 'p-headphone');
  assert.equal(smartSearchProducts(SAMPLE_PRODUCTS, 'ইয়ারফন').products[0]?.id, 'p-headphone');
  assert.equal(smartSearchProducts(SAMPLE_PRODUCTS, 'সিরাম').products[0]?.id, 'p-serum');
  assert.equal(smartSearchProducts(SAMPLE_PRODUCTS, 'কফি মগ').products[0]?.id, 'p-coffee');
  assert.equal(smartSearchProducts(SAMPLE_PRODUCTS, 'শার্ট').products[0]?.id, 'p-shirt');
  assert.equal(smartSearchProducts(SAMPLE_PRODUCTS, 'স্কার্ফ').products[0]?.id, 'p-scarf');
});

test('parseSearchIntent parses English, Banglish, and Bengali price/stock/tag cues', () => {
  const underEn = parseSearchIntent('watch under 4000');
  assert.equal(underEn.maxPrice, 4000);
  assert.equal(underEn.strippedQuery, 'watch');

  const belowEn = parseSearchIntent('shirt below 2000');
  assert.equal(belowEn.maxPrice, 2000);
  assert.equal(belowEn.strippedQuery, 'shirt');

  const rangeEn = parseSearchIntent('500 to 1500');
  assert.equal(rangeEn.minPrice, 500);
  assert.equal(rangeEn.maxPrice, 1500);

  const aboveEn = parseSearchIntent('above 2000');
  assert.equal(aboveEn.minPrice, 2000);

  const budgetEn = parseSearchIntent('budget shirt');
  assert.equal(budgetEn.isBudget, true);
  assert.equal(budgetEn.strippedQuery, 'shirt');

  const underBn = parseSearchIntent('১৫০০ টাকার নিচে');
  assert.equal(underBn.maxPrice, 1500);
  assert.equal(underBn.hasIntent, true);

  const rangeBn = parseSearchIntent('৫০০ থেকে ২০০০');
  assert.equal(rangeBn.minPrice, 500);
  assert.equal(rangeBn.maxPrice, 2000);

  const dealStock = parseSearchIntent('deals in stock');
  assert.equal(dealStock.tag, 'deal');
  assert.equal(dealStock.inStockOnly, true);
});

test('intent filtering and stop-word resilience return accurate products', () => {
  const under1500 = smartSearchProducts(SAMPLE_PRODUCTS, '১৫০০ টাকার নিচে');
  assert.ok(under1500.products.length > 0);
  assert.ok(under1500.products.every((p) => p.sellingPrice <= 1500));

  const natural = smartSearchProducts(SAMPLE_PRODUCTS, 'i want a good shirt for men under 2000 taka');
  assert.equal(natural.products[0]?.id, 'p-shirt');
  assert.ok(natural.products.every((p) => p.sellingPrice <= 2000));

  const inStockOnly = smartSearchProducts(SAMPLE_PRODUCTS, 'scarf in stock');
  assert.equal(inStockOnly.products.length, 0);
});

test('garbage query returns zero direct matches with popular fallback recommendations', () => {
  const res = smartSearchProducts(SAMPLE_PRODUCTS, 'zzzzqqqqxxxx');
  assert.equal(res.products.length, 0);
  assert.ok(res.relatedProducts.length > 0);
});

test('getSearchSuggestions returns products, categories, suggested terms, and didYouMean', () => {
  const res = getSearchSuggestions(SAMPLE_PRODUCTS, SAMPLE_CATEGORIES, 'hedfone');
  assert.equal(res.products[0]?.product.id, 'p-headphone');
  assert.ok(res.categories.some((c) => c.category.slug === 'electronics'));
  assert.ok(res.suggestedTerms.length > 0);
  assert.ok(res.didYouMean !== null);
});

test('splitHighlightSegments safely highlights matching terms including regex metacharacters', () => {
  const segs = splitHighlightSegments('Braided 60W USB-C Cable (Fast)', 'usb cable (fast)');
  assert.ok(segs.some((s) => s.highlight && s.text.toLowerCase() === 'usb'));
  assert.ok(segs.some((s) => s.highlight && s.text.toLowerCase() === 'cable'));
});

test('simpleSmartTextMatch supports typo-tolerant secondary search', () => {
  assert.equal(simpleSmartTextMatch('Smart Shopping Guide for Bangladesh', 'shpping gude'), true);
  assert.equal(simpleSmartTextMatch('Smart Shopping Guide for Bangladesh', 'zzzzqqqq'), false);
});
