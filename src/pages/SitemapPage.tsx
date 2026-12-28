import React, { useMemo, useState } from 'react';
import {
  Check,
  ChevronRight,
  Copy,
  ExternalLink,
  FileCode2,
  FileText,
  FolderTree,
  Home,
  LayoutGrid,
  Package,
  Search,
  ShieldCheck,
} from 'lucide-react';
import { usePageSeo, useStore } from '../context/StoreContext';
import { useLanguage } from '../context/LanguageContext';
import { buildBreadcrumbSchema } from '../utils/seo';
import { formatBDT } from '../utils/commerce';
import { SITE_CONFIG } from '../config/siteConfig';

interface SitemapLinkItem {
  label: string;
  to: string;
  meta?: string;
}

export const SitemapPage: React.FC = () => {
  const { products, categories, blogPosts, navigate } = useStore();
  const { lang } = useLanguage();
  const [query, setQuery] = useState('');
  const [copied, setCopied] = useState(false);

  usePageSeo(
    'HTML Sitemap',
    'Browse the complete BazarMart BD directory — all pages, shopping categories, active products, guides, policies, and XML sitemap.',
    {
      canonicalPath: '/sitemap',
      structuredData: buildBreadcrumbSchema([
        { name: 'Home', path: '/' },
        { name: 'Sitemap', path: '/sitemap' },
      ]),
    }
  );

  const xmlSitemapUrl = `${SITE_CONFIG.domain}/sitemap.xml`;

  const mainPages: SitemapLinkItem[] = useMemo(
    () => [
      { label: lang === 'bn' ? 'হোম পেজ' : 'Home', to: '/' },
      { label: lang === 'bn' ? 'সকল ক্যাটাগরি' : 'All Categories', to: '/categories' },
      { label: lang === 'bn' ? 'আজকের অফার ও ডিলস' : "Deals & Campaigns", to: '/deals' },
      { label: lang === 'bn' ? 'কালেকশনস' : 'Collections', to: '/collections' },
      { label: lang === 'bn' ? 'পণ্য সার্চ' : 'Search Products', to: '/search' },
      { label: lang === 'bn' ? 'অর্ডার ট্র্যাক করুন' : 'Track Your Order', to: '/track-order' },
      { label: lang === 'bn' ? 'উইশলিস্ট' : 'Wishlist', to: '/wishlist' },
      { label: lang === 'bn' ? 'শপিং কার্ট' : 'Shopping Cart', to: '/cart' },
      { label: lang === 'bn' ? 'চেকআউট' : 'Checkout', to: '/checkout' },
      { label: lang === 'bn' ? 'যোগাযোগ করুন' : 'Contact Us', to: '/contact' },
      { label: lang === 'bn' ? 'ব্লগ ও আপডেটস' : 'Blog & Updates', to: '/blog' },
    ],
    [lang]
  );

  const policyPages: SitemapLinkItem[] = useMemo(
    () => [
      { label: lang === 'bn' ? 'আমাদের সম্পর্কে' : 'About BazarMart BD', to: '/about' },
      { label: lang === 'bn' ? 'সাধারণ জিজ্ঞাসা (FAQ)' : 'Frequently Asked Questions (FAQ)', to: '/faq' },
      { label: lang === 'bn' ? 'ডেলিভারি ও শিপিং নীতিমালা' : 'Shipping & Delivery Policy', to: '/shipping-policy' },
      { label: lang === 'bn' ? 'রিটার্ন ও রিফান্ড নীতিমালা' : 'Return & Refund Policy', to: '/return-policy' },
      { label: lang === 'bn' ? 'প্রাইভেসি পলিসি' : 'Privacy Policy', to: '/privacy-policy' },
      { label: lang === 'bn' ? 'শর্তাবলী' : 'Terms & Conditions', to: '/terms' },
      { label: lang === 'bn' ? 'কুকি পলিসি' : 'Cookie Policy', to: '/cookie-policy' },
    ],
    [lang]
  );

  const activeCategories = useMemo(
    () =>
      categories
        .filter((c) => !c.isArchived && c.slug !== 'ebooks')
        .sort((a, b) => (a.displayOrder ?? 999) - (b.displayOrder ?? 999) || a.name.localeCompare(b.name)),
    [categories]
  );

  const activeProducts = useMemo(
    () =>
      products
        .filter((p) => !p.isArchived && p.status !== 'draft')
        .sort((a, b) => a.name.localeCompare(b.name)),
    [products]
  );

  const publishedPosts = useMemo(
    () => blogPosts.filter((b) => b.published !== false),
    [blogPosts]
  );

  const q = query.trim().toLowerCase();
  const matchText = (text: string) => !q || text.toLowerCase().includes(q);

  const filteredMainPages = mainPages.filter((i) => matchText(i.label) || matchText(i.to));
  const filteredPolicyPages = policyPages.filter((i) => matchText(i.label) || matchText(i.to));
  const filteredCategories = activeCategories.filter(
    (c) =>
      matchText(c.name) ||
      matchText(c.nameBn || '') ||
      matchText(c.slug) ||
      matchText(c.parentGroup || '') ||
      matchText(c.parentGroupBn || '')
  );
  const filteredProducts = activeProducts.filter(
    (p) => matchText(p.name) || matchText(p.slug) || matchText(p.categoryName || '')
  );
  const filteredPosts = publishedPosts.filter(
    (b) => matchText(b.title) || matchText(b.slug)
  );

  const go = (to: string) => (e: React.MouseEvent<HTMLAnchorElement>) => {
    e.preventDefault();
    navigate(to);
  };

  const handleCopyXml = async () => {
    try {
      await navigator.clipboard.writeText(xmlSitemapUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const totalMatches =
    filteredMainPages.length +
    filteredPolicyPages.length +
    filteredCategories.length +
    filteredProducts.length +
    filteredPosts.length;

  return (
    <main className="max-w-[1280px] mx-auto px-4 lg:px-6 py-8 sm:py-10 space-y-6">
      {/* Breadcrumb */}
      <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs text-[#526277]">
        <a href="/" onClick={go('/')} className="hover:text-[#0B5FD7] inline-flex items-center gap-1">
          <Home className="w-3.5 h-3.5" />
          <span>{lang === 'bn' ? 'হোম' : 'Home'}</span>
        </a>
        <ChevronRight className="w-3.5 h-3.5 text-[#94A3B8]" />
        <span className="font-semibold text-[#0B192C]">
          {lang === 'bn' ? 'সাইটম্যাপ' : 'Sitemap'}
        </span>
      </nav>

      {/* Hero Header */}
      <section className="bg-bm-sapphire text-white rounded-2xl p-6 sm:p-8 shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#FFD24C]">
              <FolderTree className="w-4 h-4" />
              <span>{lang === 'bn' ? 'সম্পূর্ণ ওয়েবসাইট ডিরেক্টরি' : 'Complete Website Directory'}</span>
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight">
              {lang === 'bn' ? 'BazarMart BD সাইটম্যাপ' : 'BazarMart BD Sitemap'}
            </h1>
            <p className="text-sm text-[#CBD5E1] leading-relaxed">
              {lang === 'bn'
                ? 'আমাদের ওয়েবসাইটের সকল পেজ, ক্যাটাগরি, পণ্য ও নীতিমালার সরাসরি লিংক এখানে সাজানো আছে—কাস্টমার এবং সার্চ ইঞ্জিন উভয়ের জন্যই সহজ নেভিগেশন।'
                : 'Quickly browse every page, shopping category, product, guide, and policy across BazarMart BD—built for both customers and search engines.'}
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-2 gap-2.5 shrink-0">
            {[
              { label: lang === 'bn' ? 'মূল পেজ' : 'Pages', value: mainPages.length + policyPages.length },
              { label: lang === 'bn' ? 'ক্যাটাগরি' : 'Categories', value: activeCategories.length },
              { label: lang === 'bn' ? 'পণ্য' : 'Products', value: activeProducts.length },
              { label: lang === 'bn' ? 'ব্লগ' : 'Articles', value: publishedPosts.length },
            ].map((stat) => (
              <div
                key={stat.label}
                className="rounded-xl bg-white/10 border border-white/15 px-4 py-2.5 text-center"
              >
                <div className="font-display text-xl font-extrabold text-[#FFD24C] tabular-nums">
                  {stat.value}
                </div>
                <div className="text-[11px] font-semibold text-[#E2E8F0]">{stat.label}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Quick Filter */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] p-4 shadow-sm flex flex-col sm:flex-row sm:items-center gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              lang === 'bn'
                ? 'পেজ, ক্যাটাগরি বা পণ্য খুঁজুন...'
                : 'Filter pages, categories, or products...'
            }
            className="w-full h-11 pl-10 pr-4 rounded-xl border border-[#CBD5E1] text-sm text-[#0B192C] placeholder:text-[#64748B] focus:border-[#0B5FD7] focus:outline-none"
          />
        </div>
        {q && (
          <button
            type="button"
            onClick={() => setQuery('')}
            className="h-11 px-4 rounded-xl bg-[#F1F5F9] hover:bg-[#E2E8F0] text-xs font-bold text-[#334155] transition-colors cursor-pointer shrink-0"
          >
            {lang === 'bn' ? 'রিসেট করুন' : 'Clear Filter'}
          </button>
        )}
      </div>

      {totalMatches === 0 && (
        <div className="bg-white rounded-2xl border border-[#E2E8F0] p-8 text-center text-sm text-[#526277]">
          {lang === 'bn'
            ? `“${query}” এর সাথে মিলে এমন কোনো লিংক পাওয়া যায়নি।`
            : `No sitemap links matched “${query}”.`}
        </div>
      )}

      {/* Main Pages & Policies Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {filteredMainPages.length > 0 && (
          <section className="bg-white rounded-2xl border border-[#E2E8F0] p-5 sm:p-6 shadow-sm space-y-4">
            <div className="flex items-center gap-2.5 pb-3 border-b border-[#E2E8F0]">
              <div className="w-9 h-9 rounded-lg bg-[#EFF6FF] text-[#0B5FD7] flex items-center justify-center shrink-0">
                <LayoutGrid className="w-4 h-4" />
              </div>
              <div>
                <h2 className="font-display text-base font-extrabold text-[#0B192C]">
                  {lang === 'bn' ? 'প্রধান পেজসমূহ' : 'Main Store Pages'}
                </h2>
                <p className="text-xs text-[#64748B]">
                  {filteredMainPages.length} {lang === 'bn' ? 'টি লিংক' : 'links'}
                </p>
              </div>
            </div>
            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {filteredMainPages.map((item) => (
                <li key={item.to}>
                  <a
                    href={item.to}
                    onClick={go(item.to)}
                    className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl bg-[#F8FAFC] hover:bg-[#EFF6FF] border border-transparent hover:border-[#BFDBFE] text-sm font-semibold text-[#1E293B] hover:text-[#0B5FD7] transition-colors"
                  >
                    <span className="truncate">{item.label}</span>
                    <ChevronRight className="w-4 h-4 text-[#94A3B8] shrink-0" />
                  </a>
                </li>
              ))}
            </ul>
          </section>
        )}

        {filteredPolicyPages.length > 0 && (
          <section className="bg-white rounded-2xl border border-[#E2E8F0] p-5 sm:p-6 shadow-sm space-y-4">
            <div className="flex items-center gap-2.5 pb-3 border-b border-[#E2E8F0]">
              <div className="w-9 h-9 rounded-lg bg-[#ECFDF5] text-[#047857] flex items-center justify-center shrink-0">
                <ShieldCheck className="w-4 h-4" />
              </div>
              <div>
                <h2 className="font-display text-base font-extrabold text-[#0B192C]">
                  {lang === 'bn' ? 'নীতিমালা ও তথ্য' : 'Policies & Information'}
                </h2>
                <p className="text-xs text-[#64748B]">
                  {filteredPolicyPages.length} {lang === 'bn' ? 'টি পেজ' : 'pages'}
                </p>
              </div>
            </div>
            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {filteredPolicyPages.map((item) => (
                <li key={item.to}>
                  <a
                    href={item.to}
                    onClick={go(item.to)}
                    className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl bg-[#F8FAFC] hover:bg-[#ECFDF5] border border-transparent hover:border-[#A7F3D0] text-sm font-semibold text-[#1E293B] hover:text-[#047857] transition-colors"
                  >
                    <span className="truncate">{item.label}</span>
                    <ChevronRight className="w-4 h-4 text-[#94A3B8] shrink-0" />
                  </a>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>

      {/* Categories Directory */}
      {filteredCategories.length > 0 && (
        <section className="bg-white rounded-2xl border border-[#E2E8F0] p-5 sm:p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between gap-3 pb-3 border-b border-[#E2E8F0]">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-lg bg-[#FFF7ED] text-[#C2410C] flex items-center justify-center shrink-0">
                <FolderTree className="w-4 h-4" />
              </div>
              <div>
                <h2 className="font-display text-base font-extrabold text-[#0B192C]">
                  {lang === 'bn' ? 'সকল শপিং ক্যাটাগরি' : 'All Shopping Categories'}
                </h2>
                <p className="text-xs text-[#64748B]">
                  {filteredCategories.length} {lang === 'bn' ? 'টি ক্যাটাগরি' : 'categories'}
                </p>
              </div>
            </div>
            <a
              href="/categories"
              onClick={go('/categories')}
              className="text-xs font-bold text-[#0B5FD7] hover:underline shrink-0"
            >
              {lang === 'bn' ? 'ছবিসহ দেখুন →' : 'Visual view →'}
            </a>
          </div>
          <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {filteredCategories.map((cat) => (
              <li key={cat.id}>
                <a
                  href={`/category/${cat.slug}`}
                  onClick={go(`/category/${cat.slug}`)}
                  className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl bg-[#F8FAFC] hover:bg-[#EFF6FF] border border-transparent hover:border-[#BFDBFE] text-sm font-medium text-[#1E293B] hover:text-[#0B5FD7] transition-colors"
                >
                  <span className="truncate">{lang === 'bn' && cat.nameBn ? cat.nameBn : cat.name}</span>
                  <span className="text-xs font-mono text-[#64748B] shrink-0">/{cat.slug}</span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Active Products */}
      {filteredProducts.length > 0 && (
        <section className="bg-white rounded-2xl border border-[#E2E8F0] p-5 sm:p-6 shadow-sm space-y-4">
          <div className="flex items-center gap-2.5 pb-3 border-b border-[#E2E8F0]">
            <div className="w-9 h-9 rounded-lg bg-[#FEF3C7] text-[#B45309] flex items-center justify-center shrink-0">
              <Package className="w-4 h-4" />
            </div>
            <div>
              <h2 className="font-display text-base font-extrabold text-[#0B192C]">
                {lang === 'bn' ? 'উপলব্ধ পণ্যসমূহ' : 'Available Products'}
              </h2>
              <p className="text-xs text-[#64748B]">
                {filteredProducts.length} {lang === 'bn' ? 'টি পণ্য' : 'products'}
              </p>
            </div>
          </div>
          <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {filteredProducts.map((p) => (
              <li key={p.id}>
                <a
                  href={`/product/${p.slug}`}
                  onClick={go(`/product/${p.slug}`)}
                  className="flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl bg-[#F8FAFC] hover:bg-[#FFFBEB] border border-transparent hover:border-[#FDE68A] text-sm text-[#1E293B] hover:text-[#92400E] transition-colors"
                >
                  <span className="truncate font-medium">{p.name}</span>
                  <span className="text-xs font-bold text-[#C81E3A] tabular-nums shrink-0">
                    {formatBDT(p.sellingPrice)}
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Blog Posts */}
      {filteredPosts.length > 0 && (
        <section className="bg-white rounded-2xl border border-[#E2E8F0] p-5 sm:p-6 shadow-sm space-y-4">
          <div className="flex items-center gap-2.5 pb-3 border-b border-[#E2E8F0]">
            <div className="w-9 h-9 rounded-lg bg-[#F5F3FF] text-[#6D28D9] flex items-center justify-center shrink-0">
              <FileText className="w-4 h-4" />
            </div>
            <div>
              <h2 className="font-display text-base font-extrabold text-[#0B192C]">
                {lang === 'bn' ? 'ব্লগ ও আপডেটস' : 'Blog & Updates'}
              </h2>
              <p className="text-xs text-[#64748B]">
                {filteredPosts.length} {lang === 'bn' ? 'টি আর্টিকেল' : 'articles'}
              </p>
            </div>
          </div>
          <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {filteredPosts.map((post) => (
              <li key={post.id}>
                <a
                  href={`/blog/${post.slug}`}
                  onClick={go(`/blog/${post.slug}`)}
                  className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl bg-[#F8FAFC] hover:bg-[#F5F3FF] border border-transparent hover:border-[#DDD6FE] text-sm font-medium text-[#1E293B] hover:text-[#6D28D9] transition-colors"
                >
                  <span className="truncate">{post.title}</span>
                  <ChevronRight className="w-4 h-4 text-[#94A3B8] shrink-0" />
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* XML Sitemap for Google Search Console */}
      <section className="bg-[#F8FAFC] rounded-2xl border border-[#CBD5E1] p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#07162E] text-[#FFD24C] flex items-center justify-center shrink-0">
            <FileCode2 className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <h2 className="font-display text-base font-extrabold text-[#0B192C]">
              {lang === 'bn'
                ? 'সার্চ ইঞ্জিনের জন্য XML সাইটম্যাপ (Google Search Console)'
                : 'XML Sitemap for Search Engines (Google Search Console)'}
            </h2>
            <p className="text-xs text-[#475569] leading-relaxed">
              {lang === 'bn'
                ? 'Google Search Console-এর Sitemaps বক্সে শুধু “sitemap.xml” লিখে Submit করুন—এতে স্বয়ংক্রিয়ভাবে সব পাবলিক পেজ, ক্যাটাগরি ও পণ্য ইনডেক্স হবে।'
                : 'Submit “sitemap.xml” inside Google Search Console → Sitemaps so Google automatically crawls all public pages, categories, and active products.'}
            </p>
            <p className="font-mono text-xs font-semibold text-[#0B5FD7] break-all">
              {xmlSitemapUrl}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void handleCopyXml()}
            className="h-10 px-4 rounded-xl bg-white hover:bg-[#EFF6FF] border border-[#CBD5E1] text-xs font-bold text-[#0B192C] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            {copied ? <Check className="w-4 h-4 text-[#047857]" /> : <Copy className="w-4 h-4" />}
            <span>{copied ? (lang === 'bn' ? 'কপি হয়েছে' : 'Copied') : (lang === 'bn' ? 'লিংক কপি' : 'Copy URL')}</span>
          </button>
          <a
            href="/sitemap.xml"
            target="_blank"
            rel="noopener noreferrer"
            className="h-10 px-4 rounded-xl btn-bm-cobalt text-xs font-bold inline-flex items-center gap-1.5 transition-all"
          >
            <span>{lang === 'bn' ? 'sitemap.xml খুলুন' : 'Open sitemap.xml'}</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      </section>
    </main>
  );
};
