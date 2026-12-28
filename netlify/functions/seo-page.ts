import fs from 'node:fs';
import path from 'node:path';
import { renderSeoPage } from '../../server/seo/htmlRenderer';
import {
  createFirestorePublicCatalogLoader,
  type PublicCatalogLoader,
} from '../../server/seo/publicCatalogClient';
import { resolveSiteOrigin } from '../../src/utils/seo';

/**
 * Netlify Initial-HTML SEO Function.
 *
 * Serves real initial HTTP HTML (title, description, canonical, OG/Twitter tags,
 * XSS-escaped JSON-LD, and equivalent semantic HTML inside <div id="root">)
 * for EVERY visitor and non-JS crawler without user-agent cloaking.
 *
 * Reads the compiled Vite template (`dist/index.html`) bundled via netlify.toml
 * `included_files = ["dist/index.html"]` so React mounts seamlessly with hashed assets.
 */

let cachedTemplate: string | null = null;

function loadHtmlTemplate(): string {
  if (cachedTemplate) return cachedTemplate;
  const candidates = [
    path.resolve(process.cwd(), 'dist', 'index.html'),
    path.resolve(process.cwd(), 'index.html'),
  ];
  for (const candidate of candidates) {
    try {
      if (fs.existsSync(candidate)) {
        cachedTemplate = fs.readFileSync(candidate, 'utf8');
        return cachedTemplate;
      }
    } catch {
      // Try next candidate
    }
  }
  return '<!doctype html><html lang="bn"><head><meta charset="UTF-8" /></head><body><div id="root"></div></body></html>';
}

export interface SeoPageHandlerOptions {
  envProvider?: () => NodeJS.ProcessEnv;
  catalogLoader?: PublicCatalogLoader;
  templateHtml?: string;
}

export const createSeoPageHandler = (options: SeoPageHandlerOptions = {}) => {
  const envProvider = options.envProvider || (() => process.env);
  const catalogLoader =
    options.catalogLoader ||
    createFirestorePublicCatalogLoader({
      envProvider,
      cacheTtlMs: 30_000,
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
    const templateHtml = options.templateHtml ?? loadHtmlTemplate();

    const result = await renderSeoPage({
      templateHtml,
      pathname: url.pathname,
      search: url.search,
      origin,
      catalogLoader,
      bypassCache: url.searchParams.get('fresh') === '1',
    });

    return new Response(req.method === 'HEAD' ? null : result.body, {
      status: result.status,
      headers: result.headers,
    });
  };
};

export default createSeoPageHandler();
