import type { BlogPost, Category, PublicProduct } from '../types/commerce';
import type { DealCampaign, PublicCollection, PublicDealCampaign, StoreCollection } from '../types/merchandising';
import { getPublicSocialLinks, SITE_CONFIG } from '../config/siteConfig';
import { isPubliclyVisibleProduct } from './productValidation';
import {
  isCampaignPubliclyActive,
  isCollectionPubliclyVisible,
  resolveCampaignProducts,
  resolveCollectionProducts,
} from './merchandising';

/**
 * Shared pure SEO helpers for BazarMart BD.
 * Safe for both browser SPA and Node.js / Netlify Functions.
 *
 * Strict honesty rules:
 * - Never exposes supplier cost, margins, private SKU, credentials, or PII.
 * - Never fabricates ratings, reviews, discounts, sales counts, or shipping fees.
 * - Never invents a production domain; defaults to SITE_CONFIG.domain (https://bazarmartbd.com).
 */
export const DEFAULT_CANONICAL_ORIGIN = SITE_CONFIG.domain;

export const HOMEPAGE_SEO_TITLE = 'BazarMart BD | Online Shopping in Bangladesh';
export const HOMEPAGE_SEO_DESCRIPTION =
  'Shop fashion, makeup, ornaments, mobiles, smart TVs, watches, electronics & home essentials online in Bangladesh with Cash on Delivery across 64 districts.';
export const HOMEPAGE_SEO_KEYWORDS =
  'BazarMart BD, online shopping Bangladesh, cash on delivery Bangladesh, fashion BD, makeup cosmetics BD, jewelry ornaments BD, mobiles electronics BD, smart TV watches BD';

export const DEFAULT_OG_IMAGE_PATH = SITE_CONFIG.logoUrl;

export const RESERVED_ROUTE_SLUGS: ReadonlySet<string> = new Set([
  'admin',
  'api',
  'login',
  'register',
  'account',
  'cart',
  'checkout',
  'search',
  'wishlist',
  'orders',
  'order-confirmation',
  'track-order',
  'contact',
  'about',
  'faq',
  'shipping-policy',
  'return-policy',
  'privacy-policy',
  'terms',
  'cookie-policy',
  'blog',
  'updates',
  'categories',
  'category',
  'collections',
  'collection',
  'deals',
  'deal',
  'product',
  'ebooks',
  'sitemap',
  'robots',
]);

export interface SeoProductMeta {
  priceAmount: number;
  priceCurrency: 'BDT';
  availability: 'in stock' | 'out of stock';
  brand?: string;
  category?: string;
}

export interface SeoArticleMeta {
  publishedTime?: string;
  modifiedTime?: string;
  author?: string;
  section?: string;
}

export interface SeoMetadata {
  title: string;
  description: string;
  canonicalUrl: string;
  robots: string;
  keywords?: string;
  ogType: 'website' | 'product' | 'article';
  ogImage: string;
  ogImageAlt: string;
  ogLocale: string;
  twitterCard: 'summary_large_image' | 'summary';
  twitterImageAlt?: string;
  productMeta?: SeoProductMeta;
  articleMeta?: SeoArticleMeta;
  structuredData?: Record<string, unknown> | Array<Record<string, unknown>>;
}

export interface SeoLengthGuidance {
  length: number;
  status: 'empty' | 'short' | 'optimal' | 'long';
  message: string;
}

export function resolveSiteOrigin(rawOrigin?: string): string {
  const candidate = (rawOrigin || DEFAULT_CANONICAL_ORIGIN).trim().replace(/\/+$/, '');
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return `${parsed.protocol}//${parsed.host}`;
    }
  } catch {
    // Fall through to verified configured domain
  }
  return DEFAULT_CANONICAL_ORIGIN;
}

