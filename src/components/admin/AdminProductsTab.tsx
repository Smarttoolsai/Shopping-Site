import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  ExternalLink,
  Eye,
  FolderTree,
  LayoutGrid,
  List,
  Loader2,
  Maximize2,
  Pencil,
  Plug,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { ProductVisual } from '../ProductVisual';
import { PaginationBar } from '../PaginationBar';
import { AdminProductEditorDrawer } from './AdminProductEditorDrawer';
import { AdminProductImportModal } from './AdminProductImportModal';
import { SupplierProductSearchModal } from './SupplierProductSearchModal';
import { BulkAiDraftModal } from './BulkAiDraftModal';
import { ProductDetailDrawer, ProductImageLightbox } from './AdminProductMediaModals';
import {
  adminDeleteProduct,
  adminUpdateProductQuickFields,
} from '../../utils/firestoreDb';
import { calculateExpectedProfit, formatBDT } from '../../utils/commerce';
import { validateProductReadiness } from '../../utils/supplierHelpers';
import { escapeCsvCell, triggerBlobDownload } from '../../utils/validation';
import { toCustomerSafeError } from '../../utils/authErrors';
import { suggestProductCategory } from '../../utils/autoCategorizer';
import type {
  AdminProduct,
  Category,
  PricingMarginType,
  PublicProduct,
} from '../../types/commerce';

export type ProductsInitialIntent =
  | 'create'
  | 'import'
  | 'under1000'
  | 'lowStock'
  | 'focusSearch'
  | 'archived'
  | { type: 'edit'; productId: string }
  | null;

type StatusFilter =
  | 'all'
  | 'active'
  | 'draft'
  | 'inactive'
  | 'out_of_stock'
  | 'archived'
  | 'low_stock'
  | 'missing_cost'
  | 'on_discount';

type SortOption =
  | 'newest'
  | 'price_asc'
  | 'price_desc'
  | 'stock_asc'
  | 'profit_desc'
  | 'discount_desc'
  | 'name_asc';

type BudgetPreset = 'all' | '500' | '1000' | '2000' | '5000' | '5000plus';

