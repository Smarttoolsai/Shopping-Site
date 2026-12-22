import React, { useState } from 'react';
import { ExternalLink, Newspaper, Pencil, Plus, Trash2, Upload } from 'lucide-react';
import { apiRequest } from '../../utils/api';
import { BLOG_CATEGORIES, type BlogCategory, type BlogPost } from '../../types/commerce';

interface AdminBlogTabProps {
  adminToken: string;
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
  adminToken,
  posts,
  onRefresh,
  showToast,
  onPreview,
}) => {
  const [form, setForm] = useState(EMPTY_FORM);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      showToast('Please choose an image smaller than 2 MB.', 'error');
      return;
    }
    setUploading(true);
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const res = await apiRequest<{ url: string }>(
          '/api/admin/upload-image',
          { method: 'POST', body: JSON.stringify({ dataUrl: String(reader.result || '') }) },
          adminToken
        );
        setForm((f) => ({ ...f, coverImageUrl: res.url }));
        showToast('Cover image uploaded.', 'success');
      } catch (err) {
        const msg =
          err && typeof err === 'object' && 'message' in err
            ? String((err as { message: string }).message)
            : 'Image upload failed.';
        showToast(msg, 'error');
      } finally {
        setUploading(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const payload = {
        title: form.title,
        category: form.category,
        author: form.author,
        excerpt: form.excerpt,
        content: form.content,
        coverImageUrl: form.coverImageUrl,
        published: form.published,
        featured: form.featured,
      };
      if (form.id) {
        await apiRequest(`/api/admin/blog/${form.id}`, { method: 'PUT', body: JSON.stringify(payload) }, adminToken);
        showToast('Article updated.', 'success');
      } else {
        await apiRequest('/api/admin/blog', { method: 'POST', body: JSON.stringify(payload) }, adminToken);
        showToast('Article published.', 'success');
      }
      setForm(EMPTY_FORM);
      await onRefresh();
    } catch (err) {
      const msg =
        err && typeof err === 'object' && 'message' in err
          ? String((err as { message: string }).message)
          : 'Failed to save article.';
      showToast(msg, 'error');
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
    try {
      await apiRequest(`/api/admin/blog/${post.id}`, { method: 'DELETE' }, adminToken);
      showToast('Article deleted.', 'info');
      if (form.id === post.id) setForm(EMPTY_FORM);
      await onRefresh();
    } catch {
      showToast('Could not delete article.', 'error');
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
            <span>{form.id ? 'Edit Blog / Update Post' : 'Write New Blog / Update Post'}</span>
          </h2>
          {form.id && (
            <button
              type="button"
              onClick={() => setForm(EMPTY_FORM)}
              className="text-xs font-semibold text-[#64748B] hover:text-[#0F172A]"
            >
              Cancel Edit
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
              Cover Image (Paste URL or Upload PNG/JPG/WebP)
            </label>
            <div className="flex flex-wrap gap-2">
              <input
                placeholder="https://... or /api/uploads/..."
                value={form.coverImageUrl}
                onChange={(e) => setForm((f) => ({ ...f, coverImageUrl: e.target.value }))}
                className="flex-1 min-w-[200px] h-10 px-3 rounded-lg border border-[#CBD5E1]"
              />
              <label className="h-10 px-4 rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] hover:bg-[#EFF6FF] text-xs font-bold text-[#0F172A] inline-flex items-center gap-1.5 cursor-pointer shrink-0">
                <Upload className="w-3.5 h-3.5" />
                <span>{uploading ? 'Uploading...' : 'Upload Photo'}</span>
                <input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={handleImageUpload} />
              </label>
            </div>
            {form.coverImageUrl && (
              <div className="w-48 aspect-[16/9] rounded-xl overflow-hidden border border-[#E2E8F0] bg-[#F1F5F9]">
                <img src={form.coverImageUrl} alt="Cover preview" className="w-full h-full object-cover" />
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
          disabled={busy || uploading}
          className="h-10 px-5 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-sm font-semibold disabled:opacity-60"
        >
          {form.id ? 'Save Changes' : 'Publish Article'}
        </button>
      </form>

      <div className="bg-white rounded-2xl border border-[#E2E8F0] p-6 space-y-4">
        <h3 className="font-display text-base font-bold text-[#0F172A] flex items-center gap-2">
          <Newspaper className="w-4 h-4 text-[#1D4ED8]" />
          <span>All Posts ({posts.length})</span>
        </h3>
        {posts.length === 0 ? (
          <p className="text-sm text-[#64748B]">No blog posts yet.</p>
        ) : (
          <div className="divide-y divide-[#F1F5F9]">
            {posts.map((post) => (
              <div key={post.id} className="py-3.5 flex flex-col sm:flex-row sm:items-center gap-4">
                <div className="w-24 aspect-[16/10] rounded-lg overflow-hidden bg-[#F1F5F9] shrink-0">
                  {post.coverImageUrl ? (
                    <img src={post.coverImageUrl} alt={post.title} className="w-full h-full object-cover" />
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
                      {post.published ? 'Published' : 'Draft'}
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
                  <button
                    type="button"
                    onClick={() => void handleDelete(post)}
                    aria-label={`Delete ${post.title}`}
                    className="h-8 w-8 rounded-lg text-[#DC2626] hover:bg-red-50 flex items-center justify-center"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
