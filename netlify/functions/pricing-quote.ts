import { FeatureDisabledError, UnauthorizedError } from '../../server/backend/errors';
import { validatePricingQuoteRequest } from '../../server/backend/validation';
import { extractBearerFromHeader } from '../../server/backend/firebaseAdmin';
import type { PricingService } from '../../server/services/commerce/PricingService';
import { createFunctionRunner, jsonResponse, readJsonBodyWithLimit } from './_shared/http';

export interface PricingQuoteHandlerDeps {
  envProvider?: () => NodeJS.ProcessEnv;
  pricingService?: PricingService;
  verifyToken?: (token: string) => Promise<{ uid: string }>;
}

/**
 * Netlify Function — Trusted Pricing Quote (POST /api/v2/pricing/quote).
 * Disabled (503) by default while FF_SECURE_CHECKOUT_ENABLED is false.
 */
export function createPricingQuoteHandler(deps: PricingQuoteHandlerDeps = {}) {
  return createFunctionRunner(
    'pricing_quote',
    ['POST'],
    async (req, { config, requestId, corsHeaders }) => {
      if (!config.featureFlags.secureCheckoutEnabled) {
        throw new FeatureDisabledError('secureCheckoutEnabled');
      }
      const token = extractBearerFromHeader(req.headers.get('authorization'));
      if (!token) {
        throw new UnauthorizedError('Authentication token is required for pricing quotes.');
      }
      if (deps.verifyToken) {
        await deps.verifyToken(token);
      }
      const body = await readJsonBodyWithLimit(req);
      const validated = validatePricingQuoteRequest(body);

      if (!deps.pricingService) {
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
      const quote = await deps.pricingService.calculateQuote(validated);
      return jsonResponse(200, { quote, requestId }, corsHeaders);
    },
    deps.envProvider
  );
}

export default createPricingQuoteHandler();

export const config = {
  path: '/api/v2/pricing/quote',
};
