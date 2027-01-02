import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Edit3,
  MessageSquare,
  ShieldCheck,
  ShoppingBag,
  Star,
  Store,
  ThumbsUp,
  Trash2,
  X,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { useLanguage } from '../context/LanguageContext';
import { StarRating } from './StarRating';
import { ImageUploadButton } from './admin/ImageUploadButton';
import {
  deleteProductReview,
  fetchCustomerOrders,
  fetchCustomerOwnReview,
  fetchHasVotedHelpful,
  fetchProductReviews,
  submitProductReview,
  voteReviewHelpful,
} from '../utils/firestoreDb';
import {
  computeRatingSummary,
  filterAndSortReviews,
  findVerifiedDeliveredOrderForProduct,
  getRatingLabel,
  sanitizeReviewImages,
  type ReviewSortOption,
} from '../utils/reviews';
import { isValidSafeHttpsUrl } from '../utils/productMedia';
import { toCustomerSafeError } from '../utils/authErrors';
import { isUserAuthVerified } from '../utils/phoneAuth';
import type { ProductReview, PublicProduct, RatingSummary } from '../types/commerce';

interface ProductReviewsSectionProps {
  product: PublicProduct;
  autoOpenForm?: boolean;
  onSummaryChange?: (summary: RatingSummary) => void;
}

