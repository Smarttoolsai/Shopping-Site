import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { auth, db } from '../firebase';
import { sanitizeReviewImages } from './reviews';
import { isSafeDocumentId } from './validation';
import { isUserAuthVerified } from './phoneAuth';
import type {
  CustomerReturnRequest,
  CustomerReturnStatus,
  CustomerReturnType,
  ProductQuestion,
  QuestionStatus,
  StockNotificationRecord,
} from '../types/commerce';

function tsToIso(val: unknown): string {
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof val === 'string' && val) return val;
  return new Date().toISOString();
}

function isPermissionDenied(err: unknown): boolean {
  const code = String((err as { code?: string })?.code || '');
  const msg = String((err as { message?: string })?.message || '').toLowerCase();
  return code === 'permission-denied' || msg.includes('missing or insufficient permissions');
}

function makeDocId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 9);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

// =========================================================================
// PRODUCT Q&A (/productQuestions)
// =========================================================================

function mapQuestionDoc(id: string, d: Record<string, unknown>): ProductQuestion {
  return {
    id,
    productId: String(d.productId || ''),
    productSlug: String(d.productSlug || ''),
    productName: String(d.productName || ''),
    ownerId: String(d.ownerId || ''),
    askerName: String(d.askerName || 'Customer'),
    question: String(d.question || ''),
    answer: typeof d.answer === 'string' ? d.answer : undefined,
    answeredAt: typeof d.answeredAt === 'string' ? d.answeredAt : undefined,
    status: (d.status as QuestionStatus) || 'pending',
    createdAt: tsToIso(d.createdAt),
    updatedAt: tsToIso(d.updatedAt),
  };
}

export async function fetchProductQuestions(
  productId: string
): Promise<{ questions: ProductQuestion[]; rulesPending: boolean }> {
  try {
    const q = query(
      collection(db, 'productQuestions'),
      where('productId', '==', productId),
      where('status', '==', 'published'),
      limit(50)
    );
    const snap = await getDocs(q);
    const list = snap.docs
      .map((s) => mapQuestionDoc(s.id, s.data() as Record<string, unknown>))
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    return { questions: list, rulesPending: false };
  } catch (err) {
    if (isPermissionDenied(err)) return { questions: [], rulesPending: true };
    throw err;
  }
}

export async function submitProductQuestion(params: {
  productId: string;
  productSlug: string;
  productName: string;
  askerName: string;
  question: string;
  isAdminUser?: boolean;
}): Promise<ProductQuestion> {
  const user = auth.currentUser;
  if (!user) {
    const err = new Error('Please sign in to ask a question.') as Error & { code?: string };
    err.code = 'auth-required';
    throw err;
  }

  if (!isUserAuthVerified(user) && !params.isAdminUser) {
    await user.reload().catch(() => undefined);
    const refreshed = auth.currentUser;
    if (!isUserAuthVerified(refreshed)) {
      const err = new Error('Please verify your email to ask a question.') as Error & {
        code?: string;
      };
      err.code = 'email-unverified';
      throw err;
    }
    await refreshed?.getIdToken(true).catch(() => undefined);
  }

  const cleanProductId = params.productId.trim();
  if (!isSafeDocumentId(cleanProductId)) {
    const err = new Error('Invalid product reference.') as Error & { code?: string };
    err.code = 'invalid-product';
    throw err;
  }

  const cleanQ = params.question.trim().slice(0, 600);
  if (cleanQ.length < 5) {
    const err = new Error('Question must be at least 5 characters.') as Error & { code?: string };
    err.code = 'question-too-short';
    throw err;
  }

  const activeUser = auth.currentUser || user;
  const cleanName = (params.askerName.trim() || activeUser.displayName || 'Customer').slice(0, 80);
  const cleanSlug =
    (params.productSlug || cleanProductId).trim().slice(0, 140) || cleanProductId.slice(0, 140);
  const cleanProductName = params.productName.trim().slice(0, 180) || 'Product';
  const id = makeDocId('q');
  const payload = {
    id,
    productId: cleanProductId,
    productSlug: cleanSlug,
    productName: cleanProductName,
    ownerId: activeUser.uid,
    askerName: cleanName,
    question: cleanQ,
    status: 'pending' as QuestionStatus,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'productQuestions', id), payload);
  } catch (rawErr) {
    if (isPermissionDenied(rawErr)) {
      const err = new Error('Permission denied while submitting question.') as Error & {
        code?: string;
      };
      err.code =
        !isUserAuthVerified(activeUser) && !params.isAdminUser
          ? 'email-unverified'
          : 'qa-permission-denied';
      throw err;
    }
    throw rawErr;
  }

  const now = new Date().toISOString();
  return { ...payload, createdAt: now, updatedAt: now };
}

