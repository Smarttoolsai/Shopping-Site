import type { BlogPost, Category, PublicProduct } from '../../src/types/commerce';
import type { DealCampaign, StoreCollection } from '../../src/types/merchandising';
import { SITE_CONFIG } from '../../src/config/siteConfig';
import { BUILT_IN_DIGITAL_PRODUCTS } from '../../src/config/builtInDigitalCatalog';
import { isPubliclyVisibleProduct } from '../../src/utils/productValidation';
import {
  isCampaignPubliclyActive,
  isCollectionPubliclyVisible,
  resolveCampaignProducts,
  resolveCollectionProducts,
  sanitizePublicCollection,
  sanitizePublicDealCampaign,
} from '../../src/utils/merchandising';
import {
  buildAboutPageSchema,
  buildBlogIndexSchema,
  buildBreadcrumbSchema,
  buildCanonicalUrl,
  buildCategorySeo,
  buildCollectionSeo,
  buildCollectionsIndexSeo,
  buildContactPageSchema,
  buildDealSeo,
  buildDealsIndexSeo,
  buildFaqSchema,
  buildHomepageSeo,
  buildProductSeo,
  DEFAULT_OG_IMAGE_PATH,
  HOMEPAGE_SEO_DESCRIPTION,
  HOMEPAGE_SEO_TITLE,
  resolveSiteOrigin,
  safeJsonLdStringify,
  sanitizeMetaText,
  STATIC_INDEXABLE_ROUTES,
  toAbsoluteUrl,
  type SeoMetadata,
} from '../../src/utils/seo';
import { CatalogUnavailableError, type PublicCatalogLoader } from './publicCatalogClient';

/**
 * Shared Initial-HTML SEO Renderer for BazarMart BD.
 *
 * Works identically across:
 *   - Express dev/production server (server.ts)
 *   - Netlify Function (netlify/functions/seo-page.ts)
 *
 * Solves the SPA non-JS crawler & social preview limitation WITHOUT user-agent cloaking:
 * Every visitor (human browser, Googlebot, Facebook, WhatsApp, Messenger, Telegram, curl)
 * receives identical initial HTTP HTML containing:
 *   - Accurate HTTP status code (200 / 301 / 404 / 503)
 *   - Per-route <title>, <meta name="description">, <meta name="robots">, <link rel="canonical">
 *   - Complete Open Graph & Twitter Card tags with absolute URLs
 *   - Valid XSS-escaped JSON-LD structured data (Organization/WebSite/Product/Offer/BreadcrumbList/ItemList/Article)
 *   - Equivalent semantic, readable visible content inside <div id="root">...</div>
 * When JavaScript runs, React cleanly mounts into <div id="root"> preserving all interactivity.
 */

export interface SeoRenderResult {
  status: number;
  headers: Record<string, string>;
  body: string;
}

const PRIVATE_NOINDEX_ROUTES: Readonly<Record<string, { title: string; description: string }>> = {
  '/cart': {
    title: 'Shopping Cart | BazarMart BD',
    description: 'Review your BazarMart BD shopping cart before Cash on Delivery checkout.',
  },
  '/checkout': {
    title: 'Checkout | BazarMart BD',
    description: 'Complete your Cash on Delivery order request at BazarMart BD.',
  },
  '/order-confirmation': {
    title: 'Order Confirmation | BazarMart BD',
    description: 'Your BazarMart BD Cash on Delivery order request summary.',
  },
  '/track-order': {
    title: 'Track Order | BazarMart BD',
    description: 'Track your BazarMart BD orders securely inside your customer account.',
  },
  '/login': {
    title: 'Sign In | BazarMart BD',
    description: 'Sign in to your BazarMart BD customer account.',
  },
  '/register': {
    title: 'Create Account | BazarMart BD',
    description: 'Create a BazarMart BD customer account for faster checkout and order tracking.',
  },
  '/account': {
    title: 'My Account | BazarMart BD',
    description: 'Manage your BazarMart BD account, saved addresses, and orders.',
  },
  '/admin': {
    title: 'Admin Dashboard | BazarMart BD',
    description: 'Allowlisted BazarMart BD store administration portal.',
  },
  '/wishlist': {
    title: 'My Wishlist | BazarMart BD',
    description: 'View saved wishlist items on BazarMart BD.',
  },
  '/search': {
    title: 'Search Products | BazarMart BD',
    description: 'Search products across BazarMart BD with Cash on Delivery in Bangladesh.',
  },
};

