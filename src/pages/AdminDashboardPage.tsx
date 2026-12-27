import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Boxes,
  CheckCircle2,
  Copy,
  Database,
  Download,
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
  RefreshCw,
  Search,
  Settings,
  ShieldCheck,
  ShoppingCart,
  Tag,
  Trash2,
  Users,
} from 'lucide-react';
import { usePageSeo, useStore } from '../context/StoreContext';
import { useLanguage } from '../context/LanguageContext';
import { BrandLogo } from '../components/BrandLogo';
import { AdminCouponsTab } from '../components/admin/AdminCouponsTab';
import { AdminBlogTab } from '../components/admin/AdminBlogTab';
import { AdminMigrationTab } from '../components/admin/AdminMigrationTab';
import { OrderReceiptsPanel } from '../components/OrderReceiptsPanel';
import { formatFirebaseAuthError, toCustomerSafeError } from '../utils/authErrors';
import { adminEnsureReceiptForOrder, adminFetchAllReceiptsMap } from '../utils/receiptDb';
import { canIssueReceipt } from '../utils/receiptEngine';
import {
  adminDeleteCategory,
  adminDeleteContact,
  adminDeleteOrder,
  adminDeleteProduct,
  adminFetchAllBlogPosts,
  adminFetchAllCategories,
  adminFetchAllCoupons,
  adminFetchAllOrders,
  adminFetchAllProducts,
  adminFetchContacts,
  adminFetchCustomers,
  adminFetchPrivateSettingsNote,
  adminSaveCategory,
  adminSaveProduct,
  adminSaveStoreSettings,
  adminUpdateOrderReview,
  adminUpdateProductStock,
  fetchPublicStoreSettings,
} from '../utils/firestoreDb';
import { calculateExpectedProfit, formatBDT } from '../utils/commerce';
import { escapeCsvCell, formatOrderStatusLabel, isValidImageUrl } from '../utils/validation';
import {
  getAllowedNextOrderStatuses,
  hasVerifiedPriceChange,
  normalizeOrderStatus,
} from '../utils/orderWorkflow';
import {
  ORDER_STATUSES,
  type AdminProduct,
  type OrderReceipt,
  type BlogPost,
  type Category,
  type ContactSubmission,
  type CouponItem,
  type CustomerProfile,
  type Order,
  type OrderPaymentStatus,
  type OrderStatus,
  type PublicProduct,
  type StoreSettings,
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
  | 'migration'
  | 'settings';

const PRODUCT_TAGS = ['featured', 'bestseller', 'new', 'deal', 'recommended'] as const;

const PAYMENT_STATUSES: Array<{ value: OrderPaymentStatus; label: string }> = [
  { value: 'unpaid_cod_pending', label: 'Unpaid (COD Pending Review)' },
  { value: 'verified_cod', label: 'Verified (COD Confirmed)' },
  { value: 'paid', label: 'Paid (Collected)' },
  { value: 'refunded', label: 'Refunded' },
];

type CustomerRow = CustomerProfile & { orderCount: number };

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
  applicableExpenses: '0',
  stock: '10',
  description: '',
  imageUrl: '',
  tags: ['new'] as string[],
  isArchived: false,
};

interface OrderDraft {
  status: OrderStatus;
  pricingVerified: boolean;
  verifiedSubtotal: string;
  verifiedDeliveryCharge: string;
  verifiedDiscountAmount: string;
  paymentStatus: OrderPaymentStatus;
  stockDeductedManually: boolean;
  adminReviewNote: string;
  supplierOrderRef: string;
}

const buildOrderDraft = (o: Order): OrderDraft => ({
  status: o.status,
  pricingVerified: Boolean(o.pricingVerified),
  verifiedSubtotal: String(o.verifiedSubtotal ?? o.estimatedSubtotal ?? o.subtotal ?? 0),
  verifiedDeliveryCharge: String(o.verifiedDeliveryCharge ?? o.estimatedDeliveryCharge ?? o.deliveryCharge ?? 0),
  verifiedDiscountAmount: String(o.verifiedDiscountAmount ?? o.estimatedDiscountAmount ?? o.discountAmount ?? 0),
  paymentStatus: o.paymentStatus || 'unpaid_cod_pending',
  stockDeductedManually: Boolean(o.stockDeductedManually),
  adminReviewNote: o.adminReviewNote || '',
  supplierOrderRef: o.supplierOrderRef || '',
});

