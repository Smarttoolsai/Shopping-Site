import React from 'react';
import {
  CheckCircle2,
  ChevronRight,
  Clock,
  FileText,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  ShieldCheck,
} from 'lucide-react';
import { usePageSeo, useStore } from '../context/StoreContext';
import { useLanguage } from '../context/LanguageContext';
import { buildAboutPageSchema, buildBreadcrumbSchema, buildFaqSchema } from '../utils/seo';
import { buildWhatsAppUrl, SITE_CONFIG } from '../config/siteConfig';
import { formatCurrency } from '../utils/format';

export type InfoPageKind =
  | 'about'
  | 'faq'
  | 'shipping-policy'
  | 'return-policy'
  | 'privacy-policy'
  | 'terms'
  | 'cookie-policy';

interface SectionContent {
  id: string;
  heading: string;
  body: string[];
  bullets?: string[];
  note?: string;
}

interface PageCopy {
  title: string;
  subtitle: string;
  lastUpdated: string;
  effectiveLabel: string;
  highlights?: Array<{ label: string; value: string }>;
  sections: SectionContent[];
}

interface PolicyRuntimeContext {
  insideDhaka: number;
  outsideDhaka: number;
  confirmed: boolean;
  freeDeliveryEnabled: boolean;
  freeDeliveryThreshold: number;
  returnDays: number;
  phone: string;
  whatsapp: string;
  email: string;
  address: string;
  hours: string;
  storeName: string;
  domain: string;
}

const INFO_NAV_ITEMS: Array<{ kind: InfoPageKind; en: string; bn: string }> = [
  { kind: 'about', en: 'About Us', bn: 'আমাদের সম্পর্কে' },
  { kind: 'faq', en: 'FAQ', bn: 'সচরাচর প্রশ্ন' },
  { kind: 'shipping-policy', en: 'Shipping & Delivery', bn: 'শিপিং ও ডেলিভারি' },
  { kind: 'return-policy', en: 'Returns & Refunds', bn: 'রিটার্ন ও রিফান্ড' },
  { kind: 'privacy-policy', en: 'Privacy Policy', bn: 'প্রাইভেসি পলিসি' },
  { kind: 'terms', en: 'Terms & Conditions', bn: 'শর্তাবলি' },
  { kind: 'cookie-policy', en: 'Cookie Policy', bn: 'কুকি নীতি' },
];

