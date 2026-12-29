const RECENTLY_VIEWED_KEY = 'bazarmart_recently_viewed_v1';
const MAX_RECENT_ITEMS = 12;

export function getRecentlyViewedIds(): string[] {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return [];
    const raw = window.localStorage.getItem(RECENTLY_VIEWED_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((id): id is string => typeof id === 'string' && id.trim().length > 0).slice(0, MAX_RECENT_ITEMS);
  } catch {
    return [];
  }
}

export function recordRecentlyViewedId(productId: string): string[] {
  const clean = String(productId || '').trim();
  if (!clean) return getRecentlyViewedIds();
  try {
    const existing = getRecentlyViewedIds().filter((id) => id !== clean);
    const next = [clean, ...existing].slice(0, MAX_RECENT_ITEMS);
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(RECENTLY_VIEWED_KEY, JSON.stringify(next));
    }
    return next;
  } catch {
    return [clean];
  }
}
