import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  EyeOff,
  Loader2,
  MessageSquare,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Star,
  Trash2,
} from 'lucide-react';
import { StarRating } from '../StarRating';
import {
  adminDeleteReviewAndSync,
  adminFetchAllReviews,
  adminModerateReview,
  adminSyncAllOrderCountsAndRatings,
} from '../../utils/firestoreDb';
import { toCustomerSafeError } from '../../utils/authErrors';
import type { ProductReview, ProductReviewStatus } from '../../types/commerce';

interface AdminReviewsTabProps {
  lang: 'en' | 'bn';
  showToast: (message: string, tone?: 'success' | 'error' | 'info') => void;
  onSyncedProducts: () => Promise<void>;
  onOpenProductPage: (slug: string) => void;
}

export const AdminReviewsTab: React.FC<AdminReviewsTabProps> = ({
  lang,
  showToast,
  onSyncedProducts,
  onOpenProductPage,
}) => {
  const isBn = lang === 'bn';
  const [reviews, setReviews] = useState<ProductReview[]>([]);
  const [loading, setLoading] = useState(true);
  const [rulesPending, setRulesPending] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [syncingAll, setSyncingAll] = useState(false);

  const [filter, setFilter] = useState<'all' | ProductReviewStatus | 'verified'>('all');
  const [queryText, setQueryText] = useState('');
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [replyOpenId, setReplyOpenId] = useState<string | null>(null);

  const loadReviews = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminFetchAllReviews();
      setReviews(res.reviews);
      setRulesPending(res.rulesPending);
    } catch (err) {
      showToast(
        toCustomerSafeError(err, lang, 'রিভিউ লোড করা যায়নি।', 'Failed to load reviews.'),
        'error'
      );
    } finally {
      setLoading(false);
    }
  }, [lang, showToast]);

  useEffect(() => {
    void loadReviews();
  }, [loadReviews]);

  const counts = useMemo(() => {
    let pending = 0;
    let published = 0;
    let hidden = 0;
    let verified = 0;
    for (const r of reviews) {
      if (r.status === 'pending') pending += 1;
      else if (r.status === 'published') published += 1;
      else if (r.status === 'hidden') hidden += 1;
      if (r.verifiedPurchase) verified += 1;
    }
    return { total: reviews.length, pending, published, hidden, verified };
  }, [reviews]);

  const filteredReviews = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    return reviews.filter((r) => {
      if (filter === 'verified' && !r.verifiedPurchase) return false;
      if (filter !== 'all' && filter !== 'verified' && r.status !== filter) return false;
      if (!q) return true;
      return (
        r.productName.toLowerCase().includes(q) ||
        r.reviewerName.toLowerCase().includes(q) ||
        (r.title || '').toLowerCase().includes(q) ||
        r.comment.toLowerCase().includes(q)
      );
    });
  }, [reviews, filter, queryText]);

  const handleStatusChange = async (review: ProductReview, nextStatus: ProductReviewStatus) => {
    setBusyId(review.id);
    try {
      await adminModerateReview(review, { status: nextStatus });
      setReviews((prev) =>
        prev.map((r) => (r.id === review.id ? { ...r, status: nextStatus } : r))
      );
      await onSyncedProducts();
      showToast(
        nextStatus === 'published'
          ? isBn
            ? 'রিভিউটি প্রকাশ করা হয়েছে ও রেটিং আপডেট হয়েছে।'
            : 'Review published and product rating updated.'
          : isBn
          ? 'রিভিউ লুকানো হয়েছে ও রেটিং আপডেট হয়েছে।'
          : 'Review hidden and product rating updated.',
        'success'
      );
    } catch (err) {
      showToast(
        toCustomerSafeError(err, lang, 'স্ট্যাটাস পরিবর্তন করা যায়নি।', 'Failed to update review status.'),
        'error'
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveReply = async (review: ProductReview) => {
    const replyText = (replyDrafts[review.id] ?? review.adminReply ?? '').trim();
    if (!replyText) return;
    setBusyId(review.id);
    try {
      await adminModerateReview(review, { adminReply: replyText });
      const nowIso = new Date().toISOString();
      setReviews((prev) =>
        prev.map((r) =>
          r.id === review.id ? { ...r, adminReply: replyText, adminRepliedAt: nowIso } : r
        )
      );
      setReplyOpenId(null);
      showToast(
        isBn ? 'অফিশিয়াল উত্তর সংরক্ষিত হয়েছে।' : 'Seller reply saved.',
        'success'
      );
    } catch (err) {
      showToast(
        toCustomerSafeError(err, lang, 'উত্তর সংরক্ষণ করা যায়নি।', 'Failed to save reply.'),
        'error'
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (review: ProductReview) => {
    setBusyId(review.id);
    try {
      await adminDeleteReviewAndSync(review);
      setReviews((prev) => prev.filter((r) => r.id !== review.id));
      await onSyncedProducts();
      showToast(
        isBn ? 'রিভিউ মুছে ফেলা হয়েছে ও রেটিং আপডেট হয়েছে।' : 'Review deleted and rating synced.',
        'info'
      );
    } catch (err) {
      showToast(
        toCustomerSafeError(err, lang, 'রিভিউ মুছা যায়নি।', 'Failed to delete review.'),
        'error'
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleSyncAll = async () => {
    setSyncingAll(true);
    try {
      const res = await adminSyncAllOrderCountsAndRatings();
      await onSyncedProducts();
      showToast(
        isBn
          ? `সিঙ্ক সম্পন্ন! ${res.productsUpdated}টি পণ্য আপডেট হয়েছে (${res.totalOrdersScanned} অর্ডার, ${res.totalPublishedReviews}টি প্রকাশিত রিভিউ)।`
          : `Synced ${res.productsUpdated} product(s) from ${res.totalOrdersScanned} orders and ${res.totalPublishedReviews} published reviews.`,
        'success'
      );
    } catch (err) {
      showToast(
        toCustomerSafeError(err, lang, 'রেটিং ও অর্ডার সংখ্যা সিঙ্ক করা যায়নি।', 'Failed to sync ratings & order counts.'),
        'error'
      );
    } finally {
      setSyncingAll(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-extrabold text-slate-900 flex items-center gap-2">
            <Star className="w-5 h-5 text-amber-500 fill-amber-500" />
            <span>{isBn ? 'রিভিউ ও রেটিং ম্যানেজমেন্ট' : 'Reviews & Ratings'}</span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {isBn
              ? 'কাস্টমার রিভিউ অনুমোদন, লুকানো, সেলার উত্তর দেওয়া এবং সব পণ্যের আসল অর্ডার সংখ্যা ও রেটিং সিঙ্ক করুন।'
              : 'Moderate customer reviews, post official seller replies, and sync real order counts and ratings to all products.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={syncingAll || loading}
            onClick={() => void handleSyncAll()}
            className="h-9 px-3.5 rounded-lg bg-[#0B5FD7] hover:bg-[#084BB0] text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-60 cursor-pointer"
          >
            {syncingAll ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <RefreshCw className="w-3.5 h-3.5" />
            )}
            <span>
              {syncingAll
                ? isBn
                  ? 'সিঙ্ক হচ্ছে...'
                  : 'Syncing...'
                : isBn
                ? 'অর্ডার সংখ্যা ও রেটিং সিঙ্ক করুন'
                : 'Sync Orders & Ratings'}
            </span>
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={() => void loadReviews()}
            className="h-9 px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>{isBn ? 'রিফ্রেশ' : 'Refresh'}</span>
          </button>
        </div>
      </div>

      {rulesPending && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900 space-y-1">
          <p className="font-bold">
            {isBn
              ? 'ফায়ারবেস সিকিউরিটি রুলস আপডেট প্রয়োজন'
              : 'Firestore Security Rules Update Required'}
          </p>
          <p>
            {isBn
              ? 'নতুন productReviews কালেকশন চালু করতে firestore.rules ফাইলটি Firebase Console → Firestore → Rules-এ পেস্ট করে Publish করুন।'
              : 'Publish the updated firestore.rules (including Section 14 productReviews rules) to activate live review reading and moderation.'}
          </p>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { label: isBn ? 'মোট রিভিউ' : 'Total Reviews', val: counts.total, tone: 'text-slate-900' },
          { label: isBn ? 'অনুমোদনের অপেক্ষায়' : 'Pending Approval', val: counts.pending, tone: 'text-amber-700' },
          { label: isBn ? 'প্রকাশিত' : 'Published', val: counts.published, tone: 'text-emerald-700' },
          { label: isBn ? 'ভেরিফায়েড ক্রেতা' : 'Verified Buyers', val: counts.verified, tone: 'text-[#0B5FD7]' },
        ].map((k) => (
          <div key={k.label} className="bg-white rounded-xl border border-slate-200 p-3.5 shadow-sm">
            <p className="text-[11px] font-semibold text-slate-500">{k.label}</p>
            <p className={`text-2xl font-extrabold tabular-nums mt-0.5 ${k.tone}`}>{k.val}</p>
          </div>
        ))}
      </div>

      {/* Filters & Search */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'all', label: isBn ? `সব (${counts.total})` : `All (${counts.total})` },
              { id: 'pending', label: isBn ? `পেন্ডিং (${counts.pending})` : `Pending (${counts.pending})` },
              { id: 'published', label: isBn ? `প্রকাশিত (${counts.published})` : `Published (${counts.published})` },
              { id: 'hidden', label: isBn ? `লুকানো (${counts.hidden})` : `Hidden (${counts.hidden})` },
              { id: 'verified', label: isBn ? `ভেরিফায়েড (${counts.verified})` : `Verified (${counts.verified})` },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilter(f.id)}
              className={`h-8 px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                filter === f.id
                  ? 'bg-[#0F172A] text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
        <div className="relative min-w-[220px] flex-1 max-w-xs">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={queryText}
            onChange={(e) => setQueryText(e.target.value)}
            placeholder={isBn ? 'পণ্য, নাম বা রিভিউ খুঁজুন...' : 'Search product, buyer, or text...'}
            className="w-full h-8 pl-8 pr-3 rounded-lg border border-slate-300 text-xs focus:border-[#0B5FD7] focus:outline-none"
          />
        </div>
      </div>

      {/* Reviews List */}
      {loading ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-500">
          {isBn ? 'রিভিউ লোড হচ্ছে...' : 'Loading reviews...'}
        </div>
      ) : filteredReviews.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-2">
          <MessageSquare className="w-8 h-8 text-slate-300 mx-auto" />
          <p className="text-sm font-bold text-slate-700">
            {isBn ? 'কোনো রিভিউ পাওয়া যায়নি।' : 'No reviews found.'}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredReviews.map((rev) => {
            const busy = busyId === rev.id;
            const replyOpen = replyOpenId === rev.id;
            return (
              <div
                key={rev.id}
                className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-slate-900">{rev.reviewerName}</span>
                      <StarRating value={rev.rating} size="xs" />
                      {rev.verifiedPurchase && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
                          <ShieldCheck className="w-3 h-3" />
                          {isBn ? 'ভেরিফায়েড' : 'Verified'}
                        </span>
                      )}
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded uppercase ${
                          rev.status === 'published'
                            ? 'bg-emerald-100 text-emerald-800'
                            : rev.status === 'pending'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-slate-200 text-slate-700'
                        }`}
                      >
                        {rev.status}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => onOpenProductPage(rev.productSlug || rev.productId)}
                      className="text-xs font-semibold text-[#0B5FD7] hover:underline inline-flex items-center gap-1 cursor-pointer"
                    >
                      <span>{rev.productName}</span>
                      <ExternalLink className="w-3 h-3" />
                    </button>
                    {rev.orderNumber && (
                      <span className="ml-2 text-[11px] font-mono text-slate-500">
                        Order: {rev.orderNumber}
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {rev.status !== 'published' && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleStatusChange(rev, 'published')}
                        className="h-8 px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>{isBn ? 'প্রকাশ করুন' : 'Publish'}</span>
                      </button>
                    )}
                    {rev.status === 'published' && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleStatusChange(rev, 'hidden')}
                        className="h-8 px-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                      >
                        <EyeOff className="w-3.5 h-3.5" />
                        <span>{isBn ? 'লুকান' : 'Hide'}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setReplyOpenId(replyOpen ? null : rev.id);
                        setReplyDrafts((prev) => ({
                          ...prev,
                          [rev.id]: prev[rev.id] ?? rev.adminReply ?? '',
                        }));
                      }}
                      className="h-8 px-2.5 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 text-[#0B5FD7] text-xs font-bold cursor-pointer"
                    >
                      {rev.adminReply
                        ? isBn
                          ? 'উত্তর এডিট'
                          : 'Edit Reply'
                        : isBn
                        ? 'উত্তর দিন'
                        : 'Reply'}
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      aria-label="Delete review"
                      onClick={() => void handleDelete(rev)}
                      className="h-8 w-8 rounded-lg border border-red-200 bg-white hover:bg-red-50 text-red-600 flex items-center justify-center cursor-pointer disabled:opacity-50"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {rev.title && <p className="text-sm font-bold text-slate-900">{rev.title}</p>}
                <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">{rev.comment}</p>

                {rev.images.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {rev.images
                      .filter((url) => typeof url === 'string' && url.startsWith('https://'))
                      .map((url, idx) => (
                        <a
                          key={`${rev.id}-p-${idx}`}
                          href={url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="w-14 h-14 rounded-lg overflow-hidden border border-slate-200 block"
                        >
                          <img
                            src={url}
                            alt={`Review attachment ${idx + 1}`}
                            loading="lazy"
                            decoding="async"
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        </a>
                      ))}
                  </div>
                )}

                {rev.adminReply && !replyOpen && (
                  <div className="rounded-lg border border-blue-100 bg-blue-50/70 px-3 py-2 text-xs text-slate-800">
                    <span className="font-bold text-[#0B5FD7]">
                      {isBn ? 'আপনার উত্তর:' : 'Your reply:'}{' '}
                    </span>
                    {rev.adminReply}
                  </div>
                )}

                {replyOpen && (
                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
                    <input
                      maxLength={600}
                      value={replyDrafts[rev.id] ?? ''}
                      onChange={(e) =>
                        setReplyDrafts((prev) => ({ ...prev, [rev.id]: e.target.value }))
                      }
                      placeholder={
                        isBn
                          ? 'কাস্টমারকে ধন্যবাদ ও অফিশিয়াল উত্তর লিখুন...'
                          : 'Write an official seller reply...'
                      }
                      className="flex-1 min-w-[220px] h-9 px-3 rounded-lg border border-slate-300 text-xs focus:border-[#0B5FD7] focus:outline-none"
                    />
                    <button
                      type="button"
                      disabled={busy || !(replyDrafts[rev.id] ?? '').trim()}
                      onClick={() => void handleSaveReply(rev)}
                      className="h-9 px-3.5 rounded-lg bg-[#0B5FD7] hover:bg-[#084BB0] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>{isBn ? 'সংরক্ষণ' : 'Save'}</span>
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