export function sanitizeMetaText(raw: string | undefined | null, maxLength?: number): string {
  const cleaned = String(raw ?? '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!maxLength || cleaned.length <= maxLength) return cleaned;
  const sliced = cleaned.slice(0, maxLength);
  const lastSpace = sliced.lastIndexOf(' ');
  return (lastSpace > Math.floor(maxLength * 0.6) ? sliced.slice(0, lastSpace) : sliced).trim();
}

export function getTitleGuidance(raw: string | undefined | null): SeoLengthGuidance {
  const length = sanitizeMetaText(raw).length;
  if (length === 0) return { length, status: 'empty', message: 'Auto-generated from product name.' };
  if (length < 30) return { length, status: 'short', message: `${length} chars — slightly short (aim for 30–60).` };
  if (length <= 65) return { length, status: 'optimal', message: `${length} chars — good search snippet length.` };
  return { length, status: 'long', message: `${length} chars — search engines may trim beyond ~60–65.` };
}

export function getDescriptionGuidance(raw: string | undefined | null): SeoLengthGuidance {
  const length = sanitizeMetaText(raw).length;
  if (length === 0) return { length, status: 'empty', message: 'Auto-generated from product description.' };
  if (length < 70) return { length, status: 'short', message: `${length} chars — add more helpful product details (aim for 120–160).` };
  if (length <= 165) return { length, status: 'optimal', message: `${length} chars — ideal snippet length.` };
  return { length, status: 'long', message: `${length} chars — search engines may trim beyond ~160.` };
}

export function normalizeSeoSlug(raw: string | undefined | null, fallback = 'item'): string {
  const ascii = String(raw ?? '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  if (ascii.length >= 2) return ascii.slice(0, 96).replace(/-+$/g, '');
  const cleanFallback = String(fallback || 'item')
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  return cleanFallback || 'item';
}

export function validateSeoSlug(
  candidate: string,
  existingSlugs: Array<{ id: string; slug: string }>,
  excludeId?: string
): { valid: boolean; normalized: string; error?: string } {
  const trimmed = candidate.trim();
  if (!trimmed) {
    return { valid: true, normalized: '' };
  }
  const normalized = normalizeSeoSlug(trimmed, '');
  if (!normalized || normalized.length < 2) {
    return { valid: false, normalized, error: 'Slug must contain at least 2 letters or numbers.' };
  }
  if (RESERVED_ROUTE_SLUGS.has(normalized)) {
    return { valid: false, normalized, error: `"${normalized}" is a reserved route name.` };
  }
  const conflict = existingSlugs.find(
    (entry) => entry.id !== excludeId && entry.slug.trim().toLowerCase() === normalized
  );
  if (conflict) {
    return { valid: false, normalized, error: `Slug "${normalized}" is already used by another item.` };
  }
  return { valid: true, normalized };
}

export function toAbsoluteUrl(urlOrPath: string | undefined | null, origin = DEFAULT_CANONICAL_ORIGIN): string {
  const base = resolveSiteOrigin(origin);
  const raw = String(urlOrPath ?? '').trim();
  if (!raw) return `${base}${DEFAULT_OG_IMAGE_PATH}`;
  if (raw.startsWith('https://') || raw.startsWith('http://')) {
    return raw;
  }
  if (raw.startsWith('//')) {
    return `https:${raw}`;
  }
  const path = raw.startsWith('/') ? raw : `/${raw}`;
  return `${base}${path}`;
}

export function buildCanonicalUrl(pathname: string, origin = DEFAULT_CANONICAL_ORIGIN): string {
  const base = resolveSiteOrigin(origin);
  const withoutQuery = String(pathname || '/').split('?')[0].split('#')[0];
  const cleaned = withoutQuery.replace(/\/+$/, '') || '/';
  const normalizedPath = cleaned === '/' ? '/' : cleaned.startsWith('/') ? cleaned : `/${cleaned}`;
  return `${base}${normalizedPath}`;
}

export function isValidCanonicalOverride(raw: string | undefined | null): boolean {
  if (!raw || !raw.trim()) return true;
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function formatProductTitle(product: Pick<PublicProduct, 'name' | 'seoTitle'>): string {
  const override = sanitizeMetaText(product.seoTitle);
  if (override) {
    return override.includes(SITE_CONFIG.brandName) ? override : `${override} | ${SITE_CONFIG.brandName}`;
  }
  const safeName = sanitizeMetaText(product.name) || 'Product';
  return `${safeName} | ${SITE_CONFIG.brandName}`;
}

export function formatProductDescription(
  product: Pick<PublicProduct, 'name' | 'description' | 'categoryName' | 'sellingPrice' | 'seoDescription'>
): string {
  const override = sanitizeMetaText(product.seoDescription);
  if (override) return override;
  const desc = sanitizeMetaText(product.description, 120);
  const priceText =
    Number.isFinite(product.sellingPrice) && product.sellingPrice > 0
      ? `৳${Math.round(product.sellingPrice).toLocaleString('en-BD')}`
      : '';
  const suffix = priceText
    ? ` Buy at ${priceText} with Cash on Delivery in Bangladesh.`
    : ' Available with Cash on Delivery across Bangladesh.';
  if (desc.length >= 40) {
    return sanitizeMetaText(`${desc}${suffix}`, 160);
  }
  const cat = sanitizeMetaText(product.categoryName);
  return sanitizeMetaText(
    `Order ${sanitizeMetaText(product.name)}${cat ? ` from ${cat}` : ''} online at BazarMart BD.${suffix}`,
    160
  );
}

export function safeJsonLdStringify(data: unknown): string {
  return JSON.stringify(data)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

export function buildOrganizationSchema(origin = DEFAULT_CANONICAL_ORIGIN): Record<string, unknown> {
  const base = resolveSiteOrigin(origin);
  const socialProfiles = getPublicSocialLinks()
    .filter((s) => s.id === 'facebook' || s.id === 'instagram' || s.id === 'youtube' || s.id === 'tiktok')
    .map((s) => s.href);
  return {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    '@id': `${base}/#organization`,
    name: SITE_CONFIG.brandName,
    alternateName: 'BazarMart Bangladesh',
    url: base,
    logo: {
      '@type': 'ImageObject',
      url: toAbsoluteUrl(SITE_CONFIG.logoUrl, base),
    },
    description: HOMEPAGE_SEO_DESCRIPTION,
    telephone: SITE_CONFIG.contact.phoneNumber,
    email: SITE_CONFIG.contact.emailText,
    areaServed: {
      '@type': 'Country',
      name: 'Bangladesh',
    },
    address: {
      '@type': 'PostalAddress',
      streetAddress: 'Bir Uttam Mir Shawkat Sarak, Tejgaon Link Road, Tejgaon',
      addressLocality: 'Dhaka',
      postalCode: '1212',
      addressCountry: 'BD',
    },
    contactPoint: [
      {
        '@type': 'ContactPoint',
        telephone: SITE_CONFIG.contact.phoneNumber,
        email: SITE_CONFIG.contact.emailText,
        contactType: 'customer service',
        areaServed: 'BD',
        availableLanguage: ['Bengali', 'English'],
      },
    ],
    sameAs: socialProfiles.length > 0 ? socialProfiles : [SITE_CONFIG.contact.facebookUrl],
  };
}

export function buildOnlineStoreSchema(origin = DEFAULT_CANONICAL_ORIGIN): Record<string, unknown> {
  const base = resolveSiteOrigin(origin);
  const socialProfiles = getPublicSocialLinks()
    .filter((s) => s.id === 'facebook' || s.id === 'instagram' || s.id === 'youtube' || s.id === 'tiktok')
    .map((s) => s.href);
  const logoAbs = toAbsoluteUrl(SITE_CONFIG.logoUrl, base);
  return {
    '@context': 'https://schema.org',
    '@type': 'OnlineStore',
    '@id': `${base}/#store`,
    name: SITE_CONFIG.brandName,
    url: base,
    image: logoAbs,
    logo: logoAbs,
    description: HOMEPAGE_SEO_DESCRIPTION,
    telephone: SITE_CONFIG.contact.phoneNumber,
    email: SITE_CONFIG.contact.emailText,
    currenciesAccepted: 'BDT',
    paymentAccepted: 'Cash on Delivery, bKash, Nagad, Rocket, Visa, Mastercard',
    priceRange: '৳',
    parentOrganization: {
      '@id': `${base}/#organization`,
    },
    areaServed: {
      '@type': 'Country',
      name: 'Bangladesh',
    },
    address: {
      '@type': 'PostalAddress',
      streetAddress: 'Bir Uttam Mir Shawkat Sarak, Tejgaon Link Road, Tejgaon',
      addressLocality: 'Dhaka',
      postalCode: '1212',
      addressCountry: 'BD',
    },
    contactPoint: [
      {
        '@type': 'ContactPoint',
        telephone: SITE_CONFIG.contact.phoneNumber,
        email: SITE_CONFIG.contact.emailText,
        contactType: 'customer service',
        areaServed: 'BD',
        availableLanguage: ['Bengali', 'English'],
      },
    ],
    sameAs: socialProfiles.length > 0 ? socialProfiles : [SITE_CONFIG.contact.facebookUrl],
  };
}

export function buildWebSiteSchema(origin = DEFAULT_CANONICAL_ORIGIN): Record<string, unknown> {
  const base = resolveSiteOrigin(origin);
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    '@id': `${base}/#website`,
    name: SITE_CONFIG.brandName,
    url: base,
    description: HOMEPAGE_SEO_DESCRIPTION,
    inLanguage: ['bn', 'en'],
    publisher: {
      '@id': `${base}/#organization`,
    },
    potentialAction: {
      '@type': 'SearchAction',
      target: {
        '@type': 'EntryPoint',
        urlTemplate: `${base}/search?q={search_term_string}`,
      },
      'query-input': 'required name=search_term_string',
    },
  };
}

export function buildFaqSchema(
  entries: Array<{ question: string; answer: string }>
): Record<string, unknown> | null {
  const clean = entries
    .map((e) => ({
      question: sanitizeMetaText(e.question),
      answer: sanitizeMetaText(e.answer),
    }))
    .filter((e) => e.question.length > 0 && e.answer.length > 0);
  if (clean.length === 0) return null;
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: clean.map((e) => ({
      '@type': 'Question',
      name: e.question,
      acceptedAnswer: {
        '@type': 'Answer',
        text: e.answer,
      },
    })),
  };
}

export function buildAboutPageSchema(origin = DEFAULT_CANONICAL_ORIGIN): Record<string, unknown> {
  const base = resolveSiteOrigin(origin);
  return {
    '@context': 'https://schema.org',
    '@type': 'AboutPage',
    name: `About ${SITE_CONFIG.brandName}`,
    url: buildCanonicalUrl('/about', base),
    description:
      'Learn about BazarMart BD, a transparent online shopping marketplace serving all 64 districts of Bangladesh with Cash on Delivery.',
    mainEntity: {
      '@type': 'Organization',
      name: SITE_CONFIG.brandName,
      url: base,
    },
  };
}

export function buildContactPageSchema(origin = DEFAULT_CANONICAL_ORIGIN): Record<string, unknown> {
  const base = resolveSiteOrigin(origin);
  return {
    '@context': 'https://schema.org',
    '@type': 'ContactPage',
    name: `Contact ${SITE_CONFIG.brandName}`,
    url: buildCanonicalUrl('/contact', base),
    description:
      'Contact BazarMart BD customer care via phone, WhatsApp, or email for order inquiries and support across Bangladesh.',
    mainEntity: {
      '@type': 'Organization',
      name: SITE_CONFIG.brandName,
      telephone: SITE_CONFIG.contact.phoneNumber,
      email: SITE_CONFIG.contact.emailText,
      address: {
        '@type': 'PostalAddress',
        streetAddress: 'Bir Uttam Mir Shawkat Sarak, Tejgaon Link Road, Tejgaon',
        addressLocality: 'Dhaka',
        postalCode: '1212',
        addressCountry: 'BD',
      },
    },
  };
}

export function buildBlogIndexSchema(
  posts: BlogPost[],
  origin = DEFAULT_CANONICAL_ORIGIN
): Record<string, unknown> {
  const base = resolveSiteOrigin(origin);
  return {
    '@context': 'https://schema.org',
    '@type': 'Blog',
    name: `${SITE_CONFIG.brandName} Blog & Guides`,
    url: buildCanonicalUrl('/blog', base),
    publisher: {
      '@type': 'Organization',
      name: SITE_CONFIG.brandName,
      logo: { '@type': 'ImageObject', url: toAbsoluteUrl(DEFAULT_OG_IMAGE_PATH, base) },
    },
    blogPost: posts.slice(0, 20).map((post) => ({
      '@type': 'BlogPosting',
      headline: sanitizeMetaText(post.title),
      url: buildCanonicalUrl(`/blog/${post.slug || post.id}`, base),
      datePublished: post.createdAt,
      dateModified: post.updatedAt || post.createdAt,
    })),
  };
}

export function buildBreadcrumbSchema(
  items: Array<{ name: string; path: string }>,
  origin = DEFAULT_CANONICAL_ORIGIN
): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, idx) => ({
      '@type': 'ListItem',
      position: idx + 1,
      name: sanitizeMetaText(item.name),
      item: buildCanonicalUrl(item.path, origin),
    })),
  };
}

