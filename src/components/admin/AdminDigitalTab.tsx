import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  Download,
  Edit3,
  ExternalLink,
  FileText,
  Image as ImageIcon,
  Layers,
  Loader2,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { ImageUploadButton } from './ImageUploadButton';
import { adminSaveProduct } from '../../utils/firestoreDb';
import { formatBDT } from '../../utils/commerce';
import type {
  AdminProduct,
  DigitalAssetType,
  EbookPageItem,
  EbookPricingMode,
  ProductKind,
  PublicProduct,
} from '../../types/commerce';

interface AdminDigitalTabProps {
  products: PublicProduct[];
  liveAdminProducts: AdminProduct[];
  lang: 'en' | 'bn';
  onRefresh: () => Promise<void>;
  showToast: (text: string, tone?: 'info' | 'success' | 'error') => void;
  onOpenReader: (slug: string) => void;
  onOpenProduct: (slug: string) => void;
}

type FilterMode = 'all' | 'ebook' | 'digital';

interface EditorState {
  id?: string;
  productType: 'ebook' | 'digital';
  name: string;
  nameBn: string;
  slug: string;
  sku: string;
  brand: string;
  subcategory: string;
  coverUrl: string;
  description: string;
  descriptionBn: string;
  status: 'active' | 'draft' | 'archived';
  // eBook fields
  author: string;
  language: 'bn' | 'en' | 'bilingual';
  format: 'pdf' | 'pages' | 'both';
  pdfUrl: string;
  pages: EbookPageItem[];
  totalPages: string;
  freePreviewPages: string;
  pricingMode: EbookPricingMode;
  pricePerPage: string;
  fullPrice: string;
  originalPrice: string;
  isbnOrCode: string;
  allowDownloadAfterFullPurchase: boolean;
  // Digital product fields
  assetType: DigitalAssetType;
  fileUrl: string;
  previewUrl: string;
  fileSizeLabel: string;
  licenseType: 'personal' | 'commercial' | 'multi-device';
  deliveryNote: string;
}

const DIGITAL_ASSET_TYPES: Array<{ value: DigitalAssetType; labelEn: string; labelBn: string }> = [
  { value: 'pdf', labelEn: 'PDF Guide / Document', labelBn: 'PDF গাইড / ডকুমেন্ট' },
  { value: 'svg', labelEn: 'SVG / Vector Pack', labelBn: 'SVG / ভেক্টর প্যাক' },
  { value: 'template', labelEn: 'Design / Canva Template', labelBn: 'ডিজাইন / ক্যানভা টেমপ্লেট' },
  { value: 'planner', labelEn: 'Digital Planner / Printable', labelBn: 'ডিজিটাল প্ল্যানার / প্রিন্টেবল' },
  { value: 'course', labelEn: 'Online Course / Workshop', labelBn: 'অনলাইন কোর্স / ওয়ার্কশপ' },
  { value: 'software', labelEn: 'Software / Tool / App', labelBn: 'সফটওয়্যার / টুল / অ্যাপ' },
  { value: 'voucher', labelEn: 'Gift Card / Voucher', labelBn: 'গিফট কার্ড / ভাউচার' },
  { value: 'zip', labelEn: 'ZIP Asset Bundle', labelBn: 'ZIP ফাইল বান্ডেল' },
  { value: 'link', labelEn: 'External Access Link', labelBn: 'এক্সটারনাল অ্যাক্সেস লিংক' },
];

function slugifyLocal(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 72);
}

function inferProductKind(p: PublicProduct): ProductKind {
  if (p.productType === 'ebook' || p.productType === 'digital') return p.productType;
  if (p.categorySlug === 'ebooks-digital-books' || p.categorySlug === 'ebooks') return 'ebook';
  if (p.categorySlug === 'digital-products') return 'digital';
  return 'physical';
}

function buildEmptyEditor(kind: 'ebook' | 'digital'): EditorState {
  if (kind === 'ebook') {
    return {
      productType: 'ebook',
      name: '',
      nameBn: '',
      slug: '',
      sku: `EBK-${Date.now().toString().slice(-4)}`,
      brand: 'BazarMart BD Press',
      subcategory: 'Business & Self-Help',
      coverUrl: '',
      description: '',
      descriptionBn: '',
      status: 'active',
      author: '',
      language: 'bn',
      format: 'both',
      pdfUrl: '',
      pages: [
        { pageNumber: 1, title: 'অধ্যায় ১: পরিচিতি', imageUrl: '', textSummary: '' },
        { pageNumber: 2, title: 'অধ্যায় ২: মূল বিষয়বস্তু', imageUrl: '', textSummary: '' },
      ],
      totalPages: '10',
      freePreviewPages: '2',
      pricingMode: 'both',
      pricePerPage: '10',
      fullPrice: '99',
      originalPrice: '150',
      isbnOrCode: '',
      allowDownloadAfterFullPurchase: true,
      assetType: 'pdf',
      fileUrl: '',
      previewUrl: '',
      fileSizeLabel: '',
      licenseType: 'personal',
      deliveryNote: '',
    };
  }
  return {
    productType: 'digital',
    name: '',
    nameBn: '',
    slug: '',
    sku: `DIG-${Date.now().toString().slice(-4)}`,
    brand: 'BazarMart Digital',
    subcategory: 'Design & Canva Templates',
    coverUrl: '',
    description: '',
    descriptionBn: '',
    status: 'active',
    author: '',
    language: 'bn',
    format: 'pdf',
    pdfUrl: '',
    pages: [],
    totalPages: '1',
    freePreviewPages: '0',
    pricingMode: 'full_only',
    pricePerPage: '0',
    fullPrice: '199',
    originalPrice: '299',
    isbnOrCode: '',
    allowDownloadAfterFullPurchase: true,
    assetType: 'template',
    fileUrl: '',
    previewUrl: '',
    fileSizeLabel: '12 MB Bundle',
    licenseType: 'personal',
    deliveryNote: 'Order confirmation এর পর ডাউনলোড লিংক ও নির্দেশনা প্রদান করা হবে।',
  };
}