export function escapeHtml(raw: unknown): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeAttr(raw: unknown): string {
  return escapeHtml(raw).replace(/`/g, '&#96;');
}

function formatBdtPrice(amount: number): string {
  return `৳${Math.round(amount).toLocaleString('en-BD')}`;
}

function safeDecode(seg: string): string {
  try {
    return decodeURIComponent(seg);
  } catch {
    return seg;
  }
}

function stripExistingHeadSeo(html: string): string {
  return html
    .replace(/<title>[\s\S]*?<\/title>/gi, '')
    .replace(/<meta\s+name="(?:description|keywords|robots|twitter:[^"]+)"[^>]*\/?>/gi, '')
    .replace(/<meta\s+property="(?:og|product|article):[^"]+"[^>]*\/?>/gi, '')
    .replace(/<link\s+rel="canonical"[^>]*\/?>/gi, '')
    .replace(/<script\s+id="bm-(?:site|page)-ldjson"[^>]*>[\s\S]*?<\/script>/gi, '');
}

function buildHeadTags(meta: SeoMetadata, scriptId: 'bm-site-ldjson' | 'bm-page-ldjson'): string {
  const tags = [
    `<title>${escapeHtml(meta.title)}</title>`,
    `<meta name="description" content="${escapeAttr(meta.description)}" />`,
    ...(meta.keywords && meta.keywords.trim()
      ? [`<meta name="keywords" content="${escapeAttr(meta.keywords.trim())}" />`]
      : []),
    `<meta name="robots" content="${escapeAttr(meta.robots)}" />`,
    `<link rel="canonical" href="${escapeAttr(meta.canonicalUrl)}" />`,
    `<meta property="og:type" content="${escapeAttr(meta.ogType)}" />`,
    `<meta property="og:locale" content="${escapeAttr(meta.ogLocale)}" />`,
    `<meta property="og:locale:alternate" content="en_US" />`,
    `<meta property="og:site_name" content="${escapeAttr(SITE_CONFIG.brandName)}" />`,
    `<meta property="og:url" content="${escapeAttr(meta.canonicalUrl)}" />`,
    `<meta property="og:title" content="${escapeAttr(meta.title)}" />`,
    `<meta property="og:description" content="${escapeAttr(meta.description)}" />`,
    `<meta property="og:image" content="${escapeAttr(meta.ogImage)}" />`,
    `<meta property="og:image:alt" content="${escapeAttr(meta.ogImageAlt)}" />`,
    `<meta name="twitter:card" content="${escapeAttr(meta.twitterCard)}" />`,
    `<meta name="twitter:title" content="${escapeAttr(meta.title)}" />`,
    `<meta name="twitter:description" content="${escapeAttr(meta.description)}" />`,
    `<meta name="twitter:image" content="${escapeAttr(meta.ogImage)}" />`,
    `<meta name="twitter:image:alt" content="${escapeAttr(meta.twitterImageAlt || meta.ogImageAlt)}" />`,
  ];
  if (meta.productMeta) {
    tags.push(
      `<meta property="product:price:amount" content="${escapeAttr(meta.productMeta.priceAmount)}" />`,
      `<meta property="product:price:currency" content="${escapeAttr(meta.productMeta.priceCurrency)}" />`,
      `<meta property="product:availability" content="${escapeAttr(meta.productMeta.availability)}" />`
    );
    if (meta.productMeta.brand) {
      tags.push(`<meta property="product:brand" content="${escapeAttr(meta.productMeta.brand)}" />`);
    }
    if (meta.productMeta.category) {
      tags.push(`<meta property="product:category" content="${escapeAttr(meta.productMeta.category)}" />`);
    }
  }
  if (meta.articleMeta) {
    if (meta.articleMeta.publishedTime) {
      tags.push(`<meta property="article:published_time" content="${escapeAttr(meta.articleMeta.publishedTime)}" />`);
    }
    if (meta.articleMeta.modifiedTime) {
      tags.push(`<meta property="article:modified_time" content="${escapeAttr(meta.articleMeta.modifiedTime)}" />`);
    }
    if (meta.articleMeta.author) {
      tags.push(`<meta property="article:author" content="${escapeAttr(meta.articleMeta.author)}" />`);
    }
    if (meta.articleMeta.section) {
      tags.push(`<meta property="article:section" content="${escapeAttr(meta.articleMeta.section)}" />`);
    }
  }
  if (meta.structuredData) {
    tags.push(
      `<script id="${scriptId}" type="application/ld+json">${safeJsonLdStringify(meta.structuredData)}</script>`
    );
  }
  return tags.join('\n    ');
}

function injectIntoDocument(
  templateHtml: string,
  meta: SeoMetadata,
  bodyHtml: string,
  scriptId: 'bm-site-ldjson' | 'bm-page-ldjson' = 'bm-page-ldjson'
): string {
  const cleaned = stripExistingHeadSeo(templateHtml);
  const headTags = buildHeadTags(meta, scriptId);
  const withHead = cleaned.replace('</head>', `    ${headTags}\n  </head>`);
  return withHead.replace(/<div id="root">[\s\S]*?<\/div>/, `<div id="root">${bodyHtml}</div>`);
}

function renderShellHtml(inner: string): string {
  return `<main class="max-w-5xl mx-auto px-4 py-8">${inner}</main>`;
}

function renderHomepageFallback(
  categories: Category[],
  featuredProducts: PublicProduct[]
): string {
  const catLinks = categories
    .filter((c) => c && !c.isArchived && c.slug)
    .slice(0, 48)
    .map(
      (c) =>
        `<li><a href="/category/${escapeAttr(c.slug)}">${escapeHtml(c.name)}</a></li>`
    )
    .join('');

  const prodLinks = featuredProducts
    .slice(0, 24)
    .map((p) => {
      const img = p.images?.[0]?.url
        ? `<img src="${escapeAttr(toAbsoluteUrl(p.images[0].url))}" alt="${escapeAttr(p.primaryImageAlt || p.images[0].alt || p.name)}" width="240" height="240" />`
        : '';
      return `<li><a href="/product/${escapeAttr(p.slug || p.id)}">${img}<span>${escapeHtml(p.name)}</span> — <span>${escapeHtml(formatBdtPrice(p.sellingPrice))}</span></a></li>`;
    })
    .join('');

  return renderShellHtml(
    `<header><h1>${escapeHtml(HOMEPAGE_SEO_TITLE)}</h1>` +
      `<p>${escapeHtml(HOMEPAGE_SEO_DESCRIPTION)}</p></header>` +
      (catLinks ? `<section><h2>Shop by Category</h2><ul>${catLinks}</ul></section>` : '') +
      (prodLinks ? `<section><h2>Available Products</h2><ul>${prodLinks}</ul></section>` : '') +
      `<nav aria-label="Store information"><ul>` +
      `<li><a href="/categories">All Categories</a></li>` +
      `<li><a href="/collections">Collections</a></li>` +
      `<li><a href="/deals">Deals &amp; Offers</a></li>` +
      `<li><a href="/about">About BazarMart BD</a></li>` +
      `<li><a href="/shipping-policy">Shipping Policy</a></li>` +
      `<li><a href="/return-policy">Return Policy</a></li>` +
      `<li><a href="/faq">FAQ</a></li>` +
      `<li><a href="/blog">Blog &amp; Guides</a></li>` +
      `<li><a href="/contact">Contact Us</a></li>` +
      `<li><a href="/sitemap">Sitemap</a></li>` +
      `</ul></nav>`
  );
}

function renderProductFallback(
  product: PublicProduct,
  relatedProducts: PublicProduct[],
  origin: string
): string {
  const inStock =
    product.status !== 'out_of_stock' &&
    product.availability !== 'out_of_stock' &&
    Number(product.stock) > 0;
  const primaryImage = product.images?.[0];
  const imgHtml = primaryImage?.url
    ? `<img src="${escapeAttr(toAbsoluteUrl(primaryImage.url, origin))}" alt="${escapeAttr(
        product.primaryImageAlt || primaryImage.alt || product.name
      )}" width="640" height="640" />`
    : '';
  const featuresHtml = (product.features || []).length
    ? `<ul>${product.features.map((f) => `<li>${escapeHtml(f)}</li>`).join('')}</ul>`
    : '';
  const specsHtml = (product.specs || []).length
    ? `<dl>${product.specs
        .map((s) => `<dt>${escapeHtml(s.label)}</dt><dd>${escapeHtml(s.value)}</dd>`)
        .join('')}</dl>`
    : '';
  const relatedHtml = relatedProducts.length
    ? `<section><h2>Related Products</h2><ul>${relatedProducts
        .slice(0, 4)
        .map(
          (rp) =>
            `<li><a href="/product/${escapeAttr(rp.slug || rp.id)}">${escapeHtml(rp.name)} — ${escapeHtml(
              formatBdtPrice(rp.sellingPrice)
            )}</a></li>`
        )
        .join('')}</ul></section>`
    : '';

  const breadcrumbHtml =
    `<nav aria-label="Breadcrumb"><ol>` +
    `<li><a href="/">Home</a></li>` +
    (product.categorySlug
      ? `<li><a href="/category/${escapeAttr(product.categorySlug)}">${escapeHtml(
          product.categoryName || product.categorySlug
        )}</a></li>`
      : '') +
    `<li>${escapeHtml(product.name)}</li>` +
    `</ol></nav>`;

  return renderShellHtml(
    `${breadcrumbHtml}<article>` +
      `${imgHtml}` +
      `<h1>${escapeHtml(product.name)}</h1>` +
      (product.brand ? `<p>Brand: ${escapeHtml(product.brand)}</p>` : '') +
      `<p><strong>${escapeHtml(formatBdtPrice(product.sellingPrice))}</strong> (BDT)</p>` +
      `<p>Availability: ${inStock ? 'In Stock' : 'Out of Stock'}</p>` +
      `<p>Payment: Cash on Delivery across Bangladesh</p>` +
      `<section><h2>Product Description</h2><p>${escapeHtml(product.description)}</p></section>` +
      featuresHtml +
      specsHtml +
      `</article>${relatedHtml}`
  );
}

