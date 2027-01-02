import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  Globe,
  Lock,
  LogOut,
  Mail,
  MapPin,
  Package,
  Phone,
  RotateCcw,
  ShieldCheck,
  Star,
  Trash2,
  Truck,
  User,
} from 'lucide-react';
import { usePageSeo, useStore } from '../context/StoreContext';
import { useLanguage } from '../context/LanguageContext';
import { BrandLogo } from '../components/BrandLogo';
import { OrderReceiptsPanel } from '../components/OrderReceiptsPanel';
import { ReturnRequestModal } from '../components/ReturnRequestModal';
import { fetchCustomerOrders } from '../utils/firestoreDb';
import { fetchCustomerReturnRequests } from '../utils/growthFeaturesDb';
import {
  PASSWORD_MIN_LENGTH,
  evaluatePasswordPolicy,
  formatOrderStatusLabel,
} from '../utils/validation';
import { formatBDT } from '../utils/commerce';
import { BANGLADESH_DIVISIONS } from '../config/bangladeshLocations';
import { SITE_CONFIG } from '../config/siteConfig';
import { formatFirebaseAuthError, toCustomerSafeError } from '../utils/authErrors';
import {
  getDisplayContactLabel,
  isPhoneAuthEmail,
  isUserAuthVerified,
  normalizeBangladeshPhoneDigits,
} from '../utils/phoneAuth';
import { canCustomerCancelOrder, formatCanonicalStatusLabel } from '../utils/orderLifecycle';
import type { CustomerReturnRequest, Order } from '../types/commerce';

const BangladeshFlag: React.FC = () => (
  <svg
    viewBox="0 0 24 16"
    className="w-5 h-3.5 rounded-[2px] shadow-[0_0_0_1px_rgba(0,0,0,0.08)] shrink-0"
    aria-hidden="true"
  >
    <rect width="24" height="16" fill="#006A4E" />
    <circle cx="10.5" cy="8" r="4.5" fill="#F42A41" />
  </svg>
);

const GoogleMark: React.FC = () => (
  <svg viewBox="0 0 24 24" className="w-5 h-5 shrink-0" aria-hidden="true">
    <path
      fill="#4285F4"
      d="M23.52 12.27c0-.85-.08-1.68-.22-2.48H12v4.69h6.46a5.52 5.52 0 0 1-2.4 3.62v3h3.88c2.27-2.09 3.58-5.17 3.58-8.83Z"
    />
    <path
      fill="#34A853"
      d="M12 24c3.24 0 5.95-1.07 7.94-2.9l-3.88-3c-1.07.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.95H1.28v3.1A12 12 0 0 0 12 24Z"
    />
    <path
      fill="#FBBC05"
      d="M5.28 14.3a7.2 7.2 0 0 1 0-4.6V6.6H1.28a12 12 0 0 0 0 10.8l4-3.1Z"
    />
    <path
      fill="#EA4335"
      d="M12 4.75c1.76 0 3.34.61 4.58 1.8l3.44-3.44A11.96 11.96 0 0 0 12 0 12 12 0 0 0 1.28 6.6l4 3.1c.95-2.84 3.6-4.95 6.72-4.95Z"
    />
  </svg>
);

