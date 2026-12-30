import React, { useMemo, useState } from 'react';
import { AlertTriangle, Boxes, Download, History, Search } from 'lucide-react';
import type { AdminProduct, InventoryMovementRecord } from '../../types/commerce';
import {
  applyManualInventoryDelta,
  buildInventoryRecord,
  DEFAULT_LOW_STOCK_THRESHOLD,
} from '../../utils/inventoryEngine';
import { PaginationBar } from '../PaginationBar';

interface AdminInventoryTabProps {
  products: AdminProduct[];
  lang: 'en' | 'bn';
  onUpdateStock: (product: AdminProduct, nextStock: number) => Promise<void>;
  showToast: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

const AVAILABILITY_BADGES = {
  in_stock: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  low_stock: 'bg-amber-50 text-amber-800 border-amber-200',
  out_of_stock: 'bg-red-50 text-red-700 border-red-200',
  manual_check: 'bg-slate-100 text-slate-600 border-slate-200',
};

/**
 * Admin Inventory Tab (Batch 04 Section G).
 * Displays on-hand, reserved (0 until server reservations are enabled), available,
 * low-stock, and out-of-stock quantities, plus reasoned manual adjustments and
 * session movement history (persisted /inventoryMovements awaits proposed rules).
 */
export const AdminInventoryTab: React.FC<AdminInventoryTabProps> = ({
  products,
  lang,
  onUpdateStock,
  showToast,
}) => {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'all' | 'low' | 'out' | 'archived'>('all');
  const [adjusting, setAdjusting] = useState<AdminProduct | null>(null);
  const [deltaInput, setDeltaInput] = useState('0');
  const [reasonInput, setReasonInput] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [sessionMovements, setSessionMovements] = useState<InventoryMovementRecord[]>([]);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(24);

  const isBn = lang === 'bn';

  const productById = useMemo(() => {
    const map = new Map<string, AdminProduct>();
    for (const p of products) map.set(p.id, p);
    return map;
  }, [products]);

  const records = useMemo(
    () =>
      products.map((p) => ({
        product: p,
        inv: buildInventoryRecord({
          productId: p.id,
          onHandQty: p.stock,
          // Client does not fabricate reservations; live server reservations require proposed rules + flag.
          reservedQty: 0,
          lowStockThreshold: DEFAULT_LOW_STOCK_THRESHOLD,
          isArchived: Boolean(p.isArchived),
        }),
      })),
    [products]
  );

  const summary = useMemo(() => {
    let availableUnits = 0;
    let reservedUnits = 0;
    let lowCount = 0;
    let outCount = 0;
    for (const r of records) {
      if (r.product.isArchived) continue;
      availableUnits += r.inv.availableQty;
      reservedUnits += r.inv.reservedQty;
      if (r.inv.availability === 'low_stock') lowCount += 1;
      if (r.inv.availability === 'out_of_stock') outCount += 1;
    }
    return {
      totalSkus: records.filter((r) => !r.product.isArchived).length,
      availableUnits,
      reservedUnits,
      lowCount,
      outCount,
    };
  }, [records]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return records.filter(({ product, inv }) => {
      if (filter === 'low' && (product.isArchived || inv.availability !== 'low_stock')) {
        return false;
      }
      if (filter === 'out' && (product.isArchived || inv.availability !== 'out_of_stock')) {
        return false;
      }
      if (filter === 'archived' && !product.isArchived) {
        return false;
      }
      if (!q) return true;
      return (
        product.name.toLowerCase().includes(q) ||
        product.sku.toLowerCase().includes(q) ||
        product.categoryName.toLowerCase().includes(q)
      );
    });
  }, [records, search, filter]);

  const totalPages = pageSize <= 0 ? 1 : Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginatedRows = useMemo(() => {
    if (pageSize <= 0) return filtered;
    const start = (safePage - 1) * pageSize;
    return filtered.slice(start, start + pageSize);
  }, [filtered, safePage, pageSize]);

