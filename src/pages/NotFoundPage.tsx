import React from 'react';
import { ArrowLeft, Compass, Home, Search } from 'lucide-react';
import { usePageSeo, useStore } from '../context/StoreContext';
import { useLanguage } from '../context/LanguageContext';

export const NotFoundPage: React.FC = () => {
  const { navigate } = useStore();
  const { lang } = useLanguage();

  usePageSeo(
    lang === 'bn' ? 'পৃষ্ঠা পাওয়া যায়নি (404)' : 'Page Not Found (404)',
    'The page you requested could not be found on BazarMart BD.',
    { robots: 'noindex, nofollow' }
  );

  return (
    <main className="max-w-[1440px] mx-auto px-4 lg:px-6 py-16 sm:py-24">
      <div className="max-w-xl mx-auto bg-white rounded-2xl border border-[#D5D9D9] shadow-sm p-8 sm:p-10 text-center animate-fade-up">
        <div className="w-16 h-16 mx-auto mb-5 rounded-2xl bg-[#FFF7ED] text-[#B45309] flex items-center justify-center">
          <Compass className="w-8 h-8" strokeWidth={1.75} />
        </div>
        <p className="text-sm font-bold text-[#007185] tabular-nums mb-1">404</p>
        <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[#0F1111] tracking-tight text-balance">
          {lang === 'bn' ? 'দুঃখিত, এই পৃষ্ঠাটি পাওয়া যায়নি' : 'Sorry, we could not find that page'}
        </h1>
        <p className="mt-3 text-sm sm:text-base text-[#565959] leading-relaxed">
          {lang === 'bn'
            ? 'আপনি যে লিংকটি খুলেছেন সেটি সরানো হয়ে থাকতে পারে অথবা ঠিকানাটি ভুল হতে পারে।'
            : 'The link you followed may be outdated, moved, or mistyped.'}
        </p>

        <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => navigate('/')}
            className="h-11 px-5 rounded-lg bg-[#FFD814] hover:bg-[#F7CA00] text-[#0F1111] border border-[#FCD200] text-sm font-bold inline-flex items-center gap-2 shadow-sm whitespace-nowrap btn-press cursor-pointer"
          >
            <Home className="w-4 h-4 shrink-0" />
            <span>{lang === 'bn' ? 'হোমপেজে যান' : 'Go to Home'}</span>
          </button>
          <button
            type="button"
            onClick={() => navigate('/categories')}
            className="h-11 px-5 rounded-lg bg-[#232F3E] hover:bg-[#131921] text-white text-sm font-semibold inline-flex items-center gap-2 shadow-sm whitespace-nowrap btn-press cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4 shrink-0" />
            <span>{lang === 'bn' ? 'সব ক্যাটাগরি' : 'All Categories'}</span>
          </button>
          <button
            type="button"
            onClick={() => navigate('/search')}
            className="h-11 px-5 rounded-lg border border-[#D5D9D9] hover:border-[#131921] hover:bg-[#F3F4F6] text-[#0F1111] text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap btn-press cursor-pointer"
          >
            <Search className="w-4 h-4 shrink-0" />
            <span>{lang === 'bn' ? 'পণ্য খুঁজুন' : 'Search Products'}</span>
          </button>
        </div>
      </div>
    </main>
  );
};
