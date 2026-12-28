import { Router } from 'express';
import crypto from 'node:crypto';
import { loadServerBackendConfig, toPublicHealthPayload } from './config';
import { FeatureDisabledError, ForbiddenError, toSafeErrorResponse, UnauthorizedError, ValidationError } from './errors';
import { createStructuredLogger } from './logger';
import { supplierService } from '../services/supplier/SupplierService';
import {
  createLiveAuthDeps,
  extractBearerFromHeader,
  initializeFirebaseAdmin,
  requireEnabledAdmin,
  verifyCallerIdentity,
} from './firebaseAdmin';
import { tryCreateFirestoreCommerceRuntime } from './runtimeDeps';
import { validateCodOrderRequest, validatePricingQuoteRequest } from './validation';
import { sanitizeCustomerOrderResponse } from '../services/commerce/FirestoreTransactionAdapter';
import { isSafeDocumentId } from '../../src/utils/validation';
import { handleDropbazarAdminRequest } from '../services/supplier/dropbazarApiHandlers';

/**
 * SERVER-SIDE ONLY: Trusted v2 API foundation router.
 *
 * Mounts safe, secret-free endpoints mirroring the Netlify Functions contract:
 *   - GET  /api/v2/health
 *   - POST /api/v2/pricing/quote          (503 while FF_SECURE_CHECKOUT_ENABLED=false)
 *   - POST /api/v2/orders                 (503 while FF_SECURE_CHECKOUT_ENABLED=false)
 *   - POST /api/v2/orders/cancel          (503 while FF_SECURE_CHECKOUT_ENABLED=false)
 *   - POST /api/v2/orders/return          (503 while FF_SECURE_CHECKOUT_ENABLED=false)
 *   - GET  /api/v2/admin/suppliers/status (requires enabled admin ID token; returns booleans only)
 */
