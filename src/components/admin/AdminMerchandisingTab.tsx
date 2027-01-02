import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Calendar,
  Copy,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  Flame,
  FolderTree,
  ImagePlus,
  Layers,
  LayoutTemplate,
  Lock,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import type { Category, CouponItem, PublicProduct } from '../../types/commerce';
import type {
  CampaignType,
  CollectionType,
  DealCampaign,
  HomepageSectionConfig,
  HomepageSectionType,
  MerchandisingBanner,
  MerchandisingState,
  SeasonKey,
  StoreCollection,
} from '../../types/merchandising';
import {
  duplicateCampaign,
  duplicateCollection,
  duplicateHomepageSection,
  normalizeMerchandisingSlug,
  partitionCategoryTemplates,
  resolveBudgetTierProducts,
  resolveCampaignProducts,
  resolveCollectionProducts,
  resolveVisibleHomepageSections,
  validateBannerSlide,
  validateBudgetThreshold,
  validateCollection,
  validateDealCampaign,
  validateHomepageSection,
} from '../../utils/merchandising';
import {
  exportMerchandisingJson,
  importMerchandisingJson,
  loadMerchandisingState,
  resetMerchandisingState,
  saveMerchandisingState,
} from '../../utils/merchandisingStore';
import { CATEGORY_EXPANSION_TEMPLATES } from '../../utils/merchandisingTemplates';
import { getDhakaDateParts, resolveActiveSeason } from '../../utils/seasonalScheduling';
import { triggerBlobDownload } from '../../utils/validation';

interface AdminMerchandisingTabProps {
  products: PublicProduct[];
  categories: Category[];
  coupons: CouponItem[];
  showToast: (message: string, tone?: 'success' | 'error' | 'info') => void;
  onPreview: (path: string) => void;
}

type SubTab = 'collections' | 'campaigns' | 'homepage' | 'banners' | 'seasons' | 'categories';

const COLLECTION_TYPES: CollectionType[] = [
  'seasonal',
  'festival',
  'evergreen',
  'curated',
  'budget',
  'deal',
  'editorial',
  'internal_test',
];

const CAMPAIGN_TYPES: CampaignType[] = [
  'exclusive',
  'festival',
  'hot',
  'daily',
  'limited_time',
  'seasonal',
  'product',
  'collection',
  'clearance',
  'featured',
  'test',
];

const SECTION_TYPES: HomepageSectionType[] = [
  'seasonal_hero',
  'coupons_strip',
  'exclusive_deals',
  'shop_by_category',
  'festival_deals',
  'trending_now',
  'explore_collections',
  'new_arrivals',
  'budget_picks',
  'existing_featured_products',
  'everyday_essentials',
  'smart_finds',
  'editors_picks',
  'verified_best_sellers',
  'blog_preview',
  'recently_viewed',
  'seo_overview',
  'customer_support',
];

const SEASON_KEYS: SeasonKey[] = [
  'evergreen',
  'winter',
  'summer',
  'rainy',
  'ramadan',
  'eid',
  'wedding',
  'back_to_school',
  'travel',
];

