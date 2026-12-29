import { CATEGORY_CATALOG } from '../config/categoryCatalog';
import type { Category } from '../types/commerce';

export type AutoCategoryConfidence = 'high' | 'medium' | 'low' | 'none';

export interface AutoCategoryCandidate {
  slug: string;
  name: string;
  nameBn?: string;
  score: number;
  matchedTerms: string[];
  suggestedSubcategory?: string;
}

export interface AutoCategoryResult {
  categorySlug: string;
  categoryName: string;
  categoryNameBn?: string;
  subcategory?: string;
  confidence: AutoCategoryConfidence;
  score: number;
  matchedSource: 'exact_source' | 'keyword_match' | 'category_metadata' | 'fallback';
  matchedTerms: string[];
  alternatives: AutoCategoryCandidate[];
}

export interface AutoCategoryInput {
  name?: string;
  description?: string;
  brand?: string;
  sku?: string;
  tags?: string[];
  sourceCategoryNames?: string[];
  sourceSubcategory?: string;
  categories?: Category[];
  fallbackSlug?: string;
}

export const FALLBACK_CATEGORY_SLUGS = new Set([
  '',
  'lifestyle-products',
  'uncategorized',
  'general',
  'other',
  'others',
  'imported',
]);

export function isFallbackCategorySlug(slug: string | undefined | null): boolean {
  return FALLBACK_CATEGORY_SLUGS.has(String(slug || '').trim().toLowerCase());
}

/**
 * Normalize English, Bengali, and Banglish text for matching.
 */
