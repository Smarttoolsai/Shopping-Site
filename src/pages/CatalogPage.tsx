import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Filter, Search, SlidersHorizontal, Snowflake, Sparkles, Tag, X } from 'lucide-react';
import { useSeoMetadata, useStore } from '../context/StoreContext';
import { buildCanonicalUrl, buildCategorySeo, DEFAULT_OG_IMAGE_PATH, toAbsoluteUrl } from '../utils/seo';
import { useLanguage } from '../context/LanguageContext';
import { ProductCard } from '../components/ProductCard';
import { CategoryVisual } from '../components/CategoryVisual';
import { PaginationBar } from '../components/PaginationBar';
import {
  getCategoryBannerSubtitle,
  getCategoryDescription,
  getCategoryGroup,
  getCategorySubcategories,
  getCategoryTitle,
  getSeasonLabel,
} from '../config/categoryCatalog';
import {
  calculateDiscountPercent,
  filterAndSortProducts,
  formatBDT,
  type ProductSortOption,
} from '../utils/commerce';
import { smartSearchProducts } from '../utils/smartSearch';

interface CatalogPageProps {
  mode: 'categories-dir' | 'category' | 'search' | 'wishlist';
  categorySlug?: string;
}

const DEFAULT_ITEMS_PER_PAGE = 12;

