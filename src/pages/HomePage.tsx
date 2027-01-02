import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  ArrowUp,
  Banknote,
  Copy,
  Flame,
  Headphones,
  Layers,
  Newspaper,
  Phone,
  RefreshCcw,
  ShieldCheck,
  Tag,
  Truck,
} from 'lucide-react';
import { useSeoMetadata, useStore } from '../context/StoreContext';
import { buildHomepageSeo } from '../utils/seo';
import { useLanguage } from '../context/LanguageContext';
import { ProductCard, ProductCardSkeleton } from '../components/ProductCard';
import { FlashSaleBanner } from '../components/FlashSaleBanner';
import { RecentlyViewedSection } from '../components/RecentlyViewedSection';
import { CategoryVisual } from '../components/CategoryVisual';
import { CollectionIconBanner } from '../components/CollectionIconBanner';
import { HeroShowcaseMarquee, type HeroMarqueeCardItem } from '../components/HeroShowcaseMarquee';
import { RevealSection } from '../components/RevealSection';
import { SocialIcon } from '../components/SocialIcons';
import { buildWhatsAppUrl, SITE_CONFIG } from '../config/siteConfig';
import { useAppearanceOverrides } from '../utils/appearance';
import { formatBDT } from '../utils/commerce';
import { useMerchandisingState } from '../utils/merchandisingStore';
import {
  computeGenuineDiscount,
  getNewArrivalProducts,
  getVerifiedBestSellers,
  isCampaignPubliclyActive,
  isCollectionPubliclyVisible,
  resolveBudgetTierProducts,
  resolveCampaignProducts,
  resolveCollectionProducts,
  resolveVisibleHomepageSections,
  sanitizePublicCollection,
} from '../utils/merchandising';
import { resolveActiveSeason } from '../utils/seasonalScheduling';
import type { HomepageSectionConfig } from '../types/merchandising';