function renderCategoryFallback(
  category: Category,
  products: PublicProduct[],
  origin: string
): string {
  const items = products
    .slice(0, 48)
    .map((p) => {
      const inStock =
        p.status !== 'out_of_stock' && p.availability !== 'out_of_stock' && Number(p.stock) > 0;
      const img = p.images?.[0]?.url
        ? `<img src="${escapeAttr(toAbsoluteUrl(p.images[0].url, origin))}" alt="${escapeAttr(
            p.primaryImageAlt || p.images[0].alt || p.name
          )}" width="240" height="240" />`
        : '';
      return `<li><a href="/product/${escapeAttr(p.slug || p.id)}">${img}<h2>${escapeHtml(
        p.name
      )}</h2><p>${escapeHtml(formatBdtPrice(p.sellingPrice))} — ${
        inStock ? 'In Stock' : 'Out of Stock'
      }</p></a></li>`;
    })
    .join('');

  return renderShellHtml(
    `<nav aria-label="Breadcrumb"><ol><li><a href="/">Home</a></li><li><a href="/categories">Categories</a></li><li>${escapeHtml(
      category.name
    )}</li></ol></nav>` +
      `<h1>${escapeHtml(category.name)}</h1>` +
      (category.description ? `<p>${escapeHtml(category.description)}</p>` : '') +
      (items
        ? `<ul>${items}</ul>`
        : `<p>No active products are currently listed in this category.</p>`)
  );
}

function renderBlogFallback(post: BlogPost): string {
  return renderShellHtml(
    `<nav aria-label="Breadcrumb"><ol><li><a href="/">Home</a></li><li><a href="/blog">Blog</a></li><li>${escapeHtml(
      post.title
    )}</li></ol></nav>` +
      `<article><h1>${escapeHtml(post.title)}</h1>` +
      `<p>${escapeHtml(post.excerpt)}</p>` +
      `<div>${escapeHtml(post.content)}</div></article>`
  );
}

function renderProductListItemsHtml(products: PublicProduct[], origin: string): string {
  return products
    .slice(0, 48)
    .map((p) => {
      const inStock =
        p.status !== 'out_of_stock' && p.availability !== 'out_of_stock' && Number(p.stock) > 0;
      const img = p.images?.[0]?.url
        ? `<img src="${escapeAttr(toAbsoluteUrl(p.images[0].url, origin))}" alt="${escapeAttr(
            p.primaryImageAlt || p.images[0].alt || p.name
          )}" width="240" height="240" />`
        : '';
      return `<li><a href="/product/${escapeAttr(p.slug || p.id)}">${img}<h2>${escapeHtml(
        p.name
      )}</h2><p>${escapeHtml(formatBdtPrice(p.sellingPrice))} — ${
        inStock ? 'In Stock' : 'Out of Stock'
      }</p></a></li>`;
    })
    .join('');
}

function renderCollectionFallback(
  collection: ReturnType<typeof sanitizePublicCollection>,
  products: PublicProduct[],
  origin: string
): string {
  const items = renderProductListItemsHtml(products, origin);
  return renderShellHtml(
    `<nav aria-label="Breadcrumb"><ol><li><a href="/">Home</a></li><li><a href="/collections">Collections</a></li><li>${escapeHtml(
      collection.name
    )}</li></ol></nav>` +
      `<h1>${escapeHtml(collection.name)}</h1>` +
      (collection.shortDescription ? `<p>${escapeHtml(collection.shortDescription)}</p>` : '') +
      (items
        ? `<ul>${items}</ul>`
        : `<p>No active products are currently available in this collection.</p>`)
  );
}

function renderDealFallback(
  campaign: ReturnType<typeof sanitizePublicDealCampaign>,
  products: PublicProduct[],
  origin: string
): string {
  const items = renderProductListItemsHtml(products, origin);
  return renderShellHtml(
    `<nav aria-label="Breadcrumb"><ol><li><a href="/">Home</a></li><li><a href="/deals">Deals</a></li><li>${escapeHtml(
      campaign.name
    )}</li></ol></nav>` +
      `<h1>${escapeHtml(campaign.name)}</h1>` +
      (campaign.description ? `<p>${escapeHtml(campaign.description)}</p>` : '') +
      `<p>Payment: Cash on Delivery across Bangladesh. Delivery charge is shown separately at checkout.</p>` +
      (items
        ? `<ul>${items}</ul>`
        : `<p>No active offers are currently available in this campaign.</p>`)
  );
}

function htmlHeaders(cacheControl: string, extra?: Record<string, string>): Record<string, string> {
  return {
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': cacheControl,
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    ...(extra || {}),
  };
}

