import type {
  AdminProduct,
  ProductAvailability,
  ProductCostRecord,
  ProductStatus,
  ProductSupplierMappingRecord,
  ProductVariant,
  SupplierConfigRecord,
  SupplierConnectionState,
  SupplierFulfillmentMode,
  VariantSupplierMapping,
} from '../types/commerce';
import { bdtToPaisa, assertNonNegativePaisa } from './money';
import { isSafeDocumentId, isValidImageUrl } from './validation';

export const VALID_SUPPLIER_ID_RE = /^[a-z0-9_-]{1,48}$/;

/**
 * Blocks accidental storage of credentials, tokens, or secrets in Firestore documents
 * or frontend supplier configuration forms.
 */
const FORBIDDEN_SECRET_KEY_RE =
  /(api[_-]?key|api[_-]?secret|access[_-]?token|refresh[_-]?token|bearer|client[_-]?secret|webhook[_-]?secret|private[_-]?key|password|passcode|credential|authorization)/i;

export function validateSupplierId(raw: string): string {
  const cleaned = String(raw || '').trim().toLowerCase();
  if (!VALID_SUPPLIER_ID_RE.test(cleaned)) {
    throw new Error(
      'Supplier ID must be 1–48 characters using lowercase letters, numbers, dashes, or underscores.'
    );
  }
  return cleaned;
}

export function isValidSupplierId(raw: string): boolean {
  return VALID_SUPPLIER_ID_RE.test(String(raw || '').trim().toLowerCase());
}

export function hasForbiddenSecretFields(input: Record<string, unknown>): string[] {
  const flagged: string[] = [];
  const visit = (obj: Record<string, unknown>, prefix = '') => {
    for (const [key, value] of Object.entries(obj)) {
      const path = prefix ? `${prefix}.${key}` : key;
      if (FORBIDDEN_SECRET_KEY_RE.test(key)) {
        flagged.push(path);
      }
      if (value && typeof value === 'object' && !Array.isArray(value)) {
        visit(value as Record<string, unknown>, path);
      }
    }
  };
  visit(input);
  return flagged;
}

export function resolveHonestConnectionState(params: {
  id: string;
  active: boolean;
  fulfillmentMode: SupplierFulfillmentMode;
  backendVerified?: boolean;
}): SupplierConnectionState {
  if (!params.active) return 'disabled';
  if (params.id === 'manual' || params.fulfillmentMode === 'manual') {
    return 'manual_ready';
  }
  if (params.fulfillmentMode === 'assisted_manual') {
    return 'manual_ready';
  }
  if (params.fulfillmentMode === 'api_disabled') {
    return 'disabled';
  }
  // Never report an external supplier as connected unless verified by a trusted backend.
  return params.backendVerified === true ? 'not_configured' : 'pending_backend_api';
}

export interface ResellerPlatformRuleProfile {
  id: string;
  name: string;
  website?: string;
  integrationMode: 'api_assisted' | 'assisted_manual' | 'in_house';
  insideDhakaFee: string;
  outsideDhakaFee: string;
  deliveryTime: string;
  codFeeRule: string;
  advanceDeliveryRuleBn: string;
  advanceDeliveryRuleEn: string;
  returnRtoRuleBn: string;
  returnRtoRuleEn: string;
  unboxingRuleBn: string;
  unboxingRuleEn: string;
  payoutRuleBn: string;
  payoutRuleEn: string;
  notesBn: string;
  notesEn: string;
}

/**
 * Industry & public guideline reference profiles for running a multi-reseller
 * Bangladesh store safely. Always confirm final terms inside each platform's own panel.
 */
