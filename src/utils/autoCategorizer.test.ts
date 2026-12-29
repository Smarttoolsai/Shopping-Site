import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  isFallbackCategorySlug,
  suggestProductCategory,
} from './autoCategorizer';
import type { Category } from '../types/commerce';

describe('autoCategorizer (bilingual smart product classification)', () => {
  it('classifies English, Bengali, and Banglish titles into accurate BazarMart categories', () => {
    const cases: Array<{ name: string; expectedSlug: string; desc?: string }> = [
      { name: 'Premium Drop Shoulder Fleece Hoodie', expectedSlug: 'winter-collection' },
      { name: 'ছেলেদের কটন পাঞ্জাবি ঈদ কালেকশন', expectedSlug: 'mens-fashion' },
      { name: 'Stylish Ladies Three Piece Cotton Print', expectedSlug: 'womens-fashion' },
      { name: 'Kids Winter Hoodie Set for Boys & Girls', expectedSlug: 'kids-collection' },
      { name: 'Dubai Cherry Borka & Matching Hijab Set', expectedSlug: 'modest-fashion' },
      { name: 'King Size Plush Winter Comforter Blanket', expectedSlug: 'bedding-blankets' },
      { name: 'Electric Room Heater 2000W Fast Warm', expectedSlug: 'winter-appliances' },
      { name: 'TWS Wireless Bluetooth Earbuds ANC', expectedSlug: 'electronics' },
      { name: '20000mAh Fast Charging Power Bank USB-C', expectedSlug: 'mobile-accessories' },
      { name: 'Niacinamide 10% Face Serum for Glowing Skin', expectedSlug: 'beauty-personal-care' },
      { name: 'Matte Liquid Lipstick Waterproof Shade 04', expectedSlug: 'makeup-cosmetics' },
      { name: 'Arabian Oud Alcohol Free Attar 12ml', expectedSlug: 'fragrance-perfume' },
      { name: 'Rechargeable Beard Trimmer & Hair Clipper', expectedSlug: 'hair-grooming' },
      { name: 'Leather Ladies Handbag Crossbody Purse', expectedSlug: 'ladies-bags' },
      { name: 'Waterproof Laptop Backpack Travel Bag', expectedSlug: 'bags-luggage' },
      { name: 'Men Classic White Sneakers Casual Shoes', expectedSlug: 'footwear' },
      { name: 'সুন্দরবনের খাঁটি মধু ১ কেজি', expectedSlug: 'organic-grocery' },
      { name: 'Stainless Steel Insulated Vacuum Flask 500ml', expectedSlug: 'kitchen-dining' },
      { name: 'Digital Blood Pressure Machine Automatic', expectedSlug: 'health-fitness' },
      { name: 'RGB Mechanical Gaming Keyboard & Mouse', expectedSlug: 'computers-office' },
      { name: 'Wi-Fi CCTV IP Security Camera Night Vision', expectedSlug: 'security-lighting' },
      { name: 'Full Face Motorbike Helmet DOT Certified', expectedSlug: 'car-bike-accessories' },
      { name: '360 Degree Spin Mop Bucket Cleaning Set', expectedSlug: 'tools-cleaning' },
      { name: 'Adult Cat Food Salmon Flavor 1kg', expectedSlug: 'pet-supplies' },
      { name: 'Portable Rechargeable Mini Hand Fan', expectedSlug: 'summer-monsoon' },
      { name: 'বাচ্চাদের রিমোট কন্ট্রোল কার খেলনা', expectedSlug: 'baby-care-toys' },
    ];

    for (const tc of cases) {
      const res = suggestProductCategory({ name: tc.name, description: tc.desc });
      assert.equal(
        res.categorySlug,
        tc.expectedSlug,
        `Expected "${tc.name}" → "${tc.expectedSlug}", got "${res.categorySlug}" (terms: ${res.matchedTerms.join(', ')})`
      );
      assert.notEqual(res.matchedSource, 'fallback');
    }
  });

  it('disambiguates tricky overlapping products accurately', () => {
    assert.equal(
      suggestProductCategory({ name: 'Smart Watch AMOLED Calling Display' }).categorySlug,
      'electronics'
    );
    assert.equal(
      suggestProductCategory({ name: 'Classic Men Leather Wrist Watch Analog' }).categorySlug,
      'watches-accessories'
    );
    assert.equal(
      suggestProductCategory({ name: 'Couple Watch & Wallet Gift Box Set' }).categorySlug,
      'gift-items'
    );
    assert.equal(
      suggestProductCategory({ name: 'Anti-Hair Fall Biotin Hair Serum' }).categorySlug,
      'hair-grooming'
    );
    assert.equal(
      suggestProductCategory({ name: 'Baby Diaper Pants Large Pack' }).categorySlug,
      'baby-care-toys'
    );
  });

  it('respects explicit supplier source categories when matching DropbazarBD/CSV feeds', () => {
    const exactMatch = suggestProductCategory({
      name: 'Special Item X9',
      sourceCategoryNames: ['Organic Foods & Grocery'],
    });
    assert.equal(exactMatch.categorySlug, 'organic-grocery');
    assert.equal(exactMatch.matchedSource, 'exact_source');
    assert.equal(exactMatch.confidence, 'high');

    const fuzzySource = suggestProductCategory({
      name: 'Winter Special Offer 2027',
      sourceCategoryNames: ['Ladies Kurti & Three Piece'],
    });
    assert.equal(fuzzySource.categorySlug, 'womens-fashion');
    assert.equal(fuzzySource.confidence, 'high');
  });

  it('suggests matching subcategories and supports custom live categories', () => {
    const hoodieRes = suggestProductCategory({ name: 'Heavy Cotton Oversized Hoodie' });
    assert.equal(hoodieRes.categorySlug, 'winter-collection');
    assert.equal(hoodieRes.subcategory, 'Hoodies & Sweatshirts');

    const customCat: Category = {
      id: 'cat-solar-backup',
      slug: 'solar-backup',
      name: 'Solar Backup Systems',
      nameBn: 'সোলার ব্যাকআপ',
      description: 'Inverters and lithium battery backups.',
      parentGroup: 'Tech',
      subcategories: ['Solar Inverters'],
      featured: false,
      bannerSubtitle: 'Reliable solar inverter and lithium backup systems.',
      displayOrder: 50,
      isArchived: false,
    };

    const customRes = suggestProductCategory({
      name: 'Hybrid Solar Backup Inverter 3kVA',
      categories: [customCat],
    });
    assert.equal(customRes.categorySlug, 'solar-backup');
    assert.equal(customRes.subcategory, 'Solar Inverters');
  });

  it('falls back safely on empty or meaningless titles and detects fallback slugs', () => {
    assert.equal(isFallbackCategorySlug(''), true);
    assert.equal(isFallbackCategorySlug('lifestyle-products'), true);
    assert.equal(isFallbackCategorySlug('mens-fashion'), false);

    const res = suggestProductCategory({ name: '   ' });
    assert.equal(res.matchedSource, 'fallback');
    assert.equal(res.confidence, 'none');
    assert.equal(res.categorySlug, 'lifestyle-products');
  });
});
