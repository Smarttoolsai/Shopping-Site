import type {
  CardBrandPreference,
  CryptoAssetSymbol,
  CryptoNetwork,
  SubscriptionPaymentMethodId,
  SubscriptionPlanId,
  SubscriptionStatus,
} from '../config/subscriptionPlans';

export interface SubscriptionBillingAddress {
  legalName: string;
  mobile: string;
  usedAccountMobile: boolean;
  division: string;
  district: string;
  thana: string;
  postalCode: string;
  fullAddress: string;
}

export interface SubscriptionPaymentSelection {
  method: SubscriptionPaymentMethodId;
  cardBrand?: CardBrandPreference;
  cryptoAsset?: CryptoAssetSymbol;
  cryptoNetwork?: CryptoNetwork;
  /** Wallet payer note or future wallet ID (Binance Pay ID / sender ref) */
  payerWalletRef?: string;
}

export interface SubscriptionOrderDraft {
  planId: SubscriptionPlanId;
  billing: SubscriptionBillingAddress;
  payment: SubscriptionPaymentSelection;
}

export interface SubscriptionPaymentIntentRequest {
  referenceId: string;
  userId: string;
  planId: SubscriptionPlanId;
  amountBdt: number;
  estimatedUsd: number;
  billing: SubscriptionBillingAddress;
  payment: SubscriptionPaymentSelection;
  callbackUrl: string;
  createdAt: string;
}

export interface SubscriptionPaymentIntentResult {
  gatewayId: SubscriptionPaymentMethodId;
  mode: 'live_redirect' | 'qr_wallet' | 'integration_ready_pending';
  referenceId: string;
  status: SubscriptionStatus;
  redirectUrl?: string;
  messageEn: string;
  messageBn: string;
  /** Placeholder hooks filled when real merchant gateway credentials are attached */
  checkoutMeta: {
    providerName: string;
    supportsAutoVerify: boolean;
    supportedAssets?: CryptoAssetSymbol[];
    supportedNetworks?: CryptoNetwork[];
    integrationChecklist: string[];
  };
}

/**
 * Contract that every future live payment gateway adapter must implement.
 * Drop in real API calls (bKash PGW, Nagad Merchant, DBBL Rocket, Card Gateway,
 * Binance Pay Merchant v3, or On-chain Crypto watcher) via server-side proxy routes.
 */
export interface PaymentGatewayAdapter {
  readonly id: SubscriptionPaymentMethodId;
  readonly category: 'mfs' | 'card' | 'crypto';
  readonly displayName: string;
  readonly displayNameBn: string;
  readonly isLiveConfigured: boolean;
  createPaymentIntent: (
    request: SubscriptionPaymentIntentRequest
  ) => Promise<SubscriptionPaymentIntentResult>;
}

const buildPendingResult = (
  req: SubscriptionPaymentIntentRequest,
  providerName: string,
  integrationChecklist: string[],
  extra?: Pick<
    SubscriptionPaymentIntentResult['checkoutMeta'],
    'supportedAssets' | 'supportedNetworks'
  >
): SubscriptionPaymentIntentResult => ({
  gatewayId: req.payment.method,
  mode: 'integration_ready_pending',
  referenceId: req.referenceId,
  status: 'pending',
  messageEn: `Your subscription request has been saved (${req.referenceId}). Please verify via WhatsApp to activate your plan.`,
  messageBn: `আপনার সাবস্ক্রিপশন রিকোয়েস্টটি সংরক্ষিত হয়েছে (${req.referenceId})। দ্রুত অ্যাক্টিভেশনের জন্য হোয়াটসঅ্যাপে যোগাযোগ করুন।`,
  checkoutMeta: {
    providerName,
    supportsAutoVerify: true,
    integrationChecklist,
    ...extra,
  },
});

export const PAYMENT_GATEWAY_REGISTRY: Record<
  SubscriptionPaymentMethodId,
  PaymentGatewayAdapter