export const RESELLER_PLATFORM_RULES: ResellerPlatformRuleProfile[] = [
  {
    id: 'dropbazarbd',
    name: 'DropbazarBD',
    website: 'https://dropbazarbd.com/',
    integrationMode: 'api_assisted',
    insideDhakaFee: '৳70 – ৳80',
    outsideDhakaFee: '৳130 – ৳150',
    deliveryTime: 'Dhaka 1–2d · Outside 2–4d',
    codFeeRule: '~1% courier cash handling fee',
    advanceDeliveryRuleBn:
      'ঢাকার বাইরে ও হাই-ভ্যালু অর্ডারে ডেলিভারি চার্জ অগ্রিম নিলে ফেক অর্ডার/RTO কমে; সাপ্লায়ার ওয়ালেটেও অগ্রিম কুরিয়ার চার্জ লাগতে পারে।',
    advanceDeliveryRuleEn:
      'Taking delivery fee in advance for Outside Dhaka / high-value orders cuts fake orders & RTO deductions.',
    returnRtoRuleBn:
      'গ্রাহক পার্সেল রিসিভ না করলে (RTO) অর্ধেক বা পূর্ণ ডেলিভারি চার্জ রিসেলার ওয়ালেট থেকে কাটা হতে পারে।',
    returnRtoRuleEn:
      'Refused COD parcels (RTO) may incur partial or full return shipping deductions from wallet.',
    unboxingRuleBn:
      'ভুল বা নষ্ট পণ্যের অভিযোগ ডেলিভারির ২৪–৭২ ঘণ্টার মধ্যে আনবক্সিং ভিডিও ও ছবিসহ জমা দিতে হয়।',
    unboxingRuleEn:
      'Report damaged/wrong items within 24–72h with clear unboxing video and photo proof.',
    payoutRuleBn:
      'ডেলিভারি সম্পন্ন ও কুরিয়ার সেটেলমেন্টের পর লাভ (প্রফিট) bKash/Nagad/ব্যাংকে উত্তোলন করা যায় (প্ল্যাটফর্মের নির্ধারিত সময়ে)।',
    payoutRuleEn:
      'Reseller margin unlocks after Delivered status and courier settlement via bKash/Nagad/Bank.',
    notesBn: 'প্রোডাক্ট ব্রাউজ ও ম্যানুয়াল অর্ডার ড্রাফট প্রস্তুত আছে; লাইভ API ক্রিডেনশিয়াল সার্ভারে সেট থাকলে তবেই অটো-সিঙ্ক চালু হয়।',
    notesEn: 'Assisted panel available; live API calls require verified server-side credentials.',
  },
  {
    id: 'shopemart',
    name: 'ShopeMart Bangladesh',
    website: 'https://shopemart.com.bd/',
    integrationMode: 'assisted_manual',
    insideDhakaFee: '৳70 – ৳90',
    outsideDhakaFee: '৳130 – ৳160',
    deliveryTime: 'Dhaka 1–2d · Outside 2–5d',
    codFeeRule: 'Included or ~1% COD handling',
    advanceDeliveryRuleBn:
      'প্ল্যাটফর্মের প্রোডাক্ট পলিসি অনুযায়ী অনেক সময় ঢাকার বাইরে অগ্রিম ডেলিভারি চার্জ রাখা নিরাপদ।',
    advanceDeliveryRuleEn:
      'Recommended to offer optional advance delivery fee for Outside Dhaka and heavy parcels.',
    returnRtoRuleBn:
      'ডেলিভারি ম্যান চলে যাওয়ার পর “মতামত পরিবর্তন” রিটার্ন সাধারণত গ্রহণযোগ্য নয়; রিটার্ন চার্জ প্রযোজ্য।',
    returnRtoRuleEn:
      'No “change of mind” after rider leaves; return shipping charges apply on rejected parcels.',
    unboxingRuleBn:
      'রিসিভ করার সময় অবশ্যই ডেলিভারি ম্যানের সামনে চেক করুন বা আনবক্সিং ভিডিও সংরক্ষণ করুন।',
    unboxingRuleEn:
      'Check in front of delivery rider or keep unboxing video for replacement claims.',
    payoutRuleBn:
      'ডেলিভারড হওয়ার পর রিসেলার অ্যাকাউন্ট ব্যালেন্সে লাভ যোগ হয় এবং MFS/ব্যাংকে পেআউট নেওয়া যায়।',
    payoutRuleEn:
      'Profit credited to reseller balance post-delivery for withdrawal via MFS/Bank.',
    notesBn: 'অর্ডার ডিটেইলস থেকে এক-ক্লিকে কপি করে ShopeMart প্যানেলে ম্যানুয়ালি সাবমিট করুন।',
    notesEn: 'Use one-click Copy Supplier Order from Orders tab to submit manually.',
  },
  {
    id: 'resellkori',
    name: 'ResellKori',
    integrationMode: 'assisted_manual',
    insideDhakaFee: '৳70 – ৳80',
    outsideDhakaFee: '৳120 – ৳150',
    deliveryTime: 'Dhaka 1–2d · Outside 2–4d',
    codFeeRule: '~1% courier COD fee',
    advanceDeliveryRuleBn:
      'অগ্রিম ডেলিভারি চার্জ বাধ্যতামূলক না হলেও নতুন বা অজানা কাস্টমারের ক্ষেত্রে নেওয়া উত্তম।',
    advanceDeliveryRuleEn:
      'Often optional; strongly advised for first-time buyers or risky delivery zones.',
    returnRtoRuleBn:
      'ফেইক অর্ডার বা রিসিভ রিজেকশনে ডেলিভারি চার্জ রিসেলারের অ্যাকাউন্ট থেকে কাটা যায়।',
    returnRtoRuleEn:
      'Rejected/fake COD orders deduct courier delivery & return fees from reseller account.',
    unboxingRuleBn:
      'ক্ষতিগ্রস্ত বা ভুল পণ্য হলে ২৪–৪৮ ঘণ্টার মধ্যে ছবি/ভিডিও প্রমাণসহ সাপোর্টে জানাতে হবে।',
    unboxingRuleEn:
      'Report defective/wrong product within 24–48h with photo/video evidence.',
    payoutRuleBn:
      'বিকাশ/নগদ/ব্যাংকের মাধ্যমে নির্ধারিত সাপ্তাহিক বা রিকোয়েস্ট পেআউট চক্রে লাভ তোলা যায়।',
    payoutRuleEn:
      'Withdraw profit via bKash/Nagad/Bank following the platform payout schedule.',
    notesBn: 'সর্বশেষ সাবস্ক্রিপশন ফি, প্যাকেজিং চার্জ ও পেআউট সময়সীমা ResellKori অ্যাকাউন্টে যাচাই করে নিন।',
    notesEn: 'Verify current membership/packaging fee and payout timeline in ResellKori T&C.',
  },
  {
    id: 'amardeal',
    name: 'AmarDeal',
    integrationMode: 'assisted_manual',
    insideDhakaFee: '৳70 – ৳90',
    outsideDhakaFee: '৳130 – ৳150',
    deliveryTime: 'Dhaka 1–2d · Outside 3–5d',
    codFeeRule: 'COD ~1% – 1.2% (courier)',
    advanceDeliveryRuleBn:
      'বড় অঙ্কের বা কাস্টম পণ্যে ডেলিভারি চার্জ + আংশিক অগ্রিম নেওয়া ঝুঁকি কমায়।',
    advanceDeliveryRuleEn:
      'Take advance delivery charge (and optional partial advance) on high-value/bulk items.',
    returnRtoRuleBn:
      'পণ্য ত্রুটিপূর্ণ না হলে রিটার্ন বা এক্সচেঞ্জ শিপিং চার্জ গ্রাহক/রিসেলারকে বহন করতে হয়।',
    returnRtoRuleEn:
      'Non-defective returns or exchanges require sender/buyer to bear courier cost.',
    unboxingRuleBn:
      'অবশ্যই প্যাকেট খোলার আনবক্সিং ভিডিও ও ইনভয়েস ছবি সংরক্ষণ করতে বলুন।',
    unboxingRuleEn:
      'Always request customers to record an unboxing video with invoice visible.',
    payoutRuleBn:
      'সফল ডেলিভারির ৩–১০ কার্যদিবসের মধ্যে (কুরিয়ার সেটেলমেন্ট অনুযায়ী) পেআউট নিষ্পত্তি হয়।',
    payoutRuleEn:
      'Typically settled within 3–10 business days after successful delivery confirmation.',
    notesBn: 'একক অ্যাকাউন্ট নীতি ও নিজস্ব ব্র্যান্ড ইনভয়েস সুবিধা প্ল্যাটফর্ম থেকে যাচাই করুন।',
    notesEn: 'Confirm single-account policy and custom invoice branding options.',
  },
  {
    id: 'bddropshipping',
    name: 'BD Dropshipping / Local Wholesale',
    integrationMode: 'assisted_manual',
    insideDhakaFee: '৳70 – ৳85',
    outsideDhakaFee: '৳120 – ৳150',
    deliveryTime: 'Dhaka 24–48h · Outside 2–4d',
    codFeeRule: 'Steadfast/Pathao/RedX ~1%',
    advanceDeliveryRuleBn:
      'অনেক হোলসেলার ডেলিভারি চার্জ আগে চায়; তাই চেকআউটে অপশনাল অগ্রিম ডেলিভারি চার্জ চালু রাখা কার্যকর।',
    advanceDeliveryRuleEn:
      'Many local wholesalers require shipping fee upfront; optional advance payment covers it.',
    returnRtoRuleBn:
      'রিটার্ন হলে কুরিয়ার ফিরতি চার্জ (৫০%–১০০%) প্রযোজ্য এবং প্যাকেজিং ফি ফেরতযোগ্য নয়।',
    returnRtoRuleEn:
      'Returned parcels incur 50%–100% courier return fee; packaging fees are non-refundable.',
    unboxingRuleBn:
      'রিসিভের ২৪ ঘণ্টার মধ্যে আনবক্সিং ভিডিও ছাড়া রিফান্ড/রিপ্লেসমেন্ট ক্লেইম অনুমোদন হয় না।',
    unboxingRuleEn:
      'Replacement/refund claims require unboxing video submitted within 24 hours.',
    payoutRuleBn:
      'কুরিয়ার মার্চেন্ট অ্যাকাউন্ট বা হোলসেলারের নিয়ম অনুযায়ী বিকাশ/নগদ/ব্যাংকে নিষ্পত্তি।',
    payoutRuleEn:
      'Settled directly via courier merchant payout or wholesaler bKash/Nagad/Bank cycle.',
    notesBn: 'চকবাজার/নিউমার্কেট/মিরপুর হোলসেলার বা ৫ম–৬ষ্ঠ রিসেলার সাইটের জন্য আদর্শ টেমপ্লেট।',
    notesEn: 'Ideal template for local wholesalers or adding your 5th–6th reseller source.',
  },
  {
    id: 'manual',
    name: 'Manual / In-House Stock',
    integrationMode: 'in_house',
    insideDhakaFee: '৳60 – ৳80',
    outsideDhakaFee: '৳120 – ৳130',
    deliveryTime: 'Dhaka 24h · Outside 2–3d',
    codFeeRule: 'Direct courier fee (~1%)',
    advanceDeliveryRuleBn:
      'নিজস্ব স্টক হলেও ঢাকার বাইরে বা ৳২,৫০০+ অর্ডারে অপশনাল অগ্রিম ডেলিভারি চার্জ অফার করুন।',
    advanceDeliveryRuleEn:
      'Even for in-house stock, recommending advance shipping on ৳2,500+ orders prevents loss.',
    returnRtoRuleBn:
      'ডেলিভারি ম্যানের সামনে চেক করিয়ে নিলে রিটার্ন ও বিরোধ কমে।',
    returnRtoRuleEn:
      'Open-box check before delivery rider leaves minimizes disputes.',
    unboxingRuleBn:
      'চেক না করে রিসিভ করলে ২৪ ঘণ্টার মধ্যে আনবক্সিং ভিডিওসহ যোগাযোগের নিয়ম রাখুন।',
    unboxingRuleEn:
      'Require 24h unboxing video if not inspected in front of the delivery rider.',
    payoutRuleBn:
      'সরাসরি নিজের কুরিয়ার (Steadfast/Pathao/RedX) মার্চেন্ট ব্যালেন্সে জমা হয়।',
    payoutRuleEn:
      'Direct settlement into your own courier merchant account (Steadfast/Pathao/RedX).',
    notesBn: 'নিজস্ব গুদাম বা যেকোনো কাস্টম সাপ্লায়ারের জন্য ডিফল্ট নিরাপদ ফুলফিলমেন্ট মোড।',
    notesEn: 'Default safe fulfillment queue for in-house stock or direct courier dispatch.',
  },
];

