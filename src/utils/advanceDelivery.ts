import type { Order } from '../types/commerce';
import type { DeliveryZone } from './deliveryPricing';

export type AdvanceMfsProvider = 'bKash' | 'Nagad' | 'Rocket';
export type AdvanceMfsAccountType = 'Personal' | 'Merchant' | 'Agent';
export type AdvanceDeliveryPolicyMode =
  | 'optional'
  | 'outside_dhaka_recommended'
  | 'high_value_recommended';

export interface AdvanceMfsMethod {
  provider: AdvanceMfsProvider;
  accountType: AdvanceMfsAccountType;
  number: string;
}

export interface AdvanceDeliveryConfig {
  enabled: boolean;
  policyMode: AdvanceDeliveryPolicyMode;
  highValueThreshold: number;
  methods: AdvanceMfsMethod[];
  noteBn: string;
  noteEn: string;
}

export const ADVANCE_DELIVERY_STORAGE_KEY = 'bazarmart_advance_delivery_cfg_v1';

export const DEFAULT_ADVANCE_DELIVERY_CONFIG: AdvanceDeliveryConfig = {
  enabled: true,
  policyMode: 'outside_dhaka_recommended',
  highValueThreshold: 2500,
  methods: [
    { provider: 'bKash', accountType: 'Personal', number: '' },
    { provider: 'Nagad', accountType: 'Personal', number: '' },
    { provider: 'Rocket', accountType: 'Personal', number: '' },
  ],
  noteBn:
    'আপনি চাইলে সম্পূর্ণ ক্যাশ অন ডেলিভারি অথবা শুধুমাত্র ডেলিভারি চার্জ অগ্রিম পরিশোধ করে বাকি টাকা পণ্য হাতে পেয়ে দিতে পারবেন। ট্রানজেকশন আইডি (TrxID) আমাদের টিম ম্যানুয়ালি যাচাই করে অর্ডার কনফার্ম করবে।',
  noteEn:
    'Choose full Cash on Delivery (৳0 now), or optionally pay only the delivery charge in advance and pay the rest on delivery. Our team manually verifies every TrxID before confirming.',
};

const VALID_PROVIDERS: AdvanceMfsProvider[] = ['bKash', 'Nagad', 'Rocket'];
const VALID_ACCOUNT_TYPES: AdvanceMfsAccountType[] = ['Personal', 'Merchant', 'Agent'];
const VALID_MODES: AdvanceDeliveryPolicyMode[] = [
  'optional',
  'outside_dhaka_recommended',
  'high_value_recommended',
];

function sanitizePhoneDisplay(raw: unknown): string {
  return String(raw || '')
    .replace(/[^0-9+\-\s]/g, '')
    .trim()
    .slice(0, 24);
}

export function loadAdvanceDeliveryConfig(): AdvanceDeliveryConfig {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return DEFAULT_ADVANCE_DELIVERY_CONFIG;
    }
    const raw = window.localStorage.getItem(ADVANCE_DELIVERY_STORAGE_KEY);
    if (!raw) return DEFAULT_ADVANCE_DELIVERY_CONFIG;
    const parsed = JSON.parse(raw) as Partial<AdvanceDeliveryConfig>;
    const methodMap = new Map<AdvanceMfsProvider, AdvanceMfsMethod>();
    for (const def of DEFAULT_ADVANCE_DELIVERY_CONFIG.methods) {
      methodMap.set(def.provider, { ...def });
    }
    if (Array.isArray(parsed.methods)) {
      for (const m of parsed.methods) {
        if (!m || !VALID_PROVIDERS.includes(m.provider)) continue;
        methodMap.set(m.provider, {
          provider: m.provider,
          accountType: VALID_ACCOUNT_TYPES.includes(m.accountType) ? m.accountType : 'Personal',
          number: sanitizePhoneDisplay(m.number),
        });
      }
    }
    const threshold = Number(parsed.highValueThreshold);
    return {
      enabled: parsed.enabled !== false,
      policyMode: VALID_MODES.includes(parsed.policyMode as AdvanceDeliveryPolicyMode)
        ? (parsed.policyMode as AdvanceDeliveryPolicyMode)
        : 'outside_dhaka_recommended',
      highValueThreshold:
        Number.isFinite(threshold) && threshold >= 0 ? Math.round(threshold) : 2500,
      methods: VALID_PROVIDERS.map((p) => methodMap.get(p)!),
      noteBn:
        typeof parsed.noteBn === 'string' && parsed.noteBn.trim()
          ? parsed.noteBn.trim().slice(0, 320)
          : DEFAULT_ADVANCE_DELIVERY_CONFIG.noteBn,
      noteEn:
        typeof parsed.noteEn === 'string' && parsed.noteEn.trim()
          ? parsed.noteEn.trim().slice(0, 320)
          : DEFAULT_ADVANCE_DELIVERY_CONFIG.noteEn,
    };
  } catch {
    return DEFAULT_ADVANCE_DELIVERY_CONFIG;
  }
}

