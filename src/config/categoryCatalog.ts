import type { Category, CategorySeason } from '../types/commerce';

/**
 * BazarMart BD — Comprehensive Deduplicated Category Catalog
 *
 * Synthesized from live research across 5 Bangladesh e-commerce & dropshipping platforms:
 * 1. dropbazarbd.com (73 apparel, winter, modest, kids, bedding & combo categories)
 * 2. shopemart.com.bd (81 departments: beauty, makeup, fragrance, tech, PC, home, baby, tools)
 * 3. resellkori.com (fashion, footwear, electronics, car, office, sports, health, seasonal)
 * 4. dropshop.com.bd / bdshop.com (winter appliances, humidifiers, studio gear, smart home, grooming)
 * 5. amardeal.com (organic grocery/honey/ghee/dates, Islamic items, sports, books, pets, automotive)
 *
 * Seasonal Priority (Late December 2026 — Bangladesh Winter & New Year 2027):
 * - Order 1–9:   Winter 2026 & New Year 2027 Trending (front & center for shoppers)
 * - Order 10–17: High-demand everyday core departments
 * - Order 18–33: Specialist, beauty, home, tech, hobby & automotive departments
 * - Order 34:    Off-season summer & monsoon essentials (placed further back)
 */

const IMG_WINTER_FASHION = '/src/assets/images/cat_winter_fashion_1798434071194.jpg';
const IMG_KIDS_COLLECTION = '/src/assets/images/cat_kids_collection_1798434071446.jpg';
const IMG_BEDDING_COMFORTER = '/src/assets/images/cat_bedding_comforter_1798434072341.jpg';
const IMG_WINTER_APPLIANCES = '/src/assets/images/cat_winter_appliances_1798434072907.jpg';
const IMG_NEWYEAR_GIFTS = '/src/assets/images/cat_newyear_gifts_1798434073491.jpg';
const IMG_ORGANIC_GROCERY = '/src/assets/images/cat_organic_grocery_1798434074171.jpg';

const IMG_MENS_FASHION = '/src/assets/images/prod_fashion_mens_1797880337027.jpg';
const IMG_WOMENS_FASHION = '/src/assets/images/prod_fashion_womens_1797880335944.jpg';
const IMG_ELECTRONICS_AUDIO = '/src/assets/images/prod_electronics_audio_1797880339626.jpg';
const IMG_WATCH_LEATHER = '/src/assets/images/prod_watch_leather_1797880339644.jpg';
const IMG_HOME_KITCHEN = '/src/assets/images/prod_home_kitchen_1797880340244.jpg';
const IMG_FACIAL_SERUM = '/src/assets/images/prod_facial_serum_1798375845640.jpg';
const IMG_USBC_CABLE = '/src/assets/images/prod_usbc_cable_1798375846062.jpg';
const IMG_OAK_TRAY = '/src/assets/images/prod_oak_tray_1798375842510.jpg';
const IMG_STEEL_TUMBLER = '/src/assets/images/prod_steel_tumbler_1798375845810.jpg';
const IMG_CHARGING_CASE = '/src/assets/images/prod_charging_case_1798375844055.jpg';
const IMG_COTTON_TROUSERS = '/src/assets/images/prod_cotton_trousers_1798375845490.jpg';
const IMG_EBOOK_PRODUCTIVITY = '/src/assets/images/ebook_productivity_handbook_1797910271427.jpg';
const IMG_HERO_BANNER = '/src/assets/images/hero_marketplace_banner_1797880336526.jpg';

