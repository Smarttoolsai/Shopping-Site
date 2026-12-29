/**
 * Safe Meta Pixel (fbq) & Google Analytics 4 (gtag) integration.
 *
 * - Reads public measurement IDs from Firestore StoreSettings (admin-configured)
 *   or build-time env vars (VITE_GA_MEASUREMENT_ID / VITE_META_PIXEL_ID).
 * - Never sends customer PII (name, phone, email, address) in analytics payloads.
 * - Loads external SDK scripts strictly from official HTTPS domains.
 */

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
    fbq?: ((...args: unknown[]) => void) & {
      callMethod?: (...args: unknown[]) => void;
      queue?: unknown[];
      loaded?: boolean;
      version?: string;
      push?: (...args: unknown[]) => void;
    };
    _fbq?: unknown;
  }
}

export interface AnalyticsConfig {
  gaMeasurementId?: string;
  metaPixelId?: string;
}

const GA_ID_RE = /^G-[A-Z0-9]{4,20}$/;
const META_ID_RE = /^[0-9]{5,24}$/;

let loadedGaId: string | null = null;
let loadedMetaId: string | null = null;

function sanitizeGaId(raw?: string | null): string | null {
  const val = String(raw || '').trim().toUpperCase();
  return GA_ID_RE.test(val) ? val : null;
}

function sanitizeMetaId(raw?: string | null): string | null {
  const val = String(raw || '').trim();
  return META_ID_RE.test(val) ? val : null;
}

export function resolveAnalyticsIds(settings?: AnalyticsConfig | null): {
  gaId: string | null;
  metaId: string | null;
} {
  const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env || {};
  return {
    gaId: sanitizeGaId(settings?.gaMeasurementId || env.VITE_GA_MEASUREMENT_ID),
    metaId: sanitizeMetaId(settings?.metaPixelId || env.VITE_META_PIXEL_ID),
  };
}

export function initAnalytics(settings?: AnalyticsConfig | null): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  const { gaId, metaId } = resolveAnalyticsIds(settings);

  if (gaId && loadedGaId !== gaId) {
    loadedGaId = gaId;
    window.dataLayer = window.dataLayer || [];
    window.gtag = function gtag(...args: unknown[]) {
      window.dataLayer!.push(args);
    };
    window.gtag('js', new Date());
    window.gtag('config', gaId, { anonymize_ip: true, send_page_view: true });

    const existing = document.getElementById('bm-ga4-script');
    if (!existing) {
      const script = document.createElement('script');
      script.id = 'bm-ga4-script';
      script.async = true;
      script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(gaId)}`;
      document.head.appendChild(script);
    }
  }

  if (metaId && loadedMetaId !== metaId) {
    loadedMetaId = metaId;
    if (!window.fbq) {
      const fbqFn: NonNullable<Window['fbq']> = function (...args: unknown[]) {
        if (fbqFn.callMethod) {
          fbqFn.callMethod(...args);
        } else {
          fbqFn.queue?.push(args);
        }
      };
      fbqFn.queue = [];
      fbqFn.loaded = true;
      fbqFn.version = '2.0';
      fbqFn.push = fbqFn;
      window.fbq = fbqFn;
      window._fbq = fbqFn;
    }
    window.fbq('init', metaId);
    window.fbq('track', 'PageView');

    const existing = document.getElementById('bm-meta-pixel-script');
    if (!existing) {
      const script = document.createElement('script');
      script.id = 'bm-meta-pixel-script';
      script.async = true;
      script.src = 'https://connect.facebook.net/en_US/fbevents.js';
      document.head.appendChild(script);
    }
  }
}

export function trackPageView(path: string): void {
  if (typeof window === 'undefined') return;
  try {
    if (loadedGaId && window.gtag) {
      window.gtag('event', 'page_view', { page_path: path });
    }
    if (loadedMetaId && window.fbq) {
      window.fbq('track', 'PageView');
    }
  } catch {
    // ignore analytics errors
  }
}

export function trackViewContent(item: {
  id: string;
  name: string;
  category?: string;
  price: number;
}): void {
  if (typeof window === 'undefined') return;
  const value = Math.max(0, Number(item.price) || 0);
  try {
    if (loadedGaId && window.gtag) {
      window.gtag('event', 'view_item', {
        currency: 'BDT',
        value,
        items: [{ item_id: item.id, item_name: item.name, item_category: item.category, price: value }],
      });
    }
    if (loadedMetaId && window.fbq) {
      window.fbq('track', 'ViewContent', {
        content_ids: [item.id],
        content_name: item.name,
        content_category: item.category,
        content_type: 'product',
        currency: 'BDT',
        value,
      });
    }
  } catch {
    // ignore
  }
}

export function trackAddToCart(item: {
  id: string;
  name: string;
  category?: string;
  price: number;
  quantity: number;
}): void {
  if (typeof window === 'undefined') return;
  const qty = Math.max(1, Number(item.quantity) || 1);
  const value = Math.max(0, Number(item.price) || 0) * qty;
  try {
    if (loadedGaId && window.gtag) {
      window.gtag('event', 'add_to_cart', {
        currency: 'BDT',
        value,
        items: [
          {
            item_id: item.id,
            item_name: item.name,
            item_category: item.category,
            price: item.price,
            quantity: qty,
          },
        ],
      });
    }
    if (loadedMetaId && window.fbq) {
      window.fbq('track', 'AddToCart', {
        content_ids: [item.id],
        content_name: item.name,
        content_type: 'product',
        currency: 'BDT',
        value,
        num_items: qty,
      });
    }
  } catch {
    // ignore
  }
}

export function trackBeginCheckout(params: { value: number; numItems: number; ids: string[] }): void {
  if (typeof window === 'undefined') return;
  const value = Math.max(0, Number(params.value) || 0);
  try {
    if (loadedGaId && window.gtag) {
      window.gtag('event', 'begin_checkout', { currency: 'BDT', value });
    }
    if (loadedMetaId && window.fbq) {
      window.fbq('track', 'InitiateCheckout', {
        content_ids: params.ids.slice(0, 20),
        content_type: 'product',
        currency: 'BDT',
        value,
        num_items: params.numItems,
      });
    }
  } catch {
    // ignore
  }
}

export function trackPurchase(params: {
  orderNumber: string;
  value: number;
  numItems: number;
  ids: string[];
}): void {
  if (typeof window === 'undefined') return;
  const value = Math.max(0, Number(params.value) || 0);
  try {
    if (loadedGaId && window.gtag) {
      window.gtag('event', 'purchase', {
        transaction_id: params.orderNumber,
        currency: 'BDT',
        value,
      });
    }
    if (loadedMetaId && window.fbq) {
      window.fbq('track', 'Purchase', {
        content_ids: params.ids.slice(0, 20),
        content_type: 'product',
        currency: 'BDT',
        value,
        num_items: params.numItems,
      });
    }
  } catch {
    // ignore
  }
}

export function trackSearch(query: string): void {
  if (typeof window === 'undefined') return;
  const q = String(query || '').trim().slice(0, 80);
  if (!q) return;
  try {
    if (loadedGaId && window.gtag) {
      window.gtag('event', 'search', { search_term: q });
    }
    if (loadedMetaId && window.fbq) {
      window.fbq('track', 'Search', { search_string: q });
    }
  } catch {
    // ignore
  }
}
