import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  Boxes,
  CheckCircle2,
  Copy,
  Database,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FolderTree,
  Globe,
  Home,
  ImagePlus,
  Layers,
  LayoutDashboard,
  Loader2,
  Lock,
  LogOut,
  Mail,
  MessageCircle,
  Newspaper,
  Package,
  Phone,
  Plug,
  RefreshCw,
  Search,
  Settings,
  ShieldCheck,
  ShoppingCart,
  Sparkles,
  Star,
  Tag,
  Trash2,
  Truck,
  HelpCircle,
  Upload,
  Users,
  Wallet,
} from 'lucide-react';
import { usePageSeo, useStore } from '../context/StoreContext';
import { useLanguage } from '../context/LanguageContext';
import { BrandLogo } from '../components/BrandLogo';
import { AdminCouponsTab } from '../components/admin/AdminCouponsTab';
import { AdminBlogTab } from '../components/admin/AdminBlogTab';
import { AdminMigrationTab } from '../components/admin/AdminMigrationTab';
import { AdminAnalyticsPanel } from '../components/admin/AdminAnalyticsPanel';
import { AdminAppearanceTab } from '../components/admin/AdminAppearanceTab';
import { AdminMerchandisingTab } from '../components/admin/AdminMerchandisingTab';
import { AdminSuppliersTab } from '../components/admin/AdminSuppliersTab';
import { DropbazarOrderModal } from '../components/admin/DropbazarOrderModal';
import { dropbazarClient } from '../utils/dropbazarClient';
import { AdminInventoryTab } from '../components/admin/AdminInventoryTab';
import { AdminFinancialsPanel } from '../components/admin/AdminFinancialsPanel';
import { AdminCategoriesTab } from '../components/admin/AdminCategoriesTab';
import { AdminProductsTab, type ProductsInitialIntent } from '../components/admin/AdminProductsTab';
import { AdminAiAssistantTab } from '../components/admin/AdminAiAssistantTab';
import { computeAggregateSalesSummary } from '../utils/aiAssistantClient';
import { AdminSettingsTab } from '../components/admin/AdminSettingsTab';
import { AdminReviewsTab } from '../components/admin/AdminReviewsTab';
import { AdminGrowthHubTab } from '../components/admin/AdminGrowthHubTab';
import { AdminCourierReportsTab } from '../components/admin/AdminCourierReportsTab';
import { AdminDigitalTab } from '../components/admin/AdminDigitalTab';
import { mergeProductsWithBuiltInDigitals } from '../config/builtInDigitalCatalog';
import { mergeCategoriesWithCatalog } from '../config/categoryCatalog';
import { OrderReceiptsPanel } from '../components/OrderReceiptsPanel';
import { formatFirebaseAuthError, toCustomerSafeError } from '../utils/authErrors';
import { buildOrderFinancialSnapshot } from '../utils/financialSnapshots';
import { bdtToPaisa, formatPaisaAsBDT } from '../utils/money';
import { toCanonicalOrderStatus } from '../utils/orderLifecycle';
import { adminEnsureReceiptForOrder, adminFetchAllReceiptsMap } from '../utils/receiptDb';
import { canIssueReceipt } from '../utils/receiptEngine';
import {
  buildSupplierOrderCopyText,
  parseAdvanceDeliveryNote,
} from '../utils/advanceDelivery';
import {
  adminDeleteContact,
  adminDeleteOrder,
  adminFetchAllBlogPosts,
  adminFetchAllCategories,
  adminFetchAllCoupons,
  adminFetchAllOrders,
  adminFetchAllOrderFinancialSnapshots,
  adminFetchAllProducts,
  adminFetchContacts,
  adminFetchCustomers,
  adminFetchPrivateSettings,
  adminSaveStoreSettings,
  adminSnapshotOrderCostIfMissing,
  adminUpdateOrderReview,
  adminUpdateProductStock,
  fetchPublicStoreSettings,
} from '../utils/firestoreDb';
import { formatBDT } from '../utils/commerce';
import { escapeCsvCell, formatOrderStatusLabel, triggerBlobDownload } from '../utils/validation';
import {
  getAllowedNextOrderStatuses,
  hasVerifiedPriceChange,
  normalizeOrderStatus,
} from '../utils/orderWorkflow';
import {
  ORDER_STATUSES,
  type AdminProduct,
  type OrderFinancialSnapshot,
  type OrderReceipt,
  type BlogPost,
  type Category,
  type ContactSubmission,
  type CouponItem,
  type CustomerProfile,
  type Order,
  type OrderPaymentStatus,
  type OrderStatus,
  type StoreSettings,
} from '../types/commerce';

type AdminTab =
  | 'overview'
  | 'orders'
  | 'products'
  | 'digital'
  | 'ai-assistant'
  | 'categories'
  | 'coupons'
  | 'blog'
  | 'appearance'
  | 'merchandising'
  | 'customers'
  | 'reviews'
  | 'growth'
  | 'courier'
  | 'messages'
  | 'inventory'
  | 'supplier'
  | 'migration'
  | 'settings';

const PAYMENT_STATUSES: Array<{ value: OrderPaymentStatus; label: string }> = [
  { value: 'unpaid_cod_pending', label: 'Unpaid (COD Pending Review)' },
  { value: 'verified_cod', label: 'Verified (COD Confirmed)' },
  { value: 'paid', label: 'Paid (Collected)' },
  { value: 'refunded', label: 'Refunded' },
];

