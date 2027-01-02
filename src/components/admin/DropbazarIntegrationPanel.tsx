import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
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
  X,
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
import {
  buildDropbazarDraftProduct,
  buildSupplierLocalProductIndex,
} from '../../utils/dropbazarImport';

interface DropbazarIntegrationPanelProps {
  products: AdminProduct[];
  categories?: Category[];
  mappings: ProductSupplierMappingRecord[];
  lang: 'en' | 'bn';
  showToast: (message: string, tone?: 'success' | 'error' | 'info') => void;
  onDataChanged: () => void;
  onMappingSaved?: (mapping: ProductSupplierMappingRecord) => void;
  onProductImported?: (product: AdminProduct) => void;
  onProductsChanged?: () => void;
  onOpenProductEditor?: (productId: string) => void;
  onOpenArchivedProducts?: () => void;
}

type InnerView = 'overview' | 'catalog' | 'orders' | 'locations';
type ImportItemStatus = 'idle' | 'saving' | 'saved' | 'error';

interface CatalogMetaState {
  current_page?: number;
  last_page?: number;
  total?: number;
  per_page?: number;
  has_more?: boolean;
}

interface PrefetchedCatalogPage {
  filterKey: string;
  page: number;
  products: DropbazarProductDto[];
  posts: DropbazarPostDto[];
  meta: CatalogMetaState;
}

const PER_PAGE = 48;
const POSTS_PER_PAGE = 30;
const AUTO_FILL_MIN_VISIBLE = 12;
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

function getLocalStatusBadge(
  product: AdminProduct,
  lang: 'en' | 'bn'
): { label: string; className: string } {
  if (product.isArchived || product.status === 'archived') {
    return {
      label: lang === 'bn' ? 'আর্কাইভড / ড্রাফট' : 'Archived / Draft',
      className: 'bg-amber-100 text-amber-900',
    };
  }
  if (product.status === 'draft') {
    return {
      label: lang === 'bn' ? 'ড্রাফট (লুকানো)' : 'Draft (Hidden)',
      className: 'bg-amber-100 text-amber-900',
    };
  }
  if (product.status === 'inactive') {
    return {
      label: lang === 'bn' ? 'নিষ্ক্রিয়' : 'Inactive',
      className: 'bg-slate-200 text-slate-700',
    };
  }
  if (product.status === 'out_of_stock' || product.stock <= 0) {
    return {
      label: lang === 'bn' ? 'স্টক আউট' : 'Out of Stock',
      className: 'bg-rose-100 text-rose-800',
    };
  }
  return {
    label: lang === 'bn' ? 'লাইভ' : 'Live',
    className: 'bg-emerald-100 text-emerald-800',
  };
}

interface DropbazarCatalogCardProps {
  dp: DropbazarProductDto;
  linkedLocal?: AdminProduct;
  alreadyMapped: boolean;
  predictedCategoryName: string;
  importStatus: ImportItemStatus;
  lang: 'en' | 'bn';
  hasEditor: boolean;
  onImport: (dp: DropbazarProductDto) => void;
  onLink: (dp: DropbazarProductDto) => void;
  onEdit: (productId: string) => void;
}

