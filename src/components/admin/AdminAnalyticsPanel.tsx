import React, { useMemo, useState } from 'react';
import { AlertTriangle, BarChart3, TrendingUp } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { formatBDT } from '../../utils/commerce';
import type { AdminProduct, Order, OrderFinancialSnapshot } from '../../types/commerce';
import { paisaToBdt } from '../../utils/money';

interface AdminAnalyticsPanelProps {
  orders: Order[];
  products: AdminProduct[];
  snapshotsByOrderId?: Map<string, OrderFinancialSnapshot>;
}

export const AdminAnalyticsPanel: React.FC<AdminAnalyticsPanelProps> = ({
  orders,
  products,
  snapshotsByOrderId,
}) => {
  const { lang } = useLanguage();
  const isBn = lang === 'bn';
  const [range, setRange] = useState<7 | 30>(7);

  const dailyBuckets = useMemo(() => {
    const now = new Date();
    now.setHours(23, 59, 59, 999);
    const buckets: Array<{
      key: string;
      label: string;
      revenue: number;
      orderCount: number;
    }> = [];
    for (let i = range - 1; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(now.getDate() - i);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
        d.getDate()
      ).padStart(2, '0')}`;
      const label =
        range === 7
          ? d.toLocaleDateString(isBn ? 'bn-BD' : 'en-BD', { weekday: 'short' })
          : String(d.getDate());
      buckets.push({ key, label, revenue: 0, orderCount: 0 });
    }
    const idxMap = new Map(buckets.map((b, i) => [b.key, i]));
    for (const o of orders) {
      if (o.status === 'Cancelled' || o.status === 'Returned') continue;
      const d = new Date(o.createdAt);
      if (Number.isNaN(d.getTime())) continue;
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
        d.getDate()
      ).padStart(2, '0')}`;
      const idx = idxMap.get(key);
      if (idx !== undefined) {
        buckets[idx].revenue += o.total || 0;
        buckets[idx].orderCount += 1;
      }
    }
    return buckets;
  }, [orders, range, isBn]);

  const maxRev = Math.max(1, ...dailyBuckets.map((b) => b.revenue));
  const totalRangeRev = dailyBuckets.reduce((s, b) => s + b.revenue, 0);
  const totalRangeOrders = dailyBuckets.reduce((s, b) => s + b.orderCount, 0);

  const statusBreakdown = useMemo(() => {
    const groups = [
      {
        label: isBn ? 'ম্যানুয়াল রিভিউ' : 'Pending Review',
        match: (s: Order['status']) => s === 'pending_manual_review' || s === 'Pending',
        bar: 'bg-amber-500',
      },
      {
        label: isBn ? 'কনফার্ম / প্রসেসিং' : 'Confirmed / Processing',
        match: (s: Order['status']) => s === 'Confirmed' || s === 'Processing',
        bar: 'bg-[#1D4ED8]',
      },
      {
        label: isBn ? 'শিপড' : 'Shipped',
        match: (s: Order['status']) => s === 'Shipped',
        bar: 'bg-[#007185]',
      },
      {
        label: isBn ? 'ডেলিভারড' : 'Delivered',
        match: (s: Order['status']) => s === 'Delivered',
        bar: 'bg-emerald-600',
      },
      {
        label: isBn ? 'বাতিল / রিটার্ন' : 'Cancelled / Returned',
        match: (s: Order['status']) => s === 'Cancelled' || s === 'Returned',
        bar: 'bg-rose-500',
      },
    ];
    const total = Math.max(1, orders.length);
    return groups.map((g) => {
      const count = orders.filter((o) => g.match(o.status)).length;
      return { ...g, count, pct: Math.round((count / total) * 100) };
    });
  }, [orders, isBn]);

  const topProducts = useMemo(() => {
    const agg = new Map<
      string,
      { name: string; qty: number; revenue: number; estProfit: number; missingCostQty: number }
    >();
    const costMap = new Map(
      products.map((p) => [
        p.id,
        typeof p.supplierCost === 'number' && p.supplierCost > 0
          ? p.supplierCost + (p.applicableExpenses || 0)
          : null,
      ])
    );
    for (const o of orders) {
      if (o.status === 'Cancelled' || o.status === 'Returned') continue;
      const snap = snapshotsByOrderId?.get(o.id);
      for (const it of o.items) {
        const cur = agg.get(it.productId) || {
          name: it.name,
          qty: 0,
          revenue: 0,
          estProfit: 0,
          missingCostQty: 0,
        };
        const snapItem = snap?.items.find((s) => s.productId === it.productId);
        const unitCost =
          snapItem && snapItem.supplierUnitCostPaisa !== null
            ? paisaToBdt(snapItem.supplierUnitCostPaisa)
            : costMap.get(it.productId) ?? null;
        const qty = it.quantity || 0;
        cur.qty += qty;
        cur.revenue += it.lineTotal || 0;
        if (unitCost === null) {
          cur.missingCostQty += qty;
        } else {
          cur.estProfit += (it.unitPrice - unitCost) * qty;
        }
        agg.set(it.productId, cur);
      }
    }
    return [...agg.values()].sort((a, b) => b.revenue - a.revenue).slice(0, 5);
  }, [orders, products, snapshotsByOrderId]);

  const profitSummary = useMemo(() => {
    const costMap = new Map(
      products.map((p) => [
        p.id,
        typeof p.supplierCost === 'number' && p.supplierCost > 0
          ? p.supplierCost + (p.applicableExpenses || 0)
          : null,
      ])
    );
    let profit = 0;
    let missingCostItems = 0;
    for (const o of orders) {
      if (o.status === 'Cancelled' || o.status === 'Returned') continue;
      const snap = snapshotsByOrderId?.get(o.id);
      for (const it of o.items) {
        const snapItem = snap?.items.find((s) => s.productId === it.productId);
        const unitCost =
          snapItem && snapItem.supplierUnitCostPaisa !== null
            ? paisaToBdt(snapItem.supplierUnitCostPaisa)
            : costMap.get(it.productId) ?? null;
        if (unitCost === null) {
          missingCostItems += 1;
          continue;
        }
        profit += (it.unitPrice - unitCost) * (it.quantity || 0);
      }
    }
    return { estTotalProfit: Math.round(profit), missingCostItems };
  }, [orders, products, snapshotsByOrderId]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      {/* Sales Revenue Bar Chart */}
      <div className="lg:col-span-8 bg-white rounded-2xl border border-[#E2E8F0] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-bold text-[#0F172A] flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-[#1D4ED8]" />
              <span>{isBn ? 'বিক্রয়ের চার্ট (সক্রিয় অর্ডার)' : 'Sales Chart (Active Orders)'}</span>
            </h2>
            <p className="text-xs text-[#64748B] mt-0.5 tabular-nums">
              {isBn
                ? `গত ${range} দিনে মোট ${totalRangeOrders}টি অর্ডার · ${formatBDT(totalRangeRev)}`
                : `${totalRangeOrders} orders · ${formatBDT(totalRangeRev)} in last ${range} days`}
            </p>
          </div>
          <div className="inline-flex rounded-lg bg-[#F1F5F9] p-1 text-xs font-bold">
            {([7, 30] as const).map((days) => (
              <button
                key={days}
                type="button"
                onClick={() => setRange(days)}
                className={`px-3 py-1 rounded-md transition-colors cursor-pointer ${
                  range === days
                    ? 'bg-white text-[#0F172A] shadow-sm'
                    : 'text-[#64748B] hover:text-[#0F172A]'
                }`}
              >
                {isBn ? `${days} দিন` : `${days}d`}
              </button>
            ))}
          </div>
        </div>

        <div className="h-44 flex items-end gap-1 sm:gap-2 pt-4 pb-1 px-1 border-b border-[#E2E8F0]">
          {dailyBuckets.map((b) => {
            const pct = b.revenue > 0 ? Math.max(8, Math.round((b.revenue / maxRev) * 100)) : 2;
            return (
              <div
                key={b.key}
                className="flex-1 h-full flex flex-col items-center justify-end group relative min-w-0"
              >
                <div className="opacity-0 group-hover:opacity-100 pointer-events-none absolute -top-9 left-1/2 -translate-x-1/2 bg-[#0F172A] text-white text-[10px] font-bold px-2 py-1 rounded shadow-md whitespace-nowrap z-10 tabular-nums transition-opacity">
                  {b.orderCount} · {formatBDT(b.revenue)}
                </div>
                <div
                  className={`w-full rounded-t-md transition-all duration-300 ${
                    b.revenue > 0
                      ? 'bg-gradient-to-t from-[#1D4ED8] to-[#3B82F6] group-hover:from-[#FA8900] group-hover:to-[#FFD814]'
                      : 'bg-[#E2E8F0]'
                  }`}
                  style={{ height: `${pct}%` }}
                />
              </div>
            );
          })}
        </div>
        <div className="flex items-center gap-1 sm:gap-2 px-1">
          {dailyBuckets.map((b, idx) => {
            const showLabel = range === 7 || idx % 5 === 0 || idx === dailyBuckets.length - 1;
            return (
              <span
                key={b.key}
                className="flex-1 text-center text-[10px] text-[#64748B] truncate tabular-nums"
              >
                {showLabel ? b.label : ''}
              </span>
            );
          })}
        </div>
      </div>

      {/* Status Breakdown + Estimated Profit */}
      <div className="lg:col-span-4 bg-white rounded-2xl border border-[#E2E8F0] p-5 space-y-4 flex flex-col justify-between">
        <div className="space-y-3">
          <h2 className="font-display text-base font-bold text-[#0F172A]">
            {isBn ? 'অর্ডার স্ট্যাটাস বিভাজন' : 'Order Status Breakdown'}
          </h2>
          <div className="space-y-2.5">
            {statusBreakdown.map((row) => (
              <div key={row.label} className="space-y-1">
                <div className="flex justify-between text-xs font-medium text-[#334155]">
                  <span>{row.label}</span>
                  <span className="tabular-nums font-bold">
                    {row.count} ({row.pct}%)
                  </span>
                </div>
                <div className="h-2 rounded-full bg-[#F1F5F9] overflow-hidden">
                  <div
                    className={`h-full rounded-full ${row.bar} transition-all duration-500`}
                    style={{ width: `${row.pct}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="pt-3 border-t border-[#F1F5F9] space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#334155]">
              <TrendingUp
                className={`w-4 h-4 shrink-0 ${
                  profitSummary.estTotalProfit < 0 ? 'text-rose-600' : 'text-emerald-600'
                }`}
              />
              <span>
                {isBn ? 'আনুমানিক মোট লাভ (কস্টসহ)' : 'Est. Gross Profit (Costed)'}
              </span>
            </div>
            <span
              className={`text-base font-extrabold tabular-nums ${
                profitSummary.estTotalProfit < 0 ? 'text-rose-700' : 'text-emerald-700'
              }`}
            >
              {formatBDT(profitSummary.estTotalProfit)}
            </span>
          </div>
          {profitSummary.missingCostItems > 0 && (
            <div className="flex items-start gap-1.5 text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-700" />
              <span>
                {isBn
                  ? `${profitSummary.missingCostItems}টি অর্ডার আইটেমের সাপ্লায়ার কস্ট নেই — ভুল ১০০% লাভ না দেখিয়ে বাদ রাখা হয়েছে।`
                  : `${profitSummary.missingCostItems} order item(s) lack supplier cost and are excluded to avoid inflated profit.`}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Top Selling Products */}
      {topProducts.length > 0 && (
        <div className="lg:col-span-12 bg-white rounded-2xl border border-[#E2E8F0] p-5 space-y-3">
          <h2 className="font-display text-base font-bold text-[#0F172A]">
            {isBn ? 'সর্বোচ্চ বিক্রিত পণ্য' : 'Top Selling Products'}
          </h2>
          <div className="divide-y divide-[#F1F5F9]">
            {topProducts.map((p, idx) => (
              <div
                key={`${p.name}-${idx}`}
                className="py-2.5 flex flex-wrap items-center justify-between gap-3 text-sm"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="w-6 h-6 rounded-md bg-[#EFF6FF] text-[#1D4ED8] text-xs font-extrabold flex items-center justify-center shrink-0 tabular-nums">
                    {idx + 1}
                  </span>
                  <span className="font-semibold text-[#0F172A] truncate">{p.name}</span>
                </div>
                <div className="flex items-center gap-4 text-xs tabular-nums shrink-0">
                  <span className="text-[#64748B]">
                    {p.qty} {isBn ? 'টি বিক্রি' : 'sold'}
                  </span>
                  <span className="font-extrabold text-[#B12704]">{formatBDT(p.revenue)}</span>
                  <span
                    className={`hidden sm:inline font-semibold ${
                      p.missingCostQty >= p.qty
                        ? 'text-amber-700'
                        : p.estProfit < 0
                          ? 'text-rose-700'
                          : 'text-emerald-700'
                    }`}
                  >
                    {p.missingCostQty >= p.qty
                      ? isBn
                        ? 'কস্ট নেই'
                        : 'No cost'
                      : `${p.estProfit >= 0 ? '+' : ''}${formatBDT(p.estProfit)}`}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
