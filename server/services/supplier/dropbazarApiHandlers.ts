import crypto from 'node:crypto';
import { loadServerBackendConfig } from '../../backend/config';
import type { AdminRuntimeHandle } from '../../backend/firebaseAdmin';
import { verifyFirebaseIdToken } from '../../firebaseToken';
import {
  DropbazarApiError,
  DropbazarBdAdapter,
  dropbazarBdAdapter,
  mapDropbazarStatusToBazarMart,
  parseDropbazarWebhookEvent,
  readDropbazarBdConfigFromEnv,
  verifyDropbazarWebhookSignature,
  type DropbazarOrderPayload,
} from './DropbazarBdAdapter';

/**
 * SERVER-SIDE ONLY: Shared HTTP handlers for DropbazarBD Partner API v1 proxy
 * and HMAC-verified webhooks. Reused identically by:
 *   - Vercel Serverless Functions (`/api/admin/dropbazar.ts`, `/api/webhooks/dropshipping/dropbazar.ts`)
 *   - Local Express Dev Server (`/server/backend/apiRouter.ts`, `/server.ts`)
 */

export interface HandlerResponse {
  statusCode: number;
  body: Record<string, unknown>;
}

const RECENT_WEBHOOK_IDS_MAX = 2000;
const recentWebhookIds = new Set<string>();

function rememberWebhookDelivery(deliveryId: string): boolean {
  if (recentWebhookIds.has(deliveryId)) return false;
  if (recentWebhookIds.size >= RECENT_WEBHOOK_IDS_MAX) {
    const oldest = recentWebhookIds.values().next().value;
    if (oldest) recentWebhookIds.delete(oldest);
  }
  recentWebhookIds.add(deliveryId);
  return true;
}

export function resetWebhookDedupCacheForTests(): void {
  recentWebhookIds.clear();
}

function extractBearerFromHeader(headerValue?: string | null): string | null {
  if (!headerValue) return null;
  const match = /^Bearer\s+(.+)$/i.exec(headerValue.trim());
  const token = match?.[1]?.trim();
  return token && token.length >= 20 ? token : null;
}

function hasFirebaseAdminIam(): boolean {
  return (
    Boolean(process.env.GOOGLE_APPLICATION_CREDENTIALS) ||
    Boolean(process.env.FIRESTORE_EMULATOR_HOST) ||
    Boolean(process.env.K_SERVICE) ||
    process.env.FIREBASE_ADMIN_ENABLED === 'true'
  );
}

export interface DropbazarAdminAuthDeps {
  verifyTokenAndCheckAdmin: (authHeader?: string | null) => Promise<{
    ok: boolean;
    statusCode: number;
    uid?: string;
    message?: string;
  }>;
}