  const handleExportCsv = () => {
    const header = ['Product ID', 'Name', 'SKU', 'Category', 'On Hand', 'Reserved', 'Available', 'Status', 'Archived'];
    const escapeCell = (val: string | number | boolean) => `"${String(val).replace(/"/g, '""')}"`;
    const rows = filtered.map(({ product, inv }) => [
      product.id,
      product.name,
      product.sku,
      product.categoryName,
      inv.onHandQty,
      inv.reservedQty,
      inv.availableQty,
      inv.availability,
      product.isArchived ? 'Yes' : 'No',
    ]);
    const csv = [header, ...rows].map((r) => r.map(escapeCell).join(',')).join('\n');
    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bazarmart-inventory-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(lang === 'bn' ? 'ইনভেন্টরি CSV ডাউনলোড হয়েছে।' : 'Inventory CSV downloaded.', 'success');
  };

  const handleQuickAdjust = async (product: AdminProduct, delta: number) => {
    const nextStock = product.stock + delta;
    if (nextStock < 0) return;
    setBusyId(product.id);
    try {
      const current = buildInventoryRecord({
        productId: product.id,
        onHandQty: product.stock,
        reservedQty: 0,
        lowStockThreshold: DEFAULT_LOW_STOCK_THRESHOLD,
        isArchived: Boolean(product.isArchived),
      });
      const { movement } = applyManualInventoryDelta(
        current,
        delta,
        delta > 0 ? 'Quick stock increment' : 'Quick stock decrement',
        'admin'
      );
      await onUpdateStock(product, nextStock);
      setSessionMovements((prev) => [movement, ...prev].slice(0, 25));
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Stock adjustment failed.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleReasonedAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjusting) return;
    const delta = Math.round(Number(deltaInput));
    setBusyId(adjusting.id);
    try {
      const current = buildInventoryRecord({
        productId: adjusting.id,
        onHandQty: adjusting.stock,
        reservedQty: 0,
        lowStockThreshold: DEFAULT_LOW_STOCK_THRESHOLD,
        isArchived: Boolean(adjusting.isArchived),
      });
      const { next, movement } = applyManualInventoryDelta(
        current,
        delta,
        reasonInput,
        'admin'
      );
      await onUpdateStock(adjusting, next.onHandQty);
      setSessionMovements((prev) => [movement, ...prev].slice(0, 25));
      showToast(`Stock updated for "${adjusting.name}" (${delta > 0 ? `+${delta}` : delta}).`, 'success');
      setAdjusting(null);
      setDeltaInput('0');
      setReasonInput('');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Invalid inventory adjustment.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-2xl border border-[#E2E8F0] p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold text-[#0F172A] flex items-center gap-2">
              <Boxes className="w-5 h-5 text-[#1D4ED8]" />
              <span>{lang === 'bn' ? 'ইনভেন্টরি ও স্টক ম্যানেজমেন্ট' : 'Inventory & Stock Management'}</span>
            </h2>
            <p className="text-xs text-[#64748B] mt-1">
              {lang === 'bn'
                ? 'চলমান, রিজার্ভড, কম-স্টক ও স্টক-আউট SKU পর্যবেক্ষণ এবং দ্রুত স্টক সমন্বয় করুন।'
                : 'Monitor available, reserved, low-stock, and out-of-stock SKUs. Server-side atomic reservations remain disabled until proposed rules and secure checkout are enabled.'}
            </p>
          </div>
          <button
            type="button"
            onClick={handleExportCsv}
            className="h-9 px-3.5 rounded-lg border border-[#CBD5E1] bg-white hover:bg-[#F8FAFC] text-xs font-bold text-[#0F172A] inline-flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5 text-[#1D4ED8]" />
            <span>{lang === 'bn' ? 'CSV ডাউনলোড' : 'Export CSV'}</span>
          </button>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3">
            <p className="text-[11px] font-semibold text-[#64748B]">
              {lang === 'bn' ? 'সক্রিয় SKU' : 'Active SKUs'}
            </p>
            <p className="text-xl font-extrabold text-[#0F172A] tabular-nums">{summary.totalSkus}</p>
          </div>
          <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3">
            <p className="text-[11px] font-semibold text-[#64748B]">
              {lang === 'bn' ? 'বিক্রয়যোগ্য ইউনিট' : 'Available Units'}
            </p>
            <p className="text-xl font-extrabold text-emerald-700 tabular-nums">{summary.availableUnits}</p>
          </div>
          <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3">
            <p className="text-[11px] font-semibold text-[#64748B]">
              {lang === 'bn' ? 'রিজার্ভড ইউনিট' : 'Reserved Units'}
            </p>
            <p className="text-xl font-extrabold text-[#334155] tabular-nums">{summary.reservedUnits}</p>
          </div>
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-3">
            <p className="text-[11px] font-semibold text-amber-800">
              {lang === 'bn' ? 'কম স্টক (≤৫)' : 'Low Stock (≤5)'}
            </p>
            <p className="text-xl font-extrabold text-amber-900 tabular-nums">{summary.lowCount}</p>
          </div>
          <div className="rounded-xl border border-red-200 bg-red-50 p-3">
            <p className="text-[11px] font-semibold text-red-700">
              {lang === 'bn' ? 'স্টক শেষ' : 'Out of Stock'}
            </p>
            <p className="text-xl font-extrabold text-red-800 tabular-nums">{summary.outCount}</p>
          </div>
        </div>

        <div className="flex items-start gap-2 rounded-xl border border-[#BFDBFE] bg-[#EFF6FF] p-3 text-xs text-[#0B1F3A]">
          <AlertTriangle className="w-4 h-4 text-[#1D4ED8] shrink-0 mt-0.5" />
          <p className="leading-relaxed">
            {lang === 'bn' ? (
              <>
                স্টক আপডেট সরাসরি <code className="font-mono">products.stock</code>-এ সংরক্ষিত হয়। নিচের মুভমেন্ট হিস্ট্রি কেবল এই সেশনের পরিবর্তনগুলো দেখায়।
              </>
            ) : (
              <>
                Stock updates save directly to <code className="font-mono">products.stock</code>. Persistent{' '}
                <code className="font-mono">/inventoryMovements</code> &amp;{' '}
                <code className="font-mono">/stockReservations</code> collections await publishing{' '}
                <code className="font-mono">PROPOSED_commerce_batch01_firestore.rules</code>. Movement entries below record changes made during this admin session.
              </>
            )}
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5 items-center">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-4 h-4 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder={
                lang === 'bn'
                  ? 'পণ্যের নাম, SKU বা ক্যাটাগরি দিয়ে খুঁজুন...'
                  : 'Search product name, SKU, or category...'
              }
              className="w-full h-9 pl-9 pr-3 rounded-lg border border-[#CBD5E1] text-xs"
            />
          </div>
          <select
            value={filter}
            onChange={(e) => {
              setFilter(e.target.value as 'all' | 'low' | 'out' | 'archived');
              setPage(1);
            }}
            className="h-9 px-3 rounded-lg border border-[#CBD5E1] text-xs bg-white"
          >
            <option value="all">{lang === 'bn' ? `সব পণ্য (${records.length})` : `All Products (${records.length})`}</option>
            <option value="low">{lang === 'bn' ? `কম স্টক (${summary.lowCount})` : `Low Stock (${summary.lowCount})`}</option>
            <option value="out">{lang === 'bn' ? `স্টক শেষ (${summary.outCount})` : `Out of Stock (${summary.outCount})`}</option>
            <option value="archived">{lang === 'bn' ? 'আর্কাইভড' : 'Archived'}</option>
          </select>
        </div>

        <div className="overflow-x-auto border border-[#E2E8F0] rounded-xl">
          <table className="w-full text-xs text-left min-w-[640px]">
            <thead className="bg-[#F8FAFC] text-[#475569] border-b border-[#E2E8F0]">
              <tr>
                <th className="px-3.5 py-2.5 font-semibold">{lang === 'bn' ? 'পণ্য / SKU' : 'Product / SKU'}</th>
                <th className="px-3 py-2.5 text-center font-semibold">{lang === 'bn' ? 'মোট স্টক' : 'On Hand'}</th>
                <th className="px-3 py-2.5 text-center font-semibold">{lang === 'bn' ? 'রিজার্ভড' : 'Reserved'}</th>
                <th className="px-3 py-2.5 text-center font-semibold">{lang === 'bn' ? 'পাওয়া যাবে' : 'Available'}</th>
                <th className="px-3 py-2.5 text-center font-semibold">{lang === 'bn' ? 'অবস্থা' : 'State'}</th>
                <th className="px-3.5 py-2.5 text-right font-semibold">{lang === 'bn' ? 'সমন্বয়' : 'Adjust'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9]">
              {paginatedRows.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-6 text-center text-[#64748B]">
                    {lang === 'bn'
                      ? 'এই ফিল্টারে কোনো পণ্য পাওয়া যায়নি।'
                      : 'No products match this inventory filter.'}
                  </td>
                </tr>
              ) : (
                paginatedRows.map(({ product, inv }) => (
                  <tr key={product.id} className={product.isArchived ? 'bg-slate-50/70' : ''}>
                    <td className="px-3.5 py-3">
                      <p className="font-semibold text-[#0F172A]">{product.name}</p>
                      <p className="font-mono text-[11px] text-[#64748B]">
                        {product.sku} · {product.categoryName}
                      </p>
                    </td>
                    <td className="px-3 py-3 text-center font-bold tabular-nums">{inv.onHandQty}</td>
                    <td className="px-3 py-3 text-center text-[#64748B] tabular-nums">{inv.reservedQty}</td>
                    <td className="px-3 py-3 text-center font-bold tabular-nums text-[#0F172A]">
                      {inv.availableQty}
                    </td>
                    <td className="px-3 py-3 text-center">
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full border whitespace-nowrap ${AVAILABILITY_BADGES[inv.availability]}`}
                      >
                        {product.isArchived
                          ? isBn
                            ? 'আর্কাইভড'
                            : 'Archived'
                          : isBn
                            ? inv.availability === 'in_stock'
                              ? 'স্টকে আছে'
                              : inv.availability === 'low_stock'
                                ? 'কম স্টক'
                                : inv.availability === 'out_of_stock'
                                  ? 'স্টক শেষ'
                                  : 'যাচাই প্রয়োজন'
                            : inv.availability.replace(/_/g, ' ')}
                      </span>
                    </td>
                    <td className="px-3.5 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={busyId === product.id || product.stock <= 0}
                          onClick={() => void handleQuickAdjust(product, -1)}
                          aria-label={isBn ? 'স্টক ১ কমান' : 'Decrease stock by 1'}
                          className="w-7 h-7 rounded border border-[#CBD5E1] bg-white hover:bg-[#F1F5F9] text-xs font-bold disabled:opacity-40"
                        >
                          -
                        </button>
                        <button
                          type="button"
                          disabled={busyId === product.id}
                          onClick={() => void handleQuickAdjust(product, 1)}
                          aria-label={isBn ? 'স্টক ১ বাড়ান' : 'Increase stock by 1'}
                          className="w-7 h-7 rounded border border-[#CBD5E1] bg-white hover:bg-[#F1F5F9] text-xs font-bold disabled:opacity-40"
                        >
                          +
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setAdjusting(product);
                            setDeltaInput('0');
                            setReasonInput('');
                          }}
                          className="h-7 px-2.5 rounded border border-[#CBD5E1] bg-white hover:bg-[#F1F5F9] text-[11px] font-semibold text-[#0F172A]"
                        >
                          {isBn ? 'সমন্বয়' : 'Adjust'}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {filtered.length > 0 && (
          <PaginationBar
            currentPage={safePage}
            totalItems={filtered.length}
            pageSize={pageSize}
            onPageChange={setPage}
            onPageSizeChange={(next) => {
              setPageSize(next);
              setPage(1);
            }}
            pageSizeOptions={[12, 24, 48, 96]}
            lang={lang}
          />
        )}
      </div>

      {/* Session Movement History */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] p-5 space-y-3">
        <h3 className="font-display text-sm font-bold text-[#0F172A] flex items-center gap-2">
          <History className="w-4 h-4 text-[#475569]" />
          <span>
            {isBn ? 'স্টক মুভমেন্ট হিস্ট্রি (চলতি সেশন)' : 'Movement History (Current Session)'}
          </span>
        </h3>
        {sessionMovements.length === 0 ? (
          <p className="text-xs text-[#64748B]">
            {isBn
              ? 'এই সেশনে এখনো কোনো ম্যানুয়াল স্টক সমন্বয় করা হয়নি।'
              : 'No manual stock adjustments recorded yet in this session.'}
          </p>
        ) : (
          <ul className="divide-y divide-[#F1F5F9] text-xs">
            {sessionMovements.map((m) => {
              const matched = productById.get(m.productId);
              return (
                <li key={m.id} className="py-2 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-semibold text-[#0F172A]">
                      {matched?.name || m.productId}
                    </span>{' '}
                    {matched?.sku && (
                      <span className="font-mono text-[11px] text-[#64748B]">
                        ({matched.sku}){' '}
                      </span>
                    )}
                    <span
                      className={
                        m.deltaQty > 0 ? 'text-emerald-700 font-bold' : 'text-red-700 font-bold'
                      }
                    >
                      {m.deltaQty > 0 ? `+${m.deltaQty}` : m.deltaQty}
                    </span>{' '}
                    <span className="text-[#475569]">
                      → {m.onHandAfter} {isBn ? 'টি স্টকে' : 'on hand'}
                    </span>
                    <p className="text-[11px] text-[#64748B]">{m.reason}</p>
                  </div>
                  <span className="text-[11px] text-[#94A3B8] tabular-nums">
                    {new Date(m.createdAt).toLocaleTimeString(isBn ? 'bn-BD' : 'en-BD')}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* Reasoned Adjustment Modal */}
      {adjusting && (() => {
        const parsedDelta = Math.round(Number(deltaInput) || 0);
        const projectedStock = adjusting.stock + parsedDelta;
        const invalidDelta = parsedDelta === 0 || projectedStock < 0;
        return (
          <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
            <form
              onSubmit={handleReasonedAdjust}
              className="bg-white rounded-2xl border border-[#E2E8F0] w-full max-w-md p-6 space-y-4 shadow-xl"
            >
              <div>
                <h3 className="font-display text-base font-bold text-[#0F172A]">
                  {isBn ? 'ম্যানুয়াল স্টক সমন্বয়' : 'Manual Stock Adjustment'}
                </h3>
                <p className="text-xs text-[#64748B]">
                  {adjusting.name} · {isBn ? 'বর্তমান স্টক' : 'Current stock'}:{' '}
                  <strong>{adjusting.stock}</strong> →{' '}
                  <strong className={projectedStock < 0 ? 'text-red-600' : 'text-emerald-700'}>
                    {projectedStock}
                  </strong>
                </p>
              </div>
              <div className="space-y-3 text-xs">
                <div>
                  <label className="block font-semibold text-[#334155] mb-1">
                    {isBn
                      ? 'পরিবর্তনের পরিমাণ (+/-, যেমন +10 বা -2)'
                      : 'Delta (+/- units, e.g. +10 or -2)'}
                  </label>
                  <input
                    required
                    type="number"
                    step={1}
                    value={deltaInput}
                    onChange={(e) => setDeltaInput(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg border border-[#CBD5E1] tabular-nums"
                  />
                  {projectedStock < 0 && (
                    <p className="text-[11px] font-semibold text-red-600 mt-1">
                      {isBn
                        ? 'স্টক শূন্যের নিচে নামতে পারে না।'
                        : 'Stock cannot drop below zero.'}
                    </p>
                  )}
                  <div className="flex flex-wrap gap-1.5 mt-2">
                    {[-10, -5, 5, 10, 25, 50].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setDeltaInput(String(preset))}
                        className="h-7 px-2.5 rounded-md border border-[#CBD5E1] bg-[#F8FAFC] hover:bg-[#E2E8F0] text-[11px] font-bold tabular-nums"
                      >
                        {preset > 0 ? `+${preset}` : preset}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <label className="block font-semibold text-[#334155] mb-1">
                    {isBn ? 'সমন্বয়ের কারণ (আবশ্যক)' : 'Adjustment Reason (required)'}
                  </label>
                  <input
                    required
                    minLength={3}
                    maxLength={240}
                    value={reasonInput}
                    onChange={(e) => setReasonInput(e.target.value)}
                    placeholder={
                      isBn
                        ? 'যেমন: সাপ্লায়ার থেকে নতুন স্টক এসেছে, ড্যামেজড পণ্য'
                        : 'e.g. Restock received from supplier, damaged unit'
                    }
                    className="w-full h-9 px-3 rounded-lg border border-[#CBD5E1]"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-[#E2E8F0]">
                <button
                  type="button"
                  onClick={() => setAdjusting(null)}
                  className="h-9 px-4 rounded-lg border border-[#CBD5E1] text-xs font-semibold text-[#334155]"
                >
                  {isBn ? 'বাতিল' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  disabled={busyId === adjusting.id || invalidDelta}
                  className="h-9 px-4 rounded-lg bg-[#131921] text-white text-xs font-bold hover:bg-[#232F3E] disabled:opacity-60"
                >
                  {isBn ? 'সমন্বয় প্রয়োগ করুন' : 'Apply Adjustment'}
                </button>
              </div>
            </form>
          </div>
        );
      })()}
    </div>
  );
};
