import React, { useMemo, useState } from 'react';
import {
  Archive,
  ArchiveRestore,
  CloudUpload,
  Flame,
  Loader2,
  Pencil,
  Plus,
  Search,
  Snowflake,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import type { AdminProduct, Category, CategorySeason } from '../../types/commerce';
import {
  CATEGORY_CATALOG,
  CATEGORY_PARENT_GROUPS,
  getCategoryDescription,
  getCategoryGroup,
  getCategoryTitle,
  getSeasonLabel,
  mergeCategoriesWithCatalog,
} from '../../config/categoryCatalog';
import {
  adminBulkSyncCategories,
  adminDeleteCategory,
  adminSaveCategory,
} from '../../utils/firestoreDb';
import { toCustomerSafeError } from '../../utils/authErrors';
import { slugifyText } from '../../utils/validation';
import { CategoryVisual } from '../CategoryVisual';
import { ImageUploadButton } from './ImageUploadButton';

interface AdminCategoriesTabProps {
  firestoreCategories: Category[];
  products: AdminProduct[];
  lang: 'bn' | 'en';
  onChanged: () => Promise<void>;
  showToast: (message: string, type?: 'success' | 'error' | 'info') => void;
}

interface CategoryFormState {
  id?: string;
  slug: string;
  name: string;
  nameBn: string;
  description: string;
  descriptionBn: string;
  bannerSubtitle: string;
  bannerSubtitleBn: string;
  parentGroup: string;
  parentGroupBn: string;
  subcategories: string;
  subcategoriesBn: string;
  imageUrl: string;
  season: CategorySeason;
  displayOrder: string;
  trending: boolean;
  featured: boolean;
  isArchived: boolean;
  seoTitle: string;
  seoDescription: string;
}

const EMPTY_FORM: CategoryFormState = {
  slug: '',
  name: '',
  nameBn: '',
  description: '',
  descriptionBn: '',
  bannerSubtitle: '',
  bannerSubtitleBn: '',
  parentGroup: 'Apparel',
  parentGroupBn: 'পোশাক ও ফ্যাশন',
  subcategories: '',
  subcategoriesBn: '',
  imageUrl: '',
  season: 'winter',
  displayOrder: '10',
  trending: false,
  featured: false,
  isArchived: false,
  seoTitle: '',
  seoDescription: '',
};

const SEASON_OPTIONS: Array<{ value: CategorySeason; labelEn: string; labelBn: string }> = [
  { value: 'winter', labelEn: 'Winter Trending (Dec–Jan)', labelBn: 'শীতের ট্রেন্ডিং (ডিসেম্বর–জানুয়ারি)' },
  { value: 'new-year', labelEn: 'New Year 2027', labelBn: 'নিউ ইয়ার ২০২৭' },
  { value: 'festive', labelEn: 'Festive & Seasonal', labelBn: 'উৎসব ও স্পেশাল' },
  { value: 'all-season', labelEn: 'All Season', labelBn: 'সারা বছর' },
  { value: 'summer', labelEn: 'Summer (Off-season now)', labelBn: 'গ্রীষ্মকালীন (অফ-সিজন)' },
  { value: 'monsoon', labelEn: 'Monsoon (Off-season now)', labelBn: 'বর্ষাকালীন (অফ-সিজন)' },
];

type FilterTab = 'all' | 'trending' | 'winter' | 'unsynced' | 'archived';

export const AdminCategoriesTab: React.FC<AdminCategoriesTabProps> = ({
  firestoreCategories,
  products,
  lang,
  onChanged,
  showToast,
}) => {
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState<CategoryFormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [syncingAll, setSyncingAll] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<FilterTab>('all');

  const persistedByIdOrSlug = useMemo(() => {
    const ids = new Set<string>();
    for (const c of firestoreCategories) {
      ids.add(c.id);
      if (c.slug) ids.add(c.slug);
    }
    return ids;
  }, [firestoreCategories]);

  const allCategories = useMemo(
    () => mergeCategoriesWithCatalog(firestoreCategories, { includeArchived: true }),
    [firestoreCategories]
  );

  const isPersisted = (cat: Category) =>
    persistedByIdOrSlug.has(cat.id) || persistedByIdOrSlug.has(cat.slug);

  const stats = useMemo(() => {
    const total = allCategories.length;
    const saved = allCategories.filter(isPersisted).length;
    const winterTrending = allCategories.filter(
      (c) => !c.isArchived && (c.trending || c.season === 'winter' || c.season === 'new-year')
    ).length;
    const unsynced = CATEGORY_CATALOG.filter((c) => !isPersisted(c)).length;
    return { total, saved, winterTrending, unsynced };
  }, [allCategories, persistedByIdOrSlug]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allCategories.filter((cat) => {
      if (filter === 'trending' && !cat.trending) return false;
      if (filter === 'winter' && cat.season !== 'winter' && cat.season !== 'new-year') return false;
      if (filter === 'unsynced' && isPersisted(cat)) return false;
      if (filter === 'archived' && !cat.isArchived) return false;
      if (filter !== 'archived' && filter !== 'all' && cat.isArchived) return false;
      if (!q) return true;
      return [
        cat.name,
        cat.nameBn || '',
        cat.slug,
        cat.parentGroup,
        cat.parentGroupBn || '',
        cat.description,
        cat.descriptionBn || '',
      ]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [allCategories, filter, search, persistedByIdOrSlug]);

  const openNewForm = () => {
    setForm({ ...EMPTY_FORM, displayOrder: String(allCategories.length + 1) });
    setFormOpen(true);
  };

  const openEditForm = (cat: Category) => {
    setForm({
      id: cat.id,
      slug: cat.slug,
      name: cat.name,
      nameBn: cat.nameBn || '',
      description: cat.description || '',
      descriptionBn: cat.descriptionBn || '',
      bannerSubtitle: cat.bannerSubtitle || '',
      bannerSubtitleBn: cat.bannerSubtitleBn || '',
      parentGroup: cat.parentGroup || 'Apparel',
      parentGroupBn: cat.parentGroupBn || '',
      subcategories: (cat.subcategories || []).join(', '),
      subcategoriesBn: (cat.subcategoriesBn || []).join(', '),
      imageUrl: cat.imageUrl || '',
      season: cat.season || 'all-season',
      displayOrder: String(cat.displayOrder ?? 99),
      trending: Boolean(cat.trending),
      featured: Boolean(cat.featured),
      isArchived: Boolean(cat.isArchived),
      seoTitle: cat.seoTitle || '',
      seoDescription: cat.seoDescription || '',
    });
    setFormOpen(true);
  };

  const handleGroupChange = (value: string) => {
    const match = CATEGORY_PARENT_GROUPS.find((g) => g.value === value);
    setForm((prev) => ({
      ...prev,
      parentGroup: value,
      parentGroupBn: match ? match.labelBn : prev.parentGroupBn,
    }));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) return;
    setSaving(true);
    try {
      const parsedOrder = Number(form.displayOrder);
      await adminSaveCategory({
        id: form.id,
        slug: form.slug.trim()
          ? slugifyText(form.slug, 'category')
          : slugifyText(form.name, 'category'),
        name: form.name.trim(),
        nameBn: form.nameBn.trim(),
        description: form.description.trim(),
        descriptionBn: form.descriptionBn.trim(),
        bannerSubtitle: form.bannerSubtitle.trim(),
        bannerSubtitleBn: form.bannerSubtitleBn.trim(),
        parentGroup: form.parentGroup.trim() || 'General',
        parentGroupBn: form.parentGroupBn.trim(),
        subcategories: form.subcategories
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
          .slice(0, 20),
        subcategoriesBn: form.subcategoriesBn
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
          .slice(0, 20),
        imageUrl: form.imageUrl.trim(),
        season: form.season,
        displayOrder: Number.isFinite(parsedOrder) && parsedOrder > 0 ? Math.round(parsedOrder) : 99,
        trending: form.trending,
        featured: form.featured,
        isArchived: form.isArchived,
        seoTitle: form.seoTitle.trim(),
        seoDescription: form.seoDescription.trim(),
      });
      showToast(
        form.id
          ? lang === 'bn'
            ? 'ক্যাটাগরি আপডেট ও Firestore-এ সংরক্ষিত হয়েছে।'
            : 'Category updated and saved to Firestore.'
          : lang === 'bn'
          ? 'নতুন ক্যাটাগরি যোগ করা হয়েছে।'
          : 'Category added to Firestore.',
        'success'
      );
      setForm(EMPTY_FORM);
      setFormOpen(false);
      await onChanged();
    } catch (err) {
      showToast(
        toCustomerSafeError(err, lang, 'ক্যাটাগরি সংরক্ষণ করা যায়নি।', 'Failed to save category.'),
        'error'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleBulkSync = async () => {
    setSyncingAll(true);
    try {
      const count = await adminBulkSyncCategories(CATEGORY_CATALOG, persistedByIdOrSlug);
      if (count > 0) {
        showToast(
          lang === 'bn'
            ? `মোট ${count}টি নতুন ক্যাটাগরি Firestore-এ সিঙ্ক হয়েছে!`
            : `Synced ${count} new categories to Firestore.`,
          'success'
        );
      } else {
        showToast(
          lang === 'bn'
            ? 'সবগুলো ক্যাটাগরি আগে থেকেই Firestore-এ সংরক্ষিত আছে।'
            : 'All catalog categories are already synced to Firestore.',
          'info'
        );
      }
      await onChanged();
    } catch (err) {
      showToast(
        toCustomerSafeError(err, lang, 'সিঙ্ক করা যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।', 'Bulk sync failed.'),
        'error'
      );
    } finally {
      setSyncingAll(false);
    }
  };

  const handleQuickSave = async (cat: Category, patch: Partial<Category>, message: string) => {
    setBusyId(cat.id);
    try {
      await adminSaveCategory({
        id: cat.id,
        slug: cat.slug,
        name: cat.name,
        nameBn: cat.nameBn,
        description: cat.description,
        descriptionBn: cat.descriptionBn,
        bannerSubtitle: cat.bannerSubtitle,
        bannerSubtitleBn: cat.bannerSubtitleBn,
        parentGroup: cat.parentGroup,
        parentGroupBn: cat.parentGroupBn,
        subcategories: cat.subcategories,
        subcategoriesBn: cat.subcategoriesBn,
        imageUrl: cat.imageUrl,
        season: cat.season,
        displayOrder: cat.displayOrder,
        sourceSites: cat.sourceSites,
        trending: patch.trending !== undefined ? patch.trending : cat.trending,
        featured: patch.featured !== undefined ? patch.featured : cat.featured,
        isArchived: patch.isArchived !== undefined ? patch.isArchived : cat.isArchived,
        seoTitle: cat.seoTitle,
        seoDescription: cat.seoDescription,
      });
      showToast(message, 'success');
      await onChanged();
    } catch (err) {
      showToast(
        toCustomerSafeError(err, lang, 'আপডেট করা যায়নি।', 'Failed to update category.'),
        'error'
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (cat: Category) => {
    setBusyId(cat.id);
    try {
      await adminDeleteCategory(cat.id);
      setConfirmDeleteId(null);
      showToast(
        lang === 'bn' ? `${cat.name} Firestore থেকে মুছে ফেলা হয়েছে।` : `Deleted ${cat.name}.`,
        'info'
      );
      await onChanged();
    } catch (err) {
      showToast(
        toCustomerSafeError(err, lang, 'ক্যাটাগরি মুছে ফেলা যায়নি।', 'Failed to delete category.'),
        'error'
      );
    } finally {
      setBusyId(null);
    }
  };

  const filterTabs: Array<{ key: FilterTab; label: string; count: number }> = [
    { key: 'all', label: lang === 'bn' ? 'সবগুলো' : 'All', count: allCategories.length },
    {
      key: 'trending',
      label: lang === 'bn' ? 'ট্রেন্ডিং' : 'Trending',
      count: allCategories.filter((c) => !c.isArchived && c.trending).length,
    },
    {
      key: 'winter',
      label: lang === 'bn' ? 'উইন্টার / ২০২৭' : 'Winter / 2027',
      count: allCategories.filter((c) => !c.isArchived && (c.season === 'winter' || c.season === 'new-year')).length,
    },
    {
      key: 'unsynced',
      label: lang === 'bn' ? 'আনসিঙ্কড' : 'Unsynced',
      count: stats.unsynced,
    },
    {
      key: 'archived',
      label: lang === 'bn' ? 'আর্কাইভড' : 'Archived',
      count: allCategories.filter((c) => c.isArchived).length,
    },
  ];

  return (
    <div className="space-y-5">
      {/* KPI strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-white rounded-2xl border border-[#E2E8F0] p-4">
          <p className="text-xs font-medium text-[#64748B]">
            {lang === 'bn' ? 'মোট ক্যাটাগরি' : 'Total Categories'}
          </p>
          <p className="font-display text-2xl font-extrabold text-[#0F172A] mt-1 tabular-nums">
            {stats.total}
          </p>
        </div>
        <div className="bg-white rounded-2xl border border-[#E2E8F0] p-4">
          <p className="text-xs font-medium text-[#64748B]">
            {lang === 'bn' ? 'Firestore-এ সংরক্ষিত' : 'Saved in Firestore'}
          </p>
          <p className="font-display text-2xl font-extrabold text-[#059669] mt-1 tabular-nums">
            {stats.saved}
          </p>
        </div>
        <div className="bg-white rounded-2xl border border-[#E2E8F0] p-4">
          <p className="text-xs font-medium text-[#64748B]">
            {lang === 'bn' ? 'ট্রেন্ডিং / উইন্টার / নিউ ইয়ার' : 'Trending / Winter / New Year'}
          </p>
          <p className="font-display text-2xl font-extrabold text-[#1D4ED8] mt-1 tabular-nums">
            {stats.winterTrending}
          </p>
        </div>
        <div className="bg-white rounded-2xl border border-[#E2E8F0] p-4">
          <p className="text-xs font-medium text-[#64748B]">
            {lang === 'bn' ? 'সিঙ্ক বাকি আছে' : 'Pending Firestore Sync'}
          </p>
          <p
            className={`font-display text-2xl font-extrabold mt-1 tabular-nums ${
              stats.unsynced > 0 ? 'text-[#B45309]' : 'text-[#059669]'
            }`}
          >
            {stats.unsynced}
          </p>
        </div>
      </div>

      {/* Action toolbar */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold text-[#0F172A]">
              {lang === 'bn' ? 'ক্যাটাগরি ও সিজনাল প্রায়োরিটি ম্যানেজমেন্ট' : 'Category & Seasonal Priority Manager'}
            </h2>
            <p className="text-xs text-[#64748B] mt-0.5">
              {lang === 'bn'
                ? 'বাংলা ও ইংরেজি নাম, ছবি, ডেসক্রিপশন, ডিসপ্লে অর্ডার ও ট্রেন্ডিং স্ট্যাটাস এখান থেকে নিয়ন্ত্রণ করুন।'
                : 'Manage bilingual titles, images, descriptions, display order, and Winter 2026 / New Year 2027 priority.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {stats.unsynced > 0 && (
              <button
                type="button"
                disabled={syncingAll}
                onClick={() => void handleBulkSync()}
                className="inline-flex items-center gap-2 h-10 px-4 rounded-lg bg-[#059669] hover:bg-[#047857] text-white text-xs font-bold disabled:opacity-60 cursor-pointer"
              >
                {syncingAll ? <Loader2 className="w-4 h-4 animate-spin" /> : <CloudUpload className="w-4 h-4" />}
                <span>
                  {lang === 'bn'
                    ? `${stats.unsynced}টি নতুন ক্যাটাগরি Firestore-এ সিঙ্ক করুন`
                    : `Sync ${stats.unsynced} Missing to Firestore`}
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={openNewForm}
              className="inline-flex items-center gap-1.5 h-10 px-4 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-bold cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{lang === 'bn' ? 'নতুন ক্যাটাগরি' : 'Add Category'}</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-4 h-4 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              placeholder={lang === 'bn' ? 'নাম, বাংলা নাম বা স্লাগ দিয়ে খুঁজুন...' : 'Search name, Bengali title, or slug...'}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full h-9 pl-9 pr-3 rounded-lg border border-[#CBD5E1] text-xs"
            />
          </div>
          <div className="flex flex-wrap sm:flex-nowrap items-center gap-1.5 sm:overflow-x-auto no-scrollbar">
            {filterTabs.map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => setFilter(t.key)}
                className={`h-8 px-3 rounded-lg text-xs font-semibold whitespace-nowrap border transition-colors cursor-pointer ${
                  filter === t.key
                    ? 'bg-[#0B192C] border-[#0B192C] text-white'
                    : 'bg-white border-[#CBD5E1] text-[#334155] hover:border-[#0B5FD7]'
                }`}
              >
                {t.label} <span className="tabular-nums opacity-75">({t.count})</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Add/Edit Form */}
      {formOpen && (
        <form onSubmit={handleSave} className="bg-white rounded-2xl border border-[#BFDBFE] p-6 space-y-5 shadow-sm">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#F1F5F9]">
            <h3 className="font-display text-base font-bold text-[#0F172A]">
              {form.id
                ? lang === 'bn'
                  ? `ক্যাটাগরি এডিট: ${form.name}`
                  : `Edit Category: ${form.name}`
                : lang === 'bn'
                ? 'নতুন ক্যাটাগরি যোগ করুন'
                : 'Create New Category'}
            </h3>
            <button
              type="button"
              onClick={() => {
                setFormOpen(false);
                setForm(EMPTY_FORM);
              }}
              className="p-1.5 rounded-lg text-[#64748B] hover:bg-[#F1F5F9] cursor-pointer"
              aria-label="Close form"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-sm">
              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">English Name *</label>
                <input
                  required
                  value={form.name}
                  onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                  placeholder="e.g. Winter Fashion & Warm Wear"
                  className="w-full h-10 px-3 rounded-lg border border-[#CBD5E1]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">বাংলা নাম (Bengali Name)</label>
                <input
                  value={form.nameBn}
                  onChange={(e) => setForm((p) => ({ ...p, nameBn: e.target.value }))}
                  placeholder="যেমন: উইন্টার ফ্যাশন ও শীতবস্ত্র"
                  className="w-full h-10 px-3 rounded-lg border border-[#CBD5E1]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">Slug</label>
                <input
                  value={form.slug}
                  disabled={Boolean(form.id)}
                  onChange={(e) => setForm((p) => ({ ...p, slug: e.target.value }))}
                  placeholder="auto-generated-from-name"
                  className="w-full h-10 px-3 rounded-lg border border-[#CBD5E1] disabled:bg-[#F8FAFC] disabled:text-[#64748B]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">Parent Group</label>
                <select
                  value={form.parentGroup}
                  onChange={(e) => handleGroupChange(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-[#CBD5E1] bg-white"
                >
                  {CATEGORY_PARENT_GROUPS.map((g) => (
                    <option key={g.value} value={g.value}>
                      {lang === 'bn' ? `${g.labelBn} (${g.value})` : g.labelEn}
                    </option>
                  ))}
                  {!CATEGORY_PARENT_GROUPS.some((g) => g.value === form.parentGroup) && (
                    <option value={form.parentGroup}>{form.parentGroup}</option>
                  )}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">Season Priority</label>
                <select
                  value={form.season}
                  onChange={(e) => setForm((p) => ({ ...p, season: e.target.value as CategorySeason }))}
                  className="w-full h-10 px-3 rounded-lg border border-[#CBD5E1] bg-white"
                >
                  {SEASON_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {lang === 'bn' ? opt.labelBn : opt.labelEn}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">
                  Display Order (1 = First)
                </label>
                <input
                  type="number"
                  min={1}
                  max={999}
                  value={form.displayOrder}
                  onChange={(e) => setForm((p) => ({ ...p, displayOrder: e.target.value }))}
                  className="w-full h-10 px-3 rounded-lg border border-[#CBD5E1] tabular-nums"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-[#334155] mb-1">Description (English)</label>
                <textarea
                  rows={2}
                  value={form.description}
                  onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
                  placeholder="Shown on the All Categories page card"
                  className="w-full px-3 py-2 rounded-lg border border-[#CBD5E1] text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-[#334155] mb-1">বিবরণ (বাংলা Description)</label>
                <textarea
                  rows={2}
                  value={form.descriptionBn}
                  onChange={(e) => setForm((p) => ({ ...p, descriptionBn: e.target.value }))}
                  placeholder="সকল ক্যাটাগরি পেজে কার্ডের নিচে দেখাবে"
                  className="w-full px-3 py-2 rounded-lg border border-[#CBD5E1] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">
                  Subcategories EN (comma-separated)
                </label>
                <input
                  value={form.subcategories}
                  onChange={(e) => setForm((p) => ({ ...p, subcategories: e.target.value }))}
                  placeholder="Hoodies, Jackets, Shawls"
                  className="w-full h-10 px-3 rounded-lg border border-[#CBD5E1]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">
                  সাব-ক্যাটাগরি বাংলা (comma-separated)
                </label>
                <input
                  value={form.subcategoriesBn}
                  onChange={(e) => setForm((p) => ({ ...p, subcategoriesBn: e.target.value }))}
                  placeholder="হুডি, জ্যাকেট, শাল"
                  className="w-full h-10 px-3 rounded-lg border border-[#CBD5E1]"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-[#334155] mb-1">Category Image URL</label>
                <div className="flex items-center gap-2">
                  <input
                    value={form.imageUrl}
                    onChange={(e) => setForm((p) => ({ ...p, imageUrl: e.target.value }))}
                    placeholder="https://... or /assets/..."
                    className="flex-1 h-10 px-3 rounded-lg border border-[#CBD5E1]"
                  />
                  <ImageUploadButton
                    compact
                    folder="categories"
                    onUploaded={(url) => {
                      setForm((p) => ({ ...p, imageUrl: url }));
                      showToast(lang === 'bn' ? 'ছবি আপলোড হয়েছে।' : 'Image uploaded.', 'success');
                    }}
                    onError={(msg) => showToast(msg, 'error')}
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">SEO Title (optional)</label>
                <input
                  value={form.seoTitle}
                  onChange={(e) => setForm((p) => ({ ...p, seoTitle: e.target.value }))}
                  placeholder="Optional override"
                  className="w-full h-10 px-3 rounded-lg border border-[#CBD5E1]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">SEO Description (optional)</label>
                <input
                  value={form.seoDescription}
                  onChange={(e) => setForm((p) => ({ ...p, seoDescription: e.target.value }))}
                  placeholder="Optional override"
                  className="w-full h-10 px-3 rounded-lg border border-[#CBD5E1]"
                />
              </div>
              <div className="sm:col-span-2 flex flex-wrap items-center gap-5 pt-1">
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#334155] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.trending}
                    onChange={(e) => setForm((p) => ({ ...p, trending: e.target.checked }))}
                    className="accent-[#1D4ED8]"
                  />
                  <span>{lang === 'bn' ? 'ট্রেন্ডিং হিসেবে সামনে দেখাবে' : 'Trending (front spotlight)'}</span>
                </label>
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#334155] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.featured}
                    onChange={(e) => setForm((p) => ({ ...p, featured: e.target.checked }))}
                    className="accent-[#1D4ED8]"
                  />
                  <span>{lang === 'bn' ? 'ফিচার্ড' : 'Featured'}</span>
                </label>
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#334155] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.isArchived}
                    onChange={(e) => setForm((p) => ({ ...p, isArchived: e.target.checked }))}
                    className="accent-[#DC2626]"
                  />
                  <span>{lang === 'bn' ? 'আর্কাইভ (স্টোরফ্রন্টে লুকাবে)' : 'Archived (hidden from storefront)'}</span>
                </label>
              </div>
            </div>

            {/* Live Card Preview */}
            <div className="space-y-2">
              <p className="text-xs font-semibold text-[#64748B]">
                {lang === 'bn' ? 'লাইভ কার্ড প্রিভিউ' : 'Live Card Preview'}
              </p>
              <div className="bg-white rounded-2xl border border-[#E2E8F0] overflow-hidden shadow-sm">
                <div className="aspect-[4/3] w-full overflow-hidden">
                  <CategoryVisual
                    slug={form.slug || slugifyText(form.name || 'category')}
                    title={(lang === 'bn' && form.nameBn) || form.name || 'Category Title'}
                    imageUrl={form.imageUrl}
                    parentGroup={(lang === 'bn' && form.parentGroupBn) || form.parentGroup}
                    className="w-full h-full"
                  />
                </div>
                <div className="p-4">
                  <p className="text-[11px] text-[#64748B] mb-1">
                    {(lang === 'bn' && form.parentGroupBn) || form.parentGroup} · {getSeasonLabel(form.season, lang)}
                  </p>
                  <p className="font-display text-base font-bold text-[#0F172A]">
                    {(lang === 'bn' && form.nameBn) || form.name || 'Category Name'}
                  </p>
                  <p className="text-xs text-[#475569] mt-1 line-clamp-2">
                    {(lang === 'bn' && form.descriptionBn) || form.description || 'Category description appears here.'}
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-[#F1F5F9]">
            <button
              type="button"
              onClick={() => {
                setFormOpen(false);
                setForm(EMPTY_FORM);
              }}
              className="h-10 px-4 rounded-lg border border-[#CBD5E1] text-xs font-semibold text-[#334155] cursor-pointer"
            >
              {lang === 'bn' ? 'বাতিল' : 'Cancel'}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 h-10 px-5 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-bold disabled:opacity-60 cursor-pointer"
            >
              {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{form.id ? (lang === 'bn' ? 'আপডেট করুন' : 'Update Category') : lang === 'bn' ? 'সংরক্ষণ করুন' : 'Save Category'}</span>
            </button>
          </div>
        </form>
      )}

      {/* Category rows */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] divide-y divide-[#F1F5F9]">
        {filtered.length === 0 ? (
          <div className="p-10 text-center text-sm text-[#64748B]">
            {lang === 'bn' ? 'কোনো ক্যাটাগরি পাওয়া যায়নি।' : 'No categories match your filter.'}
          </div>
        ) : (
          filtered.map((cat) => {
            const productCount = products.filter((p) => p.categorySlug === cat.slug).length;
            const synced = isPersisted(cat);
            const busy = busyId === cat.id;
            return (
              <div key={cat.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-3.5 min-w-0">
                  <div className="w-16 h-12 rounded-lg overflow-hidden border border-[#E2E8F0] shrink-0">
                    <CategoryVisual
                      slug={cat.slug}
                      title={getCategoryTitle(cat, lang)}
                      imageUrl={cat.imageUrl}
                      parentGroup={getCategoryGroup(cat, lang)}
                      compact
                      className="w-full h-full"
                    />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center flex-wrap gap-2">
                      <span className="text-[11px] font-bold text-[#64748B] tabular-nums">
                        #{cat.displayOrder ?? 99}
                      </span>
                      <p className="font-semibold text-sm text-[#0F172A] truncate">
                        {cat.name}
                        {cat.nameBn && (
                          <span className="text-[#475569] font-normal ml-1.5">({cat.nameBn})</span>
                        )}
                      </p>
                    </div>
                    <p className="text-xs text-[#64748B] mt-0.5 line-clamp-1">
                      {getCategoryDescription(cat, lang)}
                    </p>
                    <p className="text-[11px] text-[#64748B] mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span>{getCategoryGroup(cat, lang)}</span>
                      <span aria-hidden="true">·</span>
                      <span>/{cat.slug}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">
                        {productCount} {lang === 'bn' ? 'টি পণ্য' : 'items'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className={cat.season === 'winter' || cat.season === 'new-year' ? 'text-[#1D4ED8] font-semibold' : ''}>
                        {getSeasonLabel(cat.season, lang)}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className={synced ? 'text-[#059669] font-semibold' : 'text-[#B45309] font-semibold'}>
                        {synced ? (lang === 'bn' ? 'সিঙ্কড' : 'Synced') : lang === 'bn' ? 'আনসিঙ্কড' : 'Unsynced'}
                      </span>
                      {cat.isArchived && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-[#DC2626] font-semibold">
                            {lang === 'bn' ? 'আর্কাইভড' : 'Archived'}
                          </span>
                        </>
                      )}
                    </p>
                  </div>
                </div>

                <div className="flex items-center flex-wrap gap-1.5 shrink-0">
                  {!synced && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        void handleQuickSave(
                          cat,
                          {},
                          lang === 'bn' ? `${cat.nameBn || cat.name} Firestore-এ সংরক্ষিত হয়েছে।` : `Synced ${cat.name} to Firestore.`
                        )
                      }
                      className="h-8 px-2.5 rounded-lg bg-[#ECFDF5] border border-[#A7F3D0] text-[#047857] text-[11px] font-bold hover:bg-[#D1FAE5] disabled:opacity-50 cursor-pointer"
                    >
                      {lang === 'bn' ? 'সিঙ্ক করুন' : 'Sync'}
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={busy}
                    title={cat.trending ? 'Remove trending' : 'Mark trending'}
                    onClick={() =>
                      void handleQuickSave(
                        cat,
                        { trending: !cat.trending },
                        cat.trending ? 'Removed from trending.' : 'Marked as trending.'
                      )
                    }
                    className={`p-2 rounded-lg border transition-colors disabled:opacity-50 cursor-pointer ${
                      cat.trending
                        ? 'bg-[#EFF6FF] border-[#93C5FD] text-[#1D4ED8]'
                        : 'border-[#E2E8F0] text-[#64748B] hover:border-[#93C5FD]'
                    }`}
                  >
                    {cat.season === 'winter' ? <Snowflake className="w-3.5 h-3.5" /> : <Flame className="w-3.5 h-3.5" />}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    title={cat.featured ? 'Unfeature' : 'Feature'}
                    onClick={() =>
                      void handleQuickSave(
                        cat,
                        { featured: !cat.featured },
                        cat.featured ? 'Removed featured flag.' : 'Marked as featured.'
                      )
                    }
                    className={`p-2 rounded-lg border transition-colors disabled:opacity-50 cursor-pointer ${
                      cat.featured
                        ? 'bg-[#FFFBEB] border-[#FCD34D] text-[#B45309]'
                        : 'border-[#E2E8F0] text-[#64748B] hover:border-[#FCD34D]'
                    }`}
                  >
                    <Star className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    title={cat.isArchived ? 'Restore category' : 'Archive category'}
                    onClick={() =>
                      void handleQuickSave(
                        cat,
                        { isArchived: !cat.isArchived },
                        cat.isArchived ? 'Category restored.' : 'Category archived.'
                      )
                    }
                    className="p-2 rounded-lg border border-[#E2E8F0] text-[#64748B] hover:text-[#0F172A] disabled:opacity-50 cursor-pointer"
                  >
                    {cat.isArchived ? <ArchiveRestore className="w-3.5 h-3.5" /> : <Archive className="w-3.5 h-3.5" />}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => openEditForm(cat)}
                    aria-label={`Edit ${cat.name}`}
                    className="p-2 rounded-lg border border-[#E2E8F0] text-[#1D4ED8] hover:bg-[#EFF6FF] disabled:opacity-50 cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  {synced && (
                    confirmDeleteId === cat.id ? (
                      <span className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleDelete(cat)}
                          className="h-8 px-2.5 rounded-lg bg-[#DC2626] text-white text-[11px] font-bold cursor-pointer"
                        >
                          {lang === 'bn' ? 'নিশ্চিত' : 'Confirm'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="h-8 px-2 rounded-lg border border-[#CBD5E1] text-[11px] font-semibold cursor-pointer"
                        >
                          {lang === 'bn' ? 'না' : 'Cancel'}
                        </button>
                      </span>
                    ) : (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => setConfirmDeleteId(cat.id)}
                        aria-label={`Delete ${cat.name}`}
                        className="p-2 rounded-lg border border-[#E2E8F0] text-[#94A3B8] hover:text-[#DC2626] disabled:opacity-50 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
