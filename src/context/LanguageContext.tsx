import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

export type Lang = 'en' | 'bn';

const STORAGE_LANG = 'bazarmart_lang_v2';

export interface Translations {
  langToggleLabel: string;
  nav: {
    home: string;
    allCategories: string;
    todaysDeals: string;
    bestSellers: string;
    newArrivals: string;
    ebooks: string;
    blogUpdates: string;
    trackOrder: string;
    customerSupport: string;
    deliverTo: string;
    helloSignIn: string;
    account: string;
    wishlist: string;
    cart: string;
    searchPlaceholder: string;
    all: string;
    whatsappHelp: string;
    openMenu: string;
    browseTitle: string;
    signIn: string;
    shopSection: string;
    topDepartments: string;
    helpSettings: string;
    myAccount: string;
    myOrders: string;
    myWishlist: string;
    createAccount: string;
    signOut: string;
    language: string;
  };
  home: {
    announcementDefault: string;
    heroSlide1Badge: string;
    heroSlide1Title: string;
    heroSlide1Desc: string;
    heroSlide1Cta: string;
    heroSlide2Badge: string;
    heroSlide2Title: string;
    heroSlide2Desc: string;
    heroSlide2Cta: string;
    heroSlide3Badge: string;
    heroSlide3Title: string;
    heroSlide3Desc: string;
    heroSlide3Cta: string;
    trustCodTitle: string;
    trustCodDesc: string;
    trustDeliveryTitle: string;
    trustDeliveryDesc: string;
    trustReturnTitle: string;
    trustReturnDesc: string;
    trustSupportTitle: string;
    trustSupportDesc: string;
    deptHeading: string;
    deptSubtitle: string;
    seeAllDepts: string;
    deptMens: string;
    deptMensSub: string;
    deptWomens: string;
    deptWomensSub: string;
    deptElectronics: string;
    deptElectronicsSub: string;
    deptWatches: string;
    deptWatchesSub: string;
    deptHome: string;
    deptHomeSub: string;
    deptEbooks: string;
    deptEbooksSub: string;
    featuredHeading: string;
    featuredSubtitle: string;
    viewAll: string;
    blogHeading: string;
    blogSubtitle: string;
    viewAllArticles: string;
    readArticle: string;
    couponsHeading: string;
    couponsSubtitle: string;
    supportBadge: string;
    supportHeading: string;
    supportDesc: string;
    whatsappSupportBtn: string;
    callNowBtn: string;
  };
  auth: {
    welcomeTitle: string;
    welcomeDesc: string;
    featDistricts: string;
    featAddress: string;
    featSecure: string;
    needHelp: string;
    callAnytime: string;
    backToStore: string;
    signInTitle: string;
    signUpTitle: string;
    signInSub: string;
    signUpSub: string;
    signInTab: string;
    createAccountTab: string;
    continueWithGoogle: string;
    signingInGoogle: string;
    orEmail: string;
    fullName: string;
    mobile: string;
    email: string;
    password: string;
    minChars: string;
    enterPassword: string;
    signInSubmit: string;
    createSubmit: string;
    pleaseWait: string;
    guestPrompt: string;
    continueAsGuest: string;
    googleConnectedBadge: string;
    savedAddresses: string;
    addNew: string;
    cancel: string;
    saveAddress: string;
    noAddresses: string;
    orderHistory: string;
    loadingOrders: string;
    noOrders: string;
    noOrdersGoogleNote: string;
    startShopping: string;
    trackOrderBtn: string;
    updatePhonePlaceholder: string;
    savePhone: string;
    phoneUpdated: string;
    signOut: string;
    forgotPassword: string;
    resetTitle: string;
    resetDesc: string;
    sendResetLink: string;
    sendingReset: string;
    backToSignIn: string;
    verifyEmailTitle: string;
    verifyEmailDesc: string;
    resendVerification: string;
  };
  product: {
    addToCart: string;
    details: string;
    buyNow: string;
    cashOnDelivery: string;
    inStock: string;
    outOfStock: string;
    saveAmount: string;
  };
  blog: {
    badge: string;
    heroTitle: string;
    heroSubtitle: string;
    searchPlaceholder: string;
    all: string;
    featured: string;
    readFull: string;
    noPosts: string;
    backToBlog: string;
    shareWhatsapp: string;
    copyLink: string;
    relatedTitle: string;
  };
  footer: {
    customerService: string;
    shopDepartments: string;
    connectWithUs: string;
    businessHours: string;
    backToTop: string;
    directCall: string;
    whatsappCare: string;
    emailSupport: string;
    contactUs: string;
    trackYourOrder: string;
    faq: string;
    shippingPolicy: string;
    returnPolicy: string;
    privacyPolicy: string;
    terms: string;
    cookiePolicy: string;
    aboutUs: string;
    allProducts: string;
    description: string;
    rightsReserved: string;
  };
}