export function saveAdvanceDeliveryConfig(cfg: AdvanceDeliveryConfig): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    const sanitized: AdvanceDeliveryConfig = {
      enabled: Boolean(cfg.enabled),
      policyMode: VALID_MODES.includes(cfg.policyMode) ? cfg.policyMode : 'optional',
      highValueThreshold: Math.max(0, Math.round(Number(cfg.highValueThreshold) || 0)),
      methods: VALID_PROVIDERS.map((provider) => {
        const found = cfg.methods.find((m) => m.provider === provider);
        return {
          provider,
          accountType:
            found && VALID_ACCOUNT_TYPES.includes(found.accountType)
              ? found.accountType
              : 'Personal',
          number: sanitizePhoneDisplay(found?.number),
        };
      }),
      noteBn: (cfg.noteBn || DEFAULT_ADVANCE_DELIVERY_CONFIG.noteBn).trim().slice(0, 320),
      noteEn: (cfg.noteEn || DEFAULT_ADVANCE_DELIVERY_CONFIG.noteEn).trim().slice(0, 320),
    };
    window.localStorage.setItem(ADVANCE_DELIVERY_STORAGE_KEY, JSON.stringify(sanitized));
    window.dispatchEvent(new CustomEvent('bazarmart:advance-delivery-updated'));
  } catch {
    // ignore storage errors
  }
}

export function getConfiguredAdvanceMethods(cfg: AdvanceDeliveryConfig): AdvanceMfsMethod[] {
  return cfg.methods.filter((m) => m.number.replace(/\D/g, '').length >= 11);
}

export function isAdvanceDeliveryRecommended(
  cfg: AdvanceDeliveryConfig,
  zone: DeliveryZone,
  subtotal: number
): boolean {
  if (!cfg.enabled) return false;
  if (cfg.policyMode === 'outside_dhaka_recommended') {
    return zone === 'outside-dhaka';
  }
  if (cfg.policyMode === 'high_value_recommended') {
    return zone === 'outside-dhaka' || subtotal >= cfg.highValueThreshold;
  }
  return false;
}

export interface ParsedAdvanceDeliveryClaim {
  mode: 'trx' | 'callback';
  provider?: AdvanceMfsProvider;
  amount: number;
  senderPhone?: string;
  trxId?: string;
  rawTag: string;
  remainingInstructions: string;
}

const ADV_TRX_RE =
  /^\[ADV-DELIVERY\s+(bKash|Nagad|Rocket)\s+Tk(\d+)\s+From:([0-9+]+)\s+TrxID:([A-Za-z0-9_-]+)\]\s*(?:\|\s*)?(.*)$/i;
const ADV_CB_RE = /^\[ADV-DELIVERY-REQUESTED\s+Tk(\d+)\]\s*(?:\|\s*)?(.*)$/i;

/**
 * Encodes an optional advance-delivery-charge claim inside the existing
 * Firestore-rule-compliant `order.address.instructions` field (<= 240 chars)
 * so no extra keys are sent to Firestore.
 */
export function buildAdvanceDeliveryTag(params: {
  mode: 'trx' | 'callback';
  amount: number;
  provider?: AdvanceMfsProvider;
  senderPhone?: string;
  trxId?: string;
}): string {
  const amt = Math.max(0, Math.round(params.amount || 0));
  if (params.mode === 'callback') {
    return `[ADV-DELIVERY-REQUESTED Tk${amt}]`;
  }
  const prov = VALID_PROVIDERS.includes(params.provider as AdvanceMfsProvider)
    ? params.provider!
    : 'bKash';
  const from = String(params.senderPhone || '')
    .replace(/[^0-9+]/g, '')
    .slice(0, 16);
  const trx = String(params.trxId || '')
    .trim()
    .replace(/[^A-Za-z0-9_-]/g, '')
    .toUpperCase()
    .slice(0, 28);
  return `[ADV-DELIVERY ${prov} Tk${amt} From:${from} TrxID:${trx}]`;
}

