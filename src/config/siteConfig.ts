export interface SocialLinkItem {
  id: 'facebook' | 'instagram' | 'youtube' | 'tiktok' | 'whatsapp' | 'email' | 'phone';
  label: string;
  href: string;
  external?: boolean;
  isPlaceholder?: boolean;
}

export const DEFAULT_WHATSAPP_MESSAGE =
  'Assalamualaikum, BazarMart BD! আমার একটি বিষয়ে সাহায্য লাগবে। আপনি কি আমাকে হেল্প করতে পারবেন?';

export const WHATSAPP_NUMBER_DIGITS = '8801822044467';
export const PHONE_NUMBER_E164 = '+8801766784315';

export function buildWhatsAppUrl(customMessage?: string): string {
  const message = (customMessage || DEFAULT_WHATSAPP_MESSAGE).trim();
  return `https://wa.me/${WHATSAPP_NUMBER_DIGITS}?text=${encodeURIComponent(message)}`;
}

export function buildProductWhatsAppUrl(product: {
  name: string;
  sku: string;
  sellingPrice: number;
  slug: string;
}): string {
  const priceText = `৳${Math.round(product.sellingPrice).toLocaleString('en-BD')}`;
  const pageUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/product/${product.slug}`
      : `https://bazarmartbd.com/product/${product.slug}`;
  const message = `Assalamualaikum, BazarMart BD! আমি এই প্রোডাক্ট সম্পর্কে বিস্তারিত জানতে চাই:\n• প্রোডাক্ট: ${product.name}\n• SKU: ${product.sku}\n• মূল্য: ${priceText}\n• লিংক: ${pageUrl}`;
  return buildWhatsAppUrl(message);
}

export const SITE_CONFIG = {
  brandName: 'BazarMart BD',
  tagline: 'Discover More. Live Better.',
  domain: 'https://bazarmartbd.com',
  country: 'Bangladesh',
  currencySymbol: '৳',
  initialCopyrightYear: 2026,
  logoUrl: '/assets/aistudio/BazarMart_BD_Blue_Shopping_Logo_c186b9a0.png',
  logoTransparentUrl: '/assets/aistudio/bazarmart_logo_transparent.png',
  logoTransparentDarkUrl: '/assets/aistudio/bazarmart_logo_transparent_dark.png',
  supplierName: 'ShopeMart Bangladesh',
  supplierWebsite: 'https://shopemart.com.bd/',
  supplierDocsUrl: 'https://shopemart.com.bd/blog/reseller-own-website-connect-guide',
  contact: {
    address: 'Bir Uttam Mir Shawkat Sarak, Tejgaon Link Road, Tejgaon, Bangladesh, 1212',
    hours: 'Always open',
    phoneNumber: PHONE_NUMBER_E164,
    phoneDisplay: '+880 1766-784315',
    phoneHref: `tel:${PHONE_NUMBER_E164}`,
    phoneText: '+880 1766-784315',
    whatsappNumber: WHATSAPP_NUMBER_DIGITS,
    whatsappDisplay: '+880 1822-044467',
    whatsappText: '+880 1822-044467',
    emailText: 'bazarmartbds@gmail.com',
    emailHref: 'mailto:bazarmartbds@gmail.com',
    messengerLabel: 'BazarMart BD',
    facebookUrl: 'https://www.facebook.com/share/1fDpattj92/',
    isPhoneConfigured: true,
    isWhatsAppConfigured: true,
    isEmailVerified: true,
  },
  socialLinks: [
    {
      id: 'facebook',
      label: 'Facebook',
      href: 'https://www.facebook.com/share/1fDpattj92/',
      external: true,
      isPlaceholder: false,
    },
    {
      id: 'instagram',
      label: 'Instagram (Platform link — handle pending)',
      href: 'https://instagram.com/',
      external: true,
      isPlaceholder: true,
    },
    {
      id: 'youtube',
      label: 'YouTube (Platform link — channel pending)',
      href: 'https://youtube.com/',
      external: true,
      isPlaceholder: true,
    },
    {
      id: 'tiktok',
      label: 'TikTok (Platform link — handle pending)',
      href: 'https://tiktok.com/',
      external: true,
      isPlaceholder: true,
    },
    {
      id: 'whatsapp',
      label: 'WhatsApp',
      href: buildWhatsAppUrl(),
      external: true,
      isPlaceholder: false,
    },
  ] as SocialLinkItem[],
  trademarkNotice:
    'BazarMart BD and its original branding elements identify this shopping platform. All third-party brand names, logos, and trademarks belong to their respective owners.',
};

export function getDisplayCopyrightYear(): number {
  const current = new Date().getFullYear();
  return Math.max(SITE_CONFIG.initialCopyrightYear, current);
}

const GENERIC_SOCIAL_HOSTS = new Set([
  'facebook.com',
  'www.facebook.com',
  'm.facebook.com',
  'instagram.com',
  'www.instagram.com',
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'tiktok.com',
  'www.tiktok.com',
]);

/**
 * Validates that a social profile URL uses HTTPS and points to a specific account/page path,
 * never a generic platform homepage (e.g. `https://instagram.com/`).
 */
export function isOfficialSocialProfileUrl(url: string | undefined | null): boolean {
  const raw = String(url ?? '').trim();
  if (!raw || raw.length > 2000) return false;
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    return false;
  }
  if (parsed.protocol !== 'https:') return false;
  const host = parsed.hostname.toLowerCase();
  const path = parsed.pathname.replace(/\/+$/, '');
  if (GENERIC_SOCIAL_HOSTS.has(host) && path === '') {
    return false;
  }
  return true;
}

/**
 * Returns only verified, non-placeholder social links with optional owner overrides.
 * Generic platform homepages are strictly omitted from public UI.
 */
export function getPublicSocialLinks(
  overrides?: Partial<Record<'facebook' | 'instagram' | 'youtube' | 'tiktok', string>>
): SocialLinkItem[] {
  const result: SocialLinkItem[] = [];
  for (const item of SITE_CONFIG.socialLinks) {
    if (item.id === 'facebook' || item.id === 'instagram' || item.id === 'youtube' || item.id === 'tiktok') {
      const overrideUrl = overrides?.[item.id]?.trim();
      if (overrideUrl && isOfficialSocialProfileUrl(overrideUrl)) {
        result.push({ ...item, href: overrideUrl, external: true, isPlaceholder: false });
        continue;
      }
      if (!item.isPlaceholder && isOfficialSocialProfileUrl(item.href)) {
        result.push(item);
      }
      continue;
    }
    if (!item.isPlaceholder && isOfficialSocialProfileUrl(item.href)) {
      result.push(item);
    }
  }
  return result;
}

