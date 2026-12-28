import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { Category, PublicProduct, StoreSettings } from '../types/commerce';
import type { DealCampaign, StoreCollection } from '../types/merchandising';
import {
  computeGenuineDiscount,
  duplicateCampaign,
  duplicateCollection,
  duplicateHomepageSection,
  getNewArrivalProducts,
  getSimilarProducts,
  getVerifiedBestSellers,
  isCampaignPubliclyActive,
  isCollectionPubliclyVisible,
  partitionCategoryTemplates,
  resolveBudgetTierProducts,
  resolveCampaignProducts,
  resolveCollectionProducts,
  resolveVisibleHomepageSections,
  sanitizePublicCollection,
  sanitizePublicDealCampaign,
  validateBannerSlide,
  validateCollection,
  validateDealCampaign,
  validateHomepageSection,
} from './merchandising';
import {
  getDefaultSeasonalConfig,
  getDhakaDateParts,
  getRemainingCountdown,
  isMonthInWraparoundRange,
  resolveActiveFestivals,
  resolveActiveSeason,
} from './seasonalScheduling';
import {
  buildDefaultMerchandisingState,
  CATEGORY_EXPANSION_TEMPLATES,
  DEFAULT_BUDGET_THRESHOLDS,
  DEFAULT_CAMPAIGNS,
  DEFAULT_HOMEPAGE_SECTIONS,
  SEASONAL_COLLECTION_TEMPLATES,
} from './merchandisingTemplates';
import { buildSitemapEntries, buildSitemapXml } from './seo';
import { renderSeoPage } from '../../server/seo/htmlRenderer';
import { calculateCartTotals, calculateDeliveryCharge } from './commerce';

function makeProduct(overrides: Partial<PublicProduct> & { id: string }): PublicProduct {
  return {
    sku: `SKU-${overrides.id}`,
    slug: overrides.id,
    name: `Product ${overrides.id}`,
    categorySlug: 'electronics',
    categoryName: 'Electronics',
    subcategory: 'Audio',
    brand: 'BazarMart',
    description: 'Quality everyday product for Bangladesh.',
    features: ['Durable build'],
    specs: [],
    sellingPrice: 500,
    stock: 10,
    images: [{ url: '/src/assets/images/prod_electronics_audio_1797880339626.jpg', alt: 'Product image' }],
    variants: [],
    tags: [],
    deliveryEstimateDhaka: '1-2 days',
    deliveryEstimateOutside: '3-5 days',
    returnWindowDays: 7,
    isSampleData: false,
    isArchived: false,
    status: 'active',
    createdAt: '2026-01-10T00:00:00.000Z',
    updatedAt: '2026-01-10T00:00:00.000Z',
    ...overrides,
  };
}

function makeCollection(overrides: Partial<StoreCollection> & { id: string; slug: string }): StoreCollection {
  return {
    name: `Collection ${overrides.id}`,
    shortDescription: 'Curated picks.',
    type: 'curated',
    coverImageUrl: '/src/assets/images/hero_marketplace_banner_1797880336526.jpg',
    membershipMode: 'manual',
    productIds: [],
    featured: false,
    showOnHomepage: true,
    homepagePosition: 1,
    displayOrder: 1,
    isActive: true,
    status: 'published',
    visibility: 'public',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-05T00:00:00.000Z',
    ...overrides,
  };
}

function makeCampaign(overrides: Partial<DealCampaign> & { id: string; slug: string }): DealCampaign {
  return {
    name: `Campaign ${overrides.id}`,
    description: 'Active campaign.',
    type: 'hot',
    productIds: [],
    collectionIds: [],
    isActive: true,
    status: 'published',
    visibility: 'public',
    isInternalTest: false,
    showOnHomepage: true,
    displayOrder: 1,
    priority: 50,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-05T00:00:00.000Z',
    ...overrides,
  };
}

const TEMPLATE_HTML = `<!doctype html><html lang="en"><head><title>Old</title></head><body><div id="root"></div></body></html>`;

