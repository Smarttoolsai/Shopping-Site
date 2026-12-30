import React, { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Edit3, Loader2, Save, TrendingUp } from 'lucide-react';
import type { AdminProduct, Order, OrderFinancialSnapshot } from '../../types/commerce';
import {
  buildOrderFinancialSnapshot,
  calculateProfitLossSummary,
} from '../../utils/financialSnapshots';
import { bdtToPaisa, formatPaisaAsBDT, paisaToBdt } from '../../utils/money';
import { toCanonicalOrderStatus } from '../../utils/orderLifecycle';

interface AdminFinancialsPanelProps {
  orders: Order[];
  products: AdminProduct[];
  snapshotsByOrderId?: Map<string, OrderFinancialSnapshot>;
  snapshotsRulesPending?: boolean;
  onSaveOrderCosts?: (
    order: Order,
    manualItemCostsBdt: Record<string, number | null>,
    manualDeliveryCostBdt: number | null
  ) => Promise<void>;
  lang: 'en' | 'bn';
}

/**
 * Module 13 & 14: Admin Profit & Loss Overview Panel.
 * Reads persisted admin-only `/orderFinancialSnapshots/{orderId}` records first so
 * historical profits never shift when catalog supplier costs change later.
 * Lets admin manually enter missing supplier costs (including for existing orders).
 */
