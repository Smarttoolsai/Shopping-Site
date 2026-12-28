import React from 'react';
import { usePageSeo, useStore } from '../context/StoreContext';
import { useLanguage } from '../context/LanguageContext';
import { buildBreadcrumbSchema } from '../utils/seo';
import { SITE_CONFIG } from '../config/siteConfig';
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
  heading: string;
  body: string[];
}

interface PageCopy {
  title: string;
  subtitle: string;
  sections: SectionContent[];
}

function buildPageData(
  kind: InfoPageKind,
  lang: 'bn' | 'en',
  rates: { insideDhaka: number; outsideDhaka: number; confirmed: boolean }
): PageCopy {
  const insideStr = formatCurrency(rates.insideDhaka, lang);
  const outsideStr = formatCurrency(rates.outsideDhaka, lang);
  const isBn = lang === 'bn';
  const pendingNote = rates.confirmed
    ? ''
    : isBn
      ? ' (বর্তমান রেটগুলো অ্যাডমিন কর্তৃক চূড়ান্ত নিশ্চিতকরণের অপেক্ষায় রয়েছে; ডিসপ্যাচের আগে আপনাকে চূড়ান্ত চার্জ জানিয়ে দেওয়া হবে।)'
      : ' (Current rates are pending final confirmation; our team confirms the final charge before dispatch.)';

  switch (kind) {
    case 'about':
      return isBn
        ? {
            title: 'BazarMart BD সম্পর্কে',
            subtitle: SITE_CONFIG.tagline,
            sections: [
              {
                heading: 'আমাদের মার্কেটপ্লেস',
                body: [
                  'BazarMart BD বাংলাদেশের গ্রাহকদের জন্য তৈরি একটি অনলাইন শপিং মার্কেটপ্লেস, যেখানে স্বচ্ছ টাকা (৳) মূল্য, সহজ নেভিগেশন এবং পূর্ণ ক্যাশ অন ডেলিভারি (COD) সুবিধা দেওয়া হয়।',
                  'ফ্যাশন, ইলেকট্রনিক্স, বিউটি, ঘড়ি, কিচেনওয়্যার এবং দৈনন্দিন প্রয়োজনীয় পণ্যগুলো সারা দেশে পৌঁছে দিতে আমরা কাজ করি।',
                ],
              },
              {
                heading: 'গ্রাহক সহায়তা ও ঠিকানা',
                body: [
                  `অফিস: ${SITE_CONFIG.contact.address}`,
                  `কল: ${SITE_CONFIG.contact.phoneDisplay} · WhatsApp: ${SITE_CONFIG.contact.whatsappDisplay} · ইমেইল: ${SITE_CONFIG.contact.emailText}`,
                  `সময়সূচি: ${SITE_CONFIG.contact.hours}।`,
                ],
              },
            ],
          }
        : {
            title: 'About BazarMart BD',
            subtitle: SITE_CONFIG.tagline,
            sections: [
              {
                heading: 'Our Marketplace',
                body: [
                  'BazarMart BD is a modern online shopping marketplace serving customers across Bangladesh, focusing on clear BDT pricing, straightforward navigation, and Full Cash on Delivery.',
                  'We curate everyday essentials across fashion, electronics, beauty, watches, kitchenware, and lifestyle categories so you can shop confidently from anywhere in the country.',
                ],
              },
              {
                heading: 'Customer Support & Location',
                body: [
                  `Office: ${SITE_CONFIG.contact.address}`,
                  `Direct Call: ${SITE_CONFIG.contact.phoneDisplay} · WhatsApp: ${SITE_CONFIG.contact.whatsappDisplay} · Email: ${SITE_CONFIG.contact.emailText}`,
                  `Business Hours: ${SITE_CONFIG.contact.hours}.`,
                ],
              },
            ],
          };

    case 'faq':
      return isBn
        ? {
            title: 'সচরাচর জিজ্ঞাসিত প্রশ্ন (FAQ)',
            subtitle: 'অর্ডার, পেমেন্ট, ডেলিভারি, রিটার্ন ও ট্র্যাকিং সম্পর্কিত সাধারণ উত্তর।',
            sections: [
              {
                heading: 'অর্ডারের পেমেন্ট কীভাবে করব?',
                body: [
                  'বর্তমানে আমরা শুধুমাত্র পূর্ণ ক্যাশ অন ডেলিভারি (Full COD) গ্রহণ করি। এখন পরিশোধ করতে হবে ৳০ — কোনো অগ্রিম পেমেন্ট বা অগ্রিম ডেলিভারি চার্জ নেওয়া হয় না। পণ্য হাতে পেয়ে ডিসকাউন্ট-পরবর্তী পণ্যের মূল্য ও প্রযোজ্য ডেলিভারি চার্জসহ সম্পূর্ণ টাকা পরিশোধ করবেন।',
                  'অনলাইন পেমেন্ট (bKash/Nagad/কার্ড) বর্তমানে চালু নেই।',
                ],
              },
              {
                heading: 'ডেলিভারি চার্জ কত? ফ্রি ডেলিভারি কি আছে?',
                body: [
                  `বর্তমানে ফ্রি ডেলিভারি চালু নেই। ডেলিভারি চার্জ: ঢাকার ভেতরে ${insideStr} এবং ঢাকার বাইরে ${outsideStr}${pendingNote}`,
                  'চেকআউটে আপনার নির্বাচিত জেলা অনুযায়ী সঠিক ডেলিভারি চার্জ দেখানো হয়।',
                ],
              },
              {
                heading: 'কোথায় ডেলিভারি দেওয়া হয় এবং কত সময় লাগে?',
                body: [
                  'আমরা বাংলাদেশের ৮টি বিভাগ ও ৬৪টি জেলায় ডেলিভারি করি। ডেলিভারির আনুমানিক সময় জেলা ও কুরিয়ার রুটের ওপর নির্ভর করে; অর্ডার যাচাইয়ের পর আমাদের টিম আপনাকে নিশ্চিত সময় জানিয়ে দেয়।',
                ],
              },
              {
                heading: 'কুপন কোড কীভাবে ব্যবহার করব?',
                body: [
                  'আপনার কাছে সক্রিয় কোনো কুপন কোড থাকলে প্রোডাক্ট পেজ, কার্ট অথবা চেকআউট পেজে কোডটি লিখে "প্রয়োগ করুন" বাটনে ক্লিক করুন।',
                ],
              },
              {
                heading: 'অর্ডার ট্র্যাক করতে কি লগইন করতে হবে?',
                body: [
                  'হ্যাঁ, নিরাপত্তার জন্য অর্ডার ট্র্যাক করতে আপনার BazarMart BD অ্যাকাউন্টে লগইন করে "অর্ডার ট্র্যাক" পেজে যেতে হবে। দ্রুত সহায়তার জন্য অর্ডার নম্বরটি আমাদের WhatsApp-এও পাঠাতে পারেন।',
                ],
              },
            ],
          }
        : {
            title: 'Frequently Asked Questions',
            subtitle: 'Quick answers about shopping, Full COD payment, delivery, and order tracking at BazarMart BD.',
            sections: [
              {
                heading: 'How do I pay for an order?',
                body: [
                  'We currently accept Full Cash on Delivery (COD) only. Pay now is ৳0 — there is no mandatory advance payment or advance delivery charge. You pay the product total (after any valid discount) plus the applicable delivery charge when your parcel arrives.',
                  'Online payments (bKash/Nagad/cards) are not currently enabled.',
                ],
              },
              {
                heading: 'What are the delivery charges? Is free delivery available?',
                body: [
                  `Free delivery is currently disabled. Delivery charge: Inside Dhaka ${insideStr} and Outside Dhaka ${outsideStr}${pendingNote}`,
                  'Checkout displays the exact delivery charge matching your selected delivery zone and district.',
                ],
              },
              {
                heading: 'Where do you deliver and how long does it take?',
                body: [
                  'We deliver across all 8 divisions and 64 districts in Bangladesh. Estimated dispatch and arrival times depend on your district and courier routing and are confirmed by our team after order review.',
                ],
              },
              {
                heading: 'How do I use a coupon code?',
                body: [
                  'If you have an active BazarMart BD promo code, enter it directly on any product page, in your cart, or during checkout and click Apply to verify your discount.',
                ],
              },
              {
                heading: 'Do I need to sign in to track my order?',
                body: [
                  'Yes. For privacy and order security, sign in to your BazarMart BD account and visit the Track Order page to view live order updates. You can also share your Order Number on WhatsApp for quick help.',
                ],
              },
            ],
          };

    case 'shipping-policy':
      return isBn
        ? {
            title: 'শিপিং ও ডেলিভারি নীতি',
            subtitle: 'সারা বাংলাদেশে ডেলিভারি কভারেজ, চার্জ ও পেমেন্টের নিয়মাবলি।',
            sections: [
              {
                heading: 'ডেলিভারি এলাকা ও চার্জ',
                body: [
                  `ঢাকার ভেতরে: ${insideStr} · ঢাকার বাইরে: ${outsideStr}${pendingNote}`,
                  'বর্তমানে কোনো ফ্রি ডেলিভারি বা ফ্রি-ডেলিভারি থ্রেশহোল্ড চালু নেই। চেকআউট ও অর্ডার সামারিতে পণ্যের মূল্য, ডিসকাউন্ট ও প্রযোজ্য ডেলিভারি চার্জ স্পষ্টভাবে আলাদা করে দেখানো হয়।',
                ],
              },
              {
                heading: 'পেমেন্ট পদ্ধতি (পূর্ণ ক্যাশ অন ডেলিভারি)',
                body: [
                  'সকল অর্ডার পূর্ণ ক্যাশ অন ডেলিভারিতে (COD) সম্পন্ন হয়। অর্ডার করার সময় কোনো অগ্রিম পেমেন্ট বা অগ্রিম ডেলিভারি চার্জ দিতে হয় না (এখন পরিশোধ: ৳০)। পণ্য হাতে পাওয়ার সময় সর্বমোট টাকা পরিশোধ করবেন।',
                ],
              },
              {
                heading: 'ডেলিভারি সময়সূচি',
                body: [
                  'বাংলাদেশের ৮টি বিভাগ ও ৬৪টি জেলায় কুরিয়ারের মাধ্যমে ডেলিভারি করা হয়। প্রকৃত ডেলিভারি সময় জেলা, আবহাওয়া ও কুরিয়ার রুটের ওপর নির্ভর করে এবং অর্ডার রিভিউ করার পর আমাদের সাপোর্ট টিম তা নিশ্চিত করে।',
                ],
              },
            ],
          }
        : {
            title: 'Shipping & Delivery Policy',
            subtitle: 'Nationwide Bangladesh delivery coverage, transparent charges, and Full COD terms.',
            sections: [
              {
                heading: 'Delivery Zones & Charges',
                body: [
                  `Inside Dhaka: ${insideStr} · Outside Dhaka: ${outsideStr}${pendingNote}`,
                  'Free delivery and free-delivery thresholds are currently disabled. Product subtotal, applicable discount, and delivery charge are itemized clearly in your cart and checkout summary.',
                ],
              },
              {
                heading: 'Payment Terms (Full Cash on Delivery)',
                body: [
                  'All orders use Full Cash on Delivery (COD). Pay now is ৳0 — no mandatory advance payment or advance delivery charge is required. The full confirmed order total is payable upon delivery.',
                ],
              },
              {
                heading: 'Delivery Timing',
                body: [
                  'We ship across all 8 divisions and 64 districts in Bangladesh via courier partners. Estimated delivery windows depend on district and courier routing and are confirmed by our support team after order review.',
                ],
              },
            ],
          };

    case 'return-policy':
      return isBn
        ? {
            title: 'রিটার্ন ও রিফান্ড নীতি',
            subtitle: 'ক্ষতিগ্রস্ত, ত্রুটিপূর্ণ বা ভুল পণ্য সংক্রান্ত রিটার্ন নির্দেশিকা।',
            sections: [
              {
                heading: 'ক্ষতিগ্রস্ত, ত্রুটিপূর্ণ বা ভুল পণ্য',
                body: [
                  'কোনো পণ্য ক্ষতিগ্রস্ত, ত্রুটিপূর্ণ বা নিশ্চিতকৃত অর্ডারের চেয়ে ভিন্নভাবে পৌঁছালে ডেলিভারির ৭ দিনের মধ্যে রিটার্ন রিভিউ অনুরোধ জমা দিতে পারবেন।',
                  'রিভিউ চলাকালীন পণ্যটি অব্যবহৃত অবস্থায় এবং মূল প্যাকেজিং ও আনুষঙ্গিক সামগ্রীসহ অক্ষত রাখা প্রয়োজন। অনুগ্রহ করে অর্ডার নম্বরসহ ছবি বা ভিডিও আমাদের সাপোর্ট টিমকে পাঠান।',
                ],
              },
              {
                heading: 'পছন্দ পরিবর্তন (Change of Mind)',
                body: [
                  'পছন্দ পরিবর্তনের ক্ষেত্রে রিটার্ন বা এক্সচেঞ্জ পণ্যের ধরন ও সাপ্লায়ার শর্তের ওপর নির্ভর করে এবং ডেলিভারির আগে বা পরে আমাদের সাপোর্ট টিমের যাচাই সাপেক্ষে নিশ্চিত করা হয়।',
                ],
              },
              {
                heading: 'রিপ্লেসমেন্ট ও রিফান্ড',
                body: [
                  'রিভিউ অনুমোদিত হলে উপযুক্ত ক্ষেত্রে রিপ্লেসমেন্ট অথবা পারস্পরিক সম্মত উপায়ে রিফান্ড প্রক্রিয়া সম্পন্ন করা হয়। যেকোনো সহায়তার জন্য সরাসরি কল বা WhatsApp-এ যোগাযোগ করুন।',
                ],
              },
            ],
          }
        : {
            title: 'Return & Refund Policy',
            subtitle: 'Clear guidelines covering damaged, defective, incorrect, and change-of-mind requests.',
            sections: [
              {
                heading: 'Damaged, Defective, or Incorrect Items',
                body: [
                  'You may submit a return review request within 7 days of delivery for items that arrive visibly damaged, defective, or different from the confirmed order.',
                  'Products should remain unused with original packaging and accessories intact while the claim is reviewed. Please share your order number along with clear photos or video with our support team.',
                ],
              },
              {
                heading: 'Change-of-Mind Requests',
                body: [
                  'Change-of-mind returns or exchanges depend on product category and condition and are subject to review and confirmation by our support team. Please contact us before returning any item.',
                ],
              },
              {
                heading: 'Refunds & Exchanges',
                body: [
                  'Once approved, eligible claims are resolved via replacement or refund using a mutually agreed payment method. Reach out via phone or WhatsApp for assistance.',
                ],
              },
            ],
          };

    case 'privacy-policy':
      return isBn
        ? {
            title: 'প্রাইভেসি পলিসি',
            subtitle: 'BazarMart BD কীভাবে আপনার তথ্য সুরক্ষিত ও ব্যবহার করে।',
            sections: [
              {
                heading: 'আমরা যে তথ্য সংগ্রহ করি',
                body: [
                  'অর্ডার বা অ্যাকাউন্ট তৈরি করার সময় অর্ডার প্রসেসিং ও ডেলিভারির জন্য আপনার নাম, বাংলাদেশি মোবাইল নম্বর, ঐচ্ছিক ইমেইল ও ডেলিভারি ঠিকানা সংগ্রহ করা হয়।',
                  'অ্যাকাউন্ট পাসওয়ার্ড নিরাপদভাবে এনক্রিপ্টেড থাকে এবং কখনোই সাধারণ টেক্সট হিসেবে সংরক্ষণ করা হয় না।',
                ],
              },
              {
                heading: 'তথ্যের সুরক্ষা',
                body: [
                  'অর্ডার ও যোগাযোগের তথ্য শুধুমাত্র অর্ডার পূর্ণতা, ডেলিভারি সমন্বয় এবং গ্রাহক সহায়তার কাজে ব্যবহৃত হয়।',
                  'চেকআউটে ঐচ্ছিক ঠিকানা সার্চে Google Maps ব্যবহৃত হতে পারে। কেবল আপনার নিশ্চিত করা ঠিকানার টেক্সট অর্ডারের সাথে সংরক্ষিত হয়। এটি Google-এর প্রাইভেসি পলিসি (https://policies.google.com/privacy) অনুসরণ করে।',
                ],
              },
            ],
          }
        : {
            title: 'Privacy Policy',
            subtitle: 'How BazarMart BD protects and uses customer information.',
            sections: [
              {
                heading: 'Information We Collect',
                body: [
                  'When you place an order or register an account, we collect your name, Bangladesh mobile number, optional email address, and delivery address strictly to process and deliver your order.',
                  'Account passwords are protected securely and are never stored in plain text.',
                ],
              },
              {
                heading: 'Data Protection',
                body: [
                  'Order and contact details are used solely for order fulfillment, delivery coordination, and customer support.',
                  'Optional checkout address search uses Google Maps to help suggest Bangladesh delivery addresses. Only the final address text you confirm is saved with your order. Use of address search is also subject to Google’s Privacy Policy (https://policies.google.com/privacy).',
                ],
              },
            ],
          };

    case 'terms':
      return isBn
        ? {
            title: 'শর্তাবলি (Terms & Conditions)',
            subtitle: 'BazarMart BD (https://bazarmartbd.com) ব্যবহারের সাধারণ শর্তাবলি।',
            sections: [
              {
                heading: 'মূল্য, পেমেন্ট ও অর্ডার নিশ্চিতকরণ',
                body: [
                  'সকল মূল্য বাংলাদেশি টাকায় (৳) প্রদর্শিত হয়। বর্তমানে শুধুমাত্র পূর্ণ ক্যাশ অন ডেলিভারি (Pay now ৳০) চালু রয়েছে এবং ফ্রি ডেলিভারি চালু নেই।',
                  'স্টক প্রাপ্যতা, কুপন ডিসকাউন্ট ও ডেলিভারি চার্জ ডিসপ্যাচের আগে আমাদের টিম কর্তৃক নিশ্চিত করা হয়।',
                ],
              },
              {
                heading: 'ট্রেডমার্ক ও মালিকানা',
                body: [
                  'BazarMart BD ও এর মৌলিক ব্র্যান্ডিং উপাদানগুলো এই প্ল্যাটফর্মের নিজস্ব। তৃতীয় পক্ষের পণ্যের নাম ও ট্রেডমার্ক সংশ্লিষ্ট মালিকের অধীন।',
                ],
              },
              {
                heading: 'ম্যাপস ও ঠিকানা সার্চ শর্তাবলি',
                body: [
                  'চেকআউটে ঐচ্ছিক ঠিকানা সার্চ Google Maps Platform দ্বারা পরিচালিত। এটি ব্যবহার করে আপনি Google Maps/Google Earth Additional Terms of Service (https://cloud.google.com/maps-platform/terms) মেনে নিচ্ছেন।',
                ],
              },
            ],
          }
        : {
            title: 'Terms & Conditions',
            subtitle: 'Terms governing use of BazarMart BD (https://bazarmartbd.com).',
            sections: [
              {
                heading: 'Pricing & Order Confirmation',
                body: [
                  'All prices are displayed in Bangladeshi Taka (৳). Orders currently operate on Full Cash on Delivery (Pay now ৳0) with free delivery disabled.',
                  'Final prices, coupon discounts, stock availability, and delivery charges are confirmed by our team before dispatch.',
                ],
              },
              {
                heading: 'Trademarks & Ownership',
                body: [
                  'BazarMart BD and its original branding elements identify this shopping platform. Third-party product names and trademarks remain the property of their respective owners.',
                ],
              },
              {
                heading: 'Maps & Address Search Terms',
                body: [
                  'Optional checkout address suggestions are powered by Google Maps Platform. By using the address search box, you agree to be bound by the Google Maps/Google Earth Additional Terms of Service (https://cloud.google.com/maps-platform/terms).',
                ],
              },
            ],
          };

    case 'cookie-policy':
      return isBn
        ? {
            title: 'কুকি ও ব্রাউজার স্টোরেজ নীতি',
            subtitle: 'ব্রাউজার স্টোরেজ কীভাবে আপনার শপিং অভিজ্ঞতায় সাহায্য করে।',
            sections: [
              {
                heading: 'প্রয়োজনীয় ব্রাউজার স্টোরেজ',
                body: [
                  'BazarMart BD আপনার শপিং কার্ট, উইশলিস্ট, সম্প্রতি দেখা পণ্য, সাম্প্রতিক সার্চ, কুপন নির্বাচন ও ডেলিভারি এলাকা আপনার ব্রাউজারে সংরক্ষণ করে যাতে পরের ভিজিটে এগুলো প্রস্তুত থাকে।',
                  'আপনার লগইন সেশন নিরাপদভাবে পরিচালিত হয় এবং সাইন আউট করলে মুছে যায়।',
                ],
              },
            ],
          }
        : {
            title: 'Cookie & Browser Storage Policy',
            subtitle: 'How browser storage supports your shopping experience.',
            sections: [
              {
                heading: 'Essential Browser Storage',
                body: [
                  'BazarMart BD stores your shopping cart, wishlist, recently viewed products, recent searches, coupon selection, and delivery zone locally in your browser so they stay ready across visits.',
                  'Your login session is handled securely and cleared when you sign out.',
                ],
              },
            ],
          };
  }
}

