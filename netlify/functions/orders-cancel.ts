import { FeatureDisabledError, ForbiddenError, UnauthorizedError, ValidationError } from '../../server/backend/errors';
import {
  extractBearerFromHeader,
  verifyCallerIdentity,
  type AuthVerificationDeps,
} from '../../server/backend/firebaseAdmin';
import { tryCreateFirestoreCommerceRuntime } from '../../server/backend/runtimeDeps';
import { sanitizeCustomerOrderResponse } from '../../server/services/commerce/FirestoreTransactionAdapter';
import type { OrderProcessingService } from '../../server/services/commerce/OrderProcessingService';
import { isSafeDocumentId } from '../../src/utils/validation';
import { createFunctionRunner, jsonResponse, readJsonBodyWithLimit } from './_shared/http';

export interface OrderCancelHandlerDeps {
  envProvider?: () => NodeJS.ProcessEnv;
  authDeps?: AuthVerificationDeps;
  orderService?: OrderProcessingService;
  disableAutoRuntime?: boolean;
}

/**
 * Netlify Function — Order Cancellation (POST /api/v2/orders/cancel).
 * Disabled (503) by default while FF_SECURE_CHECKOUT_ENABLED is false.
 */
export function createOrdersCancelHandler(deps: OrderCancelHandlerDeps = {}) {
  return createFunctionRunner(
    'orders_cancel',
    ['POST'],
    async (req, { config, requestId, corsHeaders }) => {
      if (!config.featureFlags.secureCheckoutEnabled) {
        throw new FeatureDisabledError('secureCheckoutEnabled');
      }

      const authHeader = req.headers.get('authorization');
      if (!extractBearerFromHeader(authHeader)) {
        throw new UnauthorizedError('Authentication token is required to cancel an order.');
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
              message: 'Trusted order cancellation requires server IAM configuration.',
              requestId,
            },
          },
          corsHeaders
        );
      }

      const actor = await verifyCallerIdentity(
        authHeader,
        authDeps,
        { requireVerifiedEmail: false }
      );
      if (!actor.isAdmin && !actor.emailVerified) {
        throw new ForbiddenError('Please verify your email address before cancelling an order.');
      }

      const raw = (await readJsonBodyWithLimit(req)) as Record<string, unknown>;
      const orderId = typeof raw?.orderId === 'string' ? raw.orderId.trim() : '';
      const reason = typeof raw?.reason === 'string' ? raw.reason.trim().slice(0, 240) : '';
      if (!isSafeDocumentId(orderId)) {
        throw new ValidationError('Invalid orderId.');
      }

      const updated = await orderService.transitionStatus({
        actor,
        orderId,
        nextStatus: 'cancelled',
        customerNote: reason || 'Cancelled upon request.',
      });
      return jsonResponse(200, { order: sanitizeCustomerOrderResponse(updated), requestId }, corsHeaders);
    },
    deps.envProvider
  );
}

export default createOrdersCancelHandler();

export const config = {
  path: '/api/v2/orders/cancel',
};
