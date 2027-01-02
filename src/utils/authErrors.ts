export type AuthFlowContext = 'google' | 'email' | 'phone' | 'reset' | 'verify';

export interface FormattedAuthError {
  code: string;
  message: string;
  isCancelled: boolean;
  offerRedirectFallback: boolean;
}

const POPUP_CANCEL_CODES = new Set([
  'auth/popup-closed-by-user',
  'auth/cancelled-popup-request',
]);

const REDIRECT_FALLBACK_CODES = new Set([
  'auth/popup-blocked',
  'auth/operation-not-supported-in-this-environment',
  'auth/web-storage-unsupported',
]);

export function extractFirebaseAuthCode(err: unknown): string {
  if (err && typeof err === 'object' && 'code' in err) {
    const raw = (err as { code?: unknown }).code;
    if (typeof raw === 'string' && raw.trim()) {
      return raw.trim();
    }
  }
  if (err instanceof Error && err.message) {
    const match = err.message.match(/\b(auth\/[a-z0-9-]+)\b/i);
    if (match) return match[1].toLowerCase();
  }
  return '';
}

export function shouldOfferRedirectFallback(code: string): boolean {
  return REDIRECT_FALLBACK_CODES.has(code);
}

export function isAuthPopupCancelled(code: string): boolean {
  return POPUP_CANCEL_CODES.has(code);
}

/**
 * Formats authentication errors into clear, customer-friendly Bengali or English
 * guidance without exposing internal error codes, Firebase details, or console steps.
 * The raw code is preserved on `.code` solely for internal logic/logging.
 */
export function formatFirebaseAuthError(
  err: unknown,
  lang: 'bn' | 'en',
  context: AuthFlowContext = 'google',
  _hostname?: string
): FormattedAuthError {
  const code = extractFirebaseAuthCode(err);

  if (isAuthPopupCancelled(code)) {
    return {
      code,
      message: '',
      isCancelled: true,
      offerRedirectFallback: false,
    };
  }

  const offerRedirectFallback = shouldOfferRedirectFallback(code);

  switch (code) {
    case 'auth/popup-blocked':
      return {
        code,
        message:
          lang === 'bn'
            ? 'আপনার ব্রাউজার লগইন উইন্ডোটি আটকে দিয়েছে। অনুগ্রহ করে পপআপ অনুমতি দিন অথবা নিচের বিকল্প লগইন বাটনটি ব্যবহার করুন।'
            : 'Your browser blocked the sign-in window. Please allow popups or use the alternative sign-in option below.',
        isCancelled: false,
        offerRedirectFallback: true,
      };
    case 'auth/unauthorized-domain':
    case 'auth/operation-not-allowed':
    case 'auth/invalid-api-key':
    case 'auth/api-key-not-valid.-please-pass-a-valid-api-key.':
    case 'auth/configuration-not-found':
    case 'auth/app-not-authorized':
      return {
        code,
        message:
          context === 'google'
            ? lang === 'bn'
              ? 'এই মুহূর্তে Google দিয়ে লগইন করা যাচ্ছে না। অনুগ্রহ করে কিছুক্ষণ পর আবার চেষ্টা করুন অথবা ইমেইল দিয়ে লগইন করুন।'
              : 'Google Sign-In is temporarily unavailable. Please try again shortly or sign in with your email.'
            : lang === 'bn'
            ? 'এই মুহূর্তে লগইন সেবাটি সাময়িকভাবে অনুপলব্ধ। অনুগ্রহ করে কিছুক্ষণ পর আবার চেষ্টা করুন।'
            : 'Sign-in is temporarily unavailable. Please try again in a moment.',
        isCancelled: false,
        offerRedirectFallback: false,
      };
    case 'auth/account-exists-with-different-credential':
      return {
        code,
        message:
          lang === 'bn'
            ? 'এই ইমেইল দিয়ে অন্য একটি লগইন পদ্ধতিতে আগেই অ্যাকাউন্ট খোলা হয়েছে। অনুগ্রহ করে সেই পদ্ধতিতে লগইন করুন।'
            : 'An account already exists with this email using a different sign-in method. Please sign in with that method first.',
        isCancelled: false,
        offerRedirectFallback: false,
      };
    case 'auth/web-storage-unsupported':
    case 'auth/operation-not-supported-in-this-environment':
      return {
        code,
        message:
          lang === 'bn'
            ? 'এই ব্রাউজারে পপআপ লগইন চালু করা যাচ্ছে না। নিচের বিকল্প লগইন বাটনটি ব্যবহার করুন অথবা সাধারণ ব্রাউজার দিয়ে চেষ্টা করুন।'
            : 'Popup sign-in is not supported in this browser view. Try the alternative sign-in option below or open in a standard browser.',
        isCancelled: false,
        offerRedirectFallback: true,
      };
    case 'auth/network-request-failed':
      return {
        code,
        message:
          lang === 'bn'
            ? 'ইন্টারনেট সংযোগ পরীক্ষা করে আবার চেষ্টা করুন।'
            : 'Please check your internet connection and try again.',
        isCancelled: false,
        offerRedirectFallback: false,
      };
    case 'auth/internal-error':
      return {
        code,
        message:
          lang === 'bn'
            ? 'এই মুহূর্তে লগইন সম্পন্ন করা যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।'
            : 'We could not complete sign-in right now. Please try again.',
        isCancelled: false,
        offerRedirectFallback: true,
      };
    case 'auth/user-disabled':
      return {
        code,
        message:
          lang === 'bn'
            ? 'এই অ্যাকাউন্টটি সাময়িকভাবে বন্ধ আছে। সহায়তার জন্য আমাদের সাথে যোগাযোগ করুন।'
            : 'This account is currently disabled. Please contact our support team for assistance.',
        isCancelled: false,
        offerRedirectFallback: false,
      };
    case 'auth/email-already-in-use':
      return {
        code,
        message:
          context === 'phone'
            ? lang === 'bn'
              ? 'এই ফোন নম্বর দিয়ে আগেই একটি অ্যাকাউন্ট খোলা হয়েছে। অনুগ্রহ করে লগইন করুন।'
              : 'An account already exists with this phone number. Please sign in instead.'
            : lang === 'bn'
            ? 'এই ইমেইল দিয়ে আগেই একটি অ্যাকাউন্ট খোলা হয়েছে। অনুগ্রহ করে লগইন করুন।'
            : 'An account already exists with this email. Please sign in instead.',
        isCancelled: false,
        offerRedirectFallback: false,
      };
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return {
        code,
        message:
          context === 'phone'
            ? lang === 'bn'
              ? 'ফোন নম্বর অথবা পাসওয়ার্ড সঠিক নয়।'
              : 'Invalid phone number or password.'
            : lang === 'bn'
            ? 'ইমেইল অথবা পাসওয়ার্ড সঠিক নয়।'
            : 'Invalid email or password.',
        isCancelled: false,
        offerRedirectFallback: false,
      };
    case 'auth/weak-password':
      return {
        code,
        message:
          lang === 'bn'
            ? 'কমপক্ষে ৮ অক্ষরের একটি পাসওয়ার্ড দিন, যেখানে অন্তত একটি ইংরেজি অক্ষর ও একটি সংখ্যা থাকবে।'
            : 'Password must be at least 8 characters and include at least one letter and one number.',
        isCancelled: false,
        offerRedirectFallback: false,
      };
    case 'auth/invalid-email':
      return {
        code,
        message:
          context === 'phone'
            ? lang === 'bn'
              ? 'সঠিক বাংলাদেশি ফোন নম্বর লিখুন (যেমন: 017XXXXXXXX)।'
              : 'Please enter a valid Bangladeshi phone number (e.g. 017XXXXXXXX).'
            : lang === 'bn'
            ? 'অনুগ্রহ করে সঠিক ইমেইল ঠিকানা লিখুন।'
            : 'Please enter a valid email address.',
        isCancelled: false,
        offerRedirectFallback: false,
      };
    case 'auth/too-many-requests':
      return {
        code,
        message:
          lang === 'bn'
            ? 'অনেকবার চেষ্টা করা হয়েছে। কিছুক্ষণ অপেক্ষা করে আবার চেষ্টা করুন।'
            : 'Too many attempts. Please wait a moment and try again.',
        isCancelled: false,
        offerRedirectFallback: false,
      };
    default: {
      if (context === 'google') {
        return {
          code,
          message:
            lang === 'bn'
              ? 'Google দিয়ে লগইন সম্পন্ন করা যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।'
              : 'Could not complete Google Sign-In right now. Please try again.',
          isCancelled: false,
          offerRedirectFallback,
        };
      }
      if (context === 'reset') {
        return {
          code,
          message:
            lang === 'bn'
              ? 'পাসওয়ার্ড রিসেট ইমেইল পাঠানো যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।'
              : 'Could not send the password reset email. Please try again.',
          isCancelled: false,
          offerRedirectFallback: false,
        };
      }
      if (context === 'verify') {
        return {
          code,
          message:
            lang === 'bn'
              ? 'ভেরিফিকেশন ইমেইল পাঠানো যায়নি। অনুগ্রহ করে একটু পর আবার চেষ্টা করুন।'
              : 'Could not send the verification email. Please try again shortly.',
          isCancelled: false,
          offerRedirectFallback: false,
        };
      }
      return {
        code,
        message:
          lang === 'bn'
            ? 'এই মুহূর্তে অনুরোধটি সম্পন্ন করা যাচ্ছে না। অনুগ্রহ করে আবার চেষ্টা করুন।'
            : 'We could not complete your request right now. Please try again.',
        isCancelled: false,
        offerRedirectFallback: false,
      };
    }
  }
}

