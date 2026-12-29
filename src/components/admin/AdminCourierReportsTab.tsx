import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  Download,
  FileText,
  Loader2,
  RefreshCw,
  Send,
  Truck,
} from 'lucide-react';
import { jsPDF } from 'jspdf';
import { auth } from '../../firebase';
import { escapeCsvCell } from '../../utils/validation';
import { formatBDT } from '../../utils/commerce';
import { toCanonicalOrderStatus } from '../../utils/orderLifecycle';
import type { CourierProvider, Order } from '../../types/commerce';

interface AdminCourierReportsTabProps {
  orders: Order[];
  lang: 'en' | 'bn';
  showToast: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

interface IntegrationState {
  configured: boolean;
  missingEnvVars: string[];
  label?: string;
}

export const AdminCourierReportsTab: React.FC<AdminCourierReportsTabProps> = ({
  orders,
  lang,
  showToast,
}) => {
  const isBn = lang === 'bn';
  const [courierStatuses, setCourierStatuses] = useState<Record<string, IntegrationState>>({});
  const [notifyStatuses, setNotifyStatuses] = useState<Record<string, IntegrationState>>({});
  const [loadingStatus, setLoadingStatus] = useState(false);

  const [selectedOrderId, setSelectedOrderId] = useState('');
  const [selectedCourier, setSelectedCourier] = useState<CourierProvider>('steadfast');
  const [bookingBusy, setBookingBusy] = useState(false);
  const [testBusy, setTestBusy] = useState<string | null>(null);

  const getToken = async () => (await auth.currentUser?.getIdToken()) || '';

  const loadStatuses = useCallback(async () => {
    setLoadingStatus(true);
    try {
      const token = await getToken();
      const headers = token ? { Authorization: `Bearer ${token}` } : {};
      const [cRes, nRes] = await Promise.all([
        fetch('/api/admin/courier?action=status', { headers }),
        fetch('/api/admin/notify?action=status', { headers }),
      ]);
      if (cRes.ok) {
        const d = await cRes.json();
        setCourierStatuses(d.couriers || {});
      }
      if (nRes.ok) {
        const d = await nRes.json();
        setNotifyStatuses(d.channels || {});
      }
    } catch {
      // ignore network error in preview
    } finally {
      setLoadingStatus(false);
    }
  }, []);

  useEffect(() => {
    void loadStatuses();
  }, [loadStatuses]);

  // Orders missing actual courier delivery cost (reconciliation queue)
  const missingCourierCostOrders = useMemo(() => {
    return orders.filter((o) => {
      const st = toCanonicalOrderStatus(o.status);
      return (st === 'shipped' || st === 'delivered') && !(Number(o.actualDeliveryCost) > 0);
    });
  }, [orders]);

  // Return-rate analysis per product from real orders
  const returnRateRows = useMemo(() => {
    const map = new Map<string, { name: string; total: number; returned: number }>();
    for (const o of orders) {
      const st = toCanonicalOrderStatus(o.status);
      const isBad = st === 'returned' || st === 'cancelled';
      for (const it of o.items) {
        const cur = map.get(it.productId) || { name: it.name, total: 0, returned: 0 };
        cur.total += it.quantity;
        if (isBad) cur.returned += it.quantity;
        map.set(it.productId, cur);
      }
    }
    return Array.from(map.values())
      .filter((r) => r.total > 0)
      .map((r) => ({ ...r, rate: Math.round((r.returned / r.total) * 100) }))
      .sort((a, b) => b.rate - a.rate || b.returned - a.returned)
      .slice(0, 12);
  }, [orders]);

  const reportSummary = useMemo(() => {
    let grossRevenue = 0;
    let deliveredCount = 0;
    let cancelledOrReturned = 0;
    let actualCourierTotal = 0;
    for (const o of orders) {
      const st = toCanonicalOrderStatus(o.status);
      if (st === 'cancelled' || st === 'returned') {
        cancelledOrReturned += 1;
      } else {
        grossRevenue += Number(o.verifiedTotal ?? o.total) || 0;
      }
      if (st === 'delivered') deliveredCount += 1;
      actualCourierTotal += Number(o.actualDeliveryCost || 0);
    }
    return { grossRevenue, deliveredCount, cancelledOrReturned, actualCourierTotal };
  }, [orders]);

  const handleBookParcel = async () => {
    const ord = orders.find((o) => o.id === selectedOrderId);
    if (!ord) {
      showToast(isBn ? 'একটি অর্ডার নির্বাচন করুন।' : 'Select an order first.', 'error');
      return;
    }
    setBookingBusy(true);
    try {
      const token = await getToken();
      const res = await fetch('/api/admin/courier?action=create-parcel', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          provider: selectedCourier,
          orderNumber: ord.orderNumber,
          recipientName: ord.customerName,
          recipientPhone: ord.mobile,
          recipientAddress: `${ord.address.fullAddress}, ${ord.address.upazila}, ${ord.address.district}`,
          codAmount: Math.round(Number(ord.verifiedTotal ?? ord.total) || 0),
          note: ord.address.instructions || '',
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data?.error?.message || 'Courier booking failed.', 'error');
        return;
      }
      showToast(
        isBn
          ? `পার্সেল বুক হয়েছে! Tracking: ${data.trackingCode || data.consignmentId}`
          : `Parcel booked! Tracking: ${data.trackingCode || data.consignmentId}`,
        'success'
      );
    } catch {
      showToast(isBn ? 'কুরিয়ার সার্ভারে সংযোগ করা যায়নি।' : 'Could not reach courier endpoint.', 'error');
    } finally {
      setBookingBusy(false);
    }
  };

