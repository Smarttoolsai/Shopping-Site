import React from 'react';
import { Clock, Headphones, Mail, MapPin, MessageCircle, PhoneCall } from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { SocialIcon } from './SocialIcons';
import {
  buildWhatsAppUrl,
  getPublicSocialLinks,
  SITE_CONFIG,
  getDisplayCopyrightYearRange,
} from '../config/siteConfig';
import { useStore } from '../context/StoreContext';
import { useLanguage } from '../context/LanguageContext';
import { useAppearanceOverrides } from '../utils/appearance';

export type FooterVariant = 'full' | 'minimal';

export const Footer: React.FC<{ variant?: FooterVariant }> = ({ variant = 'full' }) => {
  const { navigate, blogPosts, settings } = useStore();
  const { t, lang } = useLanguage();
  const appearance = useAppearanceOverrides();
  const yearRange = getDisplayCopyrightYearRange();

  const tagline = settings.tagline?.trim() || SITE_CONFIG.tagline;
  const officeAddress = appearance.officeAddress?.trim() || SITE_CONFIG.contact.address;
  const customPhone = settings.supportPhoneDisplay?.trim() || '';
  const phoneDisplay = customPhone || SITE_CONFIG.contact.phoneDisplay;
  const sanitizedPhone = customPhone.replace(/[^\d+]/g, '');
  const phoneHref = sanitizedPhone.length >= 7 ? `tel:${sanitizedPhone}` : SITE_CONFIG.contact.phoneHref;

  const customWhatsApp = settings.supportWhatsAppDisplay?.trim() || '';
  const whatsappDisplay = customWhatsApp || SITE_CONFIG.contact.whatsappDisplay;
  const whatsappDigits = customWhatsApp.replace(/\D/g, '');
  const normalizedWhatsApp = whatsappDigits.startsWith('880')
    ? whatsappDigits
    : whatsappDigits.startsWith('0')
      ? `880${whatsappDigits.slice(1)}`
      : whatsappDigits;
  const whatsappHref =
    normalizedWhatsApp.length >= 10
      ? `https://wa.me/${normalizedWhatsApp}`
      : buildWhatsAppUrl();

  const customEmail = settings.supportEmailDisplay?.trim() || '';
  const emailText = customEmail || SITE_CONFIG.contact.emailText;
  const emailHref = customEmail.includes('@')
    ? `mailto:${customEmail}`
    : SITE_CONFIG.contact.emailHref;

  const resolvedSocialLinks = getPublicSocialLinks(appearance.socialLinks);

  const go = (to: string) => (e: React.MouseEvent) => {
    e.preventDefault();
    navigate(to);
  };

  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  if (variant === 'minimal') {
    return (
      <footer className="mt-10 bg-[#040E1F] text-[#CBD5E1] border-t border-white/10">
        <div className="max-w-[1440px] mx-auto px-4 lg:px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs">
          <p className="font-semibold text-white">
            &copy; {yearRange} {SITE_CONFIG.brandName}. {t.footer.rightsReserved}
          </p>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] sm:text-xs">
            <a href="/privacy-policy" onClick={go('/privacy-policy')} className="hover:text-[#F3A847] transition-colors">
              {t.footer.privacyPolicy}
            </a>
            <a href="/terms" onClick={go('/terms')} className="hover:text-[#F3A847] transition-colors">
              {t.footer.terms}
            </a>
            <a href="/contact" onClick={go('/contact')} className="hover:text-[#F3A847] transition-colors">
              {t.footer.contactUs}
            </a>
          </div>
        </div>
      </footer>
    );
  }

  return (
    <footer className="mt-14">
      {/* Refined "Back to top" Bar */}
      <button
        type="button"
        onClick={scrollToTop}
        className="w-full py-3.5 bg-bm-sapphire-nav hover:brightness-110 text-[#F1F5F9] text-xs sm:text-[13px] font-semibold tracking-wide transition-all cursor-pointer border-t border-white/10"
      >
        {t.footer.backToTop}
      </button>

      {/* Main Midnight Sapphire Gradient Footer */}
      <div className="bg-bm-footer text-white">
        <div className="max-w-[1440px] mx-auto px-4 lg:px-6 pt-12 pb-10">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-10 lg:gap-8">
            {/* COLUMN 1: BRAND & OFFICE */}
            <div className="space-y-4">
              <a href="/" onClick={go('/')} aria-label="BazarMart BD Home" className="inline-block">
                <BrandLogo variant="light" transparent />
              </a>
              <p className="text-sm font-bold text-[#F3A847]">{tagline}</p>
              <p className="text-sm leading-relaxed text-[#E2E8F0] max-w-xs">
                {t.footer.description}
              </p>
              <div className="pt-1 space-y-2 text-xs text-[#CBD5E1]">
                <p className="flex items-start gap-2">
                  <MapPin className="w-4 h-4 text-[#FF9900] shrink-0 mt-0.5" />
                  <span>{officeAddress}</span>
                </p>
                <p className="flex items-center gap-2">
                  <Clock className="w-4 h-4 text-[#FF9900] shrink-0" />
                  <span>{t.footer.businessHours}: {SITE_CONFIG.contact.hours}</span>
                </p>
              </div>
            </div>

            {/* COLUMN 2: CUSTOMER SERVICE */}
            <div>
              <h2 className="text-sm font-bold text-white mb-4">{t.footer.customerService}</h2>
              <ul className="space-y-2.5 text-sm text-[#CBD5E1]">
                {[
                  { label: t.footer.contactUs, to: '/contact' },
                  ...(blogPosts.length > 0 && settings.showBlogOnHomepage !== false
                    ? [{ label: t.nav.blogUpdates, to: '/blog' }]
                    : []),
                  { label: t.footer.trackYourOrder, to: '/track-order' },
                  { label: t.footer.faq, to: '/faq' },
                  { label: t.footer.shippingPolicy, to: '/shipping-policy' },
                  { label: t.footer.returnPolicy, to: '/return-policy' },
                  { label: t.footer.privacyPolicy, to: '/privacy-policy' },
                  { label: t.footer.terms, to: '/terms' },
                  { label: t.footer.cookiePolicy, to: '/cookie-policy' },
                  { label: t.footer.aboutUs, to: '/about' },
                ].map((link) => (
                  <li key={link.label}>
                    <a
                      href={link.to}
                      onClick={go(link.to)}
                      className="hover:text-[#F3A847] hover:underline transition-colors"
                    >
                      {link.label}
                    </a>
                  </li>
                ))}
              </ul>
            </div>

            {/* COLUMN 3: SHOPPING */}
            <div>
              <h2 className="text-sm font-bold text-white mb-4">{t.footer.shopDepartments}</h2>
              <ul className="space-y-2.5 text-sm text-[#CBD5E1]">
                {[
                  { label: lang === 'bn' ? 'উইন্টার ফ্যাশন ও শীতবস্ত্র' : 'Winter Fashion', to: '/category/winter-collection' },
                  { label: lang === 'bn' ? 'মেন্স ফ্যাশন' : "Men's Fashion", to: '/category/mens-fashion' },
                  { label: lang === 'bn' ? 'ওমেন্স ফ্যাশন' : "Women's Fashion", to: '/category/womens-fashion' },
                  { label: lang === 'bn' ? 'মেকআপ ও কসমেটিকস' : 'Makeup & Cosmetics', to: '/category/makeup-cosmetics' },
                  { label: lang === 'bn' ? 'অর্নামেন্টস ও জুয়েলারি' : 'Ornaments & Jewelry', to: '/category/jewelry-eyewear' },
                  { label: lang === 'bn' ? 'কাপল ও কম্বো ফ্যাশন' : 'Couple & Combo Fashion', to: '/category/couple-combo-fashion' },
                  { label: lang === 'bn' ? 'কিডস কালেকশন' : 'Kids Collection', to: '/category/kids-collection' },
                  { label: lang === 'bn' ? 'মোবাইল ও ট্যাবলেট' : 'Mobiles & Tablets', to: '/category/mobile-accessories' },
                  { label: lang === 'bn' ? 'টিভি ও হোম এন্টারটেইনমেন্ট' : 'TV & Home Entertainment', to: '/category/tv-home-entertainment' },
                  { label: lang === 'bn' ? 'ঘড়ি ও পারফিউম' : 'Watches & Perfume', to: '/category/watches-accessories' },
                  { label: lang === 'bn' ? 'কম্বল ও বেডিং' : 'Blankets & Bedding', to: '/category/bedding-blankets' },
                  { label: lang === 'bn' ? 'উইন্টার অ্যাপ্লায়েন্স' : 'Winter Appliances', to: '/category/winter-appliances' },
                  { label: lang === 'bn' ? 'অর্গানিক ফুড ও গ্রোসারি' : 'Organic Foods & Grocery', to: '/category/organic-grocery' },
                  { label: lang === 'bn' ? 'ই-বুকস ও ডিজিটাল বই' : 'eBooks & Digital Books', to: '/category/ebooks-digital-books' },
                  { label: lang === 'bn' ? 'ডিজিটাল প্রোডাক্টস' : 'Digital Products', to: '/category/digital-products' },
                  { label: t.nav.allCategories, to: '/categories' },
                ].map((link) => (
                  <li key={link.label}>
                    <a
                      href={link.to}
                      onClick={go(link.to)}
                      className="hover:text-[#F3A847] hover:underline transition-colors"
                    >
                      {link.label}
                    </a>
                  </li>
                ))}
              </ul>
            </div>

            {/* COLUMN 4: FOLLOW US & CONTACT US */}
            <div className="space-y-5">
              <div>
                <h2 className="text-sm font-bold text-white mb-4">{t.footer.connectWithUs}</h2>
                <div className="flex flex-wrap items-center gap-2.5">
                  {resolvedSocialLinks
                    .filter((item) => item.id !== 'whatsapp')
                    .map((item) => (
                      <a
                        key={item.id}
                        href={item.href}
                        target={item.external ? '_blank' : undefined}
                        rel={item.external ? 'noopener noreferrer' : undefined}
                        aria-label={item.label}
                        title={item.label}
                        className={`w-10 h-10 rounded-lg text-white flex items-center justify-center transition-all duration-200 hover:-translate-y-0.5 btn-press ${
                          item.id === 'facebook'
                            ? 'bg-[#1877F2] hover:bg-[#166FE5]'
                            : item.id === 'instagram'
                            ? 'bg-[#E1306C] hover:bg-[#C13584]'
                            : item.id === 'youtube'
                            ? 'bg-[#FF0000] hover:bg-[#CC0000]'
                            : item.id === 'tiktok'
                            ? 'bg-[#0F141B] hover:bg-black ring-1 ring-white/20'
                            : 'bg-white/15 hover:bg-gradient-to-br hover:from-[#FFD24C] hover:to-[#FFA200] hover:text-[#07162E]'
                        }`}
                      >
                        <SocialIcon id={item.id} className="w-[18px] h-[18px]" />
                      </a>
                    ))}
                </div>
              </div>

              <div className="pt-4 border-t border-white/15 space-y-2.5 text-xs text-[#E2E8F0]">
                <h2 className="text-sm font-bold text-white mb-3">{t.footer.contactUs}</h2>
                <a
                  href={phoneHref}
                  className="flex items-start gap-2.5 hover:text-[#FFD24C] transition-colors"
                >
                  <PhoneCall className="w-4 h-4 text-[#FFD24C] shrink-0 mt-0.5" />
                  <span>
                    <span className="text-[#CBD5E1] block">{t.footer.directCall}</span>
                    <span className="font-bold text-white">{phoneDisplay}</span>
                  </span>
                </a>
                <a
                  href={whatsappHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-start gap-2.5 hover:text-[#4ADE80] transition-colors"
                >
                  <MessageCircle className="w-4 h-4 text-[#25D366] shrink-0 mt-0.5" />
                  <span>
                    <span className="text-[#CBD5E1] block">{t.footer.whatsappCare}</span>
                    <span className="font-bold text-white">{whatsappDisplay}</span>
                  </span>
                </a>
                <a
                  href={emailHref}
                  className="flex items-start gap-2.5 hover:text-[#F3A847] transition-colors"
                >
                  <Mail className="w-4 h-4 text-[#FF9900] shrink-0 mt-0.5" />
                  <span>
                    <span className="text-[#CBD5E1] block">{t.footer.emailSupport}</span>
                    <span className="font-semibold text-white">{emailText}</span>
                  </span>
                </a>
                <a
                  href="/contact"
                  onClick={go('/contact')}
                  className="flex items-start gap-2.5 hover:text-[#F3A847] transition-colors"
                >
                  <Headphones className="w-4 h-4 text-[#FF9900] shrink-0 mt-0.5" />
                  <span>
                    <span className="text-[#CBD5E1] block">Messenger: {SITE_CONFIG.contact.messengerLabel}</span>
                    <span className="text-[#F3A847] font-semibold">
                      {lang === 'bn' ? 'হেল্প সেন্টার খুলুন →' : 'Open Help Center →'}
                    </span>
                  </span>
                </a>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Legal Bar */}
      <div className="bg-[#040E1F] text-[#CBD5E1] border-t border-white/10">
        <div className="max-w-[1440px] mx-auto px-4 lg:px-6 py-6 space-y-3">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 text-xs">
            <p className="font-semibold text-white">
              &copy; {yearRange} {SITE_CONFIG.brandName}. {t.footer.rightsReserved}
            </p>
            <div className="flex flex-wrap items-center gap-5">
              <a href="/privacy-policy" onClick={go('/privacy-policy')} className="hover:text-[#F3A847] transition-colors">
                {t.footer.privacyPolicy}
              </a>
              <a href="/terms" onClick={go('/terms')} className="hover:text-[#F3A847] transition-colors">
                {t.footer.terms}
              </a>
              <a href="/cookie-policy" onClick={go('/cookie-policy')} className="hover:text-[#F3A847] transition-colors">
                {t.footer.cookiePolicy}
              </a>
              <a href="/about" onClick={go('/about')} className="hover:text-[#F3A847] transition-colors">
                {t.footer.aboutUs}
              </a>
              <a href="/sitemap" onClick={go('/sitemap')} className="hover:text-[#F3A847] transition-colors">
                {lang === 'bn' ? 'সাইটম্যাপ' : 'Sitemap'}
              </a>
            </div>
          </div>
          <p className="text-xs leading-relaxed text-[#A3B1C6] max-w-4xl">
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                navigate('/admin');
                if (typeof window !== 'undefined') {
                  window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
                }
              }}
              aria-label="BazarMart BD"
              className="inline p-0 m-0 border-0 bg-transparent [font:inherit] text-inherit tracking-[inherit] leading-[inherit] text-left appearance-none cursor-default focus:outline-none touch-manipulation select-none"
            >
              BazarMart BD
            </button>
            {SITE_CONFIG.trademarkNotice.replace(/^BazarMart BD/, '')}
          </p>
        </div>
      </div>
    </footer>
  );
};
