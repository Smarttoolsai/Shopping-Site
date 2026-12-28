import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Boxes,
  CheckCircle2,
  Copy,
  Database,
  Download,
  Eye,
  EyeOff,
  FolderTree,
  Globe,
  ImagePlus,
  Layers,
  LayoutDashboard,
  Loader2,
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
import { AdminAnalyticsPanel } from '../components/admin/AdminAnalyticsPanel';
import { AdminAppearanceTab } from '../components/admin/AdminAppearanceTab';
import { AdminMerchandisingTab } from '../components/admin/AdminMerchandisingTab';
import { AdminSuppliersTab } from '../components/admin/AdminSuppliersTab';
import { DropbazarOrderModal } from '../components/admin/DropbazarOrderModal';
import { dropbazarClient } from '../utils/dropbazarClient';
import { AdminInventoryTab } from '../components/admin/AdminInventoryTab';
import { AdminFinancialsPanel } from '../components/admin/AdminFinancialsPanel';
import { AdminCategoriesTab } from '../components/admin/AdminCategoriesTab';
import { mergeCategoriesWithCatalog } from '../config/categoryCatalog';
import { ImageUploadButton } from '../components/admin/ImageUploadButton';
import { OrderReceiptsPanel } from '../components/OrderReceiptsPanel';
import { AdminProductSeoFields } from '../components/AdminProductSeoFields';
import { isValidCanonicalOverride, validateSeoSlug } from '../utils/seo';
import { formatFirebaseAuthError, toCustomerSafeError } from '../utils/authErrors';
import { validateProductReadiness } from '../utils/supplierHelpers';
import {
  calculateProductProfitPreviewPaisa,
  findDuplicateSkus,
  validateProductForPublish,
} from '../utils/productValidation';
import { DEFAULT_FEATURE_FLAGS } from '../config/featureFlags';
import { buildOrderFinancialSnapshot } from '../utils/financialSnapshots';
import { bdtToPaisa, formatPaisaAsBDT } from '../utils/money';
import { toCanonicalOrderStatus } from '../utils/orderLifecycle';
import { adminEnsureReceiptForOrder, adminFetchAllReceiptsMap } from '../utils/receiptDb';
import { canIssueReceipt } from '../utils/receiptEngine';
import {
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
  | 'appearance'
  | 'merchandising'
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

type ProductVariantDraft = {
  id: string;
  type: 'color' | 'size' | 'edition';
  label: string;
  value: string;
  hex?: string;
};

type ProductImageDraft = {
  url: string;
  alt: string;
};

type ProductSpecDraft = {
  label: string;
  value: string;
};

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
  images: [{ url: '', alt: '' }] as ProductImageDraft[],
  features: [] as string[],
  specs: [] as ProductSpecDraft[],
  variants: [] as ProductVariantDraft[],
  deliveryEstimateDhaka: '',
  deliveryEstimateOutside: '',
  returnWindowDays: '7',
  tags: ['new'] as string[],
  status: 'active' as 'draft' | 'active' | 'inactive' | 'out_of_stock' | 'archived',
  isArchived: false,
  slug: '',
  seoTitle: '',
  seoDescription: '',
  primaryImageAlt: '',
  canonicalUrlOverride: '',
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

  const [prodForm, setProdForm] = useState(EMPTY_PROD_FORM);
  const [prodSearch, setProdSearch] = useState('');
  const [prodCatFilter, setProdCatFilter] = useState('all');
  const [showArchivedProducts, setShowArchivedProducts] = useState(true);
  const [prodBusy, setProdBusy] = useState(false);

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

  const [custSearch, setCustSearch] = useState('');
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

  const adminMergedCategories = useMemo(
    () => mergeCategoriesWithCatalog(categories, { includeArchived: true }),
    [categories]
  );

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

  const invalidGalleryUrls = prodForm.images.some(
    (img) => img.url.trim() !== '' && !isValidImageUrl(img.url)
  );
  const prodImageUrlValid = !invalidGalleryUrls;

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prodImageUrlValid) {
      showToast(
        lang === 'bn'
          ? 'ছবির লিংক অবশ্যই https:// অথবা /assets/ হতে হবে। Base64/data URL গ্রহণযোগ্য নয়।'
          : 'Product images must be https:// URLs or bundled /assets/ or /src/assets/ paths. Base64/data URLs are blocked.',
        'error'
      );
      return;
    }
    setProdBusy(true);
    try {
      const cat = adminMergedCategories.find((c) => c.slug === prodForm.categorySlug);
      const cleanedImages = prodForm.images
        .map((img) => ({
          url: img.url.trim(),
          alt: img.alt.trim() || prodForm.name.trim(),
        }))
        .filter((img) => Boolean(img.url))
        .slice(0, 6);
      const cleanedFeatures = prodForm.features
        .map((f) => f.trim())
        .filter(Boolean)
        .slice(0, 12);
      const cleanedSpecs = prodForm.specs
        .map((s) => ({ label: s.label.trim(), value: s.value.trim() }))
        .filter((s) => s.label && s.value)
        .slice(0, 20);
      const cleanedVariants = prodForm.variants
        .map((v, idx) => ({
          id: v.id || `var-${idx + 1}`,
          type: v.type,
          label: v.label.trim(),
          value: (v.value || v.label).trim(),
          hex: v.hex?.trim() || undefined,
        }))
        .filter((v) => v.label)
        .slice(0, 16);
      const parsedReturnDays =
        prodForm.returnWindowDays.trim() === ''
          ? undefined
          : Math.min(365, Math.max(0, Math.round(Number(prodForm.returnWindowDays) || 0)));

      const publishCheck = validateProductForPublish(
        {
          id: prodForm.id || undefined,
          name: prodForm.name,
          sku: prodForm.sku || undefined,
          categorySlug: prodForm.categorySlug,
          sellingPrice: Number(prodForm.sellingPrice),
          originalPrice: prodForm.originalPrice ? Number(prodForm.originalPrice) : undefined,
          supplierCost: Number(prodForm.supplierCost || 0),
          applicableExpenses: Number(prodForm.applicableExpenses || 0),
          stock: Number(prodForm.stock || 0),
          description: prodForm.description,
          images: cleanedImages,
          variants: cleanedVariants,
          status: prodForm.isArchived ? 'archived' : prodForm.status,
          isArchived: prodForm.isArchived,
        },
        products,
        { excludeProductId: prodForm.id || undefined, requireImageForPublish: true }
      );
      const wantsPublic =
        !prodForm.isArchived &&
        (prodForm.status === 'active' || prodForm.status === 'out_of_stock');
      if (wantsPublic && !publishCheck.canPublish) {
        showToast(publishCheck.blockingErrors[0] || 'Resolve publish readiness errors first.', 'error');
        setProdBusy(false);
        return;
      }

      if (prodForm.slug.trim()) {
        const slugCheck = validateSeoSlug(
          prodForm.slug,
          products.map((item) => ({ id: item.id, slug: item.slug })),
          prodForm.id || undefined
        );
        if (!slugCheck.valid) {
          showToast(slugCheck.error || 'Invalid product slug.', 'error');
          setProdBusy(false);
          return;
        }
      }
      if (!isValidCanonicalOverride(prodForm.canonicalUrlOverride)) {
        showToast('Canonical URL override must start with https:// or be left empty.', 'error');
        setProdBusy(false);
        return;
      }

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
        imageUrl: cleanedImages[0]?.url || '',
        images: cleanedImages,
        features: cleanedFeatures,
        specs: cleanedSpecs,
        variants: cleanedVariants,
        deliveryEstimateDhaka: prodForm.deliveryEstimateDhaka.trim() || undefined,
        deliveryEstimateOutside: prodForm.deliveryEstimateOutside.trim() || undefined,
        returnWindowDays: parsedReturnDays,
        tags: prodForm.tags as PublicProduct['tags'],
        status: prodForm.isArchived ? 'archived' : prodForm.status,
        isArchived: prodForm.isArchived || prodForm.status === 'archived',
        slug: prodForm.slug.trim() || undefined,
        seoTitle: prodForm.seoTitle.trim() || undefined,
        seoDescription: prodForm.seoDescription.trim() || undefined,
        primaryImageAlt: prodForm.primaryImageAlt.trim() || undefined,
        canonicalUrlOverride: prodForm.canonicalUrlOverride.trim() || undefined,
      });
      showToast(
        prodForm.id
          ? lang === 'bn'
            ? 'প্রোডাক্ট আপডেট হয়েছে।'
            : 'Product updated.'
          : lang === 'bn'
            ? 'নতুন প্রোডাক্ট তৈরি হয়েছে।'
            : 'Product created.',
        'success'
      );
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
    const gallery: ProductImageDraft[] =
      p.images && p.images.length > 0
        ? p.images.slice(0, 6).map((img) => ({ url: img.url || '', alt: img.alt || p.name }))
        : [{ url: '', alt: '' }];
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
      imageUrl: gallery[0]?.url || '',
      images: gallery,
      features: Array.isArray(p.features) ? [...p.features] : [],
      specs: Array.isArray(p.specs) ? p.specs.map((s) => ({ label: s.label, value: s.value })) : [],
      variants: Array.isArray(p.variants)
        ? p.variants.map((v, idx) => ({
            id: v.id || `var-${idx + 1}`,
            type: v.type === 'size' || v.type === 'edition' ? v.type : 'color',
            label: v.label,
            value: v.value || v.label,
            hex: v.hex || '',
          }))
        : [],
      deliveryEstimateDhaka: p.deliveryEstimateDhaka || '',
      deliveryEstimateOutside: p.deliveryEstimateOutside || '',
      returnWindowDays: String(p.returnWindowDays ?? 7),
      tags: [...p.tags],
      status: p.isArchived ? 'archived' : p.status || (p.stock <= 0 ? 'out_of_stock' : 'active'),
      isArchived: Boolean(p.isArchived),
      slug: p.slug || '',
      seoTitle: p.seoTitle || '',
      seoDescription: p.seoDescription || '',
      primaryImageAlt: p.primaryImageAlt || '',
      canonicalUrlOverride: p.canonicalUrlOverride || '',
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
      if (orderStatusFilter !== 'all' && o.status !== orderStatusFilter) return false;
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
    { id: 'appearance', label: lang === 'bn' ? 'ব্যানার ও সোশ্যাল' : 'Banners & Social', icon: ImagePlus },
    { id: 'merchandising', label: lang === 'bn' ? 'কালেকশন ও ডিলস' : 'Collections & Deals', icon: Layers },
    { id: 'customers', label: lang === 'bn' ? 'গ্রাহক' : 'Customers', icon: Users },
    { id: 'messages', label: t.admin.tabContacts, icon: Mail, badge: contacts.length },
    { id: 'inventory', label: lang === 'bn' ? 'ইনভেন্টরি' : 'Inventory', icon: Boxes, badge: stats.lowStockProducts },
    { id: 'supplier', label: lang === 'bn' ? 'সাপ্লায়ার ও ম্যাপিং' : 'Suppliers & Mapping', icon: Plug },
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
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={toggleLang}
            aria-label={lang === 'bn' ? 'Switch to English' : 'বাংলায় পরিবর্তন করুন'}
            className="h-9 px-3 rounded-lg border border-[#CBD5E1] bg-white text-xs font-bold text-[#0F172A] hover:bg-[#F8FAFC] inline-flex items-center gap-1.5"
          >
            <Globe className="w-3.5 h-3.5 text-[#1D4ED8]" />
            <span>{lang === 'bn' ? 'EN' : 'বাংলা'}</span>
          </button>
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

              <AdminFinancialsPanel orders={orders} products={products} lang={lang} />

              <AdminAnalyticsPanel orders={orders} products={products} />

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
                      setTab('inventory');
                    }}
                    className="h-10 px-4 rounded-lg bg-red-50 border border-red-200 text-xs font-bold text-red-800"
                  >
                    {t.admin.kpiLowStock}: {stats.lowStockProducts}
                  </button>
                  <button type="button" onClick={() => setTab('products')} className="h-10 px-4 rounded-lg bg-[#F0FDF4] border border-[#BBF7D0] text-xs font-bold text-[#166534]">
                    + {lang === 'bn' ? 'প্রোডাক্ট যোগ করুন' : 'Add Product'}
                  </button>
                  <button type="button" onClick={() => setTab('appearance')} className="h-10 px-4 rounded-lg bg-[#EFF6FF] border border-[#BFDBFE] text-xs font-bold text-[#1D4ED8]">
                    {lang === 'bn' ? 'ব্যানার ও সোশ্যাল' : 'Banners & Social'}
                  </button>
                  <button type="button" onClick={() => setTab('blog')} className="h-10 px-4 rounded-lg bg-[#F8FAFC] border border-[#CBD5E1] text-xs font-bold text-[#0F172A]">
                    + {lang === 'bn' ? 'ব্লগ লিখুন' : 'Publish Blog / Update'}
                  </button>
                  <button type="button" onClick={() => setTab('migration')} className="h-10 px-4 rounded-lg bg-[#F8FAFC] border border-[#CBD5E1] text-xs font-bold text-[#334155]">
                    {t.admin.tabMigration}
                  </button>
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-[#E2E8F0] p-6 space-y-2">
                <h2 className="font-display text-base font-bold text-[#0F172A]">
                  {lang === 'bn' ? 'জিরো-কস্ট আর্কিটেকচার স্ট্যাটাস' : 'Zero-Cost Architecture Status'}
                </h2>
                <p className="text-sm text-[#475569]">
                  <strong>{lang === 'bn' ? 'মোড:' : 'Mode:'}</strong>{' '}
                  {lang === 'bn'
                    ? 'Firebase Spark / Starter Tier (Client SDK + Cloud Firestore মাত্র — কোনো বাড়তি বিলিং বা Firebase Storage নেই)।'
                    : 'Firebase Spark / Starter Tier (Client SDK + Cloud Firestore only — no billing, no Firebase Storage).'}
                </p>
                <p className="text-sm text-[#475569]">
                  <strong>ShopeMart Bangladesh:</strong>{' '}
                  {lang === 'bn' ? 'ম্যানুয়াল ফুলফিলমেন্ট চালু আছে।' : 'Not configured — manual fulfillment workflow active.'}
                </p>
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
            <AdminMigrationTab onRefresh={syncAll} showToast={showToast} />
          )}

          {tab === 'products' && (
            <div className="space-y-6">
              <form onSubmit={handleSaveProduct} className="bg-white rounded-2xl border border-[#E2E8F0] p-6 space-y-5">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-display text-base font-bold text-[#0F172A] flex items-center gap-2">
                    {prodForm.id ? <Pencil className="w-4 h-4 text-[#1D4ED8]" /> : <Plus className="w-4 h-4 text-[#1D4ED8]" />}
                    <span>
                      {prodForm.id
                        ? lang === 'bn'
                          ? 'প্রোডাক্ট এডিট করুন'
                          : 'Edit Product'
                        : lang === 'bn'
                          ? 'নতুন প্রোডাক্ট যোগ করুন'
                          : 'Add New Product'}
                    </span>
                  </h2>
                  {prodForm.id && (
                    <button type="button" onClick={() => setProdForm(EMPTY_PROD_FORM)} className="text-xs font-semibold text-[#64748B]">
                      {lang === 'bn' ? 'এডিট বাতিল করুন' : 'Cancel Edit'}
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-sm">
                  <input required placeholder={lang === 'bn' ? 'প্রোডাক্টের নাম *' : 'Product Name *'} value={prodForm.name} onChange={(e) => setProdForm((p) => ({ ...p, name: e.target.value }))} className="h-10 px-3 rounded-lg border border-[#CBD5E1]" />
                  <input placeholder={lang === 'bn' ? 'SKU (ঐচ্ছিক)' : 'SKU (optional)'} value={prodForm.sku} onChange={(e) => setProdForm((p) => ({ ...p, sku: e.target.value }))} className="h-10 px-3 rounded-lg border border-[#CBD5E1]" />
                  <select value={prodForm.categorySlug} onChange={(e) => setProdForm((p) => ({ ...p, categorySlug: e.target.value }))} className="h-10 px-3 rounded-lg border border-[#CBD5E1] bg-white">
                    {adminMergedCategories.map((c) => <option key={c.id} value={c.slug}>{c.name}{c.isArchived ? ' (Archived)' : ''}</option>)}
                  </select>
                  <input required type="number" min={1} placeholder={lang === 'bn' ? 'বিক্রয় মূল্য (৳) *' : 'Selling Price (৳) *'} value={prodForm.sellingPrice} onChange={(e) => setProdForm((p) => ({ ...p, sellingPrice: e.target.value }))} className="h-10 px-3 rounded-lg border border-[#CBD5E1] tabular-nums" />
                  <input type="number" min={0} placeholder={lang === 'bn' ? 'আসল মূল্য (৳, ঐচ্ছিক)' : 'Original Price (৳, optional)'} value={prodForm.originalPrice} onChange={(e) => setProdForm((p) => ({ ...p, originalPrice: e.target.value }))} className="h-10 px-3 rounded-lg border border-[#CBD5E1] tabular-nums" />
                  <input type="number" min={0} placeholder={lang === 'bn' ? 'স্টক পরিমাণ' : 'Stock Quantity'} value={prodForm.stock} onChange={(e) => setProdForm((p) => ({ ...p, stock: e.target.value }))} className="h-10 px-3 rounded-lg border border-[#CBD5E1] tabular-nums" />
                  <input type="number" min={0} placeholder={lang === 'bn' ? 'সাপ্লায়ার খরচ (৳, প্রাইভেট)' : 'Supplier Cost (৳, admin-only)'} value={prodForm.supplierCost} onChange={(e) => setProdForm((p) => ({ ...p, supplierCost: e.target.value }))} className="h-10 px-3 rounded-lg border border-[#CBD5E1] tabular-nums" />
                  <input type="number" min={0} placeholder={lang === 'bn' ? 'অন্যান্য খরচ (৳, প্রাইভেট)' : 'Expenses (৳, admin-only)'} value={prodForm.applicableExpenses} onChange={(e) => setProdForm((p) => ({ ...p, applicableExpenses: e.target.value }))} className="h-10 px-3 rounded-lg border border-[#CBD5E1] tabular-nums" />
                  <input placeholder={lang === 'bn' ? 'ব্র্যান্ড / লেখক' : 'Brand / Author'} value={prodForm.brand} onChange={(e) => setProdForm((p) => ({ ...p, brand: e.target.value }))} className="h-10 px-3 rounded-lg border border-[#CBD5E1]" />

                  <input
                    placeholder={lang === 'bn' ? 'সাবক্যাটাগরি (ঐচ্ছিক)' : 'Subcategory (optional)'}
                    value={prodForm.subcategory}
                    onChange={(e) => setProdForm((p) => ({ ...p, subcategory: e.target.value }))}
                    className="h-10 px-3 rounded-lg border border-[#CBD5E1]"
                  />
                  <input
                    placeholder={lang === 'bn' ? 'ঢাকায় ডেলিভারি সময় (যেমন: ১-২ দিন)' : 'Dhaka Delivery (e.g. 1-2 days)'}
                    value={prodForm.deliveryEstimateDhaka}
                    onChange={(e) => setProdForm((p) => ({ ...p, deliveryEstimateDhaka: e.target.value }))}
                    className="h-10 px-3 rounded-lg border border-[#CBD5E1]"
                  />
                  <input
                    placeholder={lang === 'bn' ? 'ঢাকার বাইরে ডেলিভারি (যেমন: ৩-৫ দিন)' : 'Outside Dhaka Delivery (e.g. 3-5 days)'}
                    value={prodForm.deliveryEstimateOutside}
                    onChange={(e) => setProdForm((p) => ({ ...p, deliveryEstimateOutside: e.target.value }))}
                    className="h-10 px-3 rounded-lg border border-[#CBD5E1]"
                  />

                  <div className="flex items-center gap-2 sm:col-span-2 lg:col-span-1">
                    <label htmlFor="prod-return-days" className="text-xs font-semibold text-[#475569] whitespace-nowrap">
                      {lang === 'bn' ? 'রিটার্ন (দিন):' : 'Return (days):'}
                    </label>
                    <input
                      id="prod-return-days"
                      type="number"
                      min={0}
                      max={365}
                      value={prodForm.returnWindowDays}
                      onChange={(e) => setProdForm((p) => ({ ...p, returnWindowDays: e.target.value }))}
                      className="h-10 w-24 px-3 rounded-lg border border-[#CBD5E1] tabular-nums"
                    />
                  </div>

                  {/* Multi-Image Gallery Editor (up to 6 images) */}
                  <div className="sm:col-span-2 lg:col-span-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-bold text-[#0F172A]">
                          {lang === 'bn' ? 'প্রোডাক্ট গ্যালারি (সর্বোচ্চ ৬টি ছবি)' : 'Product Gallery (Up to 6 Images)'}
                        </p>
                        <p className="text-[11px] text-[#64748B]">
                          {lang === 'bn'
                            ? 'সরাসরি আপলোড বা https:// লিংক দিন। ১ম ছবিটি মূল থাম্বনেইল হিসেবে দেখাবে।'
                            : 'Upload directly or paste an https:// URL. The first image is the primary thumbnail.'}
                        </p>
                      </div>
                      {prodForm.images.length < 6 && (
                        <button
                          type="button"
                          onClick={() =>
                            setProdForm((p) => ({
                              ...p,
                              images: [...p.images, { url: '', alt: p.name || '' }],
                            }))
                          }
                          className="h-8 px-3 rounded-lg border border-[#CBD5E1] bg-white hover:bg-[#F1F5F9] text-xs font-bold text-[#0F172A] inline-flex items-center gap-1"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>{lang === 'bn' ? 'ছবি যোগ করুন' : 'Add Image'}</span>
                        </button>
                      )}
                    </div>

                    <div className="space-y-2.5">
                      {prodForm.images.map((img, idx) => {
                        const rowValid = !img.url.trim() || isValidImageUrl(img.url);
                        return (
                          <div key={idx} className="flex flex-wrap sm:flex-nowrap items-center gap-2">
                            <div className="w-10 h-10 rounded-lg border border-[#E2E8F0] bg-white overflow-hidden shrink-0 flex items-center justify-center text-[10px] font-bold text-[#94A3B8]">
                              {img.url.trim() && rowValid ? (
                                <img
                                  src={img.url.trim()}
                                  alt={img.alt || `Preview ${idx + 1}`}
                                  referrerPolicy="no-referrer"
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                <span>#{idx + 1}</span>
                              )}
                            </div>
                            <input
                              placeholder={
                                idx === 0
                                  ? lang === 'bn'
                                    ? 'মূল ছবির URL (https://...)'
                                    : 'Primary Image URL (https://...)'
                                  : lang === 'bn'
                                    ? `অতিরিক্ত ছবি #${idx + 1} URL`
                                    : `Extra Image #${idx + 1} URL`
                              }
                              value={img.url}
                              onChange={(e) => {
                                const val = e.target.value;
                                setProdForm((p) => {
                                  const next = [...p.images];
                                  next[idx] = { ...next[idx], url: val };
                                  return { ...p, images: next, imageUrl: next[0]?.url || '' };
                                });
                              }}
                              className={`flex-1 min-w-[180px] h-9 px-3 rounded-lg border text-xs bg-white ${
                                rowValid ? 'border-[#CBD5E1]' : 'border-red-400 bg-red-50'
                              }`}
                            />
                            <ImageUploadButton
                              compact
                              onUploaded={(url) =>
                                setProdForm((p) => {
                                  const next = [...p.images];
                                  next[idx] = { ...next[idx], url };
                                  return { ...p, images: next, imageUrl: next[0]?.url || '' };
                                })
                              }
                              onError={(msg) => showToast(msg, 'error')}
                            />
                            {idx > 0 && (
                              <button
                                type="button"
                                aria-label="Move image up"
                                onClick={() =>
                                  setProdForm((p) => {
                                    const next = [...p.images];
                                    [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
                                    return { ...p, images: next, imageUrl: next[0]?.url || '' };
                                  })
                                }
                                className="w-8 h-8 rounded-lg border border-[#CBD5E1] bg-white hover:bg-[#F1F5F9] flex items-center justify-center text-[#475569]"
                              >
                                <ArrowUp className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {idx < prodForm.images.length - 1 && (
                              <button
                                type="button"
                                aria-label="Move image down"
                                onClick={() =>
                                  setProdForm((p) => {
                                    const next = [...p.images];
                                    [next[idx], next[idx + 1]] = [next[idx + 1], next[idx]];
                                    return { ...p, images: next, imageUrl: next[0]?.url || '' };
                                  })
                                }
                                className="w-8 h-8 rounded-lg border border-[#CBD5E1] bg-white hover:bg-[#F1F5F9] flex items-center justify-center text-[#475569]"
                              >
                                <ArrowDown className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {prodForm.images.length > 1 && (
                              <button
                                type="button"
                                aria-label="Remove image"
                                onClick={() =>
                                  setProdForm((p) => {
                                    const next = p.images.filter((_, i) => i !== idx);
                                    return { ...p, images: next, imageUrl: next[0]?.url || '' };
                                  })
                                }
                                className="w-8 h-8 rounded-lg border border-red-200 bg-white hover:bg-red-50 flex items-center justify-center text-[#DC2626]"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>

                    {!prodImageUrlValid && (
                      <p className="text-[11px] font-semibold text-red-600">
                        {lang === 'bn'
                          ? 'শুধুমাত্র https:// URL অথবা /assets/ ও /src/assets/ পাথ ব্যবহার করা যাবে।'
                          : 'Only https:// URLs or bundled /assets/ and /src/assets/ paths are allowed (no base64/data URLs or http://).'}
                      </p>
                    )}
                    <p className="text-[11px] text-[#64748B]">
                      {lang === 'bn'
                        ? 'সাপ্লায়ার খরচ ও অন্যান্য খরচ আলাদাভাবে প্রাইভেট productCosts কালেকশনে সংরক্ষিত হয়।'
                        : 'Supplier cost & expenses are saved separately in admin-only productCosts.'}
                    </p>
                  </div>

                  {/* Multi-line Description */}
                  <div className="sm:col-span-2 lg:col-span-3 space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <label htmlFor="prod-desc" className="font-semibold text-[#334155]">
                        {lang === 'bn' ? 'বিস্তারিত বিবরণ' : 'Full Description'}
                      </label>
                      <span className="text-[11px] text-[#64748B] tabular-nums">
                        {prodForm.description.length}/1500
                      </span>
                    </div>
                    <textarea
                      id="prod-desc"
                      rows={3}
                      maxLength={1500}
                      placeholder={
                        lang === 'bn'
                          ? 'পণ্যের মান, ব্যবহারবিধি ও গুরুত্বপূর্ণ তথ্য লিখুন...'
                          : 'Write product quality, usage details, and key information...'
                      }
                      value={prodForm.description}
                      onChange={(e) => setProdForm((p) => ({ ...p, description: e.target.value }))}
                      className="w-full p-3 rounded-lg border border-[#CBD5E1] text-sm"
                    />
                  </div>

                  {/* Variants Editor */}
                  <div className="sm:col-span-2 lg:col-span-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-bold text-[#0F172A]">
                        {lang === 'bn' ? `ভ্যারিয়েন্ট (${prodForm.variants.length}/16)` : `Variants (${prodForm.variants.length}/16)`}
                      </p>
                      {prodForm.variants.length < 16 && (
                        <button
                          type="button"
                          onClick={() =>
                            setProdForm((p) => ({
                              ...p,
                              variants: [
                                ...p.variants,
                                { id: `var-${Date.now()}`, type: 'size', label: '', value: '', hex: '' },
                              ],
                            }))
                          }
                          className="h-7 px-2.5 rounded-lg border border-[#CBD5E1] bg-white hover:bg-[#F1F5F9] text-xs font-semibold text-[#0F172A] inline-flex items-center gap-1"
                        >
                          <Plus className="w-3 h-3" />
                          <span>{lang === 'bn' ? 'ভ্যারিয়েন্ট যোগ করুন' : 'Add Variant'}</span>
                        </button>
                      )}
                    </div>
                    {prodForm.variants.map((v, idx) => (
                      <div key={v.id} className="grid grid-cols-12 gap-2 items-center">
                        <select
                          value={v.type}
                          onChange={(e) =>
                            setProdForm((p) => {
                              const next = [...p.variants];
                              next[idx] = { ...next[idx], type: e.target.value as 'color' | 'size' | 'edition' };
                              return { ...p, variants: next };
                            })
                          }
                          className="col-span-4 sm:col-span-2 h-8 px-2 rounded-lg border border-[#CBD5E1] bg-white text-xs"
                        >
                          <option value="size">Size</option>
                          <option value="color">Color</option>
                          <option value="edition">Edition</option>
                        </select>
                        <input
                          placeholder={lang === 'bn' ? 'লেবেল (যেমন: XL / Black)' : 'Label (e.g. XL / Black)'}
                          value={v.label}
                          onChange={(e) =>
                            setProdForm((p) => {
                              const next = [...p.variants];
                              next[idx] = { ...next[idx], label: e.target.value, value: e.target.value };
                              return { ...p, variants: next };
                            })
                          }
                          className="col-span-6 sm:col-span-6 h-8 px-2.5 rounded-lg border border-[#CBD5E1] bg-white text-xs"
                        />
                        {v.type === 'color' ? (
                          <input
                            type="text"
                            placeholder="#000000"
                            value={v.hex || ''}
                            onChange={(e) =>
                              setProdForm((p) => {
                                const next = [...p.variants];
                                next[idx] = { ...next[idx], hex: e.target.value };
                                return { ...p, variants: next };
                              })
                            }
                            className="col-span-10 sm:col-span-3 h-8 px-2 rounded-lg border border-[#CBD5E1] bg-white text-xs font-mono"
                          />
                        ) : (
                          <span className="hidden sm:block sm:col-span-3" />
                        )}
                        <button
                          type="button"
                          aria-label="Remove variant"
                          onClick={() =>
                            setProdForm((p) => ({
                              ...p,
                              variants: p.variants.filter((_, i) => i !== idx),
                            }))
                          }
                          className="col-span-2 sm:col-span-1 h-8 rounded-lg border border-red-200 bg-white hover:bg-red-50 flex items-center justify-center text-[#DC2626]"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>

                  {/* Features / Highlights Editor */}
                  <div className="sm:col-span-2 lg:col-span-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-bold text-[#0F172A]">
                        {lang === 'bn' ? `হাইলাইট / ফিচার (${prodForm.features.length}/12)` : `Highlights / Features (${prodForm.features.length}/12)`}
                      </p>
                      {prodForm.features.length < 12 && (
                        <button
                          type="button"
                          onClick={() =>
                            setProdForm((p) => ({ ...p, features: [...p.features, ''] }))
                          }
                          className="h-7 px-2.5 rounded-lg border border-[#CBD5E1] bg-white hover:bg-[#F1F5F9] text-xs font-semibold text-[#0F172A] inline-flex items-center gap-1"
                        >
                          <Plus className="w-3 h-3" />
                          <span>{lang === 'bn' ? 'ফিচার যোগ করুন' : 'Add Feature'}</span>
                        </button>
                      )}
                    </div>
                    {prodForm.features.map((feat, idx) => (
                      <div key={idx} className="flex items-center gap-2">
                        <input
                          maxLength={160}
                          placeholder={lang === 'bn' ? 'মূল বৈশিষ্ট্য লিখুন...' : 'Enter a key bullet point...'}
                          value={feat}
                          onChange={(e) =>
                            setProdForm((p) => {
                              const next = [...p.features];
                              next[idx] = e.target.value;
                              return { ...p, features: next };
                            })
                          }
                          className="flex-1 h-8 px-2.5 rounded-lg border border-[#CBD5E1] bg-white text-xs"
                        />
                        <button
                          type="button"
                          aria-label="Remove feature"
                          onClick={() =>
                            setProdForm((p) => ({
                              ...p,
                              features: p.features.filter((_, i) => i !== idx),
                            }))
                          }
                          className="w-8 h-8 rounded-lg border border-red-200 bg-white hover:bg-red-50 flex items-center justify-center text-[#DC2626]"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>

                  {/* Specs Editor */}
                  <div className="sm:col-span-2 lg:col-span-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-bold text-[#0F172A]">
                        {lang === 'bn' ? `স্পেসিফিকেশন (${prodForm.specs.length}/20)` : `Specifications (${prodForm.specs.length}/20)`}
                      </p>
                      {prodForm.specs.length < 20 && (
                        <button
                          type="button"
                          onClick={() =>
                            setProdForm((p) => ({
                              ...p,
                              specs: [...p.specs, { label: '', value: '' }],
                            }))
                          }
                          className="h-7 px-2.5 rounded-lg border border-[#CBD5E1] bg-white hover:bg-[#F1F5F9] text-xs font-semibold text-[#0F172A] inline-flex items-center gap-1"
                        >
                          <Plus className="w-3 h-3" />
                          <span>{lang === 'bn' ? 'স্পেক যোগ করুন' : 'Add Spec'}</span>
                        </button>
                      )}
                    </div>
                    {prodForm.specs.map((spec, idx) => (
                      <div key={idx} className="flex flex-wrap sm:flex-nowrap items-center gap-2">
                        <input
                          maxLength={60}
                          placeholder={lang === 'bn' ? 'নাম (যেমন: ম্যাটেরিয়াল)' : 'Label (e.g. Material)'}
                          value={spec.label}
                          onChange={(e) =>
                            setProdForm((p) => {
                              const next = [...p.specs];
                              next[idx] = { ...next[idx], label: e.target.value };
                              return { ...p, specs: next };
                            })
                          }
                          className="w-full sm:w-44 h-8 px-2.5 rounded-lg border border-[#CBD5E1] bg-white text-xs"
                        />
                        <input
                          maxLength={140}
                          placeholder={lang === 'bn' ? 'মান (যেমন: ১০০% কটন)' : 'Value (e.g. 100% Cotton)'}
                          value={spec.value}
                          onChange={(e) =>
                            setProdForm((p) => {
                              const next = [...p.specs];
                              next[idx] = { ...next[idx], value: e.target.value };
                              return { ...p, specs: next };
                            })
                          }
                          className="flex-1 h-8 px-2.5 rounded-lg border border-[#CBD5E1] bg-white text-xs"
                        />
                        <button
                          type="button"
                          aria-label="Remove spec"
                          onClick={() =>
                            setProdForm((p) => ({
                              ...p,
                              specs: p.specs.filter((_, i) => i !== idx),
                            }))
                          }
                          className="w-8 h-8 rounded-lg border border-red-200 bg-white hover:bg-red-50 flex items-center justify-center text-[#DC2626]"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>

                  <AdminProductSeoFields
                    value={{
                      slug: prodForm.slug,
                      seoTitle: prodForm.seoTitle,
                      seoDescription: prodForm.seoDescription,
                      primaryImageAlt: prodForm.primaryImageAlt,
                      canonicalUrlOverride: prodForm.canonicalUrlOverride,
                    }}
                    onChange={(patch) => setProdForm((p) => ({ ...p, ...patch }))}
                    productName={prodForm.name}
                    productDescription={prodForm.description}
                    categoryName={
                      adminMergedCategories.find((c) => c.slug === prodForm.categorySlug)?.name ||
                      prodForm.categorySlug
                    }
                    sellingPrice={Number(prodForm.sellingPrice || 0)}
                    primaryImageUrl={prodForm.images[0]?.url || prodForm.imageUrl}
                    productId={prodForm.id || undefined}
                    existingSlugs={products.map((item) => ({ id: item.id, slug: item.slug }))}
                    lang={lang}
                  />

                  <div className="sm:col-span-2 lg:col-span-3 flex flex-wrap items-center gap-4">
                    <span className="text-xs font-semibold text-[#475569]">{lang === 'bn' ? 'ট্যাগ:' : 'Tags:'}</span>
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
                    <select
                      aria-label="Product status"
                      value={prodForm.isArchived ? 'archived' : prodForm.status}
                      onChange={(e) => {
                        const next = e.target.value as 'draft' | 'active' | 'inactive' | 'out_of_stock' | 'archived';
                        setProdForm((p) => ({
                          ...p,
                          status: next,
                          isArchived: next === 'archived',
                        }));
                      }}
                      className="h-8 px-2.5 rounded-lg border border-[#CBD5E1] bg-white text-xs font-semibold ml-auto"
                    >
                      <option value="active">Status: Active (Public)</option>
                      <option value="draft">Status: Draft (Hidden)</option>
                      <option value="inactive">Status: Inactive (Hidden)</option>
                      <option value="out_of_stock">Status: Out of Stock</option>
                      <option value="archived">Status: Archived (Hidden)</option>
                    </select>
                  </div>

                  {/* Private Profitability Preview & Publish Readiness Checklist */}
                  {(() => {
                    const preview = calculateProductProfitPreviewPaisa({
                      sellingPriceBdt: Number(prodForm.sellingPrice || 0),
                      originalPriceBdt: prodForm.originalPrice ? Number(prodForm.originalPrice) : null,
                      supplierCostBdt: prodForm.supplierCost ? Number(prodForm.supplierCost) : null,
                      applicableExpensesBdt: prodForm.applicableExpenses ? Number(prodForm.applicableExpenses) : 0,
                    });
                    const publishCheck = validateProductForPublish(
                      {
                        id: prodForm.id || undefined,
                        name: prodForm.name,
                        sku: prodForm.sku || undefined,
                        categorySlug: prodForm.categorySlug,
                        sellingPrice: Number(prodForm.sellingPrice || 0),
                        originalPrice: prodForm.originalPrice ? Number(prodForm.originalPrice) : undefined,
                        supplierCost: Number(prodForm.supplierCost || 0),
                        applicableExpenses: Number(prodForm.applicableExpenses || 0),
                        stock: Number(prodForm.stock || 0),
                        description: prodForm.description,
                        images: prodForm.images.filter((i) => i.url.trim()),
                        variants: prodForm.variants,
                        status: prodForm.isArchived ? 'archived' : prodForm.status,
                        isArchived: prodForm.isArchived,
                      },
                      products,
                      { excludeProductId: prodForm.id || undefined, requireImageForPublish: true }
                    );
                    const duplicateSkus = findDuplicateSkus(products);
                    return (
                      <div className="sm:col-span-2 lg:col-span-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 space-y-3 text-xs">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-bold text-[#0F172A]">
                            Private Profitability Preview (Admin-Only · Integer Paisa)
                          </span>
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                              publishCheck.canPublish
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : 'bg-amber-50 text-amber-800 border-amber-200'
                            }`}
                          >
                            {publishCheck.canPublish ? 'Ready to Publish' : 'Draft Only — Fix Items Below'}
                          </span>
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 tabular-nums">
                          <div className="bg-white border border-[#E2E8F0] rounded-lg p-2.5">
                            <span className="text-[10px] text-[#64748B] block">Selling</span>
                            <span className="font-bold text-[#0F172A]">
                              {formatPaisaAsBDT(preview.sellingPricePaisa)}
                              {preview.discountPercent !== null ? ` (-${preview.discountPercent}%)` : ''}
                            </span>
                          </div>
                          <div className="bg-white border border-[#E2E8F0] rounded-lg p-2.5">
                            <span className="text-[10px] text-[#64748B] block">Cost + Expenses</span>
                            <span className="font-bold text-[#334155]">
                              {preview.totalKnownCostPaisa !== null
                                ? formatPaisaAsBDT(preview.totalKnownCostPaisa)
                                : 'Missing Cost'}
                            </span>
                          </div>
                          <div className="bg-white border border-[#E2E8F0] rounded-lg p-2.5">
                            <span className="text-[10px] text-[#64748B] block">Est. Unit Profit</span>
                            <span
                              className={`font-bold ${
                                preview.estimatedProfitPaisa === null
                                  ? 'text-amber-700'
                                  : preview.estimatedProfitPaisa >= 0
                                    ? 'text-emerald-700'
                                    : 'text-red-600'
                              }`}
                            >
                              {preview.estimatedProfitPaisa !== null
                                ? formatPaisaAsBDT(preview.estimatedProfitPaisa)
                                : '—'}
                            </span>
                          </div>
                          <div className="bg-white border border-[#E2E8F0] rounded-lg p-2.5">
                            <span className="text-[10px] text-[#64748B] block">Margin</span>
                            <span className="font-bold text-[#0F172A]">
                              {preview.marginPercent !== null ? `${preview.marginPercent}%` : '—'}
                            </span>
                          </div>
                        </div>
                        {(publishCheck.blockingErrors.length > 0 || publishCheck.warnings.length > 0 || duplicateSkus.size > 0) && (
                          <div className="space-y-1">
                            {publishCheck.blockingErrors.map((err, i) => (
                              <p key={`err-${i}`} className="text-[11px] font-semibold text-red-700">
                                • {err}
                              </p>
                            ))}
                            {publishCheck.warnings.map((w, i) => (
                              <p key={`warn-${i}`} className="text-[11px] text-amber-800">
                                • {w}
                              </p>
                            ))}
                            {duplicateSkus.size > 0 && (
                              <p className="text-[11px] text-red-700">
                                • Existing catalog has duplicate SKU(s): {[...duplicateSkus.keys()].join(', ')}
                              </p>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })()}
                </div>
                <button type="submit" disabled={prodBusy || !prodImageUrlValid} className="h-10 px-5 rounded-lg bg-[#1D4ED8] text-white text-sm font-semibold disabled:opacity-60">
                  {prodBusy
                    ? lang === 'bn'
                      ? 'সংরক্ষণ হচ্ছে...'
                      : 'Saving...'
                    : prodForm.id
                      ? lang === 'bn'
                        ? 'প্রোডাক্ট আপডেট করুন'
                        : 'Update Product'
                      : lang === 'bn'
                        ? 'প্রোডাক্ট সেভ করুন'
                        : 'Save Product'}
                </button>
              </form>

              <div className="bg-white rounded-2xl border border-[#E2E8F0] p-4 flex flex-wrap gap-3 items-center">
                <div className="relative flex-1 min-w-[200px]">
                  <Search className="w-4 h-4 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input placeholder="Search products or SKU..." value={prodSearch} onChange={(e) => setProdSearch(e.target.value)} className="w-full h-9 pl-9 pr-3 rounded-lg border border-[#CBD5E1] text-xs" />
                </div>
                <select value={prodCatFilter} onChange={(e) => setProdCatFilter(e.target.value)} className="h-9 px-3 rounded-lg border border-[#CBD5E1] text-xs bg-white">
                  <option value="all">All Categories ({products.length})</option>
                  {adminMergedCategories.map((c) => <option key={c.id} value={c.slug}>{c.name}</option>)}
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
                      const readiness = validateProductReadiness(p);
                      const missingCost = !p.supplierCost || p.supplierCost <= 0;
                      return (
                        <tr key={p.id} className={p.isArchived ? 'bg-slate-50/70' : ''}>
                          <td className="py-3 px-4">
                            <p className="font-medium text-[#0F172A] flex flex-wrap items-center gap-1.5">
                              <span>{p.name}</span>
                              {p.isArchived ? (
                                <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-slate-200 text-slate-700">
                                  {lang === 'bn' ? 'আর্কাইভড' : 'Archived'}
                                </span>
                              ) : readiness.valid ? (
                                <span
                                  title={readiness.warnings.join(' • ') || undefined}
                                  className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200"
                                >
                                  {lang === 'bn' ? 'সক্রিয়' : 'Active'}
                                </span>
                              ) : (
                                <span
                                  title={[...readiness.errors, ...readiness.warnings].join(' • ')}
                                  className="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200"
                                >
                                  {lang === 'bn' ? 'ড্রাফট' : 'Draft'}
                                </span>
                              )}
                              {!p.isArchived && missingCost && (
                                <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-red-50 text-red-700 border border-red-200">
                                  {lang === 'bn' ? 'কস্ট নেই' : 'Missing Cost'}
                                </span>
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
                                      <p className="text-[10px] text-[#64748B] font-semibold">Gross Revenue</p>
                                      <p className="font-bold tabular-nums text-[#0F172A]">
                                        {formatPaisaAsBDT(finSnap.grossRevenuePaisa)}
                                      </p>
                                    </div>
                                    <div>
                                      <p className="text-[10px] text-[#64748B] font-semibold">Supplier Cost</p>
                                      <p className={`font-bold tabular-nums ${finSnap.hasMissingCost ? 'text-red-700' : 'text-[#0F172A]'}`}>
                                        {finSnap.supplierCostPaisa === null ? 'Missing cost' : formatPaisaAsBDT(finSnap.supplierCostPaisa)}
                                      </p>
                                    </div>
                                    <div>
                                      <p className="text-[10px] text-[#64748B] font-semibold">Product Gross Profit</p>
                                      <p className="font-bold tabular-nums text-[#0F766E]">
                                        {finSnap.productGrossProfitPaisa === null || finSnap.productGrossProfitPaisa === undefined
                                          ? 'Pending cost'
                                          : formatPaisaAsBDT(finSnap.productGrossProfitPaisa)}
                                      </p>
                                    </div>
                                    <div>
                                      <p className="text-[10px] text-[#64748B] font-semibold">Actual Courier Cost</p>
                                      <p className="font-semibold text-[#64748B]">Not recorded</p>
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
                                    {lang === 'bn' ? 'সাপ্লায়ার অর্ডার রেফ (DropbazarBD / ShopeMart)' : 'Supplier Order Ref (DropbazarBD / ShopeMart)'}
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
            <AdminInventoryTab
              products={products}
              lang={lang}
              onUpdateStock={handleQuickStock}
              showToast={showToast}
            />
          )}

          {tab === 'supplier' && (
            <AdminSuppliersTab products={products} lang={lang} showToast={showToast} />
          )}

          {tab === 'settings' && (
            <form onSubmit={handleSaveSettings} className="bg-white rounded-2xl border border-[#E2E8F0] p-6 space-y-5">
              <h2 className="font-display text-lg font-bold text-[#0F172A]">
                {lang === 'bn' ? 'স্টোর, ব্র্যান্ড, ডেলিভারি ও হোমপেজ সেটিংস' : 'Store, Brand, Delivery & Homepage Controls'}
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                <div className="sm:col-span-2 pb-1 border-b border-[#F1F5F9]">
                  <p className="text-xs font-bold text-[#0F172A]">
                    {lang === 'bn' ? 'ব্র্যান্ড ও যোগাযোগের তথ্য (লাইভ Firestore)' : 'Brand & Contact Info (Live Firestore)'}
                  </p>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1">
                    {lang === 'bn' ? 'স্টোরের নাম' : 'Store Name'}
                  </label>
                  <input
                    type="text"
                    maxLength={80}
                    value={settingsForm.storeName || ''}
                    onChange={(e) => setSettingsForm((s) => ({ ...s, storeName: e.target.value }))}
                    className="w-full h-10 px-3 rounded-lg border border-[#CBD5E1]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1">
                    {lang === 'bn' ? 'ডোমেইন' : 'Store Domain'}
                  </label>
                  <input
                    type="text"
                    maxLength={160}
                    value={settingsForm.domain || ''}
                    onChange={(e) => setSettingsForm((s) => ({ ...s, domain: e.target.value }))}
                    className="w-full h-10 px-3 rounded-lg border border-[#CBD5E1]"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-[#334155] mb-1">
                    {lang === 'bn' ? 'ট্যাগলাইন' : 'Tagline'}
                  </label>
                  <input
                    type="text"
                    maxLength={120}
                    value={settingsForm.tagline || ''}
                    onChange={(e) => setSettingsForm((s) => ({ ...s, tagline: e.target.value }))}
                    className="w-full h-10 px-3 rounded-lg border border-[#CBD5E1]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1">
                    {lang === 'bn' ? 'সাপোর্ট ফোন নম্বর' : 'Support Phone Display'}
                  </label>
                  <input
                    type="text"
                    maxLength={40}
                    placeholder="+880 1XXX-XXXXXX"
                    value={settingsForm.supportPhoneDisplay || ''}
                    onChange={(e) => setSettingsForm((s) => ({ ...s, supportPhoneDisplay: e.target.value }))}
                    className="w-full h-10 px-3 rounded-lg border border-[#CBD5E1]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1">
                    {lang === 'bn' ? 'WhatsApp নম্বর' : 'WhatsApp Number Display'}
                  </label>
                  <input
                    type="text"
                    maxLength={40}
                    placeholder="+880 1XXX-XXXXXX"
                    value={settingsForm.supportWhatsAppDisplay || ''}
                    onChange={(e) => setSettingsForm((s) => ({ ...s, supportWhatsAppDisplay: e.target.value }))}
                    className="w-full h-10 px-3 rounded-lg border border-[#CBD5E1]"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-[#334155] mb-1">
                    {lang === 'bn' ? 'সাপোর্ট ইমেইল' : 'Support Email Display'}
                  </label>
                  <input
                    type="email"
                    maxLength={120}
                    placeholder="support@yourdomain.com"
                    value={settingsForm.supportEmailDisplay || ''}
                    onChange={(e) => setSettingsForm((s) => ({ ...s, supportEmailDisplay: e.target.value }))}
                    className="w-full h-10 px-3 rounded-lg border border-[#CBD5E1]"
                  />
                </div>
                <div className="sm:col-span-2 flex flex-wrap gap-5 text-xs text-[#334155]">
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(settingsForm.isPhoneConfigured)}
                      onChange={(e) => setSettingsForm((s) => ({ ...s, isPhoneConfigured: e.target.checked }))}
                      className="w-4 h-4 accent-[#1D4ED8]"
                    />
                    <span>{lang === 'bn' ? 'ফোন নম্বর যাচাইকৃত' : 'Phone Verified'}</span>
                  </label>
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(settingsForm.isWhatsAppConfigured)}
                      onChange={(e) => setSettingsForm((s) => ({ ...s, isWhatsAppConfigured: e.target.checked }))}
                      className="w-4 h-4 accent-[#1D4ED8]"
                    />
                    <span>{lang === 'bn' ? 'WhatsApp সক্রিয়' : 'WhatsApp Active'}</span>
                  </label>
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(settingsForm.isEmailVerified)}
                      onChange={(e) => setSettingsForm((s) => ({ ...s, isEmailVerified: e.target.checked }))}
                      className="w-4 h-4 accent-[#1D4ED8]"
                    />
                    <span>{lang === 'bn' ? 'ইমেইল যাচাইকৃত' : 'Email Verified'}</span>
                  </label>
                  <label className="inline-flex items-center gap-2 cursor-pointer font-semibold text-emerald-800">
                    <input
                      type="checkbox"
                      checked={settingsForm.codEnabled !== false}
                      onChange={(e) => setSettingsForm((s) => ({ ...s, codEnabled: e.target.checked }))}
                      className="w-4 h-4 accent-emerald-600"
                    />
                    <span>{lang === 'bn' ? 'ক্যাশ অন ডেলিভারি (COD) চালু' : 'Cash on Delivery (COD) Enabled'}</span>
                  </label>
                </div>

                <div className="sm:col-span-2 pt-3 pb-1 border-b border-[#F1F5F9]">
                  <p className="text-xs font-bold text-[#0F172A]">
                    {lang === 'bn' ? 'ডেলিভারি চার্জ ও রিটার্ন নীতিমালা' : 'Delivery Charges & Return Policy'}
                  </p>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1">
                    {lang === 'bn' ? 'ঢাকার ভেতরে ডেলিভারি (৳)' : 'Inside Dhaka Delivery (৳)'}
                  </label>
                  <input type="number" min={0} value={settingsForm.deliveryChargeInsideDhaka} onChange={(e) => setSettingsForm((s) => ({ ...s, deliveryChargeInsideDhaka: Number(e.target.value) }))} className="w-full h-10 px-3 rounded-lg border border-[#CBD5E1] tabular-nums" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1">
                    {lang === 'bn' ? 'ঢাকার বাইরে ডেলিভারি (৳)' : 'Outside Dhaka Delivery (৳)'}
                  </label>
                  <input type="number" min={0} value={settingsForm.deliveryChargeOutsideDhaka} onChange={(e) => setSettingsForm((s) => ({ ...s, deliveryChargeOutsideDhaka: Number(e.target.value) }))} className="w-full h-10 px-3 rounded-lg border border-[#CBD5E1] tabular-nums" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1">
                    {lang === 'bn' ? 'ফ্রি ডেলিভারি ন্যূনতম অর্ডার (৳)' : 'Free Delivery Threshold (৳)'}
                  </label>
                  <input type="number" min={0} value={settingsForm.freeDeliveryThreshold} onChange={(e) => setSettingsForm((s) => ({ ...s, freeDeliveryThreshold: Number(e.target.value) }))} className="w-full h-10 px-3 rounded-lg border border-[#CBD5E1] tabular-nums" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1">
                    {lang === 'bn' ? 'রিটার্ন সময়সীমা (দিন)' : 'Return Window (Days)'}
                  </label>
                  <input type="number" min={0} value={settingsForm.defaultReturnDays} onChange={(e) => setSettingsForm((s) => ({ ...s, defaultReturnDays: Number(e.target.value) }))} className="w-full h-10 px-3 rounded-lg border border-[#CBD5E1] tabular-nums" />
                </div>
                <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#F1F5F9]">
                  <div>
                    <p className="text-xs font-bold text-[#0F172A]">
                      {lang === 'bn' ? 'ডেলিভারি রেট যাচাইয়ের অবস্থা' : 'Delivery Rate Verification Status'}
                    </p>
                    <p className="text-[11px] text-[#64748B]">
                      {lang === 'bn'
                        ? 'কুরিয়ার বা সাপ্লায়ারের সাথে নিশ্চিত না হওয়া পর্যন্ত Pending রাখুন।'
                        : 'Keep unverified rates marked as pending until confirmed with your courier or supplier.'}
                    </p>
                  </div>
                  <span
                    className={`text-[11px] font-bold px-2.5 py-1 rounded-full border ${
                      settingsForm.deliveryRatesConfirmed
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                        : 'bg-amber-50 border-amber-200 text-amber-800'
                    }`}
                  >
                    {settingsForm.deliveryRatesConfirmed
                      ? lang === 'bn'
                        ? 'নিশ্চিতকৃত রেট'
                        : 'Confirmed Rates'
                      : lang === 'bn'
                        ? 'নিশ্চিতকরণ বাকি'
                        : 'Pending Confirmation'}
                  </span>
                </div>
                <div className="sm:col-span-2 space-y-2">
                  <label className="flex items-center gap-2.5 text-sm text-[#334155] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(settingsForm.freeDeliveryEnabled)}
                      onChange={(e) => setSettingsForm((s) => ({ ...s, freeDeliveryEnabled: e.target.checked }))}
                      className="w-4 h-4 accent-[#1D4ED8]"
                    />
                    <span>{lang === 'bn' ? 'ফ্রি ডেলিভারি সুবিধা চালু করুন' : 'Enable Free Delivery Threshold (disabled by default)'}</span>
                  </label>
                  <label className="flex items-center gap-2.5 text-sm text-[#334155] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(settingsForm.deliveryRatesConfirmed)}
                      onChange={(e) => setSettingsForm((s) => ({ ...s, deliveryRatesConfirmed: e.target.checked }))}
                      className="w-4 h-4 accent-[#1D4ED8]"
                    />
                    <span>{lang === 'bn' ? 'কুরিয়ার চার্জ নিশ্চিত হয়েছে হিসেবে চিহ্নিত করুন' : 'Mark delivery charges as confirmed by courier/supplier'}</span>
                  </label>
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-[#334155] mb-1">
                    {lang === 'bn' ? 'ডেলিভারি রেট ইন্টারনাল নোট (প্রাইভেট)' : 'Delivery Rate Internal Note (private settings/private)'}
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
                  <label className="block text-xs font-semibold text-[#334155] mb-1">
                    {lang === 'bn' ? 'ঘোষণা বার (Announcement Bar) টেক্সট' : 'Announcement Bar Text'}
                  </label>
                  <input type="text" value={settingsForm.announcementText} onChange={(e) => setSettingsForm((s) => ({ ...s, announcementText: e.target.value }))} className="w-full h-10 px-3 rounded-lg border border-[#CBD5E1]" />
                </div>

                <div className="sm:col-span-2 space-y-2.5 pt-2 border-t border-[#F1F5F9]">
                  <p className="text-xs font-bold text-[#0F172A]">
                    {lang === 'bn' ? 'হোমপেজ সেকশন দৃশ্যমানতা' : 'Homepage Section Visibility'}
                  </p>
                  <label className="flex items-center gap-2.5 text-sm text-[#334155] cursor-pointer">
                    <input type="checkbox" checked={settingsForm.showAnnouncementBar !== false} onChange={(e) => setSettingsForm((s) => ({ ...s, showAnnouncementBar: e.target.checked }))} className="w-4 h-4 accent-[#1D4ED8]" />
                    <span>{lang === 'bn' ? 'উপরের ঘোষণা বার দেখান' : 'Show Top Announcement Bar'}</span>
                  </label>
                  <label className="flex items-center gap-2.5 text-sm text-[#334155] cursor-pointer">
                    <input type="checkbox" checked={Boolean(settingsForm.showCouponsOnHomepage)} onChange={(e) => setSettingsForm((s) => ({ ...s, showCouponsOnHomepage: e.target.checked }))} className="w-4 h-4 accent-[#1D4ED8]" />
                    <span>{lang === 'bn' ? 'হোমপেজে ডিসকাউন্ট কুপন দেখান' : 'Show Exclusive Discount Coupons on Homepage'}</span>
                  </label>
                  <label className="flex items-center gap-2.5 text-sm text-[#334155] cursor-pointer">
                    <input type="checkbox" checked={settingsForm.showBlogOnHomepage !== false} onChange={(e) => setSettingsForm((s) => ({ ...s, showBlogOnHomepage: e.target.checked }))} className="w-4 h-4 accent-[#1D4ED8]" />
                    <span>{lang === 'bn' ? 'হোমপেজে ব্লগ ও আপডেট দেখান' : 'Show Blog & Latest Updates on Homepage'}</span>
                  </label>
                </div>

                {/* Read-only Payment & Production Feature-Flag Readiness */}
                <div className="sm:col-span-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 space-y-2 text-xs">
                  <p className="font-bold text-[#0F172A]">
                    Payment &amp; Checkout Readiness Flags (Server-Controlled)
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                    {[
                      { label: 'Cash on Delivery (COD)', value: settingsForm.codEnabled !== false ? 'Enabled' : 'Disabled', ok: settingsForm.codEnabled !== false },
                      { label: 'Advance Delivery Charge', value: DEFAULT_FEATURE_FLAGS.advanceDeliveryEnabled ? 'Enabled' : 'Disabled (Pay ৳0 now)', ok: !DEFAULT_FEATURE_FLAGS.advanceDeliveryEnabled },
                      { label: 'Online Payment Gateway', value: DEFAULT_FEATURE_FLAGS.onlinePaymentEnabled ? 'Enabled' : 'Disabled', ok: !DEFAULT_FEATURE_FLAGS.onlinePaymentEnabled },
                      { label: 'Secure Checkout v2', value: DEFAULT_FEATURE_FLAGS.secureCheckoutEnabled ? 'Enabled' : 'Off (Default Safe)', ok: true },
                      { label: 'Inventory Reservation', value: DEFAULT_FEATURE_FLAGS.inventoryReservationEnabled ? 'Enabled' : 'Off (Default Safe)', ok: true },
                      { label: 'Auto Supplier Submit', value: DEFAULT_FEATURE_FLAGS.autoSupplierSubmissionEnabled ? 'Enabled' : 'Locked Off', ok: !DEFAULT_FEATURE_FLAGS.autoSupplierSubmissionEnabled },
                    ].map((row) => (
                      <div key={row.label} className="bg-white border border-[#E2E8F0] rounded-lg px-3 py-2 flex items-center justify-between gap-2">
                        <span className="text-[#475569]">{row.label}</span>
                        <span className={`font-bold whitespace-nowrap ${row.ok ? 'text-emerald-700' : 'text-amber-700'}`}>
                          {row.value}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
              <button type="submit" disabled={savingSettings} className="h-10 px-5 rounded-lg bg-[#1D4ED8] text-white text-sm font-semibold disabled:opacity-60">
                {savingSettings
                  ? lang === 'bn'
                    ? 'সংরক্ষণ হচ্ছে...'
                    : 'Saving...'
                  : lang === 'bn'
                    ? 'সেটিংস সংরক্ষণ করুন'
                    : 'Save Settings'}
              </button>
            </form>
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
  );
};