export function buildProductSchema(
  product: PublicProduct,
  origin = DEFAULT_CANONICAL_ORIGIN
): Record<string, unknown> {
  const canonicalUrl =
    product.canonicalUrlOverride && isValidCanonicalOverride(product.canonicalUrlOverride)
      ? product.canonicalUrlOverride.trim()
      : buildCanonicalUrl(`/product/${product.slug || product.id}`, origin);
  const images = (product.images || [])
    .filter((img) => img && typeof img.url === 'string' && img.url.trim())
    .map((img) => toAbsoluteUrl(img.url, origin));
  const isAvailable =
    product.status !== 'out_of_stock' &&
    product.availability !== 'out_of_stock' &&
    Number(product.stock) > 0;
  const offer: Record<string, unknown> = {
    '@type': 'Offer',
    url: canonicalUrl,
    priceCurrency: 'BDT',
    price: Number.isFinite(product.sellingPrice) ? Math.round(product.sellingPrice) : 0,
    availability: isAvailable ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
    itemCondition: 'https://schema.org/NewCondition',
    areaServed: {
      '@type': 'Country',
      name: 'Bangladesh',
    },
    seller: {
      '@type': 'Organization',
      '@id': `${resolveSiteOrigin(origin)}/#organization`,
      name: SITE_CONFIG.brandName,
      url: resolveSiteOrigin(origin),
    },
  };
  const returnDays = Number(product.returnWindowDays);
  if (Number.isInteger(returnDays) && returnDays > 0 && returnDays <= 90) {
    offer.hasMerchantReturnPolicy = {
      '@type': 'MerchantReturnPolicy',
      applicableCountry: 'BD',
      returnPolicyCategory: 'https://schema.org/MerchantReturnFiniteReturnWindow',
      merchantReturnDays: returnDays,
      url: buildCanonicalUrl('/return-policy', origin),
    };
  }
  const schema: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    '@id': `${canonicalUrl}#product`,
    mainEntityOfPage: canonicalUrl,
    name: sanitizeMetaText(product.name),
    description: sanitizeMetaText(product.description) || formatProductDescription(product),
    image: images.length > 0 ? images : [toAbsoluteUrl(DEFAULT_OG_IMAGE_PATH, origin)],
    url: canonicalUrl,
    category: sanitizeMetaText(product.categoryName) || undefined,
    offers: offer,
  };
  if (product.brand && product.brand.trim() && product.brand.trim().toLowerCase() !== 'unbranded') {
    schema.brand = {
      '@type': 'Brand',
      name: sanitizeMetaText(product.brand),
    };
  }
  const validSpecs = (product.specs || [])
    .filter((s) => s && sanitizeMetaText(s.label) && sanitizeMetaText(s.value))
    .slice(0, 10);
  if (validSpecs.length > 0) {
    schema.additionalProperty = validSpecs.map((s) => ({
      '@type': 'PropertyValue',
      name: sanitizeMetaText(s.label),
      value: sanitizeMetaText(s.value),
    }));
  }
  const ratingAvg = Number(product.ratingAverage || 0);
  const reviewCnt = Number(product.reviewCount || 0);
  if (
    !product.isSampleData &&
    Number.isFinite(ratingAvg) &&
    ratingAvg >= 1 &&
    ratingAvg <= 5 &&
    Number.isInteger(reviewCnt) &&
    reviewCnt > 0
  ) {
    schema.aggregateRating = {
      '@type': 'AggregateRating',
      ratingValue: Number(ratingAvg.toFixed(1)),
      reviewCount: reviewCnt,
      bestRating: 5,
      worstRating: 1,
    };
  }
  return schema;
}

