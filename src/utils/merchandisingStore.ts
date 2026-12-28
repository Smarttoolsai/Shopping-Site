import { useEffect, useState } from 'react';
import type { MerchandisingState } from '../types/merchandising';
import {
  isSafeInternalPath,
  isSafePublicBannerUrl,
  MAX_BANNERS,
  MAX_COLLECTION_PRODUCTS,
  MAX_HOMEPAGE_SECTIONS,
} from './merchandising';
import { buildDefaultMerchandisingState } from './merchandisingTemplates';

const MERCHANDISING_STORAGE_KEY = 'bazarmart_merchandising_preview_v1';
const MERCHANDISING_EVENT = 'bazarmart:merchandising-updated';

function sanitizeLoadedState(raw: unknown): MerchandisingState {
  const defaults = buildDefaultMerchandisingState();
  if (!raw || typeof raw !== 'object') return defaults;
  const parsed = raw as Partial<MerchandisingState>;

  const collections = Array.isArray(parsed.collections)
    ? parsed.collections
        .filter((c) => c && typeof c.id === 'string' && typeof c.slug === 'string' && typeof c.name === 'string')
        .map((c) => ({
          ...c,
          coverImageUrl: isSafePublicBannerUrl(c.coverImageUrl) ? c.coverImageUrl : '',
          desktopBannerUrl:
            c.desktopBannerUrl && isSafePublicBannerUrl(c.desktopBannerUrl)
              ? c.desktopBannerUrl
              : undefined,
          mobileBannerUrl:
            c.mobileBannerUrl && isSafePublicBannerUrl(c.mobileBannerUrl)
              ? c.mobileBannerUrl
              : undefined,
          ogImageUrl:
            c.ogImageUrl && isSafePublicBannerUrl(c.ogImageUrl) ? c.ogImageUrl : undefined,
          productIds: Array.isArray(c.productIds) ? c.productIds.slice(0, MAX_COLLECTION_PRODUCTS) : [],
        }))
        .slice(0, 80)
    : defaults.collections;

  const campaigns = Array.isArray(parsed.campaigns)
    ? parsed.campaigns
        .filter((c) => c && typeof c.id === 'string' && typeof c.slug === 'string' && typeof c.name === 'string')
        .map((c) => ({
          ...c,
          // Hard privacy lock: test campaigns can never become public via tampered storage
          visibility: c.type === 'test' || c.isInternalTest ? ('admin_only' as const) : c.visibility,
          desktopBannerUrl:
            c.desktopBannerUrl && isSafePublicBannerUrl(c.desktopBannerUrl)
              ? c.desktopBannerUrl
              : undefined,
          mobileBannerUrl:
            c.mobileBannerUrl && isSafePublicBannerUrl(c.mobileBannerUrl)
              ? c.mobileBannerUrl
              : undefined,
          internalDestination:
            c.internalDestination && isSafeInternalPath(c.internalDestination)
              ? c.internalDestination
              : `/deals/${c.slug}`,
        }))
        .slice(0, 50)
    : defaults.campaigns;

  const banners = Array.isArray(parsed.banners)
    ? parsed.banners
        .filter((b) => b && typeof b.id === 'string' && typeof b.heading === 'string')
        .map((b) => ({
          ...b,
          desktopImageUrl: isSafePublicBannerUrl(b.desktopImageUrl) ? b.desktopImageUrl : '',
          mobileImageUrl:
            b.mobileImageUrl && isSafePublicBannerUrl(b.mobileImageUrl)
              ? b.mobileImageUrl
              : undefined,
          internalDestination: isSafeInternalPath(b.internalDestination)
            ? b.internalDestination
            : '/collections',
          secondaryDestination:
            b.secondaryDestination && isSafeInternalPath(b.secondaryDestination)
              ? b.secondaryDestination
              : undefined,
        }))
        .slice(0, MAX_BANNERS)
    : defaults.banners;

  const homepageSections = Array.isArray(parsed.homepageSections)
    ? parsed.homepageSections
        .filter((s) => s && typeof s.id === 'string' && typeof s.type === 'string')
        .map((s) => ({
          ...s,
          ctaTo: s.ctaTo && isSafeInternalPath(s.ctaTo) ? s.ctaTo : undefined,
          displayLimit: Math.min(24, Math.max(1, Math.round(Number(s.displayLimit) || 4))),
        }))
        .slice(0, MAX_HOMEPAGE_SECTIONS)
    : defaults.homepageSections;

  const budgetThresholds = Array.isArray(parsed.budgetThresholds)
    ? parsed.budgetThresholds
        .filter((b) => b && typeof b.id === 'string' && Number(b.maxPrice) > 0)
        .slice(0, 8)
    : defaults.budgetThresholds;

  const seasonalConfig =
    parsed.seasonalConfig &&
    typeof parsed.seasonalConfig === 'object' &&
    Array.isArray(parsed.seasonalConfig.seasons)
      ? {
          ...defaults.seasonalConfig,
          ...parsed.seasonalConfig,
          timezone: 'Asia/Dhaka' as const,
        }
      : defaults.seasonalConfig;

  return {
    version: 1,
    collections,
    campaigns,
    banners,
    homepageSections,
    seasonalConfig,
    budgetThresholds,
    curatedEditorsPickIds: Array.isArray(parsed.curatedEditorsPickIds)
      ? parsed.curatedEditorsPickIds.filter((id): id is string => typeof id === 'string').slice(0, 48)
      : [],
    curatedTrendingIds: Array.isArray(parsed.curatedTrendingIds)
      ? parsed.curatedTrendingIds.filter((id): id is string => typeof id === 'string').slice(0, 48)
      : [],
    updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : defaults.updatedAt,
  };
}