function editorFromProduct(p: PublicProduct): EditorState {
  const kind = inferProductKind(p) === 'ebook' ? 'ebook' : 'digital';
  const eb = p.ebookConfig;
  const da = p.digitalAsset;
  const isArchived = p.isArchived || p.status === 'archived';
  return {
    id: p.id,
    productType: kind,
    name: p.name || '',
    nameBn: p.nameBn || '',
    slug: p.slug || '',
    sku: p.sku || '',
    brand: p.brand || (kind === 'ebook' ? 'BazarMart BD Press' : 'BazarMart Digital'),
    subcategory: p.subcategory || (kind === 'ebook' ? 'Business & Self-Help' : 'Design & Canva Templates'),
    coverUrl: p.images?.[0]?.url || '',
    description: p.description || '',
    descriptionBn: p.descriptionBn || '',
    status: isArchived ? 'archived' : p.status === 'draft' ? 'draft' : 'active',
    author: eb?.author || '',
    language: eb?.language || 'bn',
    format: eb?.format || (eb?.pdfUrl && eb?.pages?.length ? 'both' : eb?.pdfUrl ? 'pdf' : 'pages'),
    pdfUrl: eb?.pdfUrl || '',
    pages: Array.isArray(eb?.pages)
      ? eb.pages.map((pg, idx) => ({
          pageNumber: pg.pageNumber || idx + 1,
          title: pg.title || '',
          imageUrl: pg.imageUrl || '',
          textSummary: pg.textSummary || '',
        }))
      : [],
    totalPages: String(eb?.totalPages ?? Math.max(1, eb?.pages?.length || 1)),
    freePreviewPages: String(eb?.freePreviewPages ?? 2),
    pricingMode: eb?.pricingMode || 'both',
    pricePerPage: String(eb?.pricePerPage ?? 10),
    fullPrice: String(eb?.fullPrice ?? p.sellingPrice ?? 99),
    originalPrice: p.originalPrice ? String(p.originalPrice) : '',
    isbnOrCode: eb?.isbnOrCode || '',
    allowDownloadAfterFullPurchase: eb?.allowDownloadAfterFullPurchase !== false,
    assetType: da?.assetType || 'template',
    fileUrl: da?.fileUrl || '',
    previewUrl: da?.previewUrl || '',
    fileSizeLabel: da?.fileSizeLabel || '',
    licenseType: da?.licenseType || 'personal',
    deliveryNote: da?.deliveryNote || '',
  };
}