const DropbazarCatalogCard = React.memo<DropbazarCatalogCardProps>(
  ({
    dp,
    linkedLocal,
    alreadyMapped,
    predictedCategoryName,
    importStatus,
    lang,
    hasEditor,
    onImport,
    onLink,
    onEdit,
  }) => {
    const isLive = Boolean(
      linkedLocal && !linkedLocal.isArchived && linkedLocal.status === 'active'
    );
    const inStock = Boolean(dp.stock);
    const statusBadge = linkedLocal ? getLocalStatusBadge(linkedLocal, lang) : null;
    const isSaving = importStatus === 'saving';
    const isSaved = importStatus === 'saved';
    const isError = importStatus === 'error';

    return (
      <div className="border border-[#E2E8F0] rounded-xl p-3 bg-white flex flex-col justify-between gap-3 [content-visibility:auto] [contain-intrinsic-size:170px]">
        <div className="flex gap-3">
          {dp.thumbnail ? (
            <img
              src={dp.thumbnail}
              alt={dp.title}
              loading="lazy"
              decoding="async"
              className="w-16 h-16 rounded-lg object-cover border border-[#E2E8F0] shrink-0 bg-[#F1F5F9]"
            />
          ) : (
            <div className="w-16 h-16 rounded-lg bg-[#F1F5F9] shrink-0" />
          )}
          <div className="min-w-0 flex-1 space-y-1">
            <p className="text-xs font-bold text-[#0F172A] line-clamp-2">{dp.title}</p>
            <div className="flex flex-wrap items-center gap-1.5">
              <p className="text-[11px] font-mono text-[#64748B]">ID: {dp.id}</p>
              {statusBadge && (
                <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${statusBadge.className}`}>
                  {statusBadge.label}
                </span>
              )}
              {!linkedLocal && alreadyMapped && (
                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-200 text-slate-700">
                  {lang === 'bn' ? 'ইমপোর্ট করা' : 'Imported'}
                </span>
              )}
            </div>
            <p className="text-[10px] font-semibold text-[#0B5FD7] bg-blue-50 border border-blue-200 rounded px-1.5 py-0.5 inline-block max-w-full truncate">
              {lang === 'bn' ? 'অটো ক্যাটাগরি: ' : 'Auto → '}
              {predictedCategoryName}
            </p>
            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              <span className="font-bold text-[#0F172A] tabular-nums">Cost: ৳{dp.price}</span>
              {dp.suggested_price ? (
                <span className="text-[#64748B] tabular-nums">MRP: ৳{dp.suggested_price}</span>
              ) : null}
              <span
                className={`font-semibold px-1.5 py-0.5 rounded ${
                  inStock ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'
                }`}
              >
                {inStock ? 'In Stock' : 'Out'}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 pt-2 border-t border-[#F1F5F9]">
          {isSaved ? (
            <div
              className="flex-1 h-8 rounded-lg bg-emerald-600 text-white text-[11px] font-bold inline-flex items-center justify-center gap-1.5"
              aria-label={lang === 'bn' ? 'সেভ হয়েছে' : 'Saved'}
            >
              <Check className="w-4 h-4 stroke-[3]" />
              <span>{lang === 'bn' ? 'সেভ' : 'Saved'}</span>
            </div>
          ) : linkedLocal && hasEditor ? (
            <button
              type="button"
              onClick={() => onEdit(linkedLocal.id)}
              className="flex-1 h-8 rounded-lg bg-[#0B5FD7] text-white text-[11px] font-bold hover:bg-[#084BB0] inline-flex items-center justify-center gap-1 cursor-pointer"
            >
              <Pencil className="w-3.5 h-3.5" />
              <span>
                {lang === 'bn'
                  ? isLive
                    ? 'এডিট করুন'
                    : 'এডিট ও পাবলিশ'
                  : isLive
                    ? 'Edit Product'
                    : 'Edit & Publish'}
              </span>
            </button>
          ) : (
            <button
              type="button"
              disabled={isSaving}
              onClick={() => onImport(dp)}
              aria-label={isError ? 'Retry import' : 'Import draft'}
              className={`flex-1 h-8 rounded-lg text-white text-[11px] font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors disabled:opacity-75 ${
                isError ? 'bg-rose-600 hover:bg-rose-700' : 'bg-[#131921] hover:bg-[#232F3E]'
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
                {isSaving
                  ? lang === 'bn'
                    ? 'সেভ...'
                    : 'Saving...'
                  : isError
                    ? lang === 'bn'
                      ? 'আবার চেষ্টা'
                      : 'Retry'
                    : 'Import Draft'}
              </span>
            </button>
          )}
          <button
            type="button"
            onClick={() => onLink(dp)}
            className={`h-8 px-2.5 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer ${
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
  }
);
DropbazarCatalogCard.displayName = 'DropbazarCatalogCard';

export const DropbazarIntegrationPanel: React.FC<DropbazarIntegrationPanelProps> = ({
  products,
  categories: storeCategories,
  mappings,
  lang,
  showToast,
  onDataChanged,
  onMappingSaved,
  onProductImported,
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
  const [activeSearch, setActiveSearch] = useState('');
  const [showPostsMode, setShowPostsMode] = useState(false);
  const [boostOnly, setBoostOnly] = useState(false);
  const [hideImported, setHideImported] = useState(true);

  const [catalogProducts, setCatalogProducts] = useState<DropbazarProductDto[]>([]);
  const [catalogPage, setCatalogPage] = useState(1);
  const [catalogMeta, setCatalogMeta] = useState<CatalogMetaState | null>(null);
  const [posts, setPosts] = useState<DropbazarPostDto[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);

  // Per-item non-blocking import states (allows rapid parallel clicks with zero hangs)
  const [importStatusById, setImportStatusById] = useState<Record<number, ImportItemStatus>>({});
  const [localImportedProducts, setLocalImportedProducts] = useState<Record<string, AdminProduct>>({});
  const [localMappedIds, setLocalMappedIds] = useState<Set<string>>(() => new Set());
  const [justImportedVisibleIds, setJustImportedVisibleIds] = useState<Set<number>>(() => new Set());
  const [compactBadge, setCompactBadge] = useState<{ tone: 'success' | 'error'; id: number } | null>(
    null
  );

  const [linkingProduct, setLinkingProduct] = useState<DropbazarProductDto | null>(null);
  const [linkTargetLocalId, setLinkTargetLocalId] = useState('');
  const [linkingBusy, setLinkingBusy] = useState(false);

  // Orders state
  const [orders, setOrders] = useState<DropbazarOrderDto[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [orderSearch, setOrderSearch] = useState('');

  // Locations state
  const [districts, setDistricts] = useState<DropbazarDistrictDto[]>([]);
  const [selectedDistrictId, setSelectedDistrictId] = useState<string>('');
  const [thanas, setThanas] = useState<DropbazarThanaDto[]>([]);
  const [locationsLoading, setLocationsLoading] = useState(false);

  // Performance & race-condition guards
  const mountedRef = useRef(true);
  const categoriesRef = useRef<DropbazarCategoryDto[]>([]);
  const catalogReqSeqRef = useRef(0);
  const prefetchRef = useRef<PrefetchedCatalogPage | null>(null);
  const prefetchInFlightRef = useRef<string | null>(null);
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const autoFillCountRef = useRef(0);
  const pendingTimersRef = useRef<number[]>([]);
  const debouncedSyncRef = useRef<number | null>(null);
  const autoCatCacheRef = useRef<Map<string, string>>(new Map());
  const loadingMoreRef = useRef(false);
  const catalogLoadingRef = useRef(false);

  useEffect(() => {
    categoriesRef.current = categories;
  }, [categories]);

  useEffect(() => {
    loadingMoreRef.current = loadingMore;
  }, [loadingMore]);

  useEffect(() => {
    catalogLoadingRef.current = catalogLoading;
  }, [catalogLoading]);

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
      if (mountedRef.current) onProductsChanged?.();
    }, 1800);
  }, [onProductImported, onProductsChanged]);

  const webhookUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/api/webhooks/dropshipping/dropbazar`
      : 'https://www.bazarmartbd.com/api/webhooks/dropshipping/dropbazar';

  const loadStatusAndWallet = useCallback(async () => {
    setStatusLoading(true);
    setStatusError(null);
    try {
      const s = await dropbazarClient.getStatus();
      if (!mountedRef.current) return;
      setStatus(s);
      if (s.configured) {
        setWalletLoading(true);
        try {
          const w = await dropbazarClient.getWallet();
          if (mountedRef.current) setWallet(w.wallet);
        } catch (err) {
          showToast(
            err instanceof Error ? err.message : 'Could not fetch DropbazarBD wallet balance.',
            'error'
          );
        } finally {
          if (mountedRef.current) setWalletLoading(false);
        }
      }
    } catch (err) {
      if (mountedRef.current) {
        setStatusError(err instanceof Error ? err.message : 'Failed to check DropbazarBD status.');
      }
    } finally {
      if (mountedRef.current) setStatusLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    void loadStatusAndWallet();
  }, [loadStatusAndWallet]);

  const buildFilterKey = useCallback(
    (opts?: { postsMode?: boolean; boost?: boolean; categoryId?: string; search?: string }) => {
      const pm = opts?.postsMode ?? showPostsMode;
      const bo = opts?.boost ?? boostOnly;
      const cat = opts?.categoryId ?? selectedCategoryId;
      const srch = (opts?.search ?? activeSearch).trim();
      return `${pm ? 'posts' : 'products'}|${bo ? '1' : '0'}|${cat}|${srch}`;
    },
    [showPostsMode, boostOnly, selectedCategoryId, activeSearch]
  );

  const loadCatalog = useCallback(
    async (opts?: {
      page?: number;
      append?: boolean;
      categoryIdOverride?: string;
      searchOverride?: string;
      postsModeOverride?: boolean;
      boostOverride?: boolean;
    }) => {
      const targetPage = Math.max(1, opts?.page ?? 1);
      const isAppend = Boolean(opts?.append && targetPage > 1);
      const activeCat =
        opts?.categoryIdOverride !== undefined ? opts.categoryIdOverride : selectedCategoryId;
      const activeQ =
        opts?.searchOverride !== undefined ? opts.searchOverride.trim() : catalogSearch.trim();
      const postsMode =
        opts?.postsModeOverride !== undefined ? opts.postsModeOverride : showPostsMode;
      const boost = opts?.boostOverride !== undefined ? opts.boostOverride : boostOnly;
      const filterKey = buildFilterKey({
        postsMode,
        boost,
        categoryId: activeCat,
        search: activeQ,
      });

      if (!isAppend) {
        autoFillCountRef.current = 0;
        prefetchRef.current = null;
        setActiveSearch(activeQ);
      }

      // Instant consume from background prefetch cache when appending
      if (
        isAppend &&
        prefetchRef.current &&
        prefetchRef.current.filterKey === filterKey &&
        prefetchRef.current.page === targetPage
      ) {
        const cached = prefetchRef.current;
        prefetchRef.current = null;
        if (postsMode) {
          setPosts((prev) => [...prev, ...cached.posts]);
        } else {
          setCatalogProducts((prev) => {
            const seen = new Set(prev.map((p) => p.id));
            const additions = cached.products.filter((p) => !seen.has(p.id));
            return additions.length > 0 ? [...prev, ...additions] : prev;
          });
        }
        setCatalogPage(targetPage);
        setCatalogMeta(cached.meta);
        return;
      }

      if (isAppend && loadingMoreRef.current) return;

      const reqSeq = isAppend ? catalogReqSeqRef.current : ++catalogReqSeqRef.current;
      if (isAppend) {
        setLoadingMore(true);
        loadingMoreRef.current = true;
      } else {
        setCatalogLoading(true);
        catalogLoadingRef.current = true;
      }

      try {
        if (postsMode) {
          const res = await dropbazarClient.getPosts({
            boost,
            page: targetPage,
            per_page: POSTS_PER_PAGE,
          });
          if (!mountedRef.current || (!isAppend && reqSeq !== catalogReqSeqRef.current)) return;
          setPosts((prev) => (isAppend ? [...prev, ...res.posts] : res.posts));
          setCatalogPage(targetPage);
          setCatalogMeta({
            current_page: targetPage,
            per_page: POSTS_PER_PAGE,
            has_more: res.posts.length >= POSTS_PER_PAGE,
          });
        } else {
          const needCats = categoriesRef.current.length === 0;
          const [prodRes, catRes] = await Promise.all([
            dropbazarClient.getProducts({
              category_id: activeCat ? Number(activeCat) : undefined,
              search: activeQ || undefined,
              page: targetPage,
              per_page: PER_PAGE,
            }),
            needCats
              ? dropbazarClient.getCategories().catch(() => ({ categories: [] as DropbazarCategoryDto[] }))
              : Promise.resolve({ categories: categoriesRef.current }),
          ]);
          if (!mountedRef.current || (!isAppend && reqSeq !== catalogReqSeqRef.current)) return;
          const nextItems = prodRes.products || [];
          setCatalogProducts((prev) => {
            if (!isAppend) return nextItems;
            const seen = new Set(prev.map((p) => p.id));
            const additions = nextItems.filter((p) => !seen.has(p.id));
            return additions.length > 0 ? [...prev, ...additions] : prev;
          });
          setCatalogPage(targetPage);
          const m = (prodRes.meta || {}) as Record<string, unknown>;
          setCatalogMeta({
            current_page: typeof m.current_page === 'number' ? m.current_page : targetPage,
            last_page: typeof m.last_page === 'number' ? m.last_page : undefined,
            total: typeof m.total === 'number' ? m.total : undefined,
            per_page: typeof m.per_page === 'number' ? m.per_page : PER_PAGE,
            has_more: typeof m.has_more === 'boolean' ? m.has_more : nextItems.length >= PER_PAGE,
          });
          if (needCats && catRes.categories.length > 0) {
            setCategories(catRes.categories);
          }
        }
      } catch (err) {
        if (!mountedRef.current || (!isAppend && reqSeq !== catalogReqSeqRef.current)) return;
        showToast(err instanceof Error ? err.message : 'Failed to load DropbazarBD catalog.', 'error');
      } finally {
        if (mountedRef.current && (isAppend || reqSeq === catalogReqSeqRef.current)) {
          setCatalogLoading(false);
          catalogLoadingRef.current = false;
          setLoadingMore(false);
          loadingMoreRef.current = false;
        }
      }
    },
    [showPostsMode, boostOnly, selectedCategoryId, catalogSearch, buildFilterKey, showToast]
  );

  // Silent background prefetch of page N+1 so scrolling & importing never wait on the API
  useEffect(() => {
    if (innerView !== 'catalog' || !status?.configured) return;
    if (catalogLoading || loadingMore) return;
    if (catalogMeta?.has_more === false) return;
    const loadedCount = showPostsMode ? posts.length : catalogProducts.length;
    if (loadedCount === 0) return;

    const nextPage = catalogPage + 1;
    const filterKey = buildFilterKey();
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
      const currentSeq = catalogReqSeqRef.current;

      const reqPromise = showPostsMode
        ? dropbazarClient
            .getPosts({ boost: boostOnly, page: nextPage, per_page: POSTS_PER_PAGE })
            .then((res) => ({
              filterKey,
              page: nextPage,
              products: [] as DropbazarProductDto[],
              posts: res.posts || [],
              meta: {
                current_page: nextPage,
                per_page: POSTS_PER_PAGE,
                has_more: (res.posts || []).length >= POSTS_PER_PAGE,
              },
            }))
        : dropbazarClient
            .getProducts({
              category_id: selectedCategoryId ? Number(selectedCategoryId) : undefined,
              search: activeSearch.trim() || undefined,
              page: nextPage,
              per_page: PER_PAGE,
            })
            .then((prodRes) => {
              const items = prodRes.products || [];
              const m = (prodRes.meta || {}) as Record<string, unknown>;
              return {
                filterKey,
                page: nextPage,
                products: items,
                posts: [] as DropbazarPostDto[],
                meta: {
                  current_page: typeof m.current_page === 'number' ? m.current_page : nextPage,
                  last_page: typeof m.last_page === 'number' ? m.last_page : undefined,
                  total: typeof m.total === 'number' ? m.total : undefined,
                  per_page: typeof m.per_page === 'number' ? m.per_page : PER_PAGE,
                  has_more: typeof m.has_more === 'boolean' ? m.has_more : items.length >= PER_PAGE,
                },
              };
            });

      void reqPromise
        .then((result) => {
          if (!mountedRef.current || catalogReqSeqRef.current !== currentSeq) return;
          prefetchRef.current = result;
        })
        .catch(() => {
          // Silent prefetch failures are ignored; user scroll triggers a fresh fetch
        })
        .finally(() => {
          if (prefetchInFlightRef.current === signature) {
            prefetchInFlightRef.current = null;
          }
        });
    }, 400);
  }, [
    innerView,
    status?.configured,
    catalogLoading,
    loadingMore,
    catalogMeta?.has_more,
    catalogPage,
    catalogProducts.length,
    posts.length,
    showPostsMode,
    boostOnly,
    selectedCategoryId,
    activeSearch,
    buildFilterKey,
  ]);

  const loadOrders = useCallback(async () => {
    setOrdersLoading(true);
    try {
      const res = await dropbazarClient.listOrders({
        search: orderSearch.trim() || undefined,
        page: 1,
      });
      if (mountedRef.current) setOrders(res.orders);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load DropbazarBD orders.', 'error');
    } finally {
      if (mountedRef.current) setOrdersLoading(false);
    }
  }, [orderSearch, showToast]);

  const loadDistricts = useCallback(async () => {
    setLocationsLoading(true);
    try {
      const res = await dropbazarClient.getDistricts();
      if (mountedRef.current) setDistricts(res.districts);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load districts.', 'error');
    } finally {
      if (mountedRef.current) setLocationsLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    if (!status?.configured) return;
    if (innerView === 'catalog' && catalogProducts.length === 0 && posts.length === 0 && !catalogLoadingRef.current) {
      void loadCatalog({ page: 1 });
    } else if (innerView === 'orders' && orders.length === 0) {
      void loadOrders();
    } else if (innerView === 'locations' && districts.length === 0) {
      void loadDistricts();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [innerView, status?.configured]);

  const handleDistrictSelect = async (districtIdStr: string) => {
    setSelectedDistrictId(districtIdStr);
    setThanas([]);
    if (!districtIdStr) return;
    setLocationsLoading(true);
    try {
      const res = await dropbazarClient.getThanas(Number(districtIdStr));
      if (mountedRef.current) setThanas(res.thanas);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load thanas.', 'error');
    } finally {
      if (mountedRef.current) setLocationsLoading(false);
    }
  };

  // O(M + P) memoized index covering ALL statuses (live, draft, saved, inactive, out_of_stock, archived)
  const localProductIndex = useMemo(
    () =>
      buildSupplierLocalProductIndex(products, mappings, 'dropbazarbd', localImportedProducts),
    [products, mappings, localImportedProducts]
  );

  // Cache predicted category names per product ID so regex categorization runs at most once per item
  const storeCatSignature = useMemo(
    () => (storeCategories || []).map((c) => c.slug).join(','),
    [storeCategories]
  );

  useEffect(() => {
    autoCatCacheRef.current.clear();
  }, [storeCatSignature]);

  const getPredictedCategoryName = useCallback(
    (dp: DropbazarProductDto): string => {
      const key = `${dp.id}:${lang}`;
      const hit = autoCatCacheRef.current.get(key);
      if (hit) return hit;
      const predicted = suggestProductCategory({
        name: dp.title,
        description: dp.description,
        sourceCategoryNames: (dp.categories || []).map((c) => c.name).filter(Boolean),
        categories: storeCategories,
      });
      const label =
        lang === 'bn' && predicted.categoryNameBn
          ? predicted.categoryNameBn
          : predicted.categoryName;
      autoCatCacheRef.current.set(key, label);
      return label;
    },
    [storeCategories, lang]
  );

  // Filter out already-imported products by default (keeping briefly-saved ✓ cards visible for ~650ms)
  const { visibleCatalogProducts, hiddenImportedCount } = useMemo(() => {
    let hidden = 0;
    const visible: DropbazarProductDto[] = [];
    for (const dp of catalogProducts) {
      const idStr = String(dp.id);
      const isImported = localProductIndex.importedIds.has(idStr) || localMappedIds.has(idStr);
      if (hideImported && isImported && !justImportedVisibleIds.has(dp.id)) {
        hidden += 1;
        continue;
      }
      visible.push(dp);
    }
    return { visibleCatalogProducts: visible, hiddenImportedCount: hidden };
  }, [catalogProducts, localProductIndex.importedIds, localMappedIds, hideImported, justImportedVisibleIds]);

  // Auto-fetch more pages silently when filtering hides most items on the current page
  useEffect(() => {
    if (innerView !== 'catalog' || showPostsMode || !hideImported || !status?.configured) return;
    if (catalogLoading || loadingMore) return;
    if (catalogMeta?.has_more === false) return;
    if (catalogProducts.length === 0) return;
    if (visibleCatalogProducts.length >= AUTO_FILL_MIN_VISIBLE) {
      autoFillCountRef.current = 0;
      return;
    }
    if (autoFillCountRef.current >= AUTO_FILL_MAX_BURST) return;

    autoFillCountRef.current += 1;
    const t = window.setTimeout(() => {
      if (mountedRef.current) {
        void loadCatalog({ page: catalogPage + 1, append: true });
      }
    }, 180);
    return () => window.clearTimeout(t);
  }, [
    innerView,
    showPostsMode,
    hideImported,
    status?.configured,
    catalogLoading,
    loadingMore,
    catalogMeta?.has_more,
    catalogProducts.length,
    visibleCatalogProducts.length,
    catalogPage,
    loadCatalog,
  ]);

  // Automatic infinite scroll via IntersectionObserver
  useEffect(() => {
    if (innerView !== 'catalog' || !status?.configured) return;
    const el = sentinelRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        if (catalogLoadingRef.current || loadingMoreRef.current) return;
        if (catalogMeta?.has_more === false) return;
        const count = showPostsMode ? posts.length : catalogProducts.length;
        if (count === 0) return;
        autoFillCountRef.current = 0;
        void loadCatalog({ page: catalogPage + 1, append: true });
      },
      { rootMargin: '700px 0px' }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [
    innerView,
    status?.configured,
    catalogMeta?.has_more,
    catalogPage,
    catalogProducts.length,
    posts.length,
    showPostsMode,
    loadCatalog,
  ]);

  const handleImportAsDraft = useCallback(
    async (dp: DropbazarProductDto) => {
      const productId = dp.id;
      setImportStatusById((prev) =>
        prev[productId] === 'saving' ? prev : { ...prev, [productId]: 'saving' }
      );
      try {
        const { product: draftProduct } = buildDropbazarDraftProduct(dp, {
          categories: storeCategories,
          targetCategorySlug: '__auto__',
        });

        await adminSaveProduct(draftProduct);

        let savedMapping: ProductSupplierMappingRecord | null = null;
        try {
          savedMapping = await adminSaveProductSupplierMapping({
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

        // Instant in-memory state updates (ZERO full dashboard/Firestore reloads!)
        setLocalImportedProducts((prev) => ({ ...prev, [String(productId)]: draftProduct }));
        setJustImportedVisibleIds((prev) => {
          const next = new Set(prev);
          next.add(productId);
          return next;
        });
        setImportStatusById((prev) => ({ ...prev, [productId]: 'saved' }));
        flashCompactBadge('success', productId);

        if (savedMapping) {
          onMappingSaved?.(savedMapping);
        }
        onProductImported?.(draftProduct);
        scheduleFallbackSync();

        // Hide the newly imported card smoothly after a brief green ✓ flash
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
        console.warn('DropbazarBD import failed:', err);
        if (!mountedRef.current) return;
        setImportStatusById((prev) => ({ ...prev, [productId]: 'error' }));
        flashCompactBadge('error', productId);
      }
    },
    [storeCategories, flashCompactBadge, onMappingSaved, onProductImported, scheduleFallbackSync]
  );

  const handleOpenLinkModal = useCallback(
    (dp: DropbazarProductDto) => {
      setLinkingProduct(dp);
      setLinkTargetLocalId(products[0]?.id || '');
    },
    [products]
  );

  const handleOpenEditor = useCallback(
    (productId: string) => {
      onOpenProductEditor?.(productId);
    },
    [onOpenProductEditor]
  );

  const handleConfirmLinkExisting = async () => {
    if (!linkingProduct || !linkTargetLocalId) return;
    setLinkingBusy(true);
    try {
      const localProd = products.find((p) => p.id === linkTargetLocalId);
      const savedMapping = await adminSaveProductSupplierMapping({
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
      if (!mountedRef.current) return;
      setLocalMappedIds((prev) => {
        const next = new Set(prev);
        next.add(String(linkingProduct.id));
        return next;
      });
      if (onMappingSaved) {
        onMappingSaved(savedMapping);
      } else {
        onDataChanged();
      }
      flashCompactBadge('success', linkingProduct.id);
      setLinkingProduct(null);
      setLinkTargetLocalId('');
    } catch (err) {
      const raw = err instanceof Error ? err.message.toLowerCase() : '';
      const isPerm =
        raw.includes('permission') || raw.includes('insufficient') || raw.includes('missing or');
      if (isPerm) {
        showToast(
          lang === 'bn'
            ? 'লিংক সেভ করার জন্য Firestore-এর আপডেটেড Security Rules ডিপ্লয় প্রয়োজন।'
            : 'Saving separate product links requires deploying the updated Firestore rules.',
          'error'
        );
      } else if (linkingProduct) {
        flashCompactBadge('error', linkingProduct.id);
      }
    } finally {
      if (mountedRef.current) setLinkingBusy(false);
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

  return (
    <div className="space-y-4">
      {/* Sub-navigation */}
      <div className="flex flex-wrap items-center gap-2">
        {(
          [
            {
              id: 'overview',
              label: lang === 'bn' ? 'স্ট্যাটাস ও ওয়ালেট' : 'Status & Wallet',
              icon: Wallet,
            },
            {
              id: 'catalog',
              label: lang === 'bn' ? 'ক্যাটালগ ইমপোর্ট' : 'Catalog Import',
              icon: PackagePlus,
            },
            {
              id: 'orders',
              label: lang === 'bn' ? 'DropbazarBD অর্ডার' : 'Live Orders',
              icon: ShoppingBag,
            },
            {
              id: 'locations',
              label: lang === 'bn' ? 'জেলা ও থানা' : 'Districts / Thanas',
              icon: MapPin,
            },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setInnerView(tab.id)}
              className={`h-8 px-3 rounded-lg text-xs font-semibold border inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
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
          className="ml-auto h-8 px-3 rounded-lg border border-[#CBD5E1] bg-white text-xs font-semibold text-[#334155] hover:bg-[#F8FAFC] inline-flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw
            className={`w-3.5 h-3.5 ${statusLoading || walletLoading ? 'animate-spin' : ''}`}
          />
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
                {lang === 'bn' ? 'API সংযোগ' : 'API Connection'}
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
                {lang === 'bn' ? 'অর্ডার ফরোয়ার্ডিং মোড' : 'Order Forwarding Mode'}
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
                {lang === 'bn' ? 'সার্ভার env দ্বারা নিয়ন্ত্রিত:' : 'Controlled by server env'}{' '}
                <code className="font-mono">DROPBAZAR_AUTO_ORDER_ENABLED</code>
              </p>
            </div>

            <div className="p-4 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC]">
              <p className="text-[11px] font-semibold text-[#64748B] uppercase tracking-wider">
                {lang === 'bn' ? 'ওয়েবহুক নিরাপত্তা' : 'Webhook Security'}
              </p>
              <div className="mt-1.5 flex items-center gap-2">
                {status?.webhookSecretConfigured ? (
                  <>
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    <span className="text-sm font-bold text-emerald-800">
                      {lang === 'bn' ? 'HMAC সিক্রেট সেট করা আছে' : 'HMAC Secret Set'}
                    </span>
                  </>
                ) : (
                  <>
                    <AlertTriangle className="w-4 h-4 text-amber-600" />
                    <span className="text-sm font-bold text-amber-800">
                      {lang === 'bn' ? 'সিক্রেট বাকি আছে' : 'Secret Missing'}
                    </span>
                  </>
                )}
              </div>
              <p className="text-[11px] text-[#64748B] mt-1">
                {status?.webhookSecretConfigured ? (
                  lang === 'bn' ? (
                    <>
                      <code className="font-mono">DROPBAZAR_WEBHOOK_SECRET</code> সক্রিয় আছে
                    </>
                  ) : (
                    <>
                      <code className="font-mono">DROPBAZAR_WEBHOOK_SECRET</code> is active on server
                    </>
                  )
                ) : lang === 'bn' ? (
                  <>
                    Vercel-এ <code className="font-mono">DROPBAZAR_WEBHOOK_SECRET</code> সেট করুন
                  </>
                ) : (
                  <>
                    Set <code className="font-mono">DROPBAZAR_WEBHOOK_SECRET</code> on Vercel
                  </>
                )}
              </p>
            </div>
          </div>

          {/* Wallet card */}
          {status?.configured && (
            <div className="p-4 rounded-xl border border-[#BFDBFE] bg-[#EFF6FF]/60">
              <div className="flex items-center justify-between gap-2 mb-3">
                <h3 className="text-xs font-bold text-[#0B1F3A] flex items-center gap-1.5">
                  <Wallet className="w-4 h-4 text-[#1D4ED8]" />
                  <span>
                    {lang === 'bn' ? 'DropbazarBD ওয়ালেট ব্যালেন্স' : 'DropbazarBD Wallet Balance'}
                  </span>
                </h3>
                {wallet && (
                  <span
                    className={`text-[11px] font-semibold px-2 py-0.5 rounded bg-white border ${
                      wallet.status.toLowerCase() === 'none'
                        ? 'border-slate-200 text-slate-600'
                        : 'border-[#BFDBFE] text-[#1D4ED8]'
                    }`}
                  >
                    {wallet.status.toLowerCase() === 'none'
                      ? lang === 'bn'
                        ? 'নিষ্ক্রিয় / ব্যালেন্স নেই'
                        : 'Inactive / None'
                      : wallet.status.toLowerCase() === 'active'
                        ? lang === 'bn'
                          ? 'সক্রিয়'
                          : 'Active'
                        : wallet.status}
                  </span>
                )}
              </div>
              {walletLoading ? (
                <div className="flex items-center gap-2 text-xs text-[#475569]">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />{' '}
                  {lang === 'bn' ? 'ওয়ালেট লোড হচ্ছে...' : 'Loading wallet...'}
                </div>
              ) : wallet ? (
                <div className="grid grid-cols-3 gap-3">
                  <div className="bg-white rounded-lg p-3 border border-[#DBEAFE]">
                    <span className="text-[11px] text-[#64748B] block">
                      {lang === 'bn' ? 'উপলব্ধ' : 'Available'}
                    </span>
                    <span className="text-base font-bold text-emerald-700 tabular-nums">
                      ৳{wallet.available_balance.toLocaleString('en-US')}
                    </span>
                  </div>
                  <div className="bg-white rounded-lg p-3 border border-[#DBEAFE]">
                    <span className="text-[11px] text-[#64748B] block">
                      {lang === 'bn' ? 'পেন্ডিং' : 'Pending'}
                    </span>
                    <span className="text-base font-bold text-amber-700 tabular-nums">
                      ৳{wallet.pending_balance.toLocaleString('en-US')}
                    </span>
                  </div>
                  <div className="bg-white rounded-lg p-3 border border-[#DBEAFE]">
                    <span className="text-[11px] text-[#64748B] block">
                      {lang === 'bn' ? 'মোট ব্যালেন্স' : 'Total Balance'}
                    </span>
                    <span className="text-base font-bold text-[#0F172A] tabular-nums">
                      ৳{wallet.balance.toLocaleString('en-US')}
                    </span>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-[#64748B]">
                  {lang === 'bn'
                    ? 'লাইভ ওয়ালেট ব্যালেন্স দেখতে রিফ্রেশে ক্লিক করুন।'
                    : 'Click Refresh to load live wallet balance.'}
                </p>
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
                className="h-9 px-3 rounded-lg bg-[#131921] text-white text-xs font-bold inline-flex items-center gap-1.5 hover:bg-[#232F3E] cursor-pointer"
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
                <code className="font-mono">
                  {status?.missingEnvVars.join(', ') || 'DROPBAZAR_API_TOKEN'}
                </code>
                . Add it in Vercel Project Settings → Environment Variables and redeploy. Once added,
                Wallet Balance, Catalog Import, Live Orders, and 1-Click Order Forwarding activate
                immediately.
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
          <div className="rounded-xl border border-blue-200 bg-blue-50/70 px-3.5 py-2.5 text-xs text-[#0B1F3A] flex flex-wrap items-center justify-between gap-2">
            <p className="text-[11px] text-[#334155] leading-relaxed">
              {lang === 'bn'
                ? 'স্ক্রল করলেই পরের পেজ অটো লোড হবে। আগে ইমপোর্ট করা পণ্য (লাইভ/ড্রাফট/আর্কাইভড) ডিফল্টভাবে লুকানো থাকে।'
                : 'Next pages load automatically as you scroll. Already-imported items (live, draft, or archived) are hidden by default.'}
            </p>
            {onOpenArchivedProducts && (
              <button
                type="button"
                onClick={onOpenArchivedProducts}
                className="h-7 px-2.5 rounded-lg bg-[#0B5FD7] hover:bg-[#084BB0] text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer shrink-0"
              >
                <Pencil className="w-3 h-3" />
                <span>{lang === 'bn' ? 'ইমপোর্ট করা ড্রাফট দেখুন' : 'Open Drafts'}</span>
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg border border-[#CBD5E1] overflow-hidden text-xs">
              <button
                type="button"
                onClick={() => {
                  setShowPostsMode(false);
                  void loadCatalog({ page: 1, postsModeOverride: false });
                }}
                className={`px-3 h-9 font-semibold cursor-pointer ${
                  !showPostsMode ? 'bg-[#131921] text-white' : 'bg-white text-[#475569]'
                }`}
              >
                Products
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowPostsMode(true);
                  void loadCatalog({ page: 1, postsModeOverride: true });
                }}
                className={`px-3 h-9 font-semibold cursor-pointer ${
                  showPostsMode ? 'bg-[#131921] text-white' : 'bg-white text-[#475569]'
                }`}
              >
                Posts
              </button>
            </div>

            {!showPostsMode ? (
              <>
                <div className="relative flex-1 min-w-[170px]">
                  <Search className="w-4 h-4 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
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
                <button
                  type="button"
                  onClick={() => setHideImported((prev) => !prev)}
                  className={`h-9 px-3 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                    hideImported
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800 hover:bg-emerald-100/70'
                      : 'bg-white border-[#CBD5E1] text-[#334155] hover:bg-[#F8FAFC]'
                  }`}
                >
                  {hideImported ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  <span>
                    {hideImported
                      ? lang === 'bn'
                        ? `শুধু নতুন${hiddenImportedCount > 0 ? ` (লুকানো: ${hiddenImportedCount})` : ''}`
                        : `New Only${hiddenImportedCount > 0 ? ` (${hiddenImportedCount} hidden)` : ''}`
                      : lang === 'bn'
                        ? 'সবগুলো দেখাচ্ছে'
                        : 'Showing All'}
                  </span>
                </button>
              </>
            ) : (
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#334155] px-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={boostOnly}
                  onChange={(e) => {
                    const nextBoost = e.target.checked;
                    setBoostOnly(nextBoost);
                    void loadCatalog({ page: 1, postsModeOverride: true, boostOverride: nextBoost });
                  }}
                  className="accent-[#1D4ED8]"
                />
                <span>Boosted Posts Only</span>
              </label>
            )}

            <button
              type="button"
              onClick={() => void loadCatalog({ page: 1 })}
              disabled={catalogLoading}
              className="h-9 px-4 rounded-lg bg-[#1D4ED8] text-white text-xs font-bold hover:bg-[#1E40AF] disabled:opacity-60 cursor-pointer"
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
                    className="border border-[#E2E8F0] rounded-xl p-3.5 bg-white space-y-2 [content-visibility:auto] [contain-intrinsic-size:150px]"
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
                        {post.products.slice(0, 3).map((dp) => {
                          const itemStatus = importStatusById[dp.id] || 'idle';
                          const idStr = String(dp.id);
                          const alreadyIn =
                            localProductIndex.importedIds.has(idStr) || localMappedIds.has(idStr);
                          return (
                            <div key={dp.id} className="flex items-center justify-between gap-2 text-[11px]">
                              <span className="truncate font-medium text-[#0F172A]">{dp.title}</span>
                              {itemStatus === 'saved' || alreadyIn ? (
                                <span className="px-2 py-1 rounded bg-emerald-100 text-emerald-800 font-bold shrink-0 inline-flex items-center gap-1">
                                  <Check className="w-3 h-3 stroke-[3]" />
                                  {lang === 'bn' ? 'আছে' : 'Added'}
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  disabled={itemStatus === 'saving'}
                                  onClick={() => void handleImportAsDraft(dp)}
                                  className={`px-2 py-1 rounded text-white font-semibold shrink-0 inline-flex items-center gap-1 cursor-pointer ${
                                    itemStatus === 'error'
                                      ? 'bg-rose-600 hover:bg-rose-700'
                                      : 'bg-[#131921] hover:bg-[#232F3E]'
                                  }`}
                                >
                                  {itemStatus === 'saving' ? (
                                    <Loader2 className="w-3 h-3 animate-spin" />
                                  ) : itemStatus === 'error' ? (
                                    <X className="w-3 h-3 stroke-[3]" />
                                  ) : null}
                                  <span>Import (৳{dp.price})</span>
                                </button>
                              )}
                            </div>
                          );
                        })}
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
          ) : visibleCatalogProducts.length === 0 ? (
            <div className="py-10 text-center space-y-2 border border-dashed border-[#CBD5E1] rounded-xl bg-[#F8FAFC]">
              <CheckCircle2 className="w-6 h-6 text-emerald-600 mx-auto" />
              <p className="text-xs font-bold text-[#0F172A]">
                {loadingMore
                  ? lang === 'bn'
                    ? 'আরও নতুন প্রোডাক্ট খোঁজা হচ্ছে...'
                    : 'Looking for more unimported products...'
                  : lang === 'bn'
                    ? `লোড হওয়া সব ${hiddenImportedCount}টি প্রোডাক্ট আগেই ইমপোর্ট করা আছে।`
                    : `All ${hiddenImportedCount} loaded products are already imported.`}
              </p>
              {!loadingMore && (
                <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                  {catalogMeta?.has_more !== false && (
                    <button
                      type="button"
                      onClick={() => {
                        autoFillCountRef.current = 0;
                        void loadCatalog({ page: catalogPage + 1, append: true });
                      }}
                      className="h-8 px-3 rounded-lg bg-[#1D4ED8] text-white text-xs font-bold cursor-pointer"
                    >
                      {lang === 'bn' ? 'পরের ব্যাচ আনুন' : 'Scan Next Batch'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setHideImported(false)}
                    className="h-8 px-3 rounded-lg border border-[#CBD5E1] bg-white text-xs font-semibold text-[#334155] cursor-pointer"
                  >
                    {lang === 'bn' ? 'ইমপোর্ট করাগুলো দেখুন' : 'Show Imported'}
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {visibleCatalogProducts.map((dp) => {
                const idStr = String(dp.id);
                const linkedLocal = localProductIndex.byExternalId.get(idStr);
                const alreadyMapped =
                  localProductIndex.importedIds.has(idStr) || localMappedIds.has(idStr);
                return (
                  <DropbazarCatalogCard
                    key={dp.id}
                    dp={dp}
                    linkedLocal={linkedLocal}
                    alreadyMapped={alreadyMapped}
                    predictedCategoryName={getPredictedCategoryName(dp)}
                    importStatus={importStatusById[dp.id] || 'idle'}
                    lang={lang}
                    hasEditor={Boolean(onOpenProductEditor)}
                    onImport={handleImportAsDraft}
                    onLink={handleOpenLinkModal}
                    onEdit={handleOpenEditor}
                  />
                );
              })}
            </div>
          )}

          {/* Infinite auto-scroll sentinel & minimal status footer */}
          {!catalogLoading && (showPostsMode ? posts.length > 0 : catalogProducts.length > 0) && (
            <div ref={sentinelRef} className="pt-3 flex flex-col items-center justify-center gap-1.5 text-xs text-[#64748B]">
              {loadingMore ? (
                <div className="inline-flex items-center gap-2 py-2 font-medium text-[#1D4ED8]">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>{lang === 'bn' ? 'আরও পণ্য লোড হচ্ছে...' : 'Loading more...'}</span>
                </div>
              ) : catalogMeta?.has_more === false ? (
                <p className="text-[11px] py-2 tabular-nums">
                  {showPostsMode
                    ? lang === 'bn'
                      ? `সব ${posts.length}টি পোস্ট দেখানো হয়েছে`
                      : `All ${posts.length} posts loaded`
                    : lang === 'bn'
                      ? `সব পণ্য দেখানো হয়েছে (${visibleCatalogProducts.length}টি${hiddenImportedCount > 0 ? `, লুকানো: ${hiddenImportedCount}` : ''})`
                      : `End of catalog (${visibleCatalogProducts.length} shown${hiddenImportedCount > 0 ? `, ${hiddenImportedCount} hidden` : ''})`}
                </p>
              ) : (
                <p className="text-[11px] py-1 tabular-nums">
                  {showPostsMode
                    ? `${posts.length} · ${lang === 'bn' ? 'পেজ' : 'Page'} ${catalogPage}`
                    : `${visibleCatalogProducts.length}${hiddenImportedCount > 0 ? ` (${lang === 'bn' ? 'লুকানো' : 'hidden'}: ${hiddenImportedCount})` : ''} · ${lang === 'bn' ? 'পেজ' : 'Page'} ${catalogPage}${typeof catalogMeta?.last_page === 'number' ? `/${catalogMeta.last_page}` : ''}`}
                </p>
              )}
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
              className="h-9 px-4 rounded-lg bg-[#131921] text-white text-xs font-bold cursor-pointer"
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

      {/* Minimal icon-only floating tick/cross feedback badge */}
      {compactBadge && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-[calc(var(--mobile-nav-top)+4.5rem)] lg:bottom-6 right-4 z-[65] w-11 h-11 rounded-full shadow-lg flex items-center justify-center pointer-events-none transition-opacity ${
            compactBadge.tone === 'success'
              ? 'bg-emerald-600 text-white'
              : 'bg-rose-600 text-white'
          }`}
        >
          {compactBadge.tone === 'success' ? (
            <Check className="w-6 h-6 stroke-[3]" />
          ) : (
            <X className="w-6 h-6 stroke-[3]" />
          )}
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
                className="h-9 px-3.5 rounded-lg border border-[#CBD5E1] text-xs font-semibold text-[#334155] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={linkingBusy || !linkTargetLocalId}
                onClick={() => void handleConfirmLinkExisting()}
                className="h-9 px-4 rounded-lg bg-[#131921] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
              >
                {linkingBusy ? 'Linking...' : 'Save Private Link'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