export const InfoPolicyPage: React.FC<{ kind: InfoPageKind }> = ({ kind }) => {
  const { settings } = useStore();
  const { lang } = useLanguage();
  const data = buildPageData(kind, lang, {
    insideDhaka: Number.isFinite(settings.deliveryChargeInsideDhaka)
      ? settings.deliveryChargeInsideDhaka
      : 70,
    outsideDhaka: Number.isFinite(settings.deliveryChargeOutsideDhaka)
      ? settings.deliveryChargeOutsideDhaka
      : 130,
    confirmed: settings.deliveryRatesConfirmed === true,
  });

  usePageSeo(data.title, data.subtitle, {
    canonicalPath: `/${kind}`,
    structuredData: buildBreadcrumbSchema([
      { name: 'Home', path: '/' },
      { name: data.title, path: `/${kind}` },
    ]),
  });

  return (
    <main className="max-w-3xl mx-auto px-4 lg:px-6 py-10">
      <div className="bg-white rounded-2xl border border-[#D5D9D9] p-6 sm:p-10 space-y-6 shadow-sm">
        <div className="border-b border-[#E5E7EB] pb-5">
          <p className="text-xs font-bold text-[#007185] uppercase tracking-wide mb-1">
            {lang === 'bn'
              ? 'BazarMart BD · তথ্য ও নীতিমালা'
              : 'BazarMart BD · Information & Policies'}
          </p>
          <h1 className="font-display text-3xl font-extrabold text-[#0F1111]">{data.title}</h1>
          <p className="text-sm text-[#565959] mt-2">{data.subtitle}</p>
        </div>

        <div className="space-y-6">
          {data.sections.map((sec) => (
            <section key={sec.heading} className="space-y-2">
              <h2 className="font-display text-lg font-bold text-[#0F1111]">{sec.heading}</h2>
              {sec.body.map((para, i) => (
                <p key={i} className="text-sm text-[#374151] leading-relaxed">
                  {para}
                </p>
              ))}
            </section>
          ))}
        </div>
      </div>
    </main>
  );
};
