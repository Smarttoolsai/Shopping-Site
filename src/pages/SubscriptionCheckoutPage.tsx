import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  MapPin,
  Phone,
  ShieldCheck,
  Smartphone,
  Wallet,
} from 'lucide-react';
import { usePageSeo, useStore } from '../context/StoreContext';
import { useLanguage } from '../context/LanguageContext';
import { BANGLADESH_DIVISIONS } from '../config/bangladeshLocations';
import {
  CRYPTO_COIN_OPTIONS,
  SUBSCRIPTION_PLANS,
  estimateCryptoFromBdt,
  estimateUsdFromBdt,
  getSubscriptionPlanById,
  type CardBrandPreference,
  type CryptoAssetSymbol,
  type CryptoNetwork,
  type SubscriptionPaymentMethodId,
  type SubscriptionPlanId,
} from '../config/subscriptionPlans';
import {
  generateSubscriptionReference,
  initiateSubscriptionPayment,
  PAYMENT_GATEWAY_REGISTRY,
  type SubscriptionPaymentIntentResult,
} from '../services/subscriptionPaymentGateway';
import { useSubscriptionState } from '../utils/subscriptionStore';
import { formatBDT, isValidBangladeshMobile, normalizeBangladeshMobile } from '../utils/commerce';
import { buildWhatsAppUrl } from '../config/siteConfig';
import { SocialIcon } from '../components/SocialIcons';
import {
  BinancePayLogo,
  BkashLogo,
  CryptoCoinIcon,
  MastercardLogo,
  NagadLogo,
  RocketLogo,
  VisaLogo,
} from '../components/PaymentMethodLogos';

type CheckoutStep = 'address' | 'payment' | 'submitted';

