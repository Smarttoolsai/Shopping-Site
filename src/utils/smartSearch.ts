import type { PublicProduct } from '../types/commerce';

export interface SmartSearchMatch {
  product: PublicProduct;
  score: number;
  usedFuzzy: boolean;
  usedSynonym: boolean;
}

export interface SmartSearchResult {
  matches: SmartSearchMatch[];
  products: PublicProduct[];
  didYouMean: string | null;
  usedFuzzyFallback: boolean;
}

/**
 * Bidirectional bilingual (English / Banglish / Bengali) e-commerce synonym groups.
 * Every term in a group can match any other term in the same group so customers
 * searching in Bengali, Banglish, or alternate English spellings find real products.
 */
const SYNONYM_GROUPS: string[][] = [
  [
    'headphone', 'headphones', 'headset', 'hedfone', 'hedphone', 'headphn',
    'earphone', 'earphones', 'earbud', 'earbuds', 'airpod', 'airpods',
    'speaker', 'bluetooth', 'wireless', 'audio', 'music', 'sound', 'overear',
    'হেডফোন', 'হেডফন', 'ইয়ারফোন', 'ইয়ারফোন', 'ইয়ারবাড', 'ইয়ারবাড',
    'স্পিকার', 'ব্লুটুথ', 'অডিও', 'ওয়্যারলেস', 'ওয়্যারলেস', 'গান',
  ],
  [
    'watch', 'watches', 'wtch', 'wacth', 'woch', 'chronograph', 'chronograf',
    'smartwatch', 'timepiece', 'wrist', 'ghori', 'ghodi', 'gori',
    'ঘড়ি', 'ঘড়ি', 'হাতঘড়ি', 'হাতঘড়ি', 'ওয়াচ', 'ওয়াচ', 'স্মার্টওয়াচ', 'ক্রনোগ্রাফ',
  ],
  [
    'shirt', 'shirts', 'shrt', 'shart', 'shrit', 'linen', 'cotton', 'oxford',
    'casual', 'formal', 'mens', 'men', 'polo', 'tshirt', 'tee', 'panjabi', 'punjabi',
    'fotua', 'jama', 'apparel', 'fashion', 'clothing', 'cloth', 'clothes', 'dress',
    'শার্ট', 'সার্ট', 'টি-শার্ট', 'টিশার্ট', 'পাঞ্জাবি', 'ফতুয়া', 'জামা', 'পোশাক',
    'ফ্যাশন', 'ছেলেদের', 'লিনেন', 'কটন', 'সুতি', 'কাপড়', 'কাপড়',
  ],
  [
    'scarf', 'scarves', 'skarf', 'shawl', 'orna', 'odna', 'dupatta', 'hijab',
    'stole', 'silk', 'tunic', 'kurti', 'womens', 'women', 'ladies', 'female',
    'স্কার্ফ', 'ওড়না', 'ওড়না', 'শাল', 'হিজাব', 'কুর্তি', 'টিউনিক', 'থ্রিপিস',
    'মেয়েদের', 'মেয়েদের', 'মহিলাদের', 'সিল্ক', 'শাড়ি', 'শাড়ি',
  ],
  [
    'coffee', 'coffe', 'cofee', 'kofi', 'koffee', 'cofi', 'espresso', 'pourover',
    'pour', 'kettle', 'ceramic', 'seramic', 'mug', 'cup', 'tea', 'teapot',
    'কফি', 'চা', 'মগ', 'কাপ', 'সিরামিক', 'কেটলি', 'পোরওভার',
  ],
  [
    'tumbler', 'tambler', 'bottle', 'botol', 'flask', 'thermos', 'insulated',
    'travel', 'steel', 'stainless', 'drinkware', 'water', 'pot',
    'টাম্বলার', 'বোতল', 'ফ্লাস্ক', 'থার্মোস', 'স্টিল', 'পানির', 'মগ',
  ],
  [
    'kitchen', 'dining', 'home', 'living', 'tray', 'oak', 'wood', 'decor',
    'রান্নাঘর', 'কিচেন', 'হোম', 'বাসা', 'ঘর', 'ডাইনিং', 'ট্রে', 'কাঠ',
  ],
  [
    'leather', 'leder', 'wallet', 'moneybag', 'bag', 'backpack', 'belt',
    'strap', 'accessory', 'accessories', 'চামড়া', 'চামড়া', 'লেদার', 'মানিব্যাগ',
    'ব্যাগ', 'ব্যাকপ্যাক', 'বেল্ট', 'ওয়ালেট', 'ওয়ালেট', 'এক্সেসরিজ',
  ],
  [
    'beauty', 'skincare', 'skin', 'cream', 'lotion', 'serum', 'perfume', 'atar',
    'cosmetic', 'cosmetics', 'care', 'face', 'soap', 'shampoo',
    'বিউটি', 'স্কিনকেয়ার', 'ক্রিম', 'লোশন', 'পারফিউম', 'আতর', 'কসমেটিকস', 'শ্যাম্পু', 'সাবান',
  ],
  [
    'mobile', 'phone', 'smartphone', 'charger', 'cable', 'adapter', 'powerbank',
    'electronics', 'electronic', 'gadget', 'tech', 'usb',
    'মোবাইল', 'ফোন', 'চার্জার', 'কেবল', 'পাওয়ারব্যাংক', 'ইলেকট্রনিক্স', 'গ্যাজেট', 'টেক',
  ],
  [
    'shoe', 'shoes', 'sneaker', 'sneakers', 'sandal', 'boot', 'footwear',
    'জুতা', 'স্যান্ডেল', 'স্নিকার্স', 'কেডস',
  ],
  [
    'sunglass', 'sunglasses', 'glasses', 'eyewear', 'goggles',
    'চশমা', 'সানগ্লাস',
  ],
  [
    'ebook', 'book', 'books', 'boi', 'novel', 'guide', 'pdf',
    'বই', 'ইবুক', 'গাইড',
  ],
  [
    'deal', 'deals', 'offer', 'discount', 'sale', 'bestseller', 'best', 'new',
    'অফার', 'ডিসকাউন্ট', 'ছাড়', 'ছাড়', 'সেল', 'নতুন', 'বেস্টসেলার', 'সেরা',
  ],
  [
    'gift', 'gifts', 'present', 'combo', 'set',
    'গিফট', 'উপহার', 'কম্বো', 'সেট',
  ],
  [
    'navy', 'blue', 'nil', 'black', 'kalo', 'white', 'sada', 'slate', 'grey', 'gray', 'brown', 'red', 'lal', 'green', 'sobuj',
    'নেভি', 'নীল', 'কালো', 'সাদা', 'ধূসর', 'বাদামি', 'লাল', 'সবুজ',
  ],
];