export function loadMerchandisingState(): MerchandisingState {
  if (typeof window === 'undefined') return buildDefaultMerchandisingState();
  try {
    const raw = window.localStorage.getItem(MERCHANDISING_STORAGE_KEY);
    if (!raw) return buildDefaultMerchandisingState();
    return sanitizeLoadedState(JSON.parse(raw));
  } catch {
    return buildDefaultMerchandisingState();
  }
}

export function saveMerchandisingState(next: MerchandisingState): { ok: boolean; error?: string } {
  if (typeof window === 'undefined') return { ok: false, error: 'Storage unavailable.' };
  try {
    const sanitized = sanitizeLoadedState({
      ...next,
      updatedAt: new Date().toISOString(),
    });
    window.localStorage.setItem(MERCHANDISING_STORAGE_KEY, JSON.stringify(sanitized));
    window.dispatchEvent(new CustomEvent(MERCHANDISING_EVENT));
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Failed to save merchandising preview state.',
    };
  }
}

export function resetMerchandisingState(): MerchandisingState {
  const defaults = buildDefaultMerchandisingState();
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(MERCHANDISING_STORAGE_KEY);
      window.dispatchEvent(new CustomEvent(MERCHANDISING_EVENT));
    } catch {
      // ignore storage errors
    }
  }
  return defaults;
}

export function exportMerchandisingJson(state: MerchandisingState): string {
  return JSON.stringify(state, null, 2);
}

export function importMerchandisingJson(
  jsonText: string
): { ok: true; state: MerchandisingState } | { ok: false; error: string } {
  try {
    const parsed = JSON.parse(jsonText);
    if (!parsed || typeof parsed !== 'object') {
      return { ok: false, error: 'Invalid JSON structure.' };
    }
    const sanitized = sanitizeLoadedState(parsed);
    const saved = saveMerchandisingState(sanitized);
    if (!saved.ok) {
      return { ok: false, error: saved.error || 'Could not save imported config.' };
    }
    return { ok: true, state: sanitized };
  } catch {
    return { ok: false, error: 'JSON parsing failed. Please check the file contents.' };
  }
}

export function useMerchandisingState(): MerchandisingState {
  const [state, setState] = useState<MerchandisingState>(() => loadMerchandisingState());

  useEffect(() => {
    const sync = () => setState(loadMerchandisingState());
    window.addEventListener(MERCHANDISING_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(MERCHANDISING_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  return state;
}
