import type { Category, PublicProduct } from '../types/commerce';

export type SearchMatchReason =
  | 'exact'
  | 'phrase'
  | 'prefix'
  | 'fuzzy'
  | 'phonetic'
  | 'synonym'
  | 'intent';

export interface SmartSearchMatch {
  product: PublicProduct;
  score: number;
  usedFuzzy: boolean;
  usedSynonym: boolean;
  usedIntent?: boolean;
  matchReason?: SearchMatchReason;
  matchedTerms?: string[];
}

export interface DetectedSearchIntent {
  rawQuery: string;
  strippedQuery: string;
  minPrice?: number;
  maxPrice?: number;
  isBudget?: boolean;
  tag?: 'deal' | 'bestseller' | 'new';
  inStockOnly?: boolean;
  hasIntent: boolean;
}

export interface SmartSearchResult {
  matches: SmartSearchMatch[];
  products: PublicProduct[];
  didYouMean: string | null;
  usedFuzzyFallback: boolean;
  usedAutoCorrection: boolean;
  normalizedQuery: string;
  detectedIntent: DetectedSearchIntent;
  relatedProducts: PublicProduct[];
}

export interface CategorySuggestion {
  category: Category;
  count: number;
}

export interface SearchSuggestionsResult {
  products: SmartSearchMatch[];
  categories: CategorySuggestion[];
  suggestedTerms: string[];
  didYouMean: string | null;
  detectedIntent: DetectedSearchIntent;
  usedFuzzyFallback: boolean;
}

const BENGALI_DIGITS: Record<string, string> = {
  '০': '0',
  '১': '1',
  '২': '2',
  '৩': '3',
  '৪': '4',
  '৫': '5',
  '৬': '6',
  '৭': '7',
  '৮': '8',
  '৯': '9',
};

/**
 * Bidirectional trilingual (English / Banglish / Bengali) e-commerce synonym groups.
 * Every term in a group can match any other term in the same group so customers
 * searching in Bengali, Banglish, or alternate English spellings always find relevant products.
 */
const SYNONYM_GROUPS: string[][] = [
  [
    'headphone', 'headphones', 'headset', 'hedfone', 'hedphone', 'headphn', 'hedphn',
    'earphone', 'earphones', 'earbud', 'earbuds', 'airpod', 'airpods', 'tws',
    'speaker', 'bluetooth', 'blututh', 'blutooth', 'wireless', 'wireles', 'anc',
    'audio', 'music', 'sound', 'overear', 'over ear', 'noise cancelling',
    'হেডফোন', 'হেডফন', 'ইয়ারফোন', 'ইয়ারফোন', 'ইয়ারফন', 'ইয়ারবাড', 'ইয়ারবাড',
    'স্পিকার', 'ব্লুটুথ', 'অডিও', 'ওয়্যারলেস', 'ওয়্যারলেস', 'গান', 'সাউন্ড',
  ],
  [
    'watch', 'watches', 'wtch', 'wacth', 'woch', 'waatch', 'chronograph', 'chronograf',
    'chrongraph', 'smartwatch', 'timepiece', 'wrist', 'wristwatch', 'dial', 'analog',
    'ghori', 'ghodi', 'gori', 'hathghori', 'hatghori',
    'ঘড়ি', 'ঘড়ি', 'ঘরি', 'হাতঘড়ি', 'হাতঘড়ি', 'ওয়াচ', 'ওয়াচ', 'স্মার্টওয়াচ', 'ক্রনোগ্রাফ',
  ],
  [
    'shirt', 'shirts', 'shrt', 'shart', 'shrit', 'oxford', 'polo', 'tshirt', 't shirt', 'tee',
    'panjabi', 'punjabi', 'fotua', 'jama',
    'শার্ট', 'সার্ট', 'টি-শার্ট', 'টিশার্ট', 'পাঞ্জাবি', 'ফতুয়া', 'জামা',
  ],
  [
    'mens', 'men', 'man', 'male', 'gents', 'boys',
    'ছেলেদের', 'পুরুষদের',
  ],
  [
    'womens', 'women', 'woman', 'ladies', 'lady', 'female', 'girls', 'girl',
    'মেয়েদের', 'মেয়েদের', 'মহিলাদের',
  ],
  [
    'apparel', 'fashion', 'clothing', 'cloth', 'clothes', 'dress', 'wear', 'outfit',
    'পোশাক', 'ফ্যাশন', 'কাপড়', 'কাপড়',
  ],
  [
    'cotton', 'coton', 'linen', 'linnen', 'silk', 'সিল্ক', 'লিনেন', 'কটন', 'সুতি',
  ],
  [
    'trouser', 'trousers', 'pant', 'pants', 'chino', 'chinos', 'jean', 'jeans',
    'denim', 'bottom', 'jogger', 'joggers', 'pajama', 'payjama', 'cotton trouser',
    'ট্রাউজার', 'প্যান্ট', 'জিন্স', 'চিনো', 'পায়জামা', 'পায়জামা', 'জগার',
  ],
  [
    'scarf', 'scarves', 'skarf', 'shawl', 'orna', 'odna', 'dupatta', 'hijab', 'stole',
    'স্কার্ফ', 'ওড়না', 'ওড়না', 'শাল', 'হিজাব',
  ],
  [
    'tunic', 'kurti', 'kameez', 'kamiz', 'threepiece', 'three piece', 'saree', 'shari',
    'কুর্তি', 'কুরতী', 'টিউনিক', 'থ্রিপিস', 'কামিজ', 'শাড়ি', 'শাড়ি',
  ],
  [
    'coffee', 'coffe', 'cofee', 'cofe', 'kofi', 'koffee', 'cofi', 'espresso',
    'pourover', 'pour over', 'kettle', 'ceramic', 'seramic', 'ceramik', 'mug',
    'cup', 'tea', 'teapot', 'cha', 'brew', 'brewer',
    'কফি', 'চা', 'মগ', 'কাপ', 'সিরামিক', 'কেটলি', 'পোরওভার',
  ],
  [
    'tumbler', 'tambler', 'tamblar', 'tumblar', 'bottle', 'botol', 'botal',
    'flask', 'thermos', 'insulated', 'drinkware', 'sipper', 'pani',
    'টাম্বলার', 'বোতল', 'বতল', 'ফ্লাস্ক', 'থার্মোস', 'পানির',
  ],
  [
    'steel', 'stainless', 'metal', 'স্টিল',
  ],
  [
    'kitchen', 'kithcen', 'kichen', 'dining', 'dinning', 'home', 'living', 'tray',
    'trey', 'oak', 'wood', 'wooden', 'decor', 'decoration', 'serve', 'serving',
    'desk', 'organizer', 'table', 'kath', 'kather',
    'রান্নাঘর', 'কিচেন', 'হোম', 'বাসা', 'ঘর', 'ডাইনিং', 'ট্রে', 'কাঠ', 'কাঠের', 'ডেকোর',
  ],
  [
    'leather', 'leder', 'lether', 'wallet', 'moneybag', 'bag', 'backpack', 'belt',
    'strap', 'accessory', 'accessories', 'acessories', 'purse', 'carry', 'edc',
    'চামড়া', 'চামড়া', 'লেদার', 'মানিব্যাগ', 'ব্যাগ', 'ব্যাকপ্যাক', 'বেল্ট', 'ওয়ালেট', 'ওয়ালেট', 'এক্সেসরিজ', 'স্ট্র্যাপ',
  ],
  [
    'beauty', 'buti', 'skincare', 'skin', 'cream', 'crem', 'lotion', 'serum', 'seram',
    'syrum', 'facial', 'face', 'facewash', 'cleanser', 'moisturizer', 'hydration',
    'hydra', 'perfume', 'atar', 'cosmetic', 'cosmetics', 'soap', 'shampoo', 'glow',
    'বিউটি', 'স্কিনকেয়ার', 'ক্রিম', 'লোশন', 'সিরাম', 'সেরাম', 'ফেস', 'ফেসওয়াশ', 'ত্বক', 'পারফিউম', 'আতর', 'কসমেটিকস', 'শ্যাম্পু', 'সাবান',
  ],
  [
    'mobile', 'mobail', 'phone', 'fon', 'smartphone', 'charger', 'chrger', 'cherger',
    'charging', 'chargng', 'case', 'cable', 'cabel', 'kebl', 'wire', 'cord',
    'adapter', 'adaptor', 'powerbank', 'power bank', 'braided',
    'electronics', 'electronic', 'elektronics', 'gadget', 'gadgets', 'tech', 'usb', 'usbc', 'usb c', 'type c', 'typec',
    'মোবাইল', 'ফোন', 'চার্জার', 'চার্জিং', 'কেস', 'কেবল', 'তার', 'পাওয়ারব্যাংক', 'ইলেকট্রনিক্স', 'গ্যাজেট', 'টেক', 'ইউএসবি',
  ],
  [
    'shoe', 'shoes', 'sneaker', 'sneakers', 'sandal', 'boot', 'footwear', 'juta',
    'জুতা', 'স্যান্ডেল', 'স্নিকার্স', 'কেডস',
  ],
  [
    'sunglass', 'sunglasses', 'glasses', 'eyewear', 'goggles', 'choshma', 'chosma',
    'চশমা', 'সানগ্লাস',
  ],
  [
    'ebook', 'book', 'books', 'boi', 'novel', 'guide', 'pdf',
    'বই', 'ইবুক', 'গাইড',
  ],
  [
    'deal', 'deals', 'offer', 'offers', 'discount', 'sale', 'char', 'sasta',
    'অফার', 'ডিসকাউন্ট', 'ছাড়', 'ছাড়', 'সেল',
  ],
  [
    'gift', 'gifts', 'present', 'combo', 'upohar',
    'গিফট', 'উপহার', 'কম্বো',
  ],
  [
    'navy', 'blue', 'nil', 'royal', 'black', 'kalo', 'dark', 'obsidian', 'white', 'sada', 'ivory', 'offwhite',
    'slate', 'grey', 'gray', 'brown', 'badami', 'red', 'lal', 'green', 'sobuj', 'steel', 'silver',
    'নেভি', 'নীল', 'কালো', 'সাদা', 'ধূসর', 'বাদামি', 'লাল', 'সবুজ', 'সিলভার',
  ],
];