const SYNONYM_MAP = new Map<string, string[]>();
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

/**
 * Normalize text: lowercase, keep letters (including Bengali Unicode range), digits, and spaces.
 */
export function normalizeText(input: string): string {
  return (input || '')
    .toLowerCase()
    .normalize('NFKC')
    .replace(/['’`]/g, '')
    .replace(/[^\p{L}\p{N}\p{M}\s-]+/gu, ' ')
    .replace(/-/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function singularizeToken(token: string): string {
  if (token.length <= 3) return token;
  if (/[\u0980-\u09FF]/.test(token)) return token;
  if (token.endsWith('ies') && token.length > 4) return `${token.slice(0, -3)}y`;
  if (token.endsWith('es') && token.length > 4 && /(ch|sh|x|s|z)es$/.test(token)) {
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
 * Lightweight phonetic skeleton tailored for English + Banglish typos
 * (e.g., "hedfone" & "headphone" -> "hdtfn"/"hdpfn" or "kofi" & "coffee" -> "kfi").
 */
export function phoneticKey(token: string): string {
  if (!token || /[\u0980-\u09FF]/.test(token)) return token;
  return token
    .toLowerCase()
    .replace(/ph/g, 'f')
    .replace(/ck/g, 'k')
    .replace(/ch/g, 'c')
    .replace(/sh/g, 's')
    .replace(/th/g, 't')
    .replace(/wh/g, 'w')
    .replace(/q/g, 'k')
    .replace(/c([aou]|$)/g, 'k$1')
    .replace(/z/g, 's')
    .replace(/w/g, 'v')
    .replace(/ee|ea|ie/g, 'i')
    .replace(/oo|ou/g, 'u')
    .replace(/(.)\1+/g, '$1');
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
      let val = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost
      );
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
  if (len <= 4) return 1;
  if (len <= 7) return 2;
  return 3;
}

interface IndexedProduct {
  product: PublicProduct;
  nameNorm: string;
  nameTokens: string[];
  metaTokens: string[];
  skuNorm: string;
  detailTokens: string[];
  descNorm: string;
  allTokens: string[];
}

function indexProduct(p: PublicProduct): IndexedProduct {
  const nameNorm = normalizeText(p.name);
  const nameTokens = tokenizeQuery(p.name);
  const metaText = [p.brand, p.categoryName, p.categorySlug.replace(/-/g, ' '), p.subcategory].join(' ');
  const metaTokens = tokenizeQuery(metaText);
  const skuNorm = normalizeText(p.sku);
  const detailText = [
    ...p.tags,
    ...p.features,
    ...p.variants.map((v) => v.label),
    ...p.specs.map((s) => `${s.label} ${s.value}`),
  ].join(' ');
  const detailTokens = tokenizeQuery(detailText);
  const descNorm = normalizeText(p.description);
  const descTokens = tokenizeQuery(p.description);
  const allTokens = Array.from(new Set([...nameTokens, ...metaTokens, ...detailTokens, ...descTokens]));
  return { product: p, nameNorm, nameTokens, metaTokens, skuNorm, detailTokens, descNorm, allTokens };
}

function getExpandedTerms(token: string): string[] {
  const base = normalizeText(token);
  const sing = singularizeToken(base);
  const candidates = new Set<string>();
  const direct = SYNONYM_MAP.get(base) || SYNONYM_MAP.get(sing);
  if (direct) {
    for (const d of direct) candidates.add(d);
  } else if (base.length >= 4) {
    // Also fuzzy-match query token against synonym keys so typos like "hedfone" or "cofee" expand
    const maxD = base.length <= 5 ? 1 : 2;
    const basePhon = phoneticKey(base);
    for (const [key, group] of SYNONYM_MAP.entries()) {
      if (Math.abs(key.length - base.length) > maxD) continue;
      if (
        (basePhon.length >= 3 && phoneticKey(key) === basePhon) ||
        damerauLevenshtein(base, key, maxD) <= maxD
      ) {
        for (const g of group) candidates.add(g);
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
  bestWord: string | null;
}

function matchSingleWordAgainstTokens(
  rawToken: string,
  tokens: string[],
  fieldWeight: number
): TokenMatchScore {
  const token = singularizeToken(rawToken);
  const tokenPhon = phoneticKey(token);
  const maxDist = getAllowedEditDistance(token);

  let bestScore = 0;
  let usedFuzzy = false;
  let bestWord: string | null = null;

  for (const w of tokens) {
    const ws = singularizeToken(w);

    if (w === rawToken || ws === token) {
      return { score: fieldWeight * 1.0, usedFuzzy: false, usedSynonym: false, bestWord: w };
    }
    if (token.length >= 2 && (w.startsWith(rawToken) || ws.startsWith(token))) {
      const s = fieldWeight * 0.85;
      if (s > bestScore) {
        bestScore = s;
        usedFuzzy = false;
        bestWord = w;
      }
      continue;
    }
    if (token.length >= 3 && (w.includes(token) || (token.length >= 4 && ws.length >= 4 && token.includes(ws)))) {
      const s = fieldWeight * 0.65;
      if (s > bestScore) {
        bestScore = s;
        usedFuzzy = false;
        bestWord = w;
      }
      continue;
    }

    if (maxDist > 0 && ws.length >= 3) {
      // Phonetic match (great for Banglish / English spelling variants like "hedfone" <-> "headphone", "kofi" <-> "coffee")
      if (tokenPhon.length >= 3 && phoneticKey(ws) === tokenPhon) {
        const s = fieldWeight * 0.68;
        if (s > bestScore) {
          bestScore = s;
          usedFuzzy = true;
          bestWord = w;
        }
        continue;
      }

      // Phonetic prefix match for partial typos (e.g. "hedfon" -> "headphone")
      if (tokenPhon.length >= 4 && phoneticKey(ws).startsWith(tokenPhon)) {
        const s = fieldWeight * 0.58;
        if (s > bestScore) {
          bestScore = s;
          usedFuzzy = true;
          bestWord = w;
        }
        continue;
      }

      const dist = damerauLevenshtein(token, ws, maxDist);
      if (dist <= maxDist) {
        const ratio = 1 - dist / Math.max(token.length, ws.length);
        // Require a healthy similarity ratio for longer fuzzy matches to avoid junk hits
        if (ratio >= 0.5 || (dist === 1 && token.length >= 3)) {
          const s = fieldWeight * (0.45 + 0.3 * ratio);
          if (s > bestScore) {
            bestScore = s;
            usedFuzzy = true;
            bestWord = w;
          }
        }
      }
    }
  }

  return { score: bestScore, usedFuzzy, usedSynonym: false, bestWord };
}

function matchTokenOnProduct(rawToken: string, indexed: IndexedProduct): TokenMatchScore {
  let best: TokenMatchScore = { score: 0, usedFuzzy: false, usedSynonym: false, bestWord: null };

  const pick = (candidate: TokenMatchScore) => {
    if (candidate.score > best.score) best = candidate;
  };

  // SKU direct/prefix match
  if (rawToken.length >= 2 && indexed.skuNorm.includes(rawToken)) {
    pick({
      score: indexed.skuNorm === rawToken ? 90 : 55,
      usedFuzzy: false,
      usedSynonym: false,
      bestWord: indexed.product.sku,
    });
  }

  // Primary weighted field checks
  pick(matchSingleWordAgainstTokens(rawToken, indexed.nameTokens, 100));
  pick(matchSingleWordAgainstTokens(rawToken, indexed.metaTokens, 68));
  pick(matchSingleWordAgainstTokens(rawToken, indexed.detailTokens, 42));

  // Description substring match (light weight)
  if (rawToken.length >= 3 && indexed.descNorm.includes(rawToken)) {
    pick({ score: 26, usedFuzzy: false, usedSynonym: false, bestWord: null });
  }

  // Bilingual & phonetic synonym expansion if direct match wasn't strong
  if (best.score < 50) {
    const synonyms = getExpandedTerms(rawToken);
    for (const syn of synonyms) {
      const nameHit = matchSingleWordAgainstTokens(syn, indexed.nameTokens, 76);
      if (nameHit.score > 0) {
        pick({ ...nameHit, usedSynonym: true, usedFuzzy: nameHit.usedFuzzy });
      }
      const metaHit = matchSingleWordAgainstTokens(syn, indexed.metaTokens, 54);
      if (metaHit.score > 0) {
        pick({ ...metaHit, usedSynonym: true, usedFuzzy: metaHit.usedFuzzy });
      }
      const detailHit = matchSingleWordAgainstTokens(syn, indexed.detailTokens, 34);
      if (detailHit.score > 0) {
        pick({ ...detailHit, usedSynonym: true, usedFuzzy: detailHit.usedFuzzy });
      }
      if (syn.length >= 3 && indexed.descNorm.includes(syn)) {
        pick({ score: 20, usedFuzzy: false, usedSynonym: true, bestWord: null });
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

  // Build vocabulary frequency map from product names, brands, categories, subcategories
  const vocab = new Map<string, number>();
  for (const item of indexedCatalog) {
    for (const w of item.nameTokens) {
      if (w.length >= 3) vocab.set(w, (vocab.get(w) || 0) + 3);
    }
    for (const w of item.metaTokens) {
      if (w.length >= 3) vocab.set(w, (vocab.get(w) || 0) + 2);
    }
  }

  let changed = false;
  const correctedTokens: string[] = [];

  for (const qTok of queryTokens) {
    const qSing = singularizeToken(qTok);
    // Already an exact/prefix catalog word — keep as-is
    if (vocab.has(qTok) || vocab.has(qSing)) {
      correctedTokens.push(qTok);
      continue;
    }

    const qPhon = phoneticKey(qSing);
    const maxDist = Math.max(1, getAllowedEditDistance(qSing));
    let bestWord: string | null = null;
    let bestDist = maxDist + 1;
    let bestFreq = 0;

    for (const [word, freq] of vocab.entries()) {
      const wSing = singularizeToken(word);
      const isPhonMatch = qPhon.length >= 3 && phoneticKey(wSing) === qPhon;
      const dist = damerauLevenshtein(qSing, wSing, maxDist);
      const effectiveDist = isPhonMatch ? Math.min(dist, 0.9) : dist;
      if (effectiveDist <= maxDist) {
        if (effectiveDist < bestDist || (effectiveDist === bestDist && freq > bestFreq)) {
          bestDist = effectiveDist;
          bestFreq = freq;
          bestWord = word;
        }
      }
    }

    if (!bestWord) {
      // Fall back to first catalog word matching a synonym group (e.g. "hedfone" -> "headphones")
      const expanded = getExpandedTerms(qTok);
      for (const syn of expanded) {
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
  const suggestion = correctedTokens.join(' ').trim();
  if (!suggestion || normalizeText(suggestion) === normalizeText(rawQuery)) return null;
  return suggestion;
}

/**
 * Full-featured client-side smart search with:
 * - Exact, prefix, substring, multi-word out-of-order matching
 * - Damerau-Levenshtein typo tolerance (insertions, deletions, substitutions, transpositions)
 * - Phonetic matching for English/Banglish spellings ("hedfone", "kofi", "wacth")
 * - Bilingual Bengali ↔ English ↔ Banglish synonym expansion
 * - Relevance scoring & "Did you mean?" spelling suggestion
 */
export function smartSearchProducts(
  products: PublicProduct[],
  rawQuery: string,
  options?: { limit?: number }
): SmartSearchResult {
  const normQuery = normalizeText(rawQuery);
  if (!normQuery) {
    return {
      matches: products.map((product) => ({
        product,
        score: 0,
        usedFuzzy: false,
        usedSynonym: false,
      })),
      products,
      didYouMean: null,
      usedFuzzyFallback: false,
    };
  }

  const queryTokens = tokenizeQuery(normQuery);
  const indexedCatalog = products.map(indexProduct);
  const results: SmartSearchMatch[] = [];
  let anyDirectMatch = false;

  for (const indexed of indexedCatalog) {
    let totalScore = 0;
    let matchedCount = 0;
    let usedFuzzy = false;
    let usedSynonym = false;

    for (const qTok of queryTokens) {
      const hit = matchTokenOnProduct(qTok, indexed);
      if (hit.score > 0) {
        matchedCount += 1;
        totalScore += hit.score;
        if (hit.usedFuzzy) usedFuzzy = true;
        if (hit.usedSynonym) usedSynonym = true;
      }
    }

    if (matchedCount === 0) continue;

    // Require strong coverage for multi-word queries so irrelevant single-word noise stays hidden
    const coverage = matchedCount / queryTokens.length;
    if (queryTokens.length >= 2 && coverage < 0.5) continue;

    // Exact phrase bonus
    if (indexed.nameNorm.includes(normQuery)) {
      totalScore += 45;
      usedFuzzy = false;
    } else if (indexed.descNorm.includes(normQuery)) {
      totalScore += 18;
    }

    // Coverage bonus rewards matching all words in the query
    totalScore += coverage * 35;

    // Small merchandising tie-breakers
    if (indexed.product.stock > 0) totalScore += 3;
    if (indexed.product.tags.includes('bestseller')) totalScore += 2;
    if (indexed.product.tags.includes('featured')) totalScore += 1;

    if (!usedFuzzy && !usedSynonym && matchedCount === queryTokens.length) {
      anyDirectMatch = true;
    }

    results.push({
      product: indexed.product,
      score: Math.round(totalScore * 100) / 100,
      usedFuzzy,
      usedSynonym,
    });
  }

  results.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return b.product.createdAt.localeCompare(a.product.createdAt);
  });

  // Compute "Did you mean?" whenever there is no clean direct full-token match
  const didYouMean = !anyDirectMatch
    ? buildDidYouMean(rawQuery, queryTokens, indexedCatalog)
    : null;

  const usedFuzzyFallback = results.length > 0 && !anyDirectMatch;
  const limited = options?.limit ? results.slice(0, options.limit) : results;

  return {
    matches: limited,
    products: limited.map((m) => m.product),
    didYouMean,
    usedFuzzyFallback,
  };
}