export function createTrustedV2Router(): Router {
  const router = Router();
  const config = loadServerBackendConfig();
  const logger = createStructuredLogger(config.logLevel);

  router.get('/health', (_req, res) => {
    res.json(toPublicHealthPayload(config));
  });

  router.post('/pricing/quote', async (req, res) => {
    const requestId = crypto.randomUUID().slice(0, 12);
    try {
      if (!config.featureFlags.secureCheckoutEnabled) {
        throw new FeatureDisabledError('secureCheckoutEnabled');
      }
      if (!extractBearerFromHeader(req.headers.authorization)) {
        throw new UnauthorizedError('Authentication token is required for pricing quotes.');
      }
      const runtime = tryCreateFirestoreCommerceRuntime(config);
      if (!runtime) {
        res.status(501).json({
          error: {
            code: 'BACKEND_RUNTIME_PENDING',
            message: 'Trusted Firestore transaction adapter requires server IAM deployment before activation.',
            requestId,
          },
        });
        return;
      }
      await verifyCallerIdentity(req.headers.authorization, runtime.authDeps, {
        requireVerifiedEmail: false,
      });
      const validated = validatePricingQuoteRequest(req.body);
      const quote = await runtime.pricingService.calculateQuote(validated);
      res.json({ quote, requestId });
    } catch (err) {
      logger.warn('pricing_quote_error', {
        requestId,
        method: req.method,
        errorName: err instanceof Error ? err.name : 'UnknownError',
      });
      const safe = toSafeErrorResponse(err, requestId);
      res.status(safe.statusCode).json(safe.body);
    }
  });

  router.post('/orders', async (req, res) => {
    const requestId = crypto.randomUUID().slice(0, 12);
    try {
      if (!config.featureFlags.secureCheckoutEnabled) {
        throw new FeatureDisabledError('secureCheckoutEnabled');
      }
      if (!extractBearerFromHeader(req.headers.authorization)) {
        throw new UnauthorizedError('Authentication token is required to place an order.');
      }
      const runtime = tryCreateFirestoreCommerceRuntime(config);
      if (!runtime) {
        res.status(501).json({
          error: {
            code: 'BACKEND_RUNTIME_PENDING',
            message: 'Trusted Firestore transaction adapter requires server IAM deployment before activation.',
            requestId,
          },
        });
        return;
      }
      const caller = await verifyCallerIdentity(req.headers.authorization, runtime.authDeps, {
        requireVerifiedEmail: true,
      });
      const validated = validateCodOrderRequest(req.body);
      const result = await runtime.orderService.createCodOrder(caller, validated);
      res.status(result.duplicatePrevented ? 200 : 201).json({
        order: sanitizeCustomerOrderResponse(result.order),
        duplicatePrevented: result.duplicatePrevented,
        requestId,
      });
    } catch (err) {
      logger.warn('orders_create_error', {
        requestId,
        method: req.method,
        errorName: err instanceof Error ? err.name : 'UnknownError',
      });
      const safe = toSafeErrorResponse(err, requestId);
      res.status(safe.statusCode).json(safe.body);
    }
  });

  router.post('/orders/cancel', async (req, res) => {
    const requestId = crypto.randomUUID().slice(0, 12);
    try {
      if (!config.featureFlags.secureCheckoutEnabled) {
        throw new FeatureDisabledError('secureCheckoutEnabled');
      }
      if (!extractBearerFromHeader(req.headers.authorization)) {
        throw new UnauthorizedError('Authentication token is required to cancel an order.');
      }
      const runtime = tryCreateFirestoreCommerceRuntime(config);
      if (!runtime) {
        res.status(501).json({
          error: {
            code: 'BACKEND_RUNTIME_PENDING',
            message: 'Trusted order cancellation requires server IAM configuration.',
            requestId,
          },
        });
        return;
      }
      const actor = await verifyCallerIdentity(req.headers.authorization, runtime.authDeps, {
        requireVerifiedEmail: false,
      });
      if (!actor.isAdmin && !actor.emailVerified) {
        throw new ForbiddenError('Please verify your email address before cancelling an order.');
      }
      const orderId = typeof req.body?.orderId === 'string' ? req.body.orderId.trim() : '';
      const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim().slice(0, 240) : '';
      if (!isSafeDocumentId(orderId)) throw new ValidationError('Invalid orderId.');
      const updated = await runtime.orderService.transitionStatus({
        actor,
        orderId,
        nextStatus: 'cancelled',
        customerNote: reason || 'Cancelled upon request.',
      });
      res.json({ order: sanitizeCustomerOrderResponse(updated), requestId });
    } catch (err) {
      logger.warn('orders_cancel_error', {
        requestId,
        method: req.method,
        errorName: err instanceof Error ? err.name : 'UnknownError',
      });
      const safe = toSafeErrorResponse(err, requestId);
      res.status(safe.statusCode).json(safe.body);
    }
  });

  router.post('/orders/return', async (req, res) => {
    const requestId = crypto.randomUUID().slice(0, 12);
    try {
      if (!config.featureFlags.secureCheckoutEnabled) {
        throw new FeatureDisabledError('secureCheckoutEnabled');
      }
      if (!extractBearerFromHeader(req.headers.authorization)) {
        throw new UnauthorizedError('Authentication token is required to request a return.');
      }
      const runtime = tryCreateFirestoreCommerceRuntime(config);
      if (!runtime) {
        res.status(501).json({
          error: {
            code: 'BACKEND_RUNTIME_PENDING',
            message: 'Trusted return requests require server IAM configuration.',
            requestId,
          },
        });
        return;
      }
      const actor = await verifyCallerIdentity(req.headers.authorization, runtime.authDeps, {
        requireVerifiedEmail: false,
      });
      if (!actor.isAdmin && !actor.emailVerified) {
        throw new ForbiddenError('Please verify your email address before requesting a return.');
      }
      const orderId = typeof req.body?.orderId === 'string' ? req.body.orderId.trim() : '';
      const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim().slice(0, 400) : '';
      const idempotencyKey =
        typeof req.body?.idempotencyKey === 'string' ? req.body.idempotencyKey.trim() : '';
      if (!isSafeDocumentId(orderId)) throw new ValidationError('Invalid orderId.');
      if (!/^[a-zA-Z0-9_-]{8,128}$/.test(idempotencyKey)) {
        throw new ValidationError('idempotencyKey must be 8–128 alphanumeric, dash, or underscore characters.');
      }
      const result = await runtime.orderService.requestOrderReturn({
        actor,
        orderId,
        reason,
        returnWindowDays: 7,
        idempotencyKey,
      });
      res.status(result.duplicatePrevented ? 200 : 201).json({
        returnRequest: {
          id: result.returnRequest.id,
          orderId: result.returnRequest.orderId,
          status: result.returnRequest.status,
          refundStatus: result.returnRequest.refundStatus,
          reason: result.returnRequest.reason,
          createdAt: result.returnRequest.createdAt,
          updatedAt: result.returnRequest.updatedAt,
        },
        duplicatePrevented: result.duplicatePrevented,
        requestId,
      });
    } catch (err) {
      logger.warn('orders_return_error', {
        requestId,
        method: req.method,
        errorName: err instanceof Error ? err.name : 'UnknownError',
      });
      const safe = toSafeErrorResponse(err, requestId);
      res.status(safe.statusCode).json(safe.body);
    }
  });

  router.get('/admin/suppliers/status', async (req, res) => {
    const requestId = crypto.randomUUID().slice(0, 12);
    try {
      const handle = initializeFirebaseAdmin(config);
      await requireEnabledAdmin(req.headers.authorization, createLiveAuthDeps(handle));
      res.json({
        providers: supplierService.listProviderStatuses(),
        checkedAt: new Date().toISOString(),
      });
    } catch (err) {
      logger.warn('admin_suppliers_status_denied', { requestId, err });
      const safe = toSafeErrorResponse(err, requestId);
      res.status(safe.statusCode).json(safe.body);
    }
  });

  router.all('/admin/dropbazar', async (req, res) => {
    const query: Record<string, string | undefined> = {};
    for (const [k, v] of Object.entries(req.query || {})) {
      query[k] = typeof v === 'string' ? v : Array.isArray(v) && typeof v[0] === 'string' ? v[0] : undefined;
    }
    const body =
      req.body && typeof req.body === 'object' && !Array.isArray(req.body)
        ? (req.body as Record<string, unknown>)
        : {};
    const action = String(query.action || body.action || 'status');
    const result = await handleDropbazarAdminRequest({
      method: req.method,
      action,
      query,
      body,
      authHeader: req.headers.authorization,
    });
    res.setHeader('Cache-Control', 'no-store');
    res.status(result.statusCode).json(result.body);
  });

  return router;
}
