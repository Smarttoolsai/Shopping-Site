import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Loader2,
  Upload,
  X,
} from 'lucide-react';
import { adminSaveProduct } from '../../utils/firestoreDb';
import { isValidImageUrl } from '../../utils/validation';
import { normalizeSku } from '../../utils/productValidation';
import { formatBDT } from '../../utils/commerce';
import {
  isFallbackCategorySlug,
  suggestProductCategory,
} from '../../utils/autoCategorizer';
import type { AdminProduct, Category, PublicProduct } from '../../types/commerce';

interface ParsedImportRow {
  rowNum: number;
  name: string;
  sku: string;
  categorySlug: string;
  categoryName: string;
  subcategory: string;
  brand: string;
  sellingPrice: number;
  originalPrice?: number;
  supplierCost: number;
  applicableExpenses: number;
  stock: number;
  imageUrl: string;
  description: string;
  tags: PublicProduct['tags'];
  status: 'draft' | 'active' | 'inactive' | 'out_of_stock' | 'archived';
  supplierSku?: string;
  supplierSource?: string;
  errors: string[];
  warnings: string[];
  isDuplicateSku: boolean;
  autoCategorized?: boolean;
  autoConfidence?: 'high' | 'medium' | 'low' | 'none';
}

const VALID_TAGS = new Set(['featured', 'bestseller', 'new', 'deal', 'recommended']);

function parseCsvLines(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    const next = text[i + 1];
    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field.trim());
      field = '';
    } else if (ch === '\n' || (ch === '\r' && next === '\n')) {
      if (ch === '\r') i += 1;
      row.push(field.trim());
      if (row.some((c) => c.length > 0)) rows.push(row);
      row = [];
      field = '';
    } else if (ch !== '\r') {
      field += ch;
    }
  }
  row.push(field.trim());
  if (row.some((c) => c.length > 0)) rows.push(row);
  return rows;
}

