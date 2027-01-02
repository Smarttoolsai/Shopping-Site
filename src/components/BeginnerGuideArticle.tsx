import React, { useState } from 'react';
import {
  ArrowRight,
  Banknote,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  FileDown,
  Globe,
  Headphones,
  Heart,
  HelpCircle,
  Layers,
  Laptop,
  Lock,
  Mail,
  MapPin,
  MessageCircle,
  Moon,
  PackageCheck,
  PhoneCall,
  RotateCcw,
  Search,
  ShieldCheck,
  ShoppingBag,
  ShoppingCart,
  Sparkles,
  Star,
  Store,
  Tag,
  Truck,
  UserPlus,
  Video,
  AlertTriangle,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { BEGINNER_GUIDE_IMAGES } from '../config/builtInBlogPosts';
import { buildWhatsAppUrl, SITE_CONFIG } from '../config/siteConfig';

const TOC_ITEMS = [
  { id: 'sec-what-is', label: '১. BazarMart BD কী?' },
  { id: 'sec-categories', label: '২. কী কী পণ্য পাবেন? (৫০টি ক্যাটাগরি)' },
  { id: 'sec-account', label: '৩. অ্যাকাউন্ট তৈরি ও লগইন' },
  { id: 'sec-browse', label: '৪. পণ্য খোঁজা ও স্মার্ট ফিচার' },
  { id: 'sec-order', label: '৫. ধাপে ধাপে অর্ডার করার নিয়ম' },
  { id: 'sec-tracking', label: '৬. অর্ডার ট্র্যাকিং ও PDF রসিদ' },
  { id: 'sec-delivery', label: '৭. ডেলিভারি, আনবক্সিং ও রিটার্ন' },
  { id: 'sec-support', label: '৮. রিভিউ, Q&A ও সাপোর্ট' },
  { id: 'sec-safety', label: '৯. নতুন ক্রেতাদের নিরাপত্তা টিপস' },
  { id: 'sec-faq', label: '১০. সাধারণ প্রশ্নোত্তর (FAQ)' },
];

const FAQ_ITEMS = [
  {
    q: 'BazarMart BD-তে অর্ডার করতে কি অগ্রিম টাকা দিতে হয়?',
    a: 'না। আমাদের সাধারণ ফিজিক্যাল পণ্যের অর্ডারে কোনো অগ্রিম টাকা দিতে হয় না। পণ্য হাতে পেয়ে যাচাই করার পর পুরো টাকা ক্যাশ অন ডেলিভারিতে (COD) পরিশোধ করতে পারবেন।',
  },
  {
    q: 'অ্যাকাউন্ট না খুলেও কি অর্ডার করা যাবে?',
    a: 'হ্যাঁ, গেস্ট হিসেবে সরাসরি অর্ডার করা সম্ভব। তবে অ্যাকাউন্ট তৈরি করলে ঠিকানা সেভ রাখা, আগের সব অর্ডার দেখা, রিভিউ দেওয়া ও PDF রসিদ সহজে বের করার সুবিধা পাবেন।',
  },
  {
    q: 'পাসওয়ার্ড তৈরির নিয়ম কী?',
    a: 'নিরাপত্তার জন্য পাসওয়ার্ডটি অবশ্যই কমপক্ষে ৮ অক্ষরের হতে হবে এবং এতে অন্তত ১টি ইংরেজি অক্ষর (A–Z বা a–z) ও ১টি সংখ্যা (0–9) থাকতে হবে। Sign Up-এর সময় Confirm Password ঘরে একই পাসওয়ার্ড পুনরায় লিখতে হবে।',
  },
  {
    q: 'ই-বুকস ও ডিজিটাল প্রোডাক্টস ক্যাটাগরিতে কী থাকে?',
    a: 'ই-বুকস ও ডিজিটাল বই সেকশনে (Amazon KDP স্টাইল) আপনি প্রথম কিছু পেজ ফ্রি প্রিভিউ পড়তে পারেন, যত পেজ পড়বেন তত টাকা দিতে পারেন অথবা একবারে পুরো বই কিনতে পারেন। ডিজিটাল প্রোডাক্টস সেকশনে সফটওয়্যার লাইসেন্স, ক্যানভা/ডিজাইন টেমপ্লেট, প্ল্যানার, অনলাইন কোর্স ও ভাউচার থাকে।',
  },
  {
    q: 'ঢাকার ভেতরে ও বাইরে ডেলিভারি কীভাবে হয়?',
    a: 'আমরা ঢাকার ভেতরে এবং ঢাকার বাইরে সারা বাংলাদেশের ৬৪ জেলায় কুরিয়ারের মাধ্যমে ডেলিভারি করি। Checkout পেজে আপনার জেলা ও এলাকা নির্বাচন করলেই ডেলিভারি চার্জ ও মোট বিল পরিষ্কারভাবে দেখাবে।',
  },
  {
    q: 'অর্ডার করার পর কীভাবে ট্র্যাক করব?',
    a: 'উপরের বা ফুটারের "Track Order" পেজে গিয়ে আপনার অর্ডার নম্বর (Order Number) ও মোবাইল নম্বর দিলেই অর্ডারের বর্তমান অবস্থা দেখতে পাবেন।',
  },
  {
    q: 'পণ্য ক্ষতিগ্রস্ত বা ভুল এলে কী করব?',
    a: 'পণ্য হাতে পাওয়ার পর ৭ দিনের মধ্যে আমাদের রিটার্ন বা রিপ্লেসমেন্ট নীতির আওতায় যোগাযোগ করতে পারবেন। দ্রুত সমাধানের জন্য পার্সেল খোলার সময় একটি ছোট আনবক্সিং ভিডিও করে রাখুন।',
  },
  {
    q: 'জরুরি প্রয়োজনে কীভাবে সাপোর্ট পাব?',
    a: 'সরাসরি ফোন কল, WhatsApp মেসেজ অথবা Contact Us পেজ ও ইমেইলের মাধ্যমে আমাদের সাপোর্ট টিমের সাথে যোগাযোগ করতে পারবেন।',
  },
];

const CATEGORY_GROUPS = [
  {
    title: 'ফ্যাশন, পোশাক ও জুতা',
    items: 'উইন্টার ফ্যাশন, মেন্স, ওমেন্স, কিডস, কাপল ও ফ্যামিলি কম্বো, মডেস্ট ও ইসলামিক পোশাক, জুতা ও লেডিস ব্যাগ',
    to: '/category/winter-collection',
    accent: 'from-sky-500/15 to-blue-600/10 border-sky-200 dark:border-sky-800/60',
    iconColor: 'text-sky-600 dark:text-sky-400',
  },
  {
    title: 'বিউটি, কসমেটিকস ও অর্নামেন্টস',
    items: 'মেকআপ ও কসমেটিকস, স্কিনকেয়ার ও পার্সোনাল কেয়ার, পারফিউম ও আতর, অর্নামেন্টস ও জুয়েলারি, ঘড়ি ও সানগ্লাস',
    to: '/category/makeup-cosmetics',
    accent: 'from-rose-500/15 to-pink-500/10 border-rose-200 dark:border-rose-800/60',
    iconColor: 'text-rose-600 dark:text-rose-400',
  },
  {
    title: 'টেক, মোবাইল, টিভি ও গেমিং',
    items: 'মোবাইল ও ট্যাবলেট, টিভি ও হোম এন্টারটেইনমেন্ট, কম্পিউটার ও অফিস টেক, ক্যামেরা ও ড্রোন, ভিডিও গেমস ও কনসোল',
    to: '/category/electronics',
    accent: 'from-indigo-500/15 to-violet-500/10 border-indigo-200 dark:border-indigo-800/60',
    iconColor: 'text-indigo-600 dark:text-indigo-400',
  },
  {
    title: 'ঘর, অ্যাপ্লায়েন্স ও গ্রোসারি',
    items: 'কমফোর্টার ও বেডিং, উইন্টার ও বড় হোম অ্যাপ্লায়েন্স (এসি, ফ্রিজ, ওয়াশিং), কিচেন, গার্ডেন, অর্গানিক ফুড ও দৈনন্দিন গ্রোসারি',
    to: '/category/major-home-appliances',
    accent: 'from-emerald-500/15 to-teal-500/10 border-emerald-200 dark:border-emerald-800/60',
    iconColor: 'text-emerald-600 dark:text-emerald-400',
  },
  {
    title: 'ই-বুকস ও ডিজিটাল প্রোডাক্টস',
    items: 'KDP-স্টাইল পিডিএফ/ইপাব ই-বুকস, অডিওবুক, সফটওয়্যার লাইসেন্স, ক্যানভা টেমপ্লেট, প্ল্যানার, অনলাইন কোর্স ও গিফট কার্ড',
    to: '/category/ebooks-digital-books',
    accent: 'from-amber-500/20 to-orange-500/10 border-amber-300 dark:border-amber-700/70',
    iconColor: 'text-amber-600 dark:text-amber-400',
  },
  {
    title: 'শখ, বিবাহ, অটো ও হস্তশিল্প',
    items: 'বিবাহ, পার্টি ও ইভেন্ট ডেকোর, মিউজিক্যাল ইন্সট্রুমেন্ট ও স্টুডিও, হস্তশিল্প ও আর্ট, ইন্ডাস্ট্রিয়াল সাপ্লাই, গাড়ি-বাইক, টুলস ও পেট কেয়ার',
    to: '/categories',
    accent: 'from-cyan-500/15 to-slate-500/10 border-cyan-200 dark:border-cyan-800/60',
    iconColor: 'text-cyan-700 dark:text-cyan-400',
  },
];

/** Clean Inline Vector Illustration: Platform Ecosystem */
const EcosystemDiagram: React.FC = () => (
  <div className="rounded-2xl border border-[#D5D9D9] bg-[#F8FAFC] p-5 sm:p-6">
    <p className="text-xs font-extrabold uppercase tracking-wider text-[#007185] text-center mb-4">
      ডায়াগ্রাম ১: BazarMart BD ইকোসিস্টেম — এক প্ল্যাটফর্মে সবকিছু
    </p>
    <svg
      viewBox="0 0 760 220"
      className="w-full h-auto max-w-[740px] mx-auto"
      role="img"
      aria-label="BazarMart BD ecosystem diagram showing Physical Products, eBooks, and Digital Products connected to Cash on Delivery, Tracking and Support"
    >
      <defs>
        <linearGradient id="bmHubGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#0B2545" />
          <stop offset="100%" stopColor="#007185" />
        </linearGradient>
      </defs>

      {/* Connector lines */}
      <path d="M185 52 C245 52, 245 110, 290 110" stroke="#007185" strokeWidth="2.5" strokeDasharray="5 4" fill="none" />
      <path d="M185 110 L290 110" stroke="#007185" strokeWidth="2.5" fill="none" />
      <path d="M185 168 C245 168, 245 110, 290 110" stroke="#007185" strokeWidth="2.5" strokeDasharray="5 4" fill="none" />
      <path d="M470 110 L555 55" stroke="#FF9900" strokeWidth="2.5" strokeDasharray="5 4" fill="none" />
      <path d="M470 110 L555 110" stroke="#FF9900" strokeWidth="2.5" fill="none" />
      <path d="M470 110 L555 165" stroke="#FF9900" strokeWidth="2.5" strokeDasharray="5 4" fill="none" />

      {/* Left Column: Product Pillars */}
      <rect x="20" y="26" width="165" height="52" rx="12" fill="#EFF6FF" stroke="#3B82F6" strokeWidth="1.5" />
      <text x="102" y="49" textAnchor="middle" fill="#0F172A" fontSize="13" fontWeight="700">ফিজিক্যাল প্রোডাক্ট</text>
      <text x="102" y="66" textAnchor="middle" fill="#475569" fontSize="11">ফ্যাশন, টেক, ঘর, গ্রোসারি</text>

      <rect x="20" y="84" width="165" height="52" rx="12" fill="#FEF3C7" stroke="#F59E0B" strokeWidth="1.5" />
      <text x="102" y="107" textAnchor="middle" fill="#0F172A" fontSize="13" fontWeight="700">ই-বুকস (KDP স্টাইল)</text>
      <text x="102" y="124" textAnchor="middle" fill="#475569" fontSize="11">PDF, EPUB ও অডিওবুক</text>

      <rect x="20" y="142" width="165" height="52" rx="12" fill="#ECFDF5" stroke="#10B981" strokeWidth="1.5" />
      <text x="102" y="165" textAnchor="middle" fill="#0F172A" fontSize="13" fontWeight="700">ডিজিটাল প্রোডাক্টস</text>
      <text x="102" y="182" textAnchor="middle" fill="#475569" fontSize="11">সফটওয়্যার, টেমপ্লেট, কোর্স</text>

      {/* Center Hub */}
      <rect x="290" y="62" width="180" height="96" rx="18" fill="url(#bmHubGrad)" />
      <text x="380" y="99" textAnchor="middle" fill="#FFD814" fontSize="16" fontWeight="800">BazarMart BD</text>
      <text x="380" y="120" textAnchor="middle" fill="#FFFFFF" fontSize="12" fontWeight="600">৫০টি ক্যাটাগরি</text>
      <text x="380" y="139" textAnchor="middle" fill="#CBD5E1" fontSize="11">বাংলা ও English • Mobile Ready</text>

      {/* Right Column: Buyer Benefits */}
      <rect x="555" y="29" width="185" height="48" rx="12" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1.5" />
      <text x="647" y="50" textAnchor="middle" fill="#0F172A" fontSize="12.5" fontWeight="700">৳০ অগ্রিম • Full COD</text>
      <text x="647" y="66" textAnchor="middle" fill="#64748B" fontSize="10.5">পণ্য হাতে পেয়ে টাকা দিন</text>

      <rect x="555" y="86" width="185" height="48" rx="12" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1.5" />
      <text x="647" y="107" textAnchor="middle" fill="#0F172A" fontSize="12.5" fontWeight="700">লাইভ ট্র্যাকিং ও PDF</text>
      <text x="647" y="123" textAnchor="middle" fill="#64748B" fontSize="10.5">রিয়েল-টাইম অর্ডার আপডেট</text>

      <rect x="555" y="143" width="185" height="48" rx="12" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1.5" />
      <text x="647" y="164" textAnchor="middle" fill="#0F172A" fontSize="12.5" fontWeight="700">৭ দিনের রিটার্ন ও সাপোর্ট</text>
      <text x="647" y="180" textAnchor="middle" fill="#64748B" fontSize="10.5">কল, WhatsApp ও ইমেইল</text>
    </svg>
  </div>
);

/** Clean Inline Vector Illustration: 5-Step Order Journey */
const OrderJourneyDiagram: React.FC = () => {
  const steps = [
    { num: '০১', title: 'পণ্য বাছাই', sub: 'সার্চ ও ভ্যারিয়েন্ট', color: '#2563EB' },
    { num: '০২', title: 'কার্টে যোগ', sub: 'পরিমাণ ও কুপন', color: '#007185' },
    { num: '০৩', title: 'ঠিকানা দিন', sub: 'জেলা ও মোবাইল', color: '#7C3AED' },
    { num: '০৪', title: 'অর্ডার কনফার্ম', sub: 'অর্ডার নম্বর ও রসিদ', color: '#D97706' },
    { num: '০৫', title: 'COD ডেলিভারি', sub: 'হাতে পেয়ে পেমেন্ট', color: '#059669' },
  ];
  return (
    <div className="rounded-2xl border border-[#D5D9D9] bg-[#F8FAFC] p-5 sm:p-6">
      <p className="text-xs font-extrabold uppercase tracking-wider text-[#007185] text-center mb-5">
        ডায়াগ্রাম ২: ৫টি সহজ ধাপে অর্ডার জার্নি
      </p>
      <div className="grid grid-cols-1 sm:grid-cols-5 gap-3">
        {steps.map((s, idx) => (
          <div key={s.num} className="relative flex flex-col items-center text-center">
            <div
              className="w-12 h-12 rounded-2xl text-white font-extrabold text-sm flex items-center justify-center shadow-sm mb-2.5"
              style={{ backgroundColor: s.color }}
            >
              {s.num}
            </div>
            <p className="text-sm font-extrabold text-[#0F1111]">{s.title}</p>
            <p className="text-xs text-[#4B5563] mt-0.5">{s.sub}</p>
            {idx < steps.length - 1 && (
              <ArrowRight className="hidden sm:block w-4 h-4 text-[#94A3B8] absolute top-4 -right-3.5" />
            )}
          </div>
        ))}
      </div>
    </div>
  );
};

export const BeginnerGuideArticle: React.FC = () => {
  const { navigate } = useStore();
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const waHelpUrl = buildWhatsAppUrl('হ্যালো BazarMart BD, আমি একজন নতুন ক্রেতা। অর্ডার বা সাইট ব্যবহারের ব্যাপারে সাহায্য চাই।');

  const scrollTo = (id: string) => {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="space-y-10 text-[#1F2937]">
      {/* Highlight Metrics Bar */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { icon: Layers, value: '৫০টি', label: 'সাজানো ক্যাটাগরি', sub: 'ই-বুকস ও ডিজিটালসহ' },
          { icon: Banknote, value: '৳০ অগ্রিম', label: 'Full Cash on Delivery', sub: 'হাতে পেয়ে টাকা দিন' },
          { icon: Truck, value: '৬৪ জেলা', label: 'সারা দেশে ডেলিভারি', sub: 'ঢাকা ও ঢাকার বাইরে' },
          { icon: RotateCcw, value: '৭ দিন', label: 'রিটার্ন / রিপ্লেসমেন্ট', sub: 'ত্রুটি বা ভুল পণ্যে' },
        ].map((item) => (
          <div
            key={item.label}
            className="rounded-2xl border border-[#D5D9D9] bg-[#F8FAFC] p-4 flex items-start gap-3"
          >
            <div className="w-10 h-10 rounded-xl bg-[#EFF6FF] text-[#007185] flex items-center justify-center shrink-0">
              <item.icon className="w-5 h-5" />
            </div>
            <div>
              <p className="text-lg font-extrabold text-[#0F1111] leading-tight">{item.value}</p>
              <p className="text-xs font-bold text-[#374151] mt-0.5">{item.label}</p>
              <p className="text-[11px] text-[#6B7280]">{item.sub}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Table of Contents */}
      <nav
        aria-label="গাইডের সূচিপত্র"
        className="rounded-2xl border border-[#F3A847]/60 dark:border-amber-500/40 bg-[#FFFBEB] dark:bg-slate-800/80 p-5 sm:p-6 space-y-3"
      >
        <div className="flex items-center gap-2 text-[#92400E] dark:text-amber-300 font-extrabold text-sm">
          <BookOpen className="w-4 h-4" />
          <span>এই সম্পূর্ণ গাইডে যা যা শিখবেন (দ্রুত ক্লিক করে যান)</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {TOC_ITEMS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => scrollTo(item.id)}
              className="text-left text-xs sm:text-sm font-semibold text-[#1F2937] dark:text-slate-100 hover:text-[#007185] dark:hover:text-[#FFD814] hover:bg-white/80 dark:hover:bg-slate-700/70 rounded-lg px-3 py-2 transition-colors flex items-center gap-2 cursor-pointer"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-[#FF9900] shrink-0" />
              <span>{item.label}</span>
            </button>
          ))}
        </div>
      </nav>

      {/* Section 1: What is BazarMart BD */}
      <section id="sec-what-is" className="scroll-mt-24 space-y-4">
        <div className="flex items-center gap-2.5">
          <span className="w-9 h-9 rounded-xl bg-[#131921] text-[#FFD814] flex items-center justify-center shrink-0">
            <Store className="w-5 h-5" />
          </span>
          <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[#0F1111]">
            ১. BazarMart BD কী এবং এটি আসলে কেমন ওয়েবসাইট?
          </h2>
        </div>
        <p className="text-[15px] sm:text-base leading-[1.85]">
          <strong>BazarMart BD</strong> হলো বাংলাদেশের ক্রেতাদের জন্য তৈরি একটি আধুনিক, পরিচ্ছন্ন এবং দ্রুতগতির
          অনলাইন শপিং প্ল্যাটফর্ম। আপনি হয়তো দারাজ, অ্যামাজন বা ইবে-এর মতো বড় মার্কেটপ্লেসে অভ্যস্ত — আমাদের
          লক্ষ্যও ঠিক তেমনই এক ছাদের নিচে সব প্রয়োজনীয় ফিজিক্যাল পণ্যের পাশাপাশি <strong>ই-বুকস (KDP স্টাইল)</strong> এবং{' '}
          <strong>ডিজিটাল প্রোডাক্টস</strong> সহজ বাংলা ও ইংরেজিতে উপস্থাপন করা।
        </p>
        <p className="text-[15px] sm:text-base leading-[1.85]">
          অনেক সাইটে জটিল ডিজাইন বা লুকানো চার্জ থাকায় নতুন ক্রেতারা বিভ্রান্ত হন। কিন্তু BazarMart BD-তে
          ডেলিভারি চার্জ, পণ্যের বৈশিষ্ট্য, রিটার্ন নীতি এবং অর্ডার স্ট্যাটাস — সবকিছু একদম পরিষ্কারভাবে সামনে দেখানো
          হয়। ফলে স্মার্টফোন বা কম্পিউটার, যেখান থেকেই ব্রাউজ করুন না কেন, খুব সহজে নিরাপদে কেনাকাটা করতে পারবেন।
        </p>
        <EcosystemDiagram />
      </section>

      {/* Section 2: 50 Categories */}
      <section id="sec-categories" className="scroll-mt-24 space-y-4">
        <div className="flex items-center gap-2.5">
          <span className="w-9 h-9 rounded-xl bg-[#007185] text-white flex items-center justify-center shrink-0">
            <ShoppingBag className="w-5 h-5" />
          </span>
          <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[#0F1111]">
            ২. এখানে কী কী ধরনের পণ্য পাবেন? (মোট ৫০টি ক্যাটাগরি)
          </h2>
        </div>
        <p className="text-[15px] sm:text-base leading-[1.85]">
          বিশ্বের বড় ই-কমার্স সাইটগুলোর (Amazon, Daraz ও eBay) সাথে মিল রেখে BazarMart BD-তে এখন পূর্ণ{' '}
          <strong>৫০টি আলাদা বিভাগ</strong> সাজানো রয়েছে। নতুন যুক্ত হওয়া <strong>বিবাহ, পার্টি ও ইভেন্ট ডেকোর</strong>,{' '}
          <strong>ই-বুকস ও ডিজিটাল বই (Amazon KDP Reader — ফ্রি প্রিভিউ, পেজ প্রতি পড়া ও একবারে কেনা)</strong> এবং{' '}
          <strong>ডিজিটাল প্রোডাক্টস</strong> বিভাগের মাধ্যমে শুধু ফিজিক্যাল জিনিসই নয়, শেখা ও কাজের ডিজিটাল রিসোর্সও
          এখানে খুঁজে পাওয়া যাবে:
        </p>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {CATEGORY_GROUPS.map((group) => (
            <button
              key={group.title}
              type="button"
              onClick={() => navigate(group.to)}
              className={`text-left rounded-2xl border bg-gradient-to-br p-4 hover:shadow-md transition-all group cursor-pointer ${group.accent}`}
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className={`text-sm sm:text-[15px] font-extrabold ${group.iconColor}`}>{group.title}</h3>
                <ArrowRight className="w-4 h-4 text-[#6B7280] group-hover:translate-x-1 transition-transform shrink-0" />
              </div>
              <p className="text-xs sm:text-[13px] text-[#374151] leading-relaxed mt-1.5">{group.items}</p>
            </button>
          ))}
        </div>
      </section>

      {/* Section 3: Account Setup */}
      <section id="sec-account" className="scroll-mt-24 space-y-4">
        <div className="flex items-center gap-2.5">
          <span className="w-9 h-9 rounded-xl bg-[#2563EB] text-white flex items-center justify-center shrink-0">
            <UserPlus className="w-5 h-5" />
          </span>
          <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[#0F1111]">
            ৩. অ্যাকাউন্ট তৈরি ও লগইন করার নিয়ম
          </h2>
        </div>
        <p className="text-[15px] sm:text-base leading-[1.85]">
          অ্যাকাউন্ট না খুলেও আপনি গেস্ট হিসেবে অর্ডার করতে পারবেন। তবে নিজস্ব অ্যাকাউন্ট থাকলে একাধিক ঠিকানা সেভ
          রাখা, আগের সব অর্ডার হিস্ট্রি দেখা, রিভিউ দেওয়া এবং PDF রসিদ সহজে সংরক্ষণ করা যায়।
        </p>
        <div className="rounded-2xl border border-[#D5D9D9] bg-white p-5 space-y-3">
          <h3 className="text-sm font-extrabold text-[#0F1111] flex items-center gap-2">
            <Lock className="w-4 h-4 text-[#007185]" />
            <span>নতুন অ্যাকাউন্ট খোলার ৪টি সহজ ধাপ</span>
          </h3>
          <ol className="space-y-2.5 text-sm text-[#374151]">
            <li className="flex items-start gap-2.5">
              <span className="w-6 h-6 rounded-full bg-[#EFF6FF] text-[#1D4ED8] text-xs font-extrabold flex items-center justify-center shrink-0 mt-0.5">১</span>
              <span>উপরের বা নিচের মেনু থেকে <strong>Account</strong> আইকনে ক্লিক করে <strong>Sign Up / Create Account</strong> অপশনে যান।</span>
            </li>
            <li className="flex items-start gap-2.5">
              <span className="w-6 h-6 rounded-full bg-[#EFF6FF] text-[#1D4ED8] text-xs font-extrabold flex items-center justify-center shrink-0 mt-0.5">২</span>
              <span>আপনার পূর্ণ নাম, ইমেইল ঠিকানা এবং সচল মোবাইল নম্বর দিন।</span>
            </li>
            <li className="flex items-start gap-2.5">
              <span className="w-6 h-6 rounded-full bg-[#EFF6FF] text-[#1D4ED8] text-xs font-extrabold flex items-center justify-center shrink-0 mt-0.5">৩</span>
              <span><strong>পাসওয়ার্ড নীতি:</strong> কমপক্ষে <strong>৮ অক্ষরের</strong> শক্তিশালী পাসওয়ার্ড দিন, যেখানে অবশ্যই অন্তত <strong>১টি ইংরেজি অক্ষর</strong> ও <strong>১টি সংখ্যা</strong> থাকবে। এরপর <strong>Confirm Password</strong> ঘরে একই পাসওয়ার্ড পুনরায় লিখুন।</span>
            </li>
            <li className="flex items-start gap-2.5">
              <span className="w-6 h-6 rounded-full bg-[#EFF6FF] text-[#1D4ED8] text-xs font-extrabold flex items-center justify-center shrink-0 mt-0.5">৪</span>
              <span>চাইলে পাসওয়ার্ড টাইপ না করে <strong>Continue with Google</strong> বাটনে ক্লিক করে এক ক্লিকেই নিরাপদে লগইন করতে পারেন।</span>
            </li>
          </ol>
        </div>
      </section>

      {/* Section 4: Browse, Search, Wishlist, Dark Mode */}
      <section id="sec-browse" className="scroll-mt-24 space-y-4">
        <div className="flex items-center gap-2.5">
          <span className="w-9 h-9 rounded-xl bg-[#7C3AED] text-white flex items-center justify-center shrink-0">
            <Search className="w-5 h-5" />
          </span>
          <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[#0F1111]">
            ৪. পণ্য খোঁজা, ফিল্টার ও স্মার্ট শপিং টুলস
          </h2>
        </div>

        <figure className="rounded-2xl overflow-hidden border border-[#D5D9D9] bg-[#F8FAFC]">
          <img
            src={BEGINNER_GUIDE_IMAGES.browse}
            alt="কম্পিউটার ও মোবাইলে BazarMart BD-এর পণ্য খোঁজা ও তুলনা করার দৃশ্য"
            loading="lazy"
            className="w-full aspect-[16/9] object-cover"
          />
          <figcaption className="px-4 py-2.5 text-xs text-[#4B5563] text-center">
            ছবি: মোবাইল বা ল্যাপটপ — উভয় ডিভাইস থেকেই পাশাপাশি পণ্যের ছবি, দাম ও বিবরণ দেখে সহজেই বেছে নিতে পারবেন।
          </figcaption>
        </figure>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            { icon: Search, title: 'স্মার্ট সার্চ ও ফিল্টার', desc: 'বাংলা বা ইংরেজিতে নাম লিখে খুঁজুন; দাম, ক্যাটাগরি ও স্টক অনুযায়ী সাজান।' },
            { icon: Heart, title: 'উইশলিস্ট (Wishlist)', desc: 'পছন্দের পণ্য হার্ট আইকনে সেভ করে রাখুন, পরে যেকোনো সময় কিনুন।' },
            { icon: Globe, title: 'বাংলা / English ভাষা', desc: 'মেনু থেকে এক ক্লিকেই পুরো ওয়েবসাইট বাংলা বা ইংরেজিতে ব্যবহার করুন।' },
            { icon: Moon, title: 'লাইট ও ডার্ক মোড', desc: 'রাতের বেলায় চোখের আরামের জন্য ডার্ক মোড চালু করে ব্রাউজ করুন।' },
          ].map((tool) => (
            <div key={tool.title} className="rounded-2xl border border-[#D5D9D9] bg-white p-4 space-y-1.5">
              <tool.icon className="w-5 h-5 text-[#007185]" />
              <h3 className="text-sm font-extrabold text-[#0F1111]">{tool.title}</h3>
              <p className="text-xs text-[#4B5563] leading-relaxed">{tool.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Section 5: Step-by-Step Order Guide */}
      <section id="sec-order" className="scroll-mt-24 space-y-5">
        <div className="flex items-center gap-2.5">
          <span className="w-9 h-9 rounded-xl bg-[#D97706] text-white flex items-center justify-center shrink-0">
            <ShoppingCart className="w-5 h-5" />
          </span>
          <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[#0F1111]">
            ৫. ধাপে ধাপে একটি পণ্য অর্ডার করার সম্পূর্ণ নিয়ম
          </h2>
        </div>

        <OrderJourneyDiagram />

        <div className="space-y-3">
          {[
            {
              step: 'ধাপ ১',
              title: 'পণ্য ওপেন করুন ও বিবরণ যাচাই করুন',
              detail: 'যেকোনো পণ্যের ছবিতে ক্লিক করে Product Page-এ যান। ছবিতে জুম করে ফ্যাব্রিক বা ডিজাইন দেখুন, দাম, স্পেসিফিকেশন ও রিটার্ন সময় পড়ে নিন।',
              icon: Laptop,
            },
            {
              step: 'ধাপ ২',
              title: 'সাইজ/কালার বেছে নিয়ে Cart-এ যোগ করুন',
              detail: 'পোশাক বা গ্যাজেটের ভ্যারিয়েন্ট (Size, Color বা Edition) থাকলে নির্বাচন করুন। এরপর "Add to Cart" বা সরাসরি কিনতে "Buy Now" বাটনে ট্যাপ করুন।',
              icon: ShoppingBag,
            },
            {
              step: 'ধাপ ৩',
              title: 'কুপন কোড প্রয়োগ ও পরিমাণ যাচাই',
              detail: 'Cart পেজে গিয়ে পণ্যের সংখ্যা (+ / −) ঠিক করুন। কোনো চালু কুপন কোড থাকলে সেটি Apply করে সাথে সাথে ডিসকাউন্ট দেখে নিন।',
              icon: Tag,
            },
            {
              step: 'ধাপ ৪',
              title: 'ডেলিভারি ঠিকানা পূরণ করুন',
              detail: 'Checkout ফর্মে আপনার নাম, চালু মোবাইল নম্বর, বিভাগ, জেলা, উপজেলা ও বাসা/রোড নম্বর স্পষ্ট করে লিখুন যাতে কুরিয়ার সহজে খুঁজে পায়।',
              icon: MapPin,
            },
            {
              step: 'ধাপ ৫',
              title: 'মোট বিল দেখে অর্ডার কনফার্ম করুন (৳০ অগ্রিম)',
              detail: 'ডেলিভারি জোন (ঢাকার ভেতরে বা বাইরে) অনুযায়ী মোট বিল যাচাই করুন এবং "Confirm Order" চাপুন। সাথে সাথেই আপনার ইউনিক Order Number ও কনফার্মেশন পেজ চলে আসবে।',
              icon: CheckCircle2,
            },
          ].map((row) => (
            <div
              key={row.step}
              className="rounded-2xl border border-[#D5D9D9] bg-white p-4 sm:p-5 flex items-start gap-4"
            >
              <div className="px-2.5 py-1.5 rounded-xl bg-[#FEF3C7] dark:bg-amber-900/50 text-[#92400E] dark:text-amber-200 text-xs font-extrabold shrink-0 mt-0.5">
                {row.step}
              </div>
              <div className="space-y-1 flex-1">
                <h3 className="text-sm sm:text-base font-extrabold text-[#0F1111] flex items-center gap-2">
                  <row.icon className="w-4 h-4 text-[#007185] shrink-0" />
                  <span>{row.title}</span>
                </h3>
                <p className="text-xs sm:text-sm text-[#4B5563] leading-relaxed">{row.detail}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Section 6: Tracking & PDF Receipt */}
      <section id="sec-tracking" className="scroll-mt-24 space-y-4">
        <div className="flex items-center gap-2.5">
          <span className="w-9 h-9 rounded-xl bg-[#059669] text-white flex items-center justify-center shrink-0">
            <FileDown className="w-5 h-5" />
          </span>
          <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[#0F1111]">
            ৬. অর্ডার লাইভ ট্র্যাকিং ও PDF রসিদ ডাউনলোড
          </h2>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-2xl border border-[#D5D9D9] bg-white p-5 space-y-2.5">
            <h3 className="text-sm sm:text-base font-extrabold text-[#0F1111]">লাইভ স্ট্যাটাস ট্র্যাকিং</h3>
            <p className="text-xs sm:text-sm text-[#4B5563] leading-relaxed">
              অর্ডার করার পর যেকোনো সময় <strong>Track Order</strong> পেজে যান। সেখানে আপনার Order Number ও মোবাইল নম্বর
              দিলে আপনার অর্ডারটি কোন পর্যায়ে আছে — তা পরিষ্কারভাবে দেখতে পাবেন:
            </p>
            <div className="flex flex-wrap gap-1.5 pt-1 text-[11px] font-bold">
              {['Pending', 'Confirmed', 'Processing', 'Shipped', 'Delivered'].map((st) => (
                <span key={st} className="px-2.5 py-1 rounded-full bg-[#EFF6FF] text-[#1D4ED8]">
                  {st}
                </span>
              ))}
            </div>
          </div>
          <div className="rounded-2xl border border-[#D5D9D9] bg-white p-5 space-y-2.5">
            <h3 className="text-sm sm:text-base font-extrabold text-[#0F1111]">অফিসিয়াল PDF রসিদ (বাংলা ও ইংরেজি)</h3>
            <p className="text-xs sm:text-sm text-[#4B5563] leading-relaxed">
              প্রতিটি অর্ডারের কনফার্মেশন এবং ডেলিভারির পর আপনি পরিচ্ছন্ন <strong>প্রিন্টেবল PDF রসিদ</strong> দেখতে ও
              ডাউনলোড করতে পারবেন — যেখানে আপনার অর্ডার নম্বর, পণ্যের তালিকা, ডেলিভারি চার্জ ও মোট বিলের হিসাব পরিষ্কারভাবে
              থাকবে।
            </p>
          </div>
        </div>
      </section>

      {/* Section 7: Delivery, Unboxing & Return */}
      <section id="sec-delivery" className="scroll-mt-24 space-y-4">
        <div className="flex items-center gap-2.5">
          <span className="w-9 h-9 rounded-xl bg-[#0B2545] text-[#FFD814] flex items-center justify-center shrink-0">
            <PackageCheck className="w-5 h-5" />
          </span>
          <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[#0F1111]">
            ৭. ডেলিভারি গ্রহণ, আনবক্সিং ভিডিও ও ৭ দিনের রিটার্ন নীতি
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <figure className="rounded-2xl overflow-hidden border border-[#D5D9D9] bg-[#F8FAFC]">
            <img
              src={BEGINNER_GUIDE_IMAGES.delivery}
              alt="ক্যাশ অন ডেলিভারিতে বাসার দরজায় নিরাপদ পার্সেল গ্রহণ"
              loading="lazy"
              className="w-full aspect-[16/9] object-cover"
            />
            <figcaption className="px-3.5 py-2 text-xs text-[#4B5563] text-center">
              ডেলিভারির সময় পার্সেল গ্রহণ করে ক্যাশ অন ডেলিভারিতে পেমেন্ট করুন।
            </figcaption>
          </figure>
          <figure className="rounded-2xl overflow-hidden border border-[#D5D9D9] bg-[#F8FAFC]">
            <img
              src={BEGINNER_GUIDE_IMAGES.unboxing}
              alt="নিরাপদ আনবক্সিং ও রসিদ যাচাই"
              loading="lazy"
              className="w-full aspect-[16/9] object-cover"
            />
            <figcaption className="px-3.5 py-2 text-xs text-[#4B5563] text-center">
              রসিদ মিলিয়ে নিন ও পার্সেল খোলার সময় একটি ছোট আনবক্সিং ভিডিও রাখুন।
            </figcaption>
          </figure>
        </div>

        <div className="rounded-2xl border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50/70 dark:bg-emerald-950/30 p-5 space-y-2.5">
          <h3 className="text-sm font-extrabold text-emerald-900 dark:text-emerald-300 flex items-center gap-2">
            <Video className="w-4 h-4" />
            <span>পার্সেল রিসিভ করার সেরা অভ্যাস</span>
          </h3>
          <ul className="space-y-1.5 text-xs sm:text-sm text-[#1F2937]">
            <li className="flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <span>পার্সেলটি খোলার সময় শুরু থেকে শেষ পর্যন্ত ফোনে ১ মিনিটের একটি ছোট ভিডিও ধারণ করুন।</span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <span>কোনো পণ্য ক্ষতিগ্রস্ত, ভাঙা, কম বা ভুল এলে ৭ দিনের মধ্যে আমাদের রিটার্ন/এক্সচেঞ্জ রিকোয়েস্ট করুন।</span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <span>রিটার্নের জন্য পণ্যের মূল প্যাকেজিং, ট্যাগ ও রসিদ যত্ন করে সংরক্ষণ করুন।</span>
            </li>
          </ul>
        </div>
      </section>

      {/* Section 8: Reviews, Q&A & Support */}
      <section id="sec-support" className="scroll-mt-24 space-y-4">
        <div className="flex items-center gap-2.5">
          <span className="w-9 h-9 rounded-xl bg-[#007185] text-white flex items-center justify-center shrink-0">
            <Headphones className="w-5 h-5" />
          </span>
          <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[#0F1111]">
            ৮. রিভিউ, প্রোডাক্ট Q&A এবং কাস্টমার সাপোর্ট
          </h2>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="rounded-2xl border border-[#D5D9D9] bg-white p-4 space-y-1.5">
            <HelpCircle className="w-5 h-5 text-[#007185]" />
            <h3 className="text-sm font-extrabold text-[#0F1111]">প্রোডাক্ট Q&A</h3>
            <p className="text-xs text-[#4B5563] leading-relaxed">
              সাইজ, ম্যাটেরিয়াল বা ওয়ারেন্টি নিয়ে কোনো প্রশ্ন থাকলে অর্ডার করার আগেই প্রোডাক্ট পেজে প্রশ্ন লিখে জানান।
            </p>
          </div>
          <div className="rounded-2xl border border-[#D5D9D9] bg-white p-4 space-y-1.5">
            <Star className="w-5 h-5 text-[#F59E0B]" />
            <h3 className="text-sm font-extrabold text-[#0F1111]">ভেরিফায়েড রিভিউ</h3>
            <p className="text-xs text-[#4B5563] leading-relaxed">
              পণ্য ব্যবহার করার পর আপনার সত্যিকারের মতামত ও রেটিং দিলে অন্য নতুন ক্রেতারা সঠিক সিদ্ধান্ত নিতে পারবেন।
            </p>
          </div>
          <div className="rounded-2xl border border-[#D5D9D9] bg-white p-4 space-y-1.5">
            <MessageCircle className="w-5 h-5 text-[#25D366]" />
            <h3 className="text-sm font-extrabold text-[#0F1111]">সরাসরি যোগাযোগ</h3>
            <p className="text-xs text-[#4B5563] leading-relaxed">
              কল ({SITE_CONFIG.contact.phoneDisplay}), WhatsApp বা ইমেইলের মাধ্যমে যেকোনো সময় সাপোর্ট নিন।
            </p>
          </div>
        </div>
      </section>

      {/* Section 9: Safety Tips */}
      <section id="sec-safety" className="scroll-mt-24 space-y-4">
        <div className="flex items-center gap-2.5">
          <span className="w-9 h-9 rounded-xl bg-[#DC2626] text-white flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </span>
          <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[#0F1111]">
            ৯. নতুন ক্রেতাদের জন্য জরুরি নিরাপত্তা টিপস
          </h2>
        </div>
        <div className="rounded-2xl border border-amber-300 dark:border-amber-700/60 bg-amber-50/70 dark:bg-amber-950/30 p-5 space-y-2.5">
          <ul className="space-y-2 text-xs sm:text-sm text-[#1F2937]">
            <li className="flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <span>আপনার অ্যাকাউন্টের পাসওয়ার্ড বা ব্যক্তিগত তথ্য কখনো কাউকে মেসেজ বা ফোনে বলবেন না।</span>
            </li>
            <li className="flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <span>BazarMart BD সাধারণ অর্ডারে অগ্রিম টাকা চায় না — কোনো অপরিচিত নম্বরে ব্যক্তিগতভাবে টাকা পাঠাবেন না।</span>
            </li>
            <li className="flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <span>সবসময় শুধু অফিসিয়াল ওয়েবসাইট <strong>bazarmartbd.com</strong> এবং আমাদের নির্ধারিত কল, WhatsApp ও ইমেইল ব্যবহার করুন।</span>
            </li>
          </ul>
        </div>
      </section>

      {/* Section 10: Interactive FAQ Accordion */}
      <section id="sec-faq" className="scroll-mt-24 space-y-4">
        <div className="flex items-center gap-2.5">
          <span className="w-9 h-9 rounded-xl bg-[#4F46E5] text-white flex items-center justify-center shrink-0">
            <Sparkles className="w-5 h-5" />
          </span>
          <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[#0F1111]">
            ১০. প্রায়শই জিজ্ঞাসিত প্রশ্নোত্তর (FAQ)
          </h2>
        </div>
        <div className="space-y-2.5">
          {FAQ_ITEMS.map((item, idx) => {
            const isOpen = openFaq === idx;
            return (
              <div
                key={item.q}
                className="rounded-2xl border border-[#D5D9D9] bg-white overflow-hidden"
              >
                <button
                  type="button"
                  onClick={() => setOpenFaq(isOpen ? null : idx)}
                  className="w-full px-5 py-4 text-left flex items-center justify-between gap-3 cursor-pointer"
                >
                  <span className="text-sm sm:text-[15px] font-bold text-[#0F1111]">{item.q}</span>
                  <ChevronDown
                    className={`w-4 h-4 text-[#6B7280] shrink-0 transition-transform ${
                      isOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {isOpen && (
                  <div className="px-5 pb-4 text-xs sm:text-sm text-[#4B5563] leading-relaxed border-t border-[#F1F5F9] pt-3">
                    {item.a}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Final Action Hub */}
      <section className="rounded-3xl bg-gradient-to-br from-[#0B2545] via-[#132E56] to-[#007185] p-6 sm:p-8 text-white space-y-5">
        <div className="space-y-1.5">
          <h2 className="font-display text-xl sm:text-2xl font-extrabold">
            এখনই BazarMart BD ঘুরে দেখতে প্রস্তুত?
          </h2>
          <p className="text-xs sm:text-sm text-[#CBD5E1] max-w-2xl">
            নিচের যেকোনো বাটনে ক্লিক করে সরাসরি শপিং শুরু করুন, নতুন ই-বুকস ও ডিজিটাল প্রোডাক্টস দেখুন অথবা কোনো প্রশ্ন থাকলে আমাদের টিমে মেসেজ করুন।
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={() => navigate('/')}
            className="h-10 px-5 rounded-xl bg-[#FFD814] hover:bg-[#F7CA00] text-[#0F1111] text-xs sm:text-sm font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <span>শপিং শুরু করুন</span>
            <ArrowRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => navigate('/categories')}
            className="h-10 px-4 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Layers className="w-4 h-4" />
            <span>সব ৫০টি ক্যাটাগরি</span>
          </button>
          <button
            type="button"
            onClick={() => navigate('/reader/smart-shopping-ecommerce-handbook-bn')}
            className="h-10 px-4 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <BookOpen className="w-4 h-4" />
            <span>KDP eBook Reader</span>
          </button>
          <button
            type="button"
            onClick={() => navigate('/category/digital-products')}
            className="h-10 px-4 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Laptop className="w-4 h-4" />
            <span>ডিজিটাল প্রোডাক্টস</span>
          </button>
          <button
            type="button"
            onClick={() => navigate('/track-order')}
            className="h-10 px-4 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Truck className="w-4 h-4" />
            <span>অর্ডার ট্র্যাক</span>
          </button>
        </div>

        <div className="pt-4 border-t border-white/15 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-[#E2E8F0]">
          <a href={SITE_CONFIG.contact.phoneHref} className="inline-flex items-center gap-1.5 hover:text-[#FFD814]">
            <PhoneCall className="w-3.5 h-3.5" />
            <span>{SITE_CONFIG.contact.phoneDisplay}</span>
          </a>
          <a
            href={waHelpUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 hover:text-[#4ADE80]"
          >
            <MessageCircle className="w-3.5 h-3.5" />
            <span>WhatsApp সহায়তা</span>
          </a>
          <a href={SITE_CONFIG.contact.emailHref} className="inline-flex items-center gap-1.5 hover:text-[#F3A847]">
            <Mail className="w-3.5 h-3.5" />
            <span>{SITE_CONFIG.contact.emailText}</span>
          </a>
        </div>
      </section>
    </div>
  );
};
