import { createFirestorePublicCatalogLoader } from '../seo/publicCatalogClient';
import {
  buildSitemapEntries,
  buildSitemapXml,
  resolveSiteOrigin,
} from '../../src/utils/seo';

interface MinimalReq {
  method?: string;
  url?: string;
}

interface MinimalRes {
  setHeader(name: string, value: string): void;
  status(code: number): MinimalRes;
  send(body: string): void;
  end(): void;
}

const catalogLoader = createFirestorePublicCatalogLoader({
  envProvider: () => process.env,
  cacheTtlMs: 60_000,
});

/**
 * Dynamic XML sitemap endpoint for Vercel deployments (/sitemap.xml -> /api/sitemap).
 * Bundled to /api/sitemap.js via `scripts/build-vercel-api.mjs` for Node 22 ESM compatibility.
 */
export default async function handler(req: MinimalReq, res: MinimalRes): Promise<void> {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD');
    res.status(405).send('Method Not Allowed');
    return;
  }

  const origin = resolveSiteOrigin(process.env.SITE_URL || process.env.VITE_SITE_URL);
  const rawUrl = req.url || '/sitemap.xml';
  const parsed = new URL(rawUrl, origin);
  const bypassCache = parsed.searchParams.get('fresh') === '1';

  try {
    const snapshot = await catalogLoader.loadCatalog({ bypassCache });
    const entries = buildSitemapEntries({
      origin,
      products: snapshot.products,
      categories: snapshot.categories,
      blogPosts: snapshot.blogPosts,
      collections: snapshot.collections,
      campaigns: snapshot.campaigns,
    });
    const xml = buildSitemapXml(entries);
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=300, stale-while-revalidate=60');
    res.setHeader('X-Sitemap-Status', 'ok');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    if (req.method === 'HEAD') {
      res.status(200).end();
      return;
    }
    res.status(200).send(xml);
  } catch (err) {
    const reason = err instanceof Error ? err.message : 'Catalog data source unavailable';
    console.warn('[vercel sitemap] Public catalog unavailable:', reason);
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Retry-After', '300');
    res.setHeader('X-Sitemap-Status', 'catalog-unavailable');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    if (req.method === 'HEAD') {
      res.status(503).end();
      return;
    }
    res
      .status(503)
      .send(
        '<?xml version="1.0" encoding="UTF-8"?>\n<!-- Sitemap temporarily unavailable: public catalog data source unreachable -->\n'
      );
  }
}
