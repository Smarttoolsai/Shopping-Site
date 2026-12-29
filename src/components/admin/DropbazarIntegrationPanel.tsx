import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  ExternalLink,
  Link2,
  Loader2,
  MapPin,
  PackagePlus,
  Pencil,
  RefreshCw,
  Search,
  ShieldCheck,
  ShoppingBag,
  Wallet,
  Zap,
} from 'lucide-react';
import type { AdminProduct, Category, ProductSupplierMappingRecord } from '../../types/commerce';
import {
  dropbazarClient,
  type DropbazarCategoryDto,
  type DropbazarDistrictDto,
  type DropbazarOrderDto,
  type DropbazarPostDto,
  type DropbazarProductDto,
  type DropbazarStatusResponse,
  type DropbazarThanaDto,
  type DropbazarWalletDto,
} from '../../utils/dropbazarClient';
import { adminSaveProduct, adminSaveProductSupplierMapping } from '../../utils/firestoreDb';
import { bdtToPaisa } from '../../utils/money';
import { suggestProductCategory } from '../../utils/autoCategorizer';
import { toCustomerSafeError } from '../../utils/authErrors';

interface DropbazarIntegrationPanelProps {
  products: AdminProduct[];
  categories?: Category[];
  mappings: ProductSupplierMappingRecord[];
  lang: 'en' | 'bn';
  showToast: (message: string, tone?: 'success' | 'error' | 'info') => void;
  onDataChanged: () => void;
  onProductsChanged?: () => void;
  onOpenProductEditor?: (productId: string) => void;
  onOpenArchivedProducts?: () => void;
}

type InnerView = 'overview' | 'catalog' | 'orders' | 'locations';

