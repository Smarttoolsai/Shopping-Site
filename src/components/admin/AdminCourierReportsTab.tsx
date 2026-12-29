import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  Check,
  Download,
  FileText,
  Loader2,
  RefreshCw,
  Search,
  Send,
  Truck,
} from 'lucide-react';
import { jsPDF } from 'jspdf';
import { auth } from '../../firebase';
import { escapeCsvCell } from '../../utils/validation';
import { formatBDT } from '../../utils/commerce';
import { toCanonicalOrderStatus } from '../../utils/orderLifecycle';
import { adminUpdateOrderCourierInfo } from '../../utils/firestoreDb';
import type { CourierProvider, Order } from '../../types/commerce';

interface AdminCourierReportsTabProps {
  orders: Order[];
  lang: 'en' | 'bn';
  showToast: (message: string, tone?: 'success' | 'error' | 'info') => void;
  onOrdersUpdated?: () => Promise<void> | void;
}

interface IntegrationState {
  configured: boolean;
  missingEnvVars: string[];
  label?: string;
}

type ReportPeriod = 'all' | '7d' | '30d' | 'month';

function matchesPeriod(isoDate: string, period: ReportPeriod): boolean {
  if (period === 'all') return true;
  const ts = new Date(isoDate).getTime();
  if (!Number.isFinite(ts)) return false;
  const now = new Date();
  if (period === '7d') return ts >= now.getTime() - 7 * 86_400_000;
  if (period === '30d') return ts >= now.getTime() - 30 * 86_400_000;
  // Current calendar month
  const d = new Date(ts);
  return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
}

