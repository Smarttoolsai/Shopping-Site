import { useEffect, useState } from 'react';
import { isValidImageUrl } from './validation';

const APPEARANCE_STORAGE_KEY = 'bazarmart_storefront_appearance_v1';
const APPEARANCE_EVENT = 'bazarmart:appearance-updated';

export interface CustomHeroSlide {
  id: string;
  eyebrow: string;
  headline: string;
  subtitle: string;
  ctaLabel: string;
  ctaTo: string;
  secondaryLabel: string;
  secondaryTo: string;
  imageUrl: string;
}

export interface CustomSocialOverrides {
  facebook?: string;
  instagram?: string;
  youtube?: string;
  tiktok?: string;
}

export interface AppearanceOverrides {
  heroSlides?: CustomHeroSlide[];
  socialLinks?: CustomSocialOverrides;
  officeAddress?: string;
  updatedAt?: string;
}

export function loadAppearanceOverrides(): AppearanceOverrides {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(APPEARANCE_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as AppearanceOverrides;
    if (!parsed || typeof parsed !== 'object') return {};
    const heroSlides = Array.isArray(parsed.heroSlides)
      ? parsed.heroSlides
          .filter((s) => s && typeof s.headline === 'string' && s.headline.trim())
          .map((s) => ({
            ...s,
            imageUrl: isValidImageUrl(s.imageUrl) ? s.imageUrl : '',
          }))
          .slice(0, 5)
      : undefined;
    return {
      heroSlides: heroSlides && heroSlides.length > 0 ? heroSlides : undefined,
      socialLinks: parsed.socialLinks && typeof parsed.socialLinks === 'object' ? parsed.socialLinks : undefined,
      officeAddress: typeof parsed.officeAddress === 'string' ? parsed.officeAddress : undefined,
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : undefined,
    };
  } catch {
    return {};
  }
}

export function saveAppearanceOverrides(next: AppearanceOverrides): void {
  if (typeof window === 'undefined') return;
  try {
    const payload: AppearanceOverrides = {
      ...next,
      updatedAt: new Date().toISOString(),
    };
    window.localStorage.setItem(APPEARANCE_STORAGE_KEY, JSON.stringify(payload));
    window.dispatchEvent(new CustomEvent(APPEARANCE_EVENT));
  } catch {
    // Ignore storage quota errors
  }
}

export function resetAppearanceOverrides(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(APPEARANCE_STORAGE_KEY);
    window.dispatchEvent(new CustomEvent(APPEARANCE_EVENT));
  } catch {
    // Ignore storage errors
  }
}

export function useAppearanceOverrides(): AppearanceOverrides {
  const [overrides, setOverrides] = useState<AppearanceOverrides>(() => loadAppearanceOverrides());

  useEffect(() => {
    const sync = () => setOverrides(loadAppearanceOverrides());
    window.addEventListener(APPEARANCE_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(APPEARANCE_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  return overrides;
}
