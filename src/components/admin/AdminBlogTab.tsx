import React, { useState } from 'react';
import { ExternalLink, Newspaper, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { adminDeleteBlogPost, adminSaveBlogPost } from '../../utils/firestoreDb';
import { isValidImageUrl } from '../../utils/validation';
import { toCustomerSafeError } from '../../utils/authErrors';
import { useLanguage } from '../../context/LanguageContext';
import { ImageUploadButton } from './ImageUploadButton';
import { BLOG_CATEGORIES, type BlogCategory, type BlogPost } from '../../types/commerce';

interface AdminBlogTabProps {
  posts: BlogPost[];
  onRefresh: () => Promise<void>;
  showToast: (text: string, tone?: 'info' | 'success' | 'error') => void;
  onPreview: (slug: string) => void;
}

const EMPTY_FORM = {
  id: '' as string,
  title: '',
  category: 'Update' as BlogCategory,
  author: 'BazarMart BD Team',
  excerpt: '',
  content: '',
  coverImageUrl: '',
  published: true,
  featured: false,
};

export const AdminBlogTab: React.FC<AdminBlogTabProps> = ({
  posts,
  onRefresh,
  showToast,
  onPreview,
}) => {
  const { t, lang } = useLanguage();
  const [form, setForm] = useState(EMPTY_FORM);
  const [busy, setBusy] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [postSearch, setPostSearch] = useState('');
  const [postFilter, setPostFilter] = useState<'all' | 'published' | 'draft'>('all');

  const coverUrlValid = isValidImageUrl(form.coverImageUrl);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!coverUrlValid) {
      showToast(
        'Cover image must be an https:// URL or a bundled /assets/ or /src/assets/ path. Base64/data URLs are not allowed.',
        'error'
      );
      return;
    }
    setBusy(true);
    try {
      await adminSaveBlogPost({
        id: form.id || undefined,
        title: form.title,
        category: form.category,
        author: form.author,
        excerpt: form.excerpt,
        content: form.content,
        coverImageUrl: form.coverImageUrl.trim(),
        published: form.published,
        featured: form.featured,
      });
      showToast(form.id ? 'Article updated.' : 'Article published.', 'success');
      setForm(EMPTY_FORM);
      await onRefresh();
    } catch (err) {
      console.error('Failed to save blog post:', err);
      showToast(
        toCustomerSafeError(
          err,
          lang,
          'আর্টিকেল সংরক্ষণ করা যায়নি। অনুগ্রহ করে তথ্য যাচাই করুন।',
          'Failed to save article.'
        ),
        'error'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleEdit = (post: BlogPost) => {
    setForm({
      id: post.id,
      title: post.title,
      category: post.category,
      author: post.author,
      excerpt: post.excerpt,
      content: post.content,
      coverImageUrl: post.coverImageUrl,
      published: post.published,
      featured: post.featured,
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDelete = async (post: BlogPost) => {
    setBusy(true);
    try {
      await adminDeleteBlogPost(post.id);
      setConfirmDeleteId(null);
      showToast(lang === 'bn' ? 'আর্টিকেল মুছে ফেলা হয়েছে।' : 'Article deleted.', 'info');
      if (form.id === post.id) setForm(EMPTY_FORM);
      await onRefresh();
    } catch (err) {
      console.error('Failed to delete blog post:', err);
      showToast(
        toCustomerSafeError(
          err,
          lang,
          'আর্টিকেল মুছে ফেলা যায়নি।',
          'Could not delete article.'
        ),
        'error'
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <form
        onSubmit={handleSave}
        className="bg-white rounded-2xl border border-[#E2E8F0] p-6 space-y-4"
      >
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-lg font-bold text-[#0F172A] flex items-center gap-2">
            {form.id ? <Pencil className="w-4 h-4 text-[#1D4ED8]" /> : <Plus className="w-4 h-4 text-[#1D4ED8]" />}
            <span>
              {form.id
                ? lang === 'bn'
                  ? 'ব্লগ / আপডেট সম্পাদনা করুন'
                  : 'Edit Blog / Update Post'
                : lang === 'bn'
                ? 'নতুন ব্লগ / আপডেট লিখুন'
                : 'Write New Blog / Update Post'}
            </span>
          </h2>
          {form.id && (
            <button
              type="button"
              onClick={() => setForm(EMPTY_FORM)}
              className="text-xs font-semibold text-[#64748B] hover:text-[#0F172A]"
            >
              {t.common.cancel}
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-[#334155] mb-1">Post Title</label>
            <input
              required
              placeholder="e.g. New Winter Collection Now Live Across Bangladesh"
              value={form.title}
              onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
              className="w-full h-10 px-3 rounded-lg border border-[#CBD5E1]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#334155] mb-1">Category</label>
            <select
              value={form.category}
              onChange={(e) => setForm((f) => ({ ...f, category: e.target.value as BlogCategory }))}
              className="w-full h-10 px-3 rounded-lg border border-[#CBD5E1] bg-white"
            >
              {BLOG_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#334155] mb-1">Author</label>
            <input
              value={form.author}
              onChange={(e) => setForm((f) => ({ ...f, author: e.target.value }))}
              className="w-full h-10 px-3 rounded-lg border border-[#CBD5E1]"
            />
          </div>

          <div className="sm:col-span-2 space-y-2">
            <label className="block text-xs font-semibold text-[#334155]">
              Cover Image URL (HTTPS or bundled /assets/ or /src/assets/ path)
            </label>
            <div className="flex flex-wrap gap-2 items-center">
              <input
                placeholder="https://images.example.com/cover.jpg or /src/assets/..."
                value={form.coverImageUrl}
                onChange={(e) => setForm((f) => ({ ...f, coverImageUrl: e.target.value }))}
                className={`flex-1 min-w-[200px] h-10 px-3 rounded-lg border ${
                  coverUrlValid ? 'border-[#CBD5E1]' : 'border-red-400 bg-red-50'
                }`}
              />
              <ImageUploadButton
                folder="blog"
                onUploaded={(url) => setForm((f) => ({ ...f, coverImageUrl: url }))}
                onError={(msg) => showToast(msg, 'error')}
              />
            </div>
            {!coverUrlValid && (
              <p className="text-[11px] font-semibold text-red-600">
                Only https:// URLs or bundled /assets/ and /src/assets/ paths are allowed (no base64/data URLs or http://).
              </p>
            )}
            <p className="text-[11px] text-[#64748B]">
              {lang === 'bn'
                ? 'সরাসরি আপলোডের জন্য Cloudflare R2 (অথবা Cloudinary/ImgBB) ব্যবহার করুন অথবা HTTPS লিংক পেস্ট করুন।'
                : 'Use direct upload (Cloudflare R2, Cloudinary, or ImgBB) or paste an external HTTPS image / bundled asset path.'}
            </p>
            {form.coverImageUrl && coverUrlValid && (
              <div className="w-48 aspect-[16/9] rounded-xl overflow-hidden border border-[#E2E8F0] bg-[#F1F5F9]">
                <img
                  src={form.coverImageUrl}
                  alt="Cover preview"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
            )}
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-[#334155] mb-1">Short Excerpt</label>
            <input
              placeholder="1–2 sentence preview shown on cards"
              value={form.excerpt}
              onChange={(e) => setForm((f) => ({ ...f, excerpt: e.target.value }))}
              className="w-full h-10 px-3 rounded-lg border border-[#CBD5E1]"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-[#334155] mb-1">
              Full Article Body (Use blank lines for paragraphs, start lines with &quot;- &quot; for bullets)
            </label>
            <textarea
              required
              rows={6}
              placeholder="Write your full article, update, or announcement here..."
              value={form.content}
              onChange={(e) => setForm((f) => ({ ...f, content: e.target.value }))}
              className="w-full p-3 rounded-lg border border-[#CBD5E1] leading-relaxed"
            />
          </div>

          <div className="sm:col-span-2 flex flex-wrap items-center gap-5 pt-1">
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#334155] cursor-pointer">
              <input
                type="checkbox"
                checked={form.published}
                onChange={(e) => setForm((f) => ({ ...f, published: e.target.checked }))}
                className="w-4 h-4 rounded accent-[#1D4ED8]"
              />
              <span>Published (visible on website)</span>
            </label>
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#334155] cursor-pointer">
              <input
                type="checkbox"
                checked={form.featured}
                onChange={(e) => setForm((f) => ({ ...f, featured: e.target.checked }))}
                className="w-4 h-4 rounded accent-[#FF9900]"
              />
              <span>Featured at top of Blog page</span>
            </label>
          </div>
        </div>

        <button
          type="submit"
          disabled={busy || !coverUrlValid}
          className="h-10 px-5 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-sm font-semibold disabled:opacity-60"
        >
          {busy
            ? t.common.saving
            : form.id
            ? t.common.save
            : lang === 'bn'
            ? 'আর্টিকেল প্রকাশ করুন'
            : 'Publish Article'}
        </button>
      </form>

      <div className="bg-white rounded-2xl border border-[#E2E8F0] p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="font-display text-base font-bold text-[#0F172A] flex items-center gap-2">
            <Newspaper className="w-4 h-4 text-[#1D4ED8]" />
            <span>{lang === 'bn' ? `সকল পোস্ট (${posts.length})` : `All Posts (${posts.length})`}</span>
          </h3>
          {posts.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[#94A3B8] absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  value={postSearch}
                  onChange={(e) => setPostSearch(e.target.value)}
                  placeholder={lang === 'bn' ? 'পোস্ট খুঁজুন...' : 'Search posts...'}
                  className="h-8 pl-8 pr-3 rounded-lg border border-[#CBD5E1] text-xs w-44"
                />
              </div>
              <select
                value={postFilter}
                onChange={(e) => setPostFilter(e.target.value as 'all' | 'published' | 'draft')}
                className="h-8 px-2.5 rounded-lg border border-[#CBD5E1] text-xs bg-white"
              >
                <option value="all">{lang === 'bn' ? 'সবগুলো' : 'All'}</option>
                <option value="published">{lang === 'bn' ? 'প্রকাশিত' : 'Published'}</option>
                <option value="draft">{lang === 'bn' ? 'ড্রাফট' : 'Draft'}</option>
              </select>
            </div>
          )}
        </div>
        {posts.length === 0 ? (
          <p className="text-sm text-[#64748B]">
            {lang === 'bn' ? 'ফায়ারস্টোরে এখনও কোনো ব্লগ পোস্ট নেই।' : 'No blog posts in Firestore yet.'}
          </p>
        ) : (
          <div className="divide-y divide-[#F1F5F9]">
            {posts
              .filter((post) => {
                if (postFilter === 'published' && !post.published) return false;
                if (postFilter === 'draft' && post.published) return false;
                const q = postSearch.trim().toLowerCase();
                if (!q) return true;
                return (
                  post.title.toLowerCase().includes(q) ||
                  post.category.toLowerCase().includes(q) ||
                  post.author.toLowerCase().includes(q)
                );
              })
              .map((post) => (
              <div key={post.id} className="py-3.5 flex flex-col sm:flex-row sm:items-center gap-4">
                <div className="w-24 aspect-[16/10] rounded-lg overflow-hidden bg-[#F1F5F9] shrink-0">
                  {post.coverImageUrl ? (
                    <img
                      src={post.coverImageUrl}
                      alt={post.title}
                      loading="lazy"
                      decoding="async"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-[#94A3B8]">
                      <Newspaper className="w-5 h-5" />
                    </div>
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-semibold text-sm text-[#0F172A] truncate">{post.title}</p>
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                        post.published ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'
                      }`}
                    >
                      {post.published
                        ? lang === 'bn'
                          ? 'প্রকাশিত'
                          : 'Published'
                        : lang === 'bn'
                          ? 'ড্রাফট'
                          : 'Draft'}
                    </span>
                    {post.featured && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">
                        Featured
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[#64748B] mt-0.5">
                    {post.category} · {post.author} · {post.createdAt.slice(0, 10)}
                  </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {post.published && (
                    <button
                      type="button"
                      onClick={() => onPreview(post.slug)}
                      title="Open live article"
                      className="h-8 px-2.5 rounded-lg border border-[#CBD5E1] text-xs font-semibold text-[#0F172A] inline-flex items-center gap-1"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>View</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleEdit(post)}
                    aria-label={`Edit ${post.title}`}
                    className="h-8 w-8 rounded-lg border border-[#CBD5E1] flex items-center justify-center text-[#1D4ED8] hover:bg-[#EFF6FF]"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  {confirmDeleteId === post.id ? (
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleDelete(post)}
                        className="h-8 px-2.5 rounded-lg bg-[#DC2626] hover:bg-[#B91C1C] text-white text-xs font-bold disabled:opacity-50"
                      >
                        {t.common.confirmDelete}
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => setConfirmDeleteId(null)}
                        className="h-8 px-2.5 rounded-lg border border-[#CBD5E1] bg-white text-xs font-semibold text-[#334155]"
                      >
                        {t.common.cancel}
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => setConfirmDeleteId(post.id)}
                      aria-label={`Delete ${post.title}`}
                      className="h-8 w-8 rounded-lg text-[#DC2626] hover:bg-red-50 flex items-center justify-center disabled:opacity-50"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
