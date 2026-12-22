import React, { useState } from 'react';
import { Check, PackageSearch } from 'lucide-react';
import { usePageSeo, useStore } from '../context/StoreContext';
import { apiRequest } from '../utils/api';
import { formatBDT } from '../utils/commerce';
import type { OrderItemSnapshot, OrderStatus, StatusHistoryEntry } from '../types/commerce';

const TRACK_STEPS: Array<{ status: OrderStatus; label: string }> = [
  { status: 'Pending', label: 'Order Received' },
  { status: 'Confirmed', label: 'Confirmed' },
  { status: 'Processing', label: 'Processing' },
  { status: 'Shipped', label: 'Shipped' },
  { status: 'Delivered', label: 'Delivered' },
];

interface TrackedOrderResponse {
  orderNumber: string;
  status: OrderStatus;
  statusHistory: StatusHistoryEntry[];
  items: OrderItemSnapshot[];
  subtotal: number;
  couponCode?: string;
  discountAmount?: number;
  deliveryCharge: number;
  total: number;
  paymentMethod: 'COD';
  deliveryZone: 'inside-dhaka' | 'outside-dhaka';
  division: string;
  district: string;
  upazila: string;
  createdAt: string;
  updatedAt: string;
}

export const OrderTrackingPage: React.FC = () => {
  const { searchParams } = useStore();
  usePageSeo(
    'Track Order',
    'Verify and track your BazarMart BD order status using your order number and mobile number.'
  );

  const [orderNumber, setOrderNumber] = useState(searchParams.get('order') || '');
  const [mobile, setMobile] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<TrackedOrderResponse | null>(null);

  const handleTrack = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setResult(null);
    if (!orderNumber.trim() || !mobile.trim()) {
      setError('Enter both your Order Number and checkout mobile number.');
      return;
    }
    setLoading(true);
    try {
      const data = await apiRequest<TrackedOrderResponse>('/api/orders/track', {
        method: 'POST',
        body: JSON.stringify({ orderNumber: orderNumber.trim(), mobile: mobile.trim() }),
      });
      setResult(data);
    } catch (err) {
      const msg =
        err && typeof err === 'object' && 'message' in err
          ? String((err as { message: string }).message)
          : 'Could not find a matching order.';
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  const currentStepIdx = result
    ? TRACK_STEPS.findIndex((s) => s.status === result.status)
    : -1;

  return (
    <main className="max-w-4xl mx-auto px-4 lg:px-6 py-10">
      <div className="mb-8">
        <p className="text-xs text-[#64748B] mb-1">BazarMart BD · Verification</p>
        <h1 className="font-display text-3xl font-bold text-[#0F172A]">Track Your Order</h1>
        <p className="text-sm text-[#475569] mt-1.5 max-w-xl">
          Enter your BazarMart BD order number together with the Bangladesh mobile number used during checkout to verify live status records.
        </p>
      </div>

      <form
        onSubmit={handleTrack}
        className="bg-white rounded-2xl border border-[#E2E8F0] p-6 grid grid-cols-1 sm:grid-cols-3 gap-4 items-end mb-8"
      >
        <div>
          <label htmlFor="track-order-id" className="block text-xs font-semibold text-[#334155] mb-1.5">
            Order Number
          </label>
          <input
            id="track-order-id"
            type="text"
            value={orderNumber}
            onChange={(e) => setOrderNumber(e.target.value)}
            placeholder="BM-2026-1001"
            className="w-full h-11 px-3.5 rounded-lg border border-[#CBD5E1] text-sm font-mono"
          />
        </div>
        <div>
          <label htmlFor="track-mobile" className="block text-xs font-semibold text-[#334155] mb-1.5">
            Mobile Number
          </label>
          <input
            id="track-mobile"
            type="tel"
            value={mobile}
            onChange={(e) => setMobile(e.target.value)}
            placeholder="017XXXXXXXX"
            className="w-full h-11 px-3.5 rounded-lg border border-[#CBD5E1] text-sm tabular-nums"
          />
        </div>
        <button
          type="submit"
          disabled={loading}
          className="h-11 px-5 rounded-full bg-[#FFD814] hover:bg-[#F7CA00] border border-[#FCD200] disabled:bg-[#D5D9D9] text-[#0F1111] text-sm font-extrabold inline-flex items-center justify-center gap-2 transition-all btn-press"
        >
          <PackageSearch className="w-4 h-4" />
          <span>{loading ? 'Checking...' : 'Track Order'}</span>
        </button>
      </form>

      {error && (
        <div role="alert" className="bg-red-50 border border-red-200 text-red-800 rounded-xl px-4 py-3 text-sm mb-6">
          {error}
        </div>
      )}

      {result && (
        <section className="bg-white rounded-2xl border border-[#E2E8F0] p-6 sm:p-8 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#F1F5F9] pb-4">
            <div>
              <p className="text-xs text-[#64748B]">Verified Order</p>
              <h2 className="font-mono text-xl font-bold text-[#0B1F3A]">{result.orderNumber}</h2>
            </div>
            <div className="text-right">
              <p className="text-xs text-[#64748B]">Current Status</p>
              <p className="text-sm font-bold text-[#1D4ED8]" data-testid="tracked-order-status">
                {result.status}
              </p>
            </div>
          </div>

          {result.status === 'Cancelled' || result.status === 'Returned' ? (
            <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-sm text-amber-900">
              This order is currently marked as <strong>{result.status}</strong>. See status history below for details.
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              {TRACK_STEPS.map((step, idx) => {
                const done = idx <= currentStepIdx;
                return (
                  <div
                    key={step.status}
                    className={`p-3 rounded-xl border text-center ${
                      done
                        ? 'bg-[#EFF6FF] border-[#93C5FD] text-[#0B1F3A]'
                        : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#94A3B8]'
                    }`}
                  >
                    <div
                      className={`w-7 h-7 rounded-full mx-auto mb-2 flex items-center justify-center text-xs font-bold ${
                        done ? 'bg-[#1D4ED8] text-white' : 'bg-[#E2E8F0] text-[#64748B]'
                      }`}
                    >
                      {done ? <Check className="w-4 h-4" /> : idx + 1}
                    </div>
                    <p className="text-xs font-semibold">{step.label}</p>
                  </div>
                );
              })}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
            <div>
              <h3 className="text-sm font-bold text-[#0F172A] mb-3">Status Timeline</h3>
              <ul className="space-y-3">
                {[...result.statusHistory].reverse().map((entry, idx) => (
                  <li key={idx} className="text-xs border-b border-[#F1F5F9] pb-2.5 last:border-b-0">
                    <p className="font-semibold text-[#0F172A]">
                      {entry.status}{' '}
                      <span className="font-normal text-[#64748B]">
                        · {new Date(entry.timestamp).toLocaleString()}
                      </span>
                    </p>
                    <p className="text-[#475569] mt-0.5">{entry.note}</p>
                  </li>
                ))}
              </ul>
            </div>

            <div>
              <h3 className="text-sm font-bold text-[#0F172A] mb-3">Order Details</h3>
              <ul className="divide-y divide-[#F1F5F9] text-sm mb-3">
                {result.items.map((item) => (
                  <li key={`${item.productId}-${item.variantLabel || ''}`} className="py-2 flex justify-between gap-2">
                    <span className="text-[#334155]">
                      {item.name} × {item.quantity}
                    </span>
                    <span className="font-semibold tabular-nums shrink-0">{formatBDT(item.lineTotal)}</span>
                  </li>
                ))}
              </ul>
              <div className="pt-2 border-t border-[#E2E8F0] space-y-1 text-xs text-[#475569]">
                <div className="flex justify-between">
                  <span>Destination</span>
                  <span>
                    {result.upazila}, {result.district}, {result.division}
                  </span>
                </div>
                {result.discountAmount && result.discountAmount > 0 && (
                  <div className="flex justify-between text-[#007600] font-semibold">
                    <span>Coupon ({result.couponCode})</span>
                    <span className="tabular-nums">-{formatBDT(result.discountAmount)}</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span>Delivery Charge</span>
                  <span className="tabular-nums">
                    {result.deliveryCharge === 0 ? 'Free' : formatBDT(result.deliveryCharge)}
                  </span>
                </div>
                <div className="flex justify-between font-extrabold text-sm text-[#B12704] pt-1">
                  <span>Total (COD)</span>
                  <span className="tabular-nums">{formatBDT(result.total)}</span>
                </div>
              </div>
            </div>
          </div>
        </section>
      )}
    </main>
  );
};
