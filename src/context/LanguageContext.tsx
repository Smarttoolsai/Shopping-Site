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
    confirmPassword: string;
    confirmPasswordPlaceholder: string;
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
  common: {
    retry: string;
    loading: string;
    cancel: string;
    confirm: string;
    delete: string;
    confirmDelete: string;
    save: string;
    saving: string;
    close: string;
    apply: string;
    remove: string;
    added: string;
    back: string;
    free: string;
    items: string;
    each: string;
    option: string;
    pendingConfirmation: string;
    addedToCart: string;
    removedFromCart: string;
    savedToWishlist: string;
    removedFromWishlist: string;
    signedOut: string;
    couponApplied: string;
    couponCopied: string;
    invalidCoupon: string;
    enterCoupon: string;
    couponCheckFailed: string;
    refresh: string;
    search: string;
    clearAll: string;
    allProducts: string;
    manualStockNotice: string;
    hotSeller: string;
    topDeal: string;
    newArrival: string;
    featured: string;
  };
  cart: {
    title: string;
    emptyTitle: string;
    emptyDesc: string;
    continueShopping: string;
    orderSummary: string;
    haveCoupon: string;
    couponPlaceholder: string;
    subtotal: string;
    couponLabel: string;
    estDelivery: string;
    estTotal: string;
    proceedToCheckout: string;
    stockWarning: string;
    unavailableWarning: string;
    priceChangedNotice: string;
  };
  checkout: {
    title: string;
    subtitle: string;
    backToCart: string;
    emptyTitle: string;
    emptyDesc: string;
    browseProducts: string;
    signInRequiredTitle: string;
    signInRequiredDesc: string;
    signInToOrder: string;
    verifyEmailTitle: string;
    verifyEmailDesc: string;
    resendEmail: string;
    iveVerified: string;
    orderOnWhatsapp: string;
    savedAddrHeading: string;
    useSavedAddr: string;
    manualFormHeading: string;
    manualAddressNote: string;
    fullName: string;
    mobile: string;
    emailOptional: string;
    division: string;
    district: string;
    upazila: string;
    upazilaPlaceholder: string;
    areaVillage: string;
    areaPlaceholder: string;
    fullAddress: string;
    fullAddressPlaceholder: string;
    landmarkOptional: string;
    landmarkPlaceholder: string;
    instructionsOptional: string;
    instructionsPlaceholder: string;
    selectDivision: string;
    selectDistrict: string;
    paymentHeading: string;
    codLabel: string;
    codDesc: string;
    submitOrder: string;
    submittingOrder: string;
    duplicatePreventedMsg: string;
    stockConflictError: string;
    reviewNote: string;
    totalNotice: string;
    profileAutofilled: string;
    itemsHeading: string;
    priceUpdateNotice: string;
  };
  confirmation: {
    title: string;
    subtitle: string;
    statusLabel: string;
    orderNumber: string;
    estimatedTotal: string;
    deliveryAddress: string;
    nextStepsTitle: string;
    nextStep1: string;
    nextStep2: string;
    nextStep3: string;
    trackOrder: string;
    whatsappConfirm: string;
    continueShopping: string;
    emptyTitle: string;
    emptyDesc: string;
  };
  tracking: {
    title: string;
    subtitle: string;
    signedOutTitle: string;
    signedOutDesc: string;
    privacyNote: string;
    signInBtn: string;
    whatsappBtn: string;
    verifyTitle: string;
    verifyDesc: string;
    openAccount: string;
    filterPlaceholder: string;
    loading: string;
    noOrders: string;
    noMatches: string;
    selectPrompt: string;
    orderDate: string;
    deliveryZone: string;
    insideDhaka: string;
    outsideDhaka: string;
    paymentStatus: string;
    pricingVerified: string;
    pricingPending: string;
    estimatedTotalLabel: string;
    verifiedTotalLabel: string;
    priceAdjustedNotice: string;
    itemsHeading: string;
    timelineHeading: string;
    reviewNoteLabel: string;
    liveSynced: string;
    stepPending: string;
    stepConfirmed: string;
    stepProcessing: string;
    stepShipped: string;
    stepDelivered: string;
    cancelledNotice: string;
    returnedNotice: string;
  };
  catalog: {
    allProducts: string;
    allCategories: string;
    resultsFound: string;
    sortLabel: string;
    sortFeatured: string;
    sortBestseller: string;
    sortPriceAsc: string;
    sortPriceDesc: string;
    sortDiscount: string;
    sortNewest: string;
    inStockOnly: string;
    priceRange: string;
    clearFilters: string;
    noProductsTitle: string;
    noProductsDesc: string;
    manualVerifyNote: string;
    viewCatalog: string;
  };
  pdp: {
    overview: string;
    specifications: string;
    deliveryReturns: string;
    quantity: string;
    selectOption: string;
    sku: string;
    brand: string;
    category: string;
    availableStock: string;
    deliveryDhaka: string;
    deliveryOutside: string;
    returnWindow: string;
    days: string;
    askWhatsapp: string;
    relatedProducts: string;
    recentlyViewed: string;
    notFoundTitle: string;
    notFoundDesc: string;
    manualNote: string;
  };
  contact: {
    eyebrow: string;
    title: string;
    subtitle: string;
    waTitle: string;
    waHint: string;
    callTitle: string;
    emailTitle: string;
    addressTitle: string;
    hoursTitle: string;
    facebookBtn: string;
    formTitle: string;
    formSubtitle: string;
    successMsg: string;
    fullName: string;
    email: string;
    mobileOptional: string;
    subject: string;
    message: string;
    sendBtn: string;
    sendingBtn: string;
  };
  quickView: {
    selectOption: string;
    viewFullDetails: string;
    inStockCount: string;
    outOfStock: string;
    close: string;
  };
  admin: {
    title: string;
    subtitle: string;
    manualModeBannerTitle: string;
    manualModeBannerDesc: string;
    tabOverview: string;
    tabOrders: string;
    tabProducts: string;
    tabCategories: string;
    tabCoupons: string;
    tabBlog: string;
    tabSettings: string;
    tabContacts: string;
    tabMigration: string;
    kpiTotalOrders: string;
    kpiPendingReview: string;
    kpiConfirmed: string;
    kpiProcessing: string;
    kpiShipped: string;
    kpiDelivered: string;
    kpiCancelled: string;
    kpiEstRevenue: string;
    kpiVerifiedRevenue: string;
    kpiLowStock: string;
    reviewPendingNow: string;
    filterAll: string;
    searchOrders: string;
    noOrdersFound: string;
    customerVisibleNoteLabel: string;
    customerVisibleNoteHint: string;
    quickConfirmDeduct: string;
    quickCancelRelease: string;
    saveReview: string;
    deleteConfirmPrompt: string;
    stockInsufficientError: string;
    stockHistoryNote: string;
    estVsVerified: string;
    refreshData: string;
    exportCsv: string;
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
        'Winter 2026 & New Year 2027 Collection Live · Cash on Delivery across Bangladesh · Fast Nationwide Dispatch',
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
      trustDeliveryDesc: 'Transparent Dhaka & outside-Dhaka rates shown at checkout.',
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
        'Faster Cash on Delivery checkout, securely saved Bangladesh delivery addresses, and easy order tracking.',
      featDistricts: 'Delivery across all 64 districts',
      featAddress: 'Saved Home & Office addresses',
      featSecure: 'Secure sign-in with Google',
      needHelp: 'Need help signing in?',
      callAnytime: 'anytime.',
      backToStore: 'Back to store',
      signInTitle: 'Sign in to your account',
      signUpTitle: 'Create your free account',
      signInSub: 'Access your orders and saved addresses.',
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
      confirmPassword: 'Confirm Password',
      confirmPasswordPlaceholder: 'Retype your password',
      minChars: 'At least 8 characters, 1 letter & 1 number',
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
      resetDesc: 'Enter the email address for your account to receive a password reset link.',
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
      connectWithUs: 'Follow Us On',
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
    common: {
      retry: 'Retry',
      loading: 'Loading...',
      cancel: 'Cancel',
      confirm: 'Confirm',
      delete: 'Delete',
      confirmDelete: 'Confirm Delete',
      save: 'Save',
      saving: 'Saving...',
      close: 'Close',
      apply: 'Apply',
      remove: 'Remove',
      added: 'Added',
      back: 'Back',
      free: 'Free',
      items: 'items',
      each: 'each',
      option: 'Option',
      pendingConfirmation: 'Pending final confirmation',
      addedToCart: 'Added "{name}" to your cart.',
      removedFromCart: 'Item removed from cart.',
      savedToWishlist: 'Saved to wishlist.',
      removedFromWishlist: 'Removed from wishlist.',
      signedOut: 'Signed out successfully.',
      couponApplied: 'Coupon {code} applied!',
      couponCopied: 'Coupon {code} copied & ready for your order!',
      invalidCoupon: 'Invalid or inactive coupon code.',
      enterCoupon: 'Please enter a coupon code.',
      couponCheckFailed: 'Could not validate coupon.',
      refresh: 'Refresh',
      search: 'Search',
      clearAll: 'Clear all',
      allProducts: 'All Products',
      manualStockNotice: 'Quality checked with Cash on Delivery across Bangladesh.',
      hotSeller: 'Hot Seller',
      topDeal: 'Top Deal',
      newArrival: 'New Arrival',
      featured: 'Featured',
    },
    cart: {
      title: 'Shopping Cart',
      emptyTitle: 'Your cart is empty',
      emptyDesc: 'Add products from our marketplace to begin your Cash on Delivery order.',
      continueShopping: 'Continue Shopping',
      orderSummary: 'Order Summary',
      haveCoupon: 'Have a coupon?',
      couponPlaceholder: 'Enter coupon code',
      subtotal: 'Subtotal',
      couponLabel: 'Coupon',
      estDelivery: 'Est. Delivery',
      estTotal: 'Estimated Total',
      proceedToCheckout: 'Proceed to Checkout',
      stockWarning: 'Only {count} currently in stock — quantity adjusted.',
      unavailableWarning: 'This item is currently unavailable or out of stock.',
      priceChangedNotice: 'Price updated from live catalog.',
    },
    checkout: {
      title: 'Simple Cash on Delivery Checkout',
      subtitle: 'Fill in your name, mobile number, and delivery address. Pay when your parcel arrives.',
      backToCart: 'Back to Cart',
      emptyTitle: 'Your cart is empty',
      emptyDesc: 'Add at least one item before submitting an order request.',
      browseProducts: 'Browse Products',
      signInRequiredTitle: 'Sign in to place your order safely',
      signInRequiredDesc: 'Order tracking and customer privacy require a verified account. You can sign in with Google in one click, or order quickly on WhatsApp.',
      signInToOrder: 'Sign In / Create Account',
      verifyEmailTitle: 'Verify your email to submit orders',
      verifyEmailDesc: 'Please click the verification link sent to your email so we can protect your order history and privacy.',
      resendEmail: 'Resend Verification Email',
      iveVerified: "I've Verified — Refresh",
      orderOnWhatsapp: 'Quick Order on WhatsApp',
      savedAddrHeading: 'Saved delivery addresses',
      useSavedAddr: 'Use',
      manualFormHeading: 'Delivery Details (Bangladesh)',
      manualAddressNote: 'Enter your delivery address below to complete your order.',
      fullName: 'Customer Name *',
      mobile: 'Mobile Number *',
      emailOptional: 'Email (optional)',
      division: 'Division *',
      district: 'District *',
      upazila: 'Upazila / Thana *',
      upazilaPlaceholder: 'e.g. Dhanmondi, Mirpur, Savar',
      areaVillage: 'Area / Village (optional)',
      areaPlaceholder: 'e.g. Sector 7, Banasree, Bazar Para',
      fullAddress: 'Full Delivery Address *',
      fullAddressPlaceholder: 'House, Road, Flat / Holding number',
      landmarkOptional: 'Nearby Landmark (optional)',
      landmarkPlaceholder: 'e.g. Near Masjid, School, Bus Stand',
      instructionsOptional: 'Delivery Instructions (optional)',
      instructionsPlaceholder: 'e.g. Call before delivery, deliver after 5 PM',
      selectDivision: 'Select Division',
      selectDistrict: 'Select District',
      paymentHeading: 'Payment Method',
      codLabel: 'Cash on Delivery (COD)',
      codDesc: 'No online payment needed. Pay cash after receiving your parcel.',
      submitOrder: 'Submit Order Request',
      submittingOrder: 'Submitting Request...',
      duplicatePreventedMsg: 'Your order request was already received — preventing duplicate submission.',
      stockConflictError: 'One or more items exceed available stock. Please update your cart.',
      reviewNote: 'After submission, our team manually verifies stock, pricing, and delivery charge before confirmation.',
      totalNotice: 'Estimated total only — final payable amount is confirmed before dispatch.',
      profileAutofilled: 'Auto-filled from your account profile. You can edit any field.',
      itemsHeading: 'Order Items',
      priceUpdateNotice: 'Prices synced with latest live catalog before order submission.',
    },
    confirmation: {
      title: 'Order Request Received!',
      subtitle: 'Thank you! Your order is now Pending Manual Review. Our team will contact you to confirm availability, price, and delivery.',
      statusLabel: 'Current Status',
      orderNumber: 'Order Number',
      estimatedTotal: 'Estimated Total (COD)',
      deliveryAddress: 'Delivery Address',
      nextStepsTitle: 'What happens next?',
      nextStep1: 'Our team manually verifies stock, product pricing, and delivery charge.',
      nextStep2: 'We call or message you on WhatsApp to confirm before dispatch.',
      nextStep3: 'You pay cash only when your parcel arrives at your doorstep.',
      trackOrder: 'Track This Order',
      whatsappConfirm: 'Confirm Faster on WhatsApp',
      continueShopping: 'Continue Shopping',
      emptyTitle: 'No recent order found',
      emptyDesc: 'Visit Order Tracking to check your previous orders.',
    },
    tracking: {
      title: 'Track Your Orders',
      subtitle: 'View live status updates for every order linked to your verified BazarMart BD account.',
      signedOutTitle: 'Sign in to view your orders',
      signedOutDesc: 'To protect customer privacy, order history is only visible to the verified account owner. Public phone-number lookup is disabled for security.',
      privacyNote: 'Prefer quick help? Share your order number on WhatsApp and our team will check it manually.',
      signInBtn: 'Sign In / Create Account',
      whatsappBtn: 'Ask on WhatsApp',
      verifyTitle: 'Email verification required',
      verifyDesc: 'Please verify your email address in your account page to view your saved orders.',
      openAccount: 'Open Account',
      filterPlaceholder: 'Filter by order number or item...',
      loading: 'Loading your orders...',
      noOrders: 'You have not placed any orders yet.',
      noMatches: 'No orders match your filter.',
      selectPrompt: 'Select an order from the list to view details and status timeline.',
      orderDate: 'Order Date',
      deliveryZone: 'Delivery Zone',
      insideDhaka: 'Inside Dhaka',
      outsideDhaka: 'Outside Dhaka',
      paymentStatus: 'Payment',
      pricingVerified: 'Pricing Verified',
      pricingPending: 'Pending Manual Pricing Review',
      estimatedTotalLabel: 'Original Estimate',
      verifiedTotalLabel: 'Verified Total',
      priceAdjustedNotice: 'Our team verified and adjusted the final payable total after manual review.',
      itemsHeading: 'Ordered Items',
      timelineHeading: 'Order Progress',
      reviewNoteLabel: 'Update from BazarMart BD',
      liveSynced: 'Live updates enabled',
      stepPending: 'Pending Review',
      stepConfirmed: 'Confirmed',
      stepProcessing: 'Processing',
      stepShipped: 'Shipped',
      stepDelivered: 'Delivered',
      cancelledNotice: 'This order was cancelled.',
      returnedNotice: 'This order was marked as returned.',
    },
    catalog: {
      allProducts: 'All Products',
      allCategories: 'All Categories',
      resultsFound: 'products found',
      sortLabel: 'Sort',
      sortFeatured: 'Featured',
      sortBestseller: 'Best Sellers',
      sortPriceAsc: 'Price: Low to High',
      sortPriceDesc: 'Price: High to Low',
      sortDiscount: 'Biggest Discount',
      sortNewest: 'Newest',
      inStockOnly: 'In stock only',
      priceRange: 'Price Range (৳)',
      clearFilters: 'Clear Filters',
      noProductsTitle: 'No products found',
      noProductsDesc: 'Try adjusting your search or removing filters to browse more items.',
      manualVerifyNote: 'Curated quality products with Cash on Delivery across Bangladesh.',
      viewCatalog: 'Browse All Products',
    },
    pdp: {
      overview: 'Overview',
      specifications: 'Specifications',
      deliveryReturns: 'Delivery & Returns',
      quantity: 'Quantity',
      selectOption: 'Select option',
      sku: 'SKU',
      brand: 'Brand',
      category: 'Category',
      availableStock: 'Available stock',
      deliveryDhaka: 'Inside Dhaka',
      deliveryOutside: 'Outside Dhaka',
      returnWindow: 'Return window',
      days: 'days',
      askWhatsapp: 'Ask on WhatsApp',
      relatedProducts: 'Related Products',
      recentlyViewed: 'Recently Viewed',
      notFoundTitle: 'Product not found',
      notFoundDesc: 'This product may have been removed or moved to another category.',
      manualNote: 'Stock and final delivery charge are confirmed manually before dispatch.',
    },
    contact: {
      eyebrow: 'BazarMart BD · Customer Support',
      title: 'Contact Us',
      subtitle: 'Have a question about delivery, Cash on Delivery orders, coupons, or product details? Reach us on WhatsApp, call us directly, or send a message below.',
      waTitle: 'WhatsApp Customer Service',
      waHint: 'Tap to start chatting with a ready-made greeting',
      callTitle: 'Direct Call Support',
      emailTitle: 'Email Support',
      addressTitle: 'Address',
      hoursTitle: 'Business Hours',
      facebookBtn: 'Visit Our Facebook Page',
      formTitle: 'Send a Message',
      formSubtitle: 'Submit your inquiry and our customer support team will respond as quickly as possible.',
      successMsg: 'Thank you! Your message has been received safely by our support team.',
      fullName: 'Full Name *',
      email: 'Email *',
      mobileOptional: 'Mobile (optional)',
      subject: 'Subject *',
      message: 'Message *',
      sendBtn: 'Send Message',
      sendingBtn: 'Sending...',
    },
    quickView: {
      selectOption: 'Select option',
      viewFullDetails: 'View Full Product Details',
      inStockCount: 'in stock',
      outOfStock: 'Out of stock',
      close: 'Close quick view',
    },
    admin: {
      title: 'Admin Dashboard',
      subtitle: 'Manual order review, verified pricing, inventory, and store settings.',
      manualModeBannerTitle: 'Multi-Supplier Verification Active',
      manualModeBannerDesc: 'Orders may source from multiple suppliers (e.g. DropbazarBD or manual vendors). Verify stock, price, and delivery charge before confirming.',
      tabOverview: 'Overview',
      tabOrders: 'Orders',
      tabProducts: 'Products',
      tabCategories: 'Categories',
      tabCoupons: 'Coupons',
      tabBlog: 'Blog',
      tabSettings: 'Settings',
      tabContacts: 'Inquiries',
      tabMigration: 'Migration',
      kpiTotalOrders: 'Total Orders',
      kpiPendingReview: 'Awaiting Review',
      kpiConfirmed: 'Confirmed',
      kpiProcessing: 'Processing',
      kpiShipped: 'Shipped',
      kpiDelivered: 'Delivered',
      kpiCancelled: 'Cancelled',
      kpiEstRevenue: 'Est. Revenue (Active)',
      kpiVerifiedRevenue: 'Verified Revenue',
      kpiLowStock: 'Low Stock (≤5)',
      reviewPendingNow: 'Review Pending Orders',
      filterAll: 'All Statuses',
      searchOrders: 'Search order #, name, mobile...',
      noOrdersFound: 'No orders match the selected filter.',
      customerVisibleNoteLabel: 'Customer-Visible Review Note',
      customerVisibleNoteHint: 'Customers can read this note on their Order Tracking page. Do not put private supplier costs here.',
      quickConfirmDeduct: 'Confirm & Deduct Stock',
      quickCancelRelease: 'Cancel & Release Stock',
      saveReview: 'Save Order Review',
      deleteConfirmPrompt: 'Confirm permanent delete?',
      stockInsufficientError: 'Insufficient stock to confirm this order.',
      stockHistoryNote: 'Stock updated atomically with order transition.',
      estVsVerified: 'Original Estimate vs Verified Total',
      refreshData: 'Refresh Data',
      exportCsv: 'Export CSV',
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
        'উইন্টার ২০২৬ ও নিউ ইয়ার ২০২৭ কালেকশন লাইভ · সারা বাংলাদেশে ক্যাশ অন ডেলিভারি · দ্রুত ডেলিভারি',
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
      trustDeliveryDesc: 'ঢাকা ও ঢাকার বাইরের স্বচ্ছ ডেলিভারি চার্জ চেকআউটেই দেখুন।',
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
        'দ্রুত ক্যাশ অন ডেলিভারি চেকআউট, নিরাপদে সংরক্ষিত ঠিকানা এবং সহজ অর্ডার ট্র্যাকিং।',
      featDistricts: 'বাংলাদেশের ৬৪ জেলায় ডেলিভারি',
      featAddress: 'সংরক্ষিত বাসা ও অফিসের ঠিকানা',
      featSecure: 'নিরাপদ Google লগইন সুবিধা',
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
      confirmPassword: 'পাসওয়ার্ড নিশ্চিত করুন',
      confirmPasswordPlaceholder: 'পাসওয়ার্ডটি পুনরায় লিখুন',
      minChars: 'কমপক্ষে ৮ অক্ষর, ১টি ইংরেজি অক্ষর ও ১টি সংখ্যা',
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
      resetDesc: 'রিসেট লিংক পেতে আপনার অ্যাকাউন্টের ইমেইল দিন।',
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
      connectWithUs: 'ফলো করুন',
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
    common: {
      retry: 'আবার চেষ্টা করুন',
      loading: 'লোড হচ্ছে...',
      cancel: 'বাতিল',
      confirm: 'নিশ্চিত করুন',
      delete: 'মুছুন',
      confirmDelete: 'হ্যাঁ, মুছুন',
      save: 'সেভ করুন',
      saving: 'সেভ হচ্ছে...',
      close: 'বন্ধ করুন',
      apply: 'প্রয়োগ করুন',
      remove: 'সরান',
      added: 'যোগ হয়েছে',
      back: 'ফিরে যান',
      free: 'ফ্রি',
      items: 'টি পণ্য',
      each: 'প্রতিটি',
      option: 'অপশন',
      pendingConfirmation: 'চূড়ান্ত নিশ্চিতকরণ সাপেক্ষে',
      addedToCart: '"{name}" কার্টে যোগ হয়েছে।',
      removedFromCart: 'পণ্যটি কার্ট থেকে সরানো হয়েছে।',
      savedToWishlist: 'উইশলিস্টে সংরক্ষিত হয়েছে।',
      removedFromWishlist: 'উইশলিস্ট থেকে সরানো হয়েছে।',
      signedOut: 'সফলভাবে লগআউট হয়েছে।',
      couponApplied: 'কুপন {code} প্রয়োগ হয়েছে!',
      couponCopied: 'কুপন {code} কপি হয়েছে — চেকআউটে ব্যবহার করুন!',
      invalidCoupon: 'অবৈধ বা নিষ্ক্রিয় কুপন কোড।',
      enterCoupon: 'অনুগ্রহ করে কুপন কোড লিখুন।',
      couponCheckFailed: 'কুপন যাচাই করা যায়নি।',
      refresh: 'রিফ্রেশ',
      search: 'খুঁজুন',
      clearAll: 'সব মুছুন',
      allProducts: 'সকল প্রোডাক্ট',
      manualStockNotice: 'যাচাইকৃত পণ্য ও সারা বাংলাদেশে ক্যাশ অন ডেলিভারি সুবিধা।',
      hotSeller: 'হট সেলার',
      topDeal: 'সেরা অফার',
      newArrival: 'নতুন',
      featured: 'ফিচার্ড',
    },
    cart: {
      title: 'শপিং কার্ট',
      emptyTitle: 'আপনার কার্ট খালি',
      emptyDesc: 'ক্যাশ অন ডেলিভারি অর্ডার করতে শপ থেকে পণ্য যোগ করুন।',
      continueShopping: 'কেনাকাটা চালিয়ে যান',
      orderSummary: 'অর্ডার সারাংশ',
      haveCoupon: 'কুপন কোড আছে?',
      couponPlaceholder: 'কুপন কোড লিখুন',
      subtotal: 'মোট মূল্য',
      couponLabel: 'কুপন ছাড়',
      estDelivery: 'সম্ভাব্য ডেলিভারি',
      estTotal: 'সম্ভাব্য সর্বমোট',
      proceedToCheckout: 'অর্ডার করতে এগিয়ে যান',
      stockWarning: 'বর্তমানে মাত্র {count}টি স্টকে আছে — পরিমাণ সমন্বয় করা হয়েছে।',
      unavailableWarning: 'এই পণ্যটি বর্তমানে অনুপলব্ধ বা স্টক শেষ।',
      priceChangedNotice: 'লাইভ ক্যাটালগ থেকে মূল্য আপডেট করা হয়েছে।',
    },
    checkout: {
      title: 'সহজ ক্যাশ অন ডেলিভারি চেকআউট',
      subtitle: 'নাম, মোবাইল নম্বর ও ঠিকানা দিন। পণ্য হাতে পেয়ে টাকা পরিশোধ করুন।',
      backToCart: 'কার্টে ফিরে যান',
      emptyTitle: 'আপনার কার্ট খালি',
      emptyDesc: 'অর্ডার অনুরোধ পাঠাতে কমপক্ষে একটি পণ্য যোগ করুন।',
      browseProducts: 'পণ্য দেখুন',
      signInRequiredTitle: 'নিরাপদ অর্ডারের জন্য লগইন করুন',
      signInRequiredDesc: 'অর্ডার ট্র্যাকিং ও নিরাপত্তার জন্য ভেরিফায়েড অ্যাকাউন্ট প্রয়োজন। এক ক্লিকে Google দিয়ে লগইন করুন অথবা WhatsApp-এ সরাসরি অর্ডার করুন।',
      signInToOrder: 'লগইন / অ্যাকাউন্ট খুলুন',
      verifyEmailTitle: 'অর্ডার করতে ইমেইল ভেরিফাই করুন',
      verifyEmailDesc: 'আপনার ইমেইলে পাঠানো ভেরিফিকেশন লিংকে ক্লিক করুন যাতে আপনার অর্ডার তালিকা সুরক্ষিত থাকে।',
      resendEmail: 'ভেরিফিকেশন ইমেইল আবার পাঠান',
      iveVerified: 'ভেরিফাই হয়েছে — রিফ্রেশ করুন',
      orderOnWhatsapp: 'WhatsApp-এ দ্রুত অর্ডার করুন',
      savedAddrHeading: 'সংরক্ষিত ঠিকানা',
      useSavedAddr: 'ব্যবহার করুন',
      manualFormHeading: 'ডেলিভারি তথ্য (বাংলাদেশ)',
      manualAddressNote: 'আপনার ঠিকানা ম্যানুয়ালি লিখে অর্ডার সম্পন্ন করতে পারবেন।',
      fullName: 'কাস্টমারের নাম *',
      mobile: 'মোবাইল নম্বর *',
      emailOptional: 'ইমেইল (ঐচ্ছিক)',
      division: 'বিভাগ *',
      district: 'জেলা *',
      upazila: 'উপজেলা / থানা *',
      upazilaPlaceholder: 'যেমন: ধানমন্ডি, মিরপুর, সাভার',
      areaVillage: 'এলাকা / গ্রাম (ঐচ্ছিক)',
      areaPlaceholder: 'যেমন: সেক্টর ৭, বনশ্রী, বাজার পাড়া',
      fullAddress: 'সম্পূর্ণ ডেলিভারি ঠিকানা *',
      fullAddressPlaceholder: 'বাসা, রোড, ফ্ল্যাট / হোল্ডিং নম্বর',
      landmarkOptional: 'নিকটস্থ পরিচিত স্থান (ঐচ্ছিক)',
      landmarkPlaceholder: 'যেমন: মসজিদ, স্কুল বা বাস স্ট্যান্ডের পাশে',
      instructionsOptional: 'ডেলিভারি নির্দেশনা (ঐচ্ছিক)',
      instructionsPlaceholder: 'যেমন: আসার আগে কল করবেন, বিকেল ৫টার পরে',
      selectDivision: 'বিভাগ নির্বাচন করুন',
      selectDistrict: 'জেলা নির্বাচন করুন',
      paymentHeading: 'পেমেন্ট পদ্ধতি',
      codLabel: 'ক্যাশ অন ডেলিভারি (COD)',
      codDesc: 'অনলাইন পেমেন্ট লাগবে না। পণ্য হাতে পেয়ে নগদ টাকা দিন।',
      submitOrder: 'অর্ডার অনুরোধ পাঠান',
      submittingOrder: 'অনুরোধ পাঠানো হচ্ছে...',
      duplicatePreventedMsg: 'আপনার অর্ডার অনুরোধটি আগেই গ্রহণ করা হয়েছে — ডুপ্লিকেট অর্ডার প্রতিরোধ করা হয়েছে।',
      stockConflictError: 'এক বা একাধিক পণ্য পর্যাপ্ত স্টকে নেই। অনুগ্রহ করে কার্ট আপডেট করুন।',
      reviewNote: 'অর্ডার পাঠানোর পর আমাদের টিম স্টক, মূল্য ও ডেলিভারি চার্জ ম্যানুয়ালি যাচাই করে নিশ্চিত করবে।',
      totalNotice: 'এটি সম্ভাব্য মূল্য — পাঠানোর আগে চূড়ান্ত মূল্য নিশ্চিত করা হবে।',
      profileAutofilled: 'আপনার প্রোফাইল থেকে তথ্য স্বয়ংক্রিয়ভাবে পূরণ হয়েছে। চাইলে পরিবর্তন করতে পারবেন।',
      itemsHeading: 'অর্ডারকৃত পণ্য',
      priceUpdateNotice: 'সর্বশেষ লাইভ ক্যাটালগের সাথে মূল্য মিলিয়ে নেওয়া হয়েছে।',
    },
    confirmation: {
      title: 'অর্ডার অনুরোধ গ্রহণ করা হয়েছে!',
      subtitle: 'ধন্যবাদ! আপনার অর্ডারটি এখন ম্যানুয়াল যাচাইয়ের অপেক্ষায় আছে। স্টক, মূল্য ও ডেলিভারি নিশ্চিত করতে আমাদের টিম যোগাযোগ করবে।',
      statusLabel: 'বর্তমান অবস্থা',
      orderNumber: 'অর্ডার নম্বর',
      estimatedTotal: 'সম্ভাব্য সর্বমোট (COD)',
      deliveryAddress: 'ডেলিভারি ঠিকানা',
      nextStepsTitle: 'এরপর কী হবে?',
      nextStep1: 'আমাদের টিম স্টক, পণ্যের মূল্য ও ডেলিভারি চার্জ ম্যানুয়ালি যাচাই করবে।',
      nextStep2: 'পাঠানোর আগে ফোন বা WhatsApp-এ নিশ্চিত করা হবে।',
      nextStep3: 'পণ্য হাতে পেয়ে শুধুমাত্র ক্যাশ অন ডেলিভারিতে টাকা দেবেন।',
      trackOrder: 'অর্ডার ট্র্যাক করুন',
      whatsappConfirm: 'WhatsApp-এ দ্রুত নিশ্চিত করুন',
      continueShopping: 'আরও কেনাকাটা করুন',
      emptyTitle: 'সাম্প্রতিক কোনো অর্ডার পাওয়া যায়নি',
      emptyDesc: 'পূর্বের অর্ডার দেখতে অর্ডার ট্র্যাকিং পেজে যান।',
    },
    tracking: {
      title: 'অর্ডার ট্র্যাক করুন',
      subtitle: 'আপনার ভেরিফায়েড BazarMart BD অ্যাকাউন্টের সকল অর্ডারের সর্বশেষ অবস্থা দেখুন।',
      signedOutTitle: 'অর্ডার দেখতে লগইন করুন',
      signedOutDesc: 'কাস্টমারের গোপনীয়তার জন্য অর্ডার তথ্য শুধুমাত্র ভেরিফায়েড অ্যাকাউন্ট মালিক দেখতে পারেন। নিরাপত্তার কারণে মোবাইল নম্বর দিয়ে পাবলিক লুকআপ বন্ধ রাখা হয়েছে।',
      privacyNote: 'দ্রুত সহায়তা দরকার? WhatsApp-এ অর্ডার নম্বর পাঠান — আমাদের টিম ম্যানুয়ালি জানিয়ে দেবে।',
      signInBtn: 'লগইন / অ্যাকাউন্ট খুলুন',
      whatsappBtn: 'WhatsApp-এ জিজ্ঞাসা করুন',
      verifyTitle: 'ইমেইল ভেরিফিকেশন প্রয়োজন',
      verifyDesc: 'আপনার অর্ডার দেখতে অ্যাকাউন্ট পেজ থেকে ইমেইল ভেরিফাই করুন।',
      openAccount: 'অ্যাকাউন্টে যান',
      filterPlaceholder: 'অর্ডার নম্বর বা পণ্যের নাম লিখুন...',
      loading: 'আপনার অর্ডার লোড হচ্ছে...',
      noOrders: 'আপনি এখনও কোনো অর্ডার করেননি।',
      noMatches: 'ফিল্টারের সাথে কোনো অর্ডার মেলেনি।',
      selectPrompt: 'বিস্তারিত ও টাইমলাইন দেখতে তালিকা থেকে একটি অর্ডার নির্বাচন করুন।',
      orderDate: 'অর্ডারের তারিখ',
      deliveryZone: 'ডেলিভারি এলাকা',
      insideDhaka: 'ঢাকার ভেতরে',
      outsideDhaka: 'ঢাকার বাইরে',
      paymentStatus: 'পেমেন্ট',
      pricingVerified: 'মূল্য যাচাইকৃত',
      pricingPending: 'ম্যানুয়াল মূল্য যাচাইয়ের অপেক্ষায়',
      estimatedTotalLabel: 'প্রাথমিক আনুমানিক মূল্য',
      verifiedTotalLabel: 'যাচাইকৃত চূড়ান্ত মূল্য',
      priceAdjustedNotice: 'ম্যানুয়াল যাচাইয়ের পর আমাদের টিম চূড়ান্ত প্রদেয় মূল্য সমন্বয় করেছে।',
      itemsHeading: 'অর্ডারকৃত পণ্যসমূহ',
      timelineHeading: 'অর্ডারের অগ্রগতি',
      reviewNoteLabel: 'BazarMart BD আপডেট',
      liveSynced: 'লাইভ আপডেট চালু আছে',
      stepPending: 'যাচাইয়ের অপেক্ষায়',
      stepConfirmed: 'নিশ্চিত',
      stepProcessing: 'প্রস্তুত হচ্ছে',
      stepShipped: 'পাঠানো হয়েছে',
      stepDelivered: 'ডেলিভারি সম্পন্ন',
      cancelledNotice: 'এই অর্ডারটি বাতিল করা হয়েছে।',
      returnedNotice: 'এই অর্ডারটি ফেরত হিসেবে চিহ্নিত হয়েছে।',
    },
    catalog: {
      allProducts: 'সকল প্রোডাক্ট',
      allCategories: 'সকল ক্যাটাগরি',
      resultsFound: 'টি পণ্য পাওয়া গেছে',
      sortLabel: 'সাজান',
      sortFeatured: 'জনপ্রিয়',
      sortBestseller: 'সেরা বিক্রিত',
      sortPriceAsc: 'দাম: কম থেকে বেশি',
      sortPriceDesc: 'দাম: বেশি থেকে কম',
      sortDiscount: 'সর্বোচ্চ ছাড়',
      sortNewest: 'নতুন',
      inStockOnly: 'শুধু স্টকে আছে',
      priceRange: 'মূল্য সীমা (৳)',
      clearFilters: 'ফিল্টার মুছুন',
      noProductsTitle: 'কোনো পণ্য পাওয়া যায়নি',
      noProductsDesc: 'আরও পণ্য দেখতে সার্চ বা ফিল্টার পরিবর্তন করে চেষ্টা করুন।',
      manualVerifyNote: 'বাছাইকৃত মানসম্মত পণ্য — সারা বাংলাদেশে ক্যাশ অন ডেলিভারি।',
      viewCatalog: 'সব পণ্য দেখুন',
    },
    pdp: {
      overview: 'বিবরণ',
      specifications: 'বৈশিষ্ট্য',
      deliveryReturns: 'ডেলিভারি ও রিটার্ন',
      quantity: 'পরিমাণ',
      selectOption: 'অপশন নির্বাচন করুন',
      sku: 'এসকেইউ',
      brand: 'ব্র্যান্ড',
      category: 'ক্যাটাগরি',
      availableStock: 'উপলব্ধ স্টক',
      deliveryDhaka: 'ঢাকার ভেতরে',
      deliveryOutside: 'ঢাকার বাইরে',
      returnWindow: 'রিটার্ন সময়সীমা',
      days: 'দিন',
      askWhatsapp: 'WhatsApp-এ জিজ্ঞাসা করুন',
      relatedProducts: 'সম্পর্কিত পণ্য',
      recentlyViewed: 'সম্প্রতি দেখা পণ্য',
      notFoundTitle: 'পণ্যটি পাওয়া যায়নি',
      notFoundDesc: 'এই পণ্যটি সরানো হয়েছে বা অন্য ক্যাটাগরিতে স্থানান্তরিত হয়েছে।',
      manualNote: 'পাঠানোর আগে স্টক ও চূড়ান্ত ডেলিভারি চার্জ ম্যানুয়ালি নিশ্চিত করা হয়।',
    },
    contact: {
      eyebrow: 'BazarMart BD · কাস্টমার সাপোর্ট',
      title: 'যোগাযোগ করুন',
      subtitle: 'ডেলিভারি, ক্যাশ অন ডেলিভারি অর্ডার, কুপন বা পণ্যের বিবরণ নিয়ে কোনো প্রশ্ন আছে? WhatsApp-এ মেসেজ দিন, সরাসরি কল করুন বা নিচের ফর্ম পূরণ করুন।',
      waTitle: 'WhatsApp কাস্টমার সার্ভিস',
      waHint: 'সরাসরি চ্যাট শুরু করতে ট্যাপ করুন',
      callTitle: 'সরাসরি কল সাপোর্ট',
      emailTitle: 'ইমেইল সাপোর্ট',
      addressTitle: 'ঠিকানা',
      hoursTitle: 'খোলার সময়',
      facebookBtn: 'আমাদের ফেসবুক পেজ দেখুন',
      formTitle: 'মেসেজ পাঠান',
      formSubtitle: 'আপনার প্রশ্ন পাঠান — আমাদের টিম দ্রুত উত্তর দেবে।',
      successMsg: 'ধন্যবাদ! আপনার মেসেজটি আমাদের সাপোর্ট টিম নিরাপদে পেয়েছে।',
      fullName: 'পূর্ণ নাম *',
      email: 'ইমেইল *',
      mobileOptional: 'মোবাইল (ঐচ্ছিক)',
      subject: 'বিষয় *',
      message: 'মেসেজ *',
      sendBtn: 'মেসেজ পাঠান',
      sendingBtn: 'পাঠানো হচ্ছে...',
    },
    quickView: {
      selectOption: 'অপশন নির্বাচন করুন',
      viewFullDetails: 'সম্পূর্ণ বিবরণ দেখুন',
      inStockCount: 'টি স্টকে আছে',
      outOfStock: 'স্টক শেষ',
      close: 'কুইক ভিউ বন্ধ করুন',
    },
    admin: {
      title: 'অ্যাডমিন ড্যাশবোর্ড',
      subtitle: 'ম্যানুয়াল অর্ডার যাচাই, মূল্য নিশ্চিতকরণ, স্টক ও স্টোর সেটিংস।',
      manualModeBannerTitle: 'মাল্টি-সাপ্লায়ার যাচাই চালু আছে',
      manualModeBannerDesc: 'অর্ডারের পণ্য একাধিক সাপ্লায়ার (যেমন DropbazarBD বা ম্যানুয়াল ভেন্ডর) থেকে আসতে পারে। অর্ডার কনফার্ম করার আগে স্টক, দাম ও ডেলিভারি চার্জ যাচাই করুন।',
      tabOverview: 'সারসংক্ষেপ',
      tabOrders: 'অর্ডারসমূহ',
      tabProducts: 'পণ্যসমূহ',
      tabCategories: 'ক্যাটাগরি',
      tabCoupons: 'কুপন',
      tabBlog: 'ব্লগ',
      tabSettings: 'সেটিংস',
      tabContacts: 'বার্তাসমূহ',
      tabMigration: 'মাইগ্রেশন',
      kpiTotalOrders: 'মোট অর্ডার',
      kpiPendingReview: 'যাচাইয়ের অপেক্ষায়',
      kpiConfirmed: 'নিশ্চিত',
      kpiProcessing: 'প্রস্তুত হচ্ছে',
      kpiShipped: 'পাঠানো হয়েছে',
      kpiDelivered: 'ডেলিভারি সম্পন্ন',
      kpiCancelled: 'বাতিল',
      kpiEstRevenue: 'সম্ভাব্য আয় (সক্রিয়)',
      kpiVerifiedRevenue: 'যাচাইকৃত আয়',
      kpiLowStock: 'কম স্টক (≤৫)',
      reviewPendingNow: 'অপেক্ষমাণ অর্ডার দেখুন',
      filterAll: 'সকল অবস্থা',
      searchOrders: 'অর্ডার নম্বর, নাম, মোবাইল...',
      noOrdersFound: 'এই ফিল্টারে কোনো অর্ডার নেই।',
      customerVisibleNoteLabel: 'কাস্টমারের দেখার মতো রিভিউ নোট',
      customerVisibleNoteHint: 'কাস্টমার ট্র্যাকিং পেজে এই নোট দেখতে পারবেন। গোপন সাপ্লায়ার খরচ এখানে লিখবেন না।',
      quickConfirmDeduct: 'নিশ্চিত ও স্টক সমন্বয়',
      quickCancelRelease: 'বাতিল ও স্টক ফেরত',
      saveReview: 'অর্ডার রিভিউ সেভ করুন',
      deleteConfirmPrompt: 'স্থায়ীভাবে মুছতে চান?',
      stockInsufficientError: 'এই অর্ডার নিশ্চিত করতে পর্যাপ্ত স্টক নেই।',
      stockHistoryNote: 'অর্ডার অবস্থার সাথে স্টক নিরাপদে সমন্বয় করা হয়েছে।',
      estVsVerified: 'প্রাথমিক আনুমানিক বনাম যাচাইকৃত মূল্য',
      refreshData: 'তথ্য রিফ্রেশ',
      exportCsv: 'CSV ডাউনলোড',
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