export const AdminCourierReportsTab: React.FC<AdminCourierReportsTabProps> = ({
  orders,
  lang,
  showToast,
  onOrdersUpdated,
}) => {
  const isBn = lang === 'bn';
  const [courierStatuses, setCourierStatuses] = useState<Record<string, IntegrationState>>({});
  const [notifyStatuses, setNotifyStatuses] = useState<Record<string, IntegrationState>>({});
  const [loadingStatus, setLoadingStatus] = useState(false);

  const [period, setPeriod] = useState<ReportPeriod>('all');
  const [selectedOrderId, setSelectedOrderId] = useState('');
  const [selectedCourier, setSelectedCourier] = useState<CourierProvider>('steadfast');
  const [bookingBusy, setBookingBusy] = useState(false);
  const [testBusy, setTestBusy] = useState<string | null>(null);

  const [trackProvider, setTrackProvider] = useState<CourierProvider>('steadfast');
  const [trackCode, setTrackCode] = useState('');
  const [trackBusy, setTrackBusy] = useState(false);
  const [trackResult, setTrackResult] = useState<{
    provider: string;
    trackingCode: string;
    status: string;
    deliveryCharge?: number;
  } | null>(null);

  const [costDrafts, setCostDrafts] = useState<Record<string, string>>({});
  const [savingCostId, setSavingCostId] = useState<string | null>(null);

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

  const filteredOrders = useMemo(
    () => orders.filter((o) => matchesPeriod(o.createdAt, period)),
    [orders, period]
  );

  // Orders missing actual courier delivery cost (reconciliation queue)
  const missingCourierCostOrders = useMemo(() => {
    return orders.filter((o) => {
      const st = toCanonicalOrderStatus(o.status);
      return (st === 'shipped' || st === 'delivered') && !(Number(o.actualDeliveryCost) > 0);
    });
  }, [orders]);

  // Return-rate analysis per product from filtered orders
  const returnRateRows = useMemo(() => {
    const map = new Map<string, { name: string; total: number; returned: number }>();
    for (const o of filteredOrders) {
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
  }, [filteredOrders]);

  const reportSummary = useMemo(() => {
    let grossRevenue = 0;
    let deliveredCount = 0;
    let cancelledOrReturned = 0;
    let actualCourierTotal = 0;
    for (const o of filteredOrders) {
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
  }, [filteredOrders]);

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
      const tracking = String(data.trackingCode || data.consignmentId || '');
      if (tracking) {
        setTrackProvider(selectedCourier);
        setTrackCode(tracking);
        try {
          await adminUpdateOrderCourierInfo(ord.id, {
            courierProvider: selectedCourier,
            courierTrackingCode: tracking,
          });
          await onOrdersUpdated?.();
        } catch {
          // Live Firestore rules may need deployment for courierProvider/courierTrackingCode
        }
      }
      showToast(
        isBn
          ? `পার্সেল বুক হয়েছে! Tracking: ${tracking}`
          : `Parcel booked! Tracking: ${tracking}`,
        'success'
      );
    } catch {
      showToast(isBn ? 'কুরিয়ার সার্ভারে সংযোগ করা যায়নি।' : 'Could not reach courier endpoint.', 'error');
    } finally {
      setBookingBusy(false);
    }
  };

  const handleTrackParcel = async () => {
    const code = trackCode.trim();
    if (!code) {
      showToast(isBn ? 'ট্র্যাকিং কোড দিন।' : 'Enter a tracking code.', 'error');
      return;
    }
    setTrackBusy(true);
    setTrackResult(null);
    try {
      const token = await getToken();
      const res = await fetch('/api/admin/courier?action=track-parcel', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ provider: trackProvider, trackingCode: code }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data?.error?.message || 'Tracking lookup failed.', 'error');
        return;
      }
      setTrackResult(data);
    } catch {
      showToast(isBn ? 'কুরিয়ার ট্র্যাকিং সার্ভার পাওয়া যায়নি।' : 'Could not reach tracking endpoint.', 'error');
    } finally {
      setTrackBusy(false);
    }
  };

  const handleSaveCourierCost = async (order: Order) => {
    const raw = (costDrafts[order.id] ?? '').trim();
    const num = Number(raw);
    if (!raw || !Number.isFinite(num) || num < 0 || num > 100000) {
      showToast(isBn ? 'সঠিক কুরিয়ার খরচ লিখুন।' : 'Enter a valid courier cost.', 'error');
      return;
    }
    setSavingCostId(order.id);
    try {
      await adminUpdateOrderCourierInfo(order.id, { actualDeliveryCost: Math.round(num) });
      setCostDrafts((prev) => {
        const next = { ...prev };
        delete next[order.id];
        return next;
      });
      showToast(
        isBn
          ? `${order.orderNumber}-এর কুরিয়ার খরচ (${formatBDT(Math.round(num))}) সংরক্ষিত হয়েছে।`
          : `Saved courier cost (${formatBDT(Math.round(num))}) for ${order.orderNumber}.`,
        'success'
      );
      await onOrdersUpdated?.();
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      showToast(
        msg.includes('permission-denied')
          ? isBn
            ? 'লাইভ Firestore Rules আপডেট (deploy) করা হলে খরচ সংরক্ষণ সক্রিয় হবে।'
            : 'Deploy updated firestore.rules to save actual courier costs.'
          : isBn
            ? 'কুরিয়ার খরচ সংরক্ষণ করা যায়নি।'
            : 'Failed to save courier cost.',
        'error'
      );
    } finally {
      setSavingCostId(null);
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

  const periodLabel =
    period === '7d'
      ? 'Last 7 Days'
      : period === '30d'
        ? 'Last 30 Days'
        : period === 'month'
          ? 'This Month'
          : 'All Time';

  const exportFinancialCsv = () => {
    const header = [
      'Order #',
      'Date',
      'Customer',
      'Status',
      'Total BDT',
      'Courier',
      'Tracking Code',
      'Actual Courier Cost',
      'Zone',
    ];
    const rows = filteredOrders.map((o) => [
      escapeCsvCell(o.orderNumber),
      escapeCsvCell(o.createdAt.slice(0, 10)),
      escapeCsvCell(o.customerName),
      escapeCsvCell(o.status),
      escapeCsvCell(o.verifiedTotal ?? o.total),
      escapeCsvCell(o.courierProvider ?? ''),
      escapeCsvCell(o.courierTrackingCode ?? ''),
      escapeCsvCell(o.actualDeliveryCost ?? ''),
      escapeCsvCell(o.deliveryZone),
    ]);
    // UTF-8 BOM ensures Bengali text opens properly in Microsoft Excel
    const csv = '\uFEFF' + [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bazarmart-pnl-${period}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportFinancialPdf = () => {
    const doc = new jsPDF();
    doc.setFontSize(16);
    doc.text('BazarMart BD - Financial & Courier Summary', 14, 18);
    doc.setFontSize(10);
    doc.text(`Period: ${periodLabel}`, 14, 26);
    doc.text(`Generated: ${new Date().toISOString().slice(0, 16).replace('T', ' ')}`, 14, 33);
    doc.text(`Total Orders: ${filteredOrders.length}`, 14, 45);
    doc.text(`Delivered Orders: ${reportSummary.deliveredCount}`, 14, 53);
    doc.text(`Cancelled / Returned: ${reportSummary.cancelledOrReturned}`, 14, 61);
    doc.text(`Active Gross Revenue: BDT ${Math.round(reportSummary.grossRevenue)}`, 14, 69);
    doc.text(`Recorded Courier Expense: BDT ${Math.round(reportSummary.actualCourierTotal)}`, 14, 77);
    doc.text(`Orders Missing Courier Cost (All): ${missingCourierCostOrders.length}`, 14, 85);
    doc.save(`bazarmart-pnl-${period}-${new Date().toISOString().slice(0, 10)}.pdf`);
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
                ? 'সাপ্তাহিক/মাসিক অর্ডার ডেটা থেকে Excel/CSV ও PDF রিপোর্ট ডাউনলোড করুন।'
                : 'Filter by period and export real-time Excel/CSV (UTF-8) and PDF summaries.'}
            </p>
          </div>
          <div className="flex flex-wrap gap-2 items-center">
            <select
              value={period}
              onChange={(e) => setPeriod(e.target.value as ReportPeriod)}
              aria-label={isBn ? 'সময়সীমা' : 'Report period'}
              className="h-9 px-3 rounded-lg border border-[#CBD5E1] text-xs bg-white font-bold"
            >
              <option value="all">{isBn ? 'সব সময়' : 'All Time'}</option>
              <option value="month">{isBn ? 'এই মাস' : 'This Month'}</option>
              <option value="30d">{isBn ? 'গত ৩০ দিন' : 'Last 30 Days'}</option>
              <option value="7d">{isBn ? 'গত ৭ দিন' : 'Last 7 Days'}</option>
            </select>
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
                      {isBn ? 'সার্ভার Secret সেট করা হয়নি' : 'Setup Required on Server'}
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

        {/* Live Tracking Lookup */}
        <div className="pt-3 border-t border-[#E2E8F0] space-y-2">
          <p className="text-xs font-bold text-[#334155]">
            {isBn ? 'লাইভ পার্সেল ট্র্যাকিং চেক' : 'Live Parcel Tracking Lookup'}
          </p>
          <div className="flex flex-wrap gap-2 items-center">
            <select
              value={trackProvider}
              onChange={(e) => setTrackProvider(e.target.value as CourierProvider)}
              className="h-9 px-3 rounded-lg border border-[#CBD5E1] text-xs bg-white font-bold"
            >
              <option value="steadfast">Steadfast</option>
              <option value="pathao">Pathao</option>
              <option value="redx">RedX</option>
            </select>
            <input
              type="text"
              value={trackCode}
              onChange={(e) => setTrackCode(e.target.value)}
              placeholder={isBn ? 'ট্র্যাকিং কোড / কনসাইনমেন্ট আইডি...' : 'Tracking code / consignment ID...'}
              className="flex-1 min-w-[180px] h-9 px-3 rounded-lg border border-[#CBD5E1] text-xs font-mono"
            />
            <button
              type="button"
              disabled={trackBusy}
              onClick={() => void handleTrackParcel()}
              className="h-9 px-3.5 rounded-lg border border-[#0B5FD7] text-[#0B5FD7] hover:bg-blue-50 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              {trackBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5" />}
              {isBn ? 'ট্র্যাক করুন' : 'Track'}
            </button>
          </div>
          {trackResult && (
            <div className="text-xs p-2.5 rounded-lg bg-[#EFF6FF] border border-[#BFDBFE] text-[#1E3A8A] flex flex-wrap items-center gap-3">
              <span className="font-bold uppercase">{trackResult.provider}</span>
              <span className="font-mono">{trackResult.trackingCode}</span>
              <span>
                Status: <strong>{trackResult.status}</strong>
              </span>
              {typeof trackResult.deliveryCharge === 'number' && (
                <span>
                  Courier Fee: <strong>{formatBDT(trackResult.deliveryCharge)}</strong>
                </span>
              )}
            </div>
          )}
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
        <p className="text-[11px] text-[#64748B]">
          {isBn
            ? 'Secret কী সেট করা থাকলে নতুন অর্ডার ও Confirmed / Shipped / Delivered স্ট্যাটাস পরিবর্তনে স্বয়ংক্রিয় অ্যালার্ট যাবে।'
            : 'Once server secrets are configured, alerts fire automatically on new orders and Confirmed / Shipped / Delivered updates.'}
        </p>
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
            <div className="divide-y divide-[#E2E8F0] text-xs max-h-72 overflow-y-auto">
              {missingCourierCostOrders.map((o) => (
                <div key={o.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-mono font-bold text-[#0F172A]">{o.orderNumber}</p>
                    <p className="text-[#64748B] truncate">
                      {o.customerName} · {o.status} · {formatBDT(o.verifiedTotal ?? o.total)}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <input
                      type="number"
                      min={0}
                      max={100000}
                      placeholder="৳"
                      value={costDrafts[o.id] ?? ''}
                      onChange={(e) => setCostDrafts((prev) => ({ ...prev, [o.id]: e.target.value }))}
                      className="w-20 h-8 px-2 rounded-md border border-[#CBD5E1] text-xs tabular-nums"
                    />
                    <button
                      type="button"
                      disabled={savingCostId === o.id}
                      onClick={() => void handleSaveCourierCost(o)}
                      className="h-8 px-2.5 rounded-md bg-[#131921] text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-60"
                    >
                      {savingCostId === o.id ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <Check className="w-3 h-3" />
                      )}
                      {isBn ? 'সেভ' : 'Save'}
                    </button>
                  </div>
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
            <div className="divide-y divide-[#E2E8F0] text-xs max-h-72 overflow-y-auto">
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