export async function adminFetchAllQuestions(): Promise<{
  questions: ProductQuestion[];
  rulesPending: boolean;
}> {
  try {
    const snap = await getDocs(query(collection(db, 'productQuestions'), limit(200)));
    const list = snap.docs
      .map((s) => mapQuestionDoc(s.id, s.data() as Record<string, unknown>))
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    return { questions: list, rulesPending: false };
  } catch (err) {
    if (isPermissionDenied(err)) return { questions: [], rulesPending: true };
    throw err;
  }
}

export async function adminAnswerQuestion(params: {
  id: string;
  answer: string;
  status: QuestionStatus;
}): Promise<void> {
  const updateData: Record<string, unknown> = {
    status: params.status,
    updatedAt: serverTimestamp(),
  };
  if (params.answer.trim()) {
    updateData.answer = params.answer.trim().slice(0, 1200);
    updateData.answeredAt = new Date().toISOString();
  }
  await updateDoc(doc(db, 'productQuestions', params.id), updateData);
}

export async function adminDeleteQuestion(id: string): Promise<void> {
  await deleteDoc(doc(db, 'productQuestions', id));
}

// =========================================================================
// RETURN / EXCHANGE / REFUND REQUESTS (/returnRequests)
// =========================================================================

function mapReturnDoc(id: string, d: Record<string, unknown>): CustomerReturnRequest {
  return {
    id,
    orderId: String(d.orderId || ''),
    orderNumber: String(d.orderNumber || ''),
    ownerId: String(d.ownerId || ''),
    requestType: (d.requestType as CustomerReturnType) || 'return',
    reason: String(d.reason || ''),
    details: String(d.details || ''),
    images: Array.isArray(d.images) ? d.images.map(String).filter(Boolean) : undefined,
    status: (d.status as CustomerReturnStatus) || 'pending',
    adminNote: typeof d.adminNote === 'string' ? d.adminNote : undefined,
    refundMethod: typeof d.refundMethod === 'string' ? d.refundMethod : undefined,
    refundTrxId: typeof d.refundTrxId === 'string' ? d.refundTrxId : undefined,
    createdAt: tsToIso(d.createdAt),
    updatedAt: tsToIso(d.updatedAt),
  };
}

export function buildReturnRequestDocId(orderId: string, uid: string): string {
  return `ret_${orderId}_${uid}`;
}

export async function fetchCustomerReturnRequests(): Promise<{
  requests: CustomerReturnRequest[];
  rulesPending: boolean;
}> {
  const user = auth.currentUser;
  if (!user) return { requests: [], rulesPending: false };
  try {
    const q = query(
      collection(db, 'returnRequests'),
      where('ownerId', '==', user.uid),
      limit(50)
    );
    const snap = await getDocs(q);
    const list = snap.docs
      .map((s) => mapReturnDoc(s.id, s.data() as Record<string, unknown>))
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    return { requests: list, rulesPending: false };
  } catch (err) {
    if (isPermissionDenied(err)) return { requests: [], rulesPending: true };
    throw err;
  }
}

