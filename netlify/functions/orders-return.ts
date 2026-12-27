import {
  FeatureDisabledError,
  ForbiddenError,
  UnauthorizedError,
  ValidationError,
} from '../../server/backend/errors';
import {
  extractBearerFromHeader,
  verifyCallerIdentity,
  type AuthVerificationDeps,
} from '../../server/backend/firebaseAdmin';
import { tryCreateFirestoreCommerceRuntime } from '../../server/backend/runtimeDeps';
import type { OrderProcessingService } from '../../server/services/commerce/OrderProcessingService';
import { isSafeDocumentId } from '../../src/utils/validation';
import { createFunctionRunner, jsonResponse, readJsonBodyWithLimit } from './_shared/http';

export interface OrderReturnHandlerDeps {
  envProvider?: () => NodeJS.ProcessEnv;
  authDeps?: AuthVerificationDeps;
  orderService?: OrderProcessingService;
  returnWindowDays?: number;
  disableAutoRuntime?: boolean;
}

/**
 * Netlify Function — Customer Return Request (POST /api/v2/orders/return).
 * Disabled (503) by default while FF_SECURE_CHECKOUT_ENABLED is false.
 * Submits a manual-review return request only; never triggers automatic refunds
 * or external supplier API calls.
 */
export function createOrdersReturnHandler(deps: OrderReturnHandlerDeps = {}) {
  return createFunctionRunner(
    'orders_return',
    ['POST'],
    async (req, { config, requestId, corsHeaders }) => {
      if (!config.featureFlags.secureCheckoutEnabled) {
        throw new FeatureDisabledError('secureCheckoutEnabled');
      }

      const authHeader = req.headers.get('authorization');
      if (!extractBearerFromHeader(authHeader)) {
        throw new UnauthorizedError('Authentication token is required to request a return.');
      }

      let authDeps = deps.authDeps;
      let orderService = deps.orderService;
      if ((!authDeps || !orderService) && !deps.disableAutoRuntime) {
        const runtime = tryCreateFirestoreCommerceRuntime(config);
        if (runtime) {
          authDeps = authDeps ?? runtime.authDeps;
          orderService = orderService ?? runtime.orderService;
        }
      }

      if (!authDeps || !orderService) {
        return jsonResponse(
          501,
          {
            error: {
              code: 'BACKEND_RUNTIME_PENDING',
              message: 'Trusted return requests require server IAM configuration.',
              requestId,
            },
          },
          corsHeaders
        );
      }

      const actor = await verifyCallerIdentity(authHeader, authDeps, {
        requireVerifiedEmail: false,
      });
      if (!actor.isAdmin && !actor.emailVerified) {
        throw new ForbiddenError('Please verify your email address before requesting a return.');
      }

      const raw = (await readJsonBodyWithLimit(req)) as Record<string, unknown>;
      const orderId = typeof raw?.orderId === 'string' ? raw.orderId.trim() : '';
      const reason = typeof raw?.reason === 'string' ? raw.reason.trim().slice(0, 400) : '';
      const idempotencyKey =
        typeof raw?.idempotencyKey === 'string' ? raw.idempotencyKey.trim() : '';

      if (!isSafeDocumentId(orderId)) {
        throw new ValidationError('Invalid orderId.');
      }
      if (!/^[a-zA-Z0-9_-]{8,128}$/.test(idempotencyKey)) {
        throw new ValidationError('idempotencyKey must be 8–128 alphanumeric, dash, or underscore characters.');
      }

      const result = await orderService.requestOrderReturn({
        actor,
        orderId,
        reason,
        returnWindowDays: deps.returnWindowDays ?? 7,
        idempotencyKey,
      });

      return jsonResponse(
        result.duplicatePrevented ? 200 : 201,
        {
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
        },
        corsHeaders
      );
    },
    deps.envProvider
  );
}

export default createOrdersReturnHandler();

export const config = {
  path: '/api/v2/orders/return',
};