export const HomePage: React.FC = () => {
  const {
    products,
    coupons,
    blogPosts,
    settings,
    catalogLoading,
    catalogError,
    recentlyViewedIds,
    refreshCatalog,
    navigate,
    showToast,
    setAppliedCouponCode,
  } = useStore();
  const { t, lang } = useLanguage();
  const appearanceOverrides = useAppearanceOverrides();
  const merchandising = useMerchandisingState();
  const [now] = useState(() => Date.now());

  const activeSeason = useMemo(
    () => resolveActiveSeason(merchandising.seasonalConfig, now),
    [merchandising.seasonalConfig, now]
  );

  const defaultHeroSlides = useMemo(
    () => [
      {
        id: 'winter-2026',
        eyebrow:
          lang === 'bn'
            ? 'উইন্টার ও নিউ ইয়ার ২০২৭ কালেকশন'
            : 'Winter & New Year 2027 Collection',
        headline:
          lang === 'bn'
            ? 'শীতের উষ্ণতা ও নতুন বছরের স্টাইল এক ঠিকানায়'
            : 'Warm winter essentials & fresh New Year picks',
        subtitle:
          lang === 'bn'
            ? 'হুডি, জ্যাকেট, সোয়েটার, কমফোর্টার, রুম হিটার ও গিফট কম্বো — সারা বাংলাদেশে ক্যাশ অন ডেলিভারি।'
            : 'Hoodies, jackets, comforters, heaters, and gift sets delivered with Cash on Delivery across Bangladesh.',
        ctaLabel: lang === 'bn' ? 'উইন্টার কালেকশন দেখুন' : 'Shop Winter Collection',
        ctaTo: '/category/winter-collection',
        secondaryLabel: lang === 'bn' ? 'সব ক্যাটাগরি' : 'All Categories',
        secondaryTo: '/categories',
        image: '/src/assets/images/cat_winter_family_1798893323212.jpg',
        imageAlt:
          lang === 'bn'
            ? 'উইন্টার হুডি, প্যাডেড জ্যাকেট, সোয়েটার ও শাল কালেকশন'
            : 'Winter hoodies, padded jackets, sweaters, and wool scarves',
      },
      {
        id: 'electronics',
        eyebrow: t.home.heroSlide2Badge,
        headline: t.home.heroSlide2Title,
        subtitle: t.home.heroSlide2Desc,
        ctaLabel: t.home.heroSlide2Cta,
        ctaTo: '/category/electronics',
        secondaryLabel: lang === 'bn' ? 'সব কালেকশন' : 'All Collections',
        secondaryTo: '/collections',
        image: '/src/assets/images/prod_electronics_audio_1797880339626.jpg',
        imageAlt:
          lang === 'bn'
            ? 'ম্যাট ব্ল্যাক ওয়্যারলেস ওভার-ইয়ার হেডফোন এবং চার্জিং কেস'
            : 'Matte black wireless over-ear headphones and compact charging case',
      },
      {
        id: 'home-living',
        eyebrow: t.home.heroSlide3Badge,
        headline: t.home.heroSlide3Title,
        subtitle: t.home.heroSlide3Desc,
        ctaLabel: t.home.heroSlide3Cta,
        ctaTo: '/category/home-living',
        secondaryLabel: t.nav.newArrivals,
        secondaryTo: '/search?tag=new',
        image: '/src/assets/images/prod_home_kitchen_1797880340244.jpg',
        imageAlt:
          lang === 'bn'
            ? 'ন্যাচারাল ওক ট্রে-তে ম্যাট স্লেট সিরামিক কফি সেট এবং স্টিল টাম্বলার'
            : 'Matte slate ceramic pour-over coffee set and steel tumbler on natural oak tray',
      },
    ],
    [t, lang]
  );

  // Precedence: Appearance overrides -> Active season merchandising banners -> Default slides
  const heroSlides = useMemo(() => {
    if (appearanceOverrides.heroSlides && appearanceOverrides.heroSlides.length > 0) {
      return appearanceOverrides.heroSlides.map((s, idx) => ({
        id: s.id || `custom-${idx}`,
        eyebrow: s.eyebrow || t.home.heroSlide1Badge,
        headline: s.headline,
        subtitle: s.subtitle,
        ctaLabel: s.ctaLabel || t.home.heroSlide1Cta,
        ctaTo: s.ctaTo || '/search',
        secondaryLabel: s.secondaryLabel || (lang === 'bn' ? 'অফার ও ডিলস' : 'Explore Deals'),
        secondaryTo: s.secondaryTo || '/deals',
        image: s.imageUrl || defaultHeroSlides[idx % defaultHeroSlides.length].image,
        imageAlt: s.headline,
      }));
    }

    const activeBanners = merchandising.banners
      .filter((b) => b.status === 'active' && b.desktopImageUrl)
      .filter((b) => !b.season || b.season === 'evergreen' || b.season === activeSeason)
      .sort((a, b) => a.displayOrder - b.displayOrder);

    if (activeBanners.length > 0) {
      return activeBanners.map((b) => ({
        id: b.id,
        eyebrow: (lang === 'bn' && b.eyebrowBn ? b.eyebrowBn : b.eyebrow) || t.home.heroSlide1Badge,
        headline: lang === 'bn' && b.headingBn ? b.headingBn : b.heading,
        subtitle: lang === 'bn' && b.subtitleBn ? b.subtitleBn : b.subtitle,
        ctaLabel: lang === 'bn' && b.ctaLabelBn ? b.ctaLabelBn : b.ctaLabel,
        ctaTo: b.internalDestination || '/collections',
        secondaryLabel:
          (lang === 'bn' && b.secondaryLabelBn ? b.secondaryLabelBn : b.secondaryLabel) ||
          (lang === 'bn' ? 'অফার দেখুন' : 'View Deals'),
        secondaryTo: b.secondaryDestination || '/deals',
        image: b.desktopImageUrl,
        imageAlt: b.altText || b.heading,
      }));
    }

    return defaultHeroSlides;
  }, [appearanceOverrides.heroSlides, merchandising.banners, activeSeason, defaultHeroSlides, lang, t]);

  const categoryTiles = useMemo(
    () => [
      {
        slug: 'winter-collection',
        title: lang === 'bn' ? 'উইন্টার ফ্যাশন' : 'Winter Wear',
        subtitle: lang === 'bn' ? 'হুডি, জ্যাকেট ও শাল' : 'Hoodies, jackets & shawls',
        image: '/src/assets/images/cat_winter_family_1798893323212.jpg',
      },
      {
        slug: 'mens-fashion',
        title: t.home.deptMens,
        subtitle: lang === 'bn' ? 'শার্ট, পাঞ্জাবি ও জগার্স' : 'Shirts, panjabi & joggers',
        image: '/src/assets/images/cat_mens_fashion_1798893325383.jpg',
      },
      {
        slug: 'womens-fashion',
        title: t.home.deptWomens,
        subtitle: lang === 'bn' ? 'থ্রি-পিস, শাড়ি ও কুর্তি' : 'Three-piece, saree & kurtis',
        image: '/src/assets/images/cat_womens_fashion_1798893324580.jpg',
      },
      {
        slug: 'kids-collection',
        title: lang === 'bn' ? 'কিডস কালেকশন' : 'Kids Collection',
        subtitle: lang === 'bn' ? 'শীতের সেট ও শিশুদের পোশাক' : 'Warm sets & kids wear',
        image: '/src/assets/images/cat_kids_collection_1798893326307.jpg',
      },
      {
        slug: 'makeup-cosmetics',
        title: lang === 'bn' ? 'মেকআপ ও কসমেটিকস' : 'Makeup & Cosmetics',
        subtitle: lang === 'bn' ? 'লিপস্টিক, প্যালেট ও ব্রাশ' : 'Lipsticks, palettes & brushes',
        image: '/src/assets/images/cat_makeup_cosmetics_1798903977292.jpg',
      },
      {
        slug: 'jewelry-eyewear',
        title: lang === 'bn' ? 'অর্নামেন্টস ও জুয়েলারি' : 'Ornaments & Jewelry',
        subtitle: lang === 'bn' ? 'নেকলেস, ঝুমকা ও চুড়ি' : 'Necklaces, earrings & bangles',
        image: '/src/assets/images/cat_jewelry_ornaments_1798903977002.jpg',
      },
      {
        slug: 'mobile-accessories',
        title: lang === 'bn' ? 'মোবাইল ও ট্যাবলেট' : 'Mobiles & Tablets',
        subtitle: lang === 'bn' ? 'স্মার্টফোন, ট্যাব ও পাওয়ার ব্যাংক' : 'Phones, tablets & chargers',
        image: '/src/assets/images/cat_mobiles_tablets_1798903976190.jpg',
      },
      {
        slug: 'tv-home-entertainment',
        title: lang === 'bn' ? 'টিভি ও হোম থিয়েটার' : 'TV & Entertainment',
        subtitle: lang === 'bn' ? 'স্মার্ট টিভি, সাউন্ডবার ও গেমিং' : 'Smart TVs, soundbars & audio',
        image: '/src/assets/images/cat_tv_entertainment_1798903978078.jpg',
      },
      {
        slug: 'watches-accessories',
        title: lang === 'bn' ? 'ঘড়ি ও পারফিউম' : 'Watches & Perfume',
        subtitle: lang === 'bn' ? 'এনালগ, স্মার্ট ওয়াচ ও সুগন্ধি' : 'Chronographs, smartwatches & scents',
        image: '/src/assets/images/cat_watches_fragrance_1798903978078.jpg',
      },
      {
        slug: 'footwear',
        title: lang === 'bn' ? 'জুতা ও ব্যাগ' : 'Shoes & Bags',
        subtitle: lang === 'bn' ? 'স্নিকার্স, লোফার ও হ্যান্ডব্যাগ' : 'Sneakers, handbags & backpacks',
        image: '/src/assets/images/cat_shoes_bags_1798903976646.jpg',
      },
      {
        slug: 'bedding-blankets',
        title: lang === 'bn' ? 'কম্বল ও বেডিং' : 'Blankets & Bedding',
        subtitle: lang === 'bn' ? 'কমফোর্টার ও বেডশিট' : 'Comforters & bedsheets',
        image: '/src/assets/images/cat_bedding_bangladesh_1798893327777.jpg',
      },
      {
        slug: 'winter-appliances',
        title: lang === 'bn' ? 'উইন্টার অ্যাপ্লায়েন্স' : 'Winter Appliances',
        subtitle: lang === 'bn' ? 'হিটার, কেটলি ও গিজার' : 'Heaters, kettles & geysers',
        image: '/src/assets/images/cat_winter_appliances_1798893327952.jpg',
      },
    ],
    [t, lang]
  );

  // Full 28-card grouped e-commerce showcase rail (every card uses a unique photo)
  const heroMarqueeItems = useMemo(
    (): HeroMarqueeCardItem[] => [
      {
        id: 'winter-collection',
        title: lang === 'bn' ? 'উইন্টার ফ্যাশন' : 'Winter Wear',
        subtitle: lang === 'bn' ? 'হুডি, জ্যাকেট ও শাল' : 'Hoodies, jackets & shawls',
        image: '/src/assets/images/cat_winter_family_1798893323212.jpg',
        to: '/category/winter-collection',
        badge: lang === 'bn' ? 'ট্রেন্ডিং' : 'Trending',
      },
      {
        id: 'makeup-cosmetics',
        title: lang === 'bn' ? 'মেকআপ ও কসমেটিকস' : 'Makeup & Cosmetics',
        subtitle: lang === 'bn' ? 'লিপস্টিক, প্যালেট ও ব্রাশ' : 'Lipsticks, palettes & brushes',
        image: '/src/assets/images/cat_makeup_cosmetics_1798903977292.jpg',
        to: '/category/makeup-cosmetics',
        badge: lang === 'bn' ? 'বিউটি' : 'Beauty',
      },
      {
        id: 'mens-fashion',
        title: t.home.deptMens,
        subtitle: lang === 'bn' ? 'শার্ট, পাঞ্জাবি ও জগার্স' : 'Shirts, panjabi & joggers',
        image: '/src/assets/images/cat_mens_fashion_1798893325383.jpg',
        to: '/category/mens-fashion',
      },
      {
        id: 'jewelry-eyewear',
        title: lang === 'bn' ? 'অর্নামেন্টস ও জুয়েলারি' : 'Ornaments & Jewelry',
        subtitle: lang === 'bn' ? 'নেকলেস, ঝুমকা, চুড়ি ও গ্লাস' : 'Necklaces, bangles & eyewear',
        image: '/src/assets/images/cat_jewelry_ornaments_1798903977002.jpg',
        to: '/category/jewelry-eyewear',
        badge: lang === 'bn' ? 'নতুন' : 'New',
      },
      {
        id: 'womens-fashion',
        title: t.home.deptWomens,
        subtitle: lang === 'bn' ? 'থ্রি-পিস, শাড়ি ও কুর্তি' : 'Three-piece, saree & kurtis',
        image: '/src/assets/images/cat_womens_fashion_1798893324580.jpg',
        to: '/category/womens-fashion',
      },
      {
        id: 'mobile-accessories',
        title: lang === 'bn' ? 'মোবাইল ও ট্যাবলেট' : 'Mobiles & Tablets',
        subtitle: lang === 'bn' ? 'স্মার্টফোন, ট্যাব ও পাওয়ার ব্যাংক' : 'Phones, tablets & chargers',
        image: '/src/assets/images/cat_mobiles_tablets_1798903976190.jpg',
        to: '/category/mobile-accessories',
        badge: lang === 'bn' ? 'টেক' : 'Tech',
      },
      {
        id: 'kids-collection',
        title: lang === 'bn' ? 'কিডস ও বেবি' : 'Kids & Baby',
        subtitle: lang === 'bn' ? 'শীতের সেট ও শিশুদের পোশাক' : 'Warm sets & kids wear',
        image: '/src/assets/images/cat_kids_collection_1798893326307.jpg',
        to: '/category/kids-collection',
      },
      {
        id: 'tv-home-entertainment',
        title: lang === 'bn' ? 'টিভি ও হোম থিয়েটার' : 'TV & Home Theater',
        subtitle: lang === 'bn' ? 'স্মার্ট TV, সাউন্ডবার ও কনসোল' : 'Smart TVs, soundbars & gaming',
        image: '/src/assets/images/cat_tv_entertainment_1798903978078.jpg',
        to: '/category/tv-home-entertainment',
        badge: lang === 'bn' ? 'হোম টেক' : 'Smart TV',
      },
      {
        id: 'watches-accessories',
        title: lang === 'bn' ? 'ঘড়ি ও পারফিউম' : 'Watches & Perfume',
        subtitle: lang === 'bn' ? 'স্মার্টওয়াচ, ঘড়ি ও সুগন্ধি' : 'Watches, smartwatches & scents',
        image: '/src/assets/images/cat_watches_fragrance_1798903978078.jpg',
        to: '/category/watches-accessories',
      },
      {
        id: 'footwear',
        title: lang === 'bn' ? 'জুতা, ব্যাগ ও লাগেজ' : 'Shoes, Bags & Travel',
        subtitle: lang === 'bn' ? 'স্নিকার্স, হ্যান্ডব্যাগ ও ব্যাকপ্যাক' : 'Sneakers, purses & backpacks',
        image: '/src/assets/images/cat_shoes_bags_1798903976646.jpg',
        to: '/category/footwear',
      },
      {
        id: 'electronics',
        title: lang === 'bn' ? 'ইলেকট্রনিক্স ও অডিও' : 'Electronics & Audio',
        subtitle: lang === 'bn' ? 'হেডফোন, ইয়ারবাডস ও স্পিকার' : 'Headphones, earbuds & audio',
        image: '/src/assets/images/prod_electronics_audio_1797880339626.jpg',
        to: '/category/electronics',
      },
      {
        id: 'beauty-personal-care',
        title: lang === 'bn' ? 'স্কিনকেয়ার ও সিরাম' : 'Skincare & Care',
        subtitle: lang === 'bn' ? 'ময়েশ্চারাইজার, সিরাম ও ফেসওয়াশ' : 'Serums, lotions & cleansers',
        image: '/src/assets/images/prod_facial_serum_1798375845640.jpg',
        to: '/category/beauty-personal-care',
      },
      {
        id: 'bedding-blankets',
        title: lang === 'bn' ? 'কম্বল ও বেডিং' : 'Blankets & Bedding',
        subtitle: lang === 'bn' ? 'কমফোর্টার, কম্বল ও বেডশিট' : 'Comforters & cotton bedsheets',
        image: '/src/assets/images/cat_bedding_bangladesh_1798893327777.jpg',
        to: '/category/bedding-blankets',
      },
      {
        id: 'couple-combo-fashion',
        title: lang === 'bn' ? 'কাপল ও গিফট কম্বো' : 'Couple & Gift Sets',
        subtitle: lang === 'bn' ? 'পাঞ্জাবি-শাড়ি ও নিউ ইয়ার গিফট' : 'Festive pairs & gift boxes',
        image: '/src/assets/images/cat_newyear_gifts_1798434073491.jpg',
        to: '/category/couple-combo-fashion',
        badge: lang === 'bn' ? 'গিফট' : 'Gifts',
      },
      {
        id: 'winter-appliances',
        title: lang === 'bn' ? 'হোম ও উইন্টার অ্যাপ্লায়েন্স' : 'Home Appliances',
        subtitle: lang === 'bn' ? 'হিটার, কেটলি, গিজার ও ব্লেন্ডার' : 'Heaters, kettles & steamers',
        image: '/src/assets/images/cat_winter_appliances_1798893327952.jpg',
        to: '/category/winter-appliances',
      },
      {
        id: 'computers-office',
        title: lang === 'bn' ? 'কম্পিউটার ও গেমিং' : 'PC, Gaming & Office',
        subtitle: lang === 'bn' ? 'কীবোর্ড, মাউস, SSD ও রাউটার' : 'Keyboards, SSDs & gaming gear',
        image: '/src/assets/images/prod_charging_case_1798375844055.jpg',
        to: '/category/computers-office',
      },
      {
        id: 'kitchen-dining',
        title: lang === 'bn' ? 'কিচেন ও ডাইনিং' : 'Kitchen & Dining',
        subtitle: lang === 'bn' ? 'কুকওয়্যার, কফি সেট ও ফ্লাস্ক' : 'Cookware, flasks & coffee sets',
        image: '/src/assets/images/prod_home_kitchen_1797880340244.jpg',
        to: '/category/kitchen-dining',
      },
      {
        id: 'organic-grocery',
        title: lang === 'bn' ? 'অর্গানিক ফুড ও গ্রোসারি' : 'Organic Grocery',
        subtitle: lang === 'bn' ? 'খাঁটি মধু, ঘি, খেজুর ও বাদাম' : 'Honey, ghee, dates & dry fruits',
        image: '/src/assets/images/cat_organic_grocery_1798434074171.jpg',
        to: '/category/organic-grocery',
      },
      {
        id: 'home-living',
        title: lang === 'bn' ? 'হোম ডেকর ও লিভিং' : 'Home & Decor',
        subtitle: lang === 'bn' ? 'অর্গানাইজার, ট্রে ও ফার্নিচার' : 'Organizers, decor & furniture',
        image: '/src/assets/images/prod_oak_tray_1798375842510.jpg',
        to: '/category/home-living',
      },
      {
        id: 'books-stationery',
        title: lang === 'bn' ? 'বই ও স্টেশনারি' : 'Books & Stationery',
        subtitle: lang === 'bn' ? 'প্ল্যানার, নোটবুক ও আর্ট কিট' : '2027 planners, books & DIY',
        image: '/src/assets/images/ebook_productivity_handbook_1797910271427.jpg',
        to: '/category/books-stationery',
      },
      {
        id: 'fashion-clothing',
        title: lang === 'bn' ? 'মডেস্ট ও ডেইলি পোশাক' : 'Everyday Apparel',
        subtitle: lang === 'bn' ? 'বোরকা, হিজাব, ট্রাউজার ও কটন' : 'Modest wear & daily basics',
        image: '/src/assets/images/prod_cotton_trousers_1798375845490.jpg',
        to: '/category/fashion-clothing',
      },
      {
        id: 'lifestyle-products',
        title: lang === 'bn' ? 'স্পোর্টস ও ট্রাভেল' : 'Sports & Lifestyle',
        subtitle: lang === 'bn' ? 'ফিটনেস, বোতল ও আউটডোর গিয়ার' : 'Tumblers, fitness & outdoor',
        image: '/src/assets/images/prod_steel_tumbler_1798375845810.jpg',
        to: '/category/lifestyle-products',
      },
      {
        id: 'ebooks-digital-books',
        title: lang === 'bn' ? 'ই-বুকস ও ডিজিটাল বই' : 'eBooks & Digital Books',
        subtitle: lang === 'bn' ? 'KDP Reader · ফ্রি প্রিভিউ ও পেজ-প্রতি' : 'KDP Reader · preview & pay-per-page',
        image: '/src/assets/images/cat_ebooks_digital_1798905916158.jpg',
        to: '/category/ebooks-digital-books',
        badge: lang === 'bn' ? 'KDP' : 'KDP',
      },
      {
        id: 'digital-products',
        title: lang === 'bn' ? 'ডিজিটাল প্রোডাক্টস' : 'Digital Products',
        subtitle: lang === 'bn' ? 'সফটওয়্যার, টেমপ্লেট, কোর্স ও কার্ড' : 'Software, templates & courses',
        image: '/src/assets/images/cat_digital_products_v2_1798905939373.jpg',
        to: '/category/digital-products',
        badge: lang === 'bn' ? 'ডিজিটাল' : 'Digital',
      },
      {
        id: 'wedding-party-events',
        title: lang === 'bn' ? 'বিবাহ ও পার্টি ডেকোর' : 'Wedding & Party Decor',
        subtitle: lang === 'bn' ? 'গায়ে হলুদ, বেলুন ও ইভেন্ট সাজসজ্জা' : 'Wedding stages, balloons & events',
        image: '/src/assets/images/cat_wedding_party_events_1798907552610.jpg',
        to: '/category/wedding-party-events',
        badge: lang === 'bn' ? 'নতুন' : 'New',
      },
      {
        id: 'cameras-drones',
        title: lang === 'bn' ? 'ক্যামেরা ও ড্রোন' : 'Cameras & Drones',
        subtitle: lang === 'bn' ? 'DSLR, অ্যাকশন ক্যাম ও গিম্বল' : 'Mirrorless, drones & gimbals',
        image: '/src/assets/images/cat_cameras_drones_1798905916496.jpg',
        to: '/category/cameras-drones',
      },
      {
        id: 'video-games-consoles',
        title: lang === 'bn' ? 'ভিডিও গেমস ও কনসোল' : 'Gaming & Consoles',
        subtitle: lang === 'bn' ? 'কনসোল, কন্ট্রোলার ও গেমিং চেয়ার' : 'Consoles, controllers & gear',
        image: '/src/assets/images/cat_gaming_consoles_1798905915053.jpg',
        to: '/category/video-games-consoles',
      },
      {
        id: 'major-home-appliances',
        title: lang === 'bn' ? 'এসি, ফ্রিজ ও ওয়াশিং' : 'Major Appliances',
        subtitle: lang === 'bn' ? 'বড় হোম অ্যাপ্লায়েন্স ও ওভেন' : 'AC, fridge, washer & ovens',
        image: '/src/assets/images/cat_major_appliances_1798905916669.jpg',
        to: '/category/major-home-appliances',
      },
      {
        id: 'patio-garden-outdoor',
        title: lang === 'bn' ? 'গার্ডেন ও ব্যালকনি' : 'Garden & Outdoor',
        subtitle: lang === 'bn' ? 'গাছ, টব, বীজ ও ব্যালকনি সাজসজ্জা' : 'Plants, planters & patio gear',
        image: '/src/assets/images/cat_garden_patio_1798905917240.jpg',
        to: '/category/patio-garden-outdoor',
      },
    ],
    [t, lang]
  );

  const [showBackToTop, setShowBackToTop] = useState(false);

  const homepageSeo = buildHomepageSeo();
  useSeoMetadata(homepageSeo);

  useEffect(() => {
    const onScroll = () => setShowBackToTop(window.scrollY > 680);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const handleCopyCoupon = (code: string) => {
    setAppliedCouponCode(code);
    if (navigator.clipboard) {
      navigator.clipboard.writeText(code).catch(() => undefined);
    }
    showToast(t.common.couponCopied.replace('{code}', code), 'success');
  };

  const activeSlide = heroSlides[0];
  const hasDemoItems = products.some((p) => p.isSampleData);

  // Ordered, scheduled, visible homepage sections
  const visibleSections = useMemo(
    () => resolveVisibleHomepageSections(merchandising.homepageSections, { now }),
    [merchandising.homepageSections, now]
  );

  // Precompute public non-empty collections for Explore Collections section
  const activePublicCollections = useMemo(() => {
    return merchandising.collections
      .filter((col) => isCollectionPubliclyVisible(col, now))
      .map((col) => {
        const pub = sanitizePublicCollection(col, now);
        if (!pub) return null;
        const items = resolveCollectionProducts(col, products, { now });
        return { collection: pub, products: items };
      })
      .filter((entry): entry is NonNullable<typeof entry> => Boolean(entry && entry.products.length > 0))
      .sort((a, b) => a.collection.displayOrder - b.collection.displayOrder);
  }, [merchandising.collections, products, now]);

  // Budget tiers that genuinely contain >= 1 real active product
  const populatedBudgetTiers = useMemo(() => {
    return [...merchandising.budgetThresholds]
      .filter((tier) => tier.enabled)
      .sort((a, b) => a.displayOrder - b.displayOrder)
      .map((tier) => ({
        tier,
        count: resolveBudgetTierProducts(tier, products).length,
      }))
      .filter((entry) => entry.count > 0);
  }, [merchandising.budgetThresholds, products]);

  // Exclusive deals: linked campaign products OR real deal-tagged discounted products
  const exclusiveDealsData = useMemo(() => {
    const cmp = merchandising.campaigns.find(
      (c) => c.slug === 'exclusive-deals' && isCampaignPubliclyActive(c, now)
    );
    const assigned = cmp
      ? resolveCampaignProducts(cmp, merchandising.collections, products, { now })
      : [];
    const fallback = products.filter(
      (p) => p.tags.includes('deal') && computeGenuineDiscount(p).hasDiscount
    );
    const items = assigned.length > 0 ? assigned : fallback;
    return { campaign: cmp, products: items };
  }, [merchandising.campaigns, merchandising.collections, products, now]);

  const featuredProducts = useMemo(
    () => products.filter((p) => p.tags.includes('featured')),
    [products]
  );

  const newArrivals = useMemo(
    () => getNewArrivalProducts(products, { now, limit: 8 }),
    [products, now]
  );

  const recentlyViewedProducts = useMemo(
    () =>
      recentlyViewedIds
        .map((id) => products.find((p) => p.id === id && !p.isArchived))
        .filter((p): p is NonNullable<typeof p> => Boolean(p))
        .slice(0, 4),
    [recentlyViewedIds, products]
  );

  const resolveLinkedCollectionProducts = (section: HomepageSectionConfig) => {
    if (section.productIds && section.productIds.length > 0) {
      const byId = new Map(products.map((p) => [p.id, p]));
      return section.productIds
        .map((id) => byId.get(id))
        .filter((p): p is NonNullable<typeof p> => Boolean(p))
        .slice(0, section.displayLimit);
    }
    if (section.collectionId) {
      const col = merchandising.collections.find(
        (c) =>
          (c.id === section.collectionId || c.slug === section.collectionId) &&
          isCollectionPubliclyVisible(c, now)
      );
      if (col) {
        return resolveCollectionProducts(col, products, { now, limit: section.displayLimit });
      }
    }
    return [];
  };

  const renderSection = (section: HomepageSectionConfig) => {
    const heading = lang === 'bn' && section.headingBn ? section.headingBn : section.heading;
    const subtitle = lang === 'bn' && section.subtitleBn ? section.subtitleBn : section.subtitle;
    const ctaLabel = lang === 'bn' && section.ctaLabelBn ? section.ctaLabelBn : section.ctaLabel;
    const ctaTo = section.ctaTo;

    switch (section.type) {
      case 'seasonal_hero':
        return (
          <section key={section.id} className="bg-bm-hero-stage border-b border-white/10">
            <div className="max-w-[1440px] mx-auto px-3 sm:px-4 lg:px-6 pt-3 sm:pt-4 pb-6">
              <HeroShowcaseMarquee
                eyebrow={activeSlide.eyebrow}
                headline={activeSlide.headline}
                subtitle={activeSlide.subtitle}
                primaryCtaLabel={activeSlide.ctaLabel}
                primaryCtaTo={activeSlide.ctaTo}
                secondaryCtaLabel={activeSlide.secondaryLabel}
                secondaryCtaTo={activeSlide.secondaryTo}
                items={heroMarqueeItems}
                lang={lang}
                onNavigate={navigate}
              />

              {/* Trust & Shopping Benefits Strip (Full COD — no free-delivery claim or online payment icons) */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mt-4">
                {[
                  {
                    icon: Banknote,
                    title: t.home.trustCodTitle,
                    desc: t.home.trustCodDesc,
                  },
                  {
                    icon: Truck,
                    title: t.home.trustDeliveryTitle,
                    desc:
                      lang === 'bn'
                        ? t.home.trustDeliveryDesc
                        : `Dhaka ${formatBDT(settings.deliveryChargeInsideDhaka)} · Outside ${formatBDT(settings.deliveryChargeOutsideDhaka)}`,
                  },
                  {
                    icon: RefreshCcw,
                    title:
                      lang === 'bn'
                        ? t.home.trustReturnTitle
                        : `${settings.defaultReturnDays}-Day Easy Return`,
                    desc: t.home.trustReturnDesc,
                  },
                  {
                    icon: ShieldCheck,
                    title: t.home.trustSupportTitle,
                    desc: t.home.trustSupportDesc,
                  },
                ].map(({ icon: Icon, title, desc }) => (
                  <div
                    key={title}
                    className="bg-white/[0.07] hover:bg-white/[0.11] backdrop-blur-sm border border-white/15 hover:border-[#FFD24C]/45 rounded-2xl p-3.5 flex items-start gap-3 transition-all"
                  >
                    <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#FFD24C]/25 to-[#FFA200]/15 text-[#FFD24C] border border-[#FFD24C]/25 flex items-center justify-center shrink-0">
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <h2 className="text-xs sm:text-sm font-bold text-white leading-tight">{title}</h2>
                      <p className="text-xs text-[#DCE6F2] mt-0.5 leading-snug">{desc}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </section>
        );

      case 'coupons_strip':
        if (settings.showCouponsOnHomepage !== true || coupons.length === 0) return null;
        return (
          <section
            key={section.id}
            className="max-w-[1440px] mx-auto px-3 sm:px-4 lg:px-6 pt-6"
            data-testid="homepage-coupons-section"
          >
            <div className="bg-white rounded-2xl border border-[#E2E8F0] p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 shadow-[0_4px_18px_rgba(7,22,46,0.05)]">
              <div className="flex items-center gap-3 shrink-0">
                <div className="w-10 h-10 rounded-xl bg-[#FFF1F2] text-[#E11D48] flex items-center justify-center shrink-0">
                  <Tag className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="font-display text-base font-extrabold text-[#0B192C]">
                    {t.home.couponsHeading}
                  </h2>
                  <p className="text-xs text-[#526277]">{t.home.couponsSubtitle}</p>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 flex-1 lg:max-w-2xl">
                {coupons.slice(0, section.displayLimit).map((coupon) => (
                  <button
                    key={coupon.code}
                    type="button"
                    onClick={() => handleCopyCoupon(coupon.code)}
                    className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border border-dashed border-[#F59E0B] bg-[#FFFBEB] hover:bg-[#FEF3C7] text-left transition-colors btn-press cursor-pointer"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-extrabold text-[#C81E3A] font-mono tracking-wide">
                        {coupon.code}
                      </p>
                      <p className="text-xs text-[#78350F] truncate">{coupon.badgeText}</p>
                    </div>
                    <Copy className="w-3.5 h-3.5 text-[#B45309] shrink-0" />
                  </button>
                ))}
              </div>
            </div>
          </section>
        );

      case 'exclusive_deals': {
        const dealItems = exclusiveDealsData.products.slice(0, section.displayLimit);
        if (dealItems.length === 0) return null;
        return (
          <RevealSection key={section.id} delayMs={35}>
            <section className="max-w-[1440px] mx-auto px-3 sm:px-4 lg:px-6 pt-8">
              <div className="flex items-end justify-between gap-4 mb-4">
                <div className="flex items-center gap-2.5">
                  <span className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-gradient-to-br from-[#E11D48] to-[#BE123C] text-white shadow-sm shrink-0">
                    <Flame className="w-4 h-4" />
                  </span>
                  <div>
                    <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[#0B192C] tracking-tight">
                      {heading}
                    </h2>
                    <p className="text-xs text-[#526277]">
                      {hasDemoItems ? t.common.manualStockNotice : subtitle}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => navigate(ctaTo || '/deals')}
                  className="text-xs sm:text-sm font-bold text-[#0B5FD7] hover:text-[#C81E3A] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {ctaLabel || (lang === 'bn' ? 'সব অফার দেখুন' : 'See all deals')} →
                </button>
              </div>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                {dealItems.map((product) => (
                  <ProductCard key={product.id} product={product} campaignBadge="Exclusive" />
                ))}
              </div>
            </section>
          </RevealSection>
        );
      }

      case 'festival_deals': {
        const cmp = merchandising.campaigns.find(
          (c) =>
            (c.id === section.campaignId || c.type === 'festival') &&
            isCampaignPubliclyActive(c, now)
        );
        if (!cmp) return null;
        const items = resolveCampaignProducts(cmp, merchandising.collections, products, {
          now,
          limit: section.displayLimit,
        });
        if (items.length === 0) return null;
        return (
          <RevealSection key={section.id} delayMs={35}>
            <section className="max-w-[1440px] mx-auto px-3 sm:px-4 lg:px-6 pt-8">
              <div className="flex items-end justify-between gap-4 mb-4">
                <div>
                  <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[#0B192C] tracking-tight">
                    {lang === 'bn' && cmp.nameBn ? cmp.nameBn : cmp.name}
                  </h2>
                  <p className="text-xs text-[#526277]">
                    {lang === 'bn' && cmp.descriptionBn ? cmp.descriptionBn : cmp.description}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => navigate(`/deals/${cmp.slug}`)}
                  className="text-xs sm:text-sm font-bold text-[#0B5FD7] hover:text-[#C81E3A] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {ctaLabel || (lang === 'bn' ? 'সব দেখুন' : 'View campaign')} →
                </button>
              </div>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                {items.map((product) => (
                  <ProductCard key={product.id} product={product} campaignBadge="Festival" />
                ))}
              </div>
            </section>
          </RevealSection>
        );
      }

      case 'shop_by_category':
        return (
          <RevealSection key={section.id}>
            <section className="max-w-[1440px] mx-auto px-3 sm:px-4 lg:px-6 pt-8">
              <div className="bg-white rounded-2xl border border-[#E2E8F0] p-5 sm:p-6 shadow-[0_4px_18px_rgba(7,22,46,0.05)]">
                <div className="flex items-end justify-between gap-4 mb-5">
                  <div>
                    <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[#0B192C] tracking-tight">
                      {t.home.deptHeading}
                    </h2>
                    <p className="text-xs sm:text-sm text-[#526277] mt-0.5">{t.home.deptSubtitle}</p>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <button
                      type="button"
                      onClick={() => navigate('/collections')}
                      className="hidden sm:inline text-xs sm:text-sm font-bold text-[#0B5FD7] hover:text-[#C81E3A] hover:underline whitespace-nowrap cursor-pointer"
                    >
                      {lang === 'bn' ? 'কালেকশন' : 'Collections'}
                    </button>
                    <button
                      type="button"
                      onClick={() => navigate('/categories')}
                      className="text-xs sm:text-sm font-bold text-[#0B5FD7] hover:text-[#C81E3A] hover:underline whitespace-nowrap cursor-pointer"
                    >
                      {t.home.seeAllDepts}
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 sm:gap-4">
                  {categoryTiles.map((cat) => (
                    <button
                      key={cat.slug}
                      type="button"
                      onClick={() => navigate(`/category/${cat.slug}`)}
                      className="group bg-[#F8FAFC] hover:bg-white rounded-xl border border-[#E2E8F0] hover:border-[#60A5FA]/80 overflow-hidden text-left transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_12px_28px_rgba(7,22,46,0.09)] btn-press cursor-pointer"
                    >
                      <div className="aspect-[4/3] bg-[#EEF2F7] overflow-hidden">
                        <CategoryVisual
                          slug={cat.slug}
                          title={cat.title}
                          imageUrl={cat.image}
                          className="w-full h-full"
                        />
                      </div>
                      <div className="p-3">
                        <h3 className="text-sm sm:text-[15px] font-bold text-[#0B192C] group-hover:text-[#0B5FD7] transition-colors">
                          {cat.title}
                        </h3>
                        <p className="text-xs text-[#526277] mt-0.5 truncate">{cat.subtitle}</p>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </section>
          </RevealSection>
        );

      case 'explore_collections': {
        const list = activePublicCollections.slice(0, section.displayLimit);
        if (list.length === 0) return null;
        return (
          <RevealSection key={section.id} delayMs={30}>
            <section className="max-w-[1440px] mx-auto px-3 sm:px-4 lg:px-6 pt-8">
              <div className="flex items-end justify-between gap-4 mb-4">
                <div className="flex items-center gap-2.5">
                  <span className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-gradient-to-br from-[#0A2247] to-[#1D4ED8] text-[#FFD24C] shadow-sm shrink-0">
                    <Layers className="w-4 h-4" />
                  </span>
                  <div>
                    <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[#0B192C] tracking-tight">
                      {heading}
                    </h2>
                    {subtitle && <p className="text-xs text-[#526277]">{subtitle}</p>}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => navigate('/collections')}
                  className="text-xs sm:text-sm font-bold text-[#0B5FD7] hover:text-[#C81E3A] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {ctaLabel || (lang === 'bn' ? 'সব কালেকশন' : 'Browse all')} →
                </button>
              </div>
              <div className="grid grid-cols-2 md:grid-cols-3 gap-3 sm:gap-4">
                {list.map(({ collection, products: items }) => {
                  const title = lang === 'bn' && collection.nameBn ? collection.nameBn : collection.name;
                  return (
                    <a
                      key={collection.id}
                      href={`/collections/${collection.slug}`}
                      onClick={(e) => {
                        e.preventDefault();
                        navigate(`/collections/${collection.slug}`);
                      }}
                      className="group bg-white dark:bg-[#111827] rounded-2xl border border-[#E2E8F0] dark:border-white/10 hover:border-[#60A5FA]/80 overflow-hidden shadow-[0_4px_16px_rgba(7,22,46,0.05)] hover:shadow-[0_14px_32px_rgba(7,22,46,0.1)] transition-all flex flex-col"
                    >
                      <CollectionIconBanner
                        slug={collection.slug}
                        name={collection.name}
                        collectionType={collection.type}
                        itemCount={items.length}
                        lang={lang}
                        compact
                      />
                      <div className="p-3 sm:p-4">
                        <h3 className="font-display text-sm sm:text-base font-extrabold text-[#0B192C] dark:text-[#F1F5F9] group-hover:text-[#0B5FD7] dark:group-hover:text-[#60A5FA] transition-colors truncate">
                          {title}
                        </h3>
                        <p className="text-[11px] text-[#526277] dark:text-[#94A3B8] line-clamp-1 mt-0.5">
                          {lang === 'bn' && collection.shortDescriptionBn
                            ? collection.shortDescriptionBn
                            : collection.shortDescription}
                        </p>
                      </div>
                    </a>
                  );
                })}
              </div>
            </section>
          </RevealSection>
        );
      }

      case 'budget_picks': {
        if (populatedBudgetTiers.length === 0) return null;
        return (
          <RevealSection key={section.id} delayMs={25}>
            <section className="max-w-[1440px] mx-auto px-3 sm:px-4 lg:px-6 pt-6">
              <div className="bg-white rounded-2xl border border-[#E2E8F0] p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-3.5 shadow-[0_4px_18px_rgba(7,22,46,0.05)]">
                <div className="shrink-0">
                  <h2 className="font-display text-base sm:text-lg font-extrabold text-[#0B192C]">
                    {heading}
                  </h2>
                  <p className="text-xs text-[#526277]">
                    {subtitle ||
                      (lang === 'bn'
                        ? 'আসল বিক্রয় মূল্য অনুযায়ী ফিল্টার করা। ডেলিভারি চার্জ আলাদা।'
                        : 'Filtered by actual selling price. Delivery charge calculated separately.')}
                  </p>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 sm:gap-2.5 flex-1 md:max-w-2xl">
                  {populatedBudgetTiers.slice(0, section.displayLimit).map(({ tier, count }) => (
                    <button
                      key={tier.id}
                      type="button"
                      onClick={() => navigate(`/search?max=${tier.maxPrice}`)}
                      className="px-3 py-2.5 rounded-xl bg-[#F8FAFC] hover:bg-[#EFF6FF] border border-[#E2E8F0] hover:border-[#60A5FA] text-left transition-all btn-press cursor-pointer"
                    >
                      <span className="block text-xs sm:text-[13px] font-extrabold text-[#0B192C] tabular-nums whitespace-nowrap">
                        {lang === 'bn' ? tier.labelBn : tier.label}
                      </span>
                      <span className="block text-[10.5px] text-[#526277] truncate mt-0.5 tabular-nums">
                        {lang === 'bn' ? `${count}টি পণ্য` : `${count} ${count === 1 ? 'item' : 'items'}`}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </section>
          </RevealSection>
        );
      }

      case 'existing_featured_products':
        return (
          <section key={section.id} className="max-w-[1440px] mx-auto px-3 sm:px-4 lg:px-6 pt-10">
            <div className="flex items-end justify-between gap-4 mb-4">
              <div>
                <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[#0B192C] tracking-tight">
                  {t.home.featuredHeading}
                </h2>
                <p className="text-xs text-[#526277] mt-0.5">{t.home.featuredSubtitle}</p>
              </div>
              <button
                type="button"
                onClick={() => navigate(ctaTo || '/search?tag=featured')}
                className="text-xs sm:text-sm font-bold text-[#0B5FD7] hover:text-[#C81E3A] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                {t.home.viewAll}
              </button>
            </div>

            {catalogLoading ? (
              <div
                className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4"
                aria-busy="true"
                aria-label="Loading products"
              >
                {Array.from({ length: 4 }).map((_, i) => (
                  <ProductCardSkeleton key={i} />
                ))}
              </div>
            ) : featuredProducts.length === 0 ? (
              <div className="bg-white rounded-2xl border border-[#E2E8F0] p-6 sm:p-8 text-center space-y-3 shadow-sm">
                <h3 className="font-display text-lg font-extrabold text-[#0B192C]">
                  {lang === 'bn'
                    ? 'পণ্য তালিকা এই মুহূর্তে লোড হচ্ছে না'
                    : 'Products are temporarily unavailable'}
                </h3>
                <p className="text-xs sm:text-sm text-[#526277] max-w-xl mx-auto leading-relaxed">
                  {lang === 'bn'
                    ? 'অনুগ্রহ করে কিছুক্ষণ পর আবার চেষ্টা করুন অথবা অর্ডার ও সহায়তার জন্য সরাসরি WhatsApp-এ যোগাযোগ করুন।'
                    : 'Please try again in a moment, or reach out on WhatsApp for product info and quick orders.'}
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => void refreshCatalog()}
                    className="h-9 px-4 rounded-lg btn-bm-gold text-xs font-extrabold btn-press cursor-pointer"
                  >
                    {lang === 'bn' ? 'আবার চেষ্টা করুন' : 'Retry'}
                  </button>
                  <a
                    href={buildWhatsAppUrl()}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="h-9 px-4 rounded-lg bg-[#25D366] hover:bg-[#1EBE5D] text-white text-xs font-bold inline-flex items-center gap-1.5"
                  >
                    <SocialIcon id="whatsapp" className="w-3.5 h-3.5" />
                    <span>{t.nav.whatsappHelp}</span>
                  </a>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                {featuredProducts.slice(0, section.displayLimit).map((product) => (
                  <ProductCard key={product.id} product={product} />
                ))}
              </div>
            )}
          </section>
        );

      case 'new_arrivals': {
        const items = newArrivals.slice(0, section.displayLimit);
        if (items.length === 0) return null;
        return (
          <RevealSection key={section.id} delayMs={35}>
            <section className="max-w-[1440px] mx-auto px-3 sm:px-4 lg:px-6 pt-10">
              <div className="flex items-end justify-between gap-4 mb-4">
                <div>
                  <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[#0B192C] tracking-tight">
                    {heading}
                  </h2>
                  {subtitle && <p className="text-xs text-[#526277] mt-0.5">{subtitle}</p>}
                </div>
                <button
                  type="button"
                  onClick={() => navigate('/search?tag=new')}
                  className="text-xs sm:text-sm font-bold text-[#0B5FD7] hover:text-[#C81E3A] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {ctaLabel || t.nav.newArrivals} →
                </button>
              </div>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                {items.map((product) => (
                  <ProductCard key={product.id} product={product} showNewBadge />
                ))}
              </div>
            </section>
          </RevealSection>
        );
      }

      case 'trending_now':
      case 'everyday_essentials':
      case 'smart_finds':
      case 'editors_picks': {
        let items = resolveLinkedCollectionProducts(section);
        if (items.length === 0 && section.type === 'trending_now' && merchandising.curatedTrendingIds.length > 0) {
          const byId = new Map(products.map((p) => [p.id, p]));
          items = merchandising.curatedTrendingIds
            .map((id) => byId.get(id))
            .filter((p): p is NonNullable<typeof p> => Boolean(p))
            .slice(0, section.displayLimit);
        }
        if (items.length === 0 && section.type === 'editors_picks' && merchandising.curatedEditorsPickIds.length > 0) {
          const byId = new Map(products.map((p) => [p.id, p]));
          items = merchandising.curatedEditorsPickIds
            .map((id) => byId.get(id))
            .filter((p): p is NonNullable<typeof p> => Boolean(p))
            .slice(0, section.displayLimit);
        }
        if (items.length === 0) return null;
        return (
          <RevealSection key={section.id} delayMs={35}>
            <section className="max-w-[1440px] mx-auto px-3 sm:px-4 lg:px-6 pt-10">
              <div className="flex items-end justify-between gap-4 mb-4">
                <div>
                  <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[#0B192C] tracking-tight">
                    {heading}
                  </h2>
                  {subtitle && <p className="text-xs text-[#526277] mt-0.5">{subtitle}</p>}
                </div>
                {ctaTo && (
                  <button
                    type="button"
                    onClick={() => navigate(ctaTo)}
                    className="text-xs sm:text-sm font-bold text-[#0B5FD7] hover:text-[#C81E3A] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {ctaLabel || (lang === 'bn' ? 'সব দেখুন' : 'View all')} →
                  </button>
                )}
              </div>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                {items.map((product) => (
                  <ProductCard key={product.id} product={product} />
                ))}
              </div>
            </section>
          </RevealSection>
        );
      }

      case 'verified_best_sellers': {
        // Strictly honest: never fabricates best-seller rankings without verified sales signals
        const verified = getVerifiedBestSellers(products, [], section.displayLimit);
        const manualBest = resolveLinkedCollectionProducts(section);
        const items = verified.length > 0 ? verified : manualBest;
        if (items.length === 0) return null;
        return (
          <RevealSection key={section.id} delayMs={35}>
            <section className="max-w-[1440px] mx-auto px-3 sm:px-4 lg:px-6 pt-10">
              <div className="flex items-end justify-between gap-4 mb-4">
                <div>
                  <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[#0B192C] tracking-tight">
                    {heading}
                  </h2>
                  {subtitle && <p className="text-xs text-[#526277] mt-0.5">{subtitle}</p>}
                </div>
              </div>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                {items.map((product) => (
                  <ProductCard key={product.id} product={product} />
                ))}
              </div>
            </section>
          </RevealSection>
        );
      }

      case 'blog_preview':
        if (settings.showBlogOnHomepage === false || blogPosts.length === 0) return null;
        return (
          <section key={section.id} className="max-w-[1440px] mx-auto px-3 sm:px-4 lg:px-6 pt-10">
            <div className="flex items-end justify-between gap-4 mb-4">
              <div className="flex items-center gap-2.5">
                <span className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-gradient-to-br from-[#0A2247] to-[#0B5FD7] text-white shadow-sm shrink-0">
                  <Newspaper className="w-4 h-4" />
                </span>
                <div>
                  <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[#0B192C] tracking-tight">
                    {t.home.blogHeading}
                  </h2>
                  <p className="text-xs text-[#526277]">{t.home.blogSubtitle}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => navigate('/blog')}
                className="text-xs sm:text-sm font-bold text-[#0B5FD7] hover:text-[#C81E3A] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                {t.home.viewAllArticles}
              </button>
            </div>
            {(() => {
              const visiblePosts = blogPosts.slice(0, section.displayLimit);
              const gridCls =
                visiblePosts.length === 1
                  ? 'grid grid-cols-1 max-w-2xl gap-4'
                  : visiblePosts.length === 2
                    ? 'grid grid-cols-1 md:grid-cols-2 gap-4'
                    : 'grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4';
              return (
                <div className={gridCls}>
                  {visiblePosts.map((post) => (
                <button
                  key={post.id}
                  type="button"
                  onClick={() => navigate(`/blog/${post.slug}`)}
                  className="group bg-white rounded-2xl border border-[#E2E8F0] hover:border-[#60A5FA]/80 overflow-hidden shadow-[0_4px_16px_rgba(7,22,46,0.05)] hover:shadow-[0_14px_32px_rgba(7,22,46,0.1)] transition-all text-left flex flex-col cursor-pointer"
                >
                  {post.coverImageUrl && (
                    <div className="aspect-[16/9] bg-[#EEF2F7] overflow-hidden">
                      <img
                        src={post.coverImageUrl}
                        alt={post.title}
                        width={480}
                        height={270}
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                    </div>
                  )}
                  <div className="p-4 sm:p-5 flex-1 flex flex-col gap-1.5">
                    <span className="text-[11px] font-bold text-[#0B5FD7] uppercase tracking-wide">
                      {post.category}
                    </span>
                    <h3 className="font-display text-base font-extrabold text-[#0B192C] group-hover:text-[#0B5FD7] line-clamp-2 transition-colors">
                      {post.title}
                    </h3>
                    <p className="text-xs text-[#526277] line-clamp-2 flex-1">{post.excerpt}</p>
                  </div>
                </button>
              ))}
                </div>
              );
            })()}
          </section>
        );

      case 'recently_viewed':
        if (recentlyViewedProducts.length === 0) return null;
        return (
          <RevealSection key={section.id}>
            <section className="max-w-[1440px] mx-auto px-3 sm:px-4 lg:px-6 pt-10">
              <div className="flex items-end justify-between gap-4 mb-4">
                <div>
                  <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[#0B192C] tracking-tight">
                    {t.pdp.recentlyViewed}
                  </h2>
                  <p className="text-xs text-[#526277] mt-0.5">
                    {lang === 'bn'
                      ? 'আপনি সম্প্রতি যে পণ্যগুলো দেখেছেন সেখানে দ্রুত ফিরে যান।'
                      : 'Quickly pick up right where you left off.'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => navigate('/search')}
                  className="text-xs sm:text-sm font-bold text-[#0B5FD7] hover:text-[#C81E3A] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {t.home.viewAll}
                </button>
              </div>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                {recentlyViewedProducts.map((product) => (
                  <ProductCard key={product.id} product={product} />
                ))}
              </div>
            </section>
          </RevealSection>
        );

      case 'seo_overview':
        return (
          <section key={section.id} className="max-w-[1440px] mx-auto px-3 sm:px-4 lg:px-6 pt-10">
            <div className="bg-white rounded-2xl border border-[#E2E8F0] p-5 sm:p-7 space-y-3 shadow-[0_4px_18px_rgba(7,22,46,0.04)]">
              <h2 className="font-display text-lg sm:text-xl font-extrabold text-[#0B192C] tracking-tight">
                {lang === 'bn'
                  ? 'বাংলাদেশে নির্ভরযোগ্য অনলাইন শপিং — বাজারমার্ট বিডি'
                  : 'Online Shopping in Bangladesh with Cash on Delivery'}
              </h2>
              <p className="text-sm text-[#334155] leading-relaxed max-w-4xl">
                {lang === 'bn'
                  ? 'BazarMart BD-তে দৈনন্দিন প্রয়োজনীয় পণ্য, ইলেকট্রনিক্স, ফ্যাশন, ঘড়ি, বিউটি ও হোম লিভিং পণ্য ক্যাশ অন ডেলিভারিতে অর্ডার করুন। ঢাকা ও সারা বাংলাদেশে ডেলিভারি সুবিধা এবং সরাসরি কাস্টমার সাপোর্ট।'
                  : 'BazarMart BD connects shoppers across Bangladesh with electronics, fashion, watches, beauty, and everyday lifestyle essentials. Browse available products with transparent pricing and convenient Cash on Delivery.'}
              </p>
              <nav aria-label="Explore store sections" className="flex flex-wrap gap-x-4 gap-y-2 text-xs sm:text-sm font-semibold pt-1">
                {[
                  { label: lang === 'bn' ? 'কালেকশনসমূহ' : 'Collections', to: '/collections' },
                  { label: lang === 'bn' ? 'অফার ও ডিলস' : 'Deals & Offers', to: '/deals' },
                  { label: t.nav.allCategories, to: '/categories' },
                  { label: lang === 'bn' ? 'আমাদের সম্পর্কে' : 'About BazarMart BD', to: '/about' },
                  { label: lang === 'bn' ? 'ডেলিভারি তথ্য' : 'Shipping Policy', to: '/shipping-policy' },
                  { label: lang === 'bn' ? 'রিটার্ন নীতিমালা' : 'Return Policy', to: '/return-policy' },
                  { label: lang === 'bn' ? 'সাধারণ প্রশ্ন' : 'FAQ', to: '/faq' },
                  { label: lang === 'bn' ? 'যোগাযোগ' : 'Contact Us', to: '/contact' },
                ].map((link) => (
                  <a
                    key={link.to}
                    href={link.to}
                    onClick={(e) => {
                      e.preventDefault();
                      navigate(link.to);
                    }}
                    className="text-[#0B5FD7] hover:text-[#C81E3A] hover:underline"
                  >
                    {link.label}
                  </a>
                ))}
              </nav>
            </div>
          </section>
        );

      case 'customer_support':
        return (
          <RevealSection key={section.id}>
            <section className="max-w-[1440px] mx-auto px-3 sm:px-4 lg:px-6 pt-10">
              <div className="bg-white rounded-2xl border border-[#E2E8F0] p-6 sm:p-8 lg:p-10 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center shadow-[0_6px_22px_rgba(7,22,46,0.06)]">
                <div className="lg:col-span-7 space-y-2.5">
                  <div className="inline-flex items-center gap-2 text-xs font-bold text-[#0B5FD7] uppercase tracking-wide">
                    <Headphones className="w-4 h-4" />
                    <span>{t.home.supportBadge}</span>
                  </div>
                  <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[#0B192C] tracking-tight">
                    {t.home.supportHeading}
                  </h2>
                  <p className="text-sm text-[#334155] leading-relaxed max-w-2xl">
                    {t.home.supportDesc}
                  </p>
                </div>
                <div className="lg:col-span-5 flex flex-wrap lg:justify-end gap-2.5">
                  <a
                    href={buildWhatsAppUrl()}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="h-11 px-5 rounded-xl bg-[#25D366] hover:bg-[#1EBE5D] text-white text-sm font-bold inline-flex items-center gap-2 shadow-sm transition-all whitespace-nowrap btn-press"
                  >
                    <SocialIcon id="whatsapp" className="w-4 h-4" />
                    <span>{t.home.whatsappSupportBtn}</span>
                  </a>
                  <a
                    href={SITE_CONFIG.contact.phoneHref}
                    className="h-11 px-5 rounded-xl btn-bm-cobalt text-sm font-bold inline-flex items-center gap-2 transition-all whitespace-nowrap btn-press"
                  >
                    <Phone className="w-4 h-4" />
                    <span>{t.home.callNowBtn}</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => navigate('/track-order')}
                    className="h-11 px-5 rounded-xl border border-[#CBD5E1] hover:border-[#0B5FD7] hover:bg-[#EFF6FF] text-[#07162E] text-sm font-bold transition-all whitespace-nowrap btn-press cursor-pointer"
                  >
                    {t.nav.trackOrder}
                  </button>
                </div>
              </div>
            </section>
          </RevealSection>
        );

      default:
        return null;
    }
  };

  return (
    <main className="pb-12">
      {catalogError && (
        <section className="max-w-[1440px] mx-auto px-3 sm:px-4 lg:px-6 pt-4">
          <div className="bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-500/35 rounded-xl px-4 py-3.5 flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs sm:text-sm font-medium text-amber-900 dark:text-amber-200">
              {catalogError === 'QUOTA_EXCEEDED'
                ? lang === 'bn'
                  ? 'এই মুহূর্তে পণ্যের লাইভ ক্যাটালগ সাময়িকভাবে ব্যস্ত আছে। কিছুক্ষণ পর আবার চেষ্টা করুন।'
                  : 'Live catalog is temporarily busy due to high traffic. Please try again shortly.'
                : lang === 'bn'
                ? 'পণ্য তালিকা লোড করতে সমস্যা হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।'
                : 'Unable to refresh the catalog right now. Please try again.'}
            </p>
            <button
              type="button"
              onClick={() => void refreshCatalog({ force: true })}
              className="px-4 py-2 rounded-lg btn-bm-gold text-xs font-extrabold btn-press cursor-pointer shrink-0"
            >
              {t.common.retry}
            </button>
          </div>
        </section>
      )}

      <div className="max-w-[1440px] mx-auto px-3 sm:px-4 lg:px-6 pt-4">
        <FlashSaleBanner />
      </div>

      {visibleSections.map((section) => renderSection(section))}

      <div className="max-w-[1440px] mx-auto px-3 sm:px-4 lg:px-6 pt-8">
        <RecentlyViewedSection />
      </div>

      {showBackToTop && (
        <div className="max-w-[1440px] mx-auto px-3 sm:px-4 lg:px-6 pt-8 flex justify-end">
          <button
            type="button"
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg bg-white border border-[#CBD5E1] hover:border-[#0B5FD7] hover:bg-[#EFF6FF] text-xs font-bold text-[#07162E] shadow-sm transition-colors cursor-pointer"
          >
            <ArrowUp className="w-3.5 h-3.5" />
            <span>{lang === 'bn' ? 'উপরে যান' : 'Back to top'}</span>
          </button>
        </div>
      )}
    </main>
  );
};
