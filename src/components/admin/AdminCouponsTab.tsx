import React, { useState } from 'react';
import { Copy, Eye, EyeOff, Plus, Search, Tag, Trash2 } from 'lucide-react';
import {
  adminDeleteCoupon,
  adminSaveCoupon,
  adminSetCouponsHomepageVisibility,
  adminToggleCouponActive,
} from '../../utils/firestoreDb';
import { formatBDT } from '../../utils/commerce';
import { toCustomerSafeError } from '../../utils/authErrors';
import { useLanguage } from '../../context/LanguageContext';
import type { CouponItem, Order } from '../../types/commerce';

interface AdminCouponsTabProps {
  coupons: CouponItem[];
  orders?: Order[];
  showOnHomepage: boolean;
  onRefresh: () => Promise<void>;
  showToast: (text: string, tone?: 'info' | 'success' | 'error') => void;
}

export const AdminCouponsTab: React.FC<AdminCouponsTabProps> = ({
  coupons,
  orders = [],
  showOnHomepage,
  onRefresh,
  showToast,
}) => {
  const { t, lang } = useLanguage();
  const [form, setForm] = useState({
    code: '',
    type: 'percent' as 'percent' | 'fixed',
    value: '10',
    minSubtotal: '0',
    maxDiscount: '1000',
    badgeText: '',
    description: '',
    expiresAt: '',
    usageLimit: '',
  });
  const [busy, setBusy] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [couponSearch, setCouponSearch] = useState('');
  const [couponFilter, setCouponFilter] = useState<'all' | 'active' | 'paused' | 'expired'>('all');

  const handleToggleHomepage = async () => {
    setBusy(true);
    try {
      const next = !showOnHomepage;
      await adminSetCouponsHomepageVisibility(next, coupons);
      showToast(
        next
          ? 'Exclusive Discount Coupons section is now VISIBLE on the homepage.'
          : 'Exclusive Discount Coupons section is now HIDDEN from the homepage.',
        'success'
      );
      await onRefresh();
    } catch (err) {
      console.error('Failed to update coupon homepage visibility:', err);
      showToast(
        toCustomerSafeError(
          err,
          lang,
          'হোমপেজ দৃশ্যমানতা আপডেট করা যায়নি।',
          'Failed to update homepage visibility.'
        ),
        'error'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericValue = Number(form.value);
    const numericMinSubtotal = Number(form.minSubtotal || 0);
    const numericMaxDiscount =
      form.type === 'percent' && form.maxDiscount !== '' ? Number(form.maxDiscount) : undefined;
    if (!Number.isFinite(numericValue) || numericValue < 1 || numericValue > 100000) {
      showToast(
        lang === 'bn'
          ? 'কুপনের মান ১ থেকে ১০০,০০০-এর মধ্যে হতে হবে।'
          : 'Coupon discount value must be between 1 and 100,000.',
        'error'
      );
      return;
    }
    if (form.type === 'percent' && numericValue > 100) {
      showToast(
        lang === 'bn'
          ? 'শতাংশ ডিসকাউন্ট ১০০%-এর বেশি হতে পারবে না।'
          : 'Percentage discount cannot exceed 100%.',
        'error'
      );
      return;
    }
    if (!Number.isFinite(numericMinSubtotal) || numericMinSubtotal < 0) {
      showToast(
        lang === 'bn'
          ? 'ন্যূনতম অর্ডার পরিমাণ ০ বা তার বেশি হতে হবে।'
          : 'Minimum order amount must be 0 or greater.',
        'error'
      );
      return;
    }
    if (numericMaxDiscount !== undefined && (!Number.isFinite(numericMaxDiscount) || numericMaxDiscount < 0)) {
      showToast(
        lang === 'bn'
          ? 'সর্বোচ্চ ডিসকাউন্ট সীমা ০ বা তার বেশি হতে হবে।'
          : 'Maximum discount cap must be 0 or greater.',
        'error'
      );
      return;
    }
    const numericUsageLimit = form.usageLimit !== '' ? Math.round(Number(form.usageLimit)) : undefined;
    if (numericUsageLimit !== undefined && (!Number.isFinite(numericUsageLimit) || numericUsageLimit < 1)) {
      showToast(
        lang === 'bn'
          ? 'ব্যবহারের সীমা অন্তত ১ হতে হবে।'
          : 'Usage limit must be at least 1.',
        'error'
      );
      return;
    }
    setBusy(true);
    try {
      await adminSaveCoupon({
        code: form.code.trim().toUpperCase(),
        type: form.type,
        value: numericValue,
        minSubtotal: numericMinSubtotal,
        maxDiscount: numericMaxDiscount,
        badgeText: form.badgeText.trim() || undefined,
        description: form.description.trim() || undefined,
        isActive: true,
        publicOnHomepage: showOnHomepage,
        expiresAt: form.expiresAt.trim() || undefined,
        usageLimit: numericUsageLimit,
      });
      setForm({
        code: '',
        type: 'percent',
        value: '10',
        minSubtotal: '0',
        maxDiscount: '1000',
        badgeText: '',
        description: '',
        expiresAt: '',
        usageLimit: '',
      });
      showToast('Coupon saved to Firestore and synced with checkout lookup.', 'success');
      await onRefresh();
    } catch (err) {
      console.error('Failed to create coupon:', err);
      showToast(
        toCustomerSafeError(
          err,
          lang,
          'কুপন তৈরি করা যায়নি। অনুগ্রহ করে তথ্য যাচাই করুন।',
          'Could not create coupon. Please check your entries.'
        ),
        'error'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleToggleActive = async (coupon: CouponItem) => {
    setBusy(true);
    try {
      await adminToggleCouponActive(coupon);
      showToast(`${coupon.code} ${coupon.isActive ? 'paused' : 'activated'}.`, 'info');
      await onRefresh();
    } catch (err) {
      console.error('Failed to toggle coupon status:', err);
      showToast(
        toCustomerSafeError(
          err,
          lang,
          'কুপনের স্ট্যাটাস আপডেট করা যায়নি।',
          'Failed to update coupon.'
        ),
        'error'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (coupon: CouponItem) => {
    setBusy(true);
    try {
      await adminDeleteCoupon(coupon);
      setConfirmDeleteId(null);
      showToast(
        lang === 'bn' ? `কুপন ${coupon.code} মুছে ফেলা হয়েছে।` : `Deleted coupon ${coupon.code}.`,
        'info'
      );
      await onRefresh();
    } catch (err) {
      console.error('Failed to delete coupon:', err);
      showToast(
        toCustomerSafeError(
          err,
          lang,
          'কুপন মুছে ফেলা যায়নি।',
          'Failed to delete coupon.'
        ),
        'error'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleCopy = (code: string) => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(code).catch(() => undefined);
    }
    showToast(`Copied coupon code ${code}.`, 'success');
  };

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-2xl border border-[#E2E8F0] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-xl bg-[#FEF2F2] text-[#CC0C39] flex items-center justify-center shrink-0">
            <Tag className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-display text-lg font-bold text-[#0F172A]">
              {lang === 'bn' ? 'বিশেষ ডিসকাউন্ট কুপন' : 'Exclusive Discount Coupons'}
            </h2>
            <p className="text-xs sm:text-sm text-[#64748B] mt-0.5">
              {lang === 'bn'
                ? 'লুকানো কুপন ফায়ারস্টোরে প্রকাশ্যে তালিকাভুক্ত থাকে না। চেকআউটে সঠিক কোড দিয়ে যাচাই করা হয়।'
                : 'Hidden coupons cannot be listed publicly in Firestore. Exact-code lookup supports checkout validation securely.'}
            </p>
            <p className="text-xs font-bold mt-2">
              {lang === 'bn' ? 'হোমপেজ স্ট্যাটাস: ' : 'Homepage Status: '}
              <span className={showOnHomepage ? 'text-emerald-700' : 'text-amber-700'}>
                {showOnHomepage
                  ? lang === 'bn'
                    ? 'হোমপেজে সবার জন্য দৃশ্যমান'
                    : 'Visible to everyone on Homepage'
                  : lang === 'bn'
                  ? 'হোমপেজ থেকে লুকানো (প্রাইভেট)'
                  : 'Hidden from Homepage (Private)'}
              </span>
            </p>
          </div>
        </div>
        <button
          type="button"
          data-testid="admin-toggle-coupons-home"
          disabled={busy}
          onClick={() => void handleToggleHomepage()}
          className={`h-11 px-5 rounded-xl text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 shrink-0 transition-all btn-press disabled:opacity-60 ${
            showOnHomepage
              ? 'bg-[#0F172A] hover:bg-[#1E293B] text-white'
              : 'bg-[#FFD814] hover:bg-[#F7CA00] text-[#0F1111] border border-[#FCD200]'
          }`}
        >
          {showOnHomepage ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          <span>
            {showOnHomepage
              ? lang === 'bn'
                ? 'হোমপেজ থেকে লুকান'
                : 'Hide from Homepage'
              : lang === 'bn'
              ? 'হোমপেজে দেখান'
              : 'Show on Homepage'}
          </span>
        </button>
      </div>

      <form
        onSubmit={handleCreate}
        className="bg-white rounded-2xl border border-[#E2E8F0] p-6 space-y-4"
      >
        <h3 className="font-display text-base font-bold text-[#0F172A] flex items-center gap-2">
          <Plus className="w-4 h-4 text-[#1D4ED8]" />
          <span>{lang === 'bn' ? 'নতুন কুপন তৈরি করুন' : 'Create New Coupon'}</span>
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-sm">
          <div>
            <label className="block text-xs font-semibold text-[#334155] mb-1">Code</label>
            <input
              required
              placeholder="e.g. EID15"
              value={form.code}
              onChange={(e) => setForm((f) => ({ ...f, code: e.target.value.toUpperCase() }))}
              className="w-full h-10 px-3 rounded-lg border border-[#CBD5E1] font-mono uppercase"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#334155] mb-1">Discount Type</label>
            <select
              value={form.type}
              onChange={(e) => setForm((f) => ({ ...f, type: e.target.value as 'percent' | 'fixed' }))}
              className="w-full h-10 px-3 rounded-lg border border-[#CBD5E1] bg-white"
            >
              <option value="percent">Percentage (%)</option>
              <option value="fixed">Fixed Amount (৳)</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#334155] mb-1">
              {form.type === 'percent' ? 'Discount (%)' : 'Discount (৳)'}
            </label>
            <input
              required
              type="number"
              min={1}
              max={form.type === 'percent' ? 100 : 100000}
              value={form.value}
              onChange={(e) => setForm((f) => ({ ...f, value: e.target.value }))}
              className="w-full h-10 px-3 rounded-lg border border-[#CBD5E1] tabular-nums"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#334155] mb-1">Min Order (৳)</label>
            <input
              type="number"
              min={0}
              value={form.minSubtotal}
              onChange={(e) => setForm((f) => ({ ...f, minSubtotal: e.target.value }))}
              className="w-full h-10 px-3 rounded-lg border border-[#CBD5E1] tabular-nums"
            />
          </div>
          {form.type === 'percent' && (
            <div>
              <label className="block text-xs font-semibold text-[#334155] mb-1">Max Discount (৳)</label>
              <input
                type="number"
                min={0}
                value={form.maxDiscount}
                onChange={(e) => setForm((f) => ({ ...f, maxDiscount: e.target.value }))}
                className="w-full h-10 px-3 rounded-lg border border-[#CBD5E1] tabular-nums"
              />
            </div>
          )}
          <div>
            <label className="block text-xs font-semibold text-[#334155] mb-1">Badge Text</label>
            <input
              placeholder="e.g. 15% OFF"
              value={form.badgeText}
              onChange={(e) => setForm((f) => ({ ...f, badgeText: e.target.value }))}
              className="w-full h-10 px-3 rounded-lg border border-[#CBD5E1]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#334155] mb-1">
              {lang === 'bn' ? 'মেয়াদোত্তীর্ণের তারিখ (ঐচ্ছিক)' : 'Expiry Date (optional)'}
            </label>
            <input
              type="date"
              value={form.expiresAt}
              onChange={(e) => setForm((f) => ({ ...f, expiresAt: e.target.value }))}
              className="w-full h-10 px-3 rounded-lg border border-[#CBD5E1]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#334155] mb-1">
              {lang === 'bn' ? 'ব্যবহারের সীমা (ঐচ্ছিক)' : 'Usage Limit (optional)'}
            </label>
            <input
              type="number"
              min={1}
              placeholder="e.g. 50"
              value={form.usageLimit}
              onChange={(e) => setForm((f) => ({ ...f, usageLimit: e.target.value }))}
              className="w-full h-10 px-3 rounded-lg border border-[#CBD5E1] tabular-nums"
            />
          </div>
          <div className="sm:col-span-2 lg:col-span-3">
            <label className="block text-xs font-semibold text-[#334155] mb-1">
              {lang === 'bn' ? 'বিবরণ' : 'Description'}
            </label>
            <input
              placeholder={lang === 'bn' ? 'অফার সম্পর্কে সংক্ষিপ্ত নোট' : 'Short customer note about this offer'}
              value={form.description}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              className="w-full h-10 px-3 rounded-lg border border-[#CBD5E1]"
            />
          </div>
        </div>
        <button
          type="submit"
          disabled={busy}
          className="h-10 px-5 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-sm font-semibold disabled:opacity-60"
        >
          {busy ? t.common.saving : lang === 'bn' ? 'কুপন সংরক্ষণ করুন' : 'Save Coupon'}
        </button>
      </form>

      <div className="bg-white rounded-2xl border border-[#E2E8F0] p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="font-display text-base font-bold text-[#0F172A]">
            {lang === 'bn' ? `সকল কুপন (${coupons.length})` : `All Coupons (${coupons.length})`}
          </h3>
          {coupons.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[#94A3B8] absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  value={couponSearch}
                  onChange={(e) => setCouponSearch(e.target.value)}
                  placeholder={lang === 'bn' ? 'কুপন খুঁজুন...' : 'Search code...'}
                  className="h-8 pl-8 pr-3 rounded-lg border border-[#CBD5E1] text-xs w-44"
                />
              </div>
              <select
                value={couponFilter}
                onChange={(e) =>
                  setCouponFilter(e.target.value as 'all' | 'active' | 'paused' | 'expired')
                }
                className="h-8 px-2.5 rounded-lg border border-[#CBD5E1] text-xs bg-white"
              >
                <option value="all">{lang === 'bn' ? 'সবগুলো' : 'All'}</option>
                <option value="active">{lang === 'bn' ? 'সক্রিয়' : 'Active'}</option>
                <option value="paused">{lang === 'bn' ? 'বন্ধ' : 'Paused'}</option>
                <option value="expired">{lang === 'bn' ? 'মেয়াদ শেষ' : 'Expired'}</option>
              </select>
            </div>
          )}
        </div>
        {coupons.length === 0 ? (
          <p className="text-sm text-[#64748B]">
            {lang === 'bn' ? 'ফায়ারস্টোরে এখনও কোনো কুপন নেই।' : 'No coupons in Firestore yet.'}
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {coupons
              .filter((coupon) => {
                const isExpired = Boolean(
                  coupon.expiresAt &&
                    new Date(`${coupon.expiresAt}T23:59:59`).getTime() < Date.now()
                );
                if (couponFilter === 'active' && (!coupon.isActive || isExpired)) return false;
                if (couponFilter === 'paused' && (coupon.isActive || isExpired)) return false;
                if (couponFilter === 'expired' && !isExpired) return false;
                const q = couponSearch.trim().toLowerCase();
                if (!q) return true;
                return (
                  coupon.code.toLowerCase().includes(q) ||
                  (coupon.description || '').toLowerCase().includes(q) ||
                  (coupon.badgeText || '').toLowerCase().includes(q)
                );
              })
              .map((coupon) => {
              const usedCount = orders.filter(
                (o) =>
                  o.status !== 'Cancelled' &&
                  o.status !== 'Returned' &&
                  (o.couponCode || '').toUpperCase() === coupon.code.toUpperCase()
              ).length;
              const isExpired = Boolean(
                coupon.expiresAt && new Date(`${coupon.expiresAt}T23:59:59`).getTime() < Date.now()
              );
              const isLimitReached = Boolean(
                typeof coupon.usageLimit === 'number' && coupon.usageLimit > 0 && usedCount >= coupon.usageLimit
              );
              return (
              <div
                key={coupon.id}
                className={`rounded-xl border border-dashed p-4 space-y-2.5 ${
                  coupon.isActive && !isExpired && !isLimitReached
                    ? 'border-[#FA8900] bg-[#FFFBEB]'
                    : 'border-[#CBD5E1] bg-[#F8FAFC] opacity-75'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-base font-extrabold text-[#B12704]">
                        {coupon.code}
                      </span>
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                          isExpired
                            ? 'bg-red-100 text-red-700'
                            : isLimitReached
                              ? 'bg-amber-100 text-amber-800'
                              : coupon.isActive
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-slate-200 text-slate-600'
                        }`}
                      >
                        {isExpired
                          ? lang === 'bn' ? 'মেয়াদ শেষ' : 'Expired'
                          : isLimitReached
                            ? lang === 'bn' ? 'সীমা পূর্ণ' : 'Limit Reached'
                            : coupon.isActive
                              ? lang === 'bn' ? 'সক্রিয়' : 'Active'
                              : lang === 'bn' ? 'বন্ধ' : 'Paused'}
                      </span>
                    </div>
                    <p className="text-xs font-semibold text-[#78350F] mt-0.5 tabular-nums">
                      {coupon.badgeText} · {lang === 'bn' ? 'সর্বনিম্ন' : 'Min order'} {formatBDT(coupon.minSubtotal)}
                      {coupon.maxDiscount ? ` · Cap ${formatBDT(coupon.maxDiscount)}` : ''}
                    </p>
                    <p className="text-[11px] text-[#64748B] mt-0.5 tabular-nums">
                      {lang === 'bn' ? `ব্যবহার: ${usedCount}` : `Used: ${usedCount}`}
                      {coupon.usageLimit ? ` / ${coupon.usageLimit}` : ''}
                      {coupon.expiresAt ? ` · ${lang === 'bn' ? 'মেয়াদ:' : 'Expires:'} ${coupon.expiresAt}` : ''}
                    </p>
                    <p className="text-xs text-[#475569] mt-0.5">{coupon.description}</p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => handleCopy(coupon.code)}
                    className="h-8 px-3 rounded-lg bg-white border border-[#CBD5E1] text-xs font-semibold text-[#0F172A] inline-flex items-center gap-1"
                  >
                    <Copy className="w-3 h-3" />
                    <span>Copy Code</span>
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleToggleActive(coupon)}
                    className="h-8 px-3 rounded-lg bg-white border border-[#CBD5E1] text-xs font-semibold text-[#334155] disabled:opacity-50"
                  >
                    {coupon.isActive ? 'Pause' : 'Activate'}
                  </button>
                  {confirmDeleteId === coupon.id ? (
                    <div className="inline-flex items-center gap-1.5 ml-auto">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleDelete(coupon)}
                        className="h-8 px-2.5 rounded-lg bg-[#DC2626] hover:bg-[#B91C1C] text-white text-xs font-bold disabled:opacity-50"
                      >
                        {t.common.confirmDelete}
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => setConfirmDeleteId(null)}
                        className="h-8 px-2.5 rounded-lg border border-[#CBD5E1] bg-white text-xs font-semibold text-[#334155]"
                      >
                        {t.common.cancel}
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => setConfirmDeleteId(coupon.id)}
                      aria-label={`Delete coupon ${coupon.code}`}
                      className="h-8 px-2.5 rounded-lg text-[#DC2626] hover:bg-red-50 ml-auto disabled:opacity-50"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
