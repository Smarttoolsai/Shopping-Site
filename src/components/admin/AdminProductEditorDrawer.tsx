import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Bot,
  ExternalLink,
  Link2,
  Loader2,
  Play,
  Plus,
  Sparkles,
  Trash2,
  Video,
  X,
} from 'lucide-react';
import { ImageUploadButton } from './ImageUploadButton';
import { ProductEditorAiChat } from './ProductEditorAiChat';
import { AdminProductSeoFields } from '../AdminProductSeoFields';
import { isValidCanonicalOverride, validateSeoSlug } from '../../utils/seo';
import {
  calculateProductProfitPreviewPaisa,
  findDuplicateSkus,
  validateProductForPublish,
} from '../../utils/productValidation';
import { formatPaisaAsBDT } from '../../utils/money';
import { isValidImageUrl } from '../../utils/validation';
import { isValidSafeHttpsUrl, parseProductVideoUrl } from '../../utils/productMedia';
import { toCustomerSafeError } from '../../utils/authErrors';
import { adminSaveProduct } from '../../utils/firestoreDb';
import {
  suggestProductCategory,
  type AutoCategoryResult,
} from '../../utils/autoCategorizer';
import {
  generateSingleAiProductDraft,
} from '../../utils/aiProductDraftClient';
import {
  DEFAULT_MARGIN_TYPE,
  DEFAULT_MARGIN_VALUE,
  hasSizeVariant,
  isSizeRequiredCategory,
  normalizeSeoTags,
} from '../../utils/aiDraftPricing';
import type { AssistantProductSnapshot } from '../../types/aiAssistant';
import type {
  AdminProduct,
  Category,
  PricingMarginType,
  PublicProduct,
} from '../../types/commerce';

const PRODUCT_TAGS = ['featured', 'bestseller', 'new', 'deal', 'recommended'] as const;

const ADULT_QUICK_SIZES = ['XS', 'S', 'M', 'L', 'XL', 'XXL', 'XXXL', 'Free Size'] as const;
const KIDS_QUICK_SIZES = [
  '0-6M',
  '6-12M',
  '1-2Y',
  '2-3Y',
  '3-4Y',
  '4-5Y',
  '5-6Y',
  '6-7Y',
  '7-8Y',
  '8-10Y',
  '10-12Y',
  '12-14Y',
] as const;

type EditorSection = 'basics' | 'images' | 'details' | 'seo' | 'ai';

type ErrorTarget = 'basics' | 'images' | 'details' | 'variants' | 'seo';

function detectPublishErrorTarget(err: string): ErrorTarget {
  const lower = err.toLowerCase();
  if (lower.includes('size variant') || lower.includes('variant')) return 'variants';
  if (lower.includes('description')) return 'details';
  if (lower.includes('image') || lower.includes('url')) return 'images';
  if (lower.includes('slug') || lower.includes('canonical')) return 'seo';
  return 'basics';
}

function localizePublishError(err: string, isBn: boolean): string {
  if (!isBn) return err;
  const lower = err.toLowerCase();
  if (lower.includes('requires at least one size variant')) {
    return 'এই ক্যাটাগরিতে পণ্য Live করার জন্য অন্তত ১টি সাইজ (Size) যোগ করা জরুরি। নিচের বাটন থেকে এক ক্লিকে আসল সাইজ বেছে নিন।';
  }
  if (lower.includes('meaningful product description')) {
    return 'পাবলিশ করার আগে অন্তত ১০ অক্ষরের পণ্যের বিবরণ লিখুন।';
  }
  if (lower.includes('at least 1 valid product image')) {
    return 'পাবলিশ করার আগে অন্তত ১টি সঠিক পণ্যের ছবি আপলোড বা লিংক করুন।';
  }
  if (lower.includes('maximum 6 images')) {
    return 'একটি পণ্যে সর্বোচ্চ ৬টি ছবি দেওয়া যাবে।';
  }
  if (lower.includes('product name must be')) {
    return 'পণ্যের নাম ২ থেকে ১৮০ অক্ষরের মধ্যে হতে হবে।';
  }
  if (lower.includes('selling price must be')) {
    return 'বিক্রয় মূল্য অবশ্যই ০-এর বেশি হতে হবে।';
  }
  if (lower.includes('compare-at')) {
    return 'আগের মূল্য (Original Price) বিক্রয় মূল্যের চেয়ে কম হতে পারবে না।';
  }
  if (lower.includes('stock quantity')) {
    return 'স্টক সংখ্যা অবশ্যই ০ বা তার বেশি পূর্ণসংখ্যা হতে হবে।';
  }
  if (lower.includes('select a product category')) {
    return 'পাবলিশ করার আগে একটি ক্যাটাগরি নির্বাচন করুন।';
  }
  if (lower.includes('all variants must have a label')) {
    return 'সব ভ্যারিয়েন্টের একটি নাম (Label) দিন।';
  }
  if (lower.includes('duplicate sku')) {
    return 'এই SKU কোডটি অন্য একটি পণ্যে আগেই ব্যবহার করা হয়েছে। নতুন SKU দিন।';
  }
  return err;
}

function makeVariantId(type: 'size' | 'color' | 'edition', label: string, existingIds: Set<string>): string {
  const base = `${type}-${label.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'item'}`.slice(0, 44);
  if (!existingIds.has(base)) return base;
  let i = 2;
  while (existingIds.has(`${base}-${i}`)) i++;
  return `${base}-${i}`;
}

type ProductVariantDraft = {
  id: string;
  type: 'color' | 'size' | 'edition';
  label: string;
  value: string;
  hex?: string;
};

type ProductImageDraft = {
  url: string;
  alt: string;
};

type ProductSpecDraft = {
  label: string;
  value: string;
};

interface ProductFormState {
  id: string;
  name: string;
  nameBn: string;
  sku: string;
  brand: string;
  subcategory: string;
  categorySlug: string;
  sellingPrice: string;
  originalPrice: string;
  supplierCost: string;
  applicableExpenses: string;
  supplierSku: string;
  supplierSource: string;
  stock: string;
  description: string;
  descriptionBn: string;
  images: ProductImageDraft[];
  features: string[];
  specs: ProductSpecDraft[];
  variants: ProductVariantDraft[];
  deliveryEstimateDhaka: string;
  deliveryEstimateOutside: string;
  returnWindowDays: string;
  tags: string[];
  seoTagsText: string;
  status: 'draft' | 'active' | 'inactive' | 'out_of_stock' | 'archived';
  isArchived: boolean;
  slug: string;
  seoTitle: string;
  seoDescription: string;
  primaryImageAlt: string;
  canonicalUrlOverride: string;
  videoUrl: string;
  videoTitle: string;
  externalLinkUrl: string;
  externalLinkLabel: string;
}

function buildInitialForm(
  product: AdminProduct | null,
  mode: 'create' | 'edit' | 'duplicate',
  defaultCategorySlug: string
): ProductFormState {
  if (!product || mode === 'create') {
    return {
      id: '',
      name: '',
      nameBn: '',
      sku: '',
      brand: '',
      subcategory: '',
      categorySlug: defaultCategorySlug || 'lifestyle-products',
      sellingPrice: '',
      originalPrice: '',
      supplierCost: '',
      applicableExpenses: '0',
      supplierSku: '',
      supplierSource: 'manual',
      stock: '10',
      description: '',
      descriptionBn: '',
      images: [{ url: '', alt: '' }],
      features: [],
      specs: [],
      variants: [],
      deliveryEstimateDhaka: '1-2 working days',
      deliveryEstimateOutside: '3-5 working days',
      returnWindowDays: '7',
      tags: ['new'],
      seoTagsText: '',
      status: 'active',
      isArchived: false,
      slug: '',
      seoTitle: '',
      seoDescription: '',
      primaryImageAlt: '',
      canonicalUrlOverride: '',
      videoUrl: '',
      videoTitle: '',
      externalLinkUrl: '',
      externalLinkLabel: '',
    };
  }

  const gallery: ProductImageDraft[] =
    product.images && product.images.length > 0
      ? product.images.slice(0, 6).map((img) => ({ url: img.url || '', alt: img.alt || product.name }))
      : [{ url: '', alt: '' }];

  const isDup = mode === 'duplicate';
  return {
    id: isDup ? '' : product.id,
    name: isDup ? `${product.name} (Copy)` : product.name,
    nameBn: isDup ? '' : product.nameBn || '',
    sku: isDup ? (product.sku ? `${product.sku}-COPY` : '') : product.sku,
    brand: product.brand || '',
    subcategory: product.subcategory || '',
    categorySlug: product.categorySlug || defaultCategorySlug || 'lifestyle-products',
    sellingPrice: String(product.sellingPrice || ''),
    originalPrice: product.originalPrice ? String(product.originalPrice) : '',
    supplierCost: String(product.supplierCost || ''),
    applicableExpenses: String(product.applicableExpenses || 0),
    supplierSku: isDup ? '' : product.supplierSku || '',
    supplierSource: String(product.supplierSource || 'manual'),
    stock: String(product.stock ?? 0),
    description: product.description || '',
    descriptionBn: product.descriptionBn || '',
    images: gallery,
    features: Array.isArray(product.features) ? [...product.features] : [],
    specs: Array.isArray(product.specs)
      ? product.specs.map((s) => ({ label: s.label, value: s.value }))
      : [],
    variants: Array.isArray(product.variants)
      ? product.variants.map((v, idx) => ({
          id: v.id || `var-${idx + 1}`,
          type: v.type === 'size' || v.type === 'edition' ? v.type : 'color',
          label: v.label,
          value: v.value || v.label,
          hex: v.hex || '',
        }))
      : [],
    deliveryEstimateDhaka: product.deliveryEstimateDhaka || '',
    deliveryEstimateOutside: product.deliveryEstimateOutside || '',
    returnWindowDays: String(product.returnWindowDays ?? 7),
    tags: [...(product.tags || [])],
    seoTagsText: Array.isArray(product.seoTags) ? product.seoTags.join(', ') : '',
    status: isDup
      ? 'draft'
      : product.isArchived
      ? 'archived'
      : product.status || (product.stock <= 0 ? 'out_of_stock' : 'active'),
    isArchived: isDup ? false : Boolean(product.isArchived),
    slug: isDup ? '' : product.slug || '',
    seoTitle: isDup ? '' : product.seoTitle || '',
    seoDescription: isDup ? '' : product.seoDescription || '',
    primaryImageAlt: product.primaryImageAlt || '',
    canonicalUrlOverride: isDup ? '' : product.canonicalUrlOverride || '',
    videoUrl: product.videoUrl || '',
    videoTitle: product.videoTitle || '',
    externalLinkUrl: product.externalLinkUrl || '',
    externalLinkLabel: product.externalLinkLabel || '',
  };
}