function notFoundMetadata(origin: string, pathname: string, title: string, description: string): SeoMetadata {
  return {
    title,
    description,
    canonicalUrl: buildCanonicalUrl(pathname, origin),
    robots: 'noindex, nofollow',
    ogType: 'website',
    ogImage: toAbsoluteUrl(DEFAULT_OG_IMAGE_PATH, origin),
    ogImageAlt: SITE_CONFIG.brandName,
    ogLocale: 'bn_BD',
    twitterCard: 'summary_large_image',
  };
}

export async function renderSeoPage(params: {
  templateHtml: string;
  pathname: string;
  search?: string;
  origin?: string;
  catalogLoader: PublicCatalogLoader;
  cacheControlPublic?: string;
  bypassCache?: boolean;
}): Promise<SeoRenderResult> {
  const origin = resolveSiteOrigin(params.origin);
  const rawPath = (params.pathname || '/').split('?')[0].split('#')[0];
  const cleanPath = rawPath.replace(/\/+$/, '') || '/';
  const search = params.search || '';
  const searchParams = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  const publicCache =
    params.cacheControlPublic ?? 'public, max-age=0, s-maxage=60, stale-while-revalidate=30';

  // Legacy route redirects
  if (cleanPath === '/updates') {
    return {
      status: 301,
      headers: { Location: `${origin}/blog`, 'Cache-Control': 'public, max-age=3600' },
      body: '',
    };
  }
  if (cleanPath === '/ebooks' || cleanPath === '/category/ebooks') {
    return {
      status: 301,
      headers: { Location: `${origin}/category/ebooks-digital-books`, 'Cache-Control': 'public, max-age=3600' },
      body: '',
    };
  }

  // Private / non-indexable application routes
  if (cleanPath in PRIVATE_NOINDEX_ROUTES) {
    const info = PRIVATE_NOINDEX_ROUTES[cleanPath];
    const meta = notFoundMetadata(origin, cleanPath, info.title, info.description);
    return {
      status: 200,
      headers: htmlHeaders('no-store'),
      body: injectIntoDocument(params.templateHtml, meta, renderShellHtml(`<h1>${escapeHtml(info.title)}</h1><p>${escapeHtml(info.description)}</p>`)),
    };
  }

  // Static public indexable pages (non-homepage)
  if (cleanPath !== '/') {
    const staticRoute = STATIC_INDEXABLE_ROUTES.find((r) => r.path === cleanPath);
    if (staticRoute) {
      const breadcrumbSchema = buildBreadcrumbSchema(
        [
          { name: 'Home', path: '/' },
          { name: staticRoute.title.replace(/\s*\|\s*BazarMart BD$/, ''), path: staticRoute.path },
        ],
        origin
      );
      const staticSchemas: Array<Record<string, unknown>> = [breadcrumbSchema];
      if (cleanPath === '/about') {
        staticSchemas.push(buildAboutPageSchema(origin));
      } else if (cleanPath === '/contact') {
        staticSchemas.push(buildContactPageSchema(origin));
      } else if (cleanPath === '/faq') {
        const faqSchema = buildFaqSchema([
          {
            question: 'How do I pay for my order?',
            answer:
              'We currently operate on Full Cash on Delivery (Full COD). Pay now is ৳0 — no mandatory advance payment is required at checkout.',
          },
          {
            question: 'Where do you deliver and how long does it take?',
            answer:
              'We deliver nationwide across all 8 divisions and 64 districts in Bangladesh via courier partners. Typical estimates are 1–3 business days inside Dhaka Metro, 2–4 days for suburbs and divisional cities, and 3–6 days for other districts.',
          },
          {
            question: 'Can I check my parcel upon delivery?',
            answer:
              'Where permitted by the courier rider, inspect the parcel condition and item count upon arrival. Recording a brief unboxing video helps speed up any damage or wrong-item review.',
          },
          {
            question: 'What if I receive a damaged, defective, or wrong item?',
            answer:
              'Submit a return or replacement request from your Account order history or contact our WhatsApp support with your order number and clear photos or video.',
          },
          {
            question: 'How do I track my order?',
            answer:
              'Sign in to your BazarMart BD account and visit Track Order or Account to view live status updates, courier tracking codes, and downloadable PDF receipts.',
          },
        ]);
        if (faqSchema) staticSchemas.push(faqSchema);
      }
      const meta: SeoMetadata = {
        title: staticRoute.title,
        description: staticRoute.description,
        canonicalUrl: buildCanonicalUrl(staticRoute.path, origin),
        robots: 'index, follow',
        ogType: 'website',
        ogImage: toAbsoluteUrl(DEFAULT_OG_IMAGE_PATH, origin),
        ogImageAlt: staticRoute.title,
        ogLocale: 'bn_BD',
        twitterCard: 'summary_large_image',
        twitterImageAlt: staticRoute.title,
        structuredData: staticSchemas.length === 1 ? staticSchemas[0] : staticSchemas,
      };
      let extraLinks = '';
      if (cleanPath === '/categories') {
        try {
          const snap = await params.catalogLoader.loadCatalog({ bypassCache: params.bypassCache });
          if (snap.categories.length > 0) {
            extraLinks = `<ul>${snap.categories
              .map((c) => `<li><a href="/category/${escapeAttr(c.slug)}">${escapeHtml(c.name)}</a></li>`)
              .join('')}</ul>`;
          }
        } catch {
          // Static directory still renders cleanly without inventing categories.
        }
      } else if (cleanPath === '/sitemap') {
        const pageLinks = STATIC_INDEXABLE_ROUTES.map(
          (r) => `<li><a href="${escapeAttr(r.path)}">${escapeHtml(r.title.replace(/\s*\|\s*BazarMart BD$/, ''))}</a></li>`
        ).join('');
        extraLinks = `<section><h2>Pages</h2><ul>${pageLinks}</ul></section>`;
        try {
          const snap = await params.catalogLoader.loadCatalog({ bypassCache: params.bypassCache });
          if (snap.categories.length > 0) {
            extraLinks += `<section><h2>Categories</h2><ul>${snap.categories
              .map((c) => `<li><a href="/category/${escapeAttr(c.slug)}">${escapeHtml(c.name)}</a></li>`)
              .join('')}</ul></section>`;
          }
          if (snap.products.length > 0) {
            extraLinks += `<section><h2>Products</h2><ul>${snap.products
              .slice(0, 200)
              .map((p) => `<li><a href="/product/${escapeAttr(p.slug || p.id)}">${escapeHtml(p.name)}</a></li>`)
              .join('')}</ul></section>`;
          }
          if (snap.blogPosts.length > 0) {
            extraLinks += `<section><h2>Blog</h2><ul>${snap.blogPosts
              .map((b) => `<li><a href="/blog/${escapeAttr(b.slug)}">${escapeHtml(b.title)}</a></li>`)
              .join('')}</ul></section>`;
          }
        } catch {
          // Still emits static page links cleanly.
        }
      }
      return {
        status: 200,
        headers: htmlHeaders(publicCache),
        body: injectIntoDocument(
          params.templateHtml,
          meta,
          renderShellHtml(
            `<h1>${escapeHtml(staticRoute.title.replace(/\s*\|\s*BazarMart BD$/, ''))}</h1><p>${escapeHtml(
              staticRoute.description
            )}</p>${extraLinks}`
          )
        ),
      };
    }
  }

  // Homepage
  if (cleanPath === '/') {
    const meta = buildHomepageSeo(origin);
    let categories: Category[] = [];
    let products: PublicProduct[] = [];
    try {
      const snap = await params.catalogLoader.loadCatalog({ bypassCache: params.bypassCache });
      categories = snap.categories;
      products = snap.products;
    } catch {
      // Homepage remains available with verified static metadata even if catalog is briefly unreachable.
    }
    return {
      status: 200,
      headers: htmlHeaders(publicCache),
      body: injectIntoDocument(
        params.templateHtml,
        meta,
        renderHomepageFallback(categories, products),
        'bm-site-ldjson'
      ),
    };
  }

  // Dynamic Product Route (/product/:slugOrId)
  if (cleanPath.startsWith('/product/')) {
    const slugOrId = safeDecode(cleanPath.slice('/product/'.length)).trim();
    if (!slugOrId || slugOrId.includes('/')) {
      const meta = notFoundMetadata(origin, cleanPath, 'Product Not Found | BazarMart BD', 'The requested product could not be found.');
      return {
        status: 404,
        headers: htmlHeaders('no-store'),
        body: injectIntoDocument(params.templateHtml, meta, renderShellHtml('<h1>Product Not Found</h1><p>This product does not exist or is no longer available.</p><p><a href="/categories">Browse categories</a></p>')),
      };
    }

    let snapshot;
    try {
      snapshot = await params.catalogLoader.loadCatalog({ bypassCache: params.bypassCache });
    } catch (err) {
      const message = err instanceof CatalogUnavailableError ? err.message : 'Catalog temporarily unavailable.';
      const meta = notFoundMetadata(
        origin,
        cleanPath,
        'Temporarily Unavailable | BazarMart BD',
        'Product details are temporarily unavailable. Please try again shortly.'
      );
      return {
        status: 503,
        headers: htmlHeaders('no-store', { 'Retry-After': '60', 'X-SEO-Catalog-Status': 'unavailable' }),
        body: injectIntoDocument(
          params.templateHtml,
          meta,
          renderShellHtml(`<h1>Temporarily Unavailable</h1><p>We could not load live product data right now. Please try again shortly.</p><!-- ${escapeHtml(message)} -->`)
        ),
      };
    }

    const bySlug =
      snapshot.products.find((p) => p.slug === slugOrId && isPubliclyVisibleProduct(p) && !p.isSampleData) ||
      BUILT_IN_DIGITAL_PRODUCTS.find((p) => p.slug === slugOrId);
    if (!bySlug) {
      const byId =
        snapshot.products.find((p) => p.id === slugOrId && isPubliclyVisibleProduct(p) && !p.isSampleData) ||
        BUILT_IN_DIGITAL_PRODUCTS.find((p) => p.id === slugOrId);
      if (byId && byId.slug && byId.slug !== slugOrId) {
        return {
          status: 301,
          headers: {
            Location: `${origin}/product/${encodeURIComponent(byId.slug)}`,
            'Cache-Control': 'public, max-age=300',
          },
          body: '',
        };
      }
      const meta = notFoundMetadata(
        origin,
        cleanPath,
        'Product Not Found | BazarMart BD',
        'The requested product is unavailable, draft, or has been removed.'
      );
      return {
        status: 404,
        headers: htmlHeaders('no-store'),
        body: injectIntoDocument(
          params.templateHtml,
          meta,
          renderShellHtml('<h1>Product Not Found</h1><p>This product is unavailable or has been removed.</p><p><a href="/">Return to homepage</a></p>')
        ),
      };
    }

    const meta = buildProductSeo(bySlug, origin);
    const related = snapshot.products.filter(
      (p) => p.id !== bySlug.id && p.categorySlug === bySlug.categorySlug
    );
    return {
      status: 200,
      headers: htmlHeaders(publicCache, {
        'X-SEO-Renderer': 'initial-html',
        'X-SEO-Catalog-Source': snapshot.source,
      }),
      body: injectIntoDocument(params.templateHtml, meta, renderProductFallback(bySlug, related, origin)),
    };
  }

  // Dynamic Category Route (/category/:slug)
  if (cleanPath.startsWith('/category/')) {
    const slug = safeDecode(cleanPath.slice('/category/'.length)).trim();
    if (!slug || slug.includes('/')) {
      const meta = notFoundMetadata(origin, cleanPath, 'Category Not Found | BazarMart BD', 'The requested category could not be found.');
      return {
        status: 404,
        headers: htmlHeaders('no-store'),
        body: injectIntoDocument(params.templateHtml, meta, renderShellHtml('<h1>Category Not Found</h1><p><a href="/categories">Browse all categories</a></p>')),
      };
    }

    let snapshot;
    try {
      snapshot = await params.catalogLoader.loadCatalog({ bypassCache: params.bypassCache });
    } catch {
      const meta = notFoundMetadata(
        origin,
        cleanPath,
        'Temporarily Unavailable | BazarMart BD',
        'Category details are temporarily unavailable. Please try again shortly.'
      );
      return {
        status: 503,
        headers: htmlHeaders('no-store', { 'Retry-After': '60', 'X-SEO-Catalog-Status': 'unavailable' }),
        body: injectIntoDocument(params.templateHtml, meta, renderShellHtml('<h1>Temporarily Unavailable</h1><p>Please try again shortly.</p>')),
      };
    }

    const category = snapshot.categories.find((c) => c.slug === slug && !c.isArchived);
    if (!category) {
      const meta = notFoundMetadata(
        origin,
        cleanPath,
        'Category Not Found | BazarMart BD',
        'The requested category does not exist or is archived.'
      );
      return {
        status: 404,
        headers: htmlHeaders('no-store'),
        body: injectIntoDocument(params.templateHtml, meta, renderShellHtml('<h1>Category Not Found</h1><p><a href="/categories">Browse all categories</a></p>')),
      };
    }

    const catProducts = snapshot.products.filter((p) => p.categorySlug === category.slug);
    const hasActiveFilters = Boolean(
      searchParams.get('q') ||
        searchParams.get('min') ||
        searchParams.get('max') ||
        searchParams.get('tag') ||
        searchParams.get('sort')
    );
    const meta = buildCategorySeo(category, category.slug, catProducts, {
      origin,
      hasActiveFilters,
    });
    return {
      status: 200,
      headers: htmlHeaders(publicCache, {
        'X-SEO-Renderer': 'initial-html',
        'X-SEO-Catalog-Source': snapshot.source,
      }),
      body: injectIntoDocument(params.templateHtml, meta, renderCategoryFallback(category, catProducts, origin)),
    };
  }

  // Collections index & detail routes (/collections, /collections/:slug)
  if (cleanPath === '/collections' || cleanPath.startsWith('/collections/')) {
    const now = Date.now();
    let snapshot;
    try {
      snapshot = await params.catalogLoader.loadCatalog({ bypassCache: params.bypassCache });
    } catch {
      const meta = notFoundMetadata(
        origin,
        cleanPath,
        'Temporarily Unavailable | BazarMart BD',
        'Collections are temporarily unavailable. Please try again shortly.'
      );
      return {
        status: 503,
        headers: htmlHeaders('no-store', { 'Retry-After': '60', 'X-SEO-Catalog-Status': 'unavailable' }),
        body: injectIntoDocument(params.templateHtml, meta, renderShellHtml('<h1>Temporarily Unavailable</h1>')),
      };
    }

    const eligibleProducts = snapshot.products.filter(
      (p) => isPubliclyVisibleProduct(p) && !p.isSampleData
    );
    const rawCollections: StoreCollection[] = snapshot.collections || [];
    const activeCollections = rawCollections
      .filter((col) => isCollectionPubliclyVisible(col, now))
      .map((col) => ({
        raw: col,
        pub: sanitizePublicCollection(col),
        products: resolveCollectionProducts(col, eligibleProducts, {
          now,
          excludeSampleData: true,
        }),
      }))
      .filter((entry) => entry.products.length > 0);

    if (cleanPath === '/collections') {
      const meta = buildCollectionsIndexSeo(
        activeCollections.map((entry) => entry.pub),
        { origin }
      );
      const listHtml = activeCollections.length
        ? `<ul>${activeCollections
            .map(
              (entry) =>
                `<li><a href="/collections/${escapeAttr(entry.pub.slug)}">${escapeHtml(
                  entry.pub.name
                )}</a>${
                  entry.pub.shortDescription
                    ? ` — ${escapeHtml(entry.pub.shortDescription)}`
                    : ''
                }</li>`
            )
            .join('')}</ul>`
        : '<p>No active collections are currently published.</p>';
      return {
        status: 200,
        headers: htmlHeaders(publicCache, {
          'X-SEO-Renderer': 'initial-html',
          'X-SEO-Catalog-Source': snapshot.source,
        }),
        body: injectIntoDocument(
          params.templateHtml,
          meta,
          renderShellHtml(
            `<nav aria-label="Breadcrumb"><ol><li><a href="/">Home</a></li><li>Collections</li></ol></nav>` +
              `<h1>Collections</h1>${listHtml}`
          )
        ),
      };
    }

    const colSlug = safeDecode(cleanPath.slice('/collections/'.length)).trim();
    if (!colSlug || colSlug.includes('/')) {
      const meta = notFoundMetadata(
        origin,
        cleanPath,
        'Collection Not Found | BazarMart BD',
        'The requested collection could not be found.'
      );
      return {
        status: 404,
        headers: htmlHeaders('no-store'),
        body: injectIntoDocument(
          params.templateHtml,
          meta,
          renderShellHtml('<h1>Collection Not Found</h1><p><a href="/collections">Browse collections</a></p>')
        ),
      };
    }

    const match = rawCollections.find(
      (col) => col.slug === colSlug && isCollectionPubliclyVisible(col, now)
    );
    if (!match) {
      const meta = notFoundMetadata(
        origin,
        cleanPath,
        'Collection Not Found | BazarMart BD',
        'The requested collection is draft, archived, private, or unavailable.'
      );
      return {
        status: 404,
        headers: htmlHeaders('no-store'),
        body: injectIntoDocument(
          params.templateHtml,
          meta,
          renderShellHtml('<h1>Collection Not Found</h1><p><a href="/collections">Browse collections</a></p>')
        ),
      };
    }

    const safeCollection = sanitizePublicCollection(match);
    const colProducts = resolveCollectionProducts(match, eligibleProducts, {
      now,
      excludeSampleData: true,
    });
    const hasActiveFilters = Boolean(
      searchParams.get('q') ||
        searchParams.get('min') ||
        searchParams.get('max') ||
        searchParams.get('sort') ||
        searchParams.get('inStock')
    );
    const meta = buildCollectionSeo(safeCollection, safeCollection.slug, colProducts, {
      origin,
      hasActiveFilters,
      now,
    });
    return {
      status: 200,
      headers: htmlHeaders(publicCache, {
        'X-SEO-Renderer': 'initial-html',
        'X-SEO-Catalog-Source': snapshot.source,
      }),
      body: injectIntoDocument(
        params.templateHtml,
        meta,
        renderCollectionFallback(safeCollection, colProducts, origin)
      ),
    };
  }

  // Deals index & campaign detail routes (/deals, /deals/:slug)
  if (cleanPath === '/deals' || cleanPath.startsWith('/deals/')) {
    const now = Date.now();
    let snapshot;
    try {
      snapshot = await params.catalogLoader.loadCatalog({ bypassCache: params.bypassCache });
    } catch {
      const meta = notFoundMetadata(
        origin,
        cleanPath,
        'Temporarily Unavailable | BazarMart BD',
        'Deals are temporarily unavailable. Please try again shortly.'
      );
      return {
        status: 503,
        headers: htmlHeaders('no-store', { 'Retry-After': '60', 'X-SEO-Catalog-Status': 'unavailable' }),
        body: injectIntoDocument(params.templateHtml, meta, renderShellHtml('<h1>Temporarily Unavailable</h1>')),
      };
    }

    const eligibleProducts = snapshot.products.filter(
      (p) => isPubliclyVisibleProduct(p) && !p.isSampleData
    );
    const rawCollections: StoreCollection[] = snapshot.collections || [];
    const rawCampaigns: DealCampaign[] = snapshot.campaigns || [];
    const activeCampaigns = rawCampaigns
      .filter((cmp) => isCampaignPubliclyActive(cmp, now))
      .map((cmp) => ({
        raw: cmp,
        pub: sanitizePublicDealCampaign(cmp),
        products: resolveCampaignProducts(cmp, rawCollections, eligibleProducts, {
          now,
          excludeSampleData: true,
        }),
      }))
      .filter((entry) => entry.products.length > 0);

    if (cleanPath === '/deals') {
      const meta = buildDealsIndexSeo(
        activeCampaigns.map((entry) => entry.pub),
        { origin }
      );
      const listHtml = activeCampaigns.length
        ? `<ul>${activeCampaigns
            .map(
              (entry) =>
                `<li><a href="/deals/${escapeAttr(entry.pub.slug)}">${escapeHtml(
                  entry.pub.name
                )}</a>${entry.pub.description ? ` — ${escapeHtml(entry.pub.description)}` : ''}</li>`
            )
            .join('')}</ul>`
        : '<p>No active deal campaigns are currently running.</p>';
      return {
        status: 200,
        headers: htmlHeaders(publicCache, {
          'X-SEO-Renderer': 'initial-html',
          'X-SEO-Catalog-Source': snapshot.source,
        }),
        body: injectIntoDocument(
          params.templateHtml,
          meta,
          renderShellHtml(
            `<nav aria-label="Breadcrumb"><ol><li><a href="/">Home</a></li><li>Deals</li></ol></nav>` +
              `<h1>Deals &amp; Offers</h1>${listHtml}`
          )
        ),
      };
    }

    const dealSlug = safeDecode(cleanPath.slice('/deals/'.length)).trim();
    if (!dealSlug || dealSlug.includes('/')) {
      const meta = notFoundMetadata(
        origin,
        cleanPath,
        'Deal Not Found | BazarMart BD',
        'The requested offer could not be found.'
      );
      return {
        status: 404,
        headers: htmlHeaders('no-store'),
        body: injectIntoDocument(
          params.templateHtml,
          meta,
          renderShellHtml('<h1>Deal Not Found</h1><p><a href="/deals">Browse active deals</a></p>')
        ),
      };
    }

    // Strict privacy check: test, internal, draft, inactive, admin-only, and expired campaigns return 404 + noindex, nofollow.
    const match = rawCampaigns.find(
      (cmp) => cmp.slug === dealSlug && isCampaignPubliclyActive(cmp, now)
    );
    if (!match) {
      const meta = notFoundMetadata(
        origin,
        cleanPath,
        'Deal Not Found | BazarMart BD',
        'The requested offer is unavailable, expired, or not publicly accessible.'
      );
      return {
        status: 404,
        headers: htmlHeaders('no-store'),
        body: injectIntoDocument(
          params.templateHtml,
          meta,
          renderShellHtml('<h1>Deal Not Found</h1><p><a href="/deals">Browse active deals</a></p>')
        ),
      };
    }

    const safeCampaign = sanitizePublicDealCampaign(match);
    const dealProducts = resolveCampaignProducts(match, rawCollections, eligibleProducts, {
      now,
      excludeSampleData: true,
    });
    const hasActiveFilters = Boolean(
      searchParams.get('q') ||
        searchParams.get('min') ||
        searchParams.get('max') ||
        searchParams.get('sort') ||
        searchParams.get('inStock')
    );
    const meta = buildDealSeo(safeCampaign, safeCampaign.slug, dealProducts, {
      origin,
      hasActiveFilters,
      now,
    });
    return {
      status: 200,
      headers: htmlHeaders(publicCache, {
        'X-SEO-Renderer': 'initial-html',
        'X-SEO-Catalog-Source': snapshot.source,
      }),
      body: injectIntoDocument(
        params.templateHtml,
        meta,
        renderDealFallback(safeCampaign, dealProducts, origin)
      ),
    };
  }

  // Blog index & article detail routes
  if (cleanPath === '/blog' || cleanPath.startsWith('/blog/')) {
    let snapshot;
    try {
      snapshot = await params.catalogLoader.loadCatalog({ bypassCache: params.bypassCache });
    } catch {
      const meta = notFoundMetadata(origin, cleanPath, 'Temporarily Unavailable | BazarMart BD', 'Blog articles are temporarily unavailable.');
      return {
        status: 503,
        headers: htmlHeaders('no-store', { 'Retry-After': '60' }),
        body: injectIntoDocument(params.templateHtml, meta, renderShellHtml('<h1>Temporarily Unavailable</h1>')),
      };
    }

    if (cleanPath === '/blog') {
      const posts = snapshot.blogPosts;
      const meta: SeoMetadata = {
        title: 'Blog & Shopping Guides | BazarMart BD',
        description:
          'Latest updates, shopping guides, seasonal collections, and Cash on Delivery tips from BazarMart BD.',
        canonicalUrl: buildCanonicalUrl('/blog', origin),
        robots: posts.length > 0 ? 'index, follow' : 'noindex, follow',
        ogType: 'website',
        ogImage: toAbsoluteUrl(DEFAULT_OG_IMAGE_PATH, origin),
        ogImageAlt: 'BazarMart BD Blog',
        ogLocale: 'bn_BD',
        twitterCard: 'summary_large_image',
        twitterImageAlt: 'BazarMart BD Blog',
        structuredData:
          posts.length > 0
            ? [
                buildBlogIndexSchema(posts, origin),
                buildBreadcrumbSchema(
                  [
                    { name: 'Home', path: '/' },
                    { name: 'Blog', path: '/blog' },
                  ],
                  origin
                ),
              ]
            : undefined,
      };
      const listHtml = posts.length
        ? `<ul>${posts
            .map(
              (post) =>
                `<li><a href="/blog/${escapeAttr(post.slug)}">${escapeHtml(post.title)}</a> — ${escapeHtml(
                  post.excerpt
                )}</li>`
            )
            .join('')}</ul>`
        : '<p>No published articles yet.</p>';
      return {
        status: 200,
        headers: htmlHeaders(publicCache),
        body: injectIntoDocument(params.templateHtml, meta, renderShellHtml(`<h1>Blog &amp; Updates</h1>${listHtml}`)),
      };
    }

    const postSlug = safeDecode(cleanPath.slice('/blog/'.length)).trim();
    const post = snapshot.blogPosts.find((p) => p.slug === postSlug && p.published);
    if (!post) {
      const meta = notFoundMetadata(origin, cleanPath, 'Article Not Found | BazarMart BD', 'The requested article could not be found.');
      return {
        status: 404,
        headers: htmlHeaders('no-store'),
        body: injectIntoDocument(params.templateHtml, meta, renderShellHtml('<h1>Article Not Found</h1><p><a href="/blog">Back to blog</a></p>')),
      };
    }
    const meta: SeoMetadata = {
      title: `${sanitizeMetaText(post.title)} | BazarMart BD`,
      description: sanitizeMetaText(post.excerpt || post.title, 160),
      canonicalUrl: buildCanonicalUrl(`/blog/${post.slug}`, origin),
      robots: 'index, follow',
      ogType: 'article',
      ogImage: toAbsoluteUrl(post.coverImageUrl || DEFAULT_OG_IMAGE_PATH, origin),
      ogImageAlt: sanitizeMetaText(post.title),
      ogLocale: 'bn_BD',
      twitterCard: 'summary_large_image',
      twitterImageAlt: sanitizeMetaText(post.title),
      articleMeta: {
        publishedTime: post.createdAt,
        modifiedTime: post.updatedAt || post.createdAt,
        author: sanitizeMetaText(post.author || SITE_CONFIG.brandName),
        section: sanitizeMetaText(post.category),
      },
      structuredData: [
        {
          '@context': 'https://schema.org',
          '@type': 'Article',
          headline: sanitizeMetaText(post.title),
          description: sanitizeMetaText(post.excerpt),
          author: { '@type': 'Organization', name: sanitizeMetaText(post.author || SITE_CONFIG.brandName) },
          publisher: {
            '@type': 'Organization',
            name: SITE_CONFIG.brandName,
            logo: { '@type': 'ImageObject', url: toAbsoluteUrl(DEFAULT_OG_IMAGE_PATH, origin) },
          },
          datePublished: post.createdAt,
          dateModified: post.updatedAt || post.createdAt,
          mainEntityOfPage: buildCanonicalUrl(`/blog/${post.slug}`, origin),
          ...(post.coverImageUrl ? { image: [toAbsoluteUrl(post.coverImageUrl, origin)] } : {}),
        },
        buildBreadcrumbSchema(
          [
            { name: 'Home', path: '/' },
            { name: 'Blog', path: '/blog' },
            { name: post.title, path: `/blog/${post.slug}` },
          ],
          origin
        ),
      ],
    };
    return {
      status: 200,
      headers: htmlHeaders(publicCache),
      body: injectIntoDocument(params.templateHtml, meta, renderBlogFallback(post)),
    };
  }

  // Dynamic Amazon KDP-Style eBook Reader Route (/reader/:slug)
  if (cleanPath.startsWith('/reader/')) {
    const readerSlug = safeDecode(cleanPath.slice('/reader/'.length)).trim();
    if (!readerSlug || readerSlug.includes('/')) {
      const meta = notFoundMetadata(
        origin,
        cleanPath,
        'eBook Reader Not Found | BazarMart BD',
        'The requested eBook could not be found.'
      );
      return {
        status: 404,
        headers: htmlHeaders('no-store'),
        body: injectIntoDocument(
          params.templateHtml,
          meta,
          renderShellHtml('<h1>eBook Not Found</h1><p><a href="/category/ebooks-digital-books">Browse eBooks</a></p>')
        ),
      };
    }

    let liveProducts: PublicProduct[] = [];
    try {
      const snap = await params.catalogLoader.loadCatalog({ bypassCache: params.bypassCache });
      liveProducts = snap.products;
    } catch {
      // Built-in eBooks remain accessible even if live catalog briefly hiccups
    }

    const book =
      liveProducts.find(
        (p) => (p.slug === readerSlug || p.id === readerSlug) && isPubliclyVisibleProduct(p)
      ) || BUILT_IN_DIGITAL_PRODUCTS.find((p) => p.slug === readerSlug || p.id === readerSlug);

    if (!book) {
      const meta = notFoundMetadata(
        origin,
        cleanPath,
        'eBook Not Found | BazarMart BD',
        'The requested eBook is unavailable or has been removed.'
      );
      return {
        status: 404,
        headers: htmlHeaders('no-store'),
        body: injectIntoDocument(
          params.templateHtml,
          meta,
          renderShellHtml('<h1>eBook Not Found</h1><p><a href="/category/ebooks-digital-books">Browse eBooks</a></p>')
        ),
      };
    }

    const titleText = sanitizeMetaText(`${book.nameBn || book.name} — KDP Reader | BazarMart BD`);
    const descText = sanitizeMetaText(
      book.descriptionBn ||
        book.description ||
        'Interactive Amazon KDP-style eBook reader with free preview, pay-per-page, and full purchase options.'
    );
    const meta: SeoMetadata = {
      title: titleText,
      description: descText,
      canonicalUrl: buildCanonicalUrl(`/reader/${book.slug}`, origin),
      robots: 'index, follow',
      ogType: 'article',
      ogImage: toAbsoluteUrl(book.images?.[0]?.url || DEFAULT_OG_IMAGE_PATH, origin),
      ogImageAlt: book.name,
      ogLocale: 'bn_BD',
      twitterCard: 'summary_large_image',
      twitterImageAlt: book.name,
    };
    return {
      status: 200,
      headers: htmlHeaders(publicCache, { 'X-SEO-Renderer': 'initial-html' }),
      body: injectIntoDocument(
        params.templateHtml,
        meta,
        renderShellHtml(
          `<h1>${escapeHtml(book.nameBn || book.name)}</h1><p>${escapeHtml(descText)}</p><p><a href="/product/${escapeAttr(book.slug)}">View eBook details</a></p>`
        )
      ),
    };
  }

  // Genuine HTTP 404 for unknown routes (never returns indexable homepage 200)
  const meta = notFoundMetadata(
    origin,
    cleanPath,
    'Page Not Found (404) | BazarMart BD',
    'The page you requested could not be found on BazarMart BD.'
  );
  return {
    status: 404,
    headers: htmlHeaders('no-store'),
    body: injectIntoDocument(
      params.templateHtml,
      meta,
      renderShellHtml(
        '<h1>Page Not Found (404)</h1><p>The page you requested could not be found.</p><p><a href="/">Go to Homepage</a> · <a href="/categories">All Categories</a></p>'
      )
    ),
  };
}
