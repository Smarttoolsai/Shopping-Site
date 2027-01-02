import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Banknote,
  Check,
  CheckCircle2,
  Copy,
  Lock,
  MapPin,
  ShieldCheck,
  Tag,
  Wallet,
} from 'lucide-react';
import { usePageSeo, useStore } from '../context/StoreContext';
import { useLanguage } from '../context/LanguageContext';
import { BANGLADESH_DIVISIONS } from '../config/bangladeshLocations';
import {
  calculateCartTotals,
  formatBDT,
  validateCheckoutForm,
  type CheckoutFormInput,
} from '../utils/commerce';
import { deliveryZoneToLabel, resolveDeliveryZone } from '../utils/deliveryPricing';
import { evaluateCoupon } from '../utils/coupons';
import type { CouponItem } from '../types/commerce';
import { lookupCouponByCode, submitCustomerOrderRequest } from '../utils/firestoreDb';
import {
  composeDeliveryAddress,
  computeCartSignature,
  createIdempotencyKey,
} from '../utils/orderWorkflow';
import { buildWhatsAppUrl } from '../config/siteConfig';
import { AddressAutocomplete } from '../components/AddressAutocomplete';
import { isUserAuthVerified } from '../utils/phoneAuth';
import type { ParsedBangladeshAddress } from '../utils/addressParser';
import { toCustomerSafeError } from '../utils/authErrors';
import {
  isLegacyCheckoutClientEnabled,
  isSecureCheckoutClientEnabled,
  submitSecureCodOrderRequest,
} from '../utils/secureCheckoutClient';
import {
  buildAdvanceDeliveryTag,
  getConfiguredAdvanceMethods,
  isAdvanceDeliveryRecommended,
  loadAdvanceDeliveryConfig,
  mergeAdvanceTagIntoInstructions,
  type AdvanceDeliveryConfig,
  type AdvanceMfsProvider,
} from '../utils/advanceDelivery';
import { trackBeginCheckout, trackPurchase } from '../utils/analytics';

const IDEMPOTENCY_STORAGE_KEY = 'bazarmart_pending_order_key_v1';

