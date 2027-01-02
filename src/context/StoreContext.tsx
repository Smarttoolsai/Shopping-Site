import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { applySeoToDocument } from '../utils/domSeo';
import {
  buildCanonicalUrl,
  DEFAULT_OG_IMAGE_PATH,
  resolveSiteOrigin,
  toAbsoluteUrl,
  type SeoMetadata,
} from '../utils/seo';
import {
  createUserWithEmailAndPassword,
  getRedirectResult,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import { auth, googleProvider } from '../firebase';
import {
  deleteFirebaseAddress,
  saveFirebaseAddress,
  syncFirebaseUserProfile,
  updateFirebaseUserLanguage,
  updateFirebaseUserMobile,
} from '../utils/firebaseProfile';
import {
  extractPhoneFromSyntheticEmail,
  formatBangladeshPhoneLocal,
  isUserAuthVerified,
  phoneToSyntheticEmail,
} from '../utils/phoneAuth';
import { useLanguage } from './LanguageContext';
import {
  fetchHomepageCoupons,
  fetchPublicBlogPosts,
  fetchPublicCategories,
  fetchPublicProducts,
  fetchPublicStoreSettings,
  getAdminAuthorizationStatus,
  type AdminAuthReason,
} from '../utils/firestoreDb';
import { mergeCategoriesWithCatalog } from '../config/categoryCatalog';
import { mergeBlogPostsWithBuiltIns } from '../config/builtInBlogPosts';
import { mergeProductsWithBuiltInDigitals } from '../config/builtInDigitalCatalog';
import type {
  BlogPost,
  CartItem,
  Category,
  CouponItem,
  CustomerAddressBookEntry,
  CustomerProfile,
  Order,
  PublicProduct,
  StoreSettings,
} from '../types/commerce';
import { updateCartItemQty, upsertCartItem } from '../utils/commerce';

const STORAGE_CART = 'bazarmart_cart_v1';
const STORAGE_WISHLIST = 'bazarmart_wishlist_v1';
const STORAGE_RECENT_VIEWED = 'bazarmart_recent_viewed_v1';
const STORAGE_RECENT_SEARCHES = 'bazarmart_recent_searches_v1';
const STORAGE_LOCATION = 'bazarmart_delivery_zone_v1';
const STORAGE_COUPON = 'bazarmart_coupon_v1';
const STORAGE_CATALOG_CACHE = 'bazarmart_catalog_cache_v1';
const STORAGE_CATALOG_QUOTA_COOLDOWN = 'bazarmart_catalog_quota_until_v1';
const CATALOG_CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutes — prevents redundant full-collection reads on reloads
const CATALOG_QUOTA_COOLDOWN_MS = 15 * 60 * 1000; // 15 minutes backoff after daily quota exhaustion

interface CachedCatalogSnapshot {
  products: PublicProduct[];
  categories: Category[];
  coupons: CouponItem[];
  blogPosts: BlogPost[];
  settings: StoreSettings;
  fetchedAt: number;
}

function isQuotaExceededError(err: unknown): boolean {
  const raw =
    err && typeof err === 'object' && 'message' in err
      ? String((err as { message: unknown }).message)
      : String(err || '');
  return /quota limit exceeded|quota exceeded|resource[-_ ]exhausted|free daily .* read units/i.test(
    raw
  );
}

const DEFAULT_SETTINGS: StoreSettings = {
  storeName: 'BazarMart BD',
  tagline: 'Discover More. Live Better.',
  domain: 'https://bazarmartbd.com',
  currencyCode: 'BDT',
  currencySymbol: '৳',
  deliveryChargeInsideDhaka: 70,
  deliveryChargeOutsideDhaka: 130,
  freeDeliveryThreshold: 0,
  freeDeliveryEnabled: false,
  deliveryRatesConfirmed: false,
  deliveryRatesNote: 'Placeholder rates pending final confirmation with ShopeMart / courier partners.',
  defaultReturnDays: 7,
  announcementText:
    'Winter & New Year 2027 Collection Live · Cash on Delivery across Bangladesh · Fast Nationwide Dispatch',
  showAnnouncementBar: true,
  showCouponsOnHomepage: false,
  showBlogOnHomepage: true,
  codEnabled: true,
  supportPhoneDisplay: '+880 1766-784315',
  supportWhatsAppDisplay: '+880 1766-784315',
  supportEmailDisplay: 'bazarmartbds@gmail.com',
  isPhoneConfigured: true,
  isWhatsAppConfigured: true,
  isEmailVerified: true,
};

function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export interface ToastMessage {
  id: number;
  text: string;
  tone: 'info' | 'success' | 'error';
}

interface StoreContextValue {
  pathname: string;
  searchParams: URLSearchParams;
  navigate: (to: string, opts?: { replace?: boolean }) => void;

  products: PublicProduct[];
  categories: Category[];
  coupons: CouponItem[];
  blogPosts: BlogPost[];
  settings: StoreSettings;
  catalogLoading: boolean;
  catalogError: string | null;
  refreshCatalog: (opts?: { force?: boolean }) => Promise<void>;

  cart: CartItem[];
  cartCount: number;
  addToCart: (item: CartItem, openToast?: boolean) => void;
  setCartQuantity: (productId: string, variantId: string | undefined, qty: number) => void;
  removeFromCart: (productId: string, variantId: string | undefined) => void;
  clearCart: () => void;

  wishlistIds: string[];
  toggleWishlist: (productId: string, name?: string) => void;
  isWishlisted: (productId: string) => boolean;

  recentlyViewedIds: string[];
  recordProductView: (productId: string) => void;

  recentSearches: string[];
  recordSearch: (term: string) => void;
  clearRecentSearches: () => void;

  deliveryLabel: string;
  setDeliveryLabel: (label: string) => void;

  appliedCouponCode: string;
  setAppliedCouponCode: (code: string) => void;
  clearCoupon: () => void;

  authReady: boolean;
  firebaseUser: User | null;
  isFirebaseAuth: boolean;
  isEmailVerified: boolean;
  isAdmin: boolean;
  adminAuthReason: AdminAuthReason;
  adminCheckLoading: boolean;
  recheckAdminStatus: () => Promise<boolean>;
  customerToken: string | null;
  customerProfile: CustomerProfile | null;
  setCustomerSession: (token: string | null, profile: CustomerProfile | null) => void;
  signInWithGoogle: () => Promise<CustomerProfile>;
  signInWithGoogleRedirect: () => Promise<void>;
  redirectAuthError: unknown;
  clearRedirectAuthError: () => void;
  signInWithEmailPassword: (email: string, password: string) => Promise<User>;
  registerWithEmailPassword: (params: {
    fullName: string;
    mobile: string;
    email: string;
    password: string;
  }) => Promise<User>;
  signInWithPhonePassword: (phone: string, password: string) => Promise<User>;
  registerWithPhonePassword: (params: {
    firstName: string;
    lastName: string;
    phone: string;
    password: string;
  }) => Promise<User>;
  refreshFirebaseAuthUser: () => Promise<User | null>;
  saveCustomerFirebaseAddress: (input: Omit<CustomerAddressBookEntry, 'id'>) => Promise<void>;
  deleteCustomerFirebaseAddress: (addressId: string) => Promise<void>;
  saveCustomerFirebaseMobile: (mobile: string) => Promise<void>;
  sendFirebasePasswordReset: (email: string) => Promise<void>;
  resendFirebaseEmailVerification: () => Promise<void>;
  logoutCustomer: () => void;

  adminToken: string | null;
  setAdminToken: (token: string | null) => void;

  lastCreatedOrder: Order | null;
  setLastCreatedOrder: (order: Order | null) => void;

  quickViewProduct: PublicProduct | null;
  openQuickView: (product: PublicProduct | null) => void;

  toasts: ToastMessage[];
  showToast: (text: string, tone?: ToastMessage['tone']) => void;
  dismissToast: (id: number) => void;
}

const StoreContext = createContext<StoreContextValue | null>(null);

export const StoreProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { t, applyAccountLang, registerLanguageChangeListener } = useLanguage();
  const [locationState, setLocationState] = useState<{ pathname: string; search: string }>(() => ({
    pathname: window.location.pathname || '/',
    search: window.location.search || '',
  }));

  const initialCatalogCache = useMemo<CachedCatalogSnapshot | null>(() => {
    const cached = readStorage<CachedCatalogSnapshot | null>(STORAGE_CATALOG_CACHE, null);
    if (!cached || typeof cached.fetchedAt !== 'number' || !Array.isArray(cached.products)) {
      return null;
    }
    return cached;
  }, []);

  const [products, setProducts] = useState<PublicProduct[]>(() =>
    mergeProductsWithBuiltInDigitals(initialCatalogCache?.products || [])
  );
  const [categories, setCategories] = useState<Category[]>(() =>
    initialCatalogCache?.categories ? mergeCategoriesWithCatalog(initialCatalogCache.categories) : []
  );
  const [coupons, setCoupons] = useState<CouponItem[]>(() => initialCatalogCache?.coupons || []);
  const [blogPosts, setBlogPosts] = useState<BlogPost[]>(() =>
    mergeBlogPostsWithBuiltIns(initialCatalogCache?.blogPosts || [])
  );
  const [settings, setSettings] = useState<StoreSettings>(() =>
    initialCatalogCache?.settings
      ? { ...DEFAULT_SETTINGS, ...initialCatalogCache.settings }
      : DEFAULT_SETTINGS
  );
  const [catalogLoading, setCatalogLoading] = useState(() => !initialCatalogCache);
  const [catalogError, setCatalogError] = useState<string | null>(null);

  const [cart, setCart] = useState<CartItem[]>(() => readStorage(STORAGE_CART, []));
  const [wishlistIds, setWishlistIds] = useState<string[]>(() => readStorage(STORAGE_WISHLIST, []));
  const [recentlyViewedIds, setRecentlyViewedIds] = useState<string[]>(() =>
    readStorage(STORAGE_RECENT_VIEWED, [])
  );
  const [recentSearches, setRecentSearches] = useState<string[]>(() =>
    readStorage(STORAGE_RECENT_SEARCHES, [])
  );
  const [deliveryLabel, setDeliveryLabelState] = useState<string>(() =>
    readStorage(STORAGE_LOCATION, 'Dhaka City')
  );
  const [appliedCouponCode, setAppliedCouponCodeState] = useState<string>(() =>
    readStorage(STORAGE_COUPON, '')
  );

  // Unified Firebase Auth state (Option 1 Starter Tier — zero Express tokens)
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [adminAuthReason, setAdminAuthReason] = useState<AdminAuthReason>('signed_out');
  const [adminCheckLoading, setAdminCheckLoading] = useState(false);
  const [redirectAuthError, setRedirectAuthError] = useState<unknown>(null);
  const [customerToken, setCustomerToken] = useState<string | null>(null);
  const [customerProfile, setCustomerProfile] = useState<CustomerProfile | null>(null);
  const [adminToken, setAdminToken] = useState<string | null>(null);

  const [lastCreatedOrder, setLastCreatedOrder] = useState<Order | null>(null);
  const [quickViewProduct, setQuickViewProduct] = useState<PublicProduct | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const showToast = useCallback((text: string, tone: ToastMessage['tone'] = 'info') => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev.slice(-2), { id, text, tone }]);
    const duration = tone === 'error' ? 4200 : 2600;
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, duration);
  }, []);

  const dismissToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  useEffect(() => {
    const onPopState = () => {
      setLocationState({
        pathname: window.location.pathname || '/',
        search: window.location.search || '',
      });
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = useCallback((to: string, opts?: { replace?: boolean }) => {
    const url = new URL(to, window.location.origin);
    const nextPath = url.pathname;
    const nextSearch = url.search;
    if (opts?.replace) {
      window.history.replaceState({}, '', `${nextPath}${nextSearch}`);
    } else {
      window.history.pushState({}, '', `${nextPath}${nextSearch}`);
    }
    setLocationState({ pathname: nextPath, search: nextSearch });
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
  }, []);

  const refreshCatalog = useCallback(async (opts?: { force?: boolean }) => {
    const force = Boolean(opts?.force);
    const now = Date.now();
    const cached = readStorage<CachedCatalogSnapshot | null>(STORAGE_CATALOG_CACHE, null);
    const hasUsableCache = Boolean(cached && Array.isArray(cached.products) && cached.products.length > 0);

    if (!force && cached && typeof cached.fetchedAt === 'number') {
      if (now - cached.fetchedAt < CATALOG_CACHE_TTL_MS) {
        setCatalogLoading(false);
        return;
      }
    }

    if (!force) {
      const quotaUntil = readStorage<number>(STORAGE_CATALOG_QUOTA_COOLDOWN, 0);
      if (quotaUntil > now) {
        setCatalogLoading(false);
        if (!hasUsableCache) {
          setCatalogError('QUOTA_EXCEEDED');
        }
        return;
      }
    }

    if (!hasUsableCache) {
      setCatalogLoading(true);
    }
    setCatalogError(null);
    try {
      const [prods, cats, cfg, posts] = await Promise.all([
        fetchPublicProducts(),
        fetchPublicCategories(),
        fetchPublicStoreSettings(),
        fetchPublicBlogPosts(),
      ]);
      const resolvedSettings = cfg ? { ...DEFAULT_SETTINGS, ...cfg } : DEFAULT_SETTINGS;
      const mergedProducts = mergeProductsWithBuiltInDigitals(prods);
      const mergedCategories = mergeCategoriesWithCatalog(cats);
      const mergedPosts = mergeBlogPostsWithBuiltIns(posts);
      const cpns = resolvedSettings.showCouponsOnHomepage ? await fetchHomepageCoupons() : [];

      setProducts(mergedProducts);
      setCategories(mergedCategories);
      setSettings(resolvedSettings);
      setBlogPosts(mergedPosts);
      setCoupons(cpns);

      try {
        const snapshot: CachedCatalogSnapshot = {
          products: prods,
          categories: cats,
          coupons: cpns,
          blogPosts: posts,
          settings: resolvedSettings,
          fetchedAt: Date.now(),
        };
        window.localStorage.setItem(STORAGE_CATALOG_CACHE, JSON.stringify(snapshot));
        window.localStorage.removeItem(STORAGE_CATALOG_QUOTA_COOLDOWN);
      } catch {
        // ignore localStorage quota errors
      }
    } catch (err) {
      const quotaHit = isQuotaExceededError(err);
      if (quotaHit) {
        try {
          window.localStorage.setItem(
            STORAGE_CATALOG_QUOTA_COOLDOWN,
            JSON.stringify(Date.now() + CATALOG_QUOTA_COOLDOWN_MS)
          );
        } catch {
          // ignore
        }
      }
      // Keep stale cached catalog visible instead of dumping raw JSON errors on customers
      if (!hasUsableCache) {
        setCatalogError(quotaHit ? 'QUOTA_EXCEEDED' : 'CATALOG_LOAD_FAILED');
      }
    } finally {
      setCatalogLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshCatalog();
  }, [refreshCatalog]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_CART, JSON.stringify(cart));
    } catch {
      // ignore storage quota errors
    }
  }, [cart]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_WISHLIST, JSON.stringify(wishlistIds));
    } catch {
      // ignore
    }
  }, [wishlistIds]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_RECENT_VIEWED, JSON.stringify(recentlyViewedIds));
    } catch {
      // ignore
    }
  }, [recentlyViewedIds]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_RECENT_SEARCHES, JSON.stringify(recentSearches));
    } catch {
      // ignore
    }
  }, [recentSearches]);

  const setDeliveryLabel = useCallback((label: string) => {
    setDeliveryLabelState(label);
    try {
      window.localStorage.setItem(STORAGE_LOCATION, JSON.stringify(label));
    } catch {
      // ignore
    }
  }, []);

  const setAppliedCouponCode = useCallback((code: string) => {
    const clean = (code || '').trim().toUpperCase();
    setAppliedCouponCodeState(clean);
    try {
      window.localStorage.setItem(STORAGE_COUPON, JSON.stringify(clean));
    } catch {
      // ignore
    }
  }, []);

  const clearCoupon = useCallback(() => {
    setAppliedCouponCodeState('');
    try {
      window.localStorage.removeItem(STORAGE_COUPON);
    } catch {
      // ignore
    }
  }, []);

  const addToCart = useCallback(
    (item: CartItem, openToast = true) => {
      setCart((prev) => upsertCartItem(prev, item));
      if (openToast) {
        showToast(t.common.addedToCart.replace('{name}', item.name), 'success');
      }
    },
    [showToast, t.common.addedToCart]
  );

  const setCartQuantity = useCallback((productId: string, variantId: string | undefined, qty: number) => {
    setCart((prev) => updateCartItemQty(prev, productId, variantId, qty));
  }, []);

  const removeFromCart = useCallback(
    (productId: string, variantId: string | undefined) => {
      setCart((prev) =>
        prev.filter((it) => !(it.productId === productId && (it.variantId || '') === (variantId || '')))
      );
      showToast(t.common.removedFromCart, 'info');
    },
    [showToast, t.common.removedFromCart]
  );

  const clearCart = useCallback(() => {
    setCart([]);
  }, []);

  const toggleWishlist = useCallback(
    (productId: string, name?: string) => {
      setWishlistIds((prev) => {
        const exists = prev.includes(productId);
        if (exists) {
          showToast(t.common.removedFromWishlist, 'info');
          return prev.filter((id) => id !== productId);
        }
        showToast(name ? `${t.common.savedToWishlist} (${name})` : t.common.savedToWishlist, 'success');
        return [productId, ...prev];
      });
    },
    [showToast, t.common.removedFromWishlist, t.common.savedToWishlist]
  );

  const isWishlisted = useCallback((productId: string) => wishlistIds.includes(productId), [wishlistIds]);

  const recordProductView = useCallback((productId: string) => {
    setRecentlyViewedIds((prev) => [productId, ...prev.filter((id) => id !== productId)].slice(0, 8));
  }, []);

  const recordSearch = useCallback((term: string) => {
    const clean = term.trim();
    if (!clean) return;
    setRecentSearches((prev) => [clean, ...prev.filter((s) => s.toLowerCase() !== clean.toLowerCase())].slice(0, 6));
  }, []);

  const clearRecentSearches = useCallback(() => {
    setRecentSearches([]);
  }, []);

  const recheckAdminStatus = useCallback(async (): Promise<boolean> => {
    const user = auth.currentUser;
    if (!user) {
      setIsAdmin(false);
      setAdminAuthReason('signed_out');
      return false;
    }
    setAdminCheckLoading(true);
    try {
      const status = await getAdminAuthorizationStatus();
      setIsAdmin(status.authorized);
      setAdminAuthReason(status.reason);
      return status.authorized;
    } finally {
      setAdminCheckLoading(false);
    }
  }, []);

  const buildFallbackProfile = (user: User): CustomerProfile => {
    const derivedPhone = extractPhoneFromSyntheticEmail(user.email) || '';
    return {
      id: user.uid,
      fullName: user.displayName || derivedPhone || user.email?.split('@')[0] || 'Customer',
      email: user.email || '',
      mobile: derivedPhone,
      createdAt: new Date().toISOString(),
      savedAddresses: [],
    };
  };

  useEffect(() => {
    let active = true;
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (!active) return;
      setFirebaseUser(user);
      setCustomerToken(null);
      if (user) {
        if (isUserAuthVerified(user)) {
          try {
            const profile = await syncFirebaseUserProfile(user);
            if (!active || auth.currentUser?.uid !== user.uid) return;
            setCustomerProfile(profile);
            if (profile.preferredLanguage === 'bn' || profile.preferredLanguage === 'en') {
              applyAccountLang(profile.preferredLanguage);
            }
          } catch {
            if (!active || auth.currentUser?.uid !== user.uid) return;
            setCustomerProfile(buildFallbackProfile(user));
          }
        } else {
          // Do not write to Firestore before email verification (required by firestore.rules).
          setCustomerProfile(buildFallbackProfile(user));
        }
        const adminStatus = await getAdminAuthorizationStatus();
        if (active && auth.currentUser?.uid === user.uid) {
          setIsAdmin(adminStatus.authorized);
          setAdminAuthReason(adminStatus.reason);
        }
      } else {
        setCustomerProfile(null);
        setIsAdmin(false);
        setAdminAuthReason('signed_out');
        setAdminToken(null);
      }
      setAuthReady(true);
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, [applyAccountLang]);

  useEffect(() => {
    let active = true;
    getRedirectResult(auth)
      .then(async (credential) => {
        if (!active || !credential?.user) return;
        const user = credential.user;
        setFirebaseUser(user);
        setCustomerToken(null);
        setRedirectAuthError(null);
        if (isUserAuthVerified(user)) {
          try {
            const profile = await syncFirebaseUserProfile(user);
            if (!active || auth.currentUser?.uid !== user.uid) return;
            setCustomerProfile(profile);
            if (profile.preferredLanguage === 'bn' || profile.preferredLanguage === 'en') {
              applyAccountLang(profile.preferredLanguage);
            }
          } catch (syncErr) {
            console.error('Redirect sign-in succeeded but Firestore profile sync failed:', syncErr);
            if (!active || auth.currentUser?.uid !== user.uid) return;
            setCustomerProfile(buildFallbackProfile(user));
          }
        } else {
          setCustomerProfile(buildFallbackProfile(user));
        }
        const adminStatus = await getAdminAuthorizationStatus();
        if (active && auth.currentUser?.uid === user.uid) {
          setIsAdmin(adminStatus.authorized);
          setAdminAuthReason(adminStatus.reason);
        }
      })
      .catch((err) => {
        if (!active) return;
        console.error('Firebase redirect sign-in failed:', err);
        setRedirectAuthError(err);
      });
    return () => {
      active = false;
    };
  }, [applyAccountLang]);

  useEffect(() => {
    registerLanguageChangeListener((nextLang) => {
      const user = auth.currentUser;
      if (!user || !isUserAuthVerified(user)) return;
      setCustomerProfile((prev) => (prev ? { ...prev, preferredLanguage: nextLang } : prev));
      void updateFirebaseUserLanguage(user.uid, nextLang).catch((err) => {
        console.error('Failed to save preferred language to Firestore:', err);
      });
    });
    return () => registerLanguageChangeListener(null);
  }, [registerLanguageChangeListener]);

  const setCustomerSession = useCallback((token: string | null, profile: CustomerProfile | null) => {
    setCustomerToken(token);
    setCustomerProfile(profile);
  }, []);

  const clearRedirectAuthError = useCallback(() => {
    setRedirectAuthError(null);
  }, []);

  const signInWithGoogle = useCallback(async (): Promise<CustomerProfile> => {
    setRedirectAuthError(null);
    const credential = await signInWithPopup(auth, googleProvider);
    setFirebaseUser(credential.user);
    setCustomerToken(null);

    let profile = buildFallbackProfile(credential.user);
    if (credential.user.emailVerified) {
      try {
        profile = await syncFirebaseUserProfile(credential.user);
        if (profile.preferredLanguage === 'bn' || profile.preferredLanguage === 'en') {
          applyAccountLang(profile.preferredLanguage);
        }
      } catch (syncErr) {
        // Keep the verified Auth session active instead of reporting Google Sign-In failure.
        console.error('Google Sign-In succeeded but Firestore profile sync failed:', syncErr);
      }
    }
    setCustomerProfile(profile);
    const adminStatus = await getAdminAuthorizationStatus();
    setIsAdmin(adminStatus.authorized);
    setAdminAuthReason(adminStatus.reason);
    return profile;
  }, [applyAccountLang]);

  const signInWithGoogleRedirect = useCallback(async (): Promise<void> => {
    setRedirectAuthError(null);
    await signInWithRedirect(auth, googleProvider);
  }, []);

  const signInWithEmailPassword = useCallback(async (email: string, password: string): Promise<User> => {
    const credential = await signInWithEmailAndPassword(auth, email.trim(), password);
    setFirebaseUser(credential.user);
    setCustomerToken(null);
    if (isUserAuthVerified(credential.user)) {
      try {
        const profile = await syncFirebaseUserProfile(credential.user);
        setCustomerProfile(profile);
        if (profile.preferredLanguage === 'bn' || profile.preferredLanguage === 'en') {
          applyAccountLang(profile.preferredLanguage);
        }
      } catch {
        setCustomerProfile(buildFallbackProfile(credential.user));
      }
    } else {
      setCustomerProfile(buildFallbackProfile(credential.user));
    }
    const adminStatus = await getAdminAuthorizationStatus();
    setIsAdmin(adminStatus.authorized);
    setAdminAuthReason(adminStatus.reason);
    return credential.user;
  }, [applyAccountLang]);

  const registerWithEmailPassword = useCallback(
    async (params: { fullName: string; mobile: string; email: string; password: string }): Promise<User> => {
      const credential = await createUserWithEmailAndPassword(auth, params.email.trim(), params.password);
      const displayName = params.fullName.trim().slice(0, 120);
      if (displayName) {
        await updateProfile(credential.user, { displayName }).catch(() => undefined);
      }
      // Send verification email right after account creation.
      await sendEmailVerification(credential.user).catch(() => undefined);
      setFirebaseUser(credential.user);
      setCustomerToken(null);
      setCustomerProfile({
        id: credential.user.uid,
        fullName: displayName || credential.user.email?.split('@')[0] || 'Customer',
        email: credential.user.email || params.email.trim(),
        mobile: params.mobile.trim().slice(0, 24),
        createdAt: new Date().toISOString(),
        savedAddresses: [],
      });
      setIsAdmin(false);
      return credential.user;
    },
    []
  );

  const signInWithPhonePassword = useCallback(
    async (phone: string, password: string): Promise<User> => {
      const syntheticEmail = phoneToSyntheticEmail(phone);
      if (!syntheticEmail) {
        const err = new Error('Invalid Bangladeshi phone number.') as Error & { code?: string };
        err.code = 'auth/invalid-email';
        throw err;
      }
      const localPhone = formatBangladeshPhoneLocal(phone);
      const credential = await signInWithEmailAndPassword(auth, syntheticEmail, password);
      setFirebaseUser(credential.user);
      setCustomerToken(null);
      try {
        const profile = await syncFirebaseUserProfile(credential.user, {
          initialMobile: localPhone,
        });
        setCustomerProfile(profile);
        if (profile.preferredLanguage === 'bn' || profile.preferredLanguage === 'en') {
          applyAccountLang(profile.preferredLanguage);
        }
      } catch {
        setCustomerProfile({
          ...buildFallbackProfile(credential.user),
          mobile: localPhone,
        });
      }
      const adminStatus = await getAdminAuthorizationStatus();
      setIsAdmin(adminStatus.authorized);
      setAdminAuthReason(adminStatus.reason);
      return credential.user;
    },
    [applyAccountLang]
  );

  const registerWithPhonePassword = useCallback(
    async (params: {
      firstName: string;
      lastName: string;
      phone: string;
      password: string;
    }): Promise<User> => {
      const syntheticEmail = phoneToSyntheticEmail(params.phone);
      if (!syntheticEmail) {
        const err = new Error('Invalid Bangladeshi phone number.') as Error & { code?: string };
        err.code = 'auth/invalid-email';
        throw err;
      }
      const localPhone = formatBangladeshPhoneLocal(params.phone);
      const fullName = `${params.firstName.trim()} ${params.lastName.trim()}`.trim().slice(0, 120);
      const credential = await createUserWithEmailAndPassword(auth, syntheticEmail, params.password);
      if (fullName) {
        await updateProfile(credential.user, { displayName: fullName }).catch(() => undefined);
      }
      setFirebaseUser(credential.user);
      setCustomerToken(null);
      try {
        const profile = await syncFirebaseUserProfile(credential.user, {
          initialMobile: localPhone,
          displayNameOverride: fullName || localPhone,
        });
        setCustomerProfile(profile);
      } catch {
        setCustomerProfile({
          id: credential.user.uid,
          fullName: fullName || localPhone,
          email: syntheticEmail,
          mobile: localPhone,
          createdAt: new Date().toISOString(),
          savedAddresses: [],
        });
      }
      setIsAdmin(false);
      return credential.user;
    },
    []
  );

  const refreshFirebaseAuthUser = useCallback(async (): Promise<User | null> => {
    const user = auth.currentUser;
    if (!user) return null;
    await user.reload();
    await user.getIdToken(true);
    const refreshed = auth.currentUser;
    setFirebaseUser(refreshed);
    if (isUserAuthVerified(refreshed)) {
      try {
        const profile = await syncFirebaseUserProfile(refreshed!);
        setCustomerProfile(profile);
        if (profile.preferredLanguage === 'bn' || profile.preferredLanguage === 'en') {
          applyAccountLang(profile.preferredLanguage);
        }
      } catch {
        setCustomerProfile(buildFallbackProfile(refreshed!));
      }
    }
    if (refreshed) {
      const adminStatus = await getAdminAuthorizationStatus();
      setIsAdmin(adminStatus.authorized);
      setAdminAuthReason(adminStatus.reason);
    }
    return refreshed;
  }, [applyAccountLang]);

  const saveCustomerFirebaseAddress = useCallback(
    async (input: Omit<CustomerAddressBookEntry, 'id'>) => {
      if (!firebaseUser) return;
      if (!isUserAuthVerified(firebaseUser)) {
        throw new Error('Please verify your email address before saving delivery addresses.');
      }
      const savedAddresses = await saveFirebaseAddress(firebaseUser.uid, input);
      setCustomerProfile((prev) => (prev ? { ...prev, savedAddresses } : prev));
    },
    [firebaseUser]
  );

  const deleteCustomerFirebaseAddress = useCallback(
    async (addressId: string) => {
      if (!firebaseUser || !isUserAuthVerified(firebaseUser)) return;
      const savedAddresses = await deleteFirebaseAddress(firebaseUser.uid, addressId);
      setCustomerProfile((prev) => (prev ? { ...prev, savedAddresses } : prev));
    },
    [firebaseUser]
  );

  const saveCustomerFirebaseMobile = useCallback(
    async (mobile: string) => {
      if (!firebaseUser) return;
      if (!isUserAuthVerified(firebaseUser)) {
        throw new Error('Please verify your email address before saving your mobile number.');
      }
      await updateFirebaseUserMobile(firebaseUser.uid, mobile);
      setCustomerProfile((prev) => (prev ? { ...prev, mobile: mobile.trim() } : prev));
    },
    [firebaseUser]
  );

  const sendFirebasePasswordReset = useCallback(async (email: string) => {
    await sendPasswordResetEmail(auth, email.trim());
  }, []);

  const resendFirebaseEmailVerification = useCallback(async () => {
    if (!auth.currentUser) throw new Error('No signed-in Firebase user.');
    await sendEmailVerification(auth.currentUser);
  }, []);

  const logoutCustomer = useCallback(() => {
    if (firebaseUser) {
      void signOut(auth).catch((err) => console.error('Sign out error:', err));
    }
    setFirebaseUser(null);
    setCustomerToken(null);
    setCustomerProfile(null);
    setIsAdmin(false);
    setAdminAuthReason('signed_out');
    setAdminToken(null);
    showToast(t.common.signedOut, 'info');
  }, [firebaseUser, showToast, t.common.signedOut]);

  const cartCount = useMemo(() => cart.reduce((sum, it) => sum + it.quantity, 0), [cart]);
  const searchParams = useMemo(() => new URLSearchParams(locationState.search), [locationState.search]);

  const value: StoreContextValue = {
    pathname: locationState.pathname,
    searchParams,
    navigate,
    products,
    categories,
    coupons,
    blogPosts,
    settings,
    catalogLoading,
    catalogError,
    refreshCatalog,
    cart,
    cartCount,
    addToCart,
    setCartQuantity,
    removeFromCart,
    clearCart,
    wishlistIds,
    toggleWishlist,
    isWishlisted,
    recentlyViewedIds,
    recordProductView,
    recentSearches,
    recordSearch,
    clearRecentSearches,
    deliveryLabel,
    setDeliveryLabel,
    appliedCouponCode,
    setAppliedCouponCode,
    clearCoupon,
    authReady,
    firebaseUser,
    isFirebaseAuth: Boolean(firebaseUser),
    isEmailVerified: isUserAuthVerified(firebaseUser),
    isAdmin,
    adminAuthReason,
    adminCheckLoading,
    recheckAdminStatus,
    customerToken,
    customerProfile,
    setCustomerSession,
    signInWithGoogle,
    signInWithGoogleRedirect,
    redirectAuthError,
    clearRedirectAuthError,
    signInWithEmailPassword,
    registerWithEmailPassword,
    signInWithPhonePassword,
    registerWithPhonePassword,
    refreshFirebaseAuthUser,
    saveCustomerFirebaseAddress,
    deleteCustomerFirebaseAddress,
    saveCustomerFirebaseMobile,
    sendFirebasePasswordReset,
    resendFirebaseEmailVerification,
    logoutCustomer,
    adminToken,
    setAdminToken,
    lastCreatedOrder,
    setLastCreatedOrder,
    quickViewProduct,
    openQuickView: setQuickViewProduct,
    toasts,
    showToast,
    dismissToast,
  };

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
};