export function getDefaultSuppliers(nowIso: string = new Date().toISOString()): SupplierConfigRecord[] {
  return [
    {
      id: 'manual',
      name: 'Manual / In-House Fulfillment',
      adapterKey: 'manual',
      active: true,
      fulfillmentMode: 'manual',
      connectionState: 'manual_ready',
      supportsCod: true,
      leadTimeDaysMin: 1,
      leadTimeDaysMax: 3,
      notes: 'Default safe fulfillment queue. Staff confirm stock and dispatch directly via Steadfast/Pathao/RedX.',
      isBuiltIn: true,
      updatedAt: nowIso,
      createdAt: nowIso,
    },
    {
      id: 'dropbazarbd',
      name: 'DropbazarBD',
      adapterKey: 'dropbazarbd',
      active: false,
      fulfillmentMode: 'api_pending',
      connectionState: 'pending_backend_api',
      supportsCod: true,
      leadTimeDaysMin: 2,
      leadTimeDaysMax: 5,
      website: 'https://dropbazarbd.com/',
      notes: 'Primary reseller panel. Verify server-side API credentials before enabling live auto-sync.',
      isBuiltIn: true,
      updatedAt: nowIso,
      createdAt: nowIso,
    },
    {
      id: 'shopemart',
      name: 'ShopeMart Bangladesh',
      adapterKey: 'shopemart',
      active: true,
      fulfillmentMode: 'assisted_manual',
      connectionState: 'manual_ready',
      supportsCod: true,
      leadTimeDaysMin: 2,
      leadTimeDaysMax: 5,
      website: 'https://shopemart.com.bd/',
      notes: 'Manual placement active. Copy formatted order from Orders tab to submit in ShopeMart panel.',
      isBuiltIn: true,
      updatedAt: nowIso,
      createdAt: nowIso,
    },
    {
      id: 'resellkori',
      name: 'ResellKori',
      adapterKey: 'resellkori',
      active: true,
      fulfillmentMode: 'assisted_manual',
      connectionState: 'manual_ready',
      supportsCod: true,
      leadTimeDaysMin: 2,
      leadTimeDaysMax: 4,
      notes: 'Assisted manual reseller platform. Confirm current packaging/membership fees & return rules before dispatching.',
      isBuiltIn: true,
      updatedAt: nowIso,
      createdAt: nowIso,
    },
    {
      id: 'amardeal',
      name: 'AmarDeal',
      adapterKey: 'amardeal',
      active: true,
      fulfillmentMode: 'assisted_manual',
      connectionState: 'manual_ready',
      supportsCod: true,
      leadTimeDaysMin: 2,
      leadTimeDaysMax: 5,
      notes: 'Assisted manual reseller platform. Use unboxing proof policy and verify high-value orders via phone.',
      isBuiltIn: true,
      updatedAt: nowIso,
      createdAt: nowIso,
    },
    {
      id: 'bddropshipping',
      name: 'BD Dropshipping / Wholesale',
      adapterKey: 'bddropshipping',
      active: false,
      fulfillmentMode: 'assisted_manual',
      connectionState: 'disabled',
      supportsCod: true,
      leadTimeDaysMin: 2,
      leadTimeDaysMax: 5,
      notes: 'Optional backup wholesale source. Enable when mapping products from your 5th/6th supplier.',
      isBuiltIn: true,
      updatedAt: nowIso,
      createdAt: nowIso,
    },
  ];
}