export function buildCategoryItemListSchema(
  categoryName: string,
  products: PublicProduct[],
  origin = DEFAULT_CANONICAL_ORIGIN
): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: sanitizeMetaText(categoryName),
    numberOfItems: Math.min(products.length, 24),
    itemListElement: products.slice(0, 24).map((p, idx) => ({
      '@type': 'ListItem',
      position: idx + 1,
      url: buildCanonicalUrl(`/product/${p.slug || p.id}`, origin),
      name: sanitizeMetaText(p.name),
    })),
  };
}

export function buildHomepageSeo(origin = DEFAULT_CANONICAL_ORIGIN): SeoMetadata {
  const base = resolveSiteOrigin(origin);
  return {
    title: HOMEPAGE_SEO_TITLE,
    description: HOMEPAGE_SEO_DESCRIPTION,
    canonicalUrl: buildCanonicalUrl('/', base),
    robots: 'index, follow',
    keywords: HOMEPAGE_SEO_KEYWORDS,
    ogType: 'website',
    ogImage: toAbsoluteUrl(DEFAULT_OG_IMAGE_PATH, base),
    ogImageAlt: 'BazarMart BD — Online Shopping in Bangladesh',
    ogLocale: 'bn_BD',
    twitterCard: 'summary_large_image',
    twitterImageAlt: 'BazarMart BD — Online Shopping in Bangladesh',
    structuredData: [
      buildOrganizationSchema(base),
      buildWebSiteSchema(base),
      buildOnlineStoreSchema(base),
    ],
  };
}

