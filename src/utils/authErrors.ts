export type AuthFlowContext = 'google' | 'email' | 'reset' | 'verify';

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

export function formatFirebaseAuthError(
  err: unknown,
  lang: 'bn' | 'en',
  context: AuthFlowContext = 'google',
  hostname?: string
): FormattedAuthError {
  const code = extractFirebaseAuthCode(err);
  const host =
    hostname ||
    (typeof window !== 'undefined' && window.location?.hostname
      ? window.location.hostname
      : 'this domain');

  if (isAuthPopupCancelled(code)) {
    return {
      code,
      message: '',
      isCancelled: true,
      offerRedirectFallback: false,
    };
  }

  const offerRedirectFallback = shouldOfferRedirectFallback(code);
  const codeSuffix = code ? ` (${code})` : '';

  switch (code) {
    case 'auth/popup-blocked':
      return {
        code,
        message:
          lang === 'bn'
            ? `ব্রাউজার পপআপ ব্লক করেছে${codeSuffix}। পপআপ Allow করুন অথবা নিচের রিডাইরেক্ট বাটনে ক্লিক করে লগইন করুন।`
            : `Popup was blocked by the browser${codeSuffix}. Allow popups or use redirect sign-in below.`,
        isCancelled: false,
        offerRedirectFallback: true,
      };
    case 'auth/unauthorized-domain':
      return {
        code,
        message:
          lang === 'bn'
            ? `এই ডোমেইনটি (${host}) Firebase Authorized Domains তালিকায় অনুমোদিত নয়${codeSuffix}। Firebase Console → Authentication → Settings → Authorized domains-এ "${host}" যোগ করুন।`
            : `This domain (${host}) is not authorized for Firebase sign-in${codeSuffix}. Add "${host}" under Firebase Console → Authentication → Settings → Authorized domains.`,
        isCancelled: false,
        offerRedirectFallback: false,
      };
    case 'auth/operation-not-allowed':
      return {
        code,
        message:
          context === 'google'
            ? lang === 'bn'
              ? `Firebase Console → Authentication → Sign-in method থেকে Google provider চালু করা হয়নি${codeSuffix}।`
              : `Google Sign-In is disabled in Firebase Console (Authentication → Sign-in method)${codeSuffix}.`
            : lang === 'bn'
            ? `Firebase Console → Authentication → Sign-in method থেকে Email/Password চালু করুন${codeSuffix}।`
            : `Email/Password sign-in is disabled in Firebase Console (Authentication → Sign-in method)${codeSuffix}.`,
        isCancelled: false,
        offerRedirectFallback: false,
      };
    case 'auth/invalid-api-key':
    case 'auth/api-key-not-valid.-please-pass-a-valid-api-key.':
    case 'auth/configuration-not-found':
      return {
        code,
        message:
          lang === 'bn'
            ? `Firebase প্রজেক্ট কনফিগারেশন বা API key সঠিক নয়${codeSuffix}। প্রোডাকশন বিল্ডের Firebase কনফিগ যাচাই করুন।`
            : `Invalid Firebase configuration or API key${codeSuffix}. Verify the production Firebase config.`,
        isCancelled: false,
        offerRedirectFallback: false,
      };
    case 'auth/app-not-authorized':
      return {
        code,
        message:
          lang === 'bn'
            ? `এই অ্যাপ/ডোমেইনটি Firebase API key ব্যবহারের জন্য অনুমোদিত নয়${codeSuffix}। Google Cloud API key HTTP referrer এবং Authorized domains যাচাই করুন।`
            : `This app/domain is not authorized to use the Firebase API key${codeSuffix}. Check Google Cloud API key referrer restrictions and Authorized domains.`,
        isCancelled: false,
        offerRedirectFallback: false,
      };
    case 'auth/account-exists-with-different-credential':
      return {
        code,
        message:
          lang === 'bn'
            ? `এই ইমেইল দিয়ে অন্য লগইন পদ্ধতিতে (যেমন Email/Password) আগেই অ্যাকাউন্ট খোলা হয়েছে${codeSuffix}। সেই পদ্ধতিতে লগইন করুন।`
            : `An account already exists with this email using a different sign-in method${codeSuffix}. Please sign in with that method first.`,
        isCancelled: false,
        offerRedirectFallback: false,
      };
    case 'auth/web-storage-unsupported':
    case 'auth/operation-not-supported-in-this-environment':
      return {
        code,
        message:
          lang === 'bn'
            ? `এই ব্রাউজার পরিবেশে পপআপ লগইন সমর্থিত নয় বা স্টোরেজ ব্লক করা আছে${codeSuffix}। নিচের রিডাইরেক্ট লগইন ব্যবহার করুন বা সাধারণ ব্রাউজারে খুলুন।`
            : `Popup sign-in is not supported or browser storage is blocked in this environment${codeSuffix}. Try redirect sign-in below or open in a standard browser.`,
        isCancelled: false,
        offerRedirectFallback: true,
      };
    case 'auth/network-request-failed':
      return {
        code,
        message:
          lang === 'bn'
            ? `নেটওয়ার্ক সমস্যার কারণে Firebase-এ সংযোগ করা যায়নি${codeSuffix}। ইন্টারনেট সংযোগ পরীক্ষা করে আবার চেষ্টা করুন।`
            : `Network error connecting to Firebase${codeSuffix}. Check your internet connection and try again.`,
        isCancelled: false,
        offerRedirectFallback: false,
      };
    case 'auth/internal-error':
      return {
        code,
        message:
          lang === 'bn'
            ? `Firebase Authentication থেকে অভ্যন্তরীণ ত্রুটি এসেছে${codeSuffix}। আবার চেষ্টা করুন অথবা অ্যাডব্লকার/ব্রাউজার প্রাইভেসি সেটিংস পরীক্ষা করুন।`
            : `Firebase Authentication returned an internal error${codeSuffix}. Please try again or check browser privacy/extension settings.`,
        isCancelled: false,
        offerRedirectFallback: true,
      };
    case 'auth/user-disabled':
      return {
        code,
        message:
          lang === 'bn'
            ? `এই অ্যাকাউন্টটি নিষ্ক্রিয় করা হয়েছে${codeSuffix}। সাপোর্টে যোগাযোগ করুন।`
            : `This account has been disabled${codeSuffix}. Please contact support.`,
        isCancelled: false,
        offerRedirectFallback: false,
      };
    case 'auth/email-already-in-use':
      return {
        code,
        message:
          lang === 'bn'
            ? `এই ইমেইল দিয়ে আগেই একটি অ্যাকাউন্ট খোলা হয়েছে। লগইন ট্যাব থেকে সাইন ইন করুন${codeSuffix}।`
            : `An account already exists with this email. Please sign in instead${codeSuffix}.`,
        isCancelled: false,
        offerRedirectFallback: false,
      };
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return {
        code,
        message:
          lang === 'bn'
            ? `ইমেইল অথবা পাসওয়ার্ড সঠিক নয়${codeSuffix}।`
            : `Invalid email or password${codeSuffix}.`,
        isCancelled: false,
        offerRedirectFallback: false,
      };
    case 'auth/weak-password':
      return {
        code,
        message:
          lang === 'bn'
            ? `কমপক্ষে ৬ অক্ষরের শক্তিশালী পাসওয়ার্ড ব্যবহার করুন${codeSuffix}।`
            : `Please choose a stronger password (minimum 6 characters)${codeSuffix}.`,
        isCancelled: false,
        offerRedirectFallback: false,
      };
    case 'auth/invalid-email':
      return {
        code,
        message:
          lang === 'bn'
            ? `সঠিক ইমেইল ঠিকানা লিখুন${codeSuffix}।`
            : `Please enter a valid email address${codeSuffix}.`,
        isCancelled: false,
        offerRedirectFallback: false,
      };
    case 'auth/too-many-requests':
      return {
        code,
        message:
          lang === 'bn'
            ? `অনেকবার চেষ্টা করা হয়েছে। কিছুক্ষণ পর আবার চেষ্টা করুন${codeSuffix}।`
            : `Too many attempts. Please wait a moment and try again${codeSuffix}.`,
        isCancelled: false,
        offerRedirectFallback: false,
      };
    default: {
      const detail =
        code || (err instanceof Error && err.message ? err.message.slice(0, 140) : 'unknown');
      if (context === 'google') {
        return {
          code,
          message:
            lang === 'bn'
              ? `Google লগইন সম্পন্ন করা যায়নি। ত্রুটির কোড: ${detail}`
              : `Could not complete Google Sign-In. Error code: ${detail}`,
          isCancelled: false,
          offerRedirectFallback,
        };
      }
      if (context === 'reset') {
        return {
          code,
          message:
            lang === 'bn'
              ? `রিসেট ইমেইল পাঠানো যায়নি। ত্রুটির কোড: ${detail}`
              : `Could not send reset email. Error code: ${detail}`,
          isCancelled: false,
          offerRedirectFallback: false,
        };
      }
      if (context === 'verify') {
        return {
          code,
          message:
            lang === 'bn'
              ? `ভেরিফিকেশন ইমেইল পাঠানো যায়নি। ত্রুটির কোড: ${detail}`
              : `Could not send verification email. Error code: ${detail}`,
          isCancelled: false,
          offerRedirectFallback: false,
        };
      }
      return {
        code,
        message:
          lang === 'bn'
            ? `অথেনটিকেশন সম্পন্ন হয়নি। ত্রুটির কোড: ${detail}`
            : `Authentication failed. Error code: ${detail}`,
        isCancelled: false,
        offerRedirectFallback: false,
      };
    }
  }
}