function normalizeForMatch(raw: string): string {
  return String(raw || '')
    .toLowerCase()
    .replace(/[\u09BC\u09DC\u09DD\u09DF]/g, (ch) => {
      if (ch === '\u09DC') return 'ড়';
      if (ch === '\u09DD') return 'ঢ়';
      if (ch === '\u09DF') return 'য়';
      return '';
    })
    .replace(/['’"`]/g, '')
    .replace(/[_/|\\,;:()[\]{}.!?\-+&]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function containsTerm(haystackPadded: string, termNorm: string): boolean {
  if (!termNorm) return false;
  // For ASCII single/short tokens use space-bounded matching to avoid substring false positives
  // (e.g. "cap" inside "capsule", "top" inside "laptop", "pen" inside "open").
  const isAsciiOnly = /^[a-z0-9\s]+$/.test(termNorm);
  if (isAsciiOnly) {
    const pattern = new RegExp(`(?:^|\\s)${escapeRegExp(termNorm)}(?:\\s|$)`);
    return pattern.test(haystackPadded);
  }
  // For Bengali script (and mixed phrases), substring match handles suffixes/inflections cleanly.
  return haystackPadded.includes(termNorm);
}

interface KeywordRule {
  slug: string;
  /** High-specificity phrases/terms (score +10 in title, +5 in sourceCat, +3 in desc). */
  strong: string[];
  /** General supporting terms (score +4 in title, +3 in sourceCat, +1.5 in desc). */
  weak?: string[];
  /** Negative hints that reduce false-positive scores for this category. */
  exclude?: string[];
}

/**
 * Curated bilingual (English + Bengali + Banglish) rules mapped to BazarMart BD's
 * deduplicated CATEGORY_CATALOG slugs.
 */
const CATEGORY_KEYWORD_RULES: KeywordRule[] = [
  {
    slug: 'winter-collection',
    strong: [
      'hoodie', 'hoodies', 'sweatshirt', 'sweater', 'overcoat', 'cardigan',
      'padded jacket', 'bomber jacket', 'varsity jacket', 'denim jacket', 'leather jacket',
      'puffer jacket', 'winter jacket', 'windbreaker', 'shawl', 'muffler', 'beanie',
      'winter cap', 'winter gloves', 'thermal', 'fleece', 'winter set', 'winter wear',
      'হুডি', 'সোয়েটশার্ট', 'সোয়েটশার্ট', 'সোয়েটার', 'সোয়েটার', 'জ্যাকেট', 'ওভারকোট',
      'কার্ডিগান', 'শাল', 'মাফলার', 'উইন্টার সেট', 'শীতের পোশাক', 'শীতবস্ত্র', 'হ্যান্ড গ্লাভস',
    ],
    weak: ['winter', 'warm wear', 'jacket', 'coat', 'wool', 'শীত', 'শীতকালীন'],
    exclude: ['kids', 'baby', 'boy', 'girl', 'শিশু', 'বাচ্চা', 'কিডস', 'বেবি', 'রুম হিটার', 'room heater', 'blanket', 'comforter', 'কম্বল', 'কমফোর্টার'],
  },
  {
    slug: 'kids-collection',
    strong: [
      'kids', 'kidswear', 'kids wear', 'kids hoodie', 'kids jacket', 'kids dress',
      'kids pant', 'kids shirt', 'kids winter set', 'boys shirt', 'boys t shirt',
      'boys panjabi', 'girls dress', 'girls kamiz', 'pari dress', 'frock', 'baby romper',
      'romper', 'baby dress', 'baby borka', 'newborn set', 'toddler',
      'কিডস', 'বাচ্চাদের', 'বাচ্চার', 'শিশুদের', 'ছেলে বাচ্চা', 'মেয়ে বাচ্চা', 'মেয়ে বাচ্চা',
      'পরী ড্রেস', 'ফ্রক', 'রম্পার', 'বেবি বোরকা', 'বেবি ড্রেস', 'বেবি সেট',
    ],
    weak: ['child', 'children', 'boy', 'girl', 'junior', 'সোনামণি', 'ছোটদের'],
    exclude: ['diaper', 'ডায়াপার', 'feeder', 'ফিডার', 'toy', 'খেলনা', 'puzzle', 'lego', 'doll', 'shoes', 'sandal', 'জুতা', 'স্যান্ডেল'],
  },
  {
    slug: 'baby-care-toys',
    strong: [
      'diaper', 'diapers', 'baby wipe', 'wet wipe', 'baby lotion', 'baby soap',
      'baby shampoo', 'baby oil', 'baby powder', 'feeding bottle', 'baby feeder',
      'pacifier', 'bib', 'teether', 'stroller', 'baby carrier', 'baby walker',
      'educational toy', 'building block', 'blocks', 'rc car', 'remote control car',
      'soft toy', 'teddy bear', 'doll', 'kitchen toy', 'puzzle', 'lego', 'slime',
      'action figure', 'kids toy', 'baby toy', 'toy set',
      'ডায়াপার', 'ডায়াপার', 'ফিডার', 'বেবি ওয়াইপস', 'বেবি ওয়াইপস', 'বেবি লোশন', 'বেবি শ্যাম্পু',
      'খেলনা', 'টেডি', 'পুতুল', 'পাজল', 'রিমোট কার', 'বেবি কেয়ার', 'বেবি কেয়ার',
    ],
    weak: ['toy', 'toys', 'baby care', 'newborn', 'infant', 'বেবি'],
  },
  {
    slug: 'modest-fashion',
    strong: [
      'borka', 'burka', 'burqa', 'abaya', 'hijab', 'niqab', 'khimar', 'jilbab',
      'jubba', 'jubbah', 'thobe', 'sunnati', 'prayer mat', 'jainamaj', 'janamaz',
      'tupi', 'tasbih', 'tasbi', 'islamic calligraphy', 'quran stand', 'rehal',
      'বোরকা', 'আবায়া', 'আবায়া', 'হিজাব', 'নিকাব', 'খিমার', 'জিলবাব', 'জুব্বা',
      'সুন্নতি', 'জায়নামাজ', 'জায়নামাজ', 'টুপি', 'তসবিহ', 'তাসবিহ', 'ক্যালিগ্রাফি', 'রেহাল',
      'ইসলামিক',
    ],
    weak: ['modest', 'islamic', 'prayer', 'arabic', 'dubai cherry'],
    exclude: ['baby borka', 'বেবি বোরকা', 'attar', 'আতর', 'perfume', 'পারফিউম'],
  },
  {
    slug: 'womens-fashion',
    strong: [
      'three piece', '3 piece', '3pcs', 'three pcs', 'saree', 'sari', 'jamdani',
      'katan', 'muslin', 'tangail', 'kurti', 'kameez', 'kamiz', 'salwar', 'gown',
      'lehenga', 'western top', 'ladies top', 'palazzo', 'dupatta', 'orna',
      'ladies hoodie', 'ladies shawl', 'nightwear', 'nighty', 'bra', 'panty',
      'lingerie', 'maxi', 'skirt', 'ladies pant',
      'থ্রি পিস', 'থ্রিপিস', 'শাড়ি', 'শাড়ি', 'জামদানি', 'কাতান', 'মসলিন', 'কুর্তি',
      'কামিজ', 'সালোয়ার', 'সালোয়ার', 'গাউন', 'লেহেঙ্গা', 'প্লাজো', 'ওড়না', 'ওড়না',
      'নাইটি', 'ম্যাক্সি', 'লেডিস টপস', 'লেডিস', 'মহিলাদের', 'মেয়েদের', 'মেয়েদের',
    ],
    weak: ['women', 'woman', 'womens', 'ladies', 'female', 'bridal', 'ethnic'],
    exclude: ['bag', 'purse', 'handbag', 'ব্যাগ', 'পার্স', 'watch', 'ঘড়ি', 'ঘড়ি', 'perfume', 'পারফিউম', 'lipstick', 'লিপস্টিক', 'makeup', 'মেকআপ', 'shoe', 'sandal', 'জুতা', 'earring', 'necklace', 'জুয়েলারি'],
  },
  {
    slug: 'mens-fashion',
    strong: [
      'panjabi', 'punjabi', 'kabli', 'mens shirt', 'formal shirt', 'casual shirt',
      'oxford shirt', 'denim shirt', 'polo shirt', 'polo t shirt', 'drop shoulder',
      'oversized t shirt', 'graphic tee', 't shirt', 'tshirt', 'jogger', 'joggers',
      'chino', 'chinos', 'cargo pant', 'gabardine', 'jeans pant', 'mens jeans',
      'boxer', 'brief', 'lunghi', 'lungi', 'fatua', 'kurta', 'blazer', 'waistcoat',
      'koti', 'mens combo', 'short combo', 'track pant',
      'পাঞ্জাবি', 'কাবলি', 'শার্ট', 'টি শার্ট', 'টিশার্ট', 'পোলো', 'জগার্স', 'জগার',
      'চিনো', 'কার্গো', 'গ্যাবার্ডিন', 'জিন্স', 'লুঙ্গি', 'ফতুয়া', 'ফতুয়া', 'কুর্তা',
      'ব্লেজার', 'কোটি', 'বক্সার', 'ছেলেদের', 'পুরুষদের', 'মেন্স',
    ],
    weak: ['men', 'mens', 'man', 'male', 'shirt', 'trouser', 'pant', 'pajama', 'ট্রাউজার', 'প্যান্ট'],
    exclude: ['shoe', 'loafer', 'sneaker', 'জুতা', 'watch', 'wallet', 'belt', 'ঘড়ি', 'ওয়ালেট', 'বেল্ট', 'perfume', 'পারফিউম', 'trimmer', 'ট্রিমার', 'kids', 'baby', 'কিডস', 'বাচ্চা', 'women', 'ladies', 'লেডিস'],
  },
  {
    slug: 'couple-combo-fashion',
    strong: [
      'panjabi saree', 'panjabi and saree', 'saree panjabi', 'saree and panjabi',
      'panjabi three piece', 'panjabi 3 piece', 'panjabi and three piece',
      'couple combo', 'couple set', 'couple dress', 'couple hoodie',
      'couple sweatshirt', 'couple tshirt', 'couple t shirt', 'couple outfit',
      'couple wear', 'matching couple', 'shirt kurti combo', 'shirt and kurti',
      'men and women', 'his and hers', 'bride groom', 'bride and groom', 'bridal couple',
      'পাঞ্জাবি ও শাড়ি', 'পাঞ্জাবি ও শাড়ি', 'পাঞ্জাবি শাড়ি', 'পাঞ্জাবি শাড়ি',
      'শাড়ি ও পাঞ্জাবি', 'শাড়ি ও পাঞ্জাবি', 'পাঞ্জাবি থ্রি পিস', 'পাঞ্জাবি ও থ্রি পিস',
      'কাপল সেট', 'কাপল ড্রেস', 'কাপল কম্বো', 'কাপল হুডি', 'কাপল টি শার্ট',
      'কাপল টিশার্ট', 'কাপল আউটফিট', 'মেন ও ওমেন', 'মেন এবং ওমেন',
      'ছেলে ও মেয়েদের কম্বো', 'ছেলে ও মেয়েদের কম্বো', 'বর কনে', 'বর ও কনে',
    ],
    weak: ['couple', 'matching set', 'কাপল', 'ম্যাচিং সেট'],
    exclude: [
      'watch', 'wallet', 'perfume', 'mug', 'frame', 'keychain', 'gift box', 'gift set',
      'ঘড়ি', 'ঘড়ি', 'ওয়ালেট', 'ওয়ালেট', 'পারফিউম', 'মগ', 'ফ্রেম', 'গিফট বক্স', 'গিফট সেট',
    ],
  },
  {
    slug: 'family-combo-sets',
    strong: [
      'family combo', 'family set', 'family matching', 'family hoodie',
      'family dress', 'family outfit', 'family pack', 'family eid combo',
      'mom dad baby', 'father mother kids',
      'ফ্যামিলি কম্বো', 'ফ্যামিলি সেট', 'ফ্যামিলি ম্যাচিং', 'ফ্যামিলি ড্রেস',
      'ফ্যামিলি হুডি', 'পরিবারের কম্বো', 'মা বাবা বাচ্চা',
    ],
    weak: ['family', 'ফ্যামিলি'],
    exclude: ['bedsheet', 'blanket', 'mosquito net', 'dinner set', 'বেডশিট', 'কম্বল', 'মশারি', 'ডিনার সেট'],
  },
  {
    slug: 'unisex-fashion',
    strong: [
      'unisex hoodie', 'unisex t shirt', 'unisex tshirt', 'unisex sweatshirt',
      'unisex jacket', 'unisex shirt', 'unisex wear', 'unisex fashion',
      'unisex clothing', 'unisex oversized', 'unisex drop shoulder',
      'unisex', 'ইউনিসেক্স',
    ],
    weak: ['both men and women', 'ছেলে ও মেয়ে উভয়', 'ছেলে ও মেয়ে উভয়', 'নারী ও পুরুষ'],
    exclude: [
      'watch', 'perfume', 'attar', 'bag', 'backpack', 'shoe', 'sneaker',
      'sunglass', 'trimmer', 'wallet', 'belt',
      'ঘড়ি', 'ঘড়ি', 'পারফিউম', 'আতর', 'ব্যাগ', 'জুতা', 'সানগ্লাস', 'ট্রিমার', 'ওয়ালেট', 'বেল্ট',
    ],
  },
  {
    slug: 'fashion-clothing',
    strong: ['linen wear', 'linen shirt', 'cotton trousers', 'লিনেন'],
    weak: ['apparel', 'clothing', 'fashion', 'outfit', 'cotton', 'পোশাক', 'ফ্যাশন'],
  },
  {
    slug: 'bedding-blankets',
    strong: [
      'comforter', 'comforters', 'blanket', 'fleece blanket', 'ac kantha', 'kantha',
      'bedsheet', 'bed sheet', 'bedsheets', 'waterproof bedsheet', 'fitted sheet',
      'pillow cover', 'cushion cover', 'pillow', 'quilt', 'duvet', 'mattress cover',
      'mattress protector', 'mosquito net', 'curtain', 'porda',
      'কমফোর্টার', 'কম্বল', 'এসি কাঁথা', 'কাঁথা', 'বেডশিট', 'চাদর', 'বালিশের কভার',
      'কুশন কভার', 'বালিশ', 'লেপ', 'মশারি', 'পর্দা', 'ম্যাট্রেস',
    ],
    weak: ['bedding', 'cotton sheet', 'queen size', 'king size', 'বেডিং'],
  },
  {
    slug: 'winter-appliances',
    strong: [
      'room heater', 'heater', 'electric kettle', 'kettle', 'geyser', 'water heater',
      'humidifier', 'air purifier', 'garment steamer', 'steam iron', 'dry iron', 'iron',
      'blender', 'juicer', 'mixer grinder', 'rice cooker', 'pressure cooker',
      'induction cooker', 'infrared cooker', 'air fryer', 'electric oven', 'microwave',
      'toaster', 'sandwich maker', 'coffee maker', 'hot water bag', 'electric blanket',
      'রুম হিটার', 'হিটার', 'কেটলি', 'ইলেকট্রিক কেটলি', 'গিজার', 'ওয়াটার হিটার', 'ওয়াটার হিটার',
      'হিউমিডিফায়ার', 'হিউমিডিফায়ার', 'স্টিমার', 'আয়রন', 'আয়রন', 'ইস্ত্রি', 'ব্লেন্ডার',
      'জুসার', 'গ্রাইন্ডার', 'রাইস কুকার', 'ইন্ডাকশন', 'এয়ার ফ্রায়ার', 'এয়ার ফ্রায়ার', 'ওভেন',
      'হট ওয়াটার ব্যাগ', 'হট ওয়াটার ব্যাগ',
    ],
    weak: ['appliance', 'appliances', 'watt', 'heating', 'অ্যাপ্লায়েন্স'],
  },
  {
    slug: 'mobile-accessories',
    strong: [
      'power bank', 'powerbank', 'charger', 'fast charger', 'adapter', 'charging cable',
      'usb cable', 'type c cable', 'usb c', 'lightning cable', 'data cable', 'braided cable',
      'otg', 'phone stand', 'mobile stand', 'phone holder', 'tripod', 'selfie stick',
      'gimbal', 'phone case', 'back cover', 'screen protector', 'tempered glass',
      'charging dock', 'wireless charger', 'magsafe', 'neckband holder', 'sim ejector',
      'পাওয়ার ব্যাংক', 'পাওয়ার ব্যাংক', 'চার্জার', 'অ্যাডাপ্টার', 'ক্যাবল', 'কেবল',
      'ডাটা ক্যাবল', 'ফোন স্ট্যান্ড', 'মোবাইল স্ট্যান্ড', 'ট্রাইপড', 'সেলফি স্টিক',
      'গিম্বাল', 'ব্যাক কভার', 'ফোন কভার', 'গ্লাস প্রোটেক্টর', 'মোবাইল এক্সেসরিজ',
    ],
    weak: ['cable', 'charging', 'pd ', '65w', '20000mah', '10000mah', 'magsafe', 'iphone case'],
    exclude: ['car mount', 'car phone', 'bike mount', 'বাইক', 'laptop charger'],
  },
  {
    slug: 'electronics',
    strong: [
      'earbuds', 'earbud', 'tws', 'airpods', 'airpod', 'headphone', 'headphones',
      'headset', 'earphone', 'earphones', 'neckband', 'bluetooth speaker', 'sound box',
      'soundbar', 'speaker', 'smart watch', 'smartwatch', 'fitness band', 'microphone',
      'wireless mic', 'lavalier mic', 'collar mic', 'ring light', 'projector',
      'action camera', 'vlogging kit', 'studio mic', 'karaoke',
      'ইয়ারবাড', 'ইয়ারবাড', 'হেডফোন', 'ইয়ারফোন', 'ইয়ারফোন', 'নেকব্যান্ড',
      'ব্লুটুথ স্পিকার', 'স্পিকার', 'সাউন্ড বক্স', 'স্মার্ট ওয়াচ', 'স্মার্ট ওয়াচ',
      'মাইক্রোফোন', 'মাইক', 'রিং লাইট', 'প্রজেক্টর', 'গ্যাজেট',
    ],
    weak: ['bluetooth', 'wireless', 'anc', 'enc', 'audio', 'sound', 'gadget', 'ইলেকট্রনিক্স'],
    exclude: ['gaming mouse', 'keyboard', 'router', 'ssd', 'cctv', 'ip camera', 'mini fan'],
  },
  {
    slug: 'computers-office',
    strong: [
      'keyboard', 'mechanical keyboard', 'mouse', 'wireless mouse', 'gaming mouse',
      'mouse pad', 'mousepad', 'laptop stand', 'laptop cooler', 'cooling pad',
      'usb hub', 'hdmi', 'monitor', 'monitor stand', 'webcam', 'router', 'wifi router',
      'mini ups', 'router ups', 'ssd', 'nvme', 'hard disk', 'hdd', 'pen drive', 'pendrive',
      'flash drive', 'memory card', 'sd card', 'printer', 'toner', 'tablet', 'graphics tablet',
      'gaming controller', 'gamepad', 'joystick', 'laptop sleeve',
      'কীবোর্ড', 'কিবোর্ড', 'মাউস', 'মাউসপ্যাড', 'ল্যাপটপ স্ট্যান্ড', 'রাউটার', 'মিনি ইউপিএস',
      'পেনড্রাইভ', 'পেন ড্রাইভ', 'মেমোরি কার্ড', 'প্রিন্টার', 'ওয়েবক্যাম', 'ওয়েবক্যাম', 'গেমিং',
    ],
    weak: ['pc ', 'laptop', 'computer', 'desktop', 'usb', 'office tech', 'কম্পিউটার', 'ল্যাপটপ'],
    exclude: ['laptop bag', 'laptop backpack', 'ব্যাগপ্যাক'],
  },
  {
    slug: 'security-lighting',
    strong: [
      'cctv', 'ip camera', 'security camera', 'wifi camera', 'bulb camera', 'dome camera',
      'ptz camera', 'nvr', 'dvr', 'led lamp', 'table lamp', 'study lamp', 'desk lamp',
      'night light', 'led strip', 'rgb strip', 'fairy light', 'smart switch',
      'wifi switch', 'solar light', 'solar lamp', 'emergency light', 'rechargeable light',
      'flood light', 'motion sensor', 'doorbell', 'video doorbell', 'smart lock',
      'সিসিটিভি', 'আইপি ক্যামেরা', 'সিকিউরিটি ক্যামেরা', 'টেবিল ল্যাম্প', 'স্টাডি ল্যাম্প',
      'নাইট লাইট', 'এলইডি লাইট', 'সোলার লাইট', 'ডোরবেল', 'স্মার্ট সুইচ', 'ইমার্জেন্সি লাইট',
    ],
    weak: ['lamp', 'lighting', 'led', 'solar', 'sensor', 'লাইট', 'ল্যাম্প', 'ক্যামেরা'],
    exclude: ['ring light', 'bike light', 'car led', 'হেডলাইট'],
  },
  {
    slug: 'watches-accessories',
    strong: [
      'analog watch', 'quartz watch', 'chronograph', 'leather watch', 'chain watch',
      'wrist watch', 'wristwatch', 'couple watch', 'mens watch', 'womens watch',
      'ladies watch', 'wallet', 'leather wallet', 'bifold wallet', 'card holder',
      'money bag', 'leather belt', 'belt', 'tie', 'cufflink', 'keychain',
      'ঘড়ি', 'ঘড়ি', 'হাতঘড়ি', 'হাতঘড়ি', 'ওয়ালেট', 'ওয়ালেট', 'মানিব্যাগ', 'কার্ড হোল্ডার',
      'বেল্ট', 'চামড়ার বেল্ট', 'টাই', 'কীচেইন',
    ],
    weak: ['watch', 'leather', 'chronograph', 'পকেট'],
    exclude: ['smart watch', 'smartwatch', 'স্মার্ট ওয়াচ', 'স্মার্ট ওয়াচ', 'gift set', 'gift box', 'গিফট সেট', 'গিফট বক্স', 'watch wallet set'],
  },
  {
    slug: 'gift-items',
    strong: [
      'gift box', 'gift set', 'gift combo', 'watch wallet set', 'watch wallet',
      'perfume gift', 'new year gift', 'wedding gift', 'anniversary gift',
      'birthday gift', 'valentine', 'couple gift', 'couple mug', 'magic mug',
      'custom mug', 'photo frame', 'surprise box', 'rose box', 'greeting card',
      'chocolate box',
      'গিফট বক্স', 'গিফট সেট', 'গিফট কম্বো', 'উপহার', 'ফটো ফ্রেম', 'ম্যাজিক মগ',
      'বিয়ের গিফট', 'বিয়ের গিফট', 'জন্মদিনের গিফট', 'নিউ ইয়ার গিফট', 'নিউ ইয়ার গিফট',
    ],
    weak: ['gift', 'combo box', 'hamper', 'গিফট'],
  },
  {
    slug: 'ladies-bags',
    strong: [
      'handbag', 'hand bag', 'shoulder bag', 'crossbody bag', 'tote bag', 'tote',
      'party clutch', 'clutch', 'mini purse', 'ladies purse', 'vanity bag', 'vanity pouch',
      'makeup pouch', 'ladies bag', 'women bag', 'bucket bag', 'satchel',
      'হ্যান্ডব্যাগ', 'ভ্যানিটি ব্যাগ', 'লেডিস ব্যাগ', 'পার্স', 'ক্লাচ', 'টোট ব্যাগ',
      'ক্রসবডি', 'মিনি ব্যাগ', 'মেকআপ ব্যাগ', 'পাউচ',
    ],
    weak: ['purse', 'vanity'],
    exclude: ['laptop backpack', 'school bag', 'travel bag', 'luggage', 'trolley', 'ট্রাভেল ব্যাগ', 'লাগেজ'],
  },
  {
    slug: 'bags-luggage',
    strong: [
      'backpack', 'laptop bag', 'laptop backpack', 'travel bag', 'duffel bag', 'duffel',
      'luggage', 'trolley', 'suitcase', 'school bag', 'college bag', 'waist bag',
      'sling bag', 'chest bag', 'packing cube', 'gym bag', 'shoe bag', 'office bag',
      'ব্যাগপ্যাক', 'ব্যাকপ্যাক', 'ট্রাভেল ব্যাগ', 'লাগেজ', 'ট্রলি', 'স্যুটকেস',
      'স্কুল ব্যাগ', 'ল্যাপটপ ব্যাগ', 'স্লিং ব্যাগ', 'ওয়েস্ট ব্যাগ', 'ওয়েস্ট ব্যাগ', 'অফিস ব্যাগ',
    ],
    weak: ['bag', 'bags', 'rucksack', 'ব্যাগ'],
    exclude: ['handbag', 'vanity', 'clutch', 'purse', 'ladies bag', 'sleeping bag', 'money bag', 'হ্যান্ডব্যাগ', 'ভ্যানিটি', 'মানিব্যাগ'],
  },
  {
    slug: 'footwear',
    strong: [
      'sneakers', 'sneaker', 'loafer', 'loafers', 'formal shoe', 'oxford shoe',
      'casual shoe', 'running shoe', 'sports shoe', 'canvas shoe', 'boot', 'boots',
      'chelsea boot', 'sandal', 'sandals', 'slides', 'slippers', 'slipper', 'flip flop',
      'heels', 'high heel', 'wedge', 'flat shoe', 'nagra', 'mojri', 'warm slipper',
      'kids shoe', 'footwear', 'shoe', 'shoes',
      'জুতা', 'স্নিকার', 'স্নিকার্স', 'লোফার', 'ফরমাল জুতা', 'স্যান্ডেল', 'স্লাইডস',
      'স্লিপার', 'হিল', 'বুট', 'ক্যাডস', 'পাদুকা', 'ফুটওয়্যার', 'ফুটওয়্যার', 'নাগরা',
    ],
    weak: ['sole', 'leather shoe'],
    exclude: ['shoe rack', 'shoe organizer', 'shoe bag', 'shoe polish', 'জুতার র‍্যাক'],
  },
  {
    slug: 'beauty-personal-care',
    strong: [
      'moisturizer', 'moisturiser', 'face cream', 'night cream', 'day cream',
      'body lotion', 'lotion', 'lip balm', 'lip care', 'vaseline', 'petroleum jelly',
      'face serum', 'serum', 'niacinamide', 'vitamin c serum', 'retinol', 'hyaluronic',
      'face wash', 'facewash', 'cleanser', 'micellar water', 'toner', 'sunscreen',
      'sunblock', 'spf', 'sheet mask', 'clay mask', 'scrub', 'body wash', 'shower gel',
      'soap', 'skin care', 'skincare', 'hand cream', 'foot cream',
      'ময়েশ্চারাইজার', 'ময়েশ্চারাইজার', 'বডি লোশন', 'লোশন', 'লিপ বাম', 'ফেস সিরাম',
      'সিরাম', 'ফেসওয়াশ', 'ফেসওয়াশ', 'ক্লিনজার', 'টোনার', 'সানস্ক্রিন', 'সানব্লক',
      'ফেসপ্যাক', 'স্ক্রাব', 'বডি ওয়াশ', 'সাবান', 'স্কিনকেয়ার', 'স্কিনকেয়ার', 'ক্রিম',
    ],
    weak: ['glow', 'whitening', 'brightening', 'hydrating', 'anti aging', 'ত্বক'],
    exclude: ['hair serum', 'hair oil', 'হেয়ার', 'হেয়ার', 'baby lotion', 'বেবি লোশন', 'lipstick', 'লিপস্টিক', 'foundation', 'ফাউন্ডেশন'],
  },
  {
    slug: 'makeup-cosmetics',
    strong: [
      'lipstick', 'lip gloss', 'lip tint', 'lip liner', 'foundation', 'concealer',
      'compact powder', 'loose powder', 'setting powder', 'setting spray', 'primer',
      'blush', 'blusher', 'highlighter', 'contour', 'eyeshadow', 'eye shadow',
      'eyeliner', 'kajal', 'kohl', 'mascara', 'eyebrow', 'nail polish', 'nail paint',
      'makeup brush', 'beauty blender', 'sponge', 'makeup kit', 'cosmetics', 'bb cream',
      'cc cream', 'lashes', 'eyelash', 'makeup remover',
      'লিপস্টিক', 'লিপ গ্লস', 'লিপ টিন্ট', 'ফাউন্ডেশন', 'কন্সিলার', 'ফেস পাউডার',
      'প্রাইমার', 'ব্লাশার', 'হাইলাইটার', 'আইশ্যাডো', 'আইলাইনার', 'কাজল', 'মাসকারা',
      'নেইল পলিশ', 'মেকআপ ব্রাশ', 'বিউটি ব্লেন্ডার', 'মেকআপ', 'কসমেটিকস', 'বিবি ক্রিম',
    ],
    weak: ['matte', 'shade', 'palette', 'cosmetic'],
  },
  {
    slug: 'fragrance-perfume',
    strong: [
      'perfume', 'eau de parfum', 'edp', 'edt', 'body spray', 'body mist', 'deodorant',
      'roll on', 'attar', 'atar', 'oud', 'musk', 'amber', 'fragrance', 'cologne',
      'agarbatti', 'incense', 'bakhoor', 'room freshener', 'air freshener',
      'পারফিউম', 'বডি স্প্রে', 'বডি মিস্ট', 'আতর', 'অউদ', 'সুগন্ধি', 'আগরবাতি', 'বখুর',
      'ফ্র্যাগ্রেন্স', 'ডিওডোরেন্ট',
    ],
    weak: ['scent', 'aroma', 'ml spray', 'long lasting scent'],
    exclude: ['perfume gift set', 'car freshener'],
  },
  {
    slug: 'hair-grooming',
    strong: [
      'shampoo', 'conditioner', 'hair oil', 'hair serum', 'hair mask', 'hair color',
      'hair colour', 'hair dye', 'henna', 'mehendi', 'hair straightener', 'curler',
      'hair dryer', 'blow dryer', 'comb', 'hair brush', 'trimmer', 'beard trimmer',
      'shaver', 'razor', 'shaving foam', 'beard oil', 'beard wash', 'hair wax',
      'hair gel', 'keratin', 'biotin', 'anti dandruff', 'hair fall', 'epilator',
      'শ্যাম্পু', 'কন্ডিশনার', 'হেয়ার অয়েল', 'হেয়ার অয়েল', 'হেয়ার সিরাম', 'হেয়ার সিরাম',
      'মেহেদি', 'স্ট্রেইটনার', 'হেয়ার ড্রায়ার', 'হেয়ার ড্রায়ার', 'চিরুনি', 'ট্রিমার',
      'শেভার', 'রেজার', 'দাড়ি', 'দাড়ি', 'বিয়ার্ড', 'বিয়ার্ড', 'চুলের',
    ],
    weak: ['hair', 'beard', 'grooming', 'dandruff', 'চুল'],
  },
  {
    slug: 'jewelry-eyewear',
    strong: [
      'earring', 'earrings', 'jhumka', 'necklace', 'pendant', 'choker', 'jewelry set',
      'jewellery set', 'bridal jewelry', 'bracelet', 'bangle', 'churi', 'ring', 'finger ring',
      'anklet', 'payel', 'nose pin', 'tiara', 'hair clip', 'sunglass', 'sunglasses',
      'eyeglass', 'eyewear', 'blue cut', 'bluecut', 'anti glare', 'reading glass',
      'goggles', 'polarized',
      'কানের দুল', 'ঝুমকা', 'নেকলেস', 'লকেট', 'চেইন', 'চুড়ি', 'চুড়ি', 'ব্রেসলেট',
      'আংটি', 'নূপুর', 'নাকফুল', 'গয়না', 'গয়না', 'জুয়েলারি', 'জুয়েলারি', 'সানগ্লাস',
      'চশমা', 'ব্লু কাট', 'রোদচশমা',
    ],
    weak: ['gold plated', 'silver plated', 'pearl', 'kundan', 'frames'],
  },
  {
    slug: 'organic-grocery',
    strong: [
      'honey', 'sundarban', 'mustard honey', 'litchi honey', 'raw honey', 'ghee',
      'deshi ghee', 'mustard oil', 'sorishar tel', 'coconut oil', 'olive oil',
      'dates', 'khejur', 'ajwa', 'medjool', 'dry fruits', 'almond', 'cashew', 'walnut',
      'pistachio', 'raisin', 'kismis', 'chia seed', 'flax seed', 'pumpkin seed',
      'kalojira', 'black seed', 'spice', 'turmeric', 'chili powder', 'masala',
      'pickle', 'achar', 'tea leaf', 'green tea', 'coffee bean', 'jaggery', 'gur',
      'organic', 'saffron', 'zafran', 'nuts', 'moringa', 'spirulina', 'peanut butter',
      'মধু', 'খাঁটি মধু', 'ঘি', 'সরিষার তেল', 'খেজুর', 'আজওয়া', 'আজওয়া', 'বাদাম',
      'কাঠবাদাম', 'কাজুবাদাম', 'পেস্তা', 'কিশমিশ', 'চিয়া সিড', 'চিয়া সিড', 'কালোজিরা',
      'মসলা', 'আচার', 'গুড়', 'গুড়', 'জাফরান', 'গ্রিন টি', 'অর্গানিক', 'চিনিগুড়া',
    ],
    weak: ['pure', 'natural food', 'grocery', 'superfood', 'dry food', 'খাবার'],
    exclude: ['cat food', 'dog food', 'pet food', 'hair oil', 'coconut hair', 'body oil', 'beard oil'],
  },
  {
    slug: 'kitchen-dining',
    strong: [
      'cookware', 'frying pan', 'nonstick', 'non stick', 'saucepan', 'wok', 'karai',
      'tawa', 'casserole', 'thermos', 'flask', 'insulated bottle', 'tumbler', 'water bottle',
      'steel bottle', 'tiffin box', 'lunch box', 'food container', 'airtight container',
      'spice rack', 'dish rack', 'knife set', 'chopping board', 'peeler', 'chopper',
      'vegetable cutter', 'grater', 'dinner set', 'plate', 'bowl', 'glass set',
      'cup saucer', 'teapot', 'coffee mug', 'table mat', 'dining cover', 'oil dispenser',
      'ফ্রাইপ্যান', 'কড়াই', 'কড়াই', 'তাওয়া', 'তাওয়া', 'ফ্লাস্ক', 'ওয়াটার বোতল', 'ওয়াটার বোতল',
      'টিফিন বক্স', 'লাঞ্চ বক্স', 'কন্টেইনার', 'ছুরি', 'চপিং বোর্ড', 'ডিনার সেট', 'কিচেন',
      'চামচ', 'প্লেট', 'বাটি', 'মগ', 'ডাইনিং',
    ],
    weak: ['kitchen', 'dining', 'stainless steel', 'food grade', 'bottle', 'বটল', 'রান্নাঘর'],
    exclude: ['magic mug', 'couple mug', 'blender', 'kettle', 'rice cooker', 'air fryer', 'pet bowl'],
  },
  {
    slug: 'home-living',
    strong: [
      'storage box', 'organizer', 'wardrobe', 'shoe rack', 'bookshelf', 'wall shelf',
      'laundry basket', 'hanger', 'serving tray', 'tray', 'vase', 'flower vase',
      'artificial plant', 'showpiece', 'wall clock', 'wall decor', 'sticker', 'wallpaper',
      'table runner', 'sofa cover', 'chair cover', 'carpet', 'rug', 'door mat', 'doormat',
      'mirror', 'makeup mirror', 'folding table', 'coffee table', 'rack', 'almirah',
      'অর্গানাইজার', 'স্টোরেজ', 'জুতার র‍্যাক', 'র‍্যাক', 'ওয়ারড্রব', 'ওয়াড্রব', 'হ্যাঙ্গার',
      'লন্ড্রি বাস্কেট', 'ফুলদানি', 'শোপিস', 'দেয়াল ঘড়ি', 'দেয়াল ঘড়ি', 'ওয়ালপেপার',
      'সোফা কভার', 'কার্পেট', 'পাপোশ', 'আয়না', 'আয়না', 'ট্রে', 'ফার্নিচার', 'হোম ডেকর',
    ],
    weak: ['decor', 'decoration', 'home', 'living', 'wooden', 'oak', 'furniture', 'ঘর'],
    exclude: ['room heater', 'cctv', 'bedsheet', 'blanket', 'comforter'],
  },
  {
    slug: 'health-fitness',
    strong: [
      'dumbbell', 'kettlebell', 'barbell', 'yoga mat', 'resistance band', 'pull up bar',
      'push up', 'skipping rope', 'jump rope', 'ab roller', 'hand grip', 'wrist wrap',
      'knee cap', 'knee support', 'back belt', 'posture corrector', 'waist trimmer',
      'tummy trimmer', 'blood pressure', 'bp machine', 'oximeter', 'thermometer',
      'glucometer', 'nebulizer', 'weight scale', 'digital scale', 'massage gun',
      'massager', 'neck massager', 'heating pad', 'hot pad', 'supplement', 'protein',
      'ডাম্বেল', 'ইয়োগা ম্যাট', 'ইয়োগা ম্যাট', 'রেজিস্ট্যান্স ব্যান্ড', 'জিম', 'ফিটনেস',
      'পোশ্চার', 'ব্লাড প্রেসার', 'অক্সিমিটার', 'থার্মোমিটার', 'নেবুলাইজার', 'ওজন মাপার মেশিন',
      'ম্যাসাজার', 'ম্যাসাজ গান', 'হাঁটুর বেল্ট', 'কোমরের বেল্ট', 'ব্যায়াম', 'ব্যায়াম',
    ],
    weak: ['gym', 'workout', 'fitness', 'yoga', 'medical', 'health', 'wellness', 'হেলথ'],
  },
  {
    slug: 'sports-outdoor',
    strong: [
      'jersey', 'football jersey', 'cricket bat', 'cricket ball', 'football', 'badminton',
      'racket', 'shuttlecock', 'volleyball', 'basketball', 'cycling helmet', 'bicycle',
      'bike glove', 'camping tent', 'tent', 'sleeping bag', 'trekking', 'hiking',
      'swimming goggle', 'swimwear', 'sports bottle', 'whistle', 'stopwatch', 'glove',
      'জার্সি', 'ক্রিকেট ব্যাট', 'ক্রিকেট', 'ফুটবল', 'ব্যাডমিন্টন', 'র‍্যাকেট', 'ক্যাম্পিং',
      'তাঁবু', 'স্লিপিং ব্যাগ', 'সাইকেল', 'স্পোর্টস', 'খেলাধুলা',
    ],
    weak: ['sport', 'sports', 'outdoor', 'camping', 'cycling', 'cricket'],
  },
  {
    slug: 'books-stationery',
    strong: [
      'book', 'novel', 'ebook', 'diary', 'planner', 'notebook', 'journal', 'calendar',
      'pen set', 'fountain pen', 'gel pen', 'marker', 'highlighter pen', 'sketchbook',
      'watercolor', 'acrylic paint', 'canvas board', 'paint brush', 'art kit', 'craft',
      'geometry box', 'pencil box', 'calculator', 'stapler', 'scissors', 'tape dispenser',
      'sticky note', 'whiteboard', 'gardening tool', 'flower seed', 'plant pot', 'tub',
      'বই', 'উপন্যাস', 'ডায়েরি', 'ডায়েরি', 'নোটবুক', 'প্ল্যানার', 'ক্যালেন্ডার', 'কলম',
      'পেন্সিল', 'কালার', 'রং', 'আর্ট', 'স্টেশনারি', 'ক্যালকুলেটর', 'হোয়াইটবোর্ড', 'বাগান', 'টব', 'বীজ',
    ],
    weak: ['stationery', 'office supply', 'school supply', 'art', 'diy', 'gardening', 'লেখাপড়া'],
    exclude: ['makeup brush', 'hair brush', 'tooth brush', 'laptop', 'printer'],
  },
  {
    slug: 'car-bike-accessories',
    strong: [
      'helmet', 'motorbike', 'motorcycle', 'bike cover', 'car cover', 'seat cover',
      'car vacuum', 'car charger', 'car holder', 'car mount', 'bike phone mount',
      'bike lock', 'disc lock', 'bike light', 'fog light', 'headlight bulb', 'car polish',
      'car wash', 'microfiber', 'dashboard', 'steering cover', 'tire inflator',
      'tyre pump', 'car perfume', 'car mat', 'windshield', 'riding gloves', 'biker',
      'হেলমেট', 'বাইক', 'মোটরসাইকেল', 'বাইক কভার', 'কার কভার', 'সিট কভার', 'গাড়ির',
      'গাড়ির', 'বাইক লক', 'ফগ লাইট', 'বাইক গ্লাভস', 'মাইক্রোফাইবার', 'কার ভ্যাকুয়াম',
    ],
    weak: ['car ', 'bike', 'auto ', 'automotive', 'vehicle', 'riding', 'গাড়ি', 'গাড়ি'],
    exclude: ['rc car', 'toy car', 'রিমোট কার', 'বেবি'],
  },
  {
    slug: 'tools-cleaning',
    strong: [
      'spin mop', 'magic mop', 'mop', 'broom', 'wiper', 'cleaning brush', 'floor cleaner',
      'toilet brush', 'dishwash', 'duster', 'vacuum cleaner', 'hand drill', 'drill machine',
      'screwdriver', 'wrench', 'plier', 'hammer', 'tool kit', 'measuring tape', 'glue gun',
      'hot glue', 'soldering iron', 'multimeter', 'multi plug', 'multiplug', 'extension cord',
      'power strip', 'socket', 'super glue', 'sealant tape', 'repair kit', 'ladder',
      'মপ', 'স্পিন মপ', 'ঝাড়ু', 'ঝাড়ু', 'ওয়াইপার', 'ড্রিল', 'স্ক্রু ড্রাইভার', 'টুল বক্স',
      'টুলকিট', 'গ্লু গান', 'মাল্টিপ্লাগ', 'মাল্টি প্লাগ', 'ভ্যাকুয়াম ক্লিনার', 'ক্লিনিং', 'সোল্ডারিং',
    ],
    weak: ['tool', 'tools', 'hardware', 'cleaning', 'repair', 'wrench', 'টুলস', 'পরিষ্কার'],
    exclude: ['car vacuum', 'makeup brush', 'hair brush'],
  },
  {
    slug: 'pet-supplies',
    strong: [
      'cat food', 'dog food', 'kitten', 'puppy', 'pet food', 'cat litter', 'litter box',
      'litter scoop', 'cat toy', 'dog toy', 'pet bed', 'cat house', 'pet carrier',
      'pet collar', 'leash', 'pet harness', 'pet bowl', 'pet feeder', 'pet shampoo',
      'pet brush', 'cat grooming', 'fish food', 'aquarium', 'bird cage', 'bird food',
      'বিড়ালের খাবার', 'বিড়ালের খাবার', 'বিড়াল', 'বিড়াল', 'কুকুরের খাবার', 'কুকুর',
      'লিটার', 'পোষা প্রাণী', 'পেট ফুড', 'অ্যাকোয়ারিয়াম', 'অ্যাকোয়ারিয়াম', 'পাখির খাবার',
    ],
    weak: ['pet', 'cat', 'dog', 'bird', 'aquarium', 'পেট'],
  },
  {
    slug: 'summer-monsoon',
    strong: [
      'mini fan', 'hand fan', 'portable fan', 'neck fan', 'rechargeable fan', 'table fan',
      'cooling fan', 'air cooler', 'mini cooler', 'umbrella', 'folding umbrella',
      'raincoat', 'rain coat', 'rain suit', 'rain poncho', 'waterproof bag cover',
      'waterproof shoe cover', 'ice tray', 'summer cap', 'mosquito bat', 'insect killer',
      'মিনি ফ্যান', 'হ্যান্ড ফ্যান', 'চার্জার ফ্যান', 'পোর্টেবল ফ্যান', 'নেক ফ্যান', 'এয়ার কুলার',
      'ছাতা', 'রেইনকোট', 'বর্ষাতি', 'মশা মারার ব্যাট', 'মসকিউটো ব্যাট', 'ওয়াটারপ্রুফ কভার',
    ],
    weak: ['fan', 'cooler', 'monsoon', 'summer', 'rain', 'বর্ষা', 'গরম', 'ফ্যান'],
    exclude: ['cooling pad', 'laptop cooler'],
  },
];

function matchSubcategoryForCategory(
  cat: Category,
  fullTextPadded: string,
  sourceSub?: string
): string | undefined {
  const subs = cat.subcategories || [];
  const subsBn = cat.subcategoriesBn || [];
  if (subs.length === 0) return sourceSub?.trim() || undefined;

  if (sourceSub?.trim()) {
    const normSrc = normalizeForMatch(sourceSub);
    const exactIdx = subs.findIndex((s, idx) => {
      const en = normalizeForMatch(s);
      const bn = normalizeForMatch(subsBn[idx] || '');
      return (en && (en === normSrc || en.includes(normSrc) || normSrc.includes(en))) ||
        (bn && (bn === normSrc || bn.includes(normSrc) || normSrc.includes(bn)));
    });
    if (exactIdx >= 0) return subs[exactIdx];
  }

  let bestIdx = -1;
  let bestScore = 0;

  for (let i = 0; i < subs.length; i += 1) {
    const enSub = normalizeForMatch(subs[i]);
    const bnSub = normalizeForMatch(subsBn[i] || '');
    let score = 0;

    if (enSub && containsTerm(fullTextPadded, enSub)) score += 6;
    if (bnSub && containsTerm(fullTextPadded, bnSub)) score += 6;

    const tokens = [...enSub.split(' '), ...bnSub.split(' ')].filter(
      (t) => t.length >= 3 && !['and', 'the', 'for', 'set', 'sets', 'items', 'gear', 'care', 'wear', 'accessories'].includes(t)
    );
    for (const tok of tokens) {
      if (containsTerm(fullTextPadded, tok)) {
        score += 2.5;
      }
      // Simple plural/singular match for ASCII tokens (e.g. "hoodie" <-> "hoodies")
      if (/^[a-z]+$/.test(tok) && tok.endsWith('s') && tok.length >= 4) {
        const singular = tok.slice(0, -1);
        if (containsTerm(fullTextPadded, singular)) score += 2.2;
      }
    }

    if (score > bestScore) {
      bestScore = score;
      bestIdx = i;
    }
  }

  return bestIdx >= 0 && bestScore >= 2.2 ? subs[bestIdx] : undefined;
}

/**
 * Automatically classify a product (manual entry, CSV/JSON import, DropbazarBD API,
 * or any other supplier feed) into the best matching BazarMart BD category & subcategory.
 */
export function suggestProductCategory(input: AutoCategoryInput): AutoCategoryResult {
  const availableCategories = (
    input.categories && input.categories.length > 0 ? input.categories : CATEGORY_CATALOG
  ).filter((c) => !c.isArchived);

  const pool =
    availableCategories.length > 0
      ? availableCategories
      : input.categories && input.categories.length > 0
      ? input.categories
      : CATEGORY_CATALOG;

  const fallbackSlug =
    input.fallbackSlug && pool.some((c) => c.slug === input.fallbackSlug)
      ? input.fallbackSlug
      : pool.find((c) => c.slug === 'lifestyle-products')?.slug || pool[0]?.slug || 'lifestyle-products';
  const fallbackCat = pool.find((c) => c.slug === fallbackSlug) || pool[0];

  const nameNorm = normalizeForMatch(input.name || '');
  const sourceCatNormList = (input.sourceCategoryNames || [])
    .map((s) => normalizeForMatch(s))
    .filter(Boolean);
  const sourceCatJoined = sourceCatNormList.join(' ');
  const sourceSubNorm = normalizeForMatch(input.sourceSubcategory || '');
  const descNorm = normalizeForMatch((input.description || '').slice(0, 600));
  const tagsNorm = normalizeForMatch((input.tags || []).join(' '));
  const brandNorm = normalizeForMatch(input.brand || '');

  const namePadded = ` ${nameNorm} `;
  const sourcePadded = ` ${sourceCatJoined} ${sourceSubNorm} `.replace(/\s+/g, ' ');
  const descPadded = ` ${descNorm} ${tagsNorm} ${brandNorm} `.replace(/\s+/g, ' ');
  const fullPadded = `${namePadded}${sourcePadded}${descPadded}`;

  if (!nameNorm && !sourceCatJoined && !descNorm && !sourceSubNorm) {
    return {
      categorySlug: fallbackCat.slug,
      categoryName: fallbackCat.name,
      categoryNameBn: fallbackCat.nameBn,
      confidence: 'none',
      score: 0,
      matchedSource: 'fallback',
      matchedTerms: [],
      alternatives: [],
    };
  }

  // 1) Check exact slug / name / Bengali name match against explicit source categories first.
  for (const rawSource of input.sourceCategoryNames || []) {
    const trimmed = String(rawSource || '').trim();
    const norm = normalizeForMatch(trimmed);
    if (!norm) continue;
    const exact = pool.find(
      (c) =>
        normalizeForMatch(c.slug.replace(/-/g, ' ')) === norm ||
        c.slug.toLowerCase() === trimmed.toLowerCase() ||
        normalizeForMatch(c.name) === norm ||
        (c.nameBn && normalizeForMatch(c.nameBn) === norm)
    );
    if (exact && !isFallbackCategorySlug(exact.slug)) {
      const sub = matchSubcategoryForCategory(exact, fullPadded, input.sourceSubcategory);
      return {
        categorySlug: exact.slug,
        categoryName: exact.name,
        categoryNameBn: exact.nameBn,
        subcategory: sub,
        confidence: 'high',
        score: 30,
        matchedSource: 'exact_source',
        matchedTerms: [trimmed],
        alternatives: [],
      };
    }
  }

  // 2) Score every active category using curated rules + live category metadata.
  const catBySlug = new Map<string, Category>();
  for (const c of pool) {
    catBySlug.set(c.slug, c);
  }

  const scores = new Map<string, { score: number; terms: Set<string>; fromKeyword: boolean }>();
  const ensureEntry = (slug: string) => {
    let entry = scores.get(slug);
    if (!entry) {
      entry = { score: 0, terms: new Set<string>(), fromKeyword: false };
      scores.set(slug, entry);
    }
    return entry;
  };

  // Curated bilingual rules
  for (const rule of CATEGORY_KEYWORD_RULES) {
    if (!catBySlug.has(rule.slug)) continue;
    const entry = ensureEntry(rule.slug);

    for (const term of rule.strong) {
      const tNorm = normalizeForMatch(term);
      if (!tNorm) continue;
      let hit = false;
      if (nameNorm && containsTerm(namePadded, tNorm)) {
        entry.score += tNorm.includes(' ') ? 12 : 10;
        hit = true;
      }
      if (sourcePadded.trim() && containsTerm(sourcePadded, tNorm)) {
        entry.score += 8;
        hit = true;
      }
      if (!hit && descNorm && containsTerm(descPadded, tNorm)) {
        entry.score += 3.5;
        hit = true;
      }
      if (hit) {
        entry.terms.add(term);
        entry.fromKeyword = true;
      }
    }

    for (const term of rule.weak || []) {
      const tNorm = normalizeForMatch(term);
      if (!tNorm) continue;
      let hit = false;
      if (nameNorm && containsTerm(namePadded, tNorm)) {
        entry.score += 4;
        hit = true;
      }
      if (sourcePadded.trim() && containsTerm(sourcePadded, tNorm)) {
        entry.score += 3.5;
        hit = true;
      }
      if (!hit && descNorm && containsTerm(descPadded, tNorm)) {
        entry.score += 1.2;
        hit = true;
      }
      if (hit) {
        entry.terms.add(term);
        entry.fromKeyword = true;
      }
    }

    if (entry.score > 0 && rule.exclude) {
      for (const ex of rule.exclude) {
        const exNorm = normalizeForMatch(ex);
        if (!exNorm) continue;
        if (containsTerm(namePadded, exNorm) || containsTerm(sourcePadded, exNorm)) {
          entry.score -= 8;
        }
      }
    }
  }

  // Dynamic metadata matching (ensures custom admin-created categories also work automatically!)
  const genericWords = new Set([
    'and', 'for', 'the', 'with', 'new', 'set', 'sets', 'pro', 'mini', 'all', 'care',
    'wear', 'items', 'item', 'products', 'product', 'collection', 'essentials',
    'accessories', 'gear', 'tools', 'supplies', 'style', 'online', 'best', 'quality',
    'fashion', 'home', 'smart', 'kids', 'baby', 'mens', 'womens', 'ladies', 'winter', 'summer',
    'ও', 'এবং', 'পণ্য', 'সামগ্রী', 'কালেকশন', 'সেট', 'অ্যাক্সেসরিজ', 'এক্সেসরিজ',
  ]);

  for (const cat of pool) {
    if (isFallbackCategorySlug(cat.slug)) continue;
    const entry = ensureEntry(cat.slug);

    const catPhrases = [
      cat.name,
      cat.nameBn || '',
      ...(cat.subcategories || []),
      ...(cat.subcategoriesBn || []),
    ];

    for (const phrase of catPhrases) {
      const pNorm = normalizeForMatch(phrase);
      if (!pNorm || pNorm.length < 3) continue;
      if (sourcePadded.trim() && containsTerm(sourcePadded, pNorm)) {
        entry.score += 7;
        entry.terms.add(phrase);
      } else if (nameNorm && containsTerm(namePadded, pNorm)) {
        entry.score += 6;
        entry.terms.add(phrase);
      } else {
        const words = pNorm.split(' ').filter((w) => w.length >= 4 && !genericWords.has(w));
        for (const w of words) {
          if (sourcePadded.trim() && containsTerm(sourcePadded, w)) {
            entry.score += 3;
            entry.terms.add(w);
          } else if (nameNorm && containsTerm(namePadded, w)) {
            entry.score += 2.2;
            entry.terms.add(w);
          }
        }
      }
    }
  }

  // Sort candidates descending by score
  const ranked: AutoCategoryCandidate[] = [];
  for (const [slug, data] of scores.entries()) {
    if (data.score <= 0) continue;
    const cat = catBySlug.get(slug);
    if (!cat) continue;
    ranked.push({
      slug: cat.slug,
      name: cat.name,
      nameBn: cat.nameBn,
      score: Math.round(data.score * 10) / 10,
      matchedTerms: Array.from(data.terms).slice(0, 5),
      suggestedSubcategory: matchSubcategoryForCategory(cat, fullPadded, input.sourceSubcategory),
    });
  }

  ranked.sort((a, b) => b.score - a.score);

  const winner = ranked[0];
  if (!winner || winner.score < 2) {
    return {
      categorySlug: fallbackCat.slug,
      categoryName: fallbackCat.name,
      categoryNameBn: fallbackCat.nameBn,
      confidence: 'none',
      score: 0,
      matchedSource: 'fallback',
      matchedTerms: [],
      alternatives: [],
    };
  }

  const confidence: AutoCategoryConfidence =
    winner.score >= 10 ? 'high' : winner.score >= 4.5 ? 'medium' : 'low';
  const winnerData = scores.get(winner.slug);

  return {
    categorySlug: winner.slug,
    categoryName: winner.name,
    categoryNameBn: winner.nameBn,
    subcategory: winner.suggestedSubcategory,
    confidence,
    score: winner.score,
    matchedSource: winnerData?.fromKeyword ? 'keyword_match' : 'category_metadata',
    matchedTerms: winner.matchedTerms,
    alternatives: ranked.slice(1, 4),
  };
}