export const CheckoutPage: React.FC = () => {
  const {
    cart,
    products,
    settings,
    deliveryLabel,
    setDeliveryLabel,
    customerProfile,
    firebaseUser,
    appliedCouponCode,
    setAppliedCouponCode,
    clearCoupon,
    clearCart,
    setLastCreatedOrder,
    refreshFirebaseAuthUser,
    resendFirebaseEmailVerification,
    navigate,
    showToast,
  } = useStore();
  const { t, lang } = useLanguage();

  usePageSeo(
    t.checkout.title,
    'Complete your Cash on Delivery order request at BazarMart BD.',
    { canonicalPath: '/checkout', robots: 'noindex, nofollow' }
  );

  // Sync cart items with live Firestore catalog to avoid stale cached prices or overselling.
  const liveCart = useMemo(() => {
    const prodMap = new Map(products.map((p) => [p.id, p]));
    return cart.map((item) => {
      const live = prodMap.get(item.productId);
      if (!live) return { ...item, livePriceChanged: false, liveAvailable: true, liveStock: item.maxStock };
      const unavailable =
        Boolean(live.isArchived) ||
        live.status === 'draft' ||
        live.status === 'inactive' ||
        live.stock <= 0;
      const clampedQty = unavailable ? item.quantity : Math.min(item.quantity, live.stock);
      return {
        ...item,
        sellingPrice: live.sellingPrice,
        maxStock: Math.max(0, live.stock),
        quantity: clampedQty,
        livePriceChanged: live.sellingPrice !== item.sellingPrice,
        liveAvailable: !unavailable,
        liveStock: Math.max(0, live.stock),
      };
    });
  }, [cart, products]);

  const hasUnavailableItem = liveCart.some((i) => !i.liveAvailable || i.liveStock <= 0);
  const hasPriceChanged = liveCart.some((i) => i.livePriceChanged);

  const [form, setForm] = useState<
    CheckoutFormInput & { areaVillage: string; landmark: string; instructions: string }
  >(() => {
    const initialZone = resolveDeliveryZone({ selectedZone: deliveryLabel });
    return {
      fullName: customerProfile?.fullName || '',
      mobile: customerProfile?.mobile || '',
      email: customerProfile?.email || '',
      division: initialZone === 'inside-dhaka' ? 'Dhaka' : '',
      district: initialZone === 'inside-dhaka' ? 'Dhaka' : '',
      upazila: '',
      areaVillage: '',
      fullAddress: '',
      landmark: '',
      instructions: '',
    };
  });
  const [autofilledNotice, setAutofilledNotice] = useState(false);
  const [mapsAutofilledNotice, setMapsAutofilledNotice] = useState(false);
  const [zoneChangedNotice, setZoneChangedNotice] = useState<string | null>(null);
  const autofilledOnceRef = useRef(false);

  // Autofill empty fields when customerProfile finishes loading asynchronously after mount.
  useEffect(() => {
    if (!customerProfile || autofilledOnceRef.current) return;
    let filledAny = false;
    setForm((prev) => {
      const next = { ...prev };
      if (!prev.fullName && customerProfile.fullName) {
        next.fullName = customerProfile.fullName;
        filledAny = true;
      }
      if (!prev.mobile && customerProfile.mobile) {
        next.mobile = customerProfile.mobile;
        filledAny = true;
      }
      if (!prev.email && customerProfile.email) {
        next.email = customerProfile.email;
        filledAny = true;
      }
      return filledAny ? next : prev;
    });
    if (filledAny) {
      autofilledOnceRef.current = true;
      setAutofilledNotice(true);
    }
  }, [customerProfile]);

  const [couponInput, setCouponInput] = useState(appliedCouponCode || '');
  const [resolvedCouponDef, setResolvedCouponDef] = useState<CouponItem | null>(null);
  const [couponError, setCouponError] = useState('');
  const [checkingCoupon, setCheckingCoupon] = useState(false);
  const [verifyingRefresh, setVerifyingRefresh] = useState(false);

  const [errors, setErrors] = useState<Partial<Record<keyof CheckoutFormInput, string>>>({});
  const [reviewing, setReviewing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const [advCfg, setAdvCfg] = useState<AdvanceDeliveryConfig>(() => loadAdvanceDeliveryConfig());
  const [paymentChoice, setPaymentChoice] = useState<'full_cod' | 'advance_delivery'>('full_cod');
  const [advProvider, setAdvProvider] = useState<AdvanceMfsProvider>('bKash');
  const [advSenderPhone, setAdvSenderPhone] = useState('');
  const [advTrxId, setAdvTrxId] = useState('');
  const [advError, setAdvError] = useState('');

  useEffect(() => {
    const syncAdv = () => setAdvCfg(loadAdvanceDeliveryConfig());
    window.addEventListener('bazarmart:advance-delivery-updated', syncAdv);
    return () => window.removeEventListener('bazarmart:advance-delivery-updated', syncAdv);
  }, []);

  const configuredMfsMethods = useMemo(() => {
    const base = getConfiguredAdvanceMethods(advCfg);
    const mergedMap = new Map(base.map((m) => [m.provider, m]));
    const dbPairs: Array<[AdvanceMfsProvider, string | undefined]> = [
      ['bKash', settings?.bkashNumber],
      ['Nagad', settings?.nagadNumber],
      ['Rocket', settings?.rocketNumber],
    ];
    for (const [provider, rawNum] of dbPairs) {
      const clean = String(rawNum || '').trim();
      if (clean.replace(/\D/g, '').length >= 11) {
        mergedMap.set(provider, { provider, accountType: 'Personal', number: clean });
      }
    }
    return Array.from(mergedMap.values());
  }, [advCfg, settings?.bkashNumber, settings?.nagadNumber, settings?.rocketNumber]);

  useEffect(() => {
    if (cart.length > 0) {
      trackBeginCheckout({
        value: totals.subtotal,
        numItems: cart.reduce((s, i) => s + i.quantity, 0),
        ids: cart.map((i) => i.productId),
      });
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (
      configuredMfsMethods.length > 0 &&
      !configuredMfsMethods.some((m) => m.provider === advProvider)
    ) {
      setAdvProvider(configuredMfsMethods[0].provider);
    }
  }, [configuredMfsMethods, advProvider]);

  const districts = useMemo(() => {
    const found = BANGLADESH_DIVISIONS.find((d) => d.name === form.division);
    return found?.districts || [];
  }, [form.division]);

  const zone = resolveDeliveryZone({
    selectedZone: deliveryLabel,
    division: form.division,
    district: form.district,
  });
  const totals = calculateCartTotals(liveCart, zone, settings);

  // Fetch coupon definition once per applied code; re-evaluate locally whenever subtotal or language changes.
  useEffect(() => {
    let active = true;
    const code = (appliedCouponCode || '').trim().toUpperCase();
    if (!code) {
      setResolvedCouponDef(null);
      return;
    }
    if (resolvedCouponDef && resolvedCouponDef.code.toUpperCase() === code) {
      return;
    }
    lookupCouponByCode(code, totals.subtotal, lang)
      .then((res) => {
        if (!active) return;
        if (res.couponDef) {
          setResolvedCouponDef(res.couponDef);
          setCouponError(res.valid ? '' : res.error || t.common.invalidCoupon);
        } else {
          setResolvedCouponDef(null);
          setCouponError(res.error || t.common.invalidCoupon);
        }
      })
      .catch(() => {
        if (active) setResolvedCouponDef(null);
      });
    return () => {
      active = false;
    };
  }, [appliedCouponCode, totals.subtotal, lang, t.common.invalidCoupon, resolvedCouponDef]);

  const couponEval = useMemo(() => {
    const code = (appliedCouponCode || '').trim().toUpperCase();
    if (!code || !resolvedCouponDef || resolvedCouponDef.code.toUpperCase() !== code) {
      return null;
    }
    return evaluateCoupon(code, totals.subtotal, [resolvedCouponDef], lang);
  }, [appliedCouponCode, resolvedCouponDef, totals.subtotal, lang]);

  const activeCoupon = couponEval?.valid && couponEval.coupon ? couponEval.coupon : null;
  const displayedCouponError = couponEval
    ? couponEval.valid
      ? ''
      : couponEval.error || ''
    : couponError;
  const payableTotal = Math.max(0, totals.total - (activeCoupon?.discountAmount || 0));
  const showAdvanceOption = advCfg.enabled && totals.deliveryCharge > 0;
  const isAdvanceSelected = showAdvanceOption && paymentChoice === 'advance_delivery';
  const advRecommended = isAdvanceDeliveryRecommended(advCfg, zone, totals.subtotal);
  const payNowDisplay = isAdvanceSelected ? totals.deliveryCharge : 0;
  const payOnDeliveryDisplay = Math.max(0, payableTotal - payNowDisplay);
  const activeSelectedMfs =
    configuredMfsMethods.find((m) => m.provider === advProvider) || configuredMfsMethods[0] || null;

  // Stable idempotency key persisted in sessionStorage per cart signature so reloads/double-clicks reuse the same orderId.
  const cartSignature = useMemo(
    () => computeCartSignature(liveCart, activeCoupon?.code || null),
    [liveCart, activeCoupon?.code]
  );

  const getOrCreateIdempotencyKey = (): string => {
    try {
      const raw = window.sessionStorage.getItem(IDEMPOTENCY_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as { signature?: string; key?: string };
        if (parsed.signature === cartSignature && parsed.key) {
          return parsed.key;
        }
      }
      const nextKey = createIdempotencyKey();
      window.sessionStorage.setItem(
        IDEMPOTENCY_STORAGE_KEY,
        JSON.stringify({ signature: cartSignature, key: nextKey })
      );
      return nextKey;
    } catch {
      return createIdempotencyKey();
    }
  };

  const clearPendingIdempotencyKey = () => {
    try {
      window.sessionStorage.removeItem(IDEMPOTENCY_STORAGE_KEY);
    } catch {
      // ignore storage errors
    }
  };

  if (cart.length === 0) {
    return (
      <main className="max-w-[1440px] mx-auto px-4 lg:px-6 py-16 text-center space-y-4">
        <h1 className="font-display text-2xl font-extrabold text-[#0F1111]">
          {t.checkout.emptyTitle}
        </h1>
        <p className="text-sm text-[#565959]">{t.checkout.emptyDesc}</p>
        <button
          type="button"
          onClick={() => navigate('/search')}
          className="h-11 px-6 rounded-full bg-[#FFD814] border border-[#FCD200] text-[#0F1111] text-sm font-bold btn-press"
        >
          {t.checkout.browseProducts}
        </button>
      </main>
    );
  }

  const syncZoneForAddress = (nextDivision: string, nextDistrict: string) => {
    if (!nextDivision.trim() || !nextDistrict.trim()) return;
    const prevZone = resolveDeliveryZone({
      selectedZone: deliveryLabel,
      division: form.division,
      district: form.district,
    });
    const nextZone = resolveDeliveryZone({
      selectedZone: deliveryLabel,
      division: nextDivision,
      district: nextDistrict,
    });
    setDeliveryLabel(deliveryZoneToLabel(nextZone));
    if (nextZone !== prevZone) {
      const nextRate =
        nextZone === 'inside-dhaka'
          ? settings.deliveryChargeInsideDhaka
          : settings.deliveryChargeOutsideDhaka;
      const zoneText =
        nextZone === 'inside-dhaka'
          ? lang === 'bn'
            ? 'ঢাকার ভেতরে'
            : 'Inside Dhaka'
          : lang === 'bn'
            ? 'ঢাকার বাইরে'
            : 'Outside Dhaka';
      setZoneChangedNotice(
        lang === 'bn'
          ? `আপনার নির্বাচিত জেলা অনুযায়ী ডেলিভারি এলাকা "${zoneText}" এবং চার্জ ${formatBDT(nextRate)} এ আপডেট হয়েছে।`
          : `Based on your selected district, delivery zone updated to ${zoneText} (${formatBDT(nextRate)}).`
      );
    } else {
      setZoneChangedNotice(null);
    }
  };

  const updateField = (key: keyof typeof form, value: string) => {
    if (key === 'division') {
      const nextDiv = BANGLADESH_DIVISIONS.find((d) => d.name === value);
      const nextDistrict = nextDiv?.districts[0] || '';
      setForm((prev) => ({ ...prev, division: value, district: nextDistrict }));
      if (value && nextDistrict) {
        syncZoneForAddress(value, nextDistrict);
      }
      setErrors((prev) => ({ ...prev, division: undefined, district: undefined }));
      return;
    }
    if (key === 'district') {
      setForm((prev) => ({ ...prev, district: value }));
      if (form.division && value) {
        syncZoneForAddress(form.division, value);
      }
      setErrors((prev) => ({ ...prev, district: undefined }));
      return;
    }
    setForm((prev) => ({ ...prev, [key]: value }));
    if (key in errors) {
      setErrors((prev) => ({ ...prev, [key]: undefined }));
    }
  };

  const handleApplyCoupon = async () => {
    const code = couponInput.trim().toUpperCase();
    if (!code) {
      setCouponError(t.common.enterCoupon);
      return;
    }
    setCheckingCoupon(true);
    setCouponError('');
    try {
      const res = await lookupCouponByCode(code, totals.subtotal, lang);
      if (res.valid && res.coupon && res.couponDef) {
        setResolvedCouponDef(res.couponDef);
        setAppliedCouponCode(res.coupon.code);
        setCouponInput(res.coupon.code);
        showToast(t.common.couponApplied.replace('{code}', res.coupon.code), 'success');
      } else {
        setResolvedCouponDef(res.couponDef ?? null);
        setCouponError(res.error || t.common.invalidCoupon);
      }
    } catch {
      setCouponError(t.common.couponCheckFailed);
    } finally {
      setCheckingCoupon(false);
    }
  };

  const handleReview = (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    if (hasUnavailableItem) {
      setSubmitError(t.checkout.stockConflictError);
      showToast(t.checkout.stockConflictError, 'error');
      return;
    }
    const nextErrors = validateCheckoutForm(form, lang);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      showToast(
        lang === 'bn' ? 'অনুগ্রহ করে চিহ্নিত তথ্যগুলো সঠিকভাবে পূরণ করুন।' : 'Please correct the highlighted fields.',
        'error'
      );
      return;
    }
    if (isAdvanceSelected && configuredMfsMethods.length > 0) {
      const cleanSender = advSenderPhone.replace(/\D/g, '');
      const cleanTrx = advTrxId.trim().replace(/[^A-Za-z0-9_-]/g, '');
      if (cleanSender.length < 11) {
        setAdvError(
          lang === 'bn'
            ? 'যে নম্বর থেকে ডেলিভারি চার্জ পাঠিয়েছেন সেই ১১ সংখ্যার মোবাইল নম্বর লিখুন।'
            : 'Enter the 11-digit mobile number you sent the delivery charge from.'
        );
        return;
      }
      if (cleanTrx.length < 5) {
        setAdvError(
          lang === 'bn'
            ? 'সঠিক ট্রানজেকশন আইডি (TrxID) লিখুন।'
            : 'Enter a valid transaction ID (TrxID).'
        );
        return;
      }
    }
    setAdvError('');
    setReviewing(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handlePlaceOrder = async () => {
    if (submitting) return;
    if (hasUnavailableItem) {
      setSubmitError(t.checkout.stockConflictError);
      return;
    }
    if (!firebaseUser) {
      setSubmitError(t.checkout.signInRequiredDesc);
      return;
    }
    if (!isUserAuthVerified(firebaseUser)) {
      setSubmitError(t.checkout.verifyEmailDesc);
      return;
    }

    setSubmitting(true);
    setSubmitError(null);

    const baseComposed = composeDeliveryAddress({
      areaOrVillage: form.areaVillage,
      fullAddress: form.fullAddress,
      landmark: form.landmark,
      instructions: form.instructions,
    });
    const advanceTag = isAdvanceSelected
      ? configuredMfsMethods.length > 0
        ? buildAdvanceDeliveryTag({
            mode: 'trx',
            amount: totals.deliveryCharge,
            provider: activeSelectedMfs?.provider || advProvider,
            senderPhone: advSenderPhone,
            trxId: advTrxId,
          })
        : buildAdvanceDeliveryTag({
            mode: 'callback',
            amount: totals.deliveryCharge,
          })
      : '';
    const fullAddress = baseComposed.fullAddress;
    const instructions = advanceTag
      ? mergeAdvanceTagIntoInstructions(advanceTag, baseComposed.instructions)
      : baseComposed.instructions;

    const idempotencyKey = getOrCreateIdempotencyKey();

    try {
      let order;
      let duplicatePrevented = false;

      if (isSecureCheckoutClientEnabled()) {
        // Trusted server-side checkout path: send minimal payload ONLY (no client prices/totals).
        // Never fall back to legacy client-side Firestore order writes if this endpoint fails.
        const idToken = await firebaseUser.getIdToken();
        const imageMap = new Map(liveCart.map((it) => [it.productId, it.imageUrl]));
        const result = await submitSecureCodOrderRequest(
          idToken,
          {
            items: liveCart.map((it) => ({
              productId: it.productId,
              ...(it.variantId ? { variantId: it.variantId } : {}),
              quantity: it.quantity,
            })),
            deliveryZone: zone,
            ...(activeCoupon?.code ? { couponCode: activeCoupon.code } : {}),
            customerName: form.fullName,
            mobile: form.mobile,
            ...(form.email ? { email: form.email } : {}),
            address: {
              division: form.division,
              district: form.district,
              upazila: form.upazila,
              fullAddress,
              ...(instructions ? { instructions } : {}),
            },
            idempotencyKey,
          },
          imageMap
        );
        order = result.order;
        duplicatePrevented = result.duplicatePrevented;
      } else if (!isLegacyCheckoutClientEnabled()) {
        throw new Error(
          lang === 'bn'
            ? 'চেকআউট সাময়িকভাবে বন্ধ আছে। অনুগ্রহ করে পরে আবার চেষ্টা করুন।'
            : 'Checkout is temporarily unavailable while maintenance is in progress. Your cart has been saved.'
        );
      } else {
        const result = await submitCustomerOrderRequest({
          ownerId: firebaseUser.uid,
          customerName: form.fullName,
          mobile: form.mobile,
          email: form.email || undefined,
          address: {
            division: form.division,
            district: form.district,
            upazila: form.upazila,
            fullAddress,
            instructions: instructions || undefined,
          },
          items: liveCart.map((it) => ({
            productId: it.productId,
            sku: it.productId,
            name: it.name,
            variantLabel: it.variantLabel,
            quantity: it.quantity,
            unitPrice: it.sellingPrice,
            lineTotal: it.sellingPrice * it.quantity,
            imageUrl: it.imageUrl,
          })),
          estimatedSubtotal: totals.subtotal,
          estimatedDeliveryCharge: totals.deliveryCharge,
          estimatedDiscountAmount: activeCoupon?.discountAmount || 0,
          deliveryZone: zone,
          couponCode: activeCoupon?.code || undefined,
          idempotencyKey,
        });
        order = result.order;
        duplicatePrevented = result.duplicatePrevented;
      }

      clearPendingIdempotencyKey();
      setLastCreatedOrder(order);
      if (!duplicatePrevented) {
        trackPurchase({
          orderNumber: order.orderNumber,
          value: Number(order.total) || 0,
          numItems: order.items.reduce((s, i) => s + i.quantity, 0),
          ids: order.items.map((i) => i.productId),
        });
        firebaseUser
          .getIdToken()
          .then((idToken) =>
            fetch('/api/orders/notify-admin', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${idToken}`,
              },
              body: JSON.stringify({
                orderNumber: order.orderNumber,
                total: Math.round(Number(order.total) || 0),
                itemCount: order.items.reduce((s, i) => s + i.quantity, 0),
                deliveryZone: order.deliveryZone,
                district: order.address.district,
              }),
            })
          )
          .catch(() => {});
      }
      clearCart();
      clearCoupon();
      if (duplicatePrevented) {
        showToast(t.checkout.duplicatePreventedMsg, 'info');
      }
      navigate('/order-confirmation');
    } catch (err) {
      const msg = toCustomerSafeError(
        err,
        lang,
        'এই মুহূর্তে অর্ডার অনুরোধটি সম্পন্ন করা যাচ্ছে না। অনুগ্রহ করে আবার চেষ্টা করুন।',
        'We could not submit your order right now. Please try again.'
      );
      setSubmitError(msg);
      showToast(msg, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const whatsappQuickOrderText = `হ্যালো, BazarMart BD! আমি অর্ডার করতে চাই:\n${liveCart
    .map((i) => `- ${i.name} × ${i.quantity} (${formatBDT(i.sellingPrice * i.quantity)})`)
    .join('\n')}\nEstimated Total: ${formatBDT(payableTotal)}`;

  const baseComposedPreview = composeDeliveryAddress({
    areaOrVillage: form.areaVillage,
    fullAddress: form.fullAddress,
    landmark: form.landmark,
    instructions: form.instructions,
  });
  const previewAdvTag = isAdvanceSelected
    ? configuredMfsMethods.length > 0
      ? buildAdvanceDeliveryTag({
          mode: 'trx',
          amount: totals.deliveryCharge,
          provider: activeSelectedMfs?.provider || advProvider,
          senderPhone: advSenderPhone,
          trxId: advTrxId,
        })
      : buildAdvanceDeliveryTag({
          mode: 'callback',
          amount: totals.deliveryCharge,
        })
    : '';
  const composedPreview = {
    fullAddress: baseComposedPreview.fullAddress,
    instructions: previewAdvTag
      ? mergeAdvanceTagIntoInstructions(previewAdvTag, baseComposedPreview.instructions)
      : baseComposedPreview.instructions,
  };

  return (
    <main className="max-w-[1440px] mx-auto px-3 sm:px-4 lg:px-6 py-6 sm:py-8">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <button
            type="button"
            onClick={() => navigate('/cart')}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-[#007185] hover:underline mb-2"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>{t.checkout.backToCart}</span>
          </button>
          <p className="text-xs font-bold text-[#007185] uppercase tracking-wide mb-0.5">
            {lang === 'bn'
              ? `ধাপ ${reviewing ? '২' : '১'} / ২`
              : `Step ${reviewing ? '2' : '1'} of 2`}
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[#0F1111]">
            {t.checkout.title}
          </h1>
          <p className="text-xs sm:text-sm text-[#565959] mt-1">{t.checkout.subtitle}</p>
        </div>
      </div>

      {hasUnavailableItem && (
        <div
          role="alert"
          className="mb-5 bg-red-50 border border-red-200 text-red-900 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3 text-sm"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
            <span>{t.checkout.stockConflictError}</span>
          </div>
          <button
            type="button"
            onClick={() => navigate('/cart')}
            className="h-9 px-4 rounded-full bg-red-700 text-white text-xs font-bold"
          >
            {t.checkout.backToCart}
          </button>
        </div>
      )}

      {hasPriceChanged && !hasUnavailableItem && (
        <div className="mb-5 bg-amber-50 border border-amber-200 text-amber-900 rounded-2xl p-3.5 text-xs sm:text-sm font-medium flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
          <span>{t.checkout.priceUpdateNotice}</span>
        </div>
      )}

      {!firebaseUser ? (
        <div
          data-testid="checkout-auth-gate"
          className="mb-6 bg-[#EFF6FF] border border-[#BFDBFE] text-[#0B1F3A] rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        >
          <div className="space-y-1 max-w-2xl">
            <p className="text-sm font-extrabold">{t.checkout.signInRequiredTitle}</p>
            <p className="text-xs text-[#334155] leading-relaxed">{t.checkout.signInRequiredDesc}</p>
          </div>
          <div className="flex flex-wrap gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => navigate('/login?next=/checkout')}
              className="h-11 px-5 rounded-full bg-[#FFD814] hover:bg-[#F7CA00] border border-[#FCD200] text-[#0F1111] text-xs sm:text-sm font-extrabold btn-press"
            >
              {t.checkout.signInToOrder}
            </button>
            <a
              href={buildWhatsAppUrl(whatsappQuickOrderText)}
              target="_blank"
              rel="noopener noreferrer"
              className="h-11 px-4 rounded-full bg-[#25D366] hover:bg-[#1EBE5D] text-white text-xs sm:text-sm font-bold inline-flex items-center"
            >
              {t.checkout.orderOnWhatsapp}
            </a>
          </div>
        </div>
      ) : !isUserAuthVerified(firebaseUser) ? (
        <div
          data-testid="checkout-verify-gate"
          className="mb-6 bg-amber-50 border border-amber-300 text-amber-900 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        >
          <div>
            <p className="text-sm font-extrabold">{t.checkout.verifyEmailTitle}</p>
            <p className="text-xs text-amber-800 mt-0.5">{t.checkout.verifyEmailDesc}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={verifyingRefresh}
              onClick={async () => {
                setVerifyingRefresh(true);
                try {
                  await refreshFirebaseAuthUser();
                } finally {
                  setVerifyingRefresh(false);
                }
              }}
              className="h-10 px-4 rounded-full bg-[#131921] text-white text-xs font-bold disabled:opacity-60 btn-press"
            >
              {t.checkout.iveVerified}
            </button>
            <button
              type="button"
              onClick={() => {
                void resendFirebaseEmailVerification()
                  .then(() =>
                    showToast(
                      lang === 'bn' ? 'ভেরিফিকেশন ইমেইল পাঠানো হয়েছে।' : 'Verification email sent.',
                      'success'
                    )
                  )
                  .catch(() =>
                    showToast(
                      lang === 'bn' ? 'ইমেইল পাঠানো যায়নি।' : 'Could not send verification email.',
                      'error'
                    )
                  );
              }}
              className="h-10 px-4 rounded-full border border-amber-700 text-amber-900 text-xs font-bold"
            >
              {t.checkout.resendEmail}
            </button>
          </div>
        </div>
      ) : null}

      {submitError && (
        <div role="alert" className="mb-6 bg-red-50 border border-red-200 text-red-800 rounded-xl px-4 py-3 text-sm">
          {submitError}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-7 bg-white rounded-2xl border border-[#D5D9D9] p-5 sm:p-7 shadow-sm">
          {!reviewing ? (
            <form onSubmit={handleReview} noValidate className="space-y-6">
              {autofilledNotice && (
                <div className="bg-[#ECFDF5] border border-[#A7F3D0] text-[#065F46] rounded-xl px-3.5 py-2 text-xs font-medium flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{t.checkout.profileAutofilled}</span>
                </div>
              )}

              <div>
                <h2 className="font-display text-lg font-extrabold text-[#0F1111] mb-4">
                  {t.checkout.manualFormHeading}
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="sm:col-span-2">
                    <label htmlFor="chk-name" className="block text-xs font-bold text-[#0F1111] mb-1.5">
                      {t.checkout.fullName}
                    </label>
                    <input
                      id="chk-name"
                      type="text"
                      autoComplete="name"
                      value={form.fullName}
                      onChange={(e) => updateField('fullName', e.target.value)}
                      placeholder={lang === 'bn' ? 'যেমন: ফারহানা রহমান' : 'e.g. Farhana Rahman'}
                      className={`w-full h-11 px-3.5 rounded-lg border text-sm focus:border-[#FA8900] focus:outline-none ${
                        errors.fullName ? 'border-red-500' : 'border-[#D5D9D9]'
                      }`}
                    />
                    {errors.fullName && <p className="text-xs text-red-600 mt-1">{errors.fullName}</p>}
                  </div>

                  <div>
                    <label htmlFor="chk-mobile" className="block text-xs font-bold text-[#0F1111] mb-1.5">
                      {t.checkout.mobile}
                    </label>
                    <input
                      id="chk-mobile"
                      type="tel"
                      autoComplete="tel"
                      value={form.mobile}
                      onChange={(e) => updateField('mobile', e.target.value)}
                      placeholder="017XXXXXXXX"
                      className={`w-full h-11 px-3.5 rounded-lg border text-sm tabular-nums focus:border-[#FA8900] focus:outline-none ${
                        errors.mobile ? 'border-red-500' : 'border-[#D5D9D9]'
                      }`}
                    />
                    {errors.mobile && <p className="text-xs text-red-600 mt-1">{errors.mobile}</p>}
                  </div>

                  <div>
                    <label htmlFor="chk-email" className="block text-xs font-bold text-[#0F1111] mb-1.5">
                      {t.checkout.emailOptional}
                    </label>
                    <input
                      id="chk-email"
                      type="email"
                      autoComplete="email"
                      value={form.email}
                      onChange={(e) => updateField('email', e.target.value)}
                      placeholder="you@example.com"
                      className={`w-full h-11 px-3.5 rounded-lg border text-sm focus:border-[#FA8900] focus:outline-none ${
                        errors.email ? 'border-red-500' : 'border-[#D5D9D9]'
                      }`}
                    />
                    {errors.email && <p className="text-xs text-red-600 mt-1">{errors.email}</p>}
                  </div>
                </div>
              </div>

              <div className="pt-5 border-t border-[#E5E7EB]">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                  <div className="flex items-center gap-1.5 text-xs text-[#565959]">
                    <MapPin className="w-4 h-4 text-[#007185] shrink-0" />
                    <span>{t.checkout.manualAddressNote}</span>
                  </div>
                </div>

                {customerProfile?.savedAddresses && customerProfile.savedAddresses.length > 0 && (
                  <div className="mb-4 p-3 rounded-xl bg-[#F9FAFB] border border-[#E5E7EB] space-y-2">
                    <p className="text-xs font-bold text-[#0F1111]">{t.checkout.savedAddrHeading}</p>
                    <div className="flex flex-wrap gap-2">
                      {customerProfile.savedAddresses.slice(0, 4).map((addr) => (
                        <button
                          key={addr.id}
                          type="button"
                          onClick={() => {
                            const nextDiv = addr.division || form.division;
                            const nextDist = addr.district || form.district;
                            setForm((prev) => ({
                              ...prev,
                              fullName: addr.recipientName || prev.fullName,
                              mobile: addr.mobile || prev.mobile,
                              division: nextDiv,
                              district: nextDist,
                              upazila: addr.upazila || prev.upazila,
                              fullAddress: addr.fullAddress || prev.fullAddress,
                            }));
                            syncZoneForAddress(nextDiv, nextDist);
                            setErrors((prev) => ({
                              ...prev,
                              division: undefined,
                              district: undefined,
                            }));
                          }}
                          className="h-9 px-3 rounded-full bg-white hover:bg-[#FFFBEB] border border-[#D5D9D9] hover:border-[#FA8900] text-xs font-bold text-[#131921] btn-press"
                        >
                          {t.checkout.useSavedAddr}: {addr.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="mb-4">
                  <AddressAutocomplete
                    lang={lang}
                    fallbackDivision={form.division}
                    fallbackDistrict={form.district}
                    onSelectAddress={(parsed: ParsedBangladeshAddress) => {
                      const matchedDiv =
                        BANGLADESH_DIVISIONS.find((d) => d.name === parsed.division) ||
                        BANGLADESH_DIVISIONS.find((d) => d.name === form.division);
                      const nextDivision = matchedDiv?.name || form.division;
                      const nextDistrict =
                        matchedDiv && matchedDiv.districts.includes(parsed.district)
                          ? parsed.district
                          : matchedDiv?.districts.includes(form.district)
                          ? form.district
                          : matchedDiv?.districts[0] || form.district;
                      setForm((prev) => ({
                        ...prev,
                        division: nextDivision,
                        district: nextDistrict,
                        upazila: parsed.upazila || prev.upazila,
                        areaVillage: parsed.areaVillage || prev.areaVillage,
                        fullAddress: parsed.fullAddress.slice(0, 300) || prev.fullAddress,
                        landmark: parsed.landmark ? parsed.landmark.slice(0, 120) : prev.landmark,
                      }));
                      syncZoneForAddress(nextDivision, nextDistrict);
                      setErrors((prev) => ({
                        ...prev,
                        division: undefined,
                        district: undefined,
                        upazila: undefined,
                        fullAddress: undefined,
                      }));
                      setMapsAutofilledNotice(true);
                    }}
                  />
                  {mapsAutofilledNotice && (
                    <div className="mt-2 bg-[#ECFDF5] border border-[#A7F3D0] text-[#065F46] rounded-lg px-3 py-1.5 text-xs font-medium flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        {lang === 'bn'
                          ? 'ঠিকানা পূরণ হয়েছে — প্রয়োজনে নিচের যেকোনো ঘর পরিবর্তন করুন।'
                          : 'Address autofilled — feel free to edit any field below.'}
                      </span>
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#F0F9FF] border border-[#BAE6FD] text-xs text-[#0C4A6E]">
                    <span>
                      {lang === 'bn' ? 'নির্বাচিত ডেলিভারি এলাকা:' : 'Selected delivery zone:'}{' '}
                      <strong>
                        {zone === 'inside-dhaka' ? t.tracking.insideDhaka : t.tracking.outsideDhaka}
                      </strong>{' '}
                      <span className="tabular-nums font-bold">({formatBDT(totals.deliveryCharge)})</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const nextZone = zone === 'inside-dhaka' ? 'outside-dhaka' : 'inside-dhaka';
                        setDeliveryLabel(deliveryZoneToLabel(nextZone));
                        setZoneChangedNotice(null);
                        if (nextZone === 'inside-dhaka') {
                          setForm((prev) => ({ ...prev, division: 'Dhaka', district: 'Dhaka' }));
                          setErrors((prev) => ({ ...prev, division: undefined, district: undefined }));
                        } else if (form.division === 'Dhaka' && form.district === 'Dhaka') {
                          setForm((prev) => ({ ...prev, division: '', district: '' }));
                        }
                      }}
                      className="font-bold text-[#007185] hover:underline cursor-pointer"
                    >
                      {lang === 'bn' ? 'এলাকা পরিবর্তন করুন' : 'Switch zone'}
                    </button>
                  </div>

                  {zoneChangedNotice && (
                    <div
                      role="status"
                      className="sm:col-span-2 px-3 py-2 rounded-lg bg-[#FFFBEB] border border-[#FCD34D] text-xs text-[#92400E] font-medium"
                    >
                      {zoneChangedNotice}
                    </div>
                  )}

                  <div>
                    <label htmlFor="chk-division" className="block text-xs font-bold text-[#0F1111] mb-1.5">
                      {t.checkout.division}
                    </label>
                    <select
                      id="chk-division"
                      value={form.division}
                      onChange={(e) => updateField('division', e.target.value)}
                      className={`w-full h-11 px-3 rounded-lg border bg-white text-sm ${
                        errors.division ? 'border-red-500' : 'border-[#D5D9D9]'
                      }`}
                    >
                      <option value="">
                        {lang === 'bn' ? 'বিভাগ নির্বাচন করুন' : 'Select division'}
                      </option>
                      {BANGLADESH_DIVISIONS.map((d) => (
                        <option key={d.name} value={d.name}>
                          {d.name}
                        </option>
                      ))}
                    </select>
                    {errors.division && <p className="text-xs text-red-600 mt-1">{errors.division}</p>}
                  </div>

                  <div>
                    <label htmlFor="chk-district" className="block text-xs font-bold text-[#0F1111] mb-1.5">
                      {t.checkout.district}
                    </label>
                    <select
                      id="chk-district"
                      value={form.district}
                      onChange={(e) => updateField('district', e.target.value)}
                      className={`w-full h-11 px-3 rounded-lg border bg-white text-sm ${
                        errors.district ? 'border-red-500' : 'border-[#D5D9D9]'
                      }`}
                    >
                      <option value="">
                        {lang === 'bn' ? 'জেলা নির্বাচন করুন' : 'Select district'}
                      </option>
                      {districts.map((dist) => (
                        <option key={dist} value={dist}>
                          {dist}
                        </option>
                      ))}
                    </select>
                    {errors.district && <p className="text-xs text-red-600 mt-1">{errors.district}</p>}
                  </div>

                  <div>
                    <label htmlFor="chk-upazila" className="block text-xs font-bold text-[#0F1111] mb-1.5">
                      {t.checkout.upazila}
                    </label>
                    <input
                      id="chk-upazila"
                      type="text"
                      maxLength={80}
                      value={form.upazila}
                      onChange={(e) => updateField('upazila', e.target.value)}
                      placeholder={t.checkout.upazilaPlaceholder}
                      className={`w-full h-11 px-3.5 rounded-lg border text-sm focus:border-[#FA8900] focus:outline-none ${
                        errors.upazila ? 'border-red-500' : 'border-[#D5D9D9]'
                      }`}
                    />
                    {errors.upazila && <p className="text-xs text-red-600 mt-1">{errors.upazila}</p>}
                  </div>

                  <div>
                    <label htmlFor="chk-area" className="block text-xs font-bold text-[#0F1111] mb-1.5">
                      {t.checkout.areaVillage}
                    </label>
                    <input
                      id="chk-area"
                      type="text"
                      value={form.areaVillage}
                      onChange={(e) => updateField('areaVillage', e.target.value)}
                      placeholder={t.checkout.areaPlaceholder}
                      className="w-full h-11 px-3.5 rounded-lg border border-[#D5D9D9] text-sm focus:border-[#FA8900] focus:outline-none"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label htmlFor="chk-address" className="block text-xs font-bold text-[#0F1111] mb-1.5">
                      {t.checkout.fullAddress}
                    </label>
                    <textarea
                      id="chk-address"
                      rows={3}
                      maxLength={300}
                      value={form.fullAddress}
                      onChange={(e) => updateField('fullAddress', e.target.value)}
                      placeholder={t.checkout.fullAddressPlaceholder}
                      className={`w-full p-3.5 rounded-lg border text-sm focus:border-[#FA8900] focus:outline-none ${
                        errors.fullAddress ? 'border-red-500' : 'border-[#D5D9D9]'
                      }`}
                    />
                    {errors.fullAddress && <p className="text-xs text-red-600 mt-1">{errors.fullAddress}</p>}
                  </div>

                  <div>
                    <label htmlFor="chk-landmark" className="block text-xs font-bold text-[#0F1111] mb-1.5">
                      {t.checkout.landmarkOptional}
                    </label>
                    <input
                      id="chk-landmark"
                      type="text"
                      maxLength={120}
                      value={form.landmark}
                      onChange={(e) => updateField('landmark', e.target.value)}
                      placeholder={t.checkout.landmarkPlaceholder}
                      className="w-full h-11 px-3.5 rounded-lg border border-[#D5D9D9] text-sm focus:border-[#FA8900] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label htmlFor="chk-note" className="block text-xs font-bold text-[#0F1111] mb-1.5">
                      {t.checkout.instructionsOptional}
                    </label>
                    <input
                      id="chk-note"
                      type="text"
                      maxLength={200}
                      value={form.instructions}
                      onChange={(e) => updateField('instructions', e.target.value)}
                      placeholder={t.checkout.instructionsPlaceholder}
                      className="w-full h-11 px-3.5 rounded-lg border border-[#D5D9D9] text-sm focus:border-[#FA8900] focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              <div className="pt-5 border-t border-[#E5E7EB] space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-display text-lg font-extrabold text-[#0F1111]">
                    {t.checkout.paymentHeading}
                  </h2>
                  {advRecommended && showAdvanceOption && (
                    <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-blue-50 text-[#1D4ED8] border border-blue-200">
                      {lang === 'bn'
                        ? 'ঢাকার বাইরে/বড় অর্ডারে অগ্রিম ডেলিভারি সুপারিশকৃত'
                        : 'Advance delivery recommended for this order'}
                    </span>
                  )}
                </div>

                {/* Option 1: Full COD (default) */}
                <label
                  className={`p-4 rounded-xl border-2 flex items-start gap-3 cursor-pointer transition-colors ${
                    !isAdvanceSelected
                      ? 'border-[#FA8900] bg-[#FFFBEB]'
                      : 'border-[#E2E8F0] bg-white hover:border-[#CBD5E1]'
                  }`}
                >
                  <input
                    type="radio"
                    name="paymentChoice"
                    checked={!isAdvanceSelected}
                    onChange={() => {
                      setPaymentChoice('full_cod');
                      setAdvError('');
                    }}
                    className="w-4 h-4 mt-1 accent-[#FA8900] shrink-0"
                  />
                  <Banknote className="w-5 h-5 text-[#B45309] shrink-0 mt-0.5" />
                  <div className="flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm font-bold text-[#0F1111]">{t.checkout.codLabel}</p>
                      <span className="text-xs font-extrabold text-emerald-700 tabular-nums">
                        {lang === 'bn' ? 'এখন ৳০' : 'Pay ৳0 now'}
                      </span>
                    </div>
                    <p className="text-xs text-[#78350F] mt-0.5">{t.checkout.codDesc}</p>
                  </div>
                </label>

                {/* Option 2: Optional Advance Delivery Charge */}
                {showAdvanceOption && (
                  <div
                    className={`rounded-xl border-2 transition-colors ${
                      isAdvanceSelected
                        ? 'border-[#1D4ED8] bg-[#EFF6FF]/60'
                        : 'border-[#E2E8F0] bg-white hover:border-[#CBD5E1]'
                    }`}
                  >
                    <label className="p-4 flex items-start gap-3 cursor-pointer">
                      <input
                        type="radio"
                        name="paymentChoice"
                        checked={isAdvanceSelected}
                        onChange={() => {
                          setPaymentChoice('advance_delivery');
                          setAdvError('');
                        }}
                        className="w-4 h-4 mt-1 accent-[#1D4ED8] shrink-0"
                      />
                      <Wallet className="w-5 h-5 text-[#1D4ED8] shrink-0 mt-0.5" />
                      <div className="flex-1">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-sm font-bold text-[#0F1111]">
                            {lang === 'bn'
                              ? 'শুধু ডেলিভারি চার্জ অগ্রিম পরিশোধ (ঐচ্ছিক)'
                              : 'Pay Delivery Charge in Advance (Optional)'}
                          </p>
                          <span className="text-xs font-extrabold text-[#1D4ED8] tabular-nums">
                            {lang === 'bn'
                              ? `এখন ${formatBDT(totals.deliveryCharge)}`
                              : `Now ${formatBDT(totals.deliveryCharge)}`}
                          </span>
                        </div>
                        <p className="text-xs text-[#334155] mt-0.5 leading-relaxed">
                          {lang === 'bn' ? advCfg.noteBn : advCfg.noteEn}
                        </p>
                      </div>
                    </label>

                    {isAdvanceSelected && (
                      <div className="px-4 pb-4 pt-1 border-t border-blue-200/70 space-y-3 text-xs">
                        {configuredMfsMethods.length > 0 ? (
                          <>
                            <div className="flex flex-wrap gap-2 pt-2">
                              {configuredMfsMethods.map((m) => (
                                <button
                                  key={m.provider}
                                  type="button"
                                  onClick={() => setAdvProvider(m.provider)}
                                  className={`h-8 px-3.5 rounded-lg font-bold border transition-colors cursor-pointer ${
                                    activeSelectedMfs?.provider === m.provider
                                      ? 'bg-[#1D4ED8] border-[#1D4ED8] text-white'
                                      : 'bg-white border-[#CBD5E1] text-[#0F172A] hover:border-[#93C5FD]'
                                  }`}
                                >
                                  {m.provider} ({m.accountType})
                                </button>
                              ))}
                            </div>

                            {activeSelectedMfs && (
                              <div className="rounded-lg bg-white border border-blue-200 px-3 py-2.5 flex flex-wrap items-center justify-between gap-2">
                                <div>
                                  <span className="text-[#475569] block">
                                    {lang === 'bn'
                                      ? `${activeSelectedMfs.provider} (${activeSelectedMfs.accountType}) নম্বরে ${formatBDT(totals.deliveryCharge)} পাঠান:`
                                      : `Send ${formatBDT(totals.deliveryCharge)} to ${activeSelectedMfs.provider} (${activeSelectedMfs.accountType}):`}
                                  </span>
                                  <span className="font-mono text-sm font-extrabold text-[#0F172A]">
                                    {activeSelectedMfs.number}
                                  </span>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => {
                                    navigator.clipboard?.writeText(activeSelectedMfs.number).catch(() => undefined);
                                    showToast(
                                      lang === 'bn'
                                        ? `${activeSelectedMfs.provider} নম্বর কপি হয়েছে।`
                                        : `Copied ${activeSelectedMfs.provider} number.`,
                                      'success'
                                    );
                                  }}
                                  className="h-8 px-3 rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] hover:bg-[#E2E8F0] font-bold text-[#0F172A] inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <Copy className="w-3.5 h-3.5" />
                                  <span>{lang === 'bn' ? 'কপি' : 'Copy'}</span>
                                </button>
                              </div>
                            )}

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                              <div>
                                <label className="block font-bold text-[#0F1111] mb-1">
                                  {lang === 'bn' ? 'প্রেরক মোবাইল নম্বর *' : 'Sender Mobile Number *'}
                                </label>
                                <input
                                  type="tel"
                                  value={advSenderPhone}
                                  onChange={(e) => {
                                    setAdvSenderPhone(e.target.value);
                                    setAdvError('');
                                  }}
                                  placeholder="01XXXXXXXXX"
                                  className="w-full h-10 px-3 rounded-lg border border-[#CBD5E1] bg-white font-mono text-xs"
                                />
                              </div>
                              <div>
                                <label className="block font-bold text-[#0F1111] mb-1">
                                  {lang === 'bn' ? 'ট্রানজেকশন আইডি (TrxID) *' : 'Transaction ID (TrxID) *'}
                                </label>
                                <input
                                  type="text"
                                  value={advTrxId}
                                  onChange={(e) => {
                                    setAdvTrxId(e.target.value.toUpperCase());
                                    setAdvError('');
                                  }}
                                  placeholder="e.g. BL74K92X1Q"
                                  className="w-full h-10 px-3 rounded-lg border border-[#CBD5E1] bg-white font-mono text-xs uppercase"
                                />
                              </div>
                            </div>
                          </>
                        ) : (
                          <div className="rounded-lg bg-white border border-blue-200 p-3 text-[#334155] leading-relaxed">
                            {lang === 'bn'
                              ? `অর্ডার সাবমিট করার পর আমাদের টিম কল/WhatsApp-এ যোগাযোগ করে ডেলিভারি চার্জ (${formatBDT(totals.deliveryCharge)}) পরিশোধের bKash/Nagad নম্বর জানাবে। বাকি ${formatBDT(payOnDeliveryDisplay)} পণ্য হাতে পেয়ে পরিশোধ করবেন।`
                              : `After you submit this order, our team will contact you via Call/WhatsApp to share our verified bKash/Nagad number for the ${formatBDT(totals.deliveryCharge)} delivery fee. Pay the remaining ${formatBDT(payOnDeliveryDisplay)} on delivery.`}
                          </div>
                        )}

                        {advError && (
                          <p className="text-[11px] font-bold text-red-600">{advError}</p>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>

              <button
                type="submit"
                disabled={hasUnavailableItem}
                className="w-full h-12 rounded-full bg-[#FFD814] hover:bg-[#F7CA00] disabled:bg-[#E5E7EB] border border-[#FCD200] text-[#0F1111] text-sm sm:text-base font-extrabold shadow-sm transition-all btn-press"
              >
                {lang === 'bn' ? 'অর্ডার যাচাই করুন' : 'Review Order'}
              </button>
            </form>
          ) : (
            <div className="space-y-6">
              <div className="flex items-center justify-between gap-2 pb-4 border-b border-[#E5E7EB]">
                <h2 className="font-display text-xl font-extrabold text-[#0F1111]">
                  {lang === 'bn' ? 'অর্ডারটি যাচাই করুন' : 'Review Your Order'}
                </h2>
                <button
                  type="button"
                  onClick={() => setReviewing(false)}
                  className="text-sm font-bold text-[#007185] hover:underline"
                >
                  {lang === 'bn' ? 'তথ্য পরিবর্তন' : 'Edit details'}
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm bg-[#F9FAFB] p-4 rounded-xl border border-[#E5E7EB]">
                <div>
                  <p className="text-xs font-bold text-[#565959] mb-1">
                    {lang === 'bn' ? 'গ্রাহক' : 'Recipient'}
                  </p>
                  <p className="font-bold text-[#0F1111]">{form.fullName}</p>
                  <p className="text-[#374151] tabular-nums">{form.mobile}</p>
                  {form.email && <p className="text-[#374151]">{form.email}</p>}
                </div>
                <div>
                  <p className="text-xs font-bold text-[#565959] mb-1">
                    {t.confirmation.deliveryAddress}
                  </p>
                  <p className="text-[#0F1111]">{composedPreview.fullAddress}</p>
                  <p className="text-[#374151]">
                    {form.upazila}, {form.district}, {form.division}
                  </p>
                  {composedPreview.instructions && (
                    <p className="text-xs text-[#565959] mt-1">{composedPreview.instructions}</p>
                  )}
                </div>
              </div>

              <div className="p-4 rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] flex items-start gap-3 text-sm text-[#065F46]">
                <CheckCircle2 className="w-5 h-5 text-[#007600] shrink-0 mt-0.5" />
                <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
                  <span className="font-semibold">
                    {isAdvanceSelected
                      ? lang === 'bn'
                        ? 'অগ্রিম ডেলিভারি চার্জ (ম্যানুয়াল যাচাই)'
                        : 'Advance Delivery Charge (Manual Verification)'
                      : t.checkout.codLabel}
                  </span>
                  <span>
                    {lang === 'bn' ? 'এখন পরিশোধ:' : 'Pay now:'}{' '}
                    <strong className="tabular-nums">{formatBDT(payNowDisplay)}</strong>
                  </span>
                  <span>
                    {lang === 'bn' ? 'ডেলিভারিতে পরিশোধ:' : 'Pay on delivery:'}{' '}
                    <strong className="tabular-nums">{formatBDT(payOnDeliveryDisplay)}</strong>
                  </span>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-3">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => setReviewing(false)}
                  className="h-12 px-6 rounded-full border border-[#D5D9D9] text-sm font-bold text-[#0F1111] disabled:opacity-50 btn-press"
                >
                  {t.common.back}
                </button>
                <button
                  type="button"
                  disabled={submitting || !firebaseUser || !isUserAuthVerified(firebaseUser) || hasUnavailableItem}
                  onClick={() => void handlePlaceOrder()}
                  className="flex-1 h-12 px-6 rounded-full bg-[#FA8900] hover:bg-[#E07900] disabled:bg-[#D5D9D9] text-white text-sm sm:text-base font-extrabold flex items-center justify-center gap-2 shadow-sm transition-all btn-press"
                >
                  <Lock className="w-4 h-4" />
                  <span>{submitting ? t.checkout.submittingOrder : t.checkout.submitOrder}</span>
                </button>
              </div>
            </div>
          )}
        </section>

        {/* Order Summary Rail */}
        <aside className="lg:col-span-5 bg-white rounded-2xl border border-[#D5D9D9] p-5 sm:p-6 space-y-5 lg:sticky lg:top-32 shadow-sm">
          <h2 className="font-display text-lg font-extrabold text-[#0F1111]">{t.cart.orderSummary}</h2>
          <ul className="divide-y divide-[#E5E7EB] max-h-80 overflow-y-auto pr-1">
            {liveCart.map((item) => (
              <li key={`${item.productId}-${item.variantId || ''}`} className="py-3 flex justify-between gap-3 text-sm">
                <div className="min-w-0">
                  <p className="font-semibold text-[#0F1111] line-clamp-1">{item.name}</p>
                  <p className="text-xs text-[#565959]">
                    {lang === 'bn' ? `পরিমাণ ${item.quantity}` : `Qty ${item.quantity}`}
                    {item.variantLabel ? ` · ${item.variantLabel}` : ''}
                  </p>
                  {!item.liveAvailable && (
                    <p className="text-[11px] font-bold text-red-600">{t.cart.unavailableWarning}</p>
                  )}
                </div>
                <span className="font-bold text-[#0F1111] tabular-nums shrink-0">
                  {formatBDT(item.sellingPrice * item.quantity)}
                </span>
              </li>
            ))}
          </ul>

          {/* Coupon Input */}
          <div className="rounded-xl border border-dashed border-[#FA8900] bg-[#FFFBEB] p-3 space-y-2">
            <div className="flex items-center justify-between text-xs font-bold text-[#92400E]">
              <label htmlFor="chk-coupon" className="flex items-center gap-1.5 cursor-pointer">
                <Tag className="w-3.5 h-3.5 text-[#FA8900]" />
                {t.cart.haveCoupon}
              </label>
              {activeCoupon && (
                <button
                  type="button"
                  onClick={() => {
                    clearCoupon();
                    setResolvedCouponDef(null);
                    setCouponInput('');
                    setCouponError('');
                  }}
                  className="text-[11px] text-[#CC0C39] hover:underline"
                >
                  {t.common.remove}
                </button>
              )}
            </div>
            <div className="flex items-stretch gap-2">
              <input
                id="chk-coupon"
                type="text"
                value={couponInput}
                onChange={(e) => {
                  setCouponInput(e.target.value.toUpperCase());
                  setCouponError('');
                }}
                placeholder={t.cart.couponPlaceholder}
                className="flex-1 min-w-0 h-10 px-2.5 rounded-lg border border-[#FDBA74] bg-white text-xs font-mono font-bold placeholder:font-sans placeholder:font-normal text-[#0F1111] focus:outline-none"
              />
              <button
                type="button"
                disabled={checkingCoupon}
                onClick={() => void handleApplyCoupon()}
                className="h-10 px-4 rounded-lg bg-[#232F3E] hover:bg-[#131921] text-white text-xs font-bold disabled:opacity-60 btn-press"
              >
                {checkingCoupon ? '...' : t.common.apply}
              </button>
            </div>
            {displayedCouponError && <p className="text-[11px] text-[#CC0C39] font-semibold">{displayedCouponError}</p>}
            {activeCoupon && (
              <p className="text-[11px] text-[#007600] font-bold flex items-center gap-1">
                <Check className="w-3.5 h-3.5" />
                {activeCoupon.code} (-{formatBDT(activeCoupon.discountAmount)})
              </p>
            )}
          </div>

          <div className="border-t border-[#E5E7EB] pt-4 space-y-2 text-sm">
            <div className="flex justify-between text-[#374151]">
              <span>{lang === 'bn' ? 'পণ্যের মোট মূল্য' : t.cart.subtotal}</span>
              <span className="tabular-nums font-semibold text-[#0F1111]">{formatBDT(totals.subtotal)}</span>
            </div>
            {activeCoupon && (
              <div className="flex justify-between text-[#007600] font-semibold">
                <span>
                  {lang === 'bn' ? 'ডিসকাউন্ট' : t.cart.couponLabel} ({activeCoupon.code})
                </span>
                <span className="tabular-nums">-{formatBDT(activeCoupon.discountAmount)}</span>
              </div>
            )}
            <div className="flex justify-between items-start gap-2 text-[#374151]">
              <div>
                <span>
                  {lang === 'bn' ? 'ডেলিভারি চার্জ' : t.cart.estDelivery} (
                  {zone === 'inside-dhaka' ? t.tracking.insideDhaka : t.tracking.outsideDhaka})
                </span>
                {settings.deliveryRatesConfirmed === false && (
                  <span className="block text-[10px] font-semibold text-amber-700">
                    {t.common.pendingConfirmation}
                  </span>
                )}
              </div>
              <span className="tabular-nums font-semibold text-[#0F1111]">
                {formatBDT(totals.deliveryCharge)}
              </span>
            </div>
          </div>

          <div className="border-t border-[#D5D9D9] pt-4 space-y-2">
            <div className="flex justify-between items-baseline">
              <span className="font-bold text-[#0F1111]">
                {lang === 'bn' ? 'সর্বমোট' : 'Total order amount'}
              </span>
              <span className="font-display text-2xl font-extrabold text-[#B12704] tabular-nums">
                {formatBDT(payableTotal)}
              </span>
            </div>
            <div
              data-testid="checkout-cod-breakdown"
              className="rounded-xl bg-[#F0FDF4] border border-[#BBF7D0] px-3.5 py-2.5 space-y-1 text-xs"
            >
              <div className="flex justify-between items-center text-[#166534]">
                <span className="font-semibold">
                  {isAdvanceSelected
                    ? lang === 'bn'
                      ? 'অগ্রিম ডেলিভারি চার্জ'
                      : 'Advance delivery fee'
                    : lang === 'bn'
                      ? 'এখন পরিশোধ করতে হবে'
                      : 'Pay now'}
                </span>
                <span className="font-extrabold tabular-nums">{formatBDT(payNowDisplay)}</span>
              </div>
              <div className="flex justify-between items-center text-[#0F172A]">
                <span className="font-semibold">
                  {lang === 'bn' ? 'পণ্য হাতে পেয়ে পরিশোধ করবেন' : 'Pay on delivery (COD)'}
                </span>
                <span className="font-extrabold tabular-nums">{formatBDT(payOnDeliveryDisplay)}</span>
              </div>
              {isAdvanceSelected && (
                <p className="text-[11px] text-[#1D4ED8] pt-0.5">
                  {lang === 'bn'
                    ? 'TrxID যাচাই হওয়ার পর ডেলিভারিতে বাকি টাকা পরিশোধ করবেন।'
                    : 'Remaining COD applies after manual verification of delivery charge.'}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-start gap-2 text-xs text-[#565959] leading-relaxed">
            <ShieldCheck className="w-4 h-4 text-[#007600] shrink-0 mt-0.5" />
            <span>{t.checkout.reviewNote}</span>
          </div>
        </aside>
      </div>
    </main>
  );
};