function buildPageData(kind: InfoPageKind, lang: 'bn' | 'en', ctx: PolicyRuntimeContext): PageCopy {
  const insideStr = formatCurrency(ctx.insideDhaka, lang);
  const outsideStr = formatCurrency(ctx.outsideDhaka, lang);
  const freeThresholdStr = formatCurrency(ctx.freeDeliveryThreshold, lang);
  const returnDaysStr = lang === 'bn' ? `${ctx.returnDays}` : `${ctx.returnDays}`;
  const isBn = lang === 'bn';
  const lastUpdated = isBn ? '৩০ ডিসেম্বর, ২০২৬' : 'December 30, 2026';
  const effectiveLabel = isBn ? 'সর্বশেষ হালনাগাদ' : 'Last updated';

  const pendingNote = ctx.confirmed
    ? ''
    : isBn
      ? ' (ডেলিভারি চার্জ অর্ডার নিশ্চিত করার আগে জানিয়ে দেওয়া হবে।)'
      : ' (Final delivery charge is confirmed with you before dispatch.)';

  const freeDeliverySentenceBn =
    ctx.freeDeliveryEnabled && ctx.freeDeliveryThreshold > 0
      ? `যোগ্য অর্ডারে ${freeThresholdStr} বা তার বেশি মূল্যের কেনাকাটায় ফ্রি ডেলিভারি প্রযোজ্য হতে পারে।`
      : 'বর্তমানে কোনো ফ্রি ডেলিভারি বা ফ্রি-ডেলিভারি থ্রেশহোল্ড চালু নেই।';

  const freeDeliverySentenceEn =
    ctx.freeDeliveryEnabled && ctx.freeDeliveryThreshold > 0
      ? `Eligible orders of ${freeThresholdStr} or more may qualify for free delivery as shown at checkout.`
      : 'Free delivery and free-delivery thresholds are currently disabled.';

  switch (kind) {
    case 'about':
      return isBn
        ? {
            title: `${ctx.storeName} সম্পর্কে`,
            subtitle: `${SITE_CONFIG.tagline} — সারা বাংলাদেশের গ্রাহকদের জন্য স্বচ্ছ, সহজ ও নির্ভরযোগ্য অনলাইন শপিং মার্কেটপ্লেস।`,
            lastUpdated,
            effectiveLabel,
            highlights: [
              { label: 'ডেলিভারি কভারেজ', value: '৮ বিভাগ · ৬৪ জেলা' },
              { label: 'পেমেন্ট সুবিধা', value: 'পূর্ণ ক্যাশ অন ডেলিভারি' },
              { label: 'রিটার্ন রিভিউ', value: `ডেলিভারির ${returnDaysStr} দিন` },
            ],
            sections: [
              {
                id: 'who-we-are',
                heading: '১. আমরা কারা এবং আমাদের লক্ষ্য',
                body: [
                  `${ctx.storeName} (${ctx.domain}) বাংলাদেশের গ্রাহকদের দৈনন্দিন ও উৎসবকালীন কেনাকাটাকে আরও সহজ, নিরাপদ এবং ঝামেলামুক্ত করার লক্ষ্যে প্রতিষ্ঠিত একটি আধুনিক অনলাইন মার্কেটপ্লেস। আমরা বিশ্বাস করি, অনলাইন শপিংয়ে সবচেয়ে গুরুত্বপূর্ণ হলো পণ্যের সঠিক বিবরণ, স্বচ্ছ বাংলা টাকা (৳) মূল্য, অগ্রিম পেমেন্টের ঝুঁকি ছাড়া অর্ডারের সুযোগ এবং আন্তরিক গ্রাহক সেবা।`,
                  'আমাদের লক্ষ্য হলো দেশের প্রতিটি জেলা ও উপজেলার গ্রাহকের কাছে মানসম্মত পণ্য ন্যায্য দামে পৌঁছে দেওয়া এবং প্রতিটি অর্ডারের ক্ষেত্রে অর্ডার গ্রহণ থেকে শুরু করে পার্সেল হাতে পাওয়া ও বিক্রয়োত্তর সেবা পর্যন্ত স্পষ্ট যোগাযোগ বজায় রাখা।',
                ],
              },
              {
                id: 'what-we-offer',
                heading: '২. আমাদের প্রধান ক্যাটাগরি ও পণ্যসমূহ',
                body: [
                  'দৈনন্দিন প্রয়োজন থেকে শুরু করে উৎসব, উপহার এবং আধুনিক লাইফস্টাইল—একটি প্ল্যাটফর্মেই আমরা বাছাইকৃত বহু ধরনের পণ্য তুলে ধরি:',
                ],
                bullets: [
                  'ফ্যাশন ও পোশাক: মেন্স ফ্যাশন, ওমেন্স ফ্যাশন, কাপল ও কম্বো ফ্যাশন (পাঞ্জাবি-শাড়ি/থ্রি-পিস কম্বো), ইউনিসেক্স ফ্যাশন, ফ্যামিলি কম্বো সেট, কিডস কালেকশন এবং মডেস্ট ফ্যাশন।',
                  'ইলেকট্রনিক্স ও গ্যাজেট: অডিও, স্মার্ট এক্সেসরিজ, মোবাইল ও কম্পিউটার এক্সেসরিজ, সিকিউরিটি ও স্মার্ট লাইটিং।',
                  'হোম, কিচেন ও লাইফস্টাইল: বেডিং ও কম্বল, হোম অ্যাপ্লায়েন্স, কিচেন ও ডাইনিং সামগ্রী, অর্গানিক ফুড ও গ্রোসারি।',
                  'বিউটি, ঘড়ি ও উপহার: স্কিনকেয়ার, মেকআপ, পারফিউম ও আতর, ঘড়ি, জুয়েলারি, ব্যাগ, জুতা, বেবি কেয়ার এবং গিফট কম্বো।',
                ],
              },
              {
                id: 'why-choose-us',
                heading: '৩. কেন BazarMart BD-তে কেনাকাটা করবেন',
                body: [
                  'গ্রাহকের আস্থা ও সন্তুষ্টিকে সর্বোচ্চ গুরুত্ব দিয়ে আমরা নিচের নীতিগুলো অনুসরণ করি:',
                ],
                bullets: [
                  'স্বচ্ছ মূল্য ও হিসাব: পণ্যের দাম, ডিসকাউন্ট, কুপন এবং ডেলিভারি চার্জ চেকআউটে আলাদাভাবে পরিষ্কার দেখানো হয়।',
                  'পূর্ণ ক্যাশ অন ডেলিভারি (COD): পণ্য হাতে পেয়ে মূল্য পরিশোধের সুযোগ—বর্তমানে কোনো বাধ্যতামূলক অগ্রিম চার্জ নেই (এখন পরিশোধ ৳০)।',
                  'দেশব্যাপী কুরিয়ার নেটওয়ার্ক: বাংলাদেশের ৮টি বিভাগ ও ৬৪টি জেলায় কুরিয়ার পার্টনারের মাধ্যমে ডেলিভারি।',
                  'সুরক্ষিত অ্যাকাউন্ট ও লাইভ ট্র্যাকিং: অ্যাকাউন্টে লগইন করে অর্ডারের অবস্থা, ইনভয়েস/রসিদ PDF ও ডেলিভারি আপডেট দেখা যায়।',
                  'সহজ প্রশ্নোত্তর ও রিভিউ: কেনার আগে প্রোডাক্ট Q&A-তে প্রশ্ন করা যায় এবং কেনার পর বাস্তব রিভিউ ও ছবি শেয়ার করা যায়।',
                  'দ্রুত গ্রাহক সহায়তা: কল, WhatsApp এবং ইমেইলের মাধ্যমে সরাসরি আমাদের টিমের সাথে যোগাযোগের সুবিধা।',
                ],
              },
              {
                id: 'how-we-work',
                heading: '৪. আমাদের অর্ডার ও যাচাইকরণ প্রক্রিয়া',
                body: [
                  'আপনি ওয়েবসাইটে অর্ডার জমা দেওয়ার পর আমাদের টিম স্টকের প্রাপ্যতা, পণ্যের সাইজ/ভ্যারিয়েন্ট, ঠিকানা এবং ডেলিভারি চার্জ যাচাই করে। প্রয়োজনে ফোন বা WhatsApp-এ নিশ্চিত করার পর বিশ্বস্ত কুরিয়ার পার্টনারের মাধ্যমে পার্সেল ডিসপ্যাচ করা হয়। প্রতিটি পণ্যের মান ও সাপ্লায়ার সোর্সিং নিয়মিত পর্যালোচনা করা হয় যেন গ্রাহকরা সঠিক পণ্য পান।',
                ],
              },
              {
                id: 'contact-us',
                heading: '৫. যোগাযোগ ও অফিসের ঠিকানা',
                body: [
                  `${ctx.storeName} সম্পর্কে যেকোনো প্রশ্ন, অর্ডার সহায়তা, রিটার্ন অনুরোধ বা ব্যবসায়িক প্রস্তাবের জন্য আমাদের সাথে সরাসরি যোগাযোগ করুন:`,
                ],
                bullets: [
                  `অফিস ঠিকানা: ${ctx.address}`,
                  `সরাসরি কল: ${ctx.phone}`,
                  `WhatsApp সহায়তা: ${ctx.whatsapp}`,
                  `ইমেইল: ${ctx.email}`,
                  `সময়সূচি: ${ctx.hours}`,
                ],
              },
            ],
          }
        : {
            title: `About ${ctx.storeName}`,
            subtitle: `${SITE_CONFIG.tagline} — A transparent, customer-first online shopping marketplace serving all of Bangladesh.`,
            lastUpdated,
            effectiveLabel,
            highlights: [
              { label: 'Delivery Coverage', value: '8 Divisions · 64 Districts' },
              { label: 'Payment Method', value: 'Full Cash on Delivery' },
              { label: 'Return Review', value: `${returnDaysStr} Days from Delivery` },
            ],
            sections: [
              {
                id: 'who-we-are',
                heading: '1. Who We Are & Our Mission',
                body: [
                  `${ctx.storeName} (${ctx.domain}) is a modern Bangladeshi online shopping marketplace built to make everyday and festive shopping straightforward, transparent, and trustworthy. We focus on clear Bangladeshi Taka (৳) pricing, accurate product details, risk-free Full Cash on Delivery, and responsive human support.`,
                  'Our mission is to connect customers in every district of Bangladesh with curated, practical products while keeping every stage of the order lifecycle—from placement and review to dispatch, delivery, and after-sales support—clear and predictable.',
                ],
              },
              {
                id: 'what-we-offer',
                heading: '2. Categories & Product Selection',
                body: [
                  'From daily essentials to festive combos and thoughtful gifts, our catalog spans across multiple carefully organized departments:',
                ],
                bullets: [
                  "Fashion & Apparel: Men's Fashion, Women's Fashion, Couple & Combo Fashion (matching Panjabi/Saree/Three-Piece sets), Unisex Fashion, Family Combo Sets, Kids Collection, and Modest Fashion.",
                  'Electronics & Tech: Audio gear, smart gadgets, mobile and computer accessories, cameras, and smart lighting.',
                  'Home, Kitchen & Grocery: Bedding & comforters, winter and home appliances, kitchen & dining essentials, and organic groceries.',
                  'Beauty, Accessories & Gifts: Skincare, cosmetics, fragrances & attar, watches, jewelry, bags, footwear, baby care, and curated gift combos.',
                ],
              },
              {
                id: 'why-choose-us',
                heading: '3. Why Shop with BazarMart BD',
                body: [
                  'Every part of our storefront is designed around clarity, fairness, and convenience:',
                ],
                bullets: [
                  'Clear BDT Pricing: Item subtotals, discounts, coupons, and delivery charges are itemized separately before you place an order.',
                  'Full Cash on Delivery (COD): Pay when your parcel arrives—currently no mandatory advance payment or advance delivery fee (Pay now: ৳0).',
                  'Nationwide Reach: Delivery across all 8 divisions and 64 districts via trusted courier partners.',
                  'Account Security & Tracking: Sign in to view order status updates, downloadable PDF receipts, and return requests.',
                  'Real Reviews & Q&A: Ask questions directly on product pages before ordering and read authentic verified feedback with photos.',
                  'Accessible Support: Direct phone, WhatsApp, and email assistance whenever you need help.',
                ],
              },
              {
                id: 'how-we-work',
                heading: '4. How Our Fulfillment Process Works',
                body: [
                  'After you submit an order, our operations team verifies stock availability, variant/size details, delivery address, and applicable delivery charge. Where needed, we confirm with you via phone or WhatsApp before handing the parcel to our courier partner for nationwide delivery.',
                ],
              },
              {
                id: 'contact-us',
                heading: '5. Contact & Office Information',
                body: [
                  `For order inquiries, product guidance, return assistance, or partnership discussions, please reach out to ${ctx.storeName}:`,
                ],
                bullets: [
                  `Office Address: ${ctx.address}`,
                  `Direct Call: ${ctx.phone}`,
                  `WhatsApp Support: ${ctx.whatsapp}`,
                  `Email: ${ctx.email}`,
                  `Business Hours: ${ctx.hours}`,
                ],
              },
            ],
          };

    case 'faq':
      return isBn
        ? {
            title: 'সচরাচর জিজ্ঞাসিত প্রশ্ন (FAQ)',
            subtitle: 'অর্ডার, পেমেন্ট, ডেলিভারি, রিটার্ন, রিভিউ ও অ্যাকাউন্ট সংক্রান্ত বিস্তারিত উত্তর।',
            lastUpdated,
            effectiveLabel,
            sections: [
              {
                id: 'payment',
                heading: '১. অর্ডারের পেমেন্ট কীভাবে করব?',
                body: [
                  'বর্তমানে আমরা শুধুমাত্র পূর্ণ ক্যাশ অন ডেলিভারি (Full COD) গ্রহণ করি। অর্ডার করার সময় পরিশোধ করতে হবে ৳০—কোনো বাধ্যতামূলক অগ্রিম পেমেন্ট বা অগ্রিম ডেলিভারি চার্জ নেওয়া হয় না।',
                  'পার্সেল হাতে পাওয়ার পর ডিসকাউন্ট-পরবর্তী পণ্যের মূল্য ও প্রযোজ্য ডেলিভারি চার্জসহ সম্পূর্ণ টাকা ডেলিভারি রাইডারের কাছে পরিশোধ করবেন।',
                ],
              },
              {
                id: 'delivery-charge',
                heading: '২. ডেলিভারি চার্জ কত এবং ফ্রি ডেলিভারি কি আছে?',
                body: [
                  `বর্তমান ডেলিভারি চার্জ: ঢাকার ভেতরে ${insideStr} এবং ঢাকার বাইরে ${outsideStr}${pendingNote}`,
                  freeDeliverySentenceBn,
                  'চেকআউটে আপনার নির্বাচিত জেলা ও ডেলিভারি জোন অনুযায়ী চূড়ান্ত ডেলিভারি চার্জ স্বয়ংক্রিয়ভাবে হিসাব করে দেখানো হয়।',
                ],
              },
              {
                id: 'delivery-time',
                heading: '৩. কোথায় ডেলিভারি দেওয়া হয় এবং কত সময় লাগে?',
                body: [
                  'আমরা বাংলাদেশের ৮টি বিভাগ ও ৬৪টি জেলায় কুরিয়ারের মাধ্যমে ডেলিভারি করি। অর্ডার যাচাই ও নিশ্চিত হওয়ার পর সাধারণত:',
                ],
                bullets: [
                  'ঢাকা মেট্রো এলাকা: আনুমানিক ১–৩ কার্যদিবস।',
                  'ঢাকার পার্শ্ববর্তী এলাকা ও বিভাগীয় শহর: আনুমানিক ২–৪ কার্যদিবস।',
                  'অন্যান্য জেলা ও উপজেলা: আনুমানিক ৩–৬ কার্যদিবস।',
                ],
                note: 'সরকারি ছুটি, আবহাওয়া, হরতাল/অবরোধ বা কুরিয়ার রুটের ওপর ভিত্তি করে ডেলিভারির সময় কিছুটা পরিবর্তিত হতে পারে।',
              },
              {
                id: 'inspection',
                heading: '৪. ডেলিভারি নেওয়ার সময় কি পার্সেল চেক করা যাবে?',
                body: [
                  'হ্যাঁ, সম্ভব হলে ডেলিভারি রাইডারের উপস্থিতিতেই পার্সেলের বাহ্যিক অবস্থা ও পণ্যের ধরন/সংখ্যা মিলিয়ে নিন। বাসায় খোলার সময় কোনো সমস্যা বা ক্ষতি থাকলে প্রমাণ হিসেবে আনবক্সিং ভিডিও করে রাখা অত্যন্ত সহায়ক—এতে রিটার্ন বা রিপ্লেসমেন্ট অনুমোদন দ্রুত হয়।',
                ],
              },
              {
                id: 'return',
                heading: '৫. পণ্য নষ্ট, ত্রুটিপূর্ণ বা ভুল এলে কী করব?',
                body: [
                  `ডেলিভারির ${returnDaysStr} দিনের মধ্যে আপনার অ্যাকাউন্টের অর্ডার পেজ থেকে সরাসরি "রিটার্ন / রিপ্লেসমেন্ট" অনুরোধ জমা দিতে পারেন অথবা অর্ডার নম্বর ও স্পষ্ট ছবি/ভিডিওসহ আমাদের WhatsApp-এ যোগাযোগ করতে পারেন।`,
                  'রিভিউ অনুমোদিত হলে উপযুক্ত ক্ষেত্রে রিপ্লেসমেন্ট অথবা পারস্পরিক সম্মত উপায়ে রিফান্ড সম্পন্ন করা হবে।',
                ],
              },
              {
                id: 'tracking',
                heading: '৬. আমার অর্ডার কীভাবে ট্র্যাক করব?',
                body: [
                  'গ্রাহকের তথ্যের নিরাপত্তার জন্য অর্ডার ট্র্যাক করতে আপনার BazarMart BD অ্যাকাউন্টে লগইন করে "অর্ডার ট্র্যাক" বা "অ্যাকাউন্ট" পেজে যান। সেখানে অর্ডারের বর্তমান স্ট্যাটাস, কুরিয়ার ট্র্যাকিং কোড (ডিসপ্যাচের পর) এবং ডাউনলোডযোগ্য PDF রসিদ পাওয়া যায়।',
                ],
              },
              {
                id: 'cancel',
                heading: '৭. অর্ডার করার পর কি পরিবর্তন বা বাতিল করা যায়?',
                body: [
                  'পার্সেল কুরিয়ারে হ্যান্ডওভার করার আগে আপনি অর্ডার নম্বরসহ আমাদের ফোন বা WhatsApp-এ যোগাযোগ করে ঠিকানা, সাইজ পরিবর্তন অথবা অর্ডার বাতিল করার অনুরোধ করতে পারেন। ডিসপ্যাচ হয়ে যাওয়ার পর পরিবর্তন/বাতিল সবসময় সম্ভব নাও হতে পারে।',
                ],
              },
              {
                id: 'coupon',
                heading: '৮. কুপন কোড কীভাবে ব্যবহার করব?',
                body: [
                  'সক্রিয় কুপন কোড থাকলে প্রোডাক্ট পেজ, কার্ট বা চেকআউট পেজে কোডটি লিখে "প্রয়োগ করুন" বাটনে ক্লিক করুন। প্রতি অর্ডারে একটি কুপন প্রযোজ্য এবং ন্যূনতম অর্ডার মূল্য ও মেয়াদের শর্ত থাকতে পারে।',
                ],
              },
              {
                id: 'qa-reviews',
                heading: '৯. কেনার আগে পণ্যের সাইজ বা কাপড় সম্পর্কে কীভাবে জানব?',
                body: [
                  'প্রতিটি প্রোডাক্ট পেজে সাইজ গাইড (প্রযোজ্য পোশাক ও জুতায়), পণ্যের বিবরণ এবং "প্রশ্ন ও উত্তর (Q&A)" সেকশন রয়েছে। সেখানে প্রশ্ন করলে আমাদের টিম উত্তর দিয়ে দেবে। এছাড়া দ্রুত জানতে সরাসরি WhatsApp বাটনে ক্লিক করতে পারেন।',
                ],
              },
              {
                id: 'support',
                heading: '১০. জরুরি প্রয়োজনে কীভাবে যোগাযোগ করব?',
                body: [
                  `কল: ${ctx.phone} · WhatsApp: ${ctx.whatsapp} · ইমেইল: ${ctx.email} (${ctx.hours})। মেসেজ করার সময় আপনার অর্ডার নম্বর দিলে আমরা দ্রুত সহায়তা করতে পারব।`,
                ],
              },
            ],
          }
        : {
            title: 'Frequently Asked Questions',
            subtitle: 'Detailed answers about ordering, Full COD payments, delivery, returns, tracking, and support.',
            lastUpdated,
            effectiveLabel,
            sections: [
              {
                id: 'payment',
                heading: '1. How do I pay for my order?',
                body: [
                  'We currently operate on Full Cash on Delivery (Full COD). Pay now is ৳0—no mandatory advance payment or advance delivery charge is required at checkout.',
                  'You pay the confirmed order total (product subtotal after valid discounts plus applicable delivery charge) directly when the parcel arrives.',
                ],
              },
              {
                id: 'delivery-charge',
                heading: '2. What are the delivery charges? Is free delivery available?',
                body: [
                  `Current delivery charges: Inside Dhaka ${insideStr} and Outside Dhaka ${outsideStr}.${pendingNote}`,
                  freeDeliverySentenceEn,
                  'Checkout automatically displays the exact delivery charge for your selected district and zone.',
                ],
              },
              {
                id: 'delivery-time',
                heading: '3. Where do you deliver and how long does it take?',
                body: [
                  'We deliver nationwide across all 8 divisions and 64 districts in Bangladesh via courier partners. After order review and confirmation, estimated delivery windows are typically:',
                ],
                bullets: [
                  'Inside Dhaka Metro: approximately 1–3 business days.',
                  'Dhaka suburbs & divisional cities: approximately 2–4 business days.',
                  'Other districts & upazilas: approximately 3–6 business days.',
                ],
                note: 'Actual transit time may vary due to weather, public holidays, or courier routing conditions.',
              },
              {
                id: 'inspection',
                heading: '4. Can I check my parcel upon delivery?',
                body: [
                  'Where permitted by the courier rider, please inspect the parcel condition and item count upon arrival. Recording a brief unboxing video when opening your package is strongly recommended—it speeds up any damage, defect, or wrong-item review.',
                ],
              },
              {
                id: 'return',
                heading: '5. What if I receive a damaged, defective, or wrong item?',
                body: [
                  `Submit a return or replacement request directly from your Account order history within ${returnDaysStr} days of delivery, or message our WhatsApp support with your order number and clear photos or video.`,
                  'Once approved, we arrange a replacement or refund through a mutually agreed method.',
                ],
              },
              {
                id: 'tracking',
                heading: '6. How do I track my order?',
                body: [
                  'For privacy and security, sign in to your BazarMart BD account and visit the Track Order or Account page to view live status updates, courier tracking codes (once dispatched), and downloadable PDF receipts.',
                ],
              },
              {
                id: 'cancel',
                heading: '7. Can I change or cancel an order after placing it?',
                body: [
                  'Before dispatch, please call or message us on WhatsApp with your order number to request a size/address update or cancellation. Once handed over to the courier, changes or cancellations may no longer be possible.',
                ],
              },
              {
                id: 'coupon',
                heading: '8. How do coupon codes work?',
                body: [
                  'Enter any active BazarMart BD promo code on a product page, cart, or checkout page and click Apply. One coupon applies per order, and minimum spend or expiry rules may apply.',
                ],
              },
              {
                id: 'qa-reviews',
                heading: '9. How can I ask about sizing, fabric, or product details before buying?',
                body: [
                  'Use the Size Chart (on applicable apparel and footwear) and the Product Q&A section on any product page, or tap the WhatsApp button for a quick direct answer from our team.',
                ],
              },
              {
                id: 'support',
                heading: '10. How can I contact customer support?',
                body: [
                  `Call: ${ctx.phone} · WhatsApp: ${ctx.whatsapp} · Email: ${ctx.email} (${ctx.hours}). Sharing your Order Number helps us resolve your request faster.`,
                ],
              },
            ],
          };

    case 'shipping-policy':
      return isBn
        ? {
            title: 'শিপিং ও ডেলিভারি নীতি',
            subtitle: 'সারা বাংলাদেশে ডেলিভারি কভারেজ, সময়সূচি, চার্জ ও ক্যাশ অন ডেলিভারির বিস্তারিত নিয়মাবলি।',
            lastUpdated,
            effectiveLabel,
            highlights: [
              { label: 'ঢাকার ভেতরে', value: insideStr },
              { label: 'ঢাকার বাইরে', value: outsideStr },
              { label: 'কভারেজ', value: '৬৪ জেলা' },
            ],
            sections: [
              {
                id: 'coverage-charges',
                heading: '১. ডেলিভারি এলাকা ও চার্জ',
                body: [
                  `আমরা বাংলাদেশের ৮টি বিভাগ ও ৬৪টি জেলায় বিশ্বস্ত কুরিয়ার পার্টনারের মাধ্যমে পণ্য ডেলিভারি করি। বর্তমান ডেলিভারি চার্জ: ঢাকার ভেতরে ${insideStr} এবং ঢাকার বাইরে ${outsideStr}${pendingNote}`,
                  freeDeliverySentenceBn,
                  'কার্ট, চেকআউট ও ইনভয়েসে পণ্যের মূল্য, ডিসকাউন্ট ও প্রযোজ্য ডেলিভারি চার্জ স্পষ্টভাবে আলাদা করে দেখানো হয়। ভারী, বড় আকারের বা একাধিক সাপ্লায়ারের পার্সেলের ক্ষেত্রে ডেলিভারি চার্জে পরিবর্তন প্রযোজ্য হলে ডিসপ্যাচের আগে গ্রাহককে জানিয়ে অনুমতি নেওয়া হবে।',
                ],
              },
              {
                id: 'processing-time',
                heading: '২. অর্ডার প্রসেসিং ও ডিসপ্যাচ সময়',
                body: [
                  'অর্ডার জমা দেওয়ার পর আমাদের টিম সাধারণত ২৪ ঘণ্টার মধ্যে স্টক, ভ্যারিয়েন্ট ও ঠিকানা যাচাই করে। নিশ্চিতকরণের পর কুরিয়ার পার্টনারের কাছে পার্সেল হস্তান্তর করা হয়।',
                  'সাধারণত যেসব তথ্য নিশ্চিত হওয়া না গেলে ডিসপ্যাচে বিলম্ব হতে পারে: অসম্পূর্ণ ঠিকানা, বন্ধ মোবাইল নম্বর অথবা ডবল/অস্বাভাবিক অর্ডার।',
                ],
              },
              {
                id: 'estimated-delivery',
                heading: '৩. আনুমানিক ডেলিভারি সময়',
                body: [
                  'ডিসপ্যাচ হওয়ার পর জেলা ও কুরিয়ার রুট অনুযায়ী আনুমানিক সময়:',
                ],
                bullets: [
                  'ঢাকা সিটি: ১–৩ কার্যদিবস।',
                  'ঢাকার পার্শ্ববর্তী এলাকা ও বিভাগীয় শহর: ২–৪ কার্যদিবস।',
                  'অন্যান্য জেলা ও উপজেলা: ৩–৬ কার্যদিবস।',
                ],
                note: 'সরকারি ছুটি, প্রাকৃতিক দুর্যোগ, হরতাল/অবরোধ বা কুরিয়ার নেটওয়ার্ক জটের কারণে অতিরিক্ত সময় লাগতে পারে।',
              },
              {
                id: 'payment-terms',
                heading: '৪. পেমেন্ট পদ্ধতি (পূর্ণ ক্যাশ অন ডেলিভারি)',
                body: [
                  'সকল সাধারণ অর্ডার পূর্ণ ক্যাশ অন ডেলিভারিতে (COD) সম্পন্ন হয়। অর্ডার করার সময় কোনো অগ্রিম পেমেন্ট বা অগ্রিম ডেলিভারি চার্জ নেওয়া হয় না (এখন পরিশোধ: ৳০)। পণ্য হাতে পেয়ে সর্বমোট নিশ্চিতকৃত মূল্য পরিশোধ করবেন।',
                ],
              },
              {
                id: 'tracking-delivery',
                heading: '৫. পার্সেল ট্র্যাকিং ও গ্রহণ',
                body: [
                  'ডিসপ্যাচের পর আপনার অ্যাকাউন্টের অর্ডার পেজে কুরিয়ার নাম ও ট্র্যাকিং কোড যুক্ত করা হয়। ডেলিভারির সময় কুরিয়ার রাইডার সাধারণত আপনার দেওয়া মোবাইল নম্বরে কল করবেন—অনুগ্রহ করে ফোন চালু ও রিচেবল রাখুন।',
                  'কোনো পার্সেল পরপর ২–৩ বার চেষ্টা করেও গ্রহণ না করলে বা ঠিকানা ভুল থাকায় ফেরত এলে, পুনরায় ডেলিভারির জন্য অতিরিক্ত কুরিয়ার চার্জ প্রযোজ্য হতে পারে।',
                ],
              },
              {
                id: 'damaged-transit',
                heading: '৬. ডেলিভারির সময় ক্ষতিগ্রস্ত প্যাকেজ',
                body: [
                  'পার্সেলের প্যাকেট ছেঁড়া, ভেজা বা স্পষ্টভাবে ক্ষতিগ্রস্ত দেখলে গ্রহণ করার আগে রাইডারের সামনে ছবি ও ভিডিও রাখুন এবং সঙ্গে সঙ্গে আমাদের কল বা WhatsApp-এ জানান। আমাদের টিম দ্রুত পরবর্তী ব্যবস্থা নেবে।',
                ],
              },
            ],
          }
        : {
            title: 'Shipping & Delivery Policy',
            subtitle: 'Nationwide Bangladesh delivery coverage, dispatch timelines, transparent charges, and Full COD terms.',
            lastUpdated,
            effectiveLabel,
            highlights: [
              { label: 'Inside Dhaka', value: insideStr },
              { label: 'Outside Dhaka', value: outsideStr },
              { label: 'Coverage', value: '64 Districts' },
            ],
            sections: [
              {
                id: 'coverage-charges',
                heading: '1. Delivery Coverage & Charges',
                body: [
                  `We ship across all 8 divisions and 64 districts in Bangladesh via courier partners. Current standard delivery charges: Inside Dhaka ${insideStr} and Outside Dhaka ${outsideStr}.${pendingNote}`,
                  freeDeliverySentenceEn,
                  'Product subtotal, applicable discounts, and delivery fees are itemized separately at cart, checkout, and on receipts. If oversized, multi-parcel, or remote-area shipments require an adjusted fee, our team notifies you for confirmation prior to dispatch.',
                ],
              },
              {
                id: 'processing-time',
                heading: '2. Order Processing & Verification',
                body: [
                  'Orders are typically reviewed for stock availability, variant/size accuracy, and address completeness within 24 hours of placement before handover to our courier partner.',
                  'Dispatch may be delayed if a delivery address is incomplete, the contact number is unreachable, or additional verification is required.',
                ],
              },
              {
                id: 'estimated-delivery',
                heading: '3. Estimated Delivery Windows',
                body: [
                  'Following dispatch, typical delivery timelines are:',
                ],
                bullets: [
                  'Inside Dhaka Metro: 1–3 business days.',
                  'Dhaka suburbs & divisional cities: 2–4 business days.',
                  'Other districts & upazilas: 3–6 business days.',
                ],
                note: 'Timelines are estimates and may vary due to public holidays, severe weather, road disruptions, or courier transit volume.',
              },
              {
                id: 'payment-terms',
                heading: '4. Payment Terms (Full Cash on Delivery)',
                body: [
                  'Standard orders operate on Full Cash on Delivery (COD). Pay now is ৳0—no mandatory advance payment or advance delivery charge is required. The full confirmed order total is payable when your parcel is delivered.',
                ],
              },
              {
                id: 'tracking-delivery',
                heading: '5. Parcel Tracking & Receiving',
                body: [
                  'Once dispatched, courier provider and tracking details appear in your signed-in Account order history. Courier riders typically call your provided mobile number before arrival—please keep your phone reachable.',
                  'If a parcel is returned due to unreachable phone numbers, incorrect addresses, or repeated missed attempts, a re-delivery fee may apply.',
                ],
              },
              {
                id: 'damaged-transit',
                heading: '6. Damaged Packages in Transit',
                body: [
                  'If a package arrives visibly torn, wet, or crushed, please document it with photos or video in front of the rider and notify our support team immediately via phone or WhatsApp so we can assist promptly.',
                ],
              },
            ],
          };

    case 'return-policy':
      return isBn
        ? {
            title: 'রিটার্ন, এক্সচেঞ্জ ও রিফান্ড নীতি',
            subtitle: 'ক্ষতিগ্রস্ত, ত্রুটিপূর্ণ, ভুল পণ্য বা এক্সচেঞ্জ সংক্রান্ত স্পষ্ট ও ন্যায্য নির্দেশিকা।',
            lastUpdated,
            effectiveLabel,
            highlights: [
              { label: 'রিভিউ সময়সীমা', value: `ডেলিভারির ${returnDaysStr} দিন` },
              { label: 'প্রয়োজনীয় প্রমাণ', value: 'ছবি / আনবক্সিং ভিডিও' },
              { label: 'সমাধান', value: 'রিপ্লেসমেন্ট / রিফান্ড' },
            ],
            sections: [
              {
                id: 'eligibility',
                heading: '১. রিটার্ন বা রিপ্লেসমেন্টের যোগ্য ক্ষেত্রসমূহ',
                body: [
                  `পণ্য ডেলিভারি পাওয়ার ${returnDaysStr} দিনের মধ্যে নিচের যেকোনো কারণে আপনি রিটার্ন বা রিপ্লেসমেন্ট অনুরোধ করতে পারবেন:`,
                ],
                bullets: [
                  'ক্ষতিগ্রস্ত বা ভাঙা পণ্য পৌঁছালে।',
                  'উৎপাদনজনিত ত্রুটি থাকলে বা পণ্য সঠিকভাবে কাজ না করলে।',
                  'নিশ্চিতকৃত অর্ডারের চেয়ে ভিন্ন পণ্য, রঙ বা সাইজ পৌঁছালে।',
                  'অর্ডারের কোনো অংশ বা আনুষঙ্গিক সামগ্রী অনুপস্থিত থাকলে।',
                ],
              },
              {
                id: 'condition-proof',
                heading: '২. পণ্যের অবস্থা ও প্রয়োজনীয় প্রমাণ',
                body: [
                  'রিভিউ দ্রুত ও সঠিকভাবে সম্পন্ন করতে অনুগ্রহ করে নিচের শর্তগুলো মেনে চলুন:',
                ],
                bullets: [
                  'পণ্যটি অব্যবহৃত, অধৌত এবং বিক্রয়যোগ্য অবস্থায় মূল প্যাকেজিং, ট্যাগ, বক্স, ওয়ারেন্টি কার্ড ও সব আনুষঙ্গিক সামগ্রীসহ অক্ষত থাকতে হবে।',
                  'পার্সেল খোলার সময় আনবক্সিং ভিডিও অথবা সমস্যাটির স্পষ্ট ছবি সংরক্ষণ করুন।',
                  'অ্যাকাউন্টের অর্ডার পেজ অথবা WhatsApp-এ অর্ডার নম্বর ও প্রমাণ জমা দিন।',
                ],
              },
              {
                id: 'non-returnable',
                heading: '৩. যেসব পণ্য সাধারণত রিটার্নযোগ্য নয়',
                body: [
                  'স্বাস্থ্যবিধি, নিরাপত্তা এবং পণ্যের প্রকৃতির কারণে নিচের পণ্যগুলো সাধারণত রিটার্ন বা এক্সচেঞ্জের আওতায় পড়ে না (তবে ভাঙা/ভুল পণ্য পৌঁছালে আমাদের টিম তা অবশ্যই যাচাই করবে):',
                ],
                bullets: [
                  'ব্যবহৃত, ধৌত, ক্ষতিগ্রস্ত বা ট্যাগ/সিল খোলা পোশাক ও জুতা।',
                  'ব্যক্তিগত ও হাইজিন পণ্য: অন্তর্বাস, প্রসাধনী, স্কিনকেয়ার, পারফিউম/আতর (সিল খোলা হলে)।',
                  'পচনশীল বা খাদ্যসামগ্রী ও অর্গানিক গ্রোসারি (সিল খোলা হলে)।',
                  'কাস্টমাইজড বা ব্যক্তিগতভাবে প্রস্তুতকৃত উপহার সামগ্রী।',
                ],
              },
              {
                id: 'change-of-mind',
                heading: '৪. পছন্দ পরিবর্তন বা সাইজ এক্সচেঞ্জ',
                body: [
                  'পছন্দ পরিবর্তন বা সাইজ পরিবর্তনের অনুরোধ পণ্যের ধরন, স্টক প্রাপ্যতা এবং সাপ্লায়ার শর্তের ওপর নির্ভরশীল। এ ধরনের ক্ষেত্রে এক্সচেঞ্জ বা রিটার্নের আগে আমাদের সাপোর্ট টিমের অনুমোদন প্রয়োজন এবং প্রযোজ্য কুরিয়ার ডেলিভারি চার্জ গ্রাহককে বহন করতে হতে পারে।',
                ],
              },
              {
                id: 'process',
                heading: '৫. রিটার্ন অনুরোধ করার ধাপ',
                body: [
                  'সহজ ৩ ধাপে আপনার অনুরোধ জমা দিন:',
                ],
                bullets: [
                  'ধাপ ১: লগইন করে "অ্যাকাউন্ট → আমার অর্ডার" থেকে "রিটার্ন রিকোয়েস্ট" জমা দিন (কারণ ও ছবি যুক্ত করে) অথবা WhatsApp-এ যোগাযোগ করুন।',
                  'ধাপ ২: আমাদের টিম আপনার তথ্য ও প্রমাণ যাচাই করে পরবর্তী পিকআপ বা কুরিয়ার নির্দেশনা জানাবে।',
                  'ধাপ ৩: পণ্যটি ফেরত এসে মান যাচাই সম্পন্ন হলে রিপ্লেসমেন্ট পাঠানো হবে অথবা রিফান্ড অনুমোদন করা হবে।',
                ],
              },
              {
                id: 'refund-timeline',
                heading: '৬. রিফান্ড পদ্ধতি ও সময়সীমা',
                body: [
                  'রিটার্ন অনুমোদন এবং পণ্য আমাদের টিমের কাছে নিরাপদে পৌঁছানোর পর উপযুক্ত ক্ষেত্রে রিপ্লেসমেন্ট পাঠানো হয় অথবা গ্রাহকের সাথে পারস্পরিক সম্মত উপায়ে (যেমন মোবাইল ব্যাংকিং বা ব্যাংক ট্রান্সফার) রিফান্ড সম্পন্ন করা হয়। সাধারণত অনুমোদনের পর ৩–৭ কার্যদিবসের মধ্যে রিফান্ড প্রক্রিয়া সম্পন্ন করার চেষ্টা করা হয়।',
                ],
              },
            ],
          }
        : {
            title: 'Return, Exchange & Refund Policy',
            subtitle: 'Fair, transparent guidelines for damaged, defective, incorrect, and exchange requests.',
            lastUpdated,
            effectiveLabel,
            highlights: [
              { label: 'Review Window', value: `${returnDaysStr} Days from Delivery` },
              { label: 'Evidence Needed', value: 'Photos / Unboxing Video' },
              { label: 'Resolution', value: 'Replacement or Refund' },
            ],
            sections: [
              {
                id: 'eligibility',
                heading: '1. Eligible Reasons for Return or Replacement',
                body: [
                  `You may submit a return or replacement request within ${returnDaysStr} days of delivery for any of the following issues:`,
                ],
                bullets: [
                  'The item arrived visibly damaged or broken.',
                  'The item has a manufacturing defect or fails to function as described.',
                  'You received a different product, color, or size than confirmed in your order.',
                  'Parts or accessories included in the product listing are missing.',
                ],
              },
              {
                id: 'condition-proof',
                heading: '2. Required Condition & Proof',
                body: [
                  'To help us review and resolve claims smoothly, please ensure:',
                ],
                bullets: [
                  'The product remains unused, unwashed, and in its original packaging with all tags, box, warranty cards, and accessories intact.',
                  'Clear photos or a brief unboxing video documenting the issue are included.',
                  'Your request references your BazarMart BD Order Number.',
                ],
              },
              {
                id: 'non-returnable',
                heading: '3. Non-Returnable Categories',
                body: [
                  'For hygiene, safety, and product integrity reasons, the following items are generally not eligible for return (except when delivered damaged, expired, or incorrect, which our team will always review):',
                ],
                bullets: [
                  'Items that have been used, washed, altered, or returned without original tags/seals.',
                  'Hygiene and personal-care products such as undergarments, opened cosmetics, skincare, or opened fragrances/attar.',
                  'Perishable food or opened organic grocery items.',
                  'Customized or personalized gift items.',
                ],
              },
              {
                id: 'change-of-mind',
                heading: '4. Change-of-Mind & Size Exchanges',
                body: [
                  'Change-of-mind returns or size exchanges depend on product category, stock availability, and condition. Please contact our support team for prior approval before sending any item back. Return/re-dispatch courier charges may apply for non-defective exchanges.',
                ],
              },
              {
                id: 'process',
                heading: '5. How to Submit a Request',
                body: [
                  'Follow three straightforward steps:',
                ],
                bullets: [
                  'Step 1: Sign in to Account → Orders and submit an in-app Return Request with your reason and photos, or message us on WhatsApp.',
                  'Step 2: Our team reviews your evidence and shares pickup or courier return instructions.',
                  'Step 3: Once the returned parcel is received and verified, we dispatch a replacement or process your approved refund.',
                ],
              },
              {
                id: 'refund-timeline',
                heading: '6. Refund Method & Timeline',
                body: [
                  'After a return is approved and the item is inspected, eligible claims are resolved via replacement or refund using a mutually agreed payment method (such as mobile financial service or bank transfer). Approved refunds are typically processed within 3–7 business days.',
                ],
              },
            ],
          };

    case 'privacy-policy':
      return isBn
        ? {
            title: 'প্রাইভেসি পলিসি',
            subtitle: `${ctx.storeName} কীভাবে আপনার ব্যক্তিগত তথ্য সংগ্রহ, ব্যবহার, সংরক্ষণ ও সুরক্ষিত রাখে।`,
            lastUpdated,
            effectiveLabel,
            sections: [
              {
                id: 'overview',
                heading: '১. পরিচিতি',
                body: [
                  `${ctx.storeName} (${ctx.domain}) আপনার গোপনীয়তাকে সর্বোচ্চ সম্মান করে। এই প্রাইভেসি পলিসিতে ব্যাখ্যা করা হয়েছে আপনি যখন আমাদের ওয়েবসাইট ভিজিট করেন, অ্যাকাউন্ট তৈরি করেন, পণ্য অর্ডার করেন, রিভিউ/প্রশ্ন পোস্ট করেন অথবা আমাদের সাথে যোগাযোগ করেন তখন আমরা কোন তথ্য সংগ্রহ করি এবং তা কীভাবে সুরক্ষিত রাখি।`,
                ],
              },
              {
                id: 'information-we-collect',
                heading: '২. আমরা যে তথ্যগুলো সংগ্রহ করি',
                body: [
                  'সেবা প্রদানের জন্য কেবল প্রয়োজনীয় তথ্যই সংগ্রহ করা হয়:',
                ],
                bullets: [
                  'পরিচিতি ও যোগাযোগের তথ্য: আপনার নাম, বাংলাদেশি মোবাইল নম্বর, ঐচ্ছিক ইমেইল ঠিকানা এবং ডেলিভারি ঠিকানা (বিভাগ, জেলা, এলাকা ও নির্দেশনা)।',
                  'অর্ডার ও লেনদেন সংক্রান্ত তথ্য: অর্ডারকৃত পণ্য, ভ্যারিয়েন্ট, মূল্য, ডিসকাউন্ট, ডেলিভারি স্ট্যাটাস ও রসিদ/ইনভয়েসের তথ্য।',
                  'অ্যাকাউন্ট নিরাপত্তা তথ্য: Firebase Authentication-এর মাধ্যমে নিরাপদ সাইন-ইন ও সেশন টোকেন (পাসওয়ার্ড কখনো সাধারণ টেক্সট হিসেবে সংরক্ষিত হয় না)।',
                  'ইউজার কনটেন্ট: আপনি নিজে রিভিউ, প্রশ্ন (Q&A) বা রিটার্ন অনুরোধে যে লেখা ও ছবি আপলোড করেন।',
                  'টেকনিক্যাল ও ব্যবহারের তথ্য: ব্রাউজার ধরন, ডিভাইসের ভাষা পছন্দ, ওয়েবসাইটের ত্রুটি নির্ণয় এবং (সক্রিয় থাকলে) অ্যানালিটিক্স ইভেন্ট।',
                ],
              },
              {
                id: 'how-we-use',
                heading: '৩. তথ্যের ব্যবহার',
                body: [
                  'সংগ্রহকৃত তথ্য নিচের উদ্দেশ্যে ব্যবহৃত হয়:',
                ],
                bullets: [
                  'অর্ডার গ্রহণ, যাচাই, প্যাকেজিং ও কুরিয়ারের মাধ্যমে ডেলিভারি সমন্বয় করা।',
                  'অর্ডার স্ট্যাটাস আপডেট (Confirmed, Shipped, Delivered) ও গ্রাহক সহায়তা প্রদান।',
                  'রিটার্ন/রিপ্লেসমেন্ট অনুরোধ যাচাই ও সমাধান করা।',
                  'ভুয়া অর্ডার, বট/স্প্যাম ও অননুমোদিত প্রবেশ প্রতিরোধ করা।',
                  'ওয়েবসাইটের পণ্য নির্বাচন, সার্চ অভিজ্ঞতা ও পারফরম্যান্স উন্নত করা।',
                ],
                note: 'আমরা কখনোই আপনার ব্যক্তিগত ফোন নম্বর, ঠিকানা বা ইমেইল তৃতীয় পক্ষের কাছে বিক্রি করি না।',
              },
              {
                id: 'third-parties',
                heading: '৪. তৃতীয় পক্ষের সেবা ও শেয়ারিং',
                body: [
                  'অর্ডার সম্পন্ন ও নিরাপদ সেবা পরিচালনার জন্য শুধু প্রয়োজনীয় অংশটুকু বিশ্বস্ত সার্ভিস প্রোভাইডারের সাথে ব্যবহৃত হতে পারে:',
                ],
                bullets: [
                  'কুরিয়ার পার্টনার (যেমন Steadfast, Pathao, RedX ইত্যাদি): পার্সেল পৌঁছানোর জন্য কেবল নাম, মোবাইল নম্বর ও ডেলিভারি ঠিকানা।',
                  'ক্লাউড ও অথেনটিকেশন সেবা: Google Firebase (ডাটাবেস, অথেনটিকেশন ও App Check/reCAPTCHA বট সুরক্ষা)।',
                  'ফাইল ও ছবি স্টোরেজ: আপনি রিভিউ/রিটার্নে যে ছবি আপলোড করেন তা নিরাপদ ক্লাউড স্টোরেজে (Cloudflare R2, Cloudinary বা ImgBB) সংরক্ষিত হয়।',
                  'ঠিকানা সার্চ (ঐচ্ছিক): চেকআউটে ঠিকানা সাজেশনের জন্য Google Maps Platform ব্যবহৃত হতে পারে, যা Google-এর প্রাইভেসি পলিসি (https://policies.google.com/privacy) অনুসরণ করে।',
                  'অ্যানালিটিক্স ও অ্যাড ট্র্যাকিং (সক্রিয় থাকলে): Google Analytics 4 (GA4) ও Meta Pixel ওয়েবসাইটের ব্যবহার ও বিজ্ঞাপনের কার্যকারিতা পরিমাপে ব্যবহৃত হতে পারে।',
                ],
              },
              {
                id: 'security',
                heading: '৫. তথ্যের সুরক্ষা ও সংরক্ষণ',
                body: [
                  'আপনার তথ্য সুরক্ষায় আমরা এনক্রিপ্টেড HTTPS কানেকশন, সার্ভার-সাইড অ্যাক্সেস কন্ট্রোল, সুরক্ষিত ডেটাবেস নিরাপত্তা ব্যবস্থা এবং বট/স্প্যাম প্রতিরোধ ব্যবস্থা ব্যবহার করি। অর্ডার ও হিসাবরক্ষণের প্রয়োজনীয় সময় পর্যন্ত তথ্য সংরক্ষণ করা হয় এবং আইনি প্রয়োজন ছাড়া অন্য কোনো উদ্দেশ্যে রাখা হয় না।',
                ],
              },
              {
                id: 'your-rights',
                heading: '৬. আপনার অধিকার',
                body: [
                  'আপনার সংরক্ষিত তথ্য সম্পর্কে আপনি যেকোনো সময় নিচের অনুরোধ করতে পারেন:',
                ],
                bullets: [
                  'আপনার অ্যাকাউন্টের প্রোফাইল ও ঠিকানা তথ্য দেখা বা সংশোধন করা।',
                  'অ্যাকাউন্ট মুছে ফেলা বা ব্যক্তিগত তথ্য সংশোধনের অনুরোধ করা (আইনগত বা চলমান অর্ডারের রেকর্ড ব্যতীত)।',
                  'যেকোনো প্রাইভেসি সংক্রান্ত প্রশ্ন বা অভিযোগ সরাসরি আমাদের সাপোর্টে জানানো।',
                ],
              },
              {
                id: 'privacy-contact',
                heading: '৭. যোগাযোগ',
                body: [
                  `প্রাইভেসি বা আপনার ডেটা সংক্রান্ত যেকোনো প্রশ্নে যোগাযোগ করুন: ইমেইল ${ctx.email} · কল/WhatsApp ${ctx.whatsapp} · ঠিকানা: ${ctx.address}।`,
                ],
              },
            ],
          }
        : {
            title: 'Privacy Policy',
            subtitle: `How ${ctx.storeName} collects, uses, protects, and handles your personal information.`,
            lastUpdated,
            effectiveLabel,
            sections: [
              {
                id: 'overview',
                heading: '1. Introduction',
                body: [
                  `${ctx.storeName} (${ctx.domain}) respects your privacy. This Privacy Policy explains what information we collect when you browse our website, create an account, place an order, submit reviews/questions, or contact support, and how we keep that information safe.`,
                ],
              },
              {
                id: 'information-we-collect',
                heading: '2. Information We Collect',
                body: [
                  'We collect only the information needed to operate our store and fulfill your orders:',
                ],
                bullets: [
                  'Identity & Contact Details: Name, Bangladesh mobile number, optional email address, and delivery address (division, district, area, and delivery instructions).',
                  'Order & Transaction Records: Ordered products, variants, prices, discounts, delivery status, and receipt details.',
                  'Account & Security Data: Secure authentication identifiers and session tokens managed through Firebase Authentication (passwords are never stored in plain text).',
                  'User-Generated Content: Reviews, Q&A questions, return reasons, and photos you voluntarily upload.',
                  'Technical & Usage Data: Browser preferences, language selection, basic diagnostics, and (where enabled) analytics events.',
                ],
              },
              {
                id: 'how-we-use',
                heading: '3. How We Use Your Information',
                body: [
                  'We use collected information solely to:',
                ],
                bullets: [
                  'Process, verify, pack, and coordinate courier delivery of your orders.',
                  'Send order status updates (Confirmed, Shipped, Delivered) and provide customer support.',
                  'Review and resolve return, replacement, or refund requests.',
                  'Prevent fraudulent orders, bots, spam, and unauthorized access.',
                  'Improve product discovery, search relevance, and overall storefront reliability.',
                ],
                note: 'We never sell your phone number, email address, or delivery details to third parties.',
              },
              {
                id: 'third-parties',
                heading: '4. Third-Party Services & Sharing',
                body: [
                  'To deliver orders and operate securely, limited necessary data may be processed by trusted service providers:',
                ],
                bullets: [
                  'Courier Partners (e.g., Steadfast, Pathao, RedX): Only recipient name, mobile number, and delivery address required to deliver your parcel.',
                  'Cloud & Security Infrastructure: Google Firebase (database, authentication, and App Check / reCAPTCHA bot protection).',
                  'Media Hosting: Photos uploaded for reviews or returns are stored via Cloudflare R2, Cloudinary, or ImgBB.',
                  'Checkout Address Search (Optional): Powered by Google Maps Platform, governed by Google’s Privacy Policy (https://policies.google.com/privacy).',
                  'Analytics & Advertising Measurement (when enabled): Google Analytics 4 (GA4) and Meta Pixel may measure site traffic and conversion events.',
                ],
              },
              {
                id: 'security',
                heading: '5. Data Security & Retention',
                body: [
                  'We protect customer records using HTTPS encryption, strict database access rules, server-side authorization checks, and automated abuse prevention. Order records are retained as long as needed for fulfillment, after-sales support, and legitimate accounting obligations.',
                ],
              },
              {
                id: 'your-rights',
                heading: '6. Your Choices & Rights',
                body: [
                  'You may contact us at any time to:',
                ],
                bullets: [
                  'Review or update your saved profile and delivery address information.',
                  'Request correction or deletion of your account data (excluding active orders or records required by law).',
                  'Ask any question or raise a concern regarding how your information is handled.',
                ],
              },
              {
                id: 'privacy-contact',
                heading: '7. Contact Us',
                body: [
                  `For privacy or data-related inquiries, reach us at: Email ${ctx.email} · Call/WhatsApp ${ctx.whatsapp} · Address: ${ctx.address}.`,
                ],
              },
            ],
          };

    case 'terms':
      return isBn
        ? {
            title: 'ব্যবহারের শর্তাবলি (Terms of Service)',
            subtitle: `${ctx.storeName} (${ctx.domain}) ওয়েবসাইট ব্যবহার ও পণ্য ক্রয়ের পূর্ণাঙ্গ শর্তাবলি।`,
            lastUpdated,
            effectiveLabel,
            sections: [
              {
                id: 'acceptance',
                heading: '১. শর্তাবলিতে সম্মতি',
                body: [
                  `${ctx.storeName} (${ctx.domain}) ভিজিট করা, অ্যাকাউন্ট তৈরি করা অথবা কোনো অর্ডার প্লেস করার মাধ্যমে আপনি এই ব্যবহারের শর্তাবলি, আমাদের প্রাইভেসি পলিসি, শিপিং নীতি এবং রিটার্ন নীতি মেনে নিচ্ছেন। এই শর্তগুলোর সাথে একমত না হলে অনুগ্রহ করে ওয়েবসাইটটি ব্যবহার করবেন না।`,
                ],
              },
              {
                id: 'eligibility-account',
                heading: '২. ব্যবহারকারীর যোগ্যতা ও অ্যাকাউন্টের দায়িত্ব',
                body: [
                  'সঠিক ও সম্পূর্ণ নাম, সচল বাংলাদেশি মোবাইল নম্বর এবং সঠিক ডেলিভারি ঠিকানা প্রদান করা গ্রাহকের দায়িত্ব। আপনি আপনার অ্যাকাউন্টের লগইন তথ্য নিরাপদ রাখার জন্য দায়ী। ভুল বা ভুয়া তথ্য দিয়ে অর্ডার করলে অথবা অননুমোদিত কার্যকলাপ ধরা পড়লে আমরা যেকোনো অ্যাকাউন্ট বা অর্ডার স্থগিত/বাতিল করার অধিকার সংরক্ষণ করি।',
                ],
              },
              {
                id: 'product-pricing',
                heading: '৩. পণ্যের বিবরণ, ছবি ও মূল্য নির্ধারণ',
                body: [
                  'সকল মূল্য বাংলাদেশি টাকায় (৳) দেখানো হয়। স্ক্রিনের আলোকসজ্জা, ক্যামেরা বা ডিসপ্লে সেটিংসের কারণে বাস্তব পণ্যের রঙ ছবির তুলনায় সামান্য ভিন্ন হতে পারে।',
                  'আমরা সবসময় সঠিক মূল্য ও স্টকের তথ্য রাখার সর্বোচ্চ চেষ্টা করি। তবে কোনো অসাবধানতাবশত টাইপিং ভুল, সিস্টেম ত্রুটি বা সাপ্লায়ার স্টক শেষ হওয়ার ক্ষেত্রে অর্ডার ডিসপ্যাচের আগে সংশোধনের বা বাতিলের অধিকার আমাদের রয়েছে এবং গ্রাহককে সে বিষয়ে অবহিত করা হবে।',
                ],
              },
              {
                id: 'orders-cod',
                heading: '৪. অর্ডার গ্রহণ, ক্যাশ অন ডেলিভারি ও বাতিলকরণ',
                body: [
                  'ওয়েবসাইটে অর্ডার জমা দেওয়া একটি ক্রয় অনুরোধ হিসেবে গণ্য হয়। স্টক, মূল্য, কুপন ডিসকাউন্ট ও ডেলিভারি চার্জ যাচাইয়ের পর আমাদের টিম অর্ডার নিশ্চিত করলে তা চূড়ান্ত হয়।',
                ],
                bullets: [
                  'বর্তমানে সকল সাধারণ অর্ডার পূর্ণ ক্যাশ অন ডেলিভারিতে (এখন পরিশোধ: ৳০) গ্রহণ করা হয়।',
                  freeDeliverySentenceBn,
                  'ডেলিভারি চার্জ: ঢাকার ভেতরে ' + insideStr + ' ও ঢাকার বাইরে ' + outsideStr + '।',
                  'বারবার ভুয়া অর্ডার দেওয়া বা কোনো কারণ ছাড়াই নিশ্চিতকৃত পার্সেল গ্রহণে অস্বীকৃতি জানালে ভবিষ্যতে ওই নম্বর/অ্যাকাউন্টের জন্য অর্ডার সীমিত বা ব্লক করা হতে পারে।',
                ],
              },
              {
                id: 'coupons',
                heading: '৫. কুপন, ডিসকাউন্ট ও অফার',
                body: [
                  'যেকোনো প্রমোশনাল অফার, ফ্ল্যাশ সেল বা কুপন কোড নির্ধারিত মেয়াদ, ন্যূনতম অর্ডার মূল্য এবং স্টক থাকা সাপেক্ষে প্রযোজ্য। কুপন কোড নগদ টাকায় রূপান্তরযোগ্য নয় এবং পূর্ব ঘোষণা ছাড়াই অফারের শর্ত সংশোধন বা বন্ধ করা যেতে পারে।',
                ],
              },
              {
                id: 'user-content',
                heading: '৬. গ্রাহকের রিভিউ, প্রশ্নোত্তর ও আপলোডকৃত ছবি',
                body: [
                  'ওয়েবসাইটে রিভিউ, প্রশ্ন (Q&A) বা ছবি জমা দেওয়ার মাধ্যমে আপনি নিশ্চিত করছেন যে কনটেন্টটি আপনার নিজস্ব এবং সত্য। কোনো অশালীন, মিথ্যা, মানহানিকর, স্প্যাম, অবৈধ বা অন্যের অধিকার লঙ্ঘনকারী কনটেন্ট পোস্ট করা সম্পূর্ণ নিষিদ্ধ এবং তা পূর্ব নোটিশ ছাড়াই অপসারণ করা হতে পারে।',
                ],
              },
              {
                id: 'ip',
                heading: '৭. মেধাস্বত্ব ও ট্রেডমার্ক',
                body: [
                  'BazarMart BD নাম, লোগো, ডিজাইন, লেখার বিষয়বস্তু এবং মৌলিক ব্র্যান্ডিং উপাদানগুলো এই প্ল্যাটফর্মের নিজস্ব সম্পত্তি। লিখিত অনুমতি ছাড়া এগুলো বাণিজ্যিক কাজে কপি বা পুনর্ব্যবহার করা যাবে না। তৃতীয় পক্ষের পণ্যের নাম, ছবি ও ট্রেডমার্ক সংশ্লিষ্ট মালিকদের অধীন।',
                ],
              },
              {
                id: 'prohibited',
                heading: '৮. নিষিদ্ধ ব্যবহার',
                body: [
                  'ওয়েবসাইটের নিরাপত্তা বিঘ্নিত করা, অটোমেটেড বট/স্ক্র্যাপার দিয়ে অতিরিক্ত রিকোয়েস্ট পাঠানো, ভুয়া রিভিউ/অর্ডার তৈরি করা, ক্ষতিকর ফাইল আপলোড করা বা আইনবিরোধী যেকোনো কাজে এই প্ল্যাটফর্ম ব্যবহার করা কঠোরভাবে নিষিদ্ধ।',
                ],
              },
              {
                id: 'third-party-maps',
                heading: '৯. তৃতীয় পক্ষের লিংক ও Google Maps শর্তাবলি',
                body: [
                  'আমাদের সাইটে বাহ্যিক ভিডিও/সোশ্যাল লিংক থাকতে পারে, যেগুলোর নিজস্ব নীতিমালা রয়েছে। চেকআউটে ঐচ্ছিক ঠিকানা সার্চ Google Maps Platform দ্বারা পরিচালিত; এটি ব্যবহার করে আপনি Google Maps/Google Earth Additional Terms of Service (https://cloud.google.com/maps-platform/terms) মেনে নিচ্ছেন।',
                ],
              },
              {
                id: 'liability',
                heading: '১০. দায়বদ্ধতার সীমা',
                body: [
                  'প্রাকৃতিক দুর্যোগ, ইন্টারনেট/সার্ভার বিভ্রাট, কুরিয়ার বিলম্ব বা আমাদের নিয়ন্ত্রণের বাইরের কোনো পরিস্থিতির কারণে সৃষ্ট পরোক্ষ ক্ষতির জন্য BazarMart BD দায়ী থাকবে না। প্রযোজ্য ক্ষেত্রে আমাদের সর্বোচ্চ দায়বদ্ধতা সংশ্লিষ্ট অর্ডারের নিশ্চিতকৃত মূল্যের মধ্যেই সীমাবদ্ধ থাকবে।',
                ],
              },
              {
                id: 'governing-law',
                heading: '১১. আইন, নীতি পরিবর্তন ও যোগাযোগ',
                body: [
                  'এই শর্তাবলি বাংলাদেশের প্রচলিত আইন অনুযায়ী পরিচালিত হবে। সময়োপযোগী সেবা নিশ্চিত করতে আমরা যেকোনো সময় এই শর্তাবলি হালনাগাদ করতে পারি; পরিবর্তনের পর ওয়েবসাইট ব্যবহার অব্যাহত রাখলে তা নতুন শর্তে সম্মতি হিসেবে গণ্য হবে।',
                  `যেকোনো প্রশ্ন বা অভিযোগের জন্য যোগাযোগ করুন: ${ctx.phone} · ${ctx.email} · ঠিকানা: ${ctx.address}।`,
                ],
              },
            ],
          }
        : {
            title: 'Terms & Conditions (Terms of Service)',
            subtitle: `Complete terms governing access to and purchases from ${ctx.storeName} (${ctx.domain}).`,
            lastUpdated,
            effectiveLabel,
            sections: [
              {
                id: 'acceptance',
                heading: '1. Acceptance of Terms',
                body: [
                  `By visiting ${ctx.storeName} (${ctx.domain}), creating an account, or placing an order, you agree to these Terms of Service along with our Privacy Policy, Shipping Policy, and Return & Refund Policy. If you do not agree, please discontinue use of the site.`,
                ],
              },
              {
                id: 'eligibility-account',
                heading: '2. Eligibility & Account Responsibility',
                body: [
                  'You are responsible for providing accurate contact details, a reachable Bangladesh mobile number, and a complete delivery address. You are also responsible for safeguarding your account credentials. We reserve the right to suspend or cancel accounts or orders involving false details or abusive activity.',
                ],
              },
              {
                id: 'product-pricing',
                heading: '3. Product Information & Pricing Accuracy',
                body: [
                  'All prices are listed in Bangladeshi Taka (৳). Minor differences in product color may appear due to lighting or screen display settings.',
                  'While we strive for complete accuracy, pricing, stock, or typographical errors can occasionally occur. If an error affects your order, we reserve the right to correct or cancel it before dispatch and will notify you promptly.',
                ],
              },
              {
                id: 'orders-cod',
                heading: '4. Order Acceptance, Full COD & Cancellation',
                body: [
                  'Submitting an order on the website constitutes a purchase request. An order is finalized once our team reviews and confirms stock availability, final discount, and delivery charge.',
                ],
                bullets: [
                  'All standard orders currently use Full Cash on Delivery (Pay now: ৳0).',
                  freeDeliverySentenceEn,
                  `Standard delivery charges: Inside Dhaka ${insideStr}, Outside Dhaka ${outsideStr}.`,
                  'Repeated fake orders or refusing confirmed COD parcels without valid reason may result in future ordering restrictions for that phone number or account.',
                ],
              },
              {
                id: 'coupons',
                heading: '5. Coupons, Discounts & Promotions',
                body: [
                  'Promo codes, flash sales, and campaign offers are subject to expiry dates, minimum spend conditions, and available stock. Coupons have no cash value and offers may be adjusted or withdrawn without prior notice.',
                ],
              },
              {
                id: 'user-content',
                heading: '6. User Reviews, Q&A & Uploaded Media',
                body: [
                  'When you post reviews, questions, or photos, you confirm the content is genuine and belongs to you. Defamatory, misleading, obscene, unlawful, spam, or rights-infringing submissions are prohibited and may be removed without prior notice.',
                ],
              },
              {
                id: 'ip',
                heading: '7. Intellectual Property & Trademarks',
                body: [
                  'The BazarMart BD name, logos, design layout, copy, and original branding elements belong to this platform and may not be reused commercially without written permission. Third-party brand names and trademarks belong to their respective owners.',
                ],
              },
              {
                id: 'prohibited',
                heading: '8. Prohibited Conduct',
                body: [
                  'You agree not to disrupt site security, deploy automated bots or scrapers, submit fraudulent orders or reviews, upload malicious files, or use this platform for any unlawful purpose.',
                ],
              },
              {
                id: 'third-party-maps',
                heading: '9. Third-Party Links & Google Maps Terms',
                body: [
                  'Some product pages link to external video or social platforms governed by their own policies. Optional checkout address suggestions are powered by Google Maps Platform; by using address search, you agree to the Google Maps/Google Earth Additional Terms of Service (https://cloud.google.com/maps-platform/terms).',
                ],
              },
              {
                id: 'liability',
                heading: '10. Limitation of Liability',
                body: [
                  'BazarMart BD is not liable for indirect losses arising from force majeure events, courier transit delays, or temporary internet/service outages beyond our reasonable control. Where permitted by law, any direct liability is limited to the confirmed value of the relevant order.',
                ],
              },
              {
                id: 'governing-law',
                heading: '11. Governing Law, Updates & Contact',
                body: [
                  'These terms are governed by the applicable laws of Bangladesh. We may update these terms from time to time; continued use of the platform after updates indicates acceptance of the revised terms.',
                  `Questions or notices may be directed to: ${ctx.phone} · ${ctx.email} · Address: ${ctx.address}.`,
                ],
              },
            ],
          };

    case 'cookie-policy':
      return isBn
        ? {
            title: 'কুকি ও ব্রাউজার স্টোরেজ নীতি',
            subtitle: 'আমাদের ওয়েবসাইট কীভাবে কুকি, লোকাল স্টোরেজ এবং অ্যানালিটিক্স প্রযুক্তি ব্যবহার করে।',
            lastUpdated,
            effectiveLabel,
            sections: [
              {
                id: 'what-are-cookies',
                heading: '১. কুকি ও ব্রাউজার স্টোরেজ কী?',
                body: [
                  'কুকি এবং লোকাল স্টোরেজ হলো আপনার ব্রাউজারে সংরক্ষিত ছোট টেক্সট/ডেটা ফাইল, যা ওয়েবসাইটকে আপনার পছন্দ মনে রাখতে, শপিং কার্ট ধরে রাখতে এবং দ্রুত ও নিরাপদ অভিজ্ঞতা দিতে সাহায্য করে।',
                ],
              },
              {
                id: 'essential-storage',
                heading: '২. প্রয়োজনীয় (Essential) স্টোরেজ',
                body: [
                  'ওয়েবসাইটের মূল কার্যক্রম সচল রাখতে নিচের তথ্যগুলো আপনার ব্রাউজারে সংরক্ষিত থাকে:',
                ],
                bullets: [
                  'শপিং কার্ট, নির্বাচিত ভ্যারিয়েন্ট ও কুপন কোড।',
                  'উইশলিস্ট, সম্প্রতি দেখা পণ্য এবং সাম্প্রতিক সার্চ হিস্ট্রি।',
                  'ভাষা পছন্দ (বাংলা / English) এবং নির্বাচিত ডেলিভারি এলাকা।',
                  'নিরাপদ লগইন সেশন ও সিকিউরিটি/বট-সুরক্ষা টোকেন (Firebase Auth ও App Check)।',
                ],
              },
              {
                id: 'analytics-storage',
                heading: '৩. অ্যানালিটিক্স ও পারফরম্যান্স (সক্রিয় থাকলে)',
                body: [
                  'প্রযোজ্য ক্ষেত্রে ওয়েবসাইটের ভিজিটর সংখ্যা, জনপ্রিয় পণ্য এবং বিজ্ঞাপনের কার্যকারিতা বুঝতে Google Analytics 4 (GA4) এবং Meta Pixel ব্যবহার করা হতে পারে। এগুলো শুধুমাত্র সামগ্রিক পরিসংখ্যান ও কনভার্সন পরিমাপে সাহায্য করে।',
                ],
              },
              {
                id: 'managing-cookies',
                heading: '৪. কুকি ও স্টোরেজ নিয়ন্ত্রণ বা মুছে ফেলা',
                body: [
                  'আপনি যেকোনো সময় আপনার ব্রাউজারের Settings → Privacy / Site Data থেকে কুকি ও সংরক্ষিত ডেটা দেখতে, ব্লক করতে বা মুছে ফেলতে পারেন। তবে প্রয়োজনীয় স্টোরেজ বন্ধ করলে শপিং কার্ট, ভাষা নির্বাচন বা লগইন সেশন সঠিকভাবে কাজ নাও করতে পারে।',
                ],
              },
              {
                id: 'cookie-contact',
                heading: '৫. যোগাযোগ',
                body: [
                  `কুকি বা ব্রাউজার স্টোরেজ নীতি সম্পর্কে যেকোনো প্রশ্নে যোগাযোগ করুন: ${ctx.email} · WhatsApp: ${ctx.whatsapp}।`,
                ],
              },
            ],
          }
        : {
            title: 'Cookie & Browser Storage Policy',
            subtitle: 'How cookies, local storage, and optional analytics technologies support your experience.',
            lastUpdated,
            effectiveLabel,
            sections: [
              {
                id: 'what-are-cookies',
                heading: '1. What Are Cookies & Browser Storage?',
                body: [
                  'Cookies and browser local storage are small pieces of data saved on your device so a website can remember your shopping cart, language preferences, and security state across visits.',
                ],
              },
              {
                id: 'essential-storage',
                heading: '2. Essential Storage',
                body: [
                  'To keep core shopping functionality working smoothly, BazarMart BD stores the following locally in your browser:',
                ],
                bullets: [
                  'Shopping cart items, selected variants, and active coupon code.',
                  'Wishlist, recently viewed products, and recent search queries.',
                  'Display language (Bangla / English) and selected delivery zone.',
                  'Secure authentication session and bot-protection tokens (Firebase Auth & App Check).',
                ],
              },
              {
                id: 'analytics-storage',
                heading: '3. Optional Analytics & Measurement',
                body: [
                  'When enabled in store settings, Google Analytics 4 (GA4) and Meta Pixel may set cookies or send event signals to help measure traffic, product interest, and campaign performance in aggregate.',
                ],
              },
              {
                id: 'managing-cookies',
                heading: '4. Managing or Clearing Cookies',
                body: [
                  'You can view, restrict, or clear cookies and site data at any time through your browser Settings → Privacy / Site Data. Note that blocking essential storage may prevent your cart, wishlist, language choice, or login session from functioning properly.',
                ],
              },
              {
                id: 'cookie-contact',
                heading: '5. Contact Us',
                body: [
                  `If you have questions about this policy, please contact us at ${ctx.email} or WhatsApp ${ctx.whatsapp}.`,
                ],
              },
            ],
          };
  }
}