interface AdminProductEditorDrawerProps {
  mode: 'create' | 'edit' | 'duplicate';
  product: AdminProduct | null;
  defaultCategorySlug?: string;
  categories: Category[];
  existingProducts: AdminProduct[];
  lang: 'en' | 'bn';
  onClose: () => void;
  onSaved: (savedId: string, created: boolean) => Promise<void>;
  onOpenLivePage?: (product: AdminProduct) => void;
  pricingMarginType?: PricingMarginType;
  pricingMarginValue?: number;
  showToast: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

export const AdminProductEditorDrawer: React.FC<AdminProductEditorDrawerProps> = ({
  mode,
  product,
  defaultCategorySlug,
  categories,
  existingProducts,
  lang,
  onClose,
  onSaved,
  onOpenLivePage,
  pricingMarginType = DEFAULT_MARGIN_TYPE,
  pricingMarginValue = DEFAULT_MARGIN_VALUE,
  showToast,
}) => {
  const isBn = lang === 'bn';
  const [section, setSection] = useState<EditorSection>('basics');
  const [form, setForm] = useState<ProductFormState>(() =>
    buildInitialForm(product, mode, defaultCategorySlug || categories[0]?.slug || 'lifestyle-products')
  );
  const [busy, setBusy] = useState(false);
  const [categoryLockedManually, setCategoryLockedManually] = useState(
    () => mode !== 'create'
  );
  const [autoCatSuggestion, setAutoCatSuggestion] = useState<AutoCategoryResult | null>(null);
  const [uploadedFileUrl, setUploadedFileUrl] = useState('');
  const [aiBusy, setAiBusy] = useState(false);
  const [customSizeInput, setCustomSizeInput] = useState('');
  const [sizeGroupTab, setSizeGroupTab] = useState<'adult' | 'kids'>(() => {
    const combined = `${product?.name || ''} ${product?.categorySlug || ''} ${product?.subcategory || ''}`.toLowerCase();
    return /\b(kid|kids|boy|girl|baby|child|children|toddler|infant)\b/.test(combined) ? 'kids' : 'adult';
  });
  const [undoSnapshot, setUndoSnapshot] = useState<ProductFormState | null>(null);
  const [aiPreview, setAiPreview] = useState<{
    nameEn: string;
    nameBn: string;
    descriptionEn: string;
    descriptionBn: string;
    seoTitle: string;
    seoDescription: string;
    slug: string;
    seoTagsText: string;
    categorySlug: string;
    sellingPrice: string;
    spellingFixes: string[];
    warnings: string[];
  } | null>(null);

  useEffect(() => {
    setForm(
      buildInitialForm(
        product,
        mode,
        defaultCategorySlug || categories[0]?.slug || 'lifestyle-products'
      )
    );
    setCategoryLockedManually(mode !== 'create');
    setAutoCatSuggestion(null);
    setUploadedFileUrl('');
    setSection('basics');
  }, [product, mode, defaultCategorySlug, categories]);

  // Live auto-categorization while typing in create mode (unless user manually picked a category)
  useEffect(() => {
    const hasSignal = form.name.trim().length >= 3 || form.description.trim().length >= 10;
    if (!hasSignal) {
      setAutoCatSuggestion(null);
      return;
    }
    const result = suggestProductCategory({
      name: form.name,
      description: form.description,
      brand: form.brand,
      tags: form.tags,
      sourceSubcategory: form.subcategory,
      categories,
      fallbackSlug: defaultCategorySlug || categories[0]?.slug || 'lifestyle-products',
    });
    setAutoCatSuggestion(result);

    if (
      mode === 'create' &&
      !categoryLockedManually &&
      result.matchedSource !== 'fallback' &&
      result.confidence !== 'none'
    ) {
      setForm((prev) => {
        const nextSub = prev.subcategory.trim() ? prev.subcategory : result.subcategory || '';
        if (prev.categorySlug === result.categorySlug && prev.subcategory === nextSub) {
          return prev;
        }
        return {
          ...prev,
          categorySlug: result.categorySlug,
          subcategory: nextSub,
        };
      });
    }
  }, [
    form.name,
    form.description,
    form.brand,
    form.tags,
    form.subcategory,
    categories,
    defaultCategorySlug,
    mode,
    categoryLockedManually,
  ]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [busy, onClose]);

  const invalidGalleryUrls = form.images.some(
    (img) => img.url.trim() !== '' && !isValidImageUrl(img.url)
  );
  const prodImageUrlValid = !invalidGalleryUrls;
  const videoUrlValid = !form.videoUrl.trim() || isValidSafeHttpsUrl(form.videoUrl);
  const externalLinkUrlValid =
    !form.externalLinkUrl.trim() || isValidSafeHttpsUrl(form.externalLinkUrl);
  const parsedVideoPreview = form.videoUrl.trim() ? parseProductVideoUrl(form.videoUrl) : null;

  const profitPreview = calculateProductProfitPreviewPaisa({
    sellingPriceBdt: Number(form.sellingPrice || 0),
    originalPriceBdt: form.originalPrice ? Number(form.originalPrice) : null,
    supplierCostBdt: form.supplierCost ? Number(form.supplierCost) : null,
    applicableExpensesBdt: form.applicableExpenses ? Number(form.applicableExpenses) : 0,
  });

  const validCategorySlugs = categories.filter((c) => !c.isArchived && c.slug !== 'ebooks').map((c) => c.slug);
  const selectedCategory = categories.find((c) => c.slug === form.categorySlug);

  const publishCheck = validateProductForPublish(
    {
      id: form.id || undefined,
      name: form.name,
      sku: form.sku || undefined,
      categorySlug: form.categorySlug,
      categoryName: selectedCategory?.name,
      sellingPrice: Number(form.sellingPrice || 0),
      originalPrice: form.originalPrice ? Number(form.originalPrice) : undefined,
      supplierCost: Number(form.supplierCost || 0),
      applicableExpenses: Number(form.applicableExpenses || 0),
      stock: Number(form.stock || 0),
      description: form.description,
      images: form.images.filter((i) => i.url.trim()),
      variants: form.variants,
      status: form.isArchived ? 'archived' : form.status,
      isArchived: form.isArchived,
    },
    existingProducts,
    {
      excludeProductId: form.id || undefined,
      requireImageForPublish: true,
      validCategorySlugs,
      requireSizesForApparel: true,
    }
  );

  const duplicateSkus = findDuplicateSkus(existingProducts);
  const needsSizeVariant =
    isSizeRequiredCategory(form.categorySlug, selectedCategory?.name) &&
    !hasSizeVariant(form.variants);

  const jumpToTarget = (target: ErrorTarget) => {
    if (target === 'variants') {
      setSection('details');
      window.setTimeout(() => {
        document.getElementById('editor-variants-section')?.scrollIntoView({
          behavior: 'smooth',
          block: 'center',
        });
      }, 60);
      return;
    }
    setSection(target);
  };

  const toggleQuickSize = (rawLabel: string) => {
    const label = rawLabel.trim();
    if (!label) return;
    setForm((prev) => {
      const existingIdx = prev.variants.findIndex(
        (v) => v.type === 'size' && v.label.trim().toLowerCase() === label.toLowerCase()
      );
      if (existingIdx !== -1) {
        return {
          ...prev,
          variants: prev.variants.filter((_, i) => i !== existingIdx),
        };
      }
      if (prev.variants.length >= 16) {
        showToast(
          isBn ? 'সর্বোচ্চ ১৬টি ভ্যারিয়েন্ট যোগ করা যাবে।' : 'Maximum 16 variants allowed.',
          'error'
        );
        return prev;
      }
      const idSet = new Set(prev.variants.map((v) => v.id));
      const newId = makeVariantId('size', label, idSet);
      return {
        ...prev,
        variants: [
          ...prev.variants,
          { id: newId, type: 'size', label, value: label, hex: '' },
        ],
      };
    });
  };

  const handleAddCustomSize = () => {
    const raw = customSizeInput.trim();
    if (!raw) return;
    const parts = raw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (parts.length === 0) return;
    setForm((prev) => {
      const next = [...prev.variants];
      const idSet = new Set(next.map((v) => v.id));
      for (const label of parts) {
        if (next.length >= 16) break;
        const already = next.some(
          (v) => v.type === 'size' && v.label.trim().toLowerCase() === label.toLowerCase()
        );
        if (already) continue;
        next.push({
          id: makeVariantId('size', label, idSet),
          type: 'size',
          label: label.slice(0, 40),
          value: label.slice(0, 40),
          hex: '',
        });
        idSet.add(next[next.length - 1].id);
      }
      return { ...prev, variants: next };
    });
    setCustomSizeInput('');
  };

  const currentFocusedSnapshot: AssistantProductSnapshot = {
    id: form.id || 'new-product-draft',
    name: form.name.trim(),
    ...(form.nameBn.trim() ? { nameBn: form.nameBn.trim() } : {}),
    ...(form.sku.trim() ? { sku: form.sku.trim() } : {}),
    ...(form.slug.trim() ? { slug: form.slug.trim() } : {}),
    ...(form.brand.trim() ? { brand: form.brand.trim() } : {}),
    ...(form.subcategory.trim() ? { subcategory: form.subcategory.trim() } : {}),
    categorySlug: form.categorySlug,
    categoryName: selectedCategory?.name || form.categorySlug,
    sellingPrice: Number(form.sellingPrice || 0),
    ...(form.originalPrice ? { originalPrice: Number(form.originalPrice) } : {}),
    supplierCost: Number(form.supplierCost || 0),
    applicableExpenses: Number(form.applicableExpenses || 0),
    stock: Number(form.stock || 0),
    description: form.description,
    ...(form.descriptionBn.trim() ? { descriptionBn: form.descriptionBn.trim() } : {}),
    images: form.images
      .filter((i) => i.url.trim())
      .map((i) => ({ url: i.url.trim(), alt: i.alt.trim() || form.name.trim() })),
    features: form.features.map((f) => f.trim()).filter(Boolean),
    specs: form.specs.filter((s) => s.label.trim() && s.value.trim()),
    variants: form.variants.filter((v) => v.label.trim()),
    ...(form.deliveryEstimateDhaka.trim()
      ? { deliveryEstimateDhaka: form.deliveryEstimateDhaka.trim() }
      : {}),
    ...(form.deliveryEstimateOutside.trim()
      ? { deliveryEstimateOutside: form.deliveryEstimateOutside.trim() }
      : {}),
    ...(form.returnWindowDays.trim()
      ? { returnWindowDays: Number(form.returnWindowDays) }
      : {}),
    tags: form.tags as PublicProduct['tags'],
    seoTags: normalizeSeoTags(form.seoTagsText),
    status: form.isArchived ? 'archived' : form.status,
    isArchived: form.isArchived,
    ...(form.seoTitle.trim() ? { seoTitle: form.seoTitle.trim() } : {}),
    ...(form.seoDescription.trim() ? { seoDescription: form.seoDescription.trim() } : {}),
    ...(form.canonicalUrlOverride.trim()
      ? { canonicalUrlOverride: form.canonicalUrlOverride.trim() }
      : {}),
    ...(form.primaryImageAlt.trim() ? { primaryImageAlt: form.primaryImageAlt.trim() } : {}),
    ...(form.videoUrl.trim() ? { videoUrl: form.videoUrl.trim() } : {}),
    ...(form.videoTitle.trim() ? { videoTitle: form.videoTitle.trim() } : {}),
    ...(form.externalLinkUrl.trim() ? { externalLinkUrl: form.externalLinkUrl.trim() } : {}),
    ...(form.externalLinkLabel.trim() ? { externalLinkLabel: form.externalLinkLabel.trim() } : {}),
    ...(form.supplierSku.trim() ? { supplierSku: form.supplierSku.trim() } : {}),
    ...(form.supplierSource ? { supplierSource: form.supplierSource } : {}),
  };

  const applyChatSnapshot = (
    snap: AssistantProductSnapshot,
    options?: { saveLive?: boolean }
  ) => {
    setUndoSnapshot(form);
    const nextForm: ProductFormState = {
      ...form,
      name: snap.name || form.name,
      nameBn: snap.nameBn ?? form.nameBn,
      sku: snap.sku ?? form.sku,
      slug: snap.slug ?? form.slug,
      brand: snap.brand ?? form.brand,
      subcategory: snap.subcategory ?? form.subcategory,
      categorySlug: snap.categorySlug || form.categorySlug,
      sellingPrice: snap.sellingPrice > 0 ? String(snap.sellingPrice) : form.sellingPrice,
      originalPrice:
        typeof snap.originalPrice === 'number' && snap.originalPrice > 0
          ? String(snap.originalPrice)
          : snap.originalPrice === undefined
          ? ''
          : form.originalPrice,
      supplierCost:
        typeof snap.supplierCost === 'number' ? String(snap.supplierCost) : form.supplierCost,
      applicableExpenses:
        typeof snap.applicableExpenses === 'number'
          ? String(snap.applicableExpenses)
          : form.applicableExpenses,
      stock: typeof snap.stock === 'number' ? String(snap.stock) : form.stock,
      description: snap.description ?? form.description,
      descriptionBn: snap.descriptionBn ?? form.descriptionBn,
      images:
        Array.isArray(snap.images) && snap.images.length > 0
          ? snap.images.slice(0, 6).map((img) => ({
              url: img.url || '',
              alt: img.alt || snap.name || form.name,
            }))
          : form.images,
      features: Array.isArray(snap.features) ? [...snap.features] : form.features,
      specs: Array.isArray(snap.specs)
        ? snap.specs.map((s) => ({ label: s.label, value: s.value }))
        : form.specs,
      variants: Array.isArray(snap.variants)
        ? snap.variants.map((v, idx) => ({
            id: v.id || `var-${idx + 1}`,
            type: v.type === 'size' || v.type === 'edition' ? v.type : 'color',
            label: v.label,
            value: v.value || v.label,
            hex: v.hex || '',
          }))
        : form.variants,
      deliveryEstimateDhaka: snap.deliveryEstimateDhaka ?? form.deliveryEstimateDhaka,
      deliveryEstimateOutside: snap.deliveryEstimateOutside ?? form.deliveryEstimateOutside,
      returnWindowDays:
        typeof snap.returnWindowDays === 'number'
          ? String(snap.returnWindowDays)
          : form.returnWindowDays,
      tags: Array.isArray(snap.tags) ? [...snap.tags] : form.tags,
      seoTagsText: Array.isArray(snap.seoTags) ? snap.seoTags.join(', ') : form.seoTagsText,
      seoTitle: snap.seoTitle ?? form.seoTitle,
      seoDescription: snap.seoDescription ?? form.seoDescription,
      primaryImageAlt: snap.primaryImageAlt ?? form.primaryImageAlt,
      canonicalUrlOverride: snap.canonicalUrlOverride ?? form.canonicalUrlOverride,
      videoUrl: snap.videoUrl ?? form.videoUrl,
      videoTitle: snap.videoTitle ?? form.videoTitle,
      externalLinkUrl: snap.externalLinkUrl ?? form.externalLinkUrl,
      externalLinkLabel: snap.externalLinkLabel ?? form.externalLinkLabel,
    };
    setForm(nextForm);
    setCategoryLockedManually(true);
    if (options?.saveLive) {
      void handleSave('active', nextForm);
      return;
    }
    showToast(
      isBn
        ? 'AI পরিবর্তনগুলো ফর্মে বসানো হয়েছে। দেখে সেভ বা Live করুন।'
        : 'AI updates applied to form. Review and save or publish live.',
      'success'
    );
  };

  const handleGenerateAiDraft = async () => {
    setAiBusy(true);
    try {
      const result = await generateSingleAiProductDraft({
        product: {
          id: form.id || undefined,
          name: form.name,
          description: form.description,
          categorySlug: form.categorySlug,
          categoryName: selectedCategory?.name,
          brand: form.brand,
          features: form.features,
          specs: form.specs,
          variants: form.variants,
          images: form.images.filter((i) => i.url.trim()),
          supplierCost: Number(form.supplierCost || 0),
          stock: Number(form.stock || 0),
        },
        categories,
        margin: { type: pricingMarginType, value: pricingMarginValue },
      });

      setAiPreview({
        nameEn: result.nameEn || form.name,
        nameBn: result.nameBn || '',
        descriptionEn: result.descriptionEn || form.description,
        descriptionBn: result.descriptionBn || '',
        seoTitle: result.seoTitle || '',
        seoDescription: result.seoDescription || '',
        slug: result.slug || form.slug,
        seoTagsText: (result.seoTags || []).join(', '),
        categorySlug: result.categorySlug || form.categorySlug,
        sellingPrice:
          typeof result.suggestedSellingPrice === 'number' && result.suggestedSellingPrice > 0
            ? String(result.suggestedSellingPrice)
            : form.sellingPrice,
        spellingFixes: result.spellingFixes || [],
        warnings: result.warnings || [],
      });
      showToast(
        isBn
          ? 'AI ড্রাফট প্রস্তুত হয়েছে। নিচে রিভিউ ও এডিট করুন।'
          : 'AI draft generated. Review and edit below before applying.',
        'success'
      );
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : isBn ? 'AI তৈরি ব্যর্থ হয়েছে।' : 'AI generation failed.',
        'error'
      );
    } finally {
      setAiBusy(false);
    }
  };

