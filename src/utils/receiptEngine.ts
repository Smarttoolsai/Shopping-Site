import { SITE_CONFIG } from '../config/siteConfig';
import type {
  Order,
  OrderPaymentStatus,
  OrderReceipt,
  OrderStatus,
  ReceiptIssuerInfo,
  ReceiptLanguage,
  ReceiptStage,
} from '../types/commerce';
import { formatOrderStatusLabel, isSafeDocumentId } from './validation';

const CONFIRMATION_ELIGIBLE_STATUSES = new Set<OrderStatus>([
  'Confirmed',
  'Processing',
  'Shipped',
  'Delivered',
]);

export function resolveReceiptLanguage(preferredLanguage?: string | null): ReceiptLanguage {
  if (preferredLanguage === 'en') return 'en';
  // Store default in LanguageContext is 'bn'
  return 'bn';
}

export function sanitizeReceiptOrderId(orderId: string): string {
  const raw = String(orderId || '').trim();
  if (!raw || raw.length > 105) {
    throw new Error('Invalid order ID for receipt generation.');
  }
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_');
  if (!cleaned || !isSafeDocumentId(cleaned)) {
    throw new Error('Invalid order ID for receipt generation.');
  }
  return cleaned;
}

export function buildDeterministicReceiptId(orderId: string, stage: ReceiptStage): string {
  const safeOrderId = sanitizeReceiptOrderId(orderId);
  return `rcpt_${safeOrderId}_${stage}`;
}

export function buildReceiptNumber(orderNumber: string, stage: ReceiptStage): string {
  const cleaned = String(orderNumber || '')
    .trim()
    .toUpperCase()
    .replace(/^BM-/, '')
    .replace(/[^A-Z0-9-]/g, '')
    .slice(0, 40);
  const core = cleaned || 'ORDER';
  return stage === 'confirmation' ? `BM-CFM-${core}` : `BM-DLV-${core}`;
}

export function canIssueReceipt(status: OrderStatus, stage: ReceiptStage): boolean {
  if (stage === 'confirmation') {
    return CONFIRMATION_ELIGIBLE_STATUSES.has(status);
  }
  return status === 'Delivered';
}

export function getReceiptIssuerInfo(): ReceiptIssuerInfo {
  return {
    brandName: SITE_CONFIG.brandName,
    tagline: SITE_CONFIG.tagline,
    address: SITE_CONFIG.contact.address,
    phoneDisplay: SITE_CONFIG.contact.phoneDisplay,
    whatsappDisplay: SITE_CONFIG.contact.whatsappDisplay,
    emailDisplay: SITE_CONFIG.contact.emailText,
    website: SITE_CONFIG.domain,
    logoPath: SITE_CONFIG.logoTransparentDarkUrl,
  };
}

function findLatestStatusTimestamp(order: Order, targetStatuses: OrderStatus[]): string | undefined {
  const history = Array.isArray(order.statusHistory) ? order.statusHistory : [];
  for (let i = history.length - 1; i >= 0; i -= 1) {
    const entry = history[i];
    if (entry && targetStatuses.includes(entry.status) && entry.timestamp) {
      return entry.timestamp;
    }
  }
  return undefined;
}

function resolveVerifiedAmounts(order: Order): {
  subtotal: number;
  discountAmount: number;
  deliveryCharge: number;
  total: number;
} {
  const useVerified = order.pricingVerified === true;
  const hasVerifiedSubtotal =
    useVerified && typeof order.verifiedSubtotal === 'number' && Number.isFinite(order.verifiedSubtotal);
  const hasVerifiedDiscount =
    useVerified && typeof order.verifiedDiscountAmount === 'number' && Number.isFinite(order.verifiedDiscountAmount);
  const hasVerifiedDelivery =
    useVerified && typeof order.verifiedDeliveryCharge === 'number' && Number.isFinite(order.verifiedDeliveryCharge);
  const hasVerifiedTotal =
    useVerified && typeof order.verifiedTotal === 'number' && Number.isFinite(order.verifiedTotal);

  const itemsSum = order.items.reduce(
    (sum, item) => sum + Math.max(0, Math.round(Number(item.unitPrice) || 0)) * Math.max(1, Math.round(Number(item.quantity) || 1)),
    0
  );

  const subtotal = Math.max(
    0,
    Math.round(hasVerifiedSubtotal ? Number(order.verifiedSubtotal) : Number(order.subtotal ?? itemsSum) || 0)
  );
  const deliveryCharge = Math.max(
    0,
    Math.round(hasVerifiedDelivery ? Number(order.verifiedDeliveryCharge) : Number(order.deliveryCharge) || 0)
  );
  const rawDiscount = Math.max(
    0,
    Math.round(hasVerifiedDiscount ? Number(order.verifiedDiscountAmount) : Number(order.discountAmount) || 0)
  );
  const discountAmount = Math.min(subtotal, rawDiscount);
  const recomputedTotal = Math.max(0, subtotal + deliveryCharge - discountAmount);
  const total = hasVerifiedTotal
    ? Math.max(0, Math.round(Number(order.verifiedTotal)))
    : recomputedTotal;

  return { subtotal, discountAmount, deliveryCharge, total };
}