export const AccountPage: React.FC<{ initialMode?: 'login' | 'register' }> = ({
  initialMode = 'login',
}) => {
  const {
    authReady,
    firebaseUser,
    isFirebaseAuth,
    customerToken,
    customerProfile,
    setCustomerSession,
    signInWithGoogle,
    signInWithGoogleRedirect,
    redirectAuthError,
    clearRedirectAuthError,
    signInWithEmailPassword,
    registerWithEmailPassword,
    signInWithPhonePassword,
    registerWithPhonePassword,
    refreshFirebaseAuthUser,
    saveCustomerFirebaseAddress,
    deleteCustomerFirebaseAddress,
    saveCustomerFirebaseMobile,
    sendFirebasePasswordReset,
    resendFirebaseEmailVerification,
    logoutCustomer,
    navigate,
    searchParams,
    showToast,
  } = useStore();
  const { lang, toggleLang, t } = useLanguage();

  const rawNext = searchParams.get('next') || '';
  const SAFE_NEXT_PATHS = new Set(['/checkout', '/cart', '/track-order', '/account', '/wishlist']);
  const postAuthTarget = SAFE_NEXT_PATHS.has(rawNext) ? rawNext : '/account';

  const [authMode, setAuthMode] = useState<'login' | 'register'>(initialMode);
  const [authMethod, setAuthMethod] = useState<'phone' | 'email'>('phone');
  const [resetMode, setResetMode] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [resetStatus, setResetStatus] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [resetBusy, setResetBusy] = useState(false);
  const [verifyBusy, setVerifyBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);

  useEffect(() => {
    setAuthMode(initialMode);
  }, [initialMode]);

  const isSignedOut = !firebaseUser && (!customerToken || !customerProfile);

  useEffect(() => {
    if (!isSignedOut) return;
    const prevHtmlOverflow = document.documentElement.style.overflow;
    const prevBodyOverflow = document.body.style.overflow;
    const prevBodyOverscroll = document.body.style.overscrollBehavior;
    document.documentElement.style.overflow = 'hidden';
    document.body.style.overflow = 'hidden';
    document.body.style.overscrollBehavior = 'none';
    return () => {
      document.documentElement.style.overflow = prevHtmlOverflow;
      document.body.style.overflow = prevBodyOverflow;
      document.body.style.overscrollBehavior = prevBodyOverscroll;
    };
  }, [isSignedOut]);

  usePageSeo(
    !isSignedOut
      ? t.nav.myAccount
      : authMode === 'login'
      ? t.auth.signInTab
      : t.auth.createAccountTab,
    'Sign in or register for a BazarMart BD customer account to manage addresses and track orders.',
    { canonicalPath: authMode === 'login' ? '/login' : authMode === 'register' ? '/register' : '/account', robots: 'noindex, nofollow' }
  );

  const [form, setForm] = useState({
    fullName: '',
    firstName: '',
    lastName: '',
    mobile: '',
    phone: '',
    email: '',
    password: '',
    confirmPassword: '',
  });
  const [authError, setAuthError] = useState<string | null>(null);
  const [offerRedirectFallback, setOfferRedirectFallback] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [orders, setOrders] = useState<Order[]>([]);
  const [returnRequests, setReturnRequests] = useState<CustomerReturnRequest[]>([]);
  const [returnModalOrder, setReturnModalOrder] = useState<Order | null>(null);
  const [ordersError, setOrdersError] = useState<string | null>(null);
  const [expandedOrderId, setExpandedOrderId] = useState<string | null>(null);
  const [loadingAccount, setLoadingAccount] = useState(false);
  const [mobileInput, setMobileInput] = useState('');
  const [savingMobile, setSavingMobile] = useState(false);
  const [addrForm, setAddrForm] = useState({
    label: 'Home',
    recipientName: '',
    mobile: '',
    division: 'Dhaka',
    district: 'Dhaka',
    upazila: '',
    fullAddress: '',
  });
  const [showAddrForm, setShowAddrForm] = useState(false);
  const ordersRequestIdRef = useRef(0);

  useEffect(() => {
    if (customerProfile?.mobile) {
      setMobileInput(customerProfile.mobile);
    }
  }, [customerProfile?.mobile]);

  const loadOrders = useCallback(async () => {
    const reqId = ++ordersRequestIdRef.current;
    if (!isUserAuthVerified(firebaseUser)) {
      setOrders([]);
      setOrdersError(null);
      setLoadingAccount(false);
      return;
    }
    setLoadingAccount(true);
    setOrdersError(null);
    try {
      const list = await fetchCustomerOrders(firebaseUser.uid);
      void fetchCustomerReturnRequests()
        .then((res) => setReturnRequests(res.requests))
        .catch(() => {});
      if (ordersRequestIdRef.current === reqId) {
        setOrders(list);
      }
    } catch (err) {
      console.error('Failed to load customer orders:', err);
      if (ordersRequestIdRef.current === reqId) {
        setOrders([]);
        setOrdersError(
          toCustomerSafeError(
            err,
            lang,
            'অর্ডারের তালিকা লোড করা যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।',
            'Could not load your orders right now. Please try again.'
          )
        );
      }
    } finally {
      if (ordersRequestIdRef.current === reqId) {
        setLoadingAccount(false);
      }
    }
  }, [firebaseUser, lang]);

  useEffect(() => {
    void loadOrders();
  }, [loadOrders]);

  useEffect(() => {
    if (!redirectAuthError) return;
    const formatted = formatFirebaseAuthError(redirectAuthError, lang, 'google');
    if (!formatted.isCancelled) {
      setAuthError(formatted.message);
      setOfferRedirectFallback(formatted.offerRedirectFallback);
    }
    clearRedirectAuthError();
  }, [redirectAuthError, lang, clearRedirectAuthError]);

  const handleGoogleSignIn = async () => {
    setAuthError(null);
    setOfferRedirectFallback(false);
    setGoogleBusy(true);
    try {
      const profile = await signInWithGoogle();
      showToast(
        lang === 'bn'
          ? `স্বাগতম, ${profile.fullName}!`
          : `Welcome, ${profile.fullName}!`,
        'success'
      );
      navigate(postAuthTarget, { replace: true });
    } catch (err) {
      console.error('Google Sign-In error:', err);
      const formatted = formatFirebaseAuthError(err, lang, 'google');
      if (formatted.isCancelled) return;
      setAuthError(formatted.message);
      setOfferRedirectFallback(formatted.offerRedirectFallback);
    } finally {
      setGoogleBusy(false);
    }
  };

  const handleGoogleRedirectSignIn = async () => {
    setAuthError(null);
    setOfferRedirectFallback(false);
    setGoogleBusy(true);
    try {
      await signInWithGoogleRedirect();
    } catch (err) {
      console.error('Google Redirect Sign-In error:', err);
      const formatted = formatFirebaseAuthError(err, lang, 'google');
      setAuthError(formatted.message);
      setGoogleBusy(false);
    }
  };

  const mapFirebaseAuthError = (err: unknown): string => {
    return formatFirebaseAuthError(err, lang, 'email').message;
  };

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setSubmitting(true);
    try {
      if (authMode === 'register') {
        const policy = evaluatePasswordPolicy(form.password);
        if (!policy.valid) {
          setAuthError(
            lang === 'bn'
              ? 'পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে এবং অন্তত একটি ইংরেজি অক্ষর ও একটি সংখ্যা থাকতে হবে।'
              : 'Password must be at least 8 characters and include at least one letter and one number.'
          );
          setSubmitting(false);
          return;
        }
        if (form.password !== form.confirmPassword) {
          setAuthError(
            lang === 'bn'
              ? 'পাসওয়ার্ড এবং কনফার্ম পাসওয়ার্ড মিলেনি।'
              : 'Passwords do not match. Please retype your password carefully.'
          );
          setSubmitting(false);
          return;
        }
      }

      if (authMethod === 'phone') {
        if (!normalizeBangladeshPhoneDigits(form.phone)) {
          setAuthError(
            lang === 'bn'
              ? 'সঠিক বাংলাদেশি ফোন নম্বর লিখুন (যেমন: 017XXXXXXXX)।'
              : 'Please enter a valid Bangladeshi phone number (e.g. 017XXXXXXXX).'
          );
          setSubmitting(false);
          return;
        }
        if (authMode === 'login') {
          const user = await signInWithPhonePassword(form.phone, form.password);
          showToast(
            lang === 'bn'
              ? `স্বাগতম, ${user.displayName || 'Customer'}!`
              : `Welcome back, ${user.displayName || 'Customer'}!`,
            'success'
          );
        } else {
          if (!form.firstName.trim()) {
            setAuthError(
              lang === 'bn'
                ? 'অনুগ্রহ করে আপনার নামের প্রথম অংশ লিখুন।'
                : 'Please enter your first name.'
            );
            setSubmitting(false);
            return;
          }
          if (!form.lastName.trim()) {
            setAuthError(
              lang === 'bn'
                ? 'অনুগ্রহ করে আপনার নামের শেষ অংশ লিখুন।'
                : 'Please enter your last name.'
            );
            setSubmitting(false);
            return;
          }
          await registerWithPhonePassword({
            firstName: form.firstName,
            lastName: form.lastName,
            phone: form.phone,
            password: form.password,
          });
          showToast(
            lang === 'bn'
              ? 'আপনার অ্যাকাউন্ট সফলভাবে তৈরি হয়েছে!'
              : 'Your account has been created successfully!',
            'success'
          );
        }
      } else {
        if (authMode === 'login') {
          const user = await signInWithEmailPassword(form.email, form.password);
          showToast(
            lang === 'bn'
              ? `স্বাগতম, ${user.displayName || user.email || 'Customer'}!`
              : `Welcome back, ${user.displayName || user.email || 'Customer'}!`,
            'success'
          );
        } else {
          await registerWithEmailPassword({
            fullName: form.fullName,
            mobile: form.mobile,
            email: form.email,
            password: form.password,
          });
          showToast(
            lang === 'bn'
              ? 'অ্যাকাউন্ট তৈরি হয়েছে! অনুগ্রহ করে আপনার ইমেইল ভেরিফাই করুন।'
              : 'Account created! Please check your email inbox and verify your address.',
            'success'
          );
        }
      }
      navigate(postAuthTarget, { replace: true });
    } catch (err) {
      setAuthError(
        formatFirebaseAuthError(err, lang, authMethod === 'phone' ? 'phone' : 'email').message
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handlePasswordReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetEmail.trim()) return;
    setResetBusy(true);
    setResetStatus(null);
    try {
      await sendFirebasePasswordReset(resetEmail);
      setResetStatus({
        type: 'success',
        message:
          lang === 'bn'
            ? 'যদি এই ইমেইলে কোনো অ্যাকাউন্ট থাকে, তবে পাসওয়ার্ড রিসেট লিংক পাঠানো হয়েছে।'
            : 'If an account exists for this email, a password reset link has been sent.',
      });
    } catch (err) {
      const formatted = formatFirebaseAuthError(err, lang, 'reset');
      setResetStatus({ type: 'error', message: formatted.message });
    } finally {
      setResetBusy(false);
    }
  };

  const handleResendVerification = async () => {
    if (!firebaseUser || verifyBusy) return;
    setVerifyBusy(true);
    try {
      await resendFirebaseEmailVerification();
      showToast(
        lang === 'bn'
          ? 'ভেরিফিকেশন ইমেইল পাঠানো হয়েছে। ইনবক্স চেক করুন।'
          : 'Verification email sent. Please check your inbox.',
        'success'
      );
    } catch (err) {
      const formatted = formatFirebaseAuthError(err, lang, 'verify');
      showToast(formatted.message, 'error');
    } finally {
      setVerifyBusy(false);
    }
  };

  const handleSaveMobile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isFirebaseAuth || !mobileInput.trim()) return;
    setSavingMobile(true);
    try {
      await saveCustomerFirebaseMobile(mobileInput.trim());
      showToast(t.auth.phoneUpdated, 'success');
    } catch (err) {
      console.error('Failed to update customer mobile number:', err);
      showToast(
        toCustomerSafeError(
          err,
          lang,
          'মোবাইল নম্বর সেভ হয়নি। অনুগ্রহ করে আবার চেষ্টা করুন।',
          'Could not update mobile number.'
        ),
        'error'
      );
    } finally {
      setSavingMobile(false);
    }
  };

  const handleSaveAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) return;
    try {
      await saveCustomerFirebaseAddress(addrForm);
      setShowAddrForm(false);
      setAddrForm({
        label: 'Home',
        recipientName: '',
        mobile: '',
        division: 'Dhaka',
        district: 'Dhaka',
        upazila: '',
        fullAddress: '',
      });
      showToast(lang === 'bn' ? 'ঠিকানা সেভ হয়েছে।' : 'Address saved.', 'success');
    } catch (err) {
      const msg = toCustomerSafeError(
        err,
        lang,
        'ঠিকানা সেভ করা যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।',
        'Could not save your address right now. Please try again.'
      );
      showToast(msg, 'error');
    }
  };

  const handleDeleteAddress = async (id: string) => {
    if (!firebaseUser) return;
    try {
      await deleteCustomerFirebaseAddress(id);
    } catch (err) {
      console.error('Failed to delete saved address:', err);
      showToast(
        toCustomerSafeError(
          err,
          lang,
          'ঠিকানা মুছা যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।',
          'Could not remove address.'
        ),
        'error'
      );
    }
  };

  if (isSignedOut) {
    return (
      <main
        data-testid="auth-fullscreen"
        className="h-dvh w-full overflow-hidden flex items-center justify-center p-2.5 sm:p-5 bg-gradient-to-br from-[#0F141B] via-[#131921] to-[#232F3E] relative"
      >
        <div
          aria-hidden="true"
          className="absolute -top-24 -left-24 w-72 h-72 rounded-full bg-[#FF9900]/12 blur-3xl pointer-events-none"
        />
        <div
          aria-hidden="true"
          className="absolute -bottom-24 -right-24 w-80 h-80 rounded-full bg-[#146EB4]/15 blur-3xl pointer-events-none"
        />

        <div className="relative z-10 w-full max-w-[900px] max-h-full bg-white rounded-2xl sm:rounded-3xl border border-white/15 shadow-2xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 animate-fade-up">
          {/* Left Brand Showcase Panel */}
          <aside className="hidden lg:flex lg:col-span-5 bg-gradient-to-br from-[#131921] via-[#1E2B3C] to-[#232F3E] text-white p-7 xl:p-8 flex-col justify-between relative overflow-hidden">
            <div
              aria-hidden="true"
              className="absolute -right-20 -bottom-20 w-64 h-64 rounded-full bg-[#FF9900]/15 blur-3xl pointer-events-none"
            />
            <div className="relative z-10 space-y-5">
              <button
                type="button"
                onClick={() => navigate('/')}
                aria-label="Return to BazarMart BD Home"
                className="inline-block btn-press"
              >
                <BrandLogo variant="light" transparent />
              </button>

              <div className="space-y-2.5">
                <span className="inline-block px-2.5 py-0.5 rounded bg-[#FF9900] text-[#131921] text-[10px] font-extrabold uppercase tracking-wide">
                  {SITE_CONFIG.tagline}
                </span>
                <h1 className="font-display text-2xl font-extrabold leading-tight">
                  {t.auth.welcomeTitle}
                </h1>
                <p className="text-xs xl:text-sm text-[#CBD5E1] leading-relaxed">
                  {t.auth.welcomeDesc}
                </p>
              </div>

              <ul className="space-y-2.5 pt-1 text-xs text-[#E2E8F0]">
                {[
                  { icon: Truck, text: t.auth.featDistricts },
                  { icon: CheckCircle2, text: t.auth.featAddress },
                  { icon: ShieldCheck, text: t.auth.featSecure },
                ].map(({ icon: Icon, text }) => (
                  <li key={text} className="flex items-center gap-2.5">
                    <span className="w-7 h-7 rounded-lg bg-white/10 text-[#F3A847] flex items-center justify-center shrink-0">
                      <Icon className="w-3.5 h-3.5" />
                    </span>
                    <span>{text}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="relative z-10 pt-5 mt-5 border-t border-white/15 text-xs text-[#CBD5E1]">
              <p className="font-semibold text-white">{t.auth.needHelp}</p>
              <p className="mt-0.5">
                <a href={SITE_CONFIG.contact.phoneHref} className="text-[#F3A847] font-semibold hover:underline">
                  {SITE_CONFIG.contact.phoneDisplay}
                </a>{' '}
                — {t.auth.callAnytime}
              </p>
            </div>
          </aside>

          {/* Right Auth Form Panel */}
          <section className="lg:col-span-7 p-4 sm:p-6 lg:p-7 flex flex-col justify-center gap-2.5 sm:gap-3.5 overflow-y-auto max-h-dvh">
            {/* Compact Top Row: Mobile Logo + Language Toggle + Back */}
            <div className="flex items-center justify-between gap-2">
              <div className="lg:hidden">
                <button
                  type="button"
                  onClick={() => navigate('/')}
                  aria-label="Return to BazarMart BD Home"
                  className="inline-flex items-center btn-press"
                >
                  <BrandLogo variant="dark" compact transparent />
                </button>
              </div>
              <div className="flex items-center gap-2 lg:ml-auto">
                <button
                  type="button"
                  data-testid="auth-lang-toggle"
                  onClick={toggleLang}
                  className="inline-flex items-center gap-1 text-xs font-bold text-[#131921] px-2.5 py-1.5 rounded-lg bg-[#EFF6FF] hover:bg-[#DBEAFE] border border-[#BFDBFE] transition-colors btn-press"
                >
                  <Globe className="w-3.5 h-3.5 text-[#1D4ED8]" />
                  <span>{t.langToggleLabel}</span>
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/')}
                  className="inline-flex items-center gap-1 text-xs font-bold text-[#374151] hover:text-[#131921] px-2.5 py-1.5 rounded-lg bg-[#F3F4F6] hover:bg-[#E5E7EB] transition-colors"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>{t.auth.backToStore}</span>
                </button>
              </div>
            </div>

            <div>
              <h2 className="font-display text-lg sm:text-2xl font-extrabold text-[#0F1111] leading-tight">
                {authMode === 'login' ? t.auth.signInTitle : t.auth.signUpTitle}
              </h2>
              <p className="text-xs sm:text-sm text-[#565959] mt-0.5 leading-snug">
                {authMode === 'login' ? t.auth.signInSub : t.auth.signUpSub}
              </p>
            </div>

            {/* Animated Mode Switcher */}
            <div className="grid grid-cols-2 p-0.5 sm:p-1 bg-[#F0F2F2] rounded-xl border border-[#D5D9D9]">
              <button
                type="button"
                onClick={() => {
                  setAuthMode('login');
                  setAuthError(null);
                  setForm((f) => ({ ...f, confirmPassword: '' }));
                }}
                className={`h-9 text-xs sm:text-sm font-bold rounded-lg transition-all btn-press ${
                  authMode === 'login'
                    ? 'bg-white text-[#131921] shadow-sm ring-1 ring-[#D5D9D9]'
                    : 'text-[#565959] hover:text-[#0F1111]'
                }`}
              >
                {t.auth.signInTab}
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthMode('register');
                  setAuthError(null);
                  setForm((f) => ({ ...f, confirmPassword: '' }));
                }}
                className={`h-9 text-xs sm:text-sm font-bold rounded-lg transition-all btn-press ${
                  authMode === 'register'
                    ? 'bg-white text-[#131921] shadow-sm ring-1 ring-[#D5D9D9]'
                    : 'text-[#565959] hover:text-[#0F1111]'
                }`}
              >
                {t.auth.createAccountTab}
              </button>
            </div>

            {/* Real Firebase Google Sign-In Button */}
            <button
              type="button"
              data-testid="google-signin-btn"
              disabled={googleBusy || !authReady}
              onClick={() => void handleGoogleSignIn()}
              className="w-full h-10 sm:h-11 px-4 rounded-xl border border-[#D5D9D9] bg-white hover:bg-[#F9FAFB] hover:border-[#9CA3AF] text-xs sm:text-sm font-bold text-[#0F1111] flex items-center justify-center gap-2.5 shadow-sm transition-all disabled:opacity-60 btn-press cursor-pointer"
            >
              <GoogleMark />
              <span>{googleBusy ? t.auth.signingInGoogle : t.auth.continueWithGoogle}</span>
            </button>

            <div className="relative flex items-center">
              <div className="flex-1 border-t border-[#E5E7EB]" />
              <span className="px-2.5 text-[11px] font-medium text-[#6B7280]">
                {lang === 'bn' ? 'অথবা ফোন বা ইমেইল দিয়ে' : 'Or use phone or email'}
              </span>
              <div className="flex-1 border-t border-[#E5E7EB]" />
            </div>

            {!resetMode && (
              <div className="grid grid-cols-2 gap-1.5" role="tablist" aria-label={lang === 'bn' ? 'লগইন পদ্ধতি' : 'Sign-in method'}>
                <button
                  type="button"
                  role="tab"
                  aria-selected={authMethod === 'phone'}
                  data-testid="auth-method-phone"
                  onClick={() => {
                    setAuthMethod('phone');
                    setAuthError(null);
                  }}
                  className={`h-9 px-2.5 rounded-xl border text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                    authMethod === 'phone'
                      ? 'bg-[#EFF6FF] border-[#0B5FD7] text-[#0B5FD7] shadow-xs'
                      : 'bg-white border-[#E5E7EB] text-[#4B5563] hover:bg-[#F9FAFB]'
                  }`}
                >
                  <BangladeshFlag />
                  <span>{lang === 'bn' ? 'ফোন নম্বর (+880)' : 'Phone (+880)'}</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={authMethod === 'email'}
                  data-testid="auth-method-email"
                  onClick={() => {
                    setAuthMethod('email');
                    setAuthError(null);
                  }}
                  className={`h-9 px-2.5 rounded-xl border text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                    authMethod === 'email'
                      ? 'bg-[#EFF6FF] border-[#0B5FD7] text-[#0B5FD7] shadow-xs'
                      : 'bg-white border-[#E5E7EB] text-[#4B5563] hover:bg-[#F9FAFB]'
                  }`}
                >
                  <Mail className="w-3.5 h-3.5 shrink-0" />
                  <span>{lang === 'bn' ? 'ইমেইল' : 'Email'}</span>
                </button>
              </div>
            )}

            {authError && (
              <div
                role="alert"
                className="bg-red-50 border border-red-200 text-red-700 rounded-lg px-3 py-2 text-[11px] sm:text-xs font-semibold leading-snug space-y-1.5 animate-fade-up"
              >
                <p>{authError}</p>
                {offerRedirectFallback && (
                  <button
                    type="button"
                    data-testid="google-redirect-fallback-btn"
                    disabled={googleBusy}
                    onClick={() => void handleGoogleRedirectSignIn()}
                    className="inline-flex items-center justify-center h-8 px-3 rounded-md bg-white border border-red-300 text-red-800 hover:bg-red-100 text-[11px] font-bold transition-colors disabled:opacity-60"
                  >
                    {lang === 'bn'
                      ? 'রিডাইরেক্টের মাধ্যমে Google লগইন করুন'
                      : 'Sign in with Google via redirect'}
                  </button>
                )}
              </div>
            )}

            {resetMode ? (
              <form onSubmit={handlePasswordReset} className="space-y-3 animate-fade-up">
                <div>
                  <h3 className="font-display text-base font-extrabold text-[#0F1111]">
                    {t.auth.resetTitle}
                  </h3>
                  <p className="text-xs text-[#565959] mt-0.5">{t.auth.resetDesc}</p>
                </div>
                {resetStatus && (
                  <div
                    role="status"
                    className={`rounded-lg px-3 py-2 text-xs font-semibold border ${
                      resetStatus.type === 'success'
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                        : 'bg-amber-50 border-amber-200 text-amber-900'
                    }`}
                  >
                    {resetStatus.message}
                  </div>
                )}
                <div>
                  <label htmlFor="reset-email" className="block text-[11px] sm:text-xs font-bold text-[#0F1111] mb-1">
                    {t.auth.email}
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-[#6B7280] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      id="reset-email"
                      type="email"
                      required
                      placeholder="you@example.com"
                      value={resetEmail}
                      onChange={(e) => setResetEmail(e.target.value)}
                      className="w-full h-10 pl-9 pr-3 rounded-xl border border-[#D5D9D9] text-xs sm:text-sm focus:border-[#FA8900] focus:ring-2 focus:ring-[#FF9900]/30 focus:outline-none"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={resetBusy}
                  className="w-full h-10 sm:h-11 rounded-xl bg-[#FFD814] hover:bg-[#F7CA00] border border-[#FCD200] text-[#0F1111] text-xs sm:text-sm font-extrabold shadow-sm transition-all disabled:opacity-60 btn-press"
                >
                  {resetBusy ? t.auth.sendingReset : t.auth.sendResetLink}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setResetMode(false);
                    setResetStatus(null);
                  }}
                  className="w-full text-xs font-bold text-[#007185] hover:underline py-1"
                >
                  {t.auth.backToSignIn}
                </button>
              </form>
            ) : (
            <form onSubmit={handleAuth} className="space-y-2.5 sm:space-y-3">
              {authMethod === 'phone' ? (
                <>
                  {authMode === 'register' && (
                    <div className="grid grid-cols-2 gap-2 sm:gap-3 animate-fade-up">
                      <div>
                        <label htmlFor="acc-first-name" className="block text-[11px] sm:text-xs font-bold text-[#0F1111] mb-1">
                          {lang === 'bn' ? 'নামের প্রথম অংশ' : 'First Name'}
                        </label>
                        <div className="relative">
                          <User className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#6B7280] absolute left-2.5 sm:left-3 top-1/2 -translate-y-1/2" />
                          <input
                            id="acc-first-name"
                            type="text"
                            required
                            maxLength={60}
                            placeholder={lang === 'bn' ? 'যেমন: নাফিসা' : 'Nafisa'}
                            value={form.firstName}
                            onChange={(e) => setForm((f) => ({ ...f, firstName: e.target.value }))}
                            className="w-full h-9 sm:h-10 pl-8 sm:pl-9 pr-2.5 rounded-xl border border-[#D5D9D9] text-xs sm:text-sm focus:border-[#FA8900] focus:ring-2 focus:ring-[#FF9900]/30 focus:outline-none"
                          />
                        </div>
                      </div>
                      <div>
                        <label htmlFor="acc-last-name" className="block text-[11px] sm:text-xs font-bold text-[#0F1111] mb-1">
                          {lang === 'bn' ? 'নামের শেষ অংশ' : 'Last Name'}
                        </label>
                        <div className="relative">
                          <User className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#6B7280] absolute left-2.5 sm:left-3 top-1/2 -translate-y-1/2" />
                          <input
                            id="acc-last-name"
                            type="text"
                            required
                            maxLength={60}
                            placeholder={lang === 'bn' ? 'যেমন: রহমান' : 'Rahman'}
                            value={form.lastName}
                            onChange={(e) => setForm((f) => ({ ...f, lastName: e.target.value }))}
                            className="w-full h-9 sm:h-10 pl-8 sm:pl-9 pr-2.5 rounded-xl border border-[#D5D9D9] text-xs sm:text-sm focus:border-[#FA8900] focus:ring-2 focus:ring-[#FF9900]/30 focus:outline-none"
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  <div>
                    <label htmlFor="acc-phone" className="block text-[11px] sm:text-xs font-bold text-[#0F1111] mb-1">
                      {lang === 'bn' ? 'বাংলাদেশি ফোন নম্বর' : 'Bangladeshi Phone Number'}
                    </label>
                    <div className="flex items-stretch rounded-xl border border-[#D5D9D9] bg-white overflow-hidden focus-within:border-[#FA8900] focus-within:ring-2 focus-within:ring-[#FF9900]/30">
                      <span className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 bg-[#F8FAFC] border-r border-[#E2E8F0] text-xs sm:text-sm font-bold text-[#0F172A] shrink-0 select-none">
                        <BangladeshFlag />
                        <span>+880</span>
                      </span>
                      <input
                        id="acc-phone"
                        type="tel"
                        inputMode="tel"
                        autoComplete="tel"
                        required
                        placeholder="017XXXXXXXX"
                        value={form.phone}
                        onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
                        className="flex-1 min-w-0 h-9 sm:h-10 px-3 text-xs sm:text-sm tabular-nums bg-transparent focus:outline-none"
                      />
                    </div>
                  </div>
                </>
              ) : (
                <>
                  {authMode === 'register' && (
                    <div className="grid grid-cols-2 gap-2 sm:gap-3 animate-fade-up">
                      <div>
                        <label htmlFor="acc-name" className="block text-[11px] sm:text-xs font-bold text-[#0F1111] mb-1">
                          {t.auth.fullName}
                        </label>
                        <div className="relative">
                          <User className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#6B7280] absolute left-2.5 sm:left-3 top-1/2 -translate-y-1/2" />
                          <input
                            id="acc-name"
                            type="text"
                            required
                            placeholder="Nusrat Jahan"
                            value={form.fullName}
                            onChange={(e) => setForm((f) => ({ ...f, fullName: e.target.value }))}
                            className="w-full h-9 sm:h-10 pl-8 sm:pl-9 pr-2.5 rounded-xl border border-[#D5D9D9] text-xs sm:text-sm focus:border-[#FA8900] focus:ring-2 focus:ring-[#FF9900]/30 focus:outline-none"
                          />
                        </div>
                      </div>
                      <div>
                        <label htmlFor="acc-mobile" className="block text-[11px] sm:text-xs font-bold text-[#0F1111] mb-1">
                          {t.auth.mobile}
                        </label>
                        <div className="relative">
                          <Phone className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#6B7280] absolute left-2.5 sm:left-3 top-1/2 -translate-y-1/2" />
                          <input
                            id="acc-mobile"
                            type="tel"
                            required
                            placeholder="017XXXXXXXX"
                            value={form.mobile}
                            onChange={(e) => setForm((f) => ({ ...f, mobile: e.target.value }))}
                            className="w-full h-9 sm:h-10 pl-8 sm:pl-9 pr-2.5 rounded-xl border border-[#D5D9D9] text-xs sm:text-sm tabular-nums focus:border-[#FA8900] focus:ring-2 focus:ring-[#FF9900]/30 focus:outline-none"
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  <div>
                    <label htmlFor="acc-email" className="block text-[11px] sm:text-xs font-bold text-[#0F1111] mb-1">
                      {t.auth.email}
                    </label>
                    <div className="relative">
                      <Mail className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#6B7280] absolute left-2.5 sm:left-3 top-1/2 -translate-y-1/2" />
                      <input
                        id="acc-email"
                        type="email"
                        required
                        placeholder="you@example.com"
                        value={form.email}
                        onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                        className="w-full h-9 sm:h-10 pl-8 sm:pl-9 pr-3 rounded-xl border border-[#D5D9D9] text-xs sm:text-sm focus:border-[#FA8900] focus:ring-2 focus:ring-[#FF9900]/30 focus:outline-none"
                      />
                    </div>
                  </div>
                </>
              )}

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label htmlFor="acc-pass" className="block text-[11px] sm:text-xs font-bold text-[#0F1111]">
                    {t.auth.password}
                  </label>
                  {authMode === 'login' && authMethod === 'email' && (
                    <button
                      type="button"
                      data-testid="forgot-password-btn"
                      onClick={() => {
                        setResetEmail(form.email);
                        setResetStatus(null);
                        setResetMode(true);
                      }}
                      className="text-[11px] font-semibold text-[#007185] hover:underline"
                    >
                      {t.auth.forgotPassword}
                    </button>
                  )}
                </div>
                <div className="relative">
                  <Lock className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#6B7280] absolute left-2.5 sm:left-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="acc-pass"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={authMode === 'register' ? 'new-password' : 'current-password'}
                    required
                    minLength={authMode === 'register' ? PASSWORD_MIN_LENGTH : undefined}
                    placeholder={authMode === 'register' ? t.auth.minChars : t.auth.enterPassword}
                    value={form.password}
                    onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
                    className="w-full h-9 sm:h-10 pl-8 sm:pl-9 pr-10 rounded-xl border border-[#D5D9D9] text-xs sm:text-sm focus:border-[#FA8900] focus:ring-2 focus:ring-[#FF9900]/30 focus:outline-none"
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#6B7280] hover:text-[#0F1111]"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                {authMode === 'register' && (() => {
                  const policy = evaluatePasswordPolicy(form.password);
                  const rules = [
                    {
                      ok: policy.minLength,
                      label: lang === 'bn' ? '৮+ অক্ষর' : '8+ characters',
                    },
                    {
                      ok: policy.hasLetter,
                      label: lang === 'bn' ? '১টি ইংরেজি অক্ষর (A–Z)' : '1 letter (A–Z)',
                    },
                    {
                      ok: policy.hasNumber,
                      label: lang === 'bn' ? '১টি সংখ্যা (0–9)' : '1 number (0–9)',
                    },
                  ];
                  return (
                    <div className="flex flex-wrap gap-x-3 gap-y-1 mt-1.5 text-[10px] sm:text-[11px] font-medium">
                      {rules.map((r) => (
                        <span
                          key={r.label}
                          className={`inline-flex items-center gap-1 ${
                            r.ok ? 'text-emerald-700' : 'text-[#6B7280]'
                          }`}
                        >
                          <CheckCircle2
                            className={`w-3 h-3 shrink-0 ${
                              r.ok ? 'text-emerald-600' : 'text-[#9CA3AF]'
                            }`}
                          />
                          {r.label}
                        </span>
                      ))}
                    </div>
                  );
                })()}
              </div>

              {authMode === 'register' && (
                <div>
                  <label
                    htmlFor="acc-pass-confirm"
                    className="block text-[11px] sm:text-xs font-bold text-[#0F1111] mb-1"
                  >
                    {t.auth.confirmPassword}
                  </label>
                  <div className="relative">
                    <Lock className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#6B7280] absolute left-2.5 sm:left-3 top-1/2 -translate-y-1/2" />
                    <input
                      id="acc-pass-confirm"
                      type={showConfirmPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      required
                      minLength={PASSWORD_MIN_LENGTH}
                      placeholder={t.auth.confirmPasswordPlaceholder}
                      value={form.confirmPassword}
                      onChange={(e) => setForm((f) => ({ ...f, confirmPassword: e.target.value }))}
                      className={`w-full h-9 sm:h-10 pl-8 sm:pl-9 pr-10 rounded-xl border text-xs sm:text-sm focus:ring-2 focus:outline-none ${
                        form.confirmPassword && form.confirmPassword !== form.password
                          ? 'border-red-400 focus:border-red-500 focus:ring-red-200'
                          : 'border-[#D5D9D9] focus:border-[#FA8900] focus:ring-[#FF9900]/30'
                      }`}
                    />
                    <button
                      type="button"
                      aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                      onClick={() => setShowConfirmPassword((v) => !v)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#6B7280] hover:text-[#0F1111]"
                    >
                      {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  {form.confirmPassword && form.confirmPassword !== form.password && (
                    <p className="text-[10px] sm:text-[11px] text-red-600 font-medium mt-1">
                      {lang === 'bn'
                        ? 'পাসওয়ার্ড মিলেনি।'
                        : 'Passwords do not match.'}
                    </p>
                  )}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full h-10 sm:h-11 rounded-xl bg-[#FFD814] hover:bg-[#F7CA00] border border-[#FCD200] text-[#0F1111] text-xs sm:text-sm font-extrabold shadow-sm transition-all disabled:opacity-60 btn-press"
              >
                {submitting
                  ? t.auth.pleaseWait
                  : authMode === 'login'
                  ? t.auth.signInSubmit
                  : t.auth.createSubmit}
              </button>
            </form>
            )}

            <p className="text-[11px] sm:text-xs text-[#565959] text-center leading-snug">
              {t.auth.guestPrompt}{' '}
              <button
                type="button"
                onClick={() => navigate('/search')}
                className="font-bold text-[#007185] hover:underline"
              >
                {t.auth.continueAsGuest}
              </button>
            </p>
          </section>
        </div>
      </main>
    );
  }

  const isPhoneAccount = isPhoneAuthEmail(customerProfile?.email || firebaseUser?.email);
  const displayName =
    customerProfile?.fullName ||
    firebaseUser?.displayName ||
    (isPhoneAccount ? getDisplayContactLabel(customerProfile, firebaseUser) : firebaseUser?.email?.split('@')[0]) ||
    'Customer';
  const displayContact = getDisplayContactLabel(customerProfile, firebaseUser);
  const photoURL = firebaseUser?.photoURL || '';
  const savedAddresses = customerProfile?.savedAddresses || [];

  return (
    <main className="max-w-[1200px] mx-auto px-4 lg:px-6 py-8 space-y-6">
      <div className="bg-white rounded-2xl border border-[#D5D9D9] p-6 flex flex-wrap items-center justify-between gap-4 shadow-sm">
        <div className="flex items-center gap-3.5">
          {photoURL ? (
            <img
              src={photoURL}
              alt={displayName}
              className="w-12 h-12 rounded-xl object-cover border border-[#D5D9D9]"
              referrerPolicy="no-referrer"
            />
          ) : (
            <div className="w-12 h-12 rounded-xl bg-[#232F3E] text-[#FF9900] flex items-center justify-center">
              <User className="w-6 h-6" />
            </div>
          )}
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-display text-xl font-extrabold text-[#0F1111]">{displayName}</h1>
              {isFirebaseAuth && (
                <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
                  <ShieldCheck className="w-3 h-3" />
                  {isPhoneAccount
                    ? lang === 'bn'
                      ? 'ফোন নম্বর অ্যাকাউন্ট'
                      : 'Phone Account'
                    : t.auth.googleConnectedBadge}
                </span>
              )}
            </div>
            <p className="text-xs text-[#565959]">
              {displayContact}
              {!isPhoneAccount && customerProfile?.mobile ? ` · ${customerProfile.mobile}` : ''}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={logoutCustomer}
          className="h-9 px-4 rounded-lg border border-[#D5D9D9] text-xs font-bold text-[#374151] hover:text-[#CC0C39] hover:border-[#FCA5A5] inline-flex items-center gap-1.5 btn-press"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>{t.auth.signOut}</span>
        </button>
      </div>

      {isFirebaseAuth && firebaseUser && !isUserAuthVerified(firebaseUser) && (
        <div className="bg-amber-50 border border-amber-300 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs sm:text-sm text-amber-900 max-w-xl">
            <p className="font-bold">
              {lang === 'bn' ? 'ইমেইল ভেরিফিকেশন প্রয়োজন' : 'Email verification required'}
            </p>
            <p className="text-xs text-amber-800 mt-0.5">
              {lang === 'bn'
                ? 'ঠিকানা সেভ, অনলাইন অর্ডার সাবমিট ও অর্ডার হিস্ট্রি দেখতে অনুগ্রহ করে আপনার ইমেইলের ভেরিফিকেশন লিংকে ক্লিক করে নিচের "ভেরিফাই হয়েছে — রিফ্রেশ" বাটনে চাপুন।'
                : 'Please verify your email address before saving addresses, submitting online orders, or viewing order history.'}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={verifyBusy}
              onClick={async () => {
                setVerifyBusy(true);
                try {
                  const u = await refreshFirebaseAuthUser();
                  showToast(
                    u?.emailVerified
                      ? lang === 'bn'
                        ? 'ইমেইল ভেরিফাই হয়েছে! এখন সব সুবিধা ব্যবহার করতে পারবেন।'
                        : 'Email verified! All protected features are now unlocked.'
                      : lang === 'bn'
                      ? 'ইমেইল এখনো ভেরিফাই হয়নি। অনুগ্রহ করে আগে আপনার ইনবক্সের লিংকে ক্লিক করুন।'
                      : 'Email is not verified yet. Please click the link in your inbox first.',
                    u?.emailVerified ? 'success' : 'info'
                  );
                } finally {
                  setVerifyBusy(false);
                }
              }}
              className="h-9 px-4 rounded-lg bg-[#131921] hover:bg-[#232F3E] text-white text-xs font-bold disabled:opacity-60 btn-press"
            >
              {lang === 'bn' ? 'ভেরিফাই হয়েছে — রিফ্রেশ' : "I've verified — Refresh"}
            </button>
            <button
              type="button"
              disabled={verifyBusy}
              onClick={() => void handleResendVerification()}
              className="h-9 px-4 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold disabled:opacity-60 btn-press"
            >
              {t.auth.resendVerification}
            </button>
          </div>
        </div>
      )}

      {isFirebaseAuth && (
        <form
          onSubmit={handleSaveMobile}
          className="bg-white rounded-2xl border border-[#D5D9D9] p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3 shadow-sm"
        >
          <div className="flex items-center gap-2.5 text-sm font-bold text-[#131921]">
            <Phone className="w-4 h-4 text-[#FA8900]" />
            <span>{t.auth.mobile}</span>
          </div>
          <div className="flex items-center gap-2 flex-1 sm:flex-initial">
            <input
              type="tel"
              maxLength={24}
              value={mobileInput}
              onChange={(e) => setMobileInput(e.target.value)}
              placeholder={t.auth.updatePhonePlaceholder}
              className="flex-1 sm:w-60 h-9 px-3 rounded-lg border border-[#D5D9D9] text-xs sm:text-sm tabular-nums"
            />
            <button
              type="submit"
              disabled={savingMobile}
              className="h-9 px-4 rounded-lg bg-[#131921] hover:bg-[#232F3E] text-white text-xs font-bold disabled:opacity-60 btn-press"
            >
              {t.auth.savePhone}
            </button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Saved Addresses */}
        <section className="bg-white rounded-2xl border border-[#D5D9D9] p-6 space-y-4 shadow-sm">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-bold text-[#0F1111] flex items-center gap-2">
              <MapPin className="w-4 h-4 text-[#FA8900]" />
              <span>{t.auth.savedAddresses}</span>
            </h2>
            <button
              type="button"
              onClick={() => setShowAddrForm((v) => !v)}
              className="text-xs font-bold text-[#007185] hover:underline"
            >
              {showAddrForm ? t.auth.cancel : t.auth.addNew}
            </button>
          </div>

          {showAddrForm && (
            <form onSubmit={handleSaveAddress} className="space-y-2.5 p-3.5 rounded-xl bg-[#F9FAFB] border border-[#E5E7EB]">
              <input
                type="text"
                required
                maxLength={40}
                placeholder={lang === 'bn' ? 'লেবেল (বাসা / অফিস)' : 'Label (Home / Office)'}
                value={addrForm.label}
                onChange={(e) => setAddrForm((a) => ({ ...a, label: e.target.value }))}
                className="w-full h-9 px-2.5 rounded border border-[#D5D9D9] text-xs bg-white"
              />
              <input
                type="text"
                required
                maxLength={120}
                placeholder={lang === 'bn' ? 'প্রাপকের নাম' : 'Recipient name'}
                value={addrForm.recipientName}
                onChange={(e) => setAddrForm((a) => ({ ...a, recipientName: e.target.value }))}
                className="w-full h-9 px-2.5 rounded border border-[#D5D9D9] text-xs bg-white"
              />
              <input
                type="tel"
                required
                maxLength={24}
                placeholder={lang === 'bn' ? 'মোবাইল (017XXXXXXXX)' : 'Mobile (017XXXXXXXX)'}
                value={addrForm.mobile}
                onChange={(e) => setAddrForm((a) => ({ ...a, mobile: e.target.value }))}
                className="w-full h-9 px-2.5 rounded border border-[#D5D9D9] text-xs bg-white"
              />
              <select
                value={addrForm.division}
                onChange={(e) => {
                  const div = BANGLADESH_DIVISIONS.find((d) => d.name === e.target.value);
                  setAddrForm((a) => ({
                    ...a,
                    division: e.target.value,
                    district: div?.districts[0] || '',
                  }));
                }}
                className="w-full h-10 px-2.5 rounded border border-[#D5D9D9] text-xs bg-white"
              >
                {BANGLADESH_DIVISIONS.map((d) => (
                  <option key={d.name} value={d.name}>
                    {d.name}
                  </option>
                ))}
              </select>
              <select
                value={addrForm.district}
                onChange={(e) => setAddrForm((a) => ({ ...a, district: e.target.value }))}
                className="w-full h-10 px-2.5 rounded border border-[#D5D9D9] text-xs bg-white"
              >
                {(
                  BANGLADESH_DIVISIONS.find((d) => d.name === addrForm.division)?.districts || []
                ).map((dist) => (
                  <option key={dist} value={dist}>
                    {dist}
                  </option>
                ))}
              </select>
              <input
                type="text"
                required
                maxLength={80}
                placeholder={lang === 'bn' ? 'উপজেলা / থানা' : 'Upazila / Thana'}
                value={addrForm.upazila}
                onChange={(e) => setAddrForm((a) => ({ ...a, upazila: e.target.value }))}
                className="w-full h-10 px-2.5 rounded border border-[#D5D9D9] text-xs bg-white"
              />
              <input
                type="text"
                required
                maxLength={300}
                placeholder={lang === 'bn' ? 'বাসা, রোড, এলাকা' : 'House, road, area'}
                value={addrForm.fullAddress}
                onChange={(e) => setAddrForm((a) => ({ ...a, fullAddress: e.target.value }))}
                className="w-full h-10 px-2.5 rounded border border-[#D5D9D9] text-xs bg-white"
              />
              <button
                type="submit"
                className="w-full h-9 rounded-lg bg-[#FFD814] hover:bg-[#F7CA00] text-[#0F1111] text-xs font-bold btn-press"
              >
                {t.auth.saveAddress}
              </button>
            </form>
          )}

          {savedAddresses.length === 0 ? (
            <p className="text-xs text-[#565959]">{t.auth.noAddresses}</p>
          ) : (
            <div className="space-y-3">
              {savedAddresses.map((addr) => (
                <div key={addr.id} className="p-3 rounded-xl border border-[#D5D9D9] text-xs flex justify-between gap-2">
                  <div>
                    <p className="font-bold text-[#0F1111]">{addr.label} · {addr.recipientName}</p>
                    <p className="text-[#374151] mt-0.5">{addr.fullAddress}</p>
                    <p className="text-[#565959]">{addr.upazila}, {addr.district}, {addr.division}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleDeleteAddress(addr.id)}
                    aria-label={`Delete address ${addr.label}`}
                    className="text-[#9CA3AF] hover:text-[#CC0C39] self-start"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Order History */}
        <section className="lg:col-span-2 bg-white rounded-2xl border border-[#D5D9D9] p-6 space-y-4 shadow-sm">
          <h2 className="font-display text-base font-bold text-[#0F1111] flex items-center gap-2">
            <Package className="w-4 h-4 text-[#FA8900]" />
            <span>{t.auth.orderHistory}</span>
          </h2>
          {loadingAccount ? (
            <p className="text-sm text-[#565959]">{t.auth.loadingOrders}</p>
          ) : ordersError ? (
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800 space-y-3"
            >
              <p className="font-semibold">{ordersError}</p>
              <button
                type="button"
                onClick={() => void loadOrders()}
                className="h-9 px-4 rounded-lg bg-[#131921] hover:bg-[#232F3E] text-white text-xs font-bold btn-press"
              >
                {lang === 'bn' ? 'আবার চেষ্টা করুন' : 'Retry'}
              </button>
            </div>
          ) : orders.length === 0 ? (
            <div className="text-sm text-[#565959] py-6 text-center space-y-3">
              <p>{t.auth.noOrders}</p>
              {isFirebaseAuth && <p className="text-xs text-[#6B7280]">{t.auth.noOrdersGoogleNote}</p>}
              <div className="flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => navigate('/search')}
                  className="h-9 px-5 rounded-lg bg-[#FFD814] hover:bg-[#F7CA00] text-[#0F1111] text-xs font-bold btn-press"
                >
                  {t.auth.startShopping}
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/track-order')}
                  className="h-9 px-5 rounded-lg border border-[#D5D9D9] text-[#131921] text-xs font-bold hover:bg-[#F3F4F6] btn-press"
                >
                  {t.auth.trackOrderBtn}
                </button>
              </div>
            </div>
          ) : (
            <div className="divide-y divide-[#E5E7EB]">
              {orders.map((order) => {
                const isExpanded = expandedOrderId === order.id;
                const displayTotal = order.pricingVerified
                  ? order.verifiedTotal ?? order.total
                  : order.total;
                const accountLang = customerProfile?.preferredLanguage === 'en' ? 'en' : 'bn';
                return (
                  <div key={order.id} className="py-4 space-y-3 text-sm">
                    <div className="flex flex-wrap items-center justify-between gap-4">
                      <div>
                        <p className="font-mono font-bold text-[#131921]">{order.orderNumber}</p>
                        <p className="text-xs text-[#565959]">
                          {new Date(order.createdAt).toLocaleDateString(lang === 'bn' ? 'bn-BD' : 'en-GB')} ·{' '}
                          {lang === 'bn' ? `${order.items.length}টি পণ্য` : `${order.items.length} item(s)`} ·{' '}
                          <span className="font-semibold text-[#007185]">
                            {formatOrderStatusLabel(order.status, lang)}
                          </span>
                          {order.pricingVerified === false && (
                            <span className="ml-1.5 text-[10px] font-bold text-amber-700">
                              {lang === 'bn' ? '(যাচাই সাপেক্ষে)' : '(Estimate pending review)'}
                            </span>
                          )}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-3">
                        <span className="font-bold text-[#B12704] tabular-nums">{formatBDT(displayTotal)}</span>
                        <button
                          type="button"
                          onClick={() => setExpandedOrderId(isExpanded ? null : order.id)}
                          aria-expanded={isExpanded}
                          className="h-8 px-2.5 rounded-lg border border-[#D5D9D9] hover:border-[#007185] text-xs font-bold text-[#131921] inline-flex items-center gap-1"
                        >
                          <span>{lang === 'bn' ? 'বিস্তারিত ও রশিদ' : 'Details & Receipts'}</span>
                          {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                        </button>
                        <button
                          type="button"
                          onClick={() => navigate(`/track-order?order=${encodeURIComponent(order.orderNumber)}`)}
                          className="text-xs font-bold text-[#007185] hover:underline"
                        >
                          {t.nav.trackOrder}
                        </button>
                      </div>
                    </div>

                    {isExpanded && (
                      <div className="pt-3 border-t border-[#F1F5F9] space-y-3 animate-fade-up">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs bg-[#F8FAFC] rounded-xl border border-[#E5E7EB] p-3.5">
                          <div className="space-y-1">
                            <p className="font-bold text-[#131921]">
                              {lang === 'bn' ? 'পণ্যসমূহ' : 'Items'}
                            </p>
                            <ul className="space-y-1.5 text-[#374151]">
                              {order.items.map((it, idx) => (
                                <li key={`${it.productId}-${idx}`} className="flex flex-wrap items-center justify-between gap-2">
                                  <span>
                                    {it.name} {it.variantLabel ? `(${it.variantLabel})` : ''} × {it.quantity}
                                  </span>
                                  <div className="flex items-center gap-2 shrink-0">
                                    <span className="font-semibold tabular-nums">
                                      {formatBDT(it.lineTotal)}
                                    </span>
                                    {order.status === 'Delivered' && it.productId && (
                                      <button
                                        type="button"
                                        onClick={() => navigate(`/product/${it.productId}?review=1`)}
                                        className="h-6 px-2 rounded-md bg-[#FFD814] hover:bg-[#F7CA00] text-[#0F1111] text-[10px] font-extrabold inline-flex items-center gap-1 cursor-pointer"
                                      >
                                        <Star className="w-3 h-3 fill-[#F59E0B] text-[#B45309]" />
                                        <span>{lang === 'bn' ? 'রিভিউ দিন' : 'Review'}</span>
                                      </button>
                                    )}
                                  </div>
                                </li>
                              ))}
                            </ul>
                            {order.status === 'Delivered' && (
                              <div className="pt-2">
                                {(() => {
                                  const existingRet = returnRequests.find((r) => r.orderId === order.id);
                                  if (existingRet) {
                                    return (
                                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-blue-50 border border-blue-200 text-blue-800 text-[11px] font-bold">
                                        <RotateCcw className="w-3 h-3" />
                                        {lang === 'bn'
                                          ? `রিটার্ন অনুরোধ: ${existingRet.status}`
                                          : `Return Request: ${existingRet.status}`}
                                      </span>
                                    );
                                  }
                                  return (
                                    <button
                                      type="button"
                                      onClick={() => setReturnModalOrder(order)}
                                      className="h-7 px-2.5 rounded-lg border border-[#CBD5E1] bg-white hover:bg-slate-50 text-[#0F172A] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                                    >
                                      <RotateCcw className="w-3 h-3 text-[#0B5FD7]" />
                                      <span>
                                        {lang === 'bn' ? 'রিটার্ন / এক্সচেঞ্জ অনুরোধ' : 'Request Return / Exchange'}
                                      </span>
                                    </button>
                                  );
                                })()}
                              </div>
                            )}
                          </div>
                          <div className="space-y-1.5 text-[#374151]">
                            <p className="font-bold text-[#131921]">
                              {lang === 'bn' ? 'ডেলিভারি ঠিকানা' : 'Delivery Address'}
                            </p>
                            <p>
                              {order.address.fullAddress}, {order.address.upazila}, {order.address.district},{' '}
                              {order.address.division}
                            </p>
                            <div className="pt-1 flex flex-wrap items-center gap-2 text-[11px]">
                              <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 font-semibold">
                                {lang === 'bn' ? 'ক্যাশ অন ডেলিভারি (COD)' : 'Cash on Delivery (COD)'} ·{' '}
                                {order.paymentStatus === 'paid'
                                  ? lang === 'bn' ? 'পরিশোধিত' : 'Paid'
                                  : order.paymentStatus === 'refunded'
                                  ? lang === 'bn' ? 'রিফান্ডকৃত' : 'Refunded'
                                  : lang === 'bn' ? 'ডেলিভারিতে প্রদেয়' : 'Pay on Delivery'}
                              </span>
                              <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-semibold">
                                {formatCanonicalStatusLabel(order.status, lang)}
                              </span>
                            </div>
                          </div>
                        </div>

                        {Array.isArray(order.statusHistory) && order.statusHistory.length > 0 && (
                          <div className="rounded-xl border border-[#E5E7EB] bg-white p-3 text-xs space-y-1.5">
                            <p className="font-bold text-[#131921]">
                              {lang === 'bn' ? 'অর্ডার অগ্রগতি' : 'Order Timeline'}
                            </p>
                            <ol className="space-y-1 text-[#475569]">
                              {order.statusHistory
                                .filter((entry) => entry.source !== 'supplier-api')
                                .slice(-5)
                                .map((entry, idx) => (
                                  <li key={`${entry.timestamp}-${idx}`} className="flex flex-wrap items-baseline justify-between gap-2">
                                    <span>
                                      <strong className="text-[#0F172A]">
                                        {formatCanonicalStatusLabel(entry.status, lang)}
                                      </strong>
                                      {entry.note ? ` — ${entry.note}` : ''}
                                    </span>
                                    <span className="text-[10px] text-[#64748B] shrink-0">
                                      {new Date(entry.timestamp).toLocaleString(lang === 'bn' ? 'bn-BD' : 'en-GB')}
                                    </span>
                                  </li>
                                ))}
                            </ol>
                          </div>
                        )}

                        <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-[11px] text-[#475569] flex flex-wrap items-center justify-between gap-2">
                          <span>
                            {canCustomerCancelOrder(order.status)
                              ? lang === 'bn'
                                ? 'এই অর্ডারটি ডিসপ্যাচের আগে বাতিলের অনুরোধ করা যাবে — সহায়তার জন্য অর্ডার নম্বরসহ যোগাযোগ করুন।'
                                : 'Eligible for cancellation before dispatch — contact support with your order number.'
                              : lang === 'bn'
                              ? 'অর্ডারটি প্রক্রিয়াকরণে বা পরবর্তী ধাপে আছে। যেকোনো সহায়তার জন্য অর্ডার ট্র্যাকিং বা সাপোর্টে যোগাযোগ করুন।'
                              : 'Order has progressed past pre-dispatch cancellation. Check Order Tracking or contact support for help.'}
                          </span>
                        </div>

                        <OrderReceiptsPanel
                          order={order}
                          uiLang={lang}
                          preferredAccountLang={accountLang}
                          onToast={showToast}
                        />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
      {returnModalOrder && (
        <ReturnRequestModal
          order={returnModalOrder}
          lang={lang}
          onClose={() => setReturnModalOrder(null)}
          onSubmitted={(req) => setReturnRequests((prev) => [req, ...prev.filter((r) => r.id !== req.id)])}
          showToast={showToast}
        />
      )}
    </main>
  );
};
