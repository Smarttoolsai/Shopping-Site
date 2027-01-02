export const PHONE_AUTH_EMAIL_DOMAIN = 'phone.bazarmartbd.com';
export const BD_COUNTRY_CODE = '+880';

const BD_PHONE_EMAIL_REGEX = /^8801[3-9][0-9]{8}@phone\.bazarmartbd\.com$/i;

const BENGALI_DIGITS: Record<string, string> = {
  '০': '0',
  '১': '1',
  '২': '2',
  '৩': '3',
  '৪': '4',
  '৫': '5',
  '৬': '6',
  '৭': '7',
  '৮': '8',
  '৯': '9',
};

function toAsciiDigits(raw: string): string {
  return String(raw || '')
    .replace(/[০-৯]/g, (ch) => BENGALI_DIGITS[ch] ?? ch)
    .replace(/[^\d]/g, '');
}

/**
 * Normalizes a Bangladeshi mobile number into international 13-digit form: `8801[3-9]XXXXXXXX`.
 * Accepts `01712345678`, `1712345678`, `+8801712345678`, `8801712345678`, `+88001712345678`,
 * and Bengali digits (`০১৭১২৩৪৫৬৭৮`).
 */
export function normalizeBangladeshPhoneDigits(raw: string): string | null {
  let digits = toAsciiDigits(raw);
  if (!digits) return null;

  if (digits.startsWith('00880')) {
    digits = digits.slice(2);
  }
  if (digits.startsWith('88001') && digits.length === 14) {
    digits = `880${digits.slice(4)}`;
  } else if (digits.startsWith('01') && digits.length === 11) {
    digits = `880${digits.slice(1)}`;
  } else if (digits.startsWith('1') && digits.length === 10) {
    digits = `880${digits}`;
  }

  return /^8801[3-9][0-9]{8}$/.test(digits) ? digits : null;
}

/**
 * Returns local 11-digit Bangladeshi format (`01712345678`), or '' if invalid.
 */
export function formatBangladeshPhoneLocal(raw: string): string {
  const digits = normalizeBangladeshPhoneDigits(raw);
  return digits ? `0${digits.slice(3)}` : '';
}

/**
 * Returns readable international display format (`+880 1712-345678`), or '' if invalid.
 */
export function formatBangladeshPhoneInternational(raw: string): string {
  const digits = normalizeBangladeshPhoneDigits(raw);
  if (!digits) return '';
  const localRest = digits.slice(3); // 1712345678
  return `+880 ${localRest.slice(0, 4)}-${localRest.slice(4)}`;
}

/**
 * Converts a valid Bangladeshi phone number into its deterministic synthetic auth email
 * (e.g. `8801712345678@phone.bazarmartbd.com`) so no OTP or email verification is needed.
 */
export function phoneToSyntheticEmail(raw: string): string | null {
  const digits = normalizeBangladeshPhoneDigits(raw);
  if (!digits) return null;
  return `${digits}@${PHONE_AUTH_EMAIL_DOMAIN}`;
}

export function isPhoneAuthEmail(email: string | null | undefined): boolean {
  if (typeof email !== 'string') return false;
  return BD_PHONE_EMAIL_REGEX.test(email.trim());
}

export function extractPhoneFromSyntheticEmail(email: string | null | undefined): string | null {
  if (!isPhoneAuthEmail(email)) return null;
  const digits = String(email).trim().split('@')[0];
  return `0${digits.slice(3)}`;
}

/**
 * Returns true for email-verified users (Google or verified Email/Password)
 * AND for valid Bangladeshi phone-number accounts (`@phone.bazarmartbd.com`).
 */
export function isUserAuthVerified(
  user: { emailVerified?: boolean; email?: string | null } | null | undefined
): boolean {
  if (!user) return false;
  return Boolean(user.emailVerified || isPhoneAuthEmail(user.email));
}

/**
 * Formats the primary account identifier shown to customers.
 * Never displays the internal `@phone.bazarmartbd.com` synthetic address.
 */
export function getDisplayContactLabel(
  profile: { email?: string; mobile?: string } | null | undefined,
  user?: { email?: string | null } | null
): string {
  const email = profile?.email || user?.email || '';
  if (isPhoneAuthEmail(email)) {
    return (
      formatBangladeshPhoneInternational(profile?.mobile || email) ||
      extractPhoneFromSyntheticEmail(email) ||
      ''
    );
  }
  return email;
}
