import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  buildCanonicalUrl,
  buildCategorySeo,
  buildFaqSchema,
  buildHomepageSeo,
  buildOrganizationSchema,
  buildProductSchema,
  buildProductSeo,
  buildSitemapEntries,
  buildSitemapXml,
  DEFAULT_CANONICAL_ORIGIN,
  HOMEPAGE_SEO_DESCRIPTION,
  HOMEPAGE_SEO_TITLE,
  isValidCanonicalOverride,
  normalizeSeoSlug,
  safeJsonLdStringify,
  validateSeoSlug,
} from './seo';
import { createSitemapHandler } from '../../netlify/functions/sitemap';
import type { BlogPost, Category, PublicProduct } from '../types/commerce';

const makeProduct = (overrides: Partial<PublicProduct> = {}): PublicProduct => ({
  id: 'prod-101',
  sku: 'BM-101',
  slug: 'wireless-earbuds-pro',
  name: 'Wireless Earbuds Pro',
  categorySlug: 'electronics',
  categoryName: 'Electronics',
  subcategory: 'Audio',
  brand: 'SoundCore',
  description: 'Compact Bluetooth earbuds with clear voice calls and pocket charging case.',
  features: ['Bluetooth 5.3'],
  specs: [{ label: 'Connectivity', value: 'Bluetooth' }],
  sellingPrice: 1850,
  stock: 12,
  images: [{ url: 'https://cdn.example.com/earbuds.jpg', alt: 'Wireless Earbuds Pro black' }],
  variants: [],
  tags: ['featured'],
  deliveryEstimateDhaka: '1-2 days',
  deliveryEstimateOutside: '3-5 days',
  returnWindowDays: 7,
  isSampleData: false,
  isArchived: false,
  status: 'active',
  createdAt: '2026-01-10T00:00:00.000Z',
  updatedAt: '2026-02-15T00:00:00.000Z',
  ...overrides,
});

const makeCategory = (overrides: Partial<Category> = {}): Category => ({
  id: 'cat-electronics',
  slug: 'electronics',
  name: 'Electronics',
  description: 'Verified electronics and daily gadgets.',
  parentGroup: 'Tech',
  subcategories: ['Audio'],
  featured: true,
  bannerSubtitle: 'Tech essentials',
  isArchived: false,
  ...overrides,
});

