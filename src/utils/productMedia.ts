/**
 * Safe URL parsing and embed helpers for optional product videos and external links.
 * Only strict https:// URLs are accepted; javascript:, data:, blob:, and http: are rejected.
 */

export type ProductVideoKind = 'youtube' | 'vimeo' | 'direct' | 'external';

export interface ParsedProductVideo {
  kind: ProductVideoKind;
  originalUrl: string;
  embedUrl?: string;
  platformLabel: string;
}

const MAX_URL_LENGTH = 500;
const YOUTUBE_ID_RE = /^[A-Za-z0-9_-]{11}$/;
const VIMEO_ID_RE = /^\d{5,12}$/;
const DIRECT_VIDEO_EXT_RE = /\.(mp4|m4v|webm|ogg|mov)(\?.*)?$/i;

export function isValidSafeHttpsUrl(raw: unknown): boolean {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > MAX_URL_LENGTH) return false;
  if (!trimmed.toLowerCase().startsWith('https://')) return false;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return false;
    if (!parsed.hostname || !parsed.hostname.includes('.')) return false;
    return true;
  } catch {
    return false;
  }
}

export function sanitizeSafeHttpsUrl(raw: unknown): string | undefined {
  if (!isValidSafeHttpsUrl(raw)) return undefined;
  return (raw as string).trim();
}

export function extractYouTubeVideoId(url: string): string | null {
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.toLowerCase().replace(/^www\./, '').replace(/^m\./, '');
    if (host === 'youtu.be') {
      const id = parsed.pathname.replace(/^\/+/, '').split('/')[0] || '';
      return YOUTUBE_ID_RE.test(id) ? id : null;
    }
    if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
      if (parsed.pathname === '/watch') {
        const id = parsed.searchParams.get('v') || '';
        return YOUTUBE_ID_RE.test(id) ? id : null;
      }
      const parts = parsed.pathname.split('/').filter(Boolean);
      if (parts.length >= 2 && (parts[0] === 'shorts' || parts[0] === 'embed' || parts[0] === 'live')) {
        return YOUTUBE_ID_RE.test(parts[1]) ? parts[1] : null;
      }
    }
    return null;
  } catch {
    return null;
  }
}

export function extractVimeoVideoId(url: string): string | null {
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
    if (host === 'vimeo.com') {
      const parts = parsed.pathname.split('/').filter(Boolean);
      const id = parts[parts.length - 1] || '';
      return VIMEO_ID_RE.test(id) ? id : null;
    }
    if (host === 'player.vimeo.com') {
      const parts = parsed.pathname.split('/').filter(Boolean);
      if (parts.length >= 2 && parts[0] === 'video' && VIMEO_ID_RE.test(parts[1])) {
        return parts[1];
      }
    }
    return null;
  } catch {
    return null;
  }
}

export function parseProductVideoUrl(raw: unknown): ParsedProductVideo | null {
  const safeUrl = sanitizeSafeHttpsUrl(raw);
  if (!safeUrl) return null;

  const ytId = extractYouTubeVideoId(safeUrl);
  if (ytId) {
    return {
      kind: 'youtube',
      originalUrl: safeUrl,
      embedUrl: `https://www.youtube-nocookie.com/embed/${ytId}?rel=0&modestbranding=1`,
      platformLabel: 'YouTube',
    };
  }

  const vimeoId = extractVimeoVideoId(safeUrl);
  if (vimeoId) {
    return {
      kind: 'vimeo',
      originalUrl: safeUrl,
      embedUrl: `https://player.vimeo.com/video/${vimeoId}?dnt=1`,
      platformLabel: 'Vimeo',
    };
  }

  try {
    const parsed = new URL(safeUrl);
    if (DIRECT_VIDEO_EXT_RE.test(parsed.pathname)) {
      return {
        kind: 'direct',
        originalUrl: safeUrl,
        platformLabel: 'Video',
      };
    }
    const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
    if (host.includes('facebook.com') || host === 'fb.watch') {
      return { kind: 'external', originalUrl: safeUrl, platformLabel: 'Facebook Video' };
    }
    if (host.includes('tiktok.com')) {
      return { kind: 'external', originalUrl: safeUrl, platformLabel: 'TikTok' };
    }
    if (host.includes('instagram.com')) {
      return { kind: 'external', originalUrl: safeUrl, platformLabel: 'Instagram' };
    }
    if (host.includes('drive.google.com')) {
      return { kind: 'external', originalUrl: safeUrl, platformLabel: 'Google Drive' };
    }
  } catch {
    return null;
  }

  return {
    kind: 'external',
    originalUrl: safeUrl,
    platformLabel: 'External Video',
  };
}