/**
 * Conversational filler / stop-words in English, Banglish, and Bengali so queries like
 * "i want a good shirt for men under 2000 taka" focus accurately on "shirt men" + maxPrice:2000.
 */
const STOP_WORDS = new Set([
  'a', 'an', 'the', 'and', 'or', 'of', 'for', 'in', 'on', 'at', 'to', 'with', 'from', 'by',
  'is', 'are', 'be', 'me', 'my', 'i', 'we', 'you', 'want', 'need', 'show', 'find', 'search',
  'looking', 'give', 'buy', 'get', 'some', 'any', 'good', 'very', 'nice', 'original', 'quality',
  'price', 'cost', 'rate', 'tk', 'taka', 'bdt', 'rs', 'under', 'below', 'above', 'over',
  'between', 'upto', 'max', 'min', 'within', 'less', 'more', 'than',
  'chai', 'lagbe', 'dorkar', 'dekhao', 'dekhan', 'kinbo', 'dam', 'dame', 'damer', 'er',
  'ekta', 'ekti', 'bhalo', 'valo', 'niche', 'upore', 'moddhe', 'kom', 'beshi', 'theke',
  'টাকা', 'টাকার', 'দাম', 'দামে', 'দামের', 'এর', 'একটা', 'একটি', 'জন্য', 'নিচে', 'উপরে',
  'মধ্যে', 'কম', 'বেশি', 'থেকে', 'হতে', 'চাই', 'লাগবে', 'দরকার', 'দেখাও', 'দেখান', 'কিনবো',
  'ভালো', 'ভাল', 'এবং', 'ও', 'বা', 'সাথে', 'দিয়ে', 'দিয়ে', 'খুঁজছি', 'খুজছি',
]);

/**
 * Normalize digits (Bengali → ASCII), Unicode NFKC, punctuation, and whitespace.
 */
