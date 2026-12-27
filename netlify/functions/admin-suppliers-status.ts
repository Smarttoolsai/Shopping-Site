import {
  createLiveAuthDeps,
  initializeFirebaseAdmin,
  requireEnabledAdmin,
  type AuthVerificationDeps,
} from '../../server/backend/firebaseAdmin';
import { supplierService } from '../../server/services/supplier/SupplierService';
import { createFunctionRunner, jsonResponse } from './_shared/http';

export interface AdminSuppliersStatusDeps {
  envProvider?: () => NodeJS.ProcessEnv;
  authDeps?: AuthVerificationDeps;
}

/**
 * Netlify Function — Admin Supplier Readiness Status (GET /api/v2/admin/suppliers/status).
 * Requires enabled admin UID (/admins/{uid}.enabled === true). Returns booleans only.
 */
export function createAdminSuppliersStatusHandler(deps: AdminSuppliersStatusDeps = {}) {
  return createFunctionRunner(
    'admin_suppliers_status',
    ['GET'],
    async (req, { config, requestId, corsHeaders }) => {
      const authDeps = deps.authDeps ?? createLiveAuthDeps(initializeFirebaseAdmin(config));
      await requireEnabledAdmin(req.headers.get('authorization'), authDeps);
      return jsonResponse(
        200,
        {
          providers: supplierService.listProviderStatuses(),
          checkedAt: new Date().toISOString(),
          requestId,
        },
        corsHeaders
      );
    },
    deps.envProvider
  );
}

export default createAdminSuppliersStatusHandler();

export const config = {
  path: '/api/v2/admin/suppliers/status',
};