  const applyAiPreviewToForm = (nextFormOverride?: ProductFormState): ProductFormState => {
    const base = nextFormOverride || form;
    if (!aiPreview) return base;
    return {
      ...base,
      name: aiPreview.nameEn.trim() || base.name,
      nameBn: aiPreview.nameBn.trim(),
      description: aiPreview.descriptionEn.trim(),
      descriptionBn: aiPreview.descriptionBn.trim(),
      seoTitle: aiPreview.seoTitle.trim(),
      seoDescription: aiPreview.seoDescription.trim(),
      slug: aiPreview.slug.trim() || base.slug,
      seoTagsText: aiPreview.seoTagsText,
      categorySlug: aiPreview.categorySlug || base.categorySlug,
      sellingPrice: aiPreview.sellingPrice || base.sellingPrice,
    };
  };

  const handleGenerateSku = () => {
    const prefix = (form.categorySlug || 'BM')
      .split('-')
      .map((part) => part[0] || '')
      .join('')
      .toUpperCase()
      .slice(0, 3) || 'BM';
    const rand = Math.floor(1000 + Math.random() * 9000);
    setForm((p) => ({ ...p, sku: `BM-${prefix}-${rand}` }));
  };

  const handleSave = async (
    overrideStatus?: 'draft' | 'active',
    explicitForm?: ProductFormState
  ) => {
    const f = explicitForm || form;
    if (!f.name.trim()) {
      setSection('basics');
      showToast(isBn ? 'পণ্যের নাম লিখুন।' : 'Product name is required.', 'error');
      return;
    }
    if (!Number(f.sellingPrice) || Number(f.sellingPrice) <= 0) {
      setSection('basics');
      showToast(isBn ? 'সঠিক বিক্রয় মূল্য দিন।' : 'Selling price must be greater than zero.', 'error');
      return;
    }
    if (!prodImageUrlValid) {
      setSection('images');
      showToast(
        isBn
          ? 'ছবির লিংক অবশ্যই https:// অথবা /assets/ হতে হবে। Base64/data URL গ্রহণযোগ্য নয়।'
          : 'Product images must be https:// URLs or bundled /assets/ paths. Base64/data URLs are blocked.',
        'error'
      );
      return;
    }
    if (!videoUrlValid) {
      setSection('images');
      showToast(
        isBn
          ? 'ভিডিও লিংক অবশ্যই https:// দিয়ে শুরু হতে হবে (যেমন YouTube, Vimeo বা সরাসরি MP4)।'
          : 'Video URL must start with https:// (YouTube, Vimeo, direct MP4, etc.).',
        'error'
      );
      return;
    }
    if (!externalLinkUrlValid) {
      setSection('images');
      showToast(
        isBn
          ? 'অতিরিক্ত লিংক অবশ্যই https:// দিয়ে শুরু হতে হবে।'
          : 'External link URL must start with https://.',
        'error'
      );
      return;
    }

    const nextStatus = overrideStatus || (f.isArchived ? 'archived' : f.status);
    const nextArchived = nextStatus === 'archived';
    const targetCategory = categories.find((c) => c.slug === f.categorySlug);

    const cleanedImages = f.images
      .map((img) => ({
        url: img.url.trim(),
        alt: img.alt.trim() || f.name.trim(),
      }))
      .filter((img) => Boolean(img.url))
      .slice(0, 6);
    const cleanedFeatures = f.features.map((feat) => feat.trim()).filter(Boolean).slice(0, 12);
    const cleanedSpecs = f.specs
      .map((s) => ({ label: s.label.trim(), value: s.value.trim() }))
      .filter((s) => s.label && s.value)
      .slice(0, 20);
    const cleanedVariants = f.variants
      .map((v, idx) => ({
        id: v.id || `var-${idx + 1}`,
        type: v.type,
        label: v.label.trim(),
        value: (v.value || v.label).trim(),
        hex: v.hex?.trim() || undefined,
      }))
      .filter((v) => v.label)
      .slice(0, 16);
    const parsedReturnDays =
      f.returnWindowDays.trim() === ''
        ? undefined
        : Math.min(365, Math.max(0, Math.round(Number(f.returnWindowDays) || 0)));

    const wantsPublic = !nextArchived && (nextStatus === 'active' || nextStatus === 'out_of_stock');
    if (wantsPublic) {
      const check = validateProductForPublish(
        {
          id: f.id || undefined,
          name: f.name,
          sku: f.sku || undefined,
          categorySlug: f.categorySlug,
          categoryName: targetCategory?.name,
          sellingPrice: Number(f.sellingPrice),
          originalPrice: f.originalPrice ? Number(f.originalPrice) : undefined,
          supplierCost: Number(f.supplierCost || 0),
          applicableExpenses: Number(f.applicableExpenses || 0),
          stock: Number(f.stock || 0),
          description: f.description,
          images: cleanedImages,
          variants: cleanedVariants,
          status: nextStatus,
          isArchived: nextArchived,
        },
        existingProducts,
        {
          excludeProductId: f.id || undefined,
          requireImageForPublish: true,
          validCategorySlugs,
          requireSizesForApparel: true,
        }
      );
      if (!check.canPublish) {
        const firstErr = check.blockingErrors[0] || '';
        const target = firstErr ? detectPublishErrorTarget(firstErr) : 'basics';
        jumpToTarget(target);
        showToast(
          firstErr
            ? localizePublishError(firstErr, isBn)
            : isBn
            ? 'পাবলিশ করার আগে প্রয়োজনীয় তথ্য পূরণ করুন বা ড্রাফট হিসেবে সেভ করুন।'
            : 'Resolve publish errors or Save as Draft.',
          'error'
        );
        return;
      }
    }

    if (f.slug.trim()) {
      const slugCheck = validateSeoSlug(
        f.slug,
        existingProducts.map((item) => ({ id: item.id, slug: item.slug })),
        f.id || undefined
      );
      if (!slugCheck.valid) {
        setSection('seo');
        showToast(slugCheck.error || 'Invalid product slug.', 'error');
        return;
      }
    }
    if (!isValidCanonicalOverride(f.canonicalUrlOverride)) {
      setSection('seo');
      showToast('Canonical URL override must start with https:// or be left empty.', 'error');
      return;
    }

    setBusy(true);
    try {
      const savedId = await adminSaveProduct({
        id: f.id || undefined,
        name: f.name.trim(),
        nameBn: f.nameBn.trim() || undefined,
        sku: f.sku.trim() || undefined,
        brand: f.brand.trim() || undefined,
        subcategory: f.subcategory.trim() || undefined,
        categorySlug: f.categorySlug,
        categoryName: targetCategory?.name || f.categorySlug,
        sellingPrice: Number(f.sellingPrice),
        originalPrice: f.originalPrice ? Number(f.originalPrice) : undefined,
        supplierCost: Number(f.supplierCost || 0),
        applicableExpenses: Number(f.applicableExpenses || 0),
        supplierSku: f.supplierSku.trim() || undefined,
        supplierSource: f.supplierSource || 'manual',
        stock: Number(f.stock || 0),
        description: f.description,
        descriptionBn: f.descriptionBn.trim() || undefined,
        imageUrl: cleanedImages[0]?.url || '',
        images: cleanedImages,
        features: cleanedFeatures,
        specs: cleanedSpecs,
        variants: cleanedVariants,
        deliveryEstimateDhaka: f.deliveryEstimateDhaka.trim() || undefined,
        deliveryEstimateOutside: f.deliveryEstimateOutside.trim() || undefined,
        returnWindowDays: parsedReturnDays,
        tags: f.tags as PublicProduct['tags'],
        seoTags: normalizeSeoTags(f.seoTagsText),
        status: nextStatus,
        isArchived: nextArchived,
        slug: f.slug.trim() || undefined,
        seoTitle: f.seoTitle.trim() || undefined,
        seoDescription: f.seoDescription.trim() || undefined,
        primaryImageAlt: f.primaryImageAlt.trim() || undefined,
        canonicalUrlOverride: f.canonicalUrlOverride.trim() || undefined,
        videoUrl: f.videoUrl.trim() || undefined,
        videoTitle: f.videoTitle.trim() || undefined,
        externalLinkUrl: f.externalLinkUrl.trim() || undefined,
        externalLinkLabel: f.externalLinkLabel.trim() || undefined,
      });

      const isCreate = !form.id;
      showToast(
        isCreate
          ? isBn
            ? 'নতুন পণ্য সফলভাবে যুক্ত হয়েছে।'
            : 'New product created successfully.'
          : isBn
          ? 'পণ্যের তথ্য আপডেট হয়েছে।'
          : 'Product updated successfully.',
        'success'
      );
      await onSaved(savedId, isCreate);
      onClose();
    } catch (err) {
      showToast(
        toCustomerSafeError(
          err,
          lang,
          'পণ্য সংরক্ষণ করা যায়নি। অনুগ্রহ করে তথ্য যাচাই করুন।',
          'Failed to save product.'
        ),
        'error'
      );
    } finally {
      setBusy(false);
    }
  };

  const hasDetailsBadge =
    needsSizeVariant || form.description.trim().length < 10;

