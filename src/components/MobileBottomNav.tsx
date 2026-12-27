import React, { useEffect, useRef, useState } from 'react';
import { Grid2X2, Home, Search, ShoppingCart, User } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { useLanguage } from '../context/LanguageContext';

export const MOBILE_SEARCH_EVENT = 'bazarmart:open-mobile-search';

export const MobileBottomNav: React.FC = () => {
  const { pathname, navigate, cartCount, customerProfile, firebaseUser, customerToken } = useStore();
  const { lang } = useLanguage();
  const isAuthenticated = Boolean(firebaseUser || (customerToken && customerProfile));
  const accountRoute = isAuthenticated ? '/account' : '/login';
  const clean = pathname.replace(/\/+$/, '') || '/';

  const prevCountRef = useRef(cartCount);
  const [badgePop, setBadgePop] = useState(false);

  useEffect(() => {
    if (cartCount > prevCountRef.current) {
      setBadgePop(false);
      const raf = window.requestAnimationFrame(() => setBadgePop(true));
      const timer = window.setTimeout(() => setBadgePop(false), 380);
      prevCountRef.current = cartCount;
      return () => {
        window.cancelAnimationFrame(raf);
        window.clearTimeout(timer);
      };
    }
    prevCountRef.current = cartCount;
  }, [cartCount]);

  const items: Array<{
    key: string;
    label: string;
    icon: React.FC<{ className?: string }>;
    active: boolean;
    badge?: number;
    onClick: () => void;
  }> = [
    {
      key: 'home',
      label: lang === 'bn' ? 'হোম' : 'Home',
      icon: Home,
      active: clean === '/',
      onClick: () => navigate('/'),
    },
    {
      key: 'categories',
      label: lang === 'bn' ? 'ক্যাটাগরি' : 'Categories',
      icon: Grid2X2,
      active: clean === '/categories' || clean.startsWith('/category/'),
      onClick: () => navigate('/categories'),
    },
    {
      key: 'search',
      label: lang === 'bn' ? 'সার্চ' : 'Search',
      icon: Search,
      active: clean === '/search',
      onClick: () => {
        window.dispatchEvent(new CustomEvent(MOBILE_SEARCH_EVENT));
      },
    },
    {
      key: 'cart',
      label: lang === 'bn' ? 'কার্ট' : 'Cart',
      icon: ShoppingCart,
      active: clean === '/cart',
      badge: cartCount,
      onClick: () => navigate('/cart'),
    },
    {
      key: 'account',
      label: lang === 'bn' ? 'অ্যাকাউন্ট' : 'Account',
      icon: User,
      active: clean === '/account' || clean === '/login' || clean === '/register',
      onClick: () => navigate(accountRoute),
    },
  ];

  return (
    <nav
      aria-label={lang === 'bn' ? 'মোবাইল নেভিগেশন' : 'Mobile navigation'}
      className="lg:hidden fixed bottom-0 inset-x-0 z-40 h-[calc(3.5rem+env(safe-area-inset-bottom,0px))] bg-white/95 backdrop-blur-md border-t border-[#D5D9D9] shadow-[0_-4px_18px_rgba(19,25,33,0.08)]"
      style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
    >
      <div className="grid grid-cols-5 h-full max-w-lg mx-auto">
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.key}
              type="button"
              onClick={item.onClick}
              aria-current={item.active ? 'page' : undefined}
              className={`relative flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold transition-colors whitespace-nowrap shrink-0 btn-press cursor-pointer ${
                item.active ? 'text-[#007185]' : 'text-[#565959] hover:text-[#0F1111]'
              }`}
            >
              {item.active && (
                <span
                  aria-hidden="true"
                  className="absolute top-0 left-1/2 -translate-x-1/2 w-8 h-[2.5px] rounded-b-full bg-[#FF9900]"
                />
              )}
              <span className="relative inline-flex items-center justify-center">
                <Icon className="w-[19px] h-[19px]" />
                {typeof item.badge === 'number' && item.badge > 0 && (
                  <span
                    className={`absolute -top-1.5 -right-2.5 min-w-[16px] h-[16px] px-1 rounded-full bg-[#FF9900] text-[#131921] text-[10px] font-extrabold flex items-center justify-center tabular-nums leading-none ${
                      badgePop ? 'animate-badge-pop' : ''
                    }`}
                  >
                    {item.badge > 99 ? '99+' : item.badge}
                  </span>
                )}
              </span>
              <span className="leading-none">{item.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
