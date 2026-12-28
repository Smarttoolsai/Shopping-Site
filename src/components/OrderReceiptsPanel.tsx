import React, { Suspense, lazy, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  FileText,
  Loader2,
  PackageCheck,
} from 'lucide-react';
import type { Order, OrderReceipt, ReceiptLanguage } from '../types/commerce';
import { canIssueReceipt, formatReceiptPaymentStatus } from '../utils/receiptEngine';
import { fetchOrderReceiptsForOrder } from '../utils/receiptDb';

const ReceiptModal = lazy(() =>
  import('./ReceiptModal').then((m) => ({ default: m.ReceiptModal }))
);

interface OrderReceiptsPanelProps {
  order: Order;
  uiLang: ReceiptLanguage;
  preferredAccountLang?: ReceiptLanguage;
  isAdmin?: boolean;
  preloadedReceipts?: OrderReceipt[];
  preloadedPersistedIds?: string[];
  preloadedRulesPending?: boolean;
  onToast?: (message: string, type: 'success' | 'error' | 'info') => void;
}

export const OrderReceiptsPanel: React.FC<OrderReceiptsPanelProps> = ({
  order,
  uiLang,
  preferredAccountLang,
  isAdmin = false,
  preloadedReceipts,
  preloadedPersistedIds,
  preloadedRulesPending = false,
  onToast,
}) => {
  const [receipts, setReceipts] = useState<OrderReceipt[]>(preloadedReceipts || []);
  const [persistedIds, setPersistedIds] = useState<string[]>(preloadedPersistedIds || []);
  const [rulesPending, setRulesPending] = useState(preloadedRulesPending);
  const [loading, setLoading] = useState(false);
  const [activeReceipt, setActiveReceipt] = useState<OrderReceipt | null>(null);

  const hasConfirmation = canIssueReceipt(order.status, 'confirmation');
  const hasDelivery = canIssueReceipt(order.status, 'delivery');

  useEffect(() => {
    if (preloadedReceipts) {
      setReceipts(preloadedReceipts);
      setPersistedIds(preloadedPersistedIds || []);
      setRulesPending(preloadedRulesPending);
      return;
    }
    if (!hasConfirmation && !hasDelivery) {
      setReceipts([]);
      setPersistedIds([]);
      return;
    }
    let active = true;
    setLoading(true);
    fetchOrderReceiptsForOrder(order, {
      isAdmin,
      fallbackLanguage: preferredAccountLang || uiLang,
    })
      .then((res) => {
        if (!active) return;
        setReceipts(res.receipts);
        setPersistedIds(res.persistedReceiptIds);
        setRulesPending(res.rulesPending);
      })
      .catch(() => {
        if (!active) return;
        setReceipts([]);
        setPersistedIds([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [
    order,
    isAdmin,
    preferredAccountLang,
    uiLang,
    hasConfirmation,
    hasDelivery,
    preloadedReceipts,
    preloadedPersistedIds,
    preloadedRulesPending,
  ]);

  if (!hasConfirmation && !hasDelivery) {
    return (
      <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 text-xs text-[#475569] flex items-center gap-2">
        <FileText className="w-4 h-4 text-[#94A3B8] shrink-0" />
        <span>
          {uiLang === 'bn'
            ? order.status === 'Cancelled' || order.status === 'Returned'
              ? 'বাতিল বা ফেরত আসা অর্ডারের জন্য কনফার্মেশন রশিদ তৈরি করা হয় না।'
              : 'অর্ডারটি ম্যানুয়ালি যাচাই ও নিশ্চিত হলে ডিজিটাল কনফার্মেশন রশিদ এখানে পাওয়া যাবে।'
            : order.status === 'Cancelled' || order.status === 'Returned'
            ? 'Confirmation receipts are not issued for cancelled or returned orders.'
            : 'Your digital Order Confirmation Receipt will appear here once your order is verified and confirmed.'}
        </span>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-[#D5D9D9] bg-[#F8FAFC] p-3.5 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-xs font-extrabold text-[#131921] inline-flex items-center gap-1.5">
          <FileText className="w-3.5 h-3.5 text-[#007185]" />
          <span>{uiLang === 'bn' ? 'ডিজিটাল রশিদসমূহ' : 'Digital Receipts'}</span>
        </h4>
        <span className="text-[11px] font-semibold text-[#565959]">
          {formatReceiptPaymentStatus(order.paymentStatus || 'unpaid_cod_pending', uiLang)}
        </span>
      </div>

      {loading ? (
        <div className="flex items-center gap-2 text-xs text-[#565959] py-1">
          <Loader2 className="w-3.5 h-3.5 animate-spin" />
          <span>{uiLang === 'bn' ? 'রশিদ লোড হচ্ছে...' : 'Loading receipts...'}</span>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          {receipts.map((receipt) => {
            const isDelivery = receipt.stage === 'delivery';
            const isSaved = persistedIds.includes(receipt.id);
            return (
              <button
                key={receipt.id}
                type="button"
                onClick={() => setActiveReceipt(receipt)}
                className={`h-9 px-3 rounded-lg border text-xs font-bold inline-flex items-center gap-1.5 transition-colors btn-press ${
                  !isSaved
                    ? 'bg-[#FFFBEB] border-[#FCD34D] text-[#92400E] hover:bg-[#FEF3C7]'
                    : isDelivery
                    ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#007600] hover:bg-[#D1FAE5]'
                    : 'bg-[#FFFFFF] border-[#007185]/40 text-[#131921] hover:bg-[#F0F9FF]'
                }`}
              >
                {isDelivery ? (
                  <PackageCheck className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <CheckCircle2 className={`w-3.5 h-3.5 shrink-0 ${!isSaved ? 'text-[#D97706]' : 'text-[#007185]'}`} />
                )}
                <span>
                  {isDelivery
                    ? uiLang === 'bn'
                      ? 'চূড়ান্ত ডেলিভারি রশিদ'
                      : 'Final Delivery Receipt'
                    : uiLang === 'bn'
                    ? 'কনফার্মেশন রশিদ'
                    : 'Confirmation Receipt'}
                </span>
                {!isSaved && (
                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-200/80 text-amber-900">
                    {uiLang === 'bn' ? 'প্রিভিউ' : 'Preview'}
                  </span>
                )}
                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-black/5">
                  {receipt.language.toUpperCase()}
                </span>
                <Eye className="w-3.5 h-3.5 opacity-75 shrink-0" />
              </button>
            );
          })}
        </div>
      )}

      {!loading && receipts.some((r) => !persistedIds.includes(r.id)) && (
        <p className="text-[11px] text-amber-800">
          {isAdmin
            ? uiLang === 'bn'
              ? 'প্রিভিউ হিসেবে দেখানো হচ্ছে — স্থায়ী স্ন্যাপশট সংরক্ষণের জন্য প্রস্তাবিত /receipts নিয়ম চালু করতে হবে।'
              : 'Shown as an unsaved preview — deploy proposed /receipts rules to persist immutable snapshots.'
            : uiLang === 'bn'
            ? 'এটি আপনার অর্ডারের তথ্যের ভিত্তিতে তৈরি একটি অস্থায়ী প্রিভিউ, স্থায়ী সংরক্ষিত রশিদ নয়।'
            : 'This is a temporary preview generated from your order details, not a saved official receipt.'}
        </p>
      )}

      {activeReceipt && (
        <Suspense fallback={null}>
          <ReceiptModal
            receipt={activeReceipt}
            rulesPending={rulesPending}
            isPersisted={persistedIds.includes(activeReceipt.id)}
            isAdmin={isAdmin}
            onClose={() => setActiveReceipt(null)}
            onToast={onToast}
          />
        </Suspense>
      )}
    </div>
  );
};
