import { safeJsonLdStringify, type SeoMetadata } from './seo';

const PAGE_LDJSON_ID = 'bm-page-ldjson';

function upsertMeta(attrName: 'name' | 'property', key: string, content: string): void {
  if (typeof document === 'undefined') return;
  let el = document.head.querySelector(`meta[${attrName}="${key}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attrName, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function upsertCanonical(href: string): void {
  if (typeof document === 'undefined') return;
  let el = document.head.querySelector('link[rel="canonical"]');
  if (!el) {
    el = document.createElement('link');
    el.setAttribute('rel', 'canonical');
    document.head.appendChild(el);
  }
  el.setAttribute('href', href);
}

function upsertJsonLd(data?: SeoMetadata['structuredData']): void {
  if (typeof document === 'undefined') return;
  const existing = document.getElementById(PAGE_LDJSON_ID);
  if (!data || (Array.isArray(data) && data.length === 0)) {
    if (existing) existing.remove();
    return;
  }
  let script = existing as HTMLScriptElement | null;
  if (!script) {
    script = document.createElement('script');
    script.id = PAGE_LDJSON_ID;
    script.type = 'application/ld+json';
    document.head.appendChild(script);
  }
  script.textContent = safeJsonLdStringify(data);
}

export function applySeoToDocument(meta: SeoMetadata): void {
  if (typeof document === 'undefined') return;
  document.title = meta.title;
  upsertMeta('name', 'description', meta.description);
  upsertMeta('name', 'robots', meta.robots);
  upsertCanonical(meta.canonicalUrl);

  upsertMeta('property', 'og:type', meta.ogType);
  upsertMeta('property', 'og:url', meta.canonicalUrl);
  upsertMeta('property', 'og:title', meta.title);
  upsertMeta('property', 'og:description', meta.description);
  upsertMeta('property', 'og:image', meta.ogImage);
  upsertMeta('property', 'og:image:alt', meta.ogImageAlt);
  upsertMeta('property', 'og:locale', meta.ogLocale);

  upsertMeta('name', 'twitter:card', meta.twitterCard);
  upsertMeta('name', 'twitter:title', meta.title);
  upsertMeta('name', 'twitter:description', meta.description);
  upsertMeta('name', 'twitter:image', meta.ogImage);

  // Configurable Google Search Console token (only injected when genuinely configured).
  const gscToken = String(import.meta.env?.VITE_GSC_VERIFICATION || '').trim();
  if (gscToken) {
    upsertMeta('name', 'google-site-verification', gscToken);
  }

  upsertJsonLd(meta.structuredData);
}
