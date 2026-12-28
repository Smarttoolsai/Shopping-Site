import React from 'react';
import { usePageSeo } from '../context/StoreContext';
import { buildBreadcrumbSchema } from '../utils/seo';
import { SITE_CONFIG } from '../config/siteConfig';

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

const PAGE_DATA: Record<InfoPageKind, { title: string; subtitle: string; sections: SectionContent[] }> = {
  about: {
    title: 'About BazarMart BD',
    subtitle: SITE_CONFIG.tagline,
    sections: [
      {
        heading: 'Our Marketplace',
        body: [
          'BazarMart BD is a modern online shopping marketplace serving customers across Bangladesh, focusing on clear BDT pricing, straightforward navigation, and convenient Cash on Delivery.',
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
  },
  faq: {
    title: 'Frequently Asked Questions',
    subtitle: 'Quick answers about shopping, coupons, delivery, and order tracking at BazarMart BD.',
    sections: [
      {
        heading: 'How do I pay for an order?',
        body: ['We offer Cash on Delivery (COD) nationwide. You pay the confirmed order total when your parcel arrives at your delivery address.'],
      },
      {
        heading: 'Where do you deliver?',
        body: ['We deliver across all 8 divisions and 64 districts in Bangladesh, with fast Inside Dhaka (1–2 working days) and Outside Dhaka (3–5 working days) shipping options.'],
      },
      {
        heading: 'How do I use a coupon code?',
        body: ['If you have an active BazarMart BD promo code, enter it directly on any product page, in your cart, or during checkout and click Apply to verify your discount.'],
      },
      {
        heading: 'How can I track my order?',
        body: ['Sign in to your BazarMart BD account and visit the Track Order page to view live order updates. For quick help, you can also share your Order Number on WhatsApp.'],
      },
    ],
  },
  'shipping-policy': {
    title: 'Shipping & Delivery Policy',
    subtitle: 'Nationwide Bangladesh delivery coverage and checkout rate details.',
    sections: [
      {
        heading: 'Delivery Coverage & Estimates',
        body: [
          'Estimated delivery timelines vary by district and courier routing and are shown on each product page. Final dispatch timing is confirmed by our support team after order review.',
        ],
      },
      {
        heading: 'Shipping Charges',
        body: [
          'Delivery charges are displayed clearly during checkout based on your delivery area. Any final courier charge is confirmed with you before dispatch.',
        ],
      },
    ],
  },
  'return-policy': {
    title: 'Return & Refund Policy',
    subtitle: 'Clear guidelines covering damaged, defective, or incorrect items.',
    sections: [
      {
        heading: 'Return Review Window',
        body: [
          'Customers may submit a return review request within 7 days of delivery for items that arrive visibly damaged, defective, or different from the confirmed order.',
          'Products should remain unused with original packaging and accessories intact while the claim is reviewed.',
        ],
      },
      {
        heading: 'Refunds & Exchanges',
        body: [
          'Once approved, eligible returns are resolved promptly via replacement or refund using a mutually agreed payment method. Reach out on WhatsApp or call us anytime for assistance.',
        ],
      },
    ],
  },
  'privacy-policy': {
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
  },
  terms: {
    title: 'Terms & Conditions',
    subtitle: 'Terms governing use of BazarMart BD (https://bazarmartbd.com).',
    sections: [
      {
        heading: 'Pricing & Order Confirmation',
        body: [
          'All prices are displayed in Bangladeshi Taka (৳). Final prices, coupon discounts, stock availability, and delivery charges are confirmed by our team before dispatch.',
          'BazarMart BD reserves the right to confirm or adjust orders in case of stock changes or incomplete delivery details.',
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
  },
  'cookie-policy': {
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
  },
};

export const InfoPolicyPage: React.FC<{ kind: InfoPageKind }> = ({ kind }) => {
  const data = PAGE_DATA[kind];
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
            BazarMart BD · Information &amp; Policies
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