export const AdminDashboardPage: React.FC = () => {
  const {
    authReady,
    firebaseUser,
    isEmailVerified,
    isAdmin,
    adminAuthReason,
    adminCheckLoading,
    recheckAdminStatus,
    signInWithGoogle,
    signInWithGoogleRedirect,
    redirectAuthError,
    clearRedirectAuthError,
    signInWithEmailPassword,
    resendFirebaseEmailVerification,
    refreshFirebaseAuthUser,
    logoutCustomer,
    refreshCatalog,
    settings: publicSettings,
    navigate,
    showToast,
  } = useStore();
  const { t, lang } = useLanguage();
  usePageSeo('Admin Dashboard', 'Allowlisted BazarMart BD store administration portal.');

  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [offerRedirectFallback, setOfferRedirectFallback] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);

  const [tab, setTab] = useState<AdminTab>('overview');
  const [dataLoading, setDataLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [products, setProducts] = useState<AdminProduct[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [coupons, setCoupons] = useState<CouponItem[]>([]);
  const [blogPosts, setBlogPosts] = useState<BlogPost[]>([]);
  const [customers, setCustomers] = useState<CustomerRow[]>([]);
  const [contacts, setContacts] = useState<ContactSubmission[]>([]);
  const [settingsForm, setSettingsForm] = useState<StoreSettings>(publicSettings);

  const [prodForm, setProdForm] = useState(EMPTY_PROD_FORM);
  const [prodSearch, setProdSearch] = useState('');
  const [prodCatFilter, setProdCatFilter] = useState('all');
  const [showArchivedProducts, setShowArchivedProducts] = useState(true);
  const [prodBusy, setProdBusy] = useState(false);

  const [orderSearch, setOrderSearch] = useState('');
  const [orderStatusFilter, setOrderStatusFilter] = useState<'all' | OrderStatus>('all');
  const [expandedOrderId, setExpandedOrderId] = useState<string | null>(null);
  const [orderDrafts, setOrderDrafts] = useState<Record<string, OrderDraft>>({});
  const [orderBusyId, setOrderBusyId] = useState<string | null>(null);
  const [receiptsByOrderId, setReceiptsByOrderId] = useState<Record<string, OrderReceipt[]>>({});
  const [persistedReceiptIds, setPersistedReceiptIds] = useState<string[]>([]);
  const [receiptsRulesPending, setReceiptsRulesPending] = useState(false);

  const [newCatName, setNewCatName] = useState('');
  const [newCatGroup, setNewCatGroup] = useState('General');
  const [editingCatId, setEditingCatId] = useState<string | null>(null);

  const [custSearch, setCustSearch] = useState('');
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<{
    type: 'product' | 'category' | 'order' | 'contact';
    id: string;
  } | null>(null);

  const publicSettingsRef = useRef(publicSettings);
  useEffect(() => {
    publicSettingsRef.current = publicSettings;
  }, [publicSettings]);

  const loadAdminData = useCallback(async () => {
    setDataLoading(true);
    setLoadError(null);
    try {
      const [prods, cats, ords, cpns, posts, custs, msgs, cfg, privateNote, receiptsRes] = await Promise.all([
        adminFetchAllProducts(),
        adminFetchAllCategories(),
        adminFetchAllOrders(),
        adminFetchAllCoupons(),
        adminFetchAllBlogPosts(),
        adminFetchCustomers(),
        adminFetchContacts(),
        fetchPublicStoreSettings(),
        adminFetchPrivateSettingsNote(),
        adminFetchAllReceiptsMap(),
      ]);
      setProducts(prods);
      setCategories(cats);
      setOrders(ords);
      setCoupons(cpns);
      setBlogPosts(posts);
      setCustomers(custs);
      setContacts(msgs);
      setReceiptsByOrderId(receiptsRes.byOrderId);
      setPersistedReceiptIds(receiptsRes.persistedReceiptIds);
      setReceiptsRulesPending(receiptsRes.rulesPending);
      const baseCfg = cfg || publicSettingsRef.current;
      setSettingsForm({
        ...baseCfg,
        deliveryRatesNote: privateNote || baseCfg.deliveryRatesNote || '',
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to load admin records from Firestore.';
      setLoadError(msg);
    } finally {
      setDataLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isAdmin) {
      void loadAdminData();
    }
  }, [isAdmin, loadAdminData]);

  const syncAll = useCallback(async () => {
    await Promise.all([loadAdminData(), refreshCatalog()]);
  }, [loadAdminData, refreshCatalog]);

  const stats = useMemo(() => {
    const activeOrders = orders.filter((o) => o.status !== 'Cancelled' && o.status !== 'Returned');
    const pendingReview = orders.filter((o) => normalizeOrderStatus(o.status) === 'pending_manual_review');
    const confirmedOrders = orders.filter((o) => o.status === 'Confirmed');
    const processingOrders = orders.filter((o) => o.status === 'Processing');
    const shippedOrders = orders.filter((o) => o.status === 'Shipped');
    const deliveredOrders = orders.filter((o) => o.status === 'Delivered');
    const cancelledOrders = orders.filter((o) => o.status === 'Cancelled' || o.status === 'Returned');
    const verifiedRevenue = activeOrders
      .filter((o) => o.pricingVerified)
      .reduce((sum, o) => sum + (o.verifiedTotal ?? o.total ?? 0), 0);
    const estActiveRevenue = activeOrders.reduce(
      (sum, o) => sum + (o.estimatedTotal ?? o.total ?? 0),
      0
    );
    const estimatedPipeline = activeOrders
      .filter((o) => !o.pricingVerified)
      .reduce((sum, o) => sum + (o.estimatedTotal ?? o.total ?? 0), 0);
    const archivedCount = products.filter((p) => p.isArchived).length;
    const lowStock = products.filter((p) => !p.isArchived && p.stock <= 5).length;
    return {
      totalOrders: orders.length,
      pendingOrders: pendingReview.length,
      confirmedOrders: confirmedOrders.length,
      processingOrders: processingOrders.length,
      shippedOrders: shippedOrders.length,
      deliveredOrders: deliveredOrders.length,
      cancelledOrders: cancelledOrders.length,
      verifiedRevenue,
      estActiveRevenue,
      estimatedPipeline,
      totalProducts: products.length,
      archivedCount,
      lowStockProducts: lowStock,
      activeCoupons: coupons.filter((c) => c.isActive).length,
      publishedBlogPosts: blogPosts.filter((b) => b.published).length,
      totalBlogPosts: blogPosts.length,
    };
  }, [orders, products, coupons, blogPosts]);

  const handleCopyUid = () => {
    if (!firebaseUser?.uid) return;
    if (navigator.clipboard) {
      navigator.clipboard.writeText(firebaseUser.uid).catch(() => undefined);
    }
    showToast('Firebase Auth UID copied to clipboard.', 'success');
  };

  useEffect(() => {
    if (!redirectAuthError) return;
    const formatted = formatFirebaseAuthError(redirectAuthError, 'en', 'google');
    if (!formatted.isCancelled) {
      setAuthError(formatted.message);
      setOfferRedirectFallback(formatted.offerRedirectFallback);
    }
    clearRedirectAuthError();
  }, [redirectAuthError, clearRedirectAuthError]);

  const handleGoogleLogin = async () => {
    setAuthError(null);
    setOfferRedirectFallback(false);
    setAuthBusy(true);
    try {
      await signInWithGoogle();
      await recheckAdminStatus();
    } catch (err) {
      console.error('Admin Google sign-in error:', err);
      const formatted = formatFirebaseAuthError(err, 'en', 'google');
      if (formatted.isCancelled) return;
      setAuthError(formatted.message);
      setOfferRedirectFallback(formatted.offerRedirectFallback);
    } finally {
      setAuthBusy(false);
    }
  };

  const handleGoogleRedirectLogin = async () => {
    setAuthError(null);
    setOfferRedirectFallback(false);
    setAuthBusy(true);
    try {
      await signInWithGoogleRedirect();
    } catch (err) {
      console.error('Admin Google redirect sign-in error:', err);
      const formatted = formatFirebaseAuthError(err, 'en', 'google');
      setAuthError(formatted.message);
      setAuthBusy(false);
    }
  };

  const handleEmailLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setOfferRedirectFallback(false);
    setAuthBusy(true);
    try {
      await signInWithEmailPassword(emailInput.trim(), passwordInput);
      setPasswordInput('');
      await recheckAdminStatus();
    } catch (err) {
      console.error('Admin email sign-in error:', err);
      const formatted = formatFirebaseAuthError(err, 'en', 'email');
      setAuthError(formatted.message);
    } finally {
      setAuthBusy(false);
    }
  };

  const prodImageUrlValid = isValidImageUrl(prodForm.imageUrl);

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prodImageUrlValid) {
      showToast(
        'Product image must be an https:// URL or a bundled /assets/ or /src/assets/ path. Base64/data URLs are blocked.',
        'error'
      );
      return;
    }
    setProdBusy(true);
    try {
      const cat = categories.find((c) => c.slug === prodForm.categorySlug);
      await adminSaveProduct({
        id: prodForm.id || undefined,
        name: prodForm.name,
        sku: prodForm.sku || undefined,
        brand: prodForm.brand || undefined,
        subcategory: prodForm.subcategory || undefined,
        categorySlug: prodForm.categorySlug,
        categoryName: cat?.name || prodForm.categorySlug,
        sellingPrice: Number(prodForm.sellingPrice),
        originalPrice: prodForm.originalPrice ? Number(prodForm.originalPrice) : undefined,
        supplierCost: Number(prodForm.supplierCost || 0),
        applicableExpenses: Number(prodForm.applicableExpenses || 0),
        stock: Number(prodForm.stock || 0),
        description: prodForm.description,
        imageUrl: prodForm.imageUrl.trim(),
        tags: prodForm.tags as PublicProduct['tags'],
        isArchived: prodForm.isArchived,
      });
      showToast(prodForm.id ? 'Product updated.' : 'Product created.', 'success');
      setProdForm(EMPTY_PROD_FORM);
      await syncAll();
    } catch (err) {
      console.error('Failed to save product:', err);
      showToast(
        toCustomerSafeError(
          err,
          lang,
          'প্রোডাক্ট সংরক্ষণ করা যায়নি। অনুগ্রহ করে তথ্য যাচাই করুন।',
          'Failed to save product.'
        ),
        'error'
      );
    } finally {
      setProdBusy(false);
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
      isArchived: Boolean(p.isArchived),
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleQuickStock = async (p: AdminProduct, nextStock: number) => {
    if (nextStock < 0) return;
    try {
      await adminUpdateProductStock(p.id, nextStock);
      await syncAll();
    } catch (err) {
      console.error('Failed to update product stock:', err);
      showToast(
        toCustomerSafeError(err, lang, 'স্টক আপডেট করা যায়নি।', 'Failed to update stock.'),
        'error'
      );
    }
  };

  const handleDeleteProduct = async (id: string) => {
    try {
      await adminDeleteProduct(id);
      setConfirmDelete(null);
      showToast(
        lang === 'bn' ? 'প্রোডাক্ট মুছে ফেলা হয়েছে।' : 'Product and private cost record deleted.',
        'info'
      );
      await syncAll();
    } catch (err) {
      console.error('Failed to delete product:', err);
      showToast(
        toCustomerSafeError(err, lang, 'প্রোডাক্ট মুছে ফেলা যায়নি।', 'Failed to delete product.'),
        'error'
      );
    }
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCatName.trim()) return;
    try {
      await adminSaveCategory({
        id: editingCatId || undefined,
        name: newCatName.trim(),
        parentGroup: newCatGroup,
      });
      showToast(editingCatId ? 'Category updated.' : 'Category added.', 'success');
      setNewCatName('');
      setEditingCatId(null);
      await syncAll();
    } catch (err) {
      console.error('Failed to save category:', err);
      showToast(
        toCustomerSafeError(err, lang, 'ক্যাটাগরি সংরক্ষণ করা যায়নি।', 'Failed to save category.'),
        'error'
      );
    }
  };

  const handleDeleteCategory = async (cat: Category) => {
    try {
      await adminDeleteCategory(cat.id);
      setConfirmDelete(null);
      showToast(
        lang === 'bn' ? `ক্যাটাগরি ${cat.name} মুছে ফেলা হয়েছে।` : `Deleted category ${cat.name}.`,
        'info'
      );
      await syncAll();
    } catch (err) {
      console.error('Failed to delete category:', err);
      showToast(
        toCustomerSafeError(err, lang, 'ক্যাটাগরি মুছে ফেলা যায়নি।', 'Failed to delete category.'),
        'error'
      );
    }
  };

  const getDraft = (order: Order): OrderDraft => orderDrafts[order.id] || buildOrderDraft(order);

  const patchDraft = (order: Order, patch: Partial<OrderDraft>) => {
    const base = getDraft(order);
    setOrderDrafts((prev) => ({
      ...prev,
      [order.id]: { ...base, ...patch },
    }));
  };

  const handleSaveOrderReview = async (order: Order) => {
    const draft = getDraft(order);
    const requiresVerifiedPricing =
      draft.status === 'Confirmed' ||
      draft.status === 'Processing' ||
      draft.status === 'Shipped' ||
      draft.status === 'Delivered';
    if (requiresVerifiedPricing && !draft.pricingVerified) {
      showToast(
        lang === 'bn'
          ? 'অর্ডারটি Confirmed/Processing/Shipped/Delivered করার আগে "মূল্য যাচাইকৃত" (Pricing Verified) চেকবক্সটি টিক দিন।'
          : 'Please check "Pricing Verified" before setting status to Confirmed, Processing, Shipped, or Delivered.',
        'error'
      );
      return;
    }
    const vSub = Math.max(0, Math.round(Number(draft.verifiedSubtotal) || 0));
    const vDel = Math.max(0, Math.round(Number(draft.verifiedDeliveryCharge) || 0));
    const vDisc = Math.max(0, Math.min(vSub, Math.round(Number(draft.verifiedDiscountAmount) || 0)));
    const vTot = Math.max(0, vSub + vDel - vDisc);
    setOrderBusyId(order.id);
    try {
      const res = await adminUpdateOrderReview(order, {
        status: draft.status,
        pricingVerified: draft.pricingVerified,
        verifiedSubtotal: vSub,
        verifiedDeliveryCharge: vDel,
        verifiedDiscountAmount: vDisc,
        verifiedTotal: vTot,
        paymentStatus: draft.paymentStatus,
        stockDeductedManually: draft.stockDeductedManually,
        adminReviewNote: draft.adminReviewNote,
        supplierOrderRef: draft.supplierOrderRef,
      });
      const stockSuffix =
        res.stockAdjusted === 'deduct'
          ? lang === 'bn'
            ? ' (স্টক স্বয়ংক্রিয়ভাবে কমানো হয়েছে)'
            : ' (stock deducted atomically)'
          : res.stockAdjusted === 'release'
          ? lang === 'bn'
            ? ' (স্টক পুনরায় ফেরত দেওয়া হয়েছে)'
            : ' (stock released atomically)'
          : '';
      const updatedOrderForReceipt: Order = {
        ...order,
        status: draft.status,
        pricingVerified: draft.pricingVerified,
        subtotal: draft.pricingVerified ? vSub : order.subtotal,
        deliveryCharge: draft.pricingVerified ? vDel : order.deliveryCharge,
        discountAmount: draft.pricingVerified ? vDisc : order.discountAmount,
        total: draft.pricingVerified ? vTot : order.total,
        verifiedSubtotal: vSub,
        verifiedDeliveryCharge: vDel,
        verifiedDiscountAmount: vDisc,
        verifiedTotal: vTot,
        paymentStatus: draft.paymentStatus,
        stockDeductedManually: res.stockAdjusted === 'deduct' ? true : res.stockAdjusted === 'release' ? false : draft.stockDeductedManually,
        updatedAt: new Date().toISOString(),
        statusHistory: [
          ...(order.statusHistory || []),
          {
            status: draft.status,
            timestamp: new Date().toISOString(),
            note: draft.adminReviewNote || 'Updated by store admin.',
            source: 'admin',
          },
        ],
      };

      let receiptSuffix = '';
      let receiptFailed = false;
      if (canIssueReceipt(draft.status, 'confirmation')) {
        try {
          const confirmRes = await adminEnsureReceiptForOrder(updatedOrderForReceipt, 'confirmation');
          if (confirmRes.created) {
            receiptSuffix = lang === 'bn' ? ' · কনফার্মেশন রশিদ তৈরি হয়েছে' : ' · Confirmation receipt created';
          }
          if (confirmRes.rulesPending) {
            setReceiptsRulesPending(true);
            receiptSuffix =
              lang === 'bn'
                ? ' · কনফার্মেশন রশিদ প্রিভিউ প্রস্তুত (স্থায়ী সংরক্ষণের জন্য প্রস্তাবিত নিয়ম চালু করুন)'
                : ' · Confirmation receipt preview ready (deploy proposed rules to persist)';
          }
          if (canIssueReceipt(draft.status, 'delivery')) {
            const delivRes = await adminEnsureReceiptForOrder(updatedOrderForReceipt, 'delivery');
            if (delivRes.created) {
              receiptSuffix = lang === 'bn' ? ' · চূড়ান্ত ডেলিভারি রশিদ তৈরি হয়েছে' : ' · Final delivery receipt created';
            }
            if (delivRes.rulesPending) {
              setReceiptsRulesPending(true);
              receiptSuffix =
                lang === 'bn'
                  ? ' · ডেলিভারি রশিদ প্রিভিউ প্রস্তুত (স্থায়ী সংরক্ষণের জন্য প্রস্তাবিত নিয়ম চালু করুন)'
                  : ' · Delivery receipt preview ready (deploy proposed rules to persist)';
            }
          }
        } catch (receiptErr) {
          receiptFailed = true;
          console.error(`[Admin] Receipt creation failed for order ${order.id}:`, receiptErr);
          const detail = toCustomerSafeError(
            receiptErr,
            lang,
            'অর্ডারের তথ্য যাচাই করুন।',
            'Please verify the order details.'
          );
          showToast(
            lang === 'bn'
              ? `অর্ডার সংরক্ষিত হয়েছে, কিন্তু ডিজিটাল রশিদ তৈরি করা যায়নি (${detail})।`
              : `Order review saved, but receipt creation failed (${detail}).`,
            'error'
          );
        }
      }

      if (!receiptFailed) {
        showToast(
          lang === 'bn'
            ? `${order.orderNumber}-এর তথ্য সংরক্ষিত হয়েছে${stockSuffix}${receiptSuffix}।`
            : `Saved verification & status for ${order.orderNumber}${stockSuffix}${receiptSuffix}.`,
          'success'
        );
      }
      await loadAdminData();
    } catch (err) {
      console.error('Failed to save order review:', err);
      showToast(
        toCustomerSafeError(err, lang, t.admin.stockInsufficientError, t.admin.stockInsufficientError),
        'error'
      );
    } finally {
      setOrderBusyId(null);
    }
  };

  const handleQuickOrderAction = async (order: Order, nextStatus: 'Confirmed' | 'Cancelled') => {
    const draft = getDraft(order);
    const vSub = Math.max(0, Math.round(Number(draft.verifiedSubtotal) || 0));
    const vDel = Math.max(0, Math.round(Number(draft.verifiedDeliveryCharge) || 0));
    const vDisc = Math.max(0, Math.min(vSub, Math.round(Number(draft.verifiedDiscountAmount) || 0)));
    const vTot = Math.max(0, vSub + vDel - vDisc);
    const nextPaymentStatus: OrderPaymentStatus =
      nextStatus === 'Confirmed' && draft.paymentStatus === 'unpaid_cod_pending'
        ? 'verified_cod'
        : draft.paymentStatus;
    setOrderBusyId(order.id);
    try {
      const res = await adminUpdateOrderReview(order, {
        status: nextStatus,
        pricingVerified: nextStatus === 'Confirmed' ? true : draft.pricingVerified,
        verifiedSubtotal: vSub,
        verifiedDeliveryCharge: vDel,
        verifiedDiscountAmount: vDisc,
        verifiedTotal: vTot,
        paymentStatus: nextPaymentStatus,
        stockDeductedManually: draft.stockDeductedManually,
        adminReviewNote:
          draft.adminReviewNote.trim() ||
          (nextStatus === 'Confirmed'
            ? 'Order confirmed after manual review.'
            : 'Order cancelled by store admin.'),
        supplierOrderRef: draft.supplierOrderRef,
      });
      const stockNote =
        res.stockAdjusted === 'deduct'
          ? lang === 'bn'
            ? ' স্টক কমানো হয়েছে।'
            : ' Stock deducted atomically.'
          : res.stockAdjusted === 'release'
          ? lang === 'bn'
            ? ' স্টক ফেরত দেওয়া হয়েছে।'
            : ' Stock released back to inventory.'
          : '';

      let receiptNote = '';
      let receiptFailed = false;
      if (nextStatus === 'Confirmed') {
        try {
          const updatedOrderForReceipt: Order = {
            ...order,
            status: 'Confirmed',
            pricingVerified: true,
            subtotal: vSub,
            deliveryCharge: vDel,
            discountAmount: vDisc,
            total: vTot,
            verifiedSubtotal: vSub,
            verifiedDeliveryCharge: vDel,
            verifiedDiscountAmount: vDisc,
            verifiedTotal: vTot,
            paymentStatus: nextPaymentStatus,
            updatedAt: new Date().toISOString(),
            statusHistory: [
              ...(order.statusHistory || []),
              {
                status: 'Confirmed',
                timestamp: new Date().toISOString(),
                note: draft.adminReviewNote.trim() || 'Order confirmed after manual review.',
                source: 'admin',
              },
            ],
          };
          const recRes = await adminEnsureReceiptForOrder(updatedOrderForReceipt, 'confirmation');
          if (recRes.created) {
            receiptNote = lang === 'bn' ? ' কনফার্মেশন রশিদ তৈরি হয়েছে।' : ' Confirmation receipt created.';
          } else if (recRes.rulesPending) {
            setReceiptsRulesPending(true);
            receiptNote =
              lang === 'bn'
                ? ' রশিদ দেখার জন্য প্রস্তুত (প্রস্তাবিত নিয়ম ডিপ্লয় হলে স্থায়ীভাবে সংরক্ষিত হবে)।'
                : ' Receipt preview ready (deploy proposed rules to persist snapshot).';
          }
        } catch (receiptErr) {
          receiptFailed = true;
          console.error(`[Admin] Confirmation receipt failed for order ${order.id}:`, receiptErr);
          const detail = toCustomerSafeError(
            receiptErr,
            lang,
            'অর্ডারের তথ্য যাচাই করুন।',
            'Please verify the order details.'
          );
          showToast(
            lang === 'bn'
              ? `${order.orderNumber} নিশ্চিত হয়েছে, কিন্তু কনফার্মেশন রশিদ তৈরি করা যায়নি (${detail})।`
              : `${order.orderNumber} confirmed, but confirmation receipt creation failed (${detail}).`,
            'error'
          );
        }
      }

      if (!receiptFailed) {
        showToast(
          `${order.orderNumber} → ${formatOrderStatusLabel(nextStatus, lang)}.${stockNote}${receiptNote}`,
          'success'
        );
      }
      await loadAdminData();
    } catch (err) {
      console.error('Failed to process quick order action:', err);
      showToast(
        toCustomerSafeError(err, lang, t.admin.stockInsufficientError, t.admin.stockInsufficientError),
        'error'
      );
    } finally {
      setOrderBusyId(null);
    }
  };

  const handleDeleteOrder = async (orderId: string) => {
    try {
      await adminDeleteOrder(orderId);
      setConfirmDelete(null);
      showToast(lang === 'bn' ? 'অর্ডার মুছে ফেলা হয়েছে।' : 'Order removed.', 'info');
      await loadAdminData();
    } catch (err) {
      console.error('Failed to delete order:', err);
      showToast(
        toCustomerSafeError(err, lang, 'অর্ডার মুছে ফেলা যায়নি।', 'Failed to delete order.'),
        'error'
      );
    }
  };

  const handleExportCsv = () => {
    const headers = [
      'Order Number',
      'Date',
      'Status',
      'Pricing Verified',
      'Payment Status',
      'Stock Deducted Manually',
      'Customer Name',
      'Mobile',
      'District',
      'Address',
      'Estimated Total (BDT)',
      'Verified Total (BDT)',
      'Coupon',
      'Supplier Ref',
      'Admin Note',
    ];
    const rows = orders.map((o) => [
      o.orderNumber,
      o.createdAt.slice(0, 10),
      o.status,
      o.pricingVerified ? 'Yes' : 'No',
      o.paymentStatus || 'unpaid_cod_pending',
      o.stockDeductedManually ? 'Yes' : 'No',
      o.customerName,
      o.mobile,
      o.address.district,
      `${o.address.fullAddress}, ${o.address.upazila}, ${o.address.division}`,
      o.estimatedTotal ?? o.total,
      o.pricingVerified ? o.verifiedTotal ?? o.total : '',
      o.couponCode || '',
      o.supplierOrderRef || '',
      o.adminReviewNote || '',
    ]);
    const csv = [headers, ...rows].map((row) => row.map((cell) => escapeCsvCell(cell)).join(',')).join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bazarmart-orders-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Orders CSV exported client-side.', 'success');
  };

  const handleDeleteContact = async (id: string) => {
    try {
      await adminDeleteContact(id);
      setConfirmDelete(null);
      showToast(lang === 'bn' ? 'বার্তা মুছে ফেলা হয়েছে।' : 'Message removed.', 'info');
      await loadAdminData();
    } catch (err) {
      console.error('Failed to delete contact message:', err);
      showToast(
        toCustomerSafeError(err, lang, 'বার্তা মুছে ফেলা যায়নি।', 'Could not delete message.'),
        'error'
      );
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      await adminSaveStoreSettings(settingsForm);
      showToast('Public and private store settings saved to Firestore.', 'success');
      await syncAll();
    } catch (err) {
      console.error('Failed to save store settings:', err);
      showToast(
        toCustomerSafeError(err, lang, 'সেটিংস সংরক্ষণ করা যায়নি।', 'Failed to save settings.'),
        'error'
      );
    } finally {
      setSavingSettings(false);
    }
  };

  const filteredProducts = useMemo(() => {
    const q = prodSearch.trim().toLowerCase();
    return products.filter((p) => {
      if (!showArchivedProducts && p.isArchived) return false;
      if (prodCatFilter !== 'all' && p.categorySlug !== prodCatFilter) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.categoryName.toLowerCase().includes(q)
      );
    });
  }, [products, prodSearch, prodCatFilter, showArchivedProducts]);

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

  // ---------------------------------------------------------------------------
  // AUTH & ALLOWLIST GATE
  // ---------------------------------------------------------------------------
  if (!authReady || adminCheckLoading) {
    return (
      <main className="min-h-[70vh] flex items-center justify-center px-4">
        <div className="bg-white rounded-2xl border border-[#E2E8F0] px-8 py-6 text-center space-y-2 shadow-sm">
          <RefreshCw className="w-6 h-6 text-[#1D4ED8] animate-spin mx-auto" />
          <p className="text-sm font-semibold text-[#0F172A]">Checking Firebase Admin Allowlist...</p>
        </div>
      </main>
    );
  }

  if (!firebaseUser) {
    return (
      <main className="min-h-[75vh] flex items-center justify-center px-4 py-10">
        <div className="w-full max-w-md bg-white rounded-3xl border border-[#D5D9D9] shadow-xl overflow-hidden">
          <div className="bg-gradient-to-br from-[#131921] to-[#232F3E] text-white p-6 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <BrandLogo variant="light" compact transparent />
              <div>
                <p className="text-[11px] font-bold text-[#F3A847] uppercase tracking-wide">
                  Allowlisted Owner Portal
                </p>
                <h1 className="font-display text-lg font-extrabold leading-tight">
                  Firebase Admin Sign In
                </h1>
              </div>
            </div>
            <span className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center text-[#FFD814]">
              <Lock className="w-5 h-5" />
            </span>
          </div>

          <div className="p-6 sm:p-7 space-y-4">
            <p className="text-xs sm:text-sm text-[#475569] leading-relaxed">
              Sign in with your verified Firebase Authentication account. Admin access is enforced exclusively by Firestore rules checking <code className="font-mono text-xs bg-[#F1F5F9] px-1 rounded">/admins/&#123;uid&#125;</code>.
            </p>

            {authError && (
              <div role="alert" className="bg-red-50 border border-red-200 text-red-700 rounded-xl px-3.5 py-2.5 text-xs font-semibold space-y-2">
                <p>{authError}</p>
                {offerRedirectFallback && (
                  <button
                    type="button"
                    disabled={authBusy}
                    onClick={() => void handleGoogleRedirectLogin()}
                    className="inline-flex items-center justify-center h-8 px-3 rounded-lg bg-white border border-red-300 text-red-800 hover:bg-red-100 text-[11px] font-bold transition-colors disabled:opacity-50"
                  >
                    Sign in with Google via redirect
                  </button>
                )}
              </div>
            )}

            <button
              type="button"
              disabled={authBusy}
              onClick={() => void handleGoogleLogin()}
              className="w-full h-11 rounded-xl bg-[#FFD814] hover:bg-[#F7CA00] border border-[#FCD200] text-[#0F1111] text-sm font-extrabold transition-colors disabled:opacity-50 btn-press"
            >
              {authBusy ? 'Signing in...' : 'Continue with Google'}
            </button>

            <div className="relative py-1">
              <div className="absolute inset-0 flex items-center"><div className="w-full border-t border-[#E2E8F0]" /></div>
              <div className="relative flex justify-center"><span className="bg-white px-2 text-[11px] font-semibold text-[#64748B]">or Email &amp; Password</span></div>
            </div>

            <form onSubmit={handleEmailLogin} className="space-y-3">
              <div>
                <label htmlFor="admin-email" className="block text-xs font-bold text-[#0F1111] mb-1">Email</label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-[#6B7280] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="admin-email"
                    type="email"
                    required
                    placeholder="you@domain.com"
                    value={emailInput}
                    onChange={(e) => setEmailInput(e.target.value)}
                    className="w-full h-11 pl-9 pr-3 rounded-xl border border-[#CBD5E1] text-sm"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="admin-pass" className="block text-xs font-bold text-[#0F1111] mb-1">Password</label>
                <input
                  id="admin-pass"
                  type="password"
                  required
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  className="w-full h-11 px-3 rounded-xl border border-[#CBD5E1] text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={authBusy}
                className="w-full h-11 rounded-xl bg-[#0F172A] hover:bg-[#1E293B] text-white text-sm font-bold disabled:opacity-50"
              >
                Sign In with Email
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

  if (!isEmailVerified) {
    return (
      <main className="min-h-[72vh] flex items-center justify-center px-4 py-10">
        <div className="w-full max-w-lg bg-white rounded-3xl border border-amber-200 shadow-lg p-6 sm:p-8 space-y-4">
          <div className="flex items-center gap-3 text-amber-700">
            <AlertTriangle className="w-7 h-7 shrink-0" />
            <div>
              <h1 className="font-display text-lg font-extrabold text-[#0F172A]">Verify Your Email First</h1>
              <p className="text-xs text-[#64748B]">{firebaseUser.email}</p>
            </div>
          </div>
          <p className="text-sm text-[#475569] leading-relaxed">
            Firestore rules require <code className="font-mono text-xs bg-[#F1F5F9] px-1 rounded">email_verified == true</code> before checking admin access. Click the verification link sent to your inbox, then refresh below.
          </p>
          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={async () => {
                await refreshFirebaseAuthUser();
                await recheckAdminStatus();
              }}
              className="h-10 px-4 rounded-xl bg-[#1D4ED8] text-white text-xs font-bold inline-flex items-center gap-1.5"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>I&apos;ve Verified — Refresh</span>
            </button>
            <button
              type="button"
              onClick={() => void resendFirebaseEmailVerification().then(() => showToast('Verification email sent.', 'success'))}
              className="h-10 px-4 rounded-xl border border-[#CBD5E1] text-xs font-bold text-[#0F172A]"
            >
              Resend Verification Email
            </button>
            <button
              type="button"
              onClick={() => logoutCustomer()}
              className="h-10 px-4 rounded-xl border border-red-200 text-xs font-bold text-[#DC2626]"
            >
              Sign Out
            </button>
          </div>
        </div>
      </main>
    );
  }

  if (!isAdmin) {
    return (
      <main className="min-h-[75vh] flex items-center justify-center px-4 py-10">
        <div className="w-full max-w-2xl bg-white rounded-3xl border border-[#E2E8F0] shadow-xl p-6 sm:p-8 space-y-5">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <div>
              <h1 className="font-display text-xl font-extrabold text-[#0F172A]">
                Account Not Allowlisted for Admin
              </h1>
              <p className="text-sm text-[#475569] mt-1">
                Signed in as <strong>{firebaseUser.email}</strong>.{' '}
                {adminAuthReason === 'disabled' ? (
                  <>
                    Your <code className="font-mono text-xs bg-[#F1F5F9] px-1 rounded">/admins/&#123;uid&#125;</code> document exists, but <code className="font-mono text-xs bg-[#F1F5F9] px-1 rounded">enabled</code> is not set to boolean <code className="font-mono text-xs bg-[#F1F5F9] px-1 rounded">true</code>.
                  </>
                ) : adminAuthReason === 'permission_denied' ? (
                  <>
                    Firestore denied reading your own <code className="font-mono text-xs bg-[#F1F5F9] px-1 rounded">/admins/&#123;uid&#125;</code> status document. This usually means the updated <code className="font-mono text-xs bg-[#F1F5F9] px-1 rounded">firestore.rules</code> have not been deployed to production yet.
                  </>
                ) : (
                  <>
                    No enabled admin allowlist document was found at <code className="font-mono text-xs bg-[#F1F5F9] px-1 rounded">/admins/&#123;uid&#125;</code>.
                  </>
                )}
              </p>
            </div>
          </div>

          <div className="bg-[#F8FAFC] border border-[#CBD5E1] rounded-2xl p-4 space-y-2">
            <p className="text-xs font-bold text-[#334155]">Your Verified Firebase Auth UID</p>
            <div className="flex flex-wrap items-center gap-2">
              <code data-testid="admin-uid-value" className="flex-1 min-w-[200px] font-mono text-xs sm:text-sm bg-white border border-[#E2E8F0] rounded-lg px-3 py-2 text-[#0F172A] break-all">
                {firebaseUser.uid}
              </code>
              <button
                type="button"
                onClick={handleCopyUid}
                className="h-9 px-3.5 rounded-lg bg-[#0F172A] text-white text-xs font-bold inline-flex items-center gap-1.5"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>Copy UID</span>
              </button>
            </div>
          </div>

          <div className="bg-[#EFF6FF] border border-[#BFDBFE] rounded-2xl p-4 text-xs text-[#0B1F3A] space-y-1.5 leading-relaxed">
            <p className="font-bold">One-Time Setup in Firebase Console:</p>
            <ol className="list-decimal pl-5 space-y-1">
              <li>Open Firestore Database <code className="font-mono">ai-studio-bazarmartbd-ae3b439f-7ecf-45d1-8ac8-217acdd75ac4</code> in Firebase Console.</li>
              <li>Create collection <code className="font-mono font-bold">admins</code> with Document ID set to your exact UID above.</li>
              <li>Add field <code className="font-mono">enabled</code> (boolean) = <code className="font-mono">true</code> (and optionally <code className="font-mono">email</code> = <code className="font-mono">{firebaseUser.email}</code>).</li>
              <li>Ensure the approved hardened Firestore rules are deployed.</li>
              <li>Click <strong>Recheck Admin Access</strong> below.</li>
            </ol>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => void recheckAdminStatus()}
              className="h-10 px-4 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-bold inline-flex items-center gap-1.5"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Recheck Admin Access</span>
            </button>
            <button
              type="button"
              onClick={() => navigate('/')}
              className="h-10 px-4 rounded-xl border border-[#CBD5E1] text-xs font-bold text-[#0F172A]"
            >
              Back to Storefront
            </button>
            <button
              type="button"
              onClick={() => logoutCustomer()}
              className="h-10 px-4 rounded-xl border border-red-200 text-xs font-bold text-[#DC2626] ml-auto"
            >
              Sign Out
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
    { id: 'overview', label: t.admin.tabOverview, icon: LayoutDashboard },
    { id: 'orders', label: t.admin.tabOrders, icon: ShoppingCart, badge: stats.pendingOrders },
    { id: 'products', label: t.admin.tabProducts, icon: Package },
    { id: 'categories', label: t.admin.tabCategories, icon: FolderTree },
    { id: 'coupons', label: t.admin.tabCoupons, icon: Tag, badge: stats.activeCoupons },
    { id: 'blog', label: t.admin.tabBlog, icon: Newspaper, badge: stats.totalBlogPosts },
    { id: 'customers', label: lang === 'bn' ? 'গ্রাহক' : 'Customers', icon: Users },
    { id: 'messages', label: t.admin.tabContacts, icon: Mail, badge: contacts.length },
    { id: 'inventory', label: lang === 'bn' ? 'ইনভেন্টরি' : 'Inventory', icon: Boxes, badge: stats.lowStockProducts },
    { id: 'supplier', label: 'ShopeMart (Manual)', icon: Plug },
    { id: 'migration', label: t.admin.tabMigration, icon: Database },
    { id: 'settings', label: t.admin.tabSettings, icon: Settings },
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
              {t.admin.subtitle} · {firebaseUser.email}
            </p>
            <h1 className="font-display text-xl sm:text-2xl font-extrabold text-[#0F172A]">
              {t.admin.title}
            </h1>
          </div>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            disabled={dataLoading}
            onClick={() => void loadAdminData()}
            className="h-9 px-3 rounded-lg border border-[#CBD5E1] bg-white text-xs font-semibold text-[#334155] hover:bg-[#F8FAFC] inline-flex items-center gap-1.5"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${dataLoading ? 'animate-spin' : ''}`} />
            <span>{t.admin.refreshData}</span>
          </button>
          <button
            type="button"
            onClick={() => navigate('/')}
            className="h-9 px-3.5 rounded-lg border border-[#CBD5E1] bg-white text-xs font-semibold text-[#334155] hover:bg-[#F8FAFC]"
          >
            {lang === 'bn' ? 'স্টোর দেখুন' : 'View Store'}
          </button>
          <button
            type="button"
            onClick={() => logoutCustomer()}
            className="h-9 px-3.5 rounded-lg border border-red-200 bg-red-50 text-xs font-bold text-[#DC2626] hover:bg-red-100 inline-flex items-center gap-1.5"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>{t.nav.signOut}</span>
          </button>
        </div>
      </div>

      {loadError && (
        <div role="alert" className="mb-6 bg-red-50 border border-red-200 text-red-700 rounded-xl px-4 py-3 text-xs font-semibold">
          {loadError}
        </div>
      )}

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
          {tab === 'overview' && (
            <>
              <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex items-start gap-3">
                <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-bold text-amber-900">{t.admin.manualModeBannerTitle}</p>
                  <p className="text-xs text-amber-800 mt-0.5 leading-relaxed">{t.admin.manualModeBannerDesc}</p>
                </div>
              </div>

              <div className="grid grid-cols-2 lg:grid-cols-5 gap-3.5">
                {[
                  { label: t.admin.kpiTotalOrders, value: String(stats.totalOrders), tone: 'text-[#0B1F3A]' },
                  { label: t.admin.kpiPendingReview, value: String(stats.pendingOrders), tone: 'text-amber-700' },
                  { label: t.admin.kpiConfirmed, value: String(stats.confirmedOrders), tone: 'text-blue-700' },
                  { label: t.admin.kpiProcessing, value: String(stats.processingOrders), tone: 'text-indigo-700' },
                  { label: t.admin.kpiShipped, value: String(stats.shippedOrders), tone: 'text-cyan-700' },
                  { label: t.admin.kpiDelivered, value: String(stats.deliveredOrders), tone: 'text-emerald-700' },
                  { label: t.admin.kpiCancelled, value: String(stats.cancelledOrders), tone: 'text-red-700' },
                  { label: t.admin.kpiEstRevenue, value: formatBDT(stats.estActiveRevenue), tone: 'text-[#0B1F3A]' },
                  { label: t.admin.kpiVerifiedRevenue, value: formatBDT(stats.verifiedRevenue), tone: 'text-emerald-700' },
                  { label: t.admin.kpiLowStock, value: String(stats.lowStockProducts), tone: stats.lowStockProducts > 0 ? 'text-amber-700' : 'text-[#0B1F3A]' },
                ].map((kpi) => (
                  <div key={kpi.label} className="bg-white rounded-2xl border border-[#E2E8F0] p-4 shadow-sm">
                    <p className="text-xs text-[#64748B]">{kpi.label}</p>
                    <p className={`font-display text-xl sm:text-2xl font-extrabold tabular-nums mt-1 ${kpi.tone}`}>
                      {kpi.value}
                    </p>
                  </div>
                ))}
              </div>

              <div className="bg-white rounded-2xl border border-[#E2E8F0] p-6 space-y-3">
                <h2 className="font-display text-base font-bold text-[#0F172A]">
                  {lang === 'bn' ? 'দ্রুত কার্যক্রম' : 'Quick Actions'}
                </h2>
                <div className="flex flex-wrap gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setOrderStatusFilter('pending_manual_review');
                      setTab('orders');
                    }}
                    className="h-10 px-4 rounded-lg bg-[#FFFBEB] border border-[#FCD34D] text-xs font-bold text-[#92400E]"
                  >
                    {t.admin.reviewPendingNow} ({stats.pendingOrders})
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setLowStockOnly(true);
                      setTab('inventory');
                    }}
                    className="h-10 px-4 rounded-lg bg-red-50 border border-red-200 text-xs font-bold text-red-800"
                  >
                    {t.admin.kpiLowStock}: {stats.lowStockProducts}
                  </button>
                  <button type="button" onClick={() => setTab('products')} className="h-10 px-4 rounded-lg bg-[#F0FDF4] border border-[#BBF7D0] text-xs font-bold text-[#166534]">
                    + {lang === 'bn' ? 'প্রোডাক্ট যোগ করুন' : 'Add Product'}
                  </button>
                  <button type="button" onClick={() => setTab('blog')} className="h-10 px-4 rounded-lg bg-[#F8FAFC] border border-[#CBD5E1] text-xs font-bold text-[#0F172A]">
                    + {lang === 'bn' ? 'ব্লগ লিখুন' : 'Publish Blog / Update'}
                  </button>
                  <button type="button" onClick={() => setTab('migration')} className="h-10 px-4 rounded-lg bg-[#EFF6FF] border border-[#BFDBFE] text-xs font-bold text-[#1D4ED8]">
                    {t.admin.tabMigration}
                  </button>
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-[#E2E8F0] p-6 space-y-2">
                <h2 className="font-display text-base font-bold text-[#0F172A]">
                  Zero-Cost Architecture Status
                </h2>
                <p className="text-sm text-[#475569]">
                  <strong>Mode:</strong> Firebase Spark / Starter Tier (Client SDK + Cloud Firestore only — no <code className="font-mono text-xs">firebase-admin</code>, no billing, no Firebase Storage).
                </p>
                <p className="text-sm text-[#475569]">
                  <strong>ShopeMart Bangladesh:</strong> Not configured — manual fulfillment workflow active.
                </p>
              </div>
            </>
          )}

          {tab === 'coupons' && (
            <AdminCouponsTab
              coupons={coupons}
              showOnHomepage={Boolean(settingsForm.showCouponsOnHomepage)}
              onRefresh={syncAll}
              showToast={showToast}
            />
          )}

          {tab === 'blog' && (
            <AdminBlogTab
              posts={blogPosts}
              onRefresh={syncAll}
              showToast={showToast}
              onPreview={(slug) => navigate(`/blog/${slug}`)}
            />
          )}

          {tab === 'migration' && (
            <AdminMigrationTab onRefresh={syncAll} showToast={showToast} />
          )}

          {tab === 'products' && (
            <div className="space-y-6">
              <form onSubmit={handleSaveProduct} className="bg-white rounded-2xl border border-[#E2E8F0] p-6 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-display text-base font-bold text-[#0F172A] flex items-center gap-2">
                    {prodForm.id ? <Pencil className="w-4 h-4 text-[#1D4ED8]" /> : <Plus className="w-4 h-4 text-[#1D4ED8]" />}
                    <span>{prodForm.id ? 'Edit Product' : 'Add New Product'}</span>
                  </h2>
                  {prodForm.id && (
                    <button type="button" onClick={() => setProdForm(EMPTY_PROD_FORM)} className="text-xs font-semibold text-[#64748B]">
                      Cancel Edit
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-sm">
                  <input required placeholder="Product Name" value={prodForm.name} onChange={(e) => setProdForm((p) => ({ ...p, name: e.target.value }))} className="h-10 px-3 rounded-lg border border-[#CBD5E1]" />
                  <input placeholder="SKU (optional)" value={prodForm.sku} onChange={(e) => setProdForm((p) => ({ ...p, sku: e.target.value }))} className="h-10 px-3 rounded-lg border border-[#CBD5E1]" />
                  <select value={prodForm.categorySlug} onChange={(e) => setProdForm((p) => ({ ...p, categorySlug: e.target.value }))} className="h-10 px-3 rounded-lg border border-[#CBD5E1] bg-white">
                    {categories.map((c) => <option key={c.id} value={c.slug}>{c.name}{c.isArchived ? ' (Archived)' : ''}</option>)}
                  </select>
                  <input required type="number" min={1} placeholder="Selling Price (৳)" value={prodForm.sellingPrice} onChange={(e) => setProdForm((p) => ({ ...p, sellingPrice: e.target.value }))} className="h-10 px-3 rounded-lg border border-[#CBD5E1] tabular-nums" />
                  <input type="number" min={0} placeholder="Original Price (৳, optional)" value={prodForm.originalPrice} onChange={(e) => setProdForm((p) => ({ ...p, originalPrice: e.target.value }))} className="h-10 px-3 rounded-lg border border-[#CBD5E1] tabular-nums" />
                  <input type="number" min={0} placeholder="Stock Quantity" value={prodForm.stock} onChange={(e) => setProdForm((p) => ({ ...p, stock: e.target.value }))} className="h-10 px-3 rounded-lg border border-[#CBD5E1] tabular-nums" />
                  <input type="number" min={0} placeholder="Supplier Cost (৳, admin-only)" value={prodForm.supplierCost} onChange={(e) => setProdForm((p) => ({ ...p, supplierCost: e.target.value }))} className="h-10 px-3 rounded-lg border border-[#CBD5E1] tabular-nums" />
                  <input type="number" min={0} placeholder="Expenses (৳, admin-only)" value={prodForm.applicableExpenses} onChange={(e) => setProdForm((p) => ({ ...p, applicableExpenses: e.target.value }))} className="h-10 px-3 rounded-lg border border-[#CBD5E1] tabular-nums" />
                  <input placeholder="Brand / Author" value={prodForm.brand} onChange={(e) => setProdForm((p) => ({ ...p, brand: e.target.value }))} className="h-10 px-3 rounded-lg border border-[#CBD5E1]" />

                  <div className="sm:col-span-2 lg:col-span-3 space-y-1">
                    <input
                      placeholder="Primary Image URL (https://... or /src/assets/... or /assets/...)"
                      value={prodForm.imageUrl}
                      onChange={(e) => setProdForm((p) => ({ ...p, imageUrl: e.target.value }))}
                      className={`w-full h-10 px-3 rounded-lg border ${
                        prodImageUrlValid ? 'border-[#CBD5E1]' : 'border-red-400 bg-red-50'
                      }`}
                    />
                    {!prodImageUrlValid && (
                      <p className="text-[11px] font-semibold text-red-600">
                        Only https:// URLs or bundled /assets/ and /src/assets/ paths are allowed (no base64/data URLs or http://).
                      </p>
                    )}
                    <p className="text-[11px] text-[#64748B]">
                      Supplier cost &amp; expenses are saved separately in admin-only <code className="font-mono">productCosts</code>.
                    </p>
                  </div>

                  <input placeholder="Short description" value={prodForm.description} onChange={(e) => setProdForm((p) => ({ ...p, description: e.target.value }))} className="h-10 px-3 rounded-lg border border-[#CBD5E1] sm:col-span-2 lg:col-span-3" />

                  <div className="sm:col-span-2 lg:col-span-3 flex flex-wrap items-center gap-4">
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
                    <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-800 cursor-pointer ml-auto">
                      <input
                        type="checkbox"
                        checked={prodForm.isArchived}
                        onChange={(e) => setProdForm((p) => ({ ...p, isArchived: e.target.checked }))}
                        className="accent-amber-600"
                      />
                      <span>Archived (hidden from storefront)</span>
                    </label>
                  </div>
                </div>
                <button type="submit" disabled={prodBusy || !prodImageUrlValid} className="h-10 px-5 rounded-lg bg-[#1D4ED8] text-white text-sm font-semibold disabled:opacity-60">
                  {prodBusy ? 'Saving...' : prodForm.id ? 'Update Product' : 'Save Product'}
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
                <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#334155] cursor-pointer">
                  <input type="checkbox" checked={showArchivedProducts} onChange={(e) => setShowArchivedProducts(e.target.checked)} className="accent-[#1D4ED8]" />
                  <span>Show Archived</span>
                </label>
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
                        <tr key={p.id} className={p.isArchived ? 'bg-slate-50/70' : ''}>
                          <td className="py-3 px-4">
                            <p className="font-medium text-[#0F172A] flex items-center gap-2">
                              <span>{p.name}</span>
                              {p.isArchived && (
                                <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-slate-200 text-slate-700">Archived</span>
                              )}
                            </p>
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
                            {confirmDelete?.type === 'product' && confirmDelete.id === p.id ? (
                              <span className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => void handleDeleteProduct(p.id)}
                                  className="h-7 px-2 rounded-lg bg-[#DC2626] hover:bg-[#B91C1C] text-white text-[11px] font-bold"
                                >
                                  {t.common.confirmDelete}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDelete(null)}
                                  className="h-7 px-2 rounded-lg border border-[#CBD5E1] bg-white text-[11px] font-semibold text-[#334155]"
                                >
                                  {t.common.cancel}
                                </button>
                              </span>
                            ) : (
                              <>
                                <button type="button" onClick={() => handleEditProduct(p)} aria-label={`Edit ${p.name}`} className="text-[#1D4ED8] hover:bg-[#EFF6FF] p-1.5 rounded-lg">
                                  <Pencil className="w-4 h-4" />
                                </button>
                                <button type="button" onClick={() => setConfirmDelete({ type: 'product', id: p.id })} aria-label={`Delete ${p.name}`} className="text-[#94A3B8] hover:text-[#DC2626] p-1.5 rounded-lg">
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </>
                            )}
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
                      <p className="font-semibold text-[#0F172A] flex items-center gap-2">
                        <span>{cat.name}</span>
                        {cat.isArchived && <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-slate-200 text-slate-700">Archived</span>}
                      </p>
                      <p className="text-xs text-[#64748B]">{cat.parentGroup} · /{cat.slug}</p>
                    </div>
                    <div className="flex items-center gap-2.5">
                      <span className="text-xs text-[#475569] tabular-nums">
                        {products.filter((p) => p.categorySlug === cat.slug).length} items
                      </span>
                      {confirmDelete?.type === 'category' && confirmDelete.id === cat.id ? (
                        <span className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => void handleDeleteCategory(cat)}
                            className="h-7 px-2 rounded-lg bg-[#DC2626] hover:bg-[#B91C1C] text-white text-[11px] font-bold"
                          >
                            {t.common.confirmDelete}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDelete(null)}
                            className="h-7 px-2 rounded-lg border border-[#CBD5E1] bg-white text-[11px] font-semibold text-[#334155]"
                          >
                            {t.common.cancel}
                          </button>
                        </span>
                      ) : (
                        <>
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
                            onClick={() => setConfirmDelete({ type: 'category', id: cat.id })}
                            aria-label={`Delete ${cat.name}`}
                            className="p-1.5 text-[#94A3B8] hover:text-[#DC2626] rounded-lg"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'orders' && (
            <div className="space-y-4">
              <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex items-start gap-3">
                <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-bold text-amber-900">{t.admin.manualModeBannerTitle}</p>
                  <p className="text-xs text-amber-800 mt-0.5 leading-relaxed">{t.admin.manualModeBannerDesc}</p>
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-[#E2E8F0] p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display text-base font-bold text-[#0F172A]">
                      {t.admin.tabOrders} ({filteredOrders.length})
                    </h2>
                    <p className="text-xs text-[#64748B]">
                      {lang === 'bn'
                        ? 'নিশ্চিত করার আগে মূল্য, ডেলিভারি চার্জ ও স্টক যাচাই করুন। কনফার্ম করলে স্টক স্বয়ংক্রিয়ভাবে কমবে।'
                        : 'Manually verify prices, delivery charge, and stock before confirming. Confirming deducts stock atomically.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleExportCsv}
                    className="h-9 px-3.5 rounded-lg border border-[#CBD5E1] hover:bg-[#F8FAFC] text-xs font-bold text-[#0F172A] inline-flex items-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>{t.admin.exportCsv}</span>
                  </button>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      { value: 'pending_manual_review', label: `${t.admin.kpiPendingReview} (${stats.pendingOrders})` },
                      { value: 'all', label: `${t.admin.filterAll} (${stats.totalOrders})` },
                      { value: 'Confirmed', label: `${t.admin.kpiConfirmed} (${stats.confirmedOrders})` },
                      { value: 'Processing', label: `${t.admin.kpiProcessing} (${stats.processingOrders})` },
                      { value: 'Shipped', label: `${t.admin.kpiShipped} (${stats.shippedOrders})` },
                      { value: 'Delivered', label: `${t.admin.kpiDelivered} (${stats.deliveredOrders})` },
                      { value: 'Cancelled', label: `${t.admin.kpiCancelled} (${stats.cancelledOrders})` },
                    ] as Array<{ value: 'all' | OrderStatus; label: string }>
                  ).map((pill) => (
                    <button
                      key={pill.value}
                      type="button"
                      onClick={() => setOrderStatusFilter(pill.value)}
                      className={`h-8 px-3 rounded-lg text-xs font-semibold border transition-colors ${
                        orderStatusFilter === pill.value
                          ? 'bg-[#131921] text-white border-[#131921]'
                          : pill.value === 'pending_manual_review' && stats.pendingOrders > 0
                          ? 'bg-amber-50 text-amber-900 border-amber-300 hover:bg-amber-100'
                          : 'bg-white text-[#475569] border-[#CBD5E1] hover:bg-[#F8FAFC]'
                      }`}
                    >
                      {pill.label}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap gap-2.5">
                  <div className="relative flex-1 min-w-[200px]">
                    <Search className="w-4 h-4 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      placeholder={t.admin.searchOrders}
                      value={orderSearch}
                      onChange={(e) => setOrderSearch(e.target.value)}
                      className="w-full h-9 pl-9 pr-3 rounded-lg border border-[#CBD5E1] text-xs"
                    />
                  </div>
                  <select
                    value={orderStatusFilter}
                    onChange={(e) => setOrderStatusFilter(e.target.value as 'all' | OrderStatus)}
                    className="h-9 px-3 rounded-lg border border-[#CBD5E1] text-xs bg-white"
                  >
                    <option value="all">{t.admin.filterAll}</option>
                    {ORDER_STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {formatOrderStatusLabel(st, lang)}
                      </option>
                    ))}
                  </select>
                </div>

                {filteredOrders.length === 0 ? (
                  <p className="text-sm text-[#64748B]">{t.admin.noOrdersFound}</p>
                ) : (
                  <div className="space-y-3.5">
                    {filteredOrders.map((order) => {
                      const expanded = expandedOrderId === order.id;
                      const draft = getDraft(order);
                      const computedVerifiedTotal = Math.max(
                        0,
                        (Number(draft.verifiedSubtotal) || 0) +
                          (Number(draft.verifiedDeliveryCharge) || 0) -
                          (Number(draft.verifiedDiscountAmount) || 0)
                      );
                      const allowedStatuses = getAllowedNextOrderStatuses(order.status);
                      const isPending = normalizeOrderStatus(order.status) === 'pending_manual_review';
                      const canCancelRelease =
                        Boolean(order.stockDeductedManually) &&
                        (order.status === 'Confirmed' || order.status === 'Processing');
                      const estTotal = Math.round(order.estimatedTotal ?? order.total ?? 0);
                      const priceDiff =
                        hasVerifiedPriceChange(order) || Math.round(computedVerifiedTotal) !== estTotal;

                      return (
                        <div key={order.id} className="border border-[#E2E8F0] rounded-xl p-4 space-y-3 text-sm">
                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <button
                              type="button"
                              onClick={() => setExpandedOrderId(expanded ? null : order.id)}
                              className="text-left"
                            >
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-mono font-bold text-[#0B1F3A]">{order.orderNumber}</span>
                                <span
                                  className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                                    order.pricingVerified
                                      ? 'bg-emerald-100 text-emerald-800'
                                      : 'bg-amber-100 text-amber-800'
                                  }`}
                                >
                                  {order.pricingVerified
                                    ? lang === 'bn'
                                      ? 'মূল্য যাচাইকৃত'
                                      : 'Verified Price'
                                    : lang === 'bn'
                                    ? 'আনুমানিক — পর্যালোচনা বাকি'
                                    : 'Estimate — Pending Review'}
                                </span>
                                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                                  {formatOrderStatusLabel(order.status, lang)}
                                </span>
                                {order.stockDeductedManually && (
                                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-50 text-blue-800 border border-blue-200">
                                    {lang === 'bn' ? 'স্টক কাটা হয়েছে' : 'Stock Deducted'}
                                  </span>
                                )}
                                {canIssueReceipt(order.status, 'delivery') ? (
                                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200">
                                    {lang === 'bn' ? 'ডেলিভারি রশিদ প্রস্তুত' : 'Delivery Receipt Ready'}
                                  </span>
                                ) : canIssueReceipt(order.status, 'confirmation') ? (
                                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-sky-50 text-sky-800 border border-sky-200">
                                    {lang === 'bn' ? 'কনফার্মেশন রশিদ প্রস্তুত' : 'Confirmation Receipt Ready'}
                                  </span>
                                ) : null}
                              </div>
                              <p className="text-xs text-[#64748B] mt-0.5">
                                {order.customerName} · {order.mobile} · {order.address.district}
                              </p>
                            </button>

                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-bold tabular-nums mr-1">
                                {formatBDT(order.pricingVerified ? order.verifiedTotal ?? order.total : estTotal)}
                              </span>
                              <button
                                type="button"
                                onClick={() => setExpandedOrderId(expanded ? null : order.id)}
                                className="h-8 px-3 rounded-lg border border-[#CBD5E1] hover:border-[#1D4ED8] text-xs font-semibold text-[#0F172A]"
                              >
                                {expanded
                                  ? lang === 'bn'
                                    ? 'বন্ধ করুন'
                                    : 'Hide Review'
                                  : lang === 'bn'
                                  ? 'পর্যালোচনা করুন'
                                  : 'Review & Verify'}
                              </button>
                              {confirmDelete?.type === 'order' && confirmDelete.id === order.id ? (
                                <span className="inline-flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => void handleDeleteOrder(order.id)}
                                    className="h-8 px-2.5 rounded-lg bg-[#DC2626] hover:bg-[#B91C1C] text-white text-xs font-bold"
                                  >
                                    {t.common.confirmDelete}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDelete(null)}
                                    className="h-8 px-2.5 rounded-lg border border-[#CBD5E1] bg-white text-xs font-semibold text-[#334155]"
                                  >
                                    {t.common.cancel}
                                  </button>
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDelete({ type: 'order', id: order.id })}
                                  aria-label={`Delete order ${order.orderNumber}`}
                                  className="h-8 w-8 rounded-lg text-[#DC2626] hover:bg-red-50 flex items-center justify-center"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </div>

                          {expanded && (
                            <div className="pt-3 border-t border-[#F1F5F9] space-y-4">
                              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs text-[#475569] bg-[#F8FAFC] rounded-xl p-3">
                                <div className="space-y-1">
                                  <p>
                                    <strong>{lang === 'bn' ? 'ঠিকানা:' : 'Address:'}</strong>{' '}
                                    {order.address.fullAddress}, {order.address.upazila}, {order.address.district}, {order.address.division}
                                  </p>
                                  {order.address.instructions && (
                                    <p>
                                      <strong>{lang === 'bn' ? 'নির্দেশনা:' : 'Instructions:'}</strong> {order.address.instructions}
                                    </p>
                                  )}
                                  {order.email && <p><strong>Email:</strong> {order.email}</p>}
                                  {order.couponCode && <p><strong>Coupon:</strong> {order.couponCode}</p>}
                                </div>
                                <div className="space-y-1">
                                  <p><strong>{lang === 'bn' ? 'পণ্যসমূহ:' : 'Requested Items:'}</strong></p>
                                  <ul className="list-disc pl-4">
                                    {order.items.map((it, idx) => (
                                      <li key={idx}>
                                        {it.name} {it.variantLabel ? `(${it.variantLabel})` : ''} × {it.quantity} — Est. {formatBDT(it.lineTotal)}
                                      </li>
                                    ))}
                                  </ul>
                                </div>
                              </div>

                              {priceDiff && (
                                <div className="rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 text-xs text-amber-900 flex flex-wrap items-center justify-between gap-2">
                                  <span className="font-bold">{t.admin.estVsVerified}:</span>
                                  <span className="tabular-nums font-semibold">
                                    {formatBDT(estTotal)} → <strong className="text-[#0B1F3A]">{formatBDT(computedVerifiedTotal)}</strong>
                                  </span>
                                </div>
                              )}

                              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                                <div>
                                  <label className="block font-semibold text-[#334155] mb-1">
                                    {lang === 'bn' ? 'অর্ডার স্ট্যাটাস' : 'Order Status'}
                                  </label>
                                  <select
                                    value={draft.status}
                                    onChange={(e) => patchDraft(order, { status: e.target.value as OrderStatus })}
                                    className="w-full h-9 px-2 rounded-lg border border-[#CBD5E1] bg-white"
                                  >
                                    {allowedStatuses.map((st) => (
                                      <option key={st} value={st}>
                                        {formatOrderStatusLabel(st, lang)}
                                      </option>
                                    ))}
                                  </select>
                                </div>
                                <div>
                                  <label className="block font-semibold text-[#334155] mb-1">
                                    {lang === 'bn' ? 'পেমেন্ট স্ট্যাটাস' : 'Payment Status'}
                                  </label>
                                  <select
                                    value={draft.paymentStatus}
                                    onChange={(e) => patchDraft(order, { paymentStatus: e.target.value as OrderPaymentStatus })}
                                    className="w-full h-9 px-2 rounded-lg border border-[#CBD5E1] bg-white"
                                  >
                                    {PAYMENT_STATUSES.map((ps) => (
                                      <option key={ps.value} value={ps.value}>{ps.label}</option>
                                    ))}
                                  </select>
                                </div>
                                <div>
                                  <label className="block font-semibold text-[#334155] mb-1">
                                    {lang === 'bn' ? 'যাচাইকৃত সাবটোটাল (৳)' : 'Verified Subtotal (৳)'}
                                  </label>
                                  <input
                                    type="number"
                                    min={0}
                                    value={draft.verifiedSubtotal}
                                    onChange={(e) => patchDraft(order, { verifiedSubtotal: e.target.value })}
                                    className="w-full h-9 px-2.5 rounded-lg border border-[#CBD5E1] tabular-nums"
                                  />
                                </div>
                                <div>
                                  <label className="block font-semibold text-[#334155] mb-1">
                                    {lang === 'bn' ? 'যাচাইকৃত ডেলিভারি (৳)' : 'Verified Delivery (৳)'}
                                  </label>
                                  <input
                                    type="number"
                                    min={0}
                                    value={draft.verifiedDeliveryCharge}
                                    onChange={(e) => patchDraft(order, { verifiedDeliveryCharge: e.target.value })}
                                    className="w-full h-9 px-2.5 rounded-lg border border-[#CBD5E1] tabular-nums"
                                  />
                                </div>
                                <div>
                                  <label className="block font-semibold text-[#334155] mb-1">
                                    {lang === 'bn' ? 'যাচাইকৃত ছাড় (৳)' : 'Verified Discount (৳)'}
                                  </label>
                                  <input
                                    type="number"
                                    min={0}
                                    value={draft.verifiedDiscountAmount}
                                    onChange={(e) => patchDraft(order, { verifiedDiscountAmount: e.target.value })}
                                    className="w-full h-9 px-2.5 rounded-lg border border-[#CBD5E1] tabular-nums"
                                  />
                                </div>
                                <div>
                                  <label className="block font-semibold text-[#334155] mb-1">
                                    {lang === 'bn' ? 'চূড়ান্ত যাচাইকৃত মোট' : 'Computed Verified Total'}
                                  </label>
                                  <div className="h-9 px-2.5 rounded-lg bg-[#EFF6FF] border border-[#BFDBFE] flex items-center font-bold text-[#0B1F3A] tabular-nums">
                                    {formatBDT(computedVerifiedTotal)}
                                  </div>
                                </div>
                                <div className="sm:col-span-2">
                                  <label className="block font-semibold text-[#334155] mb-1">
                                    {lang === 'bn' ? 'ম্যানুয়াল সাপ্লায়ার রেফ (ShopeMart)' : 'Manual Supplier Order Ref (ShopeMart)'}
                                  </label>
                                  <input
                                    placeholder="Optional external order ID"
                                    value={draft.supplierOrderRef}
                                    onChange={(e) => patchDraft(order, { supplierOrderRef: e.target.value })}
                                    className="w-full h-9 px-2.5 rounded-lg border border-[#CBD5E1]"
                                  />
                                </div>
                                <div className="sm:col-span-2 lg:col-span-4 space-y-1">
                                  <label className="block font-semibold text-[#334155]">
                                    {t.admin.customerVisibleNoteLabel}
                                  </label>
                                  <input
                                    placeholder={t.admin.customerVisibleNoteHint}
                                    value={draft.adminReviewNote}
                                    onChange={(e) => patchDraft(order, { adminReviewNote: e.target.value })}
                                    className="w-full h-9 px-2.5 rounded-lg border border-[#CBD5E1]"
                                  />
                                  <p className="text-[11px] text-amber-700 font-medium">
                                    {t.admin.customerVisibleNoteHint}
                                  </p>
                                </div>
                              </div>

                              <div className="flex flex-wrap items-center gap-3 pt-1">
                                <label className="inline-flex items-center gap-2 text-xs font-semibold text-emerald-800 cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={draft.pricingVerified}
                                    onChange={(e) => patchDraft(order, { pricingVerified: e.target.checked })}
                                    className="w-4 h-4 accent-emerald-600"
                                  />
                                  <span>{lang === 'bn' ? 'মূল্য ও ডেলিভারি যাচাইকৃত' : 'Mark pricing & delivery verified'}</span>
                                </label>
                                <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#334155] cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={draft.stockDeductedManually}
                                    onChange={(e) => patchDraft(order, { stockDeductedManually: e.target.checked })}
                                    className="w-4 h-4 accent-[#1D4ED8]"
                                  />
                                  <span>{lang === 'bn' ? 'স্টক ইতিমধ্যে সমন্বয় করা হয়েছে' : 'Stock already adjusted'}</span>
                                </label>

                                <div className="flex flex-wrap items-center gap-2 ml-auto">
                                  {isPending && (
                                    <button
                                      type="button"
                                      disabled={orderBusyId === order.id}
                                      onClick={() => void handleQuickOrderAction(order, 'Confirmed')}
                                      className="h-9 px-3.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-60"
                                    >
                                      <CheckCircle2 className="w-3.5 h-3.5" />
                                      <span>{t.admin.quickConfirmDeduct}</span>
                                    </button>
                                  )}
                                  {canCancelRelease && (
                                    <button
                                      type="button"
                                      disabled={orderBusyId === order.id}
                                      onClick={() => void handleQuickOrderAction(order, 'Cancelled')}
                                      className="h-9 px-3.5 rounded-lg border border-red-300 bg-red-50 hover:bg-red-100 text-red-700 text-xs font-bold disabled:opacity-60"
                                    >
                                      {t.admin.quickCancelRelease}
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    disabled={orderBusyId === order.id}
                                    onClick={() => void handleSaveOrderReview(order)}
                                    className="h-9 px-4 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-60"
                                  >
                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                    <span>{orderBusyId === order.id ? t.common.saving : t.admin.saveReview}</span>
                                  </button>
                                </div>
                              </div>

                              <OrderReceiptsPanel
                                order={order}
                                uiLang={lang}
                                isAdmin
                                preloadedReceipts={
                                  receiptsByOrderId[order.id] && receiptsByOrderId[order.id].length > 0
                                    ? receiptsByOrderId[order.id]
                                    : undefined
                                }
                                preloadedPersistedIds={persistedReceiptIds}
                                preloadedRulesPending={receiptsRulesPending}
                                onToast={showToast}
                              />
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === 'customers' && (
            <div className="bg-white rounded-2xl border border-[#E2E8F0] p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="font-display text-base font-bold text-[#0F172A]">Registered Customers ({customers.length})</h2>
                <input placeholder="Search name, email, mobile..." value={custSearch} onChange={(e) => setCustSearch(e.target.value)} className="h-9 px-3 rounded-lg border border-[#CBD5E1] text-xs w-60" />
              </div>
              {filteredCustomers.length === 0 ? (
                <p className="text-sm text-[#64748B]">No registered customer accounts in Firestore yet.</p>
              ) : (
                <div className="divide-y divide-[#F1F5F9]">
                  {filteredCustomers.map((c) => (
                    <div key={c.id} className="py-3 flex justify-between text-sm">
                      <div>
                        <p className="font-semibold text-[#0F172A]">{c.fullName}</p>
                        <p className="text-xs text-[#64748B]">{c.email} · {c.mobile || 'No mobile saved'}</p>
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
                        {c.mobile && <p className="text-xs text-[#64748B]">{c.mobile}</p>}
                        <p className="text-xs text-[#475569] mt-1">{c.message}</p>
                        <p className="text-[11px] text-[#94A3B8] mt-1">{c.createdAt.slice(0, 10)}</p>
                      </div>
                      {confirmDelete?.type === 'contact' && confirmDelete.id === c.id ? (
                        <span className="inline-flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => void handleDeleteContact(c.id)}
                            className="h-7 px-2 rounded-lg bg-[#DC2626] hover:bg-[#B91C1C] text-white text-[11px] font-bold"
                          >
                            {t.common.confirmDelete}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDelete(null)}
                            className="h-7 px-2 rounded-lg border border-[#CBD5E1] bg-white text-[11px] font-semibold text-[#334155]"
                          >
                            {t.common.cancel}
                          </button>
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDelete({ type: 'contact', id: c.id })}
                          aria-label="Delete message"
                          className="text-[#94A3B8] hover:text-[#DC2626] p-1"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'inventory' && (
            <div className="bg-white rounded-2xl border border-[#E2E8F0] p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-base font-bold text-[#0F172A]">Manual Inventory Levels</h2>
                  <p className="text-xs text-[#64748B]">
                    On Spark/Starter Tier, stock is never auto-deducted at checkout. Adjust quantities here after verifying an order.
                  </p>
                </div>
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#334155] cursor-pointer">
                  <input type="checkbox" checked={lowStockOnly} onChange={(e) => setLowStockOnly(e.target.checked)} className="accent-[#1D4ED8]" />
                  <span>Show Low Stock only (&lt;= 5)</span>
                </label>
              </div>
              <div className="divide-y divide-[#F1F5F9]">
                {products
                  .filter((p) => !lowStockOnly || (!p.isArchived && p.stock <= 5))
                  .map((p) => (
                    <div key={p.id} className="py-3 flex items-center justify-between text-sm">
                      <div>
                        <p className="font-medium text-[#0F172A]">
                          {p.name} {p.isArchived && <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-200 text-slate-700 ml-1">Archived</span>}
                        </p>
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

          {tab === 'supplier' && (
            <div className="bg-white rounded-2xl border border-[#E2E8F0] p-6 space-y-4">
              <div>
                <h2 className="font-display text-lg font-bold text-[#0F172A]">ShopeMart Bangladesh — Manual Fulfillment</h2>
                <p className="text-sm text-[#475569] mt-1">
                  Live API integration is <strong>not configured</strong> in this zero-cost static Starter Tier deployment. No supplier credentials or automated endpoints are active in browser code.
                </p>
              </div>
              <div className="p-4 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] text-xs text-[#334155] space-y-1.5 leading-relaxed">
                <p><strong>Current Workflow:</strong></p>
                <ol className="list-decimal pl-5 space-y-1">
                  <li>Open the <strong>Orders</strong> tab and review customer order requests marked <code className="font-mono">pending_manual_review</code>.</li>
                  <li>Confirm live stock, supplier cost, and delivery charge manually with ShopeMart or your courier.</li>
                  <li>Place the supplier order manually and record the reference ID in <strong>Manual Supplier Order Ref</strong>.</li>
                  <li>Mark pricing verified, adjust stock in the <strong>Inventory</strong> tab, and update the order status.</li>
                </ol>
              </div>
              <p className="text-xs text-[#64748B]">
                Legacy server-side supplier adapter scaffolding remains isolated inside <code className="font-mono">server/services/supplier/</code> for a future paid/backend upgrade if ever approved.
              </p>
            </div>
          )}

          {tab === 'settings' && (
            <form onSubmit={handleSaveSettings} className="bg-white rounded-2xl border border-[#E2E8F0] p-6 space-y-4">
              <h2 className="font-display text-lg font-bold text-[#0F172A]">Store, Delivery &amp; Homepage Controls</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1">Inside Dhaka Delivery (৳)</label>
                  <input type="number" min={0} value={settingsForm.deliveryChargeInsideDhaka} onChange={(e) => setSettingsForm((s) => ({ ...s, deliveryChargeInsideDhaka: Number(e.target.value) }))} className="w-full h-10 px-3 rounded-lg border border-[#CBD5E1] tabular-nums" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1">Outside Dhaka Delivery (৳)</label>
                  <input type="number" min={0} value={settingsForm.deliveryChargeOutsideDhaka} onChange={(e) => setSettingsForm((s) => ({ ...s, deliveryChargeOutsideDhaka: Number(e.target.value) }))} className="w-full h-10 px-3 rounded-lg border border-[#CBD5E1] tabular-nums" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1">Free Delivery Threshold (৳)</label>
                  <input type="number" min={0} value={settingsForm.freeDeliveryThreshold} onChange={(e) => setSettingsForm((s) => ({ ...s, freeDeliveryThreshold: Number(e.target.value) }))} className="w-full h-10 px-3 rounded-lg border border-[#CBD5E1] tabular-nums" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1">Return Window (Days)</label>
                  <input type="number" min={0} value={settingsForm.defaultReturnDays} onChange={(e) => setSettingsForm((s) => ({ ...s, defaultReturnDays: Number(e.target.value) }))} className="w-full h-10 px-3 rounded-lg border border-[#CBD5E1] tabular-nums" />
                </div>
                <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#F1F5F9]">
                  <div>
                    <p className="text-xs font-bold text-[#0F172A]">Delivery Rate Verification Status</p>
                    <p className="text-[11px] text-[#64748B]">
                      Keep unverified rates marked as pending until confirmed with your courier or supplier.
                    </p>
                  </div>
                  <span
                    className={`text-[11px] font-bold px-2.5 py-1 rounded-full border ${
                      settingsForm.deliveryRatesConfirmed
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                        : 'bg-amber-50 border-amber-200 text-amber-800'
                    }`}
                  >
                    {settingsForm.deliveryRatesConfirmed ? 'Confirmed Rates' : 'Pending Confirmation'}
                  </span>
                </div>
                <div className="sm:col-span-2 space-y-2">
                  <label className="flex items-center gap-2.5 text-sm text-[#334155] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={settingsForm.freeDeliveryEnabled !== false}
                      onChange={(e) => setSettingsForm((s) => ({ ...s, freeDeliveryEnabled: e.target.checked }))}
                      className="w-4 h-4 accent-[#1D4ED8]"
                    />
                    <span>Enable Free Delivery Threshold</span>
                  </label>
                  <label className="flex items-center gap-2.5 text-sm text-[#334155] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(settingsForm.deliveryRatesConfirmed)}
                      onChange={(e) => setSettingsForm((s) => ({ ...s, deliveryRatesConfirmed: e.target.checked }))}
                      className="w-4 h-4 accent-[#1D4ED8]"
                    />
                    <span>Mark delivery charges as confirmed by courier/supplier</span>
                  </label>
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-[#334155] mb-1">
                    Delivery Rate Internal Note (stored privately in <code className="font-mono">settings/private</code>)
                  </label>
                  <input
                    type="text"
                    maxLength={240}
                    value={settingsForm.deliveryRatesNote || ''}
                    onChange={(e) => setSettingsForm((s) => ({ ...s, deliveryRatesNote: e.target.value }))}
                    placeholder="e.g. Verified with courier contract on DD/MM/YYYY"
                    className="w-full h-10 px-3 rounded-lg border border-[#CBD5E1]"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-[#334155] mb-1">Announcement Bar Text</label>
                  <input type="text" value={settingsForm.announcementText} onChange={(e) => setSettingsForm((s) => ({ ...s, announcementText: e.target.value }))} className="w-full h-10 px-3 rounded-lg border border-[#CBD5E1]" />
                </div>

                <div className="sm:col-span-2 space-y-2.5 pt-2 border-t border-[#F1F5F9]">
                  <p className="text-xs font-bold text-[#0F172A]">Homepage Section Visibility</p>
                  <label className="flex items-center gap-2.5 text-sm text-[#334155] cursor-pointer">
                    <input type="checkbox" checked={settingsForm.showAnnouncementBar !== false} onChange={(e) => setSettingsForm((s) => ({ ...s, showAnnouncementBar: e.target.checked }))} className="w-4 h-4 accent-[#1D4ED8]" />
                    <span>Show Top Announcement Bar</span>
                  </label>
                  <label className="flex items-center gap-2.5 text-sm text-[#334155] cursor-pointer">
                    <input type="checkbox" checked={Boolean(settingsForm.showCouponsOnHomepage)} onChange={(e) => setSettingsForm((s) => ({ ...s, showCouponsOnHomepage: e.target.checked }))} className="w-4 h-4 accent-[#1D4ED8]" />
                    <span>Show Exclusive Discount Coupons on Homepage</span>
                  </label>
                  <label className="flex items-center gap-2.5 text-sm text-[#334155] cursor-pointer">
                    <input type="checkbox" checked={settingsForm.showBlogOnHomepage !== false} onChange={(e) => setSettingsForm((s) => ({ ...s, showBlogOnHomepage: e.target.checked }))} className="w-4 h-4 accent-[#1D4ED8]" />
                    <span>Show Blog &amp; Latest Updates on Homepage</span>
                  </label>
                </div>
              </div>
              <button type="submit" disabled={savingSettings} className="h-10 px-5 rounded-lg bg-[#1D4ED8] text-white text-sm font-semibold disabled:opacity-60">
                {savingSettings ? 'Saving...' : 'Save Settings'}
              </button>
            </form>
          )}
        </section>
      </div>
    </main>
  );
};
