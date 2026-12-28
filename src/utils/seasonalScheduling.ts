import type {
  FestivalEventConfig,
  SeasonalScheduleConfig,
  SeasonKey,
  SeasonWindowConfig,
} from '../types/merchandising';

/**
 * Bangladesh-compatible seasonal & festival scheduling engine.
 * Always resolves dates using explicit `Asia/Dhaka` timezone (UTC+06:00).
 * Handles year-boundary wraparound (e.g., Winter: December -> February).
 * Never guesses or permanently hardcodes lunar festival dates (Ramadan/Eid).
 */

export const BANGLADESH_TIMEZONE = 'Asia/Dhaka' as const;

export interface DhakaDateParts {
  year: number;
  month: number; // 1..12
  day: number; // 1..31
  hour: number; // 0..23
  minute: number; // 0..59
}

export function getDhakaDateParts(input: Date | number | string = new Date()): DhakaDateParts {
  const date = input instanceof Date ? input : new Date(input);
  const safeDate = Number.isFinite(date.getTime()) ? date : new Date();
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone: BANGLADESH_TIMEZONE,
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    hour12: false,
  });
  const parts = formatter.formatToParts(safeDate);
  const pick = (type: string, fallback: number): number => {
    const raw = parts.find((p) => p.type === type)?.value;
    const n = raw ? Number(raw) : NaN;
    return Number.isFinite(n) ? n : fallback;
  };
  const rawHour = pick('hour', 0);
  return {
    year: pick('year', safeDate.getUTCFullYear()),
    month: pick('month', safeDate.getUTCMonth() + 1),
    day: pick('day', safeDate.getUTCDate()),
    hour: rawHour === 24 ? 0 : rawHour,
    minute: pick('minute', safeDate.getUTCMinutes()),
  };
}

export function isValidIsoDateString(raw: string | undefined | null): boolean {
  if (!raw || !raw.trim()) return true;
  const parsed = Date.parse(raw.trim());
  return Number.isFinite(parsed);
}

export function parseScheduleMs(raw: string | undefined | null): number | null {
  if (!raw || !raw.trim()) return null;
  const parsed = Date.parse(raw.trim());
  return Number.isFinite(parsed) ? parsed : null;
}

export interface ScheduleWindowState {
  status: 'active' | 'scheduled' | 'expired' | 'inactive';
  isActive: boolean;
  startMs: number | null;
  endMs: number | null;
}

/**
 * Evaluates whether a startAt / endAt window is currently active.
 * Respects manual override ('force_active' | 'force_inactive' | 'auto').
 */
export function evaluateScheduleWindow(
  params: {
    startAt?: string;
    endAt?: string;
    manualOverride?: 'auto' | 'force_active' | 'force_inactive';
    isActive?: boolean;
  },
  now: Date | number = Date.now()
): ScheduleWindowState {
  const nowMs = now instanceof Date ? now.getTime() : now;
  const startMs = parseScheduleMs(params.startAt);
  const endMs = parseScheduleMs(params.endAt);

  if (params.manualOverride === 'force_inactive') {
    return { status: 'inactive', isActive: false, startMs, endMs };
  }
  if (params.manualOverride === 'force_active') {
    return { status: 'active', isActive: true, startMs, endMs };
  }
  if (params.isActive === false) {
    return { status: 'inactive', isActive: false, startMs, endMs };
  }
  if (startMs !== null && endMs !== null && endMs < startMs) {
    // Invalid inverted window fails closed
    return { status: 'inactive', isActive: false, startMs, endMs };
  }
  if (startMs !== null && nowMs < startMs) {
    return { status: 'scheduled', isActive: false, startMs, endMs };
  }
  if (endMs !== null && nowMs > endMs) {
    return { status: 'expired', isActive: false, startMs, endMs };
  }
  return { status: 'active', isActive: true, startMs, endMs };
}

/**
 * Checks whether a month (1..12) falls inside a configured month list,
 * properly handling year rollover like [12, 1, 2].
 */
export function isMonthInSeason(month: number, months: number[]): boolean {
  if (!Number.isInteger(month) || month < 1 || month > 12) return false;
  return months.includes(month);
}

/**
 * Checks whether a start..end month range (1..12) includes `month`,
 * handling year boundaries (e.g., startMonth=12, endMonth=2).
 */
