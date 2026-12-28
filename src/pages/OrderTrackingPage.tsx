import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Lock,
  MessageSquareText,
  PackageSearch,
  RefreshCw,
} from 'lucide-react';
import { usePageSeo, useStore } from '../context/StoreContext';
import { useLanguage } from '../context/LanguageContext';
import { SocialIcon } from '../components/SocialIcons';
import { OrderReceiptsPanel } from '../components/OrderReceiptsPanel';
import { buildWhatsAppUrl } from '../config/siteConfig';
import { formatBDT } from '../utils/commerce';
import { fetchCustomerOrders, subscribeCustomerOrders } from '../utils/firestoreDb';
import { hasVerifiedPriceChange } from '../utils/orderWorkflow';
import {
  canCustomerCancelOrder,
  canRequestOrderReturn,
} from '../utils/orderLifecycle';
import { isSecureCheckoutClientEnabled } from '../utils/secureCheckoutClient';
import { formatOrderStatusLabel } from '../utils/validation';
import type { Order, OrderStatus } from '../types/commerce';

export const OrderTrackingPage: React.FC = () => {
  const { firebaseUser, customerProfile, searchParams, navigate, showToast } = useStore();
  const { t, lang } = useLanguage();

  usePageSeo(
    t.tracking.title,
    'Track your private BazarMart BD orders securely inside your verified customer account.',
    { canonicalPath: '/track-order', robots: 'noindex, nofollow' }
  );

  const trackSteps: Array<{ status: OrderStatus; label: string }> = useMemo(
    () => [
      { status: 'pending_manual_review', label: t.tracking.stepPending },
      { status: 'Confirmed', label: t.tracking.stepConfirmed },
      { status: 'Processing', label: t.tracking.stepProcessing },
      { status: 'Shipped', label: t.tracking.stepShipped },
      { status: 'Delivered', label: t.tracking.stepDelivered },
    ],
    [t.tracking]
  );

  const [orders, setOrders] = useState<Order[]>([]);
  const [orderNumber, setOrderNumber] = useState(searchParams.get('order') || '');
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [actionBusy, setActionBusy] = useState(false);
  const [actionReason, setActionReason] = useState('');
  const [actionMode, setActionMode] = useState<'none' | 'cancel' | 'return'>('none');

  const applyOrderSelection = useCallback(
    (list: Order[]) => {
      const target = searchParams.get('order')?.trim().toLowerCase();
      setSelectedId((prev) => {
        if (prev && list.some((o) => o.id === prev)) return prev;
        if (target) {
          const match = list.find((o) => o.orderNumber.toLowerCase() === target);
          if (match) return match.id;
        }
        return list[0]?.id || null;
      });
    },
    [searchParams]
  );

  // Real-time bounded Firestore listener for verified signed-in customer orders.
  useEffect(() => {
    if (!firebaseUser || !firebaseUser.emailVerified) {
      setOrders([]);
      setSelectedId(null);
      return;
    }
    setLoading(true);
    setError(null);
    const unsub = subscribeCustomerOrders(
      firebaseUser.uid,
      (list) => {
        setOrders(list);
        applyOrderSelection(list);
        setLoading(false);
      },
      () => {
        setError(
          lang === 'bn'
            ? 'এই মুহূর্তে অর্ডার তালিকা লোড করা যাচ্ছে না।'
            : 'Could not load your orders right now.'
        );
        setLoading(false);
      }
    );
    return () => unsub();
  }, [firebaseUser, applyOrderSelection, lang]);

  const handleManualRefresh = async () => {
    if (!firebaseUser || !firebaseUser.emailVerified || refreshing) return;
    setRefreshing(true);
    setError(null);
    try {
      const list = await fetchCustomerOrders(firebaseUser.uid);
      setOrders(list);
      applyOrderSelection(list);
    } catch {
      setError(
        lang === 'bn'
          ? 'অর্ডার রিফ্রেশ করা যায়নি। আবার চেষ্টা করুন।'
          : 'Could not refresh orders. Please try again.'
      );
    } finally {
      setRefreshing(false);
    }
  };

  const filteredOrders = useMemo(() => {
    const q = orderNumber.trim().toLowerCase();
    if (!q) return orders;
    return orders.filter(
      (o) =>
        o.orderNumber.toLowerCase().includes(q) ||
        o.items.some((it) => it.name.toLowerCase().includes(q))
    );
  }, [orders, orderNumber]);

  const selected = useMemo(
    () => filteredOrders.find((o) => o.id === selectedId) || filteredOrders[0] || null,
    [filteredOrders, selectedId]
  );

  const currentStepIdx = selected
    ? selected.status === 'Pending'
      ? 0
      : trackSteps.findIndex((s) => s.status === selected.status)
    : -1;

  return (
    <main className="max-w-5xl mx-auto px-3 sm:px-4 lg:px-6 py-8 sm:py-10 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold text-[#007185] mb-1">
            BazarMart BD · {t.tracking.liveSynced}
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[#0F172A]">
            {t.tracking.title}
          </h1>
          <p className="text-sm text-[#475569] mt-1 max-w-2xl">{t.tracking.subtitle}</p>
        </div>
        {firebaseUser && firebaseUser.emailVerified && (
          <button
            type="button"
            disabled={refreshing}
            onClick={() => void handleManualRefresh()}
            className="h-10 px-4 rounded-full border border-[#CBD5E1] bg-white hover:bg-[#F8FAFC] text-xs font-bold text-[#0F172A] inline-flex items-center gap-1.5 disabled:opacity-60 btn-press"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            <span>{t.common.refresh}</span>
          </button>
        )}
      </div>

      {!firebaseUser || !firebaseUser.emailVerified ? (
        <section className="bg-white rounded-2xl border border-[#E2E8F0] p-6 sm:p-8 space-y-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#EFF6FF] text-[#1D4ED8] flex items-center justify-center shrink-0">
              <Lock className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <h2 className="font-display text-lg font-bold text-[#0F172A]">
                {!firebaseUser ? t.tracking.signedOutTitle : t.tracking.verifyTitle}
              </h2>
              <p className="text-sm text-[#475569] leading-relaxed">
                {!firebaseUser ? t.tracking.signedOutDesc : t.tracking.verifyDesc}
              </p>
              <p className="text-xs text-[#64748B]">{t.tracking.privacyNote}</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => navigate(!firebaseUser ? '/login' : '/account')}
              className="h-11 px-5 rounded-full bg-[#FFD814] hover:bg-[#F7CA00] border border-[#FCD200] text-[#0F1111] text-sm font-extrabold btn-press"
            >
              {!firebaseUser ? t.tracking.signInBtn : t.tracking.openAccount}
            </button>
            <a
              href={buildWhatsAppUrl(
                `Assalamualaikum, BazarMart BD! আমি আমার অর্ডারের স্ট্যাটাস জানতে চাই।${
                  orderNumber ? ` Order No: ${orderNumber}` : ''
                }`
              )}
              target="_blank"
              rel="noopener noreferrer"
              className="h-11 px-5 rounded-full bg-[#25D366] hover:bg-[#1EBE5D] text-white text-sm font-bold inline-flex items-center gap-2"
            >
              <SocialIcon id="whatsapp" className="w-4 h-4" />
              <span>{t.tracking.whatsappBtn}</span>
            </a>
          </div>
        </section>
      ) : (
        <>
          <div className="bg-white rounded-2xl border border-[#E2E8F0] p-4 sm:p-5 flex flex-wrap gap-3 items-center">
            <div className="flex-1 min-w-[200px] relative">
              <PackageSearch className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={orderNumber}
                onChange={(e) => setOrderNumber(e.target.value)}
                placeholder={t.tracking.filterPlaceholder}
                className="w-full h-11 pl-9 pr-3 rounded-lg border border-[#CBD5E1] text-sm focus:border-[#FA8900] focus:outline-none"
              />
            </div>
            {orderNumber && (
              <button
                type="button"
                onClick={() => setOrderNumber('')}
                className="h-11 px-4 rounded-lg border border-[#CBD5E1] text-xs font-bold text-[#334155]"
              >
                {t.common.clearAll}
              </button>
            )}
          </div>

          {error && (
            <div role="alert" className="bg-red-50 border border-red-200 text-red-800 rounded-xl px-4 py-3 text-sm flex items-center justify-between gap-3">
              <span>{error}</span>
              <button
                type="button"
                onClick={() => void handleManualRefresh()}
                className="h-8 px-3 rounded-lg bg-red-700 text-white text-xs font-bold"
              >
                {t.common.retry}
              </button>
            </div>
          )}

          {loading ? (
            <p className="text-sm text-[#475569]">{t.tracking.loading}</p>
          ) : orders.length === 0 ? (
            <div className="bg-white rounded-2xl border border-[#E2E8F0] p-8 text-center text-sm text-[#475569] space-y-3">
              <p>{t.tracking.noOrders}</p>
              <button
                type="button"
                onClick={() => navigate('/search')}
                className="h-10 px-5 rounded-full bg-[#FFD814] text-[#0F1111] text-sm font-bold"
              >
                {t.checkout.browseProducts}
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              {/* Order list selector */}
              <div className="lg:col-span-4 space-y-2.5">
                {filteredOrders.length === 0 ? (
                  <p className="text-xs text-[#64748B] p-4 bg-white rounded-xl border border-[#E2E8F0]">
                    {t.tracking.noMatches}
                  </p>
                ) : (
                  filteredOrders.map((ord) => (
                    <button
                      key={ord.id}
                      type="button"
                      onClick={() => setSelectedId(ord.id)}
                      className={`w-full text-left p-4 rounded-xl border transition-all ${
                        selected?.id === ord.id
                          ? 'bg-[#EFF6FF] border-[#1D4ED8] shadow-sm'
                          : 'bg-white border-[#E2E8F0] hover:border-[#94A3B8]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-xs font-bold text-[#0F172A]">
                          {ord.orderNumber}
                        </span>
                        <span className="text-xs font-extrabold text-[#B12704] tabular-nums">
                          {formatBDT(ord.total)}
                        </span>
                      </div>
                      <p className="text-[11px] font-bold text-[#1D4ED8] mt-1">
                        {formatOrderStatusLabel(ord.status, lang)}
                      </p>
                      <p className="text-[11px] text-[#64748B] mt-0.5">
                        {new Date(ord.createdAt).toLocaleDateString(lang === 'bn' ? 'bn-BD' : 'en-BD')}
                      </p>
                    </button>
                  ))
                )}
              </div>

              {/* Selected order detail */}
              <div className="lg:col-span-8">
                {selected ? (
                  <section className="bg-white rounded-2xl border border-[#E2E8F0] p-5 sm:p-7 space-y-6 shadow-sm">
                    <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#F1F5F9] pb-4">
                      <div>
                        <p className="text-xs text-[#64748B]">{t.confirmation.orderNumber}</p>
                        <h2 className="font-mono text-xl font-bold text-[#0B1F3A]">
                          {selected.orderNumber}
                        </h2>
                        <p className="text-xs text-[#64748B] mt-0.5">
                          {t.tracking.orderDate}:{' '}
                          {new Date(selected.createdAt).toLocaleString(lang === 'bn' ? 'bn-BD' : 'en-BD')}
                        </p>
                      </div>
                      <div className="text-left sm:text-right">
                        <p className="text-xs text-[#64748B]">{t.confirmation.statusLabel}</p>
                        <p className="text-sm font-bold text-[#1D4ED8]" data-testid="tracked-order-status">
                          {formatOrderStatusLabel(selected.status, lang)}
                        </p>
                        <p className="text-[11px] text-amber-700 font-semibold mt-0.5">
                          {selected.pricingVerified
                            ? t.tracking.pricingVerified
                            : t.tracking.pricingPending}
                        </p>
                      </div>
                    </div>

                    {selected.status === 'Cancelled' || selected.status === 'Returned' ? (
                      <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-sm text-amber-900 font-medium">
                        {selected.status === 'Cancelled'
                          ? t.tracking.cancelledNotice
                          : t.tracking.returnedNotice}
                      </div>
                    ) : (
                      <div className="space-y-3">
                        <div className="hidden sm:block relative mx-6 h-1.5 bg-[#E2E8F0] rounded-full overflow-hidden">
                          <div
                            className="h-full bg-gradient-to-r from-[#1D4ED8] to-[#007185] rounded-full transition-all duration-700 ease-out"
                            style={{
                              width: `${
                                trackSteps.length > 1
                                  ? Math.min(100, Math.max(0, (currentStepIdx / (trackSteps.length - 1)) * 100))
                                  : 100
                              }%`,
                            }}
                          />
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                          {trackSteps.map((step, idx) => {
                            const done = idx <= currentStepIdx;
                            const isCurrent = idx === currentStepIdx;
                            return (
                              <div
                                key={step.status}
                                className={`p-3 rounded-xl border text-center transition-all duration-300 ${
                                  isCurrent
                                    ? 'bg-[#FFFBEB] border-[#FA8900] text-[#0F1111] shadow-sm ring-1 ring-[#FF9900]/30'
                                    : done
                                    ? 'bg-[#EFF6FF] border-[#93C5FD] text-[#0B1F3A]'
                                    : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#94A3B8]'
                                }`}
                              >
                                <div
                                  className={`w-7 h-7 rounded-full mx-auto mb-1.5 flex items-center justify-center text-xs font-bold transition-transform duration-300 ${
                                    isCurrent
                                      ? 'bg-[#FA8900] text-white scale-110'
                                      : done
                                      ? 'bg-[#1D4ED8] text-white'
                                      : 'bg-[#E2E8F0] text-[#64748B]'
                                  }`}
                                >
                                  {done ? <Check className="w-4 h-4" /> : idx + 1}
                                </div>
                                <p className="text-[11px] sm:text-xs font-semibold leading-tight">
                                  {step.label}
                                </p>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Price adjustment alert so customer totals never change silently */}
                    {hasVerifiedPriceChange(selected) && (
                      <div className="p-4 rounded-xl bg-amber-50 border border-amber-300 text-xs sm:text-sm text-amber-950 flex items-start gap-2.5">
                        <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                        <div className="space-y-1">
                          <p className="font-bold">{t.tracking.priceAdjustedNotice}</p>
                          <p>
                            {t.tracking.estimatedTotalLabel}:{' '}
                            <span className="line-through tabular-nums">
                              {formatBDT(selected.estimatedTotal || 0)}
                            </span>{' '}
                            → {t.tracking.verifiedTotalLabel}:{' '}
                            <strong className="tabular-nums">{formatBDT(selected.total)}</strong>
                          </p>
                        </div>
                      </div>
                    )}

                    {selected.adminReviewNote?.trim() && (
                      <div className="p-4 rounded-xl bg-[#F0F9FF] border border-[#BAE6FD] text-xs sm:text-sm text-[#0C4A6E] flex items-start gap-2.5">
                        <MessageSquareText className="w-4 h-4 text-[#0284C7] shrink-0 mt-0.5" />
                        <div>
                          <p className="font-bold text-xs mb-0.5">{t.tracking.reviewNoteLabel}</p>
                          <p className="leading-relaxed">{selected.adminReviewNote}</p>
                        </div>
                      </div>
                    )}

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
                      <div>
                        <h3 className="text-sm font-bold text-[#0F172A] mb-3">
                          {t.tracking.timelineHeading}
                        </h3>
                        <ul className="space-y-3">
                          {[...selected.statusHistory].reverse().map((entry, idx) => (
                            <li
                              key={idx}
                              className="text-xs border-b border-[#F1F5F9] pb-2.5 last:border-b-0"
                            >
                              <p className="font-semibold text-[#0F172A]">
                                {formatOrderStatusLabel(entry.status, lang)}{' '}
                                <span className="font-normal text-[#64748B]">
                                  ·{' '}
                                  {new Date(entry.timestamp).toLocaleString(
                                    lang === 'bn' ? 'bn-BD' : 'en-BD'
                                  )}
                                </span>
                              </p>
                              <p className="text-[#475569] mt-0.5">{entry.note}</p>
                            </li>
                          ))}
                        </ul>
                      </div>

                      <div>
                        <h3 className="text-sm font-bold text-[#0F172A] mb-3">
                          {t.tracking.itemsHeading}
                        </h3>
                        <ul className="divide-y divide-[#F1F5F9] text-sm mb-3">
                          {selected.items.map((item) => (
                            <li
                              key={`${item.productId}-${item.variantLabel || ''}`}
                              className="py-2 flex justify-between gap-2"
                            >
                              <span className="text-[#334155]">
                                {item.name} × {item.quantity}
                              </span>
                              <span className="font-semibold tabular-nums shrink-0">
                                {formatBDT(item.lineTotal)}
                              </span>
                            </li>
                          ))}
                        </ul>
                        <div className="pt-2 border-t border-[#E2E8F0] space-y-1.5 text-xs text-[#475569]">
                          <div className="flex justify-between gap-2">
                            <span>{t.confirmation.deliveryAddress}</span>
                            <span className="text-right">
                              {selected.address.upazila}, {selected.address.district},{' '}
                              {selected.address.division}
                            </span>
                          </div>
                          <div className="flex justify-between">
                            <span>{t.tracking.deliveryZone}</span>
                            <span>
                              {selected.deliveryZone === 'inside-dhaka'
                                ? t.tracking.insideDhaka
                                : t.tracking.outsideDhaka}
                            </span>
                          </div>
                          {hasVerifiedPriceChange(selected) && (
                            <div className="flex justify-between text-[#64748B]">
                              <span>{t.tracking.estimatedTotalLabel}</span>
                              <span className="line-through tabular-nums">
                                {formatBDT(selected.estimatedTotal || 0)}
                              </span>
                            </div>
                          )}
                          <div className="flex justify-between font-extrabold text-sm text-[#B12704] pt-1">
                            <span>
                              {selected.pricingVerified
                                ? t.tracking.verifiedTotalLabel
                                : t.confirmation.estimatedTotal}
                            </span>
                            <span className="tabular-nums">{formatBDT(selected.total)}</span>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Customer Cancellation & Return Request Actions */}
                    {(() => {
                      const canCancel = canCustomerCancelOrder(selected.status);
                      const returnCheck = canRequestOrderReturn(
                        selected.status,
                        selected.updatedAt,
                        7
                      );
                      if (!canCancel && !returnCheck.eligible) return null;
                      const v2Enabled = isSecureCheckoutClientEnabled();

                      const handleSubmitAction = async (e: React.FormEvent) => {
                        e.preventDefault();
                        if (!firebaseUser || actionMode === 'none') return;
                        if (!v2Enabled) {
                          showToast(
                            lang === 'bn'
                              ? 'অনুগ্রহ করে WhatsApp-এ অর্ডার নম্বরসহ যোগাযোগ করুন।'
                              : 'Please contact support via WhatsApp with your order number to complete this request.',
                            'info'
                          );
                          return;
                        }
                        setActionBusy(true);
                        try {
                          const token = await firebaseUser.getIdToken();
                          const endpoint =
                            actionMode === 'cancel'
                              ? '/api/v2/orders/cancel'
                              : '/api/v2/orders/return';
                          const res = await fetch(endpoint, {
                            method: 'POST',
                            headers: {
                              'Content-Type': 'application/json',
                              Authorization: `Bearer ${token}`,
                            },
                            body: JSON.stringify({
                              orderId: selected.id,
                              reason: actionReason.trim() || (actionMode === 'cancel' ? 'Customer requested cancellation' : 'Customer requested return'),
                              idempotencyKey: `${actionMode}_${selected.id}_${Date.now()}`,
                            }),
                          });
                          const body = (await res.json().catch(() => null)) as {
                            error?: { message?: string };
                          } | null;
                          if (!res.ok) {
                            throw new Error(body?.error?.message || 'Could not submit request.');
                          }
                          showToast(
                            actionMode === 'cancel'
                              ? 'Cancellation request submitted.'
                              : 'Return request submitted.',
                            'success'
                          );
                          setActionMode('none');
                          setActionReason('');
                          await handleManualRefresh();
                        } catch (err) {
                          showToast(
                            err instanceof Error ? err.message : 'Request failed.',
                            'error'
                          );
                        } finally {
                          setActionBusy(false);
                        }
                      };

                      return (
                        <div className="pt-4 border-t border-[#F1F5F9] space-y-3">
                          <div className="flex flex-wrap items-center gap-2.5">
                            {canCancel && (
                              <button
                                type="button"
                                onClick={() =>
                                  setActionMode((m) => (m === 'cancel' ? 'none' : 'cancel'))
                                }
                                className="h-9 px-4 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-red-800 text-xs font-bold"
                              >
                                {lang === 'bn' ? 'অর্ডার বাতিলের অনুরোধ' : 'Request Cancellation'}
                              </button>
                            )}
                            {returnCheck.eligible && (
                              <button
                                type="button"
                                onClick={() =>
                                  setActionMode((m) => (m === 'return' ? 'none' : 'return'))
                                }
                                className="h-9 px-4 rounded-lg border border-amber-200 bg-amber-50 hover:bg-amber-100 text-amber-900 text-xs font-bold"
                              >
                                {lang === 'bn' ? 'রিটার্নের অনুরোধ' : 'Request Return'}
                              </button>
                            )}
                          </div>
                          {actionMode !== 'none' && (
                            <form
                              onSubmit={(e) => void handleSubmitAction(e)}
                              className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 space-y-3 text-xs"
                            >
                              <p className="font-bold text-[#0F172A]">
                                {actionMode === 'cancel'
                                  ? lang === 'bn'
                                    ? 'অর্ডার বাতিলের কারণ লিখুন'
                                    : 'Reason for cancellation'
                                  : lang === 'bn'
                                    ? 'রিটার্নের কারণ লিখুন'
                                    : 'Reason for return request'}
                              </p>
                              <textarea
                                required
                                rows={2}
                                maxLength={300}
                                value={actionReason}
                                onChange={(e) => setActionReason(e.target.value)}
                                placeholder={
                                  lang === 'bn'
                                    ? 'সংক্ষেপে কারণ লিখুন...'
                                    : 'Briefly explain your request...'
                                }
                                className="w-full p-2.5 rounded-lg border border-[#CBD5E1] bg-white"
                              />
                              {!v2Enabled && (
                                <p className="text-[11px] text-amber-800">
                                  Self-service order cancellation/return API is currently disabled. Please send this request directly via WhatsApp.
                                </p>
                              )}
                              <div className="flex flex-wrap items-center gap-2">
                                {v2Enabled ? (
                                  <button
                                    type="submit"
                                    disabled={actionBusy}
                                    className="h-9 px-4 rounded-lg bg-[#131921] text-white font-bold disabled:opacity-60"
                                  >
                                    {actionBusy ? 'Submitting...' : 'Submit Request'}
                                  </button>
                                ) : (
                                  <a
                                    href={buildWhatsAppUrl(
                                      `Assalamualaikum, BazarMart BD! Order ${selected.orderNumber} ${
                                        actionMode === 'cancel' ? 'Cancellation' : 'Return'
                                      } Request: ${actionReason || '(please assist)'}`
                                    )}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="h-9 px-4 rounded-lg bg-[#25D366] text-white font-bold inline-flex items-center gap-1.5"
                                  >
                                    <SocialIcon id="whatsapp" className="w-3.5 h-3.5" />
                                    <span>Send via WhatsApp</span>
                                  </a>
                                )}
                                <button
                                  type="button"
                                  onClick={() => setActionMode('none')}
                                  className="h-9 px-3 rounded-lg border border-[#CBD5E1] bg-white font-semibold text-[#334155]"
                                >
                                  {t.common.cancel}
                                </button>
                              </div>
                            </form>
                          )}
                        </div>
                      );
                    })()}

                    <OrderReceiptsPanel
                      order={selected}
                      uiLang={lang}
                      preferredAccountLang={customerProfile?.preferredLanguage === 'en' ? 'en' : 'bn'}
                      onToast={showToast}
                    />
                  </section>
                ) : (
                  <p className="text-sm text-[#64748B] bg-white rounded-2xl border border-[#E2E8F0] p-8 text-center">
                    {t.tracking.selectPrompt}
                  </p>
                )}
              </div>
            </div>
          )}
        </>
      )}
    </main>
  );
};