export const CATEGORY_CATALOG: Category[] = [
  // =========================================================================
  // TIER 1: WINTER 2026 & NEW YEAR 2027 TRENDING (Display Order 1–9)
  // =========================================================================
  {
    id: 'cat-winter-collection',
    slug: 'winter-collection',
    name: 'Winter Fashion & Warm Wear',
    nameBn: 'উইন্টার ফ্যাশন ও শীতবস্ত্র',
    description: 'Hoodies, padded & varsity jackets, sweaters, sweatshirts, shawls, and warm accessories for Bangladesh winters.',
    descriptionBn: 'বাংলাদেশের শীতের জন্য হুডি, প্যাডেড ও ভার্সিটি জ্যাকেট, সোয়েটার, সোয়েটশার্ট, শাল ও শীতের অ্যাক্সেসরিজ।',
    parentGroup: 'Apparel',
    parentGroupBn: 'পোশাক ও ফ্যাশন',
    subcategories: ['Hoodies & Sweatshirts', 'Padded & Denim Jackets', 'Sweaters & Overcoats', 'Shawls & Mufflers', 'Beanies & Gloves', 'Winter Sets'],
    subcategoriesBn: ['হুডি ও সোয়েটশার্ট', 'জ্যাকেট', 'সোয়েটার ও ওভারকোট', 'শাল ও মাফলার', 'টুপি ও গ্লাভস', 'উইন্টার সেট'],
    featured: true,
    trending: true,
    season: 'winter',
    displayOrder: 1,
    imageUrl: IMG_WINTER_FASHION,
    bannerSubtitle: 'Stay warm all December and January with hoodies, jackets, sweaters, and shawls.',
    bannerSubtitleBn: 'ডিসেম্বর ও জানুয়ারির শীতে উষ্ণ থাকতে বাছাইকৃত হুডি, জ্যাকেট, সোয়েটার ও শাল।',
    sourceSites: ['dropbazarbd.com', 'shopemart.com.bd', 'amardeal.com', 'resellkori.com'],
    isArchived: false,
  },
  {
    id: 'cat-mens',
    slug: 'mens-fashion',
    name: "Men's Fashion",
    nameBn: 'মেন্স ফ্যাশন',
    description: 'Tailored shirts, panjabi, polo & t-shirts, hoodies, joggers, and smart-casual essentials for men.',
    descriptionBn: 'ছেলেদের শার্ট, পাঞ্জাবি, পোলো ও টি-শার্ট, হুডি, জগার্স, ট্রাউজার ও স্মার্ট-ক্যাজুয়াল পোশাক।',
    parentGroup: 'Apparel',
    parentGroupBn: 'পোশাক ও ফ্যাশন',
    subcategories: ['Shirts', 'Panjabi', 'Polo & T-Shirt', 'Trousers & Joggers', 'Hoodies & Jackets', 'Short Combos'],
    subcategoriesBn: ['শার্ট', 'পাঞ্জাবি', 'পোলো ও টি-শার্ট', 'ট্রাউজার ও জগার্স', 'হুডি ও জ্যাকেট', 'কম্বো সেট'],
    featured: true,
    trending: true,
    season: 'winter',
    displayOrder: 2,
    imageUrl: IMG_MENS_FASHION,
    bannerSubtitle: 'Clean cuts and winter-ready layers designed for everyday comfort.',
    bannerSubtitleBn: 'দৈনন্দিন ও শীতের জন্য আরামদায়ক এবং স্টাইলিশ ছেলেদের কালেকশন।',
    sourceSites: ['dropbazarbd.com', 'shopemart.com.bd', 'amardeal.com', 'resellkori.com'],
    isArchived: false,
  },
  {
    id: 'cat-womens',
    slug: 'womens-fashion',
    name: "Women's Fashion",
    nameBn: 'ওমেন্স ফ্যাশন',
    description: 'Three-piece sets, sarees, kurtis, gowns, western tops, winter shawls, and everyday wardrobe staples.',
    descriptionBn: 'থ্রি-পিস, শাড়ি, কুর্তি, গাউন, ওয়েস্টার্ন টপস, শীতের শাল ও নারীদের দৈনন্দিন পোশাক।',
    parentGroup: 'Apparel',
    parentGroupBn: 'পোশাক ও ফ্যাশন',
    subcategories: ['Three Piece', 'Saree', 'Kurtis & Gowns', 'Western Tops', 'Ladies Hoodies & Shawls', 'Nightwear & Innerwear'],
    subcategoriesBn: ['থ্রি-পিস', 'শাড়ি', 'কুর্তি ও গাউন', 'ওয়েস্টার্ন টপস', 'লেডিস হুডি ও শাল', 'নাইটওয়্যার ও ইনার'],
    featured: true,
    trending: true,
    season: 'winter',
    displayOrder: 3,
    imageUrl: IMG_WOMENS_FASHION,
    bannerSubtitle: 'Timeless ethnic weaves, cozy winter layers, and modern silhouettes.',
    bannerSubtitleBn: 'নিত্যনতুন ডিজাইনের শাড়ি, থ্রি-পিস, শীতের শাল ও আধুনিক পোশাক।',
    sourceSites: ['dropbazarbd.com', 'shopemart.com.bd', 'amardeal.com', 'resellkori.com'],
    isArchived: false,
  },
  {
    id: 'cat-kids',
    slug: 'kids-collection',
    name: 'Kids Collection',
    nameBn: 'কিডস কালেকশন',
    description: 'Cozy winter hoodie sets, boys wear, girls dresses, party outfits, and everyday clothing for kids.',
    descriptionBn: 'শিশুদের শীতের হুডি ও জ্যাকেট সেট, ছেলেদের ও মেয়েদের পোশাক, পরী ড্রেস এবং আরামদায়ক দৈনন্দিন জামাকাপড়।',
    parentGroup: 'Apparel',
    parentGroupBn: 'পোশাক ও ফ্যাশন',
    subcategories: ['Kids Winter Sets', 'Boys T-Shirts & Shirts', 'Girls Dresses & Kamiz', 'Baby Rompers', 'Baby Borka', 'Kids Pants'],
    subcategoriesBn: ['কিডস উইন্টার সেট', 'বয়েজ পোশাক', 'গার্লস ড্রেস ও কামিজ', 'বেবি রম্পার', 'বেবি বোরকা', 'কিডস প্যান্ট'],
    featured: true,
    trending: true,
    season: 'winter',
    displayOrder: 4,
    imageUrl: IMG_KIDS_COLLECTION,
    bannerSubtitle: 'Soft, warm, and playful outfits crafted for active boys and girls.',
    bannerSubtitleBn: 'সোনামণিদের জন্য নরম, উষ্ণ ও আরামদায়ক পোশাকের সমাহার।',
    sourceSites: ['dropbazarbd.com', 'shopemart.com.bd', 'resellkori.com', 'amardeal.com'],
    isArchived: false,
  },
  {
    id: 'cat-bedding-blankets',
    slug: 'bedding-blankets',
    name: 'Blankets, Comforters & Bedding',
    nameBn: 'কমফোর্টার, কম্বল ও বেডিং',
    description: 'Plush winter comforters, AC kantha, fleece blankets, cotton & waterproof bedsheets, and pillow covers.',
    descriptionBn: 'শীতের নরম কমফোর্টার, কম্বল, এসি কাঁথা, রেগুলার ও ওয়াটারপ্রুফ বেডশিট এবং বালিশের কভার।',
    parentGroup: 'Home',
    parentGroupBn: 'ঘর ও লিভিং',
    subcategories: ['Comforters', 'Blankets', 'AC Kantha', 'Regular Bedsheets', 'Waterproof Bedsheets', 'Pillow & Cushion Covers'],
    subcategoriesBn: ['কমফোর্টার', 'কম্বল', 'এসি কাঁথা', 'রেগুলার বেডশিট', 'ওয়াটারপ্রুফ বেডশিট', 'বালিশ ও কুশন কভার'],
    featured: true,
    trending: true,
    season: 'winter',
    displayOrder: 5,
    imageUrl: IMG_BEDDING_COMFORTER,
    bannerSubtitle: 'Warm layers and breathable cotton bedsheets for restful winter nights.',
    bannerSubtitleBn: 'শীতের রাতে আরামদায়ক ঘুমের জন্য মানসম্মত কমফোর্টার, কম্বল ও বেডশিট।',
    sourceSites: ['dropbazarbd.com', 'shopemart.com.bd'],
    isArchived: false,
  },
  {
    id: 'cat-winter-appliances',
    slug: 'winter-appliances',
    name: 'Home & Winter Appliances',
    nameBn: 'হোম ও উইন্টার অ্যাপ্লায়েন্স',
    description: 'Room heaters, electric kettles, geysers, humidifiers, garment steamers, irons, blenders, and rice cookers.',
    descriptionBn: 'রুম হিটার, ইলেকট্রিক কেটলি, গিজার, হিউমিডিফায়ার, স্টিমার, আয়রন, ব্লেন্ডার ও রাইস কুকার।',
    parentGroup: 'Home',
    parentGroupBn: 'ঘর ও লিভিং',
    subcategories: ['Room Heaters', 'Electric Kettles', 'Geysers & Water Heaters', 'Humidifiers', 'Irons & Steamers', 'Kitchen Appliances'],
    subcategoriesBn: ['রুম হিটার', 'ইলেকট্রিক কেটলি', 'গিজার ও ওয়াটার হিটার', 'হিউমিডিফায়ার', 'আয়রন ও স্টিমার', 'কিচেন অ্যাপ্লায়েন্স'],
    featured: true,
    trending: true,
    season: 'winter',
    displayOrder: 6,
    imageUrl: IMG_WINTER_APPLIANCES,
    bannerSubtitle: 'Smart warming and time-saving appliances for cozy winter homes.',
    bannerSubtitleBn: 'শীতের দিনে ঘরের উষ্ণতা ও কাজের সুবিধায় আধুনিক হোম অ্যাপ্লায়েন্স।',
    sourceSites: ['dropshop.com.bd', 'shopemart.com.bd', 'amardeal.com'],
    isArchived: false,
  },
  {
    id: 'cat-beauty',
    slug: 'beauty-personal-care',
    name: 'Beauty & Personal Care',
    nameBn: 'বিউটি ও পার্সোনাল কেয়ার',
    description: 'Winter moisturizers, body lotions, lip care, hydrating serums, cleansers, sunscreens, and daily skincare.',
    descriptionBn: 'শীতের ময়েশ্চারাইজার, বডি লোশন, লিপ বাম, ফেস সিরাম, ফেসওয়াশ, সানস্ক্রিন ও দৈনন্দিন ত্বকের যত্ন।',
    parentGroup: 'Care',
    parentGroupBn: 'বিউটি ও কেয়ার',
    subcategories: ['Moisturizers & Cream', 'Body Lotion', 'Lip Care', 'Face Serums', 'Facial Wash & Cleanser', 'Sunscreen & Masks'],
    subcategoriesBn: ['ময়েশ্চারাইজার', 'বডি লোশন', 'লিপ কেয়ার', 'ফেস সিরাম', 'ফেসওয়াশ ও ক্লিনজার', 'সানস্ক্রিন ও মাস্ক'],
    featured: true,
    trending: true,
    season: 'winter',
    displayOrder: 7,
    imageUrl: IMG_FACIAL_SERUM,
    bannerSubtitle: 'Gentle winter hydration and barrier care crafted for all skin types.',
    bannerSubtitleBn: 'শীতের শুষ্ক আবহাওয়ায় ত্বকের আর্দ্রতা ধরে রাখতে নির্ভরযোগ্য স্কিনকেয়ার।',
    sourceSites: ['shopemart.com.bd', 'amardeal.com', 'dropbazarbd.com'],
    isArchived: false,
  },
  {
    id: 'cat-electronics',
    slug: 'electronics',
    name: 'Electronics & Smart Gadgets',
    nameBn: 'ইলেকট্রনিক্স ও গ্যাজেটস',
    description: 'Wireless earbuds, headphones, smart watches, Bluetooth speakers, microphones, ring lights, and creator gear.',
    descriptionBn: 'ইয়ারবাডস, হেডফোন, স্মার্ট ওয়াচ, ব্লুটুথ স্পিকার, মাইক্রোফোন, রিং লাইট ও আধুনিক স্মার্ট গ্যাজেট।',
    parentGroup: 'Tech',
    parentGroupBn: 'টেক ও গ্যাজেট',
    subcategories: ['Earbuds & Headphones', 'Smart Watches', 'Speakers & Sound Box', 'Microphones & Ring Lights', 'Projectors', 'Studio Gear'],
    subcategoriesBn: ['ইয়ারবাডস ও হেডফোন', 'স্মার্ট ওয়াচ', 'স্পিকার ও সাউন্ড বক্স', 'মাইক ও রিং লাইট', 'প্রজেক্টর', 'স্টুডিও গিয়ার'],
    featured: true,
    trending: true,
    season: 'new-year',
    displayOrder: 8,
    imageUrl: IMG_ELECTRONICS_AUDIO,
    bannerSubtitle: 'Trending audio, wearables, and smart tech upgrades for 2027.',
    bannerSubtitleBn: '২০২৭ সালের জন্য ট্রেন্ডিং অডিও, স্মার্ট ওয়াচ ও দরকারি গ্যাজেটস।',
    sourceSites: ['shopemart.com.bd', 'dropshop.com.bd', 'resellkori.com', 'amardeal.com'],
    isArchived: false,
  },
  {
    id: 'cat-gift-items',
    slug: 'gift-items',
    name: 'New Year Gifts & Combos',
    nameBn: 'নিউ ইয়ার গিফট ও কম্বো',
    description: 'Thoughtful New Year 2027 gift boxes, couple combos, watch & wallet sets, perfume packs, and mugs.',
    descriptionBn: 'নতুন বছর ২০২৭ উপলক্ষে প্রিয়জনের জন্য গিফট বক্স, কাপল কম্বো, ঘড়ি-ওয়ালেট সেট, পারফিউম ও কাস্টম মগ।',
    parentGroup: 'Accessories',
    parentGroupBn: 'অ্যাক্সেসরিজ ও গিফট',
    subcategories: ['New Year 2027 Boxes', 'Couple Combos', 'Watch & Wallet Sets', 'Perfume Gift Sets', 'Custom Mugs & Frames', 'Wedding Gifts'],
    subcategoriesBn: ['নিউ ইয়ার ২০২৭ গিফট', 'কাপল কম্বো', 'ঘড়ি ও ওয়ালেট সেট', 'পারফিউম সেট', 'মগ ও ফটো ফ্রেম', 'বিয়ের উপহার'],
    featured: true,
    trending: true,
    season: 'new-year',
    displayOrder: 9,
    imageUrl: IMG_NEWYEAR_GIFTS,
    bannerSubtitle: 'Curated gift sets and couple combos ready to welcome 2027.',
    bannerSubtitleBn: 'নতুন বছর ২০২৭ বরণে ও প্রিয়জনকে উপহার দেওয়ার জন্য বাছাইকৃত গিফট সেট।',
    sourceSites: ['shopemart.com.bd', 'dropbazarbd.com', 'amardeal.com'],
    isArchived: false,
  },

  // =========================================================================
  // TIER 2: HIGH-DEMAND EVERYDAY CORE DEPARTMENTS (Display Order 10–17)
  // =========================================================================
  {
    id: 'cat-watches',
    slug: 'watches-accessories',
    name: 'Watches & Accessories',
    nameBn: 'ঘড়ি ও অ্যাক্সেসরিজ',
    description: "Men's and women's analog watches, chronographs, leather straps, wallets, belts, and giftable timepieces.",
    descriptionBn: 'ছেলেদের ও মেয়েদের হাতঘড়ি, ক্রোনোগ্রাফ, লেদার স্ট্র্যাপ, ওয়ালেট, বেল্ট ও প্রিমিয়াম অ্যাক্সেসরিজ।',
    parentGroup: 'Accessories',
    parentGroupBn: 'অ্যাক্সেসরিজ ও গিফট',
    subcategories: ["Men's Watches", "Women's Watches", 'Chronographs', 'Leather Wallets', 'Belts', 'Watch Gift Sets'],
    subcategoriesBn: ['ছেলেদের ঘড়ি', 'মেয়েদের ঘড়ি', 'ক্রোনোগ্রাফ', 'লেদার ওয়ালেট', 'বেল্ট', 'গিফট সেট'],
    featured: true,
    trending: false,
    season: 'all-season',
    displayOrder: 10,
    imageUrl: IMG_WATCH_LEATHER,
    bannerSubtitle: 'Precision dials paired with brushed steel and stitched leather.',
    bannerSubtitleBn: 'স্টাইলিশ ডায়াল ও মজবুত স্ট্র্যাপের সাথে প্রতিদিনের নির্ভরযোগ্য ঘড়ি।',
    sourceSites: ['shopemart.com.bd', 'dropbazarbd.com', 'amardeal.com'],
    isArchived: false,
  },
  {
    id: 'cat-modest-fashion',
    slug: 'modest-fashion',
    name: 'Modest Fashion & Islamic Wear',
    nameBn: 'মডেস্ট ফ্যাশন ও ইসলামিক পণ্য',
    description: 'Borka, abaya, hijab & niqab sets, sunnati dresses, prayer mats, tasbih, attar, and Islamic home decor.',
    descriptionBn: 'বোরকা, আবায়া, হিজাব ও নিকাব, সুন্নতি পোশাক, জায়নামাজ, তসবিহ, আতর এবং ইসলামিক ওয়াল আর্ট।',
    parentGroup: 'Apparel',
    parentGroupBn: 'পোশাক ও ফ্যাশন',
    subcategories: ['Borka & Abaya', 'Hijab & Niqab', 'Sunnati Dress', 'Prayer Mats & Caps', 'Islamic Calligraphy', 'Attar & Tasbih'],
    subcategoriesBn: ['বোরকা ও আবায়া', 'হিজাব ও নিকাব', 'সুন্নতি পোশাক', 'জায়নামাজ ও টুপি', 'ইসলামিক ক্যালিগ্রাফি', 'আতর ও তসবিহ'],
    featured: true,
    trending: true,
    season: 'festive',
    displayOrder: 11,
    imageUrl: '',
    bannerSubtitle: 'Graceful modest attire and authentic Islamic lifestyle essentials.',
    bannerSubtitleBn: 'শালীন ও আরামদায়ক বোরকা, হিজাব এবং ইসলামিক লাইফস্টাইল সামগ্রী।',
    sourceSites: ['dropbazarbd.com', 'shopemart.com.bd', 'amardeal.com', 'resellkori.com'],
    isArchived: false,
  },
  {
    id: 'cat-ladies-bags',
    slug: 'ladies-bags',
    name: 'Ladies Bags & Purses',
    nameBn: 'লেডিস ব্যাগ ও পার্স',
    description: 'Everyday handbags, crossbody purses, structured totes, clutches, and compact organizer pouches.',
    descriptionBn: 'হ্যান্ডব্যাগ, ক্রসবডি পার্স, টোট ব্যাগ, পার্টি ক্লাচ ও প্রতিদিনের ফ্যাশনেবল লেডিস ব্যাগ।',
    parentGroup: 'Accessories',
    parentGroupBn: 'অ্যাক্সেসরিজ ও গিফট',
    subcategories: ['Handbags', 'Crossbody Bags', 'Tote Bags', 'Party Clutches', 'Mini Purses', 'Vanity Pouches'],
    subcategoriesBn: ['হ্যান্ডব্যাগ', 'ক্রসবডি ব্যাগ', 'টোট ব্যাগ', 'পার্টি ক্লাচ', 'মিনি পার্স', 'ভ্যানিটি পাউচ'],
    featured: true,
    trending: false,
    season: 'all-season',
    displayOrder: 12,
    imageUrl: '',
    bannerSubtitle: 'Clean silhouettes designed for work, errands, and evening occasions.',
    bannerSubtitleBn: 'অফিস, ভ্রমণ ও অনুষ্ঠানের জন্য রুচিশীল ও টেকসই লেডিস ব্যাগ।',
    sourceSites: ['dropbazarbd.com', 'shopemart.com.bd', 'amardeal.com'],
    isArchived: false,
  },
  {
    id: 'cat-footwear',
    slug: 'footwear',
    name: 'Shoes & Footwear',
    nameBn: 'জুতা ও ফুটওয়্যার',
    description: 'Sneakers, casual loafers, formal leather shoes, winter boots, sandals, and soft home slippers.',
    descriptionBn: 'স্নিকার্স, লোফার, ফরমাল জুতা, বুট, স্যান্ডেল এবং শীতের আরামদায়ক হোম স্লিপার।',
    parentGroup: 'Apparel',
    parentGroupBn: 'পোশাক ও ফ্যাশন',
    subcategories: ['Sneakers', 'Loafers & Casual', 'Formal Shoes', 'Sandals & Slides', 'Kids Footwear', 'Warm Slippers'],
    subcategoriesBn: ['স্নিকার্স', 'লোফার ও ক্যাজুয়াল', 'ফরমাল জুতা', 'স্যান্ডেল ও স্লাইড', 'কিডস জুতা', 'হোম স্লিপার'],
    featured: true,
    trending: false,
    season: 'all-season',
    displayOrder: 13,
    imageUrl: '',
    bannerSubtitle: 'Comfortable daily footwear for men, women, and kids.',
    bannerSubtitleBn: 'দৈনন্দিন ব্যবহার ও উৎসবের জন্য আরামদায়ক এবং টেকসই জুতা।',
    sourceSites: ['resellkori.com', 'amardeal.com'],
    isArchived: false,
  },
  {
    id: 'cat-mobile',
    slug: 'mobile-accessories',
    name: 'Mobile & Accessories',
    nameBn: 'মোবাইল ও অ্যাক্সেসরিজ',
    description: 'Fast charging adapters, power banks, braided USB-C cables, holders, tripods, and phone protectors.',
    descriptionBn: 'ফাস্ট চার্জার, পাওয়ার ব্যাংক, ব্রেইডেড কেবল, ফোন স্ট্যান্ড, ট্রাইপড ও মোবাইল কভার।',
    parentGroup: 'Tech',
    parentGroupBn: 'টেক ও গ্যাজেট',
    subcategories: ['Power Banks', 'Chargers & Adapters', 'Braided Cables', 'Phone Stands & Holders', 'Tripods', 'Cases & Protectors'],
    subcategoriesBn: ['পাওয়ার ব্যাংক', 'চার্জার ও অ্যাডাপ্টার', 'ব্রেইডেড কেবল', 'স্ট্যান্ড ও হোল্ডার', 'ট্রাইপড', 'কভার ও প্রোটেক্টর'],
    featured: false,
    trending: false,
    season: 'all-season',
    displayOrder: 14,
    imageUrl: IMG_USBC_CABLE,
    bannerSubtitle: 'Durable everyday add-ons built to power and protect your phone.',
    bannerSubtitleBn: 'আপনার স্মার্টফোনের জন্য মজবুত ও নির্ভরযোগ্য চার্জিং এবং প্রোটেকশন।',
    sourceSites: ['shopemart.com.bd', 'resellkori.com', 'amardeal.com', 'dropshop.com.bd'],
    isArchived: false,
  },
  {
    id: 'cat-home',
    slug: 'home-living',
    name: 'Home & Living',
    nameBn: 'ঘর ও লিভিং',
    description: 'Storage organizers, serving trays, ceramic accents, home decor, furniture, and calm desk essentials.',
    descriptionBn: 'হোম ডেকর, স্টোরেজ ও অর্গানাইজার, ওক ট্রে, সিরামিক শোপিস, পর্দা ও ফার্নিচার অ্যাক্সেসরিজ।',
    parentGroup: 'Home',
    parentGroupBn: 'ঘর ও লিভিং',
    subcategories: ['Storage & Organizers', 'Serving Trays', 'Home Decor', 'Ceramics & Vases', 'Home Furniture', 'Desk Organization'],
    subcategoriesBn: ['স্টোরেজ ও অর্গানাইজার', 'সার্ভিং ট্রে', 'হোম ডেকর', 'সিরামিক ও শোপিস', 'হোম ফার্নিচার', 'ডেস্ক অর্গানাইজার'],
    featured: true,
    trending: false,
    season: 'all-season',
    displayOrder: 15,
    imageUrl: IMG_OAK_TRAY,
    bannerSubtitle: 'Functional, calming pieces that keep every room organized.',
    bannerSubtitleBn: 'ঘরকে সুন্দর ও গোছানো রাখার জন্য ব্যবহারিক এবং রুচিশীল পণ্য।',
    sourceSites: ['shopemart.com.bd', 'dropbazarbd.com', 'resellkori.com', 'amardeal.com'],
    isArchived: false,
  },
  {
    id: 'cat-kitchen',
    slug: 'kitchen-dining',
    name: 'Kitchen & Dining',
    nameBn: 'কিচেন ও ডাইনিং',
    description: 'Cookware, insulated flasks & thermos, tiffin boxes, coffee sets, dining covers, and kitchen tools.',
    descriptionBn: 'কুকওয়্যার, হট ফ্লাস্ক ও থার্মোস, টিফিন বক্স, কফি সেট, ডাইনিং কভার ও কিচেন টুলস।',
    parentGroup: 'Home',
    parentGroupBn: 'ঘর ও লিভিং',
    subcategories: ['Cookware', 'Insulated Flasks & Bottles', 'Tiffin Boxes', 'Coffee & Tea Sets', 'Dining Covers & Mats', 'Kitchen Organizers'],
    subcategoriesBn: ['কুকওয়্যার', 'ফ্লাস্ক ও ওয়াটার বোতল', 'টিফিন বক্স', 'কফি ও টি সেট', 'ডাইনিং কভার ও ম্যাট', 'কিচেন অর্গানাইজার'],
    featured: true,
    trending: false,
    season: 'all-season',
    displayOrder: 16,
    imageUrl: IMG_HOME_KITCHEN,
    bannerSubtitle: 'Practical ceramic, steel, and dining essentials for everyday meals.',
    bannerSubtitleBn: 'রান্নাঘর ও খাবার টেবিলের জন্য নিত্যপ্রয়োজনীয় ও মানসম্মত সামগ্রী।',
    sourceSites: ['dropbazarbd.com', 'shopemart.com.bd', 'resellkori.com', 'amardeal.com'],
    isArchived: false,
  },
  {
    id: 'cat-organic-grocery',
    slug: 'organic-grocery',
    name: 'Organic Foods & Grocery',
    nameBn: 'অর্গানিক খাবার ও গ্রোসারি',
    description: 'Sundarban & flower honey, pure ghee, mustard oil, Medjool dates, dry fruits, nuts, spices, and pickles.',
    descriptionBn: 'সুন্দরবন ও ফুলের খাঁটি মধু, ঘি, সরিষার তেল, খেজুর, বাদাম, ড্রাই ফ্রুটস, মসলা ও আচার।',
    parentGroup: 'Grocery',
    parentGroupBn: 'খাবার ও গ্রোসারি',
    subcategories: ['Pure Honey', 'Ghee & Mustard Oil', 'Dates & Dry Fruits', 'Nuts & Seeds', 'Organic Spices', 'Pickles & Super Foods'],
    subcategoriesBn: ['খাঁটি মধু', 'ঘি ও সরিষার তেল', 'খেজুর ও ড্রাই ফ্রুটস', 'বাদাম ও সিডস', 'অর্গানিক মসলা', 'আচার ও সুপার ফুড'],
    featured: true,
    trending: true,
    season: 'winter',
    displayOrder: 17,
    imageUrl: IMG_ORGANIC_GROCERY,
    bannerSubtitle: 'Natural honey, pure ghee, dates, and healthy winter pantry staples.',
    bannerSubtitleBn: 'শীতকালীন স্বাস্থ্যের জন্য খাঁটি মধু, ঘি, খেজুর ও অর্গানিক খাবার।',
    sourceSites: ['amardeal.com', 'shopemart.com.bd'],
    isArchived: false,
  },

  // =========================================================================
  // TIER 3: SPECIALIST & LIFESTYLE CATEGORIES (Display Order 18–33)
  // =========================================================================
  {
    id: 'cat-makeup-cosmetics',
    slug: 'makeup-cosmetics',
    name: 'Makeup & Cosmetics',
    nameBn: 'মেকআপ ও কসমেটিকস',
    description: 'Lipsticks, face & eye makeup, nail care, beauty blenders, brushes, and compact beauty gadgets.',
    descriptionBn: 'লিপস্টিক, ফেস ও আই মেকআপ, নেইল কেয়ার, মেকআপ ব্রাশ ও বিউটি টুলস।',
    parentGroup: 'Care',
    parentGroupBn: 'বিউটি ও কেয়ার',
    subcategories: ['Lipstick & Gloss', 'Face Makeup', 'Eye Makeup', 'Nail Care', 'Brushes & Tools', 'Beauty Gadgets'],
    subcategoriesBn: ['লিপস্টিক ও গ্লস', 'ফেস মেকআপ', 'আই মেকআপ', 'নেইল কেয়ার', 'ব্রাশ ও টুলস', 'বিউটি গ্যাজেট'],
    featured: false,
    trending: false,
    season: 'all-season',
    displayOrder: 18,
    imageUrl: '',
    bannerSubtitle: 'Authentic everyday shades and dependable beauty application tools.',
    bannerSubtitleBn: 'প্রতিদিনের ও উৎসবের সাজের জন্য খাঁটি মেকআপ ও বিউটি টুলস।',
    sourceSites: ['shopemart.com.bd', 'amardeal.com'],
    isArchived: false,
  },
  {
    id: 'cat-fragrance-perfume',
    slug: 'fragrance-perfume',
    name: 'Fragrance, Perfume & Attar',
    nameBn: 'পারফিউম, আতর ও ফ্র্যাগ্রেন্স',
    description: "Long-lasting men's and women's perfumes, body sprays, deodorants, alcohol-free attar, and agarbatti.",
    descriptionBn: 'দীর্ঘস্থায়ী পারফিউম, বডি স্প্রে, ডিওডোরেন্ট, আতর এবং প্রাকৃতিক আগরবাতি।',
    parentGroup: 'Care',
    parentGroupBn: 'বিউটি ও কেয়ার',
    subcategories: ["Men's Perfume", "Women's Perfume", 'Body Spray & Deo', 'Alcohol-Free Attar', 'Gift Miniatures', 'Agarbatti & Incense'],
    subcategoriesBn: ['ছেলেদের পারফিউম', 'মেয়েদের পারফিউম', 'বডি স্প্রে', 'আতর', 'মিনি সেট', 'আগরবাতি'],
    featured: false,
    trending: false,
    season: 'all-season',
    displayOrder: 19,
    imageUrl: '',
    bannerSubtitle: 'Fresh signature scents, warm oud blends, and everyday body mists.',
    bannerSubtitleBn: 'মনোরম ও দীর্ঘস্থায়ী সুগন্ধির জন্য পারফিউম, বডি স্প্রে ও আতর।',
    sourceSites: ['shopemart.com.bd', 'amardeal.com'],
    isArchived: false,
  },
  {
    id: 'cat-hair-grooming',
    slug: 'hair-grooming',
    name: "Hair Care & Men's Grooming",
    nameBn: 'হেয়ার কেয়ার ও গ্রুমিং',
    description: 'Shampoos, conditioners, hair oils & serums, straighteners, beard trimmers, and electric shavers.',
    descriptionBn: 'শ্যাম্পু, কন্ডিশনার, হেয়ার অয়েল ও সিরাম, স্ট্রেইটনার, ট্রিমার ও ইলেকট্রিক শেভার।',
    parentGroup: 'Care',
    parentGroupBn: 'বিউটি ও কেয়ার',
    subcategories: ['Shampoo & Conditioner', 'Hair Oil & Serum', 'Hair Colour & Masks', 'Hair Straighteners', 'Trimmers & Shavers', 'Beard Care'],
    subcategoriesBn: ['শ্যাম্পু ও কন্ডিশনার', 'হেয়ার অয়েল ও সিরাম', 'হেয়ার মাস্ক ও কালার', 'স্ট্রেইটনার', 'ট্রিমার ও শেভার', 'বিয়ার্ড কেয়ার'],
    featured: false,
    trending: false,
    season: 'all-season',
    displayOrder: 20,
    imageUrl: '',
    bannerSubtitle: 'Healthy hair routines and precision cordless grooming tools.',
    bannerSubtitleBn: 'সুস্থ চুল ও পারফেক্ট গ্রুমিংয়ের জন্য হেয়ার কেয়ার ও ট্রিমার।',
    sourceSites: ['shopemart.com.bd', 'dropshop.com.bd', 'amardeal.com'],
    isArchived: false,
  },
  {
    id: 'cat-jewelry-eyewear',
    slug: 'jewelry-eyewear',
    name: 'Jewelry, Sunglasses & Eyewear',
    nameBn: 'জুয়েলারি ও সানগ্লাস',
    description: 'Earrings, necklaces, bracelets, festive jewelry sets, UV sunglasses, and blue-cut computer glasses.',
    descriptionBn: 'কানের দুল, নেকলেস, ব্রেসলেট, জুয়েলারি সেট, সানগ্লাস ও ব্লু-কাট গ্লাস।',
    parentGroup: 'Accessories',
    parentGroupBn: 'অ্যাক্সেসরিজ ও গিফট',
    subcategories: ['Earrings', 'Necklaces & Pendants', 'Jewelry Sets', 'Bracelets & Rings', 'Sunglasses', 'Blue-Cut Glasses'],
    subcategoriesBn: ['কানের দুল', 'নেকলেস', 'জুয়েলারি সেট', 'ব্রেসলেট ও আংটি', 'সানগ্লাস', 'ব্লু-কাট গ্লাস'],
    featured: false,
    trending: false,
    season: 'all-season',
    displayOrder: 21,
    imageUrl: '',
    bannerSubtitle: 'Everyday accents, festive jewelry sets, and protective eyewear.',
    bannerSubtitleBn: 'সাজ ও চোখের সুরক্ষায় আধুনিক জুয়েলারি ও সানগ্লাস কালেকশন।',
    sourceSites: ['shopemart.com.bd', 'amardeal.com'],
    isArchived: false,
  },
  {
    id: 'cat-baby-care-toys',
    slug: 'baby-care-toys',
    name: 'Baby Care & Kids Toys',
    nameBn: 'বেবি কেয়ার ও খেলনা',
    description: 'Baby diapers & wipes, feeding bottles, gentle baby care, educational blocks, puzzles, and fun toys.',
    descriptionBn: 'বেবি ডায়াপার ও ওয়াইপস, ফিডিং বোতল, বেবি স্কিনকেয়ার, শিক্ষামূলক ব্লক ও শিশুদের খেলনা।',
    parentGroup: 'Kids & Family',
    parentGroupBn: 'বেবি ও কিডস',
    subcategories: ['Diapers & Wipes', 'Feeding Supplies', 'Baby Skincare', 'Educational Toys', 'Building Blocks', 'Soft Toys'],
    subcategoriesBn: ['ডায়াপার ও ওয়াইপস', 'ফিডিং বোতল', 'বেবি কেয়ার', 'শিক্ষামূলক খেলনা', 'বিল্ডিং ব্লক', 'সফট টয়'],
    featured: false,
    trending: false,
    season: 'all-season',
    displayOrder: 22,
    imageUrl: '',
    bannerSubtitle: 'Trusted daily essentials for newborns and learning toys for growing kids.',
    bannerSubtitleBn: 'নবজাতকের যত্ন এবং শিশুদের মানসিক বিকাশে মজার ও নিরাপদ খেলনা।',
    sourceSites: ['shopemart.com.bd', 'dropbazarbd.com', 'resellkori.com', 'amardeal.com'],
    isArchived: false,
  },
  {
    id: 'cat-bags-luggage',
    slug: 'bags-luggage',
    name: 'Backpacks, Travel Bags & Luggage',
    nameBn: 'ব্যাগপ্যাক, ট্রাভেল ব্যাগ ও লাগেজ',
    description: 'Laptop backpacks, school bags, travel duffels, trolley luggage, waist bags, and packing organizers.',
    descriptionBn: 'ল্যাপটপ ব্যাগপ্যাক, স্কুল ব্যাগ, ট্রাভেল ডাফেল, লাগেজ, ওয়েস্ট ব্যাগ ও অর্গানাইজার।',
    parentGroup: 'Accessories',
    parentGroupBn: 'অ্যাক্সেসরিজ ও গিফট',
    subcategories: ['Laptop Backpacks', 'Travel Duffels', 'Luggage & Trolleys', 'School Bags', 'Waist & Sling Bags', 'Packing Cubes'],
    subcategoriesBn: ['ল্যাপটপ ব্যাগপ্যাক', 'ট্রাভেল ব্যাগ', 'লাগেজ ও ট্রলি', 'স্কুল ব্যাগ', 'স্লিং ও ওয়েস্ট ব্যাগ', 'প্যাকিং অর্গানাইজার'],
    featured: false,
    trending: false,
    season: 'all-season',
    displayOrder: 23,
    imageUrl: '',
    bannerSubtitle: 'Built for daily office commutes, campus days, and weekend trips.',
    bannerSubtitleBn: 'অফিস, ইউনিভার্সিটি ও শীতকালীন ভ্রমণের জন্য মজবুত ব্যাগ ও লাগেজ।',
    sourceSites: ['shopemart.com.bd', 'dropshop.com.bd'],
    isArchived: false,
  },
  {
    id: 'cat-fashion',
    slug: 'fashion-clothing',
    name: 'Fashion & Clothing',
    nameBn: 'ফ্যাশন ও পোশাক',
    description: 'All-season wardrobe staples, linen wear, smart-casual trousers, couple sets, and everyday basics.',
    descriptionBn: 'সারা বছরের আরামদায়ক পোশাক, লিনেন শার্ট, ট্রাউজার, কাপল সেট ও দৈনন্দিন বেসিক কালেকশন।',
    parentGroup: 'Apparel',
    parentGroupBn: 'পোশাক ও ফ্যাশন',
    subcategories: ['Linen Wear', 'Cotton Trousers', 'Couple Sets', 'Casual Shirts', 'Seasonal Layering'],
    subcategoriesBn: ['লিনেন পোশাক', 'কটন ট্রাউজার', 'কাপল সেট', 'ক্যাজুয়াল শার্ট', 'লেয়ারিং'],
    featured: true,
    trending: false,
    season: 'all-season',
    displayOrder: 24,
    imageUrl: IMG_COTTON_TROUSERS,
    bannerSubtitle: 'Versatile breathable silhouettes and refined everyday tailoring.',
    bannerSubtitleBn: 'সব মৌসুমে মানানসই এবং আরামদায়ক দৈনন্দিন পোশাক।',
    sourceSites: ['dropbazarbd.com', 'shopemart.com.bd', 'amardeal.com', 'resellkori.com'],
    isArchived: false,
  },
  {
    id: 'cat-lifestyle',
    slug: 'lifestyle-products',
    name: 'Lifestyle Products',
    nameBn: 'লাইফস্টাইল পণ্য',
    description: 'Insulated travel tumblers, compact everyday carry gear, desk organizers, and thoughtful utilities.',
    descriptionBn: 'ইনসুলেটেড টাম্বলার, এভরিডে ক্যারি আইটেম, ডেস্ক অর্গানাইজার ও দৈনন্দিন স্মার্ট পণ্য।',
    parentGroup: 'Accessories',
    parentGroupBn: 'অ্যাক্সেসরিজ ও গিফট',
    subcategories: ['Travel Tumblers', 'Commute Essentials', 'Everyday Carry', 'Desk Utilities'],
    subcategoriesBn: ['ট্রাভেল টাম্বলার', 'কমিউট সামগ্রী', 'এভরিডে ক্যারি', 'ডেস্ক ইউটিলিটি'],
    featured: false,
    trending: false,
    season: 'all-season',
    displayOrder: 25,
    imageUrl: IMG_STEEL_TUMBLER,
    bannerSubtitle: 'Practical objects designed to move cleanly through your day.',
    bannerSubtitleBn: 'আপনার দৈনন্দিন জীবনকে সহজ ও স্মার্ট করার জন্য বাছাইকৃত পণ্য।',
    sourceSites: ['dropshop.com.bd', 'resellkori.com'],
    isArchived: false,
  },
  {
    id: 'cat-computers-office',
    slug: 'computers-office',
    name: 'Computers, Gaming & Office Tech',
    nameBn: 'কম্পিউটার, গেমিং ও অফিস টেক',
    description: 'Laptop accessories, monitors, mechanical keyboards, mice, routers, SSDs, printers, and mini UPS.',
    descriptionBn: 'ল্যাপটপ ও ডেস্কটপ অ্যাক্সেসরিজ, মনিটর, কীবোর্ড-মাউস, গেমিং গিয়ার, রাউটার, SSD ও মিনি UPS।',
    parentGroup: 'Tech',
    parentGroupBn: 'টেক ও গ্যাজেট',
    subcategories: ['Keyboards & Mouse', 'Gaming Accessories', 'Monitors & Stands', 'Routers & Mini UPS', 'SSD & Pen Drives', 'Printers & Tablets'],
    subcategoriesBn: ['কীবোর্ড ও মাউস', 'গেমিং গিয়ার', 'মনিটর ও স্ট্যান্ড', 'রাউটার ও মিনি UPS', 'SSD ও পেনড্রাইভ', 'প্রিন্টার ও ট্যাবলেট'],
    featured: false,
    trending: false,
    season: 'all-season',
    displayOrder: 26,
    imageUrl: IMG_CHARGING_CASE,
    bannerSubtitle: 'Reliable desk hardware for home offices, creators, and gamers.',
    bannerSubtitleBn: 'ওয়ার্ক ফ্রম হোম, অফিস ও গেমিংয়ের জন্য নির্ভরযোগ্য কম্পিউটার টেক।',
    sourceSites: ['shopemart.com.bd', 'dropshop.com.bd', 'amardeal.com'],
    isArchived: false,
  },
  {
    id: 'cat-security-lighting',
    slug: 'security-lighting',
    name: 'Smart Home, Cameras & Lighting',
    nameBn: 'স্মার্ট হোম, ক্যামেরা ও লাইটিং',
    description: 'Wi-Fi CCTV security cameras, smart LED lamps, rechargeable lights, study lamps, and solar lights.',
    descriptionBn: 'সিসিটিভি ও আইপি ক্যামেরা, স্মার্ট LED লাইট, চার্জার ল্যাম্প, স্টাডি ল্যাম্প ও সোলার লাইট।',
    parentGroup: 'Tech',
    parentGroupBn: 'টেক ও গ্যাজেট',
    subcategories: ['CCTV & IP Cameras', 'LED & Study Lamps', 'Smart Wi-Fi Switches', 'Solar Lights', 'Decorative Strips', 'Doorbells & Sensors'],
    subcategoriesBn: ['সিসিটিভি ও IP ক্যামেরা', 'LED ও স্টাডি ল্যাম্প', 'স্মার্ট সুইচ', 'সোলার লাইট', 'ডেকোরেটিভ লাইট', 'সেন্সর ও ডোরবেল'],
    featured: false,
    trending: false,
    season: 'all-season',
    displayOrder: 27,
    imageUrl: '',
    bannerSubtitle: 'Modern lighting and dependable home security made simple.',
    bannerSubtitleBn: 'ঘর ও অফিসের নিরাপত্তা এবং স্মার্ট আলোকসজ্জার আধুনিক সমাধান।',
    sourceSites: ['dropshop.com.bd', 'shopemart.com.bd', 'amardeal.com'],
    isArchived: false,
  },
  {
    id: 'cat-health-fitness',
    slug: 'health-fitness',
    name: 'Health, Fitness & Wellness',
    nameBn: 'হেলথ, ফিটনেস ও ওয়েলনেস',
    description: 'Home workout gear, yoga mats, posture correctors, digital thermometers, BP monitors, and supplements.',
    descriptionBn: 'হোম জিম ও ইয়োগা ম্যাট, পশ্চার কারেক্টর, বিপি মেশিন, থার্মোমিটার ও হেলথ সাপ্লিমেন্ট।',
    parentGroup: 'Care',
    parentGroupBn: 'বিউটি ও কেয়ার',
    subcategories: ['Gym & Yoga Gear', 'Medical Devices', 'Posture & Support', 'Massage Tools', 'Supplements', 'Personal Hygiene'],
    subcategoriesBn: ['জিম ও ইয়োগা', 'মেডিকেল ডিভাইস', 'সাপোর্ট বেল্ট', 'মাসাজ টুলস', 'সাপ্লিমেন্ট', 'হাইজিন'],
    featured: false,
    trending: false,
    season: 'new-year',
    displayOrder: 28,
    imageUrl: '',
    bannerSubtitle: 'Start 2027 stronger with home fitness gear and daily health monitors.',
    bannerSubtitleBn: '২০২৭-এ সুস্থ ও ফিট থাকতে প্রয়োজনীয় ফিটনেস ও হেলথ কেয়ার পণ্য।',
    sourceSites: ['shopemart.com.bd', 'resellkori.com', 'dropshop.com.bd'],
    isArchived: false,
  },
  {
    id: 'cat-sports-outdoor',
    slug: 'sports-outdoor',
    name: 'Sports, Cycling & Outdoor',
    nameBn: 'স্পোর্টস, সাইক্লিং ও আউটডোর',
    description: 'Sportswear, cycling helmets & lights, camping tents, sleeping bags, cricket gear, and water bottles.',
    descriptionBn: 'স্পোর্টসওয়্যার, সাইক্লিং হেলমেট ও লাইট, ক্যাম্পিং টেন্ট, স্লিপিং ব্যাগ ও খেলার সামগ্রী।',
    parentGroup: 'Lifestyle',
    parentGroupBn: 'লাইফস্টাইল ও স্পোর্টস',
    subcategories: ['Sportswear & Jerseys', 'Cycling Gear', 'Camping & Tents', 'Sleeping Bags', 'Cricket & Football', 'Outdoor Bottles'],
    subcategoriesBn: ['স্পোর্টসওয়্যার', 'সাইক্লিং গিয়ার', 'ক্যাম্পিং ও টেন্ট', 'স্লিপিং ব্যাগ', 'ক্রিকেট ও ফুটবল', 'ওয়াটার বোতল'],
    featured: false,
    trending: false,
    season: 'winter',
    displayOrder: 29,
    imageUrl: '',
    bannerSubtitle: 'Gear up for winter tours, camping trips, and active mornings.',
    bannerSubtitleBn: 'শীতকালীন ভ্রমণ, ক্যাম্পিং ও প্রতিদিনের খেলাধুলার দরকারি সামগ্রী।',
    sourceSites: ['resellkori.com', 'amardeal.com'],
    isArchived: false,
  },
  {
    id: 'cat-books-stationery',
    slug: 'books-stationery',
    name: 'Books, Stationery & Crafts',
    nameBn: 'বই, স্টেশনারি ও ক্রাফটস',
    description: '2027 planners, notebooks, office stationery, books, art supplies, DIY kits, and gardening tools.',
    descriptionBn: '২০২৭ ডায়েরি ও প্ল্যানার, নোটবুক, অফিস স্টেশনারি, বই, আর্ট ও DIY ক্রাফট কিট এবং গার্ডেনিং টুলস।',
    parentGroup: 'Books & Digital',
    parentGroupBn: 'বই ও স্টেশনারি',
    subcategories: ['2027 Planners & Diaries', 'Books', 'Office Stationery', 'Art & DIY Kits', 'School Supplies', 'Gardening Tools'],
    subcategoriesBn: ['২০২৭ প্ল্যানার ও ডায়েরি', 'বই', 'অফিস স্টেশনারি', 'আর্ট ও DIY কিট', 'স্কুল সামগ্রী', 'গার্ডেনিং টুলস'],
    featured: false,
    trending: false,
    season: 'new-year',
    displayOrder: 30,
    imageUrl: IMG_EBOOK_PRODUCTIVITY,
    bannerSubtitle: 'Fresh planners, reading picks, and creative kits for a productive 2027.',
    bannerSubtitleBn: 'নতুন বছর ২০২৭-এর পরিকল্পনা, পড়াশোনা ও সৃজনশীল কাজের স্টেশনারি।',
    sourceSites: ['amardeal.com', 'resellkori.com', 'shopemart.com.bd'],
    isArchived: false,
  },
  {
    id: 'cat-car-bike-accessories',
    slug: 'car-bike-accessories',
    name: 'Car & Motorbike Accessories',
    nameBn: 'গাড়ি ও বাইক এক্সেসরিজ',
    description: 'Bike helmets, riding gloves, mobile mounts, car vacuums, LED fog lights, seat covers, and care kits.',
    descriptionBn: 'বাইক হেলমেট, রাইডিং গ্লাভস, মোবাইল মাউন্ট, কার ভ্যাকুয়াম, ফগ লাইট ও ক্লিনিং কিট।',
    parentGroup: 'Auto & Tools',
    parentGroupBn: 'অটো ও টুলস',
    subcategories: ['Helmets & Gloves', 'Phone Mounts', 'Car Vacuums', 'LED Lights', 'Cleaning & Polish', 'Seat & Body Covers'],
    subcategoriesBn: ['হেলমেট ও গ্লাভস', 'মোবাইল মাউন্ট', 'কার ভ্যাকুয়াম', 'LED লাইট', 'ক্লিনিং ও পলিশ', 'কভার'],
    featured: false,
    trending: false,
    season: 'all-season',
    displayOrder: 31,
    imageUrl: '',
    bannerSubtitle: 'Practical safety, mounting, and maintenance gear for every ride.',
    bannerSubtitleBn: 'বাইক ও গাড়ির সুরক্ষা, কমফোর্ট ও রক্ষণাবেক্ষণের দরকারি পণ্য।',
    sourceSites: ['shopemart.com.bd', 'resellkori.com', 'amardeal.com'],
    isArchived: false,
  },
  {
    id: 'cat-tools-cleaning',
    slug: 'tools-cleaning',
    name: 'Hardware Tools & Home Cleaning',
    nameBn: 'টুলস ও ক্লিনিং সামগ্রী',
    description: 'Cordless screwdrivers, hand tool kits, spin mops, microfiber cloths, multi-plugs, and voltage protectors.',
    descriptionBn: 'হ্যান্ড টুল কিট, ড্রিল ও স্ক্রুড্রাইভার, মপ, মাইক্রোফাইবার ক্লথ, মাল্টিপ্লাগ ও ভোল্টেজ প্রোটেক্টর।',
    parentGroup: 'Auto & Tools',
    parentGroupBn: 'অটো ও টুলস',
    subcategories: ['Hand & Power Tools', 'Household Cleaning', 'Spin Mops & Brushes', 'Multi-Plugs & UPS', 'Repair Kits'],
    subcategoriesBn: ['হ্যান্ড ও পাওয়ার টুলস', 'ক্লিনিং সামগ্রী', 'মপ ও ব্রাশ', 'মাল্টিপ্লাগ', 'রিপেয়ার কিট'],
    featured: false,
    trending: false,
    season: 'all-season',
    displayOrder: 32,
    imageUrl: '',
    bannerSubtitle: 'Everyday home repair tools and effortless cleaning essentials.',
    bannerSubtitleBn: 'বাসার টুকিটাকি কাজ ও পরিচ্ছন্নতার জন্য নির্ভরযোগ্য টুলস এবং ক্লিনার।',
    sourceSites: ['shopemart.com.bd', 'resellkori.com'],
    isArchived: false,
  },
  {
    id: 'cat-pet-supplies',
    slug: 'pet-supplies',
    name: 'Pet Care & Supplies',
    nameBn: 'পেট কেয়ার ও এক্সেসরিজ',
    description: 'Cat and dog food, litter, grooming brushes, feeding bowls, collars, cozy beds, and playful pet toys.',
    descriptionBn: 'বিড়াল ও কুকুরের খাবার, লিটার, গ্রুমিং ব্রাশ, বাটি, কলার, বেড ও খেলনা।',
    parentGroup: 'Lifestyle',
    parentGroupBn: 'লাইফস্টাইল ও স্পোর্টস',
    subcategories: ['Cat & Dog Food', 'Litter & Hygiene', 'Pet Grooming', 'Bowls & Feeders', 'Collars & Beds', 'Pet Toys'],
    subcategoriesBn: ['পেট ফুড', 'লিটার ও হাইজিন', 'গ্রুমিং', 'বাটি ও ফিডার', 'কলার ও বেড', 'পেট টয়'],
    featured: false,
    trending: false,
    season: 'all-season',
    displayOrder: 33,
    imageUrl: '',
    bannerSubtitle: 'Comfort, nutrition, and playful essentials for your furry companions.',
    bannerSubtitleBn: 'আপনার প্রিয় পোষা প্রাণীর খাবার, আরাম ও যত্নের প্রয়োজনীয় সব পণ্য।',
    sourceSites: ['amardeal.com', 'shopemart.com.bd'],
    isArchived: false,
  },

  // =========================================================================
  // TIER 4: OFF-SEASON / LOWER PRIORITY (Placed further back in December)
  // =========================================================================
  {
    id: 'cat-summer-monsoon',
    slug: 'summer-monsoon',
    name: 'Summer & Monsoon Essentials',
    nameBn: 'সামার ও বর্ষাকালীন পণ্য',
    description: 'Portable mini fans, cooling gadgets, UV umbrellas, raincoats, and waterproof shoe covers.',
    descriptionBn: 'পোর্টেবল মিনি ফ্যান, কুলিং গ্যাজেট, ছাতা, রেইনকোট ও ওয়াটারপ্রুফ শু-কভার।',
    parentGroup: 'Seasonal',
    parentGroupBn: 'মৌসুমী পণ্য',
    subcategories: ['Portable Mini Fans', 'Cooling Gadgets', 'Umbrellas', 'Raincoats', 'Waterproof Covers'],
    subcategoriesBn: ['মিনি ফ্যান', 'কুলিং গ্যাজেট', 'ছাতা', 'রেইনকোট', 'ওয়াটারপ্রুফ কভার'],
    featured: false,
    trending: false,
    season: 'summer',
    displayOrder: 34,
    imageUrl: IMG_HERO_BANNER,
    bannerSubtitle: 'Warm-weather and monsoon gear kept handy for when the seasons shift.',
    bannerSubtitleBn: 'গরম ও বর্ষা মৌসুমের জন্য দরকারি পোর্টেবল ফ্যান, ছাতা ও রেইনকোট।',
    sourceSites: ['dropshop.com.bd', 'dropbazarbd.com', 'resellkori.com'],
    isArchived: false,
  },
];

