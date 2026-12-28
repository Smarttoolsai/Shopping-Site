import {
  createFirestorePublicCatalogLoader,
  type PublicCatalogLoader,
} from '../../server/seo/publicCatalogClient';
import { buildMerchantFeedXml, resolveSiteOrigin } from '../../src/utils/seo';

/**
 * Optional Google Merchant Center RSS 2.0 XML product feed preparation.
 *
 * Disabled by default (`FF_MERCHANT_FEED_ENABLED !== 'true'`).
 * Do NOT activate or submit until live domain ownership, real product data,
 * and Merchant Center account setup are completed by the store owner.
 */
export interface MerchantFeedHandlerOptions {
  envProvider?: () => NodeJS.ProcessEnv;
  catalogLoader?: PublicCatalogLoader;
}

export const createMerchantFeedHandler = (options: MerchantFeedHandlerOptions = {}) => {
  const envProvider = options.envProvider || (() => process.env);
  const catalogLoader =
    options.catalogLoader ||
    createFirestorePublicCatalogLoader({
      envProvider,
      cacheTtlMs: 300_000,
    });

  return async (req: Request): Promise<Response> => {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      return new Response('Method Not Allowed', {
        status: 405,
        headers: { Allow: 'GET, HEAD' },
      });
    }

    const env = envProvider();
    if (env.FF_MERCHANT_FEED_ENABLED !== 'true') {
      return new Response(
        JSON.stringify({
          error: {
            code: 'FEATURE_DISABLED',
            message: 'Merchant Center product feed is prepared but disabled by default.',
          },
        }),
        {
          status: 503,
          headers: {
            'Content-Type': 'application/json; charset=utf-8',
            'Cache-Control': 'no-store',
            'X-Content-Type-Options': 'nosniff',
          },
        }
      );
    }

    const origin = resolveSiteOrigin(env.SITE_URL || env.VITE_SITE_URL);
    try {
      const snapshot = await catalogLoader.loadCatalog();
      const xml = buildMerchantFeedXml(snapshot.products, { origin });
      return new Response(req.method === 'HEAD' ? null : xml, {
        status: 200,
        headers: {
          'Content-Type': 'application/xml; charset=utf-8',
          'Cache-Control': 'public, max-age=0, s-maxage=900, stale-while-revalidate=120',
          'X-Content-Type-Options': 'nosniff',
        },
      });
    } catch {
      return new Response('Merchant feed temporarily unavailable.', {
        status: 503,
        headers: {
          'Content-Type': 'text/plain; charset=utf-8',
          'Cache-Control': 'no-store',
          'Retry-After': '300',
        },
      });
    }
  };
};

export default createMerchantFeedHandler();
