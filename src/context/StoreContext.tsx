import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { auth, googleProvider } from '../firebase';
import {
  deleteFirebaseAddress,
  saveFirebaseAddress,
  syncFirebaseUserProfile,
  updateFirebaseUserMobile,
} from '../utils/firebaseProfile';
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
import { apiRequest } from '../utils/api';
import { updateCartItemQty, upsertCartItem } from '../utils/commerce';

const STORAGE_CART = 'bazarmart_cart_v1';
const STORAGE_WISHLIST = 'bazarmart_wishlist_v1';
const STORAGE_RECENT_VIEWED = 'bazarmart_recent_viewed_v1';
const STORAGE_RECENT_SEARCHES = 'bazarmart_recent_searches_v1';
const STORAGE_LOCATION = 'bazarmart_delivery_zone_v1';
const STORAGE_COUPON = 'bazarmart_coupon_v1';

const DEFAULT_SETTINGS: StoreSettings = {
  storeName: 'BazarMart BD',
  tagline: 'Discover More. Live Better.',
  domain: 'https://bazarmartbd.com',
  currencyCode: 'BDT',
  currencySymbol: '৳',
  deliveryChargeInsideDhaka: 70,
  deliveryChargeOutsideDhaka: 130,
  freeDeliveryThreshold: 5000,
  defaultReturnDays: 7,
  announcementText:
    'Cash on Delivery across Bangladesh · Free delivery on orders ৳5,000+ · New eBooks & Blog Updates live now',
  showAnnouncementBar: true,
  showCouponsOnHomepage: false,
  showBlogOnHomepage: true,
  codEnabled: true,
  supportPhoneDisplay: '+880 1766-784315',
  supportWhatsAppDisplay: '+880 1822-044467',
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
  refreshCatalog: () => Promise<void>;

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
  customerToken: string | null;
  customerProfile: CustomerProfile | null;
  setCustomerSession: (token: string | null, profile: CustomerProfile | null) => void;
  signInWithGoogle: () => Promise<CustomerProfile>;
  saveCustomerFirebaseAddress: (input: Omit<CustomerAddressBookEntry, 'id'>) => Promise<void>;
  deleteCustomerFirebaseAddress: (addressId: string) => Promise<void>;
  saveCustomerFirebaseMobile: (mobile: string) => Promise<void>;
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
  const [locationState, setLocationState] = useState<{ pathname: string; search: string }>(() => ({
    pathname: window.location.pathname || '/',
    search: window.location.search || '',
  }));

  const [products, setProducts] = useState<PublicProduct[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [coupons, setCoupons] = useState<CouponItem[]>([]);
  const [blogPosts, setBlogPosts] = useState<BlogPost[]>([]);
  const [settings, setSettings] = useState<StoreSettings>(DEFAULT_SETTINGS);
  const [catalogLoading, setCatalogLoading] = useState(true);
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

  // Firebase Auth state + memory-only backend token (never persisted in localStorage)
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [customerToken, setCustomerToken] = useState<string | null>(null);
  const customerTokenRef = useRef<string | null>(null);
  const [customerProfile, setCustomerProfile] = useState<CustomerProfile | null>(null);
  const [adminToken, setAdminToken] = useState<string | null>(null);

  useEffect(() => {
    customerTokenRef.current = customerToken;
  }, [customerToken]);

  const [lastCreatedOrder, setLastCreatedOrder] = useState<Order | null>(null);
  const [quickViewProduct, setQuickViewProduct] = useState<PublicProduct | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const showToast = useCallback((text: string, tone: ToastMessage['tone'] = 'info') => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev.slice(-2), { id, text, tone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3400);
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
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const refreshCatalog = useCallback(async () => {
    setCatalogLoading(true);
    setCatalogError(null);
    try {
      const [prods, cats, cfg, cpns, posts] = await Promise.all([
        apiRequest<PublicProduct[]>('/api/products'),
        apiRequest<Category[]>('/api/categories'),
        apiRequest<StoreSettings>('/api/settings'),
        apiRequest<CouponItem[]>('/api/coupons').catch(() => [] as CouponItem[]),
        apiRequest<BlogPost[]>('/api/blog').catch(() => [] as BlogPost[]),
      ]);
      setProducts(prods);
      setCategories(cats);
      setSettings(cfg);
      setCoupons(cpns);
      setBlogPosts(posts);
    } catch (err) {
      const msg = err && typeof err === 'object' && 'message' in err ? String((err as { message: string }).message) : 'Failed to load catalog.';
      setCatalogError(msg);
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
        showToast(`Added "${item.name}" to your cart.`, 'success');
      }
    },
    [showToast]
  );

  const setCartQuantity = useCallback((productId: string, variantId: string | undefined, qty: number) => {
    setCart((prev) => updateCartItemQty(prev, productId, variantId, qty));
  }, []);

  const removeFromCart = useCallback(
    (productId: string, variantId: string | undefined) => {
      setCart((prev) =>
        prev.filter((it) => !(it.productId === productId && (it.variantId || '') === (variantId || '')))
      );
      showToast('Item removed from cart.', 'info');
    },
    [showToast]
  );

  const clearCart = useCallback(() => {
    setCart([]);
  }, []);

  const toggleWishlist = useCallback(
    (productId: string, name?: string) => {
      setWishlistIds((prev) => {
        const exists = prev.includes(productId);
        if (exists) {
          showToast(name ? `Removed "${name}" from wishlist.` : 'Removed from wishlist.', 'info');
          return prev.filter((id) => id !== productId);
        }
        showToast(name ? `Saved "${name}" to wishlist.` : 'Saved to wishlist.', 'success');
        return [productId, ...prev];
      });
    },
    [showToast]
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

  useEffect(() => {
    let active = true;
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (!active) return;
      setFirebaseUser(user);
      if (user) {
        try {
          const profile = await syncFirebaseUserProfile(user);
          if (!active || auth.currentUser?.uid !== user.uid) return;
          setCustomerProfile(profile);
          setCustomerToken(null);
        } catch (err) {
          if (!active || auth.currentUser?.uid !== user.uid) return;
          console.error('Could not sync Firebase profile:', err);
          setCustomerProfile({
            id: user.uid,
            fullName: user.displayName || user.email?.split('@')[0] || 'Customer',
            email: user.email || '',
            mobile: '',
            createdAt: new Date().toISOString(),
            savedAddresses: [],
          });
        }
      } else {
        setCustomerProfile((prev) => (prev && !customerTokenRef.current ? null : prev));
      }
      setAuthReady(true);
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  const setCustomerSession = useCallback((token: string | null, profile: CustomerProfile | null) => {
    setCustomerToken(token);
    setCustomerProfile(profile);
  }, []);

  const signInWithGoogle = useCallback(async (): Promise<CustomerProfile> => {
    const credential = await signInWithPopup(auth, googleProvider);
    const profile = await syncFirebaseUserProfile(credential.user);
    setFirebaseUser(credential.user);
    setCustomerToken(null);
    setCustomerProfile(profile);
    return profile;
  }, []);

  const saveCustomerFirebaseAddress = useCallback(
    async (input: Omit<CustomerAddressBookEntry, 'id'>) => {
      if (!firebaseUser) return;
      const savedAddresses = await saveFirebaseAddress(firebaseUser.uid, input);
      setCustomerProfile((prev) => (prev ? { ...prev, savedAddresses } : prev));
    },
    [firebaseUser]
  );

  const deleteCustomerFirebaseAddress = useCallback(
    async (addressId: string) => {
      if (!firebaseUser) return;
      const savedAddresses = await deleteFirebaseAddress(firebaseUser.uid, addressId);
      setCustomerProfile((prev) => (prev ? { ...prev, savedAddresses } : prev));
    },
    [firebaseUser]
  );

  const saveCustomerFirebaseMobile = useCallback(
    async (mobile: string) => {
      if (!firebaseUser) return;
      await updateFirebaseUserMobile(firebaseUser.uid, mobile);
      setCustomerProfile((prev) => (prev ? { ...prev, mobile: mobile.trim() } : prev));
    },
    [firebaseUser]
  );

  const logoutCustomer = useCallback(() => {
    if (firebaseUser) {
      void signOut(auth).catch((err) => console.error('Sign out error:', err));
    }
    setFirebaseUser(null);
    setCustomerToken(null);
    setCustomerProfile(null);
    showToast('Signed out successfully.', 'info');
  }, [firebaseUser, showToast]);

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
    customerToken,
    customerProfile,
    setCustomerSession,
    signInWithGoogle,
    saveCustomerFirebaseAddress,
    deleteCustomerFirebaseAddress,
    saveCustomerFirebaseMobile,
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

export function usePageSeo(title: string, description: string): void {
  useEffect(() => {
    const fullTitle = `${title} | BazarMart BD`;
    document.title = fullTitle;
    const setMeta = (selector: string, content: string) => {
      const el = document.querySelector(selector);
      if (el) el.setAttribute('content', content);
    };
    setMeta('meta[name="description"]', description);
    setMeta('meta[property="og:title"]', fullTitle);
    setMeta('meta[property="og:description"]', description);
    setMeta('meta[name="twitter:title"]', fullTitle);
    setMeta('meta[name="twitter:description"]', description);
  }, [title, description]);
}
