import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Bot,
  CheckCircle2,
  Database,
  Download,
  ExternalLink,
  Eye,
  FolderTree,
  HardDrive,
  ImagePlus,
  Layers,
  Loader2,
  Mail,
  MessageCircle,
  Package,
  Phone,
  RefreshCw,
  RotateCcw,
  Save,
  ShieldCheck,
  Store,
  Tag,
  Truck,
  Wallet,
} from 'lucide-react';
import { auth } from '../../firebase';
import { DEFAULT_FEATURE_FLAGS } from '../../config/featureFlags';
import { formatBDT } from '../../utils/commerce';
import {
  loadAdvanceDeliveryConfig,
  saveAdvanceDeliveryConfig,
  type AdvanceDeliveryConfig,
  type AdvanceDeliveryPolicyMode,
  type AdvanceMfsAccountType,
} from '../../utils/advanceDelivery';
import type { StoreSettings } from '../../types/commerce';

type SettingsSection = 'brand' | 'delivery' | 'storefront' | 'system';

export type SettingsQuickNavTab =
  | 'products'
  | 'ai-assistant'
  | 'categories'
  | 'appearance'
  | 'merchandising'
  | 'coupons'
  | 'supplier'
  | 'migration';

interface R2StatusPayload {
  configured: boolean;
  provider: string | null;
  maxBytes?: {
    image?: number;
    video?: number;
    pdf?: number;
  };
  missingEnvVars?: string[];
}

function toLocalDatetimeInputValue(iso: string | undefined): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function parseLocalDatetimeToIso(value: string): string {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toISOString();
}

function formatMb(bytes: number | undefined, fallbackMb: number): string {
  if (!bytes || !Number.isFinite(bytes) || bytes <= 0) return `${fallbackMb} MB`;
  return `${Math.round(bytes / (1024 * 1024))} MB`;
}