function normalizeRecordFromObject(
  raw: Record<string, unknown>,
  rowNum: number,
  categories: Category[],
  existingSkuSet: Set<string>,
  defaultCategorySlug: string,
  autoCategorizeEnabled: boolean
): ParsedImportRow {
  const getStr = (...keys: string[]): string => {
    for (const k of keys) {
      const val = raw[k];
      if (val !== undefined && val !== null && String(val).trim() !== '') {
        return String(val).trim();
      }
    }
    return '';
  };

  const name = getStr('name', 'Name', 'title', 'Title', 'product_name', 'Product Name');
  const sku = getStr('sku', 'SKU', 'code', 'Code').toUpperCase();
  const catInput = getStr('categorySlug', 'category_slug', 'category', 'Category', 'categoryName');
  const description = getStr('description', 'Description', 'desc');
  const brand = getStr('brand', 'Brand') || 'BazarMart BD';
  const subcategoryInput = getStr('subcategory', 'Subcategory');

  const exactCat = catInput
    ? categories.find(
        (c) =>
          c.slug.toLowerCase() === catInput.toLowerCase() ||
          c.name.toLowerCase() === catInput.toLowerCase() ||
          (c.nameBn && c.nameBn === catInput)
      )
    : undefined;

  let matchedCat = exactCat;
  let subcategory = subcategoryInput;
  let autoCategorized = false;
  let autoConfidence: ParsedImportRow['autoConfidence'] = undefined;

  if ((!exactCat || isFallbackCategorySlug(exactCat.slug)) && autoCategorizeEnabled) {
    const auto = suggestProductCategory({
      name,
      description,
      brand,
      sourceCategoryNames: catInput ? [catInput] : [],
      sourceSubcategory: subcategoryInput,
      categories,
      fallbackSlug: defaultCategorySlug,
    });
    if (auto.matchedSource !== 'fallback') {
      matchedCat = categories.find((c) => c.slug === auto.categorySlug) || exactCat;
      if (!subcategory && auto.subcategory) subcategory = auto.subcategory;
      autoCategorized = true;
      autoConfidence = auto.confidence;
    }
  }

  if (!matchedCat) {
    matchedCat = categories.find((c) => c.slug === defaultCategorySlug);
  }

  const sellingPrice = Math.round(Number(getStr('sellingPrice', 'selling_price', 'price', 'Price')) || 0);
  const origRaw = Number(getStr('originalPrice', 'original_price', 'mrp', 'compareAtPrice')) || 0;
  const originalPrice = origRaw > sellingPrice ? Math.round(origRaw) : undefined;
  const supplierCost = Math.max(
    0,
    Math.round(Number(getStr('supplierCost', 'supplier_cost', 'cost', 'Cost')) || 0)
  );
  const applicableExpenses = Math.max(
    0,
    Math.round(Number(getStr('applicableExpenses', 'expenses', 'Expenses')) || 0)
  );
  const stock = Math.max(0, Math.round(Number(getStr('stock', 'Stock', 'qty', 'quantity')) || 0));
  const imageUrl = getStr('imageUrl', 'image_url', 'image', 'Image', 'thumbnail');
  const supplierSku = getStr('supplierSku', 'supplier_sku') || undefined;
  const supplierSource = getStr('supplierSource', 'supplier_source') || 'manual';

  const tagsRaw = raw.tags ?? raw.Tags;
  const tagsList = Array.isArray(tagsRaw)
    ? tagsRaw.map((t) => String(t).trim().toLowerCase())
    : String(tagsRaw || '')
        .split(/[|,;]/)
        .map((t) => t.trim().toLowerCase());
  const tags = tagsList.filter((t) => VALID_TAGS.has(t)).slice(0, 5) as PublicProduct['tags'];

  const statusRaw = getStr('status', 'Status').toLowerCase();
  const status: ParsedImportRow['status'] =
    statusRaw === 'active' ||
    statusRaw === 'draft' ||
    statusRaw === 'inactive' ||
    statusRaw === 'out_of_stock' ||
    statusRaw === 'archived'
      ? statusRaw
      : imageUrl && supplierCost > 0
      ? 'active'
      : 'draft';

  const errors: string[] = [];
  const warnings: string[] = [];

  if (name.length < 2) errors.push('Missing product name');
  if (sellingPrice <= 0) errors.push('Invalid selling price');
  if (imageUrl && !isValidImageUrl(imageUrl)) {
    errors.push('Invalid image URL (use https://)');
  }
  if (!imageUrl) warnings.push('No image (will save as draft)');
  if (supplierCost <= 0) warnings.push('Supplier cost missing');
  if (catInput && !exactCat && !autoCategorized) {
    warnings.push(`Unknown category "${catInput}" → fallback "${matchedCat?.name || defaultCategorySlug}"`);
  }

  const isDuplicateSku = Boolean(sku && existingSkuSet.has(normalizeSku(sku)));
  if (isDuplicateSku) warnings.push(`Duplicate SKU (${sku})`);

  return {
    rowNum,
    name,
    sku,
    categorySlug: matchedCat?.slug || defaultCategorySlug,
    categoryName: matchedCat?.name || defaultCategorySlug,
    subcategory,
    brand,
    sellingPrice,
    originalPrice,
    supplierCost,
    applicableExpenses,
    stock,
    imageUrl,
    description,
    tags: tags.length > 0 ? tags : ['new'],
    status: !imageUrl && status === 'active' ? 'draft' : status,
    supplierSku,
    supplierSource,
    errors,
    warnings,
    isDuplicateSku,
    autoCategorized,
    autoConfidence,
  };
}

