import { FeatureDisabledError, UnauthorizedError } from '../../server/backend/errors';
import {
  extractBearerFromHeader,
  verifyCallerIdentity,
  type AuthVerificationDeps,
  type VerifiedCallerIdentity,
} from '../../server/backend/firebaseAdmin';
import { tryCreateFirestoreCommerceRuntime } from '../../server/backend/runtimeDeps';
import { validateCodOrderRequest } from '../../server/backend/validation';
import { sanitizeCustomerOrderResponse } from '../../server/services/commerce/FirestoreTransactionAdapter';
import type { OrderProcessingService } from '../../server/services/commerce/OrderProcessingService';
import { createFunctionRunner, jsonResponse, readJsonBodyWithLimit } from './_shared/http';

export interface OrdersHandlerDeps {
  envProvider?: () => NodeJS.ProcessEnv;
  authDeps?: AuthVerificationDeps;
  orderService?: OrderProcessingService;
  /** Disables automatic live Firestore Admin initialization (used in isolated unit tests). */
  disableAutoRuntime?: boolean;
}

/**
 * Netlify Function — Trusted COD Order Creation (POST /api/v2/orders).
 * Disabled (503) by default while FF_SECURE_CHECKOUT_ENABLED is false.
 *
 * Security invariants:
 * - Customer UID derived exclusively from verified Firebase ID token.
 * - Authentication is verified BEFORE parsing/validating request payloads.
 * - Client-supplied prices, discounts, totals, delivery fees, supplier costs,
 *   profit, ownerId, status, and paymentStatus are strictly rejected (400).
 * - Cash on Delivery only (amountDueNowPaisa = 0).
 * - Response is sanitized to strip any internal-only financial/cost data.
 */
export function createOrdersHandler(deps: OrdersHandlerDeps = {}) {
  return createFunctionRunner(
    'orders_create',
    ['POST'],
    async (req, { config, requestId, corsHeaders }) => {
      if (!config.featureFlags.secureCheckoutEnabled) {
        throw new FeatureDisabledError('secureCheckoutEnabled');
      }

      const authHeader = req.headers.get('authorization');
      if (!extractBearerFromHeader(authHeader)) {
        throw new UnauthorizedError('Authentication token is required to place an order.');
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
              message: 'Trusted Firestore transaction adapter requires server IAM configuration.',
              requestId,
            },
          },
          corsHeaders
        );
      }

      const caller: VerifiedCallerIdentity = await verifyCallerIdentity(
        authHeader,
        authDeps,
        { requireVerifiedEmail: true }
      );

      const body = await readJsonBodyWithLimit(req);
      const validated = validateCodOrderRequest(body);

      const result = await orderService.createCodOrder(caller, validated);
      return jsonResponse(
        result.duplicatePrevented ? 200 : 201,
        {
          order: sanitizeCustomerOrderResponse(result.order),
          duplicatePrevented: result.duplicatePrevented,
          requestId,
        },
        corsHeaders
      );
    },
    deps.envProvider
  );
}

export default createOrdersHandler();

export const config = {
  path: '/api/v2/orders',
};
