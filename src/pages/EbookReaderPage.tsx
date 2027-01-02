import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Crown,
  ExternalLink,
  List,
  Lock,
  MessageCircle,
  ShoppingCart,
  Sparkles,
  Unlock,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { usePageSeo, useStore } from '../context/StoreContext';
import { useLanguage } from '../context/LanguageContext';
import {
  BUILT_IN_DIGITAL_PRODUCTS,
  readReaderLedger,
  saveReaderLedgerEntry,
  type ReaderLedgerEntry,
} from '../config/builtInDigitalCatalog';
import { buildWhatsAppUrl } from '../config/siteConfig';
import { formatBDT } from '../utils/commerce';
import { sanitizeSafeHttpsUrl } from '../utils/productMedia';
import { useSubscriptionState } from '../utils/subscriptionStore';
import type { EbookPageItem } from '../types/commerce';

type ReaderTheme = 'light' | 'sepia' | 'dark';

interface EbookReaderPageProps {
  slug: string;
}

const THEME_STYLES: Record<
  ReaderTheme,
  {
    shell: string;
    bar: string;
    paper: string;
    text: string;
    muted: string;
    border: string;
    btnGhost: string;
  }
> = {
  light: {
    shell: 'bg-[#F3F4F6] text-[#0F172A]',
    bar: 'bg-white/95 border-[#E2E8F0] text-[#0F172A]',
    paper: 'bg-white border-[#E2E8F0] text-[#0F172A] shadow-sm',
    text: 'text-[#1E293B]',
    muted: 'text-[#64748B]',
    border: 'border-[#E2E8F0]',
    btnGhost: 'hover:bg-[#F1F5F9] text-[#334155] border-[#CBD5E1]',
  },
  sepia: {
    shell: 'bg-[#F4ECD8] text-[#3B2F1E]',
    bar: 'bg-[#EFE4C8]/95 border-[#DFCFA8] text-[#3B2F1E]',
    paper: 'bg-[#FBF5E6] border-[#DFCFA8] text-[#3B2F1E] shadow-sm',
    text: 'text-[#3B2F1E]',
    muted: 'text-[#736044]',
    border: 'border-[#DFCFA8]',
    btnGhost: 'hover:bg-[#E7D8B6] text-[#3B2F1E] border-[#CFBC90]',
  },
  dark: {
    shell: 'bg-[#0B0F17] text-[#F1F5F9]',
    bar: 'bg-[#111827]/95 border-[#1E293B] text-[#F1F5F9]',
    paper: 'bg-[#111827] border-[#1F2937] text-[#E2E8F0] shadow-lg',
    text: 'text-[#E2E8F0]',
    muted: 'text-[#94A3B8]',
    border: 'border-[#1F2937]',
    btnGhost: 'hover:bg-[#1E293B] text-[#E2E8F0] border-[#334155]',
  },
};