export function validateSupplierConfig(
  raw: Record<string, unknown>,
  nowIso: string = new Date().toISOString()
): SupplierConfigRecord {
  const secretFields = hasForbiddenSecretFields(raw);
  if (secretFields.length > 0) {
    throw new Error(
      `Forbidden credential/secret field(s) rejected: ${secretFields.join(', ')}. Never store API keys or secrets in supplier configuration.`
    );
  }

  const id = validateSupplierId(String(raw.id || ''));
  const name = String(raw.name || '').trim();
  if (name.length < 2 || name.length > 80) {
    throw new Error('Supplier display name must be 2–80 characters.');
  }

  const adapterKey = validateSupplierId(String(raw.adapterKey || id));
  const active = Boolean(raw.active);
  const rawMode = String(raw.fulfillmentMode || (id === 'manual' ? 'manual' : 'assisted_manual'));
  const allowedModes: SupplierFulfillmentMode[] = [
    'manual',
    'assisted_manual',
    'api_pending',
    'api_disabled',
  ];
  const fulfillmentMode = allowedModes.includes(rawMode as SupplierFulfillmentMode)
    ? (rawMode as SupplierFulfillmentMode)
    : 'assisted_manual';

  const supportsCod = raw.supportsCod !== false;
  const leadTimeDaysMin = Math.max(0, Math.min(60, Math.round(Number(raw.leadTimeDaysMin ?? 1))));
  const leadTimeDaysMax = Math.max(
    leadTimeDaysMin,
    Math.min(90, Math.round(Number(raw.leadTimeDaysMax ?? Math.max(leadTimeDaysMin, 5))))
  );

  let website: string | undefined;
  if (typeof raw.website === 'string' && raw.website.trim()) {
    const trimmed = raw.website.trim().slice(0, 300);
    if (!/^https:\/\//i.test(trimmed)) {
      throw new Error('Supplier website URL must start with https://');
    }
    website = trimmed;
  }

  const notes =
    typeof raw.notes === 'string' ? raw.notes.trim().slice(0, 600) || undefined : undefined;

  return {
    id,
    name,
    adapterKey,
    active,
    fulfillmentMode,
    connectionState: resolveHonestConnectionState({ id, active, fulfillmentMode }),
    supportsCod,
    leadTimeDaysMin,
    leadTimeDaysMax,
    website,
    notes,
    isBuiltIn: id === 'manual' || id === 'shopemart' || id === 'dropbazarbd',
    updatedBy: typeof raw.updatedBy === 'string' ? raw.updatedBy.slice(0, 128) : undefined,
    updatedAt: nowIso,
    createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : nowIso,
  };
}