describe('Collections engine & validation', () => {
  it('includes all 12 seasonal draft templates kept hidden by default', () => {
    assert.equal(SEASONAL_COLLECTION_TEMPLATES.length, 12);
    for (const tpl of SEASONAL_COLLECTION_TEMPLATES) {
      assert.equal(tpl.status, 'draft');
      assert.equal(tpl.isActive, false);
      assert.equal(tpl.productIds.length, 0);
      assert.equal(isCollectionPubliclyVisible(tpl), false);
    }
  });

  it('rejects reserved slugs, duplicate slugs, invalid banner URLs, and inverted schedules', () => {
    const existing = [{ id: 'c1', slug: 'summer-edit' }];
    assert.equal(validateCollection({ name: 'Admin', slug: 'admin' }, existing).valid, false);
    assert.equal(validateCollection({ name: 'Deals', slug: 'deals' }, existing).valid, false);
    assert.equal(validateCollection({ name: 'Dup', slug: 'summer-edit' }, existing).valid, false);
    assert.equal(
      validateCollection({
        name: 'Bad img',
        slug: 'bad-img',
        coverImageUrl: 'javascript:alert(1)',
      }).valid,
      false
    );
    assert.equal(
      validateCollection({
        name: 'Inverted',
        slug: 'inverted-win',
        startAt: '2026-06-10T00:00:00Z',
        endAt: '2026-06-01T00:00:00Z',
      }).valid,
      false
    );
  });

  it('resolves manual ordering, hybrid rules, and excludes draft/archived/private products', () => {
    const p1 = makeProduct({ id: 'p1', sellingPrice: 300, tags: ['featured'] });
    const p2 = makeProduct({ id: 'p2', sellingPrice: 450, categorySlug: 'mens-fashion' });
    const pDraft = makeProduct({ id: 'p-draft', status: 'draft', sellingPrice: 200 });
    const pArchived = makeProduct({ id: 'p-arch', isArchived: true, sellingPrice: 200 });
    const all = [p1, p2, pDraft, pArchived];

    const col = makeCollection({
      id: 'c-hyb',
      slug: 'hybrid-picks',
      membershipMode: 'hybrid',
      productIds: ['p2', 'p-draft', 'p-arch'],
      rule: { maxPrice: 500, sortBy: 'price-asc' },
    });
    const resolved = resolveCollectionProducts(col, all);
    assert.deepEqual(
      resolved.map((p) => p.id),
      ['p2', 'p1']
    );
  });

  it('strips internalNotes and manualScheduleOverride from public collections', () => {
    const col = makeCollection({
      id: 'c-priv',
      slug: 'public-clean',
      internalNotes: 'SECRET MARGIN NOTE',
      manualScheduleOverride: 'force_active',
    });
    const pub = sanitizePublicCollection(col);
    assert.ok(pub);
    assert.equal('internalNotes' in pub, false);
    assert.equal('manualScheduleOverride' in pub, false);
    assert.equal(JSON.stringify(pub).includes('SECRET MARGIN NOTE'), false);
  });

  it('duplicates collections safely as draft with unique slug', () => {
    const src = makeCollection({ id: 'c1', slug: 'winter-picks' });
    const copy = duplicateCollection(src, [src]);
    assert.notEqual(copy.id, src.id);
    assert.equal(copy.slug, 'winter-picks-copy');
    assert.equal(copy.status, 'draft');
    assert.equal(copy.isActive, false);
    assert.equal(copy.showOnHomepage, false);
  });
});