export const EbookReaderPage: React.FC<EbookReaderPageProps> = ({ slug }) => {
  const { products, navigate, addToCart, showToast, firebaseUser } = useStore();
  const { lang } = useLanguage();
  const { isActive: hasActiveSub } = useSubscriptionState(firebaseUser?.uid);

  const book = useMemo(() => {
    const clean = slug.trim().toLowerCase();
    return (
      products.find((p) => (p.slug || '').toLowerCase() === clean || p.id.toLowerCase() === clean) ||
      BUILT_IN_DIGITAL_PRODUCTS.find(
        (p) => (p.slug || '').toLowerCase() === clean || p.id.toLowerCase() === clean
      ) ||
      null
    );
  }, [products, slug]);

  const eb = book?.ebookConfig;
  const totalPages = Math.max(1, eb?.totalPages || eb?.pages?.length || 1);
  const freePreviewPages = Math.max(0, Math.min(totalPages, eb?.freePreviewPages ?? 2));
  const pricePerPage = Math.max(0, Number(eb?.pricePerPage ?? 0));
  const fullPrice = Math.max(0, Number(eb?.fullPrice ?? book?.sellingPrice ?? 0));
  const pricingMode = eb?.pricingMode || 'both';
  const bookKey = book?.slug || book?.id || slug;
  const safePdfUrl = sanitizeSafeHttpsUrl(eb?.pdfUrl);

  const [theme, setTheme] = useState<ReaderTheme>('sepia');
  const [zoomPct, setZoomPct] = useState<number>(100);
  const [tocOpen, setTocOpen] = useState(false);

  const [ledger, setLedger] = useState<ReaderLedgerEntry>(() => {
    const existing = readReaderLedger()[bookKey];
    return (
      existing || {
        unlockedPages: [],
        lastPage: 1,
        fullPurchased: false,
        updatedAt: new Date().toISOString(),
      }
    );
  });

  const [currentPage, setCurrentPage] = useState<number>(() => {
    const existing = readReaderLedger()[bookKey]?.lastPage || 1;
    return Math.max(1, Math.min(totalPages, existing));
  });

  useEffect(() => {
    const existing = readReaderLedger()[bookKey];
    if (existing) {
      setLedger(existing);
      setCurrentPage(Math.max(1, Math.min(totalPages, existing.lastPage || 1)));
    } else {
      setLedger({
        unlockedPages: [],
        lastPage: 1,
        fullPurchased: false,
        updatedAt: new Date().toISOString(),
      });
      setCurrentPage(1);
    }
  }, [bookKey, totalPages]);

  usePageSeo(
    book ? `${book.nameBn || book.name} — KDP Reader` : 'eBook Reader',
    book?.descriptionBn || book?.description || 'Interactive Amazon KDP-style eBook reader on BazarMart BD.',
    { canonicalPath: `/reader/${slug}`, robots: 'index, follow' }
  );

  // Persist reading position
  const updateLedger = (next: ReaderLedgerEntry) => {
    setLedger(next);
    saveReaderLedgerEntry(bookKey, next);
  };

  const goToPage = (pageNum: number) => {
    const clamped = Math.max(1, Math.min(totalPages, Math.round(pageNum)));
    setCurrentPage(clamped);
    updateLedger({
      ...ledger,
      lastPage: clamped,
      updatedAt: new Date().toISOString(),
    });
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'ArrowRight') {
        setCurrentPage((p) => Math.min(totalPages, p + 1));
      } else if (e.key === 'ArrowLeft') {
        setCurrentPage((p) => Math.max(1, p - 1));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [totalPages]);

  const isPageUnlocked = (num: number): boolean => {
    if (hasActiveSub) return true;
    if (ledger.fullPurchased) return true;
    if (num <= freePreviewPages) return true;
    return ledger.unlockedPages.includes(num);
  };

  const currentPageData: EbookPageItem | undefined = useMemo(() => {
    const list = eb?.pages || [];
    return (
      list.find((pg) => pg.pageNumber === currentPage) ||
      list[currentPage - 1] ||
      undefined
    );
  }, [eb?.pages, currentPage]);

  const paidUnlockedPages = useMemo(
    () => ledger.unlockedPages.filter((n) => n > freePreviewPages && n <= totalPages),
    [ledger.unlockedPages, freePreviewPages, totalPages]
  );
  const perPageBill = paidUnlockedPages.length * pricePerPage;
  const totalPaidPagesCount = Math.max(0, totalPages - freePreviewPages);
  const fullSavings = totalPaidPagesCount * pricePerPage - fullPrice;
  const progressPct = Math.round((currentPage / totalPages) * 100);
  const styles = THEME_STYLES[theme];

  const handleUnlockPages = (count: number) => {
    const toAdd: number[] = [];
    for (let i = 0; i < count; i++) {
      const target = currentPage + i;
      if (target > totalPages) break;
      if (target > freePreviewPages && !ledger.unlockedPages.includes(target)) {
        toAdd.push(target);
      }
    }
    if (toAdd.length === 0) return;
    const merged = Array.from(new Set([...ledger.unlockedPages, ...toAdd])).sort((a, b) => a - b);
    updateLedger({
      ...ledger,
      unlockedPages: merged,
      lastPage: currentPage,
      updatedAt: new Date().toISOString(),
    });
    showToast(
      lang === 'bn'
        ? `${toAdd.length}টি পেজ আনলক হয়েছে (হিসাব: ${formatBDT(toAdd.length * pricePerPage)})।`
        : `Unlocked ${toAdd.length} page(s) (${formatBDT(toAdd.length * pricePerPage)} added to reader bill).`,
      'success'
    );
  };

  const handleBuyFullBook = () => {
    if (!book) return;
    addToCart(
      {
        productId: book.id,
        quantity: 1,
        name: book.name,
        sellingPrice: fullPrice > 0 ? fullPrice : book.sellingPrice,
        originalPrice: book.originalPrice,
        imageUrl: book.images?.[0]?.url || '',
        imageAlt: book.name,
        slug: book.slug,
        maxStock: 99,
      },
      false
    );
    showToast(
      lang === 'bn'
        ? 'পুরো ই-বুক কার্টে যোগ হয়েছে — চেকআউটে যাওয়া হচ্ছে...'
        : 'Full eBook added to cart — heading to checkout...',
      'success'
    );
    navigate('/checkout');
  };

  const buildPerPageWhatsAppUrl = () => {
    const title = book?.nameBn || book?.name || slug;
    const msg = `আসসালামু আলাইকুম! আমি BazarMart BD KDP Reader-এ "${title}" বইটির পেজ প্রতি বিল পরিশোধ করতে চাই।\n• আনলক পেজ: ${paidUnlockedPages.join(', ') || 'নেই'}\n• মোট পেজ সংখ্যা: ${paidUnlockedPages.length}\n• প্রতি পেজ: ৳${pricePerPage}\n• মোট পেজ বিল: ৳${perPageBill}`;
    return buildWhatsAppUrl(msg);
  };

  if (!book) {
    return (
      <div className="min-h-screen bg-[#0B0F17] text-[#F1F5F9] flex items-center justify-center p-6">
        <div className="max-w-md text-center space-y-4">
          <BookOpen className="w-10 h-10 text-[#FFD814] mx-auto" />
          <h1 className="text-xl font-extrabold">
            {lang === 'bn' ? 'ই-বুকটি পাওয়া যায়নি' : 'eBook Not Found'}
          </h1>
          <p className="text-sm text-[#94A3B8]">
            {lang === 'bn'
              ? 'এই লিংকে কোনো ই-বুক খুঁজে পাওয়া যায়নি। ই-বুকস ক্যাটালগ থেকে অন্য বই বেছে নিন।'
              : 'We could not find an eBook at this link. Browse our eBooks catalog.'}
          </p>
          <button
            type="button"
            onClick={() => navigate('/category/ebooks-digital-books')}
            className="h-10 px-5 rounded-xl bg-[#FFD814] text-[#0F1111] text-sm font-extrabold cursor-pointer"
          >
            {lang === 'bn' ? 'ই-বুকস দেখুন' : 'Browse eBooks'}
          </button>
        </div>
      </div>
    );
  }

  const unlocked = isPageUnlocked(currentPage);
  const titleDisplay = lang === 'bn' && book.nameBn ? book.nameBn : book.name;
  const pageImageUrl = currentPageData?.imageUrl ? sanitizeSafeHttpsUrl(currentPageData.imageUrl) || currentPageData.imageUrl : '';

  return (
    <div className={`min-h-screen flex flex-col transition-colors duration-200 ${styles.shell}`}>
      {/* Sticky Kindle-Style Top Bar */}
      <header className={`sticky top-0 z-30 border-b backdrop-blur-md ${styles.bar}`}>
        <div className="max-w-5xl mx-auto px-3 sm:px-5 h-14 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => navigate(`/product/${encodeURIComponent(book.slug)}`)}
              className={`h-9 px-2.5 rounded-lg border inline-flex items-center gap-1.5 text-xs font-bold shrink-0 cursor-pointer ${styles.btnGhost}`}
            >
              <ArrowLeft className="w-4 h-4" />
              <span className="hidden sm:inline">{lang === 'bn' ? 'বইয়ের পেজ' : 'Details'}</span>
            </button>
            <div className="min-w-0">
              <p className="text-xs sm:text-sm font-extrabold truncate leading-tight">{titleDisplay}</p>
              <p className={`text-[10px] truncate ${styles.muted}`}>
                {eb?.author || book.brand} · {currentPage}/{totalPages}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {/* Theme Swatches */}
            <div className={`hidden sm:inline-flex items-center rounded-lg border p-0.5 gap-0.5 ${styles.border}`}>
              {(['light', 'sepia', 'dark'] as ReaderTheme[]).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setTheme(mode)}
                  className={`px-2 py-1 rounded text-[10px] font-bold capitalize cursor-pointer ${
                    theme === mode
                      ? mode === 'dark'
                        ? 'bg-[#FFD814] text-[#0F1111]'
                        : 'bg-[#0F172A] text-white'
                      : styles.muted
                  }`}
                >
                  {mode === 'light' ? 'Light' : mode === 'sepia' ? 'Sepia' : 'Dark'}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setZoomPct((z) => Math.max(85, z - 15))}
              className={`w-8 h-8 rounded-lg border flex items-center justify-center cursor-pointer ${styles.btnGhost}`}
              aria-label="Zoom out"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setZoomPct((z) => Math.min(145, z + 15))}
              className={`w-8 h-8 rounded-lg border flex items-center justify-center cursor-pointer ${styles.btnGhost}`}
              aria-label="Zoom in"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setTocOpen(true)}
              className={`h-8 px-2.5 rounded-lg border inline-flex items-center gap-1 text-xs font-bold cursor-pointer ${styles.btnGhost}`}
            >
              <List className="w-3.5 h-3.5" />
              <span className="hidden md:inline">{lang === 'bn' ? 'সূচিপত্র' : 'Pages'}</span>
            </button>
          </div>
        </div>

        {/* Reading Progress Bar */}
        <div className="h-1 w-full bg-black/10">
          <div
            className="h-full bg-[#FA8900] transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </header>

      {/* Main Reading Viewport */}
      <main className="flex-1 max-w-3xl w-full mx-auto px-3 sm:px-6 py-6 sm:py-8 pb-28">
        {/* Mobile Theme Switcher */}
        <div className="flex sm:hidden items-center justify-center gap-1.5 mb-4">
          {(['light', 'sepia', 'dark'] as ReaderTheme[]).map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => setTheme(mode)}
              className={`h-7 px-3 rounded-full text-[11px] font-bold border cursor-pointer ${
                theme === mode
                  ? 'bg-[#FFD814] border-[#E0B100] text-[#0F1111]'
                  : styles.btnGhost
              }`}
            >
              {mode === 'light' ? 'Light' : mode === 'sepia' ? 'Sepia' : 'Dark'}
            </button>
          ))}
        </div>

        {/* Book Page Card */}
        <article className={`rounded-2xl border overflow-hidden min-h-[58vh] flex flex-col ${styles.paper}`}>
          {/* Top Page Meta Strip */}
          <div className={`px-5 py-3 border-b flex items-center justify-between gap-2 text-[11px] ${styles.border} ${styles.muted}`}>
            <span className="font-bold">
              {lang === 'bn' ? `পেজ ${currentPage} / ${totalPages}` : `Page ${currentPage} of ${totalPages}`}
            </span>
            <span className="inline-flex items-center gap-1 font-bold">
              {unlocked ? (
                <>
                  <Unlock className="w-3.5 h-3.5 text-[#059669]" />
                  <span className="text-[#059669]">
                    {currentPage <= freePreviewPages
                      ? lang === 'bn'
                        ? 'ফ্রি প্রিভিউ'
                        : 'Free Preview'
                      : hasActiveSub
                      ? lang === 'bn'
                        ? 'সাবস্ক্রিপশন অ্যাক্সেস'
                        : 'Subscriber Access'
                      : ledger.fullPurchased
                      ? lang === 'bn'
                        ? 'সম্পূর্ণ কেনা'
                        : 'Full Access'
                      : lang === 'bn'
                      ? 'আনলকড (পেজ প্রতি)'
                      : 'Unlocked'}
                  </span>
                </>
              ) : (
                <>
                  <Lock className="w-3.5 h-3.5 text-[#D97706]" />
                  <span className="text-[#D97706]">
                    {lang === 'bn' ? 'পেইড পেজ' : 'Locked Page'}
                  </span>
                </>
              )}
            </span>
          </div>

          {unlocked ? (
            <div className="flex-1 p-6 sm:p-10 flex flex-col justify-between gap-6">
              {pageImageUrl ? (
                <div className="space-y-4 text-center">
                  {currentPageData?.title && (
                    <h1 className="text-lg sm:text-xl font-extrabold">{currentPageData.title}</h1>
                  )}
                  <div className="overflow-auto flex justify-center">
                    <img
                      src={pageImageUrl}
                      alt={currentPageData?.title || `Page ${currentPage}`}
                      className="rounded-xl border border-black/10 max-w-full h-auto transition-transform"
                      style={{ width: `${zoomPct}%` }}
                    />
                  </div>
                  {currentPageData?.textSummary && (
                    <p className={`text-sm leading-relaxed text-left whitespace-pre-line ${styles.text}`}>
                      {currentPageData.textSummary}
                    </p>
                  )}
                </div>
              ) : eb?.format === 'pdf' && safePdfUrl ? (
                <div className="flex-1 flex flex-col gap-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-bold">{lang === 'bn' ? 'PDF ই-বুক ভিউয়ার' : 'PDF eBook Viewer'}</p>
                    <a
                      href={safePdfUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-bold text-[#2563EB] hover:underline"
                    >
                      <span>{lang === 'bn' ? 'নতুন ট্যাবে PDF খুলুন' : 'Open PDF'}</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                  <iframe
                    src={`${safePdfUrl}#page=${currentPage}`}
                    title={titleDisplay}
                    className="w-full h-[65vh] rounded-xl border border-black/10 bg-white"
                  />
                </div>
              ) : (
                /* Vector-Illustrated Book Page Card */
                <div className="space-y-6 my-auto" style={{ fontSize: `${Math.round(16 * (zoomPct / 100))}px` }}>
                  <div className="flex flex-col items-center text-center gap-3 pb-4 border-b border-current/10">
                    <svg
                      viewBox="0 0 120 20"
                      className="w-28 h-5 opacity-60"
                      fill="none"
                      aria-hidden="true"
                    >
                      <path d="M0 10H45M75 10H120" stroke="currentColor" strokeWidth="1.2" />
                      <polygon points="60,2 68,10 60,18 52,10" fill="#FA8900" opacity="0.85" />
                    </svg>
                    <p className={`text-[11px] font-bold uppercase tracking-[0.18em] ${styles.muted}`}>
                      {titleDisplay}
                    </p>
                    <h1 className="font-display text-xl sm:text-2xl font-extrabold leading-snug">
                      {currentPageData?.title ||
                        (lang === 'bn' ? `অধ্যায় / পেজ ${currentPage}` : `Chapter / Page ${currentPage}`)}
                    </h1>
                  </div>

                  <div className={`space-y-4 leading-[1.85] whitespace-pre-line font-normal ${styles.text}`}>
                    {currentPageData?.textSummary ||
                      (lang === 'bn'
                        ? 'এই পেজটির জন্য এখনো কোনো লেখা বা ছবি যুক্ত করা হয়নি। অ্যাডমিন প্যানেলের "ই-বুক ও ডিজিটাল" ট্যাব থেকে PDF অথবা ইমেজ/ভেক্টর পেজ আপলোড করুন।'
                        : 'Content for this page has not been uploaded yet. Add a PDF or image/vector pages from the Admin eBooks & Digital tab.')}
                  </div>
                </div>
              )}

              <div className={`pt-4 border-t border-current/10 flex items-center justify-between text-[11px] ${styles.muted}`}>
                <span>BazarMart BD · KDP Reader</span>
                <span>— {currentPage} —</span>
              </div>
            </div>
          ) : (
            /* Gorgeous Amazon KDP Unlock Gate */
            <div className="flex-1 p-6 sm:p-10 flex flex-col items-center justify-center text-center space-y-6">
              <div className="w-16 h-16 rounded-2xl bg-[#FEF3C7] border border-[#FCD34D] flex items-center justify-center text-[#92400E] shadow-xs">
                <Lock className="w-8 h-8" />
              </div>
              <div className="space-y-2 max-w-md">
                <p className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#FEF3C7] border border-[#FDE68A] text-[#92400E] text-[11px] font-extrabold">
                  <Sparkles className="w-3 h-3" />
                  <span>
                    {lang === 'bn'
                      ? `প্রথম ${freePreviewPages} পেজ ফ্রি প্রিভিউ শেষ`
                      : `Free preview (${freePreviewPages} pages) complete`}
                  </span>
                </p>
                <h2 className="text-xl sm:text-2xl font-extrabold">
                  {lang === 'bn'
                    ? `পেজ ${currentPage} পড়তে বেছে নিন আপনার পছন্দের উপায়`
                    : `Choose how to unlock Page ${currentPage}`}
                </h2>
                <p className={`text-xs sm:text-sm ${styles.muted}`}>
                  {lang === 'bn'
                    ? 'Amazon KDP-এর মতোই আপনি শুধু যত পেজ পড়বেন তত টাকা দিতে পারেন, অথবা একবারে পুরো বই কিনে সাশ্রয় করতে পারেন।'
                    : 'Like Amazon KDP, pay only for the exact pages you read, or own the full eBook once and save more.'}
                </p>
              </div>

              {/* Dual Pricing Choice Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 w-full max-w-lg text-left">
                {pricingMode !== 'full_only' && (
                  <div className={`rounded-2xl border p-4 space-y-3 ${styles.border} bg-black/[0.02]`}>
                    <div>
                      <p className="text-[11px] font-extrabold uppercase tracking-wide text-[#0B5FD7]">
                        {lang === 'bn' ? 'যত পেজ পড়বেন তত টাকা' : 'Pay-Per-Page'}
                      </p>
                      <p className="text-2xl font-extrabold tabular-nums mt-0.5">
                        {formatBDT(pricePerPage)}
                        <span className={`text-xs font-semibold ${styles.muted}`}>
                          /{lang === 'bn' ? 'পেজ' : 'page'}
                        </span>
                      </p>
                    </div>
                    <div className="space-y-2">
                      <button
                        type="button"
                        onClick={() => handleUnlockPages(1)}
                        className="w-full h-10 px-3 rounded-xl bg-[#0B5FD7] hover:bg-[#094DB0] text-white text-xs font-extrabold cursor-pointer btn-press"
                      >
                        {lang === 'bn'
                          ? `এই পেজ আনলক করুন (${formatBDT(pricePerPage)})`
                          : `Unlock Page ${currentPage} (${formatBDT(pricePerPage)})`}
                      </button>
                      {currentPage + 1 <= totalPages && (
                        <button
                          type="button"
                          onClick={() => handleUnlockPages(3)}
                          className={`w-full h-9 px-3 rounded-xl border text-[11px] font-bold cursor-pointer ${styles.btnGhost}`}
                        >
                          {lang === 'bn' ? 'পরবর্তী ৩ পেজ আনলক করুন' : 'Unlock next 3 pages'}
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {pricingMode !== 'per_page_only' && (
                  <div className="rounded-2xl border-2 border-[#F59E0B] bg-[#FFFBEB] text-[#0F1111] p-4 space-y-3 relative">
                    {fullSavings > 0 && (
                      <span className="absolute -top-2.5 right-3 px-2 py-0.5 rounded-full bg-[#047857] text-white text-[10px] font-extrabold">
                        {lang === 'bn' ? `সাশ্রয় ${formatBDT(fullSavings)}` : `Save ${formatBDT(fullSavings)}`}
                      </span>
                    )}
                    <div>
                      <p className="text-[11px] font-extrabold uppercase tracking-wide text-[#92400E]">
                        {lang === 'bn' ? 'একবারে পুরো বই কিনুন' : 'Own Full eBook'}
                      </p>
                      <p className="text-2xl font-extrabold tabular-nums mt-0.5 text-[#0F1111]">
                        {formatBDT(fullPrice)}
                        {book.originalPrice && book.originalPrice > fullPrice && (
                          <span className="ml-1.5 text-xs font-normal text-[#78716C] line-through">
                            {formatBDT(book.originalPrice)}
                          </span>
                        )}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleBuyFullBook}
                      className="w-full h-10 px-3 rounded-xl bg-[#FFD814] hover:bg-[#F7CA00] border border-[#E0B100] text-[#0F1111] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer btn-press"
                    >
                      <ShoppingCart className="w-3.5 h-3.5" />
                      <span>{lang === 'bn' ? 'পুরো বই কার্ট ও চেকআউট' : 'Buy Full eBook'}</span>
                    </button>
                    <p className="text-[10px] text-[#78350F] leading-snug">
                      {lang === 'bn'
                        ? `সব ${totalPages} পেজ আনলিমিটেড অ্যাক্সেস + নিশ্চিতকরণের পর ডাউনলোড সুবিধা।`
                        : `All ${totalPages} pages unlocked + download link after order confirmation.`}
                    </p>
                  </div>
                )}
              </div>

              {/* Monthly / Yearly Subscription CTA */}
              <div className="w-full max-w-lg rounded-2xl p-4 animate-sub-gradient text-white flex flex-col sm:flex-row items-center justify-between gap-3 text-left shadow-md">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-10 h-10 rounded-xl bg-white/15 border border-white/25 flex items-center justify-center shrink-0">
                    <Crown className="w-5 h-5 text-[#FFD24C]" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[13px] font-extrabold leading-tight">
                      {lang === 'bn'
                        ? 'সব ই-বুক ও PDF পড়ুন মাত্র ৳২৪৫/মাস থেকে'
                        : 'Read all eBooks & PDFs from ৳245/mo'}
                    </p>
                    <p className="text-[11px] text-white/90 leading-snug mt-0.5">
                      {lang === 'bn'
                        ? 'সাথে থাকছে সব প্রোডাক্টে AI অ্যাসিস্ট্যান্ট সুবিধা'
                        : 'Includes AI Product Assistant across the entire store'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => navigate('/subscription')}
                  data-testid="reader-subscribe-cta"
                  className="h-9 px-4 rounded-xl bg-white text-[#07162E] hover:bg-[#FEF3C7] text-xs font-extrabold whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                >
                  {lang === 'bn' ? 'প্ল্যান দেখুন' : 'View Plans'}
                </button>
              </div>

              <p className={`text-[11px] max-w-md leading-relaxed ${styles.muted}`}>
                {lang === 'bn'
                  ? 'নোট: পেজ প্রতি আনলক হিসাব আপনার এই ডিভাইসের Reader Ledger-এ স্বচ্ছভাবে সংরক্ষিত হয় — কোনো লুকানো বা স্বয়ংক্রিয় কার্ড চার্জ নেই।'
                  : 'Note: Pay-per-page unlocks are tracked transparently in your local Reader Ledger with zero automatic card charges.'}
              </p>
            </div>
          )}
        </article>
      </main>

      {/* Sticky Bottom Reader Bar & Pay-Per-Page Meter */}
      <footer className={`fixed bottom-0 inset-x-0 z-30 border-t backdrop-blur-md ${styles.bar}`}>
        <div className="max-w-5xl mx-auto px-3 sm:px-5 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
          {/* Prev / Slider / Next */}
          <div className="flex items-center gap-2 flex-1 min-w-[200px]">
            <button
              type="button"
              disabled={currentPage <= 1}
              onClick={() => goToPage(currentPage - 1)}
              className={`h-9 px-2.5 rounded-lg border inline-flex items-center gap-1 text-xs font-bold disabled:opacity-35 cursor-pointer ${styles.btnGhost}`}
            >
              <ChevronLeft className="w-4 h-4" />
              <span className="hidden sm:inline">{lang === 'bn' ? 'আগে' : 'Prev'}</span>
            </button>

            <input
              type="range"
              min={1}
              max={totalPages}
              value={currentPage}
              onChange={(e) => goToPage(Number(e.target.value))}
              className="flex-1 accent-[#FA8900] cursor-pointer"
              aria-label="Page slider"
            />

            <button
              type="button"
              disabled={currentPage >= totalPages}
              onClick={() => goToPage(currentPage + 1)}
              className={`h-9 px-2.5 rounded-lg border inline-flex items-center gap-1 text-xs font-bold disabled:opacity-35 cursor-pointer ${styles.btnGhost}`}
            >
              <span className="hidden sm:inline">{lang === 'bn' ? 'পরবর্তী' : 'Next'}</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {/* Running Pay-Per-Page Bill Meter */}
          <div className="flex items-center gap-2 text-[11px]">
            <span className="font-bold tabular-nums">
              {lang === 'bn'
                ? `পেজ বিল: ${formatBDT(perPageBill)} (${paidUnlockedPages.length})`
                : `Bill: ${formatBDT(perPageBill)} (${paidUnlockedPages.length}p)`}
            </span>
            {perPageBill > 0 && (
              <a
                href={buildPerPageWhatsAppUrl()}
                target="_blank"
                rel="noopener noreferrer"
                className="h-8 px-2.5 rounded-lg bg-[#16A34A] hover:bg-[#15803D] text-white text-[11px] font-bold inline-flex items-center gap-1"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>{lang === 'bn' ? 'বিল পরিশোধ' : 'Settle'}</span>
              </a>
            )}
            {pricingMode !== 'per_page_only' && (
              <button
                type="button"
                onClick={handleBuyFullBook}
                className="h-8 px-2.5 rounded-lg bg-[#FFD814] hover:bg-[#F7CA00] border border-[#E0B100] text-[#0F1111] text-[11px] font-extrabold cursor-pointer"
              >
                {lang === 'bn' ? `পুরো বই ${formatBDT(fullPrice)}` : `Full ${formatBDT(fullPrice)}`}
              </button>
            )}
          </div>
        </div>
      </footer>

      {/* Table of Contents Drawer */}
      {tocOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex justify-end" onClick={() => setTocOpen(false)}>
          <div
            className={`w-full max-w-xs h-full flex flex-col border-l shadow-2xl ${styles.paper}`}
            onClick={(e) => e.stopPropagation()}
          >
            <div className={`px-4 py-3.5 border-b flex items-center justify-between ${styles.border}`}>
              <h3 className="text-sm font-extrabold">
                {lang === 'bn' ? `সূচিপত্র (${totalPages} পেজ)` : `All Pages (${totalPages})`}
              </h3>
              <button
                type="button"
                onClick={() => setTocOpen(false)}
                className="w-8 h-8 rounded-lg hover:bg-black/10 flex items-center justify-center cursor-pointer"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-3 space-y-1.5">
              {Array.from({ length: totalPages }, (_, idx) => {
                const num = idx + 1;
                const pg = (eb?.pages || []).find((p) => p.pageNumber === num);
                const open = isPageUnlocked(num);
                const isActive = num === currentPage;
                return (
                  <button
                    key={num}
                    type="button"
                    onClick={() => {
                      goToPage(num);
                      setTocOpen(false);
                    }}
                    className={`w-full text-left px-3 py-2.5 rounded-xl border flex items-center justify-between gap-2 text-xs transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-[#FFD814] border-[#E0B100] text-[#0F1111] font-extrabold'
                        : `${styles.border} hover:bg-black/5`
                    }`}
                  >
                    <span className="truncate">
                      {num}. {pg?.title || (lang === 'bn' ? `পেজ ${num}` : `Page ${num}`)}
                    </span>
                    {open ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#059669] shrink-0" />
                    ) : (
                      <Lock className="w-3.5 h-3.5 text-[#D97706] shrink-0" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
