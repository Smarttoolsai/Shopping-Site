import React, { useState } from 'react';
import { Copy, ImagePlus, Plus, RotateCcw, Save, Trash2 } from 'lucide-react';
import {
  loadAppearanceOverrides,
  resetAppearanceOverrides,
  saveAppearanceOverrides,
  type CustomHeroSlide,
} from '../../utils/appearance';
import { isValidImageUrl } from '../../utils/validation';
import { SITE_CONFIG } from '../../config/siteConfig';
import { useLanguage } from '../../context/LanguageContext';
import { ImageUploadButton } from './ImageUploadButton';

interface AdminAppearanceTabProps {
  showToast: (text: string, tone?: 'info' | 'success' | 'error') => void;
}

const BLANK_SLIDE = (): CustomHeroSlide => ({
  id: `slide-${Date.now()}`,
  eyebrow: 'Featured Collection',
  headline: '',
  subtitle: '',
  ctaLabel: 'Shop Now',
  ctaTo: '/search',
  secondaryLabel: 'All Categories',
  secondaryTo: '/categories',
  imageUrl: '',
});

export const AdminAppearanceTab: React.FC<AdminAppearanceTabProps> = ({ showToast }) => {
  const { lang } = useLanguage();
  const isBn = lang === 'bn';
  const initial = loadAppearanceOverrides();

  const [slides, setSlides] = useState<CustomHeroSlide[]>(
    initial.heroSlides && initial.heroSlides.length > 0 ? initial.heroSlides : []
  );
  const [facebook, setFacebook] = useState(
    initial.socialLinks?.facebook ?? SITE_CONFIG.socialLinks.find((s) => s.id === 'facebook')?.href ?? ''
  );
  const [instagram, setInstagram] = useState(initial.socialLinks?.instagram ?? '');
  const [youtube, setYoutube] = useState(initial.socialLinks?.youtube ?? '');
  const [tiktok, setTiktok] = useState(initial.socialLinks?.tiktok ?? '');
  const [officeAddress, setOfficeAddress] = useState(
    initial.officeAddress ?? SITE_CONFIG.contact.address
  );

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const validSlides = slides
      .filter((s) => s.headline.trim())
      .map((s) => ({
        ...s,
        imageUrl: isValidImageUrl(s.imageUrl) ? s.imageUrl.trim() : '',
      }))
      .slice(0, 5);
    saveAppearanceOverrides({
      heroSlides: validSlides.length > 0 ? validSlides : undefined,
      socialLinks: {
        facebook: facebook.trim() || undefined,
        instagram: instagram.trim() || undefined,
        youtube: youtube.trim() || undefined,
        tiktok: tiktok.trim() || undefined,
      },
      officeAddress: officeAddress.trim() || undefined,
    });
    showToast(
      isBn
        ? 'ব্যানার ও সোশ্যাল প্রিভিউ এই ব্রাউজারে সেভ হয়েছে। হোমপেজে গিয়ে দেখুন!'
        : 'Banner and social link preview saved locally. Open the homepage to preview!',
      'success'
    );
  };

  const handleReset = () => {
    resetAppearanceOverrides();
    setSlides([]);
    setFacebook(SITE_CONFIG.socialLinks.find((s) => s.id === 'facebook')?.href ?? '');
    setInstagram('');
    setYoutube('');
    setTiktok('');
    setOfficeAddress(SITE_CONFIG.contact.address);
    showToast(
      isBn ? 'ডিফল্ট ব্যানার ও সোশ্যাল লিংক ফিরিয়ে আনা হয়েছে।' : 'Restored default banners and social links.',
      'info'
    );
  };

  const handleCopyJson = () => {
    const json = JSON.stringify(
      { heroSlides: slides, socialLinks: { facebook, instagram, youtube, tiktok }, officeAddress },
      null,
      2
    );
    navigator.clipboard?.writeText(json).then(
      () =>
        showToast(
          isBn ? 'কনফিগ JSON কপি হয়েছে।' : 'Appearance JSON copied to clipboard.',
          'success'
        ),
      () =>
        showToast(
          isBn ? 'কপি করা যায়নি।' : 'Could not copy to clipboard.',
          'error'
        )
    );
  };

  const updateSlide = (idx: number, patch: Partial<CustomHeroSlide>) => {
    setSlides((prev) => prev.map((s, i) => (i === idx ? { ...s, ...patch } : s)));
  };

  return (
    <form onSubmit={handleSave} className="space-y-6">
      <div className="bg-[#FFFBEB] border border-[#FDE68A] rounded-2xl p-4 text-xs text-[#92400E] leading-relaxed">
        <strong>{isBn ? 'জরুরি নোট:' : 'Storage Notice:'}</strong>{' '}
        {isBn
          ? 'লাইভ Firestore রুলসের নিরাপত্তার কারণে হিরো ব্যানার, সোশ্যাল লিংক ও অফিস ঠিকানা এখন আপনার ব্রাউজারে প্রিভিউ হিসেবে সেভ হয় (এবং JSON কপি করে GitHub/ডেভেলপারের কাছে পাঠানো যায়)। সব ভিজিটরের জন্য স্থায়ীভাবে বদলাতে ফোন, WhatsApp, ইমেইল ও ট্যাগলাইন "সেটিংস" ট্যাবে দিন—সেগুলো সরাসরি Firestore-এ সেভ হয়।'
          : 'Due to strict Firestore settings rules, custom hero slides, social links, and office address save as an instant preview in this browser (and can be exported as JSON). Phone, WhatsApp, email, tagline, and delivery settings save directly to live Firestore in the Settings tab.'}
      </div>

      {/* Hero Slides Manager */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold text-[#0F172A] flex items-center gap-2">
              <ImagePlus className="w-5 h-5 text-[#1D4ED8]" />
              <span>{isBn ? 'হোমপেজ হিরো ব্যানার ম্যানেজার' : 'Homepage Hero Banner Manager'}</span>
            </h2>
            <p className="text-xs text-[#64748B] mt-0.5">
              {isBn
                ? 'সর্বোচ্চ ৫টি ব্যানার স্লাইড যোগ করুন। ফাঁকা রাখলে ডিফল্ট বাংলা/ইংরেজি ব্যানার দেখাবে।'
                : 'Add up to 5 custom slides. Leave empty to use the built-in bilingual campaign banners.'}
            </p>
          </div>
          <button
            type="button"
            disabled={slides.length >= 5}
            onClick={() => setSlides((s) => [...s, BLANK_SLIDE()])}
            className="h-9 px-3.5 rounded-lg bg-[#1D4ED8] text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{isBn ? 'নতুন স্লাইড' : 'Add Slide'}</span>
          </button>
        </div>

        {slides.length === 0 ? (
          <p className="text-xs text-[#64748B] bg-[#F8FAFC] border border-dashed border-[#CBD5E1] rounded-xl p-5 text-center">
            {isBn
              ? 'এখন ডিফল্ট ব্যানার চালু আছে। কাস্টম ব্যানার বানাতে “নতুন স্লাইড” বাটনে ক্লিক করুন।'
              : 'Currently using default campaign slides. Click “Add Slide” to customize the hero banner.'}
          </p>
        ) : (
          <div className="space-y-4">
            {slides.map((slide, idx) => {
              const urlOk = !slide.imageUrl || isValidImageUrl(slide.imageUrl);
              return (
                <div
                  key={slide.id}
                  className="p-4 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold text-[#0F172A]">
                      {isBn ? `স্লাইড #${idx + 1}` : `Slide #${idx + 1}`}
                    </span>
                    <button
                      type="button"
                      onClick={() => setSlides((prev) => prev.filter((_, i) => i !== idx))}
                      className="text-xs font-semibold text-red-600 inline-flex items-center gap-1 hover:underline cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>{isBn ? 'মুছুন' : 'Remove'}</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                    <input
                      placeholder={isBn ? 'ছোট ব্যাজ টেক্সট (যেমন: Eid Offer)' : 'Eyebrow text (e.g. Eid Offer)'}
                      value={slide.eyebrow}
                      onChange={(e) => updateSlide(idx, { eyebrow: e.target.value })}
                      className="h-10 px-3 rounded-lg border border-[#CBD5E1] bg-white"
                    />
                    <input
                      required
                      placeholder={isBn ? 'মূল শিরোনাম' : 'Headline'}
                      value={slide.headline}
                      onChange={(e) => updateSlide(idx, { headline: e.target.value })}
                      className="h-10 px-3 rounded-lg border border-[#CBD5E1] bg-white"
                    />
                    <input
                      placeholder={isBn ? 'সাবটাইটেল' : 'Subtitle'}
                      value={slide.subtitle}
                      onChange={(e) => updateSlide(idx, { subtitle: e.target.value })}
                      className="h-10 px-3 rounded-lg border border-[#CBD5E1] bg-white sm:col-span-2"
                    />
                    <input
                      placeholder={isBn ? 'প্রথম বাটন টেক্সট' : 'Primary button label'}
                      value={slide.ctaLabel}
                      onChange={(e) => updateSlide(idx, { ctaLabel: e.target.value })}
                      className="h-10 px-3 rounded-lg border border-[#CBD5E1] bg-white"
                    />
                    <input
                      placeholder={isBn ? 'প্রথম বাটন লিংক (যেমন: /search?tag=deal)' : 'Primary link (e.g. /search?tag=deal)'}
                      value={slide.ctaTo}
                      onChange={(e) => updateSlide(idx, { ctaTo: e.target.value })}
                      className="h-10 px-3 rounded-lg border border-[#CBD5E1] bg-white"
                    />
                    <div className="sm:col-span-2 flex flex-wrap gap-2 items-center">
                      <input
                        placeholder="Image URL (https://... or /assets/...)"
                        value={slide.imageUrl}
                        onChange={(e) => updateSlide(idx, { imageUrl: e.target.value })}
                        className={`flex-1 min-w-[200px] h-10 px-3 rounded-lg border bg-white ${
                          urlOk ? 'border-[#CBD5E1]' : 'border-red-400 bg-red-50'
                        }`}
                      />
                      <ImageUploadButton
                        folder="banners"
                        onUploaded={(url) => updateSlide(idx, { imageUrl: url })}
                        onError={(msg) => showToast(msg, 'error')}
                      />
                    </div>
                  </div>
                  {slide.imageUrl && urlOk && (
                    <div className="w-48 aspect-[16/9] rounded-lg overflow-hidden border border-[#CBD5E1] bg-white">
                      <img
                        src={slide.imageUrl}
                        alt={slide.headline || 'Slide preview'}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Social Links & Office Address */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] p-6 space-y-4">
        <h2 className="font-display text-lg font-bold text-[#0F172A]">
          {isBn ? 'সোশ্যাল মিডিয়া লিংক ও অফিস ঠিকানা' : 'Social Links & Office Address'}
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
          <div>
            <label className="block text-xs font-semibold text-[#334155] mb-1">Facebook URL</label>
            <input
              type="url"
              placeholder="https://facebook.com/..."
              value={facebook}
              onChange={(e) => setFacebook(e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-[#CBD5E1]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#334155] mb-1">Instagram URL</label>
            <input
              type="url"
              placeholder="https://instagram.com/..."
              value={instagram}
              onChange={(e) => setInstagram(e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-[#CBD5E1]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#334155] mb-1">YouTube URL</label>
            <input
              type="url"
              placeholder="https://youtube.com/..."
              value={youtube}
              onChange={(e) => setYoutube(e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-[#CBD5E1]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#334155] mb-1">TikTok URL</label>
            <input
              type="url"
              placeholder="https://tiktok.com/@..."
              value={tiktok}
              onChange={(e) => setTiktok(e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-[#CBD5E1]"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-[#334155] mb-1">
              {isBn ? 'অফিস / দোকানের ঠিকানা' : 'Office / Store Address'}
            </label>
            <input
              value={officeAddress}
              onChange={(e) => setOfficeAddress(e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-[#CBD5E1]"
            />
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        <button
          type="submit"
          className="h-10 px-5 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer"
        >
          <Save className="w-4 h-4" />
          <span>{isBn ? 'প্রিভিউ সেভ করুন' : 'Save Preview'}</span>
        </button>
        <button
          type="button"
          onClick={handleCopyJson}
          className="h-10 px-4 rounded-lg border border-[#CBD5E1] bg-white hover:bg-[#F8FAFC] text-[#0F172A] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
        >
          <Copy className="w-3.5 h-3.5" />
          <span>{isBn ? 'JSON কপি করুন' : 'Copy JSON'}</span>
        </button>
        <button
          type="button"
          onClick={handleReset}
          className="h-10 px-4 rounded-lg border border-[#CBD5E1] bg-white hover:bg-red-50 text-[#334155] hover:text-red-700 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>{isBn ? 'ডিফল্টে ফিরুন' : 'Reset to Default'}</span>
        </button>
      </div>
    </form>
  );
};