export function buildProductSeo(product: PublicProduct, origin = DEFAULT_CANONICAL_ORIGIN): SeoMetadata {
  const base = resolveSiteOrigin(origin);
  const canonicalUrl =
    product.canonicalUrlOverride && isValidCanonicalOverride(product.canonicalUrlOverride)
      ? product.canonicalUrlOverride.trim()
      : buildCanonicalUrl(`/product/${product.slug || product.id}`, base);
  const isPublic = isPubliclyVisibleProduct(product);
  const isAvailable =
    product.status !== 'out_of_stock' &&
    product.availability !== 'out_of_stock' &&
    Number(product.stock) > 0;
  const primaryImage = product.images?.[0];
  const ogImage = toAbsoluteUrl(primaryImage?.url || DEFAULT_OG_IMAGE_PATH, base);
  const ogImageAlt =
    sanitizeMetaText(product.primaryImageAlt) ||
    sanitizeMetaText(primaryImage?.alt) ||
    sanitizeMetaText(product.name);
  const breadcrumb = buildBreadcrumbSchema(
    [
      { name: 'Home', path: '/' },
      ...(product.categorySlug
        ? [{ name: product.categoryName || product.categorySlug, path: `/category/${product.categorySlug}` }]
        : []),
      { name: product.name, path: `/product/${product.slug || product.id}` },
    ],
    base
  );
  const safeBrand =
    product.brand && product.brand.trim() && product.brand.trim().toLowerCase() !== 'unbranded'
      ? sanitizeMetaText(product.brand)
      : undefined;
  const safeCategory = sanitizeMetaText(product.categoryName) || undefined;
  const keywordParts = [
    sanitizeMetaText(product.name),
    safeCategory,
    safeBrand,
    `${sanitizeMetaText(product.name)} price in Bangladesh`,
    SITE_CONFIG.brandName,
  ].filter(Boolean) as string[];

  return {
    title: formatProductTitle(product),
    description: formatProductDescription(product),
    canonicalUrl,
    robots: isPublic ? 'index, follow' : 'noindex, nofollow',
    keywords: Array.from(new Set(keywordParts)).join(', '),
    ogType: 'product',
    ogImage,
    ogImageAlt,
    ogLocale: 'bn_BD',
    twitterCard: 'summary_large_image',
    twitterImageAlt: ogImageAlt,
    productMeta:
      Number.isFinite(product.sellingPrice) && product.sellingPrice > 0
        ? {
            priceAmount: Math.round(product.sellingPrice),
            priceCurrency: 'BDT',
            availability: isAvailable ? 'in stock' : 'out of stock',
            ...(safeBrand ? { brand: safeBrand } : {}),
            ...(safeCategory ? { category: safeCategory } : {}),
          }
        : undefined,
    structuredData: isPublic ? [buildProductSchema(product, base), breadcrumb] : undefined,
  };
}

export function buildCategorySeo(
  category: Category | null,
  categorySlug: string,
  products: PublicProduct[],
  options: { origin?: string; hasActiveFilters?: boolean } = {}
): SeoMetadata {
  const base = resolveSiteOrigin(options.origin);
  const name = sanitizeMetaText(category?.name || categorySlug.replace(/-/g, ' ')) || 'Category';
  const titleOverride = sanitizeMetaText(category?.seoTitle);
  const title = titleOverride
    ? titleOverride.includes(SITE_CONFIG.brandName)
      ? titleOverride
      : `${titleOverride} | ${SITE_CONFIG.brandName}`
    : `${name} Online in Bangladesh | ${SITE_CONFIG.brandName}`;
  const description =
    sanitizeMetaText(category?.seoDescription) ||
    sanitizeMetaText(category?.description, 155) ||
    `Buy ${name} online in Bangladesh at ${SITE_CONFIG.brandName}. Enjoy verified pricing and Cash on Delivery across all 64 districts.`;
  const canonicalUrl = buildCanonicalUrl(`/category/${category?.slug || categorySlug}`, base);
  const shouldIndex = Boolean(category && !category.isArchived && products.length > 0 && !options.hasActiveFilters);
  const ogImage = toAbsoluteUrl(products[0]?.images?.[0]?.url || DEFAULT_OG_IMAGE_PATH, base);
  const ogImageAlt = `${name} — ${SITE_CONFIG.brandName}`;

  return {
    title,
    description,
    canonicalUrl,
    robots: shouldIndex ? 'index, follow' : 'noindex, follow',
    keywords: `${name}, ${name} Bangladesh, buy ${name} online BD, cash on delivery, ${SITE_CONFIG.brandName}`,
    ogType: 'website',
    ogImage,
    ogImageAlt,
    ogLocale: 'bn_BD',
    twitterCard: 'summary_large_image',
    twitterImageAlt: ogImageAlt,
    structuredData: shouldIndex
      ? [
          buildBreadcrumbSchema(
            [
              { name: 'Home', path: '/' },
              { name: 'Categories', path: '/categories' },
              { name, path: `/category/${category?.slug || categorySlug}` },
            ],
            base
          ),
          buildCategoryItemListSchema(name, products, base),
        ]
      : undefined,
  };
}

export function buildCollectionsIndexSeo(
  collections: Array<StoreCollection | PublicCollection>,
  options: { origin?: string } = {}
): SeoMetadata {
  const base = resolveSiteOrigin(options.origin);
  const hasAny = collections.length > 0;
  return {
    title: `Collections | ${SITE_CONFIG.brandName}`,
    description:
      'Browse curated seasonal, budget, and everyday product collections at BazarMart BD with Cash on Delivery across Bangladesh.',
    canonicalUrl: buildCanonicalUrl('/collections', base),
    robots: hasAny ? 'index, follow' : 'noindex, follow',
    ogType: 'website',
    ogImage: toAbsoluteUrl(DEFAULT_OG_IMAGE_PATH, base),
    ogImageAlt: `Collections — ${SITE_CONFIG.brandName}`,
    ogLocale: 'bn_BD',
    twitterCard: 'summary_large_image',
    structuredData: hasAny
      ? [
          buildBreadcrumbSchema(
            [
              { name: 'Home', path: '/' },
              { name: 'Collections', path: '/collections' },
            ],
            base
          ),
        ]
      : undefined,
  };
}

