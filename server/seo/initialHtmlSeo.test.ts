import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import type { BlogPost, Category, PublicProduct } from '../../src/types/commerce';
import { buildMerchantFeedXml } from '../../src/utils/seo';
import {
  CatalogUnavailableError,
  sanitizePublicProduct,
  type PublicCatalogLoader,
} from './publicCatalogClient';
import { renderSeoPage } from './htmlRenderer';
import { createSeoPageHandler } from '../../netlify/functions/seo-page';
import { createSitemapHandler } from '../../netlify/functions/sitemap';
import { createMerchantFeedHandler } from '../../netlify/functions/merchant-feed';

const TEMPLATE_HTML = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf8');

function makeFixtureProduct(overrides: Partial<PublicProduct> = {}): PublicProduct {
  return {
    id: 'prod-fixture-1',
    sku: '',
    slug: 'wireless-earbuds-pro',
    name: 'Wireless Earbuds Pro',
    categorySlug: 'electronics',
    categoryName: 'Electronics',
    subcategory: 'Audio',
    brand: 'SoundCore',
    description: 'Compact Bluetooth earbuds with clear calls and charging case.',
    features: ['Bluetooth 5.3', 'USB-C charging'],
    specs: [{ label: 'Battery', value: '24 hours with case' }],
    sellingPrice: 1850,
    stock: 12,
    images: [{ url: 'https://cdn.example.com/earbuds-v1.jpg', alt: 'Wireless Earbuds Pro black' }],
    variants: [],
    tags: ['featured'],
    deliveryEstimateDhaka: '1-2 working days',
    deliveryEstimateOutside: '3-5 working days',
    returnWindowDays: 7,
    isSampleData: false,
    isArchived: false,
    status: 'active',
    createdAt: '2026-01-10T00:00:00.000Z',
    updatedAt: '2026-02-20T00:00:00.000Z',
    ...overrides,
  };
}

function makeFixtureCatalog() {
  let products: PublicProduct[] = [
    makeFixtureProduct(),
    makeFixtureProduct({
      id: 'prod-fixture-2',
      slug: 'cotton-panjabi-navy',
      name: 'Cotton Panjabi Navy',
      categorySlug: 'mens-fashion',
      categoryName: "Men's Fashion",
      subcategory: 'Traditional',
      brand: 'BazarMart Studio',
      description: 'Breathable 100% cotton navy panjabi tailored for everyday comfort.',
      sellingPrice: 1490,
      stock: 8,
      images: [{ url: 'https://cdn.example.com/panjabi-navy.jpg', alt: 'Cotton Panjabi Navy' }],
      updatedAt: '2026-02-22T00:00:00.000Z',
    }),
    makeFixtureProduct({
      id: 'prod-oos',
      slug: 'smart-fitness-band',
      name: 'Smart Fitness Band',
      categorySlug: 'electronics',
      categoryName: 'Electronics',
      sellingPrice: 2200,
      stock: 0,
      status: 'out_of_stock',
    }),
    makeFixtureProduct({
      id: 'prod-draft',
      slug: 'secret-draft-item',
      name: 'Secret Draft Item',
      status: 'draft',
    }),
    makeFixtureProduct({
      id: 'prod-inactive',
      slug: 'retired-inactive-item',
      name: 'Retired Inactive Item',
      status: 'inactive',
    }),
    makeFixtureProduct({
      id: 'prod-archived',
      slug: 'archived-old-item',
      name: 'Archived Old Item',
      status: 'archived',
      isArchived: true,
    }),
  ];

  const categories: Category[] = [
    {
      id: 'cat-electronics',
      slug: 'electronics',
      name: 'Electronics',
      description: 'Verified electronics and audio accessories in Bangladesh.',
      parentGroup: 'Tech',
      subcategories: ['Audio'],
      featured: true,
      bannerSubtitle: 'Tech',
      isArchived: false,
    },
    {
      id: 'cat-fashion',
      slug: 'mens-fashion',
      name: "Men's Fashion",
      description: 'Comfortable everyday apparel for men.',
      parentGroup: 'Fashion',
      subcategories: ['Traditional'],
      featured: true,
      bannerSubtitle: 'Style',
      isArchived: false,
    },
    {
      id: 'cat-empty',
      slug: 'empty-category',
      name: 'Empty Category',
      description: 'No products yet.',
      parentGroup: 'Other',
      subcategories: [],
      featured: false,
      bannerSubtitle: '',
      isArchived: false,
    },
  ];

  const blogPosts: BlogPost[] = [
    {
      id: 'blog-1',
      slug: 'cod-shopping-tips',
      title: 'Cash on Delivery Shopping Tips',
      category: 'Update',
      author: 'BazarMart BD',
      excerpt: 'Practical tips before placing a COD order in Bangladesh.',
      content: 'Always verify size, color, and delivery address before confirming.',
      coverImageUrl: '',
      published: true,
      featured: false,
      createdAt: '2026-02-01T00:00:00.000Z',
      updatedAt: '2026-02-02T00:00:00.000Z',
    },
  ];

  let failMode = false;
  const loader: PublicCatalogLoader = {
    async loadCatalog() {
      if (failMode) throw new CatalogUnavailableError('Simulated catalog outage');
      return {
        // Mimic public REST client filtering: only active/out_of_stock non-archived non-sample
        products: products.filter(
          (p) => !p.isArchived && !p.isSampleData && (p.status === 'active' || p.status === 'out_of_stock')
        ),
        categories,
        blogPosts,
        fetchedAt: Date.now(),
        source: 'custom',
      };
    },
  };

  return {
    loader,
    setProducts: (next: PublicProduct[]) => {
      products = next;
    },
    getProducts: () => products,
    setFailMode: (v: boolean) => {
      failMode = v;
    },
  };
}

