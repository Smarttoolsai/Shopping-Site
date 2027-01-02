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

function removeMeta(attrName: 'name' | 'property', key: string): void {
  if (typeof document === 'undefined') return;
  const el = document.head.querySelector(`meta[${attrName}="${key}"]`);
  if (el) el.remove();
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
  if (meta.keywords && meta.keywords.trim()) {
    upsertMeta('name', 'keywords', meta.keywords.trim());
  } else {
    removeMeta('name', 'keywords');
  }
  upsertCanonical(meta.canonicalUrl);

  upsertMeta('property', 'og:type', meta.ogType);
  upsertMeta('property', 'og:site_name', 'BazarMart BD');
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
  upsertMeta('name', 'twitter:image:alt', meta.twitterImageAlt || meta.ogImageAlt);

  if (meta.productMeta) {
    upsertMeta('property', 'product:price:amount', String(meta.productMeta.priceAmount));
    upsertMeta('property', 'product:price:currency', meta.productMeta.priceCurrency);
    upsertMeta('property', 'product:availability', meta.productMeta.availability);
    if (meta.productMeta.brand) {
      upsertMeta('property', 'product:brand', meta.productMeta.brand);
    } else {
      removeMeta('property', 'product:brand');
    }
    if (meta.productMeta.category) {
      upsertMeta('property', 'product:category', meta.productMeta.category);
    } else {
      removeMeta('property', 'product:category');
    }
  } else {
    removeMeta('property', 'product:price:amount');
    removeMeta('property', 'product:price:currency');
    removeMeta('property', 'product:availability');
    removeMeta('property', 'product:brand');
    removeMeta('property', 'product:category');
  }

  if (meta.articleMeta) {
    if (meta.articleMeta.publishedTime) {
      upsertMeta('property', 'article:published_time', meta.articleMeta.publishedTime);
    } else {
      removeMeta('property', 'article:published_time');
    }
    if (meta.articleMeta.modifiedTime) {
      upsertMeta('property', 'article:modified_time', meta.articleMeta.modifiedTime);
    } else {
      removeMeta('property', 'article:modified_time');
    }
    if (meta.articleMeta.author) {
      upsertMeta('property', 'article:author', meta.articleMeta.author);
    } else {
      removeMeta('property', 'article:author');
    }
    if (meta.articleMeta.section) {
      upsertMeta('property', 'article:section', meta.articleMeta.section);
    } else {
      removeMeta('property', 'article:section');
    }
  } else {
    removeMeta('property', 'article:published_time');
    removeMeta('property', 'article:modified_time');
    removeMeta('property', 'article:author');
    removeMeta('property', 'article:section');
  }

  // Configurable Google Search Console token (only injected when genuinely configured).
  const gscToken = String(import.meta.env?.VITE_GSC_VERIFICATION || '').trim();
  if (gscToken) {
    upsertMeta('name', 'google-site-verification', gscToken);
  }

  upsertJsonLd(meta.structuredData);
}