export const AdminDigitalTab: React.FC<AdminDigitalTabProps> = ({
  products,
  liveAdminProducts,
  lang,
  onRefresh,
  showToast,
  onOpenReader,
  onOpenProduct,
}) => {
  const [filter, setFilter] = useState<FilterMode>('all');
  const [search, setSearch] = useState('');
  const [editor, setEditor] = useState<EditorState | null>(null);
  const [saving, setSaving] = useState(false);

  const liveIds = useMemo(() => new Set(liveAdminProducts.map((p) => p.id)), [liveAdminProducts]);

  const digitalItems = useMemo(() => {
    return products.filter((p) => {
      const k = inferProductKind(p);
      return k === 'ebook' || k === 'digital';
    });
  }, [products]);

  const ebookCount = useMemo(
    () => digitalItems.filter((p) => inferProductKind(p) === 'ebook').length,
    [digitalItems]
  );
  const digitalCount = digitalItems.length - ebookCount;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return digitalItems.filter((p) => {
      const k = inferProductKind(p);
      if (filter !== 'all' && k !== filter) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        (p.nameBn || '').toLowerCase().includes(q) ||
        p.slug.toLowerCase().includes(q) ||
        (p.ebookConfig?.author || '').toLowerCase().includes(q)
      );
    });
  }, [digitalItems, filter, search]);

  const openNew = (kind: 'ebook' | 'digital') => setEditor(buildEmptyEditor(kind));
  const openEdit = (p: PublicProduct) => setEditor(editorFromProduct(p));

  const updatePage = (idx: number, patch: Partial<EbookPageItem>) => {
    setEditor((prev) => {
      if (!prev) return prev;
      const next = prev.pages.map((pg, i) => (i === idx ? { ...pg, ...patch } : pg));
      return { ...prev, pages: next };
    });
  };

  const addPage = () => {
    setEditor((prev) => {
      if (!prev) return prev;
      const nextPages = [
        ...prev.pages,
        {
          pageNumber: prev.pages.length + 1,
          title: lang === 'bn' ? `পেজ ${prev.pages.length + 1}` : `Page ${prev.pages.length + 1}`,
          imageUrl: '',
          textSummary: '',
        },
      ];
      const nextTotal = Math.max(Number(prev.totalPages) || 0, nextPages.length);
      return { ...prev, pages: nextPages, totalPages: String(nextTotal) };
    });
  };

  const removePage = (idx: number) => {
    setEditor((prev) => {
      if (!prev) return prev;
      const nextPages = prev.pages
        .filter((_, i) => i !== idx)
        .map((pg, i) => ({ ...pg, pageNumber: i + 1 }));
      return { ...prev, pages: nextPages };
    });
  };

  const movePage = (idx: number, dir: -1 | 1) => {
    setEditor((prev) => {
      if (!prev) return prev;
      const target = idx + dir;
      if (target < 0 || target >= prev.pages.length) return prev;
      const copy = [...prev.pages];
      [copy[idx], copy[target]] = [copy[target], copy[idx]];
      return { ...prev, pages: copy.map((pg, i) => ({ ...pg, pageNumber: i + 1 })) };
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editor) return;
    if (!editor.name.trim()) {
      showToast(lang === 'bn' ? 'ইংরেজি শিরোনাম দিন।' : 'Please enter a title.', 'error');
      return;
    }

    const fullPriceNum = Math.max(0, Number(editor.fullPrice) || 0);
    const originalPriceNum = editor.originalPrice.trim()
      ? Math.max(0, Number(editor.originalPrice) || 0)
      : undefined;
    const pricePerPageNum = Math.max(0, Number(editor.pricePerPage) || 0);
    const totalPagesNum = Math.max(1, Math.round(Number(editor.totalPages) || editor.pages.length || 1));
    const freePreviewNum = Math.max(0, Math.min(totalPagesNum, Math.round(Number(editor.freePreviewPages) || 0)));

    if (editor.productType === 'ebook' && editor.pricingMode !== 'per_page_only' && fullPriceNum <= 0) {
      showToast(lang === 'bn' ? 'পুরো বইয়ের দাম ৳০ এর বেশি দিন।' : 'Enter a valid full book price.', 'error');
      return;
    }
    if (editor.productType === 'ebook' && editor.pricingMode !== 'full_only' && pricePerPageNum <= 0) {
      showToast(lang === 'bn' ? 'প্রতি পেজের দাম দিন।' : 'Enter a valid price per page.', 'error');
      return;
    }
    if (editor.productType === 'digital' && fullPriceNum <= 0) {
      showToast(lang === 'bn' ? 'ডিজিটাল প্রোডাক্টের দাম দিন।' : 'Enter a valid selling price.', 'error');
      return;
    }

    setSaving(true);
    try {
      const slug = slugifyLocal(editor.slug || editor.name) || `item-${Date.now()}`;
      const isEbook = editor.productType === 'ebook';
      const cleanedPages: EbookPageItem[] = isEbook
        ? editor.pages.map((pg, idx) => ({
            pageNumber: idx + 1,
            title: (pg.title || '').trim() || undefined,
            imageUrl: (pg.imageUrl || '').trim() || undefined,
            textSummary: (pg.textSummary || '').trim() || undefined,
          }))
        : [];

      const specs = isEbook
        ? [
            {
              label: 'Format',
              value:
                editor.format === 'both'
                  ? 'PDF + Interactive Reader Pages'
                  : editor.format === 'pdf'
                  ? 'PDF eBook'
                  : 'KDP Reader (Image / Vector Pages)',
            },
            ...(editor.author.trim() ? [{ label: 'Author', value: editor.author.trim() }] : []),
            {
              label: 'Language',
              value:
                editor.language === 'bn' ? 'বাংলা (Bengali)' : editor.language === 'en' ? 'English' : 'বাংলা & English',
            },
            { label: 'Total Pages', value: `${totalPagesNum} Pages` },
            { label: 'Free Preview', value: `Pages 1–${freePreviewNum}` },
          ]
        : [
            { label: 'Asset Format', value: editor.assetType.toUpperCase() },
            {
              label: 'License',
              value:
                editor.licenseType === 'commercial'
                  ? 'Commercial Use'
                  : editor.licenseType === 'multi-device'
                  ? 'Multi-Device License'
                  : 'Personal Use',
            },
            ...(editor.fileSizeLabel.trim() ? [{ label: 'File Size', value: editor.fileSizeLabel.trim() }] : []),
            { label: 'Delivery', value: 'Digital Download / Link' },
          ];

      const features = isEbook
        ? [
            `Amazon KDP-style interactive reader with Light, Sepia & Dark reading modes`,
            freePreviewNum > 0
              ? `First ${freePreviewNum} pages unlocked free as preview`
              : 'Instant digital book access',
            editor.pricingMode === 'both'
              ? `Flexible choice: Pay-Per-Page (৳${pricePerPageNum}/page) or Full Book (৳${fullPriceNum})`
              : editor.pricingMode === 'per_page_only'
              ? `Pay only for pages you read (৳${pricePerPageNum}/page)`
              : `One-time full eBook purchase (৳${fullPriceNum})`,
          ]
        : [
            `${editor.assetType.toUpperCase()} digital asset ready for instant delivery`,
            `License: ${editor.licenseType}`,
            ...(editor.deliveryNote.trim() ? [editor.deliveryNote.trim()] : []),
          ];

      await adminSaveProduct({
        id: editor.id,
        name: editor.name.trim(),
        nameBn: editor.nameBn.trim() || undefined,
        slug,
        sku: editor.sku.trim() || (isEbook ? `EBK-${Date.now().toString().slice(-4)}` : `DIG-${Date.now().toString().slice(-4)}`),
        brand: editor.brand.trim() || (isEbook ? 'BazarMart BD Press' : 'BazarMart Digital'),
        subcategory: editor.subcategory.trim() || (isEbook ? 'Business & Self-Help' : 'Digital Assets'),
        categorySlug: isEbook ? 'ebooks-digital-books' : 'digital-products',
        categoryName: isEbook ? 'eBooks & Digital Books' : 'Digital Products & Downloads',
        sellingPrice: fullPriceNum > 0 ? fullPriceNum : pricePerPageNum,
        originalPrice: originalPriceNum && originalPriceNum > fullPriceNum ? originalPriceNum : undefined,
        supplierCost: 0,
        applicableExpenses: 0,
        stock: 999,
        description:
          editor.description.trim() ||
          (isEbook ? `${editor.name.trim()} — interactive KDP-style eBook.` : `${editor.name.trim()} — digital downloadable product.`),
        descriptionBn: editor.descriptionBn.trim() || undefined,
        imageUrl: editor.coverUrl.trim() || undefined,
        images: editor.coverUrl.trim() ? [{ url: editor.coverUrl.trim(), alt: editor.name.trim() }] : undefined,
        features,
        specs,
        tags: ['new'],
        seoTags: isEbook ? ['ebook', 'kdp reader', 'digital book'] : ['digital product', editor.assetType],
        deliveryEstimateDhaka: isEbook ? 'Instant Digital Reader Access' : 'Digital Delivery',
        deliveryEstimateOutside: isEbook ? 'Instant Digital Reader Access' : 'Digital Delivery',
        returnWindowDays: 0,
        status: editor.status,
        isArchived: editor.status === 'archived',
        productType: editor.productType,
        ebookConfig: isEbook
          ? {
              author: editor.author.trim() || undefined,
              language: editor.language,
              format: editor.format,
              pdfUrl: editor.pdfUrl.trim() || undefined,
              pages: cleanedPages,
              totalPages: totalPagesNum,
              freePreviewPages: freePreviewNum,
              pricingMode: editor.pricingMode,
              pricePerPage: pricePerPageNum,
              fullPrice: fullPriceNum,
              isbnOrCode: editor.isbnOrCode.trim() || undefined,
              allowDownloadAfterFullPurchase: editor.allowDownloadAfterFullPurchase,
            }
          : undefined,
        digitalAsset: !isEbook
          ? {
              assetType: editor.assetType,
              fileUrl: editor.fileUrl.trim() || undefined,
              previewUrl: editor.previewUrl.trim() || undefined,
              fileSizeLabel: editor.fileSizeLabel.trim() || undefined,
              licenseType: editor.licenseType,
              deliveryNote: editor.deliveryNote.trim() || undefined,
            }
          : undefined,
      });

      showToast(
        lang === 'bn'
          ? `${isEbook ? 'ই-বুক (KDP)' : 'ডিজিটাল প্রোডাক্ট'} সফলভাবে সংরক্ষিত হয়েছে।`
          : `${isEbook ? 'eBook (KDP)' : 'Digital product'} saved successfully.`,
        'success'
      );
      setEditor(null);
      await onRefresh();
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : lang === 'bn' ? 'সংরক্ষণ করা যায়নি।' : 'Could not save item.',
        'error'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleToggleArchive = async (p: PublicProduct) => {
    const nextArchived = !p.isArchived;
    try {
      const kind = inferProductKind(p) === 'ebook' ? 'ebook' : 'digital';
      await adminSaveProduct({
        id: p.id,
        name: p.name,
        nameBn: p.nameBn,
        slug: p.slug,
        sku: p.sku,
        brand: p.brand,
        subcategory: p.subcategory,
        categorySlug: p.categorySlug,
        categoryName: p.categoryName,
        sellingPrice: p.sellingPrice,
        originalPrice: p.originalPrice,
        supplierCost: 0,
        applicableExpenses: 0,
        stock: p.stock || 999,
        description: p.description,
        descriptionBn: p.descriptionBn,
        images: p.images,
        features: p.features,
        specs: p.specs,
        tags: p.tags,
        status: nextArchived ? 'archived' : 'active',
        isArchived: nextArchived,
        productType: kind,
        ebookConfig: p.ebookConfig,
        digitalAsset: p.digitalAsset,
      });
      showToast(
        lang === 'bn'
          ? nextArchived
            ? 'আইটেম আর্কাইভ করা হয়েছে।'
            : 'আইটেম পুনরায় সক্রিয় করা হয়েছে।'
          : nextArchived
          ? 'Item archived.'
          : 'Item restored.',
        'success'
      );
      await onRefresh();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Action failed.', 'error');
    }
  };

  // Live savings calculation inside modal
  const paidPagesCount = editor
    ? Math.max(0, (Number(editor.totalPages) || 0) - (Number(editor.freePreviewPages) || 0))
    : 0;
  const perPageAllTotal = editor ? paidPagesCount * (Number(editor.pricePerPage) || 0) : 0;
  const fullBuyPrice = editor ? Number(editor.fullPrice) || 0 : 0;
  const savingsVsPerPage = perPageAllTotal - fullBuyPrice;

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] p-4 sm:p-6 shadow-xs flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-[#1D4ED8] bg-[#EFF6FF] border border-[#BFDBFE] px-2.5 py-0.5 rounded-full">
            <Sparkles className="w-3.5 h-3.5" />
            <span>{lang === 'bn' ? 'KDP স্টুডিও ও ডিজিটাল লাইব্রেরি' : 'KDP Studio & Digital Library'}</span>
          </div>
          <h2 className="text-xl sm:text-2xl font-extrabold text-[#0F172A]">
            {lang === 'bn' ? 'ই-বুকস (KDP) ও ডিজিটাল প্রোডাক্টস ম্যানেজার' : 'eBooks (KDP) & Digital Products Manager'}
          </h2>
          <p className="text-xs sm:text-sm text-[#475569] max-w-2xl">
            {lang === 'bn'
              ? 'PDF ফাইল অথবা ইমেজ/ভেক্টর পেজ দিয়ে Amazon KDP-স্টাইলের ই-বুক আপলোড করুন (ফ্রি প্রিভিউ + পেজ প্রতি দাম + একবারে কেনার অপশন)। পাশাপাশি যেকোনো ডিজিটাল প্রোডাক্ট লিস্ট করুন।'
              : 'Upload Amazon KDP-style eBooks as PDFs or image/vector page sequences with free previews, pay-per-page pricing, and one-time buy options, plus manage downloadable digital products.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => openNew('ebook')}
            className="h-10 px-4 rounded-xl bg-[#FFD814] hover:bg-[#F7CA00] border border-[#E0B100] text-[#0F1111] text-xs font-extrabold inline-flex items-center gap-1.5 shadow-xs cursor-pointer btn-press"
          >
            <BookOpen className="w-4 h-4" />
            <span>{lang === 'bn' ? '+ নতুন ই-বুক (KDP)' : '+ New eBook (KDP)'}</span>
          </button>
          <button
            type="button"
            onClick={() => openNew('digital')}
            className="h-10 px-4 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-extrabold inline-flex items-center gap-1.5 shadow-xs cursor-pointer btn-press"
          >
            <Download className="w-4 h-4" />
            <span>{lang === 'bn' ? '+ নতুন ডিজিটাল প্রোডাক্ট' : '+ New Digital Product'}</span>
          </button>
        </div>
      </div>

      {/* Filters & Search */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {([
            { id: 'all', label: lang === 'bn' ? `সবগুলো (${digitalItems.length})` : `All (${digitalItems.length})` },
            { id: 'ebook', label: lang === 'bn' ? `ই-বুকস KDP (${ebookCount})` : `eBooks KDP (${ebookCount})` },
            { id: 'digital', label: lang === 'bn' ? `ডিজিটাল প্রোডাক্টস (${digitalCount})` : `Digital Products (${digitalCount})` },
          ] as Array<{ id: FilterMode; label: string }>).map((pill) => (
            <button
              key={pill.id}
              type="button"
              onClick={() => setFilter(pill.id)}
              className={`h-9 px-3.5 rounded-full text-xs font-bold border transition-colors cursor-pointer ${
                filter === pill.id
                  ? 'bg-[#0F172A] text-white border-[#0F172A]'
                  : 'bg-white text-[#334155] border-[#CBD5E1] hover:bg-[#F8FAFC]'
              }`}
            >
              {pill.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={lang === 'bn' ? 'নাম, লেখক বা স্লাগ খুঁজুন...' : 'Search title, author, slug...'}
            className="w-full h-9 pl-9 pr-3 rounded-lg border border-[#CBD5E1] bg-white text-xs text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
          />
        </div>
      </div>

      {/* Items Grid */}
      {filtered.length === 0 ? (
        <div className="bg-white rounded-2xl border border-dashed border-[#CBD5E1] p-12 text-center space-y-3">
          <Layers className="w-9 h-9 text-[#94A3B8] mx-auto" />
          <p className="text-sm font-bold text-[#0F172A]">
            {lang === 'bn' ? 'কোনো ই-বুক বা ডিজিটাল প্রোডাক্ট পাওয়া যায়নি' : 'No eBooks or digital products found'}
          </p>
          <p className="text-xs text-[#64748B]">
            {lang === 'bn'
              ? 'উপরের বাটন থেকে নতুন ই-বুক অথবা ডিজিটাল প্রোডাক্ট যোগ করুন।'
              : 'Use the buttons above to upload your first eBook or digital product.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filtered.map((item) => {
            const isEbook = inferProductKind(item) === 'ebook';
            const isBuiltIn = !liveIds.has(item.id);
            const eb = item.ebookConfig;
            const da = item.digitalAsset;
            const cover = item.images?.[0]?.url;

            return (
              <div
                key={item.id}
                className="bg-white rounded-2xl border border-[#E2E8F0] overflow-hidden shadow-xs flex flex-col"
              >
                <div className="flex gap-3 p-4">
                  <div className="w-20 h-24 rounded-xl bg-[#F1F5F9] border border-[#E2E8F0] overflow-hidden shrink-0 flex items-center justify-center">
                    {cover ? (
                      <img src={cover} alt={item.name} className="w-full h-full object-cover" />
                    ) : isEbook ? (
                      <BookOpen className="w-7 h-7 text-[#64748B]" />
                    ) : (
                      <FileText className="w-7 h-7 text-[#64748B]" />
                    )}
                  </div>

                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wide ${
                          isEbook
                            ? 'bg-[#FEF3C7] text-[#92400E] border border-[#FDE68A]'
                            : 'bg-[#EFF6FF] text-[#1D4ED8] border border-[#BFDBFE]'
                        }`}
                      >
                        {isEbook ? 'KDP eBook' : `Digital · ${(da?.assetType || 'file').toUpperCase()}`}
                      </span>
                      {isBuiltIn && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#F1F5F9] text-[#475569] border border-[#CBD5E1]">
                          {lang === 'bn' ? 'স্টার্টার ডেমো' : 'Starter'}
                        </span>
                      )}
                      {item.isArchived && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#FEE2E2] text-[#B91C1C]">
                          {lang === 'bn' ? 'আর্কাইভড' : 'Archived'}
                        </span>
                      )}
                    </div>

                    <h3 className="text-sm font-extrabold text-[#0F172A] line-clamp-2 leading-snug">
                      {lang === 'bn' && item.nameBn ? item.nameBn : item.name}
                    </h3>

                    {isEbook ? (
                      <div className="text-[11px] text-[#475569] space-y-0.5">
                        <p className="font-bold text-[#0F172A] tabular-nums">
                          {eb?.pricingMode === 'per_page_only'
                            ? `${formatBDT(eb.pricePerPage)} / পেজ`
                            : `${formatBDT(eb?.fullPrice ?? item.sellingPrice)}${
                                eb?.pricingMode === 'both' ? ` · ${formatBDT(eb.pricePerPage)}/পেজ` : ''
                              }`}
                        </p>
                        <p>
                          {eb?.totalPages || 0} {lang === 'bn' ? 'পেজ' : 'pages'} ·{' '}
                          {eb?.freePreviewPages || 0} {lang === 'bn' ? 'ফ্রি প্রিভিউ' : 'free preview'} ·{' '}
                          {eb?.format === 'pdf'
                            ? 'PDF'
                            : eb?.format === 'both'
                            ? 'PDF + Pages'
                            : 'Image/Vector Pages'}
                        </p>
                      </div>
                    ) : (
                      <div className="text-[11px] text-[#475569] space-y-0.5">
                        <p className="font-bold text-[#0F172A] tabular-nums">
                          {formatBDT(item.sellingPrice)}
                          {item.originalPrice && item.originalPrice > item.sellingPrice && (
                            <span className="ml-1.5 text-[#94A3B8] line-through font-normal">
                              {formatBDT(item.originalPrice)}
                            </span>
                          )}
                        </p>
                        <p>
                          {da?.fileSizeLabel || 'Digital'} · {da?.licenseType || 'personal'} license
                        </p>
                      </div>
                    )}
                  </div>
                </div>

                <div className="mt-auto px-4 py-2.5 bg-[#F8FAFC] border-t border-[#E2E8F0] flex flex-wrap items-center gap-2">
                  {isEbook && (
                    <button
                      type="button"
                      onClick={() => onOpenReader(item.slug)}
                      className="h-8 px-2.5 rounded-lg bg-[#FFD814] hover:bg-[#F7CA00] border border-[#E0B100] text-[#0F1111] text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <BookOpen className="w-3.5 h-3.5" />
                      <span>{lang === 'bn' ? 'Reader প্রিভিউ' : 'Reader'}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => openEdit(item)}
                    className="h-8 px-2.5 rounded-lg bg-white hover:bg-[#F1F5F9] border border-[#CBD5E1] text-[#0F172A] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>{lang === 'bn' ? 'এডিট' : 'Edit'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenProduct(item.slug)}
                    className="h-8 px-2.5 rounded-lg bg-white hover:bg-[#F1F5F9] border border-[#CBD5E1] text-[#334155] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>{lang === 'bn' ? 'লাইভ' : 'Live'}</span>
                  </button>
                  {!isBuiltIn && (
                    <button
                      type="button"
                      onClick={() => void handleToggleArchive(item)}
                      className="ml-auto h-8 px-2.5 rounded-lg bg-white hover:bg-[#FEF2F2] border border-[#FECACA] text-[#B91C1C] text-[11px] font-bold cursor-pointer"
                    >
                      {item.isArchived
                        ? lang === 'bn'
                          ? 'পুনরুদ্ধার'
                          : 'Restore'
                        : lang === 'bn'
                        ? 'আর্কাইভ'
                        : 'Archive'}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Editor Modal */}
      {editor && (
        <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[2px] flex items-start justify-center overflow-y-auto p-3 sm:p-6">
          <form
            onSubmit={(e) => void handleSave(e)}
            className="w-full max-w-4xl bg-white rounded-2xl border border-[#CBD5E1] shadow-2xl overflow-hidden my-4"
          >
            <div className="px-5 py-4 bg-[#0F172A] text-white flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                {editor.productType === 'ebook' ? (
                  <BookOpen className="w-5 h-5 text-[#FFD814] shrink-0" />
                ) : (
                  <Download className="w-5 h-5 text-[#60A5FA] shrink-0" />
                )}
                <h3 className="text-base sm:text-lg font-extrabold truncate">
                  {editor.id
                    ? editor.productType === 'ebook'
                      ? lang === 'bn'
                        ? 'ই-বুক (KDP) সম্পাদনা করুন'
                        : 'Edit eBook (KDP)'
                      : lang === 'bn'
                      ? 'ডিজিটাল প্রোডাক্ট সম্পাদনা করুন'
                      : 'Edit Digital Product'
                    : editor.productType === 'ebook'
                    ? lang === 'bn'
                      ? 'নতুন ই-বুক (KDP) আপলোড করুন'
                      : 'Upload New eBook (KDP)'
                    : lang === 'bn'
                    ? 'নতুন ডিজিটাল প্রোডাক্ট যোগ করুন'
                    : 'Add New Digital Product'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setEditor(null)}
                className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 sm:p-6 space-y-6 max-h-[75vh] overflow-y-auto">
              {/* Shared Fields */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-[#334155] mb-1">
                    {lang === 'bn' ? 'শিরোনাম (ইংরেজি) *' : 'Title (English) *'}
                  </label>
                  <input
                    type="text"
                    required
                    value={editor.name}
                    onChange={(e) => {
                      const val = e.target.value;
                      setEditor((prev) =>
                        prev
                          ? { ...prev, name: val, slug: prev.id ? prev.slug : slugifyLocal(val) }
                          : prev
                      );
                    }}
                    placeholder="e.g. Complete Digital Marketing Playbook"
                    className="w-full h-10 px-3 rounded-lg border border-[#CBD5E1] text-sm text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#334155] mb-1">
                    {lang === 'bn' ? 'শিরোনাম (বাংলা)' : 'Title (Bengali)'}
                  </label>
                  <input
                    type="text"
                    value={editor.nameBn}
                    onChange={(e) => setEditor((p) => (p ? { ...p, nameBn: e.target.value } : p))}
                    placeholder="যেমন: সম্পূর্ণ ডিজিটাল মার্কেটিং গাইড"
                    className="w-full h-10 px-3 rounded-lg border border-[#CBD5E1] text-sm text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#334155] mb-1">Slug (URL)</label>
                  <input
                    type="text"
                    value={editor.slug}
                    onChange={(e) => setEditor((p) => (p ? { ...p, slug: e.target.value } : p))}
                    placeholder="auto-generated-from-title"
                    className="w-full h-10 px-3 rounded-lg border border-[#CBD5E1] font-mono text-xs text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-[#334155] mb-1">SKU</label>
                    <input
                      type="text"
                      value={editor.sku}
                      onChange={(e) => setEditor((p) => (p ? { ...p, sku: e.target.value } : p))}
                      className="w-full h-10 px-3 rounded-lg border border-[#CBD5E1] font-mono text-xs text-[#0F172A]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[#334155] mb-1">
                      {lang === 'bn' ? 'স্ট্যাটাস' : 'Status'}
                    </label>
                    <select
                      value={editor.status}
                      onChange={(e) =>
                        setEditor((p) =>
                          p ? { ...p, status: e.target.value as EditorState['status'] } : p
                        )
                      }
                      className="w-full h-10 px-2.5 rounded-lg border border-[#CBD5E1] text-xs font-bold text-[#0F172A] bg-white"
                    >
                      <option value="active">{lang === 'bn' ? 'প্রকাশিত (Active)' : 'Active'}</option>
                      <option value="draft">{lang === 'bn' ? 'ড্রাফট (Draft)' : 'Draft'}</option>
                      <option value="archived">{lang === 'bn' ? 'আর্কাইভড' : 'Archived'}</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Cover Image */}
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-[#334155]">
                  {lang === 'bn' ? 'কভার ছবি (HTTPS লিংক বা আপলোড)' : 'Cover Image (HTTPS URL or Upload)'}
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={editor.coverUrl}
                    onChange={(e) => setEditor((p) => (p ? { ...p, coverUrl: e.target.value } : p))}
                    placeholder="https://... অথবা সরাসরি আপলোড বাটন ক্লিক করুন"
                    className="flex-1 h-10 px-3 rounded-lg border border-[#CBD5E1] text-xs text-[#0F172A]"
                  />
                  <ImageUploadButton
                    kind="image"
                    folder="products"
                    label={lang === 'bn' ? 'কভার আপলোড' : 'Upload Cover'}
                    onUploaded={(url) => setEditor((p) => (p ? { ...p, coverUrl: url } : p))}
                    onError={(msg) => showToast(msg, 'error')}
                  />
                </div>
              </div>

              {/* Descriptions */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-[#334155] mb-1">
                    {lang === 'bn' ? 'বিবরণ (ইংরেজি)' : 'Description (English)'}
                  </label>
                  <textarea
                    rows={3}
                    value={editor.description}
                    onChange={(e) => setEditor((p) => (p ? { ...p, description: e.target.value } : p))}
                    className="w-full p-3 rounded-lg border border-[#CBD5E1] text-xs text-[#0F172A]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#334155] mb-1">
                    {lang === 'bn' ? 'বিবরণ (বাংলা)' : 'Description (Bengali)'}
                  </label>
                  <textarea
                    rows={3}
                    value={editor.descriptionBn}
                    onChange={(e) => setEditor((p) => (p ? { ...p, descriptionBn: e.target.value } : p))}
                    className="w-full p-3 rounded-lg border border-[#CBD5E1] text-xs text-[#0F172A]"
                  />
                </div>
              </div>

              {/* KDP eBook Configuration */}
              {editor.productType === 'ebook' ? (
                <div className="rounded-2xl border border-[#FDE68A] bg-[#FFFBEB] p-4 sm:p-5 space-y-5">
                  <div className="flex items-center gap-2 text-[#92400E]">
                    <BookOpen className="w-4 h-4" />
                    <h4 className="text-sm font-extrabold">
                      {lang === 'bn' ? 'Amazon KDP-স্টাইল ই-বুক সেটিংস' : 'Amazon KDP-Style eBook Settings'}
                    </h4>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-[#78350F] mb-1">
                        {lang === 'bn' ? 'লেখক / প্রকাশক' : 'Author / Publisher'}
                      </label>
                      <input
                        type="text"
                        value={editor.author}
                        onChange={(e) => setEditor((p) => (p ? { ...p, author: e.target.value } : p))}
                        placeholder="Author Name"
                        className="w-full h-10 px-3 rounded-lg border border-[#FCD34D] bg-white text-xs text-[#0F172A]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[#78350F] mb-1">
                        {lang === 'bn' ? 'ভাষা' : 'Language'}
                      </label>
                      <select
                        value={editor.language}
                        onChange={(e) =>
                          setEditor((p) =>
                            p ? { ...p, language: e.target.value as EditorState['language'] } : p
                          )
                        }
                        className="w-full h-10 px-3 rounded-lg border border-[#FCD34D] bg-white text-xs font-bold text-[#0F172A]"
                      >
                        <option value="bn">বাংলা (Bengali)</option>
                        <option value="en">English</option>
                        <option value="bilingual">বাংলা & English</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[#78350F] mb-1">
                        {lang === 'bn' ? 'বইয়ের ফরম্যাট' : 'Book Format'}
                      </label>
                      <select
                        value={editor.format}
                        onChange={(e) =>
                          setEditor((p) =>
                            p ? { ...p, format: e.target.value as EditorState['format'] } : p
                          )
                        }
                        className="w-full h-10 px-3 rounded-lg border border-[#FCD34D] bg-white text-xs font-bold text-[#0F172A]"
                      >
                        <option value="both">PDF + ইমেজ/ভেক্টর পেজ</option>
                        <option value="pdf">শুধু PDF ফাইল</option>
                        <option value="pages">শুধু ইমেজ/ভেক্টর পেজ</option>
                      </select>
                    </div>
                  </div>

                  {/* Pricing Mode & Numbers */}
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                    <div className="col-span-2 sm:col-span-1">
                      <label className="block text-xs font-bold text-[#78350F] mb-1">
                        {lang === 'bn' ? 'বিক্রয় মোড' : 'Pricing Mode'}
                      </label>
                      <select
                        value={editor.pricingMode}
                        onChange={(e) =>
                          setEditor((p) =>
                            p ? { ...p, pricingMode: e.target.value as EbookPricingMode } : p
                          )
                        }
                        className="w-full h-10 px-2 rounded-lg border border-[#FCD34D] bg-white text-xs font-bold text-[#0F172A]"
                      >
                        <option value="both">{lang === 'bn' ? 'উভয়ই (পেজ/ফুল)' : 'Both'}</option>
                        <option value="full_only">{lang === 'bn' ? 'শুধু পুরো বই' : 'Full Only'}</option>
                        <option value="per_page_only">{lang === 'bn' ? 'শুধু পেজ প্রতি' : 'Per-Page Only'}</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[#78350F] mb-1">
                        {lang === 'bn' ? 'পুরো বই (৳)' : 'Full Price (৳)'}
                      </label>
                      <input
                        type="number"
                        min="0"
                        value={editor.fullPrice}
                        onChange={(e) => setEditor((p) => (p ? { ...p, fullPrice: e.target.value } : p))}
                        className="w-full h-10 px-3 rounded-lg border border-[#FCD34D] bg-white text-xs font-bold text-[#0F172A]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[#78350F] mb-1">
                        {lang === 'bn' ? 'প্রতি পেজ (৳)' : 'Per Page (৳)'}
                      </label>
                      <input
                        type="number"
                        min="0"
                        value={editor.pricePerPage}
                        onChange={(e) => setEditor((p) => (p ? { ...p, pricePerPage: e.target.value } : p))}
                        className="w-full h-10 px-3 rounded-lg border border-[#FCD34D] bg-white text-xs font-bold text-[#0F172A]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[#78350F] mb-1">
                        {lang === 'bn' ? 'মোট পেজ' : 'Total Pages'}
                      </label>
                      <input
                        type="number"
                        min="1"
                        value={editor.totalPages}
                        onChange={(e) => setEditor((p) => (p ? { ...p, totalPages: e.target.value } : p))}
                        className="w-full h-10 px-3 rounded-lg border border-[#FCD34D] bg-white text-xs font-bold text-[#0F172A]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[#78350F] mb-1">
                        {lang === 'bn' ? 'ফ্রি প্রিভিউ পেজ' : 'Free Preview'}
                      </label>
                      <input
                        type="number"
                        min="0"
                        value={editor.freePreviewPages}
                        onChange={(e) =>
                          setEditor((p) => (p ? { ...p, freePreviewPages: e.target.value } : p))
                        }
                        className="w-full h-10 px-3 rounded-lg border border-[#FCD34D] bg-white text-xs font-bold text-[#0F172A]"
                      />
                    </div>
                  </div>

                  {/* Live Savings Calculation Banner */}
                  {editor.pricingMode === 'both' && paidPagesCount > 0 && (
                    <div className="rounded-xl bg-white border border-[#FCD34D] px-3.5 py-2.5 text-xs text-[#0F172A] flex flex-wrap items-center justify-between gap-2">
                      <span>
                        {lang === 'bn'
                          ? `পেইড পেজ: ${paidPagesCount}টি × ${formatBDT(Number(editor.pricePerPage) || 0)} = ${formatBDT(perPageAllTotal)}`
                          : `Paid pages: ${paidPagesCount} × ${formatBDT(Number(editor.pricePerPage) || 0)} = ${formatBDT(perPageAllTotal)}`}
                      </span>
                      <span
                        className={`font-extrabold ${
                          savingsVsPerPage > 0 ? 'text-[#047857]' : 'text-[#475569]'
                        }`}
                      >
                        {savingsVsPerPage > 0
                          ? lang === 'bn'
                            ? `একবারে ${formatBDT(fullBuyPrice)} দিলে পাঠকের সাশ্রয় ${formatBDT(savingsVsPerPage)}`
                            : `Full purchase saves readers ${formatBDT(savingsVsPerPage)}`
                          : lang === 'bn'
                          ? `পুরো বইয়ের দাম: ${formatBDT(fullBuyPrice)}`
                          : `Full price: ${formatBDT(fullBuyPrice)}`}
                      </span>
                    </div>
                  )}

                  {/* PDF Upload */}
                  {(editor.format === 'pdf' || editor.format === 'both') && (
                    <div className="space-y-1.5">
                      <label className="block text-xs font-bold text-[#78350F]">
                        {lang === 'bn' ? 'PDF ফাইল আপলোড বা HTTPS লিংক' : 'PDF File Upload or HTTPS URL'}
                      </label>
                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          type="text"
                          value={editor.pdfUrl}
                          onChange={(e) => setEditor((p) => (p ? { ...p, pdfUrl: e.target.value } : p))}
                          placeholder="https://.../book.pdf"
                          className="flex-1 h-10 px-3 rounded-lg border border-[#FCD34D] bg-white text-xs text-[#0F172A]"
                        />
                        <ImageUploadButton
                          kind="pdf"
                          folder="documents"
                          label={lang === 'bn' ? 'PDF আপলোড' : 'Upload PDF'}
                          onUploaded={(url) => setEditor((p) => (p ? { ...p, pdfUrl: url } : p))}
                          onError={(msg) => showToast(msg, 'error')}
                        />
                      </div>
                    </div>
                  )}

                  {/* Image / Vector Pages Builder */}
                  {(editor.format === 'pages' || editor.format === 'both') && (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#78350F]">
                          <ImageIcon className="w-4 h-4" />
                          <span>
                            {lang === 'bn'
                              ? `ইমেজ / ভেক্টর পেজ বিল্ডার (${editor.pages.length} পেজ)`
                              : `Image / Vector Pages Builder (${editor.pages.length} pages)`}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={addPage}
                          className="h-8 px-3 rounded-lg bg-[#0F172A] hover:bg-[#1E293B] text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>{lang === 'bn' ? 'পেজ যোগ করুন' : 'Add Page'}</span>
                        </button>
                      </div>

                      <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
                        {editor.pages.map((pg, idx) => (
                          <div
                            key={`pg-${idx}`}
                            className="rounded-xl bg-white border border-[#FDE68A] p-3 space-y-2"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[11px] font-extrabold text-[#92400E] px-2 py-0.5 rounded bg-[#FEF3C7]">
                                Page {idx + 1}
                                {idx + 1 <= (Number(editor.freePreviewPages) || 0)
                                  ? lang === 'bn'
                                    ? ' · ফ্রি প্রিভিউ'
                                    : ' · Free'
                                  : ''}
                              </span>
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  disabled={idx === 0}
                                  onClick={() => movePage(idx, -1)}
                                  className="w-7 h-7 rounded border border-[#E2E8F0] flex items-center justify-center disabled:opacity-30 cursor-pointer"
                                  aria-label="Move up"
                                >
                                  <ArrowUp className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  disabled={idx === editor.pages.length - 1}
                                  onClick={() => movePage(idx, 1)}
                                  className="w-7 h-7 rounded border border-[#E2E8F0] flex items-center justify-center disabled:opacity-30 cursor-pointer"
                                  aria-label="Move down"
                                >
                                  <ArrowDown className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => removePage(idx)}
                                  className="w-7 h-7 rounded border border-[#FECACA] text-[#B91C1C] flex items-center justify-center cursor-pointer"
                                  aria-label="Remove page"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>

                            <input
                              type="text"
                              value={pg.title || ''}
                              onChange={(e) => updatePage(idx, { title: e.target.value })}
                              placeholder={lang === 'bn' ? 'পেজ শিরোনাম / অধ্যায়' : 'Page title / chapter'}
                              className="w-full h-9 px-3 rounded-lg border border-[#CBD5E1] text-xs text-[#0F172A]"
                            />

                            <div className="flex flex-col sm:flex-row gap-2">
                              <input
                                type="text"
                                value={pg.imageUrl || ''}
                                onChange={(e) => updatePage(idx, { imageUrl: e.target.value })}
                                placeholder="SVG / PNG / JPG / WebP HTTPS URL (optional)"
                                className="flex-1 h-9 px-3 rounded-lg border border-[#CBD5E1] text-xs text-[#0F172A]"
                              />
                              <ImageUploadButton
                                compact
                                kind="image"
                                accept="image/svg+xml,image/jpeg,image/png,image/webp,image/avif,.svg,.png,.jpg,.webp"
                                folder="products"
                                label={lang === 'bn' ? 'ছবি/SVG' : 'Upload Page'}
                                onUploaded={(url) => updatePage(idx, { imageUrl: url })}
                                onError={(msg) => showToast(msg, 'error')}
                              />
                            </div>

                            <textarea
                              rows={2}
                              value={pg.textSummary || ''}
                              onChange={(e) => updatePage(idx, { textSummary: e.target.value })}
                              placeholder={
                                lang === 'bn'
                                  ? 'পাঠ্য সারাংশ বা পেজের লেখা (ছবি না দিলে Reader-এ বইয়ের পাতার মতো দেখাবে)'
                                  : 'Page text / summary (rendered as a Kindle page when no image is set)'
                              }
                              className="w-full p-2.5 rounded-lg border border-[#CBD5E1] text-xs text-[#0F172A]"
                            />
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <label className="inline-flex items-center gap-2 text-xs font-bold text-[#78350F] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editor.allowDownloadAfterFullPurchase}
                      onChange={(e) =>
                        setEditor((p) =>
                          p ? { ...p, allowDownloadAfterFullPurchase: e.target.checked } : p
                        )
                      }
                      className="rounded border-[#FCD34D]"
                    />
                    <span>
                      {lang === 'bn'
                        ? 'পুরো বই কেনার পর ডাউনলোড সুবিধা অনুমোদন করুন'
                        : 'Allow download after full purchase'}
                    </span>
                  </label>
                </div>
              ) : (
                /* Digital Product Fields */
                <div className="rounded-2xl border border-[#BFDBFE] bg-[#EFF6FF] p-4 sm:p-5 space-y-4">
                  <div className="flex items-center gap-2 text-[#1E3A8A]">
                    <Download className="w-4 h-4" />
                    <h4 className="text-sm font-extrabold">
                      {lang === 'bn' ? 'ডিজিটাল প্রোডাক্ট ও ডেলিভারি সেটিংস' : 'Digital Product & Delivery Settings'}
                    </h4>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-[#1E3A8A] mb-1">
                        {lang === 'bn' ? 'ফাইলের ধরন' : 'Asset Type'}
                      </label>
                      <select
                        value={editor.assetType}
                        onChange={(e) =>
                          setEditor((p) =>
                            p ? { ...p, assetType: e.target.value as DigitalAssetType } : p
                          )
                        }
                        className="w-full h-10 px-3 rounded-lg border border-[#93C5FD] bg-white text-xs font-bold text-[#0F172A]"
                      >
                        {DIGITAL_ASSET_TYPES.map((dt) => (
                          <option key={dt.value} value={dt.value}>
                            {lang === 'bn' ? dt.labelBn : dt.labelEn}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[#1E3A8A] mb-1">
                        {lang === 'bn' ? 'বিক্রয় মূল্য (৳) *' : 'Selling Price (৳) *'}
                      </label>
                      <input
                        type="number"
                        min="1"
                        required
                        value={editor.fullPrice}
                        onChange={(e) => setEditor((p) => (p ? { ...p, fullPrice: e.target.value } : p))}
                        className="w-full h-10 px-3 rounded-lg border border-[#93C5FD] bg-white text-xs font-bold text-[#0F172A]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[#1E3A8A] mb-1">
                        {lang === 'bn' ? 'পূর্বের দাম (ঐচ্ছিক)' : 'Original Price (Optional)'}
                      </label>
                      <input
                        type="number"
                        min="0"
                        value={editor.originalPrice}
                        onChange={(e) =>
                          setEditor((p) => (p ? { ...p, originalPrice: e.target.value } : p))
                        }
                        className="w-full h-10 px-3 rounded-lg border border-[#93C5FD] bg-white text-xs text-[#0F172A]"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-xs font-bold text-[#1E3A8A]">
                      {lang === 'bn' ? 'মূল ডাউনলোড ফাইল / লিংক' : 'Deliverable File Upload / HTTPS URL'}
                    </label>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        value={editor.fileUrl}
                        onChange={(e) => setEditor((p) => (p ? { ...p, fileUrl: e.target.value } : p))}
                        placeholder="https://... (PDF, ZIP, SVG, Drive/R2 link)"
                        className="flex-1 h-10 px-3 rounded-lg border border-[#93C5FD] bg-white text-xs text-[#0F172A]"
                      />
                      <ImageUploadButton
                        kind="any"
                        folder="documents"
                        label={lang === 'bn' ? 'ফাইল আপলোড' : 'Upload File'}
                        onUploaded={(url) => setEditor((p) => (p ? { ...p, fileUrl: url } : p))}
                        onError={(msg) => showToast(msg, 'error')}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-[#1E3A8A] mb-1">
                        {lang === 'bn' ? 'ফাইলের সাইজ লেবেল' : 'File Size Label'}
                      </label>
                      <input
                        type="text"
                        value={editor.fileSizeLabel}
                        onChange={(e) =>
                          setEditor((p) => (p ? { ...p, fileSizeLabel: e.target.value } : p))
                        }
                        placeholder="e.g. 18 MB Bundle / 45-page PDF"
                        className="w-full h-10 px-3 rounded-lg border border-[#93C5FD] bg-white text-xs text-[#0F172A]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[#1E3A8A] mb-1">
                        {lang === 'bn' ? 'লাইসেন্সের ধরন' : 'License Type'}
                      </label>
                      <select
                        value={editor.licenseType}
                        onChange={(e) =>
                          setEditor((p) =>
                            p
                              ? {
                                  ...p,
                                  licenseType: e.target.value as EditorState['licenseType'],
                                }
                              : p
                          )
                        }
                        className="w-full h-10 px-3 rounded-lg border border-[#93C5FD] bg-white text-xs font-bold text-[#0F172A]"
                      >
                        <option value="personal">{lang === 'bn' ? 'ব্যক্তিগত ব্যবহার (Personal)' : 'Personal Use'}</option>
                        <option value="commercial">{lang === 'bn' ? 'বাণিজ্যিক ব্যবহার (Commercial)' : 'Commercial Use'}</option>
                        <option value="multi-device">{lang === 'bn' ? 'মাল্টি-ডিভাইস লাইসেন্স' : 'Multi-Device License'}</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-[#1E3A8A] mb-1">
                      {lang === 'bn' ? 'ডেলিভারি নির্দেশনা' : 'Delivery Note'}
                    </label>
                    <input
                      type="text"
                      value={editor.deliveryNote}
                      onChange={(e) =>
                        setEditor((p) => (p ? { ...p, deliveryNote: e.target.value } : p))
                      }
                      className="w-full h-10 px-3 rounded-lg border border-[#93C5FD] bg-white text-xs text-[#0F172A]"
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="px-5 py-4 bg-[#F8FAFC] border-t border-[#E2E8F0] flex flex-wrap items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setEditor(null)}
                className="h-10 px-4 rounded-xl border border-[#CBD5E1] bg-white text-xs font-bold text-[#334155] cursor-pointer"
              >
                {lang === 'bn' ? 'বাতিল' : 'Cancel'}
              </button>
              <button
                type="submit"
                disabled={saving}
                className="h-10 px-5 rounded-xl bg-[#0F172A] hover:bg-[#1E293B] text-white text-xs font-extrabold inline-flex items-center gap-2 disabled:opacity-60 cursor-pointer"
              >
                {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>
                  {saving
                    ? lang === 'bn'
                      ? 'সংরক্ষণ হচ্ছে...'
                      : 'Saving...'
                    : lang === 'bn'
                    ? 'সংরক্ষণ ও প্রকাশ করুন'
                    : 'Save & Publish'}
                </span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
