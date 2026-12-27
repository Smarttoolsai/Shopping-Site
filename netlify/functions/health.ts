import { toPublicHealthPayload } from '../../server/backend/config';
import { createFunctionRunner, jsonResponse } from './_shared/http';

/**
 * Netlify Function — Secret-Free Health Check (GET /api/v2/health).
 * Returns only non-secret runtime flags and named-DB configuration boolean.
 */
export const createHealthHandler = (envProvider: () => NodeJS.ProcessEnv = () => process.env) =>
  createFunctionRunner(
    'health',
    ['GET'],
    async (_req, { config, corsHeaders }) =>
      jsonResponse(200, toPublicHealthPayload(config), corsHeaders),
    envProvider
  );

export default createHealthHandler();

export const config = {
  path: '/api/v2/health',
};