export function createReceiptSnapshotFromOrder(
  order: Order,
  stage: ReceiptStage,
  options: {
    preferredLanguage?: string | null;
    nowIso?: string;
  } = {}
): OrderReceipt {
  if (!canIssueReceipt(order.status, stage)) {
    throw new Error(
      stage === 'confirmation'
        ? `Cannot issue a confirmation receipt when order status is "${order.status}".`
        : `Cannot issue a final delivery receipt when order status is "${order.status}".`
    );
  }

  const ownerId = String(order.ownerId || order.customerId || '').trim();
  if (!ownerId || !isSafeDocumentId(ownerId)) {
    throw new Error('Order is missing a valid customer ownerId.');
  }

  const nowIso = options.nowIso || new Date().toISOString();
  const language = resolveReceiptLanguage(options.preferredLanguage);
  const amounts = resolveVerifiedAmounts(order);

  // Preserve exact actual payment status — NEVER auto-mark COD as 'paid'.
  const paymentStatus: OrderPaymentStatus = order.paymentStatus || 'unpaid_cod_pending';

  const confirmedAt =
    findLatestStatusTimestamp(order, ['Confirmed']) ||
    order.verifiedAt ||
    (CONFIRMATION_ELIGIBLE_STATUSES.has(order.status) ? order.updatedAt || nowIso : undefined);

  const deliveredAt =
    stage === 'delivery'
      ? findLatestStatusTimestamp(order, ['Delivered']) || order.updatedAt || nowIso
      : undefined;

  const receiptItems = order.items.slice(0, 100).map((it) => {
    const qty = Math.max(1, Math.min(999, Math.round(Number(it.quantity) || 1)));
    const unitPrice = Math.max(0, Math.round(Number(it.unitPrice) || 0));
    const snapshot: OrderReceipt['items'][number] = {
      productId: String(it.productId || '').trim().slice(0, 128),
      sku: String(it.sku || '').trim().slice(0, 64),
      name: String(it.name || '').trim().slice(0, 180),
      quantity: qty,
      unitPrice,
      lineTotal: unitPrice * qty,
    };
    if (it.variantLabel?.trim()) {
      snapshot.variantLabel = it.variantLabel.trim().slice(0, 80);
    }
    return snapshot;
  });

  const receipt: OrderReceipt = {
    id: buildDeterministicReceiptId(order.id, stage),
    receiptNumber: buildReceiptNumber(order.orderNumber, stage),
    orderId: order.id,
    orderNumber: order.orderNumber,
    ownerId,
    stage,
    language,
    issuer: getReceiptIssuerInfo(),
    customerName: String(order.customerName || '').trim().slice(0, 120),
    customerMobile: String(order.mobile || '').trim().slice(0, 24),
    deliveryAddress: {
      division: String(order.address?.division || '').trim().slice(0, 60),
      district: String(order.address?.district || '').trim().slice(0, 60),
      upazila: String(order.address?.upazila || '').trim().slice(0, 80),
      fullAddress: String(order.address?.fullAddress || '').trim().slice(0, 300),
      ...(order.address?.instructions?.trim()
        ? { instructions: order.address.instructions.trim().slice(0, 240) }
        : {}),
    },
    deliveryZone: order.deliveryZone === 'inside-dhaka' ? 'inside-dhaka' : 'outside-dhaka',
    items: receiptItems,
    subtotal: amounts.subtotal,
    discountAmount: amounts.discountAmount,
    deliveryCharge: amounts.deliveryCharge,
    total: amounts.total,
    paymentMethod: 'COD',
    paymentStatus,
    orderStatus: order.status,
    pricingVerified: Boolean(order.pricingVerified),
    orderDate: order.createdAt || nowIso,
    issuedAt: nowIso,
    version: 1,
  };

  if (order.email?.trim()) {
    receipt.customerEmail = order.email.trim().slice(0, 180);
  }
  if (order.couponCode?.trim()) {
    receipt.couponCode = order.couponCode.trim().toUpperCase().slice(0, 32);
  }
  if (confirmedAt) {
    receipt.confirmedAt = confirmedAt;
  }
  if (deliveredAt) {
    receipt.deliveredAt = deliveredAt;
  }

  return receipt;
}