export function validateProductSupplierMapping(
  raw: Record<string, unknown>,
  nowIso: string = new Date().toISOString()
): ProductSupplierMappingRecord {
  const secretFields = hasForbiddenSecretFields(raw);
  if (secretFields.length > 0) {
    throw new Error(
      `Forbidden credential/secret field(s) rejected in product mapping: ${secretFields.join(', ')}.`
    );
  }

  const localProductId = String(raw.localProductId || '').trim();
  if (!isSafeDocumentId(localProductId)) {
    throw new Error('Invalid local product ID.');
  }

  const primarySupplierId = validateSupplierId(String(raw.primarySupplierId || 'manual'));
  const externalProductId =
    typeof raw.externalProductId === 'string' && raw.externalProductId.trim()
      ? raw.externalProductId.trim().slice(0, 100)
      : undefined;
  const externalSku =
    typeof raw.externalSku === 'string' && raw.externalSku.trim()
      ? raw.externalSku.trim().slice(0, 100)
      : undefined;

  const supplierCostPaisa = assertNonNegativePaisa(
    Math.round(Number(raw.supplierCostPaisa ?? 0)),
    'supplierCostPaisa'
  );
  if (supplierCostPaisa > 1_000_000_000) {
    throw new Error('Supplier cost exceeds maximum allowed limit.');
  }

  let costOverridePaisa: number | undefined;
  if (raw.costOverridePaisa !== undefined && raw.costOverridePaisa !== null && raw.costOverridePaisa !== '') {
    costOverridePaisa = assertNonNegativePaisa(
      Math.round(Number(raw.costOverridePaisa)),
      'costOverridePaisa'
    );
  }

  let applicableExpensesPaisa: number | undefined;
  if (
    raw.applicableExpensesPaisa !== undefined &&
    raw.applicableExpensesPaisa !== null &&
    raw.applicableExpensesPaisa !== ''
  ) {
    applicableExpensesPaisa = assertNonNegativePaisa(
      Math.round(Number(raw.applicableExpensesPaisa)),
      'applicableExpensesPaisa'
    );
  }

  const rawVariants = Array.isArray(raw.variantMappings) ? raw.variantMappings : [];
  if (rawVariants.length > 24) {
    throw new Error('Too many variant mappings (maximum 24).');
  }
  const seenVariantIds = new Set<string>();
  const variantMappings: VariantSupplierMapping[] = rawVariants.map((entry) => {
    const v = (entry && typeof entry === 'object' ? entry : {}) as Record<string, unknown>;
    const localVariantId = String(v.localVariantId || '').trim();
    if (!isSafeDocumentId(localVariantId)) {
      throw new Error(`Invalid localVariantId "${localVariantId}".`);
    }
    if (seenVariantIds.has(localVariantId)) {
      throw new Error(`Duplicate variant mapping for "${localVariantId}".`);
    }
    seenVariantIds.add(localVariantId);
    const localVariantLabel = String(v.localVariantLabel || localVariantId).trim().slice(0, 80);
    const overrideRaw = v.supplierCostPaisaOverride;
    const override =
      overrideRaw !== undefined && overrideRaw !== null && overrideRaw !== ''
        ? assertNonNegativePaisa(Math.round(Number(overrideRaw)), 'supplierCostPaisaOverride')
        : undefined;
    return {
      localVariantId,
      localVariantLabel,
      ...(typeof v.externalVariantId === 'string' && v.externalVariantId.trim()
        ? { externalVariantId: v.externalVariantId.trim().slice(0, 100) }
        : {}),
      ...(typeof v.externalSku === 'string' && v.externalSku.trim()
        ? { externalSku: v.externalSku.trim().slice(0, 100) }
        : {}),
      ...(override !== undefined ? { supplierCostPaisaOverride: override } : {}),
    };
  });

  let supplierStock: number | undefined;
  if (raw.supplierStock !== undefined && raw.supplierStock !== null && raw.supplierStock !== '') {
    const parsedStock = Number(raw.supplierStock);
    if (!Number.isInteger(parsedStock) || parsedStock < 0 || parsedStock > 1_000_000) {
      throw new Error('Supplier stock must be an integer between 0 and 1,000,000.');
    }
    supplierStock = parsedStock;
  }

  const lastStockCheckedAt =
    typeof raw.lastStockCheckedAt === 'string' && raw.lastStockCheckedAt.trim()
      ? raw.lastStockCheckedAt.trim().slice(0, 40)
      : undefined;

  const supplierActive = raw.supplierActive !== false;
  // Safe defaults: sync flags disabled unless explicitly turned on in a future live integration phase.
  const autoSyncStock = false;
  const autoSyncPrice = false;

  const syncStatus: ProductSupplierMappingRecord['syncStatus'] = !supplierActive
    ? 'disabled'
    : primarySupplierId === 'manual'
    ? 'manual'
    : externalProductId || externalSku
    ? 'pending_api'
    : 'unmapped';

  return {
    localProductId,
    primarySupplierId,
    externalProductId,
    externalSku,
    supplierCostPaisa,
    costOverridePaisa,
    applicableExpensesPaisa,
    ...(supplierStock !== undefined ? { supplierStock } : {}),
    ...(lastStockCheckedAt ? { lastStockCheckedAt } : {}),
    variantMappings,
    supplierActive,
    autoSyncStock,
    autoSyncPrice,
    syncStatus,
    updatedBy: typeof raw.updatedBy === 'string' ? raw.updatedBy.slice(0, 128) : undefined,
    updatedAt: nowIso,
  };
}