export function mergeAdvanceTagIntoInstructions(
  tag: string,
  baseInstructions: string
): string {
  const cleanTag = tag.trim();
  const cleanNote = baseInstructions.trim();
  if (!cleanTag) return cleanNote.slice(0, 240);
  if (!cleanNote) return cleanTag.slice(0, 240);
  const sep = ' | ';
  const maxNoteLen = Math.max(0, 240 - cleanTag.length - sep.length);
  if (maxNoteLen <= 0) return cleanTag.slice(0, 240);
  return `${cleanTag}${sep}${cleanNote.slice(0, maxNoteLen)}`;
}

export function parseAdvanceDeliveryNote(
  instructions?: string | null
): ParsedAdvanceDeliveryClaim | null {
  if (!instructions) return null;
  const text = instructions.trim();
  const trxMatch = text.match(ADV_TRX_RE);
  if (trxMatch) {
    const provider = (VALID_PROVIDERS.find(
      (p) => p.toLowerCase() === trxMatch[1].toLowerCase()
    ) || 'bKash') as AdvanceMfsProvider;
    const amount = Number(trxMatch[2]) || 0;
    const senderPhone = trxMatch[3];
    const trxId = trxMatch[4];
    const remainingInstructions = (trxMatch[5] || '').trim();
    const rawTag = buildAdvanceDeliveryTag({
      mode: 'trx',
      provider,
      amount,
      senderPhone,
      trxId,
    });
    return {
      mode: 'trx',
      provider,
      amount,
      senderPhone,
      trxId,
      rawTag,
      remainingInstructions,
    };
  }
  const cbMatch = text.match(ADV_CB_RE);
  if (cbMatch) {
    const amount = Number(cbMatch[1]) || 0;
    const remainingInstructions = (cbMatch[2] || '').trim();
    return {
      mode: 'callback',
      amount,
      rawTag: `[ADV-DELIVERY-REQUESTED Tk${amount}]`,
      remainingInstructions,
    };
  }
  return null;
}

/**
 * Generates a formatted order snippet suitable for pasting into any BD reseller /
 * dropshipping panel (ShopeMart, ResellKori, AmarDeal, BD Dropshipping, WhatsApp supplier).
 */
export function buildSupplierOrderCopyText(order: Order, supplierLabel?: string): string {
  const claim = parseAdvanceDeliveryNote(order.address.instructions);
  const totalAmount = Math.round(
    order.pricingVerified && typeof order.verifiedTotal === 'number'
      ? order.verifiedTotal
      : order.total
  );
  const codCollect = claim ? Math.max(0, totalAmount - claim.amount) : totalAmount;
  const itemLines = order.items
    .map(
      (it, idx) =>
        `${idx + 1}. ${it.name}${it.variantLabel ? ` (${it.variantLabel})` : ''} x${it.quantity}`
    )
    .join('\n');

  const lines = [
    `Order Ref: ${order.orderNumber}`,
    ...(supplierLabel ? [`Supplier: ${supplierLabel}`] : []),
    `Customer: ${order.customerName}`,
    `Mobile: ${order.mobile}`,
    `Address: ${order.address.fullAddress}, ${order.address.upazila}, ${order.address.district}, ${order.address.division}`,
    ...(claim?.remainingInstructions
      ? [`Note: ${claim.remainingInstructions}`]
      : order.address.instructions && !claim
        ? [`Note: ${order.address.instructions}`]
        : []),
    `Items:\n${itemLines}`,
    `Order Total: Tk ${totalAmount}`,
    ...(claim
      ? [
          claim.mode === 'trx'
            ? `Advance Delivery Claim (VERIFY FIRST): Tk ${claim.amount} via ${claim.provider} (TrxID: ${claim.trxId}, From: ${claim.senderPhone})`
            : `Advance Delivery Requested (CALL TO COLLECT): Tk ${claim.amount}`,
          `Remaining COD after verification: Tk ${codCollect}`,
        ]
      : [`COD Amount to Collect: Tk ${codCollect}`]),
  ];
  return lines.join('\n');
}
