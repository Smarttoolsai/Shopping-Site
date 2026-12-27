import React from 'react';
import { buildWhatsAppUrl } from '../config/siteConfig';
import { useStore } from '../context/StoreContext';
import { SocialIcon } from './SocialIcons';

export const FloatingWhatsApp: React.FC = () => {
  const { pathname } = useStore();
  const isProductPage = pathname.startsWith('/product/');
  return (
    <a
      href={buildWhatsAppUrl()}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Chat with BazarMart BD on WhatsApp"
      className={`fixed right-3 lg:right-5 bottom-[calc(var(--mobile-nav-top)+0.75rem)] lg:bottom-5 z-30 group items-center gap-2 rounded-full bg-[#25D366] hover:bg-[#1EBE5B] text-white shadow-[0_6px_18px_rgba(37,211,102,0.38)] p-2.5 sm:px-3.5 sm:py-2.5 transition-all duration-200 hover:-translate-y-0.5 btn-press ${
        isProductPage ? 'hidden lg:flex' : 'flex'
      }`}
    >
      <SocialIcon id="whatsapp" className="w-5 h-5 shrink-0" />
      <span className="hidden md:inline text-xs font-bold tracking-tight pr-0.5">
        WhatsApp
      </span>
    </a>
  );
};