/**
 * Resolve effective unit supplier cost in paisa without fabricating missing values.
 * Returns null if neither a valid mapping cost nor a positive legacy cost record is available.
 */
export function resolveEffectiveSupplierCostPaisa(
  mapping?: ProductSupplierMappingRecord | null,
  variantId?: string,
  legacyCost?: Pick<ProductCostRecord, 'supplierCost'> | null
): number | null {
  if (mapping) {
    if (variantId) {
      const vm = mapping.variantMappings.find((v) => v.localVariantId === variantId);
      if (vm && typeof vm.supplierCostPaisaOverride === 'number' && vm.supplierCostPaisaOverride > 0) {
        return vm.supplierCostPaisaOverride;
      }
    }
    if (typeof mapping.costOverridePaisa === 'number' && mapping.costOverridePaisa > 0) {
      return mapping.costOverridePaisa;
    }
    if (mapping.supplierCostPaisa > 0) {
      return mapping.supplierCostPaisa;
    }
  }
  if (legacyCost && typeof legacyCost.supplierCost === 'number' && legacyCost.supplierCost > 0) {
    return bdtToPaisa(legacyCost.supplierCost);
  }
  return null;
}

export function deriveProductAvailability(
  stock: number,
  isArchived = false,
  lowStockThreshold = 5
): ProductAvailability {
  if (isArchived) return 'manual_check';
  if (stock <= 0) return 'out_of_stock';
  if (stock <= lowStockThreshold) return 'low_stock';
  return 'in_stock';
}

