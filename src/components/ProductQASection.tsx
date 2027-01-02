import React, { useCallback, useEffect, useState } from 'react';
import { HelpCircle, Loader2, MessageSquare, Send, ShieldCheck } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { useLanguage } from '../context/LanguageContext';
import { fetchProductQuestions, submitProductQuestion } from '../utils/growthFeaturesDb';
import { toCustomerSafeError } from '../utils/authErrors';
import { isUserAuthVerified } from '../utils/phoneAuth';
import type { ProductQuestion, PublicProduct } from '../types/commerce';

interface ProductQASectionProps {
  product: PublicProduct;
}

export const ProductQASection: React.FC<ProductQASectionProps> = ({ product }) => {
  const { firebaseUser, customerProfile, isAdmin, navigate, showToast } = useStore();
  const { lang } = useLanguage();
  const isBn = lang === 'bn';
  const needsEmailVerification = Boolean(firebaseUser && !isUserAuthVerified(firebaseUser) && !isAdmin);

  const [questions, setQuestions] = useState<ProductQuestion[]>([]);
  const [loading, setLoading] = useState(true);
  const [rulesPending, setRulesPending] = useState(false);
  const [questionText, setQuestionText] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadQuestions = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchProductQuestions(product.id);
      setQuestions(res.questions);
      setRulesPending(res.rulesPending);
    } catch {
      setQuestions([]);
    } finally {
      setLoading(false);
    }
  }, [product.id]);

  useEffect(() => {
    void loadQuestions();
  }, [loadQuestions]);

  const handleAsk = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) {
      navigate('/account');
      return;
    }
    const q = questionText.trim();
    if (q.length < 5) {
      showToast(
        isBn ? 'অন্তত ৫ অক্ষরের একটি প্রশ্ন লিখুন।' : 'Please enter a question of at least 5 characters.',
        'error'
      );
      return;
    }
    setSubmitting(true);
    try {
      await submitProductQuestion({
        productId: product.id,
        productSlug: product.slug || product.id,
        productName: product.name,
        askerName: customerProfile?.fullName || firebaseUser.displayName || 'Customer',
        question: q,
        isAdminUser: isAdmin,
      });
      setQuestionText('');
      showToast(
        isBn
          ? 'আপনার প্রশ্ন জমা হয়েছে! আমাদের টিম উত্তর দিলে এখানে প্রকাশিত হবে।'
          : 'Your question was submitted! It will appear here once our team replies.',
        'success'
      );
    } catch (err) {
      const code =
        err && typeof err === 'object' && 'code' in err
          ? String((err as { code?: unknown }).code || '')
          : '';
      if (code === 'auth-required') {
        showToast(
          isBn ? 'প্রশ্ন করতে অনুগ্রহ করে লগইন করুন।' : 'Please sign in to ask a question.',
          'info'
        );
        navigate('/account');
      } else if (code === 'email-unverified') {
        showToast(
          isBn
            ? 'প্রশ্ন পাঠাতে অ্যাকাউন্ট পেজ থেকে আপনার ইমেইল ভেরিফাই করুন।'
            : 'Please verify your email from the Account page before posting a question.',
          'error'
        );
      } else if (code === 'question-too-short') {
        showToast(
          isBn
            ? 'অন্তত ৫ অক্ষরের একটি প্রশ্ন লিখুন।'
            : 'Please enter a question of at least 5 characters.',
          'error'
        );
      } else if (code === 'qa-permission-denied') {
        setRulesPending(true);
        showToast(
          isBn
            ? 'প্রশ্ন জমা দেওয়া যাচ্ছে না — অনুগ্রহ করে হোয়াটসঅ্যাপে জিজ্ঞাসা করুন অথবা পরে চেষ্টা করুন।'
            : 'Unable to submit your question right now — please ask on WhatsApp or try again later.',
          'error'
        );
      } else {
        showToast(
          toCustomerSafeError(err, lang, 'প্রশ্ন জমা দেওয়া যায়নি।', 'Failed to submit question.'),
          'error'
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section
      id="product-qa"
      className="bg-white rounded-2xl border border-[#E2E8F0] p-5 sm:p-6 space-y-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <HelpCircle className="w-5 h-5 text-[#0B5FD7]" />
          <h2 className="font-display text-lg font-extrabold text-[#0F172A]">
            {isBn ? 'পণ্য সম্পর্কে প্রশ্ন ও উত্তর (Q&A)' : 'Questions & Answers'}
          </h2>
          {questions.length > 0 && (
            <span className="text-xs font-semibold text-[#64748B]">({questions.length})</span>
          )}
        </div>
      </div>

      {rulesPending && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          {isBn
            ? 'প্রশ্ন ও উত্তর (Q&A) সেবাটি সাময়িকভাবে হালনাগাদ হচ্ছে। দ্রুত জানার জন্য WhatsApp বা কল করে সরাসরি যোগাযোগ করুন।'
            : 'Product Q&A is temporarily unavailable. For quick answers, please reach out via WhatsApp or phone.'}
        </div>
      )}

      {needsEmailVerification && (
        <div className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-xs text-blue-950 flex flex-wrap items-center justify-between gap-2">
          <span>
            {isBn
              ? 'প্রশ্ন পাঠানোর আগে আপনার ইমেইল ভেরিফাই করা প্রয়োজন।'
              : 'Please verify your email address before submitting a question.'}
          </span>
          <button
            type="button"
            onClick={() => navigate('/account')}
            className="font-bold text-[#0B5FD7] hover:underline cursor-pointer"
          >
            {isBn ? 'অ্যাকাউন্টে যান' : 'Go to Account'}
          </button>
        </div>
      )}

      {/* Ask Form */}
      <form onSubmit={handleAsk} className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 space-y-3">
        <label htmlFor="bm-qa-input" className="block text-xs font-bold text-[#0F172A]">
          {isBn ? 'এই পণ্যটি সম্পর্কে কোনো প্রশ্ন আছে?' : 'Have a question about this product?'}
        </label>
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            id="bm-qa-input"
            type="text"
            value={questionText}
            onChange={(e) => setQuestionText(e.target.value)}
            maxLength={600}
            placeholder={
              isBn
                ? 'যেমন: এটি কি ওয়াটারপ্রুফ? সাইজ চার্ট ঠিক আছে?'
                : 'e.g. Is this waterproof? True to size?'
            }
            className="flex-1 h-10 px-3 rounded-lg border border-[#CBD5E1] bg-white text-sm text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#0B5FD7]"
          />
          <button
            type="submit"
            disabled={submitting}
            className="h-10 px-4 rounded-lg bg-[#131921] hover:bg-[#232F3E] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 shrink-0 disabled:opacity-60 cursor-pointer"
          >
            {submitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
            {firebaseUser
              ? isBn
                ? 'প্রশ্ন করুন'
                : 'Ask Question'
              : isBn
                ? 'লগইন করে প্রশ্ন করুন'
                : 'Sign in to Ask'}
          </button>
        </div>
        <p className="text-[11px] text-[#64748B]">
          {isBn
            ? 'ব্যক্তিগত ফোন নম্বর বা ইমেইল লিখবেন না। আমাদের টিম উত্তর দেওয়ার পর প্রশ্নটি এখানে দেখানো হবে।'
            : 'Please avoid sharing personal phone numbers or emails. Questions appear after our team answers.'}
        </p>
      </form>

      {/* Questions List */}
      {loading ? (
        <div className="py-6 flex items-center justify-center text-xs text-[#64748B] gap-2">
          <Loader2 className="w-4 h-4 animate-spin" />
          {isBn ? 'প্রশ্ন লোড হচ্ছে...' : 'Loading questions...'}
        </div>
      ) : questions.length === 0 ? (
        <div className="py-6 text-center text-sm text-[#64748B]">
          <MessageSquare className="w-6 h-6 mx-auto mb-2 text-[#CBD5E1]" />
          {isBn
            ? 'এখনো কোনো প্রশ্ন ও উত্তর নেই। প্রথম প্রশ্নটি আপনি করুন!'
            : 'No questions answered yet. Be the first to ask!'}
        </div>
      ) : (
        <div className="divide-y divide-[#E2E8F0]">
          {questions.map((item) => (
            <div key={item.id} className="py-4 space-y-2">
              <div className="flex items-start gap-2.5">
                <span className="w-5 h-5 rounded-full bg-[#0B5FD7]/10 text-[#0B5FD7] text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                  Q
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-[#0F172A] break-words">{item.question}</p>
                  <p className="text-[11px] text-[#64748B] mt-0.5">
                    {item.askerName} · {new Date(item.createdAt).toLocaleDateString()}
                  </p>
                </div>
              </div>
              {item.answer && (
                <div className="flex items-start gap-2.5 pl-1">
                  <span className="w-5 h-5 rounded-full bg-emerald-100 text-emerald-700 text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                    A
                  </span>
                  <div className="min-w-0 flex-1 rounded-lg bg-[#F0FDF4] border border-emerald-200/70 px-3 py-2">
                    <p className="text-sm text-[#0F172A] break-words">{item.answer}</p>
                    <p className="text-[11px] text-emerald-700 font-semibold mt-1 inline-flex items-center gap-1">
                      <ShieldCheck className="w-3.5 h-3.5" />
                      {isBn ? 'BazarMart BD সাপোর্ট টিম' : 'BazarMart BD Support Team'}
                    </p>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
};
