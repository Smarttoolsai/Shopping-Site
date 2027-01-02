import React, { useState } from 'react';
import { Clock, Mail, MapPin, PhoneCall, Send } from 'lucide-react';
import { usePageSeo } from '../context/StoreContext';
import { buildBreadcrumbSchema, buildContactPageSchema } from '../utils/seo';
import { useLanguage } from '../context/LanguageContext';
import { SocialIcon } from '../components/SocialIcons';
import { buildWhatsAppUrl, getPublicSocialLinks, SITE_CONFIG } from '../config/siteConfig';
import { useAppearanceOverrides } from '../utils/appearance';
import { submitContactMessage } from '../utils/firestoreDb';
import { sendContactEmailViaFormSubmit } from '../utils/contactEmail';
import { toCustomerSafeError } from '../utils/authErrors';

export const ContactPage: React.FC = () => {
  usePageSeo(
    'Contact Customer Support',
    'Reach BazarMart BD customer care via phone, WhatsApp, or email for order help, delivery updates, and product inquiries across Bangladesh.',
    {
      canonicalPath: '/contact',
      structuredData: [
        buildBreadcrumbSchema([
          { name: 'Home', path: '/' },
          { name: 'Contact Us', path: '/contact' },
        ]),
        buildContactPageSchema(),
      ],
    }
  );
  const { t, lang } = useLanguage();
  const appearance = useAppearanceOverrides();
  const socialProfiles = getPublicSocialLinks(appearance.socialLinks).filter(
    (s) => s.id === 'facebook' || s.id === 'youtube' || s.id === 'tiktok' || s.id === 'instagram'
  );

  const [form, setForm] = useState({ name: '', email: '', mobile: '', subject: '', message: '' });
  const [honeypot, setHoneypot] = useState('');
  const [cooldownUntil, setCooldownUntil] = useState<number>(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resultMsg, setResultMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setResultMsg(null);
    // Client-side honeypot trap (keeps Firestore schema unchanged)
    if (honeypot.trim().length > 0) {
      setResultMsg(t.contact.successMsg);
      setForm({ name: '', email: '', mobile: '', subject: '', message: '' });
      return;
    }
    const now = Date.now();
    if (now < cooldownUntil) {
      const waitSec = Math.ceil((cooldownUntil - now) / 1000);
      setError(
        lang === 'bn'
          ? `অনুগ্রহ করে পুনরায় বার্তা পাঠানোর আগে ${waitSec} সেকেন্ড অপেক্ষা করুন।`
          : `Please wait ${waitSec} seconds before sending another message.`
      );
      return;
    }
    setBusy(true);
    try {
      const [dbResult, emailResult] = await Promise.allSettled([
        submitContactMessage(form),
        sendContactEmailViaFormSubmit(form),
      ]);
      const dbOk = dbResult.status === 'fulfilled';
      const emailOk = emailResult.status === 'fulfilled' && emailResult.value.status === 'sent';

      if (dbOk || emailOk) {
        setResultMsg(t.contact.successMsg);
        setForm({ name: '', email: '', mobile: '', subject: '', message: '' });
        setCooldownUntil(Date.now() + 30_000);
      } else {
        const dbErr = dbResult.status === 'rejected' ? dbResult.reason : new Error('Delivery failed');
        const msg = toCustomerSafeError(
          dbErr,
          lang,
          'এই মুহূর্তে আপনার বার্তা পাঠানো যাচ্ছে না। অনুগ্রহ করে আবার চেষ্টা করুন অথবা WhatsApp-এ যোগাযোগ করুন।',
          'We could not send your message right now. Please try again or reach us on WhatsApp.'
        );
        setError(msg);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="max-w-[1200px] mx-auto px-4 lg:px-6 py-10">
      <div className="mb-8 max-w-2xl">
        <p className="text-xs font-bold text-[#007185] uppercase tracking-wide mb-1">
          {t.contact.eyebrow}
        </p>
        <h1 className="font-display text-3xl font-extrabold text-[#0F1111]">{t.contact.title}</h1>
        <p className="text-sm text-[#374151] mt-2 leading-relaxed">
          {t.contact.subtitle}
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <aside className="lg:col-span-5 bg-white rounded-2xl border border-[#D5D9D9] p-6 space-y-5 shadow-sm">
          <a
            href={buildWhatsAppUrl()}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-start gap-3 p-3.5 rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] hover:bg-[#D1FAE5] transition-colors btn-press"
          >
            <div className="w-10 h-10 rounded-lg bg-[#25D366] text-white flex items-center justify-center shrink-0">
              <SocialIcon id="whatsapp" className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-[#065F46]">{t.contact.waTitle}</h2>
              <p className="text-sm font-semibold text-[#047857] mt-0.5">
                {SITE_CONFIG.contact.whatsappDisplay}
              </p>
              <p className="text-xs text-[#065F46]/85 mt-0.5">
                {t.contact.waHint}
              </p>
            </div>
          </a>

          <a
            href={SITE_CONFIG.contact.phoneHref}
            className="flex items-start gap-3 p-3.5 rounded-xl bg-[#F9FAFB] border border-[#E5E7EB] hover:border-[#F3A847] transition-colors btn-press"
          >
            <div className="w-10 h-10 rounded-lg bg-[#232F3E] text-[#FF9900] flex items-center justify-center shrink-0">
              <PhoneCall className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-[#0F1111]">{t.contact.callTitle}</h2>
              <p className="text-sm font-semibold text-[#007185] mt-0.5">
                {SITE_CONFIG.contact.phoneDisplay}
              </p>
            </div>
          </a>

          <a
            href={SITE_CONFIG.contact.emailHref}
            className="flex items-start gap-3 px-1"
          >
            <div className="w-10 h-10 rounded-lg bg-[#FFFBEB] text-[#B45309] flex items-center justify-center shrink-0">
              <Mail className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-[#0F1111]">{t.contact.emailTitle}</h2>
              <p className="text-sm text-[#007185] hover:underline mt-0.5">
                {SITE_CONFIG.contact.emailText}
              </p>
            </div>
          </a>

          <div className="flex items-start gap-3 px-1">
            <div className="w-10 h-10 rounded-lg bg-[#EFF6FF] text-[#1D4ED8] flex items-center justify-center shrink-0">
              <MapPin className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-[#0F1111]">{t.contact.addressTitle}</h2>
              <p className="text-sm text-[#374151] mt-0.5 leading-snug">
                {SITE_CONFIG.contact.address}
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3 px-1">
            <div className="w-10 h-10 rounded-lg bg-[#F3F4F6] text-[#374151] flex items-center justify-center shrink-0">
              <Clock className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-[#0F1111]">{t.contact.hoursTitle}</h2>
              <p className="text-sm text-[#007600] font-semibold mt-0.5">
                {SITE_CONFIG.contact.hours}
              </p>
            </div>
          </div>

          <div className="pt-2 border-t border-[#E5E7EB] space-y-2.5">
            <p className="text-xs font-bold text-[#334155]">
              {lang === 'bn' ? 'আমাদের অফিসিয়াল সোশ্যাল মিডিয়া' : 'Official Social Channels'}
            </p>
            <div className="grid grid-cols-1 gap-2">
              {socialProfiles.map((item) => (
                <a
                  key={item.id}
                  href={item.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`w-full h-11 rounded-xl text-white text-sm font-bold flex items-center justify-center gap-2 transition-all btn-press ${
                    item.id === 'facebook'
                      ? 'bg-[#1877F2] hover:bg-[#166FE5]'
                      : item.id === 'youtube'
                      ? 'bg-[#DC2626] hover:bg-[#B91C1C]'
                      : item.id === 'tiktok'
                      ? 'bg-[#0F172A] hover:bg-black'
                      : 'bg-[#E1306C] hover:bg-[#C13584]'
                  }`}
                >
                  <SocialIcon id={item.id} className="w-4 h-4" />
                  <span>{item.id === 'facebook' ? t.contact.facebookBtn : `Follow on ${item.label}`}</span>
                </a>
              ))}
            </div>
          </div>
        </aside>

        <section className="lg:col-span-7 bg-white rounded-2xl border border-[#D5D9D9] p-6 sm:p-8 space-y-5 shadow-sm">
          <div>
            <h2 className="font-display text-lg font-extrabold text-[#0F1111]">{t.contact.formTitle}</h2>
            <p className="text-xs text-[#565959] mt-1">
              {t.contact.formSubtitle}
            </p>
          </div>

          {error && (
            <div role="alert" className="bg-red-50 border border-red-200 text-red-700 rounded-xl px-4 py-2.5 text-sm">
              {error}
            </div>
          )}
          {resultMsg && (
            <div role="status" className="bg-[#ECFDF5] border border-[#A7F3D0] text-[#065F46] rounded-xl px-4 py-3 text-sm font-medium">
              {resultMsg}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div aria-hidden="true" className="hidden">
              <label htmlFor="cnt-website">Website</label>
              <input
                id="cnt-website"
                name="website"
                type="text"
                tabIndex={-1}
                autoComplete="off"
                value={honeypot}
                onChange={(e) => setHoneypot(e.target.value)}
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="cnt-name" className="block text-xs font-bold text-[#0F1111] mb-1">{t.contact.fullName}</label>
                <input id="cnt-name" required value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} className="w-full h-11 px-3 rounded-lg border border-[#D5D9D9] text-sm focus:border-[#FA8900] focus:outline-none" />
              </div>
              <div>
                <label htmlFor="cnt-email" className="block text-xs font-bold text-[#0F1111] mb-1">{t.contact.email}</label>
                <input id="cnt-email" type="email" required value={form.email} onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))} className="w-full h-11 px-3 rounded-lg border border-[#D5D9D9] text-sm focus:border-[#FA8900] focus:outline-none" />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="cnt-mobile" className="block text-xs font-bold text-[#0F1111] mb-1">{t.contact.mobileOptional}</label>
                <input id="cnt-mobile" type="tel" value={form.mobile} onChange={(e) => setForm((f) => ({ ...f, mobile: e.target.value }))} className="w-full h-11 px-3 rounded-lg border border-[#D5D9D9] text-sm tabular-nums focus:border-[#FA8900] focus:outline-none" />
              </div>
              <div>
                <label htmlFor="cnt-subject" className="block text-xs font-bold text-[#0F1111] mb-1">{t.contact.subject}</label>
                <input id="cnt-subject" required value={form.subject} onChange={(e) => setForm((f) => ({ ...f, subject: e.target.value }))} className="w-full h-11 px-3 rounded-lg border border-[#D5D9D9] text-sm focus:border-[#FA8900] focus:outline-none" />
              </div>
            </div>
            <div>
              <label htmlFor="cnt-message" className="block text-xs font-bold text-[#0F1111] mb-1">{t.contact.message}</label>
              <textarea id="cnt-message" rows={4} required value={form.message} onChange={(e) => setForm((f) => ({ ...f, message: e.target.value }))} className="w-full p-3 rounded-lg border border-[#D5D9D9] text-sm focus:border-[#FA8900] focus:outline-none" />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="h-11 px-6 rounded-lg bg-[#FFD814] hover:bg-[#F7CA00] border border-[#FCD200] text-[#0F1111] text-sm font-extrabold inline-flex items-center gap-2 transition-all disabled:opacity-60 btn-press"
            >
              <Send className="w-4 h-4" />
              <span>{busy ? t.contact.sendingBtn : t.contact.sendBtn}</span>
            </button>
          </form>
        </section>
      </div>
    </main>
  );
};