interface AdminSettingsTabProps {
  settings: StoreSettings;
  baselineSettings: StoreSettings;
  onChange: React.Dispatch<React.SetStateAction<StoreSettings>>;
  onSave: (e: React.FormEvent) => Promise<void>;
  onReset: () => void;
  saving: boolean;
  lang: 'en' | 'bn';
  onNavigateTab: (tab: SettingsQuickNavTab) => void;
  showToast: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

const normalizeForDirtyCheck = (s: StoreSettings) =>
  JSON.stringify({
    storeName: s.storeName || '',
    tagline: s.tagline || '',
    domain: s.domain || '',
    deliveryChargeInsideDhaka: Number(s.deliveryChargeInsideDhaka || 0),
    deliveryChargeOutsideDhaka: Number(s.deliveryChargeOutsideDhaka || 0),
    freeDeliveryThreshold: Number(s.freeDeliveryThreshold || 0),
    freeDeliveryEnabled: Boolean(s.freeDeliveryEnabled),
    deliveryRatesConfirmed: Boolean(s.deliveryRatesConfirmed),
    deliveryRatesNote: s.deliveryRatesNote || '',
    pricingMarginType: s.pricingMarginType === 'fixed' ? 'fixed' : 'percent',
    pricingMarginValue:
      typeof s.pricingMarginValue === 'number' && Number.isFinite(s.pricingMarginValue)
        ? s.pricingMarginValue
        : 30,
    defaultReturnDays: Number(s.defaultReturnDays || 0),
    announcementText: s.announcementText || '',
    showAnnouncementBar: s.showAnnouncementBar !== false,
    showCouponsOnHomepage: Boolean(s.showCouponsOnHomepage),
    showBlogOnHomepage: s.showBlogOnHomepage !== false,
    codEnabled: s.codEnabled !== false,
    supportPhoneDisplay: s.supportPhoneDisplay || '',
    supportWhatsAppDisplay: s.supportWhatsAppDisplay || '',
    supportEmailDisplay: s.supportEmailDisplay || '',
    isPhoneConfigured: Boolean(s.isPhoneConfigured),
    isWhatsAppConfigured: Boolean(s.isWhatsAppConfigured),
    isEmailVerified: Boolean(s.isEmailVerified),
    gaMeasurementId: s.gaMeasurementId || '',
    metaPixelId: s.metaPixelId || '',
    bkashNumber: s.bkashNumber || '',
    nagadNumber: s.nagadNumber || '',
    rocketNumber: s.rocketNumber || '',
    flashSaleTitle: s.flashSaleTitle || '',
    flashSaleTitleBn: s.flashSaleTitleBn || '',
    flashSaleEndAt: s.flashSaleEndAt || '',
  });

export const AdminSettingsTab: React.FC<AdminSettingsTabProps> = ({
  settings,
  baselineSettings,
  onChange,
  onSave,
  onReset,
  saving,
  lang,
  onNavigateTab,
  showToast,
}) => {
  const isBn = lang === 'bn';
  const [section, setSection] = useState<SettingsSection>('brand');
  const [sampleSubtotal, setSampleSubtotal] = useState('1500');
  const [sampleZone, setSampleZone] = useState<'inside' | 'outside'>('inside');
  const [advCfg, setAdvCfg] = useState<AdvanceDeliveryConfig>(() => loadAdvanceDeliveryConfig());
  const [r2Status, setR2Status] = useState<R2StatusPayload | null>(null);
  const [r2Loading, setR2Loading] = useState(false);
  const [r2Error, setR2Error] = useState('');

  const fetchR2Status = useCallback(async () => {
    setR2Loading(true);
    setR2Error('');
    try {
      const idToken = await auth.currentUser?.getIdToken();
      const res = await fetch('/api/media/upload?action=status', {
        method: 'GET',
        headers: idToken ? { Authorization: `Bearer ${idToken}` } : undefined,
      });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const data = (await res.json()) as R2StatusPayload;
      setR2Status(data);
    } catch (err) {
      setR2Status(null);
      setR2Error(
        err instanceof Error
          ? err.message
          : isBn
            ? 'R2 স্ট্যাটাস লোড করা যায়নি।'
            : 'Could not check R2 storage status.'
      );
    } finally {
      setR2Loading(false);
    }
  }, [isBn]);

  useEffect(() => {
    if (section === 'system' && !r2Status && !r2Loading && !r2Error) {
      void fetchR2Status();
    }
  }, [section, r2Status, r2Loading, r2Error, fetchR2Status]);

  const handleSaveAdvanceConfig = () => {
    saveAdvanceDeliveryConfig(advCfg);
    showToast(
      isBn
        ? 'অগ্রিম ডেলিভারি চার্জ সেটিংস এই ব্রাউজারে সেভ হয়েছে।'
        : 'Optional advance delivery charge settings saved in this browser.',
      'success'
    );
  };

  const isDirty = useMemo(
    () => normalizeForDirtyCheck(settings) !== normalizeForDirtyCheck(baselineSettings),
    [settings, baselineSettings]
  );

  const deliveryPreview = useMemo(() => {
    const subtotal = Math.max(0, Math.round(Number(sampleSubtotal) || 0));
    const baseFee =
      sampleZone === 'inside'
        ? Math.max(0, Math.round(Number(settings.deliveryChargeInsideDhaka) || 0))
        : Math.max(0, Math.round(Number(settings.deliveryChargeOutsideDhaka) || 0));
    const threshold = Math.max(0, Math.round(Number(settings.freeDeliveryThreshold) || 0));
    const freeEnabled = Boolean(settings.freeDeliveryEnabled) && threshold > 0;
    const qualifiesFree = freeEnabled && subtotal >= threshold;
    const finalFee = qualifiesFree ? 0 : baseFee;
    const remaining = freeEnabled ? Math.max(0, threshold - subtotal) : 0;
    const progressPct = freeEnabled ? Math.min(100, Math.round((subtotal / threshold) * 100)) : 0;
    return {
      subtotal,
      baseFee,
      finalFee,
      total: subtotal + finalFee,
      threshold,
      freeEnabled,
      qualifiesFree,
      remaining,
      progressPct,
    };
  }, [
    sampleSubtotal,
    sampleZone,
    settings.deliveryChargeInsideDhaka,
    settings.deliveryChargeOutsideDhaka,
    settings.freeDeliveryThreshold,
    settings.freeDeliveryEnabled,
  ]);

  const handleExportSettingsBackup = () => {
    try {
      const payload = {
        exportedAt: new Date().toISOString(),
        schemaVersion: 1,
        settings,
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], {
        type: 'application/json;charset=utf-8;',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `bazarmart-settings-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      showToast(
        isBn ? 'সেটিংস ব্যাকআপ JSON ডাউনলোড হয়েছে।' : 'Settings backup JSON downloaded.',
        'success'
      );
    } catch {
      showToast(
        isBn ? 'ব্যাকআপ তৈরি করা যায়নি।' : 'Could not export settings backup.',
        'error'
      );
    }
  };

  const tabs: Array<{
    id: SettingsSection;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'brand', label: isBn ? 'ব্র্যান্ড ও যোগাযোগ' : 'Brand & Contact', icon: Store },
    { id: 'delivery', label: isBn ? 'ডেলিভারি ও নীতিমালা' : 'Delivery & Policies', icon: Truck },
    { id: 'storefront', label: isBn ? 'স্টোরফ্রন্ট ও দৃশ্যমানতা' : 'Storefront & Visibility', icon: Eye },
    { id: 'system', label: isBn ? 'সিস্টেম ও ব্যাকআপ' : 'System & Backup', icon: ShieldCheck },
  ];

  const verifiedContactsCount = [
    Boolean(settings.isPhoneConfigured && settings.supportPhoneDisplay?.trim()),
    Boolean(settings.isWhatsAppConfigured && settings.supportWhatsAppDisplay?.trim()),
    Boolean(settings.isEmailVerified && settings.supportEmailDisplay?.trim()),
  ].filter(Boolean).length;

  return (
    <form onSubmit={onSave} className="space-y-5">
      {/* Header + Sub-tabs */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold text-[#0F172A]">
              {isBn ? 'স্টোর সেটিংস ও কন্ট্রোল সেন্টার' : 'Store Settings & Control Center'}
            </h2>
            <p className="text-xs text-[#64748B] mt-0.5">
              {isBn
                ? 'ব্র্যান্ড, ডেলিভারি রেট, ঘোষণা বার, হোমপেজ দৃশ্যমানতা এবং সিস্টেম ব্যাকআপ এক জায়গা থেকে পরিচালনা করুন।'
                : 'Manage brand details, delivery charges, announcement bar, homepage sections, and backups in one place.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {isDirty && (
              <button
                type="button"
                disabled={saving}
                onClick={onReset}
                className="h-9 px-3 rounded-lg border border-[#CBD5E1] bg-white hover:bg-[#F8FAFC] text-xs font-semibold text-[#334155] inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{isBn ? 'রিসেট' : 'Reset'}</span>
              </button>
            )}
            <button
              type="submit"
              disabled={saving}
              className="h-9 px-4 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-60"
            >
              {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
              <span>
                {saving
                  ? isBn
                    ? 'সংরক্ষণ হচ্ছে...'
                    : 'Saving...'
                  : isBn
                    ? 'সেটিংস সংরক্ষণ করুন'
                    : 'Save Settings'}
              </span>
            </button>
          </div>
        </div>

        {/* Sub-tab navigation */}
        <div className="flex flex-wrap gap-1.5 pt-2 border-t border-[#F1F5F9]">
          {tabs.map(({ id, label, icon: Icon }) => {
            const active = section === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setSection(id)}
                className={`h-9 px-3.5 rounded-lg text-xs font-semibold inline-flex items-center gap-2 transition-colors ${
                  active
                    ? 'bg-[#131921] text-white'
                    : 'bg-[#F8FAFC] text-[#475569] hover:bg-[#E2E8F0]/70 hover:text-[#0F172A]'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Dirty state banner */}
      {isDirty && (
        <div
          role="status"
          className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs"
        >
          <span className="inline-flex items-center gap-2 font-semibold text-amber-900">
            <AlertCircle className="w-4 h-4 shrink-0 text-amber-700" />
            {isBn
              ? 'আপনার কিছু পরিবর্তন এখনো সংরক্ষণ করা হয়নি।'
              : 'You have unsaved changes in store settings.'}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onReset}
              className="h-7 px-2.5 rounded-md border border-amber-300 bg-white text-amber-900 font-semibold hover:bg-amber-100/60"
            >
              {isBn ? 'বাতিল করুন' : 'Discard'}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="h-7 px-3 rounded-md bg-amber-700 hover:bg-amber-800 text-white font-bold disabled:opacity-60"
            >
              {isBn ? 'এখনই সেভ করুন' : 'Save Now'}
            </button>
          </div>
        </div>
      )}

      {/* SECTION 1: BRAND & CONTACT */}
      {section === 'brand' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          <div className="xl:col-span-8 bg-white rounded-2xl border border-[#E2E8F0] p-6 space-y-5">
            <div className="pb-2 border-b border-[#F1F5F9]">
              <h3 className="text-sm font-bold text-[#0F172A]">
                {isBn ? 'ব্র্যান্ড ও যোগাযোগের তথ্য' : 'Brand Identity & Support Contacts'}
              </h3>
              <p className="text-[11px] text-[#64748B] mt-0.5">
                {isBn
                  ? 'এই তথ্যগুলো হেডার, ফুটার, রশিদ ও কাস্টমার সাপোর্ট পেজে ব্যবহৃত হয়।'
                  : 'Used across storefront header, footer, digital receipts, and customer support links.'}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">
                  {isBn ? 'স্টোরের নাম' : 'Store Name'}
                </label>
                <input
                  type="text"
                  maxLength={80}
                  value={settings.storeName || ''}
                  onChange={(e) => onChange((s) => ({ ...s, storeName: e.target.value }))}
                  className="w-full h-10 px-3 rounded-lg border border-[#CBD5E1] focus:border-[#1D4ED8] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">
                  {isBn ? 'ডোমেইন' : 'Store Domain'}
                </label>
                <input
                  type="text"
                  maxLength={160}
                  placeholder="https://bazarmartbd.com"
                  value={settings.domain || ''}
                  onChange={(e) => onChange((s) => ({ ...s, domain: e.target.value }))}
                  className="w-full h-10 px-3 rounded-lg border border-[#CBD5E1] focus:border-[#1D4ED8] focus:outline-none"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-[#334155] mb-1">
                  {isBn ? 'ট্যাগলাইন' : 'Tagline'}
                </label>
                <input
                  type="text"
                  maxLength={120}
                  value={settings.tagline || ''}
                  onChange={(e) => onChange((s) => ({ ...s, tagline: e.target.value }))}
                  className="w-full h-10 px-3 rounded-lg border border-[#CBD5E1] focus:border-[#1D4ED8] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">
                  {isBn ? 'সাপোর্ট ফোন নম্বর' : 'Support Phone Display'}
                </label>
                <input
                  type="text"
                  maxLength={40}
                  placeholder="+880 1XXX-XXXXXX"
                  value={settings.supportPhoneDisplay || ''}
                  onChange={(e) => onChange((s) => ({ ...s, supportPhoneDisplay: e.target.value }))}
                  className="w-full h-10 px-3 rounded-lg border border-[#CBD5E1] focus:border-[#1D4ED8] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">
                  {isBn ? 'WhatsApp নম্বর' : 'WhatsApp Number Display'}
                </label>
                <input
                  type="text"
                  maxLength={40}
                  placeholder="+880 1XXX-XXXXXX"
                  value={settings.supportWhatsAppDisplay || ''}
                  onChange={(e) =>
                    onChange((s) => ({ ...s, supportWhatsAppDisplay: e.target.value }))
                  }
                  className="w-full h-10 px-3 rounded-lg border border-[#CBD5E1] focus:border-[#1D4ED8] focus:outline-none"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-[#334155] mb-1">
                  {isBn ? 'সাপোর্ট ইমেইল' : 'Support Email Display'}
                </label>
                <input
                  type="email"
                  maxLength={120}
                  placeholder="support@yourdomain.com"
                  value={settings.supportEmailDisplay || ''}
                  onChange={(e) => onChange((s) => ({ ...s, supportEmailDisplay: e.target.value }))}
                  className="w-full h-10 px-3 rounded-lg border border-[#CBD5E1] focus:border-[#1D4ED8] focus:outline-none"
                />
              </div>
            </div>

            <div className="pt-3 border-t border-[#F1F5F9] grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <label className="flex items-center gap-2.5 p-3 rounded-xl border border-[#E2E8F0] hover:bg-[#F8FAFC] cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(settings.isPhoneConfigured)}
                  onChange={(e) =>
                    onChange((s) => ({ ...s, isPhoneConfigured: e.target.checked }))
                  }
                  className="w-4 h-4 accent-[#1D4ED8]"
                />
                <span className="font-semibold text-[#334155]">
                  {isBn ? 'ফোন নম্বর যাচাইকৃত' : 'Phone Verified'}
                </span>
              </label>
              <label className="flex items-center gap-2.5 p-3 rounded-xl border border-[#E2E8F0] hover:bg-[#F8FAFC] cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(settings.isWhatsAppConfigured)}
                  onChange={(e) =>
                    onChange((s) => ({ ...s, isWhatsAppConfigured: e.target.checked }))
                  }
                  className="w-4 h-4 accent-[#1D4ED8]"
                />
                <span className="font-semibold text-[#334155]">
                  {isBn ? 'WhatsApp সক্রিয়' : 'WhatsApp Active'}
                </span>
              </label>
              <label className="flex items-center gap-2.5 p-3 rounded-xl border border-[#E2E8F0] hover:bg-[#F8FAFC] cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(settings.isEmailVerified)}
                  onChange={(e) =>
                    onChange((s) => ({ ...s, isEmailVerified: e.target.checked }))
                  }
                  className="w-4 h-4 accent-[#1D4ED8]"
                />
                <span className="font-semibold text-[#334155]">
                  {isBn ? 'ইমেইল যাচাইকৃত' : 'Email Verified'}
                </span>
              </label>
              <label className="flex items-center gap-2.5 p-3 rounded-xl border border-emerald-200 bg-emerald-50/60 hover:bg-emerald-50 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.codEnabled !== false}
                  onChange={(e) => onChange((s) => ({ ...s, codEnabled: e.target.checked }))}
                  className="w-4 h-4 accent-emerald-600"
                />
                <span className="font-semibold text-emerald-900">
                  {isBn ? 'ক্যাশ অন ডেলিভারি (COD) চালু' : 'Cash on Delivery (COD) Enabled'}
                </span>
              </label>
            </div>
          </div>

          {/* Live Support Card Preview */}
          <div className="xl:col-span-4 bg-white rounded-2xl border border-[#E2E8F0] p-5 space-y-4">
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#F1F5F9]">
              <p className="text-xs font-bold text-[#0F172A]">
                {isBn ? 'লাইভ সাপোর্ট কার্ড প্রিভিউ' : 'Live Support Card Preview'}
              </p>
              <span className="text-[11px] font-semibold text-[#64748B] tabular-nums">
                {verifiedContactsCount}/3 {isBn ? 'যাচাইকৃত' : 'verified'}
              </span>
            </div>
            <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 space-y-3">
              <div>
                <p className="font-display text-base font-extrabold text-[#0F172A]">
                  {settings.storeName || 'Your Store Name'}
                </p>
                <p className="text-xs text-[#64748B] mt-0.5">
                  {settings.tagline || (isBn ? 'ট্যাগলাইন এখনো যোগ করা হয়নি' : 'No tagline set yet')}
                </p>
                {settings.domain && (
                  <p className="text-[11px] font-mono text-[#1D4ED8] mt-1 break-all">
                    {settings.domain}
                  </p>
                )}
              </div>
              <div className="space-y-2 pt-2 border-t border-[#E2E8F0] text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[#475569]">
                    <Phone className="w-3.5 h-3.5" />
                    <span>{settings.supportPhoneDisplay || '—'}</span>
                  </span>
                  <span className={settings.isPhoneConfigured ? 'text-emerald-700 font-semibold' : 'text-[#94A3B8]'}>
                    {settings.isPhoneConfigured ? (isBn ? 'চালু' : 'Verified') : (isBn ? 'বাকি' : 'Off')}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[#475569]">
                    <MessageCircle className="w-3.5 h-3.5" />
                    <span>{settings.supportWhatsAppDisplay || '—'}</span>
                  </span>
                  <span className={settings.isWhatsAppConfigured ? 'text-emerald-700 font-semibold' : 'text-[#94A3B8]'}>
                    {settings.isWhatsAppConfigured ? (isBn ? 'চালু' : 'Active') : (isBn ? 'বাকি' : 'Off')}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[#475569] min-w-0">
                    <Mail className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{settings.supportEmailDisplay || '—'}</span>
                  </span>
                  <span className={settings.isEmailVerified ? 'text-emerald-700 font-semibold shrink-0' : 'text-[#94A3B8] shrink-0'}>
                    {settings.isEmailVerified ? (isBn ? 'চালু' : 'Verified') : (isBn ? 'বাকি' : 'Off')}
                  </span>
                </div>
              </div>
              <div className="pt-2 border-t border-[#E2E8F0] flex items-center justify-between text-xs">
                <span className="text-[#475569]">{isBn ? 'পেমেন্ট পদ্ধতি' : 'Payment Method'}</span>
                <span className={`font-bold ${settings.codEnabled !== false ? 'text-emerald-700' : 'text-red-600'}`}>
                  {settings.codEnabled !== false
                    ? isBn
                      ? 'COD সক্রিয়'
                      : 'COD Enabled'
                    : isBn
                      ? 'COD বন্ধ'
                      : 'COD Disabled'}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SECTION 2: DELIVERY & POLICIES */}
      {section === 'delivery' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          <div className="xl:col-span-7 bg-white rounded-2xl border border-[#E2E8F0] p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#F1F5F9]">
              <div>
                <h3 className="text-sm font-bold text-[#0F172A]">
                  {isBn ? 'ডেলিভারি চার্জ ও রিটার্ন নীতিমালা' : 'Delivery Charges & Return Policy'}
                </h3>
                <p className="text-[11px] text-[#64748B] mt-0.5">
                  {isBn
                    ? 'কুরিয়ার চার্জ নিশ্চিত না হওয়া পর্যন্ত Pending রাখুন।'
                    : 'Keep rates marked pending until confirmed with your courier or supplier.'}
                </p>
              </div>
              <span
                className={`text-[11px] font-bold px-2.5 py-1 rounded-full border ${
                  settings.deliveryRatesConfirmed
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                    : 'bg-amber-50 border-amber-200 text-amber-800'
                }`}
              >
                {settings.deliveryRatesConfirmed
                  ? isBn
                    ? 'নিশ্চিতকৃত রেট'
                    : 'Confirmed Rates'
                  : isBn
                    ? 'নিশ্চিতকরণ বাকি'
                    : 'Pending Confirmation'}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">
                  {isBn ? 'ঢাকার ভেতরে ডেলিভারি (৳)' : 'Inside Dhaka Delivery (৳)'}
                </label>
                <input
                  type="number"
                  min={0}
                  value={settings.deliveryChargeInsideDhaka}
                  onChange={(e) =>
                    onChange((s) => ({ ...s, deliveryChargeInsideDhaka: Number(e.target.value) }))
                  }
                  className="w-full h-10 px-3 rounded-lg border border-[#CBD5E1] tabular-nums focus:border-[#1D4ED8] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">
                  {isBn ? 'ঢাকার বাইরে ডেলিভারি (৳)' : 'Outside Dhaka Delivery (৳)'}
                </label>
                <input
                  type="number"
                  min={0}
                  value={settings.deliveryChargeOutsideDhaka}
                  onChange={(e) =>
                    onChange((s) => ({ ...s, deliveryChargeOutsideDhaka: Number(e.target.value) }))
                  }
                  className="w-full h-10 px-3 rounded-lg border border-[#CBD5E1] tabular-nums focus:border-[#1D4ED8] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">
                  {isBn ? 'ফ্রি ডেলিভারি ন্যূনতম অর্ডার (৳)' : 'Free Delivery Threshold (৳)'}
                </label>
                <input
                  type="number"
                  min={0}
                  value={settings.freeDeliveryThreshold}
                  onChange={(e) =>
                    onChange((s) => ({ ...s, freeDeliveryThreshold: Number(e.target.value) }))
                  }
                  className="w-full h-10 px-3 rounded-lg border border-[#CBD5E1] tabular-nums focus:border-[#1D4ED8] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">
                  {isBn ? 'রিটার্ন সময়সীমা (দিন)' : 'Return Window (Days)'}
                </label>
                <input
                  type="number"
                  min={0}
                  value={settings.defaultReturnDays}
                  onChange={(e) =>
                    onChange((s) => ({ ...s, defaultReturnDays: Number(e.target.value) }))
                  }
                  className="w-full h-10 px-3 rounded-lg border border-[#CBD5E1] tabular-nums focus:border-[#1D4ED8] focus:outline-none"
                />
              </div>
            </div>

            <div className="space-y-2.5 pt-2 border-t border-[#F1F5F9]">
              <label className="flex items-start gap-2.5 text-xs sm:text-sm text-[#334155] cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(settings.freeDeliveryEnabled)}
                  onChange={(e) =>
                    onChange((s) => ({ ...s, freeDeliveryEnabled: e.target.checked }))
                  }
                  className="w-4 h-4 mt-0.5 accent-[#1D4ED8]"
                />
                <span>
                  <span className="font-semibold text-[#0F172A] block">
                    {isBn ? 'ফ্রি ডেলিভারি সুবিধা চালু করুন' : 'Enable Free Delivery Threshold'}
                  </span>
                  <span className="text-[11px] text-[#64748B]">
                    {isBn
                      ? 'ন্যূনতম অর্ডার সীমা পূরণ করলে কাস্টমারের ডেলিভারি চার্জ ৳০ হবে।'
                      : 'Orders meeting or exceeding the threshold automatically receive ৳0 delivery fee.'}
                  </span>
                </span>
              </label>

              <label className="flex items-start gap-2.5 text-xs sm:text-sm text-[#334155] cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(settings.deliveryRatesConfirmed)}
                  onChange={(e) =>
                    onChange((s) => ({ ...s, deliveryRatesConfirmed: e.target.checked }))
                  }
                  className="w-4 h-4 mt-0.5 accent-[#1D4ED8]"
                />
                <span>
                  <span className="font-semibold text-[#0F172A] block">
                    {isBn
                      ? 'কুরিয়ার চার্জ নিশ্চিত হয়েছে হিসেবে চিহ্নিত করুন'
                      : 'Mark delivery charges as confirmed by courier/supplier'}
                  </span>
                  <span className="text-[11px] text-[#64748B]">
                    {isBn
                      ? 'অর্ডার পর্যালোচনার সময় এটি নির্ভরযোগ্য রেট নির্দেশক হিসেবে কাজ করবে।'
                      : 'Signals to admins during order review that rates match active courier contracts.'}
                  </span>
                </span>
              </label>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#334155] mb-1">
                {isBn
                  ? 'ডেলিভারি রেট ইন্টারনাল নোট (প্রাইভেট)'
                  : 'Delivery Rate Internal Note (private settings/private)'}
              </label>
              <input
                type="text"
                maxLength={240}
                value={settings.deliveryRatesNote || ''}
                onChange={(e) => onChange((s) => ({ ...s, deliveryRatesNote: e.target.value }))}
                placeholder={
                  isBn
                    ? 'যেমন: কুরিয়ার চুক্তি অনুযায়ী যাচাইকৃত (তারিখ)'
                    : 'e.g. Verified with courier contract on DD/MM/YYYY'
                }
                className="w-full h-10 px-3 rounded-lg border border-[#CBD5E1] text-sm focus:border-[#1D4ED8] focus:outline-none"
              />
            </div>

            <div className="pt-4 mt-4 border-t border-[#E2E8F0] space-y-3">
              <div>
                <h3 className="text-xs font-bold text-[#0F172A]">
                  {isBn
                    ? 'AI ডিফল্ট প্রাইসিং মার্জিন (প্রাইভেট)'
                    : 'Default AI Pricing Margin (private settings/private)'}
                </h3>
                <p className="text-[11px] text-[#64748B] mt-0.5">
                  {isBn
                    ? 'সাপ্লায়ার খরচের সাথে এই মার্জিন যোগ করে বিক্রয়মূল্য ১০ টাকার গুণিতকে রাউন্ড আপ হবে। কাস্টমার এটি দেখতে পায় না।'
                    : 'Used by AI draft pricing: sale price = supplier cost + margin, rounded up to nearest ৳10. Never shown to customers.'}
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1">
                    {isBn ? 'মার্জিনের ধরন' : 'Margin Type'}
                  </label>
                  <select
                    value={settings.pricingMarginType === 'fixed' ? 'fixed' : 'percent'}
                    onChange={(e) =>
                      onChange((s) => ({
                        ...s,
                        pricingMarginType: e.target.value === 'fixed' ? 'fixed' : 'percent',
                      }))
                    }
                    className="w-full h-10 px-3 rounded-lg border border-[#CBD5E1] text-sm bg-white focus:border-[#1D4ED8] focus:outline-none"
                  >
                    <option value="percent">{isBn ? 'শতাংশ (%)' : 'Percentage (%)'}</option>
                    <option value="fixed">{isBn ? 'নির্দিষ্ট টাকা (৳)' : 'Fixed Amount (৳)'}</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1">
                    {settings.pricingMarginType === 'fixed'
                      ? isBn
                        ? 'মার্জিন পরিমাণ (৳)'
                        : 'Margin Amount (BDT)'
                      : isBn
                      ? 'মার্জিন হার (%)'
                      : 'Margin Percent (%)'}
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={settings.pricingMarginType === 'fixed' ? 1000000 : 1000}
                    step="1"
                    value={
                      typeof settings.pricingMarginValue === 'number' &&
                      Number.isFinite(settings.pricingMarginValue)
                        ? settings.pricingMarginValue
                        : 30
                    }
                    onChange={(e) => {
                      const v = Math.max(0, Number(e.target.value) || 0);
                      onChange((s) => ({ ...s, pricingMarginValue: v }));
                    }}
                    className="w-full h-10 px-3 rounded-lg border border-[#CBD5E1] text-sm tabular-nums focus:border-[#1D4ED8] focus:outline-none"
                  />
                </div>
              </div>
              {(() => {
                const mType = settings.pricingMarginType === 'fixed' ? 'fixed' : 'percent';
                const mVal =
                  typeof settings.pricingMarginValue === 'number' &&
                  Number.isFinite(settings.pricingMarginValue) &&
                  settings.pricingMarginValue >= 0
                    ? settings.pricingMarginValue
                    : 30;
                const sampleCost = 650;
                const raw = mType === 'fixed' ? sampleCost + mVal : sampleCost + (sampleCost * mVal) / 100;
                const rounded = Math.ceil(Math.round(raw * 100) / 100 / 10) * 10;
                return (
                  <p className="text-[11px] font-medium text-[#0F766E] bg-[#F0FDFA] border border-[#99F6E4] rounded-lg px-3 py-2 tabular-nums">
                    {isBn
                      ? `উদাহরণ: সাপ্লায়ার খরচ ৳${sampleCost} + ${mType === 'fixed' ? `৳${mVal}` : `${mVal}%`} = ৳${Math.round(raw)} → রাউন্ড আপ ৳${rounded}`
                      : `Example: supplier cost ৳${sampleCost} + ${mType === 'fixed' ? `৳${mVal}` : `${mVal}%`} = ৳${Math.round(raw)} → rounded up to ৳${rounded}`}
                  </p>
                );
              })()}
            </div>
          </div>

          {/* Interactive Delivery Charge Calculator Preview */}
          <div className="xl:col-span-5 bg-white rounded-2xl border border-[#E2E8F0] p-5 space-y-4">
            <div className="pb-2 border-b border-[#F1F5F9]">
              <h3 className="text-xs font-bold text-[#0F172A]">
                {isBn ? 'লাইভ ডেলিভারি চার্জ ক্যালকুলেটর' : 'Live Delivery Charge Calculator'}
              </h3>
              <p className="text-[11px] text-[#64748B] mt-0.5">
                {isBn
                  ? 'একটি নমুনা অর্ডারের সাবটোটাল দিয়ে কাস্টমার কত টাকা দেবে পরীক্ষা করুন।'
                  : 'Test how your configured rates apply to a sample customer cart.'}
              </p>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                  {isBn ? 'নমুনা কার্ট সাবটোটাল (৳)' : 'Sample Cart Subtotal (৳)'}
                </label>
                <input
                  type="number"
                  min={0}
                  step={50}
                  value={sampleSubtotal}
                  onChange={(e) => setSampleSubtotal(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg border border-[#CBD5E1] text-sm tabular-nums focus:border-[#1D4ED8] focus:outline-none"
                />
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {[500, 1000, 1500, 2500, 4000].map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => setSampleSubtotal(String(amt))}
                      className={`h-7 px-2.5 rounded-md text-[11px] font-semibold tabular-nums border ${
                        Number(sampleSubtotal) === amt
                          ? 'bg-[#131921] text-white border-[#131921]'
                          : 'bg-[#F8FAFC] text-[#475569] border-[#E2E8F0] hover:bg-[#E2E8F0]/60'
                      }`}
                    >
                      {formatBDT(amt)}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-lg bg-[#F1F5F9]">
                <button
                  type="button"
                  onClick={() => setSampleZone('inside')}
                  className={`h-8 rounded-md text-xs font-bold transition-colors ${
                    sampleZone === 'inside'
                      ? 'bg-white text-[#0F172A] shadow-xs'
                      : 'text-[#64748B] hover:text-[#0F172A]'
                  }`}
                >
                  {isBn ? 'ঢাকার ভেতরে' : 'Inside Dhaka'}
                </button>
                <button
                  type="button"
                  onClick={() => setSampleZone('outside')}
                  className={`h-8 rounded-md text-xs font-bold transition-colors ${
                    sampleZone === 'outside'
                      ? 'bg-white text-[#0F172A] shadow-xs'
                      : 'text-[#64748B] hover:text-[#0F172A]'
                  }`}
                >
                  {isBn ? 'ঢাকার বাইরে' : 'Outside Dhaka'}
                </button>
              </div>
            </div>

            <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 space-y-2.5 text-xs">
              <div className="flex justify-between">
                <span className="text-[#475569]">{isBn ? 'সাবটোটাল' : 'Subtotal'}</span>
                <span className="font-semibold text-[#0F172A] tabular-nums">
                  {formatBDT(deliveryPreview.subtotal)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#475569]">{isBn ? 'ডেলিভারি চার্জ' : 'Delivery Charge'}</span>
                <span className="font-semibold tabular-nums">
                  {deliveryPreview.qualifiesFree ? (
                    <span className="text-emerald-700">
                      <span className="line-through text-[#94A3B8] mr-1.5">
                        {formatBDT(deliveryPreview.baseFee)}
                      </span>
                      {isBn ? 'ফ্রি (৳০)' : 'FREE (৳0)'}
                    </span>
                  ) : (
                    <span className="text-[#0F172A]">{formatBDT(deliveryPreview.finalFee)}</span>
                  )}
                </span>
              </div>
              <div className="flex justify-between pt-2 border-t border-[#E2E8F0] text-sm font-extrabold text-[#0F172A]">
                <span>{isBn ? 'মোট প্রদেয় (COD)' : 'Payable Total (COD)'}</span>
                <span className="tabular-nums">{formatBDT(deliveryPreview.total)}</span>
              </div>

              {deliveryPreview.freeEnabled ? (
                <div className="pt-2 border-t border-[#E2E8F0] space-y-1.5">
                  <div className="w-full h-2 rounded-full bg-[#E2E8F0] overflow-hidden">
                    <div
                      className={`h-full transition-all ${
                        deliveryPreview.qualifiesFree ? 'bg-emerald-500' : 'bg-[#1D4ED8]'
                      }`}
                      style={{ width: `${deliveryPreview.progressPct}%` }}
                    />
                  </div>
                  <p className="text-[11px] font-medium text-[#475569]">
                    {deliveryPreview.qualifiesFree
                      ? isBn
                        ? `ফ্রি ডেলিভারি আনলক হয়েছে (${formatBDT(deliveryPreview.threshold)}+ অর্ডার)।`
                        : `Free delivery unlocked (${formatBDT(deliveryPreview.threshold)}+ order).`
                      : isBn
                        ? `ফ্রি ডেলিভারির জন্য আরও ${formatBDT(deliveryPreview.remaining)} যোগ করতে হবে।`
                        : `Add ${formatBDT(deliveryPreview.remaining)} more to unlock free delivery.`}
                  </p>
                </div>
              ) : (
                <p className="pt-1 text-[11px] text-[#64748B]">
                  {isBn
                    ? 'ফ্রি ডেলিভারি থ্রেশহোল্ড বর্তমানে বন্ধ আছে।'
                    : 'Free delivery threshold is currently disabled.'}
                </p>
              )}
            </div>
          </div>

          {/* Optional Advance Delivery Charge Payment Settings */}
          <div className="xl:col-span-12 bg-white rounded-2xl border border-[#BFDBFE] p-6 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-[#E2E8F0]">
              <div>
                <h3 className="text-sm font-bold text-[#0F172A] flex items-center gap-2">
                  <Wallet className="w-4 h-4 text-[#1D4ED8]" />
                  <span>
                    {isBn
                      ? 'অপশনাল অগ্রিম ডেলিভারি চার্জ পেমেন্ট (COD এর পাশাপাশি)'
                      : 'Optional Advance Delivery Charge Payment (Alongside Full COD)'}
                  </span>
                </h3>
                <p className="text-[11px] text-[#64748B] mt-0.5 leading-relaxed">
                  {isBn
                    ? 'কাস্টমার চাইলে সম্পূর্ণ ক্যাশ অন ডেলিভারি (৳০ এখন) অথবা শুধু ডেলিভারি চার্জ অগ্রিম দিয়ে বাকি টাকা পণ্য হাতে পেয়ে পরিশোধ করতে পারবে।'
                    : 'Let buyers choose Full COD (৳0 now) OR pay only the delivery charge in advance via bKash/Nagad/Rocket with remaining product price on delivery.'}
                </p>
              </div>
              <button
                type="button"
                onClick={handleSaveAdvanceConfig}
                className="h-9 px-4 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-bold inline-flex items-center gap-1.5"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{isBn ? 'অগ্রিম পেমেন্ট সেটিংস সেভ' : 'Save Advance Settings'}</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
              <label className="flex items-start gap-2.5 p-3.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] cursor-pointer">
                <input
                  type="checkbox"
                  checked={advCfg.enabled}
                  onChange={(e) => setAdvCfg((p) => ({ ...p, enabled: e.target.checked }))}
                  className="w-4 h-4 mt-0.5 accent-[#1D4ED8]"
                />
                <span>
                  <span className="font-bold text-[#0F172A] block">
                    {isBn ? 'অগ্রিম ডেলিভারি চার্জ অপশন চালু' : 'Show Advance Delivery Option'}
                  </span>
                  <span className="text-[11px] text-[#64748B]">
                    {isBn
                      ? 'চেকআউটে Full COD এর সাথে অপশনাল রেডিও কার্ড দেখাবে।'
                      : 'Displays optional card beside Full COD on Checkout.'}
                  </span>
                </span>
              </label>

              <div>
                <label className="block font-semibold text-[#334155] mb-1">
                  {isBn ? 'সুপারিশের নিয়ম (Policy Mode)' : 'Recommendation Rule'}
                </label>
                <select
                  value={advCfg.policyMode}
                  onChange={(e) =>
                    setAdvCfg((p) => ({
                      ...p,
                      policyMode: e.target.value as AdvanceDeliveryPolicyMode,
                    }))
                  }
                  className="w-full h-10 px-3 rounded-lg border border-[#CBD5E1] bg-white text-xs"
                >
                  <option value="optional">
                    {isBn ? 'সবসময় ঐচ্ছিক (কোনো ব্যাজ নয়)' : 'Always optional (neutral)'}
                  </option>
                  <option value="outside_dhaka_recommended">
                    {isBn ? 'ঢাকার বাইরে সুপারিশকৃত' : 'Recommended Outside Dhaka'}
                  </option>
                  <option value="high_value_recommended">
                    {isBn ? 'ঢাকার বাইরে ও বড় অর্ডারে সুপারিশকৃত' : 'Recommended Outside Dhaka & High-Value'}
                  </option>
                </select>
              </div>

              <div>
                <label className="block font-semibold text-[#334155] mb-1">
                  {isBn ? 'বড় অর্ডারের সীমা (৳)' : 'High-Value Threshold (৳)'}
                </label>
                <input
                  type="number"
                  min={0}
                  step={100}
                  value={advCfg.highValueThreshold}
                  onChange={(e) =>
                    setAdvCfg((p) => ({
                      ...p,
                      highValueThreshold: Math.max(0, Number(e.target.value) || 0),
                    }))
                  }
                  className="w-full h-10 px-3 rounded-lg border border-[#CBD5E1] tabular-nums"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
              {advCfg.methods.map((method, idx) => (
                <div
                  key={method.provider}
                  className="p-3.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-extrabold text-sm text-[#0F172A]">{method.provider}</span>
                    <select
                      value={method.accountType}
                      onChange={(e) => {
                        const next = [...advCfg.methods];
                        next[idx] = {
                          ...next[idx],
                          accountType: e.target.value as AdvanceMfsAccountType,
                        };
                        setAdvCfg((p) => ({ ...p, methods: next }));
                      }}
                      className="h-7 px-2 rounded border border-[#CBD5E1] bg-white text-[11px] font-semibold"
                    >
                      <option value="Personal">Personal</option>
                      <option value="Merchant">Merchant</option>
                      <option value="Agent">Agent</option>
                    </select>
                  </div>
                  <input
                    type="text"
                    value={method.number}
                    onChange={(e) => {
                      const next = [...advCfg.methods];
                      next[idx] = { ...next[idx], number: e.target.value };
                      setAdvCfg((p) => ({ ...p, methods: next }));
                    }}
                    placeholder={
                      isBn ? 'আপনার আসল নম্বর লিখুন (01XXXXXXXXX)' : 'Enter real number (01XXXXXXXXX)'
                    }
                    className="w-full h-9 px-3 rounded-lg border border-[#CBD5E1] bg-white font-mono text-xs"
                  />
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-semibold text-[#334155] mb-1">
                  {isBn ? 'গ্রাহকের জন্য নোট (বাংলা)' : 'Customer Note (Bengali)'}
                </label>
                <textarea
                  rows={2}
                  maxLength={320}
                  value={advCfg.noteBn}
                  onChange={(e) => setAdvCfg((p) => ({ ...p, noteBn: e.target.value }))}
                  className="w-full p-2.5 rounded-lg border border-[#CBD5E1]"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#334155] mb-1">
                  {isBn ? 'গ্রাহকের জন্য নোট (ইংরেজি)' : 'Customer Note (English)'}
                </label>
                <textarea
                  rows={2}
                  maxLength={320}
                  value={advCfg.noteEn}
                  onChange={(e) => setAdvCfg((p) => ({ ...p, noteEn: e.target.value }))}
                  className="w-full p-2.5 rounded-lg border border-[#CBD5E1]"
                />
              </div>
            </div>

            <div className="rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 text-[11px] text-amber-900 leading-relaxed">
              <strong>{isBn ? 'নিরাপত্তা ও স্টোরেজ নোট:' : 'Security & Storage Note:'}</strong>{' '}
              {isBn
                ? 'কোনো ফেক নম্বর আগে থেকে দেওয়া হয়নি। নম্বর ফাঁকা থাকলে চেকআউটে কাস্টমার "কল/WhatsApp-এ অগ্রিম ডেলিভারি চার্জ কনফার্ম" অপশন দেখতে পাবে। বর্তমান লাইভ firestore.rules অপরিবর্তিত রাখার জন্য এই সেটিংস ব্রাউজারে সেভ হয় এবং অর্ডারের TrxID নিরাপদে address.instructions-এ সংযুক্ত থাকে; সব ডিভাইসে একসাথে সিঙ্ক করতে চাইলে পরে firestore.rules আপডেট করতে হবে।'
                : 'No fake MFS numbers are prefilled. When numbers are empty, buyers can choose “Confirm advance delivery fee via Call/WhatsApp.” To stay 100% compatible with current live firestore.rules, these preferences save locally in this browser and customer TrxID claims encode safely into order address.instructions. Update firestore.rules later for cross-device sync.'}
            </div>
          </div>
        </div>
      )}

      {/* SECTION 3: STOREFRONT & VISIBILITY */}
      {section === 'storefront' && (
        <div className="bg-white rounded-2xl border border-[#E2E8F0] p-6 space-y-6">
          <div className="space-y-3">
            <div className="pb-2 border-b border-[#F1F5F9]">
              <h3 className="text-sm font-bold text-[#0F172A]">
                {isBn ? 'ঘোষণা বার (Announcement Bar)' : 'Top Announcement Bar'}
              </h3>
              <p className="text-[11px] text-[#64748B] mt-0.5">
                {isBn
                  ? 'স্টোরের একদম উপরে অফার, ডেলিভারি আপডেট বা জরুরি নোটিশ দেখান।'
                  : 'Highlight offers, shipping updates, or notices at the very top of your storefront.'}
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#334155] mb-1">
                {isBn ? 'ঘোষণা বার টেক্সট' : 'Announcement Text'}
              </label>
              <input
                type="text"
                maxLength={220}
                value={settings.announcementText}
                onChange={(e) => onChange((s) => ({ ...s, announcementText: e.target.value }))}
                placeholder={
                  isBn
                    ? 'যেমন: সারা বাংলাদেশে ক্যাশ অন ডেলিভারি সুবিধা · ৭ দিনের সহজ রিটার্ন'
                    : 'e.g. Nationwide Cash on Delivery · Easy 7-day returns'
                }
                className="w-full h-10 px-3 rounded-lg border border-[#CBD5E1] text-sm focus:border-[#1D4ED8] focus:outline-none"
              />
            </div>

            {/* Live Announcement Bar Preview */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px] text-[#64748B]">
                <span className="font-semibold">
                  {isBn ? 'লাইভ প্রিভিউ' : 'Live Preview'}
                </span>
                <span>
                  {settings.showAnnouncementBar !== false
                    ? isBn
                      ? 'স্টোরে দৃশ্যমান'
                      : 'Visible on storefront'
                    : isBn
                      ? 'লুকানো আছে'
                      : 'Hidden on storefront'}
                </span>
              </div>
              {settings.showAnnouncementBar !== false ? (
                <div className="rounded-lg bg-[#131921] text-white text-xs font-medium px-4 py-2 text-center truncate">
                  {settings.announcementText?.trim() ||
                    (isBn ? 'এখানে আপনার ঘোষণার টেক্সট দেখাবে...' : 'Your announcement text will appear here...')}
                </div>
              ) : (
                <div className="rounded-lg border border-dashed border-[#CBD5E1] bg-[#F8FAFC] text-[#94A3B8] text-xs px-4 py-2 text-center">
                  {isBn
                    ? 'ঘোষণা বারটি বর্তমানে বন্ধ রাখা হয়েছে।'
                    : 'Announcement bar is currently turned off.'}
                </div>
              )}
            </div>
          </div>

          <div className="space-y-3 pt-2 border-t border-[#F1F5F9]">
            <h3 className="text-sm font-bold text-[#0F172A]">
              {isBn ? 'হোমপেজ সেকশন দৃশ্যমানতা' : 'Homepage Section Visibility'}
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {[
                {
                  key: 'showAnnouncementBar' as const,
                  checked: settings.showAnnouncementBar !== false,
                  title: isBn ? 'উপরের ঘোষণা বার' : 'Top Announcement Bar',
                  desc: isBn
                    ? 'হেডারের উপরে প্রোমোশনাল বার দেখান।'
                    : 'Display promotional banner above header.',
                  onToggle: (val: boolean) =>
                    onChange((s) => ({ ...s, showAnnouncementBar: val })),
                },
                {
                  key: 'showCouponsOnHomepage' as const,
                  checked: Boolean(settings.showCouponsOnHomepage),
                  title: isBn ? 'ডিসকাউন্ট কুপন সেকশন' : 'Discount Coupons Section',
                  desc: isBn
                    ? 'হোমপেজে সক্রিয় কুপন কার্ডগুলো দেখান।'
                    : 'Showcase active discount coupons on homepage.',
                  onToggle: (val: boolean) =>
                    onChange((s) => ({ ...s, showCouponsOnHomepage: val })),
                },
                {
                  key: 'showBlogOnHomepage' as const,
                  checked: settings.showBlogOnHomepage !== false,
                  title: isBn ? 'ব্লগ ও আপডেট সেকশন' : 'Blog & Updates Section',
                  desc: isBn
                    ? 'হোমপেজে সর্বশেষ ব্লগ পোস্ট ও গাইড দেখান।'
                    : 'Display latest blog posts and guides on homepage.',
                  onToggle: (val: boolean) =>
                    onChange((s) => ({ ...s, showBlogOnHomepage: val })),
                },
              ].map((item) => (
                <label
                  key={item.key}
                  className={`flex items-start gap-3 p-4 rounded-xl border cursor-pointer transition-colors ${
                    item.checked
                      ? 'border-[#BFDBFE] bg-[#EFF6FF]/50'
                      : 'border-[#E2E8F0] bg-white hover:bg-[#F8FAFC]'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={item.checked}
                    onChange={(e) => item.onToggle(e.target.checked)}
                    className="w-4 h-4 mt-0.5 accent-[#1D4ED8]"
                  />
                  <span className="space-y-0.5">
                    <span className="block text-xs font-bold text-[#0F172A]">{item.title}</span>
                    <span className="block text-[11px] text-[#64748B] leading-relaxed">
                      {item.desc}
                    </span>
                  </span>
                </label>
              ))}
            </div>
          </div>

          {/* Quick Jump to Appearance & Content */}
          <div className="space-y-2.5 pt-2 border-t border-[#F1F5F9]">
            <p className="text-xs font-bold text-[#475569]">
              {isBn ? 'অন্যান্য ডিজাইন ও কনটেন্ট কন্ট্রোল' : 'Related Storefront Controls'}
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => onNavigateTab('appearance')}
                className="h-9 px-3.5 rounded-lg border border-[#CBD5E1] bg-white hover:bg-[#F8FAFC] text-xs font-semibold text-[#0F172A] inline-flex items-center gap-1.5"
              >
                <ImagePlus className="w-3.5 h-3.5 text-[#1D4ED8]" />
                <span>{isBn ? 'ব্যানার ও সোশ্যাল লিংক' : 'Banners & Social'}</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigateTab('merchandising')}
                className="h-9 px-3.5 rounded-lg border border-[#CBD5E1] bg-white hover:bg-[#F8FAFC] text-xs font-semibold text-[#0F172A] inline-flex items-center gap-1.5"
              >
                <Layers className="w-3.5 h-3.5 text-[#1D4ED8]" />
                <span>{isBn ? 'কালেকশন ও ডিলস' : 'Collections & Deals'}</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigateTab('coupons')}
                className="h-9 px-3.5 rounded-lg border border-[#CBD5E1] bg-white hover:bg-[#F8FAFC] text-xs font-semibold text-[#0F172A] inline-flex items-center gap-1.5"
              >
                <Tag className="w-3.5 h-3.5 text-[#1D4ED8]" />
                <span>{isBn ? 'কুপন পরিচালনা' : 'Manage Coupons'}</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigateTab('categories')}
                className="h-9 px-3.5 rounded-lg border border-[#CBD5E1] bg-white hover:bg-[#F8FAFC] text-xs font-semibold text-[#0F172A] inline-flex items-center gap-1.5"
              >
                <FolderTree className="w-3.5 h-3.5 text-[#1D4ED8]" />
                <span>{isBn ? 'ক্যাটাগরি সাজান' : 'Manage Categories'}</span>
              </button>
            </div>
          </div>

          {/* Analytics, Flash Sale & Public MFS Numbers */}
          <div className="space-y-4 pt-4 border-t border-[#F1F5F9]">
            <div>
              <h4 className="text-sm font-bold text-[#0F172A]">
                {isBn
                  ? 'অ্যানালিটিক্স, ফ্ল্যাশ সেল ও পাবলিক MFS নম্বর'
                  : 'Analytics, Flash Sale & Public MFS Numbers'}
              </h4>
              <p className="text-xs text-[#64748B]">
                {isBn
                  ? 'এখানে কোনো প্রাইভেট API সিক্রেট রাখবেন না। শুধু পাবলিক আইডি, নম্বর ও অফারের সময় দিন।'
                  : 'Public storefront identifiers only — never enter private API tokens or secrets here.'}
              </p>
            </div>
            <div className="grid sm:grid-cols-2 gap-3 text-xs">
              <label className="space-y-1">
                <span className="font-bold text-[#334155]">Google Analytics 4 ID (G-XXXX)</span>
                <input
                  type="text"
                  value={settings.gaMeasurementId || ''}
                  onChange={(e) => onChange((s) => ({ ...s, gaMeasurementId: e.target.value.toUpperCase() }))}
                  placeholder="G-XXXXXXXXXX"
                  className="w-full h-9 px-3 rounded-lg border border-[#CBD5E1] font-mono"
                />
              </label>
              <label className="space-y-1">
                <span className="font-bold text-[#334155]">Meta (Facebook) Pixel ID</span>
                <input
                  type="text"
                  value={settings.metaPixelId || ''}
                  onChange={(e) => onChange((s) => ({ ...s, metaPixelId: e.target.value.replace(/[^0-9]/g, '') }))}
                  placeholder="123456789012345"
                  className="w-full h-9 px-3 rounded-lg border border-[#CBD5E1] font-mono"
                />
              </label>
              <label className="space-y-1">
                <span className="font-bold text-[#334155]">{isBn ? 'bKash পাবলিক নম্বর' : 'bKash Public Number'}</span>
                <input
                  type="text"
                  value={settings.bkashNumber || ''}
                  onChange={(e) => onChange((s) => ({ ...s, bkashNumber: e.target.value }))}
                  placeholder="01XXXXXXXXX"
                  className="w-full h-9 px-3 rounded-lg border border-[#CBD5E1]"
                />
              </label>
              <label className="space-y-1">
                <span className="font-bold text-[#334155]">{isBn ? 'Nagad পাবলিক নম্বর' : 'Nagad Public Number'}</span>
                <input
                  type="text"
                  value={settings.nagadNumber || ''}
                  onChange={(e) => onChange((s) => ({ ...s, nagadNumber: e.target.value }))}
                  placeholder="01XXXXXXXXX"
                  className="w-full h-9 px-3 rounded-lg border border-[#CBD5E1]"
                />
              </label>
              <label className="space-y-1">
                <span className="font-bold text-[#334155]">{isBn ? 'Rocket পাবলিক নম্বর' : 'Rocket Public Number'}</span>
                <input
                  type="text"
                  value={settings.rocketNumber || ''}
                  onChange={(e) => onChange((s) => ({ ...s, rocketNumber: e.target.value }))}
                  placeholder="01XXXXXXXXX"
                  className="w-full h-9 px-3 rounded-lg border border-[#CBD5E1]"
                />
              </label>
              <label className="space-y-1">
                <span className="font-bold text-[#334155]">
                  {isBn ? 'ফ্ল্যাশ সেল শেষ হওয়ার সময় (ঐচ্ছিক)' : 'Flash Sale End Time (optional)'}
                </span>
                <input
                  type="datetime-local"
                  value={toLocalDatetimeInputValue(settings.flashSaleEndAt)}
                  onChange={(e) =>
                    onChange((s) => ({
                      ...s,
                      flashSaleEndAt: parseLocalDatetimeToIso(e.target.value),
                    }))
                  }
                  className="w-full h-9 px-3 rounded-lg border border-[#CBD5E1]"
                />
              </label>
              <label className="space-y-1">
                <span className="font-bold text-[#334155]">{isBn ? 'ফ্ল্যাশ সেল শিরোনাম (বাংলা)' : 'Flash Sale Title (Bangla)'}</span>
                <input
                  type="text"
                  value={settings.flashSaleTitleBn || ''}
                  onChange={(e) => onChange((s) => ({ ...s, flashSaleTitleBn: e.target.value }))}
                  placeholder="ফ্ল্যাশ সেল চলছে!"
                  className="w-full h-9 px-3 rounded-lg border border-[#CBD5E1]"
                />
              </label>
              <label className="space-y-1">
                <span className="font-bold text-[#334155]">{isBn ? 'ফ্ল্যাশ সেল শিরোনাম (EN)' : 'Flash Sale Title (EN)'}</span>
                <input
                  type="text"
                  value={settings.flashSaleTitle || ''}
                  onChange={(e) => onChange((s) => ({ ...s, flashSaleTitle: e.target.value }))}
                  placeholder="Flash Sale Live!"
                  className="w-full h-9 px-3 rounded-lg border border-[#CBD5E1]"
                />
              </label>
            </div>
          </div>
        </div>
      )}

      {/* SECTION 4: SYSTEM & BACKUP */}
      {section === 'system' && (
        <div className="space-y-5">
          <div className="bg-white rounded-2xl border border-[#E2E8F0] p-6 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3 pb-2 border-b border-[#F1F5F9]">
              <div>
                <h3 className="text-sm font-bold text-[#0F172A]">
                  {isBn
                    ? 'পেমেন্ট ও প্রোডাকশন ফিচার ফ্ল্যাগ (রিড-অনলি)'
                    : 'Payment & Checkout Readiness Flags (Read-Only)'}
                </h3>
                <p className="text-[11px] text-[#64748B] mt-0.5">
                  {isBn
                    ? 'নিরাপত্তার স্বার্থে এই ফ্ল্যাগগুলো সার্ভার কনফিগারেশন থেকে নিয়ন্ত্রিত হয়।'
                    : 'These safety flags are controlled server-side to protect live checkout and order workflows.'}
                </p>
              </div>
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>{isBn ? 'সুরক্ষিত মোড সক্রিয়' : 'Safe Defaults Active'}</span>
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
              {[
                {
                  label: isBn ? 'ক্যাশ অন ডেলিভারি (COD)' : 'Cash on Delivery (COD)',
                  value:
                    settings.codEnabled !== false
                      ? isBn
                        ? 'সক্রিয়'
                        : 'Enabled'
                      : isBn
                        ? 'বন্ধ'
                        : 'Disabled',
                  ok: settings.codEnabled !== false,
                },
                {
                  label: isBn ? 'অগ্রিম ডেলিভারি চার্জ (ঐচ্ছিক)' : 'Advance Delivery Charge (Optional)',
                  value: advCfg.enabled
                    ? isBn
                      ? 'চালু (ম্যানুয়াল TrxID)'
                      : 'Enabled (Manual TrxID)'
                    : isBn
                      ? 'বন্ধ (৳০ অগ্রিম)'
                      : 'Disabled (Pay ৳0 now)',
                  ok: true,
                },
                {
                  label: isBn ? 'অনলাইন পেমেন্ট গেটওয়ে' : 'Online Payment Gateway',
                  value: DEFAULT_FEATURE_FLAGS.onlinePaymentEnabled
                    ? 'Enabled'
                    : isBn
                      ? 'বন্ধ'
                      : 'Disabled',
                  ok: !DEFAULT_FEATURE_FLAGS.onlinePaymentEnabled,
                },
                {
                  label: isBn ? 'সিকিউর চেকআউট v2' : 'Secure Checkout v2',
                  value: DEFAULT_FEATURE_FLAGS.secureCheckoutEnabled
                    ? 'Enabled'
                    : isBn
                      ? 'অফ (ডিফল্ট সেফ)'
                      : 'Off (Default Safe)',
                  ok: true,
                },
                {
                  label: isBn ? 'ইনভেন্টরি রিজার্ভেশন' : 'Inventory Reservation',
                  value: DEFAULT_FEATURE_FLAGS.inventoryReservationEnabled
                    ? 'Enabled'
                    : isBn
                      ? 'অফ (ডিফল্ট সেফ)'
                      : 'Off (Default Safe)',
                  ok: true,
                },
                {
                  label: isBn ? 'অটো সাপ্লায়ার সাবমিট' : 'Auto Supplier Submit',
                  value: DEFAULT_FEATURE_FLAGS.autoSupplierSubmissionEnabled
                    ? 'Enabled'
                    : isBn
                      ? 'লক করা (ম্যানুয়াল)'
                      : 'Locked Off',
                  ok: !DEFAULT_FEATURE_FLAGS.autoSupplierSubmissionEnabled,
                },
              ].map((row) => (
                <div
                  key={row.label}
                  className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-2"
                >
                  <span className="text-[#475569]">{row.label}</span>
                  <span
                    className={`font-bold whitespace-nowrap ${
                      row.ok ? 'text-emerald-700' : 'text-amber-700'
                    }`}
                  >
                    {row.value}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Read-only Cloudflare R2 Direct Media Storage Status */}
          <div className="bg-white rounded-2xl border border-[#E2E8F0] p-6 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3 pb-2 border-b border-[#F1F5F9]">
              <div>
                <h3 className="text-sm font-bold text-[#0F172A] flex items-center gap-2">
                  <HardDrive className="w-4 h-4 text-[#1D4ED8]" />
                  <span>
                    {isBn
                      ? 'Cloudflare R2 মিডিয়া স্টোরেজ স্ট্যাটাস (রিড-অনলি)'
                      : 'Cloudflare R2 Media Storage Status (Read-Only)'}
                  </span>
                </h3>
                <p className="text-[11px] text-[#64748B] mt-0.5">
                  {isBn
                    ? 'গ্যালারি বা গুগল ড্রাইভ থেকে সরাসরি ইমেজ, MP4 ভিডিও ও PDF আপলোডের সার্ভার কনফিগারেশন অবস্থা।'
                    : 'Live server check for direct image, MP4 video, and PDF uploads to Cloudflare R2.'}
                </p>
              </div>
              <button
                type="button"
                disabled={r2Loading}
                onClick={() => void fetchR2Status()}
                className="h-8 px-3 rounded-lg border border-[#CBD5E1] bg-white hover:bg-[#F8FAFC] text-xs font-semibold text-[#334155] inline-flex items-center gap-1.5 disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${r2Loading ? 'animate-spin' : ''}`} />
                <span>{isBn ? 'রিফ্রেশ' : 'Refresh'}</span>
              </button>
            </div>

            {r2Loading && !r2Status ? (
              <div className="flex items-center gap-2 text-xs text-[#64748B] py-2">
                <Loader2 className="w-4 h-4 animate-spin text-[#1D4ED8]" />
                <span>{isBn ? 'সার্ভার স্ট্যাটাস যাচাই হচ্ছে...' : 'Checking server status...'}</span>
              </div>
            ) : r2Error ? (
              <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
                {isBn
                  ? `স্ট্যাটাস যাচাই করা যায়নি (${r2Error})। আবার রিফ্রেশ করে চেষ্টা করুন।`
                  : `Could not reach status endpoint (${r2Error}). Click Refresh to retry.`}
              </div>
            ) : r2Status ? (
              <div className="space-y-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3">
                  <span className="font-semibold text-[#334155]">
                    {isBn ? 'সরাসরি আপলোড অবস্থা' : 'Direct Upload Connection'}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border font-bold ${
                      r2Status.configured
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                        : 'bg-amber-50 border-amber-200 text-amber-800'
                    }`}
                  >
                    {r2Status.configured ? (
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    ) : (
                      <AlertCircle className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {r2Status.configured
                        ? isBn
                          ? 'কনফিগার করা আছে (R2 চালু)'
                          : 'Configured (R2 Active)'
                        : isBn
                          ? 'কনফিগার করা বাকি'
                          : 'Not Configured'}
                    </span>
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {[
                    {
                      label: isBn ? 'সর্বোচ্চ ইমেজ সাইজ' : 'Max Image Size',
                      val: formatMb(r2Status.maxBytes?.image, 10),
                    },
                    {
                      label: isBn ? 'সর্বোচ্চ ভিডিও (MP4/WebM/MOV)' : 'Max Video (MP4/WebM/MOV)',
                      val: formatMb(r2Status.maxBytes?.video, 100),
                    },
                    {
                      label: isBn ? 'সর্বোচ্চ PDF সাইজ' : 'Max PDF Size',
                      val: formatMb(r2Status.maxBytes?.pdf, 25),
                    },
                  ].map((item) => (
                    <div
                      key={item.label}
                      className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 flex items-center justify-between gap-2"
                    >
                      <span className="text-[#475569]">{item.label}</span>
                      <span className="font-bold text-[#0F172A] tabular-nums">{item.val}</span>
                    </div>
                  ))}
                </div>

                {!r2Status.configured &&
                  Array.isArray(r2Status.missingEnvVars) &&
                  r2Status.missingEnvVars.length > 0 && (
                    <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3 space-y-1.5 text-[11px] text-amber-900">
                      <p className="font-bold">
                        {isBn
                          ? 'সার্ভার এনভায়রনমেন্ট ভেরিয়েবল (শুধু নাম, রিড-অনলি) যেগুলো সেট করতে হবে:'
                          : 'Missing server environment variables (read-only names — set in hosting dashboard):'}
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {r2Status.missingEnvVars.map((envName) => (
                          <code
                            key={envName}
                            className="px-2 py-0.5 rounded bg-white border border-amber-300 font-mono text-[11px] text-amber-950"
                          >
                            {envName}
                          </code>
                        ))}
                      </div>
                    </div>
                  )}
              </div>
            ) : null}
          </div>

          <div className="bg-white rounded-2xl border border-[#E2E8F0] p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-[#0F172A]">
                  {isBn ? 'ব্যাকআপ ও দ্রুত জাম্প' : 'Settings Backup & Quick Jump'}
                </h3>
                <p className="text-[11px] text-[#64748B] mt-0.5">
                  {isBn
                    ? 'বর্তমান স্টোর সেটিংস JSON ফাইল হিসেবে সংরক্ষণ করুন বা অন্য সেকশনে যান।'
                    : 'Download a snapshot of your current store settings or jump directly to admin tools.'}
                </p>
              </div>
              <button
                type="button"
                onClick={handleExportSettingsBackup}
                className="h-9 px-4 rounded-lg border border-[#CBD5E1] bg-white hover:bg-[#F8FAFC] text-xs font-bold text-[#0F172A] inline-flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5 text-[#1D4ED8]" />
                <span>{isBn ? 'সেটিংস JSON ব্যাকআপ' : 'Export Settings JSON Backup'}</span>
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5 pt-2 border-t border-[#F1F5F9]">
              {[
                { id: 'products' as const, label: isBn ? 'পণ্য তালিকা' : 'Products', icon: Package },
                { id: 'ai-assistant' as const, label: isBn ? 'AI অ্যাসিস্ট্যান্ট' : 'AI Assistant', icon: Bot },
                { id: 'supplier' as const, label: isBn ? 'সাপ্লায়ার' : 'Suppliers', icon: Truck },
                { id: 'categories' as const, label: isBn ? 'ক্যাটাগরি' : 'Categories', icon: FolderTree },
                { id: 'appearance' as const, label: isBn ? 'ব্যানার ও সোশ্যাল' : 'Banners & Social', icon: ImagePlus },
                { id: 'coupons' as const, label: isBn ? 'কুপন' : 'Coupons', icon: Tag },
                { id: 'migration' as const, label: isBn ? 'মাইগ্রেশন' : 'Migration', icon: Database },
              ].map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => onNavigateTab(id)}
                  className="h-11 px-3.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] hover:bg-white hover:border-[#CBD5E1] text-xs font-semibold text-[#0F172A] flex items-center justify-between gap-2 transition-colors"
                >
                  <span className="inline-flex items-center gap-2">
                    <Icon className="w-4 h-4 text-[#1D4ED8]" />
                    <span>{label}</span>
                  </span>
                  <ExternalLink className="w-3.5 h-3.5 text-[#94A3B8]" />
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </form>
  );
};