async function checkAdminDocViaRest(
  projectId: string,
  databaseId: string,
  uid: string,
  idToken: string
): Promise<boolean> {
  if (!projectId || !databaseId || !/^[a-zA-Z0-9_-]{1,128}$/.test(uid)) {
    return false;
  }
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    projectId
  )}/databases/${encodeURIComponent(databaseId)}/documents/admins/${encodeURIComponent(uid)}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${idToken}`,
        Accept: 'application/json',
      },
      signal: controller.signal,
    });
    if (!res.ok) return false;
    const json = (await res.json()) as {
      fields?: { enabled?: { booleanValue?: boolean } };
    };
    return json.fields?.enabled?.booleanValue === true;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

export function createLiveDropbazarAdminAuthDeps(): DropbazarAdminAuthDeps {
  return {
    verifyTokenAndCheckAdmin: async (authHeader?: string | null) => {
      const token = extractBearerFromHeader(authHeader);
      if (!token) {
        return {
          ok: false,
          statusCode: 401,
          message: 'Admin sign-in token is required.',
        };
      }

      const verified = await verifyFirebaseIdToken(token);
      if (!verified?.uid) {
        return {
          ok: false,
          statusCode: 401,
          message: 'Invalid or expired Firebase session token.',
        };
      }

      const config = loadServerBackendConfig();
      // Only use Admin SDK Firestore when IAM credentials/emulator are configured.
      // Otherwise go straight to Firestore REST forwarding the caller's own ID token
      // (avoids hanging/crashing inside firebase-admin ADC lookup on Vercel).
      let isAdmin = false;
      const adminHandle = await tryGetAdminFirestore();
      if (adminHandle) {
        try {
          const snap = await adminHandle.db.doc(`admins/${verified.uid}`).get();
          isAdmin = snap.exists && snap.data()?.enabled === true;
        } catch {
          isAdmin = await checkAdminDocViaRest(
            config.firebaseProjectId,
            config.firestoreDatabaseId,
            verified.uid,
            token
          );
        }
      } else {
        isAdmin = await checkAdminDocViaRest(
          config.firebaseProjectId,
          config.firestoreDatabaseId,
          verified.uid,
          token
        );
      }

      if (!isAdmin) {
        return {
          ok: false,
          statusCode: 403,
          message: 'Administrator access requires an enabled admin account.',
        };
      }

      return { ok: true, statusCode: 200, uid: verified.uid };
    },
  };
}

function parsePositiveInt(val: unknown): number | undefined {
  const n = Number(val);
  return Number.isInteger(n) && n > 0 ? n : undefined;
}

export async function handleDropbazarAdminRequest(params: {
  method: string;
  action: string;
  query: Record<string, string | undefined>;
  body: Record<string, unknown>;
  authHeader?: string | null;
  adapter?: DropbazarBdAdapter;
  authDeps?: DropbazarAdminAuthDeps;
}): Promise<HandlerResponse> {
  const requestId = crypto.randomUUID().slice(0, 12);
  const authDeps = params.authDeps || createLiveDropbazarAdminAuthDeps();
  const authCheck = await authDeps.verifyTokenAndCheckAdmin(params.authHeader);
  if (!authCheck.ok) {
    return {
      statusCode: authCheck.statusCode,
      body: {
        error: {
          code: authCheck.statusCode === 401 ? 'UNAUTHORIZED' : 'FORBIDDEN',
          message: authCheck.message || 'Access denied.',
          requestId,
        },
      },
    };
  }

  const adapter = params.adapter || dropbazarBdAdapter;
  const action = String(params.action || 'status').trim().toLowerCase();

  try {
    if (action === 'status') {
      return {
        statusCode: 200,
        body: {
          ...adapter.getConfigSummary(),
          webhookUrlPath: '/api/webhooks/dropshipping/dropbazar',
          checkedAt: new Date().toISOString(),
          requestId,
        },
      };
    }

    if (action === 'wallet') {
      const wallet = await adapter.getWalletBalance();
      return { statusCode: 200, body: { wallet, requestId } };
    }

    if (action === 'categories') {
      const categories = await adapter.getCategories();
      return { statusCode: 200, body: { categories, requestId } };
    }

    if (action === 'products') {
      const result = await adapter.getProducts({
        category_id: parsePositiveInt(params.query.category_id),
        search: params.query.search,
        updated_since: params.query.updated_since,
        page: parsePositiveInt(params.query.page) || 1,
        per_page: parsePositiveInt(params.query.per_page) || 24,
      });
      return { statusCode: 200, body: { products: result.items, meta: result.meta, requestId } };
    }

    if (action === 'product') {
      const productId = parsePositiveInt(params.query.id);
      if (!productId) {
        return {
          statusCode: 400,
          body: { error: { code: 'BAD_REQUEST', message: 'Valid numeric product id is required.', requestId } },
        };
      }
      const product = await adapter.getProductById(productId);
      return { statusCode: 200, body: { product, requestId } };
    }

    if (action === 'posts') {
      const posts = await adapter.getPosts({
        boost: params.query.boost === '1' || params.query.boost === 'true',
        page: parsePositiveInt(params.query.page) || 1,
        per_page: parsePositiveInt(params.query.per_page) || 20,
      });
      return { statusCode: 200, body: { posts, requestId } };
    }

    if (action === 'districts') {
      const bypass = params.query.fresh === '1';
      const districts = await adapter.getDistricts(bypass);
      return { statusCode: 200, body: { districts, requestId } };
    }

    if (action === 'thanas') {
      const districtId = parsePositiveInt(params.query.district_id);
      if (!districtId) {
        return {
          statusCode: 400,
          body: { error: { code: 'BAD_REQUEST', message: 'Valid numeric district_id is required.', requestId } },
        };
      }
      const bypass = params.query.fresh === '1';
      const thanas = await adapter.getThanas(districtId, bypass);
      return { statusCode: 200, body: { thanas, requestId } };
    }

    if (action === 'orders') {
      const orders = await adapter.listOrders({
        status: params.query.status,
        search: params.query.search,
        date_from: params.query.date_from,
        date_to: params.query.date_to,
        page: parsePositiveInt(params.query.page) || 1,
      });
      return { statusCode: 200, body: { orders, requestId } };
    }

    if (action === 'order-status') {
      const orderId = (params.query.id || String(params.body.id || '')).trim();
      if (!orderId || orderId.length > 80) {
        return {
          statusCode: 400,
          body: { error: { code: 'BAD_REQUEST', message: 'Valid DropbazarBD order id is required.', requestId } },
        };
      }
      const order = await adapter.getOrderById(orderId);
      const mapped = mapDropbazarStatusToBazarMart(order.status);
      return { statusCode: 200, body: { order, mapped, requestId } };
    }

    if (params.method !== 'POST') {
      return {
        statusCode: 405,
        body: { error: { code: 'METHOD_NOT_ALLOWED', message: 'POST required for this action.', requestId } },
      };
    }

    if (action === 'order-preview') {
      const payload = params.body.payload as DropbazarOrderPayload | undefined;
      if (!payload || typeof payload !== 'object') {
        return {
          statusCode: 400,
          body: { error: { code: 'BAD_REQUEST', message: 'Order payload object is required.', requestId } },
        };
      }
      const preview = await adapter.previewOrder(payload);
      return { statusCode: 200, body: { preview, requestId } };
    }

    if (action === 'order-submit') {
      const payload = params.body.payload as DropbazarOrderPayload | undefined;
      const idempotencyKey =
        typeof params.body.idempotencyKey === 'string' && params.body.idempotencyKey.trim()
          ? params.body.idempotencyKey.trim().slice(0, 128)
          : undefined;
      if (!payload || typeof payload !== 'object') {
        return {
          statusCode: 400,
          body: { error: { code: 'BAD_REQUEST', message: 'Order payload object is required.', requestId } },
        };
      }
      const order = await adapter.submitDropbazarOrder(payload, idempotencyKey);
      const mapped = mapDropbazarStatusToBazarMart(order.status);
      return {
        statusCode: order.duplicate ? 200 : 201,
        body: { order, mapped, duplicate: Boolean(order.duplicate), requestId },
      };
    }

    if (action === 'order-cancel') {
      const orderId = String(params.body.id || '').trim();
      const reason = typeof params.body.reason === 'string' ? params.body.reason.trim().slice(0, 240) : undefined;
      if (!orderId || orderId.length > 80) {
        return {
          statusCode: 400,
          body: { error: { code: 'BAD_REQUEST', message: 'Valid DropbazarBD order id is required.', requestId } },
        };
      }
      const result = await adapter.cancelOrderById(orderId, reason);
      return { statusCode: 200, body: { result, requestId } };
    }

    return {
      statusCode: 400,
      body: { error: { code: 'UNKNOWN_ACTION', message: `Unsupported action: "${action}".`, requestId } },
    };
  } catch (err) {
    if (err instanceof DropbazarApiError) {
      return {
        statusCode: err.statusCode >= 400 && err.statusCode < 600 ? err.statusCode : 502,
        body: {
          error: {
            code: err.code,
            message: err.message,
            retryable: err.retryable,
            fallbackAction: 'manual_required',
            requestId,
          },
        },
      };
    }
    const normalized = adapter.normalizeError(err);
    return {
      statusCode: 502,
      body: {
        error: {
          code: normalized.code,
          message: normalized.message,
          retryable: normalized.retryable,
          fallbackAction: 'manual_required',
          requestId,
        },
      },
    };
  }
}

async function tryGetAdminFirestore(): Promise<AdminRuntimeHandle | null> {
  // Only dynamically load firebase-admin when service credentials/emulator are present.
  if (!hasFirebaseAdminIam()) return null;
  try {
    const { initializeFirebaseAdmin } = await import('../../backend/firebaseAdmin');
    return initializeFirebaseAdmin(loadServerBackendConfig());
  } catch {
    return null;
  }
}

export async function handleDropbazarWebhookRequest(params: {
  rawBody: string | Buffer;
  signatureHeader?: string | null;
  webhookIdHeader?: string | null;
  webhookSecret?: string | null;
  nowSeconds?: number;
  adminHandle?: AdminRuntimeHandle | null;
}): Promise<HandlerResponse> {
  const secret =
    params.webhookSecret !== undefined
      ? params.webhookSecret
      : readDropbazarBdConfigFromEnv().webhookSecret;

  const verification = verifyDropbazarWebhookSignature({
    rawBody: params.rawBody,
    signatureHeader: params.signatureHeader,
    secret,
    nowSeconds: params.nowSeconds,
  });

  if (!verification.valid) {
    return {
      statusCode: verification.reason === 'missing_webhook_secret' ? 503 : 401,
      body: {
        received: false,
        error: verification.reason || 'invalid_signature',
      },
    };
  }

  let parsedBody: unknown;
  try {
    const text = Buffer.isBuffer(params.rawBody)
      ? params.rawBody.toString('utf8')
      : params.rawBody;
    parsedBody = JSON.parse(text);
  } catch {
    return {
      statusCode: 400,
      body: { received: false, error: 'invalid_json_body' },
    };
  }

  const event = parseDropbazarWebhookEvent(parsedBody, params.webhookIdHeader);
  if (!event) {
    return {
      statusCode: 400,
      body: { received: false, error: 'invalid_webhook_payload' },
    };
  }

  // Fast in-memory dedup before touching Firestore
  if (!rememberWebhookDelivery(event.deliveryId)) {
    return {
      statusCode: 200,
      body: { received: true, duplicate: true, deliveryId: event.deliveryId },
    };
  }

  const mappedStatus = mapDropbazarStatusToBazarMart(event.rawStatus);
  const handle = params.adminHandle !== undefined ? params.adminHandle : await tryGetAdminFirestore();

  if (!handle) {
    return {
      statusCode: 202,
      body: {
        received: true,
        duplicate: false,
        persisted: false,
        reason: 'firestore_iam_not_configured',
        deliveryId: event.deliveryId,
        event: event.event,
        mappedStatus: mappedStatus.canonical,
      },
    };
  }

  // Persist idempotency marker and update matching order when Admin Firestore IAM is available.
  if (!/^[a-zA-Z0-9._-]{1,128}$/.test(event.deliveryId) || event.deliveryId.includes('..')) {
    return {
      statusCode: 400,
      body: { received: false, error: 'invalid_delivery_id' },
    };
  }
  try {
    const webhookDocRef = handle.db.doc(`webhookEvents/dropbazar_${event.deliveryId}`);
    const alreadyExists = await handle.db.runTransaction(async (tx) => {
      const snap = await tx.get(webhookDocRef);
      if (snap.exists) return true;
      tx.set(webhookDocRef, {
        id: `dropbazar_${event.deliveryId}`,
        provider: 'dropbazarbd',
        deliveryId: event.deliveryId,
        event: event.event,
        externalOrderId: event.externalOrderId || null,
        dropbazarOrderId: event.dropbazarOrderId || null,
        rawStatus: event.rawStatus || null,
        occurredAt: event.occurredAt,
        receivedAt: new Date().toISOString(),
      });
      return false;
    });

    if (alreadyExists) {
      return {
        statusCode: 200,
        body: { received: true, duplicate: true, deliveryId: event.deliveryId },
      };
    }

    let orderUpdated = false;
    const lookupValue = event.externalOrderId || event.dropbazarOrderId;
    if (lookupValue) {
      const orderQuery = event.externalOrderId
        ? handle.db.collection('orders').where('orderNumber', '==', event.externalOrderId).limit(1)
        : handle.db.collection('orders').where('supplierOrderRef', '==', event.dropbazarOrderId).limit(1);
      const snap = await orderQuery.get();
      if (!snap.empty) {
        const orderDoc = snap.docs[0];
        const existing = orderDoc.data() as Record<string, unknown>;
        const currentStatus = String(existing.status || '');
        const isTerminal = currentStatus === 'Cancelled' || currentStatus === 'Returned';
        const prevHistory = Array.isArray(existing.statusHistory) ? existing.statusHistory : [];
        const noteParts = [`DropbazarBD webhook (${event.event})`];
        if (event.rawStatus) noteParts.push(`status: ${event.rawStatus}`);
        if (event.courierName) noteParts.push(`courier: ${event.courierName}`);
        if (event.trackingCode) noteParts.push(`tracking: ${event.trackingCode}`);

        const updates: Record<string, unknown> = {
          supplierSyncStatus: 'synced',
          updatedAt: new Date(),
        };
        if (event.dropbazarOrderId && !existing.supplierOrderRef) {
          updates.supplierOrderRef = event.dropbazarOrderId;
        }
        if (mappedStatus.orderStatus && !isTerminal) {
          updates.status = mappedStatus.orderStatus;
        }
        if (mappedStatus.paymentStatus && !isTerminal) {
          updates.paymentStatus = mappedStatus.paymentStatus;
        }
        if (prevHistory.length < 25) {
          updates.statusHistory = [
            ...prevHistory,
            {
              status: mappedStatus.orderStatus || String(existing.status || 'Processing'),
              timestamp: new Date().toISOString(),
              note: noteParts.join(' · ').slice(0, 400),
              source: 'supplier-api',
            },
          ];
        }

        await orderDoc.ref.update(updates);
        orderUpdated = true;
      }
    }

    return {
      statusCode: 200,
      body: {
        received: true,
        duplicate: false,
        persisted: true,
        orderUpdated,
        deliveryId: event.deliveryId,
        mappedStatus: mappedStatus.canonical,
      },
    };
  } catch (err) {
    console.warn(
      '[dropbazar webhook] Firestore update failed:',
      err instanceof Error ? err.message : 'unknown'
    );
    return {
      statusCode: 202,
      body: {
        received: true,
        duplicate: false,
        persisted: false,
        reason: 'firestore_write_failed',
        deliveryId: event.deliveryId,
      },
    };
  }
}