export const CATEGORY_CATALOG_BY_SLUG = new Map(CATEGORY_CATALOG.map((c) => [c.slug, c]));

/**
 * Merges live Firestore categories with CATEGORY_CATALOG so:
 * - Existing Firestore docs keep every admin-edited value & archive flag intact
 * - Existing Firestore docs get enriched with missing defaults (nameBn, imageUrl, season, order)
 * - Missing non-archived researched categories are added with ZERO duplicates
 * - Sorted by displayOrder ascending (Winter 2026 & New Year 2027 trending first!)
 */
export function mergeCategoriesWithCatalog(
  firestoreCategories: Category[],
  options: { includeArchived?: boolean } = {}
): Category[] {
  const { includeArchived = false } = options;
  const bySlug = new Map<string, Category>();

  // 1. Seed defaults first
  for (const base of CATEGORY_CATALOG) {
    bySlug.set(base.slug, { ...base });
  }

  // 2. Overlay live Firestore documents (admin edits take strict precedence)
  for (const live of firestoreCategories) {
    const slug = (live.slug || '').trim();
    if (!slug) continue;
    const base = bySlug.get(slug);
    if (base) {
      bySlug.set(slug, {
        ...base,
        ...live,
        nameBn: live.nameBn || base.nameBn,
        description: live.description?.trim() ? live.description : base.description,
        descriptionBn: live.descriptionBn || base.descriptionBn,
        bannerSubtitle: live.bannerSubtitle?.trim() ? live.bannerSubtitle : base.bannerSubtitle,
        bannerSubtitleBn: live.bannerSubtitleBn || base.bannerSubtitleBn,
        parentGroupBn: live.parentGroupBn || base.parentGroupBn,
        subcategories:
          live.subcategories && live.subcategories.length > 0
            ? Array.from(new Set([...live.subcategories, ...base.subcategories]))
            : base.subcategories,
        subcategoriesBn: live.subcategoriesBn || base.subcategoriesBn,
        imageUrl: live.imageUrl?.trim() ? live.imageUrl : base.imageUrl,
        season: live.season || base.season,
        trending: live.trending !== undefined ? live.trending : base.trending,
        displayOrder:
          typeof live.displayOrder === 'number' && Number.isFinite(live.displayOrder)
            ? live.displayOrder
            : base.displayOrder,
        sourceSites: live.sourceSites || base.sourceSites,
      });
    } else {
      bySlug.set(slug, { ...live });
    }
  }

  return [...bySlug.values()]
    .filter((cat) => includeArchived || !cat.isArchived)
    .sort((a, b) => {
      const orderA = typeof a.displayOrder === 'number' ? a.displayOrder : 99;
      const orderB = typeof b.displayOrder === 'number' ? b.displayOrder : 99;
      if (orderA !== orderB) return orderA - orderB;
      if (Boolean(a.trending) !== Boolean(b.trending)) return a.trending ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
}

export function getCategoryTitle(cat: Category, lang: 'bn' | 'en'): string {
  return lang === 'bn' && cat.nameBn ? cat.nameBn : cat.name;
}

export function getCategoryDescription(cat: Category, lang: 'bn' | 'en'): string {
  return lang === 'bn' && cat.descriptionBn ? cat.descriptionBn : cat.description;
}

export function getCategoryBannerSubtitle(cat: Category, lang: 'bn' | 'en'): string {
  if (lang === 'bn' && cat.bannerSubtitleBn) return cat.bannerSubtitleBn;
  if (cat.bannerSubtitle) return cat.bannerSubtitle;
  return getCategoryDescription(cat, lang);
}

export function getCategoryGroup(cat: Category, lang: 'bn' | 'en'): string {
  return lang === 'bn' && cat.parentGroupBn ? cat.parentGroupBn : cat.parentGroup;
}

export function getCategorySubcategories(cat: Category, lang: 'bn' | 'en'): string[] {
  return lang === 'bn' && cat.subcategoriesBn && cat.subcategoriesBn.length > 0
    ? cat.subcategoriesBn
    : cat.subcategories;
}

export function getSeasonLabel(season: CategorySeason | undefined, lang: 'bn' | 'en'): string {
  switch (season) {
    case 'winter':
      return lang === 'bn' ? 'শীতের ট্রেন্ডিং' : 'Winter Trending';
    case 'new-year':
      return lang === 'bn' ? 'নিউ ইয়ার ২০২৭' : 'New Year 2027';
    case 'festive':
      return lang === 'bn' ? 'উৎসব ও স্পেশাল' : 'Festive Pick';
    case 'summer':
      return lang === 'bn' ? 'গ্রীষ্মকালীন' : 'Summer';
    case 'monsoon':
      return lang === 'bn' ? 'বর্ষাকালীন' : 'Monsoon';
    default:
      return lang === 'bn' ? 'সারা বছর' : 'All Season';
  }
}

export const CATEGORY_PARENT_GROUPS: Array<{ value: string; labelEn: string; labelBn: string }> = [
  { value: 'Apparel', labelEn: 'Fashion & Apparel', labelBn: 'পোশাক ও ফ্যাশন' },
  { value: 'Home', labelEn: 'Home & Kitchen', labelBn: 'ঘর ও কিচেন' },
  { value: 'Tech', labelEn: 'Tech & Gadgets', labelBn: 'টেক ও গ্যাজেট' },
  { value: 'Care', labelEn: 'Beauty, Health & Care', labelBn: 'বিউটি ও কেয়ার' },
  { value: 'Accessories', labelEn: 'Accessories & Gifts', labelBn: 'অ্যাক্সেসরিজ ও গিফট' },
  { value: 'Grocery', labelEn: 'Organic Food & Grocery', labelBn: 'খাবার ও গ্রোসারি' },
  { value: 'Kids & Family', labelEn: 'Baby & Kids', labelBn: 'বেবি ও কিডস' },
  { value: 'Lifestyle', labelEn: 'Sports & Lifestyle', labelBn: 'স্পোর্টস ও লাইফস্টাইল' },
  { value: 'Books & Digital', labelEn: 'Books & Stationery', labelBn: 'বই ও স্টেশনারি' },
  { value: 'Auto & Tools', labelEn: 'Auto, Bike & Tools', labelBn: 'অটো ও টুলস' },
  { value: 'Seasonal', labelEn: 'Seasonal Essentials', labelBn: 'মৌসুমী পণ্য' },
];