export function useStore(): StoreContextValue {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used inside StoreProvider');
  return ctx;
}

export interface PageSeoOptions extends Partial<Omit<SeoMetadata, 'title' | 'description'>> {
  /** Override exact document title instead of appending " | BazarMart BD". */
  exactTitle?: string;
  /** Route pathname used to compute canonicalUrl if canonicalUrl is not passed directly. */
  canonicalPath?: string;
}

export function usePageSeo(title: string, description: string, options?: PageSeoOptions): void {
  const serializedLd = options?.structuredData ? JSON.stringify(options.structuredData) : '';
  const serializedProductMeta = options?.productMeta ? JSON.stringify(options.productMeta) : '';
  const serializedArticleMeta = options?.articleMeta ? JSON.stringify(options.articleMeta) : '';
  const canonicalPath = options?.canonicalPath;
  const canonicalUrl = options?.canonicalUrl;
  const exactTitle = options?.exactTitle;
  const robots = options?.robots;
  const keywords = options?.keywords;
  const ogType = options?.ogType;
  const ogImage = options?.ogImage;
  const ogImageAlt = options?.ogImageAlt;
  const ogLocale = options?.ogLocale;
  const twitterCard = options?.twitterCard;
  const twitterImageAlt = options?.twitterImageAlt;

  useEffect(() => {
    const origin = resolveSiteOrigin();
    const resolvedTitle = exactTitle
      ? exactTitle
      : title.includes('BazarMart BD')
      ? title
      : `${title} | BazarMart BD`;
    const fallbackPath = typeof window !== 'undefined' ? window.location.pathname : '/';
    const resolvedCanonical = canonicalUrl || buildCanonicalUrl(canonicalPath ?? fallbackPath, origin);
    const resolvedOgImage = toAbsoluteUrl(ogImage || DEFAULT_OG_IMAGE_PATH, origin);

    applySeoToDocument({
      title: resolvedTitle,
      description,
      canonicalUrl: resolvedCanonical,
      robots: robots || 'index, follow',
      keywords,
      ogType: ogType || 'website',
      ogImage: resolvedOgImage,
      ogImageAlt: ogImageAlt || resolvedTitle,
      ogLocale: ogLocale || 'bn_BD',
      twitterCard: twitterCard || 'summary_large_image',
      twitterImageAlt: twitterImageAlt || ogImageAlt || resolvedTitle,
      productMeta: serializedProductMeta ? JSON.parse(serializedProductMeta) : undefined,
      articleMeta: serializedArticleMeta ? JSON.parse(serializedArticleMeta) : undefined,
      structuredData: serializedLd ? JSON.parse(serializedLd) : undefined,
    });
  }, [
    title,
    description,
    exactTitle,
    canonicalPath,
    canonicalUrl,
    robots,
    keywords,
    ogType,
    ogImage,
    ogImageAlt,
    ogLocale,
    twitterCard,
    twitterImageAlt,
    serializedProductMeta,
    serializedArticleMeta,
    serializedLd,
  ]);
}

export function useSeoMetadata(meta: SeoMetadata | null): void {
  const serializedLd = meta?.structuredData ? JSON.stringify(meta.structuredData) : '';
  const serializedProductMeta = meta?.productMeta ? JSON.stringify(meta.productMeta) : '';
  const serializedArticleMeta = meta?.articleMeta ? JSON.stringify(meta.articleMeta) : '';
  useEffect(() => {
    if (!meta) return;
    applySeoToDocument({
      ...meta,
      productMeta: serializedProductMeta ? JSON.parse(serializedProductMeta) : undefined,
      articleMeta: serializedArticleMeta ? JSON.parse(serializedArticleMeta) : undefined,
      structuredData: serializedLd ? JSON.parse(serializedLd) : undefined,
    });
  }, [
    meta?.title,
    meta?.description,
    meta?.canonicalUrl,
    meta?.robots,
    meta?.keywords,
    meta?.ogType,
    meta?.ogImage,
    meta?.ogImageAlt,
    meta?.ogLocale,
    meta?.twitterCard,
    meta?.twitterImageAlt,
    serializedProductMeta,
    serializedArticleMeta,
    serializedLd,
  ]);
}
