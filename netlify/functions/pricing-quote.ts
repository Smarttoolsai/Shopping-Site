import { FeatureDisabledError, UnauthorizedError } from '../../server/backend/errors';
import {
  extractBearerFromHeader,
  verifyCallerIdentity,
  type AuthVerificationDeps,
} from '../../server/backend/firebaseAdmin';
import { tryCreateFirestoreCommerceRuntime } from '../../server/backend/runtimeDeps';
import { validatePricingQuoteRequest } from '../../server/backend/validation';
import type { PricingService } from '../../server/services/commerce/PricingService';
import { createFunctionRunner, jsonResponse, readJsonBodyWithLimit } from './_shared/http';

export interface PricingQuoteHandlerDeps {
  envProvider?: () => NodeJS.ProcessEnv;
  pricingService?: PricingService;
  authDeps?: AuthVerificationDeps;
  verifyToken?: (token: string) => Promise<{ uid: string }>;
  disableAutoRuntime?: boolean;
}

/**
 * Netlify Function — Trusted Pricing Quote (POST /api/v2/pricing/quote).
 * Disabled (503) by default while FF_SECURE_CHECKOUT_ENABLED is false.
 * Always verifies the Firebase ID token before computing quotes.
 */
export function createPricingQuoteHandler(deps: PricingQuoteHandlerDeps = {}) {
  return createFunctionRunner(
    'pricing_quote',
    ['POST'],
    async (req, { config, requestId, corsHeaders }) => {
      if (!config.featureFlags.secureCheckoutEnabled) {
        throw new FeatureDisabledError('secureCheckoutEnabled');
      }
      const authHeader = req.headers.get('authorization');
      const token = extractBearerFromHeader(authHeader);
      if (!token) {
        throw new UnauthorizedError('Authentication token is required for pricing quotes.');
      }

      let pricingService = deps.pricingService;
      let authDeps = deps.authDeps;
      if ((!pricingService || (!deps.verifyToken && !authDeps)) && !deps.disableAutoRuntime) {
        const runtime = tryCreateFirestoreCommerceRuntime(config);
        if (runtime) {
          pricingService = pricingService ?? runtime.pricingService;
          authDeps = authDeps ?? runtime.authDeps;
        }
      }

      // Strictly verify the bearer token (never skip verification when a pricingService is injected).
      if (deps.verifyToken) {
        try {
          await deps.verifyToken(token);
        } catch {
          throw new UnauthorizedError('Invalid or expired Firebase ID token.');
        }
      } else if (authDeps) {
        await verifyCallerIdentity(authHeader, authDeps, { requireVerifiedEmail: false });
      } else if (!pricingService) {
        return jsonResponse(
          501,
          {
            error: {
              code: 'BACKEND_RUNTIME_PENDING',
              message: 'Trusted server catalog adapter requires production IAM setup.',
              requestId,
            },
          },
          corsHeaders
        );
      } else {
        throw new UnauthorizedError('Token verification service is required for pricing quotes.');
      }

      const body = await readJsonBodyWithLimit(req);
      const validated = validatePricingQuoteRequest(body);

      if (!pricingService) {
        return jsonResponse(
          501,
          {
            error: {
              code: 'BACKEND_RUNTIME_PENDING',
              message: 'Trusted server catalog adapter requires production IAM setup.',
              requestId,
            },
          },
          corsHeaders
        );
      }
      const quote = await pricingService.calculateQuote(validated);
      return jsonResponse(200, { quote, requestId }, corsHeaders);
    },
    deps.envProvider
  );
}

export default createPricingQuoteHandler();

export const config = {
  path: '/api/v2/pricing/quote',
};
