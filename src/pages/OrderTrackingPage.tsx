import React, { useEffect, useState } from 'react';
import { Check, Lock, PackageSearch } from 'lucide-react';
import { usePageSeo, useStore } from '../context/StoreContext';
import { SocialIcon } from '../components/SocialIcons';
import { buildWhatsAppUrl } from '../config/siteConfig';
import { formatBDT } from '../utils/commerce';
import { fetchCustomerOrders } from '../utils/firestoreDb';
import { formatOrderStatusLabel } from '../utils/validation';
import type { Order, OrderStatus } from '../types/commerce';

const TRACK_STEPS: Array<{ status: OrderStatus; label: string }> = [
  { status: 'pending_manual_review', label: 'Manual Review' },
  { status: 'Confirmed', label: 'Confirmed' },
  { status: 'Processing', label: 'Processing' },
  { status: 'Shipped', label: 'Shipped' },
  { status: 'Delivered', label: 'Delivered' },
];

export const OrderTrackingPage: React.FC = () => {
  const { firebaseUser, searchParams, navigate } = useStore();
  usePageSeo(
    'Track Order',
    'Track your private BazarMart BD orders securely inside your verified customer account.'
  );

  const [orders, setOrders] = useState<Order[]>([]);
  const [orderNumber, setOrderNumber] = useState(searchParams.get('order') || '');
  const [loading, setLoading] = useState(false);
  const [selected, setSelected] = useState<Order | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    if (!firebaseUser || !firebaseUser.emailVerified) {
      setOrders([]);
      setSelected(null);
      return;
    }
    setLoading(true);
    fetchCustomerOrders(firebaseUser.uid)
      .then((list) => {
        if (!active) return;
        setOrders(list);
        const target = searchParams.get('order');
        if (target) {
          const match = list.find((o) => o.orderNumber.toLowerCase() === target.toLowerCase());
          if (match) setSelected(match);
        } else if (list.length > 0) {
          setSelected(list[0]);
        }
      })
      .catch(() => {
        if (active) setError('Could not load your orders right now.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [firebaseUser, searchParams]);

  const handleFind = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const clean = orderNumber.trim().toLowerCase();
    if (!clean) {
      setSelected(orders[0] || null);
      return;
    }
    const found = orders.find((o) => o.orderNumber.toLowerCase() === clean);
    if (!found) {
      setSelected(null);
      setError('No order matching that number was found under your signed-in account.');
    } else {
      setSelected(found);
    }
  };

  const currentStepIdx = selected
    ? selected.status === 'Pending'
      ? 0
      : TRACK_STEPS.findIndex((s) => s.status === selected.status)
    : -1;

  return (
    <main className="max-w-4xl mx-auto px-4 lg:px-6 py-10 space-y-6">
      <div>
        <p className="text-xs text-[#64748B] mb-1">BazarMart BD · Private Order Tracking</p>
        <h1 className="font-display text-3xl font-bold text-[#0F172A]">Track Your Order</h1>
        <p className="text-sm text-[#475569] mt-1.5 max-w-2xl">
          To protect customer privacy, order details are only visible to the verified account that placed the order.
        </p>
      </div>

      {!firebaseUser || !firebaseUser.emailVerified ? (
        <section className="bg-white rounded-2xl border border-[#E2E8F0] p-6 sm:p-8 space-y-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#EFF6FF] text-[#1D4ED8] flex items-center justify-center shrink-0">
              <Lock className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold text-[#0F172A]">
                {!firebaseUser ? 'Sign in to view your orders' : 'Verify your email to view orders'}
              </h2>
              <p className="text-sm text-[#475569] mt-1">
                For privacy on our zero-cost architecture, public lookup by phone number is disabled so nobody can access another customer&apos;s delivery information. Need a manual check? Reach our support team on WhatsApp with your Order Number.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => navigate(!firebaseUser ? '/login' : '/account')}
              className="h-10 px-5 rounded-full bg-[#FFD814] hover:bg-[#F7CA00] border border-[#FCD200] text-[#0F1111] text-xs font-extrabold btn-press"
            >
              {!firebaseUser ? 'Sign In' : 'Go to Account Verification'}
            </button>
            <a
              href={buildWhatsAppUrl(
                `Assalamualaikum, BazarMart BD! আমি আমার অর্ডারের স্ট্যাটাস জানতে চাই।${
                  orderNumber ? ` Order No: ${orderNumber}` : ''
                }`
              )}
              target="_blank"
              rel="noopener noreferrer"
              className="h-10 px-5 rounded-full bg-[#25D366] text-white text-xs font-bold inline-flex items-center gap-2"
            >
              <SocialIcon id="whatsapp" className="w-4 h-4" />
              <span>Track via WhatsApp Support</span>
            </a>
          </div>
        </section>
      ) : (
        <>
          <form
            onSubmit={handleFind}
            className="bg-white rounded-2xl border border-[#E2E8F0] p-5 flex flex-wrap gap-3 items-end"
          >
            <div className="flex-1 min-w-[200px]">
              <label htmlFor="track-order-id" className="block text-xs font-semibold text-[#334155] mb-1">
                Filter by Order Number
              </label>
              <input
                id="track-order-id"
                type="text"
                value={orderNumber}
                onChange={(e) => setOrderNumber(e.target.value)}
                placeholder="BM-2026-..."
                className="w-full h-10 px-3 rounded-lg border border-[#CBD5E1] text-sm font-mono"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="h-10 px-5 rounded-full bg-[#FFD814] hover:bg-[#F7CA00] border border-[#FCD200] text-[#0F1111] text-sm font-extrabold inline-flex items-center gap-2 btn-press"
            >
              <PackageSearch className="w-4 h-4" />
              <span>{loading ? 'Loading...' : 'Find Order'}</span>
            </button>
          </form>

          {error && (
            <div role="alert" className="bg-red-50 border border-red-200 text-red-800 rounded-xl px-4 py-3 text-sm">
              {error}
            </div>
          )}

          {loading ? (
            <p className="text-sm text-[#475569]">Loading your orders...</p>
          ) : orders.length === 0 ? (
            <div className="bg-white rounded-2xl border border-[#E2E8F0] p-8 text-center text-sm text-[#475569] space-y-3">
              <p>You have not submitted any online orders with this account yet.</p>
              <button
                type="button"
                onClick={() => navigate('/search')}
                className="h-9 px-5 rounded-full bg-[#FFD814] text-[#0F1111] text-xs font-bold"
              >
                Browse Products
              </button>
            </div>
          ) : (
            selected && (
              <section className="bg-white rounded-2xl border border-[#E2E8F0] p-6 sm:p-8 space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#F1F5F9] pb-4">
                  <div>
                    <p className="text-xs text-[#64748B]">Your Order</p>
                    <h2 className="font-mono text-xl font-bold text-[#0B1F3A]">{selected.orderNumber}</h2>
                  </div>
                  <div className="text-right">
                    <p className="text-xs text-[#64748B]">Current Status</p>
                    <p className="text-sm font-bold text-[#1D4ED8]" data-testid="tracked-order-status">
                      {formatOrderStatusLabel(selected.status)}
                    </p>
                    <p className="text-[11px] text-amber-700 font-semibold">
                      {selected.pricingVerified ? 'Total Verified' : 'Estimate Pending Manual Verification'}
                    </p>
                  </div>
                </div>

                {selected.status === 'Cancelled' || selected.status === 'Returned' ? (
                  <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-sm text-amber-900">
                    This order is currently marked as <strong>{formatOrderStatusLabel(selected.status)}</strong>.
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
                      {[...selected.statusHistory].reverse().map((entry, idx) => (
                        <li key={idx} className="text-xs border-b border-[#F1F5F9] pb-2.5 last:border-b-0">
                          <p className="font-semibold text-[#0F172A]">
                            {formatOrderStatusLabel(entry.status)}{' '}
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
                      {selected.items.map((item) => (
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
                          {selected.address.upazila}, {selected.address.district}, {selected.address.division}
                        </span>
                      </div>
                      <div className="flex justify-between font-extrabold text-sm text-[#B12704] pt-1">
                        <span>{selected.pricingVerified ? 'Verified Total (COD)' : 'Estimated Total (COD)'}</span>
                        <span className="tabular-nums">{formatBDT(selected.total)}</span>
                      </div>
                    </div>
                  </div>
                </div>
              </section>
            )
          )}
        </>
      )}
    </main>
  );
};
