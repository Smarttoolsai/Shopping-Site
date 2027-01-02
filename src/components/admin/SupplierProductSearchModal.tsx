import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  PackagePlus,
  Pencil,
  Plug,
  RefreshCw,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import type { AdminProduct, Category } from '../../types/commerce';
import {
  dropbazarClient,
  type DropbazarCategoryDto,
  type DropbazarProductDto,
  type DropbazarStatusResponse,
} from '../../utils/dropbazarClient';
import { adminSaveProduct, adminSaveProductSupplierMapping } from '../../utils/firestoreDb';
import { bdtToPaisa } from '../../utils/money';
import { formatBDT } from '../../utils/commerce';
import { toCustomerSafeError } from '../../utils/authErrors';
import { suggestProductCategory } from '../../utils/autoCategorizer';
import {
  buildDescriptionSnippet,
  buildDropbazarDraftProduct,
  buildSupplierLocalProductIndex,
  extractNumericSupplierId,
  extractSearchFallbackTokens,
  matchesSupplierProductQuery,
  type SupplierMatchReason,
} from '../../utils/dropbazarImport';

type SupplierPlatformOption =
  | 'dropbazarbd'
  | 'shopemart'
  | 'resellkori'
  | 'amardeal'
  | 'bddropshipping';

interface PlatformMeta {
  id: SupplierPlatformOption;
  label: string;
  liveApiSupported: boolean;
}

const PLATFORM_OPTIONS: PlatformMeta[] = [
  { id: 'dropbazarbd', label: 'DropbazarBD', liveApiSupported: true },
  { id: 'shopemart', label: 'ShopeMart BD', liveApiSupported: false },
  { id: 'resellkori', label: 'ResellKori', liveApiSupported: false },
  { id: 'amardeal', label: 'AmarDeal', liveApiSupported: false },
  { id: 'bddropshipping', label: 'BD Dropshipping', liveApiSupported: false },
];

type ImportItemStatus = 'idle' | 'saving' | 'saved' | 'error';