export const ProductReviewsSection: React.FC<ProductReviewsSectionProps> = ({
  product,
  autoOpenForm = false,
  onSummaryChange,
}) => {
  const { firebaseUser, customerProfile, navigate, showToast } = useStore();
  const { lang } = useLanguage();
  const isBn = lang === 'bn';

  const [reviews, setReviews] = useState<ProductReview[]>([]);
  const [ownReview, setOwnReview] = useState<ProductReview | null>(null);
  const [loading, setLoading] = useState(true);
  const [rulesPending, setRulesPending] = useState(false);

  const [starFilter, setStarFilter] = useState<number | null>(null);
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [withPhotosOnly, setWithPhotosOnly] = useState(false);
  const [sortBy, setSortBy] = useState<ReviewSortOption>('newest');

  const [votedIds, setVotedIds] = useState<Record<string, boolean>>({});
  const [votingId, setVotingId] = useState<string | null>(null);

  const [formOpen, setFormOpen] = useState(autoOpenForm);
  const [verifiedOrderNumber, setVerifiedOrderNumber] = useState<string | null>(null);
  const [verifiedVariantLabel, setVerifiedVariantLabel] = useState<string | null>(null);
  const [checkingPurchase, setCheckingPurchase] = useState(false);

  const [rating, setRating] = useState(5);
  const [hoverRating, setHoverRating] = useState(0);
  const [title, setTitle] = useState('');
  const [comment, setComment] = useState('');
  const [images, setImages] = useState<string[]>([]);
  const [imageUrlInput, setImageUrlInput] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const [lightbox, setLightbox] = useState<{ photos: string[]; index: number } | null>(null);

  const isSignedInVerified = isUserAuthVerified(firebaseUser);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchProductReviews(product.id);
      setReviews(res.reviews);
      setRulesPending(res.rulesPending);
      onSummaryChange?.(res.summary);

      if (isUserAuthVerified(firebaseUser) && firebaseUser) {
        const mine = await fetchCustomerOwnReview(product.id, firebaseUser.uid);
        setOwnReview(mine);
        if (mine) {
          setRating(mine.rating);
          setTitle(mine.title || '');
          setComment(mine.comment);
          setImages(mine.images || []);
        }
        const voteChecks = await Promise.all(
          res.reviews.slice(0, 20).map(async (rev) => ({
            id: rev.id,
            voted: await fetchHasVotedHelpful(rev.id, firebaseUser.uid),
          }))
        );
        const voteMap: Record<string, boolean> = {};
        for (const vc of voteChecks) {
          if (vc.voted) voteMap[vc.id] = true;
        }
        setVotedIds(voteMap);
      } else {
        setOwnReview(null);
        setVotedIds({});
      }
    } catch (err) {
      console.error('Failed to load product reviews:', err);
      setRulesPending(true);
    } finally {
      setLoading(false);
    }
  }, [product.id, firebaseUser, onSummaryChange]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    if (autoOpenForm) {
      setFormOpen(true);
    }
  }, [autoOpenForm]);

  // Check customer's delivered orders once when form opens so we can show Verified Purchase eligibility honestly
  useEffect(() => {
    if (!formOpen || !firebaseUser || !isUserAuthVerified(firebaseUser) || ownReview) return;
    let cancelled = false;
    setCheckingPurchase(true);
    void fetchCustomerOrders(firebaseUser.uid)
      .then((orders) => {
        if (cancelled) return;
        const match = findVerifiedDeliveredOrderForProduct(orders, product.id);
        setVerifiedOrderNumber(match?.order.orderNumber || null);
        setVerifiedVariantLabel(match?.variantLabel || null);
      })
      .catch(() => {
        if (!cancelled) {
          setVerifiedOrderNumber(null);
          setVerifiedVariantLabel(null);
        }
      })
      .finally(() => {
        if (!cancelled) setCheckingPurchase(false);
      });
    return () => {
      cancelled = true;
    };
  }, [formOpen, firebaseUser, product.id, ownReview]);

  useEffect(() => {
    if (!lightbox) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightbox(null);
      if (e.key === 'ArrowRight') {
        setLightbox((prev) => (prev ? { ...prev, index: (prev.index + 1) % prev.photos.length } : null));
      }
      if (e.key === 'ArrowLeft') {
        setLightbox((prev) =>
          prev ? { ...prev, index: (prev.index - 1 + prev.photos.length) % prev.photos.length } : null
        );
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lightbox]);

  const summary = useMemo(() => computeRatingSummary(reviews), [reviews]);

  const allPhotos = useMemo(() => {
    const out: string[] = [];
    for (const r of reviews) {
      for (const img of r.images) {
        out.push(img);
        if (out.length >= 12) return out;
      }
    }
    return out;
  }, [reviews]);

  const visibleReviews = useMemo(
    () =>
      filterAndSortReviews(reviews, {
        starFilter,
        verifiedOnly,
        withPhotosOnly,
        sortBy,
      }),
    [reviews, starFilter, verifiedOnly, withPhotosOnly, sortBy]
  );

  const handleAddImageUrl = () => {
    const trimmed = imageUrlInput.trim();
    if (!trimmed) return;
    if (!isValidSafeHttpsUrl(trimmed)) {
      showToast(
        isBn ? 'শুধুমাত্র https:// ছবির লিংক দেওয়া যাবে।' : 'Only valid https:// image URLs are allowed.',
        'error'
      );
      return;
    }
    if (images.length >= 4) {
      showToast(isBn ? 'সর্বোচ্চ ৪টি ছবি যোগ করা যাবে।' : 'Maximum 4 photos allowed.', 'info');
      return;
    }
    setImages((prev) => sanitizeReviewImages([...prev, trimmed]));
    setImageUrlInput('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isUserAuthVerified(firebaseUser)) {
      navigate('/login');
      return;
    }
    if (comment.trim().length < 10) {
      showToast(
        isBn
          ? 'অনুগ্রহ করে কমপক্ষে ১০ অক্ষরের রিভিউ লিখুন।'
          : 'Please write at least 10 characters in your review.',
        'error'
      );
      return;
    }
    setSubmitting(true);
    try {
      const saved = await submitProductReview({
        productId: product.id,
        productSlug: product.slug,
        productName: product.name,
        userId: firebaseUser.uid,
        reviewerName: customerProfile?.fullName || firebaseUser.displayName || 'Customer',
        rating,
        title: title.trim(),
        comment: comment.trim(),
        images,
        existingReview: ownReview,
      });

      setOwnReview(saved);
      if (saved.status === 'published') {
        setReviews((prev) => {
          const rest = prev.filter((r) => r.id !== saved.id);
          const next = [saved, ...rest];
          onSummaryChange?.(computeRatingSummary(next));
          return next;
        });
        showToast(
          ownReview
            ? isBn
              ? 'আপনার রিভিউ আপডেট হয়েছে।'
              : 'Your review has been updated.'
            : isBn
            ? 'ধন্যবাদ! আপনার ভেরিফায়েড রিভিউ প্রকাশ হয়েছে।'
            : 'Thank you! Your verified review is now live.',
          'success'
        );
      } else {
        showToast(
          isBn
            ? 'ধন্যবাদ! আপনার রিভিউ জমা হয়েছে এবং অ্যাডমিন অনুমোদনের পর প্রকাশ হবে।'
            : 'Thank you! Your review was submitted and will appear once approved.',
          'success'
        );
      }
      setFormOpen(false);
    } catch (err) {
      showToast(
        toCustomerSafeError(
          err,
          lang,
          'রিভিউ সংরক্ষণ করা যায়নি। অনুগ্রহ করে পরে আবার চেষ্টা করুন।',
          'Could not save your review right now. Please try again.'
        ),
        'error'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteOwn = async () => {
    if (!ownReview) return;
    setDeleting(true);
    try {
      await deleteProductReview(ownReview.id);
      setReviews((prev) => {
        const next = prev.filter((r) => r.id !== ownReview.id);
        onSummaryChange?.(computeRatingSummary(next));
        return next;
      });
      setOwnReview(null);
      setRating(5);
      setTitle('');
      setComment('');
      setImages([]);
      setFormOpen(false);
      showToast(isBn ? 'আপনার রিভিউ মুছে ফেলা হয়েছে।' : 'Your review was deleted.', 'info');
    } catch (err) {
      showToast(
        toCustomerSafeError(err, lang, 'রিভিউ মুছা যায়নি।', 'Failed to delete review.'),
        'error'
      );
    } finally {
      setDeleting(false);
    }
  };

  const handleHelpful = async (review: ProductReview) => {
    if (!isUserAuthVerified(firebaseUser)) {
      showToast(
        isBn ? 'ভোট দিতে অনুগ্রহ করে লগইন করুন।' : 'Please sign in to mark reviews helpful.',
        'info'
      );
      navigate('/login');
      return;
    }
    if (votedIds[review.id] || votingId === review.id) return;
    setVotingId(review.id);
    try {
      await voteReviewHelpful(review.id, firebaseUser.uid);
      setVotedIds((prev) => ({ ...prev, [review.id]: true }));
      setReviews((prev) =>
        prev.map((r) => (r.id === review.id ? { ...r, helpfulCount: r.helpfulCount + 1 } : r))
      );
    } catch (err) {
      showToast(
        toCustomerSafeError(err, lang, 'ভোট জমা দেওয়া যায়নি।', 'Could not record vote.'),
        'error'
      );
    } finally {
      setVotingId(null);
    }
  };

  const activeOrderCount = Math.max(0, Number(product.orderCount || 0));

  return (
    <section
      id="product-reviews"
      className="mt-10 bg-white rounded-2xl border border-[#D5D9D9] p-5 sm:p-7 shadow-sm space-y-6"
    >
      {/* Section Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#E5E7EB]">
        <div>
          <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[#0F1111]">
            {isBn ? 'কাস্টমার রিভিউ ও রেটিং' : 'Customer Reviews & Ratings'}
          </h2>
          <p className="text-xs text-[#565959] mt-0.5 flex flex-wrap items-center gap-2">
            <span>
              {isBn
                ? 'সত্যিকারের ক্রেতাদের অভিজ্ঞতা ও মতামত'
                : 'Authentic ratings and reviews from BazarMart BD customers'}
            </span>
            {activeOrderCount > 0 && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#EFF6FF] border border-[#BFDBFE] text-[#1D4ED8] font-bold">
                <ShoppingBag className="w-3 h-3" />
                {isBn ? `${activeOrderCount} বার অর্ডার হয়েছে` : `${activeOrderCount} orders`}
              </span>
            )}
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            if (!isSignedInVerified) {
              showToast(
                isBn
                  ? 'রিভিউ লিখতে অনুগ্রহ করে আপনার অ্যাকাউন্টে লগইন করুন।'
                  : 'Please sign in with a verified account to write a review.',
                'info'
              );
              navigate('/login');
              return;
            }
            setFormOpen((v) => !v);
          }}
          className="h-10 px-4 rounded-xl bg-[#FFD814] hover:bg-[#F7CA00] border border-[#FCD200] text-[#0F1111] text-xs sm:text-sm font-extrabold inline-flex items-center gap-1.5 shadow-sm transition-colors btn-press cursor-pointer"
        >
          <Edit3 className="w-4 h-4" />
          <span>
            {ownReview
              ? isBn
                ? 'আপনার রিভিউ এডিট করুন'
                : 'Edit Your Review'
              : isBn
              ? 'রিভিউ লিখুন'
              : 'Write a Review'}
          </span>
        </button>
      </div>

      {/* Own Pending / Hidden Review Notice */}
      {ownReview && ownReview.status !== 'published' && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 flex flex-wrap items-start justify-between gap-3 text-xs text-amber-900">
          <div className="space-y-1">
            <p className="font-bold flex items-center gap-1.5">
              <Clock className="w-4 h-4 text-amber-600" />
              <span>
                {ownReview.status === 'pending'
                  ? isBn
                    ? 'আপনার রিভিউ অ্যাডমিন অনুমোদনের অপেক্ষায় আছে'
                    : 'Your review is pending moderation approval'
                  : isBn
                  ? 'আপনার রিভিউটি বর্তমানে লুকানো আছে'
                  : 'Your review is currently hidden'}
              </span>
            </p>
            <p className="text-amber-800">{ownReview.comment}</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setFormOpen(true)}
              className="h-8 px-3 rounded-lg bg-white border border-amber-300 font-bold text-amber-900 hover:bg-amber-100 cursor-pointer"
            >
              {isBn ? 'এডিট' : 'Edit'}
            </button>
          </div>
        </div>
      )}

      {/* Write / Edit Review Form */}
      {formOpen && (
        <form
          onSubmit={handleSubmit}
          className="rounded-2xl border-2 border-[#BFDBFE] bg-[#F8FAFC] p-4 sm:p-5 space-y-4"
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="font-display text-base font-extrabold text-[#0F1111]">
                {ownReview
                  ? isBn
                    ? 'আপনার রিভিউ আপডেট করুন'
                    : 'Update Your Review'
                  : isBn
                  ? 'এই পণ্য সম্পর্কে আপনার মতামত জানান'
                  : 'Share your experience with this product'}
              </h3>
              {checkingPurchase ? (
                <p className="text-[11px] text-[#64748B] mt-0.5">
                  {isBn ? 'আপনার অর্ডার ইতিহাস যাচাই করা হচ্ছে...' : 'Checking your delivered orders...'}
                </p>
              ) : ownReview?.verifiedPurchase || verifiedOrderNumber ? (
                <p className="text-[11px] font-bold text-[#047857] mt-0.5 flex items-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>
                    {isBn
                      ? `ভেরিফায়েড ক্রেতা${verifiedOrderNumber ? ` (${verifiedOrderNumber})` : ''} — আপনার রিভিউ সরাসরি প্রকাশ হবে!`
                      : `Verified Purchase${verifiedOrderNumber ? ` (${verifiedOrderNumber})` : ''} — publishes immediately!`}
                    {verifiedVariantLabel ? ` · ${verifiedVariantLabel}` : ''}
                  </span>
                </p>
              ) : (
                <p className="text-[11px] text-[#64748B] mt-0.5">
                  {isBn
                    ? 'এই পণ্যের ডেলিভার্ড অর্ডার পাওয়া যায়নি। আপনার রিভিউ অ্যাডমিন অনুমোদনের পর প্রকাশ হবে।'
                    : 'No delivered order found for this item yet. Your review will appear after quick admin approval.'}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              aria-label="Close review form"
              className="w-8 h-8 rounded-lg border border-slate-200 bg-white flex items-center justify-center text-slate-500 hover:text-slate-900 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Interactive Star Picker */}
          <div className="space-y-1">
            <label className="block text-xs font-bold text-[#0F1111]">
              {isBn ? 'আপনার রেটিং *' : 'Overall Rating *'}
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1">
                {[1, 2, 3, 4, 5].map((n) => {
                  const active = (hoverRating || rating) >= n;
                  return (
                    <button
                      key={n}
                      type="button"
                      onMouseEnter={() => setHoverRating(n)}
                      onMouseLeave={() => setHoverRating(0)}
                      onClick={() => setRating(n)}
                      aria-label={`${n} stars`}
                      className="p-1 rounded-lg hover:bg-amber-50 transition-transform hover:scale-110 cursor-pointer"
                    >
                      <Star
                        className={`w-7 h-7 ${
                          active ? 'text-[#F59E0B] fill-[#F59E0B]' : 'text-[#CBD5E1]'
                        }`}
                      />
                    </button>
                  );
                })}
              </div>
              <span className="text-xs font-bold text-[#B45309]">
                {getRatingLabel(hoverRating || rating, lang)}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-[#0F1111] mb-1">
                {isBn ? 'সংক্ষিপ্ত শিরোনাম (ঐচ্ছিক)' : 'Review Headline (Optional)'}
              </label>
              <input
                maxLength={120}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={
                  isBn
                    ? 'যেমন: অসাধারণ মান এবং দ্রুত ডেলিভারি!'
                    : 'e.g. Great quality and fast delivery!'
                }
                className="w-full h-10 px-3 rounded-lg border border-[#CBD5E1] bg-white text-sm focus:border-[#0B5FD7] focus:outline-none"
              />
            </div>
            <div className="sm:col-span-2">
              <div className="flex items-center justify-between text-xs mb-1">
                <label className="font-bold text-[#0F1111]">
                  {isBn ? 'বিস্তারিত রিভিউ *' : 'Written Review *'}
                </label>
                <span className="text-[#64748B] tabular-nums">{comment.length}/1200</span>
              </div>
              <textarea
                required
                minLength={10}
                maxLength={1200}
                rows={4}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder={
                  isBn
                    ? 'পণ্যের মান, প্যাকেজিং, ব্যবহার অভিজ্ঞতা এবং ডেলিভারি সম্পর্কে লিখুন...'
                    : 'Share details about product quality, packaging, value, and delivery experience...'
                }
                className="w-full p-3 rounded-lg border border-[#CBD5E1] bg-white text-sm focus:border-[#0B5FD7] focus:outline-none"
              />
            </div>
          </div>

          {/* Review Photos */}
          <div className="space-y-2">
            <label className="block text-xs font-bold text-[#0F1111]">
              {isBn
                ? `ছবি যোগ করুন (ঐচ্ছিক · ${images.length}/4)`
                : `Add Photos (Optional · ${images.length}/4)`}
            </label>
            <div className="flex flex-wrap items-center gap-2">
              {images.length < 4 && (
                <>
                  <ImageUploadButton
                    compact
                    folder="reviews"
                    onUploaded={(url) =>
                      setImages((prev) => sanitizeReviewImages([...prev, url]))
                    }
                    onError={(msg) => showToast(msg, 'error')}
                  />
                  <div className="flex items-center gap-1.5 flex-1 min-w-[200px]">
                    <input
                      type="url"
                      value={imageUrlInput}
                      onChange={(e) => setImageUrlInput(e.target.value)}
                      placeholder={
                        isBn
                          ? 'অথবা ছবির https:// লিংক দিন'
                          : 'Or paste https:// photo URL'
                      }
                      className="flex-1 h-8 px-2.5 rounded-lg border border-[#CBD5E1] bg-white text-xs"
                    />
                    <button
                      type="button"
                      onClick={handleAddImageUrl}
                      className="h-8 px-3 rounded-lg border border-[#CBD5E1] bg-white hover:bg-slate-100 text-xs font-bold text-[#0F1111] cursor-pointer"
                    >
                      {isBn ? 'যোগ' : 'Add'}
                    </button>
                  </div>
                </>
              )}
            </div>
            {images.length > 0 && (
              <div className="flex flex-wrap gap-2 pt-1">
                {images.map((url, idx) => (
                  <div
                    key={url}
                    className="relative w-16 h-16 rounded-lg overflow-hidden border border-[#CBD5E1] bg-white"
                  >
                    <img
                      src={url}
                      alt={`Review upload ${idx + 1}`}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                    <button
                      type="button"
                      aria-label="Remove photo"
                      onClick={() => setImages((prev) => prev.filter((_, i) => i !== idx))}
                      className="absolute top-0.5 right-0.5 w-5 h-5 rounded-full bg-black/70 text-white flex items-center justify-center cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#E2E8F0]">
            {ownReview ? (
              <button
                type="button"
                disabled={deleting || submitting}
                onClick={() => void handleDeleteOwn()}
                className="h-9 px-3 rounded-lg border border-red-200 bg-white hover:bg-red-50 text-red-700 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{deleting ? (isBn ? 'মুছছে...' : 'Deleting...') : isBn ? 'রিভিউ মুছুন' : 'Delete Review'}</span>
              </button>
            ) : (
              <span />
            )}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="h-9 px-4 rounded-lg border border-[#CBD5E1] bg-white hover:bg-slate-50 text-xs font-bold text-[#334155] cursor-pointer"
              >
                {isBn ? 'বাতিল' : 'Cancel'}
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="h-9 px-5 rounded-lg bg-[#0B5FD7] hover:bg-[#084BB0] text-white text-xs font-extrabold cursor-pointer disabled:opacity-60"
              >
                {submitting
                  ? isBn
                    ? 'জমা হচ্ছে...'
                    : 'Saving...'
                  : ownReview
                  ? isBn
                    ? 'আপডেট করুন'
                    : 'Update Review'
                  : isBn
                  ? 'রিভিউ জমা দিন'
                  : 'Submit Review'}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Rating Summary + Interactive Histogram */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-12 gap-5 animate-pulse">
          <div className="md:col-span-4 h-36 rounded-xl bg-slate-100" />
          <div className="md:col-span-8 h-36 rounded-xl bg-slate-100" />
        </div>
      ) : rulesPending ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
          {isBn
            ? 'রিভিউ সিস্টেমটি নতুনভাবে যুক্ত করা হয়েছে। ফায়ারবেস সিকিউরিটি রুলস আপডেট/পাবলিশ করার পর এখানে কাস্টমার রিভিউ দেখা ও জমা দেওয়া যাবে।'
            : 'Customer reviews are ready in code. Once the updated Firestore security rules are published, live ratings and reviews will appear here.'}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
          {/* Score & Breakdown */}
          <div className="md:col-span-4 space-y-4">
            <div className="flex items-center gap-4">
              <div>
                <p className="font-display text-4xl font-extrabold text-[#0F1111] tabular-nums leading-none">
                  {summary.total > 0 ? summary.average.toFixed(1) : '0.0'}
                  <span className="text-base font-bold text-[#64748B]">/5</span>
                </p>
                <StarRating value={summary.average} size="md" className="mt-1.5" />
                <p className="text-xs text-[#565959] mt-1 tabular-nums">
                  {summary.total > 0
                    ? isBn
                      ? `মোট ${summary.total}টি ভেরিফায়েড রিভিউ`
                      : `Based on ${summary.total} ${summary.total === 1 ? 'review' : 'reviews'}`
                    : isBn
                    ? 'এখনো কোনো রিভিউ নেই'
                    : 'No reviews yet'}
                </p>
              </div>
            </div>

            {/* 5→1 Interactive Histogram */}
            <div className="space-y-1.5">
              {([5, 4, 3, 2, 1] as const).map((star) => {
                const count = summary.breakdown[String(star) as '1' | '2' | '3' | '4' | '5'] || 0;
                const pct = summary.total > 0 ? Math.round((count / summary.total) * 100) : 0;
                const active = starFilter === star;
                return (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setStarFilter((prev) => (prev === star ? null : star))}
                    className={`w-full flex items-center gap-2 text-xs py-1 px-1.5 rounded-lg transition-colors cursor-pointer ${
                      active ? 'bg-amber-50 ring-1 ring-amber-400' : 'hover:bg-slate-50'
                    }`}
                  >
                    <span className="w-11 text-left font-bold text-[#007185] shrink-0">
                      {isBn ? `${star} স্টার` : `${star} star`}
                    </span>
                    <div className="flex-1 h-2.5 rounded-full bg-[#E2E8F0] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#F59E0B] transition-all duration-300"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <span className="w-9 text-right text-[#475569] tabular-nums shrink-0">
                      {pct}%
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Customer Photos Strip + Filters + Review List */}
          <div className="md:col-span-8 space-y-5">
            {allPhotos.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-bold text-[#0F1111] flex items-center gap-1.5">
                  <Camera className="w-3.5 h-3.5 text-[#0B5FD7]" />
                  <span>
                    {isBn ? `ক্রেতাদের তোলা ছবি (${allPhotos.length})` : `Customer Photos (${allPhotos.length})`}
                  </span>
                </p>
                <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
                  {allPhotos.map((url, idx) => (
                    <button
                      key={`${url}-${idx}`}
                      type="button"
                      onClick={() => setLightbox({ photos: allPhotos, index: idx })}
                      className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl overflow-hidden border border-[#D5D9D9] hover:border-[#0B5FD7] shrink-0 cursor-pointer"
                    >
                      <img
                        src={url}
                        alt={`Customer photo ${idx + 1}`}
                        loading="lazy"
                        decoding="async"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Filter & Sort Bar */}
            {summary.total > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#E5E7EB]">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setVerifiedOnly((v) => !v)}
                    className={`h-8 px-3 rounded-full text-xs font-semibold border transition-colors cursor-pointer ${
                      verifiedOnly
                        ? 'bg-[#047857] border-[#047857] text-white'
                        : 'bg-white border-[#CBD5E1] text-[#334155] hover:border-[#047857]'
                    }`}
                  >
                    {isBn ? 'ভেরিফায়েড ক্রেতা' : 'Verified Only'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setWithPhotosOnly((v) => !v)}
                    className={`h-8 px-3 rounded-full text-xs font-semibold border transition-colors cursor-pointer ${
                      withPhotosOnly
                        ? 'bg-[#0B5FD7] border-[#0B5FD7] text-white'
                        : 'bg-white border-[#CBD5E1] text-[#334155] hover:border-[#0B5FD7]'
                    }`}
                  >
                    {isBn ? 'ছবিসহ' : 'With Photos'}
                  </button>
                  {starFilter !== null && (
                    <button
                      type="button"
                      onClick={() => setStarFilter(null)}
                      className="h-8 px-2.5 rounded-full text-xs font-bold bg-amber-100 text-amber-900 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <span>{isBn ? `${starFilter} স্টার` : `${starFilter}★`}</span>
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>

                <select
                  aria-label="Sort reviews"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as ReviewSortOption)}
                  className="h-8 px-2.5 rounded-lg border border-[#CBD5E1] bg-white text-xs font-semibold text-[#0F1111]"
                >
                  <option value="newest">{isBn ? 'সর্বশেষ' : 'Most Recent'}</option>
                  <option value="helpful">{isBn ? 'সবচেয়ে সহায়ক' : 'Most Helpful'}</option>
                  <option value="highest">{isBn ? 'সর্বোচ্চ রেটিং' : 'Highest Rated'}</option>
                  <option value="lowest">{isBn ? 'সর্বনিম্ন রেটিং' : 'Lowest Rated'}</option>
                </select>
              </div>
            )}

            {/* Review Cards */}
            {summary.total === 0 ? (
              <div className="rounded-xl border border-dashed border-[#CBD5E1] bg-[#F8FAFC] p-6 text-center space-y-2">
                <MessageSquare className="w-8 h-8 text-[#94A3B8] mx-auto" />
                <p className="text-sm font-bold text-[#0F1111]">
                  {isBn
                    ? 'এই পণ্যে প্রথম রিভিউ দিন!'
                    : 'Be the first to review this product'}
                </p>
                <p className="text-xs text-[#64748B] max-w-md mx-auto">
                  {isBn
                    ? 'পণ্যটি অর্ডার করে হাতে পাওয়ার পর আপনার বাস্তব অভিজ্ঞতা ও ছবি শেয়ার করুন—অন্যান্য ক্রেতারা সিদ্ধান্ত নিতে উপকৃত হবেন।'
                    : 'Share your real experience and photos after receiving your order to help fellow shoppers choose with confidence.'}
                </p>
              </div>
            ) : visibleReviews.length === 0 ? (
              <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-5 text-center text-xs text-[#475569] space-y-2">
                <p>
                  {isBn
                    ? 'নির্বাচিত ফিল্টারে কোনো রিভিউ পাওয়া যায়নি।'
                    : 'No reviews match the selected filters.'}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setStarFilter(null);
                    setVerifiedOnly(false);
                    setWithPhotosOnly(false);
                  }}
                  className="text-[#0B5FD7] font-bold hover:underline cursor-pointer"
                >
                  {isBn ? 'সব ফিল্টার মুছুন' : 'Clear filters'}
                </button>
              </div>
            ) : (
              <div className="divide-y divide-[#E5E7EB]">
                {visibleReviews.map((review) => {
                  const hasVoted = Boolean(votedIds[review.id]);
                  const initial = (review.reviewerName || 'C').charAt(0).toUpperCase();
                  return (
                    <article key={review.id} className="py-4 first:pt-0 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-full bg-[#0A2247] text-[#FFD24C] font-extrabold text-xs flex items-center justify-center shrink-0">
                            {initial}
                          </div>
                          <div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-xs sm:text-sm font-bold text-[#0F1111]">
                                {review.reviewerName}
                              </span>
                              {review.verifiedPurchase && (
                                <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-[#047857] bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded">
                                  <CheckCircle2 className="w-3 h-3" />
                                  {isBn ? 'ভেরিফায়েড ক্রেতা' : 'Verified Purchase'}
                                </span>
                              )}
                            </div>
                            <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#64748B]">
                              <StarRating value={review.rating} size="xs" />
                              <span>
                                {new Date(review.createdAt).toLocaleDateString(
                                  isBn ? 'bn-BD' : 'en-GB',
                                  { year: 'numeric', month: 'short', day: 'numeric' }
                                )}
                              </span>
                              {review.variantLabel && (
                                <span className="text-[#475569]">· {review.variantLabel}</span>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>

                      {review.title && (
                        <h4 className="text-sm font-bold text-[#0F1111]">{review.title}</h4>
                      )}
                      <p className="text-sm text-[#334155] leading-relaxed whitespace-pre-line">
                        {review.comment}
                      </p>

                      {review.images.length > 0 && (
                        <div className="flex flex-wrap gap-2 pt-0.5">
                          {review.images.map((url, idx) => (
                            <button
                              key={`${review.id}-img-${idx}`}
                              type="button"
                              onClick={() => setLightbox({ photos: review.images, index: idx })}
                              className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl overflow-hidden border border-[#D5D9D9] hover:border-[#0B5FD7] cursor-pointer"
                            >
                              <img
                                src={url}
                                alt={`${review.reviewerName} review photo ${idx + 1}`}
                                loading="lazy"
                                decoding="async"
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover"
                              />
                            </button>
                          ))}
                        </div>
                      )}

                      {review.adminReply && (
                        <div className="rounded-xl border border-[#BFDBFE] bg-[#F0F7FF] p-3 text-xs space-y-1">
                          <p className="font-bold text-[#0B1F3A] flex items-center gap-1.5">
                            <Store className="w-3.5 h-3.5 text-[#0B5FD7]" />
                            <span>
                              {isBn ? 'BazarMart BD এর উত্তর' : 'Response from BazarMart BD'}
                            </span>
                          </p>
                          <p className="text-[#334155] leading-relaxed">{review.adminReply}</p>
                        </div>
                      )}

                      <div className="flex items-center gap-3 pt-1">
                        <button
                          type="button"
                          disabled={hasVoted || votingId === review.id}
                          onClick={() => void handleHelpful(review)}
                          className={`h-7 px-2.5 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer disabled:cursor-default ${
                            hasVoted
                              ? 'bg-emerald-50 border-emerald-200 text-[#047857]'
                              : 'bg-white border-[#D5D9D9] text-[#475569] hover:border-[#0F1111]'
                          }`}
                        >
                          <ThumbsUp className="w-3 h-3" />
                          <span>
                            {hasVoted
                              ? isBn
                                ? 'ধন্যবাদ'
                                : 'Marked helpful'
                              : isBn
                              ? 'সহায়ক'
                              : 'Helpful'}
                          </span>
                          {review.helpfulCount > 0 && (
                            <span className="tabular-nums">({review.helpfulCount})</span>
                          )}
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Photo Lightbox */}
      {lightbox && (
        <div
          className="fixed inset-0 z-[80] bg-slate-950/90 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setLightbox(null)}
        >
          <button
            type="button"
            onClick={() => setLightbox(null)}
            aria-label="Close photo"
            className="absolute top-4 right-4 w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
          {lightbox.photos.length > 1 && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setLightbox((prev) =>
                  prev
                    ? { ...prev, index: (prev.index - 1 + prev.photos.length) % prev.photos.length }
                    : null
                );
              }}
              aria-label="Previous photo"
              className="absolute left-3 w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
          )}
          <img
            src={lightbox.photos[lightbox.index]}
            alt="Customer review photo"
            referrerPolicy="no-referrer"
            onClick={(e) => e.stopPropagation()}
            className="max-w-full max-h-[82vh] rounded-xl shadow-2xl object-contain bg-white"
          />
          {lightbox.photos.length > 1 && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setLightbox((prev) =>
                  prev ? { ...prev, index: (prev.index + 1) % prev.photos.length } : null
                );
              }}
              aria-label="Next photo"
              className="absolute right-3 w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          )}
        </div>
      )}
    </section>
  );
};
