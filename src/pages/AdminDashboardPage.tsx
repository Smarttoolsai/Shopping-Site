import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Boxes,
  Download,
  Eye,
  EyeOff,
  FolderTree,
  LayoutDashboard,
  Lock,
  LogOut,
  Mail,
  Newspaper,
  Package,
  Pencil,
  Plug,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  ShoppingCart,
  Tag,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import { usePageSeo, useStore } from '../context/StoreContext';
import { BrandLogo } from '../components/BrandLogo';
import { AdminCouponsTab } from '../components/admin/AdminCouponsTab';
import { AdminBlogTab } from '../components/admin/AdminBlogTab';
import { apiRequest } from '../utils/api';
import { calculateExpectedProfit, formatBDT } from '../utils/commerce';
import {
  ORDER_STATUSES,
  type AdminOverviewStats,
  type AdminProduct,
  type BlogPost,
  type Category,
  type ContactSubmission,
  type CouponItem,
  type Order,
  type OrderStatus,
  type StoreSettings,
  type SupplierIntegrationStatus,
} from '../types/commerce';

type AdminTab =
  | 'overview'
  | 'orders'
  | 'products'
  | 'categories'
  | 'coupons'
  | 'blog'
  | 'customers'
  | 'messages'
  | 'inventory'
  | 'supplier'
  | 'settings';

const PRODUCT_TAGS = ['featured', 'bestseller', 'new', 'deal', 'recommended'] as const;

interface CustomerSummary {
  id: string;
  fullName: string;
  mobile: string;
  email: string;
  savedAddressCount: number;
  orderCount: number;
  createdAt: string;
}

const EMPTY_PROD_FORM = {
  id: '',
  name: '',
  sku: '',
  brand: '',
  subcategory: '',
  categorySlug: 'lifestyle-products',
  sellingPrice: '',
  originalPrice: '',
  supplierCost: '',
  applicableExpenses: '80',
  stock: '10',
  description: '',
  imageUrl: '',
  tags: ['new'] as string[],
};

