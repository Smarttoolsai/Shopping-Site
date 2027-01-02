import { useEffect, useState } from 'react';
import type {
  SubscriptionPaymentMethodId,
  SubscriptionPlanId,
  SubscriptionStatus,
} from '../config/subscriptionPlans';
import type {
  SubscriptionBillingAddress,
  SubscriptionPaymentSelection,
} from '../services/subscriptionPaymentGateway';

const SUB_STORAGE_PREFIX = 'bazarmart_subscription_v1:';
const SUB_CHANGE_EVENT = 'bazarmart:subscription-changed';

export interface SubscriptionRecord {
  status: SubscriptionStatus;
  planId: SubscriptionPlanId | null;
  referenceId?: string;
  paymentMethod?: SubscriptionPaymentMethodId;
  paymentSelection?: SubscriptionPaymentSelection;
  billing?: SubscriptionBillingAddress;
  amountBdt?: number;
  requestedAt?: string;
  expiresAt?: string;
  gatewayMessageEn?: string;
  gatewayMessageBn?: string;
}

const DEFAULT_RECORD: SubscriptionRecord = {
  status: 'free',
  planId: null,
};

function getStorageKey(uid?: string | null): string {
  const clean = (uid || '').trim();
  return `${SUB_STORAGE_PREFIX}${clean || 'guest'}`;
}

export function readSubscriptionRecord(uid?: string | null): SubscriptionRecord {
  if (typeof window === 'undefined') return DEFAULT_RECORD;
  try {
    const raw = window.localStorage.getItem(getStorageKey(uid));
    if (!raw) return DEFAULT_RECORD;
    const parsed = JSON.parse(raw) as Partial<SubscriptionRecord>;
    if (!parsed || typeof parsed !== 'object') return DEFAULT_RECORD;
    const status: SubscriptionStatus =
      parsed.status === 'active' || parsed.status === 'pending' || parsed.status === 'expired'
        ? parsed.status
        : 'free';
    // Treat expired records cleanly
    if (status === 'active' && parsed.expiresAt) {
      const expMs = new Date(parsed.expiresAt).getTime();
      if (Number.isFinite(expMs) && expMs < Date.now()) {
        return { ...parsed, status: 'expired', planId: parsed.planId || null };
      }
    }
    return {
      ...parsed,
      status,
      planId: parsed.planId || null,
    };
  } catch {
    return DEFAULT_RECORD;
  }
}

export function saveSubscriptionRecord(
  uid: string | null | undefined,
  record: SubscriptionRecord
): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(getStorageKey(uid), JSON.stringify(record));
    window.dispatchEvent(new CustomEvent(SUB_CHANGE_EVENT));
  } catch {
    // ignore storage quota errors
  }
}

export function clearSubscriptionRecord(uid?: string | null): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(getStorageKey(uid));
    window.dispatchEvent(new CustomEvent(SUB_CHANGE_EVENT));
  } catch {
    // ignore
  }
}

export function isSubscriptionActive(record: SubscriptionRecord): boolean {
  if (record.status !== 'active') return false;
  if (!record.expiresAt) return true;
  const expMs = new Date(record.expiresAt).getTime();
  return Number.isFinite(expMs) ? expMs > Date.now() : true;
}

export function useSubscriptionState(uid?: string | null) {
  const [record, setRecord] = useState<SubscriptionRecord>(() => readSubscriptionRecord(uid));

  useEffect(() => {
    setRecord(readSubscriptionRecord(uid));
    const sync = () => setRecord(readSubscriptionRecord(uid));
    window.addEventListener(SUB_CHANGE_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(SUB_CHANGE_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, [uid]);

  return {
    subscription: record,
    isActive: isSubscriptionActive(record),
    isPending: record.status === 'pending',
    saveSubscription: (next: SubscriptionRecord) => saveSubscriptionRecord(uid, next),
    clearSubscription: () => clearSubscriptionRecord(uid),
  };
}
