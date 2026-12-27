import { Router } from 'express';
import crypto from 'node:crypto';
import { loadServerBackendConfig, toPublicHealthPayload } from './config';
import { FeatureDisabledError, toSafeErrorResponse } from './errors';
import { createStructuredLogger } from './logger';
import { supplierService } from '../services/supplier/SupplierService';
import { createLiveAuthDeps, initializeFirebaseAdmin, requireEnabledAdmin } from './firebaseAdmin';

/**
 * SERVER-SIDE ONLY: Trusted v2 API foundation router.
 *
 * Mounts safe, secret-free endpoints:
 *   - GET  /api/v2/health
 *   - POST /api/v2/orders                (returns 503 while SECURE_CHECKOUT_ENABLED=false)
 *   - GET  /api/v2/admin/suppliers/status (requires enabled admin ID token; returns booleans only)
 */
export function createTrustedV2Router(): Router {
  const router = Router();
  const config = loadServerBackendConfig();
  const logger = createStructuredLogger(config.logLevel);

  router.get('/health', (_req, res) => {
    res.json(toPublicHealthPayload(config));
  });

  router.post('/orders', (_req, res) => {
    const requestId = crypto.randomUUID().slice(0, 12);
    if (!config.featureFlags.secureCheckoutEnabled) {
      const safe = toSafeErrorResponse(new FeatureDisabledError('secureCheckoutEnabled'), requestId);
      res.status(safe.statusCode).json(safe.body);
      return;
    }
    res.status(501).json({
      error: {
        code: 'BACKEND_RUNTIME_PENDING',
        message: 'Trusted Firestore transaction adapter requires server IAM deployment before activation.',
        requestId,
      },
    });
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

  return router;
}