/**
 * Derives read-only fallback receipt previews directly from a verified Firestore Order
 * when the `/receipts` collection rules have not yet been manually deployed.
 */
export function deriveFallbackReceiptsFromOrder(
  order: Order,
  preferredLanguage?: string | null
): OrderReceipt[] {
  const results: OrderReceipt[] = [];
  if (canIssueReceipt(order.status, 'confirmation')) {
    try {
      results.push(
        createReceiptSnapshotFromOrder(order, 'confirmation', {
          preferredLanguage,
          nowIso: findLatestStatusTimestamp(order, ['Confirmed']) || order.verifiedAt || order.updatedAt,
        })
      );
    } catch {
      // Ignore if order lacks valid ownerId
    }
  }
  if (canIssueReceipt(order.status, 'delivery')) {
    try {
      results.push(
        createReceiptSnapshotFromOrder(order, 'delivery', {
          preferredLanguage,
          nowIso: findLatestStatusTimestamp(order, ['Delivered']) || order.updatedAt,
        })
      );
    } catch {
      // Ignore if order lacks valid ownerId
    }
  }
  return results;
}

export function buildReceiptPdfFilename(receipt: OrderReceipt, displayLanguage: ReceiptLanguage): string {
  const orderSlug = receipt.orderNumber.replace(/[^a-zA-Z0-9-]/g, '-');
  return `BazarMart-BD-${orderSlug}-${receipt.stage}-${displayLanguage}.pdf`;
}

const BENGALI_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];

export function toLocalizedDigits(input: string, lang: ReceiptLanguage): string {
  if (lang !== 'bn') return input;
  return input.replace(/\d/g, (d) => BENGALI_DIGITS[Number(d)] ?? d);
}

export function formatReceiptCurrency(amount: number, lang: ReceiptLanguage): string {
  const safe = Math.round(Number(amount) || 0);
  const formatted = safe.toLocaleString('en-BD');
  return `৳${toLocalizedDigits(formatted, lang)}`;
}

export function formatReceiptQuantity(qty: number, lang: ReceiptLanguage): string {
  return toLocalizedDigits(String(Math.max(1, Math.round(Number(qty) || 1))), lang);
}