export const AdminFinancialsPanel: React.FC<AdminFinancialsPanelProps> = ({
  orders,
  products,
  snapshotsByOrderId,
  snapshotsRulesPending,
  onSaveOrderCosts,
  lang,
}) => {
  const [range, setRange] = useState<'all' | '7d' | '30d'>('all');
  const [editingOrderId, setEditingOrderId] = useState<string | null>(null);
  const [draftItemCosts, setDraftItemCosts] = useState<Record<string, string>>({});
  const [draftDeliveryCost, setDraftDeliveryCost] = useState<string>('');
  const [savingOrderId, setSavingOrderId] = useState<string | null>(null);
  const [showAllOrdersCostList, setShowAllOrdersCostList] = useState(false);

  const resolvedRows = useMemo(() => {
    const productById = new Map(products.map((p) => [p.id, p]));
    return orders.map((order) => {
      const persisted = snapshotsByOrderId?.get(order.id);
      if (persisted) {
        return { order, snapshot: persisted, isPersisted: true };
      }
      const items = order.items.map((item) => {
        const prod = productById.get(item.productId);
        const unitCost =
          prod && typeof prod.supplierCost === 'number' && prod.supplierCost > 0
            ? bdtToPaisa(prod.supplierCost)
            : null;
        return {
          productId: item.productId,
          quantity: Math.max(1, Math.round(item.quantity || 1)),
          sellingUnitPricePaisa: bdtToPaisa(Math.max(0, item.unitPrice || 0)),
          supplierUnitCostPaisa: unitCost,
        };
      });
      const preview = buildOrderFinancialSnapshot({
        orderId: order.id,
        orderNumber: order.orderNumber,
        items,
        discountPaisa: bdtToPaisa(Math.max(0, order.discountAmount || 0)),
        couponCode: order.couponCode,
        customerDeliveryChargePaisa: bdtToPaisa(Math.max(0, order.deliveryCharge || 0)),
        deliveryCostPaisa:
          typeof order.actualDeliveryCost === 'number' && order.actualDeliveryCost >= 0
            ? bdtToPaisa(order.actualDeliveryCost)
            : null,
        orderStatus: toCanonicalOrderStatus(order.status),
        paymentCollected: order.status === 'Delivered' || order.paymentStatus === 'paid',
        nowIso: order.createdAt,
      });
      return { order, snapshot: preview, isPersisted: false };
    });
  }, [orders, products, snapshotsByOrderId]);

  const snapshots = useMemo(() => resolvedRows.map((r) => r.snapshot), [resolvedRows]);

  const dateFilter = useMemo(() => {
    if (range === 'all') return undefined;
    const days = range === '7d' ? 7 : 30;
    return {
      fromIso: new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString(),
    };
  }, [range]);

  const summary = useMemo(
    () => calculateProfitLossSummary(snapshots, dateFilter),
    [snapshots, dateFilter]
  );

  const ordersNeedingCost = useMemo(
    () =>
      resolvedRows.filter(
        (r) =>
          !r.isPersisted ||
          r.snapshot.hasMissingCost ||
          r.snapshot.items.some((i) => i.supplierUnitCostPaisa === null)
      ),
    [resolvedRows]
  );

  const visibleCostRows = showAllOrdersCostList ? resolvedRows : ordersNeedingCost;

  const openEditor = (order: Order, snapshot: OrderFinancialSnapshot) => {
    const initial: Record<string, string> = {};
    for (const item of order.items) {
      const snapItem = snapshot.items.find((s) => s.productId === item.productId);
      initial[item.productId] =
        snapItem && snapItem.supplierUnitCostPaisa !== null
          ? String(Math.round(paisaToBdt(snapItem.supplierUnitCostPaisa)))
          : '';
    }
    setDraftItemCosts(initial);
    setDraftDeliveryCost(
      snapshot.deliveryCostPaisa !== null
        ? String(Math.round(paisaToBdt(snapshot.deliveryCostPaisa)))
        : ''
    );
    setEditingOrderId(order.id);
  };

  const handleSave = async (order: Order) => {
    if (!onSaveOrderCosts) return;
    setSavingOrderId(order.id);
    try {
      const parsedItems: Record<string, number | null> = {};
      for (const item of order.items) {
        const raw = (draftItemCosts[item.productId] || '').trim();
        if (!raw) {
          parsedItems[item.productId] = null;
        } else {
          const n = Number(raw);
          parsedItems[item.productId] = Number.isFinite(n) && n > 0 ? Math.round(n) : null;
        }
      }
      const delRaw = draftDeliveryCost.trim();
      const delNum = delRaw ? Number(delRaw) : NaN;
      const parsedDelivery =
        delRaw && Number.isFinite(delNum) && delNum >= 0 ? Math.round(delNum) : null;
      await onSaveOrderCosts(order, parsedItems, parsedDelivery);
      setEditingOrderId(null);
    } finally {
      setSavingOrderId(null);
    }
  };

  return (
    <div className="bg-white rounded-2xl border border-[#E2E8F0] p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-display text-base font-bold text-[#0F172A] flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-[#0F766E]" />
            <span>
              {lang === 'bn'
                ? 'লাভ-ক্ষতি সারাংশ (স্ন্যাপশট ভিত্তিক)'
                : 'Profit & Loss Snapshot Summary'}
            </span>
          </h3>
          <p className="text-xs text-[#64748B] mt-0.5">
            {lang === 'bn'
              ? 'সংরক্ষিত /orderFinancialSnapshots রেকর্ড থেকে লাভ হিসাব হয়; স্বয়ংক্রিয়ভাবে পুরনো খরচ বদলায় না।'
              : 'Reads saved /orderFinancialSnapshots records so confirmed order costs are never overwritten automatically.'}
          </p>
        </div>
        <select
          value={range}
          onChange={(e) => setRange(e.target.value as 'all' | '7d' | '30d')}
          className="h-8 px-3 rounded-lg border border-[#CBD5E1] text-xs bg-white font-semibold"
        >
          <option value="all">{lang === 'bn' ? 'সব সময়' : 'All Time'}</option>
          <option value="30d">{lang === 'bn' ? 'গত ৩০ দিন' : 'Last 30 Days'}</option>
          <option value="7d">{lang === 'bn' ? 'গত ৭ দিন' : 'Last 7 Days'}</option>
        </select>
      </div>

      {snapshotsRulesPending && (
        <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
          <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
          <p>
            {lang === 'bn'
              ? 'আপডেট করা firestore.rules প্রকাশিত না হওয়া পর্যন্ত /orderFinancialSnapshots স্থায়ীভাবে পড়া বা সংরক্ষণ করা যাবে না।'
              : 'Order cost snapshots cannot be saved or read until you publish the updated firestore.rules.'}
          </p>
        </div>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3">
          <p className="text-[11px] font-semibold text-[#64748B]">
            {lang === 'bn' ? 'প্রকৃত লাভ (সংগৃহীত)' : 'Realized Profit (Collected)'}
          </p>
          <p className="text-lg font-extrabold text-[#0F766E] tabular-nums mt-0.5">
            {formatPaisaAsBDT(summary.realizedProfitPaisa)}
          </p>
          <p className="text-[10px] text-[#64748B]">
            {lang === 'bn'
              ? `${summary.deliveredCollectedOrders}টি সংগৃহীত অর্ডার`
              : `${summary.deliveredCollectedOrders} collected order(s)`}
          </p>
        </div>
        <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3">
          <p className="text-[11px] font-semibold text-[#64748B]">
            {lang === 'bn' ? 'সম্ভাব্য লাভ (বকেয়া)' : 'Pending Profit (Estimate)'}
          </p>
          <p className="text-lg font-extrabold text-[#1D4ED8] tabular-nums mt-0.5">
            {formatPaisaAsBDT(summary.pendingProfitPaisa)}
          </p>
          <p className="text-[10px] text-[#64748B]">
            {lang === 'bn'
              ? `${summary.pendingOrders}টি অ-ডেলিভারড/বকেয়া COD`
              : `${summary.pendingOrders} undelivered/unpaid COD`}
          </p>
        </div>
        <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3">
          <p className="text-[11px] font-semibold text-[#64748B]">
            {lang === 'bn' ? 'সংগৃহীত বিক্রয়' : 'Realized Revenue'}
          </p>
          <p className="text-lg font-extrabold text-[#0F172A] tabular-nums mt-0.5">
            {formatPaisaAsBDT(summary.realizedRevenuePaisa)}
          </p>
          <p className="text-[10px] text-[#64748B]">
            {lang === 'bn'
              ? `নিট মোট: ${formatPaisaAsBDT(summary.netRevenuePaisa)}`
              : `Net total: ${formatPaisaAsBDT(summary.netRevenuePaisa)}`}
          </p>
        </div>
        <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3">
          <p className="text-[11px] font-semibold text-[#64748B]">
            {lang === 'bn' ? 'বাতিল / রিটার্ন ক্ষতি' : 'Cancel / Return Loss'}
          </p>
          <p className="text-lg font-extrabold text-[#DC2626] tabular-nums mt-0.5">
            {formatPaisaAsBDT(summary.cancelledOrderLossPaisa + summary.returnLossPaisa)}
          </p>
          <p className="text-[10px] text-[#64748B]">
            {lang === 'bn'
              ? `${summary.cancelledOrders}টি বাতিল · ${summary.returnedOrders}টি রিটার্ন`
              : `${summary.cancelledOrders} cancelled · ${summary.returnedOrders} returned`}
          </p>
        </div>
      </div>

      <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-[11px] text-[#475569]">
        {lang === 'bn' ? (
          <>
            <strong>সূত্র:</strong> নিট লাভ = পণ্য লাভ (বিক্রয় − ডিসকাউন্ট − সাপ্লায়ার খরচ) + ডেলিভারি মার্জিন − রিটার্ন/বাতিল ক্ষতি। কুরিয়ারের প্রকৃত খরচ ম্যানুয়ালি না দেওয়া পর্যন্ত অ-সংরক্ষিত থাকে।
          </>
        ) : (
          <>
            <strong>Formula:</strong> Net Profit = Product Gross Profit (selling − discount − supplier cost)
            + Delivery Margin (customer delivery fee − actual courier cost) − Return/Loss adjustments.
            Saved snapshot costs are never overwritten automatically.
          </>
        )}
      </div>

      {summary.missingCostOrders > 0 && (
        <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
          <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
          <p>
            {lang === 'bn' ? (
              <>
                <strong>{summary.missingCostOrders}টি অর্ডারে</strong> সাপ্লায়ার খরচ (supplierCost) অনুপস্থিত। ভুল লাভ দেখানোর বদলে এগুলো ফ্ল্যাগ করে রাখা হয়েছে — নিচ থেকে ম্যানুয়ালি এন্ট্রি করুন।
              </>
            ) : (
              <>
                <strong>{summary.missingCostOrders} order(s)</strong> have missing private supplier costs.
                They are flagged honestly — enter them manually below.
              </>
            )}
          </p>
        </div>
      )}

      {orders.length > 0 && onSaveOrderCosts && (
        <div className="border-t border-[#E2E8F0] pt-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="text-xs font-bold text-[#0F172A]">
                {lang === 'bn'
                  ? `অর্ডারের সাপ্লায়ার খরচ (প্রাইভেট) — ${ordersNeedingCost.length}টি বাকি`
                  : `Order Supplier Cost Snapshots (Private) — ${ordersNeedingCost.length} unsaved or missing`}
              </h4>
              <p className="text-[11px] text-[#64748B]">
                {lang === 'bn'
                  ? 'আগের অর্ডারগুলোর অনুপস্থিত খরচ এখান থেকে ম্যানুয়ালি সংরক্ষণ করুন।'
                  : 'Manually enter or update supplier costs for any order, including existing orders without snapshots.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowAllOrdersCostList((v) => !v)}
              className="text-[11px] font-semibold text-[#1D4ED8] hover:underline cursor-pointer"
            >
              {showAllOrdersCostList
                ? lang === 'bn'
                  ? 'শুধু বাকিগুলো দেখুন'
                  : 'Show missing/unsaved only'
                : lang === 'bn'
                ? `সব অর্ডার দেখুন (${orders.length})`
                : `Show all orders (${orders.length})`}
            </button>
          </div>

          {visibleCostRows.length === 0 ? (
            <p className="text-xs text-emerald-700 flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4" />
              {lang === 'bn'
                ? 'সব অর্ডারের সাপ্লায়ার খরচ স্ন্যাপশট সংরক্ষিত আছে।'
                : 'All orders have saved supplier cost snapshots.'}
            </p>
          ) : (
            <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
              {visibleCostRows.map(({ order, snapshot, isPersisted }) => {
                const isEditing = editingOrderId === order.id;
                return (
                  <div
                    key={order.id}
                    className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-[#0F172A]">{order.orderNumber}</span>
                        <span className="text-[#64748B]">{order.status}</span>
                        {isPersisted && !snapshot.hasMissingCost ? (
                          <span className="text-[10px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded">
                            {lang === 'bn' ? 'স্ন্যাপশট সংরক্ষিত' : 'Snapshot saved'}
                          </span>
                        ) : (
                          <span className="text-[10px] font-semibold text-amber-800 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded">
                            {!isPersisted
                              ? lang === 'bn'
                                ? 'স্ন্যাপশট নেই'
                                : 'No snapshot yet'
                              : lang === 'bn'
                              ? 'খরচ অনুপস্থিত'
                              : 'Missing cost'}
                          </span>
                        )}
                      </div>
                      {!isEditing && (
                        <button
                          type="button"
                          onClick={() => openEditor(order, snapshot)}
                          className="inline-flex items-center gap-1 h-7 px-2.5 rounded-md border border-[#CBD5E1] bg-white hover:bg-[#F1F5F9] text-[11px] font-semibold text-[#0F172A] cursor-pointer"
                        >
                          <Edit3 className="w-3 h-3" />
                          {lang === 'bn' ? 'খরচ লিখুন' : 'Enter Cost'}
                        </button>
                      )}
                    </div>

                    {isEditing && (
                      <div className="space-y-2 pt-2 border-t border-[#E2E8F0]">
                        {order.items.map((item) => (
                          <div
                            key={item.productId}
                            className="flex flex-wrap items-center justify-between gap-2"
                          >
                            <span className="text-[#334155] truncate max-w-xs">
                              {item.name} × {item.quantity}
                            </span>
                            <label className="inline-flex items-center gap-1.5 text-[11px] text-[#475569]">
                              <span>{lang === 'bn' ? 'ইউনিট খরচ (৳):' : 'Unit cost (৳):'}</span>
                              <input
                                type="number"
                                min={0}
                                step="1"
                                value={draftItemCosts[item.productId] ?? ''}
                                onChange={(e) =>
                                  setDraftItemCosts((prev) => ({
                                    ...prev,
                                    [item.productId]: e.target.value,
                                  }))
                                }
                                placeholder="BDT"
                                className="w-24 h-8 px-2 rounded-md border border-[#CBD5E1] bg-white text-xs tabular-nums"
                              />
                            </label>
                          </div>
                        ))}
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                          <label className="inline-flex items-center gap-1.5 text-[11px] text-[#475569]">
                            <span>
                              {lang === 'bn' ? 'প্রকৃত কুরিয়ার খরচ (৳, ঐচ্ছিক):' : 'Actual delivery cost (৳, optional):'}
                            </span>
                            <input
                              type="number"
                              min={0}
                              step="1"
                              value={draftDeliveryCost}
                              onChange={(e) => setDraftDeliveryCost(e.target.value)}
                              placeholder="BDT"
                              className="w-24 h-8 px-2 rounded-md border border-[#CBD5E1] bg-white text-xs tabular-nums"
                            />
                          </label>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setEditingOrderId(null)}
                              className="h-8 px-3 rounded-md border border-[#CBD5E1] bg-white text-[11px] font-semibold text-[#475569] cursor-pointer"
                            >
                              {lang === 'bn' ? 'বাতিল' : 'Cancel'}
                            </button>
                            <button
                              type="button"
                              disabled={savingOrderId === order.id}
                              onClick={() => void handleSave(order)}
                              className="inline-flex items-center gap-1 h-8 px-3 rounded-md bg-[#0F766E] hover:bg-[#0D625C] text-white text-[11px] font-semibold disabled:opacity-60 cursor-pointer"
                            >
                              {savingOrderId === order.id ? (
                                <Loader2 className="w-3 h-3 animate-spin" />
                              ) : (
                                <Save className="w-3 h-3" />
                              )}
                              {lang === 'bn' ? 'স্ন্যাপশট সংরক্ষণ' : 'Save Snapshot'}
                            </button>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
