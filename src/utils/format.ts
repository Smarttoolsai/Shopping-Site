export type AppLocale = 'bn' | 'en';

function resolveIntlLocale(locale: AppLocale): string {
  return locale === 'bn' ? 'bn-BD' : 'en-BD';
}

export function formatNumber(value: number, locale: AppLocale = 'bn'): string {
  const safe = Number.isFinite(value) ? value : 0;
  try {
    return new Intl.NumberFormat(resolveIntlLocale(locale), {
      maximumFractionDigits: 2,
    }).format(safe);
  } catch {
    return String(safe);
  }
}

export function formatCurrency(amount: number, locale: AppLocale = 'bn'): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  try {
    const formatted = new Intl.NumberFormat(resolveIntlLocale(locale), {
      maximumFractionDigits: 0,
    }).format(safe);
    return `৳${formatted}`;
  } catch {
    return `৳${safe}`;
  }
}

export function formatPercentage(value: number, locale: AppLocale = 'bn'): string {
  const safe = Number.isFinite(value) ? Math.round(value) : 0;
  const num = formatNumber(safe, locale);
  return locale === 'bn' ? `${num}% ছাড়` : `${num}% OFF`;
}

export function formatDate(value: string | number | Date, locale: AppLocale = 'bn'): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  try {
    return new Intl.DateTimeFormat(resolveIntlLocale(locale), {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }).format(date);
  } catch {
    return date.toISOString().slice(0, 10);
  }
}