describe('Zero-Privilege Public Product Sanitizer', () => {
  it('strips private supplier costs, private SKU, margins, and blocks draft/inactive/archived/sample', () => {
    const clean = sanitizePublicProduct('p-clean', {
      name: 'Test Item',
      slug: 'test-item',
      sku: 'SECRET-INTERNAL-SKU-999',
      supplierCost: 450,
      applicableExpenses: 80,
      supplierSku: 'SUP-XYZ',
      supplierSource: 'shopemart',
      sellingPrice: 1200,
      stock: 5,
      isArchived: false,
      isSampleData: false,
      status: 'active',
      images: [
        { url: 'https://cdn.example.com/ok.jpg', alt: 'OK' },
        { url: 'javascript:alert(1)', alt: 'BAD' },
      ],
    });
    assert.ok(clean);
    assert.equal(clean.sku, '');
    assert.equal('supplierCost' in clean, false);
    assert.equal('applicableExpenses' in clean, false);
    assert.equal('supplierSku' in clean, false);
    assert.equal('supplierSource' in clean, false);
    assert.equal(clean.images.length, 1);

    assert.equal(
      sanitizePublicProduct('p-draft', { name: 'D', sellingPrice: 100, isArchived: false, status: 'draft' }),
      null
    );
    assert.equal(
      sanitizePublicProduct('p-sample', { name: 'S', sellingPrice: 100, isArchived: false, isSampleData: true, status: 'active' }),
      null
    );
  });
});