interface AdminProductImportModalProps {
  categories: Category[];
  existingProducts: AdminProduct[];
  lang: 'en' | 'bn';
  onClose: () => void;
  onImported: () => Promise<void>;
  showToast: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

export const AdminProductImportModal: React.FC<AdminProductImportModalProps> = ({
  categories,
  existingProducts,
  lang,
  onClose,
  onImported,
  showToast,
}) => {
  const isBn = lang === 'bn';
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [rawText, setRawText] = useState('');
  const [skipDuplicates, setSkipDuplicates] = useState(true);
  const [autoCategorize, setAutoCategorize] = useState(true);
  const [defaultStatus, setDefaultStatus] = useState<'draft' | 'keep'>('draft');
  const [defaultCategorySlug, setDefaultCategorySlug] = useState(
    categories[0]?.slug || 'lifestyle-products'
  );
  const [importing, setImporting] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !importing) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [importing, onClose]);

  const existingSkuSet = useMemo(() => {
    const set = new Set<string>();
    for (const p of existingProducts) {
      const s = normalizeSku(p.sku);
      if (s) set.add(s);
    }
    return set;
  }, [existingProducts]);

  const { rows, parseError } = useMemo((): { rows: ParsedImportRow[]; parseError: string | null } => {
    const trimmed = rawText.trim();
    if (!trimmed) return { rows: [], parseError: null };

    if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
      try {
        const parsed = JSON.parse(trimmed);
        const list = Array.isArray(parsed)
          ? parsed
          : Array.isArray(parsed?.products)
          ? parsed.products
          : [parsed];
        const normalized = list
          .filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === 'object')
          .slice(0, 100)
          .map((item, idx) =>
            normalizeRecordFromObject(
              item,
              idx + 1,
              categories,
              existingSkuSet,
              defaultCategorySlug,
              autoCategorize
            )
          );
        return { rows: normalized, parseError: null };
      } catch (err) {
        return {
          rows: [],
          parseError: err instanceof Error ? `Invalid JSON: ${err.message}` : 'Invalid JSON syntax.',
        };
      }
    }

    const csvRows = parseCsvLines(trimmed);
    if (csvRows.length < 2) {
      return {
        rows: [],
        parseError: isBn
          ? 'CSV-এ হেডার লাইন এবং কমপক্ষে একটি পণ্যের সারি থাকতে হবে।'
          : 'CSV must include a header row and at least one product row.',
      };
    }
    const headers = csvRows[0].map((h) => h.trim());
    const dataRows = csvRows.slice(1, 101).map((cols, idx) => {
      const obj: Record<string, unknown> = {};
      headers.forEach((h, colIdx) => {
        obj[h] = cols[colIdx] ?? '';
      });
      return normalizeRecordFromObject(
        obj,
        idx + 2,
        categories,
        existingSkuSet,
        defaultCategorySlug,
        autoCategorize
      );
    });
    return { rows: dataRows, parseError: null };
  }, [rawText, categories, existingSkuSet, defaultCategorySlug, autoCategorize, isBn]);

  const importableRows = useMemo(
    () =>
      rows.filter(
        (r) => r.errors.length === 0 && !(skipDuplicates && r.isDuplicateSku)
      ),
    [rows, skipDuplicates]
  );

  const handleFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      setRawText(String(reader.result || ''));
    };
    reader.readAsText(file, 'utf-8');
  };

  const downloadSampleCsv = () => {
    const sample = [
      'name,sku,category,sellingPrice,originalPrice,supplierCost,stock,brand,tags,status,imageUrl,description',
      'Premium Cotton Panjabi,BM-PNJ-101,mens-fashion,1450,1850,950,25,BazarMart Studio,"new|featured",draft,https://example.com/panjabi.jpg,Comfortable 100% cotton festive panjabi.',
      'Smart Bluetooth Earbuds,BM-AUD-202,electronics-gadgets,1190,1590,780,40,AudioCore,"deal|bestseller",draft,,Low latency wireless earbuds with charging case.',
    ].join('\r\n');
    const blob = new Blob([sample], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'bazarmart-product-import-sample.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const downloadSampleJson = () => {
    const sample = JSON.stringify(
      [
        {
          name: 'Minimalist Leather Wallet',
          sku: 'BM-ACC-301',
          categorySlug: categories[0]?.slug || 'lifestyle-products',
          sellingPrice: 790,
          originalPrice: 990,
          supplierCost: 480,
          stock: 30,
          brand: 'BazarMart Studio',
          tags: ['new', 'recommended'],
          status: 'draft',
          description: 'Slim RFID-blocking leather wallet for everyday carry.',
        },
      ],
      null,
      2
    );
    const blob = new Blob([sample], { type: 'application/json;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'bazarmart-product-import-sample.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImport = async () => {
    if (importableRows.length === 0) return;
    setImporting(true);
    setProgress({ done: 0, total: importableRows.length });
    let successCount = 0;
    let failedCount = 0;
    for (let i = 0; i < importableRows.length; i += 1) {
      const r = importableRows[i];
      try {
        await adminSaveProduct({
          name: r.name,
          sku: r.sku || undefined,
          categorySlug: r.categorySlug,
          categoryName: r.categoryName,
          subcategory: r.subcategory || undefined,
          brand: r.brand,
          sellingPrice: r.sellingPrice,
          originalPrice: r.originalPrice,
          supplierCost: r.supplierCost,
          applicableExpenses: r.applicableExpenses,
          supplierSku: r.supplierSku,
          supplierSource: r.supplierSource || 'manual',
          stock: r.stock,
          description: r.description,
          imageUrl: r.imageUrl,
          images: r.imageUrl ? [{ url: r.imageUrl, alt: r.name }] : [],
          tags: r.tags,
          status: defaultStatus === 'draft' ? 'draft' : r.status,
          isArchived: defaultStatus === 'keep' && r.status === 'archived',
        });
        successCount += 1;
      } catch (err) {
        console.error('Import failed for row:', r.rowNum, err);
        failedCount += 1;
      }
      setProgress({ done: i + 1, total: importableRows.length });
    }
    setImporting(false);
    setProgress(null);
    await onImported();
    showToast(
      isBn
        ? `${successCount}টি পণ্য ইম্পোর্ট হয়েছে${failedCount > 0 ? `, ${failedCount}টি ব্যর্থ` : ''}।`
        : `Imported ${successCount} product(s)${failedCount > 0 ? `, ${failedCount} failed` : ''}.`,
      failedCount > 0 ? 'info' : 'success'
    );
    if (failedCount === 0) onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-[2px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={isBn ? 'পণ্য ইম্পোর্ট' : 'Import Products'}
      onClick={() => !importing && onClose()}
    >
      <div
        className="w-full max-w-4xl max-h-[90vh] bg-white rounded-2xl shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3 shrink-0">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900 inline-flex items-center gap-2">
              <FileSpreadsheet className="w-5 h-5 text-[#0B5FD7]" />
              <span>{isBn ? 'CSV / JSON দিয়ে পণ্য ইম্পোর্ট' : 'Bulk Import Products (CSV / JSON)'}</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {isBn
                ? 'একসাথে সর্বোচ্চ ১০০টি পণ্য প্রিভিউ ও যাচাই করে ইম্পোর্ট করুন।'
                : 'Upload or paste up to 100 products, preview validation results, and import safely.'}
            </p>
          </div>
          <button
            type="button"
            disabled={importing}
            onClick={onClose}
            aria-label="Close import modal"
            className="w-8 h-8 rounded-lg border border-slate-200 hover:bg-slate-50 flex items-center justify-center text-slate-600 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {/* Upload + Sample Templates */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-4">
            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={fileRef}
                type="file"
                accept=".csv,.json,.txt"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) handleFile(file);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="h-9 px-4 rounded-lg bg-[#0F172A] hover:bg-[#1E293B] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>{isBn ? 'ফাইল নির্বাচন করুন' : 'Choose CSV / JSON File'}</span>
              </button>
              <span className="text-xs text-slate-500">
                {isBn ? 'অথবা নিচে পেস্ট করুন' : 'or paste data below'}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={downloadSampleCsv}
                className="h-8 px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-medium text-slate-700 inline-flex items-center gap-1 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Sample CSV</span>
              </button>
              <button
                type="button"
                onClick={downloadSampleJson}
                className="h-8 px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-medium text-slate-700 inline-flex items-center gap-1 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Sample JSON</span>
              </button>
            </div>
          </div>

          <textarea
            rows={5}
            value={rawText}
            onChange={(e) => setRawText(e.target.value)}
            placeholder={
              isBn
                ? 'CSV হেডারসহ বা JSON অ্যারে এখানে পেস্ট করুন...'
                : 'Paste CSV (with header row) or JSON array of products here...'
            }
            className="w-full p-3 rounded-xl border border-slate-300 font-mono text-xs focus:border-[#0B5FD7] focus:outline-none"
          />

          {/* Options */}
          <div className="flex flex-wrap items-center gap-4 text-xs text-slate-700">
            <label className="inline-flex items-center gap-2 cursor-pointer font-medium text-[#0B5FD7]">
              <input
                type="checkbox"
                checked={autoCategorize}
                onChange={(e) => setAutoCategorize(e.target.checked)}
                className="accent-[#0B5FD7]"
              />
              <span>
                {isBn
                  ? 'স্বয়ংক্রিয়ভাবে সঠিক ক্যাটাগরিতে বসান'
                  : 'Auto-assign matching categories'}
              </span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={skipDuplicates}
                onChange={(e) => setSkipDuplicates(e.target.checked)}
                className="accent-[#0B5FD7]"
              />
              <span>{isBn ? 'ডুপ্লিকেট SKU এড়িয়ে যান' : 'Skip duplicate SKUs'}</span>
            </label>
            <label className="inline-flex items-center gap-2">
              <span className="text-slate-500">{isBn ? 'ডিফল্ট স্ট্যাটাস:' : 'Import as:'}</span>
              <select
                value={defaultStatus}
                onChange={(e) => setDefaultStatus(e.target.value as 'draft' | 'keep')}
                className="h-8 px-2 rounded-lg border border-slate-300 bg-white"
              >
                <option value="draft">{isBn ? 'ড্রাফট (নিরাপদ)' : 'Draft (Safe Review)'}</option>
                <option value="keep">{isBn ? 'ফাইলের স্ট্যাটাস রাখুন' : 'Keep File Status'}</option>
              </select>
            </label>
            <label className="inline-flex items-center gap-2">
              <span className="text-slate-500">{isBn ? 'ফলব্যাক ক্যাটাগরি:' : 'Fallback Category:'}</span>
              <select
                value={defaultCategorySlug}
                onChange={(e) => setDefaultCategorySlug(e.target.value)}
                className="h-8 px-2 rounded-lg border border-slate-300 bg-white"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.slug}>{c.name}</option>
                ))}
              </select>
            </label>
          </div>

          {parseError && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{parseError}</span>
            </div>
          )}

          {/* Preview Table */}
          {rows.length > 0 && (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <p className="font-semibold text-slate-900 tabular-nums">
                  {isBn
                    ? `প্রিভিউ: ${rows.length}টি সারি · ${importableRows.length}টি ইম্পোর্টের জন্য প্রস্তুত`
                    : `Preview: ${rows.length} row(s) · ${importableRows.length} ready to import`}
                </p>
              </div>
              <div className="border border-slate-200 rounded-xl overflow-x-auto max-h-64">
                <table className="w-full text-xs text-left min-w-[680px]">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 sticky top-0">
                    <tr>
                      <th className="py-2 px-3 font-semibold">#</th>
                      <th className="py-2 px-3 font-semibold">Name / SKU</th>
                      <th className="py-2 px-3 font-semibold">Category</th>
                      <th className="py-2 px-3 text-right font-semibold">Price</th>
                      <th className="py-2 px-3 text-right font-semibold">Cost</th>
                      <th className="py-2 px-3 text-center font-semibold">Stock</th>
                      <th className="py-2 px-3 font-semibold">Validation</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {rows.map((r) => {
                      const blocked = r.errors.length > 0 || (skipDuplicates && r.isDuplicateSku);
                      return (
                        <tr key={r.rowNum} className={blocked ? 'bg-red-50/40' : ''}>
                          <td className="py-2 px-3 text-slate-500 tabular-nums">{r.rowNum}</td>
                          <td className="py-2 px-3">
                            <p className="font-medium text-slate-900 truncate max-w-[200px]">{r.name || '—'}</p>
                            <p className="font-mono text-[11px] text-slate-500">{r.sku || 'Auto SKU'}</p>
                          </td>
                          <td className="py-2 px-3 text-slate-700">
                            <span className="font-medium">{r.categoryName}</span>
                            {r.subcategory && (
                              <span className="block text-[10px] text-slate-500">{r.subcategory}</span>
                            )}
                            {r.autoCategorized && (
                              <span className="mt-0.5 inline-block text-[10px] font-bold px-1.5 py-0.5 rounded bg-blue-50 text-[#0B5FD7] border border-blue-200">
                                {isBn ? 'অটো' : 'Auto'}
                              </span>
                            )}
                          </td>
                          <td className="py-2 px-3 text-right tabular-nums font-semibold">
                            {r.sellingPrice > 0 ? formatBDT(r.sellingPrice) : '—'}
                          </td>
                          <td className="py-2 px-3 text-right tabular-nums text-slate-600">
                            {r.supplierCost > 0 ? formatBDT(r.supplierCost) : '—'}
                          </td>
                          <td className="py-2 px-3 text-center tabular-nums">{r.stock}</td>
                          <td className="py-2 px-3">
                            {blocked ? (
                              <span className="text-red-700 font-medium">
                                {[...r.errors, skipDuplicates && r.isDuplicateSku ? 'Skipped (duplicate SKU)' : '']
                                  .filter(Boolean)
                                  .join(' · ')}
                              </span>
                            ) : r.warnings.length > 0 ? (
                              <span className="text-amber-800">{r.warnings.join(' · ')}</span>
                            ) : (
                              <span className="text-emerald-700 inline-flex items-center gap-1 font-medium">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                Ready
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {progress && (
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs font-semibold text-slate-700 tabular-nums">
                <span>{isBn ? 'ইম্পোর্ট হচ্ছে...' : 'Importing products...'}</span>
                <span>{progress.done} / {progress.total}</span>
              </div>
              <div className="w-full h-2 rounded-full bg-slate-200 overflow-hidden">
                <div
                  className="h-full bg-[#0B5FD7] transition-all duration-200"
                  style={{ width: `${Math.round((progress.done / Math.max(1, progress.total)) * 100)}%` }}
                />
              </div>
            </div>
          )}
        </div>

        <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex items-center justify-between gap-2 shrink-0">
          <button
            type="button"
            disabled={importing}
            onClick={onClose}
            className="h-9 px-4 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer"
          >
            {isBn ? 'বন্ধ করুন' : 'Close'}
          </button>
          <button
            type="button"
            disabled={importing || importableRows.length === 0}
            onClick={() => void handleImport()}
            className="h-9 px-5 rounded-lg bg-[#0B5FD7] hover:bg-[#084BB0] text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
          >
            {importing && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>
              {isBn
                ? `${importableRows.length}টি পণ্য ইম্পোর্ট করুন`
                : `Import ${importableRows.length} Product(s)`}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