interface AdminProductsTabProps {
  products: AdminProduct[];
  categories: Category[];
  lang: 'en' | 'bn';
  initialIntent?: ProductsInitialIntent;
  onConsumeIntent?: () => void;
  onQuickStock: (product: AdminProduct, nextStock: number) => Promise<void>;
  onRefreshAll: () => Promise<void>;
  onPatchLocalProduct: (productId: string, patch: Partial<AdminProduct>) => void;
  onRemoveLocalProduct: (productId: string) => void;
  onUpsertLocalProduct?: (product: AdminProduct) => void;
  onOpenLivePage: (product: AdminProduct) => void;
  pricingMarginType?: PricingMarginType;
  pricingMarginValue?: number;
  showToast: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

const PRODUCT_TAGS = ['featured', 'bestseller', 'new', 'deal', 'recommended'] as const;

export const AdminProductsTab: React.FC<AdminProductsTabProps> = ({
  products,
  categories,
  lang,
  initialIntent,
  onConsumeIntent,
  onQuickStock,
  onRefreshAll,
  onPatchLocalProduct,
  onRemoveLocalProduct,
  onUpsertLocalProduct,
  onOpenLivePage,
  pricingMarginType = 'percent',
  pricingMarginValue = 30,
  showToast,
}) => {
  const isBn = lang === 'bn';
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  // View & Grouping
  const [viewMode, setViewMode] = useState<'grid' | 'table'>('grid');
  const [groupByCategory, setGroupByCategory] = useState(true);
  const [collapsedGroups, setCollapsedGroups] = useState<Set<string>>(() => new Set());

  // Filters
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [tagFilter, setTagFilter] = useState<string>('all');
  const [budgetPreset, setBudgetPreset] = useState<BudgetPreset>('all');
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [showArchived, setShowArchived] = useState(false);
  const [sortBy, setSortBy] = useState<SortOption>('newest');

  // Pagination (for flat Grid/Table view)
  const listTopRef = useRef<HTMLDivElement | null>(null);
  const [pageSize, setPageSize] = useState(24);
  const [currentPage, setCurrentPage] = useState(1);
  const [loadedUntilPage, setLoadedUntilPage] = useState(1);

  // Selection & Bulk Actions
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [bulkBusy, setBulkBusy] = useState(false);
  const [bulkCategorySlug, setBulkCategorySlug] = useState('');
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Modals / Drawers
  const [editorState, setEditorState] = useState<{
    mode: 'create' | 'edit' | 'duplicate';
    product: AdminProduct | null;
    defaultCategorySlug?: string;
  } | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [bulkAiDrafts, setBulkAiDrafts] = useState<AdminProduct[] | null>(null);
  const [supplierSearchTargetCat, setSupplierSearchTargetCat] = useState<string | null>(null);
  const [detailProductId, setDetailProductId] = useState<string | null>(null);
  const [lightboxState, setLightboxState] = useState<{
    productId: string;
    index: number;
  } | null>(null);

  const detailProduct = useMemo(
    () => (detailProductId ? products.find((p) => p.id === detailProductId) || null : null),
    [detailProductId, products]
  );

  const lightboxProduct = useMemo(
    () => (lightboxState ? products.find((p) => p.id === lightboxState.productId) || null : null),
    [lightboxState, products]
  );

  // Handle intents coming from Overview quick actions or top toolbar
  useEffect(() => {
    if (!initialIntent) return;
    if (initialIntent === 'create') {
      setEditorState({
        mode: 'create',
        product: null,
        defaultCategorySlug: catFilter !== 'all' ? catFilter : categories[0]?.slug,
      });
    } else if (initialIntent === 'import') {
      setImportOpen(true);
    } else if (initialIntent === 'under1000') {
      setBudgetPreset('1000');
      setMinPrice('');
      setMaxPrice('1000');
    } else if (initialIntent === 'lowStock') {
      setStatusFilter('low_stock');
    } else if (initialIntent === 'archived') {
      setStatusFilter('archived');
      setShowArchived(true);
    } else if (initialIntent === 'focusSearch') {
      setTimeout(() => searchInputRef.current?.focus(), 60);
    } else if (typeof initialIntent === 'object' && initialIntent.type === 'edit') {
      const target = products.find((p) => p.id === initialIntent.productId);
      if (target) {
        if (target.isArchived || target.status === 'archived') {
          setStatusFilter('archived');
          setShowArchived(true);
        }
        setEditorState({ mode: 'edit', product: target });
      } else {
        setStatusFilter('archived');
        setShowArchived(true);
      }
    }
    onConsumeIntent?.();
  }, [initialIntent, catFilter, categories, products, onConsumeIntent]);

  // Keyboard shortcut: "/" focuses search input when no modal is open
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== '/' || editorState || importOpen || supplierSearchTargetCat !== null || detailProductId || lightboxState) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || target?.isContentEditable) {
        return;
      }
      e.preventDefault();
      searchInputRef.current?.focus();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [editorState, importOpen, supplierSearchTargetCat, detailProductId, lightboxState]);

  // KPI Metrics
  const kpis = useMemo(() => {
    let active = 0;
    let draft = 0;
    let archived = 0;
    let lowStock = 0;
    let outOfStock = 0;
    let missingCost = 0;
    let onDiscount = 0;
    let stockValue = 0;

    for (const p of products) {
      if (p.isArchived || p.status === 'archived') {
        archived += 1;
        continue;
      }
      const readiness = validateProductReadiness(p);
      if (p.status === 'active' || (!p.status && readiness.valid)) active += 1;
      else draft += 1;
      if (p.stock <= 0) outOfStock += 1;
      else if (p.stock <= 5) lowStock += 1;
      if (!p.supplierCost || p.supplierCost <= 0) missingCost += 1;
      if (p.originalPrice && p.originalPrice > p.sellingPrice) onDiscount += 1;
      stockValue += Math.max(0, p.sellingPrice) * Math.max(0, p.stock);
    }

    return {
      total: products.length,
      nonArchived: products.length - archived,
      active,
      draft,
      archived,
      lowStock,
      outOfStock,
      missingCost,
      onDiscount,
      stockValue,
    };
  }, [products]);

  // Category counts (for tabs)
  const categoryCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of products) {
      if (!showArchived && statusFilter !== 'archived' && (p.isArchived || p.status === 'archived')) {
        continue;
      }
      counts.set(p.categorySlug, (counts.get(p.categorySlug) || 0) + 1);
    }
    return counts;
  }, [products, showArchived, statusFilter]);

  const categoryTabs = useMemo(() => {
    const ordered = categories
      .filter((c) => !c.isArchived || (categoryCounts.get(c.slug) || 0) > 0)
      .map((c) => ({
        slug: c.slug,
        name: isBn && c.nameBn ? c.nameBn : c.name,
        count: categoryCounts.get(c.slug) || 0,
      }))
      .filter((c) => c.count > 0 || c.slug === catFilter);
    return ordered;
  }, [categories, categoryCounts, isBn, catFilter]);

  const applyBudgetPreset = (preset: BudgetPreset) => {
    setBudgetPreset(preset);
    if (preset === 'all') {
      setMinPrice('');
      setMaxPrice('');
    } else if (preset === '500') {
      setMinPrice('');
      setMaxPrice('500');
    } else if (preset === '1000') {
      setMinPrice('');
      setMaxPrice('1000');
    } else if (preset === '2000') {
      setMinPrice('');
      setMaxPrice('2000');
    } else if (preset === '5000') {
      setMinPrice('');
      setMaxPrice('5000');
    } else if (preset === '5000plus') {
      setMinPrice('5000');
      setMaxPrice('');
    }
  };

  // Filtered + Sorted list
  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    const min = minPrice.trim() !== '' ? Number(minPrice) : null;
    const max = maxPrice.trim() !== '' ? Number(maxPrice) : null;

    const filtered = products.filter((p) => {
      const isArch = Boolean(p.isArchived || p.status === 'archived');
      if (statusFilter === 'archived') {
        if (!isArch) return false;
      } else if (!showArchived && isArch) {
        return false;
      }

      if (catFilter !== 'all' && p.categorySlug !== catFilter) return false;

      if (statusFilter === 'active' && (isArch || (p.status && p.status !== 'active'))) return false;
      if (statusFilter === 'draft' && (isArch || p.status !== 'draft')) return false;
      if (statusFilter === 'inactive' && (isArch || p.status !== 'inactive')) return false;
      if (statusFilter === 'out_of_stock' && (isArch || p.stock > 0)) return false;
      if (statusFilter === 'low_stock' && (isArch || p.stock <= 0 || p.stock > 5)) return false;
      if (statusFilter === 'missing_cost' && (isArch || (p.supplierCost && p.supplierCost > 0))) {
        return false;
      }
      if (
        statusFilter === 'on_discount' &&
        (isArch || !(p.originalPrice && p.originalPrice > p.sellingPrice))
      ) {
        return false;
      }

      if (tagFilter !== 'all' && !p.tags?.includes(tagFilter as PublicProduct['tags'][number])) {
        return false;
      }

      if (min !== null && Number.isFinite(min) && p.sellingPrice < min) return false;
      if (max !== null && Number.isFinite(max) && p.sellingPrice > max) return false;

      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        (p.brand || '').toLowerCase().includes(q) ||
        (p.subcategory || '').toLowerCase().includes(q) ||
        p.categoryName.toLowerCase().includes(q) ||
        p.slug.toLowerCase().includes(q) ||
        (p.supplierSku || '').toLowerCase().includes(q) ||
        (p.tags || []).some((t) => t.toLowerCase().includes(q)) ||
        (p.description || '').toLowerCase().includes(q)
      );
    });

    const sorted = [...filtered];
    sorted.sort((a, b) => {
      if (sortBy === 'price_asc') return a.sellingPrice - b.sellingPrice;
      if (sortBy === 'price_desc') return b.sellingPrice - a.sellingPrice;
      if (sortBy === 'stock_asc') return a.stock - b.stock;
      if (sortBy === 'profit_desc') {
        const pa = calculateExpectedProfit(a.sellingPrice, a.supplierCost, a.applicableExpenses);
        const pb = calculateExpectedProfit(b.sellingPrice, b.supplierCost, b.applicableExpenses);
        return pb - pa;
      }
      if (sortBy === 'discount_desc') {
        const da =
          a.originalPrice && a.originalPrice > a.sellingPrice
            ? (a.originalPrice - a.sellingPrice) / a.originalPrice
            : 0;
        const db =
          b.originalPrice && b.originalPrice > b.sellingPrice
            ? (b.originalPrice - b.sellingPrice) / b.originalPrice
            : 0;
        return db - da;
      }
      if (sortBy === 'name_asc') return a.name.localeCompare(b.name);
      return b.createdAt.localeCompare(a.createdAt);
    });
    return sorted;
  }, [
    products,
    search,
    catFilter,
    statusFilter,
    tagFilter,
    minPrice,
    maxPrice,
    showArchived,
    sortBy,
  ]);

  useEffect(() => {
    setCurrentPage(1);
    setLoadedUntilPage(1);
  }, [search, catFilter, statusFilter, tagFilter, minPrice, maxPrice, showArchived, sortBy, groupByCategory]);

  const isShowAll = pageSize <= 0;
  const totalPages = isShowAll
    ? 1
    : Math.max(1, Math.ceil(filteredProducts.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const safeEndPage = Math.min(Math.max(loadedUntilPage, safePage), totalPages);
  const pagedProducts = useMemo(
    () =>
      isShowAll
        ? filteredProducts
        : filteredProducts.slice((safePage - 1) * pageSize, safeEndPage * pageSize),
    [filteredProducts, isShowAll, pageSize, safePage, safeEndPage]
  );

  // Grouped by category
  const groupedSections = useMemo(() => {
    const map = new Map<
      string,
      { slug: string; name: string; items: AdminProduct[]; avgPrice: number; lowStockCount: number }
    >();
    const catBySlug = new Map(categories.map((c) => [c.slug, c]));

    for (const p of filteredProducts) {
      const cat = catBySlug.get(p.categorySlug);
      const label = (isBn && cat?.nameBn) || p.categoryName || cat?.name || p.categorySlug;
      const existing = map.get(p.categorySlug);
      if (existing) {
        existing.items.push(p);
        if (p.stock <= 5 && !p.isArchived) existing.lowStockCount += 1;
      } else {
        map.set(p.categorySlug, {
          slug: p.categorySlug,
          name: label,
          items: [p],
          avgPrice: 0,
          lowStockCount: p.stock <= 5 && !p.isArchived ? 1 : 0,
        });
      }
    }
    const groups = Array.from(map.values()).map((g) => ({
      ...g,
      avgPrice: Math.round(
        g.items.reduce((sum, item) => sum + item.sellingPrice, 0) / Math.max(1, g.items.length)
      ),
    }));
    groups.sort((a, b) => b.items.length - a.items.length);
    return groups;
  }, [filteredProducts, categories, isBn]);

  const hasActiveFilters =
    Boolean(search.trim()) ||
    catFilter !== 'all' ||
    statusFilter !== 'all' ||
    tagFilter !== 'all' ||
    minPrice !== '' ||
    maxPrice !== '' ||
    showArchived;

  const resetFilters = () => {
    setSearch('');
    setCatFilter('all');
    setStatusFilter('all');
    setTagFilter('all');
    setBudgetPreset('all');
    setMinPrice('');
    setMaxPrice('');
    setShowArchived(false);
    setSortBy('newest');
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAllFiltered = () => {
    const allSelected =
      filteredProducts.length > 0 && filteredProducts.every((p) => selectedIds.has(p.id));
    if (allSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filteredProducts.map((p) => p.id)));
    }
  };

  const toggleGroupCollapse = (slug: string) => {
    setCollapsedGroups((prev) => {
      const next = new Set(prev);
      if (next.has(slug)) next.delete(slug);
      else next.add(slug);
      return next;
    });
  };

  const handleToggleArchive = async (p: AdminProduct) => {
    const nextArchived = !p.isArchived;
    const nextStatus: PublicProduct['status'] = nextArchived ? 'archived' : 'draft';
    try {
      await adminUpdateProductQuickFields(p.id, {
        isArchived: nextArchived,
        status: nextStatus,
      });
      onPatchLocalProduct(p.id, { isArchived: nextArchived, status: nextStatus });
      showToast(
        nextArchived
          ? isBn ? `"${p.name}" আর্কাইভ করা হয়েছে।` : `"${p.name}" archived.`
          : isBn ? `"${p.name}" পুনরুদ্ধার (ড্রাফট) করা হয়েছে।` : `"${p.name}" restored as draft.`,
        'info'
      );
    } catch (err) {
      showToast(
        toCustomerSafeError(err, lang, 'স্ট্যাটাস পরিবর্তন করা যায়নি।', 'Failed to update status.'),
        'error'
      );
    }
  };

  const handleDeleteProduct = async (id: string) => {
    try {
      await adminDeleteProduct(id);
      onRemoveLocalProduct(id);
      setSelectedIds((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
      setConfirmDeleteId(null);
      if (detailProductId === id) setDetailProductId(null);
      showToast(isBn ? 'পণ্য মুছে ফেলা হয়েছে।' : 'Product deleted.', 'info');
    } catch (err) {
      showToast(
        toCustomerSafeError(err, lang, 'পণ্য মুছে ফেলা যায়নি।', 'Failed to delete product.'),
        'error'
      );
    }
  };

  const handleExportCsv = (list: AdminProduct[]) => {
    const headers = [
      'ID',
      'Name',
      'SKU',
      'Category',
      'Category Slug',
      'Subcategory',
      'Brand',
      'Selling Price (BDT)',
      'Original Price (BDT)',
      'Supplier Cost (BDT)',
      'Expenses (BDT)',
      'Est. Profit (BDT)',
      'Stock',
      'Status',
      'Tags',
      'Supplier Source',
      'Supplier SKU',
      'Image URL',
      'Slug',
    ];
    const rows = list.map((p) => [
      p.id,
      p.name,
      p.sku,
      p.categoryName,
      p.categorySlug,
      p.subcategory || '',
      p.brand || '',
      p.sellingPrice,
      p.originalPrice || '',
      p.supplierCost,
      p.applicableExpenses,
      calculateExpectedProfit(p.sellingPrice, p.supplierCost, p.applicableExpenses),
      p.stock,
      p.isArchived ? 'archived' : p.status || 'active',
      (p.tags || []).join('|'),
      p.supplierSource || '',
      p.supplierSku || '',
      p.images?.[0]?.url || '',
      p.slug,
    ]);
    const csv = [headers, ...rows]
      .map((row) => row.map((cell) => escapeCsvCell(cell)).join(','))
      .join('\r\n');
    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
    triggerBlobDownload(blob, `bazarmart-products-${new Date().toISOString().slice(0, 10)}.csv`);
    showToast(
      isBn ? `${list.length}টি পণ্য CSV হিসেবে এক্সপোর্ট হয়েছে।` : `Exported ${list.length} product(s) to CSV.`,
      'success'
    );
  };

  const handleBulkStatus = async (nextStatus: 'active' | 'draft' | 'inactive' | 'archived') => {
    const ids = Array.from(selectedIds);
    if (ids.length === 0) return;
    setBulkBusy(true);
    let ok = 0;
    for (const id of ids) {
      try {
        await adminUpdateProductQuickFields(id, {
          status: nextStatus,
          isArchived: nextStatus === 'archived',
        });
        onPatchLocalProduct(id, { status: nextStatus, isArchived: nextStatus === 'archived' });
        ok += 1;
      } catch {
        // continue remaining
      }
    }
    setBulkBusy(false);
    setSelectedIds(new Set());
    showToast(
      isBn ? `${ok}টি পণ্যের স্ট্যাটাস আপডেট হয়েছে।` : `Updated status for ${ok} product(s).`,
      'success'
    );
  };

  const handleBulkMoveCategory = async () => {
    if (!bulkCategorySlug || selectedIds.size === 0) return;
    const cat = categories.find((c) => c.slug === bulkCategorySlug);
    if (!cat) return;
    setBulkBusy(true);
    let ok = 0;
    for (const id of Array.from(selectedIds)) {
      try {
        await adminUpdateProductQuickFields(id, {
          categorySlug: cat.slug,
          categoryName: cat.name,
        });
        onPatchLocalProduct(id, { categorySlug: cat.slug, categoryName: cat.name });
        ok += 1;
      } catch {
        // continue
      }
    }
    setBulkBusy(false);
    setBulkCategorySlug('');
    setSelectedIds(new Set());
    showToast(
      isBn ? `${ok}টি পণ্য "${cat.name}" ক্যাটাগরিতে সরানো হয়েছে।` : `Moved ${ok} product(s) to ${cat.name}.`,
      'success'
    );
  };

  const handleBulkAutoCategorize = async () => {
    const ids = Array.from(selectedIds);
    if (ids.length === 0) return;
    setBulkBusy(true);
    let moved = 0;
    let unchanged = 0;
    for (const id of ids) {
      const p = products.find((item) => item.id === id);
      if (!p) continue;
      const result = suggestProductCategory({
        name: p.name,
        description: p.description,
        brand: p.brand,
        tags: p.tags,
        sourceSubcategory: p.subcategory,
        categories,
      });
      if (result.matchedSource === 'fallback') {
        unchanged += 1;
        continue;
      }
      const nextSub = result.subcategory || p.subcategory || undefined;
      if (p.categorySlug === result.categorySlug && (p.subcategory || undefined) === nextSub) {
        unchanged += 1;
        continue;
      }
      try {
        await adminUpdateProductQuickFields(id, {
          categorySlug: result.categorySlug,
          categoryName: result.categoryName,
          subcategory: nextSub,
        });
        onPatchLocalProduct(id, {
          categorySlug: result.categorySlug,
          categoryName: result.categoryName,
          ...(nextSub !== undefined ? { subcategory: nextSub } : {}),
        });
        moved += 1;
      } catch {
        unchanged += 1;
      }
    }
    setBulkBusy(false);
    setSelectedIds(new Set());
    showToast(
      isBn
        ? `${moved}টি পণ্য স্বয়ংক্রিয়ভাবে সঠিক ক্যাটাগরিতে সরানো হয়েছে${unchanged > 0 ? ` (${unchanged}টি অপরিবর্তিত)` : ''}।`
        : `Auto-categorized ${moved} product(s)${unchanged > 0 ? ` (${unchanged} unchanged)` : ''}.`,
      moved > 0 ? 'success' : 'info'
    );
  };

  const handleBulkDelete = async () => {
    const ids = Array.from(selectedIds);
    if (ids.length === 0) return;
    setBulkBusy(true);
    let ok = 0;
    for (const id of ids) {
      try {
        await adminDeleteProduct(id);
        onRemoveLocalProduct(id);
        ok += 1;
      } catch {
        // continue
      }
    }
    setBulkBusy(false);
    setConfirmBulkDelete(false);
    setSelectedIds(new Set());
    showToast(
      isBn ? `${ok}টি পণ্য মুছে ফেলা হয়েছে।` : `Deleted ${ok} product(s).`,
      'info'
    );
  };

  const getStatusLabel = (p: AdminProduct) => {
    if (p.isArchived || p.status === 'archived') {
      return { text: isBn ? 'আর্কাইভড' : 'Archived', tone: 'text-slate-600' };
    }
    const readiness = validateProductReadiness(p);
    if (p.stock <= 0) {
      return { text: isBn ? 'স্টক শেষ' : 'Out of Stock', tone: 'text-red-700' };
    }
    if (p.status === 'active' || (!p.status && readiness.valid)) {
      return { text: isBn ? 'সক্রিয়' : 'Active', tone: 'text-emerald-700' };
    }
    if (p.status === 'inactive') {
      return { text: isBn ? 'নিষ্ক্রিয়' : 'Inactive', tone: 'text-slate-600' };
    }
    return { text: isBn ? 'ড্রাফট' : 'Draft', tone: 'text-amber-700' };
  };

  const renderProductCard = (p: AdminProduct) => {
    const selected = selectedIds.has(p.id);
    const profit = calculateExpectedProfit(p.sellingPrice, p.supplierCost, p.applicableExpenses);
    const margin =
      p.supplierCost > 0 && p.sellingPrice > 0
        ? Math.round((profit / p.sellingPrice) * 100)
        : null;
    const discountPct =
      p.originalPrice && p.originalPrice > p.sellingPrice
        ? Math.round(((p.originalPrice - p.sellingPrice) / p.originalPrice) * 100)
        : null;
    const status = getStatusLabel(p);
    const missingCost = !p.supplierCost || p.supplierCost <= 0;

    return (
      <article
        key={p.id}
        className={`group rounded-xl border bg-white overflow-hidden flex flex-col transition-colors ${
          selected
            ? 'border-[#0B5FD7] ring-1 ring-[#0B5FD7]/30'
            : p.isArchived
            ? 'border-slate-200 bg-slate-50/70'
            : 'border-slate-200 hover:border-slate-300'
        }`}
      >
        {/* Image Frame */}
        <div className="relative aspect-[4/3] bg-slate-100 overflow-hidden">
          <button
            type="button"
            onClick={() => setLightboxState({ productId: p.id, index: 0 })}
            className="block w-full h-full cursor-zoom-in"
            aria-label={isBn ? `${p.name} বড় করে দেখুন` : `Enlarge ${p.name}`}
          >
            <ProductVisual
              image={p.images?.[0]}
              alt={p.primaryImageAlt || p.name}
              className="w-full h-full"
              imgClassName="group-hover:scale-105"
            />
          </button>

          {/* Selection Checkbox */}
          <label
            className="absolute top-2.5 left-2.5 w-7 h-7 rounded-md bg-white/95 border border-slate-300 flex items-center justify-center cursor-pointer shadow-sm"
            onClick={(e) => e.stopPropagation()}
          >
            <input
              type="checkbox"
              checked={selected}
              onChange={() => toggleSelect(p.id)}
              aria-label={`Select ${p.name}`}
              className="w-4 h-4 accent-[#0B5FD7] cursor-pointer"
            />
          </label>

          {/* Hover Quick Actions */}
          <div className="absolute top-2.5 right-2.5 flex items-center gap-1 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
            <button
              type="button"
              onClick={() => setLightboxState({ productId: p.id, index: 0 })}
              title={isBn ? 'বড় করে দেখুন' : 'Zoom image'}
              className="w-7 h-7 rounded-md bg-slate-900/80 hover:bg-slate-900 text-white flex items-center justify-center cursor-pointer"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onOpenLivePage(p)}
              title={isBn ? 'মূল পেজে যান' : 'Open storefront page'}
              className="w-7 h-7 rounded-md bg-slate-900/80 hover:bg-slate-900 text-white flex items-center justify-center cursor-pointer"
            >
              <ExternalLink className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-3.5 flex-1 flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2 text-[11px]">
            <span className={`font-semibold ${status.tone}`}>{status.text}</span>
            <span className="text-slate-500 font-mono truncate">{p.sku}</span>
          </div>

          <button
            type="button"
            onClick={() => setDetailProductId(p.id)}
            className="text-left font-display text-sm font-bold text-slate-900 hover:text-[#0B5FD7] line-clamp-2 leading-snug cursor-pointer"
          >
            {p.name}
          </button>

          <p className="text-[11px] text-slate-500 truncate">
            {p.categoryName}
            {p.brand ? ` · ${p.brand}` : ''}
            {p.images?.length > 1 ? ` · ${p.images.length} img` : ''}
          </p>

          {/* Price & Profit */}
          <div className="pt-1 border-t border-slate-100 flex items-baseline justify-between gap-2 tabular-nums">
            <div className="flex items-baseline gap-1.5 flex-wrap">
              <span className="text-base font-extrabold text-slate-900">
                {formatBDT(p.sellingPrice)}
              </span>
              {p.originalPrice && p.originalPrice > p.sellingPrice && (
                <>
                  <span className="text-[11px] text-slate-400 line-through">
                    {formatBDT(p.originalPrice)}
                  </span>
                  <span className="text-[11px] font-semibold text-rose-700">
                    -{discountPct}%
                  </span>
                </>
              )}
            </div>
            <span
              className={`text-[11px] font-semibold whitespace-nowrap ${
                missingCost
                  ? 'text-red-600'
                  : profit >= 0
                  ? 'text-emerald-700'
                  : 'text-red-600'
              }`}
            >
              {missingCost
                ? isBn ? 'কস্ট নেই' : 'No cost'
                : `+${formatBDT(profit)}${margin !== null ? ` (${margin}%)` : ''}`}
            </span>
          </div>

          {/* Stock Stepper */}
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="text-slate-500">{isBn ? 'স্টক:' : 'Stock:'}</span>
            <div className="inline-flex items-center gap-1">
              <button
                type="button"
                onClick={() => void onQuickStock(p, Math.max(0, p.stock - 1))}
                className="w-6 h-6 rounded border border-slate-300 hover:bg-slate-100 text-xs font-bold cursor-pointer"
                aria-label={`Decrease stock for ${p.name}`}
              >
                -
              </button>
              <span
                className={`min-w-[26px] text-center font-bold tabular-nums ${
                  p.stock <= 0 ? 'text-red-700' : p.stock <= 5 ? 'text-amber-700' : 'text-slate-900'
                }`}
              >
                {p.stock}
              </span>
              <button
                type="button"
                onClick={() => void onQuickStock(p, p.stock + 1)}
                className="w-6 h-6 rounded border border-slate-300 hover:bg-slate-100 text-xs font-bold cursor-pointer"
                aria-label={`Increase stock for ${p.name}`}
              >
                +
              </button>
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-3 py-2 border-t border-slate-100 bg-slate-50 flex items-center justify-between gap-1">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setDetailProductId(p.id)}
              className="h-7 px-2 rounded-md hover:bg-slate-200/70 text-[11px] font-semibold text-slate-700 inline-flex items-center gap-1 cursor-pointer"
              title={isBn ? 'ডিটেইলস দেখুন' : 'View details'}
            >
              <Eye className="w-3.5 h-3.5" />
              <span>{isBn ? 'ডিটেইলস' : 'Details'}</span>
            </button>
            <button
              type="button"
              onClick={() => setEditorState({ mode: 'edit', product: p })}
              className="h-7 px-2 rounded-md hover:bg-blue-100/70 text-[11px] font-semibold text-[#0B5FD7] inline-flex items-center gap-1 cursor-pointer"
              title={isBn ? 'কাস্টমাইজ / এডিট' : 'Edit product'}
            >
              <Pencil className="w-3.5 h-3.5" />
              <span>{isBn ? 'এডিট' : 'Edit'}</span>
            </button>
          </div>
          <div className="flex items-center gap-0.5">
            <button
              type="button"
              onClick={() => setEditorState({ mode: 'duplicate', product: p })}
              title={isBn ? 'ডুপ্লিকেট করুন' : 'Duplicate'}
              className="w-7 h-7 rounded-md hover:bg-slate-200/70 text-slate-600 flex items-center justify-center cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => void handleToggleArchive(p)}
              title={p.isArchived ? (isBn ? 'পুনরুদ্ধার' : 'Restore') : (isBn ? 'আর্কাইভ' : 'Archive')}
              className="w-7 h-7 rounded-md hover:bg-slate-200/70 text-slate-600 flex items-center justify-center cursor-pointer"
            >
              {p.isArchived ? <RotateCcw className="w-3.5 h-3.5" /> : <Archive className="w-3.5 h-3.5" />}
            </button>
            {confirmDeleteId === p.id ? (
              <button
                type="button"
                onClick={() => void handleDeleteProduct(p.id)}
                className="h-7 px-2 rounded-md bg-red-600 hover:bg-red-700 text-white text-[11px] font-bold cursor-pointer"
              >
                {isBn ? 'মুছুন?' : 'Confirm'}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDeleteId(p.id)}
                title={isBn ? 'মুছে ফেলুন' : 'Delete'}
                className="w-7 h-7 rounded-md hover:bg-red-50 text-slate-500 hover:text-red-600 flex items-center justify-center cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </article>
    );
  };

  const renderTable = (items: AdminProduct[]) => (
    <div className="border border-slate-200 rounded-xl overflow-x-auto bg-white">
      <table className="w-full text-xs min-w-[860px]">
        <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
          <tr>
            <th className="py-2.5 pl-3 pr-2 w-8">
              <input
                type="checkbox"
                checked={items.length > 0 && items.every((p) => selectedIds.has(p.id))}
                onChange={() => {
                  const all = items.every((p) => selectedIds.has(p.id));
                  setSelectedIds((prev) => {
                    const next = new Set(prev);
                    items.forEach((p) => (all ? next.delete(p.id) : next.add(p.id)));
                    return next;
                  });
                }}
                aria-label="Select all rows"
                className="w-4 h-4 accent-[#0B5FD7] cursor-pointer"
              />
            </th>
            <th className="py-2.5 px-2 text-left font-semibold">{isBn ? 'পণ্য' : 'Product'}</th>
            <th className="py-2.5 px-3 text-left font-semibold">{isBn ? 'স্ট্যাটাস' : 'Status'}</th>
            <th className="py-2.5 px-3 text-right font-semibold">{isBn ? 'বিক্রয় মূল্য' : 'Selling'}</th>
            <th className="py-2.5 px-3 text-right font-semibold">{isBn ? 'কস্ট' : 'Cost'}</th>
            <th className="py-2.5 px-3 text-right font-semibold">{isBn ? 'লাভ' : 'Profit'}</th>
            <th className="py-2.5 px-3 text-center font-semibold">{isBn ? 'স্টক' : 'Stock'}</th>
            <th className="py-2.5 px-3 text-right font-semibold">{isBn ? 'অ্যাকশন' : 'Actions'}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {items.map((p) => {
            const profit = calculateExpectedProfit(p.sellingPrice, p.supplierCost, p.applicableExpenses);
            const status = getStatusLabel(p);
            const selected = selectedIds.has(p.id);
            const missingCost = !p.supplierCost || p.supplierCost <= 0;
            return (
              <tr
                key={p.id}
                className={`hover:bg-slate-50/80 transition-colors ${
                  selected ? 'bg-blue-50/40' : p.isArchived ? 'bg-slate-50/60' : ''
                }`}
              >
                <td className="py-2.5 pl-3 pr-2">
                  <input
                    type="checkbox"
                    checked={selected}
                    onChange={() => toggleSelect(p.id)}
                    aria-label={`Select ${p.name}`}
                    className="w-4 h-4 accent-[#0B5FD7] cursor-pointer"
                  />
                </td>
                <td className="py-2.5 px-2">
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setLightboxState({ productId: p.id, index: 0 })}
                      className="w-11 h-11 rounded-lg overflow-hidden border border-slate-200 bg-slate-100 shrink-0 cursor-zoom-in"
                      title={isBn ? 'বড় করে দেখুন' : 'Zoom image'}
                    >
                      <ProductVisual image={p.images?.[0]} alt={p.name} className="w-full h-full" />
                    </button>
                    <div className="min-w-0">
                      <button
                        type="button"
                        onClick={() => setDetailProductId(p.id)}
                        className="font-semibold text-slate-900 hover:text-[#0B5FD7] text-left truncate max-w-[260px] block cursor-pointer"
                      >
                        {p.name}
                      </button>
                      <p className="text-[11px] text-slate-500 font-mono truncate max-w-[260px]">
                        {p.sku} · {p.categoryName}
                        {p.brand ? ` · ${p.brand}` : ''}
                      </p>
                    </div>
                  </div>
                </td>
                <td className="py-2.5 px-3 whitespace-nowrap">
                  <span className={`font-semibold ${status.tone}`}>{status.text}</span>
                </td>
                <td className="py-2.5 px-3 text-right tabular-nums whitespace-nowrap">
                  <span className="font-bold text-slate-900">{formatBDT(p.sellingPrice)}</span>
                  {p.originalPrice && p.originalPrice > p.sellingPrice && (
                    <span className="block text-[10px] text-slate-400 line-through">
                      {formatBDT(p.originalPrice)}
                    </span>
                  )}
                </td>
                <td className="py-2.5 px-3 text-right tabular-nums text-slate-600 whitespace-nowrap">
                  {missingCost ? (
                    <span className="text-red-600 font-medium">{isBn ? 'নেই' : 'Missing'}</span>
                  ) : (
                    formatBDT(p.supplierCost + p.applicableExpenses)
                  )}
                </td>
                <td
                  className={`py-2.5 px-3 text-right tabular-nums font-semibold whitespace-nowrap ${
                    missingCost ? 'text-slate-400' : profit >= 0 ? 'text-emerald-700' : 'text-red-600'
                  }`}
                >
                  {missingCost ? '—' : formatBDT(profit)}
                </td>
                <td className="py-2.5 px-3 text-center">
                  <div className="inline-flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => void onQuickStock(p, Math.max(0, p.stock - 1))}
                      className="w-6 h-6 rounded border border-slate-300 hover:bg-slate-100 font-bold cursor-pointer"
                    >
                      -
                    </button>
                    <span
                      className={`w-8 text-center font-bold tabular-nums ${
                        p.stock <= 0 ? 'text-red-700' : p.stock <= 5 ? 'text-amber-700' : ''
                      }`}
                    >
                      {p.stock}
                    </span>
                    <button
                      type="button"
                      onClick={() => void onQuickStock(p, p.stock + 1)}
                      className="w-6 h-6 rounded border border-slate-300 hover:bg-slate-100 font-bold cursor-pointer"
                    >
                      +
                    </button>
                  </div>
                </td>
                <td className="py-2.5 px-3 text-right whitespace-nowrap">
                  {confirmDeleteId === p.id ? (
                    <span className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => void handleDeleteProduct(p.id)}
                        className="h-7 px-2 rounded bg-red-600 text-white font-bold cursor-pointer"
                      >
                        {isBn ? 'নিশ্চিত' : 'Delete'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="h-7 px-2 rounded border border-slate-300 bg-white cursor-pointer"
                      >
                        {isBn ? 'বাতিল' : 'Cancel'}
                      </button>
                    </span>
                  ) : (
                    <div className="inline-flex items-center gap-0.5">
                      <button
                        type="button"
                        onClick={() => setDetailProductId(p.id)}
                        title={isBn ? 'ডিটেইলস' : 'Details'}
                        className="p-1.5 rounded-md text-slate-600 hover:bg-slate-100 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenLivePage(p)}
                        title={isBn ? 'মূল পেজ' : 'Open live page'}
                        className="p-1.5 rounded-md text-slate-600 hover:bg-slate-100 cursor-pointer"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditorState({ mode: 'edit', product: p })}
                        title={isBn ? 'এডিট' : 'Edit'}
                        className="p-1.5 rounded-md text-[#0B5FD7] hover:bg-blue-50 cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditorState({ mode: 'duplicate', product: p })}
                        title={isBn ? 'ডুপ্লিকেট' : 'Duplicate'}
                        className="p-1.5 rounded-md text-slate-600 hover:bg-slate-100 cursor-pointer"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleToggleArchive(p)}
                        title={p.isArchived ? (isBn ? 'পুনরুদ্ধার' : 'Restore') : (isBn ? 'আর্কাইভ' : 'Archive')}
                        className="p-1.5 rounded-md text-slate-600 hover:bg-slate-100 cursor-pointer"
                      >
                        {p.isArchived ? (
                          <RotateCcw className="w-3.5 h-3.5" />
                        ) : (
                          <Archive className="w-3.5 h-3.5" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(p.id)}
                        title={isBn ? 'মুছুন' : 'Delete'}
                        className="p-1.5 rounded-md text-slate-500 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );

  return (
    <div className="space-y-5">
      {/* Studio Header & Primary Actions */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900">
            {isBn ? 'পণ্য ক্যাটালগ ও ম্যানেজমেন্ট স্টুডিও' : 'Product Catalog & Studio'}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
            {isBn
              ? `${filteredProducts.length}টি পণ্য দেখাচ্ছে (মোট ${products.length}টি) · ছবির ওপর ক্লিক করলে বড় করে দেখতে পারবেন`
              : `Showing ${filteredProducts.length} of ${products.length} products · Click any photo to zoom or title for details`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => handleExportCsv(selectedIds.size > 0 ? products.filter((p) => selectedIds.has(p.id)) : filteredProducts)}
            className="h-9 px-3.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>
              {selectedIds.size > 0
                ? isBn ? `এক্সপোর্ট (${selectedIds.size})` : `Export (${selectedIds.size})`
                : isBn ? 'CSV এক্সপোর্ট' : 'Export CSV'}
            </span>
          </button>
          <button
            type="button"
            onClick={() =>
              setSupplierSearchTargetCat(catFilter !== 'all' ? catFilter : '__auto__')
            }
            className="h-9 px-3.5 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 text-xs font-bold text-[#0B5FD7] inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <Plug className="w-3.5 h-3.5" />
            <span>{isBn ? 'সাপ্লায়ার থেকে খুঁজুন' : 'Search Suppliers'}</span>
          </button>
          <button
            type="button"
            onClick={() => setImportOpen(true)}
            className="h-9 px-3.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>{isBn ? 'পণ্য ইম্পোর্ট' : 'Import CSV/JSON'}</span>
          </button>
          <button
            type="button"
            onClick={() =>
              setEditorState({
                mode: 'create',
                product: null,
                defaultCategorySlug: catFilter !== 'all' ? catFilter : categories[0]?.slug,
              })
            }
            className="h-9 px-4 rounded-lg bg-[#0B5FD7] hover:bg-[#084BB0] text-white text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{isBn ? 'নতুন পণ্য যোগ' : 'Add Product'}</span>
          </button>
        </div>
      </div>

      {/* Clickable KPI Filter Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5 tabular-nums">
        {[
          {
            label: isBn ? 'মোট পণ্য' : 'All Active',
            value: kpis.nonArchived,
            active: statusFilter === 'all' && !showArchived,
            onClick: () => {
              setStatusFilter('all');
              setShowArchived(false);
            },
            tone: 'text-slate-900',
          },
          {
            label: isBn ? 'সক্রিয়' : 'Live',
            value: kpis.active,
            active: statusFilter === 'active',
            onClick: () => setStatusFilter('active'),
            tone: 'text-emerald-700',
          },
          {
            label: isBn ? 'ড্রাফট' : 'Draft',
            value: kpis.draft,
            active: statusFilter === 'draft',
            onClick: () => setStatusFilter('draft'),
            tone: 'text-amber-700',
          },
          {
            label: isBn ? 'কম স্টক (≤৫)' : 'Low Stock',
            value: kpis.lowStock,
            active: statusFilter === 'low_stock',
            onClick: () => setStatusFilter('low_stock'),
            tone: kpis.lowStock > 0 ? 'text-amber-700' : 'text-slate-900',
          },
          {
            label: isBn ? 'স্টক শেষ' : 'Out of Stock',
            value: kpis.outOfStock,
            active: statusFilter === 'out_of_stock',
            onClick: () => setStatusFilter('out_of_stock'),
            tone: kpis.outOfStock > 0 ? 'text-red-700' : 'text-slate-900',
          },
          {
            label: isBn ? 'ডিসকাউন্টে' : 'On Discount',
            value: kpis.onDiscount,
            active: statusFilter === 'on_discount',
            onClick: () => setStatusFilter('on_discount'),
            tone: 'text-[#0B5FD7]',
          },
          {
            label: isBn ? 'আর্কাইভড' : 'Archived',
            value: kpis.archived,
            active: statusFilter === 'archived',
            onClick: () => setStatusFilter('archived'),
            tone: 'text-slate-600',
          },
        ].map((item) => (
          <button
            key={item.label}
            type="button"
            onClick={item.onClick}
            className={`text-left rounded-xl border px-3.5 py-2.5 transition-colors cursor-pointer ${
              item.active
                ? 'border-[#0B5FD7] bg-[#EFF6FF]'
                : 'border-slate-200 bg-white hover:border-slate-300'
            }`}
          >
            <p className="text-[11px] text-slate-500 truncate">{item.label}</p>
            <p className={`font-display text-lg font-extrabold mt-0.5 ${item.tone}`}>
              {item.value}
            </p>
          </button>
        ))}
      </div>

      {/* Category-Wise Division Bar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-3.5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
            <FolderTree className="w-4 h-4 text-[#0B5FD7]" />
            <span>{isBn ? 'ক্যাটাগরি অনুযায়ী ভাগ' : 'Browse by Category'}</span>
          </div>
          <button
            type="button"
            onClick={() => setGroupByCategory((v) => !v)}
            className={`h-7 px-3 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              groupByCategory
                ? 'bg-[#0F172A] text-white border-[#0F172A]'
                : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
            }`}
          >
            {groupByCategory
              ? isBn ? 'ক্যাটাগরি গ্রুপ: চালু' : 'Group by Category: On'
              : isBn ? 'ক্যাটাগরি গ্রুপ: বন্ধ' : 'Group by Category: Off'}
          </button>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
          <button
            type="button"
            onClick={() => setCatFilter('all')}
            className={`h-8 px-3 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              catFilter === 'all'
                ? 'bg-[#0B5FD7] text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            {isBn ? 'সব ক্যাটাগরি' : 'All'} ({kpis.nonArchived})
          </button>
          {categoryTabs.map((c) => (
            <button
              key={c.slug}
              type="button"
              onClick={() => setCatFilter(c.slug)}
              className={`h-8 px-3 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer tabular-nums ${
                catFilter === c.slug
                  ? 'bg-[#0B5FD7] text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {c.name} ({c.count})
            </button>
          ))}
        </div>
      </div>

      {/* Search, Under-Budget & Filters Toolbar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
        <div className="flex flex-wrap items-center gap-2.5">
          {/* Smart Search */}
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              ref={searchInputRef}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={
                isBn
                  ? 'নাম, SKU, ব্র্যান্ড, ক্যাটাগরি বা ট্যাগ দিয়ে খুঁজুন... (/)'
                  : 'Search name, SKU, brand, category, tag, supplier SKU... (/)'
              }
              className="w-full h-9 pl-9 pr-8 rounded-lg border border-slate-300 text-xs focus:border-[#0B5FD7] focus:outline-none"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="Clear search"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
            aria-label="Status filter"
            className="h-9 px-2.5 rounded-lg border border-slate-300 text-xs bg-white"
          >
            <option value="all">{isBn ? 'সব স্ট্যাটাস' : 'All Statuses'}</option>
            <option value="active">{isBn ? 'সক্রিয়' : 'Active'}</option>
            <option value="draft">{isBn ? 'ড্রাফট' : 'Draft'}</option>
            <option value="inactive">{isBn ? 'নিষ্ক্রিয়' : 'Inactive'}</option>
            <option value="low_stock">{isBn ? 'কম স্টক (≤৫)' : 'Low Stock (≤5)'}</option>
            <option value="out_of_stock">{isBn ? 'স্টক শেষ' : 'Out of Stock'}</option>
            <option value="missing_cost">{isBn ? 'কস্ট নেই' : 'Missing Cost'}</option>
            <option value="on_discount">{isBn ? 'ডিসকাউন্টে' : 'On Discount'}</option>
            <option value="archived">{isBn ? 'আর্কাইভড' : 'Archived'}</option>
          </select>

          <select
            value={tagFilter}
            onChange={(e) => setTagFilter(e.target.value)}
            aria-label="Tag filter"
            className="h-9 px-2.5 rounded-lg border border-slate-300 text-xs bg-white"
          >
            <option value="all">{isBn ? 'সব ট্যাগ' : 'All Tags'}</option>
            {PRODUCT_TAGS.map((t) => (
              <option key={t} value={t} className="capitalize">
                {t}
              </option>
            ))}
          </select>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortOption)}
            aria-label="Sort products"
            className="h-9 px-2.5 rounded-lg border border-slate-300 text-xs bg-white"
          >
            <option value="newest">{isBn ? 'সর্ট: নতুন আগে' : 'Sort: Newest'}</option>
            <option value="price_asc">{isBn ? 'দাম: কম থেকে বেশি' : 'Price: Low → High'}</option>
            <option value="price_desc">{isBn ? 'দাম: বেশি থেকে কম' : 'Price: High → Low'}</option>
            <option value="profit_desc">{isBn ? 'লাভ: বেশি আগে' : 'Profit: High → Low'}</option>
            <option value="discount_desc">{isBn ? 'ছাড়: বেশি আগে' : 'Discount: High → Low'}</option>
            <option value="stock_asc">{isBn ? 'স্টক: কম আগে' : 'Stock: Low → High'}</option>
            <option value="name_asc">{isBn ? 'নাম: A → Z' : 'Name: A → Z'}</option>
          </select>

          {/* Grid / List View Switch */}
          <div className="inline-flex items-center p-0.5 rounded-lg bg-slate-100 border border-slate-200 shrink-0">
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              aria-label="Grid view"
              title={isBn ? 'কার্ড ভিউ' : 'Grid view'}
              className={`h-8 px-2.5 rounded-md inline-flex items-center gap-1 text-xs font-semibold transition-colors cursor-pointer ${
                viewMode === 'grid' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{isBn ? 'গ্রিড' : 'Grid'}</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('table')}
              aria-label="Table view"
              title={isBn ? 'টেবিল ভিউ' : 'Table view'}
              className={`h-8 px-2.5 rounded-md inline-flex items-center gap-1 text-xs font-semibold transition-colors cursor-pointer ${
                viewMode === 'table' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              <List className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{isBn ? 'তালিকা' : 'List'}</span>
            </button>
          </div>
        </div>

        {/* Under-Budget Row */}
        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 text-xs">
          <span className="font-semibold text-slate-600 whitespace-nowrap">
            {isBn ? 'আন্ডার বাজেট:' : 'Under Budget:'}
          </span>
          {(
            [
              { id: 'all', label: isBn ? 'সব দাম' : 'Any' },
              { id: '500', label: isBn ? '৳৫০০-এর নিচে' : 'Under ৳500' },
              { id: '1000', label: isBn ? '৳১,০০০-এর নিচে' : 'Under ৳1,000' },
              { id: '2000', label: isBn ? '৳২,০০০-এর নিচে' : 'Under ৳2,000' },
              { id: '5000', label: isBn ? '৳৫,০০০-এর নিচে' : 'Under ৳5,000' },
              { id: '5000plus', label: isBn ? '৳৫,০০০+' : '৳5,000+' },
            ] as Array<{ id: BudgetPreset; label: string }>
          ).map((chip) => (
            <button
              key={chip.id}
              type="button"
              onClick={() => applyBudgetPreset(chip.id)}
              className={`h-7 px-2.5 rounded-md border text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                budgetPreset === chip.id
                  ? 'bg-[#0F172A] text-white border-[#0F172A]'
                  : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
              }`}
            >
              {chip.label}
            </button>
          ))}

          <div className="flex items-center gap-1.5 ml-auto">
            <input
              type="number"
              min={0}
              placeholder={isBn ? 'সর্বনিম্ন ৳' : 'Min ৳'}
              value={minPrice}
              onChange={(e) => {
                setMinPrice(e.target.value);
                setBudgetPreset('all');
              }}
              className="w-24 h-7 px-2 rounded-md border border-slate-300 text-xs tabular-nums"
            />
            <span className="text-slate-400">–</span>
            <input
              type="number"
              min={0}
              placeholder={isBn ? 'সর্বোচ্চ ৳' : 'Max ৳'}
              value={maxPrice}
              onChange={(e) => {
                setMaxPrice(e.target.value);
                setBudgetPreset('all');
              }}
              className="w-24 h-7 px-2 rounded-md border border-slate-300 text-xs tabular-nums"
            />
            <label className="inline-flex items-center gap-1.5 ml-2 text-slate-600 whitespace-nowrap cursor-pointer">
              <input
                type="checkbox"
                checked={showArchived}
                onChange={(e) => setShowArchived(e.target.checked)}
                className="accent-[#0B5FD7]"
              />
              <span>{isBn ? 'আর্কাইভড দেখান' : 'Archived'}</span>
            </label>
          </div>
        </div>

        {hasActiveFilters && (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-xs">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={toggleSelectAllFiltered}
                className="font-semibold text-[#0B5FD7] hover:underline cursor-pointer"
              >
                {filteredProducts.length > 0 && filteredProducts.every((p) => selectedIds.has(p.id))
                  ? isBn ? 'সব সিলেকশন বাদ দিন' : 'Deselect all'
                  : isBn ? `সব সিলেক্ট করুন (${filteredProducts.length})` : `Select all (${filteredProducts.length})`}
              </button>
              <span className="text-slate-400">·</span>
              <span className="text-slate-600 tabular-nums">
                {isBn
                  ? `মোট স্টক মূল্য: ${formatBDT(kpis.stockValue)}`
                  : `Catalog retail stock value: ${formatBDT(kpis.stockValue)}`}
              </span>
            </div>
            <button
              type="button"
              onClick={resetFilters}
              className="font-semibold text-rose-700 hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              <span>{isBn ? 'ফিল্টার রিসেট' : 'Reset Filters'}</span>
            </button>
          </div>
        )}
      </div>

      {/* Bulk Action Bar */}
      {selectedIds.size > 0 && (
        <div className="sticky top-2 z-20 rounded-xl border border-[#0B5FD7]/40 bg-[#EFF6FF] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 shadow-sm text-xs">
          <div className="flex items-center gap-2 font-bold text-[#0B1F3A] tabular-nums">
            <span>
              {isBn
                ? `${selectedIds.size}টি পণ্য নির্বাচিত`
                : `${selectedIds.size} product(s) selected`}
            </span>
            <button
              type="button"
              onClick={() => setSelectedIds(new Set())}
              className="text-[#0B5FD7] font-semibold hover:underline cursor-pointer"
            >
              {isBn ? 'বাতিল' : 'Clear'}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {bulkBusy && <Loader2 className="w-4 h-4 text-[#0B5FD7] animate-spin" />}
            <button
              type="button"
              disabled={bulkBusy}
              onClick={() => void handleBulkStatus('active')}
              className="h-7 px-2.5 rounded-md bg-white border border-slate-300 hover:bg-emerald-50 text-emerald-800 font-semibold cursor-pointer"
            >
              {isBn ? 'সক্রিয় করুন' : 'Set Active'}
            </button>
            <button
              type="button"
              disabled={bulkBusy}
              onClick={() => void handleBulkStatus('draft')}
              className="h-7 px-2.5 rounded-md bg-white border border-slate-300 hover:bg-amber-50 text-amber-800 font-semibold cursor-pointer"
            >
              {isBn ? 'ড্রাফট' : 'Set Draft'}
            </button>
            <button
              type="button"
              disabled={bulkBusy}
              onClick={() => void handleBulkStatus('archived')}
              className="h-7 px-2.5 rounded-md bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 font-semibold cursor-pointer"
            >
              {isBn ? 'আর্কাইভ' : 'Archive'}
            </button>
            <div className="inline-flex items-center gap-1">
              <select
                value={bulkCategorySlug}
                onChange={(e) => setBulkCategorySlug(e.target.value)}
                className="h-7 px-2 rounded-md border border-slate-300 bg-white text-xs"
              >
                <option value="">{isBn ? 'ক্যাটাগরি বদলান...' : 'Move to category...'}</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.slug}>{c.name}</option>
                ))}
              </select>
              {bulkCategorySlug && (
                <button
                  type="button"
                  disabled={bulkBusy}
                  onClick={() => void handleBulkMoveCategory()}
                  className="h-7 px-2.5 rounded-md bg-[#0B5FD7] text-white font-semibold cursor-pointer"
                >
                  {isBn ? 'সরান' : 'Move'}
                </button>
              )}
            </div>
            <button
              type="button"
              disabled={bulkBusy}
              onClick={() => void handleBulkAutoCategorize()}
              className="h-7 px-2.5 rounded-md bg-blue-50 border border-blue-200 hover:bg-blue-100 text-[#0B5FD7] font-semibold inline-flex items-center gap-1 cursor-pointer"
            >
              <Sparkles className="w-3 h-3" />
              <span>{isBn ? 'অটো ক্যাটাগরি' : 'Auto-Categorize'}</span>
            </button>
            <button
              type="button"
              disabled={bulkBusy}
              onClick={() => {
                const selectedDrafts = products.filter(
                  (p) => selectedIds.has(p.id) && (p.status === 'draft' || p.isArchived)
                );
                if (selectedDrafts.length === 0) {
                  showToast(
                    isBn
                      ? 'শুধু ড্রাফট পণ্যের জন্য AI জেনারেট করুন — কমপক্ষে ১টি ড্রাফট নির্বাচন করুন।'
                      : 'Select at least 1 draft product for bulk AI generation.',
                    'error'
                  );
                  return;
                }
                if (selectedDrafts.length > 10) {
                  showToast(
                    isBn
                      ? 'একসাথে সর্বোচ্চ ১০টি ড্রাফট তৈরি করা যাবে।'
                      : 'Maximum 10 drafts can be generated at a time.',
                    'error'
                  );
                  return;
                }
                setBulkAiDrafts(selectedDrafts);
              }}
              className="h-7 px-2.5 rounded-md bg-[#0B5FD7] hover:bg-[#084BB0] text-white font-semibold inline-flex items-center gap-1 cursor-pointer"
            >
              <Sparkles className="w-3 h-3" />
              <span>AI দিয়ে তৈরি করুন</span>
            </button>
            {confirmBulkDelete ? (
              <>
                <button
                  type="button"
                  disabled={bulkBusy}
                  onClick={() => void handleBulkDelete()}
                  className="h-7 px-2.5 rounded-md bg-red-600 text-white font-bold cursor-pointer"
                >
                  {isBn ? 'নিশ্চিত মুছুন' : 'Confirm Delete'}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmBulkDelete(false)}
                  className="h-7 px-2 rounded-md bg-white border border-slate-300 cursor-pointer"
                >
                  {isBn ? 'বাতিল' : 'Cancel'}
                </button>
              </>
            ) : (
              <button
                type="button"
                disabled={bulkBusy}
                onClick={() => setConfirmBulkDelete(true)}
                className="h-7 px-2.5 rounded-md bg-white border border-red-200 hover:bg-red-50 text-red-700 font-semibold cursor-pointer"
              >
                {isBn ? 'মুছুন' : 'Delete'}
              </button>
            )}
          </div>
        </div>
      )}

      {/* Results Area */}
      {filteredProducts.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 py-14 px-6 text-center space-y-3">
          <p className="font-display text-base font-bold text-slate-900">
            {isBn ? 'কোনো পণ্য পাওয়া যায়নি' : 'No matching products found'}
          </p>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            {isBn
              ? 'সার্চ, আন্ডার-বাজেট বা ক্যাটাগরি ফিল্টার পরিবর্তন করে দেখুন অথবা নতুন পণ্য যোগ করুন।'
              : 'Try adjusting your search, budget range, or category filter — or add a new product.'}
          </p>
          <div className="flex items-center justify-center gap-2 pt-1">
            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="h-9 px-4 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 cursor-pointer"
              >
                {isBn ? 'ফিল্টার রিসেট' : 'Reset Filters'}
              </button>
            )}
            <button
              type="button"
              onClick={() => setEditorState({ mode: 'create', product: null })}
              className="h-9 px-4 rounded-lg bg-[#0B5FD7] hover:bg-[#084BB0] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{isBn ? 'নতুন পণ্য যোগ' : 'Add Product'}</span>
            </button>
          </div>
        </div>
      ) : groupByCategory && catFilter === 'all' ? (
        <div className="space-y-5">
          {groupedSections.map((group) => {
            const collapsed = collapsedGroups.has(group.slug);
            return (
              <section
                key={group.slug}
                className="bg-white rounded-2xl border border-slate-200 overflow-hidden"
              >
                <div className="px-4 sm:px-5 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => toggleGroupCollapse(group.slug)}
                    className="flex items-center gap-2 text-left cursor-pointer"
                  >
                    {collapsed ? (
                      <ChevronRight className="w-4 h-4 text-slate-500" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-slate-500" />
                    )}
                    <h3 className="font-display text-sm sm:text-base font-bold text-slate-900">
                      {group.name}
                    </h3>
                    <span className="text-xs text-slate-500 tabular-nums">
                      · {group.items.length} {isBn ? 'টি পণ্য' : 'items'} ·{' '}
                      {isBn ? 'গড়' : 'avg'} {formatBDT(group.avgPrice)}
                      {group.lowStockCount > 0 ? (
                        <span className="text-amber-700 font-semibold">
                          {' '}
                          · {group.lowStockCount} {isBn ? 'কম স্টক' : 'low stock'}
                        </span>
                      ) : null}
                    </span>
                  </button>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setSupplierSearchTargetCat(group.slug)}
                      className="h-7 px-2.5 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 text-[11px] font-semibold text-[#0B5FD7] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Plug className="w-3 h-3" />
                      <span>{isBn ? 'সাপ্লায়ার খুঁজুন' : 'From Supplier'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setEditorState({
                          mode: 'create',
                          product: null,
                          defaultCategorySlug: group.slug,
                        })
                      }
                      className="h-7 px-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-[11px] font-semibold text-slate-700 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                      <span>{isBn ? 'এই ক্যাটাগরিতে যোগ' : 'Add here'}</span>
                    </button>
                  </div>
                </div>

                {!collapsed && (
                  <div className="p-4">
                    {viewMode === 'grid' ? (
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                        {group.items.map(renderProductCard)}
                      </div>
                    ) : (
                      renderTable(group.items)
                    )}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      ) : viewMode === 'grid' ? (
        <div ref={listTopRef} className="scroll-mt-24">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {pagedProducts.map(renderProductCard)}
          </div>
          <PaginationBar
            currentPage={safePage}
            totalItems={filteredProducts.length}
            pageSize={pageSize}
            loadedCount={
              isShowAll
                ? filteredProducts.length
                : Math.min(filteredProducts.length, safeEndPage * pageSize)
            }
            onPageChange={(next) => {
              const clamped = Math.min(Math.max(1, next), totalPages);
              setCurrentPage(clamped);
              setLoadedUntilPage(clamped);
              listTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }}
            onPageSizeChange={(nextSize) => {
              setPageSize(nextSize);
              setCurrentPage(1);
              setLoadedUntilPage(1);
            }}
            onLoadMore={() =>
              setLoadedUntilPage((prev) => Math.min(totalPages, Math.max(prev, safePage) + 1))
            }
            pageSizeOptions={[12, 24, 48, 96]}
            lang={lang}
          />
        </div>
      ) : (
        <div ref={listTopRef} className="scroll-mt-24">
          {renderTable(pagedProducts)}
          <PaginationBar
            currentPage={safePage}
            totalItems={filteredProducts.length}
            pageSize={pageSize}
            loadedCount={
              isShowAll
                ? filteredProducts.length
                : Math.min(filteredProducts.length, safeEndPage * pageSize)
            }
            onPageChange={(next) => {
              const clamped = Math.min(Math.max(1, next), totalPages);
              setCurrentPage(clamped);
              setLoadedUntilPage(clamped);
              listTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }}
            onPageSizeChange={(nextSize) => {
              setPageSize(nextSize);
              setCurrentPage(1);
              setLoadedUntilPage(1);
            }}
            onLoadMore={() =>
              setLoadedUntilPage((prev) => Math.min(totalPages, Math.max(prev, safePage) + 1))
            }
            pageSizeOptions={[12, 24, 48, 96]}
            lang={lang}
          />
        </div>
      )}

      {/* Editor Drawer (Create / Edit / Duplicate) */}
      {editorState && (
        <AdminProductEditorDrawer
          mode={editorState.mode}
          product={editorState.product}
          defaultCategorySlug={editorState.defaultCategorySlug}
          categories={categories}
          existingProducts={products}
          lang={lang}
          onClose={() => setEditorState(null)}
          onSaved={async () => {
            await onRefreshAll();
          }}
          onOpenLivePage={onOpenLivePage}
          pricingMarginType={pricingMarginType}
          pricingMarginValue={pricingMarginValue}
          showToast={showToast}
        />
      )}

      {/* Bulk AI Draft Modal (max 10 drafts, never auto-publishes) */}
      {bulkAiDrafts && (
        <BulkAiDraftModal
          drafts={bulkAiDrafts}
          categories={categories}
          pricingMarginType={pricingMarginType}
          pricingMarginValue={pricingMarginValue}
          lang={lang}
          onClose={() => setBulkAiDrafts(null)}
          onSavedAny={onRefreshAll}
          showToast={showToast}
        />
      )}

      {/* Bulk Import Modal */}
      {importOpen && (
        <AdminProductImportModal
          categories={categories}
          existingProducts={products}
          lang={lang}
          onClose={() => setImportOpen(false)}
          onImported={onRefreshAll}
          showToast={showToast}
        />
      )}

      {/* Supplier Platform Live Search & Import Modal */}
      {supplierSearchTargetCat !== null && (
        <SupplierProductSearchModal
          categories={categories}
          existingProducts={products}
          defaultTargetCategorySlug={supplierSearchTargetCat}
          lang={lang}
          onClose={() => setSupplierSearchTargetCat(null)}
          onImported={onRefreshAll}
          onProductImported={onUpsertLocalProduct}
          onEditProduct={(p) => setEditorState({ mode: 'edit', product: p })}
          showToast={showToast}
        />
      )}

      {/* Product Detail Slide-Over Drawer */}
      {detailProduct && (
        <ProductDetailDrawer
          product={detailProduct}
          allProducts={products}
          lang={lang}
          onClose={() => setDetailProductId(null)}
          onEdit={(p) => {
            setDetailProductId(null);
            setEditorState({ mode: 'edit', product: p });
          }}
          onDuplicate={(p) => {
            setDetailProductId(null);
            setEditorState({ mode: 'duplicate', product: p });
          }}
          onToggleArchive={handleToggleArchive}
          onDelete={handleDeleteProduct}
          onOpenLivePage={onOpenLivePage}
          onZoomImage={(p, index) => setLightboxState({ productId: p.id, index })}
          onUpdateStock={onQuickStock}
          showToast={showToast}
        />
      )}

      {/* Enlarged Image Lightbox */}
      {lightboxProduct && lightboxState && (
        <ProductImageLightbox
          product={lightboxProduct}
          initialIndex={lightboxState.index}
          lang={lang}
          onClose={() => setLightboxState(null)}
          onOpenDetails={(p) => setDetailProductId(p.id)}
          onEdit={(p) => setEditorState({ mode: 'edit', product: p })}
          onOpenLivePage={onOpenLivePage}
        />
      )}
    </div>
  );
};