describe('Deals & Campaigns engine & privacy', () => {
  it('computes strictly genuine discounts without inventing crossed-out prices', () => {
    const noDisc = computeGenuineDiscount({ sellingPrice: 500 });
    assert.equal(noDisc.hasDiscount, false);
    assert.equal(noDisc.discountPercent, 0);
    assert.equal(noDisc.originalPrice, undefined);

    const lowerOrig = computeGenuineDiscount({ sellingPrice: 500, originalPrice: 400 });
    assert.equal(lowerOrig.hasDiscount, false);

    const realDisc = computeGenuineDiscount({ sellingPrice: 800, originalPrice: 1000 });
    assert.equal(realDisc.hasDiscount, true);
    assert.equal(realDisc.discountPercent, 20);
    assert.equal(realDisc.savingsAmount, 200);
  });

  it('locks internal test campaigns strictly to admin_only and never exposes publicly', () => {
    const testTpl = DEFAULT_CAMPAIGNS.find((c) => c.slug === 'test-deals');
    assert.ok(testTpl);
    assert.equal(testTpl.visibility, 'admin_only');
    assert.equal(testTpl.isInternalTest, true);
    assert.equal(isCampaignPubliclyActive(testTpl), false);

    // Even if tampered to published + public + active
    const tampered = { ...testTpl, status: 'published' as const, isActive: true, visibility: 'public' as const };
    assert.equal(isCampaignPubliclyActive(tampered), false);
    assert.equal(sanitizePublicDealCampaign(tampered), null);
    assert.equal(validateDealCampaign(tampered).valid, false);
  });

  it('rejects out-of-bounds campaign discounts and hides expired campaigns', () => {
    assert.equal(
      validateDealCampaign({
        name: 'Too High',
        slug: 'too-high',
        discountType: 'percent',
        discountValue: 95,
      }).valid,
      false
    );

    const now = Date.parse('2026-06-15T12:00:00Z');
    const expired = makeCampaign({
      id: 'c-exp',
      slug: 'old-offer',
      startAt: '2026-05-01T00:00:00Z',
      endAt: '2026-06-01T00:00:00Z',
    });
    assert.equal(isCampaignPubliclyActive(expired, now), false);
    assert.equal(sanitizePublicDealCampaign(expired, now), null);

    const active = makeCampaign({
      id: 'c-act',
      slug: 'june-offer',
      startAt: '2026-06-01T00:00:00Z',
      endAt: '2026-06-30T23:59:59Z',
      internalNotes: 'INTERNAL SUPPLIER INFO',
    });
    assert.equal(isCampaignPubliclyActive(active, now), true);
    const pub = sanitizePublicDealCampaign(active, now);
    assert.ok(pub);
    assert.equal(JSON.stringify(pub).includes('INTERNAL SUPPLIER INFO'), false);

    const dup = duplicateCampaign(active, [active]);
    assert.equal(dup.status, 'draft');
    assert.equal(dup.isActive, false);
  });
});

describe('Bangladesh Asia/Dhaka seasonal scheduling', () => {
  it('handles Winter Dec->Feb year wraparound properly', () => {
    const cfg = getDefaultSeasonalConfig();
    assert.equal(isMonthInWraparoundRange(12, 12, 2), true);
    assert.equal(isMonthInWraparoundRange(1, 12, 2), true);
    assert.equal(isMonthInWraparoundRange(2, 12, 2), true);
    assert.equal(isMonthInWraparoundRange(3, 12, 2), false);

    assert.equal(resolveActiveSeason(cfg, Date.parse('2026-12-15T06:00:00Z')), 'winter');
    assert.equal(resolveActiveSeason(cfg, Date.parse('2026-01-10T06:00:00Z')), 'winter');
    assert.equal(resolveActiveSeason(cfg, Date.parse('2026-04-10T06:00:00Z')), 'summer');
    assert.equal(resolveActiveSeason(cfg, Date.parse('2026-08-10T06:00:00Z')), 'rainy');

    // Timezone rollover check: 2026-11-30T19:00:00Z == 2026-12-01T01:00:00+06:00 (Winter in Dhaka!)
    const parts = getDhakaDateParts('2026-11-30T19:00:00Z');
    assert.equal(parts.month, 12);
    assert.equal(parts.day, 1);
    assert.equal(resolveActiveSeason(cfg, Date.parse('2026-11-30T19:00:00Z')), 'winter');
  });

  it('requires explicit admin dates for Ramadan/Eid and honors manual override', () => {
    const cfg = getDefaultSeasonalConfig();
    // Default festivals are disabled with no hardcoded dates
    assert.equal(resolveActiveFestivals(cfg, Date.parse('2026-03-20T00:00:00Z')).length, 0);

    const withEid = {
      ...cfg,
      festivals: cfg.festivals.map((f) =>
        f.key === 'eid-ul-fitr'
          ? { ...f, enabled: true, startAt: '2026-03-18T00:00:00+06:00', endAt: '2026-03-25T23:59:59+06:00' }
          : f
      ),
    };
    assert.equal(resolveActiveSeason(withEid, Date.parse('2026-03-20T06:00:00Z')), 'eid');

    const forced = { ...withEid, manualSeasonOverride: 'summer' as const };
    assert.equal(resolveActiveSeason(forced, Date.parse('2026-03-20T06:00:00Z')), 'summer');
  });

  it('computes honest countdown only for real future timestamps', () => {
    assert.equal(getRemainingCountdown(undefined), null);
    const now = Date.parse('2026-06-01T00:00:00Z');
    const past = getRemainingCountdown('2026-05-31T23:59:00Z', now);
    assert.equal(past?.active, false);
    const future = getRemainingCountdown('2026-06-02T01:02:03Z', now);
    assert.ok(future?.active);
    assert.equal(future?.days, 1);
    assert.equal(future?.hours, 1);
    assert.equal(future?.minutes, 2);
    assert.equal(future?.seconds, 3);
  });
});