export const DropbazarIntegrationPanel: React.FC<DropbazarIntegrationPanelProps> = ({
  products,
  categories: storeCategories,
  mappings,
  lang,
  showToast,
  onDataChanged,
  onProductsChanged,
  onOpenProductEditor,
  onOpenArchivedProducts,
}) => {
  const [innerView, setInnerView] = useState<InnerView>('overview');
  const [statusLoading, setStatusLoading] = useState(true);
  const [status, setStatus] = useState<DropbazarStatusResponse | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);

  const [wallet, setWallet] = useState<DropbazarWalletDto | null>(null);
  const [walletLoading, setWalletLoading] = useState(false);

  // Catalog state
  const [categories, setCategories] = useState<DropbazarCategoryDto[]>([]);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('');
  const [catalogSearch, setCatalogSearch] = useState('');
  const [showPostsMode, setShowPostsMode] = useState(false);
  const [boostOnly, setBoostOnly] = useState(false);
  const [catalogProducts, setCatalogProducts] = useState<DropbazarProductDto[]>([]);
  const [catalogPage, setCatalogPage] = useState(1);
  const [catalogMeta, setCatalogMeta] = useState<{
    current_page?: number;
    last_page?: number;
    total?: number;
    per_page?: number;
    has_more?: boolean;
  } | null>(null);
  const [posts, setPosts] = useState<DropbazarPostDto[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [busyProductId, setBusyProductId] = useState<number | null>(null);
  const [linkingProduct, setLinkingProduct] = useState<DropbazarProductDto | null>(null);
  const [linkTargetLocalId, setLinkTargetLocalId] = useState('');

  // Orders state
  const [orders, setOrders] = useState<DropbazarOrderDto[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [orderSearch, setOrderSearch] = useState('');

  // Locations state
  const [districts, setDistricts] = useState<DropbazarDistrictDto[]>([]);
  const [selectedDistrictId, setSelectedDistrictId] = useState<string>('');
  const [thanas, setThanas] = useState<DropbazarThanaDto[]>([]);
  const [locationsLoading, setLocationsLoading] = useState(false);

  const webhookUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/api/webhooks/dropshipping/dropbazar`
      : 'https://www.bazarmartbd.com/api/webhooks/dropshipping/dropbazar';

  const loadStatusAndWallet = useCallback(async () => {
    setStatusLoading(true);
    setStatusError(null);
    try {
      const s = await dropbazarClient.getStatus();
      setStatus(s);
      if (s.configured) {
        setWalletLoading(true);
        try {
          const w = await dropbazarClient.getWallet();
          setWallet(w.wallet);
        } catch (err) {
          showToast(
            err instanceof Error ? err.message : 'Could not fetch DropbazarBD wallet balance.',
            'error'
          );
        } finally {
          setWalletLoading(false);
        }
      }
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : 'Failed to check DropbazarBD status.');
    } finally {
      setStatusLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    void loadStatusAndWallet();
  }, [loadStatusAndWallet]);

  const loadCatalog = useCallback(
    async (opts?: { page?: number; append?: boolean; categoryIdOverride?: string }) => {
      const targetPage = Math.max(1, opts?.page ?? 1);
      const isAppend = Boolean(opts?.append && targetPage > 1);
      const activeCategoryId =
        opts?.categoryIdOverride !== undefined ? opts.categoryIdOverride : selectedCategoryId;

      if (isAppend) {
        setLoadingMore(true);
      } else {
        setCatalogLoading(true);
      }
      try {
        if (showPostsMode) {
          const res = await dropbazarClient.getPosts({ boost: boostOnly, page: targetPage, per_page: 30 });
          setPosts((prev) => (isAppend ? [...prev, ...res.posts] : res.posts));
          setCatalogPage(targetPage);
          setCatalogMeta({
            current_page: targetPage,
            per_page: 30,
            has_more: res.posts.length >= 30,
          });
        } else {
          const [prodRes, catRes] = await Promise.all([
            dropbazarClient.getProducts({
              category_id: activeCategoryId ? Number(activeCategoryId) : undefined,
              search: catalogSearch.trim() || undefined,
              page: targetPage,
              per_page: 48,
            }),
            categories.length === 0 ? dropbazarClient.getCategories() : Promise.resolve({ categories }),
          ]);
          const nextItems = prodRes.products || [];
          setCatalogProducts((prev) => {
            if (!isAppend) return nextItems;
            const seen = new Set(prev.map((p) => p.id));
            return [...prev, ...nextItems.filter((p) => !seen.has(p.id))];
          });
          setCatalogPage(targetPage);
          const m = (prodRes.meta || {}) as Record<string, unknown>;
          setCatalogMeta({
            current_page: typeof m.current_page === 'number' ? m.current_page : targetPage,
            last_page: typeof m.last_page === 'number' ? m.last_page : undefined,
            total: typeof m.total === 'number' ? m.total : undefined,
            per_page: typeof m.per_page === 'number' ? m.per_page : 48,
            has_more: typeof m.has_more === 'boolean' ? m.has_more : nextItems.length >= 48,
          });
          if (categories.length === 0) setCategories(catRes.categories);
        }
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Failed to load DropbazarBD catalog.', 'error');
      } finally {
        setCatalogLoading(false);
        setLoadingMore(false);
      }
    },
    [showPostsMode, boostOnly, selectedCategoryId, catalogSearch, categories, showToast]
  );

  const loadOrders = useCallback(async () => {
    setOrdersLoading(true);
    try {
      const res = await dropbazarClient.listOrders({
        search: orderSearch.trim() || undefined,
        page: 1,
      });
      setOrders(res.orders);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load DropbazarBD orders.', 'error');
    } finally {
      setOrdersLoading(false);
    }
  }, [orderSearch, showToast]);

  const loadDistricts = useCallback(async () => {
    setLocationsLoading(true);
    try {
      const res = await dropbazarClient.getDistricts();
      setDistricts(res.districts);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load districts.', 'error');
    } finally {
      setLocationsLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    if (!status?.configured) return;
    if (innerView === 'catalog' && catalogProducts.length === 0 && posts.length === 0) {
      void loadCatalog();
    } else if (innerView === 'orders' && orders.length === 0) {
      void loadOrders();
    } else if (innerView === 'locations' && districts.length === 0) {
      void loadDistricts();
    }
  }, [innerView, status?.configured, catalogProducts.length, posts.length, orders.length, districts.length, loadCatalog, loadOrders, loadDistricts]);

  const handleDistrictSelect = async (districtIdStr: string) => {
    setSelectedDistrictId(districtIdStr);
    setThanas([]);
    if (!districtIdStr) return;
    setLocationsLoading(true);
    try {
      const res = await dropbazarClient.getThanas(Number(districtIdStr));
      setThanas(res.thanas);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load thanas.', 'error');
    } finally {
      setLocationsLoading(false);
    }
  };

  const handleImportAsDraft = async (dp: DropbazarProductDto) => {
    setBusyProductId(dp.id);
    try {
      const slugBase = dp.title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 60) || `dropbazar-${dp.id}`;
      const sellingPrice = Math.max(
        Math.round(dp.suggested_price || dp.price * 1.25),
        Math.round(dp.price)
      );
      const uniqueGalleryUrls: string[] = [];
      for (const rawUrl of [dp.thumbnail, ...(dp.images || [])]) {
        if (typeof rawUrl !== 'string') continue;
        const clean = rawUrl.trim();
        if (!clean.startsWith('https://')) continue;
        if (!uniqueGalleryUrls.includes(clean)) uniqueGalleryUrls.push(clean);
        if (uniqueGalleryUrls.length >= 6) break;
      }

      const autoCat = suggestProductCategory({
        name: dp.title,
        description: dp.description,
        sourceCategoryNames: (dp.categories || []).map((c) => c.name).filter(Boolean),
        categories: storeCategories,
      });

      const newId = `db-${dp.id}`;
      const nowIso = new Date().toISOString();
      const draftProduct: AdminProduct = {
        id: newId,
        sku: `DB-${dp.id}`,
        slug: `${slugBase}-${dp.id}`,
        name: dp.title.slice(0, 180),
        categorySlug: autoCat.categorySlug,
        categoryName: autoCat.categoryName,
        subcategory: autoCat.subcategory || dp.categories?.[0]?.name || 'Imported',
        brand: 'BazarMart BD',
        description: (dp.description || dp.title).slice(0, 1500),
        features: ['Nationwide Cash on Delivery available across Bangladesh'],
        specs: [],
        sellingPrice,
        supplierCost: Math.round(dp.price),
        applicableExpenses: 0,
        supplierSku: String(dp.id),
        supplierSource: 'dropbazarbd',
        stock: dp.stock ? 20 : 0,
        images: uniqueGalleryUrls.map((url) => ({ url, alt: dp.title.slice(0, 120) })),
        variants: (dp.variants || []).slice(0, 16).map((v, idx) => ({
          id: `dbv-${dp.id}-${v.id ?? idx}`,
          label: String(v.size || v.label || v.attribute || `Option ${idx + 1}`).slice(0, 40),
          type: v.size ? 'size' : 'edition',
          value: String(v.size || v.label || v.attribute || v.id || idx).slice(0, 40),
          active: v.stock !== false && v.stock !== 0,
        })),
        tags: ['new'],
        deliveryEstimateDhaka: '1–2 working days',
        deliveryEstimateOutside: '3–5 working days',
        returnWindowDays: 7,
        isSampleData: false,
        isArchived: true,
        status: 'draft',
        availability: dp.stock ? 'in_stock' : 'out_of_stock',
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      await adminSaveProduct(draftProduct);
      let mappingSaved = true;
      try {
        await adminSaveProductSupplierMapping({
          localProductId: newId,
          primarySupplierId: 'dropbazarbd',
          externalProductId: String(dp.id),
          externalSku: `DB-${dp.id}`,
          supplierCostPaisa: bdtToPaisa(Math.round(dp.price)),
          supplierStock: typeof dp.stock === 'number' ? dp.stock : dp.stock ? 1 : 0,
          supplierActive: true,
          variantMappings: draftProduct.variants.map((lv, idx) => ({
            localVariantId: lv.id,
            localVariantLabel: lv.label,
            externalVariantId: String(dp.variants?.[idx]?.id ?? ''),
            externalSku: String(dp.variants?.[idx]?.size || dp.variants?.[idx]?.label || ''),
          })),
        });
      } catch (mapErr) {
        console.warn('Supplier mapping save deferred:', mapErr);
        mappingSaved = false;
      }

      showToast(
        lang === 'bn'
          ? mappingSaved
            ? `"${dp.title}" → "${autoCat.categoryNameBn || autoCat.categoryName}" ক্যাটাগরিতে ড্রাফট হিসেবে সেভ হয়েছে! Products → Archived থেকে রিভিউ করে Active করুন।`
            : `"${dp.title}" → "${autoCat.categoryNameBn || autoCat.categoryName}" ক্যাটাগরিতে ড্রাফট হিসেবে সেভ হয়েছে (Products → Archived)। আলাদা ম্যাপিং টেবিলে সেভ করতে আপডেটেড Firestore rules ডিপ্লয় প্রয়োজন।`
          : mappingSaved
            ? `Imported "${dp.title}" into "${autoCat.categoryName}" as Draft! Open Products → Archived to review & publish.`
            : `Imported "${dp.title}" into "${autoCat.categoryName}" as Draft (Products → Archived). Supplier cost & SKU were saved; separate mapping requires updated Firestore rules.`,
        'success'
      );
      onDataChanged();
      onProductsChanged?.();
    } catch (err) {
      showToast(
        toCustomerSafeError(
          err,
          lang,
          'পণ্যটি ইমপোর্ট করা যায়নি। আপনার অ্যাডমিন অ্যাকাউন্ট ও ইন্টারনেট সংযোগ যাচাই করে আবার চেষ্টা করুন।',
          'Could not import product. Verify your admin permissions and connection, then try again.'
        ),
        'error'
      );
    } finally {
      setBusyProductId(null);
    }
  };

  const handleConfirmLinkExisting = async () => {
    if (!linkingProduct || !linkTargetLocalId) return;
    setBusyProductId(linkingProduct.id);
    try {
      const localProd = products.find((p) => p.id === linkTargetLocalId);
      await adminSaveProductSupplierMapping({
        localProductId: linkTargetLocalId,
        primarySupplierId: 'dropbazarbd',
        externalProductId: String(linkingProduct.id),
        externalSku: `DB-${linkingProduct.id}`,
        supplierCostPaisa: bdtToPaisa(Math.round(linkingProduct.price)),
        supplierStock:
          typeof linkingProduct.stock === 'number'
            ? linkingProduct.stock
            : linkingProduct.stock
            ? 1
            : 0,
        supplierActive: true,
        variantMappings: (localProd?.variants || []).map((v) => ({
          localVariantId: v.id,
          localVariantLabel: v.label,
          externalVariantId: '',
          externalSku: '',
        })),
      });
      showToast(
        lang === 'bn'
          ? 'প্রোডাক্ট সফলভাবে DropbazarBD-এর সাথে লিংক হয়েছে!'
          : 'Linked local product to DropbazarBD successfully.',
        'success'
      );
      setLinkingProduct(null);
      setLinkTargetLocalId('');
      onDataChanged();
    } catch (err) {
      const raw = err instanceof Error ? err.message.toLowerCase() : '';
      const isPerm =
        raw.includes('permission') || raw.includes('insufficient') || raw.includes('missing or');
      showToast(
        isPerm
          ? lang === 'bn'
            ? 'লিংক সেভ করার জন্য Firestore-এর আপডেটেড Security Rules ডিপ্লয় করা প্রয়োজন। এখন নতুন পণ্য আনতে "Import Draft" ব্যবহার করুন।'
            : 'Saving separate product links requires deploying the updated Firestore rules. Use "Import Draft" to add the product right now.'
          : toCustomerSafeError(
              err,
              lang,
              'লিংক করা যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।',
              'Failed to link product. Please try again.'
            ),
        'error'
      );
    } finally {
      setBusyProductId(null);
    }
  };

  const copyWebhookUrl = async () => {
    try {
      await navigator.clipboard.writeText(webhookUrl);
      showToast(lang === 'bn' ? 'Webhook URL কপি হয়েছে!' : 'Webhook URL copied!', 'success');
    } catch {
      showToast('Could not copy automatically. Please select and copy manually.', 'info');
    }
  };

  const localProductByExternalId = new Map<string, AdminProduct>();
  for (const m of mappings) {
    if (m.primarySupplierId === 'dropbazarbd' && m.externalProductId) {
      const found = products.find((p) => p.id === m.localProductId);
      if (found) localProductByExternalId.set(String(m.externalProductId), found);
    }
  }
  for (const p of products) {
    if (p.supplierSource === 'dropbazarbd' && p.supplierSku) {
      localProductByExternalId.set(String(p.supplierSku), p);
    }
    if (p.id.startsWith('db-')) {
      localProductByExternalId.set(p.id.slice(3), p);
    }
  }

  const mappedExternalIds = new Set([
    ...mappings
      .filter((m) => m.primarySupplierId === 'dropbazarbd' && m.externalProductId)
      .map((m) => String(m.externalProductId)),
    ...Array.from(localProductByExternalId.keys()),
  ]);

  return (
    <div className="space-y-4">
      {/* Sub-navigation */}
      <div className="flex flex-wrap items-center gap-2">
        {(
          [
            { id: 'overview', label: lang === 'bn' ? 'স্ট্যাটাস ও ওয়ালেট' : 'Status & Wallet', icon: Wallet },
            { id: 'catalog', label: lang === 'bn' ? 'ক্যাটালগ ইমপোর্ট' : 'Catalog Import', icon: PackagePlus },
            { id: 'orders', label: lang === 'bn' ? 'DropbazarBD অর্ডার' : 'Live Orders', icon: ShoppingBag },
            { id: 'locations', label: lang === 'bn' ? 'জেলা ও থানা' : 'Districts / Thanas', icon: MapPin },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setInnerView(tab.id)}
              className={`h-8 px-3 rounded-lg text-xs font-semibold border inline-flex items-center gap-1.5 transition-colors ${
                innerView === tab.id
                  ? 'bg-[#1D4ED8] text-white border-[#1D4ED8]'
                  : 'bg-white text-[#475569] border-[#CBD5E1] hover:bg-[#F8FAFC]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => void loadStatusAndWallet()}
          className="ml-auto h-8 px-3 rounded-lg border border-[#CBD5E1] bg-white text-xs font-semibold text-[#334155] hover:bg-[#F8FAFC] inline-flex items-center gap-1.5"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${statusLoading || walletLoading ? 'animate-spin' : ''}`} />
          <span>{lang === 'bn' ? 'রিফ্রেশ' : 'Refresh'}</span>
        </button>
      </div>

      {statusLoading ? (
        <div className="py-10 flex items-center justify-center gap-2 text-xs text-[#64748B]">
          <Loader2 className="w-4 h-4 animate-spin" />
          <span>Checking DropbazarBD Partner API status...</span>
        </div>
      ) : statusError ? (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{statusError}</span>
        </div>
      ) : innerView === 'overview' ? (
        <div className="space-y-4">
          {/* Status grid */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="p-4 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC]">
              <p className="text-[11px] font-semibold text-[#64748B] uppercase tracking-wider">
                API Connection
              </p>
              <div className="mt-1.5 flex items-center gap-2">
                {status?.configured ? (
                  <>
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    <span className="text-sm font-bold text-emerald-800">
                      {lang === 'bn' ? 'কানেক্টেড (সার্ভার-সাইড)' : 'Configured (Server-Side)'}
                    </span>
                  </>
                ) : (
                  <>
                    <AlertTriangle className="w-4 h-4 text-amber-600" />
                    <span className="text-sm font-bold text-amber-800">
                      {lang === 'bn' ? 'টোকেন সেট করা হয়নি' : 'Not Configured'}
                    </span>
                  </>
                )}
              </div>
              <p className="text-[11px] text-[#64748B] mt-1 font-mono truncate">
                {status?.baseUrl}
              </p>
            </div>

            <div className="p-4 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC]">
              <p className="text-[11px] font-semibold text-[#64748B] uppercase tracking-wider">
                Order Forwarding Mode
              </p>
              <div className="mt-1.5 flex items-center gap-2">
                {status?.autoOrderEnabled ? (
                  <>
                    <Zap className="w-4 h-4 text-[#1D4ED8]" />
                    <span className="text-sm font-bold text-[#1D4ED8]">
                      {lang === 'bn' ? 'অটো-ফরোয়ার্ড প্রস্তুত (ON)' : 'Auto-Forward Enabled'}
                    </span>
                  </>
                ) : (
                  <>
                    <ShieldCheck className="w-4 h-4 text-emerald-600" />
                    <span className="text-sm font-bold text-[#0F172A]">
                      {lang === 'bn' ? '১-ক্লিক ম্যানুয়াল রিভিউ (নিরাপদ)' : '1-Click Manual Review (Safe)'}
                    </span>
                  </>
                )}
              </div>
              <p className="text-[11px] text-[#64748B] mt-1">
                Controlled by server env <code className="font-mono">DROPBAZAR_AUTO_ORDER_ENABLED</code>
              </p>
            </div>

            <div className="p-4 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC]">
              <p className="text-[11px] font-semibold text-[#64748B] uppercase tracking-wider">
                Webhook Security
              </p>
              <div className="mt-1.5 flex items-center gap-2">
                {status?.webhookSecretConfigured ? (
                  <>
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    <span className="text-sm font-bold text-emerald-800">HMAC Secret Set</span>
                  </>
                ) : (
                  <>
                    <AlertTriangle className="w-4 h-4 text-amber-600" />
                    <span className="text-sm font-bold text-amber-800">Secret Missing</span>
                  </>
                )}
              </div>
              <p className="text-[11px] text-[#64748B] mt-1">
                Set <code className="font-mono">DROPBAZAR_WEBHOOK_SECRET</code> on Vercel
              </p>
            </div>
          </div>

          {/* Wallet card */}
          {status?.configured && (
            <div className="p-4 rounded-xl border border-[#BFDBFE] bg-[#EFF6FF]/60">
              <div className="flex items-center justify-between gap-2 mb-3">
                <h3 className="text-xs font-bold text-[#0B1F3A] flex items-center gap-1.5">
                  <Wallet className="w-4 h-4 text-[#1D4ED8]" />
                  <span>{lang === 'bn' ? 'DropbazarBD ওয়ালেট ব্যালেন্স' : 'DropbazarBD Wallet Balance'}</span>
                </h3>
                {wallet && (
                  <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-white border border-[#BFDBFE] text-[#1D4ED8]">
                    {wallet.status}
                  </span>
                )}
              </div>
              {walletLoading ? (
                <div className="flex items-center gap-2 text-xs text-[#475569]">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" /> Loading wallet...
                </div>
              ) : wallet ? (
                <div className="grid grid-cols-3 gap-3">
                  <div className="bg-white rounded-lg p-3 border border-[#DBEAFE]">
                    <span className="text-[11px] text-[#64748B] block">Available</span>
                    <span className="text-base font-bold text-emerald-700 tabular-nums">
                      ৳{wallet.available_balance.toLocaleString('en-US')}
                    </span>
                  </div>
                  <div className="bg-white rounded-lg p-3 border border-[#DBEAFE]">
                    <span className="text-[11px] text-[#64748B] block">Pending</span>
                    <span className="text-base font-bold text-amber-700 tabular-nums">
                      ৳{wallet.pending_balance.toLocaleString('en-US')}
                    </span>
                  </div>
                  <div className="bg-white rounded-lg p-3 border border-[#DBEAFE]">
                    <span className="text-[11px] text-[#64748B] block">Total Balance</span>
                    <span className="text-base font-bold text-[#0F172A] tabular-nums">
                      ৳{wallet.balance.toLocaleString('en-US')}
                    </span>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-[#64748B]">Click Refresh to load live wallet balance.</p>
              )}
            </div>
          )}

          {/* Webhook URL Copy Box */}
          <div className="p-4 rounded-xl border border-[#E2E8F0] bg-white space-y-2.5">
            <p className="text-xs font-bold text-[#0F172A]">
              {lang === 'bn'
                ? 'DropbazarBD ড্যাশবোর্ডে বসানোর Webhook URL'
                : 'Webhook URL for DropbazarBD Dashboard'}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <code className="flex-1 min-w-[220px] px-3 py-2 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] text-xs font-mono text-[#0F172A] break-all">
                {webhookUrl}
              </code>
              <button
                type="button"
                onClick={() => void copyWebhookUrl()}
                className="h-9 px-3 rounded-lg bg-[#131921] text-white text-xs font-bold inline-flex items-center gap-1.5 hover:bg-[#232F3E]"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>Copy</span>
              </button>
            </div>
            <div className="text-[11px] text-[#64748B] space-y-1">
              <p>
                Vercel → Settings → Environment Variables-এ এই সিক্রেটগুলো বসান (ব্রাউজার বা চ্যাটে কখনো নয়):
              </p>
              <p className="font-mono text-[#334155]">
                DROPBAZAR_API_TOKEN · DROPBAZAR_WEBHOOK_SECRET · DROPBAZAR_AUTO_ORDER_ENABLED=false
              </p>
            </div>
          </div>

          {!status?.configured && (
            <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-1.5">
              <p className="font-bold">Setup Required on Vercel</p>
              <p>
                Missing environment variable:{' '}
                <code className="font-mono">{status?.missingEnvVars.join(', ') || 'DROPBAZAR_API_TOKEN'}</code>.
                Add it in Vercel Project Settings → Environment Variables and redeploy. Once added,
                Wallet Balance, Catalog Import, Live Orders, and 1-Click Order Forwarding activate immediately.
              </p>
            </div>
          )}
        </div>
      ) : !status?.configured ? (
        <div className="p-6 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 text-center">
          Configure <code className="font-mono">DROPBAZAR_API_TOKEN</code> on the server (Vercel
          Environment Variables) first to use live DropbazarBD tools.
        </div>
      ) : innerView === 'catalog' ? (
        <div className="space-y-4">
          <div className="rounded-xl border border-blue-200 bg-blue-50/70 px-3.5 py-2.5 text-xs text-[#0B1F3A] space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-bold">
                {lang === 'bn'
                  ? 'কোন বাটনে ক্লিক করলে কী হবে?'
                  : 'How Import Draft vs Link works:'}
              </p>
              {onOpenArchivedProducts && (
                <button
                  type="button"
                  onClick={onOpenArchivedProducts}
                  className="h-7 px-2.5 rounded-lg bg-[#0B5FD7] hover:bg-[#084BB0] text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Pencil className="w-3 h-3" />
                  <span>
                    {lang === 'bn' ? 'ইমপোর্ট করা ড্রাফট দেখুন' : 'Open Drafts'}
                  </span>
                </button>
              )}
            </div>
            <p className="text-[11px] text-[#334155] leading-relaxed">
              {lang === 'bn' ? (
                <>
                  <strong>Import Draft:</strong> DropbazarBD থেকে নতুন পণ্য সব ছবিসহ (সর্বোচ্চ ৬টি) ও
                  অটো-ক্যাটাগরিসহ <strong>Products → Archived (Draft)</strong>-এ সেভ করে। ইমপোর্ট
                  হয়ে গেলে কার্ডেই <strong>“এডিট ও পাবলিশ”</strong> বাটন পাবেন—যেখানে ছবি, বিবরণ,
                  ট্যাগ ও দাম বদলে <strong>Active</strong> করতে পারবেন। · <strong>Link:</strong>{' '}
                  আগে থেকে থাকা কোনো পণ্যের সাথে DropbazarBD ID ও পাইকারি খরচ যুক্ত করে।
                </>
              ) : (
                <>
                  <strong>Import Draft:</strong> Saves a new product with up to 6 gallery photos and
                  auto-category into <strong>Products → Archived (Draft)</strong>. Once imported,
                  tap <strong>Edit &amp; Publish</strong> right on the card to update photos,
                  description, tags, and price before going live. · <strong>Link:</strong> Connects a
                  DropbazarBD item ID/cost to an already existing product.
                </>
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg border border-[#CBD5E1] overflow-hidden text-xs">
              <button
                type="button"
                onClick={() => setShowPostsMode(false)}
                className={`px-3 h-9 font-semibold ${!showPostsMode ? 'bg-[#131921] text-white' : 'bg-white text-[#475569]'}`}
              >
                Products
              </button>
              <button
                type="button"
                onClick={() => setShowPostsMode(true)}
                className={`px-3 h-9 font-semibold ${showPostsMode ? 'bg-[#131921] text-white' : 'bg-white text-[#475569]'}`}
              >
                Posts
              </button>
            </div>

            {!showPostsMode ? (
              <>
                <div className="relative flex-1 min-w-[180px]">
                  <Search className="w-4 h-4 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    value={catalogSearch}
                    onChange={(e) => setCatalogSearch(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') void loadCatalog({ page: 1 });
                    }}
                    placeholder="Search DropbazarBD products..."
                    className="w-full h-9 pl-9 pr-3 rounded-lg border border-[#CBD5E1] text-xs"
                  />
                </div>
                <select
                  value={selectedCategoryId}
                  onChange={(e) => {
                    const nextCat = e.target.value;
                    setSelectedCategoryId(nextCat);
                    void loadCatalog({ page: 1, categoryIdOverride: nextCat });
                  }}
                  className="h-9 px-3 rounded-lg border border-[#CBD5E1] text-xs bg-white"
                >
                  <option value="">All Categories</option>
                  {categories.map((c) => (
                    <option key={c.id} value={String(c.id)}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </>
            ) : (
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#334155] px-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={boostOnly}
                  onChange={(e) => setBoostOnly(e.target.checked)}
                  className="accent-[#1D4ED8]"
                />
                <span>Boosted Posts Only</span>
              </label>
            )}

            <button
              type="button"
              onClick={() => void loadCatalog({ page: 1 })}
              disabled={catalogLoading}
              className="h-9 px-4 rounded-lg bg-[#1D4ED8] text-white text-xs font-bold hover:bg-[#1E40AF] disabled:opacity-60"
            >
              {catalogLoading ? 'Loading...' : 'Search'}
            </button>
          </div>

          {catalogLoading ? (
            <div className="py-10 flex items-center justify-center gap-2 text-xs text-[#64748B]">
              <Loader2 className="w-4 h-4 animate-spin" /> Loading DropbazarBD catalog...
            </div>
          ) : showPostsMode ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {posts.length === 0 ? (
                <p className="text-xs text-[#64748B] col-span-full py-6 text-center">No posts found.</p>
              ) : (
                posts.map((post, idx) => (
                  <div
                    key={String(post.group_id ?? post.id ?? idx)}
                    className="border border-[#E2E8F0] rounded-xl p-3.5 bg-white space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-xs font-bold text-[#0F172A]">
                        {post.title || `Post #${post.group_id ?? post.id ?? idx + 1}`}
                      </p>
                      {post.boost ? (
                        <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-amber-100 text-amber-900">
                          Boost
                        </span>
                      ) : null}
                    </div>
                    {post.caption && (
                      <p className="text-[11px] text-[#475569] line-clamp-3">{post.caption}</p>
                    )}
                    {post.products && post.products.length > 0 && (
                      <div className="space-y-1.5 pt-1 border-t border-[#F1F5F9]">
                        {post.products.slice(0, 3).map((dp) => (
                          <div key={dp.id} className="flex items-center justify-between gap-2 text-[11px]">
                            <span className="truncate font-medium text-[#0F172A]">{dp.title}</span>
                            <button
                              type="button"
                              disabled={busyProductId === dp.id}
                              onClick={() => void handleImportAsDraft(dp)}
                              className="px-2 py-1 rounded bg-[#131921] text-white font-semibold shrink-0 hover:bg-[#232F3E]"
                            >
                              Import (৳{dp.price})
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          ) : catalogProducts.length === 0 ? (
            <p className="text-xs text-[#64748B] py-8 text-center">
              Click Search to browse DropbazarBD products.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {catalogProducts.map((dp) => {
                const linkedLocal = localProductByExternalId.get(String(dp.id));
                const alreadyMapped = mappedExternalIds.has(String(dp.id));
                const isLive = Boolean(
                  linkedLocal && !linkedLocal.isArchived && linkedLocal.status === 'active'
                );
                const inStock = Boolean(dp.stock);
                const predictedCat = suggestProductCategory({
                  name: dp.title,
                  description: dp.description,
                  sourceCategoryNames: (dp.categories || []).map((c) => c.name).filter(Boolean),
                  categories: storeCategories,
                });
                return (
                  <div
                    key={dp.id}
                    className="border border-[#E2E8F0] rounded-xl p-3 bg-white flex flex-col justify-between gap-3"
                  >
                    <div className="flex gap-3">
                      {dp.thumbnail ? (
                        <img
                          src={dp.thumbnail}
                          alt={dp.title}
                          className="w-16 h-16 rounded-lg object-cover border border-[#E2E8F0] shrink-0"
                        />
                      ) : (
                        <div className="w-16 h-16 rounded-lg bg-[#F1F5F9] shrink-0" />
                      )}
                      <div className="min-w-0 flex-1 space-y-1">
                        <p className="text-xs font-bold text-[#0F172A] line-clamp-2">{dp.title}</p>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="text-[11px] font-mono text-[#64748B]">ID: {dp.id}</p>
                          {linkedLocal && (
                            <span
                              className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                                isLive
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-amber-100 text-amber-900'
                              }`}
                            >
                              {isLive
                                ? lang === 'bn' ? 'লাইভ' : 'Live'
                                : lang === 'bn' ? 'ড্রাফট (লুকানো)' : 'Draft (Hidden)'}
                            </span>
                          )}
                        </div>
                        <p className="text-[10px] font-semibold text-[#0B5FD7] bg-blue-50 border border-blue-200 rounded px-1.5 py-0.5 inline-block max-w-full truncate">
                          {lang === 'bn' ? 'অটো ক্যাটাগরি: ' : 'Auto → '}
                          {lang === 'bn' && predictedCat.categoryNameBn
                            ? predictedCat.categoryNameBn
                            : predictedCat.categoryName}
                        </p>
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                          <span className="font-bold text-[#0F172A] tabular-nums">
                            Cost: ৳{dp.price}
                          </span>
                          {dp.suggested_price ? (
                            <span className="text-[#64748B] tabular-nums">
                              MRP: ৳{dp.suggested_price}
                            </span>
                          ) : null}
                          <span
                            className={`font-semibold px-1.5 py-0.5 rounded ${
                              inStock
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'bg-rose-50 text-rose-700'
                            }`}
                          >
                            {inStock ? 'In Stock' : 'Out'}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 pt-2 border-t border-[#F1F5F9]">
                      {linkedLocal && onOpenProductEditor ? (
                        <button
                          type="button"
                          onClick={() => onOpenProductEditor(linkedLocal.id)}
                          className="flex-1 h-8 rounded-lg bg-[#0B5FD7] text-white text-[11px] font-bold hover:bg-[#084BB0] inline-flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          <span>
                            {lang === 'bn'
                              ? isLive ? 'এডিট করুন' : 'এডিট ও পাবলিশ'
                              : isLive ? 'Edit Product' : 'Edit & Publish'}
                          </span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={busyProductId === dp.id}
                          onClick={() => void handleImportAsDraft(dp)}
                          className="flex-1 h-8 rounded-lg bg-[#131921] text-white text-[11px] font-bold hover:bg-[#232F3E] disabled:opacity-60 inline-flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <PackagePlus className="w-3.5 h-3.5" />
                          <span>{busyProductId === dp.id ? 'Saving...' : 'Import Draft'}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setLinkingProduct(dp);
                          setLinkTargetLocalId(products[0]?.id || '');
                        }}
                        className={`h-8 px-2.5 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1 ${
                          alreadyMapped
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                            : 'bg-white border-[#CBD5E1] text-[#334155] hover:bg-[#F8FAFC]'
                        }`}
                      >
                        <Link2 className="w-3.5 h-3.5" />
                        <span>{alreadyMapped ? 'Linked' : 'Link'}</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {!catalogLoading && (showPostsMode ? posts.length > 0 : catalogProducts.length > 0) && (
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-3 border-t border-[#E2E8F0]">
              <p className="text-xs text-[#475569] tabular-nums">
                {showPostsMode
                  ? lang === 'bn'
                    ? `দেখাচ্ছে ${posts.length}টি পোস্ট · পেজ ${catalogPage}`
                    : `Showing ${posts.length} posts · Page ${catalogPage}`
                  : lang === 'bn'
                    ? `দেখাচ্ছে ${catalogProducts.length}টি প্রোডাক্ট${
                        typeof catalogMeta?.total === 'number' ? ` (মোট ${catalogMeta.total}টি)` : ''
                      } · পেজ ${catalogPage}${
                        typeof catalogMeta?.last_page === 'number' ? ` / ${catalogMeta.last_page}` : ''
                      }`
                    : `Showing ${catalogProducts.length} products${
                        typeof catalogMeta?.total === 'number' ? ` of ${catalogMeta.total}` : ''
                      } · Page ${catalogPage}${
                        typeof catalogMeta?.last_page === 'number' ? ` / ${catalogMeta.last_page}` : ''
                      }`}
              </p>

              <div className="flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  disabled={catalogPage <= 1 || catalogLoading || loadingMore}
                  onClick={() => void loadCatalog({ page: catalogPage - 1 })}
                  className="h-9 px-3 rounded-lg border border-[#CBD5E1] bg-white text-xs font-semibold text-[#334155] hover:bg-[#F8FAFC] disabled:opacity-50"
                >
                  {lang === 'bn' ? '← আগের পেজ' : '← Prev Page'}
                </button>

                {catalogMeta?.has_more !== false && (
                  <button
                    type="button"
                    disabled={loadingMore}
                    onClick={() => void loadCatalog({ page: catalogPage + 1, append: true })}
                    className="h-9 px-4 rounded-lg bg-[#1D4ED8] text-white text-xs font-bold hover:bg-[#1E40AF] disabled:opacity-60 inline-flex items-center gap-1.5"
                  >
                    {loadingMore && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>
                      {loadingMore
                        ? lang === 'bn'
                          ? 'লোড হচ্ছে...'
                          : 'Loading...'
                        : lang === 'bn'
                        ? 'আরও প্রোডাক্ট লোড করুন'
                        : 'Load More Products'}
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  disabled={catalogMeta?.has_more === false || catalogLoading || loadingMore}
                  onClick={() => void loadCatalog({ page: catalogPage + 1 })}
                  className="h-9 px-3 rounded-lg border border-[#CBD5E1] bg-white text-xs font-semibold text-[#334155] hover:bg-[#F8FAFC] disabled:opacity-50"
                >
                  {lang === 'bn' ? 'পরের পেজ →' : 'Next Page →'}
                </button>
              </div>
            </div>
          )}
        </div>
      ) : innerView === 'orders' ? (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2">
            <input
              value={orderSearch}
              onChange={(e) => setOrderSearch(e.target.value)}
              placeholder="Search DropbazarBD orders..."
              className="flex-1 min-w-[200px] h-9 px-3 rounded-lg border border-[#CBD5E1] text-xs"
            />
            <button
              type="button"
              onClick={() => void loadOrders()}
              disabled={ordersLoading}
              className="h-9 px-4 rounded-lg bg-[#131921] text-white text-xs font-bold"
            >
              {ordersLoading ? 'Loading...' : 'Refresh Orders'}
            </button>
          </div>
          {ordersLoading ? (
            <div className="py-8 flex items-center justify-center gap-2 text-xs text-[#64748B]">
              <Loader2 className="w-4 h-4 animate-spin" /> Loading DropbazarBD orders...
            </div>
          ) : orders.length === 0 ? (
            <p className="text-xs text-[#64748B] py-8 text-center">No DropbazarBD orders found.</p>
          ) : (
            <div className="overflow-x-auto border border-[#E2E8F0] rounded-xl">
              <table className="w-full text-left text-xs min-w-[640px]">
                <thead className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[#475569]">
                  <tr>
                    <th className="px-3 py-2 font-semibold">Ref / External ID</th>
                    <th className="px-3 py-2 font-semibold">Customer</th>
                    <th className="px-3 py-2 font-semibold">Status</th>
                    <th className="px-3 py-2 font-semibold">Total</th>
                    <th className="px-3 py-2 font-semibold">Courier / Tracking</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9]">
                  {orders.map((ord) => (
                    <tr key={String(ord.id)}>
                      <td className="px-3 py-2.5 font-mono text-[11px]">
                        <p className="font-bold text-[#0F172A]">#{ord.id}</p>
                        {ord.external_order_id && (
                          <p className="text-[#64748B]">{ord.external_order_id}</p>
                        )}
                      </td>
                      <td className="px-3 py-2.5">
                        <p className="font-semibold text-[#0F172A]">{ord.shipping_name || '—'}</p>
                        <p className="text-[11px] text-[#64748B]">{ord.shipping_phone || ''}</p>
                      </td>
                      <td className="px-3 py-2.5">
                        <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-800 text-[11px] font-semibold">
                          {ord.status || 'unknown'}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 tabular-nums font-semibold">
                        {ord.total !== undefined ? `৳${ord.total}` : '—'}
                      </td>
                      <td className="px-3 py-2.5 text-[11px] text-[#475569]">
                        {ord.tracking_code || ord.consignment_id ? (
                          <span className="inline-flex items-center gap-1 font-mono">
                            <ExternalLink className="w-3 h-3" />
                            {ord.courier_name ? `${ord.courier_name}: ` : ''}
                            {ord.tracking_code || ord.consignment_id}
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#334155] mb-1">
                District (Cached 12h)
              </label>
              <select
                value={selectedDistrictId}
                onChange={(e) => void handleDistrictSelect(e.target.value)}
                className="w-full h-9 px-3 rounded-lg border border-[#CBD5E1] text-xs bg-white"
              >
                <option value="">Select District ({districts.length})</option>
                {districts.map((d) => (
                  <option key={d.id} value={String(d.id)}>
                    {d.name} {d.bn_name ? `(${d.bn_name})` : ''} — #{d.id}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#334155] mb-1">
                Thanas ({thanas.length})
              </label>
              <div className="max-h-48 overflow-y-auto border border-[#E2E8F0] rounded-lg p-2 bg-[#F8FAFC] text-xs space-y-1">
                {locationsLoading ? (
                  <span className="text-[#64748B]">Loading...</span>
                ) : thanas.length === 0 ? (
                  <span className="text-[#64748B]">Select a district to view thana IDs.</span>
                ) : (
                  thanas.map((t) => (
                    <div key={t.id} className="flex justify-between font-mono text-[11px]">
                      <span>
                        {t.name} {t.bn_name ? `(${t.bn_name})` : ''}
                      </span>
                      <span className="text-[#64748B]">#{t.id}</span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Link Existing Product Modal */}
      {linkingProduct && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-[#E2E8F0] w-full max-w-md p-5 space-y-4 shadow-xl">
            <h3 className="font-display text-sm font-bold text-[#0F172A]">
              Link DropbazarBD Product #{linkingProduct.id}
            </h3>
            <p className="text-xs text-[#475569]">
              <strong>{linkingProduct.title}</strong> · Wholesale cost: ৳{linkingProduct.price}
            </p>
            <div>
              <label className="block text-xs font-semibold text-[#334155] mb-1">
                Select BazarMart BD Product
              </label>
              <select
                value={linkTargetLocalId}
                onChange={(e) => setLinkTargetLocalId(e.target.value)}
                className="w-full h-9 px-3 rounded-lg border border-[#CBD5E1] text-xs bg-white"
              >
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.sku})
                  </option>
                ))}
              </select>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setLinkingProduct(null)}
                className="h-9 px-3.5 rounded-lg border border-[#CBD5E1] text-xs font-semibold text-[#334155]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyProductId === linkingProduct.id || !linkTargetLocalId}
                onClick={() => void handleConfirmLinkExisting()}
                className="h-9 px-4 rounded-lg bg-[#131921] text-white text-xs font-bold"
              >
                {busyProductId === linkingProduct.id ? 'Linking...' : 'Save Private Link'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
