import React, { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Eye, Loader2, Send, X } from 'lucide-react';
import type { Order, ProductSupplierMappingRecord } from '../../types/commerce';
import {
  dropbazarClient,
  type DropbazarDistrictDto,
  type DropbazarOrderPayloadDto,
  type DropbazarThanaDto,
} from '../../utils/dropbazarClient';
import { adminFetchProductSupplierMappings } from '../../utils/firestoreDb';

interface DropbazarOrderModalProps {
  order: Order;
  lang: 'en' | 'bn';
  onClose: () => void;
  onSubmitted: (params: {
    supplierOrderRef: string;
    message: string;
    duplicate: boolean;
  }) => Promise<void> | void;
  showToast: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

interface EditableItem {
  localProductId: string;
  name: string;
  quantity: number;
  externalProductId: string;
  resellerPrice: string;
  supplierCost: string;
  variantSize: string;
}

function fuzzyMatchByName<T extends { id: number; name: string; bn_name?: string }>(
  list: T[],
  target: string
): T | undefined {
  const q = target.trim().toLowerCase();
  if (!q) return undefined;
  return (
    list.find((x) => x.name.toLowerCase() === q || x.bn_name?.toLowerCase() === q) ||
    list.find((x) => x.name.toLowerCase().includes(q) || q.includes(x.name.toLowerCase()))
  );
}

export const DropbazarOrderModal: React.FC<DropbazarOrderModalProps> = ({
  order,
  lang,
  onClose,
  onSubmitted,
  showToast,
}) => {
  const [loading, setLoading] = useState(true);
  const [districts, setDistricts] = useState<DropbazarDistrictDto[]>([]);
  const [thanas, setThanas] = useState<DropbazarThanaDto[]>([]);
  const [districtId, setDistrictId] = useState('');
  const [thanaId, setThanaId] = useState('');
  const [advCharge, setAdvCharge] = useState(false);
  const [resellerNote, setResellerNote] = useState(
    `BazarMart BD order ${order.orderNumber}`
  );
  const [items, setItems] = useState<EditableItem[]>([]);
  const [previewResult, setPreviewResult] = useState<Record<string, unknown> | null>(null);
  const [busyAction, setBusyAction] = useState<'preview' | 'submit' | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const init = async () => {
      setLoading(true);
      setErrorMsg(null);
      try {
        const [distRes, mapRes] = await Promise.all([
          dropbazarClient.getDistricts(),
          adminFetchProductSupplierMappings(),
        ]);
        if (!active) return;

        setDistricts(distRes.districts);
        const byProduct = new Map<string, ProductSupplierMappingRecord>();
        for (const m of mapRes.mappings) byProduct.set(m.localProductId, m);

        setItems(
          order.items.map((it) => {
            const m = byProduct.get(it.productId);
            const costBdt = m
              ? Math.round((m.costOverridePaisa ?? m.supplierCostPaisa) / 100)
              : 0;
            return {
              localProductId: it.productId,
              name: it.name,
              quantity: it.quantity,
              externalProductId: m?.externalProductId || '',
              resellerPrice: String(Math.round(it.unitPrice)),
              supplierCost: costBdt > 0 ? String(costBdt) : '',
              variantSize: it.variantLabel || '',
            };
          })
        );

        const matchedDistrict = fuzzyMatchByName(distRes.districts, order.address.district);
        if (matchedDistrict) {
          setDistrictId(String(matchedDistrict.id));
          const thanaRes = await dropbazarClient.getThanas(matchedDistrict.id);
          if (!active) return;
          setThanas(thanaRes.thanas);
          const matchedThana = fuzzyMatchByName(thanaRes.thanas, order.address.upazila);
          if (matchedThana) setThanaId(String(matchedThana.id));
        }
      } catch (err) {
        if (!active) return;
        setErrorMsg(err instanceof Error ? err.message : 'Failed to initialize DropbazarBD modal.');
      } finally {
        if (active) setLoading(false);
      }
    };
    void init();
    return () => {
      active = false;
    };
  }, [order]);

  const handleDistrictChange = async (nextId: string) => {
    setDistrictId(nextId);
    setThanaId('');
    setThanas([]);
    if (!nextId) return;
    try {
      const res = await dropbazarClient.getThanas(Number(nextId));
      setThanas(res.thanas);
      const matched = fuzzyMatchByName(res.thanas, order.address.upazila);
      if (matched) setThanaId(String(matched.id));
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load thanas.', 'error');
    }
  };

  const buildPayload = (): DropbazarOrderPayloadDto => {
    return {
      external_order_id: order.orderNumber,
      shipping_name: order.customerName.trim(),
      shipping_phone: order.mobile.trim(),
      shipping_address: [order.address.fullAddress, order.address.upazila, order.address.district]
        .filter(Boolean)
        .join(', '),
      district_id: Number(districtId),
      thana_id: Number(thanaId),
      shipping_charge: Math.round(order.deliveryCharge),
      adv_charge: advCharge ? 1 : 0,
      discount_amount: Math.round(order.discountAmount || 0),
      reseller_note: resellerNote.trim() || undefined,
      cart_items: items.map((it) => ({
        product_id: Number(it.externalProductId),
        quantity: it.quantity,
        reseller_price: Math.round(Number(it.resellerPrice || 0)),
        ...(it.supplierCost ? { supplier_cost: Math.round(Number(it.supplierCost)) } : {}),
        ...(it.variantSize.trim() ? { variant: { size: it.variantSize.trim() } } : {}),
      })),
    };
  };

  const validateLocal = (): string | null => {
    if (!districtId || !thanaId) return 'Please select both District and Thana.';
    for (const it of items) {
      const pid = Number(it.externalProductId);
      if (!Number.isInteger(pid) || pid <= 0) {
        return `Enter a valid numeric DropbazarBD product ID for "${it.name}".`;
      }
      const price = Number(it.resellerPrice);
      const cost = Number(it.supplierCost || 0);
      if (!Number.isFinite(price) || price <= 0) {
        return `Enter a valid reseller price for "${it.name}".`;
      }
      if (cost > 0 && price < cost) {
        return `"${it.name}": reseller price (৳${price}) is below wholesale cost (৳${cost}).`;
      }
    }
    return null;
  };

  const handlePreview = async () => {
    const err = validateLocal();
    if (err) {
      setErrorMsg(err);
      return;
    }
    setErrorMsg(null);
    setBusyAction('preview');
    try {
      const res = await dropbazarClient.previewOrder(buildPayload());
      setPreviewResult(res.preview);
      showToast('DropbazarBD preview loaded.', 'success');
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : 'Preview failed.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleSubmit = async () => {
    const err = validateLocal();
    if (err) {
      setErrorMsg(err);
      return;
    }
    setErrorMsg(null);
    setBusyAction('submit');
    try {
      const res = await dropbazarClient.submitOrder(
        buildPayload(),
        order.idempotencyKey || order.orderNumber
      );
      const ref = String(res.order.id || order.orderNumber);
      await onSubmitted({
        supplierOrderRef: ref,
        duplicate: res.duplicate,
        message: res.duplicate
          ? `Order already existed on DropbazarBD (Ref #${ref}). Duplicate prevented.`
          : `Order submitted to DropbazarBD (Ref #${ref}).`,
      });
      onClose();
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : 'Submission failed.');
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl border border-[#E2E8F0] w-full max-w-2xl max-h-[90vh] overflow-y-auto p-5 sm:p-6 space-y-4 shadow-2xl">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="font-display text-base font-bold text-[#0F172A]">
              {lang === 'bn' ? 'DropbazarBD-তে অর্ডার রিভিউ ও পাঠান' : 'Review & Send to DropbazarBD'}
            </h3>
            <p className="text-xs text-[#64748B]">
              {order.orderNumber} · {order.customerName} ({order.mobile})
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-[#F1F5F9] text-[#475569]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {loading ? (
          <div className="py-10 flex items-center justify-center gap-2 text-xs text-[#64748B]">
            <Loader2 className="w-4 h-4 animate-spin" /> Loading DropbazarBD districts &amp; mappings...
          </div>
        ) : (
          <div className="space-y-4 text-xs">
            {errorMsg && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-[#334155] mb-1">
                  District (customer: {order.address.district})
                </label>
                <select
                  value={districtId}
                  onChange={(e) => void handleDistrictChange(e.target.value)}
                  className="w-full h-9 px-2.5 rounded-lg border border-[#CBD5E1] bg-white"
                >
                  <option value="">Select District</option>
                  {districts.map((d) => (
                    <option key={d.id} value={String(d.id)}>
                      {d.name} {d.bn_name ? `(${d.bn_name})` : ''}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-[#334155] mb-1">
                  Thana (customer: {order.address.upazila})
                </label>
                <select
                  value={thanaId}
                  onChange={(e) => setThanaId(e.target.value)}
                  className="w-full h-9 px-2.5 rounded-lg border border-[#CBD5E1] bg-white"
                >
                  <option value="">Select Thana</option>
                  {thanas.map((t) => (
                    <option key={t.id} value={String(t.id)}>
                      {t.name} {t.bn_name ? `(${t.bn_name})` : ''}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-2">
              <p className="font-bold text-[#0F172A]">Order Items &amp; Product Mapping</p>
              {items.map((it, idx) => (
                <div
                  key={it.localProductId + idx}
                  className="p-3 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] grid grid-cols-2 sm:grid-cols-4 gap-2.5"
                >
                  <div className="col-span-2 sm:col-span-4 flex justify-between font-semibold text-[#0F172A]">
                    <span>{it.name}</span>
                    <span className="tabular-nums">Qty: {it.quantity}</span>
                  </div>
                  <div>
                    <label className="block text-[11px] text-[#64748B] mb-0.5">Dropbazar ID</label>
                    <input
                      value={it.externalProductId}
                      onChange={(e) => {
                        const next = [...items];
                        next[idx] = { ...next[idx], externalProductId: e.target.value.replace(/\D+/g, '') };
                        setItems(next);
                      }}
                      placeholder="e.g. 1234"
                      className="w-full h-8 px-2 rounded border border-[#CBD5E1] bg-white font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-[#64748B] mb-0.5">Variant Size</label>
                    <input
                      value={it.variantSize}
                      onChange={(e) => {
                        const next = [...items];
                        next[idx] = { ...next[idx], variantSize: e.target.value };
                        setItems(next);
                      }}
                      placeholder="Optional"
                      className="w-full h-8 px-2 rounded border border-[#CBD5E1] bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-[#64748B] mb-0.5">Cost (৳)</label>
                    <input
                      type="number"
                      min={0}
                      value={it.supplierCost}
                      onChange={(e) => {
                        const next = [...items];
                        next[idx] = { ...next[idx], supplierCost: e.target.value };
                        setItems(next);
                      }}
                      placeholder="Optional"
                      className="w-full h-8 px-2 rounded border border-[#CBD5E1] bg-white tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-[#64748B] mb-0.5">Reseller Price (৳)</label>
                    <input
                      type="number"
                      min={1}
                      value={it.resellerPrice}
                      onChange={(e) => {
                        const next = [...items];
                        next[idx] = { ...next[idx], resellerPrice: e.target.value };
                        setItems(next);
                      }}
                      className="w-full h-8 px-2 rounded border border-[#CBD5E1] bg-white tabular-nums font-bold"
                    />
                  </div>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
              <label className="inline-flex items-center gap-2 font-semibold text-[#334155] cursor-pointer">
                <input
                  type="checkbox"
                  checked={advCharge}
                  onChange={(e) => setAdvCharge(e.target.checked)}
                  className="accent-[#1D4ED8]"
                />
                <span>Advance delivery charge collected (`adv_charge=1`)</span>
              </label>
              <div>
                <input
                  value={resellerNote}
                  onChange={(e) => setResellerNote(e.target.value)}
                  placeholder="Reseller note (optional)"
                  className="w-full h-9 px-2.5 rounded-lg border border-[#CBD5E1]"
                />
              </div>
            </div>

            {previewResult && (
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 space-y-1">
                <p className="font-bold flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4" /> Preview Verified
                </p>
                <pre className="text-[11px] font-mono overflow-x-auto max-h-36">
                  {JSON.stringify(previewResult, null, 2)}
                </pre>
              </div>
            )}

            <div className="flex flex-wrap justify-end gap-2 pt-3 border-t border-[#E2E8F0]">
              <button
                type="button"
                onClick={onClose}
                className="h-9 px-4 rounded-lg border border-[#CBD5E1] font-semibold text-[#334155]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => void handlePreview()}
                className="h-9 px-4 rounded-lg border border-[#1D4ED8] text-[#1D4ED8] bg-white hover:bg-[#EFF6FF] font-bold inline-flex items-center gap-1.5 disabled:opacity-60"
              >
                {busyAction === 'preview' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Eye className="w-3.5 h-3.5" />
                )}
                <span>Preview Order</span>
              </button>
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => void handleSubmit()}
                className="h-9 px-4 rounded-lg bg-[#131921] text-white hover:bg-[#232F3E] font-bold inline-flex items-center gap-1.5 disabled:opacity-60"
              >
                {busyAction === 'submit' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Send className="w-3.5 h-3.5" />
                )}
                <span>Confirm &amp; Send Order</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
