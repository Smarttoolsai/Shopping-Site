import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, ArrowUp, Layers, Search, SlidersHorizontal, Sparkles, X } from 'lucide-react';
import { useSeoMetadata, useStore } from '../context/StoreContext';
import { useLanguage } from '../context/LanguageContext';
import { ProductCard } from '../components/ProductCard';
import { useMerchandisingState } from '../utils/merchandisingStore';
import {
  isCollectionPubliclyVisible,
  resolveCollectionProducts,
  sanitizePublicCollection,
} from '../utils/merchandising';
import { buildCollectionSeo, buildCollectionsIndexSeo } from '../utils/seo';
import { calculateDiscountPercent } from '../utils/commerce';

interface CollectionsPageProps {
  mode: 'index' | 'detail';
  slug?: string;
}

type CollectionFilterGroup = 'all' | 'seasonal' | 'evergreen' | 'budget';
type SortKey = 'manual' | 'price-asc' | 'price-desc' | 'discount' | 'newest';

export const CollectionsPage: React.FC<CollectionsPageProps> = ({ mode, slug }) => {
  const { products, navigate } = useStore();
  const { lang } = useLanguage();
  const merchandising = useMerchandisingState();
  const [filterGroup, setFilterGroup] = useState<CollectionFilterGroup>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [inStockOnly, setInStockOnly] = useState(false);
  const [sortBy, setSortBy] = useState<SortKey>('manual');
  const [showBackToTop, setShowBackToTop] = useState(false);

  const now = Date.now();

  useEffect(() => {
    setSearchQuery('');
    setInStockOnly(false);
    setSortBy('manual');
  }, [mode, slug]);

  useEffect(() => {
    const onScroll = () => setShowBackToTop(window.scrollY > 520);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const publicCollections = useMemo(() => {
    return merchandising.collections
      .filter((col) => isCollectionPubliclyVisible(col, now))
      .map((col) => {
        const safe = sanitizePublicCollection(col, now);
        if (!safe) return null;
        const items = resolveCollectionProducts(col, products, { now });
        return { raw: col, collection: safe, products: items };
      })
      .filter((entry): entry is NonNullable<typeof entry> => Boolean(entry && entry.products.length > 0))
      .sort((a, b) => a.collection.displayOrder - b.collection.displayOrder);
  }, [merchandising.collections, products, now]);

  const filteredDirectory = useMemo(() => {
    return publicCollections.filter(({ collection }) => {
      if (filterGroup === 'all') return true;
      if (filterGroup === 'seasonal') {
        return collection.type === 'seasonal' || collection.type === 'festival';
      }
      if (filterGroup === 'budget') return collection.type === 'budget';
      return (
        collection.type === 'evergreen' ||
        collection.type === 'curated' ||
        collection.type === 'editorial'
      );
    });
  }, [publicCollections, filterGroup]);

  const activeEntry = useMemo(() => {
    if (mode !== 'detail' || !slug) return null;
    const raw = merchandising.collections.find(
      (c) => c.slug === slug && isCollectionPubliclyVisible(c, now)
    );
    if (!raw) return null;
    const safe = sanitizePublicCollection(raw, now);
    if (!safe) return null;
    const items = resolveCollectionProducts(raw, products, { now });
    return { raw, collection: safe, products: items };
  }, [mode, slug, merchandising.collections, products, now]);

  const hasActiveFilters = Boolean(searchQuery.trim() || inStockOnly || sortBy !== 'manual');

  const seoMeta = useMemo(() => {
    if (mode === 'detail') {
      return buildCollectionSeo(
        activeEntry?.collection || null,
        slug || '',
        activeEntry?.products || [],
        { hasActiveFilters, now }
      );
    }
    return buildCollectionsIndexSeo(publicCollections.map((e) => e.collection));
  }, [mode, activeEntry, slug, hasActiveFilters, publicCollections, now]);

  useSeoMetadata(seoMeta);

  const displayProducts = useMemo(() => {
    if (!activeEntry) return [];
    const q = searchQuery.trim().toLowerCase();
    let list = activeEntry.products.filter((p) => {
      if (inStockOnly && p.stock <= 0) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.categoryName.toLowerCase().includes(q) ||
        (p.brand && p.brand.toLowerCase().includes(q))
      );
    });
    if (sortBy === 'price-asc') {
      list = [...list].sort((a, b) => a.sellingPrice - b.sellingPrice);
    } else if (sortBy === 'price-desc') {
      list = [...list].sort((a, b) => b.sellingPrice - a.sellingPrice);
    } else if (sortBy === 'discount') {
      list = [...list].sort(
        (a, b) =>
          calculateDiscountPercent(b.sellingPrice, b.originalPrice) -
          calculateDiscountPercent(a.sellingPrice, a.originalPrice)
      );
    } else if (sortBy === 'newest') {
      list = [...list].sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
    }
    return list;
  }, [activeEntry, searchQuery, inStockOnly, sortBy]);

  if (mode === 'index') {
    const tabs: Array<{ key: CollectionFilterGroup; label: string }> = [
      { key: 'all', label: lang === 'bn' ? 'সব কালেকশন' : 'All Collections' },
      { key: 'seasonal', label: lang === 'bn' ? 'মৌসুমী ও উৎসব' : 'Seasonal & Festival' },
      { key: 'evergreen', label: lang === 'bn' ? 'দৈনন্দিন ও বাছাইকৃত' : 'Evergreen & Curated' },
      { key: 'budget', label: lang === 'bn' ? 'বাজেট পিকস' : 'Budget Picks' },
    ];

    return (
      <main className="max-w-[1440px] mx-auto px-3 sm:px-4 lg:px-6 py-8">
        <nav aria-label="Breadcrumb" className="text-xs text-[#565959] mb-3 flex items-center gap-1.5">
          <button type="button" onClick={() => navigate('/')} className="hover:text-[#007185] hover:underline cursor-pointer">
            {lang === 'bn' ? 'হোম' : 'Home'}
          </button>
          <span aria-hidden="true">/</span>
          <span className="text-[#0F1111] font-semibold">
            {lang === 'bn' ? 'কালেকশনসমূহ' : 'Collections'}
          </span>
        </nav>

        <header className="bg-white rounded-2xl border border-[#D5D9D9] p-6 sm:p-8 mb-6 flex flex-col md:flex-row md:items-end justify-between gap-4 shadow-sm">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#007185] uppercase tracking-wide mb-1.5">
              <Layers className="w-3.5 h-3.5" />
              <span>{lang === 'bn' ? 'কিউরেটেড কালেকশন' : 'Curated Storefront'}</span>
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[#0F1111] tracking-tight">
              {lang === 'bn' ? 'সব কালেকশন ব্রাউজ করুন' : 'Browse All Collections'}
            </h1>
            <p className="text-sm text-[#565959] mt-1.5 max-w-2xl">
              {lang === 'bn'
                ? 'মৌসুমী, বাজেট এবং দৈনন্দিন প্রয়োজনীয় পণ্যের বাছাইকৃত কালেকশন — সারা বাংলাদেশে ক্যাশ অন ডেলিভারি।'
                : 'Explore curated seasonal, budget, and everyday product collections with transparent pricing and Cash on Delivery across Bangladesh.'}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => navigate('/deals')}
              className="h-9 px-4 rounded-lg bg-[#FFD814] hover:bg-[#F7CA00] text-[#0F1111] text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <span>{lang === 'bn' ? 'সক্রিয় অফার দেখুন' : 'View Active Deals'}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => navigate('/categories')}
              className="h-9 px-4 rounded-lg border border-[#D5D9D9] hover:border-[#131921] text-[#0F1111] text-xs font-semibold transition-colors cursor-pointer"
            >
              {lang === 'bn' ? 'সব ক্যাটাগরি' : 'All Categories'}
            </button>
          </div>
        </header>

        {publicCollections.length > 0 && (
          <div className="flex flex-wrap gap-2 mb-6" role="tablist" aria-label="Filter collections">
            {tabs.map((tab) => (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={filterGroup === tab.key}
                onClick={() => setFilterGroup(tab.key)}
                className={`h-9 px-4 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                  filterGroup === tab.key
                    ? 'bg-[#131921] border-[#131921] text-[#FFD814]'
                    : 'bg-white border-[#D5D9D9] text-[#0F1111] hover:border-[#F3A847]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        )}

        {filteredDirectory.length === 0 ? (
          <section className="bg-white rounded-2xl border border-[#D5D9D9] p-8 sm:p-12 text-center shadow-sm">
            <Sparkles className="w-8 h-8 text-[#FA8900] mx-auto mb-3" />
            <h2 className="font-display text-xl font-extrabold text-[#0F1111]">
              {lang === 'bn'
                ? 'এই মুহূর্তে কোনো প্রকাশিত কালেকশন নেই'
                : 'No collections published in this view yet'}
            </h2>
            <p className="text-sm text-[#565959] mt-2 max-w-lg mx-auto">
              {lang === 'bn'
                ? 'খালি বা ড্রাফট কালেকশন ক্রেতাদের কাছে দেখানো হয় না। অনুগ্রহ করে আমাদের সব ক্যাটাগরি বা পণ্য ব্রাউজ করুন।'
                : 'Empty or draft collections stay hidden until populated with active products. Browse our live categories or search the full catalog.'}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2.5 mt-5">
              <button
                type="button"
                onClick={() => navigate('/categories')}
                className="h-10 px-5 rounded-lg bg-[#FFD814] hover:bg-[#F7CA00] text-[#0F1111] text-xs font-extrabold cursor-pointer"
              >
                {lang === 'bn' ? 'ক্যাটাগরি দেখুন' : 'Browse Categories'}
              </button>
              <button
                type="button"
                onClick={() => navigate('/search')}
                className="h-10 px-5 rounded-lg border border-[#D5D9D9] hover:border-[#131921] text-[#0F1111] text-xs font-bold cursor-pointer"
              >
                {lang === 'bn' ? 'সব পণ্য দেখুন' : 'Explore All Products'}
              </button>
            </div>
          </section>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
            {filteredDirectory.map(({ collection, products: items }) => {
              const title = lang === 'bn' && collection.nameBn ? collection.nameBn : collection.name;
              const desc =
                lang === 'bn' && collection.shortDescriptionBn
                  ? collection.shortDescriptionBn
                  : collection.shortDescription;
              return (
                <a
                  key={collection.id}
                  href={`/collections/${collection.slug}`}
                  onClick={(e) => {
                    e.preventDefault();
                    navigate(`/collections/${collection.slug}`);
                  }}
                  className="group bg-white rounded-2xl border border-[#D5D9D9] hover:border-[#F3A847] overflow-hidden shadow-sm hover:shadow-md transition-all flex flex-col"
                >
                  <div className="aspect-[16/9] bg-[#EEF2F6] overflow-hidden relative">
                    <img
                      src={collection.coverImageUrl || '/src/assets/images/hero_marketplace_banner_1797880336526.jpg'}
                      alt={collection.bannerAlt || title}
                      width={640}
                      height={360}
                      loading="lazy"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                    <span className="absolute bottom-2.5 right-2.5 bg-[#131921]/85 text-white text-[11px] font-bold px-2.5 py-1 rounded-md tabular-nums">
                      {lang === 'bn' ? `${items.length}টি পণ্য` : `${items.length} ${items.length === 1 ? 'item' : 'items'}`}
                    </span>
                  </div>
                  <div className="p-4 sm:p-5 flex-1 flex flex-col gap-1.5">
                    <h2 className="font-display text-lg font-extrabold text-[#0F1111] group-hover:text-[#007185] transition-colors">
                      {title}
                    </h2>
                    <p className="text-xs sm:text-sm text-[#565959] line-clamp-2 flex-1">{desc}</p>
                    <span className="inline-flex items-center gap-1 text-xs font-bold text-[#007185] pt-2">
                      <span>{lang === 'bn' ? 'কালেকশন দেখুন' : 'Explore collection'}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </span>
                  </div>
                </a>
              );
            })}
          </div>
        )}
      </main>
    );
  }

  // Detail View
  if (!activeEntry) {
    return (
      <main className="max-w-3xl mx-auto px-4 py-14 text-center">
        <div className="bg-white rounded-2xl border border-[#D5D9D9] p-8 sm:p-10 shadow-sm space-y-3">
          <h1 className="font-display text-2xl font-extrabold text-[#0F1111]">
            {lang === 'bn' ? 'কালেকশনটি পাওয়া যায়নি' : 'Collection Not Found'}
          </h1>
          <p className="text-sm text-[#565959]">
            {lang === 'bn'
              ? 'এই কালেকশনটি ড্রাফট, আর্কাইভ বা বর্তমানে অনুপলব্ধ।'
              : 'This collection may be draft, archived, scheduled for another window, or unavailable.'}
          </p>
          <div className="flex flex-wrap justify-center gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => navigate('/collections')}
              className="h-10 px-5 rounded-lg bg-[#FFD814] hover:bg-[#F7CA00] text-[#0F1111] text-xs font-extrabold cursor-pointer"
            >
              {lang === 'bn' ? 'সব কালেকশন দেখুন' : 'Browse All Collections'}
            </button>
            <button
              type="button"
              onClick={() => navigate('/')}
              className="h-10 px-5 rounded-lg border border-[#D5D9D9] hover:border-[#131921] text-[#0F1111] text-xs font-bold cursor-pointer"
            >
              {lang === 'bn' ? 'হোমপেজে ফিরুন' : 'Return Home'}
            </button>
          </div>
        </div>
      </main>
    );
  }

  const { collection } = activeEntry;
  const title = lang === 'bn' && collection.nameBn ? collection.nameBn : collection.name;
  const shortDesc =
    lang === 'bn' && collection.shortDescriptionBn
      ? collection.shortDescriptionBn
      : collection.shortDescription;
  const longDesc =
    lang === 'bn' && collection.longDescriptionBn
      ? collection.longDescriptionBn
      : collection.longDescription;
  const desktopBanner = collection.desktopBannerUrl || collection.coverImageUrl;
  const mobileBanner = collection.mobileBannerUrl || desktopBanner;
  const relatedCollections = publicCollections
    .filter((entry) => entry.collection.slug !== collection.slug)
    .slice(0, 3);

  return (
    <main className="max-w-[1440px] mx-auto px-3 sm:px-4 lg:px-6 py-6 sm:py-8">
      <nav aria-label="Breadcrumb" className="text-xs text-[#565959] mb-3 flex flex-wrap items-center gap-1.5">
        <button type="button" onClick={() => navigate('/')} className="hover:text-[#007185] hover:underline cursor-pointer">
          {lang === 'bn' ? 'হোম' : 'Home'}
        </button>
        <span aria-hidden="true">/</span>
        <button type="button" onClick={() => navigate('/collections')} className="hover:text-[#007185] hover:underline cursor-pointer">
          {lang === 'bn' ? 'কালেকশন' : 'Collections'}
        </button>
        <span aria-hidden="true">/</span>
        <span className="text-[#0F1111] font-semibold">{title}</span>
      </nav>

      {/* Collection Hero Banner */}
      <section className="relative rounded-2xl overflow-hidden bg-[#131921] text-white shadow-md mb-6">
        {desktopBanner && (
          <picture>
            {mobileBanner && <source media="(max-width: 640px)" srcSet={mobileBanner} />}
            <img
              src={desktopBanner}
              alt={collection.bannerAlt || title}
              width={1440}
              height={360}
              loading="eager"
              decoding="async"
              className="absolute inset-0 w-full h-full object-cover opacity-35"
            />
          </picture>
        )}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-[#131921]/95 via-[#131921]/80 to-[#131921]/45"
        />
        <div className="relative z-10 p-6 sm:p-10 max-w-2xl space-y-2.5">
          <h1 className="font-display text-2xl sm:text-4xl font-extrabold tracking-tight">
            {title}
          </h1>
          <p className="text-sm sm:text-base text-[#E2E8F0] leading-relaxed">
            {longDesc || shortDesc}
          </p>
          <p className="text-xs text-[#FDE68A] font-semibold pt-1 tabular-nums">
            {lang === 'bn'
              ? `${activeEntry.products.length}টি পণ্য · ক্যাশ অন ডেলিভারি (ডেলিভারি চার্জ চেকআউটে যুক্ত হবে)`
              : `${activeEntry.products.length} ${activeEntry.products.length === 1 ? 'product' : 'products'} · Cash on Delivery (delivery charge shown separately at checkout)`}
          </p>
        </div>
      </section>

      {/* Filter & Sort Controls */}
      <div className="bg-white rounded-xl border border-[#D5D9D9] p-3.5 sm:p-4 mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[200px]">
          <div className="flex items-center h-9 bg-[#F3F4F6] border border-[#D5D9D9] rounded-lg px-3 gap-2 flex-1 max-w-xs focus-within:border-[#007185] focus-within:bg-white">
            <Search className="w-3.5 h-3.5 text-[#565959] shrink-0" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={lang === 'bn' ? 'কালেকশনে খুঁজুন...' : 'Filter in collection...'}
              aria-label="Filter products in collection"
              className="bg-transparent text-xs sm:text-sm text-[#0F1111] focus:outline-none w-full"
            />
            {searchQuery && (
              <button
                type="button"
                aria-label="Clear search filter"
                onClick={() => setSearchQuery('')}
                className="text-[#565959] hover:text-[#0F1111] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F1111] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={inStockOnly}
              onChange={(e) => setInStockOnly(e.target.checked)}
              className="accent-[#007185]"
            />
            <span>{lang === 'bn' ? 'শুধু স্টকে থাকা পণ্য' : 'In stock only'}</span>
          </label>
        </div>

        <div className="flex items-center gap-2">
          <SlidersHorizontal className="w-3.5 h-3.5 text-[#565959]" />
          <label htmlFor="collection-sort" className="sr-only">
            Sort collection products
          </label>
          <select
            id="collection-sort"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortKey)}
            className="h-9 px-3 rounded-lg border border-[#D5D9D9] bg-white text-xs sm:text-sm text-[#0F1111] cursor-pointer"
          >
            <option value="manual">{lang === 'bn' ? 'সাজানো ক্রম' : 'Curated order'}</option>
            <option value="newest">{lang === 'bn' ? 'নতুন আগে' : 'Newest first'}</option>
            <option value="price-asc">{lang === 'bn' ? 'কম দাম থেকে বেশি' : 'Price: Low to High'}</option>
            <option value="price-desc">{lang === 'bn' ? 'বেশি দাম থেকে কম' : 'Price: High to Low'}</option>
            <option value="discount">{lang === 'bn' ? 'সর্বোচ্চ ছাড়' : 'Highest discount'}</option>
          </select>
        </div>
      </div>

      {/* Product Grid */}
      {displayProducts.length === 0 ? (
        <section className="bg-white rounded-2xl border border-[#D5D9D9] p-8 text-center shadow-sm">
          <p className="text-sm font-semibold text-[#0F1111]">
            {lang === 'bn'
              ? 'এই ফিল্টারে কোনো পণ্য পাওয়া যায়নি।'
              : 'No products match your current filter inside this collection.'}
          </p>
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setInStockOnly(false);
              setSortBy('manual');
            }}
            className="mt-3 h-9 px-4 rounded-lg bg-[#FFD814] hover:bg-[#F7CA00] text-[#0F1111] text-xs font-bold cursor-pointer"
          >
            {lang === 'bn' ? 'ফিল্টার মুছুন' : 'Reset Filters'}
          </button>
        </section>
      ) : (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          {displayProducts.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      )}

      {/* Related Collections */}
      {relatedCollections.length > 0 && (
        <section className="mt-10">
          <div className="flex items-end justify-between mb-4">
            <h2 className="font-display text-xl font-extrabold text-[#0F1111]">
              {lang === 'bn' ? 'আরও কালেকশন দেখুন' : 'More Collections to Explore'}
            </h2>
            <button
              type="button"
              onClick={() => navigate('/collections')}
              className="text-xs font-bold text-[#007185] hover:underline cursor-pointer"
            >
              {lang === 'bn' ? 'সব দেখুন →' : 'See all →'}
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {relatedCollections.map(({ collection: rel, products: relItems }) => (
              <button
                key={rel.id}
                type="button"
                onClick={() => navigate(`/collections/${rel.slug}`)}
                className="bg-white rounded-xl border border-[#D5D9D9] hover:border-[#F3A847] p-4 text-left transition-colors cursor-pointer"
              >
                <p className="font-display text-base font-bold text-[#0F1111]">
                  {lang === 'bn' && rel.nameBn ? rel.nameBn : rel.name}
                </p>
                <p className="text-xs text-[#565959] mt-1 line-clamp-2">
                  {lang === 'bn' && rel.shortDescriptionBn ? rel.shortDescriptionBn : rel.shortDescription}
                </p>
                <p className="text-[11px] font-bold text-[#007185] mt-2 tabular-nums">
                  {lang === 'bn' ? `${relItems.length}টি পণ্য →` : `${relItems.length} items →`}
                </p>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Continue Shopping */}
      <div className="mt-8 flex flex-wrap items-center justify-between gap-3 bg-white rounded-xl border border-[#D5D9D9] px-4 py-3">
        <div className="flex flex-wrap gap-3 text-xs font-bold">
          <button type="button" onClick={() => navigate('/collections')} className="text-[#007185] hover:underline cursor-pointer">
            ← {lang === 'bn' ? 'সব কালেকশন' : 'Browse all collections'}
          </button>
          <button type="button" onClick={() => navigate('/deals')} className="text-[#007185] hover:underline cursor-pointer">
            {lang === 'bn' ? 'আজকের অফার' : 'Active deals'}
          </button>
          <button type="button" onClick={() => navigate('/categories')} className="text-[#007185] hover:underline cursor-pointer">
            {lang === 'bn' ? 'ক্যাটাগরি' : 'Categories'}
          </button>
        </div>
        {showBackToTop && (
          <button
            type="button"
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            className="inline-flex items-center gap-1 text-xs font-bold text-[#131921] hover:text-[#007185] cursor-pointer"
          >
            <ArrowUp className="w-3.5 h-3.5" />
            <span>{lang === 'bn' ? 'উপরে যান' : 'Back to top'}</span>
          </button>
        )}
      </div>
    </main>
  );
};
