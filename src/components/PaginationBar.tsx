import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

interface PaginationBarProps {
  currentPage: number;
  totalItems: number;
  pageSize: number; // 0 means "Show All"
  onPageChange: (nextPage: number) => void;
  onPageSizeChange?: (nextSize: number) => void;
  onLoadMore?: () => void;
  loadedCount?: number;
  pageSizeOptions?: number[];
  lang: 'en' | 'bn';
  itemLabel?: { en: string; bn: string };
}

function getPageNumbers(current: number, total: number): Array<number | 'ellipsis'> {
  if (total <= 7) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }
  const pages: Array<number | 'ellipsis'> = [1];
  const start = Math.max(2, current - 1);
  const end = Math.min(total - 1, current + 1);
  if (start > 2) pages.push('ellipsis');
  for (let p = start; p <= end; p++) pages.push(p);
  if (end < total - 1) pages.push('ellipsis');
  pages.push(total);
  return pages;
}

export const PaginationBar: React.FC<PaginationBarProps> = ({
  currentPage,
  totalItems,
  pageSize,
  onPageChange,
  onPageSizeChange,
  onLoadMore,
  loadedCount,
  pageSizeOptions = [12, 24, 48],
  lang,
  itemLabel = { en: 'products', bn: 'টি পণ্য' },
}) => {
  const isBn = lang === 'bn';
  if (totalItems <= 0) return null;

  const isShowAll = pageSize <= 0;
  const totalPages = isShowAll ? 1 : Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(Math.max(1, currentPage), totalPages);
  const rangeStart = isShowAll ? 1 : (safePage - 1) * pageSize + 1;
  const rangeEnd = isShowAll
    ? totalItems
    : loadedCount !== undefined
      ? Math.min(totalItems, loadedCount)
      : Math.min(totalItems, safePage * pageSize);

  const hasMoreToLoad = Boolean(onLoadMore && !isShowAll && rangeEnd < totalItems);
  const remainingCount = Math.max(0, totalItems - rangeEnd);
  const pageNumbers = getPageNumbers(safePage, totalPages);

  return (
    <div className="mt-8 bg-white rounded-2xl border border-[#E2E8F0] px-4 py-3.5 flex flex-col gap-3">
      {/* Top row: summary + Load More + per-page selector */}
      <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-[#475569]">
        <p className="tabular-nums font-medium">
          {isBn
            ? `মোট ${totalItems} ${itemLabel.bn}-এর মধ্যে ${rangeStart}–${rangeEnd} দেখাচ্ছে`
            : `Showing ${rangeStart}–${rangeEnd} of ${totalItems} ${itemLabel.en}`}
          {!isShowAll && totalPages > 1 && (
            <span className="text-[#94A3B8]">
              {' '}
              · {isBn ? `পৃষ্ঠা ${safePage}/${totalPages}` : `Page ${safePage}/${totalPages}`}
            </span>
          )}
        </p>

        <div className="flex flex-wrap items-center gap-2.5">
          {hasMoreToLoad && (
            <button
              type="button"
              onClick={onLoadMore}
              className="h-8 px-3.5 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-bold transition-colors cursor-pointer"
            >
              {isBn
                ? `আরও দেখুন (+${Math.min(pageSize, remainingCount)})`
                : `Load More (+${Math.min(pageSize, remainingCount)})`}
            </button>
          )}

          {onPageSizeChange && totalItems > (pageSizeOptions[0] ?? 12) && (
            <label className="inline-flex items-center gap-1.5 text-xs font-medium text-[#475569]">
              <span>{isBn ? 'প্রতি পেজে:' : 'Per page:'}</span>
              <select
                aria-label={isBn ? 'প্রতি পেজে পণ্যের সংখ্যা' : 'Items per page'}
                value={pageSize}
                onChange={(e) => onPageSizeChange(Number(e.target.value))}
                className="h-8 px-2 rounded-lg border border-[#CBD5E1] bg-white text-xs font-semibold text-[#0F172A] focus:outline-none focus:border-[#1D4ED8] cursor-pointer"
              >
                {pageSizeOptions.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
                <option value={0}>{isBn ? 'সবগুলো' : 'All'}</option>
              </select>
            </label>
          )}
        </div>
      </div>

      {/* Bottom row: Prev / Page Numbers / Next */}
      {!isShowAll && totalPages > 1 && (
        <nav
          aria-label={isBn ? 'পৃষ্ঠা পরিবর্তন' : 'Pagination'}
          className="pt-2.5 border-t border-[#F1F5F9] flex flex-wrap items-center justify-center gap-1.5"
        >
          <button
            type="button"
            disabled={safePage <= 1}
            onClick={() => onPageChange(Math.max(1, safePage - 1))}
            className="h-9 px-3 rounded-lg border border-[#CBD5E1] bg-white hover:bg-[#F8FAFC] text-xs font-semibold text-[#0F172A] inline-flex items-center gap-1 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            <span>{isBn ? 'আগের পেজ' : 'Previous'}</span>
          </button>

          <div className="flex items-center gap-1">
            {pageNumbers.map((entry, idx) =>
              entry === 'ellipsis' ? (
                <span key={`el-${idx}`} className="px-1.5 text-xs text-[#94A3B8] select-none">
                  …
                </span>
              ) : (
                <button
                  key={entry}
                  type="button"
                  aria-current={entry === safePage ? 'page' : undefined}
                  onClick={() => onPageChange(entry)}
                  className={`min-w-[36px] h-9 px-2.5 rounded-lg text-xs font-bold tabular-nums border transition-colors cursor-pointer ${
                    entry === safePage
                      ? 'bg-[#131921] border-[#131921] text-white'
                      : 'bg-white border-[#CBD5E1] text-[#334155] hover:bg-[#F8FAFC]'
                  }`}
                >
                  {entry}
                </button>
              )
            )}
          </div>

          <button
            type="button"
            disabled={safePage >= totalPages}
            onClick={() => onPageChange(Math.min(totalPages, safePage + 1))}
            className="h-9 px-3 rounded-lg border border-[#CBD5E1] bg-white hover:bg-[#F8FAFC] text-xs font-semibold text-[#0F172A] inline-flex items-center gap-1 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
          >
            <span>{isBn ? 'পরের পেজ' : 'Next'}</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </nav>
      )}
    </div>
  );
};