/**
 * Ensures customer-facing error banners/toasts never display raw JSON blobs,
 * internal auth/database error codes, stack traces, or implementation details.
 */
export function toCustomerSafeError(
  err: unknown,
  lang: 'bn' | 'en',
  fallbackBn: string,
  fallbackEn: string
): string {
  const raw =
    err && typeof err === 'object' && 'message' in err
      ? String((err as { message?: unknown }).message || '').trim()
      : '';
  const lower = raw.toLowerCase();

  if (
    lower.includes('network') ||
    lower.includes('failed to fetch') ||
    lower.includes('offline')
  ) {
    return lang === 'bn'
      ? 'ইন্টারনেট সংযোগ পরীক্ষা করে আবার চেষ্টা করুন।'
      : 'Please check your internet connection and try again.';
  }

  const looksTechnical =
    !raw ||
    raw.startsWith('{') ||
    raw.includes('auth/') ||
    lower.includes('firebase') ||
    lower.includes('firestore') ||
    lower.includes('permission-denied') ||
    lower.includes('permission denied') ||
    lower.includes('missing or insufficient permissions') ||
    lower.includes('authinfo') ||
    lower.includes('operationtype') ||
    lower.includes('invalid document') ||
    lower.includes('invalid address identifier') ||
    lower.includes('quota') ||
    lower.includes('stack');

  if (looksTechnical) {
    return lang === 'bn' ? fallbackBn : fallbackEn;
  }

  // Keep short, genuine validation/domain messages intact (e.g., stock or mobile errors).
  return raw.length <= 200 ? raw : lang === 'bn' ? fallbackBn : fallbackEn;
}
