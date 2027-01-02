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
      className="lg:hidden fixed inset-x-0 bottom-0 z-40 pb-[var(--mobile-nav-offset)] bg-white/95 dark:bg-[#0D1117]/95 backdrop-blur-xl border-t border-[#CBD5E1]/90 dark:border-white/10 shadow-[0_-4px_20px_rgba(7,22,46,0.08)] transition-colors duration-200"
    >
      <div className="grid grid-cols-5 h-[var(--mobile-nav-height)] max-w-2xl mx-auto items-stretch">
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.key}
              type="button"
              onClick={item.onClick}
              aria-current={item.active ? 'page' : undefined}
              className={`relative min-w-0 min-h-[44px] flex flex-col items-center justify-center gap-0.5 px-1 text-[11px] font-bold transition-colors whitespace-nowrap shrink-0 btn-press cursor-pointer ${
                item.active
                  ? 'text-[#0B5FD7] dark:text-[#60A5FA] bg-[#EFF6FF]/90 dark:bg-[#0B5FD7]/15'
                  : 'text-[#475569] dark:text-[#94A3B8] hover:text-[#07162E] dark:hover:text-white'
              }`}
            >
              {item.active && (
                <span
                  aria-hidden="true"
                  className="absolute top-0 left-1/2 -translate-x-1/2 w-8 h-[3px] rounded-b-full bg-gradient-to-r from-[#0B5FD7] to-[#2563EB]"
                />
              )}
              <span className="relative inline-flex items-center justify-center">
                <Icon className="w-[19px] h-[19px]" />
                {typeof item.badge === 'number' && item.badge > 0 && (
                  <span
                    className={`absolute -top-1.5 -right-2.5 min-w-[16px] h-[16px] px-1 rounded-full bg-gradient-to-br from-[#FFD24C] to-[#FFA200] text-[#07162E] text-[10px] font-extrabold flex items-center justify-center tabular-nums leading-none shadow-sm ${
                      badgePop ? 'animate-badge-pop' : ''
                    }`}
                  >
                    {item.badge > 99 ? '99+' : item.badge}
                  </span>
                )}
              </span>
              <span className="leading-none truncate max-w-full">{item.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
