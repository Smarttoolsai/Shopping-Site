import type { PublicProduct } from '../types/commerce';

const IMG_EBOOK_ECOM = '/src/assets/images/ebook_ecommerce_guide_1797910270549.jpg';
const IMG_EBOOK_PROD = '/src/assets/images/ebook_productivity_handbook_1797910271427.jpg';
const IMG_EBOOK_CAT = '/src/assets/images/cat_ebooks_digital_1798905916158.jpg';
const IMG_DIGITAL_CAT = '/src/assets/images/cat_digital_products_v2_1798905939373.jpg';

const NOW = '2027-01-02T09:00:00.000Z';

/**
 * Starter KDP-style eBooks (with vector/illustrated readable pages so the
 * interactive Kindle-style Reader works immediately!) & Digital Products.
 * Any Firestore product with the same slug/id automatically takes precedence.
 */
export const BUILT_IN_DIGITAL_PRODUCTS: PublicProduct[] = [
  {
    id: 'ebook-smart-shopping-handbook',
    sku: 'EBK-KDP-001',
    slug: 'smart-shopping-ecommerce-handbook-bn',
    name: 'Smart Online Shopping & E-Commerce Handbook (KDP Edition)',
    nameBn: 'স্মার্ট অনলাইন শপিং ও ই-কমার্স হ্যান্ডবুক (KDP সংস্করণ)',
    categorySlug: 'ebooks-digital-books',
    categoryName: 'eBooks & Digital Books',
    subcategory: 'Business & Self-Help',
    brand: 'BazarMart BD Press',
    description:
      'A practical step-by-step illustrated guide covering safe online shopping, product quality inspection, smart budgeting, and building a customer-first e-commerce mindset in Bangladesh. Preview the first 2 pages free, read pay-per-page, or own the full eBook permanently.',
    descriptionBn:
      'বাংলাদেশে নিরাপদ অনলাইন শপিং, পণ্যের মান যাচাই, স্মার্ট বাজেটিং ও ই-কমার্সের মূল কৌশল নিয়ে সাজানো সচিত্র ই-বুক। প্রথম ২ পেজ সম্পূর্ণ ফ্রি পড়ুন, যত পেজ পড়বেন তত টাকা দিন অথবা একবারে পুরো বই কিনুন।',
    features: [
      'Amazon KDP-style interactive reader with Light, Sepia & Dark reading modes',
      'First 2 pages unlocked free as Look Inside preview',
      'Flexible choice: Pay-Per-Page (৳15/page) or Full Book (৳99 one-time)',
      'Clean vector-illustrated visual pages readable on any mobile or laptop',
    ],
    specs: [
      { label: 'Format', value: 'KDP Reader (Vector Pages / Digital)' },
      { label: 'Author', value: 'BazarMart BD Editorial Press' },
      { label: 'Language', value: 'বাংলা (Bengali)' },
      { label: 'Total Pages', value: '8 Illustrated Pages' },
      { label: 'Free Preview', value: 'Pages 1–2' },
    ],
    sellingPrice: 99,
    originalPrice: 120,
    stock: 999,
    images: [
      { url: IMG_EBOOK_ECOM, alt: 'Smart Online Shopping & E-Commerce Handbook eBook cover' },
      { url: IMG_EBOOK_CAT, alt: 'Digital e-reader preview' },
    ],
    variants: [],
    tags: ['featured', 'new'],
    seoTags: ['ebooks bangladesh', 'kdp ebook', 'online shopping guide pdf'],
    deliveryEstimateDhaka: 'Instant Digital Reader Access',
    deliveryEstimateOutside: 'Instant Digital Reader Access',
    returnWindowDays: 0,
    isSampleData: false,
    isArchived: false,
    status: 'active',
    availability: 'in_stock',
    productType: 'ebook',
    ebookConfig: {
      author: 'BazarMart BD Editorial Press',
      language: 'bn',
      format: 'pages',
      totalPages: 8,
      freePreviewPages: 2,
      pricingMode: 'both',
      pricePerPage: 15,
      fullPrice: 99,
      isbnOrCode: 'BM-KDP-2027-01',
      allowDownloadAfterFullPurchase: true,
      pages: [
        {
          pageNumber: 1,
          title: 'অধ্যায় ১: আধুনিক অনলাইন শপিংয়ের মূল ভিত্তি',
          textSummary:
            'বাংলাদেশে এখন ঘরে বসেই দৈনন্দিন প্রয়োজনীয় পণ্য, পোশাক, গ্যাজেট ও বই কেনা যায়। তবে স্মার্ট ক্রেতা হতে হলে শুধু ছবি দেখেই অর্ডার না করে পণ্যের বিবরণ, সাইজ চার্ট, রিটার্ন নীতি এবং ডেলিভারি চার্জ আগে যাচাই করা সবচেয়ে জরুরি।\n\n• সর্বদা নির্ভরযোগ্য স্টোর ও পরিষ্কার ঠিকানা দেখে নিন।\n• অবিশ্বাস্য কম দামের ফাঁদে পা না দিয়ে পণ্যের স্পেসিফিকেশন মিলিয়ে নিন।\n• প্রথমবার কেনার ক্ষেত্রে ক্যাশ অন ডেলিভারি (COD) সবচেয়ে নিরাপদ পদ্ধতি।',
        },
        {
          pageNumber: 2,
          title: 'অধ্যায় ২: পণ্যের ছবি ও স্পেসিফিকেশন যাচাই করার কৌশল',
          textSummary:
            'একটি ভালো প্রোডাক্ট পেজে একাধিক কোণ থেকে তোলা পরিষ্কার ছবি ও জুম সুবিধা থাকে। অর্ডার কনফার্ম করার আগে এই ৪টি বিষয় মিলিয়ে নিন:\n\n১. ম্যাটেরিয়াল বা ফ্যাব্রিকের ধরন (যেমন ১০০% কটন, ফ্লিস বা স্টেইনলেস স্টিল)।\n২. সঠিক সাইজ, মাপ ও ওজন।\n৩. ভ্যারিয়েন্ট নির্বাচন (কালার / সাইজ / এডিশন)।\n৪. ওয়ারেন্টি বা রিটার্ন উইন্ডো কত দিনের।',
        },
        {
          pageNumber: 3,
          title: 'অধ্যায় ৩: স্মার্ট বাজেটিং ও কুপন ব্যবহারের নিয়ম',
          textSummary:
            'অনলাইন কেনাকাটায় সবচেয়ে বড় সাশ্রয় আসে পরিকল্পনা করে কেনার মাধ্যমে। উইশলিস্টে প্রয়োজনীয় জিনিস জমিয়ে রাখুন এবং অপ্রয়োজনীয় তাড়াহুড়ো করে কেনা এড়িয়ে চলুন।\n\n• কার্ট পেজে সক্রিয় কুপন কোড Apply করে মোট ডিসকাউন্ট দেখুন।\n• কম্বো বা ফ্যামিলি সেট কিনলে একক পণ্যের চেয়ে সাধারণত খরচ কমে।\n• ফ্রি ডেলিভারি থ্রেশহোল্ড থাকলে একসাথে প্রয়োজনীয় কয়েকটি পণ্য অর্ডার করুন।',
        },
        {
          pageNumber: 4,
          title: 'অধ্যায় ৪: ক্যাশ অন ডেলিভারি ও চেকআউট নিরাপত্তা',
          textSummary:
            'চেকআউটের সময় আপনার সঠিক মোবাইল নম্বর ও পূর্ণ ঠিকানা (বিভাগ, জেলা, উপজেলা ও বাসা/রোড নম্বর) দিলে কুরিয়ার কোনো ঝামেলা ছাড়াই পার্সেল পৌঁছে দিতে পারে।\n\n• সাধারণ অর্ডারে কোনো অপরিচিত ব্যক্তিগত নম্বরে অগ্রিম টাকা পাঠাবেন না।\n• অর্ডার কনফার্মেশনের পর প্রাপ্ত Order Number সংরক্ষণ করে রাখুন।\n• লাইভ ট্র্যাকিং পেজে গিয়ে যেকোনো সময় পার্সেলের অগ্রগতি দেখে নিন।',
        },
        {
          pageNumber: 5,
          title: 'অধ্যায় ৫: পার্সেল গ্রহণ ও আনবক্সিং ভিডিওর গুরুত্ব',
          textSummary:
            'ডেলিভারি হাতে পাওয়ার সাথে সাথেই পার্সেলটি খোলার সময় ১ মিনিটের একটি স্পষ্ট আনবক্সিং ভিডিও করে রাখা খুবই বুদ্ধিমানের কাজ।\n\n• প্রথমে বাইরের প্যাকিং ও সিল অক্ষত আছে কিনা দেখে নিন।\n• রসিদের সাথে পণ্যের নাম, সাইজ ও সংখ্যা মিলিয়ে নিন।\n• কোনো ত্রুটি বা অমিল চোখে পড়লে সাথে সাথে কাস্টমার সাপোর্টে জানান।',
        },
        {
          pageNumber: 6,
          title: 'অধ্যায় ৬: রিটার্ন, এক্সচেঞ্জ ও রসিদ সংরক্ষণ',
          textSummary:
            'রিটার্ন বা এক্সচেঞ্জের সুবিধা পেতে হলে পণ্যের মূল বক্স, ট্যাগ এবং ডিজিটাল/প্রিন্টেড PDF রসিদ যত্ন করে রাখুন।\n\n• ৭ দিনের রিটার্ন উইন্ডোর ভেতরেই অভিযোগ জমা দিন।\n• প্রমাণ হিসেবে আনবক্সিং ভিডিও ও পণ্যের স্পষ্ট ছবি প্রস্তুত রাখুন।\n• আপনার অ্যাকাউন্ট থেকে যেকোনো সময় পুরোনো অর্ডারের PDF রসিদ পুনরায় বের করা যায়।',
        },
        {
          pageNumber: 7,
          title: 'অধ্যায় ৭: ডিজিটাল পণ্য ও ই-বুক ব্যবহারের নিয়ম',
          textSummary:
            'ই-বুকস ও ডিজিটাল প্রোডাক্ট কেনার সুবিধা হলো কোনো ডেলিভারি অপেক্ষা নেই — সরাসরি মোবাইল বা কম্পিউটার থেকেই পড়া বা ব্যবহার করা যায়।\n\n• Amazon KDP স্টাইলে আগে ফ্রি প্রিভিউ পড়ে মান যাচাই করুন।\n• অল্প পড়তে চাইলে পেজ প্রতি পড়ুন; পুরো বই দরকার হলে একবারে কিনে বড় সাশ্রয় করুন।\n• লাইসেন্সের ধরন (Personal বা Commercial) দেখে ডিজিটাল টেমপ্লেট ব্যবহার করুন।',
        },
        {
          pageNumber: 8,
          title: 'অধ্যায় ৮: স্মার্ট ক্রেতার দ্রুত চেকলিস্ট',
          textSummary:
            'প্রতিবার অর্ডার করার আগে শেষ ১০ সেকেন্ডে এই চেকলিস্টটি মিলিয়ে নিন:\n\n✓ সঠিক সাইজ, কালার ও পরিমাণ সিলেক্ট করা আছে\n✓ ডেলিভারি জোন (ঢাকার ভেতরে/বাইরে) ও মোট বিল যাচাই হয়েছে\n✓ কুপন কোড থাকলে Apply করা হয়েছে\n✓ মোবাইল নম্বর ও পূর্ণ ঠিকানা নির্ভুল\n✓ Order Number ও রসিদ সংরক্ষিত',
        },
      ],
    },
    createdAt: NOW,
    updatedAt: NOW,
  },
  {
    id: 'ebook-productivity-playbook-2027',
    sku: 'EBK-KDP-002',
    slug: 'productivity-life-planning-playbook-2027',
    name: '2027 Daily Productivity & Focus Playbook',
    nameBn: '২০২৭ ডেইলি প্রোডাক্টিভিটি ও ফোকাস প্লেবুক',
    categorySlug: 'ebooks-digital-books',
    categoryName: 'eBooks & Digital Books',
    subcategory: 'Business & Self-Help',
    brand: 'BazarMart BD Press',
    description:
      'A crisp 6-page focused handbook with practical daily routines, time-blocking frameworks, and goal-tracking sheets designed for students, freelancers, and entrepreneurs.',
    descriptionBn:
      'ছাত্র-ছাত্রী, ফ্রিল্যান্সার ও উদ্যোক্তাদের জন্য তৈরি ৬ পেজের সহজ প্রোডাক্টিভিটি ও লক্ষ্য অর্জনের গাইড। প্রথম ২ পেজ ফ্রি প্রিভিউ পড়ুন অথবা প্রতি পেজ মাত্র ৳২০ / পুরো বই ৳৮৯!',
    features: [
      'Read page-by-page (৳20/page) or unlock the entire playbook for ৳89',
      'Includes 2 free preview chapters in the built-in Kindle-style Reader',
      'Optimized for mobile & desktop with Sepia/Dark night reading',
    ],
    specs: [
      { label: 'Format', value: 'KDP Reader (Vector Pages)' },
      { label: 'Author', value: 'BazarMart BD Press' },
      { label: 'Language', value: 'বাংলা & English' },
      { label: 'Total Pages', value: '6 Pages' },
      { label: 'Free Preview', value: 'Pages 1–2' },
    ],
    sellingPrice: 89,
    originalPrice: 120,
    stock: 999,
    images: [{ url: IMG_EBOOK_PROD, alt: '2027 Daily Productivity & Focus Playbook cover' }],
    variants: [],
    tags: ['new', 'deal'],
    seoTags: ['productivity ebook', '2027 planner guide'],
    deliveryEstimateDhaka: 'Instant Digital Reader Access',
    deliveryEstimateOutside: 'Instant Digital Reader Access',
    returnWindowDays: 0,
    isSampleData: false,
    isArchived: false,
    status: 'active',
    availability: 'in_stock',
    productType: 'ebook',
    ebookConfig: {
      author: 'BazarMart BD Press',
      language: 'bilingual',
      format: 'pages',
      totalPages: 6,
      freePreviewPages: 2,
      pricingMode: 'both',
      pricePerPage: 20,
      fullPrice: 89,
      isbnOrCode: 'BM-KDP-2027-02',
      allowDownloadAfterFullPurchase: true,
      pages: [
        {
          pageNumber: 1,
          title: 'Page 1: Rule of Three — প্রতিদিন মাত্র ৩টি মূল কাজ',
          textSummary:
            'সকালে দীর্ঘ ২০টি কাজের তালিকা তৈরি করার বদলে মাত্র ৩টি সবচেয়ে গুরুত্বপূর্ণ কাজ (Most Important Tasks) লিখুন। এই ৩টি কাজ শেষ হলেই আপনার দিনটি সফল।',
        },
        {
          pageNumber: 2,
          title: 'Page 2: 90-Minute Deep Work Block',
          textSummary:
            'ফোনের নোটিফিকেশন বন্ধ রেখে একটানা ৯০ মিনিট একটি নির্দিষ্ট কাজে মনোযোগ দিন। এরপর ১৫ মিনিটের বিশ্রাম নিয়ে পরবর্তী ব্লকে যান। এতে কাজের মান ও গতি দ্বিগুণ হয়।',
        },
        {
          pageNumber: 3,
          title: 'Page 3: সাপ্তাহিক রিসেট ও রিভিউ সিস্টেম',
          textSummary:
            'প্রতি শুক্রবার সন্ধ্যায় ২০ মিনিট ব্যয় করে দেখুন — কোন কাজটি ভালো হয়েছে, কোথায় সময় নষ্ট হয়েছে এবং আগামী সপ্তাহে আপনার শীর্ষ অগ্রাধিকার কী হবে।',
        },
        {
          pageNumber: 4,
          title: 'Page 4: ডিজিটাল ডিস্ট্র্যাকশন কমানোর কৌশল',
          textSummary:
            'অপ্রয়োজনীয় অ্যাপ নোটিফিকেশন বন্ধ রাখুন, পড়ার বা কাজের সময় ডার্ক/ফোকাস মোড ব্যবহার করুন এবং দিনের নির্দিষ্ট দুটি সময়ে সোশ্যাল মিডিয়া চেক করুন।',
        },
        {
          pageNumber: 5,
          title: 'Page 5: অর্থ ও সময়ের স্মার্ট সমন্বয়',
          textSummary:
            'মাসের শুরুতেই আয়-ব্যয় এবং সঞ্চয়ের লক্ষ্য নির্ধারণ করে রাখুন। সপ্তাহে একবার ছোট অঙ্কের হিসাব মেলালে বছর শেষে বড় সাশ্রয় ও মানসিক প্রশান্তি আসে।',
        },
        {
          pageNumber: 6,
          title: 'Page 6: ২০২৭ সালের ৯০ দিনের অ্যাকশন টেমপ্লেট',
          textSummary:
            '১. আমার প্রধান ১টি লক্ষ্য:\n২. প্রতিদিনের ছোট অভ্যাস (১৫–৩০ মিনিট):\n৩. যে বাধাটি দূর করতে হবে:\n৪. ৩০, ৬০ ও ৯০ দিনের মাইলফলক পর্যালোচনা।',
        },
      ],
    },
    createdAt: NOW,
    updatedAt: NOW,
  },
  {
    id: 'digital-social-media-template-kit',
    sku: 'DIG-TPL-101',
    slug: 'ecommerce-social-media-template-kit',
    name: 'E-Commerce Social Media Design Template Kit (Editable)',
    nameBn: 'ই-কমার্স ও সোশ্যাল মিডিয়া ডিজাইন টেমপ্লেট কিট',
    categorySlug: 'digital-products',
    categoryName: 'Digital Products & Downloads',
    subcategory: 'Design & Canva Templates',
    brand: 'BazarMart Digital',
    description:
      'Clean editable promotional banner, product showcase, and story layouts designed for small businesses, Facebook pages, and online shops in Bangladesh.',
    descriptionBn:
      'ফেসবুক পেজ, ইনস্টাগ্রাম ও অনলাইন শপের জন্য সাজানো রেডিমেড প্রোমোশনাল ব্যানার, প্রোডাক্ট পোস্ট ও স্টোরি ডিজাইন টেমপ্লেট।',
    features: [
      'Editable digital layout kit for product promotions & seasonal offers',
      'Commercial-ready usage for your own store or page',
      'Instant digital delivery note after order confirmation',
    ],
    specs: [
      { label: 'Asset Format', value: 'Template / SVG Kit' },
      { label: 'License', value: 'Commercial Use' },
      { label: 'Delivery', value: 'Digital Download / Link' },
    ],
    sellingPrice: 199,
    originalPrice: 350,
    stock: 999,
    images: [{ url: IMG_DIGITAL_CAT, alt: 'E-Commerce Social Media Design Template Kit' }],
    variants: [],
    tags: ['featured', 'new'],
    seoTags: ['canva templates bangladesh', 'digital products'],
    deliveryEstimateDhaka: 'Digital Delivery',
    deliveryEstimateOutside: 'Digital Delivery',
    returnWindowDays: 0,
    isSampleData: false,
    isArchived: false,
    status: 'active',
    availability: 'in_stock',
    productType: 'digital',
    digitalAsset: {
      assetType: 'template',
      fileSizeLabel: '18 MB Bundle',
      licenseType: 'commercial',
      deliveryNote: 'Order confirmation এর পর ডাউনলোড লিংক ও ব্যবহারের নির্দেশনা প্রদান করা হবে।',
    },
    createdAt: NOW,
    updatedAt: NOW,
  },
  {
    id: 'digital-budget-planner-2027',
    sku: 'DIG-PLN-102',
    slug: 'monthly-budget-savings-digital-planner-2027',
    name: '2027 Monthly Budget & Savings Digital Planner (PDF)',
    nameBn: '২০২৭ মাসিক বাজেট ও সেভিংস ডিজিটাল প্ল্যানার (PDF)',
    categorySlug: 'digital-products',
    categoryName: 'Digital Products & Downloads',
    subcategory: 'Digital Planners & Printables',
    brand: 'BazarMart Digital',
    description:
      'Printable and tablet-friendly 12-month personal & family budget planner with expense trackers, savings goals, and bill checklists.',
    descriptionBn:
      'ট্যাবলেট, ফোন বা প্রিন্ট করে ব্যবহারের জন্য ১২ মাসের পারিবারিক ও ব্যক্তিগত বাজেট, খরচ ট্র্যাকার এবং সঞ্চয় পরিকল্পনার ডিজিটাল PDF প্ল্যানার।',
    features: [
      'Printable A4 & tablet-friendly PDF layout',
      'Includes monthly income, expense, debt & savings sheets',
      'One-time purchase — reuse every year',
    ],
    specs: [
      { label: 'Asset Format', value: 'PDF Printable' },
      { label: 'License', value: 'Personal Use' },
      { label: 'Delivery', value: 'Digital Download / Link' },
    ],
    sellingPrice: 149,
    originalPrice: 250,
    stock: 999,
    images: [{ url: IMG_EBOOK_CAT, alt: '2027 Monthly Budget & Savings Digital Planner' }],
    variants: [],
    tags: ['new'],
    seoTags: ['digital planner pdf', 'budget tracker 2027'],
    deliveryEstimateDhaka: 'Digital Delivery',
    deliveryEstimateOutside: 'Digital Delivery',
    returnWindowDays: 0,
    isSampleData: false,
    isArchived: false,
    status: 'active',
    availability: 'in_stock',
    productType: 'digital',
    digitalAsset: {
      assetType: 'planner',
      fileSizeLabel: '6.4 MB PDF',
      licenseType: 'personal',
      deliveryNote: 'Order confirmation এর পর PDF ডাউনলোড লিংক প্রদান করা হবে।',
    },
    createdAt: NOW,
    updatedAt: NOW,
  },
];