> = {
  bkash: {
    id: 'bkash',
    category: 'mfs',
    displayName: 'bKash',
    displayNameBn: 'বিকাশ',
    isLiveConfigured: false,
    async createPaymentIntent(req) {
      return buildPendingResult(req, 'bKash Tokenized Checkout', [
        'POST /api/payments/bkash/create-payment (server-side proxy)',
        'BKASH_APP_KEY, BKASH_APP_SECRET, BKASH_USERNAME, BKASH_PASSWORD in env',
        'Verify execute-payment webhook before setting subscription status = active',
      ]);
    },
  },
  nagad: {
    id: 'nagad',
    category: 'mfs',
    displayName: 'Nagad',
    displayNameBn: 'নগদ',
    isLiveConfigured: false,
    async createPaymentIntent(req) {
      return buildPendingResult(req, 'Nagad Merchant PGW', [
        'POST /api/payments/nagad/initialize (server-side proxy)',
        'NAGAD_MERCHANT_ID, NAGAD_PUBLIC_KEY, NAGAD_PRIVATE_KEY in env',
        'Verify payment callback signature before activating plan',
      ]);
    },
  },
  rocket: {
    id: 'rocket',
    category: 'mfs',
    displayName: 'Rocket',
    displayNameBn: 'রকেট',
    isLiveConfigured: false,
    async createPaymentIntent(req) {
      return buildPendingResult(req, 'DBBL Rocket E-Com Gateway', [
        'Connect via DBBL E-Com / SSLCommerz Rocket channel',
        'Store merchant credentials strictly in server-side env',
        'Verify IPN transaction status before activation',
      ]);
    },
  },
  card: {
    id: 'card',
    category: 'card',
    displayName: 'Visa / Mastercard',
    displayNameBn: 'ভিসা / মাস্টারকার্ড',
    isLiveConfigured: false,
    async createPaymentIntent(req) {
      return buildPendingResult(req, 'Visa / Mastercard (Card Gateway)', [
        'Integrate SSLCommerz, Stripe, or ShurjoPay server-side session',
        'Pass brand hint (visa / mastercard) & BDT/USD currency mode',
        'Listen to verified webhook to activate subscription & record receipt',
      ]);
    },
  },
  binance_pay: {
    id: 'binance_pay',
    category: 'crypto',
    displayName: 'Binance Pay',
    displayNameBn: 'বাইন্যান্স পে',
    isLiveConfigured: false,
    async createPaymentIntent(req) {
      return buildPendingResult(
        req,
        'Binance Pay Merchant',
        [
          'POST /api/payments/binance-pay/create-order (HMAC-SHA512 signed)',
          'BINANCE_PAY_API_KEY, BINANCE_PAY_SECRET_KEY in server env',
          'Verify BINANCE_PAY webhook certificate before setting active',
        ],
        {
          supportedAssets: ['USDT', 'BTC', 'BNB'],
          supportedNetworks: ['BEP20', 'TRC20', 'ERC20', 'BTC', 'BSC'],
        }
      );
    },
  },
  crypto_wallet: {
    id: 'crypto_wallet',
    category: 'crypto',
    displayName: 'Crypto Wallet (USDT / BTC / BNB)',
    displayNameBn: 'ক্রিপ্টো ওয়ালেট (USDT / BTC / BNB)',
    isLiveConfigured: false,
    async createPaymentIntent(req) {
      return buildPendingResult(
        req,
        'Direct Crypto Gateway (USDT / BTC / BNB)',
        [
          'Connect NOWPayments, Cryptomus, CoinGate, or merchant HD wallet watcher',
          'Lock exact crypto quote for 15 minutes with network selector (TRC20/BEP20/BTC)',
          'Activate subscription after required blockchain confirmations',
        ],
        {
          supportedAssets: ['USDT', 'BTC', 'BNB'],
          supportedNetworks: ['TRC20', 'BEP20', 'ERC20', 'BTC', 'BSC'],
        }
      );
    },
  },
};

export function generateSubscriptionReference(planId: SubscriptionPlanId): string {
  const planCode = planId === 'monthly' ? '1M' : planId === 'six_months' ? '6M' : '1Y';
  const year = new Date().getFullYear();
  const suffix = Math.random().toString(36).slice(2, 8).toUpperCase();
  return `BMSUB-${planCode}-${year}-${suffix}`;
}

export async function initiateSubscriptionPayment(
  request: SubscriptionPaymentIntentRequest
): Promise<SubscriptionPaymentIntentResult> {
  const adapter = PAYMENT_GATEWAY_REGISTRY[request.payment.method];
  if (!adapter) {
    throw new Error(`Unsupported payment gateway: ${request.payment.method}`);
  }
  return adapter.createPaymentIntent(request);
}

/**
 * Future Firestore persistence schema reference (add to firebase-blueprint.json & firestore.rules
 * once server-verified payment webhooks are deployed):
 *
 *   /subscriptions/{userId}
 *     - uid: string (owner UID)
 *     - planId: 'monthly' | 'six_months' | 'yearly'
 *     - status: 'free' | 'pending' | 'active' | 'expired'
 *     - paymentMethod: SubscriptionPaymentMethodId
 *     - lastReferenceId: string
 *     - startedAt: timestamp | null
 *     - expiresAt: timestamp | null
 *     - updatedAt: timestamp
 *
 *   /subscriptionRequests/{referenceId}
 *     - referenceId: string
 *     - ownerId: string (request.auth.uid)
 *     - planId: 'monthly' | 'six_months' | 'yearly'
 *     - amountBdt: number
 *     - billing: SubscriptionBillingAddress
 *     - payment: SubscriptionPaymentSelection
 *     - status: 'pending' | 'verified' | 'rejected'
 *     - createdAt: timestamp
 */