describe('Homepage Builder, Budget Tiers, Discovery & Category Dedup', () => {
  it('orders sections, filters device visibility, validates safe CTAs, and duplicates safely', () => {
    const sections = DEFAULT_HOMEPAGE_SECTIONS.slice(0, 3).map((s, idx) => ({
      ...s,
      displayOrder: 3 - idx,
      deviceVisibility: idx === 0 ? ('desktop' as const) : ('all' as const),
    }));
    const desktop = resolveVisibleHomepageSections(sections, { device: 'desktop' });
    const mobile = resolveVisibleHomepageSections(sections, { device: 'mobile' });
    assert.equal(desktop.length, 3);
    assert.equal(mobile.length, 2);
    assert.ok(desktop[0].displayOrder <= desktop[1].displayOrder);

    assert.equal(validateHomepageSection({ type: 'budget_picks', heading: 'Bad', ctaTo: '//evil.com' }).valid, false);
    assert.equal(validateBannerSlide({ heading: 'Ok', internalDestination: '/collections', desktopImageUrl: 'http://insecure.com/a.jpg' }).valid, false);

    const dup = duplicateHomepageSection(sections[0]);
    assert.equal(dup.visible, false);
    assert.equal(dup.status, 'draft');
  });

  it('filters budget tiers by actual selling price and returns empty best-sellers without verified data', () => {
    const pLow = makeProduct({ id: 'low', sellingPrice: 250 });
    const pMid = makeProduct({ id: 'mid', sellingPrice: 450 });
    const pHigh = makeProduct({ id: 'high', sellingPrice: 1200 });
    const under299 = DEFAULT_BUDGET_THRESHOLDS[0];
    const under499 = DEFAULT_BUDGET_THRESHOLDS[1];
    assert.deepEqual(
      resolveBudgetTierProducts(under299, [pLow, pMid, pHigh]).map((p) => p.id),
      ['low']
    );
    assert.deepEqual(
      resolveBudgetTierProducts(under499, [pLow, pMid, pHigh]).map((p) => p.id),
      ['low', 'mid']
    );
    assert.deepEqual(getVerifiedBestSellers([pLow, pMid, pHigh], []), []);
    assert.deepEqual(
      getVerifiedBestSellers([pLow, pMid, pHigh], [{ productId: 'mid', verifiedUnitsSold: 12, verifiedOrderCount: 8 }]).map((p) => p.id),
      ['mid']
    );
  });

  it('finds new arrivals by real dates and similar products by category/tag overlap', () => {
    const p1 = makeProduct({ id: 'a1', categorySlug: 'fashion', subcategory: 'Shirts', tags: ['featured'], createdAt: '2026-06-14T00:00:00Z' });
    const p2 = makeProduct({ id: 'a2', categorySlug: 'fashion', subcategory: 'Shirts', tags: ['featured'], createdAt: '2026-05-01T00:00:00Z' });
    const p3 = makeProduct({ id: 'a3', categorySlug: 'electronics', subcategory: 'Chargers', tags: [], createdAt: '2026-01-01T00:00:00Z' });
    const now = Date.parse('2026-06-15T00:00:00Z');
    assert.deepEqual(getNewArrivalProducts([p1, p2, p3], { now, daysWindow: 30 }).map((p) => p.id), ['a1']);
    assert.deepEqual(getSimilarProducts(p1, [p1, p2, p3]).map((p) => p.id), ['a2']);
  });

  it('deduplicates category expansion templates against existing live categories', () => {
    const liveCats: Pick<Category, 'slug' | 'name'>[] = [
      { slug: 'mens-fashion', name: "Men's Fashion" },
      { slug: 'home-living', name: 'Home & Living' },
      { slug: 'mobile-accessories', name: 'Mobile Accessories' },
    ];
    const result = partitionCategoryTemplates(CATEGORY_EXPANSION_TEMPLATES, liveCats);
    assert.equal(result.existingMatches.length, 3);
    assert.equal(result.newDrafts.length, CATEGORY_EXPANSION_TEMPLATES.length - 3);
  });
});