export function buildCollectionSeo(
  collection: StoreCollection | PublicCollection | null,
  collectionSlug: string,
  products: PublicProduct[],
  options: { origin?: string; hasActiveFilters?: boolean; now?: Date | number } = {}
): SeoMetadata {
  const base = resolveSiteOrigin(options.origin);
  const name =
    sanitizeMetaText(collection?.name || collectionSlug.replace(/-/g, ' ')) || 'Collection';
  const titleOverride = sanitizeMetaText(collection?.seoTitle);
  const title = titleOverride
    ? titleOverride.includes(SITE_CONFIG.brandName)
      ? titleOverride
      : `${titleOverride} | ${SITE_CONFIG.brandName}`
    : `${name} | ${SITE_CONFIG.brandName}`;
  const description =
    sanitizeMetaText(collection?.seoDescription) ||
    sanitizeMetaText(collection?.shortDescription, 155) ||
    `Explore ${name} at BazarMart BD with Cash on Delivery across Bangladesh.`;
  const canonicalUrl =
    collection?.canonicalUrl && isValidCanonicalOverride(collection.canonicalUrl)
      ? collection.canonicalUrl.trim()
      : buildCanonicalUrl(`/collections/${collection?.slug || collectionSlug}`, base);
  const isVisible = Boolean(
    collection &&
      isCollectionPubliclyVisible(
        {
          ...collection,
          manualScheduleOverride:
            'manualScheduleOverride' in collection ? collection.manualScheduleOverride : undefined,
        },
        options.now
      )
  );
  const shouldIndex = Boolean(isVisible && products.length > 0 && !options.hasActiveFilters);
  const ogImage = toAbsoluteUrl(
    collection?.ogImageUrl ||
      collection?.desktopBannerUrl ||
      collection?.coverImageUrl ||
      products[0]?.images?.[0]?.url ||
      DEFAULT_OG_IMAGE_PATH,
    base
  );

  return {
    title,
    description,
    canonicalUrl,
    robots: shouldIndex ? 'index, follow' : 'noindex, follow',
    ogType: 'website',
    ogImage,
    ogImageAlt: sanitizeMetaText(collection?.bannerAlt || `${name} — ${SITE_CONFIG.brandName}`),
    ogLocale: 'bn_BD',
    twitterCard: 'summary_large_image',
    structuredData: shouldIndex
      ? [
          buildBreadcrumbSchema(
            [
              { name: 'Home', path: '/' },
              { name: 'Collections', path: '/collections' },
              { name, path: `/collections/${collection?.slug || collectionSlug}` },
            ],
            base
          ),
          buildCategoryItemListSchema(name, products, base),
        ]
      : undefined,
  };
}

export function buildDealsIndexSeo(
  campaigns: Array<DealCampaign | PublicDealCampaign>,
  options: { origin?: string } = {}
): SeoMetadata {
  const base = resolveSiteOrigin(options.origin);
  const hasAny = campaigns.length > 0;
  return {
    title: `Deals & Offers | ${SITE_CONFIG.brandName}`,
    description:
      'Shop active deals and seasonal offers at BazarMart BD with transparent original prices and Cash on Delivery across Bangladesh.',
    canonicalUrl: buildCanonicalUrl('/deals', base),
    robots: hasAny ? 'index, follow' : 'noindex, follow',
    ogType: 'website',
    ogImage: toAbsoluteUrl(DEFAULT_OG_IMAGE_PATH, base),
    ogImageAlt: `Deals & Offers — ${SITE_CONFIG.brandName}`,
    ogLocale: 'bn_BD',
    twitterCard: 'summary_large_image',
    structuredData: hasAny
      ? [
          buildBreadcrumbSchema(
            [
              { name: 'Home', path: '/' },
              { name: 'Deals', path: '/deals' },
            ],
            base
          ),
        ]
      : undefined,
  };
}

export function buildDealSeo(
  campaign: DealCampaign | PublicDealCampaign | null,
  campaignSlug: string,
  products: PublicProduct[],
  options: { origin?: string; hasActiveFilters?: boolean; now?: Date | number } = {}
): SeoMetadata {
  const base = resolveSiteOrigin(options.origin);
  const isTest = Boolean(
    campaign &&
      (campaign.type === 'test' ||
        ('isInternalTest' in campaign && campaign.isInternalTest === true) ||
        campaign.visibility !== 'public')
  );
  const name = isTest
    ? 'Deal Not Found'
    : sanitizeMetaText(campaign?.name || campaignSlug.replace(/-/g, ' ')) || 'Deals';
  const titleOverride = !isTest ? sanitizeMetaText(campaign?.seoTitle) : '';
  const title = titleOverride
    ? titleOverride.includes(SITE_CONFIG.brandName)
      ? titleOverride
      : `${titleOverride} | ${SITE_CONFIG.brandName}`
    : `${name} | ${SITE_CONFIG.brandName}`;
  const description = isTest
    ? 'The requested offer is not publicly available.'
    : sanitizeMetaText(campaign?.seoDescription) ||
      sanitizeMetaText(campaign?.description, 155) ||
      `Explore ${name} at BazarMart BD with Cash on Delivery across Bangladesh.`;
  const canonicalUrl = buildCanonicalUrl(`/deals/${campaign?.slug || campaignSlug}`, base);
  const isActive = Boolean(
    campaign &&
      !isTest &&
      isCampaignPubliclyActive(
        {
          ...campaign,
          isInternalTest: 'isInternalTest' in campaign ? campaign.isInternalTest : false,
          manualScheduleOverride:
            'manualScheduleOverride' in campaign ? campaign.manualScheduleOverride : undefined,
        },
        options.now
      )
  );
  const shouldIndex = Boolean(isActive && products.length > 0 && !options.hasActiveFilters);
  const ogImage = toAbsoluteUrl(
    (!isTest && (campaign?.ogImageUrl || campaign?.desktopBannerUrl)) ||
      products[0]?.images?.[0]?.url ||
      DEFAULT_OG_IMAGE_PATH,
    base
  );

  return {
    title,
    description,
    canonicalUrl,
    robots: shouldIndex ? 'index, follow' : isTest ? 'noindex, nofollow' : 'noindex, follow',
    ogType: 'website',
    ogImage,
    ogImageAlt: sanitizeMetaText((!isTest && campaign?.bannerAlt) || `${name} — ${SITE_CONFIG.brandName}`),
    ogLocale: 'bn_BD',
    twitterCard: 'summary_large_image',
    structuredData: shouldIndex
      ? [
          buildBreadcrumbSchema(
            [
              { name: 'Home', path: '/' },
              { name: 'Deals', path: '/deals' },
              { name, path: `/deals/${campaign?.slug || campaignSlug}` },
            ],
            base
          ),
          buildCategoryItemListSchema(name, products, base),
        ]
      : undefined,
  };
}