export const CatalogPage: React.FC<CatalogPageProps> = ({ mode, categorySlug }) => {
  const { products, categories, catalogLoading, searchParams, wishlistIds, navigate, recordSearch } = useStore();
  const { t, lang } = useLanguage();
  const gridTopRef = useRef<HTMLElement | null>(null);

  const initialQuery = searchParams.get('q') || '';
  const initialTag = searchParams.get('tag') || '';
  const queryParamCat = searchParams.get('category') || '';
  const initialMinPrice = searchParams.get('min') || '';
  const initialMaxPrice = searchParams.get('max') || '';

  const [localQuery, setLocalQuery] = useState(initialQuery);
  const [minPrice, setMinPrice] = useState<string>(initialMinPrice);
  const [maxPrice, setMaxPrice] = useState<string>(initialMaxPrice);
  const [inStockOnly, setInStockOnly] = useState(false);
  const [sortBy, setSortBy] = useState<ProductSortOption>('featured');
  const [pageSize, setPageSize] = useState(DEFAULT_ITEMS_PER_PAGE);
  const [page, setPage] = useState(1);
  const [loadedUntilPage, setLoadedUntilPage] = useState(1);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [dirQuery, setDirQuery] = useState('');
  const [dirFilter, setDirFilter] = useState<
    'all' | 'trending' | 'fashion' | 'home' | 'tech' | 'care' | 'lifestyle' | 'offseason'
  >('all');

  useEffect(() => {
    setLocalQuery(initialQuery);
    setMinPrice(initialMinPrice);
    setMaxPrice(initialMaxPrice);
    setPage(1);
    setLoadedUntilPage(1);
  }, [initialQuery, initialTag, initialMinPrice, initialMaxPrice, mode, categorySlug, queryParamCat]);

  const effectiveCatSlug =
    mode === 'category' ? categorySlug || '' : mode === 'search' ? queryParamCat : '';

  const activeCategory = categories.find((c) => c.slug === effectiveCatSlug);

  const pageTitle =
    mode === 'categories-dir'
      ? t.nav.allCategories
      : mode === 'wishlist'
        ? t.nav.myWishlist
        : activeCategory
          ? getCategoryTitle(activeCategory, lang)
          : effectiveCatSlug === 'fashion'
            ? lang === 'bn'
              ? 'ফ্যাশন ও পোশাক'
              : 'Fashion & Apparel'
            : initialTag === 'deal'
              ? t.nav.todaysDeals
              : initialTag === 'bestseller'
                ? t.nav.bestSellers
                : initialTag === 'new'
                  ? t.nav.newArrivals
                  : initialQuery
                    ? `${t.common.search}: "${initialQuery}"`
                    : t.catalog.allProducts;

  const activeQuery = localQuery;
  const hasActiveSeoFilters = Boolean(
    activeQuery.trim() || minPrice.trim() || maxPrice.trim() || inStockOnly || initialTag
  );

  const categoryProductsForSeo = useMemo(() => {
    if (mode !== 'category' || !effectiveCatSlug) return [];
    return products.filter((p) => p.categorySlug === effectiveCatSlug);
  }, [mode, effectiveCatSlug, products]);

  const catalogSeo = useMemo(() => {
    if (mode === 'category' && effectiveCatSlug) {
      return buildCategorySeo(activeCategory || null, effectiveCatSlug, categoryProductsForSeo, {
        hasActiveFilters: hasActiveSeoFilters,
      });
    }
    const isPrivateOrSearch = mode === 'search' || mode === 'wishlist';
    const canonicalPath =
      mode === 'categories-dir' ? '/categories' : mode === 'wishlist' ? '/wishlist' : '/search';
    const resolvedTitle = pageTitle.includes('BazarMart BD') ? pageTitle : `${pageTitle} | BazarMart BD`;
    return {
      title: resolvedTitle,
      description:
        mode === 'categories-dir'
          ? 'Browse all product categories at BazarMart BD — electronics, fashion, beauty, watches, and home essentials with Cash on Delivery across Bangladesh.'
          : 'Browse curated BazarMart BD products with filtering, sorting, and Cash on Delivery across Bangladesh.',
      canonicalUrl: buildCanonicalUrl(canonicalPath),
      robots: isPrivateOrSearch ? 'noindex, follow' : 'index, follow',
      ogType: 'website' as const,
      ogImage: toAbsoluteUrl(DEFAULT_OG_IMAGE_PATH),
      ogImageAlt: resolvedTitle,
      ogLocale: 'bn_BD',
      twitterCard: 'summary_large_image' as const,
    };
  }, [mode, effectiveCatSlug, activeCategory, categoryProductsForSeo, hasActiveSeoFilters, pageTitle]);

  useSeoMetadata(catalogSeo);

  const baseCatalog = useMemo(
    () => (mode === 'wishlist' ? products.filter((p) => wishlistIds.includes(p.id)) : products),
    [mode, products, wishlistIds]
  );

  // Step 1: Attribute filters (category, tag, price, stock) — no query yet
  const attributeFiltered = useMemo(() => {
    return filterAndSortProducts(baseCatalog, {
      categorySlug: effectiveCatSlug || undefined,
      tag: initialTag || undefined,
      minPrice: minPrice ? Number(minPrice) : undefined,
      maxPrice: maxPrice ? Number(maxPrice) : undefined,
      inStockOnly,
      sort: sortBy,
    });
  }, [baseCatalog, effectiveCatSlug, initialTag, minPrice, maxPrice, inStockOnly, sortBy]);

  // Step 2: Single-pass smart search on attribute-filtered catalog
  const smartSearch = useMemo(() => {
    const q = activeQuery.trim();
    if (!q) return null;
    return smartSearchProducts(attributeFiltered, q, { includeRelated: true });
  }, [attributeFiltered, activeQuery]);

  // Also check if query yields hits across ALL departments when a category filter hides them
  const crossCategoryHits = useMemo(() => {
    const q = activeQuery.trim();
    if (!q || !effectiveCatSlug || (smartSearch && smartSearch.products.length > 0)) return 0;
    return smartSearchProducts(baseCatalog, q, { includeRelated: false }).products.length;
  }, [baseCatalog, effectiveCatSlug, activeQuery, smartSearch]);

  const filteredProducts = useMemo(() => {
    if (!smartSearch) return attributeFiltered;
    const scoreMap = new Map(smartSearch.matches.map((m) => [m.product.id, m.score]));
    const list = [...smartSearch.products];
    if (sortBy === 'featured') {
      list.sort((a, b) => (scoreMap.get(b.id) || 0) - (scoreMap.get(a.id) || 0));
    } else if (sortBy === 'price-asc') {
      list.sort((a, b) => a.sellingPrice - b.sellingPrice);
    } else if (sortBy === 'price-desc') {
      list.sort((a, b) => b.sellingPrice - a.sellingPrice);
    } else if (sortBy === 'discount') {
      list.sort(
        (a, b) =>
          calculateDiscountPercent(b.sellingPrice, b.originalPrice) -
          calculateDiscountPercent(a.sellingPrice, a.originalPrice)
      );
    } else if (sortBy === 'newest') {
      list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    } else if (sortBy === 'bestseller') {
      list.sort((a, b) => {
        const aB = a.tags.includes('bestseller') ? 1 : 0;
        const bB = b.tags.includes('bestseller') ? 1 : 0;
        if (aB !== bB) return bB - aB;
        return (scoreMap.get(b.id) || 0) - (scoreMap.get(a.id) || 0);
      });
    }
    return list;
  }, [smartSearch, attributeFiltered, sortBy]);

  const smartMeta = {
    didYouMean: smartSearch?.didYouMean ?? null,
    usedFuzzyFallback: smartSearch?.usedFuzzyFallback ?? false,
    detectedIntent: smartSearch?.detectedIntent ?? null,
    relatedProducts: smartSearch?.relatedProducts ?? [],
  };

  const intentChips = useMemo(() => {
    const intent = smartMeta.detectedIntent;
    if (!intent || !intent.hasIntent) return [];
    const chips: string[] = [];
    if (intent.minPrice !== undefined && intent.maxPrice !== undefined) {
      chips.push(`${formatBDT(intent.minPrice)} – ${formatBDT(intent.maxPrice)}`);
    } else if (intent.maxPrice !== undefined) {
      chips.push(lang === 'bn' ? `${formatBDT(intent.maxPrice)} এর নিচে` : `Under ${formatBDT(intent.maxPrice)}`);
    } else if (intent.minPrice !== undefined) {
      chips.push(lang === 'bn' ? `${formatBDT(intent.minPrice)} এর উপরে` : `Above ${formatBDT(intent.minPrice)}`);
    }
    if (intent.isBudget) chips.push(lang === 'bn' ? 'বাজেট পছন্দ' : 'Budget friendly');
    if (intent.tag === 'deal') chips.push(lang === 'bn' ? 'অফার ও ডিসকাউন্ট' : 'Deals');
    if (intent.tag === 'bestseller') chips.push(lang === 'bn' ? 'সেরা বিক্রিত' : 'Best Sellers');
    if (intent.tag === 'new') chips.push(lang === 'bn' ? 'নতুন পণ্য' : 'New Arrivals');
    if (intent.inStockOnly) chips.push(lang === 'bn' ? 'স্টকে আছে' : 'In Stock');
    return chips;
  }, [smartMeta.detectedIntent, lang]);

  const buildSearchUrl = (nextQ: string, overrides?: { category?: string; tag?: string }) => {
    const params = new URLSearchParams();
    if (nextQ.trim()) params.set('q', nextQ.trim());
    const catVal = overrides?.category !== undefined ? overrides.category : effectiveCatSlug;
    const tagVal = overrides?.tag !== undefined ? overrides.tag : initialTag;
    if (catVal && mode === 'search') params.set('category', catVal);
    if (tagVal) params.set('tag', tagVal);
    if (minPrice) params.set('min', minPrice);
    if (maxPrice) params.set('max', maxPrice);
    return `/search${params.toString() ? `?${params.toString()}` : ''}`;
  };

  const isShowAll = pageSize <= 0;
  const totalPages = isShowAll
    ? 1
    : Math.max(1, Math.ceil(filteredProducts.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const safeEndPage = Math.min(Math.max(loadedUntilPage, safePage), totalPages);
  const visibleProducts = isShowAll
    ? filteredProducts
    : filteredProducts.slice((safePage - 1) * pageSize, safeEndPage * pageSize);

  const handleGoToPage = (nextPage: number) => {
    const clamped = Math.min(Math.max(1, nextPage), totalPages);
    setPage(clamped);
    setLoadedUntilPage(clamped);
    if (gridTopRef.current) {
      gridTopRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleLoadMore = () => {
    setLoadedUntilPage((prev) => Math.min(totalPages, Math.max(prev, safePage) + 1));
  };

  const handlePageSizeChange = (nextSize: number) => {
    setPageSize(nextSize);
    setPage(1);
    setLoadedUntilPage(1);
  };

  const hasActiveFilters = Boolean(
    activeQuery.trim() || minPrice || maxPrice || inStockOnly || effectiveCatSlug || initialTag
  );

  const categoryProductCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of products) {
      counts.set(p.categorySlug, (counts.get(p.categorySlug) || 0) + 1);
    }
    return counts;
  }, [products]);

  const matchedCategorySlug = useMemo(() => {
    if (effectiveCatSlug) return effectiveCatSlug;
    if (mode !== 'search' || filteredProducts.length === 0) return '';
    const freq = new Map<string, number>();
    for (const p of filteredProducts.slice(0, 12)) {
      freq.set(p.categorySlug, (freq.get(p.categorySlug) || 0) + 1);
    }
    let bestSlug = '';
    let bestCount = 0;
    for (const [slug, count] of freq.entries()) {
      if (count > bestCount) {
        bestSlug = slug;
        bestCount = count;
      }
    }
    return bestSlug;
  }, [effectiveCatSlug, mode, filteredProducts]);

  const matchedCategory = useMemo(
    () => (matchedCategorySlug ? categories.find((c) => c.slug === matchedCategorySlug) : undefined),
    [categories, matchedCategorySlug]
  );

  const moreFromCategoryProducts = useMemo(() => {
    if (mode !== 'search' || !matchedCategorySlug) return [];
    const shownIds = new Set(visibleProducts.map((p) => p.id));
    return products
      .filter((p) => p.categorySlug === matchedCategorySlug && !shownIds.has(p.id))
      .slice(0, 4);
  }, [mode, matchedCategorySlug, visibleProducts, products]);

  const exploreCategoriesGrid = useMemo(() => {
    if (mode !== 'search' && mode !== 'category') return [];
    return categories
      .filter((c) => !c.isArchived && c.slug !== matchedCategorySlug)
      .map((c) => ({ cat: c, count: categoryProductCounts.get(c.slug) || 0 }))
      .sort((a, b) => {
        if (b.count !== a.count) return b.count - a.count;
        if (Boolean(b.cat.featured) !== Boolean(a.cat.featured)) return b.cat.featured ? 1 : -1;
        return (a.cat.displayOrder ?? 999) - (b.cat.displayOrder ?? 999);
      })
      .slice(0, 8);
  }, [mode, categories, matchedCategorySlug, categoryProductCounts]);

  const clearFilters = () => {
    setLocalQuery('');
    setMinPrice('');
    setMaxPrice('');
    setInStockOnly(false);
    setSortBy('featured');
    setPage(1);
    setLoadedUntilPage(1);
    if (mode === 'search') navigate('/search');
  };

  if (mode === 'categories-dir') {
    const dirFilters: Array<{
      key: typeof dirFilter;
      label: string;
    }> = [
      { key: 'all', label: lang === 'bn' ? 'সবগুলো' : 'All' },
      { key: 'trending', label: lang === 'bn' ? 'উইন্টার ও নিউ ইয়ার ট্রেন্ডিং' : 'Winter & New Year Trending' },
      { key: 'fashion', label: lang === 'bn' ? 'ফ্যাশন ও পোশাক' : 'Fashion & Apparel' },
      { key: 'home', label: lang === 'bn' ? 'ঘর, কিচেন ও অ্যাপ্লায়েন্স' : 'Home & Appliances' },
      { key: 'tech', label: lang === 'bn' ? 'টেক ও গ্যাজেট' : 'Tech & Gadgets' },
      { key: 'care', label: lang === 'bn' ? 'বিউটি ও কেয়ার' : 'Beauty & Care' },
      { key: 'lifestyle', label: lang === 'bn' ? 'গ্রোসারি, গিফট ও লাইফস্টাইল' : 'Grocery & Lifestyle' },
      { key: 'offseason', label: lang === 'bn' ? 'গ্রীষ্ম ও বর্ষা' : 'Off-Season' },
    ];

    const matchesFilter = (cat: (typeof categories)[number]) => {
      switch (dirFilter) {
        case 'trending':
          return Boolean(cat.trending) || cat.season === 'winter' || cat.season === 'new-year';
        case 'fashion':
          return cat.parentGroup === 'Apparel' || cat.slug === 'footwear' || cat.slug === 'ladies-bags' || cat.slug === 'jewelry-eyewear';
        case 'home':
          return cat.parentGroup === 'Home' || cat.parentGroup === 'Auto & Tools';
        case 'tech':
          return cat.parentGroup === 'Tech';
        case 'care':
          return cat.parentGroup === 'Care';
        case 'lifestyle':
          return (
            cat.parentGroup === 'Grocery' ||
            cat.parentGroup === 'Lifestyle' ||
            cat.parentGroup === 'Books & Digital' ||
            cat.parentGroup === 'Kids & Family' ||
            cat.parentGroup === 'Accessories'
          );
        case 'offseason':
          return cat.season === 'summer' || cat.season === 'monsoon' || cat.parentGroup === 'Seasonal';
        default:
          return true;
      }
    };

    const qLower = dirQuery.trim().toLowerCase();
    const visibleCats = categories.filter((cat) => {
      if (!matchesFilter(cat)) return false;
      if (!qLower) return true;
      const haystack = [
        cat.name,
        cat.nameBn || '',
        cat.description,
        cat.descriptionBn || '',
        cat.parentGroup,
        cat.parentGroupBn || '',
        cat.slug,
        ...(cat.subcategories || []),
        ...(cat.subcategoriesBn || []),
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(qLower);
    });

    const showSplit = dirFilter === 'all' && !qLower;
    const trendingCats = showSplit
      ? visibleCats.filter((c) => c.trending || c.season === 'winter' || c.season === 'new-year')
      : [];
    const trendingIds = new Set(trendingCats.map((c) => c.id));
    const regularCats = showSplit ? visibleCats.filter((c) => !trendingIds.has(c.id)) : visibleCats;

    const renderCategoryCard = (cat: (typeof categories)[number]) => {
      const count = products.filter((p) => p.categorySlug === cat.slug).length;
      const title = getCategoryTitle(cat, lang);
      const description = getCategoryDescription(cat, lang);
      const group = getCategoryGroup(cat, lang);
      const subs = getCategorySubcategories(cat, lang).slice(0, 4);
      const isSeasonalHot = cat.season === 'winter' || cat.season === 'new-year';

      return (
        <button
          key={cat.id}
          type="button"
          onClick={() => navigate(`/category/${cat.slug}`)}
          className="group text-left bg-white rounded-2xl border border-[#E2E8F0] hover:border-[#60A5FA] overflow-hidden flex flex-col justify-between transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_14px_30px_rgba(15,23,42,0.08)] cursor-pointer"
        >
          <div className="w-full">
            <div className="aspect-[4/3] w-full overflow-hidden bg-[#EEF2F7]">
              <CategoryVisual
                slug={cat.slug}
                title={title}
                imageUrl={cat.imageUrl}
                parentGroup={group}
                className="w-full h-full"
              />
            </div>
            <div className="p-4 sm:p-5">
              <p className="text-[11px] font-medium text-[#64748B] flex items-center flex-wrap gap-x-1.5 gap-y-0.5 mb-1.5">
                <span>{group}</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">
                  {lang === 'bn' ? `${count}টি পণ্য` : `${count} ${count === 1 ? 'item' : 'items'}`}
                </span>
                {isSeasonalHot && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-[#0B5FD7] font-semibold">
                      {getSeasonLabel(cat.season, lang)}
                    </span>
                  </>
                )}
              </p>
              <h2 className="font-display text-base sm:text-lg font-bold text-[#0F172A] group-hover:text-[#0B5FD7] transition-colors leading-snug mb-1.5">
                {title}
              </h2>
              <p className="text-xs sm:text-sm text-[#475569] leading-relaxed line-clamp-2 mb-3">
                {description}
              </p>
              {subs.length > 0 && (
                <p className="text-[11px] text-[#64748B] line-clamp-1">
                  {subs.join(' · ')}
                </p>
              )}
            </div>
          </div>
          <div className="px-4 sm:px-5 pb-4 pt-1 flex items-center justify-between text-xs font-semibold text-[#1D4ED8]">
            <span>{lang === 'bn' ? 'ক্যাটাগরি দেখুন' : 'Explore category'}</span>
            <span aria-hidden="true" className="transition-transform group-hover:translate-x-1">→</span>
          </div>
        </button>
      );
    };

    return (
      <main className="max-w-[1380px] mx-auto px-4 lg:px-6 py-8 sm:py-10">
        <div className="bg-white rounded-2xl border border-[#E2E8F0] p-6 sm:p-8 mb-7">
          <nav aria-label="Breadcrumb" className="text-xs text-[#64748B] mb-2 flex items-center gap-1.5">
            <button type="button" onClick={() => navigate('/')} className="hover:text-[#1D4ED8] hover:underline cursor-pointer">
              {t.nav.home}
            </button>
            <span>/</span>
            <span className="text-[#0F172A] font-medium">{t.nav.allCategories}</span>
          </nav>

          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5">
            <div>
              <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[#0F172A] tracking-tight">
                {t.nav.allCategories}
              </h1>
              <p className="text-sm text-[#475569] mt-2 max-w-2xl leading-relaxed">
                {lang === 'bn'
                  ? `ডিসেম্বর ২০২৬ শীত মৌসুম ও নিউ ইয়ার ২০২৭ উপলক্ষে বাংলাদেশের চাহিদা অনুযায়ী সাজানো মোট ${categories.length}টি ক্যাটাগরি। প্রতিটি ক্যাটাগরিতে ছবি, বিবরণ ও সাব-ক্যাটাগরি দেখে সহজেই পছন্দের পণ্য খুঁজুন।`
                  : `Browse all ${categories.length} departments prioritized for Bangladesh Winter 2026 & New Year 2027 — complete with visuals, descriptions, and Cash on Delivery nationwide.`}
              </p>
              <div className="flex flex-wrap gap-2 mt-4">
                <button
                  type="button"
                  onClick={() => navigate('/collections')}
                  className="h-9 px-4 rounded-lg bg-[#FFD814] hover:bg-[#F7CA00] text-[#0F1111] text-xs font-bold cursor-pointer"
                >
                  {lang === 'bn' ? 'সব কালেকশন ব্রাউজ করুন' : 'Browse All Collections'}
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/deals')}
                  className="h-9 px-4 rounded-lg border border-[#CBD5E1] bg-white hover:border-[#0F172A] text-[#0F172A] text-xs font-bold cursor-pointer"
                >
                  {lang === 'bn' ? 'সক্রিয় অফার ও ডিলস' : 'View Active Deals'}
                </button>
              </div>
            </div>

            <div className="flex items-center h-11 bg-[#F4F6FA] border border-[#CBD5E1] rounded-xl px-3.5 gap-2.5 w-full lg:w-80 focus-within:border-[#1D4ED8] focus-within:bg-white">
              <Search className="w-4 h-4 text-[#64748B] shrink-0" />
              <input
                type="search"
                value={dirQuery}
                onChange={(e) => setDirQuery(e.target.value)}
                aria-label={lang === 'bn' ? 'ক্যাটাগরি খুঁজুন' : 'Search categories'}
                placeholder={lang === 'bn' ? 'ক্যাটাগরি খুঁজুন (যেমন: শীত, শাড়ি, কিডস)...' : 'Search categories...'}
                className="bg-transparent text-sm text-[#0F172A] focus:outline-none w-full"
              />
              {dirQuery && (
                <button
                  type="button"
                  onClick={() => setDirQuery('')}
                  aria-label="Clear category search"
                  className="text-[#64748B] hover:text-[#0F172A] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          <div className="mt-5 pt-4 border-t border-[#F1F5F9] flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
            {dirFilters.map((f) => (
              <button
                key={f.key}
                type="button"
                onClick={() => setDirFilter(f.key)}
                className={`h-8 px-3.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 border transition-colors cursor-pointer ${
                  dirFilter === f.key
                    ? 'bg-[#0B192C] border-[#0B192C] text-white'
                    : 'bg-white border-[#CBD5E1] text-[#334155] hover:border-[#0B5FD7] hover:text-[#0B5FD7]'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {visibleCats.length === 0 ? (
          <div className="bg-white rounded-2xl border border-[#E2E8F0] p-12 text-center space-y-3">
            <h2 className="font-display text-lg font-bold text-[#0F172A]">
              {lang === 'bn' ? 'কোনো ক্যাটাগরি পাওয়া যায়নি' : 'No matching categories found'}
            </h2>
            <p className="text-sm text-[#64748B]">
              {lang === 'bn' ? 'অন্য কোনো শব্দ দিয়ে খুঁজুন অথবা সব ক্যাটাগরি দেখুন।' : 'Try a different keyword or reset the filter.'}
            </p>
            <button
              type="button"
              onClick={() => {
                setDirQuery('');
                setDirFilter('all');
              }}
              className="h-9 px-4 rounded-lg bg-[#1D4ED8] text-white text-xs font-semibold cursor-pointer"
            >
              {lang === 'bn' ? 'সব ক্যাটাগরি দেখুন' : 'Show All Categories'}
            </button>
          </div>
        ) : showSplit ? (
          <div className="space-y-10">
            {trendingCats.length > 0 && (
              <section>
                <div className="flex items-end justify-between gap-3 mb-4">
                  <div className="flex items-center gap-2.5">
                    <span className="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-gradient-to-br from-[#0A2247] to-[#1D4ED8] text-[#FFD24C] shrink-0">
                      <Snowflake className="w-4 h-4" />
                    </span>
                    <div>
                      <h2 className="font-display text-xl font-extrabold text-[#0F172A] tracking-tight">
                        {lang === 'bn'
                          ? 'উইন্টার ২০২৬ ও নিউ ইয়ার ২০২৭ ট্রেন্ডিং'
                          : 'Trending for Winter 2026 & New Year 2027'}
                      </h2>
                      <p className="text-xs text-[#64748B]">
                        {lang === 'bn'
                          ? 'এই মুহূর্তে সবচেয়ে বেশি চাহিদাসম্পন্ন বিভাগগুলো সবার সামনে সাজানো হয়েছে।'
                          : 'High-demand seasonal departments placed right up front.'}
                      </p>
                    </div>
                  </div>
                  <span className="text-xs font-medium text-[#64748B] tabular-nums shrink-0">
                    {lang === 'bn' ? `${trendingCats.length}টি বিভাগ` : `${trendingCats.length} departments`}
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                  {trendingCats.map(renderCategoryCard)}
                </div>
              </section>
            )}

            <section>
              <div className="flex items-end justify-between gap-3 mb-4">
                <div>
                  <h2 className="font-display text-xl font-extrabold text-[#0F172A] tracking-tight">
                    {lang === 'bn' ? 'অন্যান্য সকল ক্যাটাগরি' : 'More Departments'}
                  </h2>
                  <p className="text-xs text-[#64748B]">
                    {lang === 'bn'
                      ? 'দৈনন্দিন প্রয়োজনীয়, বিউটি, টেক, অর্গানিক ফুড, স্পোর্টস ও অফ-সিজন বিভাগসমূহ।'
                      : 'Everyday essentials, beauty, tech, organic grocery, lifestyle, and off-season picks.'}
                  </p>
                </div>
                <span className="text-xs font-medium text-[#64748B] tabular-nums shrink-0">
                  {lang === 'bn' ? `${regularCats.length}টি বিভাগ` : `${regularCats.length} departments`}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
                {regularCats.map(renderCategoryCard)}
              </div>
            </section>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
            {regularCats.map(renderCategoryCard)}
          </div>
        )}
      </main>
    );
  }

  return (
    <main className="max-w-[1380px] mx-auto px-4 lg:px-6 py-8">
      {/* Category / Search Banner */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] p-6 lg:p-8 mb-6 flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="flex items-start gap-4">
          {activeCategory && (
            <div className="hidden sm:block w-24 h-[72px] rounded-xl overflow-hidden border border-[#E2E8F0] shrink-0">
              <CategoryVisual
                slug={activeCategory.slug}
                title={getCategoryTitle(activeCategory, lang)}
                imageUrl={activeCategory.imageUrl}
                parentGroup={getCategoryGroup(activeCategory, lang)}
                compact
                className="w-full h-full"
              />
            </div>
          )}
          <div>
            <p className="text-xs text-[#64748B] mb-1">
              <button
                type="button"
                onClick={() => navigate('/')}
                className="hover:text-[#1D4ED8]"
              >
                {t.nav.home}
              </button>
              <span className="mx-1.5">/</span>
              {mode === 'category' && (
                <>
                  <button
                    type="button"
                    onClick={() => navigate('/categories')}
                    className="hover:text-[#1D4ED8]"
                  >
                    {t.nav.allCategories}
                  </button>
                  <span className="mx-1.5">/</span>
                </>
              )}
              <span>{pageTitle}</span>
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#0F172A] tracking-tight">
              {pageTitle}
            </h1>
            <p className="text-sm text-[#475569] mt-1.5 max-w-2xl">
              {activeCategory
                ? getCategoryBannerSubtitle(activeCategory, lang)
                : mode === 'wishlist'
                  ? lang === 'bn'
                    ? 'পরবর্তীতে দ্রুত দেখার জন্য আপনার ব্রাউজারে সংরক্ষিত পণ্যসমূহ।'
                    : 'Products saved in your browser for quick access later.'
                  : `${filteredProducts.length} ${t.catalog.resultsFound}. ${t.catalog.manualVerifyNote}`}
            </p>
          </div>
        </div>

        {/* Search within page + Sort */}
        <div className="flex flex-wrap items-center gap-2.5">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const cleanQ = localQuery.trim();
              if (cleanQ) recordSearch(cleanQ);
              setPage(1);
              if (mode === 'search') {
                navigate(buildSearchUrl(cleanQ), { replace: true });
              }
            }}
            className="flex items-center h-10 bg-[#F4F6FA] border border-[#CBD5E1] rounded-lg px-3 gap-2 focus-within:border-[#1D4ED8] focus-within:bg-white"
          >
            <Search className="w-4 h-4 text-[#64748B] shrink-0" />
            <input
              type="search"
              aria-label="Filter within results"
              value={localQuery}
              onChange={(e) => {
                setLocalQuery(e.target.value);
                setPage(1);
              }}
              placeholder={lang === 'bn' ? 'পণ্য বা বানান দিয়ে খুঁজুন...' : 'Filter products...'}
              className="bg-transparent text-sm text-[#0F172A] focus:outline-none w-44 sm:w-52"
            />
            {localQuery && (
              <button
                type="button"
                aria-label="Clear filter search"
                onClick={() => {
                  setLocalQuery('');
                  setPage(1);
                  if (mode === 'search') {
                    navigate(buildSearchUrl(''), { replace: true });
                  }
                }}
                className="text-[#64748B] hover:text-[#0F172A] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </form>

          <button
            type="button"
            onClick={() => setFiltersOpen((v) => !v)}
            className="lg:hidden h-10 px-3.5 rounded-lg border border-[#CBD5E1] text-sm font-medium text-[#0F172A] flex items-center gap-2"
          >
            <SlidersHorizontal className="w-4 h-4" />
            <span>{lang === 'bn' ? 'ফিল্টার' : 'Filters'}</span>
          </button>

          <label htmlFor="catalog-sort" className="sr-only">
            Sort products
          </label>
          <select
            id="catalog-sort"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as ProductSortOption)}
            className="h-10 px-3 rounded-lg border border-[#CBD5E1] bg-white text-sm text-[#0F172A] cursor-pointer"
          >
            <option value="featured">{t.catalog.sortLabel}: {t.catalog.sortFeatured}</option>
            <option value="bestseller">{t.catalog.sortBestseller}</option>
            <option value="price-asc">{t.catalog.sortPriceAsc}</option>
            <option value="price-desc">{t.catalog.sortPriceDesc}</option>
            <option value="discount">{t.catalog.sortDiscount}</option>
            <option value="newest">{t.catalog.sortNewest}</option>
          </select>
        </div>
      </div>

      {/* Removable Active Filter Chips */}
      {mode !== 'wishlist' && hasActiveFilters && (
        <div className="mb-4 flex flex-wrap items-center gap-2">
          {activeQuery.trim() && (
            <button
              type="button"
              onClick={() => {
                setLocalQuery('');
                setPage(1);
                if (mode === 'search') navigate(buildSearchUrl(''), { replace: true });
              }}
              className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-full bg-[#EFF6FF] border border-[#BFDBFE] text-xs font-semibold text-[#1D4ED8] hover:bg-[#DBEAFE] cursor-pointer"
            >
              <span>“{activeQuery.trim()}”</span>
              <X className="w-3 h-3" />
            </button>
          )}
          {effectiveCatSlug && mode === 'search' && (
            <button
              type="button"
              onClick={() => {
                setPage(1);
                navigate(buildSearchUrl(activeQuery, { category: '' }));
              }}
              className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-full bg-white border border-[#CBD5E1] text-xs font-semibold text-[#334155] hover:border-[#0F172A] cursor-pointer"
            >
              <span>{activeCategory ? getCategoryTitle(activeCategory, lang) : effectiveCatSlug}</span>
              <X className="w-3 h-3" />
            </button>
          )}
          {initialTag && (
            <button
              type="button"
              onClick={() => {
                setPage(1);
                navigate(buildSearchUrl(activeQuery, { tag: '' }));
              }}
              className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-full bg-[#FFF7ED] border border-[#FDBA74] text-xs font-semibold text-[#9A3412] hover:bg-[#FFEDD5] cursor-pointer"
            >
              <span>{initialTag}</span>
              <X className="w-3 h-3" />
            </button>
          )}
          {minPrice && (
            <button
              type="button"
              onClick={() => {
                setMinPrice('');
                setPage(1);
              }}
              className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-full bg-white border border-[#CBD5E1] text-xs font-semibold text-[#334155] cursor-pointer"
            >
              <span>≥ {formatBDT(Number(minPrice))}</span>
              <X className="w-3 h-3" />
            </button>
          )}
          {maxPrice && (
            <button
              type="button"
              onClick={() => {
                setMaxPrice('');
                setPage(1);
              }}
              className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-full bg-white border border-[#CBD5E1] text-xs font-semibold text-[#334155] cursor-pointer"
            >
              <span>≤ {formatBDT(Number(maxPrice))}</span>
              <X className="w-3 h-3" />
            </button>
          )}
          {inStockOnly && (
            <button
              type="button"
              onClick={() => {
                setInStockOnly(false);
                setPage(1);
              }}
              className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-full bg-[#F0FDF4] border border-[#86EFAC] text-xs font-semibold text-[#166534] cursor-pointer"
            >
              <span>{t.catalog.inStockOnly}</span>
              <X className="w-3 h-3" />
            </button>
          )}
          <button
            type="button"
            onClick={clearFilters}
            className="text-xs font-bold text-[#007185] hover:underline px-1 cursor-pointer"
          >
            {t.catalog.clearFilters}
          </button>
        </div>
      )}

      {/* Quick Browse Filter Chips */}
      {mode !== 'wishlist' && (
        <div className="mb-5 flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
          {[
            { label: lang === 'bn' ? 'সব পণ্য' : 'All', to: '/search', active: !effectiveCatSlug && !initialTag },
            { label: lang === 'bn' ? 'আজকের অফার' : 'Deals', to: '/search?tag=deal', active: initialTag === 'deal' },
            { label: lang === 'bn' ? 'সেরা বিক্রিত' : 'Best Sellers', to: '/search?tag=bestseller', active: initialTag === 'bestseller' },
            { label: lang === 'bn' ? 'নতুন পণ্য' : 'New Arrivals', to: '/search?tag=new', active: initialTag === 'new' },
            ...categories.slice(0, 6).map((cat) => ({
              label: getCategoryTitle(cat, lang),
              to: `/category/${cat.slug}`,
              active: effectiveCatSlug === cat.slug,
            })),
          ].map((chip) => (
            <button
              key={chip.to}
              type="button"
              onClick={() => {
                setPage(1);
                navigate(chip.to);
              }}
              className={`h-8 px-3.5 rounded-full text-xs font-bold whitespace-nowrap shrink-0 border transition-all btn-press cursor-pointer ${
                chip.active
                  ? 'bg-[#131921] border-[#131921] text-white shadow-sm'
                  : 'bg-white border-[#D5D9D9] text-[#374151] hover:border-[#FA8900] hover:text-[#B45309]'
              }`}
            >
              {chip.label}
            </button>
          ))}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 items-start">
        {/* Sidebar Filters */}
        <aside
          className={`${
            filtersOpen ? 'block' : 'hidden'
          } lg:block bg-white rounded-xl border border-[#E2E8F0] p-5 space-y-6`}
        >
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#0F172A] flex items-center gap-2">
              <Filter className="w-4 h-4 text-[#1D4ED8]" />
              <span>{lang === 'bn' ? 'ফিল্টার' : 'Filters'}</span>
            </h2>
            <button
              type="button"
              onClick={clearFilters}
              className="text-xs font-medium text-[#1D4ED8] hover:underline"
            >
              {t.catalog.clearFilters}
            </button>
          </div>

          <div className="border-t border-[#F1F5F9] pt-4">
            <h3 className="text-xs font-semibold text-[#334155] mb-3">{t.catalog.allCategories}</h3>
            <div className="space-y-1.5 max-h-60 overflow-y-auto pr-1">
              <button
                type="button"
                onClick={() => {
                  setPage(1);
                  navigate('/search');
                }}
                className={`block w-full text-left text-sm py-1 ${
                  !effectiveCatSlug ? 'font-semibold text-[#1D4ED8]' : 'text-[#475569] hover:text-[#1D4ED8]'
                }`}
              >
                {t.catalog.allProducts}
              </button>
              {categories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => {
                    setPage(1);
                    navigate(`/category/${cat.slug}`);
                  }}
                  className={`block w-full text-left text-sm py-1 ${
                    effectiveCatSlug === cat.slug
                      ? 'font-semibold text-[#1D4ED8]'
                      : 'text-[#475569] hover:text-[#1D4ED8]'
                  }`}
                >
                  {getCategoryTitle(cat, lang)}
                </button>
              ))}
            </div>
          </div>

          <div className="border-t border-[#F1F5F9] pt-4">
            <h3 className="text-xs font-semibold text-[#334155] mb-3">{t.catalog.priceRange}</h3>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label htmlFor="min-price" className="text-[11px] text-[#64748B] block mb-1">
                  {lang === 'bn' ? 'সর্বনিম্ন (৳)' : 'Min (৳)'}
                </label>
                <input
                  id="min-price"
                  type="number"
                  min={0}
                  value={minPrice}
                  onChange={(e) => {
                    setMinPrice(e.target.value);
                    setPage(1);
                  }}
                  placeholder="0"
                  className="w-full h-9 px-2.5 rounded-lg border border-[#CBD5E1] text-sm tabular-nums"
                />
              </div>
              <div>
                <label htmlFor="max-price" className="text-[11px] text-[#64748B] block mb-1">
                  {lang === 'bn' ? 'সর্বোচ্চ (৳)' : 'Max (৳)'}
                </label>
                <input
                  id="max-price"
                  type="number"
                  min={0}
                  value={maxPrice}
                  onChange={(e) => {
                    setMaxPrice(e.target.value);
                    setPage(1);
                  }}
                  placeholder={lang === 'bn' ? 'যেকোনো' : 'Any'}
                  className="w-full h-9 px-2.5 rounded-lg border border-[#CBD5E1] text-sm tabular-nums"
                />
              </div>
            </div>
          </div>

          <div className="border-t border-[#F1F5F9] pt-4">
            <label className="flex items-center gap-2.5 text-sm text-[#334155] cursor-pointer">
              <input
                type="checkbox"
                checked={inStockOnly}
                onChange={(e) => {
                  setInStockOnly(e.target.checked);
                  setPage(1);
                }}
                className="w-4 h-4 rounded accent-[#1D4ED8]"
              />
              <span>{t.catalog.inStockOnly}</span>
            </label>
          </div>
        </aside>

        {/* Product Grid */}
        <section ref={gridTopRef} className="lg:col-span-3 scroll-mt-24">
          {catalogLoading ? (
            <div className="grid grid-cols-2 xl:grid-cols-3 gap-3 sm:gap-5" aria-busy="true" aria-label="Loading catalog">
              {Array.from({ length: 6 }).map((_, idx) => (
                <div key={idx} className="bg-white rounded-xl border border-[#D5D9D9] overflow-hidden">
                  <div className="aspect-[4/3] skeleton-shimmer" />
                  <div className="p-3 sm:p-4 space-y-2.5">
                    <div className="h-3 w-1/2 rounded skeleton-shimmer" />
                    <div className="h-4 w-5/6 rounded skeleton-shimmer" />
                    <div className="h-5 w-1/3 rounded skeleton-shimmer" />
                    <div className="h-8 sm:h-9 w-full rounded-lg skeleton-shimmer" />
                  </div>
                </div>
              ))}
            </div>
          ) : visibleProducts.length === 0 ? (
            <div className="space-y-8">
              <div className="bg-white rounded-2xl border border-[#E2E8F0] p-10 text-center space-y-3">
                <h2 className="font-display text-xl font-bold text-[#0F172A]">
                  {mode === 'wishlist'
                    ? lang === 'bn'
                      ? 'আপনার উইশলিস্ট খালি'
                      : 'Your wishlist is empty'
                    : t.catalog.noProductsTitle}
                </h2>
                <p className="text-sm text-[#64748B] max-w-md mx-auto">
                  {mode === 'wishlist'
                    ? lang === 'bn'
                      ? 'পছন্দের পণ্য পরে তুলনা ও কেনার জন্য সেভ করে রাখুন।'
                      : 'Save items while browsing to compare and purchase them later.'
                    : t.catalog.noProductsDesc}
                </p>
                {mode !== 'wishlist' && smartMeta.didYouMean && (
                  <button
                    type="button"
                    onClick={() => {
                      const nextQ = smartMeta.didYouMean!;
                      setLocalQuery(nextQ);
                      setPage(1);
                      recordSearch(nextQ);
                      if (mode === 'search') {
                        navigate(buildSearchUrl(nextQ));
                      }
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#FFFBEB] border border-[#FCD34D] text-sm font-bold text-[#92400E] hover:bg-[#FEF3C7] transition-colors cursor-pointer"
                  >
                    <Sparkles className="w-4 h-4 shrink-0" />
                    <span>{lang === 'bn' ? 'আপনি কি খুঁজছেন:' : 'Did you mean:'}</span>
                    <span className="underline">{smartMeta.didYouMean}</span>
                  </button>
                )}
                {mode !== 'wishlist' && crossCategoryHits > 0 && (
                  <div>
                    <button
                      type="button"
                      onClick={() => {
                        setPage(1);
                        navigate(buildSearchUrl(activeQuery, { category: '' }));
                      }}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#EFF6FF] border border-[#BFDBFE] text-sm font-bold text-[#1D4ED8] hover:bg-[#DBEAFE] transition-colors cursor-pointer"
                    >
                      {lang === 'bn'
                        ? `সব ক্যাটাগরিতে “${activeQuery.trim()}” দেখুন (${crossCategoryHits}টি)`
                        : `Search all categories for “${activeQuery.trim()}” (${crossCategoryHits} found)`}
                    </button>
                  </div>
                )}
                <div>
                  <button
                    type="button"
                    onClick={mode === 'wishlist' ? () => navigate('/search') : clearFilters}
                    className="mt-2 h-10 px-5 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-sm font-semibold transition-colors cursor-pointer"
                  >
                    {mode === 'wishlist' ? t.catalog.viewCatalog : t.catalog.clearFilters}
                  </button>
                </div>
              </div>

              {mode !== 'wishlist' && smartMeta.relatedProducts.length > 0 && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-display text-lg font-extrabold text-[#0F1111]">
                      {lang === 'bn' ? 'জনপ্রিয় ও পছন্দের পণ্য' : 'Popular products you might like'}
                    </h3>
                    <button
                      type="button"
                      onClick={() => navigate('/search?tag=bestseller')}
                      className="text-xs font-bold text-[#007185] hover:underline cursor-pointer"
                    >
                      {t.home.viewAll}
                    </button>
                  </div>
                  <div className="grid grid-cols-2 xl:grid-cols-3 gap-3 sm:gap-5">
                    {smartMeta.relatedProducts.slice(0, 3).map((product) => (
                      <ProductCard key={product.id} product={product} />
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <>
              {activeQuery.trim() &&
                (smartMeta.didYouMean || smartMeta.usedFuzzyFallback || intentChips.length > 0) && (
                  <div className="mb-4 rounded-xl bg-[#EFF6FF] border border-[#BFDBFE] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm text-[#0B1F3A]">
                    <p className="flex items-center gap-1.5 flex-wrap">
                      <Sparkles className="w-4 h-4 text-[#1D4ED8] shrink-0" />
                      {smartMeta.didYouMean ? (
                        <>
                          {lang === 'bn' ? 'আপনি কি খুঁজছেন ' : 'Did you mean '}
                          <button
                            type="button"
                            onClick={() => {
                              const nextQ = smartMeta.didYouMean!;
                              setLocalQuery(nextQ);
                              setPage(1);
                              recordSearch(nextQ);
                              if (mode === 'search') {
                                navigate(buildSearchUrl(nextQ));
                              }
                            }}
                            className="font-bold text-[#1D4ED8] hover:underline cursor-pointer"
                          >
                            “{smartMeta.didYouMean}”
                          </button>
                          {lang === 'bn'
                            ? '? কাছাকাছি মিলের ফলাফল দেখানো হচ্ছে।'
                            : '? Showing closest matching products.'}
                        </>
                      ) : smartMeta.usedFuzzyFallback ? (
                        <span>
                          {lang === 'bn'
                            ? `“${activeQuery.trim()}” এর কাছাকাছি ও সমার্থক ফলাফল দেখানো হচ্ছে।`
                            : `Showing smart & related matches for “${activeQuery.trim()}”.`}
                        </span>
                      ) : (
                        <span>
                          {lang === 'bn'
                            ? `“${activeQuery.trim()}” এর স্মার্ট ফিল্টার প্রয়োগ করা হয়েছে।`
                            : `Smart search filter applied for “${activeQuery.trim()}”.`}
                        </span>
                      )}
                    </p>
                    {intentChips.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        {intentChips.map((chip) => (
                          <span
                            key={chip}
                            className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white border border-[#93C5FD] text-[11px] font-bold text-[#1D4ED8]"
                          >
                            <Tag className="w-3 h-3 shrink-0" />
                            <span>{chip}</span>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                )}

              <div className="grid grid-cols-2 xl:grid-cols-3 gap-3 sm:gap-5">
                {visibleProducts.map((product) => (
                  <ProductCard key={product.id} product={product} />
                ))}
              </div>

              <PaginationBar
                currentPage={safePage}
                totalItems={filteredProducts.length}
                pageSize={pageSize}
                loadedCount={isShowAll ? filteredProducts.length : Math.min(filteredProducts.length, safeEndPage * pageSize)}
                onPageChange={handleGoToPage}
                onPageSizeChange={handlePageSizeChange}
                onLoadMore={handleLoadMore}
                pageSizeOptions={[12, 24, 48]}
                lang={lang}
              />
            </>
          )}
        </section>
      </div>

      {/* Discovery Section: More from Matched Category + Amazon-style Other Categories Grid */}
      {(mode === 'search' || mode === 'category') &&
        (moreFromCategoryProducts.length > 0 || exploreCategoriesGrid.length > 0) && (
          <div className="mt-12 pt-8 border-t border-[#E2E8F0] space-y-10">
            {moreFromCategoryProducts.length > 0 && matchedCategory && (
              <section className="space-y-4">
                <div className="flex flex-wrap items-end justify-between gap-2">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-[#0B5FD7]">
                      {lang === 'bn' ? 'একই ক্যাটাগরির আরও পণ্য' : 'Matched Category Picks'}
                    </p>
                    <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[#0B192C]">
                      {lang === 'bn'
                        ? `${getCategoryTitle(matchedCategory, lang)} থেকে আরও দেখুন`
                        : `More from ${getCategoryTitle(matchedCategory, lang)}`}
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate(`/category/${matchedCategory.slug}`)}
                    className="inline-flex items-center gap-1 text-xs sm:text-sm font-bold text-[#0B5FD7] hover:underline cursor-pointer"
                  >
                    <span>{lang === 'bn' ? 'সব পণ্য দেখুন' : 'View all in category'}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-5">
                  {moreFromCategoryProducts.map((product) => (
                    <ProductCard key={product.id} product={product} />
                  ))}
                </div>
              </section>
            )}

            {exploreCategoriesGrid.length > 0 && (
              <section className="space-y-4">
                <div className="flex flex-wrap items-end justify-between gap-2">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-[#B45309]">
                      {lang === 'bn' ? 'আরও খুঁজুন' : 'Keep Exploring'}
                    </p>
                    <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[#0B192C]">
                      {lang === 'bn' ? 'অন্যান্য ক্যাটাগরি দেখুন' : 'Explore Other Categories'}
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate('/categories')}
                    className="inline-flex items-center gap-1 text-xs sm:text-sm font-bold text-[#0B5FD7] hover:underline cursor-pointer"
                  >
                    <span>{lang === 'bn' ? 'সব ক্যাটাগরি' : 'All Categories'}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
                  {exploreCategoriesGrid.map(({ cat, count }) => {
                    const catTitle = getCategoryTitle(cat, lang);
                    const catSubtitle = getCategoryBannerSubtitle(cat, lang) || getCategoryGroup(cat, lang);
                    return (
                      <button
                        key={cat.slug}
                        type="button"
                        onClick={() => navigate(`/category/${cat.slug}`)}
                        className="group text-left bg-white rounded-2xl border border-[#E2E8F0] hover:border-[#60A5FA] shadow-[0_2px_10px_rgba(7,22,46,0.04)] hover:shadow-[0_12px_28px_rgba(11,45,92,0.1)] transition-all duration-200 overflow-hidden flex flex-col hover:-translate-y-0.5 cursor-pointer"
                      >
                        <div className="relative aspect-[16/10] w-full overflow-hidden">
                          <CategoryVisual
                            slug={cat.slug}
                            title={catTitle}
                            imageUrl={cat.imageUrl}
                            parentGroup={getCategoryGroup(cat, lang)}
                            className="w-full h-full"
                          />
                          {count > 0 && (
                            <span className="absolute top-2 right-2 px-2 py-0.5 rounded-md bg-white/95 text-[#0B192C] text-[10px] font-extrabold shadow-sm tabular-nums">
                              {lang === 'bn' ? `${count}টি পণ্য` : `${count} items`}
                            </span>
                          )}
                        </div>
                        <div className="p-3 sm:p-3.5 flex flex-col flex-1 gap-1">
                          <h3 className="font-display text-sm font-bold text-[#0B192C] group-hover:text-[#0B5FD7] transition-colors line-clamp-1">
                            {catTitle}
                          </h3>
                          {catSubtitle && (
                            <p className="text-[11px] text-[#64748B] line-clamp-1">
                              {catSubtitle}
                            </p>
                          )}
                          <span className="mt-auto pt-1.5 inline-flex items-center gap-1 text-[11px] font-bold text-[#0B5FD7]">
                            <span>{lang === 'bn' ? 'এখনই দেখুন' : 'Shop now'}</span>
                            <ArrowRight className="w-3 h-3 transition-transform group-hover:translate-x-0.5" />
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>
            )}
          </div>
        )}
    </main>
  );
};