describe('SEO Initial-HTML & Sitemap eligibility for Collections & Deals', () => {
  it('renders 200 SEO HTML for active collections/deals, 404 for test/draft/expired, and escapes XSS', async () => {
    const prod = makeProduct({ id: 'p-live', slug: 'live-watch', name: 'Classic Watch', sellingPrice: 950, originalPrice: 1200 });
    const activeCol = makeCollection({
      id: 'col-ok',
      slug: 'gift-edit',
      name: 'Gift <script>alert(1)</script> Edit',
      productIds: ['p-live'],
      internalNotes: 'NEVER_LEAK_COL_NOTE',
    });
    const draftCol = makeCollection({
      id: 'col-draft',
      slug: 'secret-draft',
      status: 'draft',
      productIds: ['p-live'],
    });
    const activeCmp = makeCampaign({
      id: 'cmp-ok',
      slug: 'exclusive-deals',
      name: 'Exclusive Deals',
      type: 'exclusive',
      productIds: ['p-live'],
      internalNotes: 'NEVER_LEAK_CMP_NOTE',
    });
    const testCmp = makeCampaign({
      id: 'cmp-test',
      slug: 'test-deals',
      type: 'test',
      isInternalTest: true,
      visibility: 'admin_only',
      status: 'published',
      isActive: true,
      productIds: ['p-live'],
    });

    const loader = {
      async loadCatalog() {
        return {
          products: [prod],
          categories: [],
          blogPosts: [],
          collections: [activeCol, draftCol],
          campaigns: [activeCmp, testCmp],
          fetchedAt: Date.now(),
          source: 'custom' as const,
        };
      },
    };

    const colRes = await renderSeoPage({
      templateHtml: TEMPLATE_HTML,
      pathname: '/collections/gift-edit',
      origin: 'https://bazarmartbd.com',
      catalogLoader: loader,
    });
    assert.equal(colRes.status, 200);
    assert.ok(colRes.body.includes('rel="canonical" href="https://bazarmartbd.com/collections/gift-edit"'));
    assert.ok(colRes.body.includes('BreadcrumbList'));
    assert.ok(colRes.body.includes('ItemList'));
    assert.equal(colRes.body.includes('<script>alert(1)</script>'), false);
    assert.equal(colRes.body.includes('NEVER_LEAK_COL_NOTE'), false);

    const draftRes = await renderSeoPage({
      templateHtml: TEMPLATE_HTML,
      pathname: '/collections/secret-draft',
      origin: 'https://bazarmartbd.com',
      catalogLoader: loader,
    });
    assert.equal(draftRes.status, 404);

    const dealRes = await renderSeoPage({
      templateHtml: TEMPLATE_HTML,
      pathname: '/deals/exclusive-deals',
      origin: 'https://bazarmartbd.com',
      catalogLoader: loader,
    });
    assert.equal(dealRes.status, 200);
    assert.equal(dealRes.body.includes('NEVER_LEAK_CMP_NOTE'), false);

    const testRes = await renderSeoPage({
      templateHtml: TEMPLATE_HTML,
      pathname: '/deals/test-deals',
      origin: 'https://bazarmartbd.com',
      catalogLoader: loader,
    });
    assert.equal(testRes.status, 404);
    assert.ok(testRes.body.includes('noindex, nofollow'));

    // Sitemap excludes draft, empty, and test entries
    const entries = buildSitemapEntries({
      origin: 'https://bazarmartbd.com',
      products: [prod],
      collections: [activeCol, draftCol, makeCollection({ id: 'empty', slug: 'empty-col', productIds: [] })],
      campaigns: [activeCmp, testCmp],
    });
    const xml = buildSitemapXml(entries);
    assert.ok(xml.includes('https://bazarmartbd.com/collections/gift-edit'));
    assert.ok(xml.includes('https://bazarmartbd.com/deals/exclusive-deals'));
    assert.equal(xml.includes('secret-draft'), false);
    assert.equal(xml.includes('empty-col'), false);
    assert.equal(xml.includes('test-deals'), false);
  });
});