export function isMonthInWraparoundRange(
  month: number,
  startMonth: number,
  endMonth: number
): boolean {
  if (month < 1 || month > 12 || startMonth < 1 || startMonth > 12 || endMonth < 1 || endMonth > 12) {
    return false;
  }
  if (startMonth <= endMonth) {
    return month >= startMonth && month <= endMonth;
  }
  return month >= startMonth || month <= endMonth;
}

export function getDefaultSeasonalConfig(): SeasonalScheduleConfig {
  const seasons: SeasonWindowConfig[] = [
    {
      season: 'winter',
      label: 'Winter',
      labelBn: 'শীতকাল',
      months: [12, 1, 2],
      enabled: true,
    },
    {
      season: 'summer',
      label: 'Summer',
      labelBn: 'গ্রীষ্মকাল',
      months: [3, 4, 5, 6],
      enabled: true,
    },
    {
      season: 'rainy',
      label: 'Rainy Season',
      labelBn: 'বর্ষাকাল',
      months: [7, 8, 9, 10],
      enabled: true,
    },
  ];

  // Admin-managed festivals: NO hardcoded permanent lunar dates!
  const festivals: FestivalEventConfig[] = [
    {
      id: 'fest-ramadan',
      key: 'ramadan',
      name: 'Ramadan',
      nameBn: 'রমজান',
      startAt: '',
      endAt: '',
      enabled: false,
    },
    {
      id: 'fest-eid-ul-fitr',
      key: 'eid-ul-fitr',
      name: 'Eid-ul-Fitr',
      nameBn: 'ঈদুল ফিতর',
      startAt: '',
      endAt: '',
      enabled: false,
    },
    {
      id: 'fest-eid-ul-adha',
      key: 'eid-ul-adha',
      name: 'Eid-ul-Adha',
      nameBn: 'ঈদুল আজহা',
      startAt: '',
      endAt: '',
      enabled: false,
    },
    {
      id: 'fest-wedding',
      key: 'wedding',
      name: 'Wedding Season',
      nameBn: 'বিয়ের মৌসুম',
      startAt: '',
      endAt: '',
      enabled: false,
    },
  ];

  return {
    timezone: BANGLADESH_TIMEZONE,
    manualSeasonOverride: 'auto',
    seasons,
    festivals,
  };
}

export function resolveActiveFestivals(
  config: SeasonalScheduleConfig,
  now: Date | number = Date.now()
): FestivalEventConfig[] {
  return (config.festivals || []).filter((fest) => {
    if (!fest.enabled) return false;
    // Festival requires explicit admin-managed dates so we never guess lunar dates
    const startMs = parseScheduleMs(fest.startAt);
    const endMs = parseScheduleMs(fest.endAt);
    if (startMs === null || endMs === null) return false;
    return evaluateScheduleWindow(
      { startAt: fest.startAt, endAt: fest.endAt, isActive: fest.enabled },
      now
    ).isActive;
  });
}

export function resolveActiveSeason(
  config: SeasonalScheduleConfig,
  now: Date | number = Date.now()
): SeasonKey {
  if (config.manualSeasonOverride && config.manualSeasonOverride !== 'auto') {
    return config.manualSeasonOverride;
  }

  const activeFestivals = resolveActiveFestivals(config, now);
  if (activeFestivals.some((f) => f.key.includes('eid'))) return 'eid';
  if (activeFestivals.some((f) => f.key.includes('ramadan'))) return 'ramadan';
  if (activeFestivals.some((f) => f.key.includes('wedding'))) return 'wedding';

  const { month } = getDhakaDateParts(now);
  for (const win of config.seasons || []) {
    if (win.enabled && isMonthInSeason(month, win.months)) {
      return win.season;
    }
  }
  return 'evergreen';
}

export function getRemainingCountdown(
  endAt: string | undefined | null,
  now: Date | number = Date.now()
): { active: boolean; days: number; hours: number; minutes: number; seconds: number } | null {
  const endMs = parseScheduleMs(endAt);
  if (endMs === null) return null;
  const nowMs = now instanceof Date ? now.getTime() : now;
  const diff = endMs - nowMs;
  if (diff <= 0) {
    return { active: false, days: 0, hours: 0, minutes: 0, seconds: 0 };
  }
  const totalSeconds = Math.floor(diff / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return { active: true, days, hours, minutes, seconds };
}
