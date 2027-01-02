import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  ExternalLink,
  Link2,
  Loader2,
  Pencil,
  Plug,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
import type {
  AdminProduct,
  Category,
  ProductSupplierMappingRecord,
  SupplierConfigRecord,
  SupplierFulfillmentMode,
  VariantSupplierMapping,
} from '../../types/commerce';
import {
  adminFetchProductSupplierMappings,
  adminFetchSuppliers,
  adminSaveProductSupplierMapping,
  adminSaveSupplier,
} from '../../utils/firestoreDb';
import { bdtToPaisa, formatPaisaAsBDT, paisaToBdt } from '../../utils/money';
import {
  getDefaultSuppliers,
  RESELLER_PLATFORM_RULES,
  validateSupplierId,
} from '../../utils/supplierHelpers';
import { DropbazarIntegrationPanel } from './DropbazarIntegrationPanel';

interface AdminSuppliersTabProps {
  products: AdminProduct[];
  categories?: Category[];
  lang: 'en' | 'bn';
  showToast: (message: string, tone?: 'success' | 'error' | 'info') => void;
  onProductsChanged?: () => void;
  onProductImported?: (product: AdminProduct) => void;
  onOpenProductEditor?: (productId: string) => void;
  onOpenArchivedProducts?: () => void;
}

const MODE_LABELS: Record<SupplierFulfillmentMode, string> = {
  manual: 'Manual / In-House',
  assisted_manual: 'Assisted Manual',
  api_pending: 'API Pending Verification',
  api_disabled: 'API Disabled',
};

const CONNECTION_BADGES: Record<
  SupplierConfigRecord['connectionState'],
  { label: string; className: string }
> = {
  manual_ready: {
    label: 'Ready (Manual)',
    className: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  },
  pending_backend_api: {
    label: 'Pending Backend API',
    className: 'bg-amber-50 text-amber-900 border-amber-200',
  },
  not_configured: {
    label: 'Not Configured',
    className: 'bg-slate-100 text-slate-700 border-slate-200',
  },
  disabled: {
    label: 'Inactive',
    className: 'bg-slate-100 text-slate-500 border-slate-200',
  },
};