export function formatReceiptDate(iso: string | undefined, lang: ReceiptLanguage): string {
  if (!iso) return '—';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  try {
    return parsed.toLocaleString(lang === 'bn' ? 'bn-BD' : 'en-GB', {
      year: 'numeric',
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return parsed.toISOString().slice(0, 16).replace('T', ' ');
  }
}

export function formatReceiptPaymentStatus(status: OrderPaymentStatus, lang: ReceiptLanguage): string {
  if (lang === 'bn') {
    switch (status) {
      case 'paid':
        return 'পরিশোধিত';
      case 'verified_cod':
        return 'ক্যাশ অন ডেলিভারি (যাচাইকৃত — প্রদেয় বাকি)';
      case 'refunded':
        return 'রিফান্ড সম্পন্ন';
      case 'unpaid_cod_pending':
      default:
        return 'অপরিশোধিত (ক্যাশ অন ডেলিভারি)';
    }
  }
  switch (status) {
    case 'paid':
      return 'Paid';
    case 'verified_cod':
      return 'COD Verified (Payment Pending)';
    case 'refunded':
      return 'Refunded';
    case 'unpaid_cod_pending':
    default:
      return 'Unpaid (COD Pending)';
  }
}

export function formatReceiptPaymentMethod(lang: ReceiptLanguage): string {
  return lang === 'bn' ? 'ক্যাশ অন ডেলিভারি (COD)' : 'Cash on Delivery (COD)';
}

export function formatReceiptDeliveryZone(
  zone: 'inside-dhaka' | 'outside-dhaka',
  lang: ReceiptLanguage
): string {
  if (lang === 'bn') {
    return zone === 'inside-dhaka' ? 'ঢাকার ভেতরে' : 'ঢাকার বাইরে';
  }
  return zone === 'inside-dhaka' ? 'Inside Dhaka' : 'Outside Dhaka';
}

export function formatReceiptOrderStatus(status: OrderStatus, lang: ReceiptLanguage): string {
  return formatOrderStatusLabel(status, lang);
}

export interface ReceiptLabels {
  confirmationTitle: string;
  deliveryTitle: string;
  confirmationSubtitle: string;
  deliverySubtitle: string;
  officialBadge: string;
  receiptNo: string;
  orderNo: string;
  orderDate: string;
  confirmationDate: string;
  deliveryDate: string;
  issuedAt: string;
  customerSection: string;
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  deliveryAddress: string;
  deliveryZone: string;
  instructions: string;
  orderInfoSection: string;
  paymentMethod: string;
  paymentStatus: string;
  orderStatus: string;
  pricingStatus: string;
  pricingVerifiedLabel: string;
  pricingPendingLabel: string;
  itemsSection: string;
  colSerial: string;
  colProduct: string;
  colQty: string;
  colUnitPrice: string;
  colSubtotal: string;
  summarySubtotal: string;
  summaryCouponDiscount: string;
  summaryDeliveryCharge: string;
  summaryGrandTotal: string;
  codNoteConfirmation: string;
  codNoteDeliveryUnpaid: string;
  codNotePaid: string;
  codNoteRefunded: string;
  supportSection: string;
  supportPhone: string;
  supportWhatsapp: string;
  supportEmail: string;
  supportWebsite: string;
  thankYouTitle: string;
  thankYouBody: string;
  originalRecordNote: string;
  translatedCopyBanner: string;
  electronicNotice: string;
  pageLabel: string;
  downloadPdf: string;
  downloadingPdf: string;
  printReceipt: string;
  closePreview: string;
  originalLanguageBadge: string;
  additionalCopyBadge: string;
  previewBadge: string;
  previewRecordNote: string;
  previewNoticeCustomer: string;
  viewBnCopy: string;
  viewEnCopy: string;
  rulesPendingNotice: string;
  confirmationStageShort: string;
  deliveryStageShort: string;
  skuLabel: string;
  variantLabel: string;
}

export function getReceiptLabels(lang: ReceiptLanguage): ReceiptLabels {
  if (lang === 'bn') {
    return {
      confirmationTitle: 'অর্ডার কনফার্মেশন রশিদ',
      deliveryTitle: 'চূড়ান্ত ডেলিভারি রশিদ',
      confirmationSubtitle: 'ম্যানুয়াল যাচাই শেষে নিশ্চিতকৃত অর্ডারের ডিজিটাল রশিদ',
      deliverySubtitle: 'অর্ডার ডেলিভারি সম্পন্ন হওয়ার চূড়ান্ত ডিজিটাল রশিদ',
      officialBadge: 'অফিশিয়াল ডিজিটাল রশিদ',
      receiptNo: 'রশিদ নম্বর',
      orderNo: 'অর্ডার নম্বর',
      orderDate: 'অর্ডারের তারিখ',
      confirmationDate: 'নিশ্চিতকরণের তারিখ',
      deliveryDate: 'ডেলিভারির তারিখ',
      issuedAt: 'ইস্যুর তারিখ',
      customerSection: 'গ্রাহকের তথ্য',
      customerName: 'নাম',
      customerPhone: 'মোবাইল',
      customerEmail: 'ইমেইল',
      deliveryAddress: 'ডেলিভারি ঠিকানা',
      deliveryZone: 'ডেলিভারি এলাকা',
      instructions: 'ডেলিভারি নির্দেশনা',
      orderInfoSection: 'অর্ডার ও পেমেন্ট তথ্য',
      paymentMethod: 'পেমেন্ট মাধ্যম',
      paymentStatus: 'পেমেন্ট স্ট্যাটাস',
      orderStatus: 'অর্ডার স্ট্যাটাস',
      pricingStatus: 'মূল্য যাচাই',
      pricingVerifiedLabel: 'যাচাইকৃত মূল্য',
      pricingPendingLabel: 'যাচাই প্রক্রিয়াধীন',
      itemsSection: 'অর্ডারকৃত পণ্যের বিবরণ',
      colSerial: 'ক্রম',
      colProduct: 'পণ্যের নাম',
      colQty: 'পরিমাণ',
      colUnitPrice: 'একক মূল্য',
      colSubtotal: 'মোট মূল্য',
      summarySubtotal: 'পণ্যের মোট মূল্য',
      summaryCouponDiscount: 'কুপন ছাড়',
      summaryDeliveryCharge: 'ডেলিভারি চার্জ',
      summaryGrandTotal: 'সর্বমোট প্রদেয়',
      codNoteConfirmation:
        'এটি একটি ক্যাশ অন ডেলিভারি (COD) অর্ডার। পণ্য হাতে পেয়ে যাচাই করার পর নির্ধারিত মূল্য পরিশোধ করুন।',
      codNoteDeliveryUnpaid:
        'অর্ডারটি ডেলিভারি সম্পন্ন হয়েছে। সিস্টেমে পেমেন্ট স্ট্যাটাস এখনো পরিশোধিত হিসেবে আপডেট করা হয়নি।',
      codNotePaid: 'এই অর্ডারের পেমেন্ট সফলভাবে পরিশোধিত হিসেবে রেকর্ড করা হয়েছে।',
      codNoteRefunded: 'এই অর্ডারের অর্থ ফেরত (রিফান্ড) সম্পন্ন হয়েছে।',
      supportSection: 'গ্রাহক সহায়তা ও যোগাযোগ',
      supportPhone: 'ফোন',
      supportWhatsapp: 'হোয়াটসঅ্যাপ',
      supportEmail: 'ইমেইল',
      supportWebsite: 'ওয়েবসাইট',
      thankYouTitle: 'BazarMart BD-এর সাথে কেনাকাটার জন্য আন্তরিক ধন্যবাদ!',
      thankYouBody:
        'ভবিষ্যতে যেকোনো সহায়তা বা তথ্যের জন্য অনুগ্রহ করে এই রশিদটি সংরক্ষণ করুন এবং যোগাযোগের সময় আপনার অর্ডার নম্বর উল্লেখ করুন।',
      originalRecordNote: 'মূল সংরক্ষিত রশিদ।',
      translatedCopyBanner:
        'অনুবাদিত অতিরিক্ত কপি — এটি মূল সংরক্ষিত রশিদ বা রশিদ নম্বর পরিবর্তন করে না। মূল রশিদের ভাষা:',
      electronicNotice:
        'এটি একটি ডিজিটালভাবে প্রস্তুতকৃত অর্ডার রশিদ। কোনো ভ্যাট, ট্যাক্স বা নিবন্ধন দাবি অন্তর্ভুক্ত নেই।',
      pageLabel: 'পৃষ্ঠা',
      downloadPdf: 'PDF ডাউনলোড করুন',
      downloadingPdf: 'PDF তৈরি হচ্ছে...',
      printReceipt: 'প্রিন্ট করুন',
      closePreview: 'বন্ধ করুন',
      originalLanguageBadge: 'মূল ভাষা',
      additionalCopyBadge: 'অতিরিক্ত ভাষার কপি',
      previewBadge: 'অর্ডার প্রিভিউ (অসংরক্ষিত)',
      previewRecordNote:
        'সাময়িক অর্ডার প্রিভিউ — এটি এখনো স্থায়ী অফিশিয়াল রশিদ হিসেবে ডাটাবেসে সংরক্ষিত হয়নি।',
      previewNoticeCustomer:
        'এটি আপনার অর্ডারের সাময়িক প্রিভিউ। স্থায়ী অফিশিয়াল ডিজিটাল রশিদ এখনো ডাটাবেসে সংরক্ষিত হয়নি।',
      viewBnCopy: 'বাংলা কপি',
      viewEnCopy: 'English Copy',
      rulesPendingNotice:
        'সার্ভার-সংরক্ষিত স্থায়ী রশিদ চালু করতে প্রস্তাবিত Firestore নিয়মগুলো ম্যানুয়ালি রিভিউ করে ডিপ্লয় করুন। এখন অসংরক্ষিত প্রিভিউ দেখানো হচ্ছে।',
      confirmationStageShort: 'কনফার্মেশন রশিদ',
      deliveryStageShort: 'ডেলিভারি রশিদ',
      skuLabel: 'SKU',
      variantLabel: 'ধরন',
    };
  }

  return {
    confirmationTitle: 'Order Confirmation Receipt',
    deliveryTitle: 'Final Delivery Receipt',
    confirmationSubtitle: 'Digital receipt for your manually verified and confirmed order',
    deliverySubtitle: 'Final digital receipt issued upon order delivery completion',
    officialBadge: 'Official Digital Receipt',
    receiptNo: 'Receipt No.',
    orderNo: 'Order No.',
    orderDate: 'Order Date',
    confirmationDate: 'Confirmation Date',
    deliveryDate: 'Delivery Date',
    issuedAt: 'Issued On',
    customerSection: 'Customer Information',
    customerName: 'Name',
    customerPhone: 'Contact',
    customerEmail: 'Email',
    deliveryAddress: 'Delivery Address',
    deliveryZone: 'Delivery Zone',
    instructions: 'Delivery Instructions',
    orderInfoSection: 'Order & Payment Summary',
    paymentMethod: 'Payment Method',
    paymentStatus: 'Payment Status',
    orderStatus: 'Order Status',
    pricingStatus: 'Price Verification',
    pricingVerifiedLabel: 'Verified Total',
    pricingPendingLabel: 'Verification Pending',
    itemsSection: 'Ordered Items',
    colSerial: '#',
    colProduct: 'Product',
    colQty: 'Qty',
    colUnitPrice: 'Unit Price',
    colSubtotal: 'Subtotal',
    summarySubtotal: 'Items Subtotal',
    summaryCouponDiscount: 'Coupon Discount',
    summaryDeliveryCharge: 'Delivery Charge',
    summaryGrandTotal: 'Grand Total',
    codNoteConfirmation:
      'This is a Cash on Delivery (COD) order. Please keep the payable amount ready when your parcel arrives.',
    codNoteDeliveryUnpaid:
      'Order has been marked Delivered. Payment status in the system is currently still recorded as pending/unpaid.',
    codNotePaid: 'Payment for this order has been recorded as Paid.',
    codNoteRefunded: 'Payment for this order has been recorded as Refunded.',
    supportSection: 'Customer Support & Contact',
    supportPhone: 'Phone',
    supportWhatsapp: 'WhatsApp',
    supportEmail: 'Email',
    supportWebsite: 'Website',
    thankYouTitle: 'Thank you for shopping with BazarMart BD!',
    thankYouBody:
      'Please keep this receipt for your records and mention your order number whenever contacting our support team.',
    originalRecordNote: 'Original issued receipt.',
    translatedCopyBanner:
      'Additional translated copy — does not alter the original receipt record or receipt number. Original receipt language:',
    electronicNotice:
      'This is a digitally generated order receipt. No tax, VAT, or registration claims are asserted.',
    pageLabel: 'Page',
    downloadPdf: 'Download PDF',
    downloadingPdf: 'Generating PDF...',
    printReceipt: 'Print Receipt',
    closePreview: 'Close',
    originalLanguageBadge: 'Original Language',
    additionalCopyBadge: 'Additional Language Copy',
    previewBadge: 'Order Preview (Not Persisted)',
    previewRecordNote:
      'Temporary order preview — not yet saved as a permanent official receipt in the database.',
    previewNoticeCustomer:
      'This is a temporary preview from your order record. A permanent official digital receipt has not been saved yet.',
    viewBnCopy: 'বাংলা কপি',
    viewEnCopy: 'English Copy',
    rulesPendingNotice:
      'To persist immutable receipt snapshots server-side, review and manually deploy the proposed receipt rules. Showing an unsaved preview in the meantime.',
    confirmationStageShort: 'Confirmation Receipt',
    deliveryStageShort: 'Delivery Receipt',
    skuLabel: 'SKU',
    variantLabel: 'Variant',
  };
}