describe('Initial-HTML SEO Renderer & Raw HTTP E2E Suite', () => {
  it('renders distinct initial HTML, metadata, social tags, JSON-LD, and visible content for two products without JS', async () => {
    const fixture = makeFixtureCatalog();
    const seoHandler = createSeoPageHandler({
      catalogLoader: fixture.loader,
      templateHtml: TEMPLATE_HTML,
      envProvider: () => ({ SITE_URL: 'https://bazarmartbd.com' }) as NodeJS.ProcessEnv,
    });
    const sitemapHandler = createSitemapHandler({
      catalogLoader: fixture.loader,
      envProvider: () => ({ SITE_URL: 'https://bazarmartbd.com' }) as NodeJS.ProcessEnv,
    });
    const feedDisabled = createMerchantFeedHandler({
      catalogLoader: fixture.loader,
      envProvider: () => ({ SITE_URL: 'https://bazarmartbd.com' }) as NodeJS.ProcessEnv,
    });
    const feedEnabled = createMerchantFeedHandler({
      catalogLoader: fixture.loader,
      envProvider: () =>
        ({ SITE_URL: 'https://bazarmartbd.com', FF_MERCHANT_FEED_ENABLED: 'true' }) as NodeJS.ProcessEnv,
    });

    // Spin up a real local HTTP server to test raw HTTP status codes, headers, and HTML bytes
    const server = http.createServer(async (req, res) => {
      const url = `https://bazarmartbd.com${req.url || '/'}`;
      const webReq = new Request(url, { method: req.method || 'GET' });
      const webRes =
        req.url?.startsWith('/sitemap.xml')
          ? await sitemapHandler(webReq)
          : req.url?.startsWith('/merchant-feed.xml')
          ? await feedDisabled(webReq)
          : await seoHandler(webReq);
      res.writeHead(webRes.status, Object.fromEntries(webRes.headers.entries()));
      res.end(Buffer.from(await webRes.arrayBuffer()));
    });

    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const port = (server.address() as { port: number }).port;
    const base = `http://127.0.0.1:${port}`;

    try {
      // 1. Homepage
      const homeRes = await fetch(`${base}/`);
      const homeHtml = await homeRes.text();
      assert.equal(homeRes.status, 200);
      assert.match(homeHtml, /<title>BazarMart BD \| Online Shopping in Bangladesh<\/title>/);
      assert.match(homeHtml, /"@type":"Organization"/);
      assert.match(homeHtml, /"@type":"WebSite"/);
      assert.match(homeHtml, /\/product\/wireless-earbuds-pro/);
      assert.match(homeHtml, /\/category\/electronics/);

      // 2. Product 1
      const p1Res = await fetch(`${base}/product/wireless-earbuds-pro`);
      const p1Html = await p1Res.text();
      assert.equal(p1Res.status, 200);
      assert.match(p1Html, /<title>Wireless Earbuds Pro \| BazarMart BD<\/title>/);
      assert.match(p1Html, /<link rel="canonical" href="https:\/\/bazarmartbd\.com\/product\/wireless-earbuds-pro" \/>/);
      assert.match(p1Html, /property="og:type" content="product"/);
      assert.match(p1Html, /property="og:image" content="https:\/\/cdn\.example\.com\/earbuds-v1\.jpg"/);
      assert.match(p1Html, /name="twitter:image" content="https:\/\/cdn\.example\.com\/earbuds-v1\.jpg"/);
      assert.match(p1Html, /<h1>Wireless Earbuds Pro<\/h1>/);
      assert.match(p1Html, /1,850/);
      assert.match(p1Html, /In Stock/);
      assert.match(p1Html, /"priceCurrency":"BDT","price":1850/);
      assert.match(p1Html, /"availability":"https:\/\/schema\.org\/InStock"/);
      assert.equal(p1Html.includes('aggregateRating'), false);
      assert.equal(p1Html.includes('supplierCost'), false);

      // 3. Product 2 (must differ completely from Product 1)
      const p2Res = await fetch(`${base}/product/cotton-panjabi-navy`);
      const p2Html = await p2Res.text();
      assert.equal(p2Res.status, 200);
      assert.match(p2Html, /<title>Cotton Panjabi Navy \| BazarMart BD<\/title>/);
      assert.match(p2Html, /property="og:image" content="https:\/\/cdn\.example\.com\/panjabi-navy\.jpg"/);
      assert.match(p2Html, /"priceCurrency":"BDT","price":1490/);
      assert.equal(p1Html.includes('Cotton Panjabi Navy'), false);

      // 4. Legacy product ID -> 301 redirect to canonical slug
      const legacyRes = await fetch(`${base}/product/prod-fixture-1`, { redirect: 'manual' });
      assert.equal(legacyRes.status, 301);
      assert.equal(legacyRes.headers.get('location'), 'https://bazarmartbd.com/product/wireless-earbuds-pro');

      // 5. Out-of-stock product -> 200 with OutOfStock schema
      const oosRes = await fetch(`${base}/product/smart-fitness-band`);
      const oosHtml = await oosRes.text();
      assert.equal(oosRes.status, 200);
      assert.match(oosHtml, /"availability":"https:\/\/schema\.org\/OutOfStock"/);
      assert.match(oosHtml, /Availability: Out of Stock/);

      // 6. Draft, inactive, archived, missing -> genuine HTTP 404 + noindex
      for (const badPath of [
        '/product/secret-draft-item',
        '/product/retired-inactive-item',
        '/product/archived-old-item',
        '/product/does-not-exist',
        '/some-nonexistent-page',
      ]) {
        const res = await fetch(`${base}${badPath}`);
        const html = await res.text();
        assert.equal(res.status, 404, `Expected 404 for ${badPath}`);
        assert.match(html, /<meta name="robots" content="noindex, nofollow" \/>/);
      }

      // 7. Two categories + empty + filtered category
      const c1Res = await fetch(`${base}/category/electronics`);
      const c1Html = await c1Res.text();
      assert.equal(c1Res.status, 200);
      assert.match(c1Html, /<meta name="robots" content="index, follow" \/>/);
      assert.match(c1Html, /"@type":"ItemList"/);
      assert.match(c1Html, /Wireless Earbuds Pro/);

      const c2Res = await fetch(`${base}/category/mens-fashion`);
      const c2Html = await c2Res.text();
      assert.equal(c2Res.status, 200);
      assert.match(c2Html, /Cotton Panjabi Navy/);

      const cEmptyRes = await fetch(`${base}/category/empty-category`);
      const cEmptyHtml = await cEmptyRes.text();
      assert.equal(cEmptyRes.status, 200);
      assert.match(cEmptyHtml, /<meta name="robots" content="noindex, follow" \/>/);

      const cFilteredRes = await fetch(`${base}/category/electronics?sort=price-asc`);
      const cFilteredHtml = await cFilteredRes.text();
      assert.equal(cFilteredRes.status, 200);
      assert.match(cFilteredHtml, /<meta name="robots" content="noindex, follow" \/>/);

      // 8. Private routes -> 200 noindex, nofollow, no-store
      for (const priv of ['/admin', '/account', '/cart', '/checkout', '/login', '/register', '/search', '/wishlist']) {
        const res = await fetch(`${base}${priv}`);
        const html = await res.text();
        assert.equal(res.status, 200, `Expected 200 for ${priv}`);
        assert.equal(res.headers.get('cache-control'), 'no-store');
        assert.match(html, /<meta name="robots" content="noindex, nofollow" \/>/);
      }

      // 9. Authoritative dynamic sitemap (static public/sitemap.xml removed)
      assert.equal(fs.existsSync(path.resolve(process.cwd(), 'public/sitemap.xml')), false);
      const smRes = await fetch(`${base}/sitemap.xml`);
      const smXml = await smRes.text();
      assert.equal(smRes.status, 200);
      assert.match(smRes.headers.get('content-type') || '', /application\/xml/);
      assert.equal(smXml.includes('/product/wireless-earbuds-pro'), true);
      assert.equal(smXml.includes('/product/cotton-panjabi-navy'), true);
      assert.equal(smXml.includes('/category/electronics'), true);
      assert.equal(smXml.includes('/category/empty-category'), false);
      assert.equal(smXml.includes('secret-draft-item'), false);
      assert.equal(smXml.includes('retired-inactive-item'), false);
      assert.equal(smXml.includes('archived-old-item'), false);
      assert.equal(smXml.includes('<lastmod>2026-02-20</lastmod>'), true);

      // 10. Dynamic update reflection: price, metadata, image, and deactivation
      fixture.setProducts(
        fixture.getProducts().map((p) =>
          p.id === 'prod-fixture-1'
            ? {
                ...p,
                sellingPrice: 1995,
                seoTitle: 'Earbuds Pro 2026 Edition',
                seoDescription: 'Updated earbuds description for testing.',
                images: [{ url: 'https://cdn.example.com/earbuds-v2.jpg', alt: 'Updated Earbuds' }],
              }
            : p
        )
      );
      const updatedRes = await fetch(`${base}/product/wireless-earbuds-pro?fresh=1`);
      const updatedHtml = await updatedRes.text();
      assert.equal(updatedRes.status, 200);
      assert.match(updatedHtml, /<title>Earbuds Pro 2026 Edition \| BazarMart BD<\/title>/);
      assert.match(updatedHtml, /Updated earbuds description for testing\./);
      assert.match(updatedHtml, /https:\/\/cdn\.example\.com\/earbuds-v2\.jpg/);
      assert.match(updatedHtml, /"price":1995/);

      fixture.setProducts(fixture.getProducts().filter((p) => p.id !== 'prod-fixture-1'));
      const removedRes = await fetch(`${base}/product/wireless-earbuds-pro?fresh=1`);
      assert.equal(removedRes.status, 404);
      const smAfterRes = await fetch(`${base}/sitemap.xml?fresh=1`);
      assert.equal((await smAfterRes.text()).includes('wireless-earbuds-pro'), false);

      // 11. Catalog outage -> honest 503 on product & sitemap
      fixture.setFailMode(true);
      const pOutage = await fetch(`${base}/product/cotton-panjabi-navy`);
      assert.equal(pOutage.status, 503);
      assert.equal(pOutage.headers.get('retry-after'), '60');
      const smOutage = await fetch(`${base}/sitemap.xml`);
      assert.equal(smOutage.status, 503);
      assert.equal(smOutage.headers.get('x-sitemap-status'), 'catalog-unavailable');
      fixture.setFailMode(false);

      // 12. Merchant Center feed disabled by default (503) & valid RSS 2.0 when enabled
      const mfDisabled = await fetch(`${base}/merchant-feed.xml`);
      assert.equal(mfDisabled.status, 503);

      const mfOn = await feedEnabled(new Request('https://bazarmartbd.com/merchant-feed.xml'));
      assert.equal(mfOn.status, 200);
      const mfXml = await mfOn.text();
      assert.match(mfXml, /<rss version="2\.0" xmlns:g="http:\/\/base\.google\.com\/ns\/1\.0">/);
      assert.match(mfXml, /<g:price>1490\.00 BDT<\/g:price>/);
      assert.match(mfXml, /<g:availability>in_stock<\/g:availability>/);
      assert.equal(mfXml.includes('secret-draft-item'), false);
      assert.equal(mfXml.includes('g:gtin'), false);
      assert.equal(mfXml.includes('supplierCost'), false);
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  it('escapes XSS payloads in both raw HTML and JSON-LD script blocks', async () => {
    const evilProduct = makeFixtureProduct({
      id: 'prod-xss',
      slug: 'safe-xss-test',
      name: 'Widget </script><img src=x onerror=alert(1)>',
      description: 'Desc with "quotes" & <script>alert(2)</script>',
    });
    const out = await renderSeoPage({
      templateHtml: TEMPLATE_HTML,
      pathname: '/product/safe-xss-test',
      origin: 'https://bazarmartbd.com',
      catalogLoader: {
        loadCatalog: async () => ({
          products: [evilProduct],
          categories: [],
          blogPosts: [],
          fetchedAt: Date.now(),
          source: 'custom',
        }),
      },
    });
    assert.equal(out.status, 200);
    assert.equal(out.body.includes('<script>alert(2)</script>'), false);
    assert.equal(out.body.includes('<img src=x onerror=alert(1)>'), false);
    assert.equal(out.body.includes('&lt;img src=x onerror=alert(1)&gt;'), true);
    assert.equal(out.body.includes('&lt;script&gt;alert(2)&lt;/script&gt;'), true);
    const ldMatch = out.body.match(/<script id="bm-page-ldjson" type="application\/ld\+json">([\s\S]*?)<\/script>/);
    assert.ok(ldMatch, 'Expected page JSON-LD block');
    assert.equal(ldMatch[1].includes('</script>'), false);
    assert.equal(ldMatch[1].includes('<img'), false);
    const parsedLd = JSON.parse(ldMatch[1]);
    assert.equal(Array.isArray(parsedLd), true);
  });

  it('builds valid Merchant Center XML directly excluding sample/draft items', () => {
    const xml = buildMerchantFeedXml([
      makeFixtureProduct({ id: 'a1', sellingPrice: 500, stock: 2 }),
      makeFixtureProduct({ id: 'a2', isSampleData: true }),
      makeFixtureProduct({ id: 'a3', status: 'draft' }),
    ]);
    assert.equal(xml.includes('<g:id>a1</g:id>'), true);
    assert.equal(xml.includes('<g:price>500.00 BDT</g:price>'), true);
    assert.equal(xml.includes('<g:id>a2</g:id>'), false);
    assert.equal(xml.includes('<g:id>a3</g:id>'), false);
  });
});
