import React, { useState } from 'react';
import { Copy, Eye, EyeOff, Plus, Tag, Trash2 } from 'lucide-react';
import { apiRequest } from '../../utils/api';
import { formatBDT } from '../../utils/commerce';
import type { CouponItem } from '../../types/commerce';

interface AdminCouponsTabProps {
  adminToken: string;
  coupons: CouponItem[];
  showOnHomepage: boolean;
  onRefresh: () => Promise<void>;
  showToast: (text: string, tone?: 'info' | 'success' | 'error') => void;
}

export const AdminCouponsTab: React.FC<AdminCouponsTabProps> = ({
  adminToken,
  coupons,
  showOnHomepage,
  onRefresh,
  showToast,
}) => {
  const [form, setForm] = useState({
    code: '',
    type: 'percent' as 'percent' | 'fixed',
    value: '10',
    minSubtotal: '0',
    maxDiscount: '1000',
    badgeText: '',
    description: '',
  });
  const [busy, setBusy] = useState(false);

  const handleToggleHomepage = async () => {
    setBusy(true);
    try {
      const next = !showOnHomepage;
      await apiRequest(
        '/api/admin/coupons/homepage-visibility',
        { method: 'PATCH', body: JSON.stringify({ showOnHomepage: next }) },
        adminToken
      );
      showToast(
        next
          ? 'Exclusive Discount Coupons section is now VISIBLE on the homepage.'
          : 'Exclusive Discount Coupons section is now HIDDEN from the homepage.',
        'success'
      );
      await onRefresh();
    } catch {
      showToast('Failed to update homepage visibility.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await apiRequest(
        '/api/admin/coupons',
        {
          method: 'POST',
          body: JSON.stringify({
            code: form.code.trim().toUpperCase(),
            type: form.type,
            value: Number(form.value),
            minSubtotal: Number(form.minSubtotal || 0),
            maxDiscount: form.type === 'percent' && form.maxDiscount ? Number(form.maxDiscount) : undefined,
            badgeText: form.badgeText.trim() || undefined,
            description: form.description.trim() || undefined,
            isActive: true,
          }),
        },
        adminToken
      );
      setForm({
        code: '',
        type: 'percent',
        value: '10',
        minSubtotal: '0',
        maxDiscount: '1000',
        badgeText: '',
        description: '',
      });
      showToast('Coupon created successfully.', 'success');
      await onRefresh();
    } catch (err) {
      const msg =
        err && typeof err === 'object' && 'message' in err
          ? String((err as { message: string }).message)
          : 'Could not create coupon.';
      showToast(msg, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleActive = async (coupon: CouponItem) => {
    try {
      await apiRequest(
        `/api/admin/coupons/${coupon.id}`,
        { method: 'PUT', body: JSON.stringify({ isActive: !coupon.isActive }) },
        adminToken
      );
      showToast(`${coupon.code} ${coupon.isActive ? 'paused' : 'activated'}.`, 'info');
      await onRefresh();
    } catch {
      showToast('Failed to update coupon.', 'error');
    }
  };

  const handleDelete = async (coupon: CouponItem) => {
    try {
      await apiRequest(`/api/admin/coupons/${coupon.id}`, { method: 'DELETE' }, adminToken);
      showToast(`Deleted coupon ${coupon.code}.`, 'info');
      await onRefresh();
    } catch {
      showToast('Failed to delete coupon.', 'error');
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
      {/* Master Homepage Visibility Switch */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-xl bg-[#FEF2F2] text-[#CC0C39] flex items-center justify-center shrink-0">
            <Tag className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-display text-lg font-bold text-[#0F172A]">
              Exclusive Discount Coupons
            </h2>
            <p className="text-xs sm:text-sm text-[#64748B] mt-0.5">
              Coupons are managed privately right here. Toggle below whenever you want to display or hide the coupon strip on the main website homepage.
            </p>
            <p className="text-xs font-bold mt-2">
              Homepage Status:{' '}
              <span className={showOnHomepage ? 'text-emerald-700' : 'text-amber-700'}>
                {showOnHomepage ? 'Visible to everyone on Homepage' : 'Hidden from Homepage (Private)'}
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
          <span>{showOnHomepage ? 'Hide from Homepage' : 'Show on Homepage'}</span>
        </button>
      </div>

      {/* Create Coupon Form */}
      <form
        onSubmit={handleCreate}
        className="bg-white rounded-2xl border border-[#E2E8F0] p-6 space-y-4"
      >
        <h3 className="font-display text-base font-bold text-[#0F172A] flex items-center gap-2">
          <Plus className="w-4 h-4 text-[#1D4ED8]" />
          <span>Create New Coupon</span>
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
              max={form.type === 'percent' ? 95 : 100000}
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
          <div className="sm:col-span-2 lg:col-span-3">
            <label className="block text-xs font-semibold text-[#334155] mb-1">Description</label>
            <input
              placeholder="Short customer note about this offer"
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
          Save Coupon
        </button>
      </form>

      {/* Coupons List */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] p-6 space-y-4">
        <h3 className="font-display text-base font-bold text-[#0F172A]">
          All Coupons ({coupons.length})
        </h3>
        {coupons.length === 0 ? (
          <p className="text-sm text-[#64748B]">No coupons created yet.</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {coupons.map((coupon) => (
              <div
                key={coupon.id}
                className={`rounded-xl border border-dashed p-4 space-y-2.5 ${
                  coupon.isActive
                    ? 'border-[#FA8900] bg-[#FFFBEB]'
                    : 'border-[#CBD5E1] bg-[#F8FAFC] opacity-75'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-base font-extrabold text-[#B12704]">
                        {coupon.code}
                      </span>
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                          coupon.isActive
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-slate-200 text-slate-600'
                        }`}
                      >
                        {coupon.isActive ? 'Active' : 'Paused'}
                      </span>
                    </div>
                    <p className="text-xs font-semibold text-[#78350F] mt-0.5">
                      {coupon.badgeText} · Min order {formatBDT(coupon.minSubtotal)}
                      {coupon.maxDiscount ? ` · Cap ${formatBDT(coupon.maxDiscount)}` : ''}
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
                    onClick={() => void handleToggleActive(coupon)}
                    className="h-8 px-3 rounded-lg bg-white border border-[#CBD5E1] text-xs font-semibold text-[#334155]"
                  >
                    {coupon.isActive ? 'Pause' : 'Activate'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDelete(coupon)}
                    aria-label={`Delete coupon ${coupon.code}`}
                    className="h-8 px-2.5 rounded-lg text-[#DC2626] hover:bg-red-50 ml-auto"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