describe('Commerce & COD regression checks', () => {
  it('preserves delivery charge calculation and Full COD totals with free delivery disabled', () => {
    const settings: StoreSettings = {
      storeName: 'BazarMart BD',
      tagline: 'Online Shopping in Bangladesh',
      domain: 'https://bazarmartbd.com',
      currencyCode: 'BDT',
      currencySymbol: '৳',
      deliveryChargeInsideDhaka: 70,
      deliveryChargeOutsideDhaka: 130,
      freeDeliveryThreshold: 2000,
      freeDeliveryEnabled: false,
      defaultReturnDays: 7,
      announcementText: '',
      codEnabled: true,
      supportPhoneDisplay: '01822044467',
      supportWhatsAppDisplay: '+880 1822-044467',
      supportEmailDisplay: 'support@bazarmartbd.com',
      isPhoneConfigured: true,
      isWhatsAppConfigured: true,
      isEmailVerified: true,
    };
    assert.equal(calculateDeliveryCharge(2500, 'inside-dhaka', settings), 70);
    assert.equal(calculateDeliveryCharge(2500, 'outside-dhaka', settings), 130);
    const totals = calculateCartTotals(
      [{ productId: 'p1', name: 'Item', quantity: 2, sellingPrice: 500, imageUrl: '', imageAlt: '', slug: 'p1', maxStock: 5 }],
      'inside-dhaka',
      settings
    );
    assert.equal(totals.subtotal, 1000);
    assert.equal(totals.deliveryCharge, 70);
    assert.equal(totals.total, 1070);
  });

  it('builds a valid default merchandising state without fabricating products', () => {
    const state = buildDefaultMerchandisingState();
    assert.ok(state.collections.length >= 30);
    assert.equal(state.campaigns.filter((c) => c.type === 'test').length, 1);
    assert.equal(state.campaigns.find((c) => c.type === 'test')?.visibility, 'admin_only');
    assert.equal(resolveCampaignProducts(state.campaigns[0], state.collections, []).length, 0);
  });

  it('keeps merchandising Firestore persistence opt-in and strips private fields', async () => {
    const {
      isMerchandisingFirestoreEnabled,
      buildFirestoreCollectionDoc,
      buildFirestoreCampaignDoc,
    } = await import('./merchandisingFirestoreAdapter');
    assert.equal(isMerchandisingFirestoreEnabled(''), false);
    assert.equal(isMerchandisingFirestoreEnabled('false'), false);
    assert.equal(isMerchandisingFirestoreEnabled('true'), true);

    const state = buildDefaultMerchandisingState();
    const colDoc = buildFirestoreCollectionDoc({
      ...state.collections[0],
      internalNotes: 'SECRET INTERNAL NOTE',
      type: 'internal_test',
      visibility: 'public',
    });
    assert.equal('internalNotes' in colDoc, false);
    assert.equal(colDoc.visibility, 'admin_only');

    const cmp = state.campaigns.find((c) => c.type === 'test')!;
    const cmpDoc = buildFirestoreCampaignDoc({
      ...cmp,
      internalNotes: 'PRIVATE TEST NOTE',
      visibility: 'public',
    });
    assert.equal('internalNotes' in cmpDoc, false);
    assert.equal(cmpDoc.visibility, 'admin_only');
    assert.equal(cmpDoc.isInternalTest, true);
  });
});
