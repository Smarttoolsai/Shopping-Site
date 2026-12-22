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
import { apiRequest } from '../utils/api';
import type { Order } from '../types/commerce';

export const CheckoutPage: React.FC = () => {
  const {
    cart,
    settings,
    customerProfile,
    customerToken,
    appliedCouponCode,
    setAppliedCouponCode,
    clearCoupon,
    clearCart,
    setLastCreatedOrder,
    refreshCatalog,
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
  const activeCoupon = couponEval?.valid && couponEval.coupon ? couponEval.coupon : null;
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
      const res = await apiRequest<{ valid: boolean; coupon?: AppliedCoupon; error?: string }>(
        '/api/coupons/validate',
        {
          method: 'POST',
          body: JSON.stringify({ code, subtotal: totals.subtotal }),
        }
      );
      if (res.valid && res.coupon) {
        setAppliedCouponCode(res.coupon.code);
        setCouponInput(res.coupon.code);
        showToast(`Coupon ${res.coupon.code} applied!`, 'success');
      } else {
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
    setSubmitting(true);
    setSubmitError(null);
    try {
      const response = await apiRequest<{ order: Order }>(
        '/api/orders',
        {
          method: 'POST',
          body: JSON.stringify({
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
              variantId: it.variantId,
              quantity: it.quantity,
            })),
            couponCode: activeCoupon?.code || undefined,
            idempotencyKey: idempotencyKeyRef.current,
          }),
        },
        customerToken
      );

      setLastCreatedOrder(response.order);
      clearCart();
      clearCoupon();
      void refreshCatalog();
      navigate('/order-confirmation');
    } catch (err) {
      const msg =
        err && typeof err === 'object' && 'message' in err
          ? String((err as { message: string }).message)
          : 'Could not place your order. Please try again.';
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
                <h2 className="font-display text-lg font-extrabold text-[#0F1111] mb-4">
                  Delivery Address
                </h2>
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
                  disabled={submitting}
                  onClick={handlePlaceOrder}
                  className="flex-1 h-12 px-6 rounded-full bg-[#FA8900] hover:bg-[#E07900] disabled:bg-[#D5D9D9] text-white text-sm font-extrabold flex items-center justify-center gap-2 shadow-sm transition-all btn-press"
                >
                  <Lock className="w-4 h-4" />
                  <span>{submitting ? 'Placing Order...' : 'Place COD Order'}</span>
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
                placeholder="BAZAR10 / WELCOME100"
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
            <div className="flex justify-between text-[#374151]">
              <span>
                Delivery ({zone === 'inside-dhaka' ? 'Inside Dhaka' : 'Outside Dhaka'})
              </span>
              <span className="tabular-nums font-semibold text-[#0F1111]">
                {totals.deliveryCharge === 0 ? 'Free' : formatBDT(totals.deliveryCharge)}
              </span>
            </div>
          </div>

          <div className="flex justify-between items-baseline border-t border-[#D5D9D9] pt-4">
            <span className="font-bold text-[#0F1111]">Total Payable</span>
            <span className="font-display text-2xl font-extrabold text-[#B12704] tabular-nums">
              {formatBDT(payableTotal)}
            </span>
          </div>

          <div className="flex items-start gap-2 text-xs text-[#565959]">
            <ShieldCheck className="w-4 h-4 text-[#007600] shrink-0 mt-0.5" />
            <span>
              Prices, coupons, stock availability, and delivery totals are strictly verified before order confirmation.
            </span>
          </div>
        </aside>
      </div>
    </main>
  );
};