export function normalizeText(input: string): string {
  const withAsciiDigits = (input || '').replace(/[০-৯]/g, (ch) => BENGALI_DIGITS[ch] ?? ch);
  return withAsciiDigits
    .toLowerCase()
    .normalize('NFKC')
    .replace(/['’`]/g, '')
    .replace(/\u200c|\u200d|\u00ad/g, '')
    .replace(/[^\p{L}\p{N}\p{M}\s-]+/gu, ' ')
    .replace(/-/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Collapse elongated repeated characters (e.g., "waaatch" -> "watch", "shiiirt" -> "shirt")
 * while keeping normal English double letters optionally handled via phonetic/edit distance.
 */
function collapseRepeats(token: string): string {
  return token.replace(/(.)\1{2,}/g, '$1$1').replace(/(.)\1+/g, '$1');
}

function isBengali(text: string): boolean {
  return /[\u0980-\u09FF]/.test(text);
}

/**
 * Normalize Bengali spelling variants for fuzzy comparison:
 * nukta compositions, long/short vowels, sibilant & nasal pairs.
 */
function normalizeBengaliKey(token: string): string {
  return token
    .replace(/\u09af\u09bc/g, 'য়')
    .replace(/\u09a1\u09bc/g, 'ড়')
    .replace(/\u09a2\u09bc/g, 'ঢ়')
    .replace(/য়/g, 'য়')
    .replace(/ড়/g, 'ড়')
    .replace(/ঢ়/g, 'ঢ়')
    .replace(/ঁ/g, '')
    .replace(/ী/g, 'ি')
    .replace(/ূ/g, 'ু')
    .replace(/ৌ/g, 'ো')
    .replace(/ণ/g, 'ন')
    .replace(/[ষশ]/g, 'স')
    .replace(/ৎ/g, 'ত')
    .replace(/ঈ/g, 'ই')
    .replace(/ঊ/g, 'উ')
    .replace(/য়/g, 'ই');
}

function singularizeToken(token: string): string {
  if (token.length <= 3 || isBengali(token)) return token;
  if (token.endsWith('ies') && token.length > 4) return `${token.slice(0, -3)}y`;
  if (token.endsWith('ves') && token.length > 4) return `${token.slice(0, -3)}f`;
  if (token.endsWith('es') && token.length > 4 && /(ch|sh|x|s|z|o)es$/.test(token)) {
    return token.slice(0, -2);
  }
  if (token.endsWith('s') && !token.endsWith('ss')) return token.slice(0, -1);
  return token;
}

export function tokenizeQuery(input: string): string[] {
  const norm = normalizeText(input);
  if (!norm) return [];
  return Array.from(
    new Set(
      norm
        .split(' ')
        .map((t) => t.trim())
        .filter((t) => t.length >= 1)
    )
  );
}

/**
 * Lightweight phonetic skeleton tailored for English + Banglish + Bengali spelling variants
 * (e.g., "hedfone" & "headphone" -> "hdfn", "kofi" & "coffee" -> "kfi", "blututh" -> "bltt").
 */
export function phoneticKey(token: string): string {
  if (!token) return '';
  if (isBengali(token)) return normalizeBengaliKey(token);
  return token
    .toLowerCase()
    .replace(/ph/g, 'f')
    .replace(/gh/g, 'g')
    .replace(/ck/g, 'k')
    .replace(/ch/g, 'c')
    .replace(/sh/g, 's')
    .replace(/th/g, 't')
    .replace(/wh/g, 'w')
    .replace(/kn/g, 'n')
    .replace(/wr/g, 'r')
    .replace(/qu/g, 'kw')
    .replace(/q/g, 'k')
    .replace(/c([eiy])/g, 's$1')
    .replace(/c/g, 'k')
    .replace(/z/g, 's')
    .replace(/w/g, 'v')
    .replace(/y/g, 'i')
    .replace(/ee|ie/g, 'i')
    .replace(/ea/g, 'e')
    .replace(/oo|ou|ow/g, 'u')
    .replace(/(.)\1+/g, '$1');
}

/**
 * Consonant-only skeleton to rescue vowel-dropped or vowel-swapped typos
 * (e.g., "chrgr" <-> "charger", "srhm"/"srum" <-> "serum", "wtch" <-> "watch", "shrt" <-> "shirt").
 */
function consonantSkeleton(token: string): string {
  if (!token || isBengali(token)) return '';
  const p = phoneticKey(token);
  if (!p) return '';
  const first = p[0];
  const rest = p.slice(1).replace(/[aeiou]/g, '');
  return (first + rest).replace(/(.)\1+/g, '$1');
}

/**
 * Character bigram Dice similarity coefficient (0..1).
 * Great for catching severe transpositions or compound typos like "chrongrph" / "elektornics".
 */
export function diceSimilarity(a: string, b: string): number {
  if (a === b) return 1;
  if (a.length < 2 || b.length < 2) return 0;
  const map = new Map<string, number>();
  for (let i = 0; i < a.length - 1; i++) {
    const bg = a.slice(i, i + 2);
    map.set(bg, (map.get(bg) || 0) + 1);
  }
  let intersection = 0;
  for (let i = 0; i < b.length - 1; i++) {
    const bg = b.slice(i, i + 2);
    const count = map.get(bg) || 0;
    if (count > 0) {
      intersection += 1;
      map.set(bg, count - 1);
    }
  }
  return (2 * intersection) / (a.length - 1 + (b.length - 1));
}

/**
 * Damerau-Levenshtein (optimal string alignment) distance with transposition support.
 * Catches missing letters, extra letters, wrong letters, AND swapped adjacent letters.
 */
export function damerauLevenshtein(a: string, b: string, maxDistance = 4): number {
  if (a === b) return 0;
  const la = a.length;
  const lb = b.length;
  if (la === 0) return lb;
  if (lb === 0) return la;
  if (Math.abs(la - lb) > maxDistance) return maxDistance + 1;

  const dp: number[][] = Array.from({ length: la + 1 }, () => new Array<number>(lb + 1).fill(0));
  for (let i = 0; i <= la; i++) dp[i][0] = i;
  for (let j = 0; j <= lb; j++) dp[0][j] = j;

  for (let i = 1; i <= la; i++) {
    let rowMin = maxDistance + 1;
    for (let j = 1; j <= lb; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let val = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        val = Math.min(val, dp[i - 2][j - 2] + 1);
      }
      dp[i][j] = val;
      if (val < rowMin) rowMin = val;
    }
    if (rowMin > maxDistance) return maxDistance + 1;
  }

  return dp[la][lb];
}

function getAllowedEditDistance(token: string): number {
  const len = token.length;
  if (len <= 2) return 0;
  if (len <= 5) return 1;
  if (len <= 8) return 2;
  return 3;
}

const SYNONYM_MAP = new Map<string, string[]>();
const SYNONYM_KEYS: string[] = [];

for (const group of SYNONYM_GROUPS) {
  const normalizedGroup = Array.from(new Set(group.map((w) => normalizeText(w)).filter(Boolean)));
  for (const term of normalizedGroup) {
    const existing = SYNONYM_MAP.get(term);
    if (existing) {
      for (const g of normalizedGroup) {
        if (!existing.includes(g)) existing.push(g);
      }
    } else {
      SYNONYM_MAP.set(term, [...normalizedGroup]);
    }
  }
}
for (const k of SYNONYM_MAP.keys()) {
  if (!k.includes(' ')) SYNONYM_KEYS.push(k);
}

/**
 * Parse natural-language shopping intent (price limits, budget, deals, stock) from English,
 * Banglish, and Bengali queries.
 */
export function parseSearchIntent(rawQuery: string): DetectedSearchIntent {
  let working = (rawQuery || '')
    .replace(/[০-৯]/g, (ch) => BENGALI_DIGITS[ch] ?? ch)
    .toLowerCase()
    .normalize('NFKC');

  let minPrice: number | undefined;
  let maxPrice: number | undefined;
  let isBudget = false;
  let tag: DetectedSearchIntent['tag'];
  let inStockOnly: boolean | undefined;

  const consume = (regex: RegExp, handler: (match: RegExpExecArray) => void) => {
    const m = regex.exec(working);
    if (m) {
      handler(m);
      working = working.replace(m[0], ' ');
    }
  };

  // Price range: "500 to 1500", "500-2000", "500 থেকে 2000"
  consume(
    /(?:tk|taka|bdt|৳)?\s*(\d{2,6})\s*(?:-|–|to|থেকে|হতে|theke)\s*(?:tk|taka|bdt|৳)?\s*(\d{2,6})\s*(?:tk|taka|bdt|টাকা|টাকার|৳)?/i,
    (m) => {
      const a = Number(m[1]);
      const b = Number(m[2]);
      if (Number.isFinite(a) && Number.isFinite(b) && a > 0 && b > 0) {
        minPrice = Math.min(a, b);
        maxPrice = Math.max(a, b);
      }
    }
  );

  // Max price prefix: "under 2000", "below 1500 tk", "max 3000", "< 1000"
  if (maxPrice === undefined) {
    consume(
      /(?:under|below|less\s+than|up\s*to|max(?:imum)?|within|<=?)\s*(?:tk|taka|bdt|৳)?\s*(\d{2,6})\s*(?:tk|taka|bdt|টাকা|টাকার|৳)?/i,
      (m) => {
        const val = Number(m[1]);
        if (Number.isFinite(val) && val > 0) maxPrice = val;
      }
    );
  }

  // Max price suffix (Bengali/Banglish): "2000 টাকার নিচে", "1500 er niche", "1000 tk kom"
  if (maxPrice === undefined) {
    consume(
      /(?:tk|taka|bdt|৳)?\s*(\d{2,6})\s*(?:tk|taka|bdt|টাকা|টাকার|৳)?\s*(?:এর\s*|er\s*)?(?:নিচে|কম|মধ্যে|niche|kom|moddhe|under|below|max)/i,
      (m) => {
        const val = Number(m[1]);
        if (Number.isFinite(val) && val > 0) maxPrice = val;
      }
    );
  }

  // Min price prefix: "above 2000", "over 1000", "min 500", "> 1000"
  if (minPrice === undefined) {
    consume(
      /(?:above|over|more\s+than|min(?:imum)?|starting(?:\s+at)?|>=?)\s*(?:tk|taka|bdt|৳)?\s*(\d{2,6})\s*(?:tk|taka|bdt|টাকা|টাকার|৳)?/i,
      (m) => {
        const val = Number(m[1]);
        if (Number.isFinite(val) && val > 0) minPrice = val;
      }
    );
  }

  // Min price suffix (Bengali/Banglish): "2000 টাকার উপরে", "1500 er upore"
  if (minPrice === undefined) {
    consume(
      /(?:tk|taka|bdt|৳)?\s*(\d{2,6})\s*(?:tk|taka|bdt|টাকা|টাকার|৳)?\s*(?:এর\s*|er\s*)?(?:উপরে|বেশি|upore|beshi|above|over)/i,
      (m) => {
        const val = Number(m[1]);
        if (Number.isFinite(val) && val > 0) minPrice = val;
      }
    );
  }

  // Budget cues
  if (/(?:\bcheap\b|\bbudget\b|\baffordable\b|\blow\s*price\b|kom\s*dam(?:e|er)?|সস্তা|কম\s*দাম(?:ে|ের)?|বাজেট)/i.test(working)) {
    isBudget = true;
    working = working.replace(
      /(?:\bcheap\b|\bbudget\b|\baffordable\b|\blow\s*price\b|kom\s*dam(?:e|er)?|সস্তা|কম\s*দাম(?:ে|ের)?|বাজেট)/gi,
      ' '
    );
  }

  // Availability cues
  if (/(?:\bin\s*stock\b|\bavailable\b|স্টকে\s*আছে|অ্যাভেইলেবল)/i.test(working)) {
    inStockOnly = true;
    working = working.replace(/(?:\bin\s*stock\b|\bavailable\b|স্টকে\s*আছে|অ্যাভেইলেবল)/gi, ' ');
  }

  // Soft tag intent
  const normW = normalizeText(working);
  if (/(?:\bdeals?\b|\boffers?\b|\bdiscounts?\b|\bsales?\b|অফার|ডিসকাউন্ট|ছাড়|ছাড়|সেল)/i.test(normW)) {
    tag = 'deal';
  } else if (/(?:\bbestsellers?\b|\bbest\s*sellers?\b|\bpopular\b|\btop\s*selling\b|বেস্টসেলার|জনপ্রিয়|জনপ্রিয়)/i.test(normW)) {
    tag = 'bestseller';
  } else if (/(?:\bnew\s*arrivals?\b|\blatest\b|\bnew\b|নতুন)/i.test(normW)) {
    tag = 'new';
  }

  // Strip filler stop-words only if meaningful content tokens remain
  const rawTokens = tokenizeQuery(working);
  const meaningful = rawTokens.filter((t) => !STOP_WORDS.has(t));
  const strippedQuery = meaningful.join(' ').trim();

  const hasIntent = Boolean(
    minPrice !== undefined ||
      maxPrice !== undefined ||
      isBudget ||
      tag ||
      inStockOnly
  );

  return {
    rawQuery,
    strippedQuery,
    minPrice,
    maxPrice,
    isBudget: isBudget || undefined,
    tag,
    inStockOnly,
    hasIntent,
  };
}

interface IndexedProduct {
  product: PublicProduct;
  nameNorm: string;
  nameCompact: string;
  nameTokens: string[];
  metaNorm: string;
  metaTokens: string[];
  skuNorm: string;
  skuCompact: string;
  detailTokens: string[];
  descNorm: string;
  descCompact: string;
  allTokens: string[];
  allCompact: string;
}

const PRODUCT_INDEX_CACHE = new WeakMap<PublicProduct, IndexedProduct>();

function indexProduct(p: PublicProduct): IndexedProduct {
  const cached = PRODUCT_INDEX_CACHE.get(p);
  if (cached) return cached;

  const nameNorm = normalizeText(p.name);
  const nameCompact = nameNorm.replace(/\s+/g, '');
  const nameTokens = tokenizeQuery(p.name);
  const metaText = [p.brand, p.categoryName, p.categorySlug.replace(/-/g, ' '), p.subcategory].join(' ');
  const metaNorm = normalizeText(metaText);
  const metaTokens = tokenizeQuery(metaText);
  const skuNorm = normalizeText(p.sku);
  const skuCompact = skuNorm.replace(/\s+/g, '');
  const detailText = [
    ...p.tags,
    ...p.features,
    ...p.variants.map((v) => v.label),
    ...p.specs.map((s) => `${s.label} ${s.value}`),
  ].join(' ');
  const detailTokens = tokenizeQuery(detailText);
  const descNorm = normalizeText(p.description);
  const descCompact = descNorm.replace(/\s+/g, '');
  const descTokens = tokenizeQuery(p.description);
  const allTokens = Array.from(new Set([...nameTokens, ...metaTokens, ...detailTokens, ...descTokens]));
  const allCompact = `${nameCompact} ${metaNorm.replace(/\s+/g, '')} ${detailTokens.join('')}`;

  const indexed: IndexedProduct = {
    product: p,
    nameNorm,
    nameCompact,
    nameTokens,
    metaNorm,
    metaTokens,
    skuNorm,
    skuCompact,
    detailTokens,
    descNorm,
    descCompact,
    allTokens,
    allCompact,
  };
  PRODUCT_INDEX_CACHE.set(p, indexed);
  return indexed;
}

function getExpandedTerms(token: string): string[] {
  const base = normalizeText(token);
  const collapsed = collapseRepeats(base);
  const sing = singularizeToken(base);
  const bnKey = isBengali(base) ? normalizeBengaliKey(base) : '';
  const candidates = new Set<string>();

  const direct =
    SYNONYM_MAP.get(base) ||
    SYNONYM_MAP.get(sing) ||
    SYNONYM_MAP.get(collapsed) ||
    (bnKey ? SYNONYM_MAP.get(bnKey) : undefined);

  if (direct) {
    for (const d of direct) candidates.add(d);
  } else if (base.length >= 3) {
    // Fuzzy-match query token against synonym keys so typos like "hedfone", "blututh", "trosur", "ইয়ারফন" expand
    const maxD = base.length <= 4 ? 1 : base.length <= 7 ? 2 : 3;
    const basePhon = phoneticKey(collapsed);
    const baseCons = consonantSkeleton(collapsed);
    const targetBn = isBengali(base);

    for (const key of SYNONYM_KEYS) {
      if (isBengali(key) !== targetBn) continue;
      if (targetBn) {
        const kBn = normalizeBengaliKey(key);
        if (Math.abs(kBn.length - bnKey.length) > 2) continue;
        if (kBn === bnKey || (bnKey.length >= 3 && damerauLevenshtein(bnKey, kBn, 1) <= 1)) {
          const grp = SYNONYM_MAP.get(key);
          if (grp) for (const g of grp) candidates.add(g);
        }
        continue;
      }

      if (Math.abs(key.length - base.length) > maxD + 1) continue;
      const keyPhon = phoneticKey(key);
      const exactPhon = basePhon.length >= 3 && keyPhon === basePhon;
      const exactCons =
        baseCons.length >= 3 &&
        baseCons === consonantSkeleton(key) &&
        Math.abs(key.length - base.length) <= 2;
      const dist = exactPhon || exactCons ? 0 : damerauLevenshtein(collapsed, key, maxD);
      const sim =
        exactPhon || exactCons || dist <= maxD
          ? 1
          : base.length >= 5 && key.length >= 5
            ? diceSimilarity(collapsed, key)
            : 0;

      if (
        exactPhon ||
        exactCons ||
        (dist <= maxD && 1 - dist / Math.max(collapsed.length, key.length) >= 0.55) ||
        sim >= 0.68
      ) {
        const grp = SYNONYM_MAP.get(key);
        if (grp) for (const g of grp) candidates.add(g);
      }
    }
  }

  candidates.delete(base);
  candidates.delete(sing);
  return Array.from(candidates);
}

interface TokenMatchScore {
  score: number;
  usedFuzzy: boolean;
  usedSynonym: boolean;
  reason: SearchMatchReason;
  bestWord: string | null;
}

function matchSingleWordAgainstTokens(
  rawToken: string,
  tokens: string[],
  fieldWeight: number,
  allowFuzzy = true
): TokenMatchScore {
  const token = singularizeToken(rawToken);
  const collapsed = collapseRepeats(token);
  const tokenBn = isBengali(token);
  const tokenPhon = phoneticKey(collapsed);
  const tokenCons = consonantSkeleton(collapsed);
  const maxDist = getAllowedEditDistance(collapsed);

  let bestScore = 0;
  let usedFuzzy = false;
  let reason: SearchMatchReason = 'exact';
  let bestWord: string | null = null;

  const update = (score: number, fuzzy: boolean, r: SearchMatchReason, word: string) => {
    if (score > bestScore) {
      bestScore = score;
      usedFuzzy = fuzzy;
      reason = r;
      bestWord = word;
    }
  };

  for (const w of tokens) {
    const ws = singularizeToken(w);

    // 1. Exact token match
    if (w === rawToken || ws === token) {
      return { score: fieldWeight * 1.0, usedFuzzy: false, usedSynonym: false, reason: 'exact', bestWord: w };
    }

    // 2. Repeated-letter collapse exact (e.g. "waaatch" -> "watch")
    const wsCollapsed = collapseRepeats(ws);
    if (collapsed.length >= 3 && wsCollapsed === collapsed) {
      update(fieldWeight * 0.92, true, 'fuzzy', w);
      continue;
    }

    // 3. Bengali normalized exact/edit match
    if (tokenBn && isBengali(ws)) {
      const wBn = normalizeBengaliKey(ws);
      if (wBn === tokenPhon) {
        update(fieldWeight * 0.92, true, 'phonetic', w);
        continue;
      }
      if (tokenPhon.length >= 3 && (wBn.startsWith(tokenPhon) || wBn.includes(tokenPhon))) {
        update(fieldWeight * 0.78, false, 'prefix', w);
        continue;
      }
      if (tokenPhon.length >= 3 && damerauLevenshtein(tokenPhon, wBn, 1) <= 1) {
        update(fieldWeight * 0.66, true, 'fuzzy', w);
        continue;
      }
      continue;
    }

    // 4. Prefix match (autocomplete staple)
    if (token.length >= (allowFuzzy ? 2 : 4) && (w.startsWith(rawToken) || ws.startsWith(token))) {
      update(fieldWeight * 0.87, false, 'prefix', w);
      continue;
    }

    // 5. Substring match (disabled for expanded synonyms to avoid "anc" in "balance" or "smart" in "smartwatch")
    if (
      allowFuzzy &&
      token.length >= 3 &&
      (w.includes(token) || (token.length >= 4 && ws.length >= 4 && token.includes(ws)))
    ) {
      update(fieldWeight * 0.68, false, 'prefix', w);
      continue;
    }

    // 6. Fuzzy / phonetic / consonant skeleton / bigram Dice similarity
    if (allowFuzzy && maxDist > 0 && ws.length >= 3) {
      const wsPhon = phoneticKey(wsCollapsed);

      // Phonetic exact (e.g. "hedfone" <-> "headphone", "kofi" <-> "coffee")
      if (tokenPhon.length >= 3 && wsPhon === tokenPhon) {
        update(fieldWeight * 0.74, true, 'phonetic', w);
        continue;
      }

      // Phonetic prefix (e.g. "hedfon" -> "headphone")
      if (tokenPhon.length >= 4 && wsPhon.startsWith(tokenPhon)) {
        update(fieldWeight * 0.62, true, 'phonetic', w);
        continue;
      }

      // Consonant skeleton match (e.g. "wtch" -> "watch", "shrt" -> "shirt", "chrgr" -> "charger")
      if (
        tokenCons.length >= 3 &&
        Math.abs(wsCollapsed.length - collapsed.length) <= 3 &&
        consonantSkeleton(wsCollapsed) === tokenCons
      ) {
        update(fieldWeight * 0.68, true, 'phonetic', w);
        continue;
      }

      // Damerau-Levenshtein (handles insertions, deletions, substitutions, swapped adjacent letters)
      const dist = damerauLevenshtein(collapsed, wsCollapsed, maxDist);
      if (dist <= maxDist) {
        const ratio = 1 - dist / Math.max(collapsed.length, wsCollapsed.length);
        if (ratio >= 0.6 || (dist === 1 && collapsed.length >= 3)) {
          update(fieldWeight * (0.48 + 0.3 * ratio), true, 'fuzzy', w);
          continue;
        }
      }

      // Bigram Dice similarity fallback for longer words with multiple typos
      if (collapsed.length >= 5 && wsCollapsed.length >= 5) {
        const dice = diceSimilarity(collapsed, wsCollapsed);
        if (dice >= 0.6) {
          update(fieldWeight * (0.42 + 0.25 * dice), true, 'fuzzy', w);
        }
      }
    }
  }

  return { score: bestScore, usedFuzzy, usedSynonym: false, reason, bestWord };
}

function matchTokenOnProduct(rawToken: string, indexed: IndexedProduct): TokenMatchScore {
  let best: TokenMatchScore = {
    score: 0,
    usedFuzzy: false,
    usedSynonym: false,
    reason: 'exact',
    bestWord: null,
  };

  const pick = (candidate: TokenMatchScore) => {
    if (candidate.score > best.score) best = candidate;
  };

  // SKU direct / compact match (e.g., "bmwatch001" or "watch-001")
  const compactTok = rawToken.replace(/\s+/g, '');
  if (compactTok.length >= 2 && (indexed.skuNorm.includes(rawToken) || indexed.skuCompact.includes(compactTok))) {
    pick({
      score: indexed.skuCompact === compactTok ? 95 : 60,
      usedFuzzy: false,
      usedSynonym: false,
      reason: 'exact',
      bestWord: indexed.product.sku,
    });
  }

  // Primary weighted field checks
  pick(matchSingleWordAgainstTokens(rawToken, indexed.nameTokens, 100));
  pick(matchSingleWordAgainstTokens(rawToken, indexed.metaTokens, 70));
  pick(matchSingleWordAgainstTokens(rawToken, indexed.detailTokens, 44));

  // Compact compound word match (e.g., "usbc" <-> "usb c", "overear" <-> "over ear", "pourover" <-> "pour over")
  if (compactTok.length >= 4) {
    if (indexed.nameCompact.includes(compactTok)) {
      pick({ score: 82, usedFuzzy: false, usedSynonym: false, reason: 'prefix', bestWord: rawToken });
    } else if (indexed.allCompact.includes(compactTok)) {
      pick({ score: 42, usedFuzzy: false, usedSynonym: false, reason: 'prefix', bestWord: rawToken });
    }
  }

  // Description substring match (light weight)
  if (rawToken.length >= 3 && indexed.descNorm.includes(rawToken)) {
    pick({ score: 26, usedFuzzy: false, usedSynonym: false, reason: 'prefix', bestWord: null });
  }

  // Bilingual & phonetic synonym expansion if direct match wasn't strong
  if (best.score < 55) {
    const synonyms = getExpandedTerms(rawToken);
    for (const syn of synonyms) {
      if (syn.includes(' ')) {
        // Multi-word synonym phrase match
        if (indexed.nameNorm.includes(syn)) {
          pick({ score: 78, usedFuzzy: false, usedSynonym: true, reason: 'synonym', bestWord: syn });
        } else if (indexed.metaNorm.includes(syn)) {
          pick({ score: 56, usedFuzzy: false, usedSynonym: true, reason: 'synonym', bestWord: syn });
        } else if (indexed.descNorm.includes(syn)) {
          pick({ score: 24, usedFuzzy: false, usedSynonym: true, reason: 'synonym', bestWord: syn });
        }
        continue;
      }

      const nameHit = matchSingleWordAgainstTokens(syn, indexed.nameTokens, 78, false);
      if (nameHit.score > 0) {
        pick({ ...nameHit, usedSynonym: true, reason: 'synonym' });
      }
      const metaHit = matchSingleWordAgainstTokens(syn, indexed.metaTokens, 56, false);
      if (metaHit.score > 0) {
        pick({ ...metaHit, usedSynonym: true, reason: 'synonym' });
      }
      const detailHit = matchSingleWordAgainstTokens(syn, indexed.detailTokens, 36, false);
      if (detailHit.score > 0) {
        pick({ ...detailHit, usedSynonym: true, reason: 'synonym' });
      }
      if (syn.length >= 3 && indexed.descNorm.includes(syn)) {
        pick({ score: 20, usedFuzzy: false, usedSynonym: true, reason: 'synonym', bestWord: null });
      }
    }
  }

  return best;
}

function buildDidYouMean(
  rawQuery: string,
  queryTokens: string[],
  indexedCatalog: IndexedProduct[]
): string | null {
  if (queryTokens.length === 0 || indexedCatalog.length === 0) return null;

  // Build weighted vocabulary frequency map from product names, brands, categories, subcategories
  const vocab = new Map<string, number>();
  for (const item of indexedCatalog) {
    for (const w of item.nameTokens) {
      if (w.length >= 3) vocab.set(w, (vocab.get(w) || 0) + 4);
    }
    for (const w of item.metaTokens) {
      if (w.length >= 3) vocab.set(w, (vocab.get(w) || 0) + 2);
    }
    for (const w of item.detailTokens) {
      if (w.length >= 3 && !isBengali(w)) vocab.set(w, (vocab.get(w) || 0) + 1);
    }
  }

  let changed = false;
  const correctedTokens: string[] = [];

  for (const qTok of queryTokens) {
    const qSing = singularizeToken(qTok);
    const qCollapsed = collapseRepeats(qSing);
    if (vocab.has(qTok) || vocab.has(qSing)) {
      correctedTokens.push(qTok);
      continue;
    }

    // If token is a valid prefix of a catalog word, don't flag as typo
    let isPrefixOfCatalog = false;
    if (qTok.length >= 3) {
      for (const word of vocab.keys()) {
        if (word.startsWith(qTok)) {
          isPrefixOfCatalog = true;
          break;
        }
      }
    }
    if (isPrefixOfCatalog) {
      correctedTokens.push(qTok);
      continue;
    }

    const qPhon = phoneticKey(qCollapsed);
    const qCons = consonantSkeleton(qCollapsed);
    const maxDist = Math.max(1, getAllowedEditDistance(qCollapsed));
    let bestWord: string | null = null;
    let bestScore = Infinity;
    let bestFreq = 0;

    for (const [word, freq] of vocab.entries()) {
      const wSing = singularizeToken(word);
      const wCollapsed = collapseRepeats(wSing);

      if (isBengali(qTok) && isBengali(word)) {
        const d = damerauLevenshtein(normalizeBengaliKey(qTok), normalizeBengaliKey(word), 1);
        if (d <= 1 && (d < bestScore || (d === bestScore && freq > bestFreq))) {
          bestScore = d;
          bestFreq = freq;
          bestWord = word;
        }
        continue;
      }
      if (isBengali(qTok) !== isBengali(word)) continue;

      const isPhonMatch = qPhon.length >= 3 && phoneticKey(wCollapsed) === qPhon;
      const isConsMatch =
        qCons.length >= 3 &&
        Math.abs(wCollapsed.length - qCollapsed.length) <= 3 &&
        consonantSkeleton(wCollapsed) === qCons;
      const dist = damerauLevenshtein(qCollapsed, wCollapsed, maxDist);
      const dice = qCollapsed.length >= 5 && wCollapsed.length >= 5 ? diceSimilarity(qCollapsed, wCollapsed) : 0;

      let effectiveDist = dist;
      if (isPhonMatch) effectiveDist = Math.min(effectiveDist, 0.7);
      else if (isConsMatch) effectiveDist = Math.min(effectiveDist, 0.9);
      else if (dice >= 0.62) effectiveDist = Math.min(effectiveDist, 1.5);

      if (effectiveDist <= maxDist) {
        const simRatio = 1 - Math.min(dist, maxDist) / Math.max(qCollapsed.length, wCollapsed.length);
        if (isPhonMatch || isConsMatch || dice >= 0.62 || simRatio >= 0.5) {
          if (effectiveDist < bestScore || (effectiveDist === bestScore && freq > bestFreq)) {
            bestScore = effectiveDist;
            bestFreq = freq;
            bestWord = word;
          }
        }
      }
    }

    if (!bestWord) {
      // Fall back to highest-frequency catalog word from synonym group (e.g. "ghori" -> "chronograph"/"watch")
      const expanded = getExpandedTerms(qTok);
      for (const syn of expanded) {
        if (syn.includes(' ')) continue;
        const synFreq = vocab.get(syn) || 0;
        if (synFreq > bestFreq) {
          bestFreq = synFreq;
          bestWord = syn;
        }
      }
    }

    if (bestWord && normalizeText(bestWord) !== qTok) {
      correctedTokens.push(bestWord);
      changed = true;
    } else {
      correctedTokens.push(qTok);
    }
  }

  if (!changed) return null;
  const deduped: string[] = [];
  for (const tok of correctedTokens) {
    if (!deduped.includes(tok)) deduped.push(tok);
  }
  const suggestion = deduped.join(' ').trim();
  if (!suggestion || normalizeText(suggestion) === normalizeText(rawQuery)) return null;
  return suggestion;
}

function getPopularFallbackProducts(products: PublicProduct[], limit = 4): PublicProduct[] {
  return [...products]
    .filter((p) => !p.isArchived)
    .sort((a, b) => {
      const aStock = a.stock > 0 ? 1 : 0;
      const bStock = b.stock > 0 ? 1 : 0;
      if (aStock !== bStock) return bStock - aStock;
      const aRank =
        (a.tags.includes('bestseller') ? 4 : 0) +
        (a.tags.includes('featured') ? 2 : 0) +
        (a.tags.includes('deal') ? 1 : 0);
      const bRank =
        (b.tags.includes('bestseller') ? 4 : 0) +
        (b.tags.includes('featured') ? 2 : 0) +
        (b.tags.includes('deal') ? 1 : 0);
      if (bRank !== aRank) return bRank - aRank;
      return b.createdAt.localeCompare(a.createdAt);
    })
    .slice(0, limit);
}

/**
 * Full-featured client-side smart search engine with:
 * - Natural-language intent parsing (price ranges, "under 2000", "১৫০০ টাকার নিচে", budget, deals)
 * - Bengali digit normalization (০-৯ → 0-9) & Bengali spelling/nukta normalization
 * - Stop-word stripping in English, Banglish & Bengali
 * - Exact, prefix, compound-word ("usbc" ↔ "usb c"), substring & multi-word out-of-order matching
 * - Damerau-Levenshtein typo tolerance + repeated-character collapsing + bigram Dice similarity
 * - Phonetic & consonant-skeleton matching for English/Banglish typos ("hedfone", "blututh", "trosur", "chrgr")
 * - Bidirectional Bengali ↔ English ↔ Banglish synonym expansion
 * - Relevance scoring, "Did you mean?" auto-correction & non-dead-end fallback recommendations
 */
export function smartSearchProducts(
  products: PublicProduct[],
  rawQuery: string,
  options?: { limit?: number; includeRelated?: boolean }
): SmartSearchResult {
  const detectedIntent = parseSearchIntent(rawQuery);
  const normQuery = normalizeText(rawQuery);

  if (!normQuery) {
    return {
      matches: products.map((product) => ({
        product,
        score: 0,
        usedFuzzy: false,
        usedSynonym: false,
        matchReason: 'exact' as const,
      })),
      products,
      didYouMean: null,
      usedFuzzyFallback: false,
      usedAutoCorrection: false,
      normalizedQuery: '',
      detectedIntent,
      relatedProducts: [],
    };
  }

  // Filter strictly when user explicitly gave a price or stock constraint
  const applyPriceFilter = (p: PublicProduct) => {
    if (detectedIntent.minPrice !== undefined && p.sellingPrice < detectedIntent.minPrice) return false;
    if (detectedIntent.maxPrice !== undefined && p.sellingPrice > detectedIntent.maxPrice) return false;
    if (detectedIntent.inStockOnly && p.stock <= 0) return false;
    return true;
  };

  const queryTokens = tokenizeQuery(detectedIntent.strippedQuery || normQuery);
  const effectiveNormQuery = normalizeText(detectedIntent.strippedQuery || normQuery);
  const isPureIntentQuery =
    detectedIntent.hasIntent && detectedIntent.strippedQuery.length === 0;

  const indexedCatalog = products.map(indexProduct);
  const results: SmartSearchMatch[] = [];
  let anyDirectMatch = false;

  if (isPureIntentQuery) {
    for (const indexed of indexedCatalog) {
      if (!applyPriceFilter(indexed.product)) continue;
      if (detectedIntent.tag && !indexed.product.tags.includes(detectedIntent.tag)) {
        // Only require tag if no price constraint was supplied
        if (detectedIntent.minPrice === undefined && detectedIntent.maxPrice === undefined) continue;
      }
      let score = 50;
      if (detectedIntent.tag && indexed.product.tags.includes(detectedIntent.tag)) score += 30;
      if (indexed.product.stock > 0) score += 8;
      if (detectedIntent.isBudget) score += Math.max(0, 20 - indexed.product.sellingPrice / 400);
      if (indexed.product.tags.includes('bestseller')) score += 4;
      results.push({
        product: indexed.product,
        score: Math.round(score * 100) / 100,
        usedFuzzy: false,
        usedSynonym: false,
        usedIntent: true,
        matchReason: 'intent',
        matchedTerms: [],
      });
    }
    anyDirectMatch = results.length > 0;
  } else {
    for (const indexed of indexedCatalog) {
      if (!applyPriceFilter(indexed.product)) continue;

      let totalScore = 0;
      let matchedCount = 0;
      let usedFuzzy = false;
      let usedSynonym = false;
      let bestReason: SearchMatchReason = 'exact';
      const matchedTerms: string[] = [];

      for (const qTok of queryTokens) {
        const hit = matchTokenOnProduct(qTok, indexed);
        if (hit.score > 0) {
          matchedCount += 1;
          totalScore += hit.score;
          if (hit.usedFuzzy) usedFuzzy = true;
          if (hit.usedSynonym) usedSynonym = true;
          if (hit.bestWord && !matchedTerms.includes(hit.bestWord)) {
            matchedTerms.push(hit.bestWord);
          }
          if (matchedCount === 1 || hit.reason === 'exact') {
            bestReason = hit.reason;
          }
        }
      }

      if (matchedCount === 0) continue;

      // Require healthy coverage for multi-word queries while allowing partial match on 3+ word queries
      const coverage = matchedCount / queryTokens.length;
      if (queryTokens.length === 2 && coverage < 0.5) continue;
      if (queryTokens.length >= 3 && coverage < 0.5) continue;

      // Exact/contiguous phrase bonuses
      const compactPhrase = effectiveNormQuery.replace(/\s+/g, '');
      if (effectiveNormQuery && indexed.nameNorm.includes(effectiveNormQuery)) {
        totalScore += 50;
        usedFuzzy = false;
        bestReason = 'phrase';
      } else if (compactPhrase.length >= 4 && indexed.nameCompact.includes(compactPhrase)) {
        totalScore += 32;
        bestReason = 'phrase';
      } else if (effectiveNormQuery && indexed.metaNorm.includes(effectiveNormQuery)) {
        totalScore += 28;
      } else if (effectiveNormQuery && indexed.descNorm.includes(effectiveNormQuery)) {
        totalScore += 18;
      }

      // Coverage bonus rewards matching ALL words in the query
      totalScore += coverage * 40;
      if (matchedCount === queryTokens.length && queryTokens.length >= 2) {
        totalScore += 25;
      }

      // Soft intent boosts (price/budget/tag)
      let usedIntent = false;
      if (detectedIntent.tag && indexed.product.tags.includes(detectedIntent.tag)) {
        totalScore += 12;
        usedIntent = true;
      }
      if (detectedIntent.isBudget) {
        totalScore += Math.max(0, 14 - indexed.product.sellingPrice / 450);
        usedIntent = true;
      }
      if (detectedIntent.minPrice !== undefined || detectedIntent.maxPrice !== undefined) {
        usedIntent = true;
      }

      // Small merchandising tie-breakers
      if (indexed.product.stock > 0) totalScore += 4;
      if (indexed.product.tags.includes('bestseller')) totalScore += 2.5;
      if (indexed.product.tags.includes('featured')) totalScore += 1.5;

      if (!usedFuzzy && !usedSynonym && matchedCount === queryTokens.length) {
        anyDirectMatch = true;
      }

      results.push({
        product: indexed.product,
        score: Math.round(totalScore * 100) / 100,
        usedFuzzy,
        usedSynonym,
        usedIntent,
        matchReason: bestReason,
        matchedTerms,
      });
    }
  }

  results.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (detectedIntent.isBudget && a.product.sellingPrice !== b.product.sellingPrice) {
      return a.product.sellingPrice - b.product.sellingPrice;
    }
    return b.product.createdAt.localeCompare(a.product.createdAt);
  });

  // Compute "Did you mean?" whenever there is no clean direct full-token match
  const didYouMean =
    !isPureIntentQuery && !anyDirectMatch
      ? buildDidYouMean(detectedIntent.strippedQuery || rawQuery, queryTokens, indexedCatalog)
      : null;

  const usedFuzzyFallback = results.length > 0 && !anyDirectMatch;
  const usedAutoCorrection = Boolean(
    usedFuzzyFallback && results.some((r) => r.usedFuzzy || r.usedSynonym)
  );
  const limited = options?.limit ? results.slice(0, options.limit) : results;

  const relatedProducts =
    options?.includeRelated !== false && results.length === 0
      ? getPopularFallbackProducts(products, 4)
      : [];

  return {
    matches: limited,
    products: limited.map((m) => m.product),
    didYouMean,
    usedFuzzyFallback,
    usedAutoCorrection,
    normalizedQuery: normQuery,
    detectedIntent,
    relatedProducts,
  };
}

/**
 * Rich autocomplete engine for header search bars (desktop & mobile).
 * Returns fuzzy-matched products, matching category shortcuts, suggested search terms,
 * detected intent (e.g., maxPrice), and "Did you mean?" correction.
 */
export function getSearchSuggestions(
  products: PublicProduct[],
  categories: Category[],
  rawQuery: string,
  options?: { productLimit?: number; categoryLimit?: number; termLimit?: number }
): SearchSuggestionsResult {
  const productLimit = options?.productLimit ?? 6;
  const categoryLimit = options?.categoryLimit ?? 3;
  const termLimit = options?.termLimit ?? 4;

  const searchRes = smartSearchProducts(products, rawQuery, {
    limit: productLimit,
    includeRelated: false,
  });

  const qNorm = normalizeText(searchRes.detectedIntent.strippedQuery || rawQuery);
  const qTokens = tokenizeQuery(qNorm);

  // Match categories directly or via products found
  const matchedCatMap = new Map<string, { category: Category; score: number }>();
  const productCountByCat = new Map<string, number>();
  for (const p of products) {
    productCountByCat.set(p.categorySlug, (productCountByCat.get(p.categorySlug) || 0) + 1);
  }

  for (const cat of categories) {
    if (cat.slug === 'ebooks') continue;
    const catTokens = tokenizeQuery(`${cat.name} ${cat.slug.replace(/-/g, ' ')} ${cat.subcategories.join(' ')}`);
    let score = 0;
    for (const qTok of qTokens) {
      const hit = matchSingleWordAgainstTokens(qTok, catTokens, 80);
      if (hit.score > 0) score += hit.score;
      else {
        const expanded = getExpandedTerms(qTok);
        for (const syn of expanded) {
          if (syn.includes(' ')) continue;
          const sHit = matchSingleWordAgainstTokens(syn, catTokens, 50);
          if (sHit.score > 0) {
            score += sHit.score;
            break;
          }
        }
      }
    }
    if (score >= 40) {
      matchedCatMap.set(cat.slug, { category: cat, score });
    }
  }

  // Also include categories of top matched products
  for (const m of searchRes.matches.slice(0, 3)) {
    const slug = m.product.categorySlug;
    if (!matchedCatMap.has(slug)) {
      const cat = categories.find((c) => c.slug === slug);
      if (cat && cat.slug !== 'ebooks') {
        matchedCatMap.set(slug, { category: cat, score: 30 });
      }
    }
  }

  const matchedCategories: CategorySuggestion[] = Array.from(matchedCatMap.values())
    .sort((a, b) => b.score - a.score)
    .slice(0, categoryLimit)
    .map((entry) => ({
      category: entry.category,
      count: productCountByCat.get(entry.category.slug) || 0,
    }));

  // Build concise clickable search phrases from top matches + didYouMean
  const termSet = new Set<string>();
  const rawLower = rawQuery.trim().toLowerCase();
  if (searchRes.didYouMean) termSet.add(searchRes.didYouMean);
  for (const m of searchRes.matches) {
    const sub = m.product.subcategory?.trim();
    if (sub && sub.toLowerCase() !== rawLower) {
      termSet.add(sub);
    }
    const shortName = m.product.name.split(' ').slice(0, 4).join(' ').trim();
    if (shortName && shortName.toLowerCase() !== rawLower) {
      termSet.add(shortName);
    }
    if (termSet.size >= termLimit) break;
  }

  return {
    products: searchRes.matches,
    categories: matchedCategories,
    suggestedTerms: Array.from(termSet).slice(0, termLimit),
    didYouMean: searchRes.didYouMean,
    detectedIntent: searchRes.detectedIntent,
    usedFuzzyFallback: searchRes.usedFuzzyFallback,
  };
}

/**
 * Split text into highlighted and non-highlighted segments for autocomplete display.
 */
export function splitHighlightSegments(
  text: string,
  rawQuery: string,
  extraTerms: string[] = []
): Array<{ text: string; highlight: boolean }> {
  if (!text) return [];
  const terms = Array.from(
    new Set(
      [...tokenizeQuery(rawQuery), ...extraTerms.map((t) => normalizeText(t))]
        .filter((t) => t.length >= 2 && !STOP_WORDS.has(t))
        .sort((a, b) => b.length - a.length)
    )
  );
  if (terms.length === 0) return [{ text, highlight: false }];

  const escaped = terms.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const regex = new RegExp(`(${escaped.join('|')})`, 'giu');
  const parts = text.split(regex).filter((p) => p.length > 0);
  const lowerSet = new Set(terms.map((t) => t.toLowerCase()));

  return parts.map((part) => ({
    text: part,
    highlight: lowerSet.has(part.toLowerCase()),
  }));
}

/**
 * Lightweight typo-tolerant matcher for secondary search bars (e.g., Blog or Admin filters).
 */
export function simpleSmartTextMatch(haystack: string, rawQuery: string): boolean {
  const normQ = normalizeText(rawQuery);
  if (!normQ) return true;
  const normH = normalizeText(haystack);
  if (normH.includes(normQ)) return true;

  const qTokens = tokenizeQuery(normQ);
  const hTokens = tokenizeQuery(normH);
  return qTokens.every((qTok) => {
    const hit = matchSingleWordAgainstTokens(qTok, hTokens, 100);
    return hit.score >= 45;
  });
}