const TRANSLATIONS: Record<Lang, Translations> = {
  en: {
    langToggleLabel: 'বাংলা',
    nav: {
      home: 'Home',
      allCategories: 'All Categories',
      todaysDeals: "Today's Deals",
      bestSellers: 'Best Sellers',
      newArrivals: 'New Arrivals',
      ebooks: 'eBooks',
      blogUpdates: 'Blog & Updates',
      trackOrder: 'Track Order',
      customerSupport: 'Customer Support',
      deliverTo: 'Deliver to',
      helloSignIn: 'Hello, sign in',
      account: 'Account',
      wishlist: 'Wishlist',
      cart: 'Cart',
      searchPlaceholder: 'Search products, brands and categories...',
      all: 'All',
      whatsappHelp: 'WhatsApp Help',
      openMenu: 'Open BazarMart BD navigation menu',
      browseTitle: 'Browse',
      signIn: 'Sign in',
      shopSection: 'Shop',
      topDepartments: 'Top Departments',
      helpSettings: 'Help & Settings',
      myAccount: 'My Account',
      myOrders: 'My Orders',
      myWishlist: 'My Wishlist',
      createAccount: 'Create Account',
      signOut: 'Sign Out',
      language: 'Language',
    },
    home: {
      announcementDefault:
        'Cash on Delivery across Bangladesh · Delivery rates shown at checkout (pending confirmation)',
      heroSlide1Badge: 'Fashion & Apparel · Everyday Essentials',
      heroSlide1Title: 'Refined style built for Bangladesh.',
      heroSlide1Desc:
        'Discover breathable linen shirts, tailored trousers, and cotton-silk scarves designed for warm-weather comfort and effortless layering.',
      heroSlide1Cta: 'Shop Fashion',
      heroSlide2Badge: 'Electronics & Audio · Daily Tech',
      heroSlide2Title: 'Sound & charging without the clutter.',
      heroSlide2Desc:
        'Explore wireless headphones, matte earbuds, and fast-charging mobile accessories selected for reliable everyday performance.',
      heroSlide2Cta: 'Shop Audio & Tech',
      heroSlide3Badge: 'Watches & Home · Curated Living',
      heroSlide3Title: 'Details that elevate every space.',
      heroSlide3Desc:
        'From brushed-steel chronographs to stoneware mugs and walnut desk trays, find thoughtful upgrades delivered to your doorstep.',
      heroSlide3Cta: 'Explore Living',
      trustCodTitle: 'Cash on Delivery',
      trustCodDesc: 'Pay when your parcel arrives at your door.',
      trustDeliveryTitle: 'Nationwide Delivery',
      trustDeliveryDesc: 'Rates shown at checkout (pending confirmation)',
      trustReturnTitle: '7-Day Easy Return',
      trustReturnDesc: 'Clear review terms for damaged or wrong items.',
      trustSupportTitle: 'Direct WhatsApp Support',
      trustSupportDesc: 'Fast order help — always open for customers.',
      deptHeading: 'Shop by Department',
      deptSubtitle: 'Explore popular categories tailored for everyday living across Bangladesh.',
      seeAllDepts: 'See all departments →',
      deptMens: "Men's Fashion",
      deptMensSub: 'Tailored linen & cotton',
      deptWomens: "Women's Fashion",
      deptWomensSub: 'Scarves & everyday tunics',
      deptElectronics: 'Electronics & Audio',
      deptElectronicsSub: 'Wireless headphones & kits',
      deptWatches: 'Watches & Accessories',
      deptWatchesSub: 'Chronographs & leather goods',
      deptHome: 'Home & Kitchen',
      deptHomeSub: 'Ceramics, trays & tumblers',
      deptEbooks: 'Lifestyle Products',
      deptEbooksSub: 'Curated everyday essentials',
      featuredHeading: 'Featured Products',
      featuredSubtitle: 'Handpicked essentials across watches, wireless audio, fashion, and home.',
      viewAll: 'View all →',
      blogHeading: 'Blog & Latest Updates',
      blogSubtitle: 'Guides, product news, and helpful tips from BazarMart BD.',
      viewAllArticles: 'View all articles →',
      readArticle: 'Read article →',
      couponsHeading: 'Exclusive Discount Coupons',
      couponsSubtitle: 'Apply these codes at checkout for instant savings on your order.',
      supportBadge: 'BazarMart BD Support · Always Open',
      supportHeading: 'Questions about a product, size, or delivery?',
      supportDesc:
        'Connect with our customer care team directly on WhatsApp for quick product advice, call us anytime, or track your order status with your order number and mobile number.',
      whatsappSupportBtn: 'WhatsApp Support',
      callNowBtn: 'Call Now',
    },
    auth: {
      welcomeTitle: 'Welcome to your BazarMart BD account.',
      welcomeDesc:
        'Faster Cash on Delivery checkout, saved Bangladesh delivery addresses synced securely with Firebase, and instant order tracking.',
      featDistricts: 'Delivery across all 64 districts',
      featAddress: 'Cloud-synced Home & Office addresses',
      featSecure: 'Protected by Firebase Google Sign-In',
      needHelp: 'Need help signing in?',
      callAnytime: 'anytime.',
      backToStore: 'Back to store',
      signInTitle: 'Sign in to your account',
      signUpTitle: 'Create your free account',
      signInSub: 'Access your orders and cloud-saved addresses.',
      signUpSub: 'Shop faster across Bangladesh with Cash on Delivery.',
      signInTab: 'Sign In',
      createAccountTab: 'Create Account',
      continueWithGoogle: 'Continue with Google',
      signingInGoogle: 'Connecting to Google...',
      orEmail: 'or continue with email',
      fullName: 'Full Name',
      mobile: 'Mobile',
      email: 'Email Address',
      password: 'Password',
      minChars: 'Minimum 6 characters',
      enterPassword: 'Enter your password',
      signInSubmit: 'Sign In',
      createSubmit: 'Create BazarMart BD Account',
      pleaseWait: 'Please wait...',
      guestPrompt: 'Prefer faster ordering?',
      continueAsGuest: 'Continue as guest',
      googleConnectedBadge: 'Verified via Google',
      savedAddresses: 'Saved Addresses',
      addNew: 'Add New',
      cancel: 'Cancel',
      saveAddress: 'Save Address',
      noAddresses: 'No saved addresses yet.',
      orderHistory: 'Order History',
      loadingOrders: 'Loading orders...',
      noOrders: 'You have not placed any orders with this account yet.',
      noOrdersGoogleNote: 'Placed a guest Cash on Delivery order? Track it anytime with your order number and mobile.',
      startShopping: 'Start Shopping',
      trackOrderBtn: 'Track an Order',
      updatePhonePlaceholder: 'Add BD mobile (017XXXXXXXX)',
      savePhone: 'Save Mobile',
      phoneUpdated: 'Mobile number updated.',
      signOut: 'Sign Out',
      forgotPassword: 'Forgot password?',
      resetTitle: 'Reset your password',
      resetDesc: 'Enter the email associated with your Firebase account to receive a password reset link.',
      sendResetLink: 'Send Reset Link',
      sendingReset: 'Sending link...',
      backToSignIn: 'Back to sign in',
      verifyEmailTitle: 'Email verification recommended',
      verifyEmailDesc: 'Please verify your email address to keep your account recovery up to date.',
      resendVerification: 'Resend verification email',
    },
    product: {
      addToCart: 'Add to Cart',
      details: 'Details',
      buyNow: 'Buy Now',
      cashOnDelivery: 'Cash on Delivery',
      inStock: 'In stock',
      outOfStock: 'Out of stock',
      saveAmount: 'You save',
    },
    blog: {
      badge: 'Blog & Updates',
      heroTitle: 'News, guides & stories from BazarMart BD',
      heroSubtitle: 'Product updates, buying guides, and helpful shopping tips across Bangladesh.',
      searchPlaceholder: 'Search articles...',
      all: 'All',
      featured: 'Featured',
      readFull: 'Read full article →',
      noPosts: 'No articles matched your filter yet.',
      backToBlog: 'Back to Blog & Updates',
      shareWhatsapp: 'Share on WhatsApp',
      copyLink: 'Copy Link',
      relatedTitle: 'More from BazarMart BD',
    },
    footer: {
      customerService: 'Customer Service',
      shopDepartments: 'Shop Departments',
      connectWithUs: 'Connect With Us',
      businessHours: 'Business Hours',
      backToTop: 'Back to top',
      directCall: 'Direct Call',
      whatsappCare: 'WhatsApp Customer Care',
      emailSupport: 'Email Support',
      contactUs: 'Contact Us',
      trackYourOrder: 'Track Your Order',
      faq: 'Frequently Asked Questions',
      shippingPolicy: 'Shipping & Delivery',
      returnPolicy: 'Return & Refund Policy',
      privacyPolicy: 'Privacy Policy',
      terms: 'Terms & Conditions',
      cookiePolicy: 'Cookie Policy',
      aboutUs: 'About Us',
      allProducts: 'All Products',
      description:
        'Your trusted online shopping destination in Bangladesh for fashion, electronics, beauty, watches, and home essentials with nationwide Cash on Delivery.',
      rightsReserved: 'All Rights Reserved.',
    },
  },
  bn: {
    langToggleLabel: 'EN',
    nav: {
      home: 'হোম',
      allCategories: 'সকল ক্যাটাগরি',
      todaysDeals: 'আজকের অফার',
      bestSellers: 'সেরা বিক্রিত',
      newArrivals: 'নতুন কালেকশন',
      ebooks: 'ই-বুক',
      blogUpdates: 'ব্লগ ও আপডেটস',
      trackOrder: 'অর্ডার ট্র্যাক',
      customerSupport: 'কাস্টমার সাপোর্ট',
      deliverTo: 'ডেলিভারি স্থান',
      helloSignIn: 'হ্যালো, লগইন করুন',
      account: 'অ্যাকাউন্ট',
      wishlist: 'উইশলিস্ট',
      cart: 'কার্ট',
      searchPlaceholder: 'প্রোডাক্ট, ব্র্যান্ড বা ক্যাটাগরি খুঁজুন...',
      all: 'সব',
      whatsappHelp: 'হোয়াটসঅ্যাপ সাপোর্ট',
      openMenu: 'BazarMart BD মেনু খুলুন',
      browseTitle: 'ব্রাউজ করুন',
      signIn: 'লগইন',
      shopSection: 'কেনাকাটা',
      topDepartments: 'জনপ্রিয় বিভাগসমূহ',
      helpSettings: 'সাপোর্ট ও সেটিংস',
      myAccount: 'আমার অ্যাকাউন্ট',
      myOrders: 'আমার অর্ডারসমূহ',
      myWishlist: 'আমার উইশলিস্ট',
      createAccount: 'নতুন অ্যাকাউন্ট',
      signOut: 'লগআউট',
      language: 'ভাষা',
    },
    home: {
      announcementDefault:
        'সারা বাংলাদেশে ক্যাশ অন ডেলিভারি · চেকআউটে ডেলিভারি চার্জ দেখুন (চূড়ান্ত নিশ্চিতকরণ সাপেক্ষে)',
      heroSlide1Badge: 'ফ্যাশন ও পোশাক · প্রতিদিনের পছন্দ',
      heroSlide1Title: 'বাংলাদেশের জন্য পরিশীলিত স্টাইল।',
      heroSlide1Desc:
        'গরমে আরামদায়ক লিনেন শার্ট, টেইলর্ড ট্রাউজার এবং কটন-সিল্ক স্কার্ফ — সহজ ও মার্জিত প্রতিদিনের পোশাক।',
      heroSlide1Cta: 'ফ্যাশন দেখুন',
      heroSlide2Badge: 'ইলেকট্রনিক্স ও অডিও · ডেইলি টেক',
      heroSlide2Title: 'ঝামেলাহীন সাউন্ড ও চার্জিং সমাধান।',
      heroSlide2Desc:
        'নির্ভরযোগ্য পারফরম্যান্সের জন্য বাছাইকৃত ওয়্যারলেস হেডফোন, ইয়ারবাড এবং ফাস্ট-চার্জিং মোবাইল এক্সেসরিজ।',
      heroSlide2Cta: 'টেক ও অডিও দেখুন',
      heroSlide3Badge: 'ঘড়ি ও হোম · সাজানো জীবনযাপন',
      heroSlide3Title: 'প্রতিটি কোণাকে আরও সুন্দর করুন।',
      heroSlide3Desc:
        'স্টাইলিশ ঘড়ি থেকে শুরু করে সিরামিক মগ ও ডেস্ক অর্গানাইজার — সারা বাংলাদেশে দ্রুত হোম ডেলিভারি।',
      heroSlide3Cta: 'হোম কালেকশন দেখুন',
      trustCodTitle: 'ক্যাশ অন ডেলিভারি',
      trustCodDesc: 'পণ্য হাতে পেয়ে টাকা পরিশোধ করুন।',
      trustDeliveryTitle: 'সারা দেশে ডেলিভারি',
      trustDeliveryDesc: 'চেকআউটে চার্জ দেখানো হবে (নিশ্চিতকরণ সাপেক্ষে)',
      trustReturnTitle: '৭ দিনের সহজ রিটার্ন',
      trustReturnDesc: 'ত্রুটিপূর্ণ বা ভুল পণ্যে স্পষ্ট রিটার্ন নীতি।',
      trustSupportTitle: 'সরাসরি হোয়াটসঅ্যাপ সাপোর্ট',
      trustSupportDesc: 'দ্রুত অর্ডার ও তথ্য সহায়তা — সবসময় খোলা।',
      deptHeading: 'ক্যাটাগরি অনুযায়ী কিনুন',
      deptSubtitle: 'বাংলাদেশের প্রতিদিনের প্রয়োজনের জনপ্রিয় বিভাগসমূহ ঘুরে দেখুন।',
      seeAllDepts: 'সব ক্যাটাগরি দেখুন →',
      deptMens: 'ছেলেদের ফ্যাশন',
      deptMensSub: 'লিনেন ও কটন কালেকশন',
      deptWomens: 'মেয়েদের ফ্যাশন',
      deptWomensSub: 'স্কার্ফ ও প্রতিদিনের পোশাক',
      deptElectronics: 'ইলেকট্রনিক্স ও অডিও',
      deptElectronicsSub: 'ওয়্যারলেস হেডফোন ও গ্যাজেট',
      deptWatches: 'ঘড়ি ও এক্সেসরিজ',
      deptWatchesSub: 'ক্রনোগ্রাফ ও লেদার পণ্য',
      deptHome: 'হোম ও কিচেন',
      deptHomeSub: 'সিরামিক, ট্রে ও টাম্বলার',
      deptEbooks: 'লাইফস্টাইল পণ্য',
      deptEbooksSub: 'প্রতিদিনের নির্বাচিত পণ্য',
      featuredHeading: 'জনপ্রিয় প্রোডাক্টসমূহ',
      featuredSubtitle: 'ঘড়ি, ওয়্যারলেস অডিও, ফ্যাশন ও ঘরের সেরা বাছাইকৃত পণ্য।',
      viewAll: 'সব দেখুন →',
      blogHeading: 'ব্লগ ও নতুন আপডেট',
      blogSubtitle: 'BazarMart BD-এর শপিং গাইড, নতুন খবর ও দরকারি টিপস।',
      viewAllArticles: 'সব আর্টিকেল দেখুন →',
      readArticle: 'পড়ুন →',
      couponsHeading: 'বিশেষ ডিসকাউন্ট কুপন',
      couponsSubtitle: 'চেকআউটে কোড ব্যবহার করে তাৎক্ষণিক ছাড় নিন।',
      supportBadge: 'BazarMart BD সাপোর্ট · সবসময় খোলা',
      supportHeading: 'প্রোডাক্ট, সাইজ বা ডেলিভারি নিয়ে কোনো প্রশ্ন আছে?',
      supportDesc:
        'দ্রুত পরামর্শের জন্য সরাসরি হোয়াটসঅ্যাপে যোগাযোগ করুন, ফোন করুন অথবা অর্ডার নম্বর ও মোবাইল দিয়ে অর্ডার ট্র্যাক করুন।',
      whatsappSupportBtn: 'হোয়াটসঅ্যাপ সাপোর্ট',
      callNowBtn: 'কল করুন',
    },
    auth: {
      welcomeTitle: 'আপনার BazarMart BD অ্যাকাউন্টে স্বাগতম।',
      welcomeDesc:
        'দ্রুত ক্যাশ অন ডেলিভারি চেকআউট, ফায়ারবেসে নিরাপদে সংরক্ষিত ঠিকানা এবং সহজ অর্ডার ট্র্যাকিং।',
      featDistricts: 'বাংলাদেশের ৬৪ জেলায় ডেলিভারি',
      featAddress: 'ক্লাউডে সংরক্ষিত বাসা ও অফিসের ঠিকানা',
      featSecure: 'ফায়ারবেস গুগল লগইন দ্বারা সুরক্ষিত',
      needHelp: 'লগইন করতে সাহায্য লাগছে?',
      callAnytime: 'যেকোনো সময়।',
      backToStore: 'শপে ফিরে যান',
      signInTitle: 'অ্যাকাউন্টে লগইন করুন',
      signUpTitle: 'নতুন অ্যাকাউন্ট খুলুন',
      signInSub: 'আপনার অর্ডার ও সংরক্ষিত ঠিকানা দেখুন।',
      signUpSub: 'সারা বাংলাদেশে ক্যাশ অন ডেলিভারিতে দ্রুত কেনাকাটা করুন।',
      signInTab: 'লগইন',
      createAccountTab: 'রেজিস্টার',
      continueWithGoogle: 'Google দিয়ে লগইন করুন',
      signingInGoogle: 'Google-এ সংযোগ হচ্ছে...',
      orEmail: 'অথবা ইমেইল দিয়ে চালিয়ে যান',
      fullName: 'পূর্ণ নাম',
      mobile: 'মোবাইল নম্বর',
      email: 'ইমেইল ঠিকানা',
      password: 'পাসওয়ার্ড',
      minChars: 'কমপক্ষে ৬ অক্ষর',
      enterPassword: 'আপনার পাসওয়ার্ড দিন',
      signInSubmit: 'লগইন করুন',
      createSubmit: 'অ্যাকাউন্ট তৈরি করুন',
      pleaseWait: 'অপেক্ষা করুন...',
      guestPrompt: 'আরও দ্রুত অর্ডার করতে চান?',
      continueAsGuest: 'গেস্ট হিসেবে চালিয়ে যান',
      googleConnectedBadge: 'Google দ্বারা ভেরিফায়েড',
      savedAddresses: 'সংরক্ষিত ঠিকানা',
      addNew: 'নতুন যোগ করুন',
      cancel: 'বাতিল',
      saveAddress: 'ঠিকানা সেভ করুন',
      noAddresses: 'এখনও কোনো ঠিকানা সংরক্ষণ করা হয়নি।',
      orderHistory: 'অর্ডার তালিকা',
      loadingOrders: 'অর্ডার লোড হচ্ছে...',
      noOrders: 'এই অ্যাকাউন্ট থেকে এখনও কোনো অর্ডার করা হয়নি।',
      noOrdersGoogleNote: 'গেস্ট হিসেবে ক্যাশ অন ডেলিভারি অর্ডার করে থাকলে অর্ডার নম্বর ও মোবাইল দিয়ে ট্র্যাক করুন।',
      startShopping: 'কেনাকাটা শুরু করুন',
      trackOrderBtn: 'অর্ডার ট্র্যাক করুন',
      updatePhonePlaceholder: 'মোবাইল নম্বর (017XXXXXXXX)',
      savePhone: 'সেভ করুন',
      phoneUpdated: 'মোবাইল নম্বর আপডেট হয়েছে।',
      signOut: 'লগআউট',
      forgotPassword: 'পাসওয়ার্ড ভুলে গেছেন?',
      resetTitle: 'পাসওয়ার্ড রিসেট করুন',
      resetDesc: 'রিসেট লিংক পেতে আপনার ফায়ারবেস অ্যাকাউন্টের ইমেইল দিন।',
      sendResetLink: 'রিসেট লিংক পাঠান',
      sendingReset: 'লিংক পাঠানো হচ্ছে...',
      backToSignIn: 'লগইনে ফিরে যান',
      verifyEmailTitle: 'ইমেইল ভেরিফিকেশন সুপারিশকৃত',
      verifyEmailDesc: 'অ্যাকাউন্টের নিরাপত্তার জন্য অনুগ্রহ করে আপনার ইমেইল ভেরিফাই করুন।',
      resendVerification: 'ভেরিফিকেশন ইমেইল আবার পাঠান',
    },
    product: {
      addToCart: 'কার্টে যোগ করুন',
      details: 'বিস্তারিত',
      buyNow: 'এখনই কিনুন',
      cashOnDelivery: 'ক্যাশ অন ডেলিভারি',
      inStock: 'স্টকে আছে',
      outOfStock: 'স্টক শেষ',
      saveAmount: 'সাশ্রয়',
    },
    blog: {
      badge: 'ব্লগ ও আপডেটস',
      heroTitle: 'BazarMart BD-এর খবর, গাইড ও আপডেট',
      heroSubtitle: 'প্রোডাক্ট আপডেট, কেনাকাটার গাইড ও দরকারি শপিং টিপস।',
      searchPlaceholder: 'আর্টিকেল খুঁজুন...',
      all: 'সব',
      featured: 'ফিচার্ড',
      readFull: 'সম্পূর্ণ পড়ুন →',
      noPosts: 'এই ক্যাটাগরিতে এখনও কোনো আর্টিকেল নেই।',
      backToBlog: 'ব্লগ ও আপডেটসে ফিরে যান',
      shareWhatsapp: 'হোয়াটসঅ্যাপে শেয়ার করুন',
      copyLink: 'লিংক কপি করুন',
      relatedTitle: 'আরও আর্টিকেল',
    },
    footer: {
      customerService: 'কাস্টমার সার্ভিস',
      shopDepartments: 'ক্যাটাগরিসমূহ',
      connectWithUs: 'আমাদের সাথে যুক্ত হোন',
      businessHours: 'খোলার সময়',
      backToTop: 'উপরে যান',
      directCall: 'সরাসরি কল',
      whatsappCare: 'হোয়াটসঅ্যাপ কেয়ার',
      emailSupport: 'ইমেইল সাপোর্ট',
      contactUs: 'যোগাযোগ করুন',
      trackYourOrder: 'অর্ডার ট্র্যাক করুন',
      faq: 'সাধারণ জিজ্ঞাসা',
      shippingPolicy: 'শিপিং ও ডেলিভারি',
      returnPolicy: 'রিটার্ন ও রিফান্ড নীতি',
      privacyPolicy: 'প্রাইভেসি পলিসি',
      terms: 'শর্তাবলী',
      cookiePolicy: 'কুকি পলিসি',
      aboutUs: 'আমাদের সম্পর্কে',
      allProducts: 'সকল প্রোডাক্ট',
      description:
        'ফ্যাশন, ইলেকট্রনিক্স, বিউটি, ঘড়ি ও ঘরের প্রয়োজনীয় পণ্যের জন্য সারা বাংলাদেশে ক্যাশ অন ডেলিভারিসহ আপনার বিশ্বস্ত অনলাইন শপ।',
      rightsReserved: 'সর্বস্বত্ব সংরক্ষিত।',
    },
  },
};

