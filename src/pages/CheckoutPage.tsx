import React, { useMemo, useRef, useState } from 'react';
import { Banknote, Check, CheckCircle2, Lock, ShieldCheck, Tag } from 'lucide-react';
import { usePageSeo, useStore } from '../context/StoreContext';
import { BANGLADESH_DIVISIONS, isInsideDhaka } from '../config/bangladeshLocations';
import {
  calculateCartTotals,
  formatBDT,
  validateCheckoutForm,
  type CheckoutFormInput,
} from '../utils/commerce';
import { evaluateCoupon, type AppliedCoupon } from '../utils/coupons';
import { lookupCouponByCode, submitCustomerOrderRequest } from '../utils/firestoreDb';
import { buildWhatsAppUrl } from '../config/siteConfig';

export const CheckoutPage: React.FC = () => {
  const {
    cart,
    settings,
    customerProfile,
    firebaseUser,
    appliedCouponCode,
    setAppliedCouponCode,
    clearCoupon,
    clearCart,
    setLastCreatedOrder,
    navigate,
    showToast,
  } = useStore();

  usePageSeo('Checkout', 'Complete your Cash on Delivery order at BazarMart BD.');

  const idempotencyKeyRef = useRef<string>(
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID()
      : `ord-${Date.now()}-${Math.random().toString(36).slice(2)}`
  );

  const [form, setForm] = useState<CheckoutFormInput & { instructions: string }>({
    fullName: customerProfile?.fullName || '',
    mobile: customerProfile?.mobile || '',
    email: customerProfile?.email || '',
    division: 'Dhaka',
    district: 'Dhaka',
    upazila: '',
    fullAddress: '',
    instructions: '',
  });
  const [couponInput, setCouponInput] = useState(appliedCouponCode || '');
  const [resolvedCoupon, setResolvedCoupon] = useState<AppliedCoupon | null>(null);
  const [couponError, setCouponError] = useState('');
  const [checkingCoupon, setCheckingCoupon] = useState(false);

  const [errors, setErrors] = useState<Partial<Record<keyof CheckoutFormInput, string>>>({});
  const [reviewing, setReviewing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const districts = useMemo(() => {
    const found = BANGLADESH_DIVISIONS.find((d) => d.name === form.division);
    return found?.districts || [];
  }, [form.division]);

  const zone = isInsideDhaka(form.division, form.district) ? 'inside-dhaka' : 'outside-dhaka';
  const totals = calculateCartTotals(cart, zone, settings);
  const couponEval = appliedCouponCode ? evaluateCoupon(appliedCouponCode, totals.subtotal) : null;
  const activeCoupon =
    resolvedCoupon && appliedCouponCode && resolvedCoupon.code === appliedCouponCode
      ? {
          ...resolvedCoupon,
          discountAmount: Math.min(resolvedCoupon.discountAmount, totals.subtotal),
        }
      : couponEval?.valid && couponEval.coupon
      ? couponEval.coupon
      : null;
  const payableTotal = Math.max(0, totals.total - (activeCoupon?.discountAmount || 0));

  if (cart.length === 0) {
    return (
      <main className="max-w-[1440px] mx-auto px-4 lg:px-6 py-16 text-center space-y-4">
        <h1 className="font-display text-2xl font-extrabold text-[#0F1111]">Your cart is empty</h1>
        <p className="text-sm text-[#565959]">Add at least one product before proceeding to checkout.</p>
        <button
          type="button"
          onClick={() => navigate('/search')}
          className="h-10 px-5 rounded-full bg-[#FFD814] border border-[#FCD200] text-[#0F1111] text-sm font-bold btn-press"
        >
          Browse Products
        </button>
      </main>
    );
  }

  const updateField = (key: keyof typeof form, value: string) => {
    setForm((prev) => {
      if (key === 'division') {
        const nextDiv = BANGLADESH_DIVISIONS.find((d) => d.name === value);
        return { ...prev, division: value, district: nextDiv?.districts[0] || '' };
      }
      return { ...prev, [key]: value };
    });
    if (key in errors) {
      setErrors((prev) => ({ ...prev, [key]: undefined }));
    }
  };

  const handleApplyCoupon = async () => {
    const code = couponInput.trim().toUpperCase();
    if (!code) {
      setCouponError('Enter a coupon code.');
      return;
    }
    setCheckingCoupon(true);
    setCouponError('');
    try {
      const res = await lookupCouponByCode(code, totals.subtotal);
      if (res.valid && res.coupon) {
        setResolvedCoupon(res.coupon);
        setAppliedCouponCode(res.coupon.code);
        setCouponInput(res.coupon.code);
        showToast(`Coupon ${res.coupon.code} applied (final eligibility verified on review).`, 'success');
      } else {
        setResolvedCoupon(null);
        setCouponError(res.error || 'Invalid coupon code.');
      }
    } catch (err) {
      const msg =
        err && typeof err === 'object' && 'message' in err
          ? String((err as { message: string }).message)
          : 'Could not validate coupon.';
      setCouponError(msg);
    } finally {
      setCheckingCoupon(false);
    }
  };

  const handleReview = (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    const nextErrors = validateCheckoutForm(form);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      showToast('Please correct the highlighted checkout fields.', 'error');
      return;
    }
    setReviewing(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handlePlaceOrder = async () => {
    if (submitting) return;
    if (!firebaseUser) {
      setSubmitError('Please sign in with Google or a verified email account before placing an order online.');
      return;
    }
    if (!firebaseUser.emailVerified) {
      setSubmitError('Please verify your email address from your Account page before placing an order online.');
      return;
    }
    setSubmitting(true);
    setSubmitError(null);
    try {
      const order = await submitCustomerOrderRequest({
        ownerId: firebaseUser.uid,
        customerName: form.fullName,
        mobile: form.mobile,
        email: form.email || undefined,
        address: {
          division: form.division,
          district: form.district,
          upazila: form.upazila,
          fullAddress: form.fullAddress,
          instructions: form.instructions || undefined,
        },
        items: cart.map((it) => ({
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
        idempotencyKey: idempotencyKeyRef.current,
      });

      setLastCreatedOrder(order);
      clearCart();
      clearCoupon();
      navigate('/order-confirmation');
    } catch (err) {
      const msg =
        err && typeof err === 'object' && 'message' in err
          ? String((err as { message: string }).message)
          : 'Could not submit your order request. Please try again.';
      setSubmitError(msg);
      showToast(msg, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="max-w-[1440px] mx-auto px-4 lg:px-6 py-8">
      <div className="mb-6">
        <p className="text-xs font-bold text-[#007185] uppercase tracking-wide mb-1">
          Step {reviewing ? '2' : '1'} of 2 · {reviewing ? 'Review & Confirm' : 'Delivery Details'}
        </p>
        <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[#0F1111]">
          Checkout (Cash on Delivery)
        </h1>
      </div>

      {!firebaseUser ? (
        <div
          data-testid="checkout-auth-gate"
          className="mb-6 bg-[#EFF6FF] border border-[#BFDBFE] text-[#0B1F3A] rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4"
        >
          <div className="space-y-1 max-w-2xl">
            <p className="text-sm font-extrabold">Sign in required for online order requests</p>
            <p className="text-xs text-[#334155]">
              To protect your order privacy and prevent spam, please sign in with Google or a verified email account before submitting an online order request. Prefer to order quickly without an account? Message us on WhatsApp.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => navigate('/login')}
              className="h-10 px-5 rounded-full bg-[#FFD814] hover:bg-[#F7CA00] border border-[#FCD200] text-[#0F1111] text-xs font-extrabold btn-press"
            >
              Sign In / Create Account
            </button>
            <a
              href={buildWhatsAppUrl('Assalamualaikum, BazarMart BD! আমি একটি অর্ডার করতে চাই।')}
              target="_blank"
              rel="noopener noreferrer"
              className="h-10 px-4 rounded-full bg-[#25D366] text-white text-xs font-bold inline-flex items-center"
            >
              Order via WhatsApp
            </a>
          </div>
        </div>
      ) : !firebaseUser.emailVerified ? (
        <div
          data-testid="checkout-verify-gate"
          className="mb-6 bg-amber-50 border border-amber-300 text-amber-900 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4"
        >
          <div>
            <p className="text-sm font-extrabold">Email verification required</p>
            <p className="text-xs text-amber-800 mt-0.5">
              Verify your email address on your Account page before placing an online order request.
            </p>
          </div>
          <button
            type="button"
            onClick={() => navigate('/account')}
            className="h-10 px-5 rounded-full bg-[#131921] text-white text-xs font-bold btn-press"
          >
            Go to Account
          </button>
        </div>
      ) : null}

      {submitError && (
        <div role="alert" className="mb-6 bg-red-50 border border-red-200 text-red-800 rounded-xl px-4 py-3 text-sm">
          {submitError}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-7 bg-white rounded-2xl border border-[#D5D9D9] p-6 lg:p-8 shadow-sm">
          {!reviewing ? (
            <form onSubmit={handleReview} noValidate className="space-y-6">
              <div>
                <h2 className="font-display text-lg font-extrabold text-[#0F1111] mb-4">
                  Customer Information
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="sm:col-span-2">
                    <label htmlFor="chk-name" className="block text-xs font-bold text-[#0F1111] mb-1.5">
                      Full Name *
                    </label>
                    <input
                      id="chk-name"
                      type="text"
                      value={form.fullName}
                      onChange={(e) => updateField('fullName', e.target.value)}
                      placeholder="e.g. Farhana Rahman"
                      className={`w-full h-11 px-3.5 rounded-lg border text-sm focus:border-[#FA8900] focus:outline-none ${
                        errors.fullName ? 'border-red-500' : 'border-[#D5D9D9]'
                      }`}
                    />
                    {errors.fullName && <p className="text-xs text-red-600 mt-1">{errors.fullName}</p>}
                  </div>

                  <div>
                    <label htmlFor="chk-mobile" className="block text-xs font-bold text-[#0F1111] mb-1.5">
                      Mobile Number (Bangladesh) *
                    </label>
                    <input
                      id="chk-mobile"
                      type="tel"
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
                      Email (optional)
                    </label>
                    <input
                      id="chk-email"
                      type="email"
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
                <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                  <h2 className="font-display text-lg font-extrabold text-[#0F1111]">
                    Delivery Address
                  </h2>
                  {customerProfile?.savedAddresses && customerProfile.savedAddresses.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {customerProfile.savedAddresses.slice(0, 3).map((addr) => (
                        <button
                          key={addr.id}
                          type="button"
                          onClick={() =>
                            setForm((prev) => ({
                              ...prev,
                              fullName: addr.recipientName || prev.fullName,
                              mobile: addr.mobile || prev.mobile,
                              division: addr.division || prev.division,
                              district: addr.district || prev.district,
                              upazila: addr.upazila || prev.upazila,
                              fullAddress: addr.fullAddress || prev.fullAddress,
                            }))
                          }
                          className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-[#F0F2F2] hover:bg-[#E3E6E6] border border-[#D5D9D9] text-[#131921]"
                        >
                          Use: {addr.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="chk-division" className="block text-xs font-bold text-[#0F1111] mb-1.5">
                      Division *
                    </label>
                    <select
                      id="chk-division"
                      value={form.division}
                      onChange={(e) => updateField('division', e.target.value)}
                      className="w-full h-11 px-3 rounded-lg border border-[#D5D9D9] bg-white text-sm"
                    >
                      {BANGLADESH_DIVISIONS.map((d) => (
                        <option key={d.name} value={d.name}>
                          {d.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="chk-district" className="block text-xs font-bold text-[#0F1111] mb-1.5">
                      District *
                    </label>
                    <select
                      id="chk-district"
                      value={form.district}
                      onChange={(e) => updateField('district', e.target.value)}
                      className="w-full h-11 px-3 rounded-lg border border-[#D5D9D9] bg-white text-sm"
                    >
                      {districts.map((dist) => (
                        <option key={dist} value={dist}>
                          {dist}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="sm:col-span-2">
                    <label htmlFor="chk-upazila" className="block text-xs font-bold text-[#0F1111] mb-1.5">
                      Upazila / Thana *
                    </label>
                    <input
                      id="chk-upazila"
                      type="text"
                      value={form.upazila}
                      onChange={(e) => updateField('upazila', e.target.value)}
                      placeholder="e.g. Dhanmondi, Mirpur, Tejgaon"
                      className={`w-full h-11 px-3.5 rounded-lg border text-sm focus:border-[#FA8900] focus:outline-none ${
                        errors.upazila ? 'border-red-500' : 'border-[#D5D9D9]'
                      }`}
                    />
                    {errors.upazila && <p className="text-xs text-red-600 mt-1">{errors.upazila}</p>}
                  </div>

                  <div className="sm:col-span-2">
                    <label htmlFor="chk-address" className="block text-xs font-bold text-[#0F1111] mb-1.5">
                      Full Address *
                    </label>
                    <textarea
                      id="chk-address"
                      rows={3}
                      value={form.fullAddress}
                      onChange={(e) => updateField('fullAddress', e.target.value)}
                      placeholder="House / Flat, Road, Block, Landmark"
                      className={`w-full p-3.5 rounded-lg border text-sm focus:border-[#FA8900] focus:outline-none ${
                        errors.fullAddress ? 'border-red-500' : 'border-[#D5D9D9]'
                      }`}
                    />
                    {errors.fullAddress && <p className="text-xs text-red-600 mt-1">{errors.fullAddress}</p>}
                  </div>

                  <div className="sm:col-span-2">
                    <label htmlFor="chk-note" className="block text-xs font-bold text-[#0F1111] mb-1.5">
                      Additional Instructions (optional)
                    </label>
                    <input
                      id="chk-note"
                      type="text"
                      value={form.instructions}
                      onChange={(e) => updateField('instructions', e.target.value)}
                      placeholder="Preferred call window or gate note"
                      className="w-full h-11 px-3.5 rounded-lg border border-[#D5D9D9] text-sm focus:border-[#FA8900] focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              <div className="pt-5 border-t border-[#E5E7EB]">
                <h2 className="font-display text-lg font-extrabold text-[#0F1111] mb-3">Payment Method</h2>
                <div className="p-4 rounded-xl border-2 border-[#FA8900] bg-[#FFFBEB] flex items-start gap-3">
                  <Banknote className="w-5 h-5 text-[#B45309] shrink-0 mt-0.5" />
                  <div>
                    <p className="text-sm font-bold text-[#0F1111]">Cash on Delivery (COD)</p>
                    <p className="text-xs text-[#78350F] mt-0.5">
                      Pay in cash when your parcel arrives at your doorstep. No advance card payment required.
                    </p>
                  </div>
                </div>
              </div>

              <button
                type="submit"
                className="w-full h-12 rounded-full bg-[#FFD814] hover:bg-[#F7CA00] border border-[#FCD200] text-[#0F1111] text-sm font-extrabold shadow-sm transition-all btn-press"
              >
                Review Order
              </button>
            </form>
          ) : (
            <div className="space-y-6">
              <div className="flex items-center justify-between gap-2 pb-4 border-b border-[#E5E7EB]">
                <h2 className="font-display text-xl font-extrabold text-[#0F1111]">Review Your Order</h2>
                <button
                  type="button"
                  onClick={() => setReviewing(false)}
                  className="text-sm font-bold text-[#007185] hover:underline"
                >
                  Edit details
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm bg-[#F9FAFB] p-4 rounded-xl border border-[#E5E7EB]">
                <div>
                  <p className="text-xs font-bold text-[#565959] mb-1">Recipient</p>
                  <p className="font-bold text-[#0F1111]">{form.fullName}</p>
                  <p className="text-[#374151] tabular-nums">{form.mobile}</p>
                  {form.email && <p className="text-[#374151]">{form.email}</p>}
                </div>
                <div>
                  <p className="text-xs font-bold text-[#565959] mb-1">Delivery Address</p>
                  <p className="text-[#0F1111]">{form.fullAddress}</p>
                  <p className="text-[#374151]">
                    {form.upazila}, {form.district}, {form.division}
                  </p>
                  {form.instructions && (
                    <p className="text-xs text-[#565959] mt-1">Note: {form.instructions}</p>
                  )}
                </div>
              </div>

              <div className="p-4 rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] flex items-center gap-3 text-sm text-[#065F46]">
                <CheckCircle2 className="w-5 h-5 text-[#007600] shrink-0" />
                <span>
                  Payment method: <strong>Cash on Delivery (COD)</strong> · Amount due on delivery:{' '}
                  <strong className="tabular-nums">{formatBDT(payableTotal)}</strong>
                </span>
              </div>

              <div className="flex flex-col sm:flex-row gap-3">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => setReviewing(false)}
                  className="h-12 px-6 rounded-full border border-[#D5D9D9] text-sm font-bold text-[#0F1111] disabled:opacity-50 btn-press"
                >
                  Back
                </button>
                <button
                  type="button"
                  disabled={submitting || !firebaseUser || !firebaseUser.emailVerified}
                  onClick={handlePlaceOrder}
                  className="flex-1 h-12 px-6 rounded-full bg-[#FA8900] hover:bg-[#E07900] disabled:bg-[#D5D9D9] text-white text-sm font-extrabold flex items-center justify-center gap-2 shadow-sm transition-all btn-press"
                >
                  <Lock className="w-4 h-4" />
                  <span>{submitting ? 'Submitting Request...' : 'Submit COD Order Request'}</span>
                </button>
              </div>
            </div>
          )}
        </section>

        {/* Order Summary Rail */}
        <aside className="lg:col-span-5 bg-white rounded-2xl border border-[#D5D9D9] p-6 space-y-5 lg:sticky lg:top-32 shadow-sm">
          <h2 className="font-display text-lg font-extrabold text-[#0F1111]">Order Summary</h2>
          <ul className="divide-y divide-[#E5E7EB] max-h-80 overflow-y-auto pr-1">
            {cart.map((item) => (
              <li key={`${item.productId}-${item.variantId || ''}`} className="py-3 flex justify-between gap-3 text-sm">
                <div className="min-w-0">
                  <p className="font-semibold text-[#0F1111] line-clamp-1">{item.name}</p>
                  <p className="text-xs text-[#565959]">
                    Qty {item.quantity}
                    {item.variantLabel ? ` · ${item.variantLabel}` : ''}
                  </p>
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
              <span className="flex items-center gap-1.5">
                <Tag className="w-3.5 h-3.5 text-[#FA8900]" />
                Coupon Code
              </span>
              {activeCoupon && (
                <button
                  type="button"
                  onClick={() => {
                    clearCoupon();
                    setResolvedCoupon(null);
                    setCouponInput('');
                    setCouponError('');
                  }}
                  className="text-[11px] text-[#CC0C39] hover:underline"
                >
                  Remove
                </button>
              )}
            </div>
            <div className="flex items-stretch gap-2">
              <input
                type="text"
                value={couponInput}
                onChange={(e) => {
                  setCouponInput(e.target.value.toUpperCase());
                  setCouponError('');
                }}
                placeholder="Enter coupon code"
                className="flex-1 min-w-0 h-9 px-2.5 rounded-lg border border-[#FDBA74] bg-white text-xs font-mono font-bold text-[#0F1111] focus:outline-none"
              />
              <button
                type="button"
                disabled={checkingCoupon}
                onClick={() => void handleApplyCoupon()}
                className="h-9 px-3.5 rounded-lg bg-[#232F3E] hover:bg-[#131921] text-white text-xs font-bold btn-press"
              >
                {checkingCoupon ? '...' : 'Apply'}
              </button>
            </div>
            {couponError && <p className="text-[11px] text-[#CC0C39] font-semibold">{couponError}</p>}
            {activeCoupon && (
              <p className="text-[11px] text-[#007600] font-bold flex items-center gap-1">
                <Check className="w-3.5 h-3.5" />
                {activeCoupon.code} applied (-{formatBDT(activeCoupon.discountAmount)})
              </p>
            )}
          </div>

          <div className="border-t border-[#E5E7EB] pt-4 space-y-2 text-sm">
            <div className="flex justify-between text-[#374151]">
              <span>Subtotal</span>
              <span className="tabular-nums font-semibold text-[#0F1111]">{formatBDT(totals.subtotal)}</span>
            </div>
            {activeCoupon && (
              <div className="flex justify-between text-[#007600] font-semibold">
                <span>Coupon Discount ({activeCoupon.code})</span>
                <span className="tabular-nums">-{formatBDT(activeCoupon.discountAmount)}</span>
              </div>
            )}
            <div className="flex justify-between items-start gap-2 text-[#374151]">
              <div>
                <span>
                  Delivery ({zone === 'inside-dhaka' ? 'Inside Dhaka' : 'Outside Dhaka'})
                </span>
                {settings.deliveryRatesConfirmed === false && (
                  <span className="block text-[10px] font-semibold text-amber-700">
                    Pending final confirmation
                  </span>
                )}
              </div>
              <span className="tabular-nums font-semibold text-[#0F1111]">
                {totals.deliveryCharge === 0 ? 'Free' : formatBDT(totals.deliveryCharge)}
              </span>
            </div>
          </div>

          <div className="flex justify-between items-baseline border-t border-[#D5D9D9] pt-4">
            <span className="font-bold text-[#0F1111]">Estimated Total</span>
            <span className="font-display text-2xl font-extrabold text-[#B12704] tabular-nums">
              {formatBDT(payableTotal)}
            </span>
          </div>

          <div className="flex items-start gap-2 text-xs text-[#565959]">
            <ShieldCheck className="w-4 h-4 text-[#007600] shrink-0 mt-0.5" />
            <span>
              Your order is submitted as <strong>Pending Manual Review</strong>. Displayed prices, coupons, stock, and delivery charges are estimates only until manually verified and confirmed by our team before dispatch.
            </span>
          </div>
        </aside>
      </div>
    </main>
  );
};