export const STATIC_INDEXABLE_ROUTES: ReadonlyArray<{ path: string; title: string; description: string }> = [
  { path: '/', title: HOMEPAGE_SEO_TITLE, description: HOMEPAGE_SEO_DESCRIPTION },
  {
    path: '/categories',
    title: 'All Shopping Categories in Bangladesh | BazarMart BD',
    description:
      'Browse all categories at BazarMart BD — fashion, makeup, ornaments, mobiles, smart TVs, electronics, watches, shoes & home essentials with Cash on Delivery.',
  },
  {
    path: '/about',
    title: 'About BazarMart BD | Online Shopping in Bangladesh',
    description:
      'Learn about BazarMart BD, a transparent online shopping marketplace serving all 8 divisions and 64 districts of Bangladesh with Cash on Delivery.',
  },
  {
    path: '/contact',
    title: 'Contact Customer Support | BazarMart BD',
    description:
      'Reach BazarMart BD customer care via phone, WhatsApp, or email for order help, delivery updates, and product inquiries across Bangladesh.',
  },
  {
    path: '/faq',
    title: 'Frequently Asked Questions (FAQ) | BazarMart BD',
    description:
      'Get answers on Full Cash on Delivery, nationwide 64-district delivery charges, parcel inspection, returns, coupon codes & order tracking at BazarMart BD.',
  },
  {
    path: '/shipping-policy',
    title: 'Shipping & Delivery Policy | BazarMart BD',
    description:
      'See BazarMart BD shipping coverage across 64 districts in Bangladesh, estimated delivery timelines, Dhaka & outside-Dhaka charges, and COD terms.',
  },
  {
    path: '/return-policy',
    title: 'Return, Exchange & Refund Policy | BazarMart BD',
    description:
      'Review BazarMart BD return window guidelines, unboxing proof tips, and refund or replacement options for damaged, defective, or wrong items.',
  },
  {
    path: '/privacy-policy',
    title: 'Privacy Policy | BazarMart BD',
    description:
      'Understand how BazarMart BD protects and handles customer account, contact, and order information responsibly.',
  },
  {
    path: '/terms',
    title: 'Terms & Conditions | BazarMart BD',
    description:
      'Read the clear terms and conditions governing online orders, Cash on Delivery, pricing, and storefront use at BazarMart BD.',
  },
  {
    path: '/cookie-policy',
    title: 'Cookie Policy | BazarMart BD',
    description:
      'Learn how BazarMart BD uses essential browser storage to keep your shopping cart, wishlist, and Bengali/English language preference saved.',
  },
  {
    path: '/sitemap',
    title: 'HTML Sitemap & Store Directory | BazarMart BD',
    description:
      'Browse the complete BazarMart BD directory — all pages, shopping categories, active products, guides, and policies.',
  },
];

export interface SitemapEntry {
  loc: string;
  lastmod?: string;
}

export function escapeXml(raw: string): string {
  return String(raw)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function toValidLastMod(raw?: string): string | undefined {
  if (!raw) return undefined;
  const parsed = Date.parse(raw);
  if (!Number.isFinite(parsed)) return undefined;
  return new Date(parsed).toISOString().slice(0, 10);
}

/**
 * Generates deterministic, valid XML sitemap containing ONLY genuinely indexable URLs.
 * Omits invented <changefreq> and <priority> values.
 */
export function buildSitemapEntries(params: {
  origin?: string;
  products?: PublicProduct[];
  categories?: Category[];
  blogPosts?: BlogPost[];
  collections?: StoreCollection[];
  campaigns?: DealCampaign[];
  now?: Date | number;
}): SitemapEntry[] {
  const base = resolveSiteOrigin(params.origin);
  const now = params.now ?? Date.now();
  const seen = new Set<string>();
  const entries: SitemapEntry[] = [];

  const pushUnique = (path: string, lastmod?: string) => {
    const loc = buildCanonicalUrl(path, base);
    if (seen.has(loc)) return;
    seen.add(loc);
    const validMod = toValidLastMod(lastmod);
    entries.push(validMod ? { loc, lastmod: validMod } : { loc });
  };

  // Core public static pages
  for (const route of STATIC_INDEXABLE_ROUTES) {
    pushUnique(route.path);
  }

  // Only active/out_of_stock non-archived products (never draft/inactive/archived/test)
  const eligibleProducts = (params.products || [])
    .filter((p) => p && isPubliclyVisibleProduct(p) && !p.isSampleData)
    .sort((a, b) => (a.slug || a.id).localeCompare(b.slug || b.id));

  const productCountByCat = new Map<string, number>();
  for (const p of eligibleProducts) {
    if (p.categorySlug) {
      productCountByCat.set(p.categorySlug, (productCountByCat.get(p.categorySlug) || 0) + 1);
    }
  }

  // Only non-archived categories that contain >= 1 real eligible product
  const eligibleCategories = (params.categories || [])
    .filter((c) => c && !c.isArchived && c.slug && (productCountByCat.get(c.slug) || 0) > 0)
    .sort((a, b) => a.slug.localeCompare(b.slug));
  for (const cat of eligibleCategories) {
    pushUnique(`/category/${cat.slug}`);
  }

  // Eligible non-empty public collections only (never draft/inactive/archived/admin-only/test)
  const eligibleCollections = (params.collections || [])
    .filter((col) => col && col.slug && isCollectionPubliclyVisible(col, now))
    .filter(
      (col) =>
        resolveCollectionProducts(col, eligibleProducts, { now, excludeSampleData: true }).length >
        0
    )
    .sort((a, b) => a.slug.localeCompare(b.slug));
  if (eligibleCollections.length > 0) {
    pushUnique('/collections');
    for (const col of eligibleCollections) {
      pushUnique(`/collections/${col.slug}`, col.updatedAt || col.createdAt);
    }
  }

  // Eligible active public non-test campaigns with >= 1 eligible product
  const eligibleCampaigns = (params.campaigns || [])
    .filter((cmp) => cmp && cmp.slug && isCampaignPubliclyActive(cmp, now))
    .filter(
      (cmp) =>
        resolveCampaignProducts(cmp, params.collections || [], eligibleProducts, {
          now,
          excludeSampleData: true,
        }).length > 0
    )
    .sort((a, b) => a.slug.localeCompare(b.slug));
  if (eligibleCampaigns.length > 0) {
    pushUnique('/deals');
    for (const cmp of eligibleCampaigns) {
      pushUnique(`/deals/${cmp.slug}`, cmp.updatedAt || cmp.createdAt);
    }
  }

  // Published blog posts only
  const eligiblePosts = (params.blogPosts || [])
    .filter((post) => post && post.published && post.slug)
    .sort((a, b) => a.slug.localeCompare(b.slug));
  if (eligiblePosts.length > 0) {
    pushUnique('/blog');
    for (const post of eligiblePosts) {
      pushUnique(`/blog/${post.slug}`, post.updatedAt || post.createdAt);
    }
  }

  for (const p of eligibleProducts) {
    pushUnique(`/product/${p.slug || p.id}`, p.updatedAt || p.createdAt);
  }

  return entries;
}

export function buildSitemapXml(entries: SitemapEntry[]): string {
  const lines = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
  ];
  for (const entry of entries) {
    lines.push('  <url>');
    lines.push(`    <loc>${escapeXml(entry.loc)}</loc>`);
    if (entry.lastmod) {
      lines.push(`    <lastmod>${escapeXml(entry.lastmod)}</lastmod>`);
    }
    lines.push('  </url>');
  }
  lines.push('</urlset>');
  return `${lines.join('\n')}\n`;
}