describe('SEO Domain, Homepage & Canonical Helpers', () => {
  it('uses verified bazarmartbd.com production domain', () => {
    assert.equal(DEFAULT_CANONICAL_ORIGIN, 'https://bazarmartbd.com');
  });

  it('builds homepage SEO with exact title, description, canonical, and Organization+WebSite JSON-LD', () => {
    const meta = buildHomepageSeo();
    assert.equal(meta.title, HOMEPAGE_SEO_TITLE);
    assert.equal(meta.description, HOMEPAGE_SEO_DESCRIPTION);
    assert.equal(meta.canonicalUrl, 'https://bazarmartbd.com/');
    assert.equal(meta.robots, 'index, follow');
    assert.match(meta.ogImage, /^https:\/\/bazarmartbd\.com\//);
    const schemas = meta.structuredData as Array<Record<string, unknown>>;
    assert.equal(Array.isArray(schemas), true);
    assert.equal(schemas[0]['@type'], 'Organization');
    assert.equal(schemas[1]['@type'], 'WebSite');
    const org = buildOrganizationSchema();
    const sameAs = org.sameAs as string[];
    assert.equal(Array.isArray(sameAs) && sameAs.length >= 4, true);
    assert.equal(Array.isArray(org.contactPoint) && org.contactPoint.length > 0, true);
    assert.ok(org.areaServed);
    const faq = buildFaqSchema([
      { question: 'How do I pay?', answer: 'Full Cash on Delivery.' },
      { question: '', answer: 'Ignored' },
    ]);
    assert.ok(faq);
    assert.equal(faq['@type'], 'FAQPage');
    assert.equal((faq.mainEntity as unknown[]).length, 1);
  });

  it('normalizes trailing slashes and strips query/hash from canonical URLs', () => {
    assert.equal(buildCanonicalUrl('/category/electronics/?sort=price#top'), 'https://bazarmartbd.com/category/electronics');
    assert.equal(buildCanonicalUrl('///'), 'https://bazarmartbd.com/');
    assert.equal(isValidCanonicalOverride('https://bazarmartbd.com/product/abc'), true);
    assert.equal(isValidCanonicalOverride('javascript:alert(1)'), false);
    assert.equal(isValidCanonicalOverride('http://insecure.example.com/x'), false);
  });
});

describe('Slug Normalization & Duplicate/Reserved Validation', () => {
  it('normalizes slugs cleanly', () => {
    assert.equal(normalizeSeoSlug('Men\'s Cotton Polo — Navy!'), 'men-s-cotton-polo-navy');
  });

  it('blocks reserved route names and duplicate slugs', () => {
    assert.equal(validateSeoSlug('admin', []).valid, false);
    assert.equal(validateSeoSlug('checkout', []).valid, false);
    const existing = [{ id: 'p1', slug: 'smart-watch' }];
    assert.equal(validateSeoSlug('smart-watch', existing).valid, false);
    assert.equal(validateSeoSlug('smart-watch', existing, 'p1').valid, true);
    assert.equal(validateSeoSlug('smart-watch-2', existing).valid, true);
  });
});

describe('Product & Category SEO + JSON-LD Safety', () => {
  it('generates accurate Product + Offer schema without fake ratings/reviews/private fields', () => {
    const product = makeProduct({
      seoTitle: 'Earbuds Pro BD',
      primaryImageAlt: 'Black wireless earbuds in charging case',
    });
    const meta = buildProductSeo(product);
    assert.equal(meta.title, 'Earbuds Pro BD | BazarMart BD');
    assert.equal(meta.canonicalUrl, 'https://bazarmartbd.com/product/wireless-earbuds-pro');
    assert.equal(meta.robots, 'index, follow');
    assert.equal(meta.ogType, 'product');
    assert.equal(meta.ogImageAlt, 'Black wireless earbuds in charging case');
    assert.equal(meta.twitterImageAlt, 'Black wireless earbuds in charging case');
    assert.deepEqual(meta.productMeta, {
      priceAmount: 1850,
      priceCurrency: 'BDT',
      availability: 'in stock',
      brand: 'SoundCore',
      category: 'Electronics',
    });

    const schema = buildProductSchema(product) as Record<string, unknown>;
    assert.equal(schema['@type'], 'Product');
    assert.equal('aggregateRating' in schema, false);
    assert.equal('review' in schema, false);
    assert.equal('supplierCost' in schema, false);
    assert.equal('applicableExpenses' in schema, false);
    assert.equal(Array.isArray(schema.additionalProperty), true);
    const offers = schema.offers as Record<string, unknown>;
    assert.equal(offers.priceCurrency, 'BDT');
    assert.equal(offers.price, 1850);
    assert.equal(offers.availability, 'https://schema.org/InStock');
    const retPolicy = offers.hasMerchantReturnPolicy as Record<string, unknown>;
    assert.equal(retPolicy.merchantReturnDays, 7);
    assert.equal(retPolicy.applicableCountry, 'BD');
  });

  it('marks out-of-stock products as OutOfStock and draft products as noindex', () => {
    const oosSchema = buildProductSchema(makeProduct({ stock: 0, status: 'out_of_stock' }));
    assert.equal((oosSchema.offers as Record<string, unknown>).availability, 'https://schema.org/OutOfStock');

    const draftMeta = buildProductSeo(makeProduct({ status: 'draft' }));
    assert.equal(draftMeta.robots, 'noindex, nofollow');
    assert.equal(draftMeta.structuredData, undefined);
  });

  it('auto-noindexes empty or filtered categories and indexes populated clean categories', () => {
    const cat = makeCategory();
    const emptyMeta = buildCategorySeo(cat, cat.slug, []);
    assert.equal(emptyMeta.robots, 'noindex, follow');
    assert.equal(emptyMeta.structuredData, undefined);

    const filteredMeta = buildCategorySeo(cat, cat.slug, [makeProduct()], { hasActiveFilters: true });
    assert.equal(filteredMeta.robots, 'noindex, follow');

    const indexableMeta = buildCategorySeo(cat, cat.slug, [makeProduct()]);
    assert.equal(indexableMeta.robots, 'index, follow');
    assert.equal(Array.isArray(indexableMeta.structuredData), true);
  });

  it('escapes dangerous script-breakout characters in JSON-LD output', () => {
    const encoded = safeJsonLdStringify({ name: '</script><img src=x onerror=alert(1)>' });
    assert.equal(encoded.includes('</script>'), false);
    assert.equal(encoded.includes('\\u003c/script\\u003e'), true);
    assert.deepEqual(JSON.parse(encoded), { name: '</script><img src=x onerror=alert(1)>' });
  });
});

describe('Sitemap XML, robots.txt & Netlify Sitemap Function', () => {
  it('includes only eligible public non-sample products, non-empty categories, and published posts', () => {
    const products: PublicProduct[] = [
      makeProduct({ id: 'p-real', slug: 'real-item&1', status: 'active' }),
      makeProduct({ id: 'p-draft', slug: 'draft-item', status: 'draft' }),
      makeProduct({ id: 'p-inactive', slug: 'inactive-item', status: 'inactive' }),
      makeProduct({ id: 'p-archived', slug: 'archived-item', isArchived: true, status: 'archived' }),
      makeProduct({ id: 'p-sample', slug: 'sample-item', isSampleData: true, status: 'active' }),
    ];
    const categories: Category[] = [
      makeCategory({ slug: 'electronics', isArchived: false }),
      makeCategory({ id: 'c-empty', slug: 'empty-cat', isArchived: false }),
      makeCategory({ id: 'c-arch', slug: 'arch-cat', isArchived: true }),
    ];
    const blogPosts: BlogPost[] = [
      {
        id: 'b-pub',
        slug: 'shopping-guide',
        title: 'Guide',
        category: 'Update',
        author: 'BazarMart BD',
        excerpt: 'x',
        content: 'y',
        coverImageUrl: '',
        published: true,
        featured: false,
        createdAt: '2026-03-01T00:00:00.000Z',
        updatedAt: '2026-03-05T00:00:00.000Z',
      },
      {
        id: 'b-draft',
        slug: 'internal-draft',
        title: 'Draft',
        category: 'Update',
        author: 'BazarMart BD',
        excerpt: 'x',
        content: 'y',
        coverImageUrl: '',
        published: false,
        featured: false,
        createdAt: '2026-03-01T00:00:00.000Z',
        updatedAt: '2026-03-05T00:00:00.000Z',
      },
    ];

    const entries = buildSitemapEntries({ products, categories, blogPosts });
    const xml = buildSitemapXml(entries);
    assert.match(xml, /<urlset xmlns="http:\/\/www\.sitemaps\.org\/schemas\/sitemap\/0\.9">/);
    assert.equal(xml.includes('<changefreq>'), false);
    assert.equal(xml.includes('<priority>'), false);
    assert.equal(xml.includes('/product/real-item&amp;1'), true);
    assert.equal(xml.includes('draft-item'), false);
    assert.equal(xml.includes('inactive-item'), false);
    assert.equal(xml.includes('archived-item'), false);
    assert.equal(xml.includes('sample-item'), false);
    assert.equal(xml.includes('/category/electronics'), true);
    assert.equal(xml.includes('/category/empty-cat'), false);
    assert.equal(xml.includes('/category/arch-cat'), false);
    assert.equal(xml.includes('/blog/shopping-guide'), true);
    assert.equal(xml.includes('internal-draft'), false);
    assert.equal(xml.includes('/admin'), false);
    assert.equal(xml.includes('/checkout'), false);
  });

  it('validates Netlify sitemap handler returns 200 with live catalog, 503 on outage, and 405 for POST', async () => {
    const okHandler = createSitemapHandler({
      envProvider: () => ({}) as NodeJS.ProcessEnv,
      catalogLoader: {
        loadCatalog: async () => ({
          products: [makeProduct({ id: 'p-live', slug: 'live-watch', status: 'active' })],
          categories: [makeCategory({ slug: 'electronics', isArchived: false })],
          blogPosts: [],
          fetchedAt: Date.now(),
          source: 'custom',
        }),
      },
    });
    const getRes = await okHandler(new Request('https://bazarmartbd.com/sitemap.xml', { method: 'GET' }));
    assert.equal(getRes.status, 200);
    assert.equal(getRes.headers.get('x-sitemap-status'), 'ok');
    assert.match(getRes.headers.get('content-type') || '', /application\/xml/);
    const body = await getRes.text();
    assert.match(body, /<urlset/);
    assert.equal(body.includes('https://bazarmartbd.com/product/live-watch'), true);

    const outageHandler = createSitemapHandler({
      envProvider: () => ({}) as NodeJS.ProcessEnv,
      catalogLoader: {
        loadCatalog: async () => {
          throw new Error('simulated network outage');
        },
      },
    });
    const outageRes = await outageHandler(new Request('https://bazarmartbd.com/sitemap.xml', { method: 'GET' }));
    assert.equal(outageRes.status, 503);
    assert.equal(outageRes.headers.get('x-sitemap-status'), 'catalog-unavailable');
    assert.equal(outageRes.headers.get('cache-control'), 'no-store');

    const postRes = await okHandler(new Request('https://bazarmartbd.com/sitemap.xml', { method: 'POST' }));
    assert.equal(postRes.status, 405);
  });
});

describe('Static HTML, robots.txt, sitemap.xml & Unused Asset Cleanup', () => {
  it('validates index.html static tags, absolute og:image, and valid JSON-LD without duplicates', () => {
    const html = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf8');
    assert.equal((html.match(/<title>/g) || []).length, 1);
    assert.match(html, /<title>BazarMart BD \| Online Shopping in Bangladesh<\/title>/);
    assert.equal((html.match(/name="description"/g) || []).length, 1);
    assert.equal((html.match(/rel="canonical"/g) || []).length, 1);
    assert.match(html, /property="og:image" content="https:\/\/bazarmartbd\.com\//);
    const ldMatch = html.match(/<script id="bm-site-ldjson" type="application\/ld\+json">([\s\S]*?)<\/script>/);
    assert.ok(ldMatch, 'Expected static site JSON-LD block');
    const parsed = JSON.parse(ldMatch[1]);
    assert.equal(Array.isArray(parsed), true);
  });

  it('validates robots.txt disallows private routes and points to production sitemap', () => {
    const robots = fs.readFileSync(path.resolve(process.cwd(), 'public/robots.txt'), 'utf8');
    for (const blocked of ['/admin', '/account', '/login', '/checkout', '/cart', '/track-order', '/api/']) {
      assert.equal(robots.includes(`Disallow: ${blocked}`), true, `Missing Disallow: ${blocked}`);
    }
    assert.equal(robots.includes('Sitemap: https://bazarmartbd.com/sitemap.xml'), true);
  });

  it('preserves brand logos and ignores chat Screenshot_*/Paste_* attachments in git', () => {
    const dir = path.resolve(process.cwd(), 'public/assets/aistudio');
    const files = fs.readdirSync(dir);
    assert.equal(files.includes('BazarMart_BD_Blue_Shopping_Logo_c186b9a0.png'), true);
    assert.equal(files.includes('bazarmart_logo_transparent.png'), true);
    assert.equal(files.includes('bazarmart_logo_transparent_dark.png'), true);
    const gitignore = fs.readFileSync(path.resolve(process.cwd(), '.gitignore'), 'utf8');
    assert.equal(gitignore.includes('public/assets/aistudio/Screenshot_*'), true);
    assert.equal(gitignore.includes('public/assets/aistudio/Paste_*'), true);
  });
});