export interface ProductReadinessValidation {
  valid: boolean;
  errors: string[];
  warnings: string[];
  status: ProductStatus;
  availability: ProductAvailability;
}

/**
 * Module 04: Validates product readiness without breaking legacy/sample products.
 */
export function validateProductReadiness(
  product: Partial<AdminProduct>,
  knownCategorySlugs?: string[],
  existingSkus?: string[]
): ProductReadinessValidation {
  const errors: string[] = [];
  const warnings: string[] = [];

  const name = String(product.name || '').trim();
  if (name.length < 2 || name.length > 180) {
    errors.push('Product name must be 2–180 characters.');
  }

  const sellingPrice = Number(product.sellingPrice);
  if (!Number.isFinite(sellingPrice) || sellingPrice <= 0) {
    errors.push('Selling price must be greater than zero.');
  }

  if (
    typeof product.originalPrice === 'number' &&
    product.originalPrice > 0 &&
    Number.isFinite(sellingPrice) &&
    product.originalPrice < sellingPrice
  ) {
    errors.push('Compare-at (original) price cannot be lower than selling price.');
  }

  const stock = Number(product.stock ?? 0);
  if (!Number.isInteger(stock) || stock < 0) {
    errors.push('Stock quantity must be a non-negative integer.');
  }

  const normalizedSku = String(product.sku || '').trim().toUpperCase();
  if (
    normalizedSku &&
    Array.isArray(existingSkus) &&
    existingSkus.some((s) => String(s || '').trim().toUpperCase() === normalizedSku)
  ) {
    errors.push(`Duplicate SKU "${normalizedSku}" already exists.`);
  }

  const categorySlug = String(product.categorySlug || '').trim();
  if (!categorySlug) {
    errors.push('Category is required.');
  } else if (knownCategorySlugs && knownCategorySlugs.length > 0 && !knownCategorySlugs.includes(categorySlug)) {
    warnings.push(`Category "${categorySlug}" is not in the active category list.`);
  }

  const images = Array.isArray(product.images) ? product.images : [];
  if (images.length === 0) {
    warnings.push('No product image uploaded yet.');
  }
  if (images.length > 6) {
    errors.push('Maximum 6 images are allowed per product.');
  }
  for (let i = 0; i < images.length; i++) {
    const img = images[i];
    if (img && img.url && !isValidImageUrl(img.url)) {
      errors.push(`Image #${i + 1} uses an unsupported or unsafe URL.`);
    }
  }

  const variants = Array.isArray(product.variants) ? (product.variants as ProductVariant[]) : [];
  const variantIds = new Set<string>();
  for (const v of variants) {
    if (!v.label?.trim()) {
      errors.push('All variants must have a label.');
    }
    if (!isSafeDocumentId(v.id)) {
      errors.push(`Variant ID "${v.id}" contains invalid characters.`);
    }
    if (variantIds.has(v.id)) {
      errors.push(`Duplicate variant ID "${v.id}".`);
    }
    variantIds.add(v.id);
  }

  if (!product.supplierCost || product.supplierCost <= 0) {
    warnings.push('Private supplier cost is missing (profit reports will flag this product).');
  }
  if (product.isSampleData) {
    warnings.push('Sample/demo product — replace or archive before live marketing.');
  }

  const isArchived = Boolean(product.isArchived) || product.status === 'archived';
  const status: ProductStatus = isArchived
    ? 'archived'
    : product.status === 'inactive'
    ? 'inactive'
    : product.status === 'draft' || errors.length > 0
    ? 'draft'
    : Math.max(0, Math.round(stock)) === 0
    ? 'out_of_stock'
    : 'active';

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    status,
    availability: deriveProductAvailability(Math.max(0, Math.round(stock)), isArchived),
  };
}