export function buildRobotsTxt(origin = DEFAULT_CANONICAL_ORIGIN): string {
  const base = resolveSiteOrigin(origin);
  return [
    'User-agent: *',
    'Allow: /',
    'Disallow: /admin',
    'Disallow: /account',
    'Disallow: /login',
    'Disallow: /register',
    'Disallow: /cart',
    'Disallow: /checkout',
    'Disallow: /order-confirmation',
    'Disallow: /track-order',
    'Disallow: /wishlist',
    'Disallow: /search',
    'Disallow: /api/',
    'Disallow: /.netlify/',
    '',
    `Sitemap: ${base}/sitemap.xml`,
    '',
  ].join('\n');
}

/**
 * Generates Google Merchant Center-compatible RSS 2.0 XML feed from real public products only.
 * Preparation only — NOT submitted or activated by default.
 * Never fabricates GTIN, MPN, ratings, reviews, discounts, or shipping promises.
 * Never exposes supplier costs, margins, private SKUs, or PII.
 */
export function buildMerchantFeedXml(
  products: PublicProduct[],
  options: { origin?: string; storeTitle?: string } = {}
): string {
  const base = resolveSiteOrigin(options.origin);
  const title = sanitizeMetaText(options.storeTitle || SITE_CONFIG.brandName);
  const eligible = (products || [])
    .filter((p) => p && isPubliclyVisibleProduct(p) && !p.isSampleData && Number(p.sellingPrice) > 0)
    .sort((a, b) => (a.slug || a.id).localeCompare(b.slug || b.id));

  const lines = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">',
    '  <channel>',
    `    <title>${escapeXml(title)}</title>`,
    `    <link>${escapeXml(base)}</link>`,
    `    <description>${escapeXml(HOMEPAGE_SEO_DESCRIPTION)}</description>`,
  ];

  for (const product of eligible) {
    const link =
      product.canonicalUrlOverride && isValidCanonicalOverride(product.canonicalUrlOverride)
        ? product.canonicalUrlOverride.trim()
        : buildCanonicalUrl(`/product/${product.slug || product.id}`, base);
    const images = (product.images || [])
      .filter((img) => img && typeof img.url === 'string' && img.url.trim())
      .map((img) => toAbsoluteUrl(img.url, base));
    const primaryImage = images[0] || toAbsoluteUrl(DEFAULT_OG_IMAGE_PATH, base);
    const inStock =
      product.status !== 'out_of_stock' &&
      product.availability !== 'out_of_stock' &&
      Number(product.stock) > 0;
    const price = `${Math.round(product.sellingPrice).toFixed(2)} BDT`;
    const description =
      sanitizeMetaText(product.description, 5000) || formatProductDescription(product);

    lines.push('    <item>');
    lines.push(`      <g:id>${escapeXml(product.id)}</g:id>`);
    lines.push(`      <g:title>${escapeXml(sanitizeMetaText(product.name, 150))}</g:title>`);
    lines.push(`      <g:description>${escapeXml(description)}</g:description>`);
    lines.push(`      <g:link>${escapeXml(link)}</g:link>`);
    lines.push(`      <g:image_link>${escapeXml(primaryImage)}</g:image_link>`);
    for (const extra of images.slice(1, 6)) {
      lines.push(`      <g:additional_image_link>${escapeXml(extra)}</g:additional_image_link>`);
    }
    lines.push(`      <g:availability>${inStock ? 'in_stock' : 'out_of_stock'}</g:availability>`);
    lines.push(`      <g:price>${escapeXml(price)}</g:price>`);
    lines.push('      <g:condition>new</g:condition>');
    if (product.brand && product.brand.trim() && product.brand.trim().toLowerCase() !== 'unbranded') {
      lines.push(`      <g:brand>${escapeXml(sanitizeMetaText(product.brand, 70))}</g:brand>`);
    }
    if (product.categoryName && product.categoryName.trim()) {
      lines.push(`      <g:product_type>${escapeXml(sanitizeMetaText(product.categoryName, 150))}</g:product_type>`);
    }
    lines.push('    </item>');
  }

  lines.push('  </channel>');
  lines.push('</rss>');
  return `${lines.join('\n')}\n`;
}