export const SubscriptionCheckoutPage: React.FC = () => {
  const {
    searchParams,
    navigate,
    firebaseUser,
    isEmailVerified,
    customerProfile,
    saveCustomerFirebaseAddress,
    showToast,
  } = useStore();
  const { lang } = useLanguage();
  const isBn = lang === 'bn';
  const { saveSubscription } = useSubscriptionState(firebaseUser?.uid);

  const initialPlanId = searchParams.get('plan');
  const [selectedPlanId, setSelectedPlanId] = useState<SubscriptionPlanId>(
    () => getSubscriptionPlanById(initialPlanId).id
  );
  const selectedPlan = useMemo(
    () => getSubscriptionPlanById(selectedPlanId),
    [selectedPlanId]
  );

  usePageSeo(
    isBn
      ? `সাবস্ক্রিপশন চেকআউট — ${selectedPlan.nameBn}`
      : `Subscription Checkout — ${selectedPlan.nameEn}`,
    isBn
      ? 'ঠিকানা যাচাই করুন এবং বিকাশ, নগদ, রকেট, ভিসা/মাস্টারকার্ড অথবা ক্রিপ্টো পেমেন্ট সিলেক্ট করুন।'
      : 'Confirm your billing address and select bKash, Nagad, Rocket, Visa/Mastercard, or Crypto payment.',
    { canonicalPath: '/subscription/checkout', robots: 'noindex, follow' }
  );

  const savedAddresses = customerProfile?.savedAddresses || [];
  const accountMobile = (customerProfile?.mobile || '').trim();
  const hasAccountMobile = isValidBangladeshMobile(accountMobile);

  const [step, setStep] = useState<CheckoutStep>('address');
  const [selectedSavedAddressId, setSelectedSavedAddressId] = useState<string>('');
  const [didAutoFill, setDidAutoFill] = useState(false);

  // Step 1 Billing fields
  const [legalName, setLegalName] = useState('');
  const [division, setDivision] = useState('Dhaka');
  const [district, setDistrict] = useState('Dhaka');
  const [thana, setThana] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [fullAddress, setFullAddress] = useState('');
  const [useAnotherPhone, setUseAnotherPhone] = useState(false);
  const [customMobile, setCustomMobile] = useState('');
  const [saveAddressToAccount, setSaveAddressToAccount] = useState(false);
  const [formError, setFormError] = useState('');

  // Step 2 Payment fields
  const [paymentMethod, setPaymentMethod] = useState<SubscriptionPaymentMethodId>('bkash');
  const [cardBrand, setCardBrand] = useState<CardBrandPreference>('any');
  const [cryptoAsset, setCryptoAsset] = useState<CryptoAssetSymbol>('USDT');
  const [cryptoNetwork, setCryptoNetwork] = useState<CryptoNetwork>('TRC20');
  const [payerWalletRef, setPayerWalletRef] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Step 3 Confirmation
  const [paymentResult, setPaymentResult] = useState<SubscriptionPaymentIntentResult | null>(null);
  const [copiedRef, setCopiedRef] = useState(false);

  // Auto-fill from saved profile & address book when available
  useEffect(() => {
    if (didAutoFill || !customerProfile) return;
    const primaryAddr = savedAddresses[0];
    if (primaryAddr) {
      setSelectedSavedAddressId(primaryAddr.id);
      setLegalName(primaryAddr.recipientName || customerProfile.fullName || '');
      setDivision(primaryAddr.division || 'Dhaka');
      setDistrict(primaryAddr.district || 'Dhaka');
      setThana(primaryAddr.upazila || '');
      setFullAddress(primaryAddr.fullAddress || '');
      if (primaryAddr.mobile && !hasAccountMobile) {
        setCustomMobile(primaryAddr.mobile);
      }
      setDidAutoFill(true);
    } else if (customerProfile.fullName) {
      setLegalName(customerProfile.fullName);
      setDidAutoFill(true);
    }
  }, [customerProfile, savedAddresses, hasAccountMobile, didAutoFill]);

  const applySavedAddress = (addrId: string) => {
    const found = savedAddresses.find((a) => a.id === addrId);
    if (!found) return;
    setSelectedSavedAddressId(found.id);
    setLegalName(found.recipientName || customerProfile?.fullName || '');
    setDivision(found.division || 'Dhaka');
    setDistrict(found.district || 'Dhaka');
    setThana(found.upazila || '');
    setFullAddress(found.fullAddress || '');
    if (found.mobile && found.mobile !== accountMobile) {
      setUseAnotherPhone(true);
      setCustomMobile(found.mobile);
    } else {
      setUseAnotherPhone(false);
    }
    setFormError('');
  };

  const currentDivisionObj = useMemo(
    () =>
      BANGLADESH_DIVISIONS.find((d) => d.name === division) || BANGLADESH_DIVISIONS[0],
    [division]
  );

  useEffect(() => {
    if (!currentDivisionObj.districts.includes(district)) {
      setDistrict(currentDivisionObj.districts[0] || '');
    }
  }, [currentDivisionObj, district]);

  const activeCoinObj = useMemo(
    () => CRYPTO_COIN_OPTIONS.find((c) => c.symbol === cryptoAsset) || CRYPTO_COIN_OPTIONS[0],
    [cryptoAsset]
  );

  const handleSelectCoin = (symbol: CryptoAssetSymbol) => {
    setCryptoAsset(symbol);
    const meta = CRYPTO_COIN_OPTIONS.find((c) => c.symbol === symbol);
    if (meta) setCryptoNetwork(meta.defaultNetwork);
  };

  const effectiveMobile = useAnotherPhone || !hasAccountMobile ? customMobile : accountMobile;
  const approxUsd = estimateUsdFromBdt(selectedPlan.totalPriceBdt);
  const approxCryptoAmount = estimateCryptoFromBdt(selectedPlan.totalPriceBdt, cryptoAsset);
  const isCryptoMethod =
    paymentMethod === 'binance_pay' || paymentMethod === 'crypto_wallet';

  const handleNextToPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    const cleanName = legalName.trim();
    const cleanThana = thana.trim();
    const cleanZip = postalCode.trim();
    const cleanAddr = fullAddress.trim();
    const normalizedMobile = normalizeBangladeshMobile(effectiveMobile);

    if (cleanName.length < 2) {
      setFormError(
        isBn ? 'আপনার পুরো আইনি নাম (Legal Name) লিখুন।' : 'Please enter your full legal name.'
      );
      return;
    }
    if (!division || !district) {
      setFormError(
        isBn ? 'বিভাগ ও জেলা নির্বাচন করুন।' : 'Please select your division and district.'
      );
      return;
    }
    if (cleanThana.length < 2) {
      setFormError(
        isBn ? 'থানা / উপজেলার নাম লিখুন।' : 'Please enter your thana / upazila.'
      );
      return;
    }
    if (!/^[0-9]{4,6}$/.test(cleanZip)) {
      setFormError(
        isBn
          ? 'সঠিক পোস্টাল / জিপ কোড লিখুন (যেমন: 1212)।'
          : 'Please enter a valid postal / zip code (e.g. 1212).'
      );
      return;
    }
    if (cleanAddr.length < 6) {
      setFormError(
        isBn ? 'সম্পূর্ণ ঠিকানা লিখুন (বাসা, রোড, এলাকা)।' : 'Please enter your full street address.'
      );
      return;
    }
    if (!isValidBangladeshMobile(normalizedMobile)) {
      setFormError(
        isBn
          ? 'সঠিক বাংলাদেশি মোবাইল নাম্বার লিখুন (01XXXXXXXXX)।'
          : 'Please enter a valid Bangladesh mobile number (01XXXXXXXXX).'
      );
      return;
    }

    // Optionally save new address to verified Firebase profile
    if (
      saveAddressToAccount &&
      firebaseUser &&
      isEmailVerified &&
      !savedAddresses.some(
        (a) =>
          a.fullAddress.trim().toLowerCase() === cleanAddr.toLowerCase() &&
          a.upazila.trim().toLowerCase() === cleanThana.toLowerCase()
      )
    ) {
      void saveCustomerFirebaseAddress({
        label: 'Subscription Billing',
        recipientName: cleanName,
        mobile: normalizedMobile,
        division,
        district,
        upazila: cleanThana,
        fullAddress: `${cleanAddr} (ZIP: ${cleanZip})`.slice(0, 300),
      }).catch(() => undefined);
    }

    setStep('payment');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleProceedPayment = async () => {
    setSubmitting(true);
    setFormError('');
    try {
      const normalizedMobile = normalizeBangladeshMobile(effectiveMobile);
      const referenceId = generateSubscriptionReference(selectedPlan.id);
      const billing = {
        legalName: legalName.trim(),
        mobile: normalizedMobile,
        usedAccountMobile: hasAccountMobile && !useAnotherPhone,
        division,
        district,
        thana: thana.trim(),
        postalCode: postalCode.trim(),
        fullAddress: fullAddress.trim(),
      };
      const payment = {
        method: paymentMethod,
        ...(paymentMethod === 'card' ? { cardBrand } : {}),
        ...(isCryptoMethod
          ? {
              cryptoAsset,
              cryptoNetwork,
              payerWalletRef: payerWalletRef.trim() || undefined,
            }
          : {}),
      };

      const result = await initiateSubscriptionPayment({
        referenceId,
        userId: firebaseUser?.uid || 'guest',
        planId: selectedPlan.id,
        amountBdt: selectedPlan.totalPriceBdt,
        estimatedUsd: approxUsd,
        billing,
        payment,
        callbackUrl: `${window.location.origin}/subscription`,
        createdAt: new Date().toISOString(),
      });

      saveSubscription({
        status: result.status,
        planId: selectedPlan.id,
        referenceId: result.referenceId,
        paymentMethod,
        paymentSelection: payment,
        billing,
        amountBdt: selectedPlan.totalPriceBdt,
        requestedAt: new Date().toISOString(),
        gatewayMessageEn: result.messageEn,
        gatewayMessageBn: result.messageBn,
      });

      setPaymentResult(result);
      setStep('submitted');
      showToast(
        isBn
          ? `সাবস্ক্রিপশন রিকোয়েস্ট সংরক্ষিত হয়েছে (${result.referenceId})`
          : `Subscription request saved (${result.referenceId})`,
        'success'
      );
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not initiate payment request.';
      setFormError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyRef = () => {
    if (!paymentResult?.referenceId) return;
    navigator.clipboard?.writeText(paymentResult.referenceId).then(() => {
      setCopiedRef(true);
      window.setTimeout(() => setCopiedRef(false), 1800);
    });
  };

  const buildActivationWhatsAppUrl = () => {
    const methodLabel = PAYMENT_GATEWAY_REGISTRY[paymentMethod].displayName;
    const extraCrypto = isCryptoMethod
      ? `\n• Crypto: ${approxCryptoAmount} ${cryptoAsset} (${cryptoNetwork})${
          payerWalletRef.trim() ? `\n• Wallet/ID: ${payerWalletRef.trim()}` : ''
        }`
      : paymentMethod === 'card'
      ? `\n• Card Preference: ${cardBrand.toUpperCase()}`
      : '';
    const msg = `আসসালামু আলাইকুম! আমি BazarMart BD সাবস্ক্রিপশন অ্যাক্টিভ করতে চাই।\n• Reference: ${
      paymentResult?.referenceId || ''
    }\n• Plan: ${selectedPlan.nameEn} (${selectedPlan.durationLabelEn})\n• Amount: ৳${
      selectedPlan.totalPriceBdt
    } (~$${approxUsd.toFixed(2)})\n• Payment Method: ${methodLabel}${extraCrypto}\n• Name: ${legalName.trim()}\n• Mobile: ${normalizeBangladeshMobile(
      effectiveMobile
    )}\n• Address: ${fullAddress.trim()}, ${thana.trim()}, ${district}, ${division} - ${postalCode.trim()}`;
    return buildWhatsAppUrl(msg);
  };

  const inputClass =
    'w-full h-11 px-3.5 rounded-xl bg-white dark:bg-[#0B1220] border border-[#CBD5E1] dark:border-white/15 text-sm text-[#0B192C] dark:text-[#F1F5F9] placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#0B5FD7] transition-shadow';

  return (
    <div className="min-h-screen bg-[#F3F6FB] dark:bg-[#070D19] text-[#0B192C] dark:text-[#F1F5F9] py-6 sm:py-10 px-4 sm:px-6 lg:px-8">
      <div className="max-w-[1120px] mx-auto space-y-6">
        {/* Top Back Link & Step Indicator */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => navigate('/subscription')}
            className="inline-flex items-center gap-1.5 text-sm font-bold text-[#0B5FD7] dark:text-[#60A5FA] hover:underline cursor-pointer w-fit"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{isBn ? 'সব প্ল্যানে ফিরে যান' : 'Back to Plans'}</span>
          </button>

          <ol className="flex items-center gap-2 sm:gap-3 text-xs font-bold">
            <li
              className={`inline-flex items-center gap-1.5 ${
                step === 'address'
                  ? 'text-[#0B5FD7] dark:text-[#60A5FA]'
                  : 'text-[#047857] dark:text-[#34D399]'
              }`}
            >
              <span
                className={`w-6 h-6 rounded-full inline-flex items-center justify-center text-[11px] ${
                  step === 'address'
                    ? 'bg-[#0B5FD7] text-white'
                    : 'bg-[#059669] text-white'
                }`}
              >
                {step === 'address' ? '1' : <Check className="w-3.5 h-3.5" />}
              </span>
              <span>{isBn ? 'ঠিকানা ও মোবাইল' : 'Address & Phone'}</span>
            </li>
            <span className="text-[#94A3B8]">→</span>
            <li
              className={`inline-flex items-center gap-1.5 ${
                step === 'payment'
                  ? 'text-[#0B5FD7] dark:text-[#60A5FA]'
                  : step === 'submitted'
                  ? 'text-[#047857] dark:text-[#34D399]'
                  : 'text-[#64748B] dark:text-[#94A3B8]'
              }`}
            >
              <span
                className={`w-6 h-6 rounded-full inline-flex items-center justify-center text-[11px] ${
                  step === 'payment'
                    ? 'bg-[#0B5FD7] text-white'
                    : step === 'submitted'
                    ? 'bg-[#059669] text-white'
                    : 'bg-[#CBD5E1] dark:bg-white/15 text-[#334155] dark:text-[#CBD5E1]'
                }`}
              >
                {step === 'submitted' ? <Check className="w-3.5 h-3.5" /> : '2'}
              </span>
              <span>{isBn ? 'পেমেন্ট গেটওয়ে' : 'Payment'}</span>
            </li>
            <span className="text-[#94A3B8]">→</span>
            <li
              className={`inline-flex items-center gap-1.5 ${
                step === 'submitted'
                  ? 'text-[#0B5FD7] dark:text-[#60A5FA]'
                  : 'text-[#64748B] dark:text-[#94A3B8]'
              }`}
            >
              <span
                className={`w-6 h-6 rounded-full inline-flex items-center justify-center text-[11px] ${
                  step === 'submitted'
                    ? 'bg-[#0B5FD7] text-white'
                    : 'bg-[#CBD5E1] dark:bg-white/15 text-[#334155] dark:text-[#CBD5E1]'
                }`}
              >
                3
              </span>
              <span>{isBn ? 'সম্পন্ন' : 'Confirm'}</span>
            </li>
          </ol>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Primary Column */}
          <div className="lg:col-span-8">
            {/* STEP 1: ADDRESS & PHONE */}
            {step === 'address' && (
              <form
                onSubmit={handleNextToPayment}
                className="rounded-3xl bg-white dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-white/10 p-5 sm:p-7 space-y-6 shadow-sm"
              >
                <div className="space-y-1">
                  <h1 className="font-display text-xl sm:text-2xl font-extrabold flex items-center gap-2">
                    <MapPin className="w-5 h-5 text-[#0B5FD7] dark:text-[#60A5FA]" />
                    <span>
                      {isBn
                        ? 'বিলিং ঠিকানা ও মোবাইল নাম্বার'
                        : 'Billing Address & Mobile Verification'}
                    </span>
                  </h1>
                  <p className="text-xs sm:text-sm text-[#475569] dark:text-[#94A3B8]">
                    {isBn
                      ? 'আপনার অ্যাকাউন্টে আগে থেকে ঠিকানা বা মোবাইল নাম্বার সংরক্ষিত থাকলে স্বয়ংক্রিয়ভাবে পূরণ হয়ে যাবে।'
                      : 'Saved account details are auto-filled automatically. You can update them or use another phone number anytime.'}
                  </p>
                </div>

                {/* Saved Address Auto-Picker */}
                {savedAddresses.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-xs font-bold text-[#334155] dark:text-[#CBD5E1]">
                      {isBn ? 'সংরক্ষিত ঠিকানা থেকে বেছে নিন:' : 'Use a saved address:'}
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {savedAddresses.map((addr) => {
                        const active = selectedSavedAddressId === addr.id;
                        return (
                          <button
                            key={addr.id}
                            type="button"
                            onClick={() => applySavedAddress(addr.id)}
                            className={`text-left p-3 rounded-xl border transition-colors cursor-pointer ${
                              active
                                ? 'border-[#0B5FD7] bg-[#EFF6FF] dark:bg-[#0B5FD7]/20'
                                : 'border-[#E2E8F0] dark:border-white/10 hover:border-[#94A3B8]'
                            }`}
                          >
                            <p className="text-xs font-extrabold">{addr.label} · {addr.recipientName}</p>
                            <p className="text-[11px] text-[#475569] dark:text-[#94A3B8] truncate mt-0.5">
                              {addr.fullAddress}, {addr.upazila}, {addr.district}
                            </p>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {!customerProfile && (
                  <div className="rounded-xl bg-[#EFF6FF] dark:bg-[#0B5FD7]/15 border border-[#BFDBFE] dark:border-[#60A5FA]/30 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                    <span className="text-[#1E3A8A] dark:text-[#BFDBFE]">
                      {isBn
                        ? 'অ্যাকাউন্টে লগইন করলে আপনার ঠিকানা ও মোবাইল নাম্বার অটো-ফিলাপ হয়ে যাবে।'
                        : 'Sign in to auto-fill your saved address and account phone number.'}
                    </span>
                    <button
                      type="button"
                      onClick={() => navigate('/login')}
                      className="font-extrabold text-[#0B5FD7] dark:text-[#93C5FD] underline cursor-pointer shrink-0 w-fit"
                    >
                      {isBn ? 'সাইন ইন করুন' : 'Sign In'}
                    </button>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-bold mb-1.5" htmlFor="sub-legal-name">
                      {isBn ? 'পুরো আইনি নাম (Legal Name) *' : 'Full Legal Name *'}
                    </label>
                    <input
                      id="sub-legal-name"
                      type="text"
                      value={legalName}
                      onChange={(e) => setLegalName(e.target.value)}
                      placeholder={isBn ? 'যেমন: মোঃ তানভীর আহমেদ' : 'e.g. Tanvir Ahmed'}
                      className={inputClass}
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold mb-1.5" htmlFor="sub-division">
                      {isBn ? 'বিভাগ (Division) *' : 'Division *'}
                    </label>
                    <select
                      id="sub-division"
                      value={division}
                      onChange={(e) => setDivision(e.target.value)}
                      className={inputClass}
                    >
                      {BANGLADESH_DIVISIONS.map((d) => (
                        <option key={d.name} value={d.name}>
                          {d.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold mb-1.5" htmlFor="sub-district">
                      {isBn ? 'জেলা (District) *' : 'District *'}
                    </label>
                    <select
                      id="sub-district"
                      value={district}
                      onChange={(e) => setDistrict(e.target.value)}
                      className={inputClass}
                    >
                      {currentDivisionObj.districts.map((dist) => (
                        <option key={dist} value={dist}>
                          {dist}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold mb-1.5" htmlFor="sub-thana">
                      {isBn ? 'থানা / উপজেলা *' : 'Thana / Upazila *'}
                    </label>
                    <input
                      id="sub-thana"
                      type="text"
                      value={thana}
                      onChange={(e) => setThana(e.target.value)}
                      placeholder={isBn ? 'যেমন: মিরপুর / ধানমন্ডি' : 'e.g. Mirpur / Dhanmondi'}
                      className={inputClass}
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold mb-1.5" htmlFor="sub-zip">
                      {isBn ? 'জিপ / পোস্টাল কোড *' : 'Postal / Zip Code *'}
                    </label>
                    <input
                      id="sub-zip"
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      value={postalCode}
                      onChange={(e) => setPostalCode(e.target.value.replace(/[^0-9]/g, ''))}
                      placeholder="1212"
                      className={`${inputClass} tabular-nums`}
                      required
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-xs font-bold mb-1.5" htmlFor="sub-full-addr">
                      {isBn ? 'পূর্ণ ঠিকানা (বাসা, রোড, এলাকা) *' : 'Full Street Address *'}
                    </label>
                    <textarea
                      id="sub-full-addr"
                      rows={2}
                      value={fullAddress}
                      onChange={(e) => setFullAddress(e.target.value)}
                      placeholder={
                        isBn
                          ? 'বাসা নং, রোড নং, ফ্ল্যাট/এলাকার নাম লিখুন'
                          : 'House, Road, Flat, Area landmark'
                      }
                      className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-[#0B1220] border border-[#CBD5E1] dark:border-white/15 text-sm text-[#0B192C] dark:text-[#F1F5F9] placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#0B5FD7]"
                      required
                    />
                  </div>
                </div>

                {/* Smart Account Phone vs Another Number */}
                <div className="rounded-2xl bg-[#F8FAFC] dark:bg-[#131E33] border border-[#E2E8F0] dark:border-white/10 p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="text-xs font-extrabold flex items-center gap-1.5">
                      <Phone className="w-4 h-4 text-[#0B5FD7] dark:text-[#60A5FA]" />
                      <span>{isBn ? 'মোবাইল নাম্বার *' : 'Mobile Number *'}</span>
                    </span>
                    {hasAccountMobile && (
                      <button
                        type="button"
                        onClick={() => {
                          setUseAnotherPhone((v) => !v);
                          setFormError('');
                        }}
                        className="text-xs font-bold text-[#0B5FD7] dark:text-[#60A5FA] hover:underline cursor-pointer"
                      >
                        {useAnotherPhone
                          ? isBn
                            ? 'অ্যাকাউন্টের নাম্বার ব্যবহার করুন'
                            : 'Use account phone number'
                          : isBn
                          ? 'অন্য ফোন নাম্বার ব্যবহার করুন'
                          : 'Use another phone number'}
                      </button>
                    )}
                  </div>

                  {hasAccountMobile && !useAnotherPhone ? (
                    <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-white dark:bg-[#0B1220] border border-[#A7F3D0] dark:border-emerald-500/30">
                      <div className="flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-[#059669] dark:text-[#34D399] shrink-0" />
                        <span className="text-sm font-extrabold tabular-nums">
                          {accountMobile}
                        </span>
                      </div>
                      <span className="text-[11px] font-semibold text-[#047857] dark:text-[#34D399]">
                        {isBn ? 'অ্যাকাউন্ট থেকে অটো-ফিল্ড' : 'Auto-filled from account'}
                      </span>
                    </div>
                  ) : (
                    <input
                      type="tel"
                      inputMode="tel"
                      value={customMobile}
                      onChange={(e) => setCustomMobile(e.target.value)}
                      placeholder="01XXXXXXXXX"
                      className={`${inputClass} tabular-nums`}
                      required
                    />
                  )}
                </div>

                {firebaseUser && isEmailVerified && (
                  <label className="flex items-center gap-2.5 text-xs text-[#334155] dark:text-[#CBD5E1] cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={saveAddressToAccount}
                      onChange={(e) => setSaveAddressToAccount(e.target.checked)}
                      className="w-4 h-4 rounded accent-[#0B5FD7]"
                    />
                    <span>
                      {isBn
                        ? 'এই ঠিকানাটি ভবিষ্যতের জন্য আমার অ্যাকাউন্টে সংরক্ষণ করুন'
                        : 'Save this address to my account address book'}
                    </span>
                  </label>
                )}

                {formError && (
                  <p className="text-xs font-bold text-[#BE123C] dark:text-[#FDA4AF] bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 rounded-xl px-3.5 py-2.5">
                    {formError}
                  </p>
                )}

                <button
                  type="submit"
                  data-testid="sub-next-payment-btn"
                  className="sub-gloss-btn w-full h-12 rounded-xl bg-gradient-to-r from-[#0B5FD7] via-[#2563EB] to-[#7C3AED] text-white text-sm font-extrabold inline-flex items-center justify-center gap-2 shadow-lg cursor-pointer btn-press"
                >
                  <span>{isBn ? 'পরবর্তী ধাপ: পেমেন্ট গেটওয়ে' : 'Next: Select Payment Gateway'}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>
            )}

            {/* STEP 2: PAYMENT GATEWAY SELECTION */}
            {step === 'payment' && (
              <div className="rounded-3xl bg-white dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-white/10 p-5 sm:p-7 space-y-6 shadow-sm">
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <h1 className="font-display text-xl sm:text-2xl font-extrabold">
                      {isBn ? 'পেমেন্ট গেটওয়ে নির্বাচন করুন' : 'Select Payment Gateway'}
                    </h1>
                    <p className="text-xs sm:text-sm text-[#475569] dark:text-[#94A3B8]">
                      {isBn
                        ? 'বিকাশ, নগদ, রকেট, ভিসা/মাস্টারকার্ড অথবা ক্রিপ্টো ওয়ালেট (বাইন্যান্স পে, USDT, BTC, BNB) বেছে নিন।'
                        : 'Choose bKash, Nagad, Rocket, Visa/Mastercard, or Crypto Wallets (Binance Pay, USDT, BTC, BNB).'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setStep('address')}
                    className="text-xs font-bold text-[#0B5FD7] dark:text-[#60A5FA] hover:underline shrink-0 cursor-pointer"
                  >
                    {isBn ? 'ঠিকানা এডিট' : 'Edit address'}
                  </button>
                </div>

                {/* Group 1: Mobile Banking (bKash, Nagad, Rocket) */}
                <div className="space-y-3">
                  <p className="text-xs font-extrabold uppercase tracking-wider text-[#475569] dark:text-[#94A3B8] flex items-center gap-1.5">
                    <Smartphone className="w-4 h-4 text-[#E2136E]" />
                    <span>{isBn ? 'মোবাইল ব্যাংকিং (বাংলাদেশ)' : 'Mobile Banking (Bangladesh)'}</span>
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {(
                      [
                        {
                          id: 'bkash' as SubscriptionPaymentMethodId,
                          logo: <BkashLogo className="h-7 w-auto" />,
                          label: isBn ? 'বিকাশ পেমেন্ট' : 'bKash Checkout',
                          ring: 'border-[#E2136E] bg-[#FDF2F8] dark:bg-[#E2136E]/12',
                        },
                        {
                          id: 'nagad' as SubscriptionPaymentMethodId,
                          logo: <NagadLogo className="h-7 w-auto" />,
                          label: isBn ? 'নগদ পেমেন্ট' : 'Nagad Merchant',
                          ring: 'border-[#F15A24] bg-[#FFF7ED] dark:bg-[#F15A24]/12',
                        },
                        {
                          id: 'rocket' as SubscriptionPaymentMethodId,
                          logo: <RocketLogo className="h-8 w-auto" />,
                          label: isBn ? 'রকেট (DBBL)' : 'Rocket (DBBL)',
                          ring: 'border-[#8C3494] bg-[#FAF5FF] dark:bg-[#8C3494]/15',
                        },
                      ]
                    ).map((m) => {
                      const active = paymentMethod === m.id;
                      return (
                        <button
                          key={m.id}
                          type="button"
                          data-testid={`pay-method-${m.id}`}
                          onClick={() => setPaymentMethod(m.id)}
                          className={`p-3.5 rounded-2xl border-2 text-left transition-all cursor-pointer flex flex-col gap-2.5 ${
                            active
                              ? m.ring
                              : 'border-[#E2E8F0] dark:border-white/10 hover:border-[#94A3B8]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="keep-light h-10 px-2.5 rounded-lg bg-white border border-[#E2E8F0] inline-flex items-center">
                              {m.logo}
                            </div>
                            <span
                              className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 ${
                                active
                                  ? 'border-[#0B5FD7] bg-[#0B5FD7] text-white'
                                  : 'border-[#CBD5E1] dark:border-white/25'
                              }`}
                            >
                              {active && <Check className="w-3 h-3 stroke-[3]" />}
                            </span>
                          </div>
                          <span className="text-xs font-extrabold">{m.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Group 2: Card Payment (Visa & Mastercard Official Logos) */}
                <div className="space-y-3">
                  <p className="text-xs font-extrabold uppercase tracking-wider text-[#475569] dark:text-[#94A3B8] flex items-center gap-1.5">
                    <CreditCard className="w-4 h-4 text-[#1A1F71] dark:text-[#60A5FA]" />
                    <span>{isBn ? 'ডেবিট / ক্রেডিট কার্ড' : 'Debit / Credit Card'}</span>
                  </p>
                  <button
                    type="button"
                    data-testid="pay-method-card"
                    onClick={() => setPaymentMethod('card')}
                    className={`w-full p-4 rounded-2xl border-2 text-left transition-all cursor-pointer space-y-3 ${
                      paymentMethod === 'card'
                        ? 'border-[#0B5FD7] bg-[#EFF6FF] dark:bg-[#0B5FD7]/15'
                        : 'border-[#E2E8F0] dark:border-white/10 hover:border-[#94A3B8]'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <div className="keep-light h-10 px-3 rounded-lg bg-white border border-[#E2E8F0] inline-flex items-center">
                          <VisaLogo className="h-5 w-auto" />
                        </div>
                        <div className="keep-light h-10 px-2.5 rounded-lg bg-white border border-[#E2E8F0] inline-flex items-center">
                          <MastercardLogo className="h-7 w-auto" />
                        </div>
                      </div>
                      <span
                        className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 ${
                          paymentMethod === 'card'
                            ? 'border-[#0B5FD7] bg-[#0B5FD7] text-white'
                            : 'border-[#CBD5E1] dark:border-white/25'
                        }`}
                      >
                        {paymentMethod === 'card' && <Check className="w-3 h-3 stroke-[3]" />}
                      </span>
                    </div>
                    <div>
                      <p className="text-sm font-extrabold">
                        {isBn
                          ? 'ভিসা ও মাস্টারকার্ড (লোকাল / ইন্টারন্যাশনাল)'
                          : 'Visa & Mastercard (Local / International)'}
                      </p>
                    </div>
                  </button>

                  {paymentMethod === 'card' && (
                    <div className="flex flex-wrap items-center gap-2 pl-1">
                      <span className="text-xs font-semibold text-[#475569] dark:text-[#94A3B8]">
                        {isBn ? 'পছন্দের কার্ড:' : 'Preferred network:'}
                      </span>
                      {(
                        [
                          { id: 'any' as CardBrandPreference, label: isBn ? 'যেকোনো কার্ড' : 'Any Card' },
                          { id: 'visa' as CardBrandPreference, label: 'Visa' },
                          { id: 'mastercard' as CardBrandPreference, label: 'Mastercard' },
                        ]
                      ).map((b) => (
                        <button
                          key={b.id}
                          type="button"
                          onClick={() => setCardBrand(b.id)}
                          className={`h-8 px-3 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                            cardBrand === b.id
                              ? 'bg-[#0B5FD7] text-white border-[#0B5FD7]'
                              : 'bg-white dark:bg-[#0B1220] border-[#CBD5E1] dark:border-white/15'
                          }`}
                        >
                          {b.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Group 3: Crypto Payment & Wallets (Binance Pay, Direct USDT/BTC/BNB) */}
                <div className="space-y-3">
                  <p className="text-xs font-extrabold uppercase tracking-wider text-[#475569] dark:text-[#94A3B8] flex items-center gap-1.5">
                    <Wallet className="w-4 h-4 text-[#F0B90B]" />
                    <span>
                      {isBn
                        ? 'ক্রিপ্টো পেমেন্ট ও ওয়ালেট (USDT / BTC / BNB)'
                        : 'Crypto Payment & Wallets (USDT / BTC / BNB)'}
                    </span>
                  </p>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <button
                      type="button"
                      data-testid="pay-method-binance_pay"
                      onClick={() => setPaymentMethod('binance_pay')}
                      className={`p-3.5 rounded-2xl border-2 text-left transition-all cursor-pointer flex flex-col gap-2.5 ${
                        paymentMethod === 'binance_pay'
                          ? 'border-[#F0B90B] bg-[#FFFBEB] dark:bg-[#F0B90B]/12'
                          : 'border-[#E2E8F0] dark:border-white/10 hover:border-[#94A3B8]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="keep-light h-10 px-3 rounded-lg bg-white border border-[#E2E8F0] inline-flex items-center">
                          <BinancePayLogo className="h-5 w-auto" />
                        </div>
                        <span
                          className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 ${
                            paymentMethod === 'binance_pay'
                              ? 'border-[#B45309] bg-[#F0B90B] text-[#07162E]'
                              : 'border-[#CBD5E1] dark:border-white/25'
                          }`}
                        >
                          {paymentMethod === 'binance_pay' && <Check className="w-3 h-3 stroke-[3]" />}
                        </span>
                      </div>
                      <span className="text-xs font-extrabold">Binance Pay</span>
                    </button>

                    <button
                      type="button"
                      data-testid="pay-method-crypto_wallet"
                      onClick={() => setPaymentMethod('crypto_wallet')}
                      className={`p-3.5 rounded-2xl border-2 text-left transition-all cursor-pointer flex flex-col gap-2.5 ${
                        paymentMethod === 'crypto_wallet'
                          ? 'border-[#26A17B] bg-[#ECFDF5] dark:bg-[#26A17B]/15'
                          : 'border-[#E2E8F0] dark:border-white/10 hover:border-[#94A3B8]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="keep-light h-10 px-2.5 rounded-lg bg-white border border-[#E2E8F0] inline-flex items-center gap-1">
                          <CryptoCoinIcon symbol="USDT" className="w-5 h-5" />
                          <CryptoCoinIcon symbol="BTC" className="w-5 h-5" />
                          <CryptoCoinIcon symbol="BNB" className="w-5 h-5" />
                        </div>
                        <span
                          className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 ${
                            paymentMethod === 'crypto_wallet'
                              ? 'border-[#26A17B] bg-[#26A17B] text-white'
                              : 'border-[#CBD5E1] dark:border-white/25'
                          }`}
                        >
                          {paymentMethod === 'crypto_wallet' && <Check className="w-3 h-3 stroke-[3]" />}
                        </span>
                      </div>
                      <span className="text-xs font-extrabold">
                        {isBn ? 'ডিরেক্ট ক্রিপ্টো ওয়ালেট' : 'Direct Crypto Wallet'}
                      </span>
                    </button>
                  </div>

                  {/* Crypto Asset & Network Config Panel */}
                  {isCryptoMethod && (
                    <div className="rounded-2xl bg-[#07162E] text-white p-4 sm:p-5 space-y-4 border border-white/10">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-xs font-extrabold text-[#FFD24C]">
                          {isBn ? 'কয়েন ও নেটওয়ার্ক সিলেক্ট করুন' : 'Select Coin & Network'}
                        </p>
                        <p className="text-xs text-[#CBD5E1] tabular-nums">
                          {isBn ? 'আনুমানিক পরিমাণ:' : 'Est. amount:'}{' '}
                          <strong className="text-white">
                            ~{approxCryptoAmount} {cryptoAsset}
                          </strong>{' '}
                          (≈ ${approxUsd.toFixed(2)})
                        </p>
                      </div>

                      <div className="grid grid-cols-3 gap-2.5">
                        {CRYPTO_COIN_OPTIONS.map((coin) => {
                          const active = cryptoAsset === coin.symbol;
                          return (
                            <button
                              key={coin.symbol}
                              type="button"
                              onClick={() => handleSelectCoin(coin.symbol)}
                              className={`p-2.5 rounded-xl border flex items-center justify-center gap-2 text-xs font-extrabold transition-all cursor-pointer ${
                                active
                                  ? 'bg-white/15 border-[#FFD24C] text-white'
                                  : 'bg-white/5 border-white/10 text-[#CBD5E1] hover:bg-white/10'
                              }`}
                            >
                              <CryptoCoinIcon symbol={coin.symbol} className="w-5 h-5 shrink-0" />
                              <span>{coin.symbol}</span>
                            </button>
                          );
                        })}
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[11px] font-semibold text-[#94A3B8]">
                          {isBn ? 'নেটওয়ার্ক:' : 'Network:'}
                        </span>
                        {activeCoinObj.networks.map((net) => (
                          <button
                            key={net}
                            type="button"
                            onClick={() => setCryptoNetwork(net)}
                            className={`h-7 px-3 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                              cryptoNetwork === net
                                ? 'bg-[#FFD24C] text-[#07162E] border-[#FFD24C]'
                                : 'bg-white/5 text-[#CBD5E1] border-white/15 hover:bg-white/10'
                            }`}
                          >
                            {net}
                          </button>
                        ))}
                      </div>

                      <div>
                        <label
                          htmlFor="sub-wallet-ref"
                          className="block text-[11px] font-semibold text-[#CBD5E1] mb-1.5"
                        >
                          {paymentMethod === 'binance_pay'
                            ? isBn
                              ? 'আপনার Binance Pay ID / নোট (ঐচ্ছিক)'
                              : 'Your Binance Pay ID / Note (optional)'
                            : isBn
                            ? 'সেন্ডার ওয়ালেট অ্যাড্রেস বা TxID (ঐচ্ছিক)'
                            : 'Sender wallet address or TxID (optional)'}
                        </label>
                        <input
                          id="sub-wallet-ref"
                          type="text"
                          value={payerWalletRef}
                          onChange={(e) => setPayerWalletRef(e.target.value)}
                          placeholder={
                            paymentMethod === 'binance_pay'
                              ? 'e.g. Binance Pay ID'
                              : '0x... / T...'
                          }
                          className="w-full h-10 px-3 rounded-xl bg-white/10 border border-white/15 text-xs text-white placeholder:text-white/45 focus:outline-none focus:ring-2 focus:ring-[#FFD24C]"
                        />
                      </div>
                    </div>
                  )}
                </div>

                {formError && (
                  <p className="text-xs font-bold text-[#BE123C] dark:text-[#FDA4AF] bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 rounded-xl px-3.5 py-2.5">
                    {formError}
                  </p>
                )}

                <div className="flex flex-col sm:flex-row gap-3">
                  <button
                    type="button"
                    onClick={() => setStep('address')}
                    className="h-12 px-5 rounded-xl border border-[#CBD5E1] dark:border-white/15 text-sm font-bold hover:bg-[#F8FAFC] dark:hover:bg-white/5 cursor-pointer"
                  >
                    {isBn ? '← পেছনে যান' : '← Back'}
                  </button>
                  <button
                    type="button"
                    disabled={submitting}
                    data-testid="sub-confirm-payment-btn"
                    onClick={handleProceedPayment}
                    className="sub-gloss-btn flex-1 h-12 px-6 rounded-xl bg-gradient-to-r from-[#FFE066] via-[#FFB703] to-[#F59E0B] text-[#07162E] text-sm font-extrabold inline-flex items-center justify-center gap-2 shadow-lg disabled:opacity-60 cursor-pointer btn-press"
                  >
                    <span>
                      {submitting
                        ? isBn
                          ? 'রিকোয়েস্ট তৈরি হচ্ছে...'
                          : 'Creating request...'
                        : isBn
                        ? `${PAYMENT_GATEWAY_REGISTRY[paymentMethod].displayNameBn} দিয়ে এগিয়ে যান`
                        : `Continue with ${PAYMENT_GATEWAY_REGISTRY[paymentMethod].displayName}`}
                    </span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}

            {/* STEP 3: SUBMITTED PENDING CONFIRMATION */}
            {step === 'submitted' && paymentResult && (
              <div className="rounded-3xl bg-white dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-white/10 p-6 sm:p-8 space-y-6 shadow-sm">
                <div className="flex items-start gap-4">
                  <span className="w-12 h-12 rounded-2xl bg-[#FEF3C7] text-[#B45309] flex items-center justify-center shrink-0">
                    <ShieldCheck className="w-6 h-6" />
                  </span>
                  <div className="space-y-1">
                    <p className="text-xs font-extrabold uppercase tracking-wider text-[#B45309] dark:text-[#FCD34D]">
                      {isBn ? 'পেন্ডিং সাবস্ক্রিপশন রিকোয়েস্ট' : 'Pending Verification'}
                    </p>
                    <h1 className="font-display text-2xl font-extrabold">
                      {isBn
                        ? 'আপনার সাবস্ক্রিপশন রিকোয়েস্ট সংরক্ষিত হয়েছে!'
                        : 'Subscription request saved!'}
                    </h1>
                    <p className="text-xs sm:text-sm text-[#475569] dark:text-[#94A3B8] leading-relaxed">
                      {isBn ? paymentResult.messageBn : paymentResult.messageEn}
                    </p>
                  </div>
                </div>

                {/* Reference Box */}
                <div className="rounded-2xl bg-[#F8FAFC] dark:bg-[#131E33] border border-[#E2E8F0] dark:border-white/10 p-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                      {isBn ? 'রেফারেন্স আইডি' : 'Reference ID'}
                    </p>
                    <p className="font-mono text-base sm:text-lg font-extrabold tracking-tight">
                      {paymentResult.referenceId}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleCopyRef}
                    className="h-9 px-3.5 rounded-xl bg-white dark:bg-[#0B1220] border border-[#CBD5E1] dark:border-white/15 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer hover:bg-[#F1F5F9]"
                  >
                    {copiedRef ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-[#059669]" />
                        <span>{isBn ? 'কপি হয়েছে' : 'Copied'}</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>{isBn ? 'কপি করুন' : 'Copy ID'}</span>
                      </>
                    )}
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="rounded-xl border border-[#E2E8F0] dark:border-white/10 p-3.5 space-y-1">
                    <p className="text-[#64748B] dark:text-[#94A3B8] font-semibold">
                      {isBn ? 'নির্বাচিত প্ল্যান' : 'Selected Plan'}
                    </p>
                    <p className="font-extrabold text-sm">
                      {isBn ? selectedPlan.nameBn : selectedPlan.nameEn}
                    </p>
                    <p className="tabular-nums font-semibold">
                      {formatBDT(selectedPlan.totalPriceBdt)} (~${approxUsd.toFixed(2)})
                    </p>
                  </div>
                  <div className="rounded-xl border border-[#E2E8F0] dark:border-white/10 p-3.5 space-y-1">
                    <p className="text-[#64748B] dark:text-[#94A3B8] font-semibold">
                      {isBn ? 'পেমেন্ট গেটওয়ে' : 'Payment Gateway'}
                    </p>
                    <p className="font-extrabold text-sm">
                      {paymentResult.checkoutMeta.providerName}
                    </p>
                    {isCryptoMethod && (
                      <p className="tabular-nums font-semibold">
                        ~{approxCryptoAmount} {cryptoAsset} ({cryptoNetwork})
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row gap-3">
                  <a
                    href={buildActivationWhatsAppUrl()}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex-1 h-12 px-5 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white text-sm font-extrabold inline-flex items-center justify-center gap-2 transition-colors"
                  >
                    <SocialIcon id="whatsapp" className="w-4 h-4 shrink-0" />
                    <span>
                      {isBn
                        ? 'হোয়াটসঅ্যাপে অ্যাক্টিভেশন কনফার্ম করুন'
                        : 'Confirm Activation on WhatsApp'}
                    </span>
                  </a>
                  <button
                    type="button"
                    onClick={() => navigate('/subscription')}
                    className="h-12 px-5 rounded-xl border border-[#CBD5E1] dark:border-white/15 text-sm font-bold hover:bg-[#F8FAFC] dark:hover:bg-white/5 cursor-pointer"
                  >
                    {isBn ? 'সাবস্ক্রিপশন পেজ' : 'Back to Plans'}
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Right Sticky Order Summary & Quick Plan Switcher */}
          <aside className="lg:col-span-4 lg:sticky lg:top-24 space-y-4">
            <div className={`p-[2px] rounded-3xl bg-gradient-to-br ${selectedPlan.borderGradientClass} animate-sub-border shadow-md`}>
              <div className="rounded-[22px] bg-white dark:bg-[#0F172A] p-5 space-y-4">
                <div className="space-y-1">
                  <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#0B5FD7] dark:text-[#60A5FA]">
                    {isBn ? 'প্ল্যান সারসংক্ষেপ' : 'Order Summary'}
                  </p>
                  <h2 className="font-display text-xl font-extrabold">
                    {isBn ? selectedPlan.nameBn : selectedPlan.nameEn}
                  </h2>
                  <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                    {isBn ? selectedPlan.durationLabelBn : selectedPlan.durationLabelEn} ·{' '}
                    {formatBDT(selectedPlan.effectiveMonthlyPriceBdt)}/{isBn ? 'মাস' : 'mo'}
                  </p>
                </div>

                {/* Quick Plan Switcher (Step 1 & 2) */}
                {step !== 'submitted' && (
                  <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-[#F1F5F9] dark:bg-[#162033]">
                    {SUBSCRIPTION_PLANS.map((p) => {
                      const active = p.id === selectedPlanId;
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => setSelectedPlanId(p.id)}
                          className={`py-1.5 px-1 rounded-lg text-[11px] font-extrabold transition-colors cursor-pointer whitespace-nowrap ${
                            active
                              ? 'bg-white dark:bg-[#0B5FD7] text-[#0B192C] dark:text-white shadow-xs'
                              : 'text-[#64748B] dark:text-[#94A3B8]'
                          }`}
                        >
                          {p.durationMonths === 1
                            ? isBn
                              ? '১ মাস'
                              : '1M'
                            : p.durationMonths === 6
                            ? isBn
                              ? '৬ মাস'
                              : '6M'
                            : isBn
                            ? '১ বছর'
                            : '1Y Pro+'}
                        </button>
                      );
                    })}
                  </div>
                )}

                <div className="divide-y divide-[#EEF2F6] dark:divide-white/10 text-xs tabular-nums">
                  <div className="py-2 flex justify-between gap-2">
                    <span className="text-[#64748B] dark:text-[#94A3B8]">
                      {isBn ? 'নিয়মিত মূল্য' : 'Regular price'}
                    </span>
                    <span className="font-semibold">{formatBDT(selectedPlan.regularTotalBdt)}</span>
                  </div>
                  {selectedPlan.savingsBdt > 0 && (
                    <div className="py-2 flex justify-between gap-2 text-[#047857] dark:text-[#34D399] font-bold">
                      <span>
                        {isBn
                          ? `ছাড় (${selectedPlan.savingsPercent}%)`
                          : `Discount (${selectedPlan.savingsPercent}%)`}
                      </span>
                      <span>-{formatBDT(selectedPlan.savingsBdt)}</span>
                    </div>
                  )}
                  <div className="pt-3 flex items-baseline justify-between gap-2">
                    <span className="text-sm font-extrabold">{isBn ? 'মোট প্রদেয়' : 'Total due'}</span>
                    <div className="text-right">
                      <span className="font-display text-2xl font-extrabold text-[#0B192C] dark:text-white">
                        {formatBDT(selectedPlan.totalPriceBdt)}
                      </span>
                      <span className="block text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                        ≈ ${approxUsd.toFixed(2)} USD
                      </span>
                    </div>
                  </div>
                </div>

                <ul className="space-y-2 pt-2 border-t border-[#EEF2F6] dark:border-white/10 text-xs text-[#334155] dark:text-[#CBD5E1]">
                  {selectedPlan.features.slice(0, 4).map((feat, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <Check className="w-3.5 h-3.5 text-[#059669] dark:text-[#34D399] shrink-0 mt-0.5" />
                      <span>{isBn ? feat.bn : feat.en}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="rounded-2xl bg-white dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-white/10 p-4 flex items-center gap-3 text-xs text-[#475569] dark:text-[#94A3B8]">
              <ShieldCheck className="w-5 h-5 text-[#059669] dark:text-[#34D399] shrink-0" />
              <span>
                {isBn
                  ? 'কোনো অটো-রিনিউয়াল বা লুকানো চার্জ নেই। পেমেন্ট ভেরিফাই না হওয়া পর্যন্ত কোনো টাকা কাটা হবে না।'
                  : 'Zero auto-renewal or hidden fees. No money is charged until verified.'}
              </span>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
};