export const AdminDashboardPage: React.FC = () => {
  const { adminToken, setAdminToken, refreshCatalog, navigate, showToast } = useStore();
  usePageSeo('Admin Dashboard', 'Secure BazarMart BD store administration portal.');

  const [authStatus, setAuthStatus] = useState<{
    setupRequired: boolean;
    envOverrideActive: boolean;
  } | null>(null);
  const [adminEmail, setAdminEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);

  const [tab, setTab] = useState<AdminTab>('overview');
  const [stats, setStats] = useState<AdminOverviewStats | null>(null);
  const [activeAdminEmail, setActiveAdminEmail] = useState('');
  const [products, setProducts] = useState<AdminProduct[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [coupons, setCoupons] = useState<CouponItem[]>([]);
  const [showCouponsOnHome, setShowCouponsOnHome] = useState(false);
  const [blogPosts, setBlogPosts] = useState<BlogPost[]>([]);
  const [customers, setCustomers] = useState<CustomerSummary[]>([]);
  const [supplier, setSupplier] = useState<SupplierIntegrationStatus | null>(null);
  const [settingsForm, setSettingsForm] = useState<StoreSettings | null>(null);
  const [contacts, setContacts] = useState<ContactSubmission[]>([]);

  const [prodForm, setProdForm] = useState(EMPTY_PROD_FORM);
  const [prodSearch, setProdSearch] = useState('');
  const [prodCatFilter, setProdCatFilter] = useState('all');
  const [uploadingProdImg, setUploadingProdImg] = useState(false);

  const [orderSearch, setOrderSearch] = useState('');
  const [orderStatusFilter, setOrderStatusFilter] = useState<'all' | OrderStatus>('all');
  const [expandedOrderId, setExpandedOrderId] = useState<string | null>(null);

  const [newCatName, setNewCatName] = useState('');
  const [newCatGroup, setNewCatGroup] = useState('General');
  const [editingCatId, setEditingCatId] = useState<string | null>(null);

  const [custSearch, setCustSearch] = useState('');
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const [supplierNotice, setSupplierNotice] = useState<string | null>(null);

  const [credForm, setCredForm] = useState({ currentPassword: '', newEmail: '', newPassword: '' });

  useEffect(() => {
    apiRequest<{ setupRequired: boolean; envOverrideActive: boolean }>('/api/admin/auth-status')
      .then(setAuthStatus)
      .catch(() => setAuthStatus({ setupRequired: false, envOverrideActive: false }));
  }, []);

  const loadAdminData = useCallback(
    async (token: string) => {
      try {
        const [ov, prods, cats, ords, cpns, posts, custs, sup, cfg] = await Promise.all([
          apiRequest<{
            stats: AdminOverviewStats;
            supplierStatus: SupplierIntegrationStatus;
            contactSubmissions: ContactSubmission[];
            adminEmail?: string;
          }>('/api/admin/overview', {}, token),
          apiRequest<AdminProduct[]>('/api/admin/products', {}, token),
          apiRequest<Category[]>('/api/categories'),
          apiRequest<Order[]>('/api/admin/orders', {}, token),
          apiRequest<{ coupons: CouponItem[]; showOnHomepage: boolean }>('/api/admin/coupons', {}, token),
          apiRequest<BlogPost[]>('/api/admin/blog', {}, token),
          apiRequest<CustomerSummary[]>('/api/admin/customers', {}, token),
          apiRequest<SupplierIntegrationStatus>('/api/admin/supplier/status', {}, token),
          apiRequest<StoreSettings>('/api/settings'),
        ]);
        setStats(ov.stats);
        setContacts(ov.contactSubmissions);
        setActiveAdminEmail(ov.adminEmail || '');
        setProducts(prods);
        setCategories(cats);
        setOrders(ords);
        setCoupons(cpns.coupons);
        setShowCouponsOnHome(cpns.showOnHomepage);
        setBlogPosts(posts);
        setCustomers(custs);
        setSupplier(sup);
        setSettingsForm(cfg);
      } catch (err) {
        const status = err && typeof err === 'object' && 'status' in err ? (err as { status: number }).status : 0;
        if (status === 401 || status === 403) {
          setAdminToken(null);
        }
      }
    },
    [setAdminToken]
  );

  useEffect(() => {
    if (adminToken) {
      void loadAdminData(adminToken);
    }
  }, [adminToken, loadAdminData]);

  const syncAll = useCallback(async () => {
    if (!adminToken) return;
    await Promise.all([loadAdminData(adminToken), refreshCatalog()]);
  }, [adminToken, loadAdminData, refreshCatalog]);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    if (!authStatus) return;

    if (!adminEmail.trim()) {
      setAuthError('Enter your admin email address.');
      return;
    }

    if (authStatus.setupRequired) {
      if (password.length < 6) {
        setAuthError('Choose a password with at least 6 characters.');
        return;
      }
      if (password !== confirmPassword) {
        setAuthError('Passwords do not match.');
        return;
      }
    }

    setAuthBusy(true);
    try {
      const endpoint = authStatus.setupRequired ? '/api/admin/claim' : '/api/admin/login';
      const res = await apiRequest<{ token: string; email?: string }>(endpoint, {
        method: 'POST',
        body: JSON.stringify({ email: adminEmail.trim(), password }),
      });
      setAdminToken(res.token);
      setPassword('');
      setConfirmPassword('');
      setAuthStatus((prev) => (prev ? { ...prev, setupRequired: false } : prev));
      showToast(
        authStatus.setupRequired ? 'Admin account configured & unlocked.' : 'Signed in to Admin Dashboard.',
        'success'
      );
    } catch (err) {
      const msg =
        err && typeof err === 'object' && 'message' in err
          ? String((err as { message: string }).message)
          : 'Authentication failed.';
      setAuthError(msg);
    } finally {
      setAuthBusy(false);
    }
  };

  const handleProductImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !adminToken) return;
    if (file.size > 2 * 1024 * 1024) {
      showToast('Please choose an image smaller than 2 MB.', 'error');
      return;
    }
    setUploadingProdImg(true);
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const res = await apiRequest<{ url: string }>(
          '/api/admin/upload-image',
          { method: 'POST', body: JSON.stringify({ dataUrl: String(reader.result || '') }) },
          adminToken
        );
        setProdForm((p) => ({ ...p, imageUrl: res.url }));
        showToast('Product image uploaded.', 'success');
      } catch (err) {
        const msg = err && typeof err === 'object' && 'message' in err ? String((err as { message: string }).message) : 'Upload failed.';
        showToast(msg, 'error');
      } finally {
        setUploadingProdImg(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminToken) return;
    try {
      const payload = {
        name: prodForm.name,
        sku: prodForm.sku,
        brand: prodForm.brand,
        subcategory: prodForm.subcategory,
        categorySlug: prodForm.categorySlug,
        sellingPrice: Number(prodForm.sellingPrice),
        originalPrice: prodForm.originalPrice ? Number(prodForm.originalPrice) : undefined,
        supplierCost: Number(prodForm.supplierCost || 0),
        applicableExpenses: Number(prodForm.applicableExpenses || 0),
        stock: Number(prodForm.stock || 0),
        description: prodForm.description,
        imageUrl: prodForm.imageUrl,
        tags: prodForm.tags,
      };
      if (prodForm.id) {
        await apiRequest(`/api/admin/products/${prodForm.id}`, { method: 'PUT', body: JSON.stringify(payload) }, adminToken);
        showToast('Product updated.', 'success');
      } else {
        await apiRequest('/api/admin/products', { method: 'POST', body: JSON.stringify(payload) }, adminToken);
        showToast('Product created.', 'success');
      }
      setProdForm(EMPTY_PROD_FORM);
      await syncAll();
    } catch (err) {
      const msg = err && typeof err === 'object' && 'message' in err ? String((err as { message: string }).message) : 'Failed to save product.';
      showToast(msg, 'error');
    }
  };

  const handleEditProduct = (p: AdminProduct) => {
    setProdForm({
      id: p.id,
      name: p.name,
      sku: p.sku,
      brand: p.brand,
      subcategory: p.subcategory,
      categorySlug: p.categorySlug,
      sellingPrice: String(p.sellingPrice),
      originalPrice: p.originalPrice ? String(p.originalPrice) : '',
      supplierCost: String(p.supplierCost),
      applicableExpenses: String(p.applicableExpenses),
      stock: String(p.stock),
      description: p.description,
      imageUrl: p.images[0]?.url || '',
      tags: [...p.tags],
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleQuickStock = async (p: AdminProduct, nextStock: number) => {
    if (!adminToken || nextStock < 0) return;
    try {
      await apiRequest(`/api/admin/products/${p.id}`, { method: 'PUT', body: JSON.stringify({ stock: nextStock }) }, adminToken);
      await syncAll();
    } catch {
      showToast('Failed to update stock.', 'error');
    }
  };

  const handleDeleteProduct = async (id: string) => {
    if (!adminToken) return;
    try {
      await apiRequest(`/api/admin/products/${id}`, { method: 'DELETE' }, adminToken);
      showToast('Product deleted.', 'info');
      await syncAll();
    } catch {
      showToast('Failed to delete product.', 'error');
    }
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminToken || !newCatName.trim()) return;
    try {
      if (editingCatId) {
        await apiRequest(
          `/api/admin/categories/${editingCatId}`,
          { method: 'PUT', body: JSON.stringify({ name: newCatName.trim(), parentGroup: newCatGroup }) },
          adminToken
        );
        showToast('Category updated.', 'success');
      } else {
        await apiRequest(
          '/api/admin/categories',
          { method: 'POST', body: JSON.stringify({ name: newCatName.trim(), parentGroup: newCatGroup }) },
          adminToken
        );
        showToast('Category added.', 'success');
      }
      setNewCatName('');
      setEditingCatId(null);
      await syncAll();
    } catch (err) {
      const msg = err && typeof err === 'object' && 'message' in err ? String((err as { message: string }).message) : 'Failed to save category.';
      showToast(msg, 'error');
    }
  };

  const handleDeleteCategory = async (cat: Category) => {
    if (!adminToken) return;
    try {
      await apiRequest(`/api/admin/categories/${cat.id}`, { method: 'DELETE' }, adminToken);
      showToast(`Deleted category ${cat.name}.`, 'info');
      await syncAll();
    } catch {
      showToast('Failed to delete category.', 'error');
    }
  };

  const handleOrderStatus = async (orderId: string, status: OrderStatus) => {
    if (!adminToken) return;
    try {
      await apiRequest(`/api/admin/orders/${orderId}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }, adminToken);
      showToast(`Order marked as ${status}.`, 'success');
      await loadAdminData(adminToken);
    } catch {
      showToast('Failed to update order status.', 'error');
    }
  };

  const handleDeleteOrder = async (orderId: string) => {
    if (!adminToken) return;
    try {
      await apiRequest(`/api/admin/orders/${orderId}`, { method: 'DELETE' }, adminToken);
      showToast('Order removed.', 'info');
      await loadAdminData(adminToken);
    } catch {
      showToast('Failed to delete order.', 'error');
    }
  };

  const handleExportCsv = async () => {
    if (!adminToken) return;
    try {
      const resp = await fetch('/api/admin/orders/export-csv', {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      if (!resp.ok) throw new Error('Export failed');
      const blob = await resp.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'bazarmart-orders.csv';
      a.click();
      URL.revokeObjectURL(url);
      showToast('Orders CSV exported.', 'success');
    } catch {
      showToast('Could not export CSV.', 'error');
    }
  };

  const handleForwardSupplier = async (orderId: string) => {
    if (!adminToken) return;
    try {
      const res = await apiRequest<{ result: { message: string } }>(
        `/api/admin/orders/${orderId}/forward-supplier`,
        { method: 'POST' },
        adminToken
      );
      setSupplierNotice(res.result.message);
      showToast(res.result.message, 'info');
      await loadAdminData(adminToken);
    } catch {
      showToast('Supplier adapter call failed.', 'error');
    }
  };

  const handleSyncCatalog = async () => {
    if (!adminToken) return;
    try {
      const res = await apiRequest<{ message: string }>('/api/admin/supplier/sync-catalog', { method: 'POST' }, adminToken);
      setSupplierNotice(res.message);
    } catch {
      setSupplierNotice('Failed to contact supplier adapter.');
    }
  };

  const handleDeleteContact = async (id: string) => {
    if (!adminToken) return;
    try {
      await apiRequest(`/api/admin/contacts/${id}`, { method: 'DELETE' }, adminToken);
      showToast('Message removed.', 'info');
      await loadAdminData(adminToken);
    } catch {
      showToast('Could not delete message.', 'error');
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminToken || !settingsForm) return;
    try {
      await apiRequest('/api/admin/settings', { method: 'PUT', body: JSON.stringify(settingsForm) }, adminToken);
      showToast('Store settings saved.', 'success');
      await syncAll();
    } catch {
      showToast('Failed to save settings.', 'error');
    }
  };

  const handleChangeCredentials = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminToken) return;
    try {
      await apiRequest('/api/admin/change-credentials', { method: 'POST', body: JSON.stringify(credForm) }, adminToken);
      setCredForm({ currentPassword: '', newEmail: '', newPassword: '' });
      showToast('Admin login credentials updated.', 'success');
      await loadAdminData(adminToken);
    } catch (err) {
      const msg = err && typeof err === 'object' && 'message' in err ? String((err as { message: string }).message) : 'Update failed.';
      showToast(msg, 'error');
    }
  };

  const filteredProducts = useMemo(() => {
    const q = prodSearch.trim().toLowerCase();
    return products.filter((p) => {
      if (prodCatFilter !== 'all' && p.categorySlug !== prodCatFilter) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.categoryName.toLowerCase().includes(q)
      );
    });
  }, [products, prodSearch, prodCatFilter]);

  const filteredOrders = useMemo(() => {
    const q = orderSearch.trim().toLowerCase();
    return orders.filter((o) => {
      if (orderStatusFilter !== 'all' && o.status !== orderStatusFilter) return false;
      if (!q) return true;
      return (
        o.orderNumber.toLowerCase().includes(q) ||
        o.customerName.toLowerCase().includes(q) ||
        o.mobile.includes(q)
      );
    });
  }, [orders, orderSearch, orderStatusFilter]);

  const filteredCustomers = useMemo(() => {
    const q = custSearch.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter(
      (c) =>
        c.fullName.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q) ||
        c.mobile.includes(q)
    );
  }, [customers, custSearch]);

  if (!adminToken) {
    return (
      <main className="min-h-[75vh] flex items-center justify-center px-4 py-10">
        <div className="w-full max-w-md bg-white rounded-3xl border border-[#D5D9D9] shadow-xl overflow-hidden">
          <div className="bg-gradient-to-br from-[#131921] to-[#232F3E] text-white p-6 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <BrandLogo variant="light" compact />
              <div>
                <p className="text-[11px] font-bold text-[#F3A847] uppercase tracking-wide">
                  Owner Portal
                </p>
                <h1 className="font-display text-lg font-extrabold leading-tight">
                  {authStatus?.setupRequired ? 'First-Time Admin Setup' : 'Admin Sign In'}
                </h1>
              </div>
            </div>
            <span className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center text-[#FFD814]">
              <Lock className="w-5 h-5" />
            </span>
          </div>

          <div className="p-6 sm:p-7 space-y-4">
            <p className="text-xs sm:text-sm text-[#475569] leading-relaxed">
              {authStatus?.setupRequired
                ? 'Set your store admin email and password once to lock and activate /admin. These credentials are hashed safely on the server.'
                : 'Sign in with your administrator email and password to control orders, products, eBooks, blog updates, coupons, and settings.'}
            </p>

            {authError && (
              <div role="alert" className="bg-red-50 border border-red-200 text-red-700 rounded-xl px-3.5 py-2.5 text-xs font-semibold">
                {authError}
              </div>
            )}

            <form onSubmit={handleAuthSubmit} className="space-y-3.5">
              <div>
                <label htmlFor="admin-email" className="block text-xs font-bold text-[#0F1111] mb-1">
                  Admin Email
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-[#6B7280] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="admin-email"
                    type="email"
                    required
                    placeholder="you@yourdomain.com"
                    value={adminEmail}
                    onChange={(e) => setAdminEmail(e.target.value)}
                    className="w-full h-11 pl-9 pr-3 rounded-xl border border-[#CBD5E1] text-sm focus:border-[#FA8900] focus:ring-2 focus:ring-[#FF9900]/30 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="admin-pass" className="block text-xs font-bold text-[#0F1111] mb-1">
                  {authStatus?.setupRequired ? 'Create Admin Password' : 'Password'}
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[#6B7280] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="admin-pass"
                    type={showPass ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full h-11 pl-9 pr-10 rounded-xl border border-[#CBD5E1] text-sm focus:border-[#FA8900] focus:ring-2 focus:ring-[#FF9900]/30 focus:outline-none"
                  />
                  <button
                    type="button"
                    aria-label={showPass ? 'Hide password' : 'Show password'}
                    onClick={() => setShowPass((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#6B7280]"
                  >
                    {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {authStatus?.setupRequired && (
                <div>
                  <label htmlFor="admin-pass-confirm" className="block text-xs font-bold text-[#0F1111] mb-1">
                    Confirm Password
                  </label>
                  <input
                    id="admin-pass-confirm"
                    type={showPass ? 'text' : 'password'}
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="w-full h-11 px-3 rounded-xl border border-[#CBD5E1] text-sm focus:border-[#FA8900] focus:ring-2 focus:ring-[#FF9900]/30 focus:outline-none"
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={authBusy || !authStatus}
                className="w-full h-11 rounded-xl bg-[#FFD814] hover:bg-[#F7CA00] border border-[#FCD200] text-[#0F1111] text-sm font-extrabold transition-colors disabled:opacity-50 btn-press"
              >
                {authBusy
                  ? 'Verifying...'
                  : authStatus?.setupRequired
                  ? 'Save Credentials & Open Admin'
                  : 'Sign In to Admin Panel'}
              </button>
            </form>

            <button
              type="button"
              onClick={() => navigate('/')}
              className="w-full py-1.5 text-xs font-semibold text-[#475569] hover:text-[#131921] inline-flex items-center justify-center gap-1"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Return to storefront</span>
            </button>
          </div>
        </div>
      </main>
    );
  }

  const navItems: Array<{
    id: AdminTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }> = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'orders', label: 'Orders', icon: ShoppingCart, badge: stats?.pendingOrders },
    { id: 'products', label: 'Products & eBooks', icon: Package },
    { id: 'categories', label: 'Categories', icon: FolderTree },
    { id: 'coupons', label: 'Coupons', icon: Tag, badge: stats?.activeCoupons },
    { id: 'blog', label: 'Blog / Updates', icon: Newspaper, badge: stats?.totalBlogPosts },
    { id: 'customers', label: 'Customers', icon: Users },
    { id: 'messages', label: 'Messages', icon: Mail, badge: contacts.length },
    { id: 'inventory', label: 'Inventory', icon: Boxes, badge: stats?.lowStockProducts },
    { id: 'supplier', label: 'ShopeMart API', icon: Plug },
    { id: 'settings', label: 'Store Settings', icon: Settings },
  ];

  return (
    <main className="max-w-[1420px] mx-auto px-4 lg:px-6 py-8">
      <div className="bg-white rounded-2xl border border-[#E2E8F0] p-5 mb-6 flex flex-wrap items-center justify-between gap-4 shadow-sm">
        <div className="flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-[#131921] text-[#FFD814] flex items-center justify-center shrink-0">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <div>
            <p className="text-xs text-[#64748B]">
              Protected Owner Portal · {activeAdminEmail || 'Admin'}
            </p>
            <h1 className="font-display text-xl sm:text-2xl font-extrabold text-[#0F172A]">
              BazarMart BD Command Center
            </h1>
          </div>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => navigate('/')}
            className="h-9 px-3.5 rounded-lg border border-[#CBD5E1] bg-white text-xs font-semibold text-[#334155] hover:bg-[#F8FAFC]"
          >
            View Store
          </button>
          <button
            type="button"
            onClick={() => setAdminToken(null)}
            className="h-9 px-3.5 rounded-lg border border-red-200 bg-red-50 text-xs font-bold text-[#DC2626] hover:bg-red-100 inline-flex items-center gap-1.5"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <aside className="lg:col-span-3 bg-white rounded-2xl border border-[#E2E8F0] p-2.5 flex lg:flex-col overflow-x-auto gap-1 no-scrollbar shadow-sm">
          {navItems.map(({ id, label, icon: Icon, badge }) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl text-sm font-medium whitespace-nowrap transition-colors ${
                tab === id
                  ? 'bg-[#131921] text-white font-semibold'
                  : 'text-[#475569] hover:bg-[#F4F6FA]'
              }`}
            >
              <span className="inline-flex items-center gap-2.5">
                <Icon className="w-4 h-4 shrink-0" />
                <span>{label}</span>
              </span>
              {typeof badge === 'number' && badge > 0 && (
                <span
                  className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full tabular-nums ${
                    tab === id ? 'bg-[#FFD814] text-[#0F1111]' : 'bg-[#EFF6FF] text-[#1D4ED8]'
                  }`}
                >
                  {badge}
                </span>
              )}
            </button>
          ))}
        </aside>

        <section className="lg:col-span-9 space-y-6">
          {supplierNotice && (
            <div className="bg-[#EFF6FF] border border-[#BFDBFE] text-[#0B1F3A] rounded-xl px-4 py-3 text-xs flex justify-between gap-4">
              <span>{supplierNotice}</span>
              <button type="button" onClick={() => setSupplierNotice(null)} className="font-semibold">
                Dismiss
              </button>
            </div>
          )}

          {tab === 'overview' && stats && (
            <>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {[
                  { label: 'Total Orders', value: String(stats.totalOrders) },
                  { label: 'Pending Orders', value: String(stats.pendingOrders) },
                  { label: 'Total Revenue', value: formatBDT(stats.totalRevenue) },
                  { label: 'Expected Profit', value: formatBDT(stats.estimatedProfit) },
                  { label: 'Products (Total)', value: String(stats.totalProducts) },
                  { label: 'eBooks Listed', value: String(stats.totalEbooks ?? 0) },
                  { label: 'Blog Posts', value: `${stats.publishedBlogPosts ?? 0} / ${stats.totalBlogPosts ?? 0}` },
                  { label: 'Active Coupons', value: `${stats.activeCoupons ?? 0} (${showCouponsOnHome ? 'Shown' : 'Hidden'})` },
                ].map((kpi) => (
                  <div key={kpi.label} className="bg-white rounded-2xl border border-[#E2E8F0] p-4 shadow-sm">
                    <p className="text-xs text-[#64748B]">{kpi.label}</p>
                    <p className="font-display text-xl sm:text-2xl font-extrabold text-[#0B1F3A] tabular-nums mt-1">
                      {kpi.value}
                    </p>
                  </div>
                ))}
              </div>

              <div className="bg-white rounded-2xl border border-[#E2E8F0] p-6 space-y-3">
                <h2 className="font-display text-base font-bold text-[#0F172A]">Quick Actions</h2>
                <div className="flex flex-wrap gap-2.5">
                  <button type="button" onClick={() => setTab('coupons')} className="h-9 px-4 rounded-lg bg-[#FFFBEB] border border-[#FCD34D] text-xs font-bold text-[#92400E]">
                    Manage Coupons ({showCouponsOnHome ? 'Visible on Home' : 'Hidden'})
                  </button>
                  <button type="button" onClick={() => setTab('blog')} className="h-9 px-4 rounded-lg bg-[#EFF6FF] border border-[#BFDBFE] text-xs font-bold text-[#1D4ED8]">
                    + Publish Blog / Update
                  </button>
                  <button type="button" onClick={() => setTab('products')} className="h-9 px-4 rounded-lg bg-[#F0FDF4] border border-[#BBF7D0] text-xs font-bold text-[#166534]">
                    + Add Product / eBook
                  </button>
                  <button type="button" onClick={() => setTab('orders')} className="h-9 px-4 rounded-lg bg-[#F8FAFC] border border-[#CBD5E1] text-xs font-bold text-[#0F172A]">
                    View All Orders
                  </button>
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-[#E2E8F0] p-6">
                <h2 className="font-display text-base font-bold text-[#0F172A] mb-2">
                  Supplier Integration Status
                </h2>
                <p className="text-sm text-[#475569]">
                  <strong>{supplier?.supplierName || 'ShopeMart Bangladesh'}:</strong>{' '}
                  {supplier?.configured
                    ? 'Credentials detected (manual endpoint check required)'
                    : 'Not configured — Manual supplier order processing active.'}
                </p>
              </div>
            </>
          )}

          {tab === 'coupons' && (
            <AdminCouponsTab
              adminToken={adminToken}
              coupons={coupons}
              showOnHomepage={showCouponsOnHome}
              onRefresh={syncAll}
              showToast={showToast}
            />
          )}

          {tab === 'blog' && (
            <AdminBlogTab
              adminToken={adminToken}
              posts={blogPosts}
              onRefresh={syncAll}
              showToast={showToast}
              onPreview={(slug) => navigate(`/blog/${slug}`)}
            />
          )}

          {tab === 'products' && (
            <div className="space-y-6">
              <form onSubmit={handleSaveProduct} className="bg-white rounded-2xl border border-[#E2E8F0] p-6 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-display text-base font-bold text-[#0F172A] flex items-center gap-2">
                    {prodForm.id ? <Pencil className="w-4 h-4 text-[#1D4ED8]" /> : <Plus className="w-4 h-4 text-[#1D4ED8]" />}
                    <span>{prodForm.id ? 'Edit Product / eBook' : 'Add New Product or eBook'}</span>
                  </h2>
                  {prodForm.id && (
                    <button type="button" onClick={() => setProdForm(EMPTY_PROD_FORM)} className="text-xs font-semibold text-[#64748B]">
                      Cancel Edit
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-sm">
                  <input required placeholder="Product / eBook Name" value={prodForm.name} onChange={(e) => setProdForm((p) => ({ ...p, name: e.target.value }))} className="h-10 px-3 rounded-lg border border-[#CBD5E1]" />
                  <input placeholder="SKU (optional)" value={prodForm.sku} onChange={(e) => setProdForm((p) => ({ ...p, sku: e.target.value }))} className="h-10 px-3 rounded-lg border border-[#CBD5E1]" />
                  <select value={prodForm.categorySlug} onChange={(e) => setProdForm((p) => ({ ...p, categorySlug: e.target.value }))} className="h-10 px-3 rounded-lg border border-[#CBD5E1] bg-white">
                    {categories.map((c) => <option key={c.id} value={c.slug}>{c.name}</option>)}
                  </select>
                  <input required type="number" min={1} placeholder="Selling Price (৳)" value={prodForm.sellingPrice} onChange={(e) => setProdForm((p) => ({ ...p, sellingPrice: e.target.value }))} className="h-10 px-3 rounded-lg border border-[#CBD5E1] tabular-nums" />
                  <input type="number" min={0} placeholder="Original Price (৳, optional)" value={prodForm.originalPrice} onChange={(e) => setProdForm((p) => ({ ...p, originalPrice: e.target.value }))} className="h-10 px-3 rounded-lg border border-[#CBD5E1] tabular-nums" />
                  <input type="number" min={0} placeholder="Stock Quantity" value={prodForm.stock} onChange={(e) => setProdForm((p) => ({ ...p, stock: e.target.value }))} className="h-10 px-3 rounded-lg border border-[#CBD5E1] tabular-nums" />
                  <input type="number" min={0} placeholder="Supplier Cost (৳, private)" value={prodForm.supplierCost} onChange={(e) => setProdForm((p) => ({ ...p, supplierCost: e.target.value }))} className="h-10 px-3 rounded-lg border border-[#CBD5E1] tabular-nums" />
                  <input type="number" min={0} placeholder="Expenses (৳, private)" value={prodForm.applicableExpenses} onChange={(e) => setProdForm((p) => ({ ...p, applicableExpenses: e.target.value }))} className="h-10 px-3 rounded-lg border border-[#CBD5E1] tabular-nums" />
                  <input placeholder="Brand / Author" value={prodForm.brand} onChange={(e) => setProdForm((p) => ({ ...p, brand: e.target.value }))} className="h-10 px-3 rounded-lg border border-[#CBD5E1]" />

                  <div className="sm:col-span-2 lg:col-span-3 flex flex-wrap gap-2">
                    <input placeholder="Image URL or upload →" value={prodForm.imageUrl} onChange={(e) => setProdForm((p) => ({ ...p, imageUrl: e.target.value }))} className="flex-1 min-w-[200px] h-10 px-3 rounded-lg border border-[#CBD5E1]" />
                    <label className="h-10 px-4 rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] hover:bg-[#EFF6FF] text-xs font-bold text-[#0F172A] inline-flex items-center gap-1.5 cursor-pointer">
                      <Upload className="w-3.5 h-3.5" />
                      <span>{uploadingProdImg ? 'Uploading...' : 'Upload Image'}</span>
                      <input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={handleProductImageUpload} />
                    </label>
                  </div>
                  <input placeholder="Short description" value={prodForm.description} onChange={(e) => setProdForm((p) => ({ ...p, description: e.target.value }))} className="h-10 px-3 rounded-lg border border-[#CBD5E1] sm:col-span-2 lg:col-span-3" />

                  <div className="sm:col-span-2 lg:col-span-3 flex flex-wrap items-center gap-3">
                    <span className="text-xs font-semibold text-[#475569]">Tags:</span>
                    {PRODUCT_TAGS.map((tag) => {
                      const active = prodForm.tags.includes(tag);
                      return (
                        <label key={tag} className="inline-flex items-center gap-1.5 text-xs font-medium text-[#334155] cursor-pointer">
                          <input
                            type="checkbox"
                            checked={active}
                            onChange={() =>
                              setProdForm((p) => ({
                                ...p,
                                tags: active ? p.tags.filter((t) => t !== tag) : [...p.tags, tag],
                              }))
                            }
                            className="accent-[#1D4ED8]"
                          />
                          <span className="capitalize">{tag}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
                <button type="submit" disabled={uploadingProdImg} className="h-10 px-5 rounded-lg bg-[#1D4ED8] text-white text-sm font-semibold">
                  {prodForm.id ? 'Update Product' : 'Save Product'}
                </button>
              </form>

              <div className="bg-white rounded-2xl border border-[#E2E8F0] p-4 flex flex-wrap gap-3 items-center">
                <div className="relative flex-1 min-w-[200px]">
                  <Search className="w-4 h-4 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input placeholder="Search products or SKU..." value={prodSearch} onChange={(e) => setProdSearch(e.target.value)} className="w-full h-9 pl-9 pr-3 rounded-lg border border-[#CBD5E1] text-xs" />
                </div>
                <select value={prodCatFilter} onChange={(e) => setProdCatFilter(e.target.value)} className="h-9 px-3 rounded-lg border border-[#CBD5E1] text-xs bg-white">
                  <option value="all">All Categories ({products.length})</option>
                  {categories.map((c) => <option key={c.id} value={c.slug}>{c.name}</option>)}
                </select>
              </div>

              <div className="bg-white rounded-2xl border border-[#E2E8F0] overflow-x-auto">
                <table className="w-full text-sm min-w-[780px]">
                  <thead className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-xs text-[#475569]">
                    <tr>
                      <th className="py-3 px-4 text-left font-semibold">Product</th>
                      <th className="py-3 px-3 text-right font-semibold">Selling</th>
                      <th className="py-3 px-3 text-right font-semibold">Cost</th>
                      <th className="py-3 px-3 text-right font-semibold">Est. Profit</th>
                      <th className="py-3 px-3 text-center font-semibold">Stock</th>
                      <th className="py-3 px-4 text-right font-semibold">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F1F5F9]">
                    {filteredProducts.map((p) => {
                      const profit = calculateExpectedProfit(p.sellingPrice, p.supplierCost, p.applicableExpenses);
                      return (
                        <tr key={p.id}>
                          <td className="py-3 px-4">
                            <p className="font-medium text-[#0F172A]">{p.name}</p>
                            <p className="text-xs text-[#64748B] font-mono">{p.sku} · {p.categoryName}</p>
                          </td>
                          <td className="py-3 px-3 text-right tabular-nums font-semibold">{formatBDT(p.sellingPrice)}</td>
                          <td className="py-3 px-3 text-right tabular-nums text-[#475569]">{formatBDT(p.supplierCost + p.applicableExpenses)}</td>
                          <td className={`py-3 px-3 text-right tabular-nums font-semibold ${profit >= 0 ? 'text-emerald-700' : 'text-red-600'}`}>
                            {formatBDT(profit)}
                          </td>
                          <td className="py-3 px-3 text-center">
                            <div className="inline-flex items-center gap-1">
                              <button type="button" onClick={() => void handleQuickStock(p, p.stock - 1)} className="w-6 h-6 rounded border border-[#CBD5E1] text-xs">-</button>
                              <span className="w-8 text-xs font-bold tabular-nums">{p.stock}</span>
                              <button type="button" onClick={() => void handleQuickStock(p, p.stock + 1)} className="w-6 h-6 rounded border border-[#CBD5E1] text-xs">+</button>
                            </div>
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <button type="button" onClick={() => handleEditProduct(p)} aria-label={`Edit ${p.name}`} className="text-[#1D4ED8] hover:bg-[#EFF6FF] p-1.5 rounded-lg">
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button type="button" onClick={() => void handleDeleteProduct(p.id)} aria-label={`Delete ${p.name}`} className="text-[#94A3B8] hover:text-[#DC2626] p-1.5 rounded-lg">
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === 'categories' && (
            <div className="bg-white rounded-2xl border border-[#E2E8F0] p-6 space-y-5">
              <form onSubmit={handleSaveCategory} className="flex flex-wrap gap-3">
                <input
                  required
                  placeholder={editingCatId ? 'Update category name' : 'New category name'}
                  value={newCatName}
                  onChange={(e) => setNewCatName(e.target.value)}
                  className="h-10 px-3 rounded-lg border border-[#CBD5E1] text-sm flex-1 min-w-[200px]"
                />
                <input
                  placeholder="Group (Apparel, Tech, Books...)"
                  value={newCatGroup}
                  onChange={(e) => setNewCatGroup(e.target.value)}
                  className="h-10 px-3 rounded-lg border border-[#CBD5E1] text-sm w-48"
                />
                <button type="submit" className="h-10 px-4 rounded-lg bg-[#1D4ED8] text-white text-sm font-semibold">
                  {editingCatId ? 'Update' : 'Add Category'}
                </button>
                {editingCatId && (
                  <button type="button" onClick={() => { setEditingCatId(null); setNewCatName(''); }} className="h-10 px-3 text-xs font-semibold text-[#64748B]">
                    Cancel
                  </button>
                )}
              </form>
              <div className="divide-y divide-[#F1F5F9]">
                {categories.map((cat) => (
                  <div key={cat.id} className="py-3 flex items-center justify-between gap-3 text-sm">
                    <div>
                      <p className="font-semibold text-[#0F172A]">{cat.name}</p>
                      <p className="text-xs text-[#64748B]">{cat.parentGroup} · /{cat.slug}</p>
                    </div>
                    <div className="flex items-center gap-2.5">
                      <span className="text-xs text-[#475569] tabular-nums">
                        {products.filter((p) => p.categorySlug === cat.slug).length} items
                      </span>
                      <button
                        type="button"
                        onClick={() => { setEditingCatId(cat.id); setNewCatName(cat.name); setNewCatGroup(cat.parentGroup); }}
                        aria-label={`Edit ${cat.name}`}
                        className="p-1.5 text-[#1D4ED8] hover:bg-[#EFF6FF] rounded-lg"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteCategory(cat)}
                        aria-label={`Delete ${cat.name}`}
                        className="p-1.5 text-[#94A3B8] hover:text-[#DC2626] rounded-lg"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'orders' && (
            <div className="bg-white rounded-2xl border border-[#E2E8F0] p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="font-display text-base font-bold text-[#0F172A]">Orders ({filteredOrders.length})</h2>
                <button
                  type="button"
                  onClick={() => void handleExportCsv()}
                  className="h-9 px-3.5 rounded-lg border border-[#CBD5E1] hover:bg-[#F8FAFC] text-xs font-bold text-[#0F172A] inline-flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export CSV</span>
                </button>
              </div>
              <div className="flex flex-wrap gap-2.5">
                <div className="relative flex-1 min-w-[200px]">
                  <Search className="w-4 h-4 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input placeholder="Search order #, name, mobile..." value={orderSearch} onChange={(e) => setOrderSearch(e.target.value)} className="w-full h-9 pl-9 pr-3 rounded-lg border border-[#CBD5E1] text-xs" />
                </div>
                <select value={orderStatusFilter} onChange={(e) => setOrderStatusFilter(e.target.value as 'all' | OrderStatus)} className="h-9 px-3 rounded-lg border border-[#CBD5E1] text-xs bg-white">
                  <option value="all">All Statuses</option>
                  {ORDER_STATUSES.map((st) => <option key={st} value={st}>{st}</option>)}
                </select>
              </div>
              {filteredOrders.length === 0 ? (
                <p className="text-sm text-[#64748B]">No matching orders found.</p>
              ) : (
                <div className="space-y-3.5">
                  {filteredOrders.map((order) => {
                    const expanded = expandedOrderId === order.id;
                    return (
                      <div key={order.id} className="border border-[#E2E8F0] rounded-xl p-4 space-y-2.5 text-sm">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <button type="button" onClick={() => setExpandedOrderId(expanded ? null : order.id)} className="text-left">
                            <p className="font-mono font-bold text-[#0B1F3A]">{order.orderNumber}</p>
                            <p className="text-xs text-[#64748B]">
                              {order.customerName} · {order.mobile} · {order.address.district}
                            </p>
                          </button>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-bold tabular-nums mr-1">{formatBDT(order.total)}</span>
                            <select
                              aria-label={`Status for order ${order.orderNumber}`}
                              value={order.status}
                              onChange={(e) => void handleOrderStatus(order.id, e.target.value as OrderStatus)}
                              className="h-8 px-2 rounded-lg border border-[#CBD5E1] text-xs bg-white font-medium"
                            >
                              {ORDER_STATUSES.map((st) => <option key={st} value={st}>{st}</option>)}
                            </select>
                            <button type="button" onClick={() => void handleForwardSupplier(order.id)} className="h-8 px-2.5 rounded-lg border border-[#CBD5E1] hover:border-[#1D4ED8] text-xs font-semibold">
                              Supplier
                            </button>
                            <button type="button" onClick={() => void handleDeleteOrder(order.id)} aria-label={`Delete order ${order.orderNumber}`} className="h-8 w-8 rounded-lg text-[#DC2626] hover:bg-red-50 flex items-center justify-center">
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                        {expanded && (
                          <div className="pt-2.5 border-t border-[#F1F5F9] text-xs text-[#475569] space-y-1">
                            <p><strong>Address:</strong> {order.address.fullAddress}, {order.address.upazila}, {order.address.district}, {order.address.division}</p>
                            <p><strong>Items:</strong> {order.items.map((it) => `${it.name} (×${it.quantity})`).join(', ')}</p>
                            {order.couponCode && <p><strong>Coupon:</strong> {order.couponCode} (-{formatBDT(order.discountAmount || 0)})</p>}
                            <p><strong>Supplier sync:</strong> {order.supplierSyncStatus}</p>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {tab === 'customers' && (
            <div className="bg-white rounded-2xl border border-[#E2E8F0] p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="font-display text-base font-bold text-[#0F172A]">Registered Customers ({customers.length})</h2>
                <input placeholder="Search name, email, mobile..." value={custSearch} onChange={(e) => setCustSearch(e.target.value)} className="h-9 px-3 rounded-lg border border-[#CBD5E1] text-xs w-60" />
              </div>
              {filteredCustomers.length === 0 ? (
                <p className="text-sm text-[#64748B]">No registered customer accounts yet.</p>
              ) : (
                <div className="divide-y divide-[#F1F5F9]">
                  {filteredCustomers.map((c) => (
                    <div key={c.id} className="py-3 flex justify-between text-sm">
                      <div>
                        <p className="font-semibold text-[#0F172A]">{c.fullName}</p>
                        <p className="text-xs text-[#64748B]">{c.email} · {c.mobile}</p>
                      </div>
                      <span className="text-xs text-[#475569] tabular-nums">{c.orderCount} order(s)</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'messages' && (
            <div className="bg-white rounded-2xl border border-[#E2E8F0] p-6 space-y-4">
              <h2 className="font-display text-base font-bold text-[#0F172A]">Customer Messages ({contacts.length})</h2>
              {contacts.length === 0 ? (
                <p className="text-sm text-[#64748B]">No contact messages received yet.</p>
              ) : (
                <div className="divide-y divide-[#F1F5F9]">
                  {contacts.map((c) => (
                    <div key={c.id} className="py-3.5 flex items-start justify-between gap-3 text-sm">
                      <div>
                        <p className="font-semibold text-[#0F172A]">
                          {c.subject} <span className="font-normal text-[#64748B]">· {c.name} ({c.email})</span>
                        </p>
                        <p className="text-xs text-[#475569] mt-1">{c.message}</p>
                        <p className="text-[11px] text-[#94A3B8] mt-1">{c.createdAt.slice(0, 10)}</p>
                      </div>
                      <button type="button" onClick={() => void handleDeleteContact(c.id)} aria-label="Delete message" className="text-[#94A3B8] hover:text-[#DC2626] p-1">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'inventory' && (
            <div className="bg-white rounded-2xl border border-[#E2E8F0] p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="font-display text-base font-bold text-[#0F172A]">Inventory Levels</h2>
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#334155] cursor-pointer">
                  <input type="checkbox" checked={lowStockOnly} onChange={(e) => setLowStockOnly(e.target.checked)} className="accent-[#1D4ED8]" />
                  <span>Show Low Stock only (&lt;= 5)</span>
                </label>
              </div>
              <div className="divide-y divide-[#F1F5F9]">
                {products
                  .filter((p) => !lowStockOnly || p.stock <= 5)
                  .map((p) => (
                    <div key={p.id} className="py-3 flex items-center justify-between text-sm">
                      <div>
                        <p className="font-medium text-[#0F172A]">{p.name}</p>
                        <p className="text-xs text-[#64748B] font-mono">{p.sku}</p>
                      </div>
                      <div className="inline-flex items-center gap-2">
                        <button type="button" onClick={() => void handleQuickStock(p, p.stock - 1)} className="w-7 h-7 rounded border border-[#CBD5E1] text-xs">-</button>
                        <span className={`w-16 text-center text-xs font-bold tabular-nums ${p.stock <= 5 ? 'text-amber-700' : 'text-[#0F766E]'}`}>
                          {p.stock} units
                        </span>
                        <button type="button" onClick={() => void handleQuickStock(p, p.stock + 1)} className="w-7 h-7 rounded border border-[#CBD5E1] text-xs">+</button>
                      </div>
                    </div>
                  ))}
              </div>
            </div>
          )}

          {tab === 'supplier' && supplier && (
            <div className="bg-white rounded-2xl border border-[#E2E8F0] p-6 space-y-5">
              <div>
                <h2 className="font-display text-lg font-bold text-[#0F172A]">{supplier.supplierName}</h2>
                <p className="text-sm text-[#475569] mt-1">{supplier.message}</p>
              </div>
              <div className="p-4 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] text-xs space-y-1.5">
                <p><strong>Configuration Mode:</strong> {supplier.mode}</p>
                <p><strong>Missing Server Env Vars:</strong> {supplier.missingEnvVars.length > 0 ? supplier.missingEnvVars.join(', ') : 'None'}</p>
                <p>
                  <strong>Official Guide:</strong>{' '}
                  <a href={supplier.docsUrl} target="_blank" rel="noopener noreferrer" className="text-[#1D4ED8] hover:underline">
                    {supplier.docsUrl}
                  </a>
                </p>
              </div>
              <div className="divide-y divide-[#F1F5F9] border-t border-b border-[#F1F5F9]">
                {supplier.services.map((svc) => (
                  <div key={svc.name} className="py-3 flex items-center justify-between gap-4 text-sm">
                    <div>
                      <p className="font-mono font-semibold text-[#0F172A]">{svc.name}</p>
                      <p className="text-xs text-[#64748B]">{svc.capability}</p>
                    </div>
                    <span className="text-xs font-semibold text-[#475569]">{svc.status}</span>
                  </div>
                ))}
              </div>
              <button type="button" onClick={() => void handleSyncCatalog()} className="h-10 px-5 rounded-lg border border-[#CBD5E1] hover:border-[#1D4ED8] text-sm font-semibold text-[#0F172A]">
                Test Catalog Sync Adapter
              </button>
            </div>
          )}

          {tab === 'settings' && settingsForm && (
            <div className="space-y-6">
              <form onSubmit={handleSaveSettings} className="bg-white rounded-2xl border border-[#E2E8F0] p-6 space-y-4">
                <h2 className="font-display text-lg font-bold text-[#0F172A]">Store, Delivery &amp; Homepage Controls</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                  <div>
                    <label className="block text-xs font-semibold text-[#334155] mb-1">Inside Dhaka Delivery (৳)</label>
                    <input type="number" min={0} value={settingsForm.deliveryChargeInsideDhaka} onChange={(e) => setSettingsForm((s) => s ? { ...s, deliveryChargeInsideDhaka: Number(e.target.value) } : s)} className="w-full h-10 px-3 rounded-lg border border-[#CBD5E1] tabular-nums" />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#334155] mb-1">Outside Dhaka Delivery (৳)</label>
                    <input type="number" min={0} value={settingsForm.deliveryChargeOutsideDhaka} onChange={(e) => setSettingsForm((s) => s ? { ...s, deliveryChargeOutsideDhaka: Number(e.target.value) } : s)} className="w-full h-10 px-3 rounded-lg border border-[#CBD5E1] tabular-nums" />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#334155] mb-1">Free Delivery Threshold (৳)</label>
                    <input type="number" min={0} value={settingsForm.freeDeliveryThreshold} onChange={(e) => setSettingsForm((s) => s ? { ...s, freeDeliveryThreshold: Number(e.target.value) } : s)} className="w-full h-10 px-3 rounded-lg border border-[#CBD5E1] tabular-nums" />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#334155] mb-1">Return Window (Days)</label>
                    <input type="number" min={0} value={settingsForm.defaultReturnDays} onChange={(e) => setSettingsForm((s) => s ? { ...s, defaultReturnDays: Number(e.target.value) } : s)} className="w-full h-10 px-3 rounded-lg border border-[#CBD5E1] tabular-nums" />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-[#334155] mb-1">Announcement Bar Text</label>
                    <input type="text" value={settingsForm.announcementText} onChange={(e) => setSettingsForm((s) => s ? { ...s, announcementText: e.target.value } : s)} className="w-full h-10 px-3 rounded-lg border border-[#CBD5E1]" />
                  </div>

                  <div className="sm:col-span-2 space-y-2.5 pt-2 border-t border-[#F1F5F9]">
                    <p className="text-xs font-bold text-[#0F172A]">Homepage Section Visibility</p>
                    <label className="flex items-center gap-2.5 text-sm text-[#334155] cursor-pointer">
                      <input type="checkbox" checked={settingsForm.showAnnouncementBar !== false} onChange={(e) => setSettingsForm((s) => s ? { ...s, showAnnouncementBar: e.target.checked } : s)} className="w-4 h-4 accent-[#1D4ED8]" />
                      <span>Show Top Announcement Bar</span>
                    </label>
                    <label className="flex items-center gap-2.5 text-sm text-[#334155] cursor-pointer">
                      <input type="checkbox" checked={Boolean(settingsForm.showCouponsOnHomepage)} onChange={(e) => setSettingsForm((s) => s ? { ...s, showCouponsOnHomepage: e.target.checked } : s)} className="w-4 h-4 accent-[#1D4ED8]" />
                      <span>Show Exclusive Discount Coupons on Homepage</span>
                    </label>
                    <label className="flex items-center gap-2.5 text-sm text-[#334155] cursor-pointer">
                      <input type="checkbox" checked={settingsForm.showBlogOnHomepage !== false} onChange={(e) => setSettingsForm((s) => s ? { ...s, showBlogOnHomepage: e.target.checked } : s)} className="w-4 h-4 accent-[#1D4ED8]" />
                      <span>Show Blog &amp; Latest Updates on Homepage</span>
                    </label>
                  </div>
                </div>
                <button type="submit" className="h-10 px-5 rounded-lg bg-[#1D4ED8] text-white text-sm font-semibold">
                  Save Settings
                </button>
              </form>

              <form onSubmit={handleChangeCredentials} className="bg-white rounded-2xl border border-[#E2E8F0] p-6 space-y-4">
                <h3 className="font-display text-base font-bold text-[#0F172A]">Change Admin Login Credentials</h3>
                {authStatus?.envOverrideActive ? (
                  <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-3">
                    Admin credentials are currently managed via server environment Secrets (ADMIN_EMAIL / ADMIN_PASSCODE). Update them in Settings → Secrets.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
                    <input required type="password" placeholder="Current password" value={credForm.currentPassword} onChange={(e) => setCredForm((c) => ({ ...c, currentPassword: e.target.value }))} className="h-10 px-3 rounded-lg border border-[#CBD5E1]" />
                    <input type="email" placeholder="New email (optional)" value={credForm.newEmail} onChange={(e) => setCredForm((c) => ({ ...c, newEmail: e.target.value }))} className="h-10 px-3 rounded-lg border border-[#CBD5E1]" />
                    <input type="password" placeholder="New password (min 6 chars)" value={credForm.newPassword} onChange={(e) => setCredForm((c) => ({ ...c, newPassword: e.target.value }))} className="h-10 px-3 rounded-lg border border-[#CBD5E1]" />
                    <button type="submit" className="h-10 px-5 rounded-lg bg-[#0F172A] text-white text-sm font-semibold sm:col-span-3 w-fit">
                      Update Credentials
                    </button>
                  </div>
                )}
              </form>
            </div>
          )}
        </section>
      </div>
    </main>
  );
};