export const AdminSuppliersTab: React.FC<AdminSuppliersTabProps> = ({
  products,
  categories,
  lang,
  showToast,
  onProductsChanged,
  onProductImported,
  onOpenProductEditor,
  onOpenArchivedProducts,
}) => {
  const [subTab, setSubTab] = useState<'registry' | 'rules' | 'mapping' | 'dropbazar'>('registry');
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [rulesPending, setRulesPending] = useState(false);
  const [suppliers, setSuppliers] = useState<SupplierConfigRecord[]>(() => getDefaultSuppliers());
  const [mappings, setMappings] = useState<ProductSupplierMappingRecord[]>([]);

  // Supplier creation / editing state (strictly non-secret fields)
  const [editingSupplier, setEditingSupplier] = useState<SupplierConfigRecord | null>(null);
  const [supplierDraft, setSupplierDraft] = useState({
    id: '',
    name: '',
    adapterKey: 'manual',
    active: true,
    fulfillmentMode: 'assisted_manual' as SupplierFulfillmentMode,
    supportsCod: true,
    leadTimeDaysMin: 1,
    leadTimeDaysMax: 5,
    website: '',
    notes: '',
  });
  const [showAddSupplier, setShowAddSupplier] = useState(false);

  // Mapping search/filter & edit state
  const [mappingSearch, setMappingSearch] = useState('');
  const [mappingSupplierFilter, setMappingSupplierFilter] = useState<string>('all');
  const [mappingProduct, setMappingProduct] = useState<AdminProduct | null>(null);
  const [mappingDraft, setMappingDraft] = useState<{
    primarySupplierId: string;
    externalProductId: string;
    externalSku: string;
    supplierCostBdt: string;
    costOverrideBdt: string;
    supplierStock: string;
    supplierActive: boolean;
    variantMappings: VariantSupplierMapping[];
  }>({
    primarySupplierId: 'manual',
    externalProductId: '',
    externalSku: '',
    supplierCostBdt: '0',
    costOverrideBdt: '',
    supplierStock: '',
    supplierActive: true,
    variantMappings: [],
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [supRes, mapRes] = await Promise.all([
        adminFetchSuppliers(),
        adminFetchProductSupplierMappings(),
      ]);
      setSuppliers(supRes.suppliers);
      setMappings(mapRes.mappings);
      setRulesPending(supRes.rulesPending || mapRes.rulesPending);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load supplier data.', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const mappingByProductId = useMemo(() => {
    const map = new Map<string, ProductSupplierMappingRecord>();
    for (const m of mappings) map.set(m.localProductId, m);
    return map;
  }, [mappings]);

  const filteredProducts = useMemo(() => {
    const q = mappingSearch.trim().toLowerCase();
    return products.filter((p) => {
      const m = mappingByProductId.get(p.id);
      const effectiveSupplier = m?.primarySupplierId || 'manual';
      if (mappingSupplierFilter === 'unmapped' && m && (m.externalProductId || m.externalSku)) {
        return false;
      }
      if (
        mappingSupplierFilter !== 'all' &&
        mappingSupplierFilter !== 'unmapped' &&
        effectiveSupplier !== mappingSupplierFilter
      ) {
        return false;
      }
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.id.toLowerCase().includes(q) ||
        (m?.externalSku || '').toLowerCase().includes(q) ||
        (m?.externalProductId || '').toLowerCase().includes(q)
      );
    });
  }, [products, mappingByProductId, mappingSearch, mappingSupplierFilter]);

  const openEditSupplier = (s: SupplierConfigRecord) => {
    setShowAddSupplier(false);
    setEditingSupplier(s);
    setSupplierDraft({
      id: s.id,
      name: s.name,
      adapterKey: s.adapterKey,
      active: s.active,
      fulfillmentMode: s.fulfillmentMode,
      supportsCod: s.supportsCod,
      leadTimeDaysMin: s.leadTimeDaysMin,
      leadTimeDaysMax: s.leadTimeDaysMax,
      website: s.website || '',
      notes: s.notes || '',
    });
  };

  const openNewSupplier = () => {
    setEditingSupplier(null);
    setShowAddSupplier(true);
    setSupplierDraft({
      id: '',
      name: '',
      adapterKey: 'manual',
      active: false,
      fulfillmentMode: 'api_pending',
      supportsCod: true,
      leadTimeDaysMin: 2,
      leadTimeDaysMax: 6,
      website: '',
      notes: '',
    });
  };

  const handleSaveSupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const cleanId = validateSupplierId(supplierDraft.id);
      setSavingId(cleanId);
      const saved = await adminSaveSupplier({
        ...supplierDraft,
        id: cleanId,
      });
      setSuppliers((prev) => {
        const exists = prev.some((s) => s.id === saved.id);
        return exists ? prev.map((s) => (s.id === saved.id ? saved : s)) : [...prev, saved];
      });
      setEditingSupplier(null);
      setShowAddSupplier(false);
      setRulesPending(false);
      showToast(`Saved supplier "${saved.name}".`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not save supplier.', 'error');
    } finally {
      setSavingId(null);
    }
  };

  const handleToggleActive = async (s: SupplierConfigRecord) => {
    setSavingId(s.id);
    try {
      const saved = await adminSaveSupplier({
        ...s,
        active: !s.active,
      });
      setSuppliers((prev) => prev.map((item) => (item.id === saved.id ? saved : item)));
      showToast(`${saved.name} marked ${saved.active ? 'active' : 'inactive'}.`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update supplier status.', 'error');
    } finally {
      setSavingId(null);
    }
  };

  const openMappingEditor = (p: AdminProduct) => {
    const existing = mappingByProductId.get(p.id);
    setMappingProduct(p);
    setMappingDraft({
      primarySupplierId: existing?.primarySupplierId || 'manual',
      externalProductId: existing?.externalProductId || '',
      externalSku: existing?.externalSku || p.supplierSku || '',
      supplierCostBdt: existing
        ? String(paisaToBdt(existing.supplierCostPaisa))
        : String(p.supplierCost || 0),
      costOverrideBdt:
        existing && typeof existing.costOverridePaisa === 'number'
          ? String(paisaToBdt(existing.costOverridePaisa))
          : '',
      supplierStock:
        existing && typeof existing.supplierStock === 'number'
          ? String(existing.supplierStock)
          : '',
      supplierActive: existing ? existing.supplierActive : true,
      variantMappings: p.variants.map((v) => {
        const prev = existing?.variantMappings.find((vm) => vm.localVariantId === v.id);
        return {
          localVariantId: v.id,
          localVariantLabel: v.label,
          externalVariantId: prev?.externalVariantId || '',
          externalSku: prev?.externalSku || '',
          ...(prev?.supplierCostPaisaOverride !== undefined
            ? { supplierCostPaisaOverride: prev.supplierCostPaisaOverride }
            : {}),
        };
      }),
    });
  };

  const handleSaveMapping = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mappingProduct) return;
    setSavingId(mappingProduct.id);
    try {
      const supplierCostPaisa = bdtToPaisa(Math.max(0, Number(mappingDraft.supplierCostBdt || 0)));
      const costOverridePaisa = mappingDraft.costOverrideBdt.trim()
        ? bdtToPaisa(Math.max(0, Number(mappingDraft.costOverrideBdt)))
        : undefined;
      const supplierStock = mappingDraft.supplierStock.trim()
        ? Math.max(0, Math.round(Number(mappingDraft.supplierStock)))
        : undefined;
      const saved = await adminSaveProductSupplierMapping({
        localProductId: mappingProduct.id,
        primarySupplierId: mappingDraft.primarySupplierId,
        externalProductId: mappingDraft.externalProductId.trim() || undefined,
        externalSku: mappingDraft.externalSku.trim() || undefined,
        supplierCostPaisa,
        costOverridePaisa,
        ...(supplierStock !== undefined ? { supplierStock } : {}),
        supplierActive: mappingDraft.supplierActive,
        variantMappings: mappingDraft.variantMappings,
      });
      setMappings((prev) => {
        const exists = prev.some((m) => m.localProductId === saved.localProductId);
        return exists
          ? prev.map((m) => (m.localProductId === saved.localProductId ? saved : m))
          : [...prev, saved];
      });
      setMappingProduct(null);
      setRulesPending(false);
      showToast(`Saved private supplier mapping for "${mappingProduct.name}".`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not save product mapping.', 'error');
    } finally {
      setSavingId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-2xl border border-[#E2E8F0] p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold text-[#0F172A] flex items-center gap-2">
              <Plug className="w-5 h-5 text-[#1D4ED8]" />
              <span>
                {lang === 'bn' ? 'মাল্টি-সাপ্লায়ার ম্যানেজমেন্ট' : 'Multi-Supplier Management'}
              </span>
            </h2>
            <p className="text-xs text-[#64748B] mt-1 max-w-2xl leading-relaxed">
              {lang === 'bn'
                ? 'একই স্টোরে ৫–৬টি রিসেলার/ড্রপশিপিং প্ল্যাটফর্ম (DropbazarBD, ShopeMart, ResellKori, AmarDeal, BD Dropshipping ও নিজস্ব স্টক) পরিচালনা করুন। কোনো API key বা পাসওয়ার্ড ব্রাউজারে সংরক্ষণ করা হয় না।'
                : 'Manage 5–6 reseller/dropshipping platforms (DropbazarBD, ShopeMart, ResellKori, AmarDeal, BD Dropshipping, and In-House Stock) from one hub. No API keys or secrets are stored in browser code or Firestore.'}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void loadData()}
              className="h-9 px-3 rounded-lg border border-[#CBD5E1] bg-white text-xs font-semibold text-[#334155] hover:bg-[#F8FAFC] inline-flex items-center gap-1.5"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>{lang === 'bn' ? 'রিফ্রেশ' : 'Refresh'}</span>
            </button>
            <button
              type="button"
              onClick={openNewSupplier}
              className="h-9 px-3.5 rounded-lg bg-[#131921] text-white text-xs font-bold hover:bg-[#232F3E] inline-flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{lang === 'bn' ? 'নতুন সাপ্লায়ার' : 'Add Supplier'}</span>
            </button>
          </div>
        </div>

        <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
          <ShieldCheck className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
          <div className="space-y-0.5 leading-relaxed">
            <p className="font-bold">
              {lang === 'bn'
                ? 'নিরাপদ মাল্টি-রিসেলার ফুলফিলমেন্ট মোড'
                : 'Safe Multi-Reseller Fulfillment Mode'}
            </p>
            <p>
              {lang === 'bn'
                ? 'যেসব প্ল্যাটফর্মের অফিসিয়াল সার্ভার-সাইড API নেই, সেগুলো ম্যানুয়াল/অ্যাসিস্টেড মোডে কাজ করবে। অর্ডার ট্যাব থেকে এক ক্লিকে কপি করে সংশ্লিষ্ট রিসেলার প্যানেলে সাবমিট করা যাবে।'
                : 'Platforms without verified server-side API credentials stay in Assisted Manual mode. Use one-click Copy Supplier Order in the Orders tab to paste orders into any reseller panel.'}
            </p>
          </div>
        </div>

        {rulesPending && (
          <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-[#EFF6FF] border border-[#BFDBFE] text-xs text-[#0B1F3A]">
            <AlertTriangle className="w-4 h-4 text-[#1D4ED8] shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              {lang === 'bn' ? (
                <>
                  এখন ডিফল্ট লোকাল সাপ্লায়ার প্রোফাইল দেখানো হচ্ছে কারণ{' '}
                  <code className="font-mono">suppliers</code> /{' '}
                  <code className="font-mono">productSupplierMappings</code> কালেকশনের{' '}
                  <code className="font-mono">firestore.rules</code> এখনো পাবলিশ হয়নি।
                </>
              ) : (
                <>
                  Showing default local supplier definitions because Firestore rules for{' '}
                  <code className="font-mono">suppliers</code> /{' '}
                  <code className="font-mono">productSupplierMappings</code> have not been published yet.
                  Review and publish <code className="font-mono">PROPOSED_commerce_batch01_firestore.rules</code>{' '}
                  when ready to persist changes live.
                </>
              )}
            </p>
          </div>
        )}

        <div className="flex flex-wrap gap-2 border-b border-[#E2E8F0] pb-3">
          <button
            type="button"
            onClick={() => setSubTab('registry')}
            className={`h-9 px-4 rounded-lg text-xs font-bold border transition-colors ${
              subTab === 'registry'
                ? 'bg-[#131921] text-white border-[#131921]'
                : 'bg-white text-[#475569] border-[#CBD5E1] hover:bg-[#F8FAFC]'
            }`}
          >
            {lang === 'bn' ? `সাপ্লায়ার তালিকা (${suppliers.length})` : `Suppliers (${suppliers.length})`}
          </button>
          <button
            type="button"
            onClick={() => setSubTab('rules')}
            className={`h-9 px-4 rounded-lg text-xs font-bold border transition-colors inline-flex items-center gap-1.5 ${
              subTab === 'rules'
                ? 'bg-[#0F766E] text-white border-[#0F766E]'
                : 'bg-white text-[#475569] border-[#CBD5E1] hover:bg-[#F8FAFC]'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>
              {lang === 'bn'
                ? `প্ল্যাটফর্মের নিয়ম ও তুলনা (${RESELLER_PLATFORM_RULES.length})`
                : `Platform Rules (${RESELLER_PLATFORM_RULES.length})`}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('mapping')}
            className={`h-9 px-4 rounded-lg text-xs font-bold border transition-colors inline-flex items-center gap-1.5 ${
              subTab === 'mapping'
                ? 'bg-[#131921] text-white border-[#131921]'
                : 'bg-white text-[#475569] border-[#CBD5E1] hover:bg-[#F8FAFC]'
            }`}
          >
            <Link2 className="w-3.5 h-3.5" />
            <span>
              {lang === 'bn'
                ? `প্রোডাক্ট ম্যাপিং (${mappings.length}/${products.length})`
                : `Product Mapping (${mappings.length}/${products.length})`}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('dropbazar')}
            className={`h-9 px-4 rounded-lg text-xs font-bold border transition-colors inline-flex items-center gap-1.5 ${
              subTab === 'dropbazar'
                ? 'bg-[#1D4ED8] text-white border-[#1D4ED8]'
                : 'bg-white text-[#475569] border-[#CBD5E1] hover:bg-[#F8FAFC]'
            }`}
          >
            <Plug className="w-3.5 h-3.5" />
            <span>{lang === 'bn' ? 'DropbazarBD API প্যানেল' : 'DropbazarBD API'}</span>
          </button>
        </div>

        {subTab === 'dropbazar' ? (
          <DropbazarIntegrationPanel
            products={products}
            categories={categories}
            mappings={mappings}
            lang={lang}
            showToast={showToast}
            onDataChanged={() => void loadData()}
            onMappingSaved={(saved) => {
              setMappings((prev) => {
                const exists = prev.some((m) => m.localProductId === saved.localProductId);
                return exists
                  ? prev.map((m) => (m.localProductId === saved.localProductId ? saved : m))
                  : [...prev, saved];
              });
            }}
            onProductImported={onProductImported}
            onProductsChanged={onProductsChanged}
            onOpenProductEditor={onOpenProductEditor}
            onOpenArchivedProducts={onOpenArchivedProducts}
          />
        ) : subTab === 'rules' ? (
          <div className="space-y-4">
            <div className="rounded-2xl border border-[#CCFBF1] bg-[#F0FDFA] p-4 space-y-2 text-xs text-[#134E4A]">
              <p className="font-bold text-sm">
                {lang === 'bn'
                  ? 'একাধিক রিসেলার প্ল্যাটফর্ম চালানোর সেরা নিয়ম (ইউনিফাইড পলিসি)'
                  : 'Recommended Unified Policy for Multi-Reseller Operations'}
              </p>
              <ul className="list-disc pl-5 space-y-1 leading-relaxed">
                <li>
                  {lang === 'bn'
                    ? 'সর্বোচ্চ কুরিয়ার রেট বিবেচনায় কাস্টমার-ফেসিং ডেলিভারি চার্জ নির্ধারণ করুন (ঢাকা ৳70–80, ঢাকার বাইরে ৳130–150), যাতে কোনো প্ল্যাটফর্ম থেকেই লস না হয়।'
                    : 'Set customer delivery rates to cover your highest active source (Dhaka ৳70–80, Outside ৳130–150) to avoid negative shipping margin.'}
                </li>
                <li>
                  {lang === 'bn'
                    ? 'ঢাকার ভেতরে পূর্ণ ক্যাশ অন ডেলিভারি (৳0 অগ্রিম) এবং ঢাকার বাইরে বা ৳2,500+ অর্ডারে অপশনাল অগ্রিম ডেলিভারি চার্জ অফার করুন।'
                    : 'Offer Full COD (৳0 now) by default and optional Advance Delivery Charge payment especially for Outside Dhaka or high-value orders (৳2,500+).'}
                </li>
                <li>
                  {lang === 'bn'
                    ? 'প্রতিটি প্রোডাক্টে সঠিক সাপ্লায়ার সোর্স ও পাইকারি খরচ (supplierCost) সেট রাখুন এবং কাস্টমারকে আনবক্সিং ভিডিও রাখার নিয়ম জানান।'
                    : 'Always map each product to its source supplier with accurate supplierCost, and clearly ask buyers to keep an unboxing video for 24–72h defect claims.'}
                </li>
              </ul>
              <p className="text-[11px] text-[#0F766E] pt-1">
                {lang === 'bn'
                  ? 'নোট: নিচের তথ্যগুলো বাংলাদেশের প্রচলিত রিসেলার/ড্রপশিপিং গাইডলাইন অনুযায়ী প্রস্তুত। চূড়ান্ত ফি, মেম্বারশিপ ও রিটার্ন শর্ত নিজ নিজ প্ল্যাটফর্মের অ্যাকাউন্ট থেকে যাচাই করে নিন।'
                  : 'Note: Figures below reflect typical Bangladesh reseller platform guidelines. Always confirm current fees, payout cycles, and T&C inside each platform panel.'}
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {RESELLER_PLATFORM_RULES.map((rule) => (
                <div
                  key={rule.id}
                  className="rounded-2xl border border-[#E2E8F0] bg-white p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-extrabold text-[#0F172A] flex items-center gap-2">
                        <span>{rule.name}</span>
                        {rule.website && /^https:\/\//i.test(rule.website.trim()) && (
                          <a
                            href={rule.website.trim()}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-[#1D4ED8] hover:underline"
                            title={rule.website.trim()}
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        )}
                      </h3>
                      <p className="text-[11px] text-[#64748B] mt-0.5">{rule.deliveryTime}</p>
                    </div>
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full border whitespace-nowrap ${
                        rule.integrationMode === 'api_assisted'
                          ? 'bg-blue-50 text-blue-800 border-blue-200'
                          : rule.integrationMode === 'in_house'
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                            : 'bg-slate-100 text-slate-700 border-slate-200'
                      }`}
                    >
                      {rule.integrationMode === 'api_assisted'
                        ? lang === 'bn'
                          ? 'API + ম্যানুয়াল'
                          : 'API + Manual'
                        : rule.integrationMode === 'in_house'
                          ? lang === 'bn'
                            ? 'নিজস্ব স্টক'
                            : 'In-House'
                          : lang === 'bn'
                            ? 'ম্যানুয়াল অ্যাসিস্টেড'
                            : 'Assisted Manual'}
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-2 text-[11px]">
                    <div className="rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] p-2">
                      <span className="text-[#64748B] block">
                        {lang === 'bn' ? 'ঢাকার ভেতরে' : 'Inside Dhaka'}
                      </span>
                      <span className="font-bold text-[#0F172A] tabular-nums">{rule.insideDhakaFee}</span>
                    </div>
                    <div className="rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] p-2">
                      <span className="text-[#64748B] block">
                        {lang === 'bn' ? 'ঢাকার বাইরে' : 'Outside Dhaka'}
                      </span>
                      <span className="font-bold text-[#0F172A] tabular-nums">{rule.outsideDhakaFee}</span>
                    </div>
                    <div className="rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] p-2">
                      <span className="text-[#64748B] block">COD Fee</span>
                      <span className="font-bold text-[#0F172A]">{rule.codFeeRule}</span>
                    </div>
                  </div>

                  <div className="space-y-1.5 text-xs text-[#334155] leading-relaxed">
                    <p>
                      <strong className="text-[#0F172A]">
                        {lang === 'bn' ? 'অগ্রিম ডেলিভারি:' : 'Advance Delivery:'}
                      </strong>{' '}
                      {lang === 'bn' ? rule.advanceDeliveryRuleBn : rule.advanceDeliveryRuleEn}
                    </p>
                    <p>
                      <strong className="text-[#0F172A]">
                        {lang === 'bn' ? 'রিটার্ন / RTO:' : 'Return / RTO:'}
                      </strong>{' '}
                      {lang === 'bn' ? rule.returnRtoRuleBn : rule.returnRtoRuleEn}
                    </p>
                    <p>
                      <strong className="text-[#0F172A]">
                        {lang === 'bn' ? 'আনবক্সিং প্রমাণ:' : 'Unboxing Proof:'}
                      </strong>{' '}
                      {lang === 'bn' ? rule.unboxingRuleBn : rule.unboxingRuleEn}
                    </p>
                    <p>
                      <strong className="text-[#0F172A]">
                        {lang === 'bn' ? 'পেআউট নিয়ম:' : 'Payout:'}
                      </strong>{' '}
                      {lang === 'bn' ? rule.payoutRuleBn : rule.payoutRuleEn}
                    </p>
                  </div>

                  <p className="text-[11px] text-[#64748B] pt-2 border-t border-[#F1F5F9]">
                    {lang === 'bn' ? rule.notesBn : rule.notesEn}
                  </p>
                </div>
              ))}
            </div>
          </div>
        ) : loading ? (
          <div className="py-10 flex items-center justify-center gap-2 text-xs text-[#64748B]">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>{lang === 'bn' ? 'সাপ্লায়ার তালিকা লোড হচ্ছে...' : 'Loading supplier registry...'}</span>
          </div>
        ) : subTab === 'registry' ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {suppliers.map((s) => {
              const badge = CONNECTION_BADGES[s.connectionState];
              return (
                <div
                  key={s.id}
                  className="border border-[#E2E8F0] rounded-2xl p-4 flex flex-col justify-between gap-3 bg-[#F8FAFC]/60"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-bold text-[#0F172A]">{s.name}</h3>
                        <p className="text-[11px] font-mono text-[#64748B]">
                          id: {s.id} · adapter: {s.adapterKey}
                        </p>
                      </div>
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full border whitespace-nowrap ${badge.className}`}
                      >
                        {badge.label}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-[11px] text-[#334155]">
                      <div className="bg-white border border-[#E2E8F0] rounded-lg px-2.5 py-1.5">
                        <span className="text-[#64748B] block">Mode</span>
                        <span className="font-semibold">{MODE_LABELS[s.fulfillmentMode]}</span>
                      </div>
                      <div className="bg-white border border-[#E2E8F0] rounded-lg px-2.5 py-1.5">
                        <span className="text-[#64748B] block">COD &amp; Lead Time</span>
                        <span className="font-semibold">
                          {s.supportsCod ? 'COD Yes' : 'COD No'} · {s.leadTimeDaysMin}–{s.leadTimeDaysMax}d
                        </span>
                      </div>
                    </div>

                    {s.notes && (
                      <p className="text-xs text-[#475569] leading-relaxed">{s.notes}</p>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#E2E8F0]">
                    <button
                      type="button"
                      disabled={savingId === s.id}
                      onClick={() => void handleToggleActive(s)}
                      className={`h-8 px-3 rounded-lg text-xs font-bold border transition-colors ${
                        s.active
                          ? 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
                          : 'bg-white text-[#475569] border-[#CBD5E1] hover:bg-[#F1F5F9]'
                      }`}
                    >
                      {s.active ? (
                        <span className="inline-flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5" /> Active
                        </span>
                      ) : (
                        'Inactive'
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditSupplier(s)}
                      className="h-8 px-3 rounded-lg border border-[#CBD5E1] bg-white text-xs font-semibold text-[#0F172A] hover:bg-[#F8FAFC] inline-flex items-center gap-1.5"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      <span>Configure</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2.5">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="w-4 h-4 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  value={mappingSearch}
                  onChange={(e) => setMappingSearch(e.target.value)}
                  placeholder="Search product name, SKU, or external ID..."
                  className="w-full h-9 pl-9 pr-3 rounded-lg border border-[#CBD5E1] text-xs"
                />
              </div>
              <select
                value={mappingSupplierFilter}
                onChange={(e) => setMappingSupplierFilter(e.target.value)}
                className="h-9 px-3 rounded-lg border border-[#CBD5E1] text-xs bg-white"
              >
                <option value="all">All Suppliers</option>
                <option value="unmapped">Unmapped Only</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>

            {filteredProducts.length === 0 ? (
              <p className="text-xs text-[#64748B] py-6 text-center">
                No products match your supplier filter.
              </p>
            ) : (
              <div className="overflow-x-auto border border-[#E2E8F0] rounded-xl">
                <table className="w-full text-left text-xs min-w-[680px]">
                  <thead className="bg-[#F8FAFC] text-[#475569] border-b border-[#E2E8F0]">
                    <tr>
                      <th className="px-3.5 py-2.5 font-semibold">Product</th>
                      <th className="px-3.5 py-2.5 font-semibold">Primary Supplier</th>
                      <th className="px-3.5 py-2.5 font-semibold">External ID / SKU</th>
                      <th className="px-3.5 py-2.5 font-semibold">Private Cost</th>
                      <th className="px-3.5 py-2.5 font-semibold">Supplier Stock</th>
                      <th className="px-3.5 py-2.5 font-semibold">Sync State</th>
                      <th className="px-3.5 py-2.5 font-semibold text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F1F5F9]">
                    {filteredProducts.map((p) => {
                      const m = mappingByProductId.get(p.id);
                      const supplierId = m?.primarySupplierId || 'manual';
                      const costDisplay = m
                        ? formatPaisaAsBDT(m.costOverridePaisa ?? m.supplierCostPaisa)
                        : p.supplierCost > 0
                        ? `৳${p.supplierCost} (legacy)`
                        : 'Missing';
                      return (
                        <tr key={p.id} className="hover:bg-[#F8FAFC]/60">
                          <td className="px-3.5 py-3">
                            <p className="font-semibold text-[#0F172A]">{p.name}</p>
                            <p className="font-mono text-[11px] text-[#64748B]">{p.sku}</p>
                          </td>
                          <td className="px-3.5 py-3 font-mono text-[11px] text-[#334155]">
                            {supplierId}
                          </td>
                          <td className="px-3.5 py-3 font-mono text-[11px] text-[#475569]">
                            {m?.externalProductId || m?.externalSku ? (
                              <span>
                                {[m.externalProductId, m.externalSku].filter(Boolean).join(' / ')}
                              </span>
                            ) : (
                              <span className="text-[#94A3B8]">Unmapped</span>
                            )}
                          </td>
                          <td className="px-3.5 py-3 tabular-nums font-semibold">
                            <span className={costDisplay === 'Missing' ? 'text-amber-700' : 'text-[#0F172A]'}>
                              {costDisplay}
                            </span>
                          </td>
                          <td className="px-3.5 py-3 tabular-nums text-[#334155]">
                            {typeof m?.supplierStock === 'number' ? m.supplierStock : '—'}
                          </td>
                          <td className="px-3.5 py-3">
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200">
                              {m?.syncStatus || 'manual'}
                            </span>
                          </td>
                          <td className="px-3.5 py-3 text-right">
                            <button
                              type="button"
                              onClick={() => openMappingEditor(p)}
                              className="h-8 px-3 rounded-lg border border-[#CBD5E1] bg-white text-xs font-semibold text-[#0F172A] hover:bg-[#F1F5F9]"
                            >
                              Map
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Add / Edit Supplier Drawer Form (Zero Secret Fields) */}
      {(editingSupplier || showAddSupplier) && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveSupplier}
            className="bg-white rounded-2xl border border-[#E2E8F0] w-full max-w-lg p-6 space-y-4 shadow-xl max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-[#0F172A]">
                {editingSupplier ? `Configure ${editingSupplier.name}` : 'Add Supplier Definition'}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setEditingSupplier(null);
                  setShowAddSupplier(false);
                }}
                className="p-1.5 rounded-lg hover:bg-[#F1F5F9] text-[#475569]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-semibold text-[#334155] mb-1">Supplier ID</label>
                <input
                  required
                  disabled={Boolean(editingSupplier)}
                  value={supplierDraft.id}
                  onChange={(e) => setSupplierDraft((d) => ({ ...d, id: e.target.value.toLowerCase() }))}
                  placeholder="e.g. local-dhaka"
                  className="w-full h-9 px-3 rounded-lg border border-[#CBD5E1] font-mono disabled:bg-[#F1F5F9]"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#334155] mb-1">Adapter Key</label>
                <select
                  value={supplierDraft.adapterKey}
                  onChange={(e) => setSupplierDraft((d) => ({ ...d, adapterKey: e.target.value }))}
                  className="w-full h-9 px-3 rounded-lg border border-[#CBD5E1] bg-white"
                >
                  <option value="manual">manual</option>
                  <option value="dropbazarbd">dropbazarbd</option>
                  <option value="shopemart">shopemart</option>
                  <option value="resellkori">resellkori</option>
                  <option value="amardeal">amardeal</option>
                  <option value="bddropshipping">bddropshipping</option>
                  <option value="custom">custom</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block font-semibold text-[#334155] mb-1">Display Name</label>
                <input
                  required
                  value={supplierDraft.name}
                  onChange={(e) => setSupplierDraft((d) => ({ ...d, name: e.target.value }))}
                  className="w-full h-9 px-3 rounded-lg border border-[#CBD5E1]"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#334155] mb-1">Fulfillment Mode</label>
                <select
                  value={supplierDraft.fulfillmentMode}
                  onChange={(e) =>
                    setSupplierDraft((d) => ({
                      ...d,
                      fulfillmentMode: e.target.value as SupplierFulfillmentMode,
                    }))
                  }
                  className="w-full h-9 px-3 rounded-lg border border-[#CBD5E1] bg-white"
                >
                  <option value="manual">Manual / In-House</option>
                  <option value="assisted_manual">Assisted Manual</option>
                  <option value="api_pending">API Pending Verification</option>
                  <option value="api_disabled">API Disabled</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-[#334155] mb-1">Lead Time (Days)</label>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min={0}
                    max={60}
                    value={supplierDraft.leadTimeDaysMin}
                    onChange={(e) =>
                      setSupplierDraft((d) => ({ ...d, leadTimeDaysMin: Number(e.target.value) }))
                    }
                    className="w-full h-9 px-2.5 rounded-lg border border-[#CBD5E1]"
                  />
                  <span>–</span>
                  <input
                    type="number"
                    min={0}
                    max={90}
                    value={supplierDraft.leadTimeDaysMax}
                    onChange={(e) =>
                      setSupplierDraft((d) => ({ ...d, leadTimeDaysMax: Number(e.target.value) }))
                    }
                    className="w-full h-9 px-2.5 rounded-lg border border-[#CBD5E1]"
                  />
                </div>
              </div>
              <div className="sm:col-span-2">
                <label className="block font-semibold text-[#334155] mb-1">
                  Website (optional, https:// only)
                </label>
                <input
                  value={supplierDraft.website}
                  onChange={(e) => setSupplierDraft((d) => ({ ...d, website: e.target.value }))}
                  placeholder="https://..."
                  className="w-full h-9 px-3 rounded-lg border border-[#CBD5E1]"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-semibold text-[#334155] mb-1">Internal Admin Notes</label>
                <textarea
                  rows={3}
                  value={supplierDraft.notes}
                  onChange={(e) => setSupplierDraft((d) => ({ ...d, notes: e.target.value }))}
                  placeholder="Do not enter API keys, passwords, or secrets here."
                  className="w-full p-2.5 rounded-lg border border-[#CBD5E1]"
                />
              </div>
              <label className="inline-flex items-center gap-2 font-semibold text-[#334155] cursor-pointer">
                <input
                  type="checkbox"
                  checked={supplierDraft.active}
                  onChange={(e) => setSupplierDraft((d) => ({ ...d, active: e.target.checked }))}
                  className="accent-[#1D4ED8]"
                />
                <span>Supplier Active</span>
              </label>
              <label className="inline-flex items-center gap-2 font-semibold text-[#334155] cursor-pointer">
                <input
                  type="checkbox"
                  checked={supplierDraft.supportsCod}
                  onChange={(e) => setSupplierDraft((d) => ({ ...d, supportsCod: e.target.checked }))}
                  className="accent-[#1D4ED8]"
                />
                <span>Supports Cash on Delivery</span>
              </label>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-[#E2E8F0]">
              <button
                type="button"
                onClick={() => {
                  setEditingSupplier(null);
                  setShowAddSupplier(false);
                }}
                className="h-9 px-4 rounded-lg border border-[#CBD5E1] text-xs font-semibold text-[#334155]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={Boolean(savingId)}
                className="h-9 px-4 rounded-lg bg-[#131921] text-white text-xs font-bold hover:bg-[#232F3E] disabled:opacity-60"
              >
                {savingId ? 'Saving...' : 'Save Supplier'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Product Mapping Editor Modal */}
      {mappingProduct && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveMapping}
            className="bg-white rounded-2xl border border-[#E2E8F0] w-full max-w-xl p-6 space-y-4 shadow-xl max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-display text-base font-bold text-[#0F172A]">
                  Private Supplier Mapping
                </h3>
                <p className="text-xs text-[#64748B]">
                  {mappingProduct.name} · <code className="font-mono">{mappingProduct.sku}</code>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMappingProduct(null)}
                className="p-1.5 rounded-lg hover:bg-[#F1F5F9] text-[#475569]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="sm:col-span-2">
                <label className="block font-semibold text-[#334155] mb-1">Primary Supplier</label>
                <select
                  value={mappingDraft.primarySupplierId}
                  onChange={(e) =>
                    setMappingDraft((d) => ({ ...d, primarySupplierId: e.target.value }))
                  }
                  className="w-full h-9 px-3 rounded-lg border border-[#CBD5E1] bg-white"
                >
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.id})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-[#334155] mb-1">External Product ID</label>
                <input
                  value={mappingDraft.externalProductId}
                  onChange={(e) =>
                    setMappingDraft((d) => ({ ...d, externalProductId: e.target.value }))
                  }
                  placeholder="Optional supplier ID"
                  className="w-full h-9 px-3 rounded-lg border border-[#CBD5E1] font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#334155] mb-1">External SKU</label>
                <input
                  value={mappingDraft.externalSku}
                  onChange={(e) => setMappingDraft((d) => ({ ...d, externalSku: e.target.value }))}
                  placeholder="Optional supplier SKU"
                  className="w-full h-9 px-3 rounded-lg border border-[#CBD5E1] font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#334155] mb-1">
                  Private Supplier Cost (৳ BDT)
                </label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={mappingDraft.supplierCostBdt}
                  onChange={(e) =>
                    setMappingDraft((d) => ({ ...d, supplierCostBdt: e.target.value }))
                  }
                  className="w-full h-9 px-3 rounded-lg border border-[#CBD5E1]"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#334155] mb-1">
                  Optional Cost Override (৳ BDT)
                </label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={mappingDraft.costOverrideBdt}
                  onChange={(e) =>
                    setMappingDraft((d) => ({ ...d, costOverrideBdt: e.target.value }))
                  }
                  placeholder="Leave blank to use base cost"
                  className="w-full h-9 px-3 rounded-lg border border-[#CBD5E1]"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-semibold text-[#334155] mb-1">
                  Supplier Stock (optional manual snapshot)
                </label>
                <input
                  type="number"
                  min={0}
                  step={1}
                  value={mappingDraft.supplierStock}
                  onChange={(e) =>
                    setMappingDraft((d) => ({ ...d, supplierStock: e.target.value }))
                  }
                  placeholder="Leave blank if unknown"
                  className="w-full h-9 px-3 rounded-lg border border-[#CBD5E1] tabular-nums"
                />
              </div>
            </div>

            {mappingDraft.variantMappings.length > 0 && (
              <div className="space-y-2 border-t border-[#E2E8F0] pt-3">
                <p className="text-xs font-bold text-[#0F172A]">Variant Mappings</p>
                {mappingDraft.variantMappings.map((vm, idx) => (
                  <div
                    key={vm.localVariantId}
                    className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs items-center bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg p-2.5"
                  >
                    <span className="font-semibold text-[#334155]">{vm.localVariantLabel}</span>
                    <input
                      value={vm.externalVariantId || ''}
                      onChange={(e) => {
                        const next = [...mappingDraft.variantMappings];
                        next[idx] = { ...next[idx], externalVariantId: e.target.value };
                        setMappingDraft((d) => ({ ...d, variantMappings: next }));
                      }}
                      placeholder="External Variant ID"
                      className="h-8 px-2.5 rounded border border-[#CBD5E1] font-mono bg-white"
                    />
                    <input
                      value={vm.externalSku || ''}
                      onChange={(e) => {
                        const next = [...mappingDraft.variantMappings];
                        next[idx] = { ...next[idx], externalSku: e.target.value };
                        setMappingDraft((d) => ({ ...d, variantMappings: next }));
                      }}
                      placeholder="External SKU"
                      className="h-8 px-2.5 rounded border border-[#CBD5E1] font-mono bg-white"
                    />
                  </div>
                ))}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl p-3">
              <label className="inline-flex items-center gap-2 font-semibold text-[#334155] cursor-pointer">
                <input
                  type="checkbox"
                  checked={mappingDraft.supplierActive}
                  onChange={(e) =>
                    setMappingDraft((d) => ({ ...d, supplierActive: e.target.checked }))
                  }
                  className="accent-[#1D4ED8]"
                />
                <span>Mapping Active</span>
              </label>
              <span className="text-[11px] text-[#64748B]">
                Auto stock &amp; price sync remain <strong>disabled</strong> by default.
              </span>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-[#E2E8F0]">
              <button
                type="button"
                onClick={() => setMappingProduct(null)}
                className="h-9 px-4 rounded-lg border border-[#CBD5E1] text-xs font-semibold text-[#334155]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingId === mappingProduct.id}
                className="h-9 px-4 rounded-lg bg-[#131921] text-white text-xs font-bold hover:bg-[#232F3E] disabled:opacity-60"
              >
                {savingId === mappingProduct.id ? 'Saving...' : 'Save Private Mapping'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