export async function submitReturnRequest(params: {
  orderId: string;
  orderNumber: string;
  requestType: CustomerReturnType;
  reason: string;
  details: string;
  images?: string[];
}): Promise<CustomerReturnRequest> {
  const user = auth.currentUser;
  if (!user) throw new Error('Please sign in to submit a return request.');
  const id = buildReturnRequestDocId(params.orderId, user.uid);
  const safeImages = sanitizeReviewImages(params.images || []);
  const payload: Record<string, unknown> = {
    id,
    orderId: params.orderId,
    orderNumber: params.orderNumber.slice(0, 40),
    ownerId: user.uid,
    requestType: params.requestType,
    reason: params.reason.trim().slice(0, 120),
    details: params.details.trim().slice(0, 1000),
    status: 'pending' as CustomerReturnStatus,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (safeImages.length > 0) payload.images = safeImages;
  await setDoc(doc(db, 'returnRequests', id), payload);
  const now = new Date().toISOString();
  return {
    id,
    orderId: params.orderId,
    orderNumber: params.orderNumber,
    ownerId: user.uid,
    requestType: params.requestType,
    reason: params.reason.trim(),
    details: params.details.trim(),
    images: safeImages.length > 0 ? safeImages : undefined,
    status: 'pending',
    createdAt: now,
    updatedAt: now,
  };
}

export async function adminFetchAllReturnRequests(): Promise<{
  requests: CustomerReturnRequest[];
  rulesPending: boolean;
}> {
  try {
    const snap = await getDocs(query(collection(db, 'returnRequests'), limit(200)));
    const list = snap.docs
      .map((s) => mapReturnDoc(s.id, s.data() as Record<string, unknown>))
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    return { requests: list, rulesPending: false };
  } catch (err) {
    if (isPermissionDenied(err)) return { requests: [], rulesPending: true };
    throw err;
  }
}

export async function adminUpdateReturnRequest(params: {
  id: string;
  status: CustomerReturnStatus;
  adminNote?: string;
  refundMethod?: string;
  refundTrxId?: string;
}): Promise<void> {
  const data: Record<string, unknown> = {
    status: params.status,
    updatedAt: serverTimestamp(),
  };
  if (params.adminNote !== undefined) data.adminNote = params.adminNote.trim().slice(0, 800);
  if (params.refundMethod !== undefined) data.refundMethod = params.refundMethod.trim().slice(0, 40);
  if (params.refundTrxId !== undefined) data.refundTrxId = params.refundTrxId.trim().slice(0, 60);
  await updateDoc(doc(db, 'returnRequests', params.id), data);
}

// =========================================================================
// BACK-IN-STOCK NOTIFY ME (/stockNotifications)
// =========================================================================

export function buildStockNotifDocId(productId: string, uid: string): string {
  return `stk_${productId}_${uid}`;
}

export async function hasStockNotification(productId: string): Promise<boolean> {
  const user = auth.currentUser;
  if (!user) return false;
  try {
    const snap = await getDoc(doc(db, 'stockNotifications', buildStockNotifDocId(productId, user.uid)));
    return snap.exists();
  } catch {
    return false;
  }
}

export async function subscribeStockNotification(params: {
  productId: string;
  productSlug: string;
  productName: string;
  contact: string;
}): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('Please sign in to enable restock alerts.');
  const cleanContact = params.contact.trim().slice(0, 180);
  if (cleanContact.length < 5) throw new Error('Enter a valid mobile number or email.');
  const id = buildStockNotifDocId(params.productId, user.uid);
  await setDoc(doc(db, 'stockNotifications', id), {
    id,
    productId: params.productId,
    productSlug: params.productSlug.slice(0, 140),
    productName: params.productName.slice(0, 180),
    ownerId: user.uid,
    contact: cleanContact,
    notified: false,
    createdAt: serverTimestamp(),
  });
}

export async function adminFetchStockNotifications(): Promise<{
  items: StockNotificationRecord[];
  rulesPending: boolean;
}> {
  try {
    const snap = await getDocs(query(collection(db, 'stockNotifications'), limit(200)));
    const items = snap.docs
      .map((s) => {
        const d = s.data() as Record<string, unknown>;
        return {
          id: s.id,
          productId: String(d.productId || ''),
          productSlug: String(d.productSlug || ''),
          productName: String(d.productName || ''),
          ownerId: String(d.ownerId || ''),
          contact: String(d.contact || ''),
          notified: Boolean(d.notified),
          notifiedAt: typeof d.notifiedAt === 'string' ? d.notifiedAt : undefined,
          createdAt: tsToIso(d.createdAt),
        } satisfies StockNotificationRecord;
      })
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    return { items, rulesPending: false };
  } catch (err) {
    if (isPermissionDenied(err)) return { items: [], rulesPending: true };
    throw err;
  }
}

export async function adminMarkStockNotified(id: string, notified: boolean): Promise<void> {
  await updateDoc(doc(db, 'stockNotifications', id), {
    notified,
    notifiedAt: notified ? new Date().toISOString() : '',
  });
}