export const InfoPolicyPage: React.FC<{ kind: InfoPageKind }> = ({ kind }) => {
  const { settings, navigate } = useStore();
  const { lang } = useLanguage();
  const isBn = lang === 'bn';

  const phone = settings.supportPhoneDisplay?.trim() || SITE_CONFIG.contact.phoneDisplay;
  const whatsapp = settings.supportWhatsAppDisplay?.trim() || SITE_CONFIG.contact.whatsappDisplay;
  const email = settings.supportEmailDisplay?.trim() || SITE_CONFIG.contact.emailText;
  const address = SITE_CONFIG.contact.address;
  const hours = SITE_CONFIG.contact.hours;
  const storeName = settings.storeName?.trim() || SITE_CONFIG.brandName;
  const domain = settings.domain?.trim() || SITE_CONFIG.domain;

  const data = buildPageData(kind, lang, {
    insideDhaka: Number.isFinite(settings.deliveryChargeInsideDhaka)
      ? settings.deliveryChargeInsideDhaka
      : 70,
    outsideDhaka: Number.isFinite(settings.deliveryChargeOutsideDhaka)
      ? settings.deliveryChargeOutsideDhaka
      : 130,
    confirmed: settings.deliveryRatesConfirmed === true,
    freeDeliveryEnabled: Boolean(settings.freeDeliveryEnabled),
    freeDeliveryThreshold: Math.max(0, Math.round(Number(settings.freeDeliveryThreshold) || 0)),
    returnDays: Math.max(1, Math.round(Number(settings.defaultReturnDays) || 7)),
    phone,
    whatsapp,
    email,
    address,
    hours,
    storeName,
    domain,
  });

  const pageSchemas: Array<Record<string, unknown>> = [
    buildBreadcrumbSchema([
      { name: 'Home', path: '/' },
      { name: data.title, path: `/${kind}` },
    ]),
  ];
  if (kind === 'about') {
    pageSchemas.push(buildAboutPageSchema());
  } else if (kind === 'faq') {
    const faqSchema = buildFaqSchema(
      data.sections.map((section) => ({
        question: section.heading,
        answer: [...section.body, ...(section.bullets || []), section.note || '']
          .filter(Boolean)
          .join(' '),
      }))
    );
    if (faqSchema) pageSchemas.push(faqSchema);
  }

  usePageSeo(data.title, data.subtitle, {
    canonicalPath: `/${kind}`,
    structuredData: pageSchemas.length === 1 ? pageSchemas[0] : pageSchemas,
  });

  const handleNav = (path: string) => (e: React.MouseEvent<HTMLAnchorElement>) => {
    e.preventDefault();
    navigate(path);
  };

  return (
    <main className="max-w-5xl mx-auto px-4 lg:px-6 py-8 sm:py-10">
      {/* Breadcrumb */}
      <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs text-[#565959] mb-4">
        <a href="/" onClick={handleNav('/')} className="hover:text-[#007185] hover:underline">
          {isBn ? 'হোম' : 'Home'}
        </a>
        <ChevronRight className="w-3.5 h-3.5 text-[#94A3B8]" />
        <span className="text-[#0F1111] font-semibold">{data.title}</span>
      </nav>

      {/* Policy switcher strip */}
      <div className="flex flex-wrap gap-1.5 mb-5">
        {INFO_NAV_ITEMS.map((item) => {
          const active = item.kind === kind;
          return (
            <a
              key={item.kind}
              href={`/${item.kind}`}
              onClick={handleNav(`/${item.kind}`)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                active
                  ? 'bg-[#131921] text-white border-[#131921]'
                  : 'bg-white text-[#334155] border-[#CBD5E1] hover:border-[#007185] hover:text-[#007185]'
              }`}
            >
              {isBn ? item.bn : item.en}
            </a>
          );
        })}
      </div>

      <article className="bg-white rounded-2xl border border-[#D5D9D9] shadow-sm overflow-hidden">
        {/* Header */}
        <header className="px-6 sm:px-10 pt-8 pb-6 bg-gradient-to-b from-[#F8FAFC] to-white border-b border-[#E5E7EB]">
          <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-[#007185] uppercase tracking-wide mb-2">
            <ShieldCheck className="w-4 h-4" />
            <span>
              {isBn
                ? `${storeName} · তথ্য ও নীতিমালা`
                : `${storeName} · Information & Policies`}
            </span>
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[#0F1111] leading-tight">
            {data.title}
          </h1>
          <p className="text-sm sm:text-[15px] text-[#475569] mt-2 leading-relaxed max-w-3xl">
            {data.subtitle}
          </p>
          <div className="mt-4 inline-flex items-center gap-1.5 text-xs font-medium text-[#64748B]">
            <Clock className="w-3.5 h-3.5" />
            <span>
              {data.effectiveLabel}: <strong className="text-[#334155]">{data.lastUpdated}</strong>
            </span>
          </div>

          {data.highlights && data.highlights.length > 0 && (
            <div className="mt-6 grid grid-cols-1 sm:grid-cols-3 gap-3">
              {data.highlights.map((h) => (
                <div
                  key={h.label}
                  className="rounded-xl border border-[#E2E8F0] bg-white px-4 py-3"
                >
                  <p className="text-[11px] font-semibold text-[#64748B] uppercase tracking-wide">
                    {h.label}
                  </p>
                  <p className="text-sm font-extrabold text-[#0F1111] mt-0.5">{h.value}</p>
                </div>
              ))}
            </div>
          )}
        </header>

        <div className="px-6 sm:px-10 py-8 grid grid-cols-1 lg:grid-cols-[220px_1fr] gap-8">
          {/* Table of Contents */}
          <aside className="lg:sticky lg:top-24 lg:self-start">
            <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 space-y-2">
              <p className="text-[11px] font-bold text-[#475569] uppercase tracking-wider flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5" />
                <span>{isBn ? 'সূচিপত্র' : 'On this page'}</span>
              </p>
              <ul className="space-y-1.5">
                {data.sections.map((sec) => (
                  <li key={sec.id}>
                    <a
                      href={`#${sec.id}`}
                      className="block text-xs text-[#334155] hover:text-[#007185] hover:underline leading-snug"
                    >
                      {sec.heading}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          </aside>

          {/* Main Policy Content */}
          <div className="space-y-8 min-w-0">
            {data.sections.map((sec) => (
              <section key={sec.id} id={sec.id} className="scroll-mt-24 space-y-3">
                <h2 className="font-display text-lg sm:text-xl font-bold text-[#0F1111] pb-2 border-b border-[#F1F5F9]">
                  {sec.heading}
                </h2>
                {sec.body.map((para, i) => (
                  <p key={i} className="text-sm sm:text-[15px] text-[#334155] leading-7">
                    {para}
                  </p>
                ))}
                {sec.bullets && sec.bullets.length > 0 && (
                  <ul className="space-y-2 pt-1">
                    {sec.bullets.map((bullet, i) => (
                      <li key={i} className="flex items-start gap-2.5 text-sm text-[#334155] leading-relaxed">
                        <CheckCircle2 className="w-4 h-4 text-[#007185] shrink-0 mt-1" />
                        <span>{bullet}</span>
                      </li>
                    ))}
                  </ul>
                )}
                {sec.note && (
                  <p className="text-xs sm:text-sm text-[#475569] bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl px-4 py-3 leading-relaxed">
                    {sec.note}
                  </p>
                )}
              </section>
            ))}

            {/* Consistent Support Footer Box */}
            <div className="rounded-2xl border border-[#BFDBFE] bg-[#EFF6FF]/60 p-5 sm:p-6 space-y-3">
              <h3 className="font-display text-base font-bold text-[#0B1F3A]">
                {isBn ? 'আরও কিছু জানতে চান?' : 'Need help or clarification?'}
              </h3>
              <p className="text-xs sm:text-sm text-[#334155]">
                {isBn
                  ? 'আমাদের সাপোর্ট টিম সবসময় আপনার সহায়তায় প্রস্তুত। নিচের যেকোনো মাধ্যমে সরাসরি যোগাযোগ করুন:'
                  : 'Our support team is happy to help with orders, policies, returns, or product questions.'}
              </p>
              <div className="flex flex-wrap gap-2.5 pt-1 text-xs font-semibold">
                <a
                  href={`tel:${phone.replace(/[^\d+]/g, '')}`}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white border border-[#CBD5E1] text-[#0F1111] hover:border-[#007185]"
                >
                  <Phone className="w-3.5 h-3.5 text-[#007185]" />
                  <span>{phone}</span>
                </a>
                <a
                  href={buildWhatsAppUrl()}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#16A34A] hover:bg-[#15803D] text-white"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>WhatsApp</span>
                </a>
                <a
                  href={`mailto:${email}`}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white border border-[#CBD5E1] text-[#0F1111] hover:border-[#007185]"
                >
                  <Mail className="w-3.5 h-3.5 text-[#007185]" />
                  <span>{email}</span>
                </a>
              </div>
              <p className="text-[11px] text-[#475569] flex items-start gap-1.5 pt-1">
                <MapPin className="w-3.5 h-3.5 text-[#64748B] shrink-0 mt-0.5" />
                <span>{address}</span>
              </p>
            </div>
          </div>
        </div>
      </article>
    </main>
  );
};
