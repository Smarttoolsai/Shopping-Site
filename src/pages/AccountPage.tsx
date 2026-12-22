import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  Globe,
  Lock,
  LogOut,
  Mail,
  MapPin,
  Package,
  Phone,
  ShieldCheck,
  Trash2,
  Truck,
  User,
} from 'lucide-react';
import { usePageSeo, useStore } from '../context/StoreContext';
import { useLanguage } from '../context/LanguageContext';
import { BrandLogo } from '../components/BrandLogo';
import { apiRequest } from '../utils/api';
import { formatBDT } from '../utils/commerce';
import { BANGLADESH_DIVISIONS } from '../config/bangladeshLocations';
import { SITE_CONFIG } from '../config/siteConfig';
import type { CustomerAddressBookEntry, CustomerProfile, Order } from '../types/commerce';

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
    saveCustomerFirebaseAddress,
    deleteCustomerFirebaseAddress,
    saveCustomerFirebaseMobile,
    logoutCustomer,
    navigate,
    showToast,
  } = useStore();
  const { lang, toggleLang, t } = useLanguage();

  const [authMode, setAuthMode] = useState<'login' | 'register'>(initialMode);
  const [showPassword, setShowPassword] = useState(false);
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
    'Sign in or register for a BazarMart BD customer account to manage addresses and track orders.'
  );

  const [form, setForm] = useState({ fullName: '', mobile: '', email: '', password: '' });
  const [authError, setAuthError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [orders, setOrders] = useState<Order[]>([]);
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

  useEffect(() => {
    if (customerProfile?.mobile) {
      setMobileInput(customerProfile.mobile);
    }
  }, [customerProfile?.mobile]);

  useEffect(() => {
    if (!customerToken || isFirebaseAuth) {
      setOrders([]);
      return;
    }
    setLoadingAccount(true);
    apiRequest<{ profile: CustomerProfile; orders: Order[] }>('/api/account/me', {}, customerToken)
      .then((res) => {
        setCustomerSession(customerToken, res.profile);
        setOrders(res.orders);
      })
      .catch(() => {
        logoutCustomer();
      })
      .finally(() => setLoadingAccount(false));
  }, [customerToken, isFirebaseAuth]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleGoogleSignIn = async () => {
    setAuthError(null);
    setGoogleBusy(true);
    try {
      const profile = await signInWithGoogle();
      showToast(
        lang === 'bn'
          ? `স্বাগতম, ${profile.fullName}!`
          : `Welcome, ${profile.fullName}!`,
        'success'
      );
      navigate('/account', { replace: true });
    } catch (err) {
      const code =
        err && typeof err === 'object' && 'code' in err
          ? String((err as { code: string }).code)
          : '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        return;
      }
      const msg =
        code === 'auth/popup-blocked'
          ? lang === 'bn'
            ? 'ব্রাউজার পপআপ ব্লক করেছে। অনুগ্রহ করে পপআপ Allow করে আবার চেষ্টা করুন।'
            : 'Popup was blocked by the browser. Please allow popups and try again.'
          : lang === 'bn'
          ? 'Google লগইন সম্পন্ন করা যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।'
          : 'Could not complete Google Sign-In. Please try again.';
      setAuthError(msg);
    } finally {
      setGoogleBusy(false);
    }
  };

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setSubmitting(true);
    try {
      const endpoint = authMode === 'login' ? '/api/auth/login' : '/api/auth/register';
      const payload =
        authMode === 'login'
          ? { email: form.email, password: form.password }
          : form;
      const res = await apiRequest<{ token: string; profile: CustomerProfile }>(endpoint, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setCustomerSession(res.token, res.profile);
      showToast(
        lang === 'bn'
          ? authMode === 'login'
            ? `স্বাগতম, ${res.profile.fullName}!`
            : 'অ্যাকাউন্ট সফলভাবে তৈরি হয়েছে!'
          : authMode === 'login'
          ? `Welcome back, ${res.profile.fullName}!`
          : 'Account created successfully!',
        'success'
      );
      navigate('/account', { replace: true });
    } catch (err) {
      const msg =
        err && typeof err === 'object' && 'message' in err
          ? String((err as { message: string }).message)
          : 'Authentication failed.';
      setAuthError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveMobile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isFirebaseAuth || !mobileInput.trim()) return;
    setSavingMobile(true);
    try {
      await saveCustomerFirebaseMobile(mobileInput.trim());
      showToast(t.auth.phoneUpdated, 'success');
    } catch {
      showToast(lang === 'bn' ? 'মোবাইল নম্বর সেভ হয়নি।' : 'Could not update mobile number.', 'error');
    } finally {
      setSavingMobile(false);
    }
  };

  const handleSaveAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerProfile) return;
    try {
      if (isFirebaseAuth) {
        await saveCustomerFirebaseAddress(addrForm);
      } else if (customerToken) {
        const res = await apiRequest<{ savedAddresses: CustomerAddressBookEntry[] }>(
          '/api/account/addresses',
          { method: 'POST', body: JSON.stringify(addrForm) },
          customerToken
        );
        setCustomerSession(customerToken, { ...customerProfile, savedAddresses: res.savedAddresses });
      }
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
      const msg =
        err && typeof err === 'object' && 'message' in err
          ? String((err as { message: string }).message)
          : 'Failed to save address.';
      showToast(msg, 'error');
    }
  };

  const handleDeleteAddress = async (id: string) => {
    if (!customerProfile) return;
    try {
      if (isFirebaseAuth) {
        await deleteCustomerFirebaseAddress(id);
      } else if (customerToken) {
        const res = await apiRequest<{ savedAddresses: CustomerAddressBookEntry[] }>(
          `/api/account/addresses/${id}`,
          { method: 'DELETE' },
          customerToken
        );
        setCustomerSession(customerToken, { ...customerProfile, savedAddresses: res.savedAddresses });
      }
    } catch {
      showToast(lang === 'bn' ? 'ঠিকানা মুছা যায়নি।' : 'Could not remove address.', 'error');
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
                <BrandLogo variant="light" />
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
          <section className="lg:col-span-7 p-4 sm:p-6 lg:p-7 flex flex-col justify-center gap-2.5 sm:gap-3.5">
            {/* Compact Top Row: Mobile Logo + Language Toggle + Back */}
            <div className="flex items-center justify-between gap-2">
              <div className="lg:hidden">
                <button
                  type="button"
                  onClick={() => navigate('/')}
                  aria-label="Return to BazarMart BD Home"
                  className="inline-flex items-center btn-press"
                >
                  <BrandLogo variant="dark" compact />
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
              <span className="px-2.5 text-[11px] font-medium text-[#6B7280]">{t.auth.orEmail}</span>
              <div className="flex-1 border-t border-[#E5E7EB]" />
            </div>

            {authError && (
              <div
                role="alert"
                className="bg-red-50 border border-red-200 text-red-700 rounded-lg px-3 py-1.5 text-[11px] sm:text-xs font-semibold leading-snug animate-fade-up"
              >
                {authError}
              </div>
            )}

            <form onSubmit={handleAuth} className="space-y-2.5 sm:space-y-3">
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

              <div>
                <label htmlFor="acc-pass" className="block text-[11px] sm:text-xs font-bold text-[#0F1111] mb-1">
                  {t.auth.password}
                </label>
                <div className="relative">
                  <Lock className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#6B7280] absolute left-2.5 sm:left-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="acc-pass"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={6}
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
              </div>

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

  const displayName =
    customerProfile?.fullName || firebaseUser?.displayName || firebaseUser?.email?.split('@')[0] || 'Customer';
  const displayEmail = customerProfile?.email || firebaseUser?.email || '';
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
                  {t.auth.googleConnectedBadge}
                </span>
              )}
            </div>
            <p className="text-xs text-[#565959]">
              {displayEmail}
              {customerProfile?.mobile ? ` · ${customerProfile.mobile}` : ''}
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
                placeholder="Label (Home / Office)"
                value={addrForm.label}
                onChange={(e) => setAddrForm((a) => ({ ...a, label: e.target.value }))}
                className="w-full h-9 px-2.5 rounded border border-[#D5D9D9] text-xs bg-white"
              />
              <input
                type="text"
                required
                maxLength={120}
                placeholder="Recipient name"
                value={addrForm.recipientName}
                onChange={(e) => setAddrForm((a) => ({ ...a, recipientName: e.target.value }))}
                className="w-full h-9 px-2.5 rounded border border-[#D5D9D9] text-xs bg-white"
              />
              <input
                type="tel"
                required
                maxLength={24}
                placeholder="Mobile (017XXXXXXXX)"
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
                className="w-full h-9 px-2 rounded border border-[#D5D9D9] text-xs bg-white"
              >
                {BANGLADESH_DIVISIONS.map((d) => (
                  <option key={d.name} value={d.name}>
                    {d.name}
                  </option>
                ))}
              </select>
              <input
                type="text"
                required
                maxLength={80}
                placeholder="Upazila / Thana"
                value={addrForm.upazila}
                onChange={(e) => setAddrForm((a) => ({ ...a, upazila: e.target.value }))}
                className="w-full h-9 px-2.5 rounded border border-[#D5D9D9] text-xs bg-white"
              />
              <input
                type="text"
                required
                maxLength={300}
                placeholder="House, road, area"
                value={addrForm.fullAddress}
                onChange={(e) => setAddrForm((a) => ({ ...a, fullAddress: e.target.value }))}
                className="w-full h-9 px-2.5 rounded border border-[#D5D9D9] text-xs bg-white"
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
              {orders.map((order) => (
                <div key={order.id} className="py-4 flex flex-wrap items-center justify-between gap-4 text-sm">
                  <div>
                    <p className="font-mono font-bold text-[#131921]">{order.orderNumber}</p>
                    <p className="text-xs text-[#565959]">
                      {new Date(order.createdAt).toLocaleDateString()} · {order.items.length} item(s) · {order.status}
                    </p>
                  </div>
                  <div className="flex items-center gap-4">
                    <span className="font-bold text-[#B12704] tabular-nums">{formatBDT(order.total)}</span>
                    <button
                      type="button"
                      onClick={() => navigate(`/track-order?order=${encodeURIComponent(order.orderNumber)}`)}
                      className="text-xs font-bold text-[#007185] hover:underline"
                    >
                      {t.nav.trackOrder}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </main>
  );
};
