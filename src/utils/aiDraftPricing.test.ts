import assert from 'node:assert/strict';
import test from 'node:test';
import {
  calculateRoundedSalePrice,
  getLocalizedProductDescription,
  getLocalizedProductName,
  hasSizeVariant,
  isSizeRequiredCategory,
  normalizeSeoTags,
} from './aiDraftPricing';
import { validateProductForPublish } from './productValidation';

test('calculateRoundedSalePrice applies percent margin and rounds UP to nearest 10', () => {
  // 100 + 30% = 130 -> 130 (no floating-point overshoot to 140)
  assert.equal(calculateRoundedSalePrice(100, 'percent', 30), 130);
  // 650 + 30% = 845 -> 850
  assert.equal(calculateRoundedSalePrice(650, 'percent', 30), 850);
  // 555 + 30% = 721.5 -> 730
  assert.equal(calculateRoundedSalePrice(555, 'percent', 30), 730);
  // 300 + 0% = 300 -> 300
  assert.equal(calculateRoundedSalePrice(300, 'percent', 0), 300);
});

test('calculateRoundedSalePrice applies fixed margin and rounds UP to nearest 10', () => {
  assert.equal(calculateRoundedSalePrice(500, 'fixed', 150), 650);
  assert.equal(calculateRoundedSalePrice(501, 'fixed', 150), 660);
  assert.equal(calculateRoundedSalePrice(0, 'fixed', 150), null);
  assert.equal(calculateRoundedSalePrice(-100, 'percent', 30), null);
  assert.equal(calculateRoundedSalePrice(null, 'percent', 30), null);
});

test('isSizeRequiredCategory detects apparel and footwear only', () => {
  assert.equal(isSizeRequiredCategory('mens-fashion', 'Mens Fashion'), true);
  assert.equal(isSizeRequiredCategory('winter-fashion'), true);
  assert.equal(isSizeRequiredCategory('panjabi-collection'), true);
  assert.equal(isSizeRequiredCategory('footwear-bd', 'Shoes'), true);
  assert.equal(isSizeRequiredCategory('electronics', 'Electronics'), false);
  assert.equal(isSizeRequiredCategory('organic-grocery', 'Organic Grocery'), false);
});

test('hasSizeVariant checks active size variants only', () => {
  assert.equal(hasSizeVariant([]), false);
  assert.equal(
    hasSizeVariant([{ id: 'c1', label: 'Blue', type: 'color', value: 'Blue' }]),
    false
  );
  assert.equal(
    hasSizeVariant([{ id: 's1', label: 'L', type: 'size', value: 'L', active: false }]),
    false
  );
  assert.equal(
    hasSizeVariant([{ id: 's1', label: 'XL', type: 'size', value: 'XL', active: true }]),
    true
  );
});

test('normalizeSeoTags deduplicates, trims, clips length, and caps at 12', () => {
  const tags = normalizeSeoTags([
    '  Panjabi  ',
    'panjabi',
    'Eid\nCollection',
    ...Array.from({ length: 15 }, (_, i) => `tag-${i}-${'x'.repeat(50)}`),
  ]);
  assert.equal(tags.length, 12);
  assert.equal(tags[0], 'Panjabi');
  assert.equal(tags[1], 'Eid Collection');
  assert.ok(tags.every((t) => t.length <= 40));
});

test('localized product title and description fall back to English when Bangla is empty', () => {
  const p = {
    name: 'Cotton Panjabi',
    nameBn: 'কটন পাঞ্জাবি',
    description: 'Comfortable daily wear.',
    descriptionBn: '   ',
  };
  assert.equal(getLocalizedProductName(p, 'bn'), 'কটন পাঞ্জাবি');
  assert.equal(getLocalizedProductName(p, 'en'), 'Cotton Panjabi');
  assert.equal(getLocalizedProductDescription(p, 'bn'), 'Comfortable daily wear.');
  assert.equal(getLocalizedProductDescription(p, 'en'), 'Comfortable daily wear.');
});

test('validateProductForPublish blocks invalid category and missing apparel sizes when enabled', () => {
  const base = {
    id: 'prod_1',
    name: 'Cotton Panjabi',
    description: 'Simple classic panjabi with neat stitching.',
    sellingPrice: 850,
    stock: 5,
    categorySlug: 'mens-fashion',
    categoryName: 'Mens Fashion',
    images: [{ url: 'https://example.com/panjabi.jpg', alt: 'Panjabi' }],
    variants: [],
  };

  const missingSize = validateProductForPublish(base, [], {
    validCategorySlugs: ['mens-fashion', 'electronics'],
    requireSizesForApparel: true,
  });
  assert.equal(missingSize.canPublish, false);
  assert.ok(missingSize.blockingErrors.some((e) => /size variant/i.test(e)));

  const invalidCategory = validateProductForPublish(
    { ...base, categorySlug: 'invented-category' },
    [],
    {
      validCategorySlugs: ['mens-fashion', 'electronics'],
      requireSizesForApparel: true,
    }
  );
  assert.equal(invalidCategory.canPublish, false);
  assert.ok(invalidCategory.blockingErrors.some((e) => /does not exist/i.test(e)));

  const ready = validateProductForPublish(
    {
      ...base,
      variants: [{ id: 'size_l', label: 'L', type: 'size', value: 'L', active: true }],
    },
    [],
    {
      validCategorySlugs: ['mens-fashion', 'electronics'],
      requireSizesForApparel: true,
    }
  );
  assert.equal(ready.canPublish, true);
});