interface LanguageContextValue {
  lang: Lang;
  setLang: (lang: Lang) => void;
  toggleLang: () => void;
  applyAccountLang: (lang: Lang) => void;
  registerLanguageChangeListener: (listener: ((next: Lang) => void) | null) => void;
  t: Translations;
}

const LanguageContext = createContext<LanguageContextValue | null>(null);

export const LanguageProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [lang, setLangState] = useState<Lang>(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_LANG);
      return saved === 'en' ? 'en' : 'bn';
    } catch {
      return 'bn';
    }
  });

  const listenerRef = React.useRef<((next: Lang) => void) | null>(null);
  const langRef = React.useRef<Lang>(lang);
  langRef.current = lang;

  useEffect(() => {
    document.documentElement.lang = lang;
    try {
      window.localStorage.setItem(STORAGE_LANG, lang);
    } catch {
      // ignore storage errors
    }
  }, [lang]);

  const applyAccountLang = useCallback((next: Lang) => {
    langRef.current = next;
    setLangState(next);
  }, []);

  const registerLanguageChangeListener = useCallback(
    (listener: ((next: Lang) => void) | null) => {
      listenerRef.current = listener;
    },
    []
  );

  const setLang = useCallback((next: Lang) => {
    if (langRef.current === next) return;
    langRef.current = next;
    setLangState(next);
    listenerRef.current?.(next);
  }, []);

  const toggleLang = useCallback(() => {
    const next: Lang = langRef.current === 'bn' ? 'en' : 'bn';
    langRef.current = next;
    setLangState(next);
    listenerRef.current?.(next);
  }, []);

  const value = useMemo<LanguageContextValue>(
    () => ({
      lang,
      setLang,
      toggleLang,
      applyAccountLang,
      registerLanguageChangeListener,
      t: TRANSLATIONS[lang],
    }),
    [lang, setLang, toggleLang, applyAccountLang, registerLanguageChangeListener]
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
};

export function useLanguage(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (!ctx) throw new Error('useLanguage must be used within LanguageProvider');
  return ctx;
}