  const handleTestChannel = async (channel: 'telegram' | 'email' | 'sms') => {
    setTestBusy(channel);
    try {
      const token = await getToken();
      const res = await fetch('/api/admin/notify?action=send', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          channel,
          subject: 'BazarMart BD Alert Test',
          message: 'Test alert from BazarMart BD Admin Dashboard.',
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data?.error?.message || `${channel} not configured.`, 'info');
      } else {
        showToast(isBn ? `${channel} টেস্ট সফল হয়েছে!` : `${channel} test sent!`, 'success');
      }
    } catch {
      showToast(isBn ? 'নেটওয়ার্ক ত্রুটি।' : 'Network error.', 'error');
    } finally {
      setTestBusy(null);
    }
  };

  const exportFinancialCsv = () => {
    const header = ['Order #', 'Date', 'Customer', 'Status', 'Total BDT', 'Actual Courier Cost', 'Zone'];
    const rows = orders.map((o) => [
      escapeCsvCell(o.orderNumber),
      escapeCsvCell(o.createdAt.slice(0, 10)),
      escapeCsvCell(o.customerName),
      escapeCsvCell(o.status),
      escapeCsvCell(o.verifiedTotal ?? o.total),
      escapeCsvCell(o.actualDeliveryCost ?? ''),
      escapeCsvCell(o.deliveryZone),
    ]);
    const csv = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bazarmart-pnl-report-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportFinancialPdf = () => {
    const doc = new jsPDF();
    doc.setFontSize(16);
    doc.text('BazarMart BD - Financial & Courier Summary', 14, 18);
    doc.setFontSize(10);
    doc.text(`Generated: ${new Date().toISOString().slice(0, 16).replace('T', ' ')}`, 14, 26);
    doc.text(`Total Orders: ${orders.length}`, 14, 38);
    doc.text(`Delivered Orders: ${reportSummary.deliveredCount}`, 14, 46);
    doc.text(`Cancelled / Returned: ${reportSummary.cancelledOrReturned}`, 14, 54);
    doc.text(`Active Gross Revenue: BDT ${Math.round(reportSummary.grossRevenue)}`, 14, 62);
    doc.text(`Recorded Courier Expense: BDT ${Math.round(reportSummary.actualCourierTotal)}`, 14, 70);
    doc.text(`Orders Missing Courier Cost: ${missingCourierCostOrders.length}`, 14, 78);
    doc.save(`bazarmart-pnl-summary-${new Date().toISOString().slice(0, 10)}.pdf`);
    showToast(isBn ? 'PDF রিপোর্ট ডাউনলোড হয়েছে!' : 'PDF report downloaded!', 'success');
  };

  const bookableOrders = orders.filter((o) => {
    const st = toCanonicalOrderStatus(o.status);
    return st === 'confirmed' || st === 'processing' || st === 'shipped';
  });

  return (
    <div className="space-y-5">
      {/* Reports Export Card */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-extrabold text-[#0F172A]">
              {isBn ? 'লাভ-ক্ষতি ও কুরিয়ার রিপোর্ট' : 'Profit, Loss & Courier Reports'}
            </h2>
            <p className="text-xs text-[#64748B]">
              {isBn
                ? 'প্রকৃত অর্ডার ডেটা থেকে তাৎক্ষণিক Excel/CSV ও PDF রিপোর্ট ডাউনলোড করুন।'
                : 'Export real-time CSV and PDF summaries directly from live orders.'}
            </p>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={exportFinancialCsv}
              className="h-9 px-3.5 rounded-lg border border-[#CBD5E1] text-xs font-bold inline-flex items-center gap-1.5 hover:bg-slate-50 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              CSV / Excel
            </button>
            <button
              type="button"
              onClick={exportFinancialPdf}
              className="h-9 px-3.5 rounded-lg bg-[#131921] text-white text-xs font-bold inline-flex items-center gap-1.5 hover:bg-[#232F3E] cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" />
              PDF
            </button>
          </div>
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div className="p-3 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
            <p className="text-[#64748B]">{isBn ? 'সক্রিয় বিক্রয়' : 'Active Revenue'}</p>
            <p className="font-display font-extrabold text-base text-[#0F172A] mt-0.5">
              {formatBDT(reportSummary.grossRevenue)}
            </p>
          </div>
          <div className="p-3 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
            <p className="text-[#64748B]">{isBn ? 'ডেলিভার্ড' : 'Delivered'}</p>
            <p className="font-display font-extrabold text-base text-emerald-700 mt-0.5">
              {reportSummary.deliveredCount}
            </p>
          </div>
          <div className="p-3 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
            <p className="text-[#64748B]">{isBn ? 'কুরিয়ার খরচ (নথিভুক্ত)' : 'Courier Cost Logged'}</p>
            <p className="font-display font-extrabold text-base text-[#0F172A] mt-0.5">
              {formatBDT(reportSummary.actualCourierTotal)}
            </p>
          </div>
          <div className="p-3 rounded-xl bg-amber-50 border border-amber-200">
            <p className="text-amber-800">{isBn ? 'কুরিয়ার খরচ বাকি' : 'Missing Courier Cost'}</p>
            <p className="font-display font-extrabold text-base text-amber-900 mt-0.5">
              {missingCourierCostOrders.length}
            </p>
          </div>
        </div>
      </div>

      {/* Courier API Hub */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Truck className="w-5 h-5 text-[#0B5FD7]" />
            <h3 className="font-display text-sm font-extrabold text-[#0F172A]">
              {isBn ? 'কুরিয়ার API হাব (Steadfast / Pathao / RedX)' : 'Courier API Hub (Steadfast / Pathao / RedX)'}
            </h3>
          </div>
          <button
            type="button"
            onClick={() => void loadStatuses()}
            className="h-8 px-2.5 rounded-lg border border-[#CBD5E1] text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingStatus ? 'animate-spin' : ''}`} />
            {isBn ? 'স্ট্যাটাস' : 'Check'}
          </button>
        </div>

        <div className="grid sm:grid-cols-3 gap-3 text-xs">
          {(['steadfast', 'pathao', 'redx'] as const).map((key) => {
            const st = courierStatuses[key];
            return (
              <div key={key} className="p-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] space-y-1">
                <p className="font-extrabold capitalize text-[#0F172A]">{key}</p>
                {st?.configured ? (
                  <p className="text-emerald-700 font-bold">{isBn ? 'সংযুক্ত (API প্রস্তুত)' : 'Connected (API Ready)'}</p>
                ) : (
                  <>
                    <p className="text-amber-700 font-bold">
                      {isBn ? 'Vercel Secret সেট করা হয়নি' : 'Setup Required on Server'}
                    </p>
                    <p className="text-[11px] font-mono text-[#64748B] break-words">
                      {(st?.missingEnvVars || []).join(', ') || 'Check env vars'}
                    </p>
                  </>
                )}
              </div>
            );
          })}
        </div>

        <div className="flex flex-wrap gap-2 items-center pt-1">
          <select
            value={selectedCourier}
            onChange={(e) => setSelectedCourier(e.target.value as CourierProvider)}
            className="h-9 px-3 rounded-lg border border-[#CBD5E1] text-xs bg-white font-bold"
          >
            <option value="steadfast">Steadfast</option>
            <option value="pathao">Pathao</option>
            <option value="redx">RedX</option>
          </select>
          <select
            value={selectedOrderId}
            onChange={(e) => setSelectedOrderId(e.target.value)}
            className="flex-1 min-w-[200px] h-9 px-3 rounded-lg border border-[#CBD5E1] text-xs bg-white"
          >
            <option value="">
              {isBn ? 'বুকিংয়ের জন্য অর্ডার নির্বাচন করুন...' : 'Select confirmed/processing order...'}
            </option>
            {bookableOrders.map((o) => (
              <option key={o.id} value={o.id}>
                {o.orderNumber} — {o.customerName} ({formatBDT(o.verifiedTotal ?? o.total)})
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={bookingBusy}
            onClick={() => void handleBookParcel()}
            className="h-9 px-4 rounded-lg bg-[#0B5FD7] hover:bg-[#094BB0] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            {bookingBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
            {isBn ? '১-ক্লিকে বুক করুন' : 'Book Parcel'}
          </button>
        </div>
      </div>

      {/* SMS / Email / Telegram Alerts */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] p-5 space-y-3">
        <div className="flex items-center gap-2">
          <Bell className="w-5 h-5 text-[#FA8900]" />
          <h3 className="font-display text-sm font-extrabold text-[#0F172A]">
            {isBn ? 'SMS / Email / Telegram অ্যালার্ট স্ট্যাটাস' : 'SMS / Email / Telegram Alert Status'}
          </h3>
        </div>
        <div className="grid sm:grid-cols-3 gap-3 text-xs">
          {(['telegram', 'email', 'sms'] as const).map((ch) => {
            const st = notifyStatuses[ch];
            return (
              <div key={ch} className="p-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-extrabold uppercase text-[#0F172A]">{ch}</span>
                  <span className={`font-bold ${st?.configured ? 'text-emerald-700' : 'text-amber-700'}`}>
                    {st?.configured ? (isBn ? 'সক্রিয়' : 'Ready') : isBn ? 'কনফিগার বাকি' : 'Unset'}
                  </span>
                </div>
                {!st?.configured && (
                  <p className="text-[11px] font-mono text-[#64748B] break-words">
                    {(st?.missingEnvVars || []).join(', ')}
                  </p>
                )}
                <button
                  type="button"
                  disabled={testBusy === ch}
                  onClick={() => void handleTestChannel(ch)}
                  className="h-7 px-2.5 rounded-md border border-[#CBD5E1] bg-white text-[11px] font-bold hover:bg-slate-50 cursor-pointer"
                >
                  {testBusy === ch ? '...' : isBn ? 'টেস্ট পাঠান' : 'Send Test'}
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Missing Courier Cost + Return Rate Analysis */}
      <div className="grid lg:grid-cols-2 gap-4">
        <div className="bg-white rounded-2xl border border-[#E2E8F0] p-5 space-y-3">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-600" />
            <h3 className="font-display text-sm font-extrabold text-[#0F172A]">
              {isBn ? 'কুরিয়ার খরচ বাকি থাকা অর্ডার' : 'Courier Cost Reconciliation Queue'}
            </h3>
          </div>
          {missingCourierCostOrders.length === 0 ? (
            <p className="text-xs text-emerald-700 font-semibold">
              {isBn ? 'সব শিপড/ডেলিভার্ড অর্ডারের কুরিয়ার খরচ বসানো আছে!' : 'All shipped/delivered orders have logged courier costs!'}
            </p>
          ) : (
            <div className="divide-y divide-[#E2E8F0] text-xs max-h-60 overflow-y-auto">
              {missingCourierCostOrders.map((o) => (
                <div key={o.id} className="py-2 flex items-center justify-between gap-2">
                  <div>
                    <p className="font-mono font-bold text-[#0F172A]">{o.orderNumber}</p>
                    <p className="text-[#64748B]">{o.customerName} · {o.status}</p>
                  </div>
                  <span className="font-bold text-amber-700">{formatBDT(o.verifiedTotal ?? o.total)}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white rounded-2xl border border-[#E2E8F0] p-5 space-y-3">
          <h3 className="font-display text-sm font-extrabold text-[#0F172A]">
            {isBn ? 'রিটার্ন / বাতিল হার বিশ্লেষণ' : 'Product Return / Cancel Rate'}
          </h3>
          {returnRateRows.length === 0 ? (
            <p className="text-xs text-[#64748B]">
              {isBn ? 'এখনো কোনো অর্ডার ডেটা নেই।' : 'No order data available yet.'}
            </p>
          ) : (
            <div className="divide-y divide-[#E2E8F0] text-xs max-h-60 overflow-y-auto">
              {returnRateRows.map((row) => (
                <div key={row.name} className="py-2 flex items-center justify-between gap-2">
                  <span className="truncate font-semibold text-[#0F172A]">{row.name}</span>
                  <span className={`font-bold shrink-0 ${row.rate >= 25 ? 'text-rose-600' : 'text-[#475569]'}`}>
                    {row.returned}/{row.total} ({row.rate}%)
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