export const AdminMerchandisingTab: React.FC<AdminMerchandisingTabProps> = ({
  products,
  categories,
  coupons,
  showToast,
  onPreview,
}) => {
  const [state, setState] = useState<MerchandisingState>(() => loadMerchandisingState());
  const [subTab, setSubTab] = useState<SubTab>('collections');
  const [search, setSearch] = useState('');
  const [editingColId, setEditingColId] = useState<string | null>(null);
  const [editingCmpId, setEditingCmpId] = useState<string | null>(null);
  const [previewDevice, setPreviewDevice] = useState<'desktop' | 'mobile'>('desktop');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const persist = (next: MerchandisingState, message?: string) => {
    const res = saveMerchandisingState(next);
    if (!res.ok) {
      showToast(res.error || 'Could not save merchandising changes.', 'error');
      return;
    }
    setState(loadMerchandisingState());
    if (message) showToast(message, 'success');
  };

  const activeSeasonNow = useMemo(
    () => resolveActiveSeason(state.seasonalConfig, Date.now()),
    [state.seasonalConfig]
  );
  const dhakaNow = useMemo(() => getDhakaDateParts(Date.now()), []);
  const categoryPartition = useMemo(
    () => partitionCategoryTemplates(CATEGORY_EXPANSION_TEMPLATES, categories),
    [categories]
  );

  const handleExport = () => {
    const blob = new Blob([exportMerchandisingJson(state)], { type: 'application/json' });
    triggerBlobDownload(
      blob,
      `bazarmart-merchandising-${new Date().toISOString().slice(0, 10)}.json`
    );
    showToast('Exported merchandising configuration JSON.', 'success');
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const res = importMerchandisingJson(text);
      if (res.ok === false) {
        showToast(res.error, 'error');
        return;
      }
      setState(res.state);
      showToast('Imported merchandising configuration locally.', 'success');
    } catch {
      showToast('Failed to read JSON file.', 'error');
    }
  };

  const handleReset = () => {
    const fresh = resetMerchandisingState();
    setState(fresh);
    setEditingColId(null);
    setEditingCmpId(null);
    showToast('Reset merchandising config to safe default templates.', 'info');
  };

  // --- Collections Actions ---
  const createNewCollection = () => {
    const nowIso = new Date().toISOString();
    const id = `col-${Date.now().toString(36)}`;
    const draft: StoreCollection = {
      id,
      name: 'New Collection',
      slug: `new-collection-${Date.now().toString(36).slice(-4)}`,
      shortDescription: 'Curated products from BazarMart BD.',
      type: 'curated',
      coverImageUrl: '/src/assets/images/hero_marketplace_banner_1797880336526.jpg',
      membershipMode: 'manual',
      productIds: [],
      featured: false,
      showOnHomepage: false,
      homepagePosition: state.collections.length + 1,
      displayOrder: state.collections.length + 1,
      isActive: false,
      status: 'draft',
      visibility: 'public',
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    persist({ ...state, collections: [draft, ...state.collections] }, 'Created draft collection.');
    setEditingColId(id);
  };

  const updateCollection = (updated: StoreCollection) => {
    const check = validateCollection(updated, state.collections);
    if (!check.valid) {
      showToast(check.errors[0], 'error');
      return;
    }
    const next = state.collections.map((c) =>
      c.id === updated.id
        ? {
            ...updated,
            slug: normalizeMerchandisingSlug(updated.slug || updated.name, updated.slug),
            updatedAt: new Date().toISOString(),
          }
        : c
    );
    persist({ ...state, collections: next }, check.warnings[0] || 'Saved collection.');
  };

  const moveCollectionProduct = (col: StoreCollection, idx: number, dir: -1 | 1) => {
    const nextIds = [...col.productIds];
    const target = idx + dir;
    if (target < 0 || target >= nextIds.length) return;
    [nextIds[idx], nextIds[target]] = [nextIds[target], nextIds[idx]];
    updateCollection({ ...col, productIds: nextIds });
  };

  // --- Campaign Actions ---
  const createNewCampaign = () => {
    const nowIso = new Date().toISOString();
    const id = `cmp-${Date.now().toString(36)}`;
    const draft: DealCampaign = {
      id,
      name: 'New Deal Campaign',
      slug: `deal-campaign-${Date.now().toString(36).slice(-4)}`,
      description: 'Promotional campaign backed by real catalog pricing.',
      type: 'hot',
      productIds: [],
      collectionIds: [],
      discountType: 'none',
      showCountdown: false,
      isActive: false,
      status: 'draft',
      visibility: 'public',
      isInternalTest: false,
      showOnHomepage: false,
      displayOrder: state.campaigns.length + 1,
      priority: 50,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    persist({ ...state, campaigns: [draft, ...state.campaigns] }, 'Created draft campaign.');
    setEditingCmpId(id);
  };

  const updateCampaign = (updated: DealCampaign) => {
    const enforced: DealCampaign =
      updated.type === 'test' || updated.isInternalTest
        ? { ...updated, visibility: 'admin_only', isInternalTest: true, showOnHomepage: false }
        : updated;
    const check = validateDealCampaign(enforced, state.campaigns);
    if (!check.valid) {
      showToast(check.errors[0], 'error');
      return;
    }
    const next = state.campaigns.map((c) =>
      c.id === enforced.id
        ? {
            ...enforced,
            slug: normalizeMerchandisingSlug(enforced.slug || enforced.name, enforced.slug),
            updatedAt: new Date().toISOString(),
          }
        : c
    );
    persist({ ...state, campaigns: next }, check.warnings[0] || 'Saved deal campaign.');
  };

  // --- Homepage Section Actions ---
  const moveSection = (index: number, dir: -1 | 1) => {
    const sorted = [...state.homepageSections].sort((a, b) => a.displayOrder - b.displayOrder);
    const target = index + dir;
    if (target < 0 || target >= sorted.length) return;
    [sorted[index], sorted[target]] = [sorted[target], sorted[index]];
    const reindexed = sorted.map((s, i) => ({ ...s, displayOrder: i + 1 }));
    persist({ ...state, homepageSections: reindexed }, 'Reordered homepage sections.');
  };

  const updateSection = (sec: HomepageSectionConfig) => {
    const check = validateHomepageSection(sec);
    if (!check.valid) {
      showToast(check.errors[0], 'error');
      return;
    }
    persist(
      {
        ...state,
        homepageSections: state.homepageSections.map((s) => (s.id === sec.id ? sec : s)),
      },
      'Updated homepage section.'
    );
  };

  const addHomepageSection = () => {
    const sec: HomepageSectionConfig = {
      id: `sec-${Date.now().toString(36)}`,
      type: 'editors_picks',
      heading: 'Custom Merchandising Row',
      headingBn: 'বাছাইকৃত পণ্য',
      displayLimit: 4,
      displayOrder: state.homepageSections.length + 1,
      priority: 50,
      visible: false,
      deviceVisibility: 'all',
      status: 'draft',
      hideWhenEmpty: true,
    };
    persist(
      { ...state, homepageSections: [...state.homepageSections, sec] },
      'Added draft homepage section.'
    );
  };

  // --- Banner Actions ---
  const updateBanner = (bnr: MerchandisingBanner) => {
    const check = validateBannerSlide(bnr);
    if (!check.valid) {
      showToast(check.errors[0], 'error');
      return;
    }
    persist(
      {
        ...state,
        banners: state.banners.map((b) =>
          b.id === bnr.id ? { ...bnr, updatedAt: new Date().toISOString() } : b
        ),
      },
      'Updated banner slide.'
    );
  };

  const addBanner = () => {
    const nowIso = new Date().toISOString();
    const bnr: MerchandisingBanner = {
      id: `bnr-${Date.now().toString(36)}`,
      kind: 'campaign',
      eyebrow: 'New Feature',
      heading: 'Featured Collection Highlight',
      subtitle: 'Curated products with Cash on Delivery across Bangladesh.',
      ctaLabel: 'Browse Collection',
      internalDestination: '/collections',
      desktopImageUrl: '/src/assets/images/hero_marketplace_banner_1797880336526.jpg',
      altText: 'BazarMart BD featured collection banner',
      width: 1440,
      height: 440,
      displayOrder: state.banners.length + 1,
      season: 'evergreen',
      status: 'draft',
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    persist({ ...state, banners: [...state.banners, bnr] }, 'Added draft banner slide.');
  };

  const editingCollection = state.collections.find((c) => c.id === editingColId) || null;
  const editingCampaign = state.campaigns.find((c) => c.id === editingCmpId) || null;

  const filteredCollections = state.collections.filter((c) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return c.name.toLowerCase().includes(q) || c.slug.toLowerCase().includes(q);
  });

  const sortedSections = [...state.homepageSections].sort(
    (a, b) => a.displayOrder - b.displayOrder
  );
  const previewSections = resolveVisibleHomepageSections(state.homepageSections, {
    device: previewDevice,
  });

  const subTabs: Array<{ id: SubTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'collections', label: `Collections (${state.collections.length})`, icon: Layers },
    { id: 'campaigns', label: `Deals & Campaigns (${state.campaigns.length})`, icon: Flame },
    { id: 'homepage', label: `Homepage Builder (${state.homepageSections.length})`, icon: LayoutTemplate },
    { id: 'banners', label: `Banners (${state.banners.length})`, icon: ImagePlus },
    { id: 'seasons', label: 'Seasons & Budgets', icon: Calendar },
    { id: 'categories', label: 'Category Drafts', icon: FolderTree },
  ];

  return (
    <div className="space-y-5">
      {/* Control Center Header */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] p-5 flex flex-wrap items-center justify-between gap-4 shadow-sm">
        <div>
          <h2 className="font-display text-xl font-extrabold text-[#0F172A]">
            Storefront, Deals &amp; Collections Control Center
          </h2>
          <p className="text-xs text-[#64748B] mt-1">
            Local preview mode: changes save safely in your browser and update the storefront immediately without writing to production Firestore or altering live security rules.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json"
            onChange={handleImportFile}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="h-9 px-3 rounded-lg border border-[#CBD5E1] bg-white hover:bg-[#F8FAFC] text-xs font-bold text-[#0F172A] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Import JSON</span>
          </button>
          <button
            type="button"
            onClick={handleExport}
            className="h-9 px-3 rounded-lg border border-[#CBD5E1] bg-white hover:bg-[#F8FAFC] text-xs font-bold text-[#0F172A] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export JSON</span>
          </button>
          <button
            type="button"
            onClick={handleReset}
            className="h-9 px-3 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-xs font-bold text-[#DC2626] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Defaults</span>
          </button>
        </div>
      </div>

      {/* Sub-navigation */}
      <div className="flex flex-wrap gap-2">
        {subTabs.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setSubTab(id)}
            className={`h-9 px-3.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 border transition-colors cursor-pointer ${
              subTab === id
                ? 'bg-[#131921] border-[#131921] text-[#FFD814]'
                : 'bg-white border-[#CBD5E1] text-[#0F172A] hover:bg-[#F8FAFC]'
            }`}
          >
            <Icon className="w-3.5 h-3.5" />
            <span>{label}</span>
          </button>
        ))}
      </div>

      {/* COLLECTIONS MANAGER */}
      {subTab === 'collections' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
          <div className="xl:col-span-5 bg-white rounded-2xl border border-[#E2E8F0] p-4 space-y-3">
            <div className="flex items-center gap-2">
              <div className="flex-1 flex items-center h-9 px-2.5 rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] gap-2">
                <Search className="w-3.5 h-3.5 text-[#64748B]" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search collections..."
                  className="bg-transparent text-xs focus:outline-none w-full"
                />
              </div>
              <button
                type="button"
                onClick={createNewCollection}
                className="h-9 px-3 rounded-lg bg-[#FFD814] hover:bg-[#F7CA00] text-[#0F1111] text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>New</span>
              </button>
            </div>

            <div className="max-h-[560px] overflow-y-auto space-y-2 pr-1">
              {filteredCollections.map((col) => {
                const count = resolveCollectionProducts(col, products).length;
                return (
                  <div
                    key={col.id}
                    className={`rounded-xl border p-3 transition-colors ${
                      editingColId === col.id
                        ? 'border-[#131921] bg-[#F8FAFC]'
                        : 'border-[#E2E8F0] hover:border-[#94A3B8]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingColId(col.id)}
                        className="text-left flex-1 min-w-0 cursor-pointer"
                      >
                        <p className="text-xs font-extrabold text-[#0F172A] truncate">{col.name}</p>
                        <p className="text-[11px] text-[#64748B] truncate">/{col.slug}</p>
                      </button>
                      <span
                        className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded shrink-0 ${
                          col.status === 'published' && col.isActive
                            ? 'bg-emerald-100 text-emerald-800'
                            : col.status === 'archived'
                            ? 'bg-slate-200 text-slate-700'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {col.status}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 mt-2 text-[11px] text-[#64748B]">
                      <span>
                        {col.type} · {count} matched
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            const copy = duplicateCollection(col, state.collections);
                            persist(
                              { ...state, collections: [copy, ...state.collections] },
                              `Duplicated "${col.name}".`
                            );
                          }}
                          title="Duplicate"
                          className="p-1 rounded hover:bg-slate-200 cursor-pointer"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onPreview(`/collections/${col.slug}`)}
                          title="Preview"
                          className="p-1 rounded hover:bg-slate-200 cursor-pointer"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="xl:col-span-7 bg-white rounded-2xl border border-[#E2E8F0] p-5">
            {!editingCollection ? (
              <p className="text-sm text-[#64748B] py-16 text-center">
                Select a collection on the left to edit descriptions, rules, manual product order, scheduling, SEO, and visibility.
              </p>
            ) : (
              <div className="space-y-4 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#E2E8F0]">
                  <h3 className="font-display text-base font-extrabold text-[#0F172A]">
                    Editing: {editingCollection.name}
                  </h3>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => onPreview(`/collections/${editingCollection.slug}`)}
                      className="h-8 px-3 rounded-lg border border-[#CBD5E1] font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <ExternalLink className="w-3 h-3" />
                      <span>Preview</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateCollection({
                          ...editingCollection,
                          status: 'archived',
                          isActive: false,
                          showOnHomepage: false,
                        })
                      }
                      className="h-8 px-3 rounded-lg border border-red-200 text-[#DC2626] font-bold cursor-pointer"
                    >
                      Archive
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="space-y-1">
                    <span className="font-bold text-[#334155]">Name (EN)</span>
                    <input
                      value={editingCollection.name}
                      onChange={(e) => updateCollection({ ...editingCollection, name: e.target.value })}
                      className="w-full h-9 px-2.5 rounded-lg border border-[#CBD5E1]"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="font-bold text-[#334155]">Name (BN)</span>
                    <input
                      value={editingCollection.nameBn || ''}
                      onChange={(e) => updateCollection({ ...editingCollection, nameBn: e.target.value })}
                      className="w-full h-9 px-2.5 rounded-lg border border-[#CBD5E1]"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="font-bold text-[#334155]">Slug</span>
                    <input
                      value={editingCollection.slug}
                      onChange={(e) => updateCollection({ ...editingCollection, slug: e.target.value })}
                      className="w-full h-9 px-2.5 rounded-lg border border-[#CBD5E1] font-mono"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="font-bold text-[#334155]">Type</span>
                    <select
                      value={editingCollection.type}
                      onChange={(e) =>
                        updateCollection({
                          ...editingCollection,
                          type: e.target.value as CollectionType,
                        })
                      }
                      className="w-full h-9 px-2.5 rounded-lg border border-[#CBD5E1] bg-white"
                    >
                      {COLLECTION_TYPES.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="space-y-1">
                    <span className="font-bold text-[#334155]">Short Description (EN)</span>
                    <textarea
                      rows={2}
                      value={editingCollection.shortDescription}
                      onChange={(e) =>
                        updateCollection({ ...editingCollection, shortDescription: e.target.value })
                      }
                      className="w-full p-2.5 rounded-lg border border-[#CBD5E1]"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="font-bold text-[#334155]">Short Description (BN)</span>
                    <textarea
                      rows={2}
                      value={editingCollection.shortDescriptionBn || ''}
                      onChange={(e) =>
                        updateCollection({ ...editingCollection, shortDescriptionBn: e.target.value })
                      }
                      className="w-full p-2.5 rounded-lg border border-[#CBD5E1]"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <label className="space-y-1">
                    <span className="font-bold text-[#334155]">Status</span>
                    <select
                      value={editingCollection.status}
                      onChange={(e) =>
                        updateCollection({
                          ...editingCollection,
                          status: e.target.value as StoreCollection['status'],
                        })
                      }
                      className="w-full h-9 px-2 rounded-lg border border-[#CBD5E1] bg-white"
                    >
                      <option value="draft">draft</option>
                      <option value="published">published</option>
                      <option value="archived">archived</option>
                    </select>
                  </label>
                  <label className="space-y-1">
                    <span className="font-bold text-[#334155]">Visibility</span>
                    <select
                      value={editingCollection.visibility}
                      onChange={(e) =>
                        updateCollection({
                          ...editingCollection,
                          visibility: e.target.value as StoreCollection['visibility'],
                        })
                      }
                      className="w-full h-9 px-2 rounded-lg border border-[#CBD5E1] bg-white"
                    >
                      <option value="public">public</option>
                      <option value="admin_only">admin_only</option>
                    </select>
                  </label>
                  <label className="space-y-1">
                    <span className="font-bold text-[#334155]">Membership</span>
                    <select
                      value={editingCollection.membershipMode}
                      onChange={(e) =>
                        updateCollection({
                          ...editingCollection,
                          membershipMode: e.target.value as StoreCollection['membershipMode'],
                        })
                      }
                      className="w-full h-9 px-2 rounded-lg border border-[#CBD5E1] bg-white"
                    >
                      <option value="manual">manual</option>
                      <option value="rule">rule</option>
                      <option value="hybrid">hybrid</option>
                    </select>
                  </label>
                  <label className="space-y-1">
                    <span className="font-bold text-[#334155]">Season</span>
                    <select
                      value={editingCollection.season || 'evergreen'}
                      onChange={(e) =>
                        updateCollection({
                          ...editingCollection,
                          season: e.target.value as SeasonKey,
                        })
                      }
                      className="w-full h-9 px-2 rounded-lg border border-[#CBD5E1] bg-white"
                    >
                      {SEASON_KEYS.map((sk) => (
                        <option key={sk} value={sk}>
                          {sk}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <div className="flex flex-wrap gap-4 pt-1">
                  <label className="inline-flex items-center gap-1.5 font-bold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editingCollection.isActive}
                      onChange={(e) =>
                        updateCollection({ ...editingCollection, isActive: e.target.checked })
                      }
                    />
                    <span>Active</span>
                  </label>
                  <label className="inline-flex items-center gap-1.5 font-bold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editingCollection.featured}
                      onChange={(e) =>
                        updateCollection({ ...editingCollection, featured: e.target.checked })
                      }
                    />
                    <span>Featured</span>
                  </label>
                  <label className="inline-flex items-center gap-1.5 font-bold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editingCollection.showOnHomepage}
                      onChange={(e) =>
                        updateCollection({ ...editingCollection, showOnHomepage: e.target.checked })
                      }
                    />
                    <span>Show on Homepage</span>
                  </label>
                </div>

                {/* Manual Product Ordering */}
                <div className="border-t border-[#E2E8F0] pt-3 space-y-2">
                  <p className="font-bold text-[#0F172A]">
                    Manual Product Selection ({editingCollection.productIds.length})
                  </p>
                  <select
                    defaultValue=""
                    onChange={(e) => {
                      const pid = e.target.value;
                      e.target.value = '';
                      if (!pid || editingCollection.productIds.includes(pid)) return;
                      updateCollection({
                        ...editingCollection,
                        productIds: [...editingCollection.productIds, pid],
                      });
                    }}
                    className="w-full h-9 px-2.5 rounded-lg border border-[#CBD5E1] bg-white"
                  >
                    <option value="">+ Add a live product to this collection...</option>
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} (৳{p.sellingPrice})
                      </option>
                    ))}
                  </select>
                  <div className="space-y-1.5 max-h-40 overflow-y-auto">
                    {editingCollection.productIds.map((pid, idx) => {
                      const prod = products.find((p) => p.id === pid);
                      return (
                        <div
                          key={pid}
                          className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0]"
                        >
                          <span className="truncate font-medium">
                            {idx + 1}. {prod?.name || pid}
                          </span>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              aria-label="Move up"
                              onClick={() => moveCollectionProduct(editingCollection, idx, -1)}
                              className="p-1 hover:bg-slate-200 rounded cursor-pointer"
                            >
                              <ArrowUp className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              aria-label="Move down"
                              onClick={() => moveCollectionProduct(editingCollection, idx, 1)}
                              className="p-1 hover:bg-slate-200 rounded cursor-pointer"
                            >
                              <ArrowDown className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              aria-label="Remove product"
                              onClick={() =>
                                updateCollection({
                                  ...editingCollection,
                                  productIds: editingCollection.productIds.filter((id) => id !== pid),
                                })
                              }
                              className="p-1 text-[#DC2626] hover:bg-red-50 rounded cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* SEO & Internal Notes */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 border-t border-[#E2E8F0] pt-3">
                  <label className="space-y-1">
                    <span className="font-bold text-[#334155]">SEO Title</span>
                    <input
                      value={editingCollection.seoTitle || ''}
                      onChange={(e) =>
                        updateCollection({ ...editingCollection, seoTitle: e.target.value })
                      }
                      className="w-full h-9 px-2.5 rounded-lg border border-[#CBD5E1]"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="font-bold text-[#334155]">Cover Image URL</span>
                    <input
                      value={editingCollection.coverImageUrl}
                      onChange={(e) =>
                        updateCollection({ ...editingCollection, coverImageUrl: e.target.value })
                      }
                      className="w-full h-9 px-2.5 rounded-lg border border-[#CBD5E1]"
                    />
                  </label>
                  <label className="space-y-1 sm:col-span-2">
                    <span className="font-bold text-[#334155]">
                      Internal Notes (Never reaches public output or SEO)
                    </span>
                    <textarea
                      rows={2}
                      value={editingCollection.internalNotes || ''}
                      onChange={(e) =>
                        updateCollection({ ...editingCollection, internalNotes: e.target.value })
                      }
                      className="w-full p-2.5 rounded-lg border border-amber-200 bg-amber-50/40"
                    />
                  </label>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* DEALS & CAMPAIGNS */}
      {subTab === 'campaigns' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
          <div className="xl:col-span-5 bg-white rounded-2xl border border-[#E2E8F0] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-extrabold text-[#0F172A]">
                All Deal Campaigns
              </h3>
              <button
                type="button"
                onClick={createNewCampaign}
                className="h-8 px-3 rounded-lg bg-[#FFD814] hover:bg-[#F7CA00] text-[#0F1111] text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>New</span>
              </button>
            </div>
            <div className="space-y-2">
              {state.campaigns.map((cmp) => {
                const isTest = cmp.type === 'test' || cmp.isInternalTest;
                const matched = resolveCampaignProducts(cmp, state.collections, products).length;
                return (
                  <div
                    key={cmp.id}
                    className={`rounded-xl border p-3 ${
                      editingCmpId === cmp.id
                        ? 'border-[#131921] bg-[#F8FAFC]'
                        : 'border-[#E2E8F0]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingCmpId(cmp.id)}
                        className="text-left flex-1 min-w-0 cursor-pointer"
                      >
                        <p className="text-xs font-extrabold text-[#0F172A] flex items-center gap-1.5">
                          {isTest && <Lock className="w-3 h-3 text-amber-600 shrink-0" />}
                          <span className="truncate">{cmp.name}</span>
                        </p>
                        <p className="text-[11px] text-[#64748B]">
                          {cmp.type} · {isTest ? 'admin-only' : cmp.visibility} · {matched} assigned
                        </p>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const copy = duplicateCampaign(cmp, state.campaigns);
                          persist(
                            { ...state, campaigns: [copy, ...state.campaigns] },
                            `Duplicated "${cmp.name}".`
                          );
                        }}
                        className="p-1 rounded hover:bg-slate-200 cursor-pointer"
                        title="Duplicate campaign"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="xl:col-span-7 bg-white rounded-2xl border border-[#E2E8F0] p-5">
            {!editingCampaign ? (
              <p className="text-sm text-[#64748B] py-16 text-center">
                Select a deal campaign to edit scheduling, coupon links, countdowns, and assigned products. Test campaigns stay strictly admin-only.
              </p>
            ) : (
              <div className="space-y-4 text-xs">
                {(editingCampaign.type === 'test' || editingCampaign.isInternalTest) && (
                  <div className="rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 text-amber-900 font-semibold flex items-center gap-2">
                    <Lock className="w-4 h-4 shrink-0" />
                    <span>
                      Internal Test Campaign: locked to admin-only visibility and blocked from public storefront, SEO, and sitemap.
                    </span>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="space-y-1">
                    <span className="font-bold text-[#334155]">Campaign Name</span>
                    <input
                      value={editingCampaign.name}
                      onChange={(e) => updateCampaign({ ...editingCampaign, name: e.target.value })}
                      className="w-full h-9 px-2.5 rounded-lg border border-[#CBD5E1]"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="font-bold text-[#334155]">Campaign Type</span>
                    <select
                      value={editingCampaign.type}
                      onChange={(e) =>
                        updateCampaign({
                          ...editingCampaign,
                          type: e.target.value as CampaignType,
                        })
                      }
                      className="w-full h-9 px-2.5 rounded-lg border border-[#CBD5E1] bg-white"
                    >
                      {CAMPAIGN_TYPES.map((ct) => (
                        <option key={ct} value={ct}>
                          {ct}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="space-y-1">
                    <span className="font-bold text-[#334155]">Status</span>
                    <select
                      value={editingCampaign.status}
                      onChange={(e) =>
                        updateCampaign({
                          ...editingCampaign,
                          status: e.target.value as DealCampaign['status'],
                        })
                      }
                      className="w-full h-9 px-2.5 rounded-lg border border-[#CBD5E1] bg-white"
                    >
                      <option value="draft">draft</option>
                      <option value="published">published</option>
                      <option value="archived">archived</option>
                    </select>
                  </label>
                  <label className="space-y-1">
                    <span className="font-bold text-[#334155]">Linked Coupon Code</span>
                    <select
                      value={editingCampaign.couponCode || ''}
                      onChange={(e) =>
                        updateCampaign({
                          ...editingCampaign,
                          couponCode: e.target.value || undefined,
                        })
                      }
                      className="w-full h-9 px-2.5 rounded-lg border border-[#CBD5E1] bg-white"
                    >
                      <option value="">None</option>
                      {coupons.map((c) => (
                        <option key={c.code} value={c.code}>
                          {c.code} ({c.badgeText})
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="space-y-1">
                    <span className="font-bold text-[#334155]">Start ISO Timestamp</span>
                    <input
                      placeholder="2026-03-01T00:00:00+06:00"
                      value={editingCampaign.startAt || ''}
                      onChange={(e) =>
                        updateCampaign({
                          ...editingCampaign,
                          startAt: e.target.value || undefined,
                        })
                      }
                      className="w-full h-9 px-2.5 rounded-lg border border-[#CBD5E1] font-mono"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="font-bold text-[#334155]">End ISO Timestamp</span>
                    <input
                      placeholder="2026-03-31T23:59:59+06:00"
                      value={editingCampaign.endAt || ''}
                      onChange={(e) =>
                        updateCampaign({
                          ...editingCampaign,
                          endAt: e.target.value || undefined,
                        })
                      }
                      className="w-full h-9 px-2.5 rounded-lg border border-[#CBD5E1] font-mono"
                    />
                  </label>
                </div>

                <div className="flex flex-wrap gap-4">
                  <label className="inline-flex items-center gap-1.5 font-bold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editingCampaign.isActive}
                      onChange={(e) =>
                        updateCampaign({ ...editingCampaign, isActive: e.target.checked })
                      }
                    />
                    <span>Active</span>
                  </label>
                  <label className="inline-flex items-center gap-1.5 font-bold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(editingCampaign.showCountdown)}
                      onChange={(e) =>
                        updateCampaign({ ...editingCampaign, showCountdown: e.target.checked })
                      }
                    />
                    <span>Show Countdown (only when real endAt is set)</span>
                  </label>
                </div>

                <div className="border-t border-[#E2E8F0] pt-3 space-y-2">
                  <p className="font-bold text-[#0F172A]">
                    Assigned Products ({editingCampaign.productIds.length})
                  </p>
                  <select
                    defaultValue=""
                    onChange={(e) => {
                      const pid = e.target.value;
                      e.target.value = '';
                      if (!pid || editingCampaign.productIds.includes(pid)) return;
                      updateCampaign({
                        ...editingCampaign,
                        productIds: [...editingCampaign.productIds, pid],
                      });
                    }}
                    className="w-full h-9 px-2.5 rounded-lg border border-[#CBD5E1] bg-white"
                  >
                    <option value="">+ Assign a live product...</option>
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} (৳{p.sellingPrice})
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* HOMEPAGE BUILDER */}
      {subTab === 'homepage' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
          <div className="xl:col-span-8 bg-white rounded-2xl border border-[#E2E8F0] p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display text-base font-extrabold text-[#0F172A]">
                Homepage Sections (Order &amp; Visibility)
              </h3>
              <button
                type="button"
                onClick={addHomepageSection}
                className="h-8 px-3 rounded-lg bg-[#FFD814] hover:bg-[#F7CA00] text-[#0F1111] text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Section</span>
              </button>
            </div>
            <div className="space-y-2.5">
              {sortedSections.map((sec, idx) => (
                <div
                  key={sec.id}
                  className="rounded-xl border border-[#E2E8F0] p-3 flex flex-col gap-2 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-6 h-6 rounded bg-[#F1F5F9] text-[#0F172A] font-bold flex items-center justify-center shrink-0">
                        {idx + 1}
                      </span>
                      <input
                        value={sec.heading}
                        onChange={(e) => updateSection({ ...sec, heading: e.target.value })}
                        className="h-8 px-2 rounded border border-[#CBD5E1] font-bold text-[#0F172A]"
                      />
                      <select
                        value={sec.type}
                        onChange={(e) =>
                          updateSection({
                            ...sec,
                            type: e.target.value as HomepageSectionType,
                          })
                        }
                        className="h-8 px-2 rounded border border-[#CBD5E1] bg-white"
                      >
                        {SECTION_TYPES.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        aria-label="Move section up"
                        onClick={() => moveSection(idx, -1)}
                        className="p-1.5 rounded hover:bg-slate-100 cursor-pointer"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        aria-label="Move section down"
                        onClick={() => moveSection(idx, 1)}
                        className="p-1.5 rounded hover:bg-slate-100 cursor-pointer"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        aria-label={sec.visible ? 'Hide section' : 'Show section'}
                        onClick={() => updateSection({ ...sec, visible: !sec.visible })}
                        className={`p-1.5 rounded cursor-pointer ${
                          sec.visible ? 'text-emerald-700 hover:bg-emerald-50' : 'text-slate-400 hover:bg-slate-100'
                        }`}
                      >
                        {sec.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                      </button>
                      <button
                        type="button"
                        aria-label="Duplicate section"
                        onClick={() =>
                          persist(
                            {
                              ...state,
                              homepageSections: [
                                ...state.homepageSections,
                                duplicateHomepageSection(sec),
                              ],
                            },
                            'Duplicated section as draft.'
                          )
                        }
                        className="p-1.5 rounded hover:bg-slate-100 cursor-pointer"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-[11px]">
                    <select
                      value={sec.deviceVisibility}
                      onChange={(e) =>
                        updateSection({
                          ...sec,
                          deviceVisibility: e.target.value as HomepageSectionConfig['deviceVisibility'],
                        })
                      }
                      className="h-7 px-2 rounded border border-[#CBD5E1] bg-white"
                    >
                      <option value="all">All devices</option>
                      <option value="desktop">Desktop only</option>
                      <option value="mobile">Mobile only</option>
                    </select>
                    <input
                      type="number"
                      min={1}
                      max={24}
                      value={sec.displayLimit}
                      onChange={(e) =>
                        updateSection({
                          ...sec,
                          displayLimit: Math.max(1, Math.min(24, Number(e.target.value) || 4)),
                        })
                      }
                      className="w-16 h-7 px-2 rounded border border-[#CBD5E1]"
                      title="Display limit"
                    />
                    <input
                      value={sec.ctaTo || ''}
                      placeholder="/collections"
                      onChange={(e) =>
                        updateSection({
                          ...sec,
                          ctaTo: e.target.value || undefined,
                        })
                      }
                      className="w-40 h-7 px-2 rounded border border-[#CBD5E1] font-mono"
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="xl:col-span-4 bg-white rounded-2xl border border-[#E2E8F0] p-5 space-y-3 h-fit">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-extrabold text-[#0F172A]">
                Live Order Preview
              </h3>
              <div className="flex gap-1">
                <button
                  type="button"
                  onClick={() => setPreviewDevice('desktop')}
                  className={`px-2 py-1 rounded text-[11px] font-bold cursor-pointer ${
                    previewDevice === 'desktop'
                      ? 'bg-[#131921] text-[#FFD814]'
                      : 'bg-slate-100 text-slate-700'
                  }`}
                >
                  Desktop
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewDevice('mobile')}
                  className={`px-2 py-1 rounded text-[11px] font-bold cursor-pointer ${
                    previewDevice === 'mobile'
                      ? 'bg-[#131921] text-[#FFD814]'
                      : 'bg-slate-100 text-slate-700'
                  }`}
                >
                  Mobile
                </button>
              </div>
            </div>
            <ol className="space-y-1.5 text-xs">
              {previewSections.map((sec, idx) => (
                <li
                  key={sec.id}
                  className="px-2.5 py-2 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] flex items-center justify-between gap-2"
                >
                  <span className="font-semibold text-[#0F172A] truncate">
                    {idx + 1}. {sec.heading}
                  </span>
                  <span className="text-[10px] text-[#64748B] shrink-0">{sec.deviceVisibility}</span>
                </li>
              ))}
            </ol>
            <button
              type="button"
              onClick={() => onPreview('/')}
              className="w-full h-9 rounded-lg bg-[#FFD814] hover:bg-[#F7CA00] text-[#0F1111] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Open Live Homepage</span>
            </button>
          </div>
        </div>
      )}

      {/* BANNERS MANAGER */}
      {subTab === 'banners' && (
        <div className="bg-white rounded-2xl border border-[#E2E8F0] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-base font-extrabold text-[#0F172A]">
              Seasonal &amp; Campaign Hero Banners
            </h3>
            <button
              type="button"
              onClick={addBanner}
              className="h-8 px-3 rounded-lg bg-[#FFD814] hover:bg-[#F7CA00] text-[#0F1111] text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Banner</span>
            </button>
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {state.banners.map((bnr) => (
              <div key={bnr.id} className="rounded-xl border border-[#E2E8F0] p-4 space-y-3 text-xs">
                <div className="aspect-[16/6] rounded-lg overflow-hidden bg-[#131921]">
                  {bnr.desktopImageUrl && (
                    <img
                      src={bnr.desktopImageUrl}
                      alt={bnr.altText}
                      loading="lazy"
                      decoding="async"
                      className="w-full h-full object-cover"
                    />
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    value={bnr.heading}
                    onChange={(e) => updateBanner({ ...bnr, heading: e.target.value })}
                    placeholder="Heading"
                    className="h-9 px-2.5 rounded-lg border border-[#CBD5E1] font-bold"
                  />
                  <select
                    value={bnr.season || 'evergreen'}
                    onChange={(e) =>
                      updateBanner({ ...bnr, season: e.target.value as SeasonKey })
                    }
                    className="h-9 px-2.5 rounded-lg border border-[#CBD5E1] bg-white"
                  >
                    {SEASON_KEYS.map((sk) => (
                      <option key={sk} value={sk}>
                        {sk}
                      </option>
                    ))}
                  </select>
                  <input
                    value={bnr.desktopImageUrl}
                    onChange={(e) => updateBanner({ ...bnr, desktopImageUrl: e.target.value })}
                    placeholder="/src/assets/images/..."
                    className="h-9 px-2.5 rounded-lg border border-[#CBD5E1] font-mono sm:col-span-2"
                  />
                  <input
                    value={bnr.internalDestination}
                    onChange={(e) =>
                      updateBanner({ ...bnr, internalDestination: e.target.value })
                    }
                    placeholder="/collections"
                    className="h-9 px-2.5 rounded-lg border border-[#CBD5E1] font-mono"
                  />
                  <select
                    value={bnr.status}
                    onChange={(e) =>
                      updateBanner({
                        ...bnr,
                        status: e.target.value as MerchandisingBanner['status'],
                      })
                    }
                    className="h-9 px-2.5 rounded-lg border border-[#CBD5E1] bg-white"
                  >
                    <option value="draft">draft</option>
                    <option value="active">active</option>
                    <option value="archived">archived</option>
                  </select>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* SEASONS, FESTIVALS & BUDGETS */}
      {subTab === 'seasons' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 text-xs">
          <div className="bg-white rounded-2xl border border-[#E2E8F0] p-5 space-y-4">
            <div>
              <h3 className="font-display text-base font-extrabold text-[#0F172A]">
                Bangladesh Seasonal Rotation ({state.seasonalConfig.timezone})
              </h3>
              <p className="text-[#64748B] mt-0.5">
                Current Dhaka date: {dhakaNow.year}-{String(dhakaNow.month).padStart(2, '0')}-
                {String(dhakaNow.day).padStart(2, '0')} · Resolved active season:{' '}
                <strong className="text-[#0F172A]">{activeSeasonNow}</strong>
              </p>
            </div>
            <label className="block space-y-1">
              <span className="font-bold text-[#334155]">Manual Season Override</span>
              <select
                value={state.seasonalConfig.manualSeasonOverride}
                onChange={(e) =>
                  persist(
                    {
                      ...state,
                      seasonalConfig: {
                        ...state.seasonalConfig,
                        manualSeasonOverride: e.target.value as 'auto' | SeasonKey,
                      },
                    },
                    'Updated season override.'
                  )
                }
                className="w-full h-9 px-2.5 rounded-lg border border-[#CBD5E1] bg-white"
              >
                <option value="auto">Automatic (Asia/Dhaka)</option>
                {SEASON_KEYS.map((sk) => (
                  <option key={sk} value={sk}>
                    Force: {sk}
                  </option>
                ))}
              </select>
            </label>
            <div className="space-y-2 border-t border-[#E2E8F0] pt-3">
              <p className="font-bold text-[#0F172A]">
                Admin-Managed Festival Dates (No hardcoded lunar dates)
              </p>
              {state.seasonalConfig.festivals.map((fest) => (
                <div key={fest.id} className="rounded-lg border border-[#E2E8F0] p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-bold">{fest.name}</span>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={fest.enabled}
                        onChange={(e) =>
                          persist(
                            {
                              ...state,
                              seasonalConfig: {
                                ...state.seasonalConfig,
                                festivals: state.seasonalConfig.festivals.map((f) =>
                                  f.id === fest.id ? { ...f, enabled: e.target.checked } : f
                                ),
                              },
                            },
                            `Updated ${fest.name}.`
                          )
                        }
                      />
                      <span>Enabled</span>
                    </label>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      placeholder="Start ISO"
                      value={fest.startAt || ''}
                      onChange={(e) =>
                        persist({
                          ...state,
                          seasonalConfig: {
                            ...state.seasonalConfig,
                            festivals: state.seasonalConfig.festivals.map((f) =>
                              f.id === fest.id ? { ...f, startAt: e.target.value } : f
                            ),
                          },
                        })
                      }
                      className="h-8 px-2 rounded border border-[#CBD5E1] font-mono"
                    />
                    <input
                      placeholder="End ISO"
                      value={fest.endAt || ''}
                      onChange={(e) =>
                        persist({
                          ...state,
                          seasonalConfig: {
                            ...state.seasonalConfig,
                            festivals: state.seasonalConfig.festivals.map((f) =>
                              f.id === fest.id ? { ...f, endAt: e.target.value } : f
                            ),
                          },
                        })
                      }
                      className="h-8 px-2 rounded border border-[#CBD5E1] font-mono"
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-[#E2E8F0] p-5 space-y-3 h-fit">
            <h3 className="font-display text-base font-extrabold text-[#0F172A]">
              Configurable Budget Tiers
            </h3>
            <p className="text-[#64748B]">
              Uses actual selling price only (delivery charge calculated separately). Empty tiers hide automatically on the homepage.
            </p>
            {state.budgetThresholds.map((tier) => {
              const count = resolveBudgetTierProducts(tier, products).length;
              return (
                <div key={tier.id} className="rounded-lg border border-[#E2E8F0] p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-[#0F172A]">
                      {tier.label} ({count} matching live products)
                    </span>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={tier.enabled}
                        onChange={(e) =>
                          persist(
                            {
                              ...state,
                              budgetThresholds: state.budgetThresholds.map((b) =>
                                b.id === tier.id ? { ...b, enabled: e.target.checked } : b
                              ),
                            },
                            `Updated ${tier.label}.`
                          )
                        }
                      />
                      <span>Enabled</span>
                    </label>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      value={tier.label}
                      onChange={(e) => {
                        const updated = { ...tier, label: e.target.value };
                        if (!validateBudgetThreshold(updated).valid) return;
                        persist({
                          ...state,
                          budgetThresholds: state.budgetThresholds.map((b) =>
                            b.id === tier.id ? updated : b
                          ),
                        });
                      }}
                      className="h-8 px-2 rounded border border-[#CBD5E1]"
                    />
                    <input
                      type="number"
                      min={1}
                      value={tier.maxPrice}
                      onChange={(e) => {
                        const updated = { ...tier, maxPrice: Number(e.target.value) };
                        if (!validateBudgetThreshold(updated).valid) return;
                        persist({
                          ...state,
                          budgetThresholds: state.budgetThresholds.map((b) =>
                            b.id === tier.id ? updated : b
                          ),
                        });
                      }}
                      className="h-8 px-2 rounded border border-[#CBD5E1] tabular-nums"
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* CATEGORY EXPANSION DRAFT TEMPLATES */}
      {subTab === 'categories' && (
        <div className="bg-white rounded-2xl border border-[#E2E8F0] p-5 space-y-4 text-xs">
          <div>
            <h3 className="font-display text-base font-extrabold text-[#0F172A]">
              Category Expansion Draft Templates (Read-Only Preview)
            </h3>
            <p className="text-[#64748B] mt-0.5">
              Deduplicated against your {categories.length} live categories. No production Firestore writes are executed automatically.
            </p>
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div>
              <h4 className="font-bold text-emerald-800 mb-2">
                Already Present in Live Catalog ({categoryPartition.existingMatches.length})
              </h4>
              <ul className="space-y-1.5">
                {categoryPartition.existingMatches.map((tpl) => (
                  <li
                    key={tpl.key}
                    className="px-3 py-2 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center justify-between"
                  >
                    <span className="font-semibold">{tpl.name}</span>
                    <span className="font-mono text-[11px] text-emerald-700">/{tpl.slug}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <h4 className="font-bold text-[#0F172A] mb-2">
                Suggested New Draft Templates ({categoryPartition.newDrafts.length})
              </h4>
              <ul className="space-y-1.5 max-h-[420px] overflow-y-auto pr-1">
                {categoryPartition.newDrafts.map((tpl) => (
                  <li
                    key={tpl.key}
                    className="px-3 py-2 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] flex items-center justify-between gap-2"
                  >
                    <span className="font-semibold">
                      {tpl.name}{' '}
                      <span className="text-[#64748B] font-normal">({tpl.parentGroup})</span>
                    </span>
                    <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-slate-200 text-slate-700 shrink-0">
                      {tpl.isSubcategory ? 'sub' : 'parent'}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};
