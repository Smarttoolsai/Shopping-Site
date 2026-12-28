import {
  createFirestorePublicCatalogLoader,
  type PublicCatalogLoader,
} from '../../server/seo/publicCatalogClient';
import {
  buildSitemapEntries,
  buildSitemapXml,
  resolveSiteOrigin,
} from '../../src/utils/seo';

/**
 * Authoritative Dynamic XML Sitemap Netlify Function (GET /sitemap.xml).
 *
 * - Reads ONLY publicly readable Firestore catalog documents via unauthenticated
 *   REST API (ZERO Admin SDK privileges or service-account keys required).
 * - Filters strictly to non-archived active/out_of_stock non-sample products,
 *   non-archived categories containing >= 1 eligible product, and published blog posts.
 * - Never exposes supplier costs, margins, private SKUs, credentials, or PII.
 * - Honest failure behavior: when the public catalog source is unavailable, returns
 *   HTTP 503 with `Retry-After: 300`, `Cache-Control: no-store`, and
 *   `X-Sitemap-Status: catalog-unavailable` so search engines do NOT mistake a
 *   temporary outage for deleted products.
 */
export interface SitemapHandlerOptions {
  envProvider?: () => NodeJS.ProcessEnv;
  catalogLoader?: PublicCatalogLoader;
}

export const createSitemapHandler = (
  optionsOrEnvProvider: SitemapHandlerOptions | (() => NodeJS.ProcessEnv) = {}
) => {
  const opts: SitemapHandlerOptions =
    typeof optionsOrEnvProvider === 'function'
      ? { envProvider: optionsOrEnvProvider }
      : optionsOrEnvProvider;
  const envProvider = opts.envProvider || (() => process.env);
  const catalogLoader =
    opts.catalogLoader ||
    createFirestorePublicCatalogLoader({
      envProvider,
      cacheTtlMs: 60_000,
    });

  return async (req: Request): Promise<Response> => {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      return new Response('Method Not Allowed', {
        status: 405,
        headers: { Allow: 'GET, HEAD' },
      });
    }

    const env = envProvider();
    const origin = resolveSiteOrigin(env.SITE_URL || env.VITE_SITE_URL);
    const url = new URL(req.url, origin);
    const bypassCache = url.searchParams.get('fresh') === '1';

    let snapshot;
    try {
      snapshot = await catalogLoader.loadCatalog({ bypassCache });
    } catch (err) {
      const reason = err instanceof Error ? err.message : 'Catalog data source unavailable';
      console.warn('[sitemap] Public catalog unavailable:', reason);
      return new Response(
        req.method === 'HEAD'
          ? null
          : '<?xml version="1.0" encoding="UTF-8"?>\n<!-- Sitemap temporarily unavailable: public catalog data source unreachable -->\n',
        {
          status: 503,
          headers: {
            'Content-Type': 'application/xml; charset=utf-8',
            'Cache-Control': 'no-store',
            'Retry-After': '300',
            'X-Sitemap-Status': 'catalog-unavailable',
            'X-Content-Type-Options': 'nosniff',
          },
        }
      );
    }

    const entries = buildSitemapEntries({
      origin,
      products: snapshot.products,
      categories: snapshot.categories,
      blogPosts: snapshot.blogPosts,
      collections: snapshot.collections,
      campaigns: snapshot.campaigns,
    });
    const xml = buildSitemapXml(entries);
    return new Response(req.method === 'HEAD' ? null : xml, {
      status: 200,
      headers: {
        'Content-Type': 'application/xml; charset=utf-8',
        'Cache-Control': 'public, max-age=0, s-maxage=300, stale-while-revalidate=60',
        'X-Sitemap-Status': 'ok',
        'X-Sitemap-Catalog-Source': snapshot.source,
        'X-Content-Type-Options': 'nosniff',
      },
    });
  };
};

export default createSitemapHandler();

export const config = {
  path: '/sitemap.xml',
};
