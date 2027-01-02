import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Calendar,
  Copy,
  Newspaper,
  Search,
  Share2,
  User,
  X,
} from 'lucide-react';
import { usePageSeo, useStore } from '../context/StoreContext';
import { buildBlogIndexSchema, buildBreadcrumbSchema, buildCanonicalUrl, toAbsoluteUrl } from '../utils/seo';
import { useLanguage } from '../context/LanguageContext';
import { SocialIcon } from '../components/SocialIcons';
import { buildWhatsAppUrl } from '../config/siteConfig';
import { simpleSmartTextMatch } from '../utils/smartSearch';
import { BLOG_CATEGORIES, type BlogCategory, type BlogPost } from '../types/commerce';
import { BeginnerGuideArticle } from '../components/BeginnerGuideArticle';
import { BEGINNER_GUIDE_SLUG } from '../config/builtInBlogPosts';

function formatBlogDate(iso: string, lang: 'en' | 'bn'): string {
  try {
    return new Date(iso).toLocaleDateString(lang === 'bn' ? 'bn-BD' : 'en-BD', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return iso.slice(0, 10);
  }
}

function estimateReadMinutes(text: string): number {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / 180));
}

function renderSafeArticleBody(content: string) {
  const blocks = content
    .split(/\n{2,}/)
    .map((b) => b.trim())
    .filter(Boolean);

  return blocks.map((block, idx) => {
    const lines = block.split('\n').map((l) => l.trim()).filter(Boolean);
    const isBulletList = lines.length > 1 && lines.every((l) => /^[-•*]\s+/.test(l));
    if (isBulletList) {
      return (
        <ul key={idx} className="list-disc pl-6 space-y-2 text-[#1F2937] leading-relaxed">
          {lines.map((line, li) => (
            <li key={li}>{line.replace(/^[-•*]\s+/, '')}</li>
          ))}
        </ul>
      );
    }
    if (lines.length > 1 && lines.slice(1).every((l) => /^[-•*]\s+/.test(l))) {
      return (
        <div key={idx} className="space-y-2.5">
          <p className="text-[#1F2937] leading-relaxed">{lines[0]}</p>
          <ul className="list-disc pl-6 space-y-1.5 text-[#1F2937] leading-relaxed">
            {lines.slice(1).map((line, li) => (
              <li key={li}>{line.replace(/^[-•*]\s+/, '')}</li>
            ))}
          </ul>
        </div>
      );
    }
    return (
      <p key={idx} className="text-[#1F2937] text-[15px] sm:text-base leading-[1.8]">
        {block}
      </p>
    );
  });
}