  const sections: Array<{ id: EditorSection; label: string; badge?: 'warn' | 'ai' }> = [
    { id: 'basics', label: isBn ? 'মূল তথ্য ও দাম' : 'Basics & Price' },
    {
      id: 'images',
      label: isBn
        ? `ছবি, ভিডিও ও লিংক (${form.images.filter((i) => i.url.trim()).length}/6${form.videoUrl.trim() ? ' +🎬' : ''})`
        : `Media & Links (${form.images.filter((i) => i.url.trim()).length}/6${form.videoUrl.trim() ? ' +Video' : ''})`,
    },
    {
      id: 'details',
      label: isBn ? 'বিবরণ ও ভ্যারিয়েন্ট' : 'Details & Variants',
      badge: hasDetailsBadge ? 'warn' : undefined,
    },
    { id: 'seo', label: isBn ? 'SEO ও ট্যাগ' : 'SEO & Tags' },
    {
      id: 'ai',
      label: isBn ? 'AI চ্যাট' : 'AI Chat',
      badge: 'ai',
    },
  ];

  const title =
    mode === 'edit'
      ? isBn ? 'পণ্য কাস্টমাইজ / এডিট করুন' : 'Edit Product'
      : mode === 'duplicate'
      ? isBn ? 'ডুপ্লিকেট পণ্য তৈরি করুন' : 'Duplicate Product'
      : isBn ? 'নতুন পণ্য যোগ করুন' : 'Add New Product';

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-[2px] flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={() => !busy && onClose()}
    >
      <div
        className="w-full max-w-3xl bg-white h-full shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h2 className="font-display text-lg font-bold text-slate-900 truncate">{title}</h2>
            <p className="text-xs text-slate-500">
              {selectedCategory?.name || form.categorySlug}
              {form.sku ? ` · ${form.sku}` : ''}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setSection('ai')}
              className="h-8 px-2.5 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 text-xs font-bold text-[#0B5FD7] inline-flex items-center gap-1 cursor-pointer"
              title={isBn ? 'AI চ্যাট খুলুন' : 'Open AI Chat'}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{isBn ? 'AI চ্যাট' : 'AI Chat'}</span>
            </button>
            {mode === 'edit' && product && onOpenLivePage && (
              <button
                type="button"
                onClick={() => onOpenLivePage(product)}
                className="h-8 px-2.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-700 inline-flex items-center gap-1 cursor-pointer"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{isBn ? 'মূল পেজ' : 'Live Page'}</span>
              </button>
            )}
            <button
              type="button"
              disabled={busy}
              onClick={onClose}
              aria-label="Close editor"
              className="w-8 h-8 rounded-lg border border-slate-200 hover:bg-slate-50 flex items-center justify-center text-slate-600 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Section Tabs */}
        <div className="px-5 py-2 border-b border-slate-200 bg-slate-50 flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0">
          {sections.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setSection(s.id)}
              className={`h-8 px-3 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                section === s.id
                  ? s.id === 'ai'
                    ? 'bg-[#0B5FD7] text-white'
                    : 'bg-[#0F172A] text-white'
                  : s.id === 'ai'
                  ? 'bg-blue-50 text-[#0B5FD7] border border-blue-200 hover:bg-blue-100'
                  : 'text-slate-600 hover:bg-slate-200/70'
              }`}
            >
              {s.id === 'ai' && <Bot className="w-3.5 h-3.5" />}
              <span>{s.label}</span>
              {s.badge === 'warn' && (
                <span
                  className="w-2 h-2 rounded-full bg-amber-500 shrink-0"
                  aria-label={isBn ? 'তথ্য বাকি আছে' : 'Action needed'}
                />
              )}
            </button>
          ))}
        </div>

        {/* Form Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Actionable Top Alert Banner when Live requirements are missing */}
          {publishCheck.blockingErrors.length > 0 && section !== 'ai' && (
            <div className="rounded-xl border border-amber-300 bg-amber-50 p-3.5 space-y-2.5 text-xs">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-start gap-2 min-w-0">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <div className="space-y-1 min-w-0">
                    <p className="font-bold text-amber-950">
                      {isBn
                        ? `Live / আপডেট করতে ${publishCheck.blockingErrors.length}টি তথ্য বাকি আছে:`
                        : `${publishCheck.blockingErrors.length} item(s) needed to publish live:`}
                    </p>
                    <ul className="space-y-1.5">
                      {publishCheck.blockingErrors.map((err, i) => {
                        const target = detectPublishErrorTarget(err);
                        const actionLabel =
                          target === 'variants'
                            ? isBn ? 'সাইজ যোগ করুন →' : 'Add size →'
                            : target === 'details'
                            ? isBn ? 'বিবরণ লিখুন →' : 'Edit description →'
                            : target === 'images'
                            ? isBn ? 'ছবি দিন →' : 'Add image →'
                            : target === 'seo'
                            ? isBn ? 'SEO ঠিক করুন →' : 'Fix SEO →'
                            : isBn ? 'মূল তথ্য →' : 'Fix basics →';
                        return (
                          <li key={i} className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-amber-900 font-medium">
                              · {localizePublishError(err, isBn)}
                            </span>
                            <button
                              type="button"
                              onClick={() => jumpToTarget(target)}
                              className="h-6 px-2.5 rounded-md bg-white border border-amber-300 hover:bg-amber-100 text-[11px] font-bold text-amber-950 whitespace-nowrap cursor-pointer"
                            >
                              {actionLabel}
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                </div>
              </div>

              {/* Inline one-tap quick size fix right inside the banner so user doesn't have to hunt */}
              {needsSizeVariant && (
                <div className="pt-2 border-t border-amber-200/80 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-amber-950">
                      {isBn
                        ? 'এখান থেকেই দ্রুত সাইজ বেছে নিন (ট্যাপ করলেই যোগ হবে):'
                        : 'Quick-add real size right here:'}
                    </span>
                    <div className="inline-flex rounded-lg border border-amber-300 bg-white overflow-hidden">
                      <button
                        type="button"
                        onClick={() => setSizeGroupTab('adult')}
                        className={`px-2 py-0.5 text-[10px] font-bold cursor-pointer ${
                          sizeGroupTab === 'adult'
                            ? 'bg-amber-600 text-white'
                            : 'text-amber-900 hover:bg-amber-50'
                        }`}
                      >
                        {isBn ? 'বড়দের' : 'Adult'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setSizeGroupTab('kids')}
                        className={`px-2 py-0.5 text-[10px] font-bold cursor-pointer ${
                          sizeGroupTab === 'kids'
                            ? 'bg-amber-600 text-white'
                            : 'text-amber-900 hover:bg-amber-50'
                        }`}
                      >
                        {isBn ? 'বাচ্চাদের (বয়স)' : 'Kids (Age)'}
                      </button>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {(sizeGroupTab === 'kids' ? KIDS_QUICK_SIZES : ADULT_QUICK_SIZES).map((sz) => {
                      const active = form.variants.some(
                        (v) => v.type === 'size' && v.label.trim().toLowerCase() === sz.toLowerCase()
                      );
                      return (
                        <button
                          key={sz}
                          type="button"
                          onClick={() => toggleQuickSize(sz)}
                          className={`h-7 px-2.5 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                            active
                              ? 'bg-[#0B5FD7] text-white border-[#0B5FD7]'
                              : 'bg-white text-slate-800 border-amber-300 hover:bg-amber-100'
                          }`}
                        >
                          {active ? `✓ ${sz}` : `+ ${sz}`}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setSection('ai')}
                  className="h-7 px-2.5 rounded-lg bg-[#0B5FD7] hover:bg-[#084BB0] text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Sparkles className="w-3 h-3" />
                  <span>{isBn ? 'AI চ্যাটে বলুন ঠিক করে দিতে' : 'Ask AI Chat to help'}</span>
                </button>
              </div>
            </div>
          )}

          {/* Embedded Per-Product AI Chat */}
          {section === 'ai' && (
            <ProductEditorAiChat
              focusedProduct={currentFocusedSnapshot}
              blockingErrors={publishCheck.blockingErrors}
              needsSizeVariant={needsSizeVariant}
              categories={categories}
              existingProducts={existingProducts}
              margin={{ type: pricingMarginType, value: pricingMarginValue }}
              lang={lang}
              busy={busy}
              canUndo={undoSnapshot !== null}
              onUndo={() => {
                if (!undoSnapshot) return;
                setForm(undoSnapshot);
                setUndoSnapshot(null);
                showToast(
                  isBn ? 'পূর্বের অবস্থায় ফিরিয়ে নেওয়া হয়েছে।' : 'Reverted to previous form values.',
                  'info'
                );
              }}
              onApplySnapshot={applyChatSnapshot}
              showToast={showToast}
            />
          )}

          {/* Live Profit Summary Strip */}
          {section !== 'ai' && (
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs tabular-nums">
            <div>
              <span className="text-slate-500 block">{isBn ? 'বিক্রয় মূল্য' : 'Selling'}</span>
              <span className="font-bold text-slate-900">
                {formatPaisaAsBDT(profitPreview.sellingPricePaisa)}
                {profitPreview.discountPercent !== null ? ` (-${profitPreview.discountPercent}%)` : ''}
              </span>
            </div>
            <div>
              <span className="text-slate-500 block">{isBn ? 'কস্ট + খরচ' : 'Cost + Exp'}</span>
              <span className="font-bold text-slate-800">
                {profitPreview.totalKnownCostPaisa !== null
                  ? formatPaisaAsBDT(profitPreview.totalKnownCostPaisa)
                  : isBn ? 'কস্ট নেই' : 'Missing'}
              </span>
            </div>
            <div>
              <span className="text-slate-500 block">{isBn ? 'একক লাভ' : 'Est. Profit'}</span>
              <span
                className={`font-bold ${
                  profitPreview.estimatedProfitPaisa === null
                    ? 'text-amber-700'
                    : profitPreview.estimatedProfitPaisa >= 0
                    ? 'text-emerald-700'
                    : 'text-red-700'
                }`}
              >
                {profitPreview.estimatedProfitPaisa !== null
                  ? formatPaisaAsBDT(profitPreview.estimatedProfitPaisa)
                  : '—'}
              </span>
            </div>
            <div>
              <span className="text-slate-500 block">{isBn ? 'মার্জিন' : 'Margin'}</span>
              <span
                className={`font-bold ${
                  profitPreview.marginPercent !== null && profitPreview.marginPercent < 0
                    ? 'text-red-700'
                    : 'text-slate-900'
                }`}
              >
                {profitPreview.marginPercent !== null ? `${profitPreview.marginPercent}%` : '—'}
              </span>
            </div>
          </div>
          )}

          {section !== 'ai' && profitPreview.estimatedProfitPaisa !== null && profitPreview.estimatedProfitPaisa < 0 && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 flex items-start gap-2 text-xs text-red-800">
              <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <p className="font-semibold">
                {isBn
                  ? `সতর্কতা: বিক্রয় মূল্য (${formatPaisaAsBDT(profitPreview.sellingPricePaisa)}) মোট খরচের চেয়ে কম! প্রতি অর্ডারে লোকসান হবে।`
                  : `Warning: Selling price (${formatPaisaAsBDT(profitPreview.sellingPricePaisa)}) is below total cost. This item would sell at a loss.`}
              </p>
            </div>
          )}

          {/* AI Draft Generator Bar & Editable Preview */}
          {section !== 'ai' && (
          <div className="rounded-xl border border-blue-200 bg-blue-50/60 p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs">
                <p className="font-bold text-[#0B1F3A] flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-[#0B5FD7]" />
                  <span>{isBn ? 'AI দিয়ে প্রোডাক্ট ড্রাফট তৈরি' : 'AI Draft Content Assistant'}</span>
                </p>
                <p className="text-[11px] text-slate-600 mt-0.5">
                  {isBn
                    ? `আসল তথ্য ও ছবি থেকে বাংলা/ইংরেজি শিরোনাম, বিবরণ, SEO এবং মার্জিন (${pricingMarginType === 'fixed' ? `৳${pricingMarginValue}` : `${pricingMarginValue}%`}) অনুযায়ী মূল্য তৈরি করবে।`
                    : `Generates EN/BN title, description, SEO, seoTags, and category from real data + images. Margin: ${pricingMarginType === 'fixed' ? `৳${pricingMarginValue}` : `${pricingMarginValue}%`} (rounded up to ৳10).`}
                </p>
              </div>
              <button
                type="button"
                disabled={aiBusy || busy}
                onClick={() => void handleGenerateAiDraft()}
                className="h-9 px-3.5 rounded-lg bg-[#0B5FD7] hover:bg-[#084BB0] text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-60 cursor-pointer shrink-0"
              >
                {aiBusy ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5" />
                )}
                <span>{aiBusy ? (isBn ? 'তৈরি হচ্ছে...' : 'Generating...') : 'AI দিয়ে তৈরি করুন'}</span>
              </button>
            </div>

            {aiPreview && (
              <div className="rounded-xl border border-blue-200 bg-white p-3.5 space-y-3 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-slate-900">
                    {isBn ? 'এডিটেবল প্রিভিউ (অটো-পাবলিশ হবে না)' : 'Editable AI Preview (Not auto-published)'}
                  </span>
                  <button
                    type="button"
                    onClick={() => setAiPreview(null)}
                    className="text-slate-500 hover:text-slate-800 text-[11px] font-semibold cursor-pointer"
                  >
                    {isBn ? 'বন্ধ করুন' : 'Dismiss'}
                  </button>
                </div>

                {aiPreview.spellingFixes.length > 0 && (
                  <div className="rounded-lg border border-blue-100 bg-blue-50 px-2.5 py-1.5 text-[11px] text-blue-900">
                    <strong>{isBn ? 'বানান ঠিক করা হয়েছে:' : 'Spelling fixes:'}</strong>{' '}
                    {aiPreview.spellingFixes.join(', ')}
                  </div>
                )}

                {aiPreview.warnings.length > 0 && (
                  <div className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-2 text-[11px] text-amber-900 space-y-0.5">
                    <p className="font-bold">{isBn ? 'অনুপস্থিত তথ্যের সতর্কতা:' : 'Missing data warnings:'}</p>
                    {aiPreview.warnings.map((w, i) => (
                      <p key={i}>· {w}</p>
                    ))}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-0.5">English Title</label>
                    <input
                      value={aiPreview.nameEn}
                      onChange={(e) => setAiPreview((p) => (p ? { ...p, nameEn: e.target.value } : p))}
                      className="w-full h-9 px-2.5 rounded-lg border border-slate-300 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-0.5">বাংলা শিরোনাম</label>
                    <input
                      value={aiPreview.nameBn}
                      onChange={(e) => setAiPreview((p) => (p ? { ...p, nameBn: e.target.value } : p))}
                      className="w-full h-9 px-2.5 rounded-lg border border-slate-300 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-0.5">
                      {isBn ? 'ক্যাটাগরি (বিদ্যমান তালিকা থেকে)' : 'Category (existing only)'}
                    </label>
                    <select
                      value={aiPreview.categorySlug}
                      onChange={(e) =>
                        setAiPreview((p) => (p ? { ...p, categorySlug: e.target.value } : p))
                      }
                      className="w-full h-9 px-2.5 rounded-lg border border-slate-300 bg-white text-xs"
                    >
                      <option value="">{isBn ? 'নির্বাচন করুন...' : 'Select category...'}</option>
                      {categories
                        .filter((c) => !c.isArchived && c.slug !== 'ebooks')
                        .map((c) => (
                          <option key={c.id} value={c.slug}>
                            {c.name}
                          </option>
                        ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-0.5">
                      {isBn ? 'প্রস্তাবিত বিক্রয় মূল্য (৳, ১০৳ রাউন্ড আপ)' : 'Suggested Sale Price (৳)'}
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={aiPreview.sellingPrice}
                      onChange={(e) =>
                        setAiPreview((p) => (p ? { ...p, sellingPrice: e.target.value } : p))
                      }
                      className="w-full h-9 px-2.5 rounded-lg border border-slate-300 text-xs tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-0.5">English Description</label>
                    <textarea
                      rows={3}
                      value={aiPreview.descriptionEn}
                      onChange={(e) =>
                        setAiPreview((p) => (p ? { ...p, descriptionEn: e.target.value } : p))
                      }
                      className="w-full p-2 rounded-lg border border-slate-300 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-0.5">বাংলা বিবরণ</label>
                    <textarea
                      rows={3}
                      value={aiPreview.descriptionBn}
                      onChange={(e) =>
                        setAiPreview((p) => (p ? { ...p, descriptionBn: e.target.value } : p))
                      }
                      className="w-full p-2 rounded-lg border border-slate-300 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-0.5">Meta Title</label>
                    <input
                      value={aiPreview.seoTitle}
                      onChange={(e) => setAiPreview((p) => (p ? { ...p, seoTitle: e.target.value } : p))}
                      className="w-full h-9 px-2.5 rounded-lg border border-slate-300 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-0.5">URL Slug</label>
                    <input
                      value={aiPreview.slug}
                      onChange={(e) => setAiPreview((p) => (p ? { ...p, slug: e.target.value } : p))}
                      className="w-full h-9 px-2.5 rounded-lg border border-slate-300 text-xs font-mono"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block font-semibold text-slate-700 mb-0.5">Meta Description</label>
                    <input
                      value={aiPreview.seoDescription}
                      onChange={(e) =>
                        setAiPreview((p) => (p ? { ...p, seoDescription: e.target.value } : p))
                      }
                      className="w-full h-9 px-2.5 rounded-lg border border-slate-300 text-xs"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block font-semibold text-slate-700 mb-0.5">
                      {isBn
                        ? 'SEO ট্যাগ (স্টোরফ্রন্ট tags থেকে আলাদা)'
                        : 'SEO Tags (separate from storefront tags)'}
                    </label>
                    <input
                      value={aiPreview.seoTagsText}
                      onChange={(e) =>
                        setAiPreview((p) => (p ? { ...p, seoTagsText: e.target.value } : p))
                      }
                      className="w-full h-9 px-2.5 rounded-lg border border-slate-300 text-xs"
                    />
                  </div>
                </div>

                <p className="text-[11px] text-slate-600">
                  {isBn
                    ? `সাপ্লায়ার সাইজ/স্টক অপরিবর্তিত আছে: ${form.variants.filter((v) => v.type === 'size').map((v) => v.label).join(', ') || 'কোনো সাইজ নেই'} · স্টক ${form.stock || 0}`
                    : `Real supplier sizes/stock kept unchanged: ${form.variants.filter((v) => v.type === 'size').map((v) => v.label).join(', ') || 'none'} · stock ${form.stock || 0}`}
                </p>

                <div className="flex flex-wrap justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      const next = applyAiPreviewToForm();
                      setForm(next);
                      setCategoryLockedManually(true);
                      setAiPreview(null);
                      showToast(
                        isBn
                          ? 'প্রিভিউ ফর্মে যুক্ত হয়েছে (এখনও ড্রাফট)।'
                          : 'Applied AI preview to form (still draft).',
                        'info'
                      );
                    }}
                    className="h-8 px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-800 cursor-pointer"
                  >
                    {isBn ? 'ফর্মে প্রয়োগ করুন (ড্রাফট)' : 'Apply to Form (Draft)'}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      const next = applyAiPreviewToForm();
                      setForm(next);
                      setCategoryLockedManually(true);
                      void handleSave('active', next);
                    }}
                    className="h-8 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                  >
                    Live করুন
                  </button>
                </div>
              </div>
            )}
          </div>
          )}

          {section === 'basics' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {isBn ? 'পণ্যের নাম (ইংরেজি) *' : 'Product Name (English) *'}
                </label>
                <input
                  required
                  value={form.name}
                  onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                  placeholder={isBn ? 'যেমন: প্রিমিয়াম লেদার ওয়ালেট' : 'e.g. Premium Leather Wallet'}
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 focus:border-[#0B5FD7] focus:outline-none"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {isBn ? 'পণ্যের নাম (বাংলা — ঐচ্ছিক)' : 'Product Name (Bangla — optional)'}
                </label>
                <input
                  value={form.nameBn}
                  maxLength={180}
                  onChange={(e) => setForm((p) => ({ ...p, nameBn: e.target.value }))}
                  placeholder={isBn ? 'বাংলা মোডে স্টোরফ্রন্টে এটি দেখাবে' : 'Shown on storefront in Bangla mode (falls back to English)'}
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 focus:border-[#0B5FD7] focus:outline-none"
                />
              </div>

              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label className="block text-xs font-semibold text-slate-700">
                    {isBn ? 'ক্যাটাগরি *' : 'Category *'}
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      const res = suggestProductCategory({
                        name: form.name,
                        description: form.description,
                        brand: form.brand,
                        tags: form.tags,
                        sourceSubcategory: form.subcategory,
                        categories,
                        fallbackSlug: defaultCategorySlug || categories[0]?.slug || 'lifestyle-products',
                      });
                      setAutoCatSuggestion(res);
                      if (res.matchedSource === 'fallback') {
                        showToast(
                          isBn
                            ? 'নির্দিষ্ট ক্যাটাগরি শনাক্ত করা যায়নি — আরও স্পষ্ট নাম লিখুন বা ম্যানুয়ালি বেছে নিন।'
                            : 'No confident category match yet — enter a more descriptive title or select manually.',
                          'info'
                        );
                        return;
                      }
                      setCategoryLockedManually(false);
                      setForm((p) => ({
                        ...p,
                        categorySlug: res.categorySlug,
                        subcategory: res.subcategory || p.subcategory,
                      }));
                      showToast(
                        isBn
                          ? `অটো ক্যাটাগরি: ${res.categoryNameBn || res.categoryName}${res.subcategory ? ` → ${res.subcategory}` : ''}`
                          : `Auto-selected: ${res.categoryName}${res.subcategory ? ` → ${res.subcategory}` : ''}`,
                        'success'
                      );
                    }}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0B5FD7] hover:text-[#084BB0] cursor-pointer"
                  >
                    <Sparkles className="w-3 h-3" />
                    <span>{isBn ? 'অটো নির্ধারণ' : 'Auto Detect'}</span>
                  </button>
                </div>
                <select
                  value={form.categorySlug}
                  onChange={(e) => {
                    setCategoryLockedManually(true);
                    setForm((p) => ({ ...p, categorySlug: e.target.value }));
                  }}
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white focus:border-[#0B5FD7] focus:outline-none"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.slug}>
                      {isBn && c.nameBn ? `${c.nameBn} (${c.name})` : c.name}
                      {c.isArchived ? ' [Archived]' : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {isBn ? 'সাবক্যাটাগরি' : 'Subcategory'}
                </label>
                <input
                  value={form.subcategory}
                  onChange={(e) => setForm((p) => ({ ...p, subcategory: e.target.value }))}
                  placeholder={isBn ? 'ঐচ্ছিক (অটো বসতে পারে)' : 'Optional (auto-filled when matched)'}
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 focus:border-[#0B5FD7] focus:outline-none"
                />
              </div>

              {autoCatSuggestion && autoCatSuggestion.matchedSource !== 'fallback' && (
                <div className="sm:col-span-2 rounded-xl border border-blue-200 bg-blue-50/70 px-3 py-2 text-xs text-slate-800 space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-[#0B1F3A]">
                      <Sparkles className="w-3.5 h-3.5 text-[#0B5FD7]" />
                      {isBn ? 'অটো ক্যাটাগরি সাজেশন:' : 'Auto-Category Suggestion:'}{' '}
                      <span className="text-[#0B5FD7]">
                        {isBn && autoCatSuggestion.categoryNameBn
                          ? autoCatSuggestion.categoryNameBn
                          : autoCatSuggestion.categoryName}
                      </span>
                      {autoCatSuggestion.subcategory ? ` → ${autoCatSuggestion.subcategory}` : ''}
                    </span>
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded uppercase tracking-wide ${
                        autoCatSuggestion.confidence === 'high'
                          ? 'bg-emerald-100 text-emerald-800'
                          : autoCatSuggestion.confidence === 'medium'
                          ? 'bg-amber-100 text-amber-900'
                          : 'bg-slate-200 text-slate-700'
                      }`}
                    >
                      {autoCatSuggestion.confidence === 'high'
                        ? isBn ? 'উচ্চ মিল' : 'High match'
                        : autoCatSuggestion.confidence === 'medium'
                        ? isBn ? 'মাঝারি মিল' : 'Medium match'
                        : isBn ? 'কম মিল' : 'Low match'}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {form.categorySlug !== autoCatSuggestion.categorySlug && (
                      <button
                        type="button"
                        onClick={() => {
                          setCategoryLockedManually(false);
                          setForm((p) => ({
                            ...p,
                            categorySlug: autoCatSuggestion.categorySlug,
                            subcategory: autoCatSuggestion.subcategory || p.subcategory,
                          }));
                        }}
                        className="px-2 py-0.5 rounded-md bg-[#0B5FD7] text-white font-semibold hover:bg-[#084BB0] cursor-pointer"
                      >
                        {isBn ? 'এটি ব্যবহার করুন' : 'Apply suggestion'}
                      </button>
                    )}
                    {autoCatSuggestion.alternatives.slice(0, 2).map((alt) => (
                      <button
                        key={alt.slug}
                        type="button"
                        onClick={() => {
                          setCategoryLockedManually(true);
                          setForm((p) => ({
                            ...p,
                            categorySlug: alt.slug,
                            subcategory: alt.suggestedSubcategory || p.subcategory,
                          }));
                        }}
                        className="px-2 py-0.5 rounded-md border border-blue-200 bg-white text-slate-700 hover:bg-blue-100/60 cursor-pointer"
                      >
                        {isBn && alt.nameBn ? alt.nameBn : alt.name}
                      </button>
                    ))}
                    {autoCatSuggestion.matchedTerms.length > 0 && (
                      <span className="text-[11px] text-slate-500">
                        {isBn ? 'মিল:' : 'Matched:'} {autoCatSuggestion.matchedTerms.slice(0, 3).join(', ')}
                      </span>
                    )}
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {isBn ? 'SKU কোড' : 'SKU'}
                </label>
                <div className="flex gap-1.5">
                  <input
                    value={form.sku}
                    onChange={(e) => setForm((p) => ({ ...p, sku: e.target.value }))}
                    placeholder="BM-LP-1024"
                    className="flex-1 h-10 px-3 rounded-lg border border-slate-300 font-mono text-xs focus:border-[#0B5FD7] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleGenerateSku}
                    className="h-10 px-3 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                    title={isBn ? 'অটো SKU তৈরি করুন' : 'Auto-generate SKU'}
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Auto</span>
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {isBn ? 'ব্র্যান্ড / প্রস্তুতকারক' : 'Brand / Author'}
                </label>
                <input
                  value={form.brand}
                  onChange={(e) => setForm((p) => ({ ...p, brand: e.target.value }))}
                  placeholder="BazarMart Studio"
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 focus:border-[#0B5FD7] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {isBn ? 'বিক্রয় মূল্য (৳) *' : 'Selling Price (৳) *'}
                </label>
                <input
                  type="number"
                  min={1}
                  value={form.sellingPrice}
                  onChange={(e) => setForm((p) => ({ ...p, sellingPrice: e.target.value }))}
                  placeholder="990"
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 tabular-nums focus:border-[#0B5FD7] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {isBn ? 'আগের / আসল মূল্য (৳)' : 'Original / Compare-at Price (৳)'}
                </label>
                <input
                  type="number"
                  min={0}
                  value={form.originalPrice}
                  onChange={(e) => setForm((p) => ({ ...p, originalPrice: e.target.value }))}
                  placeholder="1290"
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 tabular-nums focus:border-[#0B5FD7] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {isBn ? 'সাপ্লায়ার খরচ (৳ · প্রাইভেট)' : 'Supplier Cost (৳ · admin-only)'}
                </label>
                <input
                  type="number"
                  min={0}
                  value={form.supplierCost}
                  onChange={(e) => setForm((p) => ({ ...p, supplierCost: e.target.value }))}
                  placeholder="650"
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 tabular-nums focus:border-[#0B5FD7] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {isBn ? 'অন্যান্য খরচ (৳ · প্রাইভেট)' : 'Applicable Expenses (৳ · admin-only)'}
                </label>
                <input
                  type="number"
                  min={0}
                  value={form.applicableExpenses}
                  onChange={(e) => setForm((p) => ({ ...p, applicableExpenses: e.target.value }))}
                  placeholder="0"
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 tabular-nums focus:border-[#0B5FD7] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {isBn ? 'স্টক পরিমাণ' : 'Stock Quantity'}
                </label>
                <input
                  type="number"
                  min={0}
                  value={form.stock}
                  onChange={(e) => setForm((p) => ({ ...p, stock: e.target.value }))}
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 tabular-nums focus:border-[#0B5FD7] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {isBn ? 'স্ট্যাটাস' : 'Visibility Status'}
                </label>
                <select
                  value={form.isArchived ? 'archived' : form.status}
                  onChange={(e) => {
                    const next = e.target.value as ProductFormState['status'];
                    setForm((p) => ({ ...p, status: next, isArchived: next === 'archived' }));
                  }}
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white focus:border-[#0B5FD7] focus:outline-none"
                >
                  <option value="active">{isBn ? 'সক্রিয় (পাবলিক)' : 'Active (Public)'}</option>
                  <option value="draft">{isBn ? 'ড্রাফট (লুকানো)' : 'Draft (Hidden)'}</option>
                  <option value="inactive">{isBn ? 'নিষ্ক্রিয় (লুকানো)' : 'Inactive (Hidden)'}</option>
                  <option value="out_of_stock">{isBn ? 'স্টক শেষ (দেখাবে)' : 'Out of Stock'}</option>
                  <option value="archived">{isBn ? 'আর্কাইভড (লুকানো)' : 'Archived (Hidden)'}</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {isBn ? 'সাপ্লায়ার সোর্স' : 'Supplier Source'}
                </label>
                <select
                  value={form.supplierSource}
                  onChange={(e) => setForm((p) => ({ ...p, supplierSource: e.target.value }))}
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white focus:border-[#0B5FD7] focus:outline-none"
                >
                  <option value="manual">manual (In-house)</option>
                  <option value="dropbazarbd-pending">dropbazarbd-pending</option>
                  <option value="shopemart-pending">shopemart-pending</option>
                  <option value="sample-local">sample-local</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {isBn ? 'সাপ্লায়ার SKU (প্রাইভেট)' : 'Supplier SKU (admin-only)'}
                </label>
                <input
                  value={form.supplierSku}
                  onChange={(e) => setForm((p) => ({ ...p, supplierSku: e.target.value }))}
                  placeholder={isBn ? 'ঐচ্ছিক' : 'Optional'}
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 font-mono text-xs focus:border-[#0B5FD7] focus:outline-none"
                />
              </div>

              <div className="sm:col-span-2 pt-2 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {isBn ? 'ঢাকায় ডেলিভারি' : 'Dhaka Delivery'}
                  </label>
                  <input
                    value={form.deliveryEstimateDhaka}
                    onChange={(e) => setForm((p) => ({ ...p, deliveryEstimateDhaka: e.target.value }))}
                    placeholder="1-2 working days"
                    className="w-full h-9 px-3 rounded-lg border border-slate-300 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {isBn ? 'ঢাকার বাইরে ডেলিভারি' : 'Outside Dhaka'}
                  </label>
                  <input
                    value={form.deliveryEstimateOutside}
                    onChange={(e) => setForm((p) => ({ ...p, deliveryEstimateOutside: e.target.value }))}
                    placeholder="3-5 working days"
                    className="w-full h-9 px-3 rounded-lg border border-slate-300 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {isBn ? 'রিটার্ন সময়সীমা (দিন)' : 'Return Days'}
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={365}
                    value={form.returnWindowDays}
                    onChange={(e) => setForm((p) => ({ ...p, returnWindowDays: e.target.value }))}
                    className="w-full h-9 px-3 rounded-lg border border-slate-300 text-xs tabular-nums"
                  />
                </div>
              </div>
            </div>
          )}

          {section === 'images' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    {isBn ? 'প্রোডাক্ট গ্যালারি (সর্বোচ্চ ৬টি ছবি)' : 'Product Gallery (Up to 6 Images)'}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {isBn
                      ? 'সরাসরি আপলোড বা https:// লিংক দিন। ১ম ছবিটি মূল থাম্বনেইল হবে।'
                      : 'Upload directly or paste an https:// URL. Image #1 is the primary thumbnail.'}
                  </p>
                </div>
                {form.images.length < 6 && (
                  <button
                    type="button"
                    onClick={() =>
                      setForm((p) => ({
                        ...p,
                        images: [...p.images, { url: '', alt: p.name || '' }],
                      }))
                    }
                    className="h-8 px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{isBn ? 'ছবি যোগ করুন' : 'Add Image'}</span>
                  </button>
                )}
              </div>

              <div className="space-y-3">
                {form.images.map((img, idx) => {
                  const rowValid = !img.url.trim() || isValidImageUrl(img.url);
                  return (
                    <div
                      key={idx}
                      className="rounded-xl border border-slate-200 bg-slate-50 p-3 flex flex-wrap sm:flex-nowrap items-center gap-3"
                    >
                      <div className="w-16 h-16 rounded-lg border border-slate-200 bg-white overflow-hidden shrink-0 flex items-center justify-center text-xs font-bold text-slate-400">
                        {img.url.trim() && rowValid ? (
                          <img
                            src={img.url.trim()}
                            alt={img.alt || `Preview ${idx + 1}`}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <span>#{idx + 1}</span>
                        )}
                      </div>
                      <div className="flex-1 min-w-[200px] space-y-1.5">
                        <input
                          placeholder={
                            idx === 0
                              ? isBn ? 'মূল ছবির URL (https://...)' : 'Primary Image URL (https://...)'
                              : isBn ? `ছবি #${idx + 1} URL` : `Image #${idx + 1} URL`
                          }
                          value={img.url}
                          onChange={(e) => {
                            const val = e.target.value;
                            setForm((p) => {
                              const next = [...p.images];
                              next[idx] = { ...next[idx], url: val };
                              return { ...p, images: next };
                            });
                          }}
                          className={`w-full h-9 px-3 rounded-lg border text-xs bg-white ${
                            rowValid ? 'border-slate-300' : 'border-red-400 bg-red-50'
                          }`}
                        />
                        <input
                          placeholder={isBn ? 'ছবির বর্ণনা / Alt টেক্সট (SEO)' : 'Image alt text (SEO)'}
                          value={img.alt}
                          onChange={(e) => {
                            const val = e.target.value;
                            setForm((p) => {
                              const next = [...p.images];
                              next[idx] = { ...next[idx], alt: val };
                              return { ...p, images: next };
                            });
                          }}
                          className="w-full h-8 px-3 rounded-lg border border-slate-200 text-xs bg-white"
                        />
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <ImageUploadButton
                          compact
                          folder="products"
                          onUploaded={(url) =>
                            setForm((p) => {
                              const next = [...p.images];
                              next[idx] = { ...next[idx], url };
                              return { ...p, images: next };
                            })
                          }
                          onError={(msg) => showToast(msg, 'error')}
                        />
                        {idx > 0 && (
                          <button
                            type="button"
                            aria-label="Move image up"
                            onClick={() =>
                              setForm((p) => {
                                const next = [...p.images];
                                [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
                                return { ...p, images: next };
                              })
                            }
                            className="w-8 h-8 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 flex items-center justify-center text-slate-600 cursor-pointer"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {idx < form.images.length - 1 && (
                          <button
                            type="button"
                            aria-label="Move image down"
                            onClick={() =>
                              setForm((p) => {
                                const next = [...p.images];
                                [next[idx], next[idx + 1]] = [next[idx + 1], next[idx]];
                                return { ...p, images: next };
                              })
                            }
                            className="w-8 h-8 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 flex items-center justify-center text-slate-600 cursor-pointer"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {form.images.length > 1 && (
                          <button
                            type="button"
                            aria-label="Remove image"
                            onClick={() =>
                              setForm((p) => ({
                                ...p,
                                images: p.images.filter((_, i) => i !== idx),
                              }))
                            }
                            className="w-8 h-8 rounded-lg border border-red-200 bg-white hover:bg-red-50 flex items-center justify-center text-red-600 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {!prodImageUrlValid && (
                <p className="text-xs font-semibold text-red-600">
                  {isBn
                    ? 'শুধুমাত্র https:// URL অথবা /assets/ ও /src/assets/ পাথ ব্যবহার করা যাবে।'
                    : 'Only https:// URLs or bundled /assets/ and /src/assets/ paths are allowed.'}
                </p>
              )}

              {/* Optional Product Video */}
              <div className="pt-4 border-t border-slate-200 space-y-3">
                <div className="flex items-start gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-blue-50 border border-blue-200 text-[#0B5FD7] flex items-center justify-center shrink-0">
                    <Video className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className="text-sm font-bold text-slate-900">
                      {isBn ? 'পণ্যের ভিডিও (ঐচ্ছিক)' : 'Product Video (Optional)'}
                    </h4>
                    <p className="text-xs text-slate-500">
                      {isBn
                        ? 'গ্যালারি/ফাইল থেকে সরাসরি MP4, WebM বা MOV ভিডিও আপলোড করুন (সর্বোচ্চ 100 MB, Cloudflare R2) অথবা YouTube, Shorts, Vimeo, Facebook/TikTok লিংক দিন।'
                        : 'Upload MP4, WebM, or MOV directly from device/gallery (up to 100 MB via Cloudflare R2), or paste a YouTube, Shorts, Vimeo, or Facebook/TikTok URL.'}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      {isBn ? 'ভিডিও URL (https://) বা সরাসরি আপলোড' : 'Video URL (https://) or Direct Upload'}
                    </label>
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="url"
                        value={form.videoUrl}
                        onChange={(e) => setForm((p) => ({ ...p, videoUrl: e.target.value }))}
                        placeholder="https://www.youtube.com/watch?v=... বা https://.../demo.mp4"
                        className={`flex-1 min-w-[200px] h-9 px-3 rounded-lg border text-xs bg-white ${
                          videoUrlValid ? 'border-slate-300' : 'border-red-400 bg-red-50'
                        }`}
                      />
                      <ImageUploadButton
                        compact
                        folder="videos"
                        kind="video"
                        label={isBn ? 'MP4 ভিডিও আপলোড' : 'Upload MP4 Video'}
                        onUploaded={(url) => {
                          setForm((p) => ({ ...p, videoUrl: url }));
                          showToast(
                            isBn ? 'ভিডিও সফলভাবে আপলোড হয়েছে।' : 'Video uploaded successfully.',
                            'success'
                          );
                        }}
                        onError={(msg) => showToast(msg, 'error')}
                      />
                    </div>
                    {!videoUrlValid && (
                      <p className="text-[11px] font-semibold text-red-600 mt-1">
                        {isBn
                          ? 'অবশ্যই https:// দিয়ে শুরু হওয়া সঠিক লিংক দিন।'
                          : 'Enter a valid URL starting with https://.'}
                      </p>
                    )}
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      {isBn ? 'ভিডিওর শিরোনাম (ঐচ্ছিক)' : 'Video Title (Optional)'}
                    </label>
                    <input
                      maxLength={120}
                      value={form.videoTitle}
                      onChange={(e) => setForm((p) => ({ ...p, videoTitle: e.target.value }))}
                      placeholder={
                        isBn
                          ? 'যেমন: আনবক্সিং ও ব্যবহারবিধি ভিডিও'
                          : 'e.g. Unboxing & quick demo video'
                      }
                      className="w-full h-9 px-3 rounded-lg border border-slate-300 text-xs bg-white"
                    />
                  </div>
                </div>

                {parsedVideoPreview && (
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="inline-flex items-center gap-1.5 font-bold text-slate-800">
                        <Play className="w-3.5 h-3.5 text-[#0B5FD7]" />
                        {isBn ? 'লাইভ প্রিভিউ' : 'Live Preview'} · {parsedVideoPreview.platformLabel}
                      </span>
                      <a
                        href={parsedVideoPreview.originalUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[#0B5FD7] hover:underline inline-flex items-center gap-1 font-semibold"
                      >
                        {isBn ? 'নতুন ট্যাবে খুলুন' : 'Open'}
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                    {(parsedVideoPreview.kind === 'youtube' || parsedVideoPreview.kind === 'vimeo') &&
                    parsedVideoPreview.embedUrl ? (
                      <div className="aspect-video w-full rounded-lg overflow-hidden bg-slate-900 border border-slate-200">
                        <iframe
                          src={parsedVideoPreview.embedUrl}
                          title={form.videoTitle || form.name || 'Product video preview'}
                          loading="lazy"
                          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                          allowFullScreen
                          className="w-full h-full border-0"
                        />
                      </div>
                    ) : parsedVideoPreview.kind === 'direct' ? (
                      <video
                        src={parsedVideoPreview.originalUrl}
                        controls
                        preload="metadata"
                        className="w-full max-h-64 rounded-lg bg-slate-900"
                      />
                    ) : (
                      <p className="text-[11px] text-slate-600">
                        {isBn
                          ? `এই ${parsedVideoPreview.platformLabel} লিংকটি পণ্যের পেজে “ভিডিও দেখুন” বাটন হিসেবে দেখাবে।`
                          : `This ${parsedVideoPreview.platformLabel} link will appear as a clean “Watch Video” button on the product page.`}
                      </p>
                    )}
                  </div>
                )}
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="text-sm font-bold text-slate-900">
                      {isBn ? 'PDF / যেকোনো ফাইল আপলোড (Cloudflare R2)' : 'PDF / File Upload (Cloudflare R2)'}
                    </h4>
                    <p className="text-xs text-slate-500">
                      {isBn
                        ? 'PDF ম্যানুয়াল, সাইজ চার্ট, ক্যাটালগ, ছবি বা ভিডিও আপলোড করে HTTPS লিংক কপি করুন।'
                        : 'Upload a PDF manual, size guide, catalog, image, or video and copy its HTTPS link.'}
                    </p>
                  </div>
                  <ImageUploadButton
                    compact
                    folder="documents"
                    kind="any"
                    label={isBn ? 'PDF / ফাইল আপলোড' : 'Upload PDF / File'}
                    onUploaded={(url) => {
                      setUploadedFileUrl(url);
                      showToast(
                        isBn ? 'ফাইল আপলোড সম্পন্ন হয়েছে। লিংক কপি করুন।' : 'File uploaded. Ready to copy link.',
                        'success'
                      );
                    }}
                    onError={(msg) => showToast(msg, 'error')}
                  />
                </div>
                {uploadedFileUrl && (
                  <div className="flex flex-wrap items-center gap-2 rounded-lg bg-slate-50 border border-slate-200 p-2">
                    <input
                      type="text"
                      readOnly
                      value={uploadedFileUrl}
                      className="flex-1 min-w-[200px] h-8 px-2.5 rounded border border-slate-200 bg-white text-xs text-slate-700 font-mono"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard?.writeText(uploadedFileUrl);
                        showToast(isBn ? 'লিংক কপি হয়েছে।' : 'Link copied.', 'success');
                      }}
                      className="h-8 px-3 rounded-lg bg-[#0B5FD7] hover:bg-[#094DB0] text-white text-xs font-bold cursor-pointer"
                    >
                      {isBn ? 'কপি' : 'Copy'}
                    </button>
                    <a
                      href={uploadedFileUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="h-8 px-2.5 inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-100"
                    >
                      {isBn ? 'খুলুন' : 'Open'}
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                )}
              </div>

              {/* Optional External Reference / Demo Link */}
              <div className="pt-4 border-t border-slate-200 space-y-3">
                <div className="flex items-start gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center shrink-0">
                    <Link2 className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className="text-sm font-bold text-slate-900">
                      {isBn ? 'অতিরিক্ত / রেফারেন্স লিংক (ঐচ্ছিক)' : 'Extra / Reference Link (Optional)'}
                    </h4>
                    <p className="text-xs text-slate-500">
                      {isBn
                        ? 'যেমন: সাইজ গাইড, ইউজার ম্যানুয়াল, অফিশিয়াল ব্র্যান্ড পেজ বা ডেমো লিংক।'
                        : 'Optional link such as size guide, user manual, brand page, or demo URL.'}
                    </p>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      {isBn ? 'লিংক URL (https://)' : 'Link URL (https://)'}
                    </label>
                    <input
                      type="url"
                      value={form.externalLinkUrl}
                      onChange={(e) => setForm((p) => ({ ...p, externalLinkUrl: e.target.value }))}
                      placeholder="https://example.com/size-guide"
                      className={`w-full h-9 px-3 rounded-lg border text-xs bg-white ${
                        externalLinkUrlValid ? 'border-slate-300' : 'border-red-400 bg-red-50'
                      }`}
                    />
                    {!externalLinkUrlValid && (
                      <p className="text-[11px] font-semibold text-red-600 mt-1">
                        {isBn
                          ? 'অবশ্যই https:// দিয়ে শুরু হতে হবে।'
                          : 'Must start with https://.'}
                      </p>
                    )}
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      {isBn ? 'বাটনের নাম (ঐচ্ছিক)' : 'Button Label (Optional)'}
                    </label>
                    <input
                      maxLength={80}
                      value={form.externalLinkLabel}
                      onChange={(e) => setForm((p) => ({ ...p, externalLinkLabel: e.target.value }))}
                      placeholder={isBn ? 'যেমন: সাইজ গাইড দেখুন' : 'e.g. View Size Guide'}
                      className="w-full h-9 px-3 rounded-lg border border-slate-300 text-xs bg-white"
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          {section === 'details' && (
            <div className="space-y-5">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="drawer-prod-desc" className="font-semibold text-slate-700">
                    {isBn ? 'বিস্তারিত বিবরণ (ইংরেজি)' : 'Full Description (English)'}
                  </label>
                  <span className="text-slate-500 tabular-nums">{form.description.length}/1500</span>
                </div>
                <textarea
                  id="drawer-prod-desc"
                  rows={5}
                  maxLength={1500}
                  value={form.description}
                  onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
                  placeholder={isBn ? 'পণ্যের মান, ব্যবহারবিধি ও গুরুত্বপূর্ণ তথ্য লিখুন...' : 'Write product quality, usage details, and key info...'}
                  className="w-full p-3 rounded-lg border border-slate-300 text-sm focus:border-[#0B5FD7] focus:outline-none"
                />
              </div>
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="drawer-prod-desc-bn" className="font-semibold text-slate-700">
                    {isBn ? 'বিস্তারিত বিবরণ (বাংলা — ঐচ্ছিক)' : 'Full Description (Bangla — optional)'}
                  </label>
                  <span className="text-slate-500 tabular-nums">{form.descriptionBn.length}/1500</span>
                </div>
                <textarea
                  id="drawer-prod-desc-bn"
                  rows={4}
                  maxLength={1500}
                  value={form.descriptionBn}
                  onChange={(e) => setForm((p) => ({ ...p, descriptionBn: e.target.value }))}
                  placeholder={isBn ? 'বাংলা মোডে স্টোরফ্রন্টে দেখাবে (ফাঁকা থাকলে ইংরেজি দেখাবে)...' : 'Shown in Bangla storefront mode (falls back to English if empty)...'}
                  className="w-full p-3 rounded-lg border border-slate-300 text-sm focus:border-[#0B5FD7] focus:outline-none"
                />
              </div>

              {/* Variants (Sizes & Colors) */}
              <div
                id="editor-variants-section"
                className={`rounded-xl border p-4 space-y-3 transition-colors ${
                  needsSizeVariant
                    ? 'border-amber-300 bg-amber-50/70'
                    : 'border-slate-200 bg-slate-50'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <p className="text-xs font-bold text-slate-900">
                      {isBn
                        ? `ভ্যারিয়েন্ট — সাইজ ও কালার (${form.variants.length}/16)`
                        : `Variants — Sizes & Colors (${form.variants.length}/16)`}
                    </p>
                    {needsSizeVariant && (
                      <span className="px-2 py-0.5 rounded-full bg-amber-200 text-amber-950 text-[10px] font-bold">
                        {isBn ? 'সাইজ প্রয়োজন' : 'Size required'}
                      </span>
                    )}
                  </div>
                  {form.variants.length < 16 && (
                    <button
                      type="button"
                      onClick={() =>
                        setForm((p) => {
                          const idSet = new Set(p.variants.map((v) => v.id));
                          return {
                            ...p,
                            variants: [
                              ...p.variants,
                              {
                                id: makeVariantId('size', `opt-${Date.now().toString().slice(-4)}`, idSet),
                                type: 'size',
                                label: '',
                                value: '',
                                hex: '',
                              },
                            ],
                          };
                        })
                      }
                      className="h-7 px-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-800 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                      <span>{isBn ? 'নতুন সারি' : 'Add row'}</span>
                    </button>
                  )}
                </div>

                {/* One-tap Quick Size Picker */}
                <div className="rounded-lg border border-slate-200 bg-white p-3 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-slate-800">
                      {isBn
                        ? 'দ্রুত সাইজ যোগ করুন (ট্যাপ করে সিলেক্ট করুন):'
                        : 'Quick-add sizes (tap to toggle):'}
                    </span>
                    <div className="inline-flex rounded-lg border border-slate-300 bg-slate-50 overflow-hidden">
                      <button
                        type="button"
                        onClick={() => setSizeGroupTab('adult')}
                        className={`px-2.5 py-0.5 text-[11px] font-bold cursor-pointer ${
                          sizeGroupTab === 'adult'
                            ? 'bg-[#0F172A] text-white'
                            : 'text-slate-700 hover:bg-slate-200/70'
                        }`}
                      >
                        {isBn ? 'বড়দের' : 'Adult'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setSizeGroupTab('kids')}
                        className={`px-2.5 py-0.5 text-[11px] font-bold cursor-pointer ${
                          sizeGroupTab === 'kids'
                            ? 'bg-[#0F172A] text-white'
                            : 'text-slate-700 hover:bg-slate-200/70'
                        }`}
                      >
                        {isBn ? 'বাচ্চাদের (বয়স)' : 'Kids (Age)'}
                      </button>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {(sizeGroupTab === 'kids' ? KIDS_QUICK_SIZES : ADULT_QUICK_SIZES).map((sz) => {
                      const active = form.variants.some(
                        (v) => v.type === 'size' && v.label.trim().toLowerCase() === sz.toLowerCase()
                      );
                      return (
                        <button
                          key={sz}
                          type="button"
                          onClick={() => toggleQuickSize(sz)}
                          className={`h-7 px-2.5 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                            active
                              ? 'bg-[#0B5FD7] text-white border-[#0B5FD7]'
                              : 'bg-slate-50 text-slate-800 border-slate-300 hover:bg-blue-50 hover:border-blue-300'
                          }`}
                        >
                          {active ? `✓ ${sz}` : `+ ${sz}`}
                        </button>
                      );
                    })}
                  </div>
                  <div className="flex gap-1.5 pt-1">
                    <input
                      value={customSizeInput}
                      onChange={(e) => setCustomSizeInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddCustomSize();
                        }
                      }}
                      placeholder={
                        isBn
                          ? 'কাস্টম সাইজ (কমা দিয়ে): 38, 40, 42 বা 5-6 Years'
                          : 'Custom size(s), comma-separated: 38, 40, 42'
                      }
                      className="flex-1 h-8 px-2.5 rounded-lg border border-slate-300 bg-white text-xs focus:border-[#0B5FD7] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={handleAddCustomSize}
                      className="h-8 px-3 rounded-lg bg-[#0B5FD7] hover:bg-[#084BB0] text-white text-xs font-bold whitespace-nowrap cursor-pointer"
                    >
                      {isBn ? 'যোগ করুন' : 'Add'}
                    </button>
                  </div>
                </div>

                {form.variants.length === 0 ? (
                  <p className="text-xs text-slate-600">
                    {isBn
                      ? 'এখনো কোনো সাইজ বা কালার যোগ করা হয়নি। উপরের বাটন থেকে বেছে নিন।'
                      : 'No variants added yet. Tap a quick size above or add a row.'}
                  </p>
                ) : (
                  form.variants.map((v, idx) => (
                    <div key={v.id} className="grid grid-cols-12 gap-2 items-center">
                      <select
                        value={v.type}
                        onChange={(e) =>
                          setForm((p) => {
                            const next = [...p.variants];
                            next[idx] = { ...next[idx], type: e.target.value as 'color' | 'size' | 'edition' };
                            return { ...p, variants: next };
                          })
                        }
                        className="col-span-4 sm:col-span-3 h-8 px-2 rounded-lg border border-slate-300 bg-white text-xs"
                      >
                        <option value="size">Size</option>
                        <option value="color">Color</option>
                        <option value="edition">Edition</option>
                      </select>
                      <input
                        placeholder={isBn ? 'লেবেল (XL / Black)' : 'Label (XL / Black)'}
                        value={v.label}
                        onChange={(e) =>
                          setForm((p) => {
                            const next = [...p.variants];
                            next[idx] = { ...next[idx], label: e.target.value, value: e.target.value };
                            return { ...p, variants: next };
                          })
                        }
                        className="col-span-6 sm:col-span-5 h-8 px-2.5 rounded-lg border border-slate-300 bg-white text-xs"
                      />
                      {v.type === 'color' ? (
                        <input
                          placeholder="#000000"
                          value={v.hex || ''}
                          onChange={(e) =>
                            setForm((p) => {
                              const next = [...p.variants];
                              next[idx] = { ...next[idx], hex: e.target.value };
                              return { ...p, variants: next };
                            })
                          }
                          className="col-span-10 sm:col-span-3 h-8 px-2 rounded-lg border border-slate-300 bg-white text-xs font-mono"
                        />
                      ) : (
                        <span className="hidden sm:block sm:col-span-3" />
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          setForm((p) => ({
                            ...p,
                            variants: p.variants.filter((_, i) => i !== idx),
                          }))
                        }
                        className="col-span-2 sm:col-span-1 h-8 rounded-lg border border-red-200 bg-white hover:bg-red-50 flex items-center justify-center text-red-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))
                )}
              </div>

              {/* Features */}
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-bold text-slate-900">
                    {isBn ? `হাইলাইট / ফিচার (${form.features.length}/12)` : `Highlights / Features (${form.features.length}/12)`}
                  </p>
                  {form.features.length < 12 && (
                    <button
                      type="button"
                      onClick={() => setForm((p) => ({ ...p, features: [...p.features, ''] }))}
                      className="h-7 px-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-800 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                      <span>{isBn ? 'যোগ করুন' : 'Add'}</span>
                    </button>
                  )}
                </div>
                {form.features.map((feat, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <input
                      maxLength={160}
                      placeholder={isBn ? 'মূল বৈশিষ্ট্য লিখুন...' : 'Enter key bullet point...'}
                      value={feat}
                      onChange={(e) =>
                        setForm((p) => {
                          const next = [...p.features];
                          next[idx] = e.target.value;
                          return { ...p, features: next };
                        })
                      }
                      className="flex-1 h-8 px-2.5 rounded-lg border border-slate-300 bg-white text-xs"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setForm((p) => ({
                          ...p,
                          features: p.features.filter((_, i) => i !== idx),
                        }))
                      }
                      className="w-8 h-8 rounded-lg border border-red-200 bg-white hover:bg-red-50 flex items-center justify-center text-red-600 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>

              {/* Specs */}
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-bold text-slate-900">
                    {isBn ? `স্পেসিফিকেশন (${form.specs.length}/20)` : `Specifications (${form.specs.length}/20)`}
                  </p>
                  {form.specs.length < 20 && (
                    <button
                      type="button"
                      onClick={() =>
                        setForm((p) => ({
                          ...p,
                          specs: [...p.specs, { label: '', value: '' }],
                        }))
                      }
                      className="h-7 px-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-800 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                      <span>{isBn ? 'যোগ করুন' : 'Add'}</span>
                    </button>
                  )}
                </div>
                {form.specs.map((spec, idx) => (
                  <div key={idx} className="flex flex-wrap sm:flex-nowrap items-center gap-2">
                    <input
                      maxLength={60}
                      placeholder={isBn ? 'নাম (যেমন: ম্যাটেরিয়াল)' : 'Label (e.g. Material)'}
                      value={spec.label}
                      onChange={(e) =>
                        setForm((p) => {
                          const next = [...p.specs];
                          next[idx] = { ...next[idx], label: e.target.value };
                          return { ...p, specs: next };
                        })
                      }
                      className="w-full sm:w-44 h-8 px-2.5 rounded-lg border border-slate-300 bg-white text-xs"
                    />
                    <input
                      maxLength={140}
                      placeholder={isBn ? 'মান (যেমন: ১০০% কটন)' : 'Value (e.g. 100% Cotton)'}
                      value={spec.value}
                      onChange={(e) =>
                        setForm((p) => {
                          const next = [...p.specs];
                          next[idx] = { ...next[idx], value: e.target.value };
                          return { ...p, specs: next };
                        })
                      }
                      className="flex-1 h-8 px-2.5 rounded-lg border border-slate-300 bg-white text-xs"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setForm((p) => ({
                          ...p,
                          specs: p.specs.filter((_, i) => i !== idx),
                        }))
                      }
                      className="w-8 h-8 rounded-lg border border-red-200 bg-white hover:bg-red-50 flex items-center justify-center text-red-600 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {section === 'seo' && (
            <div className="space-y-5">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2.5">
                <p className="text-xs font-bold text-slate-900">
                  {isBn ? 'পণ্য ট্যাগ (হোমপেজ ও ফিল্টারে ব্যবহার হয়)' : 'Product Tags'}
                </p>
                <div className="flex flex-wrap gap-2">
                  {PRODUCT_TAGS.map((tag) => {
                    const active = form.tags.includes(tag);
                    return (
                      <button
                        key={tag}
                        type="button"
                        onClick={() =>
                          setForm((p) => ({
                            ...p,
                            tags: active ? p.tags.filter((t) => t !== tag) : [...p.tags, tag],
                          }))
                        }
                        className={`h-8 px-3 rounded-lg text-xs font-semibold capitalize border transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#0B5FD7] text-white border-[#0B5FD7]'
                            : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                        }`}
                      >
                        {tag}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2">
                <label htmlFor="drawer-prod-seo-tags" className="block text-xs font-bold text-slate-900">
                  {isBn
                    ? 'SEO ট্যাগ (seoTags — উপরের স্টোরফ্রন্ট ট্যাগ থেকে আলাদা)'
                    : 'SEO Tags (seoTags — separate from storefront tags above)'}
                </label>
                <input
                  id="drawer-prod-seo-tags"
                  value={form.seoTagsText}
                  onChange={(e) => setForm((p) => ({ ...p, seoTagsText: e.target.value }))}
                  placeholder="panjabi, cotton panjabi, eid collection (max 12, comma-separated)"
                  className="w-full h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs focus:border-[#0B5FD7] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                <AdminProductSeoFields
                  value={{
                    slug: form.slug,
                    seoTitle: form.seoTitle,
                    seoDescription: form.seoDescription,
                    primaryImageAlt: form.primaryImageAlt,
                    canonicalUrlOverride: form.canonicalUrlOverride,
                  }}
                  onChange={(patch) => setForm((p) => ({ ...p, ...patch }))}
                  productName={form.name}
                  productDescription={form.description}
                  categoryName={selectedCategory?.name || form.categorySlug}
                  sellingPrice={Number(form.sellingPrice || 0)}
                  primaryImageUrl={form.images[0]?.url || ''}
                  productId={form.id || undefined}
                  existingSlugs={existingProducts.map((item) => ({ id: item.id, slug: item.slug }))}
                  lang={lang}
                />
              </div>
            </div>
          )}

          {/* Readiness Checklist (bottom summary) */}
          {section !== 'ai' &&
            (publishCheck.blockingErrors.length > 0 ||
              publishCheck.warnings.length > 0 ||
              duplicateSkus.size > 0) && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs space-y-1">
              <p className="font-bold text-amber-900">
                {isBn ? 'পাবলিশ চেকলিস্ট' : 'Publish Readiness Checklist'}
              </p>
              {publishCheck.blockingErrors.map((err, i) => (
                <p key={`err-${i}`} className="text-red-700 font-medium">
                  · {localizePublishError(err, isBn)}
                </p>
              ))}
              {publishCheck.warnings.map((w, i) => (
                <p key={`warn-${i}`} className="text-amber-800">· {w}</p>
              ))}
              {duplicateSkus.size > 0 && (
                <p className="text-red-700">
                  · {isBn ? 'বিদ্যমান ডুপ্লিকেট SKU:' : 'Existing duplicate SKU(s):'} {[...duplicateSkus.keys()].join(', ')}
                </p>
              )}
            </div>
          )}
        </div>

        {/* Sticky Footer */}
        <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className="h-9 px-4 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer"
          >
            {isBn ? 'বাতিল' : 'Cancel'}
          </button>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={busy || !prodImageUrlValid}
              onClick={() => void handleSave('draft')}
              className="h-9 px-4 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-800 disabled:opacity-50 cursor-pointer"
            >
              {isBn ? 'ড্রাফট হিসেবে সেভ' : 'Save as Draft'}
            </button>
            {(form.status === 'draft' || form.isArchived) && (
              <button
                type="button"
                disabled={busy || !prodImageUrlValid}
                onClick={() => void handleSave('active')}
                className="h-9 px-5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
              >
                {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Live করুন</span>
              </button>
            )}
            <button
              type="button"
              disabled={busy || !prodImageUrlValid}
              onClick={() => void handleSave()}
              className="h-9 px-5 rounded-lg bg-[#0B5FD7] hover:bg-[#084BB0] text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
            >
              {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>
                {busy
                  ? isBn ? 'সংরক্ষণ হচ্ছে...' : 'Saving...'
                  : form.id
                  ? isBn ? 'আপডেট সেভ করুন' : 'Save Changes'
                  : isBn ? 'পণ্য সেভ করুন' : 'Save Product'}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
