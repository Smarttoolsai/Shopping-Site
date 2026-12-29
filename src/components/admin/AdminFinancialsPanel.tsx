import React, { useMemo, useState } from 'react';
import { AlertTriangle, TrendingUp } from 'lucide-react';
import type { AdminProduct, Order, OrderFinancialSnapshot } from '../../types/commerce';
import {
  buildOrderFinancialSnapshot,
  calculateProfitLossSummary,
} from '../../utils/financialSnapshots';
import { bdtToPaisa, formatPaisaAsBDT } from '../../utils/money';
import { toCanonicalOrderStatus } from '../../utils/orderLifecycle';

interface AdminFinancialsPanelProps {
  orders: Order[];
  products: AdminProduct[];
  lang: 'en' | 'bn';
}

/**
 * Module 13 & 14: Admin Profit & Loss Overview Panel.
 * Clearly distinguishes estimated pending COD orders from collected/realized revenue,
 * and flags missing supplier costs honestly instead of fabricating values.
 */
export const AdminFinancialsPanel: React.FC<AdminFinancialsPanelProps> = ({
  orders,
  products,
  lang,
}) => {
  const [range, setRange] = useState<'all' | '7d' | '30d'>('all');

  const snapshots = useMemo<OrderFinancialSnapshot[]>(() => {
    const productById = new Map(products.map((p) => [p.id, p]));
    return orders.map((order) => {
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
      return buildOrderFinancialSnapshot({
        orderId: order.id,
        orderNumber: order.orderNumber,
        items,
        discountPaisa: bdtToPaisa(Math.max(0, order.discountAmount || 0)),
        couponCode: order.couponCode,
        customerDeliveryChargePaisa: bdtToPaisa(Math.max(0, order.deliveryCharge || 0)),
        // Never invent courier/supplier delivery expense when absent.
        deliveryCostPaisa: null,
        orderStatus: toCanonicalOrderStatus(order.status),
        paymentCollected: order.paymentStatus === 'paid',
        nowIso: order.createdAt,
      });
    });
  }, [orders, products]);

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

  return (
    <div className="bg-white rounded-2xl border border-[#E2E8F0] p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-display text-base font-bold text-[#0F172A] flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-[#0F766E]" />
            <span>
              {lang === 'bn'
                ? 'লাভ-ক্ষতি সারাংশ (হিসাবের পূর্বরূপ)'
                : 'Profit & Loss Snapshot Summary'}
            </span>
          </h3>
          <p className="text-xs text-[#64748B] mt-0.5">
            {lang === 'bn'
              ? 'অপেক্ষমাণ COD অনুমান এবং ডেলিভারড ও সংগৃহীত আয়ের হিসাব আলাদাভাবে দেখায়।'
              : 'Separates pending COD estimates from delivered & collected revenue.'}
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
            Actual courier cost stays unrecorded until manually entered; orders with missing costs are flagged below.
          </>
        )}
      </div>

      {summary.missingCostOrders > 0 && (
        <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
          <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
          <p>
            {lang === 'bn' ? (
              <>
                <strong>{summary.missingCostOrders}টি অর্ডারে</strong> সাপ্লায়ার খরচ (supplierCost) অনুপস্থিত। ভুল লাভ দেখানোর বদলে এগুলো ফ্ল্যাগ করে রাখা হয়েছে।
              </>
            ) : (
              <>
                <strong>{summary.missingCostOrders} order(s)</strong> have missing private supplier costs.
                They are flagged instead of inventing zero-cost profit.
              </>
            )}
          </p>
        </div>
      )}
    </div>
  );
};