const BlogDetailView: React.FC<{ post: BlogPost; related: BlogPost[] }> = ({ post, related }) => {
  const { navigate, showToast } = useStore();
  const { lang, t } = useLanguage();
  const isBeginnerGuide = post.slug === BEGINNER_GUIDE_SLUG;
  usePageSeo(post.title, post.excerpt || `${post.title} — BazarMart BD`, {
    canonicalPath: `/blog/${post.slug || post.id}`,
    ogType: 'article',
    ogImage: post.coverImageUrl || undefined,
    ogImageAlt: post.title,
    twitterImageAlt: post.title,
    articleMeta: {
      publishedTime: post.createdAt,
      modifiedTime: post.updatedAt || post.createdAt,
      author: post.author || 'BazarMart BD',
      section: post.category,
    },
    robots: post.published ? 'index, follow' : 'noindex, nofollow',
    structuredData: [
      {
        '@context': 'https://schema.org',
        '@type': 'Article',
        headline: post.title,
        description: post.excerpt,
        author: { '@type': 'Organization', name: post.author || 'BazarMart BD' },
        publisher: {
          '@type': 'Organization',
          name: 'BazarMart BD',
          logo: { '@type': 'ImageObject', url: toAbsoluteUrl(undefined) },
        },
        datePublished: post.createdAt,
        dateModified: post.updatedAt || post.createdAt,
        mainEntityOfPage: buildCanonicalUrl(`/blog/${post.slug || post.id}`),
        ...(post.coverImageUrl ? { image: [toAbsoluteUrl(post.coverImageUrl)] } : {}),
      },
      ...(isBeginnerGuide
        ? [
            {
              '@context': 'https://schema.org',
              '@type': 'HowTo',
              name: 'How to Order on BazarMart BD (Full Cash on Delivery)',
              description: post.excerpt,
              step: [
                { '@type': 'HowToStep', name: 'Find a product', text: 'Browse 49 categories or search by name and review photos and specs.' },
                { '@type': 'HowToStep', name: 'Select variant and add to cart', text: 'Choose size, color, or edition and click Add to Cart or Buy Now.' },
                { '@type': 'HowToStep', name: 'Review cart and apply coupon', text: 'Adjust quantity and apply any active coupon code on the Cart page.' },
                { '@type': 'HowToStep', name: 'Enter delivery address', text: 'Fill in your name, mobile number, division, district, upazila, and full address.' },
                { '@type': 'HowToStep', name: 'Confirm Full COD order', text: 'Review the total bill with zero advance required and confirm your order to receive your Order Number and receipt.' },
              ],
            },
          ]
        : []),
      buildBreadcrumbSchema([
        { name: 'Home', path: '/' },
        { name: 'Blog', path: '/blog' },
        { name: post.title, path: `/blog/${post.slug || post.id}` },
      ]),
    ],
  });

  const shareUrl = typeof window !== 'undefined' ? window.location.href : '';
  const waShareUrl = buildWhatsAppUrl(`Check out this BazarMart BD article: ${post.title}\n${shareUrl}`);

  const handleCopyLink = () => {
    if (navigator.clipboard && shareUrl) {
      navigator.clipboard.writeText(shareUrl).catch(() => undefined);
    }
    showToast(lang === 'bn' ? 'আর্টিকেল লিংক কপি হয়েছে!' : 'Article link copied!', 'success');
  };

  return (
    <main className={`${isBeginnerGuide ? 'max-w-5xl' : 'max-w-4xl'} mx-auto px-4 lg:px-6 py-8 sm:py-10 space-y-8`}>
      <button
        type="button"
        onClick={() => navigate('/blog')}
        className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#007185] hover:text-[#131921] transition-colors"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>{t.blog.backToBlog}</span>
      </button>

      <article className="bg-white rounded-3xl border border-[#D5D9D9] overflow-hidden shadow-sm">
        {post.coverImageUrl && (
          <div className="aspect-[16/9] max-h-[440px] w-full bg-[#EEF2F6] overflow-hidden">
            <img
              src={post.coverImageUrl}
              alt={post.title}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
        )}

        <div className="p-6 sm:p-10 space-y-6">
          <div className="flex flex-wrap items-center gap-3 text-xs text-[#565959]">
            <span className="px-2.5 py-1 rounded-full bg-[#EFF6FF] text-[#1D4ED8] font-bold">
              {post.category}
            </span>
            <span className="inline-flex items-center gap-1">
              <Calendar className="w-3.5 h-3.5" />
              {formatBlogDate(post.createdAt, lang)}
            </span>
            <span className="inline-flex items-center gap-1">
              <User className="w-3.5 h-3.5" />
              {post.author}
            </span>
            <span className="inline-flex items-center gap-1">
              <BookOpen className="w-3.5 h-3.5" />
              {estimateReadMinutes(post.content)} {lang === 'bn' ? 'মিনিট পড়া' : 'min read'}
            </span>
          </div>

          <h1 className="font-display text-2xl sm:text-4xl font-extrabold text-[#0F1111] leading-tight">
            {post.title}
          </h1>

          <p className="text-base sm:text-lg text-[#4B5563] leading-relaxed border-l-4 border-[#FF9900] pl-4">
            {post.excerpt}
          </p>

          {isBeginnerGuide ? (
            <div className="pt-2">
              <BeginnerGuideArticle />
            </div>
          ) : (
            <div className="pt-2 space-y-5">{renderSafeArticleBody(post.content)}</div>
          )}

          <div className="pt-6 mt-6 border-t border-[#E5E7EB] flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs font-bold text-[#374151]">
              <Share2 className="w-4 h-4 text-[#007185]" />
              <span>{lang === 'bn' ? 'শেয়ার করুন' : 'Share this article'}</span>
            </div>
            <div className="flex items-center gap-2">
              <a
                href={waShareUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="h-9 px-3.5 rounded-lg bg-[#25D366] hover:bg-[#1EBE5B] text-white text-xs font-bold inline-flex items-center gap-1.5"
              >
                <SocialIcon id="whatsapp" className="w-3.5 h-3.5" />
                <span>{t.blog.shareWhatsapp}</span>
              </a>
              <button
                type="button"
                onClick={handleCopyLink}
                className="h-9 px-3.5 rounded-lg border border-[#D5D9D9] hover:bg-[#F3F4F6] text-xs font-bold text-[#0F1111] inline-flex items-center gap-1.5"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>{t.blog.copyLink}</span>
              </button>
            </div>
          </div>
        </div>
      </article>

      {related.length > 0 && (
        <section className="space-y-4">
          <h2 className="font-display text-xl font-extrabold text-[#0F1111]">{t.blog.relatedTitle}</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {related.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => navigate(`/blog/${item.slug}`)}
                className="group bg-white rounded-2xl border border-[#D5D9D9] hover:border-[#F3A847] overflow-hidden text-left transition-all hover:shadow-md flex flex-col"
              >
                {item.coverImageUrl && (
                  <div className="aspect-[16/9] bg-[#EEF2F6] overflow-hidden">
                    <img
                      src={item.coverImageUrl}
                      alt={item.title}
                      loading="lazy"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                  </div>
                )}
                <div className="p-4 space-y-1.5">
                  <span className="text-[11px] font-bold text-[#007185]">{item.category}</span>
                  <h3 className="font-display text-base font-bold text-[#0F1111] group-hover:text-[#007185] line-clamp-2">
                    {item.title}
                  </h3>
                  <p className="text-xs text-[#565959] line-clamp-2">{item.excerpt}</p>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}
    </main>
  );
};

export const BlogPage: React.FC<{ slug?: string }> = ({ slug }) => {
  const { blogPosts, navigate } = useStore();
  const { lang, t } = useLanguage();
  const [selectedCategory, setSelectedCategory] = useState<'All' | BlogCategory>('All');
  const [query, setQuery] = useState('');

  usePageSeo(
    t.blog.badge,
    t.blog.heroSubtitle,
    {
      canonicalPath: '/blog',
      robots: blogPosts.length > 0 ? 'index, follow' : 'noindex, follow',
      structuredData:
        blogPosts.length > 0
          ? [
              buildBlogIndexSchema(blogPosts),
              buildBreadcrumbSchema([
                { name: 'Home', path: '/' },
                { name: 'Blog', path: '/blog' },
              ]),
            ]
          : undefined,
    }
  );

  const activePost = useMemo(() => {
    if (!slug) return null;
    return blogPosts.find((p) => p.slug === slug || p.id === slug) || null;
  }, [blogPosts, slug]);

  const filteredPosts = useMemo(() => {
    const q = query.trim();
    return blogPosts.filter((p) => {
      if (selectedCategory !== 'All' && p.category !== selectedCategory) return false;
      if (!q) return true;
      return simpleSmartTextMatch(`${p.title} ${p.excerpt} ${p.category} ${p.content}`, q);
    });
  }, [blogPosts, selectedCategory, query]);

  if (slug) {
    if (!activePost) {
      return (
        <main className="max-w-3xl mx-auto px-4 py-16 text-center space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-[#EFF6FF] text-[#1D4ED8] flex items-center justify-center mx-auto">
            <Newspaper className="w-7 h-7" />
          </div>
          <h1 className="font-display text-2xl font-extrabold text-[#0F1111]">
            {lang === 'bn' ? 'আর্টিকেল পাওয়া যায়নি' : 'Article not found'}
          </h1>
          <p className="text-sm text-[#565959]">
            {lang === 'bn'
              ? 'এই আপডেটটি সরানো বা আনপাবলিশ করা হয়ে থাকতে পারে।'
              : 'This update may have been removed or unpublished.'}
          </p>
          <button
            type="button"
            onClick={() => navigate('/blog')}
            className="h-10 px-5 rounded-xl bg-[#FFD814] hover:bg-[#F7CA00] text-[#0F1111] text-sm font-bold"
          >
            {t.blog.backToBlog}
          </button>
        </main>
      );
    }
    const related = blogPosts.filter((p) => p.id !== activePost.id).slice(0, 2);
    return <BlogDetailView post={activePost} related={related} />;
  }

  const featuredPost = selectedCategory === 'All' && !query.trim()
    ? filteredPosts.find((p) => p.featured) || filteredPosts[0]
    : null;
  const gridPosts = featuredPost
    ? filteredPosts.filter((p) => p.id !== featuredPost.id)
    : filteredPosts;

  return (
    <main className="max-w-[1320px] mx-auto px-4 lg:px-6 py-8 sm:py-10 space-y-8">
      <div className="bg-gradient-to-br from-[#131921] via-[#1E2B3C] to-[#232F3E] text-white rounded-3xl p-6 sm:p-10 flex flex-col md:flex-row md:items-end justify-between gap-6">
        <div className="max-w-2xl space-y-2.5">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#FF9900] text-[#131921] text-[11px] font-extrabold uppercase tracking-wide">
            <Newspaper className="w-3.5 h-3.5" />
            <span>{t.blog.badge}</span>
          </span>
          <h1 className="font-display text-3xl sm:text-4xl font-extrabold leading-tight">
            {t.blog.heroTitle}
          </h1>
          <p className="text-sm sm:text-base text-[#CBD5E1]">
            {t.blog.heroSubtitle}
          </p>
        </div>

        <div className="w-full md:w-72 relative">
          <Search className="w-4 h-4 text-[#6B7280] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t.blog.searchPlaceholder}
            className="w-full h-11 pl-9 pr-9 rounded-xl bg-white text-[#0F1111] text-sm focus:ring-2 focus:ring-[#FF9900] focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label={lang === 'bn' ? 'সার্চ মুছুন' : 'Clear search'}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#6B7280] hover:text-[#0F1111] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Category Chips */}
      <div className="flex flex-wrap items-center gap-2">
        {(['All', ...BLOG_CATEGORIES] as const).map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setSelectedCategory(cat)}
            className={`h-9 px-4 rounded-full text-xs font-bold transition-all btn-press ${
              selectedCategory === cat
                ? 'bg-[#131921] text-white shadow-sm'
                : 'bg-white text-[#374151] border border-[#D5D9D9] hover:border-[#131921]'
            }`}
          >
            {cat === 'All' ? t.blog.all : cat}
          </button>
        ))}
      </div>

      {/* Featured Article */}
      {featuredPost && (
        <button
          type="button"
          onClick={() => navigate(`/blog/${featuredPost.slug}`)}
          className="group w-full bg-white rounded-3xl border border-[#D5D9D9] hover:border-[#F3A847] overflow-hidden shadow-sm hover:shadow-lg transition-all grid grid-cols-1 lg:grid-cols-12 text-left"
        >
          <div className="lg:col-span-7 aspect-[16/9] lg:aspect-auto lg:min-h-[320px] bg-[#EEF2F6] overflow-hidden">
            {featuredPost.coverImageUrl ? (
              <img
                src={featuredPost.coverImageUrl}
                alt={featuredPost.title}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-500"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-[#94A3B8]">
                <Newspaper className="w-12 h-12" />
              </div>
            )}
          </div>
          <div className="lg:col-span-5 p-6 sm:p-8 flex flex-col justify-center gap-3">
            <div className="flex items-center gap-2 text-xs">
              <span className="px-2.5 py-0.5 rounded bg-[#FFF7ED] text-[#B45309] font-extrabold uppercase tracking-wide">
                {t.blog.featured} · {featuredPost.category}
              </span>
              <span className="text-[#6B7280]">{formatBlogDate(featuredPost.createdAt, lang)}</span>
            </div>
            <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-[#0F1111] group-hover:text-[#007185] leading-snug transition-colors">
              {featuredPost.title}
            </h2>
            <p className="text-sm text-[#4B5563] leading-relaxed line-clamp-3">
              {featuredPost.excerpt}
            </p>
            <span className="inline-flex items-center gap-1.5 text-sm font-bold text-[#007185] pt-1">
              <span>{t.blog.readFull}</span>
            </span>
          </div>
        </button>
      )}

      {/* Articles Grid */}
      {filteredPosts.length === 0 ? (
        <div className="bg-white rounded-2xl border border-[#D5D9D9] p-12 text-center space-y-2">
          <p className="font-display text-lg font-bold text-[#0F1111]">{t.blog.noPosts}</p>
          <p className="text-sm text-[#565959]">
            {lang === 'bn'
              ? 'অন্য ক্যাটাগরি বা সার্চ শব্দ চেষ্টা করুন।'
              : 'Try a different category or search term.'}
          </p>
        </div>
      ) : (
        gridPosts.length > 0 && (
          <div
            className={
              gridPosts.length === 1
                ? 'grid grid-cols-1 max-w-2xl'
                : gridPosts.length === 2
                  ? 'grid grid-cols-1 sm:grid-cols-2 gap-5'
                  : 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5'
            }
          >
            {gridPosts.map((post) => (
              <button
                key={post.id}
                type="button"
                onClick={() => navigate(`/blog/${post.slug}`)}
                className="group bg-white rounded-2xl border border-[#D5D9D9] hover:border-[#F3A847] overflow-hidden shadow-sm hover:shadow-md transition-all text-left flex flex-col"
              >
                <div className="aspect-[16/10] bg-[#EEF2F6] overflow-hidden">
                  {post.coverImageUrl ? (
                    <img
                      src={post.coverImageUrl}
                      alt={post.title}
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-[#94A3B8]">
                      <Newspaper className="w-10 h-10" />
                    </div>
                  )}
                </div>
                <div className="p-5 flex-1 flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="font-bold text-[#007185] uppercase tracking-wide">
                      {post.category}
                    </span>
                    <span className="text-[#6B7280]">{formatBlogDate(post.createdAt, lang)}</span>
                  </div>
                  <h3 className="font-display text-lg font-extrabold text-[#0F1111] group-hover:text-[#007185] leading-snug line-clamp-2 transition-colors">
                    {post.title}
                  </h3>
                  <p className="text-xs sm:text-sm text-[#4B5563] line-clamp-3 flex-1">
                    {post.excerpt}
                  </p>
                  <span className="inline-flex items-center gap-1 text-xs font-bold text-[#007185] pt-1">
                    <span>{t.home.readArticle}</span>
                  </span>
                </div>
              </button>
            ))}
          </div>
        )
      )}
    </main>
  );
};
