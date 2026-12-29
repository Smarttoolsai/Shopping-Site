import React from 'react';
import { buildWhatsAppUrl } from '../config/siteConfig';
import { useStore } from '../context/StoreContext';
import { SocialIcon } from './SocialIcons';

export const FloatingWhatsApp: React.FC = () => {
  const { pathname } = useStore();
  const clean = pathname.replace(/\/+$/, '') || '/';
  const hideOnMobile =
    clean.startsWith('/product/') || clean === '/cart' || clean === '/checkout';
  return (
    <a
      href={buildWhatsAppUrl()}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Chat with BazarMart BD on WhatsApp"
      className={`fixed right-3 lg:right-5 bottom-[calc(var(--mobile-nav-top)+0.75rem)] lg:bottom-5 z-30 group items-center gap-2 rounded-full bg-gradient-to-br from-[#25D366] to-[#16A34A] hover:from-[#1EBE5D] hover:to-[#15803D] text-white ring-2 ring-white/85 shadow-[0_10px_24px_rgba(7,22,46,0.28)] p-2.5 sm:px-3.5 sm:py-2.5 transition-all duration-200 hover:-translate-y-0.5 btn-press ${
        hideOnMobile ? 'hidden lg:flex' : 'flex'
      }`}
    >
      <SocialIcon id="whatsapp" className="w-5 h-5 shrink-0" />
      <span className="hidden md:inline text-xs font-bold tracking-tight pr-0.5">
        WhatsApp
      </span>
    </a>
  );
};