export function mergeProductsWithBuiltInDigitals(liveProducts: PublicProduct[]): PublicProduct[] {
  const bySlug = new Map<string, PublicProduct>();
  for (const live of liveProducts) {
    bySlug.set(live.slug || live.id, live);
  }
  for (const item of BUILT_IN_DIGITAL_PRODUCTS) {
    if (!bySlug.has(item.slug)) {
      bySlug.set(item.slug, item);
    }
  }
  return Array.from(bySlug.values());
}

/** Reader Ledger — persists per-page unlocks & reading progress locally per device */
const READER_LEDGER_KEY = 'bazarmart_kdp_reader_ledger_v1';

export interface ReaderLedgerEntry {
  unlockedPages: number[];
  lastPage: number;
  fullPurchased?: boolean;
  updatedAt: string;
}

export type ReaderLedgerMap = Record<string, ReaderLedgerEntry>;

export function readReaderLedger(): ReaderLedgerMap {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(READER_LEDGER_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as ReaderLedgerMap) : {};
  } catch {
    return {};
  }
}

export function saveReaderLedgerEntry(bookKey: string, entry: ReaderLedgerEntry): void {
  if (typeof window === 'undefined') return;
  try {
    const map = readReaderLedger();
    map[bookKey] = entry;
    window.localStorage.setItem(READER_LEDGER_KEY, JSON.stringify(map));
  } catch {
    // ignore storage quota errors
  }
}