type CustomerRow = CustomerProfile & { orderCount: number };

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
    isAdmin,
    adminAuthReason,
    adminCheckLoading,
    recheckAdminStatus,
    signInWithGoogle,
    signInWithGoogleRedirect,
    redirectAuthError,
    clearRedirectAuthError,
    signInWithEmailPassword,
    logoutCustomer,
    refreshCatalog,
    settings: publicSettings,
    navigate,
    showToast,
  } = useStore();
  const { t, lang, toggleLang } = useLanguage();
  usePageSeo('Admin Dashboard', 'Allowlisted BazarMart BD store administration portal.', {
    canonicalPath: '/admin',
    robots: 'noindex, nofollow',
  });

  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [offerRedirectFallback, setOfferRedirectFallback] = useState(false);
  const [authBusyMethod, setAuthBusyMethod] = useState<'google' | 'email' | null>(null);
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [lockoutUntil, setLockoutUntil] = useState<number | null>(null);
  const [lockoutSecondsLeft, setLockoutSecondsLeft] = useState(0);
  const authBusy = authBusyMethod !== null;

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
  const [baselineSettings, setBaselineSettings] = useState<StoreSettings>(publicSettings);
  const [productsIntent, setProductsIntent] = useState<ProductsInitialIntent>(null);
  const mobileTabBarRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const bar = mobileTabBarRef.current;
    if (!bar) return;
    const activeBtn = bar.querySelector<HTMLButtonElement>(`[data-admin-tab="${tab}"]`);
    if (activeBtn) {
      activeBtn.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
    }
  }, [tab]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
        e.preventDefault();
        setProductsIntent('focusSearch');
        setTab('products');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const [orderSearch, setOrderSearch] = useState('');
  const [orderStatusFilter, setOrderStatusFilter] = useState<'all' | OrderStatus>('all');
  const [orderPaymentFilter, setOrderPaymentFilter] = useState<'all' | OrderPaymentStatus>('all');
  const [orderSupplierFilter, setOrderSupplierFilter] = useState<string>('all');
  const [expandedOrderId, setExpandedOrderId] = useState<string | null>(null);
  const [orderDrafts, setOrderDrafts] = useState<Record<string, OrderDraft>>({});
  const [orderBusyId, setOrderBusyId] = useState<string | null>(null);
  const [dropbazarModalOrder, setDropbazarModalOrder] = useState<Order | null>(null);
  const [receiptsByOrderId, setReceiptsByOrderId] = useState<Record<string, OrderReceipt[]>>({});
  const [persistedReceiptIds, setPersistedReceiptIds] = useState<string[]>([]);
  const [receiptsRulesPending, setReceiptsRulesPending] = useState(false);
  const [snapshotsByOrderId, setSnapshotsByOrderId] = useState<Map<string, OrderFinancialSnapshot>>(
    () => new Map()
  );
  const [snapshotsRulesPending, setSnapshotsRulesPending] = useState(false);

  const [custSearch, setCustSearch] = useState('');
  const [msgSearch, setMsgSearch] = useState('');
  const [savingSettings, setSavingSettings] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<{
    type: 'category' | 'order' | 'contact';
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
      const [prods, cats, ords, cpns, posts, custs, msgs, cfg, privateSettings, receiptsRes, snapshotsRes] = await Promise.all([
        adminFetchAllProducts(),
        adminFetchAllCategories(),
        adminFetchAllOrders(),
        adminFetchAllCoupons(),
        adminFetchAllBlogPosts(),
        adminFetchCustomers(),
        adminFetchContacts(),
        fetchPublicStoreSettings(),
        adminFetchPrivateSettings(),
        adminFetchAllReceiptsMap(),
        adminFetchAllOrderFinancialSnapshots(),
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
      setSnapshotsByOrderId(snapshotsRes.snapshots);
      setSnapshotsRulesPending(snapshotsRes.rulesPending);
      const baseCfg = cfg || publicSettingsRef.current;
      const mergedCfg: StoreSettings = {
        ...baseCfg,
        deliveryRatesNote: privateSettings.deliveryRatesNote || baseCfg.deliveryRatesNote || '',
        pricingMarginType: privateSettings.pricingMarginType,
        pricingMarginValue: privateSettings.pricingMarginValue,
      };
      setSettingsForm(mergedCfg);
      setBaselineSettings(mergedCfg);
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
    await Promise.all([loadAdminData(), refreshCatalog({ force: true })]);
  }, [loadAdminData, refreshCatalog]);

  const adminMergedCategories = useMemo(
    () => mergeCategoriesWithCatalog(categories, { includeArchived: true }),
    [categories]
  );

  const adminMergedDigitalProducts = useMemo(() => {
    const merged = mergeProductsWithBuiltInDigitals(products);
    return merged.filter(
      (p) =>
        p.productType === 'ebook' ||
        p.productType === 'digital' ||
        p.categorySlug === 'ebooks-digital-books' ||
        p.categorySlug === 'ebooks' ||
        p.categorySlug === 'digital-products'
    );
  }, [products]);

  // Strictly aggregate unit counts per product/category (no customer PII, order IDs, or payments)
  const assistantSalesSummary = useMemo(
    () => computeAggregateSalesSummary(orders, products),
    [orders, products]
  );

  const stats = useMemo(() => {
    const activeOrders = orders.filter((o) => o.status !== 'Cancelled' && o.status !== 'Returned');
    const pendingReview = orders.filter((o) => normalizeOrderStatus(o.status) === 'pending_manual_review');
    const confirmedOrders = orders.filter((o) => o.status === 'Confirmed');
    const processingOrders = orders.filter((o) => o.status === 'Processing');
    const shippedOrders = orders.filter((o) => o.status === 'Shipped');
    const deliveredOrders = orders.filter((o) => o.status === 'Delivered');
    const cancelledOrders = orders.filter((o) => o.status === 'Cancelled');
    const returnedOrders = orders.filter((o) => o.status === 'Returned');
    const cancelledAndReturnedOrders = cancelledOrders.length + returnedOrders.length;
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
      returnedOrders: returnedOrders.length,
      cancelledAndReturnedOrders,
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

  useEffect(() => {
    if (!lockoutUntil) {
      setLockoutSecondsLeft(0);
      return;
    }
    const tick = () => {
      const remaining = Math.ceil((lockoutUntil - Date.now()) / 1000);
      if (remaining <= 0) {
        setLockoutUntil(null);
        setLockoutSecondsLeft(0);
      } else {
        setLockoutSecondsLeft(remaining);
      }
    };
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [lockoutUntil]);

  const handleGoogleLogin = async () => {
    setAuthError(null);
    setOfferRedirectFallback(false);
    setAuthBusyMethod('google');
    try {
      await signInWithGoogle();
      setFailedAttempts(0);
      setLockoutUntil(null);
      await recheckAdminStatus();
    } catch (err) {
      console.error('Admin Google sign-in error:', err);
      const formatted = formatFirebaseAuthError(err, 'en', 'google');
      if (formatted.isCancelled) return;
      setAuthError(formatted.message);
      setOfferRedirectFallback(formatted.offerRedirectFallback);
    } finally {
      setAuthBusyMethod(null);
    }
  };

  const handleGoogleRedirectLogin = async () => {
    setAuthError(null);
    setOfferRedirectFallback(false);
    setAuthBusyMethod('google');
    try {
      await signInWithGoogleRedirect();
    } catch (err) {
      console.error('Admin Google redirect sign-in error:', err);
      const formatted = formatFirebaseAuthError(err, 'en', 'google');
      setAuthError(formatted.message);
      setAuthBusyMethod(null);
    }
  };

  const handleEmailLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (lockoutUntil && lockoutUntil > Date.now()) {
      const secs = Math.ceil((lockoutUntil - Date.now()) / 1000);
      setAuthError(`Too many failed attempts. Please wait ${secs} seconds and try again.`);
      return;
    }
    const trimmedEmail = emailInput.trim();
    if (!trimmedEmail || !passwordInput) {
      setAuthError('Please enter both your admin email and password.');
      return;
    }
    setAuthError(null);
    setOfferRedirectFallback(false);
    setAuthBusyMethod('email');
    try {
      await signInWithEmailPassword(trimmedEmail, passwordInput);
      setPasswordInput('');
      setShowPassword(false);
      setFailedAttempts(0);
      setLockoutUntil(null);
      await recheckAdminStatus();
    } catch (err) {
      console.error('Admin email sign-in error:', err);
      const nextAttempts = failedAttempts + 1;
      setFailedAttempts(nextAttempts);
      if (nextAttempts >= 5) {
        const until = Date.now() + 30_000;
        setLockoutUntil(until);
        setAuthError('Too many failed attempts. Please wait 30 seconds before trying again.');
      } else {
        const formatted = formatFirebaseAuthError(err, 'en', 'email');
        setAuthError(formatted.message);
      }
    } finally {
      setAuthBusyMethod(null);
    }
  };

  const handlePatchLocalProduct = useCallback(
    (productId: string, patch: Partial<AdminProduct>) => {
      setProducts((prev) =>
        prev.map((item) => (item.id === productId ? { ...item, ...patch } : item))
      );
    },
    []
  );

  const handleRemoveLocalProduct = useCallback((productId: string) => {
    setProducts((prev) => prev.filter((item) => item.id !== productId));
  }, []);

  const handleUpsertLocalProduct = useCallback((product: AdminProduct) => {
    setProducts((prev) => {
      const idx = prev.findIndex((item) => item.id === product.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], ...product };
        return next;
      }
      return [product, ...prev];
    });
  }, []);

  const handleQuickStock = async (p: AdminProduct, nextStock: number) => {
    if (nextStock < 0) return;
    try {
      await adminUpdateProductStock(p.id, nextStock);
      const nextStatus: AdminProduct['status'] = p.isArchived
        ? 'archived'
        : nextStock <= 0
          ? 'out_of_stock'
          : p.status === 'out_of_stock'
            ? 'active'
            : p.status;
      const nextAvailability: AdminProduct['availability'] =
        nextStock <= 0 ? 'out_of_stock' : nextStock <= 5 ? 'low_stock' : 'in_stock';
      handlePatchLocalProduct(p.id, {
        stock: nextStock,
        status: nextStatus,
        availability: nextAvailability,
        updatedAt: new Date().toISOString(),
      });
    } catch (err) {
      console.error('Failed to update product stock:', err);
      showToast(
        toCustomerSafeError(err, lang, 'স্টক আপডেট করা যায়নি।', 'Failed to update stock.'),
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
      if (draft.status === 'Confirmed') {
        try {
          const snapRes = await adminSnapshotOrderCostIfMissing(updatedOrderForReceipt, products);
          if (snapRes.rulesPending) {
            setSnapshotsRulesPending(true);
          } else if (snapRes.snapshot) {
            setSnapshotsByOrderId((prev) => {
              const next = new Map(prev);
              next.set(snapRes.snapshot!.orderId, snapRes.snapshot!);
              return next;
            });
          }
        } catch (snapErr) {
          console.error(`[Admin] Cost snapshot failed for order ${order.id}:`, snapErr);
        }
      }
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
      if (
        (draft.status === 'Confirmed' || draft.status === 'Shipped' || draft.status === 'Delivered') &&
        firebaseUser
      ) {
        firebaseUser
          .getIdToken()
          .then((idToken) =>
            fetch('/api/admin/notify?action=status-update', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${idToken}`,
              },
              body: JSON.stringify({
                orderNumber: order.orderNumber,
                status: draft.status,
                customerPhone: order.mobile,
                customerEmail: order.email || '',
                trackingCode: order.courierTrackingCode || draft.supplierOrderRef || '',
                total: Math.round(Number(vTot ?? order.total) || 0),
              }),
            })
          )
          .catch(() => {});
      }
      setOrderDrafts((prev) => {
        if (!(order.id in prev)) return prev;
        const next = { ...prev };
        delete next[order.id];
        return next;
      });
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
          try {
            const snapRes = await adminSnapshotOrderCostIfMissing(updatedOrderForReceipt, products);
            if (snapRes.rulesPending) {
              setSnapshotsRulesPending(true);
            } else if (snapRes.snapshot) {
              setSnapshotsByOrderId((prev) => {
                const next = new Map(prev);
                next.set(snapRes.snapshot!.orderId, snapRes.snapshot!);
                return next;
              });
            }
          } catch (snapErr) {
            console.error(`[Admin] Cost snapshot failed for order ${order.id}:`, snapErr);
          }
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
      if (nextStatus === 'Confirmed' && firebaseUser) {
        firebaseUser
          .getIdToken()
          .then((idToken) =>
            fetch('/api/admin/notify?action=status-update', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${idToken}`,
              },
              body: JSON.stringify({
                orderNumber: order.orderNumber,
                status: nextStatus,
                customerPhone: order.mobile,
                customerEmail: order.email || '',
                trackingCode: order.courierTrackingCode || draft.supplierOrderRef || '',
                total: Math.round(Number(vTot ?? order.total) || 0),
              }),
            })
          )
          .catch(() => {});
      }
      setOrderDrafts((prev) => {
        if (!(order.id in prev)) return prev;
        const next = { ...prev };
        delete next[order.id];
        return next;
      });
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
    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
    triggerBlobDownload(blob, `bazarmart-orders-${new Date().toISOString().slice(0, 10)}.csv`);
    showToast(lang === 'bn' ? 'অর্ডার CSV ডাউনলোড হয়েছে।' : 'Orders CSV exported client-side.', 'success');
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
      setBaselineSettings({ ...settingsForm });
      showToast(
        lang === 'bn'
          ? 'স্টোর সেটিংস সফলভাবে সংরক্ষিত হয়েছে।'
          : 'Public and private store settings saved to Firestore.',
        'success'
      );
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



  const productById = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);

  const orderSupplierOptions = useMemo(() => {
    const sources = new Set<string>();
    products.forEach((p) => {
      if (p.supplierSource) sources.add(p.supplierSource);
    });
    return Array.from(sources).sort();
  }, [products]);

  const filteredOrders = useMemo(() => {
    const q = orderSearch.trim().toLowerCase();
    return orders.filter((o) => {
      if (orderStatusFilter !== 'all') {
        if (orderStatusFilter === 'pending_manual_review') {
          if (normalizeOrderStatus(o.status) !== 'pending_manual_review') return false;
        } else if (o.status !== orderStatusFilter) {
          return false;
        }
      }
      if (orderPaymentFilter !== 'all' && o.paymentStatus !== orderPaymentFilter) return false;
      if (orderSupplierFilter !== 'all') {
        const orderSuppliers = o.items.map((it) => productById.get(it.productId)?.supplierSource || 'unmapped');
        if (!orderSuppliers.includes(orderSupplierFilter)) return false;
      }
      if (!q) return true;
      return (
        o.orderNumber.toLowerCase().includes(q) ||
        o.customerName.toLowerCase().includes(q) ||
        o.mobile.includes(q)
      );
    });
  }, [orders, orderSearch, orderStatusFilter, orderPaymentFilter, orderSupplierFilter, productById]);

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

  const customerOrderStats = useMemo(() => {
    const byOwner = new Map<string, { ids: Set<string>; spent: number }>();
    const byMobile = new Map<string, { ids: Set<string>; spent: number }>();
    const touch = (map: Map<string, { ids: Set<string>; spent: number }>, key: string, orderId: string, amount: number) => {
      let bucket = map.get(key);
      if (!bucket) {
        bucket = { ids: new Set<string>(), spent: 0 };
        map.set(key, bucket);
      }
      if (!bucket.ids.has(orderId)) {
        bucket.ids.add(orderId);
        bucket.spent += amount;
      }
    };
    for (const o of orders) {
      const amount = o.status !== 'Cancelled' && o.status !== 'Returned' ? o.total || 0 : 0;
      if (o.ownerId) touch(byOwner, o.ownerId, o.id, amount);
      if (o.mobile) touch(byMobile, o.mobile, o.id, amount);
    }
    const result = new Map<string, { orderCount: number; totalSpent: number }>();
    for (const c of customers) {
      const seen = new Set<string>();
      let spent = 0;
      const ob = byOwner.get(c.id);
      if (ob) {
        for (const id of ob.ids) seen.add(id);
        spent += ob.spent;
      }
      const mb = c.mobile ? byMobile.get(c.mobile) : undefined;
      if (mb) {
        let overlap = false;
        for (const id of mb.ids) {
          if (seen.has(id)) overlap = true;
          else seen.add(id);
        }
        if (!overlap) {
          spent += mb.spent;
        } else {
          // Exact dedup when same customer matches by both ownerId and mobile
          spent = 0;
          for (const o of orders) {
            if (seen.has(o.id) && o.status !== 'Cancelled' && o.status !== 'Returned') {
              spent += o.total || 0;
            }
          }
        }
      }
      result.set(c.id, { orderCount: seen.size, totalSpent: spent });
    }
    return result;
  }, [customers, orders]);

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
              className="w-full h-11 rounded-xl bg-[#FFD814] hover:bg-[#F7CA00] border border-[#FCD200] text-[#0F1111] text-sm font-extrabold inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-50 btn-press cursor-pointer"
            >
              {authBusyMethod === 'google' && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{authBusyMethod === 'google' ? 'Signing in...' : 'Continue with Google'}</span>
            </button>

            <div className="relative py-1">
              <div className="absolute inset-0 flex items-center"><div className="w-full border-t border-[#E2E8F0]" /></div>
              <div className="relative flex justify-center"><span className="bg-white px-2.5 text-[11px] font-bold uppercase tracking-wider text-[#64748B]">OR</span></div>
            </div>

            <form onSubmit={handleEmailLogin} className="space-y-3" noValidate>
              <div>
                <label htmlFor="admin-email" className="block text-xs font-bold text-[#0F1111] mb-1">Admin Email</label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-[#6B7280] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="admin-email"
                    type="email"
                    autoComplete="email"
                    inputMode="email"
                    required
                    disabled={authBusy}
                    placeholder="you@domain.com"
                    value={emailInput}
                    onChange={(e) => {
                      setEmailInput(e.target.value);
                      if (authError && lockoutSecondsLeft <= 0) setAuthError(null);
                    }}
                    className="w-full h-11 pl-9 pr-3 rounded-xl border border-[#CBD5E1] text-sm focus:border-[#FA8900] focus:ring-2 focus:ring-[#FF9900]/30 focus:outline-none disabled:bg-[#F8FAFC] disabled:opacity-70"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="admin-pass" className="block text-xs font-bold text-[#0F1111] mb-1">Password</label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[#6B7280] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="admin-pass"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    required
                    disabled={authBusy}
                    placeholder="Enter your password"
                    value={passwordInput}
                    onChange={(e) => {
                      setPasswordInput(e.target.value);
                      if (authError && lockoutSecondsLeft <= 0) setAuthError(null);
                    }}
                    className="w-full h-11 pl-9 pr-11 rounded-xl border border-[#CBD5E1] text-sm focus:border-[#FA8900] focus:ring-2 focus:ring-[#FF9900]/30 focus:outline-none disabled:bg-[#F8FAFC] disabled:opacity-70"
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    aria-pressed={showPassword}
                    disabled={authBusy}
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg flex items-center justify-center text-[#6B7280] hover:text-[#0F1111] hover:bg-[#F1F5F9] transition-colors disabled:opacity-50 cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
              <button
                type="submit"
                disabled={authBusy || lockoutSecondsLeft > 0}
                className="w-full h-11 rounded-xl bg-[#0F172A] hover:bg-[#1E293B] text-white text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-50 btn-press cursor-pointer"
              >
                {authBusyMethod === 'email' && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>
                  {lockoutSecondsLeft > 0
                    ? `Try again in ${lockoutSecondsLeft}s`
                    : authBusyMethod === 'email'
                      ? 'Signing in...'
                      : 'Login'}
                </span>
              </button>
            </form>

            <button
              type="button"
              onClick={() => navigate('/')}
              className="w-full py-1.5 text-xs font-semibold text-[#475569] hover:text-[#131921] inline-flex items-center justify-center gap-1 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Return to storefront</span>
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
            <p className="text-xs font-bold text-[#334155]">Your Firebase Auth UID</p>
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

  const navGroups: Array<{
    title: string;
    items: Array<{
      id: AdminTab;
      label: string;
      icon: React.ComponentType<{ className?: string }>;
      badge?: number;
      tone?: 'warn' | 'default';
    }>;
  }> = [
    {
      title: lang === 'bn' ? 'ওভারভিউ ও অর্ডার' : 'Overview & Orders',
      items: [
        { id: 'overview', label: t.admin.tabOverview, icon: LayoutDashboard },
        { id: 'orders', label: t.admin.tabOrders, icon: ShoppingCart, badge: stats.pendingOrders, tone: 'warn' },
      ],
    },
    {
      title: lang === 'bn' ? 'ক্যাটালগ' : 'Catalog',
      items: [
        { id: 'products', label: t.admin.tabProducts, icon: Package, badge: stats.totalProducts - stats.archivedCount },
        { id: 'digital', label: lang === 'bn' ? 'ই-বুক ও ডিজিটাল' : 'eBooks & Digital', icon: BookOpen, badge: adminMergedDigitalProducts.length },
        { id: 'ai-assistant', label: lang === 'bn' ? 'AI অ্যাসিস্ট্যান্ট' : 'AI Assistant', icon: Sparkles },
        { id: 'categories', label: t.admin.tabCategories, icon: FolderTree },
        { id: 'inventory', label: lang === 'bn' ? 'ইনভেন্টরি' : 'Inventory', icon: Boxes, badge: stats.lowStockProducts, tone: 'warn' },
        { id: 'merchandising', label: lang === 'bn' ? 'কালেকশন ও ডিলস' : 'Collections & Deals', icon: Layers },
      ],
    },
    {
      title: lang === 'bn' ? 'মার্কেটিং ও কনটেন্ট' : 'Marketing & Content',
      items: [
        { id: 'coupons', label: t.admin.tabCoupons, icon: Tag, badge: stats.activeCoupons },
        { id: 'blog', label: t.admin.tabBlog, icon: Newspaper, badge: stats.totalBlogPosts },
        { id: 'appearance', label: lang === 'bn' ? 'ব্যানার ও সোশ্যাল' : 'Banners & Social', icon: ImagePlus },
      ],
    },
    {
      title: lang === 'bn' ? 'গ্রাহক ও অপারেশন' : 'Customers & Ops',
      items: [
        { id: 'customers', label: lang === 'bn' ? 'গ্রাহক' : 'Customers', icon: Users },
        { id: 'reviews', label: lang === 'bn' ? 'রিভিউ ও রেটিং' : 'Reviews & Ratings', icon: Star },
        { id: 'growth', label: lang === 'bn' ? 'Q&A, রিটার্ন ও অ্যালার্ট' : 'Q&A, Returns & Alerts', icon: HelpCircle },
        { id: 'courier', label: lang === 'bn' ? 'কুরিয়ার ও রিপোর্ট' : 'Courier & Reports', icon: Truck },
        { id: 'messages', label: t.admin.tabContacts, icon: Mail, badge: contacts.length },
        { id: 'supplier', label: lang === 'bn' ? 'সাপ্লায়ার ও ম্যাপিং' : 'Suppliers & Mapping', icon: Plug },
      ],
    },
    {
      title: lang === 'bn' ? 'সিস্টেম' : 'System',
      items: [
        { id: 'migration', label: t.admin.tabMigration, icon: Database },
        { id: 'settings', label: t.admin.tabSettings, icon: Settings },
      ],
    },
  ];

  const allNavItems = navGroups.flatMap((g) => g.items);
  const activeNavItem = allNavItems.find((item) => item.id === tab);

  return (
    <div className="min-h-screen flex flex-col">
      <header className="sticky top-0 z-30 bg-[#131921] text-white border-b border-white/10 shadow-sm">
        <div className="max-w-[1440px] mx-auto px-3 sm:px-4 lg:px-6 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => navigate('/')}
              title={lang === 'bn' ? 'হোম পেজে যান' : 'Go to Home Page'}
              className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 text-[#FFD814] flex items-center justify-center shrink-0 transition-colors cursor-pointer"
            >
              <ShieldCheck className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h1 className="font-display text-sm sm:text-base font-extrabold text-white truncate leading-tight">
                {activeNavItem?.label || t.admin.title}
              </h1>
              <p className="text-[11px] text-white/70 truncate leading-tight">
                {firebaseUser.email}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 ml-auto">
            <button
              type="button"
              onClick={() => {
                setProductsIntent('focusSearch');
                setTab('products');
              }}
              aria-label={lang === 'bn' ? 'পণ্য খুঁজুন' : 'Search products'}
              title={lang === 'bn' ? 'পণ্য খুঁজুন (Ctrl+K)' : 'Search Products (Ctrl+K)'}
              className="h-9 px-2.5 sm:px-3 rounded-lg bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-medium text-white inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Search className="w-4 h-4 text-[#FFD814]" />
              <span className="hidden sm:inline">{lang === 'bn' ? 'খুঁজুন...' : 'Search...'}</span>
              <kbd className="hidden md:inline text-[10px] font-mono px-1.5 py-0.5 rounded bg-black/25 border border-white/15 text-white/75">
                ⌘K
              </kbd>
            </button>
            <button
              type="button"
              onClick={() => navigate('/')}
              title={lang === 'bn' ? 'হোম পেজ' : 'Home Page'}
              className="h-9 px-2.5 sm:px-3 rounded-lg bg-[#FFD814] hover:bg-[#F7CA00] text-[#0F1111] text-xs font-extrabold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Home className="w-4 h-4" />
              <span>{lang === 'bn' ? 'হোম' : 'Home'}</span>
            </button>
            <button
              type="button"
              onClick={toggleLang}
              aria-label={lang === 'bn' ? 'Switch to English' : 'বাংলায় পরিবর্তন করুন'}
              className="h-9 px-2.5 rounded-lg bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-bold text-white inline-flex items-center gap-1 transition-colors cursor-pointer"
            >
              <Globe className="w-3.5 h-3.5 text-[#FFD814]" />
              <span>{lang === 'bn' ? 'EN' : 'বাংলা'}</span>
            </button>
            <button
              type="button"
              disabled={dataLoading}
              onClick={() => void loadAdminData()}
              aria-label={t.admin.refreshData}
              title={t.admin.refreshData}
              className="h-9 w-9 sm:w-auto sm:px-2.5 rounded-lg bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-semibold text-white inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${dataLoading ? 'animate-spin' : ''}`} />
              <span className="hidden xl:inline">{t.admin.refreshData}</span>
            </button>
            <button
              type="button"
              onClick={() => logoutCustomer()}
              aria-label={t.nav.signOut}
              title={t.nav.signOut}
              className="h-9 px-2.5 sm:px-3 rounded-lg bg-red-500/20 hover:bg-red-500/35 border border-red-400/40 text-xs font-bold text-red-100 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span className="hidden sm:inline">{t.nav.signOut}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 w-full max-w-[1440px] mx-auto px-3 sm:px-4 lg:px-6 py-4 sm:py-6 pb-10">
      {loadError && (
        <div role="alert" className="mb-5 bg-red-50 border border-red-200 text-red-700 rounded-xl px-4 py-3 text-xs font-semibold">
          {loadError}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-6 items-start">
        <aside className="lg:col-span-3 lg:sticky lg:top-[76px] bg-white rounded-2xl border border-[#E2E8F0] p-2.5">
          {/* Mobile horizontal bar */}
          <div ref={mobileTabBarRef} className="flex lg:hidden overflow-x-auto gap-1 no-scrollbar pb-0.5">
            {allNavItems.map(({ id, label, icon: Icon, badge, tone }) => (
              <button
                key={id}
                data-admin-tab={id}
                type="button"
                onClick={() => setTab(id)}
                className={`flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                  tab === id
                    ? 'bg-[#131921] text-white font-semibold'
                    : 'text-[#475569] hover:bg-[#F4F6FA]'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{label}</span>
                {typeof badge === 'number' && badge > 0 && (
                  <span
                    className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full tabular-nums ${
                      tab === id
                        ? 'bg-[#FFD814] text-[#0F1111]'
                        : tone === 'warn'
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-[#EFF6FF] text-[#1D4ED8]'
                    }`}
                  >
                    {badge}
                  </span>
                )}
              </button>
            ))}
          </div>

          {/* Desktop grouped vertical sidebar */}
          <nav aria-label="Admin sections" className="hidden lg:flex lg:flex-col gap-4 p-1">
            {navGroups.map((group) => (
              <div key={group.title} className="space-y-0.5">
                <p className="px-3 pb-1 text-[10px] font-bold uppercase tracking-wider text-[#94A3B8]">
                  {group.title}
                </p>
                {group.items.map(({ id, label, icon: Icon, badge, tone }) => {
                  const active = tab === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setTab(id)}
                      className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-[13px] transition-colors ${
                        active
                          ? 'bg-[#131921] text-white font-semibold'
                          : 'text-[#475569] hover:bg-[#F4F6FA] hover:text-[#0F172A] font-medium'
                      }`}
                    >
                      <span className="inline-flex items-center gap-2.5 min-w-0">
                        <Icon className="w-4 h-4 shrink-0" />
                        <span className="truncate">{label}</span>
                      </span>
                      {typeof badge === 'number' && badge > 0 && (
                        <span
                          className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full tabular-nums shrink-0 ${
                            active
                              ? 'bg-[#FFD814] text-[#0F1111]'
                              : tone === 'warn'
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-[#F1F5F9] text-[#475569]'
                          }`}
                        >
                          {badge}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            ))}
          </nav>
        </aside>

        <section className="lg:col-span-9 space-y-6">
          {tab === 'overview' && (
            <>
              {stats.archivedCount > 0 && (
                <div className="bg-[#EFF6FF] border border-[#BFDBFE] rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <Package className="w-5 h-5 text-[#1D4ED8] shrink-0 mt-0.5" />
                    <div>
                      <p className="text-sm font-bold text-[#0B1F3A]">
                        {lang === 'bn'
                          ? `${stats.archivedCount}টি ড্রাফট / আর্কাইভড পণ্য রিভিউয়ের অপেক্ষায়`
                          : `${stats.archivedCount} Draft / Archived Product${stats.archivedCount === 1 ? '' : 's'} Ready for Review`}
                      </p>
                      <p className="text-xs text-[#334155] mt-0.5">
                        {lang === 'bn'
                          ? 'ইমপোর্ট করা পণ্য ছবি, বিবরণ ও দাম যাচাই করে Active করলেই ওয়েবসাইটে লাইভ হবে।'
                          : 'Review photos, description, and price, then switch status to Active to publish live.'}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setProductsIntent('archived');
                      setTab('products');
                    }}
                    className="h-9 px-3.5 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-bold whitespace-nowrap cursor-pointer"
                  >
                    {lang === 'bn' ? 'ড্রাফট দেখুন ও পাবলিশ' : 'Review Drafts'}
                  </button>
                </div>
              )}

              <div className="grid grid-cols-2 lg:grid-cols-5 gap-3.5">
                {[
                  { label: t.admin.kpiTotalOrders, value: String(stats.totalOrders), tone: 'text-[#0B1F3A]' },
                  { label: t.admin.kpiPendingReview, value: String(stats.pendingOrders), tone: 'text-amber-700' },
                  { label: t.admin.kpiConfirmed, value: String(stats.confirmedOrders), tone: 'text-blue-700' },
                  { label: t.admin.kpiProcessing, value: String(stats.processingOrders), tone: 'text-indigo-700' },
                  { label: t.admin.kpiShipped, value: String(stats.shippedOrders), tone: 'text-cyan-700' },
                  { label: t.admin.kpiDelivered, value: String(stats.deliveredOrders), tone: 'text-emerald-700' },
                  { label: t.admin.kpiCancelled, value: String(stats.cancelledAndReturnedOrders), tone: 'text-red-700' },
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

              <AdminFinancialsPanel
                orders={orders}
                products={products}
                snapshotsByOrderId={snapshotsByOrderId}
                snapshotsRulesPending={snapshotsRulesPending}
                onSaveOrderCosts={async (order, manualItemCostsBdt, manualDeliveryCostBdt) => {
                  try {
                    const res = await adminSnapshotOrderCostIfMissing(order, products, {
                      manualItemCostsBdt,
                      manualDeliveryCostBdt,
                      manualOverride: true,
                    });
                    if (res.rulesPending) {
                      setSnapshotsRulesPending(true);
                      showToast(
                        lang === 'bn'
                          ? 'firestore.rules প্রকাশিত না হওয়া পর্যন্ত অর্ডার খরচ স্ন্যাপশট সংরক্ষণ করা যাবে না।'
                          : 'Publish the updated firestore.rules before saving order cost snapshots.',
                        'error'
                      );
                      return;
                    }
                    if (res.snapshot) {
                      setSnapshotsByOrderId((prev) => {
                        const next = new Map(prev);
                        next.set(res.snapshot!.orderId, res.snapshot!);
                        return next;
                      });
                      showToast(
                        lang === 'bn'
                          ? `${order.orderNumber}-এর সাপ্লায়ার খরচ স্ন্যাপশট সংরক্ষিত হয়েছে।`
                          : `Saved cost snapshot for ${order.orderNumber}.`,
                        'success'
                      );
                    }
                  } catch (err) {
                    showToast(
                      err instanceof Error ? err.message : 'Failed to save order cost snapshot.',
                      'error'
                    );
                  }
                }}
                lang={lang}
              />

              <AdminAnalyticsPanel
                orders={orders}
                products={products}
                snapshotsByOrderId={snapshotsByOrderId}
              />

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
                    className="h-10 px-4 rounded-lg bg-[#FFFBEB] border border-[#FCD34D] hover:bg-[#FEF3C7] text-xs font-bold text-[#92400E] transition-colors"
                  >
                    {t.admin.reviewPendingNow} ({stats.pendingOrders})
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setProductsIntent('lowStock');
                      setTab('products');
                    }}
                    className="h-10 px-4 rounded-lg bg-red-50 border border-red-200 hover:bg-red-100 text-xs font-bold text-red-800 transition-colors"
                  >
                    {t.admin.kpiLowStock}: {stats.lowStockProducts}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setProductsIntent('create');
                      setTab('products');
                    }}
                    className="h-10 px-4 rounded-lg bg-[#F0FDF4] border border-[#BBF7D0] hover:bg-[#DCFCE7] text-xs font-bold text-[#166534] inline-flex items-center gap-1.5 transition-colors"
                  >
                    <span>+ {lang === 'bn' ? 'প্রোডাক্ট যোগ করুন' : 'Add Product'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setProductsIntent('import');
                      setTab('products');
                    }}
                    className="h-10 px-4 rounded-lg bg-[#EFF6FF] border border-[#BFDBFE] hover:bg-[#DBEAFE] text-xs font-bold text-[#1D4ED8] inline-flex items-center gap-1.5 transition-colors"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>{lang === 'bn' ? 'ইমপোর্ট CSV/JSON' : 'Import CSV/JSON'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setProductsIntent('under1000');
                      setTab('products');
                    }}
                    className="h-10 px-4 rounded-lg bg-[#F8FAFC] border border-[#CBD5E1] hover:bg-[#F1F5F9] text-xs font-bold text-[#0F172A] inline-flex items-center gap-1.5 transition-colors"
                  >
                    <Wallet className="w-3.5 h-3.5 text-[#475569]" />
                    <span>{lang === 'bn' ? '৳১,০০০-এর নিচে' : 'Under ৳1,000'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setTab('appearance')}
                    className="h-10 px-4 rounded-lg bg-[#F8FAFC] border border-[#CBD5E1] hover:bg-[#F1F5F9] text-xs font-bold text-[#0F172A] transition-colors"
                  >
                    {lang === 'bn' ? 'ব্যানার ও সোশ্যাল' : 'Banners & Social'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setTab('blog')}
                    className="h-10 px-4 rounded-lg bg-[#F8FAFC] border border-[#CBD5E1] hover:bg-[#F1F5F9] text-xs font-bold text-[#0F172A] transition-colors"
                  >
                    + {lang === 'bn' ? 'ব্লগ লিখুন' : 'Publish Blog / Update'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setTab('settings')}
                    className="h-10 px-4 rounded-lg bg-[#F8FAFC] border border-[#CBD5E1] hover:bg-[#F1F5F9] text-xs font-bold text-[#334155] transition-colors"
                  >
                    {t.admin.tabSettings}
                  </button>
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-[#E2E8F0] p-5 sm:p-6 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-display text-base font-bold text-[#0F172A]">
                    {lang === 'bn' ? 'সাম্প্রতিক অর্ডার' : 'Recent Orders'}
                  </h2>
                  <button
                    type="button"
                    onClick={() => {
                      setOrderStatusFilter('all');
                      setTab('orders');
                    }}
                    className="text-xs font-bold text-[#1D4ED8] hover:underline cursor-pointer"
                  >
                    {lang === 'bn' ? 'সব দেখুন →' : 'View All →'}
                  </button>
                </div>
                {orders.length === 0 ? (
                  <p className="text-xs text-[#64748B]">
                    {lang === 'bn' ? 'এখনো কোনো অর্ডার নেই।' : 'No orders yet.'}
                  </p>
                ) : (
                  <div className="divide-y divide-[#F1F5F9]">
                    {orders.slice(0, 5).map((ord) => (
                      <button
                        key={ord.id}
                        type="button"
                        onClick={() => {
                          setOrderStatusFilter('all');
                          setExpandedOrderId(ord.id);
                          setTab('orders');
                        }}
                        className="w-full py-2.5 flex items-center justify-between gap-3 text-left hover:bg-[#F8FAFC] -mx-2 px-2 rounded-lg transition-colors cursor-pointer"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-[#0B1F3A] flex flex-wrap items-center gap-1.5">
                            <span className="font-mono">{ord.orderNumber}</span>
                            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                              {formatOrderStatusLabel(ord.status, lang)}
                            </span>
                          </p>
                          <p className="text-[11px] text-[#64748B] truncate mt-0.5">
                            {ord.customerName} · {ord.mobile} · {ord.address.district}
                          </p>
                        </div>
                        <span className="text-xs font-extrabold text-[#0F172A] tabular-nums shrink-0">
                          {formatBDT(ord.pricingVerified ? ord.verifiedTotal ?? ord.total : ord.estimatedTotal ?? ord.total)}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}

          {tab === 'coupons' && (
            <AdminCouponsTab
              coupons={coupons}
              orders={orders}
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

          {tab === 'appearance' && <AdminAppearanceTab showToast={showToast} />}

          {tab === 'merchandising' && (
            <AdminMerchandisingTab
              products={products}
              categories={categories}
              coupons={coupons}
              showToast={showToast}
              onPreview={(path) => navigate(path)}
            />
          )}

          {tab === 'migration' && (
            <AdminMigrationTab onRefresh={syncAll} showToast={showToast} lang={lang} />
          )}

          {tab === 'products' && (
            <AdminProductsTab
              products={products}
              categories={adminMergedCategories}
              lang={lang}
              initialIntent={productsIntent}
              onConsumeIntent={() => setProductsIntent(null)}
              onQuickStock={handleQuickStock}
              onRefreshAll={syncAll}
              onPatchLocalProduct={handlePatchLocalProduct}
              onRemoveLocalProduct={handleRemoveLocalProduct}
              onUpsertLocalProduct={handleUpsertLocalProduct}
              onOpenLivePage={(p) => navigate(`/product/${encodeURIComponent(p.slug || p.id)}`)}
              pricingMarginType={settingsForm.pricingMarginType === 'fixed' ? 'fixed' : 'percent'}
              pricingMarginValue={
                typeof settingsForm.pricingMarginValue === 'number' &&
                Number.isFinite(settingsForm.pricingMarginValue)
                  ? settingsForm.pricingMarginValue
                  : 30
              }
              showToast={showToast}
            />
          )}

          {tab === 'digital' && (
            <AdminDigitalTab
              products={adminMergedDigitalProducts}
              liveAdminProducts={products}
              lang={lang}
              onRefresh={syncAll}
              showToast={showToast}
              onOpenReader={(slug) => navigate(`/reader/${encodeURIComponent(slug)}`)}
              onOpenProduct={(slug) => navigate(`/product/${encodeURIComponent(slug)}`)}
            />
          )}

          {tab === 'ai-assistant' && (
            <AdminAiAssistantTab
              products={products}
              categories={adminMergedCategories}
              salesSummary={assistantSalesSummary}
              pricingMarginType={settingsForm.pricingMarginType === 'fixed' ? 'fixed' : 'percent'}
              pricingMarginValue={
                typeof settingsForm.pricingMarginValue === 'number' &&
                Number.isFinite(settingsForm.pricingMarginValue)
                  ? settingsForm.pricingMarginValue
                  : 30
              }
              lang={lang}
              onRefreshAll={syncAll}
              showToast={showToast}
            />
          )}

          {tab === 'categories' && (
            <AdminCategoriesTab
              firestoreCategories={categories}
              products={products}
              lang={lang}
              onChanged={syncAll}
              showToast={showToast}
            />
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
                      ...(stats.returnedOrders > 0
                        ? [{ value: 'Returned' as const, label: `${formatOrderStatusLabel('Returned', lang)} (${stats.returnedOrders})` }]
                        : []),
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
                  <select
                    aria-label={lang === 'bn' ? 'পেমেন্ট স্ট্যাটাস ফিল্টার' : 'Payment status filter'}
                    value={orderPaymentFilter}
                    onChange={(e) => setOrderPaymentFilter(e.target.value as 'all' | OrderPaymentStatus)}
                    className="h-9 px-3 rounded-lg border border-[#CBD5E1] text-xs bg-white"
                  >
                    <option value="all">{lang === 'bn' ? 'সব পেমেন্ট স্ট্যাটাস' : 'All Payment States'}</option>
                    <option value="unpaid_cod_pending">{lang === 'bn' ? 'বকেয়া COD' : 'COD Pending'}</option>
                    <option value="verified_cod">{lang === 'bn' ? 'যাচাইকৃত COD' : 'COD Verified'}</option>
                    <option value="paid">{lang === 'bn' ? 'পরিশোধিত' : 'Paid'}</option>
                    <option value="refunded">{lang === 'bn' ? 'রিফান্ডকৃত' : 'Refunded'}</option>
                  </select>
                  <select
                    aria-label={lang === 'bn' ? 'সাপ্লায়ার ফিল্টার' : 'Supplier filter'}
                    value={orderSupplierFilter}
                    onChange={(e) => setOrderSupplierFilter(e.target.value)}
                    className="h-9 px-3 rounded-lg border border-[#CBD5E1] text-xs bg-white"
                  >
                    <option value="all">{lang === 'bn' ? 'সব সাপ্লায়ার' : 'All Suppliers'}</option>
                    {orderSupplierOptions.map((src) => (
                      <option key={src} value={src}>
                        {src}
                      </option>
                    ))}
                    <option value="unmapped">{lang === 'bn' ? 'আনম্যাপড' : 'Unmapped'}</option>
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
                                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200">
                                  {order.paymentMethod} ·{' '}
                                  {order.paymentStatus === 'paid'
                                    ? lang === 'bn' ? 'সংগৃহীত' : 'Collected'
                                    : order.paymentStatus === 'refunded'
                                    ? lang === 'bn' ? 'রিফান্ড' : 'Refunded'
                                    : order.paymentStatus === 'verified_cod'
                                    ? lang === 'bn' ? 'যাচাইকৃত' : 'Verified'
                                    : lang === 'bn' ? 'বকেয়া' : 'Pending'}
                                </span>
                                {(() => {
                                  const advClaim = parseAdvanceDeliveryNote(order.address.instructions);
                                  if (!advClaim) return null;
                                  return (
                                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-800 border border-indigo-200 inline-flex items-center gap-1">
                                      <Wallet className="w-3 h-3" />
                                      {advClaim.mode === 'trx'
                                        ? lang === 'bn'
                                          ? `অগ্রিম ${advClaim.provider} ৳${advClaim.amount} (TrxID: ${advClaim.trxId})`
                                          : `Adv ${advClaim.provider} ৳${advClaim.amount} (${advClaim.trxId})`
                                        : lang === 'bn'
                                          ? `অগ্রিম ডেলিভারি অনুরোধ ৳${advClaim.amount}`
                                          : `Adv Delivery Req ৳${advClaim.amount}`}
                                    </span>
                                  );
                                })()}
                                {order.items.some((item) => {
                                  const match = products.find((p) => p.id === item.productId);
                                  return !match || !match.supplierCost || match.supplierCost <= 0;
                                }) && (
                                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-red-50 text-red-700 border border-red-200">
                                    {lang === 'bn' ? 'কস্ট অজানা' : 'Missing Cost'}
                                  </span>
                                )}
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
                                <div className="space-y-2">
                                  <p>
                                    <strong>{lang === 'bn' ? 'ঠিকানা:' : 'Address:'}</strong>{' '}
                                    {order.address.fullAddress}, {order.address.upazila}, {order.address.district}, {order.address.division}
                                  </p>
                                  {(() => {
                                    const rawDigits = (order.mobile || '').replace(/\D/g, '');
                                    const waDigits = rawDigits.startsWith('880')
                                      ? rawDigits
                                      : rawDigits.startsWith('0')
                                        ? `88${rawDigits}`
                                        : rawDigits;
                                    const waMsg = encodeURIComponent(
                                      `Assalamu Alaikum ${order.customerName}, regarding your BazarMart BD order ${order.orderNumber} (${formatBDT(order.pricingVerified ? order.verifiedTotal ?? order.total : estTotal)}).`
                                    );
                                    if (!rawDigits) return null;
                                    return (
                                      <div className="flex flex-wrap items-center gap-2 pt-0.5">
                                        <a
                                          href={`tel:${order.mobile}`}
                                          className="h-7 px-2.5 rounded-lg bg-white border border-[#CBD5E1] hover:border-[#0F172A] text-[11px] font-bold text-[#0F172A] inline-flex items-center gap-1"
                                        >
                                          <Phone className="w-3 h-3 text-[#1D4ED8]" />
                                          <span>{lang === 'bn' ? 'কল করুন' : 'Call Customer'}</span>
                                        </a>
                                        <a
                                          href={`https://wa.me/${waDigits}?text=${waMsg}`}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          className="h-7 px-2.5 rounded-lg bg-[#DCFCE7] border border-[#86EFAC] hover:bg-[#BBF7D0] text-[11px] font-bold text-[#166534] inline-flex items-center gap-1"
                                        >
                                          <MessageCircle className="w-3 h-3 text-[#16A34A]" />
                                          <span>WhatsApp</span>
                                        </a>
                                      </div>
                                    );
                                  })()}
                                  {(() => {
                                    const advClaim = parseAdvanceDeliveryNote(order.address.instructions);
                                    if (advClaim) {
                                      return (
                                        <div className="space-y-1.5">
                                          <div className="rounded-lg bg-indigo-50 border border-indigo-200 px-3 py-2 text-indigo-950 space-y-0.5">
                                            <p className="font-bold">
                                              {advClaim.mode === 'trx'
                                                ? lang === 'bn'
                                                  ? `অগ্রিম ডেলিভারি চার্জ দাবি (ম্যানুয়াল যাচাই জরুরি): ${advClaim.provider} · ৳${advClaim.amount}`
                                                  : `Advance Delivery Claim (Verify Manually): ${advClaim.provider} · ৳${advClaim.amount}`
                                                : lang === 'bn'
                                                  ? `কাস্টমার অগ্রিম ডেলিভারি চার্জ দিতে চান (৳${advClaim.amount}) — কল/WhatsApp-এ নম্বর পাঠান`
                                                  : `Customer requested advance delivery payment (৳${advClaim.amount}) — share number via Call/WhatsApp`}
                                            </p>
                                            {advClaim.mode === 'trx' && (
                                              <p className="font-mono text-[11px]">
                                                From: {advClaim.senderPhone} · TrxID: <strong>{advClaim.trxId}</strong>
                                              </p>
                                            )}
                                          </div>
                                          {advClaim.remainingInstructions && (
                                            <p>
                                              <strong>{lang === 'bn' ? 'নির্দেশনা:' : 'Instructions:'}</strong>{' '}
                                              {advClaim.remainingInstructions}
                                            </p>
                                          )}
                                        </div>
                                      );
                                    }
                                    return order.address.instructions ? (
                                      <p>
                                        <strong>{lang === 'bn' ? 'নির্দেশনা:' : 'Instructions:'}</strong>{' '}
                                        {order.address.instructions}
                                      </p>
                                    ) : null;
                                  })()}
                                  {order.email && <p><strong>Email:</strong> {order.email}</p>}
                                  {order.couponCode && <p><strong>Coupon:</strong> {order.couponCode}</p>}
                                </div>
                                <div className="space-y-1">
                                  <p><strong>{lang === 'bn' ? 'পণ্যসমূহ:' : 'Requested Items:'}</strong></p>
                                  <ul className="list-disc pl-4">
                                    {order.items.map((it, idx) => {
                                      const linkedProd = productById.get(it.productId);
                                      return (
                                        <li key={idx} className="flex flex-wrap items-center gap-1.5">
                                          <span>
                                            {it.name} {it.variantLabel ? `(${it.variantLabel})` : ''} × {it.quantity} — Est. {formatBDT(it.lineTotal)}
                                          </span>
                                          {linkedProd && (
                                            <button
                                              type="button"
                                              onClick={() => navigate(`/product/${encodeURIComponent(linkedProd.slug || linkedProd.id)}`)}
                                              className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-[#1D4ED8] hover:underline"
                                              title={lang === 'bn' ? 'লাইভ পণ্য পেজ খুলুন' : 'Open live product page'}
                                            >
                                              <ExternalLink className="w-3 h-3" />
                                              <span>{lang === 'bn' ? 'দেখুন' : 'View'}</span>
                                            </button>
                                          )}
                                        </li>
                                      );
                                    })}
                                  </ul>
                                </div>
                              </div>

                              {(() => {
                                const finSnap = buildOrderFinancialSnapshot({
                                  orderId: order.id,
                                  orderNumber: order.orderNumber,
                                  items: order.items.map((it) => {
                                    const prod = productById.get(it.productId);
                                    const unitCost =
                                      prod && typeof prod.supplierCost === 'number' && prod.supplierCost > 0
                                        ? bdtToPaisa(prod.supplierCost)
                                        : null;
                                    return {
                                      productId: it.productId,
                                      quantity: Math.max(1, Math.round(it.quantity || 1)),
                                      sellingUnitPricePaisa: bdtToPaisa(Math.max(0, it.unitPrice || 0)),
                                      supplierUnitCostPaisa: unitCost,
                                    };
                                  }),
                                  discountPaisa: bdtToPaisa(Math.max(0, order.discountAmount || 0)),
                                  couponCode: order.couponCode,
                                  customerDeliveryChargePaisa: bdtToPaisa(Math.max(0, order.deliveryCharge || 0)),
                                  deliveryCostPaisa: null,
                                  orderStatus: toCanonicalOrderStatus(order.status),
                                  paymentCollected: order.paymentStatus === 'paid',
                                  nowIso: order.createdAt,
                                });
                                return (
                                  <div className="rounded-xl border border-[#E2E8F0] bg-white p-3 text-xs grid grid-cols-2 sm:grid-cols-4 gap-2">
                                    <div>
                                      <p className="text-[10px] text-[#64748B] font-semibold">
                                        {lang === 'bn' ? 'মোট বিক্রয় (Revenue)' : 'Gross Revenue'}
                                      </p>
                                      <p className="font-bold tabular-nums text-[#0F172A]">
                                        {formatPaisaAsBDT(finSnap.grossRevenuePaisa)}
                                      </p>
                                    </div>
                                    <div>
                                      <p className="text-[10px] text-[#64748B] font-semibold">
                                        {lang === 'bn' ? 'সাপ্লায়ার খরচ' : 'Supplier Cost'}
                                      </p>
                                      <p className={`font-bold tabular-nums ${finSnap.hasMissingCost ? 'text-red-700' : 'text-[#0F172A]'}`}>
                                        {finSnap.supplierCostPaisa === null
                                          ? lang === 'bn' ? 'খরচ যোগ হয়নি' : 'Missing cost'
                                          : formatPaisaAsBDT(finSnap.supplierCostPaisa)}
                                      </p>
                                    </div>
                                    <div>
                                      <p className="text-[10px] text-[#64748B] font-semibold">
                                        {lang === 'bn' ? 'পণ্যের মোট লাভ' : 'Product Gross Profit'}
                                      </p>
                                      <p className="font-bold tabular-nums text-[#0F766E]">
                                        {finSnap.productGrossProfitPaisa === null || finSnap.productGrossProfitPaisa === undefined
                                          ? lang === 'bn' ? 'খরচ অজানা' : 'Pending cost'
                                          : formatPaisaAsBDT(finSnap.productGrossProfitPaisa)}
                                      </p>
                                    </div>
                                    <div>
                                      <p className="text-[10px] text-[#64748B] font-semibold">
                                        {lang === 'bn' ? 'প্রকৃত কুরিয়ার খরচ' : 'Actual Courier Cost'}
                                      </p>
                                      <p className="font-semibold text-[#64748B]">
                                        {lang === 'bn' ? 'নথিভুক্ত হয়নি' : 'Not recorded'}
                                      </p>
                                    </div>
                                  </div>
                                );
                              })()}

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
                                    {lang === 'bn'
                                      ? 'সাপ্লায়ার অর্ডার রেফ (DropbazarBD / ShopeMart / ResellKori / AmarDeal)'
                                      : 'Supplier Order Ref (DropbazarBD / ShopeMart / ResellKori / AmarDeal)'}
                                  </label>
                                  <div className="flex flex-wrap items-center gap-2">
                                    <input
                                      placeholder="Optional external order ID"
                                      value={draft.supplierOrderRef}
                                      onChange={(e) => patchDraft(order, { supplierOrderRef: e.target.value })}
                                      className="flex-1 min-w-[160px] h-9 px-2.5 rounded-lg border border-[#CBD5E1]"
                                    />
                                    <button
                                      type="button"
                                      onClick={async () => {
                                        const text = buildSupplierOrderCopyText(order);
                                        try {
                                          await navigator.clipboard.writeText(text);
                                          showToast(
                                            lang === 'bn'
                                              ? 'সাপ্লায়ার অর্ডার তথ্য কপি হয়েছে — যেকোনো রিসেলার প্যানেলে পেস্ট করুন।'
                                              : 'Supplier order details copied — paste into any reseller panel.',
                                            'success'
                                          );
                                        } catch {
                                          showToast(
                                            lang === 'bn'
                                              ? 'কপি করা যায়নি। অনুগ্রহ করে ব্রাউজারের ক্লিপবোর্ড অনুমতি দিন।'
                                              : 'Copy failed. Please allow clipboard access.',
                                            'error'
                                          );
                                        }
                                      }}
                                      className="h-9 px-3 rounded-lg border border-[#CBD5E1] bg-white hover:bg-[#F8FAFC] text-[#0F172A] text-xs font-bold whitespace-nowrap inline-flex items-center gap-1.5"
                                    >
                                      <Copy className="w-3.5 h-3.5" />
                                      {lang === 'bn' ? 'সাপ্লায়ার কপি' : 'Copy for Supplier'}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setDropbazarModalOrder(order)}
                                      className="h-9 px-3 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-bold whitespace-nowrap"
                                    >
                                      {lang === 'bn' ? 'DropbazarBD-তে পাঠান' : 'Send to DropbazarBD'}
                                    </button>
                                    {draft.supplierOrderRef.trim() && (
                                      <>
                                        <button
                                          type="button"
                                          disabled={orderBusyId === order.id}
                                          onClick={async () => {
                                            setOrderBusyId(order.id);
                                            try {
                                              const res = await dropbazarClient.getOrderStatus(draft.supplierOrderRef.trim());
                                              showToast(
                                                `DropbazarBD status: ${res.order.status || 'unknown'}${res.order.tracking_code ? ` · Tracking: ${res.order.tracking_code}` : ''}`,
                                                'info'
                                              );
                                            } catch (err) {
                                              showToast(
                                                err instanceof Error ? err.message : 'Status check failed.',
                                                'error'
                                              );
                                            } finally {
                                              setOrderBusyId(null);
                                            }
                                          }}
                                          className="h-9 px-2.5 rounded-lg border border-[#CBD5E1] bg-white hover:bg-[#F8FAFC] text-[#0F172A] text-xs font-semibold whitespace-nowrap"
                                        >
                                          {lang === 'bn' ? 'স্ট্যাটাস' : 'Check Status'}
                                        </button>
                                        <button
                                          type="button"
                                          disabled={orderBusyId === order.id}
                                          onClick={async () => {
                                            setOrderBusyId(order.id);
                                            try {
                                              await dropbazarClient.cancelOrder(
                                                draft.supplierOrderRef.trim(),
                                                'Cancelled from BazarMart BD Admin'
                                              );
                                              showToast('Cancelled on DropbazarBD.', 'success');
                                            } catch (err) {
                                              showToast(
                                                err instanceof Error ? err.message : 'Cancel failed.',
                                                'error'
                                              );
                                            } finally {
                                              setOrderBusyId(null);
                                            }
                                          }}
                                          className="h-9 px-2.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold whitespace-nowrap"
                                        >
                                          {lang === 'bn' ? 'ক্যানসেল' : 'Cancel API'}
                                        </button>
                                      </>
                                    )}
                                  </div>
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
                <h2 className="font-display text-base font-bold text-[#0F172A]">
                  {lang === 'bn'
                    ? `নিবন্ধিত গ্রাহক (${customers.length})`
                    : `Registered Customers (${customers.length})`}
                </h2>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    placeholder={
                      lang === 'bn'
                        ? 'নাম, ইমেইল বা মোবাইল দিয়ে খুঁজুন...'
                        : 'Search name, email, mobile...'
                    }
                    value={custSearch}
                    onChange={(e) => setCustSearch(e.target.value)}
                    className="h-9 px-3 rounded-lg border border-[#CBD5E1] text-xs w-60"
                  />
                  {filteredCustomers.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        const header = ['Name', 'Email', 'Mobile', 'Orders', 'Total Spent (BDT)'];
                        const rows = filteredCustomers.map((c) => {
                          const stat = customerOrderStats.get(c.id);
                          return [c.fullName, c.email, c.mobile || '', stat?.orderCount || c.orderCount, Math.round(stat?.totalSpent || 0)];
                        });
                        const csv = [header, ...rows]
                          .map((r) => r.map((cell) => escapeCsvCell(cell)).join(','))
                          .join('\r\n');
                        const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
                        triggerBlobDownload(
                          blob,
                          `bazarmart-customers-${new Date().toISOString().slice(0, 10)}.csv`
                        );
                        showToast(
                          lang === 'bn' ? 'গ্রাহক তালিকা CSV ডাউনলোড হয়েছে।' : 'Customers CSV downloaded.',
                          'success'
                        );
                      }}
                      className="h-9 px-3 rounded-lg border border-[#CBD5E1] bg-white hover:bg-[#F8FAFC] text-xs font-bold text-[#0F172A] inline-flex items-center gap-1.5"
                    >
                      <Download className="w-3.5 h-3.5 text-[#1D4ED8]" />
                      <span>CSV</span>
                    </button>
                  )}
                </div>
              </div>
              {filteredCustomers.length === 0 ? (
                <p className="text-sm text-[#64748B]">
                  {lang === 'bn'
                    ? 'কোনো নিবন্ধিত গ্রাহক পাওয়া যায়নি।'
                    : 'No registered customer accounts in Firestore yet.'}
                </p>
              ) : (
                <div className="divide-y divide-[#F1F5F9]">
                  {filteredCustomers.map((c) => {
                    const stat = customerOrderStats.get(c.id);
                    const totalSpent = stat?.totalSpent || 0;
                    const count = stat?.orderCount || c.orderCount;
                    return (
                      <div key={c.id} className="py-3 flex flex-wrap items-center justify-between gap-3 text-sm">
                        <div>
                          <p className="font-semibold text-[#0F172A]">{c.fullName}</p>
                          <p className="text-xs text-[#64748B]">
                            {c.email} · {c.mobile || (lang === 'bn' ? 'মোবাইল সংরক্ষিত নেই' : 'No mobile saved')}
                          </p>
                        </div>
                        <div className="flex items-center gap-3 text-xs tabular-nums">
                          <span className="font-bold text-[#0F766E]">{formatBDT(totalSpent)}</span>
                          <button
                            type="button"
                            onClick={() => {
                              setOrderSearch(c.mobile || c.email || c.fullName);
                              setOrderStatusFilter('all');
                              setTab('orders');
                            }}
                            className="h-8 px-2.5 rounded-lg border border-[#CBD5E1] bg-white hover:bg-[#F8FAFC] font-semibold text-[#1D4ED8]"
                          >
                            {lang === 'bn'
                              ? `${count}টি অর্ডার`
                              : `${count} order(s)`}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {tab === 'reviews' && (
            <AdminReviewsTab
              lang={lang}
              showToast={showToast}
              onSyncedProducts={loadAdminData}
              onOpenProductPage={(slug) => navigate(`/product/${slug}`)}
            />
          )}

          {tab === 'growth' && (
            <AdminGrowthHubTab lang={lang} showToast={showToast} />
          )}

          {tab === 'courier' && (
            <AdminCourierReportsTab
              orders={orders}
              lang={lang}
              showToast={showToast}
              onOrdersUpdated={loadAdminData}
            />
          )}

          {tab === 'messages' && (
            <div className="bg-white rounded-2xl border border-[#E2E8F0] p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="font-display text-base font-bold text-[#0F172A]">
                  {lang === 'bn'
                    ? `গ্রাহকের বার্তা (${contacts.length})`
                    : `Customer Messages (${contacts.length})`}
                </h2>
                {contacts.length > 0 && (
                  <input
                    placeholder={
                      lang === 'bn' ? 'বিষয়, নাম বা ইমেইল দিয়ে খুঁজুন...' : 'Search subject, name, email...'
                    }
                    value={msgSearch}
                    onChange={(e) => setMsgSearch(e.target.value)}
                    className="h-9 px-3 rounded-lg border border-[#CBD5E1] text-xs w-60"
                  />
                )}
              </div>
              {contacts.length === 0 ? (
                <p className="text-sm text-[#64748B]">
                  {lang === 'bn' ? 'এখনো কোনো বার্তা আসেনি।' : 'No contact messages received yet.'}
                </p>
              ) : (
                <div className="divide-y divide-[#F1F5F9]">
                  {contacts
                    .filter((c) => {
                      const q = msgSearch.trim().toLowerCase();
                      if (!q) return true;
                      return (
                        c.subject.toLowerCase().includes(q) ||
                        c.name.toLowerCase().includes(q) ||
                        c.email.toLowerCase().includes(q) ||
                        c.message.toLowerCase().includes(q)
                      );
                    })
                    .map((c) => (
                    <div key={c.id} className="py-3.5 flex items-start justify-between gap-3 text-sm">
                      <div className="space-y-1 min-w-0">
                        <p className="font-semibold text-[#0F172A]">
                          {c.subject} <span className="font-normal text-[#64748B]">· {c.name} ({c.email})</span>
                        </p>
                        {c.mobile && <p className="text-xs text-[#64748B] font-mono">{c.mobile}</p>}
                        <p className="text-xs text-[#475569] leading-relaxed">{c.message}</p>
                        <div className="flex flex-wrap items-center gap-3 pt-1 text-[11px]">
                          <span className="text-[#94A3B8] tabular-nums">{c.createdAt.slice(0, 10)}</span>
                          <a
                            href={`mailto:${encodeURIComponent(c.email)}?subject=${encodeURIComponent(`Re: ${c.subject}`)}`}
                            className="font-semibold text-[#1D4ED8] hover:underline"
                          >
                            {lang === 'bn' ? 'ইমেইলে উত্তর' : 'Reply Email'}
                          </a>
                          {c.mobile && (
                            <a
                              href={`tel:${c.mobile.replace(/[^0-9+]/g, '')}`}
                              className="font-semibold text-emerald-700 hover:underline"
                            >
                              {lang === 'bn' ? 'কল করুন' : 'Call'}
                            </a>
                          )}
                        </div>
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
            <AdminInventoryTab
              products={products}
              lang={lang}
              onUpdateStock={handleQuickStock}
              showToast={showToast}
            />
          )}

          {tab === 'supplier' && (
            <AdminSuppliersTab
              products={products}
              categories={adminMergedCategories}
              lang={lang}
              showToast={showToast}
              onProductImported={handleUpsertLocalProduct}
              onProductsChanged={() => void syncAll()}
              onOpenProductEditor={(productId) => {
                setProductsIntent({ type: 'edit', productId });
                setTab('products');
              }}
              onOpenArchivedProducts={() => {
                setProductsIntent('archived');
                setTab('products');
              }}
            />
          )}

          {tab === 'settings' && (
            <AdminSettingsTab
              settings={settingsForm}
              baselineSettings={baselineSettings}
              onChange={setSettingsForm}
              onSave={handleSaveSettings}
              onReset={() => setSettingsForm({ ...baselineSettings })}
              saving={savingSettings}
              lang={lang}
              onNavigateTab={(next) => setTab(next)}
              showToast={showToast}
            />
          )}
        </section>
      </div>
      {dropbazarModalOrder && (
        <DropbazarOrderModal
          order={dropbazarModalOrder}
          lang={lang}
          showToast={showToast}
          onClose={() => setDropbazarModalOrder(null)}
          onSubmitted={async ({ supplierOrderRef, message }) => {
            try {
              await adminUpdateOrderReview(dropbazarModalOrder, {
                status: dropbazarModalOrder.status,
                pricingVerified: Boolean(dropbazarModalOrder.pricingVerified),
                verifiedSubtotal:
                  dropbazarModalOrder.verifiedSubtotal ?? dropbazarModalOrder.subtotal,
                verifiedDeliveryCharge:
                  dropbazarModalOrder.verifiedDeliveryCharge ?? dropbazarModalOrder.deliveryCharge,
                verifiedDiscountAmount:
                  dropbazarModalOrder.verifiedDiscountAmount ??
                  (dropbazarModalOrder.discountAmount || 0),
                verifiedTotal: dropbazarModalOrder.verifiedTotal ?? dropbazarModalOrder.total,
                paymentStatus: dropbazarModalOrder.paymentStatus || 'unpaid_cod_pending',
                stockDeductedManually: Boolean(dropbazarModalOrder.stockDeductedManually),
                adminReviewNote: dropbazarModalOrder.adminReviewNote || '',
                supplierOrderRef,
              });
              patchDraft(dropbazarModalOrder, { supplierOrderRef });
              setOrders((prev) =>
                prev.map((o) =>
                  o.id === dropbazarModalOrder.id
                    ? { ...o, supplierOrderRef, supplierSyncStatus: 'synced' }
                    : o
                )
              );
              showToast(message, 'success');
            } catch (err) {
              showToast(
                err instanceof Error
                  ? `${message} (Note: failed to persist ref: ${err.message})`
                  : message,
                'info'
              );
            }
          }}
        />
      )}
      </main>
    </div>
  );
};