interface SupplierProductSearchModalProps {
  categories: Category[];
  existingProducts: AdminProduct[];
  defaultTargetCategorySlug?: string;
  lang: 'en' | 'bn';
  onClose: () => void;
  onImported: () => Promise<void> | void;
  onProductImported?: (product: AdminProduct) => void;
  onEditProduct: (product: AdminProduct) => void;
  showToast: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

interface RankedProductRow {
  product: DropbazarProductDto;
  matchReason: SupplierMatchReason;
  score: number;
}

interface PrefetchedModalPage {
  filterKey: string;
  page: number;
  items: DropbazarProductDto[];
  hasMore: boolean;
}

const PER_PAGE = 48;
const AUTO_FILL_MIN_VISIBLE = 10;
const AUTO_FILL_MAX_BURST = 4;

function scheduleIdleWork(fn: () => void, delayMs = 350): () => void {
  if (typeof window === 'undefined') return () => {};
  const win = window as Window & {
    requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
    cancelIdleCallback?: (handle: number) => void;
  };
  let cancelled = false;
  let timerId: number | null = null;
  let idleId: number | null = null;

  timerId = window.setTimeout(() => {
    if (cancelled) return;
    if (typeof win.requestIdleCallback === 'function') {
      idleId = win.requestIdleCallback(
        () => {
          if (!cancelled) fn();
        },
        { timeout: 1500 }
      );
    } else {
      fn();
    }
  }, delayMs);

  return () => {
    cancelled = true;
    if (timerId !== null) window.clearTimeout(timerId);
    if (idleId !== null && typeof win.cancelIdleCallback === 'function') {
      win.cancelIdleCallback(idleId);
    }
  };
}

function getLocalStatusLabel(
  product: AdminProduct,
  isBn: boolean
): { label: string; className: string } {
  if (product.isArchived || product.status === 'archived') {
    return {
      label: isBn ? 'আর্কাইভড / ড্রাফট' : 'Archived / Draft',
      className: 'bg-amber-100 text-amber-800',
    };
  }
  if (product.status === 'draft') {
    return {
      label: isBn ? 'ড্রাফট' : 'Draft',
      className: 'bg-amber-100 text-amber-800',
    };
  }
  if (product.status === 'inactive') {
    return {
      label: isBn ? 'নিষ্ক্রিয়' : 'Inactive',
      className: 'bg-slate-200 text-slate-700',
    };
  }
  if (product.status === 'out_of_stock' || product.stock <= 0) {
    return {
      label: isBn ? 'স্টক আউট' : 'Out of Stock',
      className: 'bg-rose-100 text-rose-800',
    };
  }
  return {
    label: isBn ? 'লাইভ' : 'Live',
    className: 'bg-emerald-100 text-emerald-800',
  };
}

function renderMatchBadge(reason: SupplierMatchReason, isBn: boolean) {
  if (!reason) return null;
  const labels: Record<Exclude<SupplierMatchReason, null>, { bn: string; en: string; cls: string }> = {
    id: { bn: 'ID মিল', en: 'ID match', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
    sku: { bn: 'SKU মিল', en: 'SKU match', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
    title: { bn: 'টাইটেল মিল', en: 'Title match', cls: 'bg-blue-50 text-blue-700 border-blue-200' },
    description: { bn: 'বিবরণে মিল', en: 'Description match', cls: 'bg-purple-50 text-purple-700 border-purple-200' },
    category: { bn: 'ক্যাটাগরি মিল', en: 'Category match', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
  };
  const info = labels[reason];
  return (
    <span className={`inline-flex items-center px-1.5 py-0.5 rounded border text-[10px] font-bold ${info.cls}`}>
      {isBn ? info.bn : info.en}
    </span>
  );
}

interface SupplierSearchCardProps {
  dp: DropbazarProductDto;
  matchReason: SupplierMatchReason;
  localProd?: AdminProduct;
  alreadyImported: boolean;
  autoPreviewLabel: string | null;
  importStatus: ImportItemStatus;
  isBn: boolean;
  onImport: (dp: DropbazarProductDto, openEditorAfter: boolean) => void;
  onEditExisting: (product: AdminProduct) => void;
}

const SupplierSearchCard = React.memo<SupplierSearchCardProps>(
  ({
    dp,
    matchReason,
    localProd,
    alreadyImported,
    autoPreviewLabel,
    importStatus,
    isBn,
    onImport,
    onEditExisting,
  }) => {
    const isLive = Boolean(localProd && !localProd.isArchived && localProd.status === 'active');
    const statusBadge = localProd ? getLocalStatusLabel(localProd, isBn) : null;
    const isSaving = importStatus === 'saving';
    const isSaved = importStatus === 'saved';
    const isError = importStatus === 'error';

    const snippet = useMemo(() => buildDescriptionSnippet(dp.description, 95), [dp.description]);
    const photoCount = useMemo(
      () =>
        new Set(
          [dp.thumbnail, ...(dp.images || [])].filter(
            (u): u is string => typeof u === 'string' && u.startsWith('https://')
          )
        ).size,
      [dp.thumbnail, dp.images]
    );

    return (
      <div className="rounded-xl border border-slate-200 bg-white p-3 flex flex-col gap-2.5 hover:border-blue-300 transition-colors [content-visibility:auto] [contain-intrinsic-size:185px]">
        <div className="flex gap-3">
          <div className="relative w-20 h-20 rounded-lg overflow-hidden bg-slate-100 border border-slate-200 shrink-0">
            {dp.thumbnail ? (
              <img
                src={dp.thumbnail}
                alt={dp.title}
                className="w-full h-full object-cover"
                loading="lazy"
                decoding="async"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-[10px] text-slate-400">
                No photo
              </div>
            )}
            {photoCount > 1 && (
              <span className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded bg-black/70 text-white text-[9px] font-bold">
                {Math.min(photoCount, 6)} {isBn ? 'ছবি' : 'imgs'}
              </span>
            )}
          </div>

          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-center gap-1">
              {renderMatchBadge(matchReason, isBn)}
              {statusBadge && (
                <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold ${statusBadge.className}`}>
                  {statusBadge.label}
                </span>
              )}
              {!localProd && alreadyImported && (
                <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold bg-slate-200 text-slate-700">
                  {isBn ? 'ইমপোর্ট করা' : 'Imported'}
                </span>
              )}
            </div>
            <h3 className="text-xs sm:text-[13px] font-bold text-slate-900 line-clamp-2 leading-snug">
              {dp.title}
            </h3>
            <p className="text-[11px] font-mono text-slate-500">
              SKU: <strong className="text-slate-700">DB-{dp.id}</strong> · ID: {dp.id}
            </p>
            {snippet && (
              <p className="text-[11px] text-slate-500 line-clamp-2 leading-snug">{snippet}</p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] pt-1 border-t border-slate-100">
          <div className="flex items-center gap-2 tabular-nums">
            <span className="font-bold text-slate-900">
              {isBn ? 'কস্ট:' : 'Cost:'} {formatBDT(dp.price)}
            </span>
            {dp.suggested_price ? (
              <span className="text-slate-500">MRP: {formatBDT(dp.suggested_price)}</span>
            ) : null}
          </div>
          <span
            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
              dp.stock ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'
            }`}
          >
            {dp.stock ? (isBn ? 'স্টকে আছে' : 'In Stock') : isBn ? 'স্টক আউট' : 'Out of Stock'}
          </span>
        </div>

        {autoPreviewLabel && (
          <p className="text-[10px] font-semibold text-blue-700">
            {isBn ? 'অটো →' : 'Auto →'} {autoPreviewLabel}
          </p>
        )}

        <div className="flex items-center gap-2 pt-0.5">
          {isSaved ? (
            <div className="flex-1 h-9 px-3 rounded-lg bg-emerald-600 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5">
              <Check className="w-4 h-4 stroke-[3]" />
              <span>{isBn ? 'সেভ' : 'Saved'}</span>
            </div>
          ) : localProd ? (
            <button
              type="button"
              onClick={() => onEditExisting(localProd)}
              className="flex-1 h-9 px-3 rounded-lg bg-[#0B5FD7] hover:bg-[#084BB0] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Pencil className="w-3.5 h-3.5" />
              <span>
                {isLive
                  ? isBn
                    ? 'এডিট করুন'
                    : 'Edit Product'
                  : isBn
                    ? 'এডিট ও পাবলিশ'
                    : 'Edit & Publish'}
              </span>
            </button>
          ) : (
            <>
              <button
                type="button"
                disabled={isSaving}
                onClick={() => onImport(dp, true)}
                className="flex-1 h-9 px-3 rounded-lg bg-[#0B5FD7] hover:bg-[#084BB0] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-60 cursor-pointer"
              >
                {isSaving ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Pencil className="w-3.5 h-3.5" />
                )}
                <span>{isBn ? 'ইমপোর্ট ও এডিট' : 'Import & Edit'}</span>
              </button>
              <button
                type="button"
                disabled={isSaving}
                onClick={() => onImport(dp, false)}
                className={`h-9 px-3 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1 disabled:opacity-60 whitespace-nowrap cursor-pointer ${
                  isError
                    ? 'bg-rose-600 text-white hover:bg-rose-700'
                    : 'border border-slate-300 bg-white hover:bg-slate-50 text-slate-800'
                }`}
              >
                {isSaving ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : isError ? (
                  <X className="w-4 h-4 stroke-[3]" />
                ) : (
                  <PackagePlus className="w-3.5 h-3.5" />
                )}
                <span>
                  {isError
                    ? isBn
                      ? 'আবার'
                      : 'Retry'
                    : isBn
                      ? 'ড্রাফট যোগ'
                      : 'Add Draft'}
                </span>
              </button>
            </>
          )}
        </div>
      </div>
    );
  }
);
SupplierSearchCard.displayName = 'SupplierSearchCard';

export const SupplierProductSearchModal: React.FC<SupplierProductSearchModalProps> = ({
  categories,
  existingProducts,
  defaultTargetCategorySlug,
  lang,
  onClose,
  onImported,
  onProductImported,
  onEditProduct,
}) => {
  const isBn = lang === 'bn';
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const sentinelRef = useRef<HTMLDivElement | null>(null);

  const [platform, setPlatform] = useState<SupplierPlatformOption>('dropbazarbd');
  const [targetCategorySlug, setTargetCategorySlug] = useState<string>(
    defaultTargetCategorySlug && defaultTargetCategorySlug !== 'all'
      ? defaultTargetCategorySlug
      : '__auto__'
  );
  const [hideImported, setHideImported] = useState(true);

  const [statusLoading, setStatusLoading] = useState(true);
  const [status, setStatus] = useState<DropbazarStatusResponse | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);

  const [supplierCategories, setSupplierCategories] = useState<DropbazarCategoryDto[]>([]);
  const [supplierCategoryId, setSupplierCategoryId] = useState<string>('');
  const [query, setQuery] = useState('');
  const [activeQuery, setActiveQuery] = useState('');

  const [rawResults, setRawResults] = useState<DropbazarProductDto[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [usedFallbackScan, setUsedFallbackScan] = useState(false);

  const [importStatusById, setImportStatusById] = useState<Record<number, ImportItemStatus>>({});
  const [recentlyImportedIds, setRecentlyImportedIds] = useState<Record<string, AdminProduct>>({});
  const [justImportedVisibleIds, setJustImportedVisibleIds] = useState<Set<number>>(() => new Set());
  const [compactBadge, setCompactBadge] = useState<{ tone: 'success' | 'error'; id: number } | null>(
    null
  );

  // Refs for performance, prefetch, and race safety
  const mountedRef = useRef(true);
  const reqSeqRef = useRef(0);
  const prefetchRef = useRef<PrefetchedModalPage | null>(null);
  const prefetchInFlightRef = useRef<string | null>(null);
  const autoFillCountRef = useRef(0);
  const pendingTimersRef = useRef<number[]>([]);
  const debouncedSyncRef = useRef<number | null>(null);
  const autoCatCacheRef = useRef<Map<string, string>>(new Map());
  const loadingMoreRef = useRef(false);
  const loadingRef = useRef(false);

  useEffect(() => {
    loadingMoreRef.current = loadingMore;
  }, [loadingMore]);

  useEffect(() => {
    loadingRef.current = loading;
  }, [loading]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      for (const id of pendingTimersRef.current) window.clearTimeout(id);
      pendingTimersRef.current = [];
      if (debouncedSyncRef.current !== null) window.clearTimeout(debouncedSyncRef.current);
    };
  }, []);

  const flashCompactBadge = useCallback((tone: 'success' | 'error', productId: number) => {
    setCompactBadge({ tone, id: productId });
    const t = window.setTimeout(() => {
      if (!mountedRef.current) return;
      setCompactBadge((curr) => (curr && curr.id === productId && curr.tone === tone ? null : curr));
    }, tone === 'error' ? 1800 : 1100);
    pendingTimersRef.current.push(t);
  }, []);

  const scheduleFallbackSync = useCallback(() => {
    if (onProductImported) return;
    if (debouncedSyncRef.current !== null) window.clearTimeout(debouncedSyncRef.current);
    debouncedSyncRef.current = window.setTimeout(() => {
      debouncedSyncRef.current = null;
      if (mountedRef.current) void onImported();
    }, 1800);
  }, [onProductImported, onImported]);

  // Escape closes modal
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  useEffect(() => {
    const t = window.setTimeout(() => searchInputRef.current?.focus(), 80);
    return () => window.clearTimeout(t);
  }, []);

  const localProductIndex = useMemo(
    () => buildSupplierLocalProductIndex(existingProducts, [], 'dropbazarbd', recentlyImportedIds),
    [existingProducts, recentlyImportedIds]
  );

  const catSignature = useMemo(() => categories.map((c) => c.slug).join(','), [categories]);
  useEffect(() => {
    autoCatCacheRef.current.clear();
  }, [catSignature]);

  const getAutoPreviewLabel = useCallback(
    (dp: DropbazarProductDto): string | null => {
      if (targetCategorySlug !== '__auto__') return null;
      const key = `${dp.id}:${lang}`;
      const hit = autoCatCacheRef.current.get(key);
      if (hit) return hit;
      const auto = suggestProductCategory({
        name: dp.title,
        description: dp.description,
        sourceCategoryNames: (dp.categories || []).map((c) => c.name).filter(Boolean),
        categories,
      });
      const label = isBn && auto.categoryNameBn ? auto.categoryNameBn : auto.categoryName;
      autoCatCacheRef.current.set(key, label);
      return label;
    },
    [targetCategorySlug, categories, lang, isBn]
  );

  const checkStatus = useCallback(async () => {
    setStatusLoading(true);
    setStatusError(null);
    try {
      const s = await dropbazarClient.getStatus();
      if (!mountedRef.current) return;
      setStatus(s);
      if (s.configured) {
        try {
          const catRes = await dropbazarClient.getCategories();
          if (mountedRef.current) setSupplierCategories(catRes.categories || []);
        } catch {
          // Non-fatal
        }
      }
    } catch (err) {
      if (mountedRef.current) {
        setStatusError(err instanceof Error ? err.message : 'Failed to check supplier API status.');
      }
    } finally {
      if (mountedRef.current) setStatusLoading(false);
    }
  }, []);

  useEffect(() => {
    if (platform === 'dropbazarbd') {
      void checkStatus();
    }
  }, [platform, checkStatus]);

  const runSearch = useCallback(
    async (opts?: { page?: number; append?: boolean; queryOverride?: string; catOverride?: string }) => {
      if (platform !== 'dropbazarbd' || !status?.configured) return;
      const targetPage = Math.max(1, opts?.page ?? 1);
      const isAppend = Boolean(opts?.append && targetPage > 1);
      const q = (opts?.queryOverride !== undefined ? opts.queryOverride : query).trim();
      const supCatId = opts?.catOverride !== undefined ? opts.catOverride : supplierCategoryId;
      const filterKey = `${supCatId}|${q}`;

      if (!isAppend) {
        autoFillCountRef.current = 0;
        prefetchRef.current = null;
        setUsedFallbackScan(false);
        setActiveQuery(q);
      }

      // Instant consume from silent background prefetch cache
      if (
        isAppend &&
        prefetchRef.current &&
        prefetchRef.current.filterKey === filterKey &&
        prefetchRef.current.page === targetPage
      ) {
        const cached = prefetchRef.current;
        prefetchRef.current = null;
        setRawResults((prev) => {
          const seen = new Set(prev.map((p) => p.id));
          const additions = cached.items.filter((p) => !seen.has(p.id));
          return additions.length > 0 ? [...prev, ...additions] : prev;
        });
        setPage(targetPage);
        setHasMore(cached.hasMore);
        return;
      }

      if (isAppend && loadingMoreRef.current) return;

      const reqSeq = isAppend ? reqSeqRef.current : ++reqSeqRef.current;
      if (isAppend) {
        setLoadingMore(true);
        loadingMoreRef.current = true;
      } else {
        setLoading(true);
        loadingRef.current = true;
      }
      setSearchError(null);

      try {
        const numericId = !isAppend ? extractNumericSupplierId(q) : null;
        const collected: DropbazarProductDto[] = [];
        const seen = new Set<number>();
        const pushUnique = (item: DropbazarProductDto | null | undefined) => {
          if (!item || typeof item.id !== 'number' || seen.has(item.id)) return;
          seen.add(item.id);
          collected.push(item);
        };

        if (numericId) {
          try {
            const byIdRes = await dropbazarClient.getProductById(numericId);
            const rawProd = byIdRes?.product as
              | (DropbazarProductDto & { product?: DropbazarProductDto })
              | undefined;
            const unwrapped = rawProd?.product?.id ? rawProd.product : rawProd;
            if (unwrapped?.id) pushUnique(unwrapped);
          } catch {
            // Fall through to standard search
          }
        }

        const prodRes = await dropbazarClient.getProducts({
          category_id: supCatId ? Number(supCatId) : undefined,
          search: q || undefined,
          page: targetPage,
          per_page: PER_PAGE,
        });
        const directItems = prodRes.products || [];
        for (const item of directItems) pushUnique(item);

        let didFallback = false;
        if (!isAppend && q && collected.length === 0) {
          didFallback = true;
          const fallbackTokens = extractSearchFallbackTokens(q, 2);
          for (const token of fallbackTokens) {
            if (token.toLowerCase() === q.toLowerCase()) continue;
            try {
              const fbRes = await dropbazarClient.getProducts({
                category_id: supCatId ? Number(supCatId) : undefined,
                search: token,
                page: 1,
                per_page: PER_PAGE,
              });
              for (const item of fbRes.products || []) pushUnique(item);
              if (collected.length > 0) break;
            } catch {
              // continue
            }
          }

          if (collected.length === 0) {
            try {
              const scanRes = await dropbazarClient.getProducts({
                category_id: supCatId ? Number(supCatId) : undefined,
                page: 1,
                per_page: 100,
              });
              for (const item of scanRes.products || []) {
                if (matchesSupplierProductQuery(item, q).matches) {
                  pushUnique(item);
                }
              }
            } catch {
              // leave empty
            }
          }
        }

        if (!mountedRef.current || (!isAppend && reqSeq !== reqSeqRef.current)) return;

        setUsedFallbackScan(didFallback && collected.length > 0);
        setRawResults((prev) => {
          if (!isAppend) return collected;
          const existing = new Set(prev.map((p) => p.id));
          const additions = collected.filter((p) => !existing.has(p.id));
          return additions.length > 0 ? [...prev, ...additions] : prev;
        });

        const meta = (prodRes.meta || {}) as Record<string, unknown>;
        setPage(targetPage);
        setHasMore(
          typeof meta.has_more === 'boolean' ? meta.has_more : directItems.length >= PER_PAGE
        );
      } catch (err) {
        if (!mountedRef.current || (!isAppend && reqSeq !== reqSeqRef.current)) return;
        setSearchError(
          toCustomerSafeError(
            err,
            lang,
            'সাপ্লায়ার প্ল্যাটফর্মে সার্চ করা যায়নি। একটু পরে আবার চেষ্টা করুন।',
            'Could not search the supplier platform. Please try again.'
          )
        );
      } finally {
        if (mountedRef.current && (isAppend || reqSeq === reqSeqRef.current)) {
          setLoading(false);
          loadingRef.current = false;
          setLoadingMore(false);
          loadingMoreRef.current = false;
        }
      }
    },
    [platform, status?.configured, query, supplierCategoryId, lang]
  );

  useEffect(() => {
    if (platform === 'dropbazarbd' && status?.configured && rawResults.length === 0 && !activeQuery) {
      void runSearch({ page: 1, queryOverride: '' });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [platform, status?.configured]);

  // Silent background prefetch of next page inside modal
  useEffect(() => {
    if (platform !== 'dropbazarbd' || !status?.configured) return;
    if (loading || loadingMore || !hasMore || rawResults.length === 0) return;

    const nextPage = page + 1;
    const filterKey = `${supplierCategoryId}|${activeQuery.trim()}`;
    const signature = `${filterKey}#${nextPage}`;
    if (
      prefetchRef.current &&
      prefetchRef.current.filterKey === filterKey &&
      prefetchRef.current.page === nextPage
    ) {
      return;
    }
    if (prefetchInFlightRef.current === signature) return;

    return scheduleIdleWork(() => {
      if (!mountedRef.current || prefetchInFlightRef.current === signature) return;
      prefetchInFlightRef.current = signature;
      const currentSeq = reqSeqRef.current;

      void dropbazarClient
        .getProducts({
          category_id: supplierCategoryId ? Number(supplierCategoryId) : undefined,
          search: activeQuery.trim() || undefined,
          page: nextPage,
          per_page: PER_PAGE,
        })
        .then((res) => {
          if (!mountedRef.current || reqSeqRef.current !== currentSeq) return;
          const items = res.products || [];
          const meta = (res.meta || {}) as Record<string, unknown>;
          prefetchRef.current = {
            filterKey,
            page: nextPage,
            items,
            hasMore: typeof meta.has_more === 'boolean' ? meta.has_more : items.length >= PER_PAGE,
          };
        })
        .catch(() => {
          // Silent prefetch failure ignored
        })
        .finally(() => {
          if (prefetchInFlightRef.current === signature) prefetchInFlightRef.current = null;
        });
    }, 350);
  }, [platform, status?.configured, loading, loadingMore, hasMore, rawResults.length, page, supplierCategoryId, activeQuery]);

  const { rankedRows, hiddenImportedCount } = useMemo(() => {
    const q = activeQuery.trim();
    let hidden = 0;
    const rows: RankedProductRow[] = [];

    for (const product of rawResults) {
      const isImported = localProductIndex.importedIds.has(String(product.id));
      if (hideImported && isImported && !justImportedVisibleIds.has(product.id)) {
        hidden += 1;
        continue;
      }
      if (!q) {
        rows.push({ product, matchReason: null, score: 0 });
      } else {
        const res = matchesSupplierProductQuery(product, q);
        rows.push({
          product,
          matchReason: res.matchReason,
          score: res.matches ? res.score : 10,
        });
      }
    }

    if (q) {
      rows.sort((a, b) => b.score - a.score);
    }
    return { rankedRows: rows, hiddenImportedCount: hidden };
  }, [rawResults, activeQuery, localProductIndex.importedIds, hideImported, justImportedVisibleIds]);

  // Auto-skip pages if most loaded items are already imported
  useEffect(() => {
    if (platform !== 'dropbazarbd' || !status?.configured || !hideImported) return;
    if (loading || loadingMore || !hasMore || rawResults.length === 0) return;
    if (rankedRows.length >= AUTO_FILL_MIN_VISIBLE) {
      autoFillCountRef.current = 0;
      return;
    }
    if (autoFillCountRef.current >= AUTO_FILL_MAX_BURST) return;

    autoFillCountRef.current += 1;
    const t = window.setTimeout(() => {
      if (mountedRef.current) {
        void runSearch({ page: page + 1, append: true, queryOverride: activeQuery });
      }
    }, 180);
    return () => window.clearTimeout(t);
  }, [platform, status?.configured, hideImported, loading, loadingMore, hasMore, rawResults.length, rankedRows.length, page, activeQuery, runSearch]);

  // Automatic infinite scroll inside the modal body
  useEffect(() => {
    if (platform !== 'dropbazarbd' || !status?.configured) return;
    const el = sentinelRef.current;
    const root = scrollContainerRef.current;
    if (!el || !root || typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        if (loadingRef.current || loadingMoreRef.current || !hasMore || rawResults.length === 0) {
          return;
        }
        autoFillCountRef.current = 0;
        void runSearch({ page: page + 1, append: true, queryOverride: activeQuery });
      },
      { root, rootMargin: '500px 0px' }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [platform, status?.configured, hasMore, rawResults.length, page, activeQuery, runSearch]);

  const handleImport = useCallback(
    async (dp: DropbazarProductDto, openEditorAfter: boolean) => {
      const productId = dp.id;
      setImportStatusById((prev) =>
        prev[productId] === 'saving' ? prev : { ...prev, [productId]: 'saving' }
      );
      try {
        const { product: draftProduct } = buildDropbazarDraftProduct(dp, {
          categories,
          targetCategorySlug,
        });

        await adminSaveProduct(draftProduct);
        try {
          await adminSaveProductSupplierMapping({
            localProductId: draftProduct.id,
            primarySupplierId: 'dropbazarbd',
            externalProductId: String(productId),
            externalSku: `DB-${productId}`,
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
        }

        if (!mountedRef.current) return;

        setRecentlyImportedIds((prev) => ({ ...prev, [String(productId)]: draftProduct }));
        setJustImportedVisibleIds((prev) => {
          const next = new Set(prev);
          next.add(productId);
          return next;
        });
        setImportStatusById((prev) => ({ ...prev, [productId]: 'saved' }));
        flashCompactBadge('success', productId);

        onProductImported?.(draftProduct);
        scheduleFallbackSync();

        if (openEditorAfter) {
          onClose();
          onEditProduct(draftProduct);
          return;
        }

        const hideTimer = window.setTimeout(() => {
          if (!mountedRef.current) return;
          setJustImportedVisibleIds((prev) => {
            if (!prev.has(productId)) return prev;
            const next = new Set(prev);
            next.delete(productId);
            return next;
          });
        }, 650);
        pendingTimersRef.current.push(hideTimer);
      } catch (err) {
        console.warn('Supplier search import failed:', err);
        if (!mountedRef.current) return;
        setImportStatusById((prev) => ({ ...prev, [productId]: 'error' }));
        flashCompactBadge('error', productId);
      }
    },
    [categories, targetCategorySlug, flashCompactBadge, onProductImported, scheduleFallbackSync, onClose, onEditProduct]
  );

  const handleEditExisting = useCallback(
    (product: AdminProduct) => {
      onClose();
      onEditProduct(product);
    },
    [onClose, onEditProduct]
  );

  const selectedPlatformMeta = PLATFORM_OPTIONS.find((p) => p.id === platform)!;
  const targetCatObj =
    targetCategorySlug && targetCategorySlug !== '__auto__'
      ? categories.find((c) => c.slug === targetCategorySlug)
      : null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={isBn ? 'সাপ্লায়ার প্ল্যাটফর্মে পণ্য খুঁজুন ও ইমপোর্ট করুন' : 'Search & Import Supplier Products'}
    >
      <div
        className="fixed inset-0 bg-[#0F172A]/65 backdrop-blur-[2px]"
        onClick={onClose}
      />

      <div className="relative z-10 w-full max-w-4xl max-h-[92vh] bg-white rounded-2xl border border-slate-200 shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-4 sm:px-5 py-3.5 bg-[#131921] text-white flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h2 className="font-display text-sm sm:text-base font-extrabold flex items-center gap-2">
              <Plug className="w-4 h-4 text-[#FFD814] shrink-0" />
              <span className="truncate">
                {isBn ? 'সাপ্লায়ার প্ল্যাটফর্মে খুঁজুন ও ইমপোর্ট করুন' : 'Search & Import from Suppliers'}
              </span>
            </h2>
            <p className="text-[11px] text-white/70 truncate mt-0.5">
              {isBn
                ? 'স্ক্রল করলেই পরের পেজ অটো লোড হবে। আগে ইমপোর্ট করা পণ্য ডিফল্টভাবে লুকানো থাকে।'
                : 'Scroll to auto-load more. Already-imported items are hidden by default.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={isBn ? 'বন্ধ করুন' : 'Close'}
            className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Controls */}
        <div className="p-3.5 sm:p-4 border-b border-slate-200 bg-slate-50 space-y-3 shrink-0">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">
                {isBn ? 'টার্গেট ক্যাটাগরি (কোন ক্যাটাগরিতে যোগ হবে)' : 'Target Store Category'}
              </label>
              <select
                value={targetCategorySlug}
                onChange={(e) => setTargetCategorySlug(e.target.value)}
                className="w-full h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-900 focus:border-[#0B5FD7] focus:outline-none"
              >
                <option value="__auto__">
                  {isBn ? '✨ অটো-ক্যাটাগরি (টাইটেল/বিবরণ অনুযায়ী)' : '✨ Auto-Detect Best Category'}
                </option>
                {categories
                  .filter((c) => !c.isArchived)
                  .map((c) => (
                    <option key={c.id} value={c.slug}>
                      {isBn && c.nameBn ? `${c.nameBn} (${c.name})` : c.name}
                    </option>
                  ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">
                {isBn ? 'সাপ্লায়ার প্ল্যাটফর্ম' : 'Supplier Platform'}
              </label>
              <select
                value={platform}
                onChange={(e) => setPlatform(e.target.value as SupplierPlatformOption)}
                className="w-full h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-900 focus:border-[#0B5FD7] focus:outline-none"
              >
                {PLATFORM_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}{' '}
                    {opt.liveApiSupported
                      ? isBn
                        ? '(লাইভ API সার্চ)'
                        : '(Live API Search)'
                      : isBn
                        ? '(ম্যানুয়াল / API সংযুক্ত নেই)'
                        : '(Manual / No API yet)'}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {selectedPlatformMeta.liveApiSupported && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void runSearch({ page: 1 });
              }}
              className="flex flex-wrap sm:flex-nowrap items-center gap-2"
            >
              <div className="relative flex-1 min-w-[180px]">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  ref={searchInputRef}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={
                    isBn
                      ? 'টাইটেল, বিবরণ, SKU (যেমন DB-5055) বা ID (5055)...'
                      : 'Search title, description, SKU (DB-5055), or ID...'
                  }
                  className="w-full h-10 pl-9 pr-8 rounded-lg border border-slate-300 bg-white text-xs sm:text-sm focus:border-[#0B5FD7] focus:ring-2 focus:ring-blue-500/20 focus:outline-none"
                />
                {query && (
                  <button
                    type="button"
                    aria-label={isBn ? 'মুছুন' : 'Clear'}
                    onClick={() => {
                      setQuery('');
                      void runSearch({ page: 1, queryOverride: '' });
                    }}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {supplierCategories.length > 0 && (
                <select
                  aria-label={isBn ? 'সাপ্লায়ার ক্যাটাগরি ফিল্টার' : 'Filter by supplier category'}
                  value={supplierCategoryId}
                  onChange={(e) => {
                    const nextVal = e.target.value;
                    setSupplierCategoryId(nextVal);
                    void runSearch({ page: 1, catOverride: nextVal });
                  }}
                  className="h-10 px-2.5 rounded-lg border border-slate-300 bg-white text-xs max-w-[160px] truncate"
                >
                  <option value="">{isBn ? 'সব সাপ্লায়ার ক্যাটাগরি' : 'All supplier cats'}</option>
                  {supplierCategories.map((sc) => (
                    <option key={sc.id} value={String(sc.id)}>
                      {sc.name}
                    </option>
                  ))}
                </select>
              )}

              <button
                type="button"
                onClick={() => setHideImported((prev) => !prev)}
                className={`h-10 px-3 rounded-lg border text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                  hideImported
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800 hover:bg-emerald-100/70'
                    : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                }`}
              >
                {hideImported ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                <span>
                  {hideImported
                    ? isBn
                      ? `নতুন${hiddenImportedCount > 0 ? ` (${hiddenImportedCount})` : ''}`
                      : `New${hiddenImportedCount > 0 ? ` (${hiddenImportedCount})` : ''}`
                    : isBn
                      ? 'সবগুলো'
                      : 'All'}
                </span>
              </button>

              <button
                type="submit"
                disabled={loading || !status?.configured}
                className="h-10 px-4 rounded-lg bg-[#0B5FD7] hover:bg-[#084BB0] text-white text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap disabled:opacity-50 cursor-pointer"
              >
                {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
                <span>{isBn ? 'খুঁজুন' : 'Search'}</span>
              </button>
            </form>
          )}

          {targetCatObj && (
            <p className="text-[11px] font-semibold text-[#0B5FD7] flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              <span>
                {isBn
                  ? `ইমপোর্ট করলে সরাসরি "${targetCatObj.nameBn || targetCatObj.name}" ক্যাটাগরিতে ড্রাফট হিসেবে যোগ হবে।`
                  : `Imported products will be placed directly into "${targetCatObj.name}" as Draft.`}
              </span>
            </p>
          )}
        </div>

        {/* Body */}
        <div ref={scrollContainerRef} className="flex-1 overflow-y-auto p-3.5 sm:p-4 space-y-3">
          {!selectedPlatformMeta.liveApiSupported ? (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-5 text-center space-y-2">
              <Plug className="w-7 h-7 text-amber-700 mx-auto" />
              <p className="text-sm font-bold text-amber-950">
                {isBn
                  ? `${selectedPlatformMeta.label}-এর লাইভ সার্চ API এখনো সংযুক্ত নয়`
                  : `${selectedPlatformMeta.label} Live Search API Not Connected Yet`}
              </p>
              <p className="text-xs text-amber-800 max-w-md mx-auto leading-relaxed">
                {isBn
                  ? 'এই প্ল্যাটফর্মটির কোনো API টোকেন সংযুক্ত না থাকায় সরাসরি সার্চ করা যাচ্ছে না। আপাতত DropbazarBD বেছে নিন অথবা CSV/JSON ইমপোর্ট / ম্যানুয়ালি পণ্য যোগ করুন।'
                  : 'This platform does not have server-side API credentials configured yet. Switch to DropbazarBD for live search, or add/import products manually.'}
              </p>
              <button
                type="button"
                onClick={() => setPlatform('dropbazarbd')}
                className="h-9 px-4 rounded-lg bg-[#0B5FD7] text-white text-xs font-bold cursor-pointer"
              >
                {isBn ? 'DropbazarBD-তে খুঁজুন' : 'Search DropbazarBD Instead'}
              </button>
            </div>
          ) : statusLoading ? (
            <div className="py-12 text-center text-xs font-semibold text-slate-500 space-y-2">
              <Loader2 className="w-6 h-6 animate-spin text-[#0B5FD7] mx-auto" />
              <p>{isBn ? 'সাপ্লায়ার API যাচাই হচ্ছে...' : 'Checking supplier API connection...'}</p>
            </div>
          ) : statusError || !status?.configured ? (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 sm:p-5 flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
              <div className="space-y-1.5 text-xs text-amber-900">
                <p className="font-bold text-sm">
                  {isBn
                    ? 'এই পরিবেশে DropbazarBD API টোকেন সেট করা নেই'
                    : 'DropbazarBD API Token Not Set in This Environment'}
                </p>
                <p className="leading-relaxed">
                  {statusError ||
                    (isBn
                      ? 'আপনার লাইভ Vercel ওয়েবসাইটে (www.bazarmartbd.com) DROPBAZAR_API_TOKEN সেট করা থাকলে সেখানে এই লাইভ সার্চ সাথে সাথেই কাজ করবে।'
                      : 'On your deployed Vercel site (www.bazarmartbd.com) where DROPBAZAR_API_TOKEN is configured, live title/description/SKU search works immediately.')}
                </p>
                <button
                  type="button"
                  onClick={() => void checkStatus()}
                  className="h-8 px-3 rounded-lg bg-white border border-amber-300 text-amber-900 font-bold inline-flex items-center gap-1 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>{isBn ? 'আবার যাচাই করুন' : 'Retry Connection'}</span>
                </button>
              </div>
            </div>
          ) : searchError ? (
            <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-semibold text-red-700">
              {searchError}
            </div>
          ) : loading ? (
            <div className="py-12 text-center text-xs font-semibold text-slate-500 space-y-2">
              <Loader2 className="w-6 h-6 animate-spin text-[#0B5FD7] mx-auto" />
              <p>
                {activeQuery
                  ? isBn
                    ? `“${activeQuery}” খোঁজা হচ্ছে...`
                    : `Searching for “${activeQuery}”...`
                  : isBn
                    ? 'সাপ্লায়ার ক্যাটালগ লোড হচ্ছে...'
                    : 'Loading supplier catalog...'}
              </p>
            </div>
          ) : rawResults.length === 0 ? (
            <div className="py-12 text-center space-y-2">
              <Search className="w-7 h-7 text-slate-300 mx-auto" />
              <p className="text-sm font-bold text-slate-700">
                {isBn ? 'কোনো মিল পাওয়া যায়নি' : 'No matching products found'}
              </p>
              <p className="text-xs text-slate-500 max-w-sm mx-auto">
                {isBn
                  ? 'ছোট কীওয়ার্ড, বিবরণের একটি শব্দ, অথবা সরাসরি SKU/ID (যেমন 5055 বা DB-5055) দিয়ে আবার চেষ্টা করুন।'
                  : 'Try a shorter keyword, a word from the description, or an exact SKU/ID (like 5055 or DB-5055).'}
              </p>
            </div>
          ) : rankedRows.length === 0 ? (
            <div className="py-10 text-center space-y-2 border border-dashed border-slate-300 rounded-xl bg-slate-50">
              <CheckCircle2 className="w-6 h-6 text-emerald-600 mx-auto" />
              <p className="text-xs font-bold text-slate-800">
                {loadingMore
                  ? isBn
                    ? 'আরও নতুন পণ্য খোঁজা হচ্ছে...'
                    : 'Looking for more unimported products...'
                  : isBn
                    ? `লোড হওয়া সব ${hiddenImportedCount}টি পণ্য আগেই ইমপোর্ট করা আছে।`
                    : `All ${hiddenImportedCount} loaded products are already imported.`}
              </p>
              {!loadingMore && (
                <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                  {hasMore && (
                    <button
                      type="button"
                      onClick={() => {
                        autoFillCountRef.current = 0;
                        void runSearch({ page: page + 1, append: true, queryOverride: activeQuery });
                      }}
                      className="h-8 px-3 rounded-lg bg-[#0B5FD7] text-white text-xs font-bold cursor-pointer"
                    >
                      {isBn ? 'পরের ব্যাচ আনুন' : 'Scan Next Batch'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setHideImported(false)}
                    className="h-8 px-3 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 cursor-pointer"
                  >
                    {isBn ? 'ইমপোর্ট করাগুলো দেখুন' : 'Show Imported'}
                  </button>
                </div>
              )}
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
                <span>
                  {isBn
                    ? `${rankedRows.length}টি পণ্য দেখাচ্ছে${hiddenImportedCount > 0 ? ` (লুকানো: ${hiddenImportedCount})` : ''}${activeQuery ? ` (“${activeQuery}”)` : ''}`
                    : `${rankedRows.length} product${rankedRows.length === 1 ? '' : 's'} shown${hiddenImportedCount > 0 ? ` (${hiddenImportedCount} hidden)` : ''}${activeQuery ? ` for “${activeQuery}”` : ''}`}
                </span>
                {usedFallbackScan && (
                  <span className="inline-flex items-center gap-1 text-purple-700 font-semibold">
                    <Sparkles className="w-3 h-3" />
                    {isBn ? 'বিবরণ/কীওয়ার্ড স্ক্যান করে পাওয়া গেছে' : 'Matched via keyword/description scan'}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {rankedRows.map(({ product: dp, matchReason }) => {
                  const idStr = String(dp.id);
                  return (
                    <SupplierSearchCard
                      key={dp.id}
                      dp={dp}
                      matchReason={matchReason}
                      localProd={localProductIndex.byExternalId.get(idStr)}
                      alreadyImported={localProductIndex.importedIds.has(idStr)}
                      autoPreviewLabel={getAutoPreviewLabel(dp)}
                      importStatus={importStatusById[dp.id] || 'idle'}
                      isBn={isBn}
                      onImport={handleImport}
                      onEditExisting={handleEditExisting}
                    />
                  );
                })}
              </div>
            </>
          )}

          {/* Infinite scroll sentinel */}
          {!loading && rawResults.length > 0 && (
            <div ref={sentinelRef} className="pt-2 flex items-center justify-center text-xs text-slate-500">
              {loadingMore ? (
                <div className="inline-flex items-center gap-2 py-2 font-medium text-[#0B5FD7]">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>{isBn ? 'আরও পণ্য লোড হচ্ছে...' : 'Loading more...'}</span>
                </div>
              ) : !hasMore ? (
                <span className="text-[11px] py-2">
                  {isBn ? 'সব পণ্য দেখানো হয়েছে' : 'End of results'}
                </span>
              ) : null}
            </div>
          )}
        </div>
      </div>

      {/* Minimal circular icon-only tick/cross indicator */}
      {compactBadge && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-6 right-6 z-[70] w-11 h-11 rounded-full shadow-lg flex items-center justify-center pointer-events-none ${
            compactBadge.tone === 'success' ? 'bg-emerald-600 text-white' : 'bg-rose-600 text-white'
          }`}
        >
          {compactBadge.tone === 'success' ? (
            <Check className="w-6 h-6 stroke-[3]" />
          ) : (
            <X className="w-6 h-6 stroke-[3]" />
          )}
        </div>
      )}
    </div>
  );
};
