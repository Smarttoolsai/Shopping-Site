import assert from 'node:assert/strict';
import test from 'node:test';
import {
  handleAiProductDraftRequest,
  isSafePublicHttpsImageUrl,
  MAX_BULK_DRAFT_ITEMS,
  type AiProductDraftDeps,
} from './aiProductGenerator';

function makeDeps(overrides: Partial<AiProductDraftDeps> = {}): AiProductDraftDeps {
  return {
    auth: {
      verifyTokenAndCheckAdmin: async () => ({ ok: true, statusCode: 200, uid: 'admin_1' }),
    },
    getApiKey: () => 'test-key-not-real',
    fetchImageAsInline: async () => ({ mimeType: 'image/jpeg', data: 'AAAA' }),
    generateRaw: async () => ({
      nameEn: 'Classic Cotton Panjabi',
      nameBn: 'ক্লাসিক কটন পাঞ্জাবি',
      descriptionEn: 'Clean classic panjabi description.',
      descriptionBn: 'সহজ এবং মার্জিত পাঞ্জাবি।',
      seoTitle: 'Classic Cotton Panjabi | BazarMart BD',
      seoDescription: 'Buy classic cotton panjabi online in Bangladesh.',
      slug: 'Classic Cotton Panjabi!!',
      seoTags: ['Panjabi', 'panjabi', 'Eid Wear'],
      categorySlug: 'mens-fashion',
      spellingFixes: ['Panajbi -> Panjabi'],
      warnings: ['Fabric GSM not provided.'],
    }),
    ...overrides,
  };
}

test('rejects unauthenticated and non-admin callers', async () => {
  const res401 = await handleAiProductDraftRequest(
    { method: 'POST', body: {} },
    makeDeps({
      auth: {
        verifyTokenAndCheckAdmin: async () => ({
          ok: false,
          statusCode: 401,
          message: 'Auth required',
        }),
      },
    })
  );
  assert.equal(res401.statusCode, 401);

  const res403 = await handleAiProductDraftRequest(
    { method: 'POST', body: {} },
    makeDeps({
      auth: {
        verifyTokenAndCheckAdmin: async () => ({
          ok: false,
          statusCode: 403,
          message: 'Admin required',
        }),
      },
    })
  );
  assert.equal(res403.statusCode, 403);
});

test('returns 503 when GEMINI_API_KEY is missing', async () => {
  const res = await handleAiProductDraftRequest(
    {
      method: 'POST',
      body: {
        categories: [{ slug: 'mens-fashion', name: 'Mens Fashion' }],
        product: { name: 'Panajbi' },
      },
    },
    makeDeps({ getApiKey: () => '' })
  );
  assert.equal(res.statusCode, 503);
});

test('rejects bulk requests exceeding 10 items', async () => {
  const items = Array.from({ length: MAX_BULK_DRAFT_ITEMS + 1 }, (_, i) => ({
    id: `p_${i}`,
    name: `Draft ${i}`,
  }));
  const res = await handleAiProductDraftRequest(
    {
      method: 'POST',
      body: {
        categories: [{ slug: 'mens-fashion', name: 'Mens Fashion' }],
        items,
      },
    },
    makeDeps()
  );
  assert.equal(res.statusCode, 400);
});

test('blocks SSRF/private/non-HTTPS image URLs', () => {
  assert.equal(isSafePublicHttpsImageUrl('https://cdn.example.com/p.jpg'), true);
  assert.equal(isSafePublicHttpsImageUrl('http://cdn.example.com/p.jpg'), false);
  assert.equal(isSafePublicHttpsImageUrl('https://localhost/p.jpg'), false);
  assert.equal(isSafePublicHttpsImageUrl('https://127.0.0.1/p.jpg'), false);
  assert.equal(isSafePublicHttpsImageUrl('https://169.254.169.254/latest/meta-data'), false);
  assert.equal(isSafePublicHttpsImageUrl('https://10.0.0.5/p.jpg'), false);
  assert.equal(isSafePublicHttpsImageUrl('https://192.168.1.1/p.jpg'), false);
  assert.equal(isSafePublicHttpsImageUrl('https://metadata.google.internal/x'), false);
});

test('post-validates unknown AI category, computes rounded price, deduplicates seoTags, and flags missing sizes', async () => {
  const res = await handleAiProductDraftRequest(
    {
      method: 'POST',
      body: {
        categories: [{ slug: 'mens-fashion', name: 'Mens Fashion' }],
        margin: { type: 'percent', value: 30 },
        product: {
          id: 'p_1',
          name: 'Panajbi full slevee',
          categorySlug: 'mens-fashion',
          supplierCost: 650,
          images: [{ url: 'https://cdn.example.com/panjabi.jpg' }],
          variants: [],
        },
      },
    },
    makeDeps({
      generateRaw: async () => ({
        nameEn: 'Panjabi Full Sleeve',
        nameBn: 'ফুল স্লিভ পাঞ্জাবি',
        descriptionEn: 'Full sleeve panjabi.',
        descriptionBn: 'ফুল স্লিভ পাঞ্জাবি।',
        seoTitle: 'Panjabi Full Sleeve',
        seoDescription: 'Simple panjabi.',
        slug: 'Panjabi Full Sleeve!!',
        seoTags: ['Panjabi', 'panjabi', 'Full Sleeve'],
        categorySlug: 'made-up-category',
        spellingFixes: ['Panajbi -> Panjabi', 'slevee -> Sleeve'],
        warnings: [],
      }),
    })
  );

  assert.equal(res.statusCode, 200);
  const result = res.body.result as Record<string, unknown>;
  assert.equal(result.categorySlug, 'mens-fashion');
  assert.equal(result.slug, 'panjabi-full-sleeve');
  // 650 + 30% = 845 -> rounded up to nearest 10 = 850
  assert.equal(result.suggestedSellingPrice, 850);
  assert.deepEqual(result.seoTags, ['Panjabi', 'Full Sleeve']);
  const warnings = result.warnings as string[];
  assert.ok(warnings.some((w) => /made-up-category/.test(w)));
  assert.ok(warnings.some((w) => /Sizes are missing/i.test(w)));
});
