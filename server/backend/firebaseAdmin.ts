import { getApp, getApps, initializeApp, type App } from 'firebase-admin/app';
import { getAuth, type Auth } from 'firebase-admin/auth';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';
import { ForbiddenError, UnauthorizedError } from './errors';
import { loadServerBackendConfig, type ServerBackendConfig } from './config';

/**
 * SERVER-SIDE ONLY: Guarded Firebase Admin SDK foundation.
 *
 * Security rules:
 * - Never requests, generates, or commits service account JSON keys.
 * - Uses Application Default Credentials (or emulator env vars in local tests).
 * - Always passes explicit named `firestoreDatabaseId` when configured and not `(default)`.
 * - Enforces enabled-admin check (`/admins/{uid}.enabled === true`) for BOTH Google and
 *   manual email/password admin accounts identically (no reliance on email alone).
 */
export interface AdminRuntimeHandle {
  app: App;
  auth: Auth;
  db: Firestore;
  databaseId: string;
  projectId: string;
}

export interface VerifiedCallerIdentity {
  uid: string;
  email?: string;
  emailVerified: boolean;
  signInProvider?: string;
  isAdmin: boolean;
}

export interface AuthVerificationDeps {
  verifyIdToken: (token: string) => Promise<{
    uid: string;
    email?: string;
    email_verified?: boolean;
    firebase?: { sign_in_provider?: string };
  }>;
  getAdminDoc: (uid: string) => Promise<{ exists: boolean; data?: Record<string, unknown> }>;
}

let cachedHandle: AdminRuntimeHandle | null = null;

export function resetFirebaseAdminCacheForTests(): void {
  cachedHandle = null;
}

export function initializeFirebaseAdmin(
  config: ServerBackendConfig = loadServerBackendConfig()
): AdminRuntimeHandle {
  if (cachedHandle) return cachedHandle;

  if (!config.firebaseProjectId || config.firebaseProjectId === 'remixed-project-id') {
    throw new Error('Firebase project ID is missing or unconfigured.');
  }

  const databaseId = (config.firestoreDatabaseId || '').trim();
  if (!databaseId && !config.allowDefaultDatabase) {
    throw new Error(
      'Named Firestore database ID is required (set FIREBASE_FIRESTORE_DATABASE_ID). Refusing silent fallback to (default).'
    );
  }
  if (databaseId === '(default)' && !config.allowDefaultDatabase) {
    throw new Error(
      'Silent fallback to (default) Firestore database is disabled. Configure the explicit named database ID.'
    );
  }

  const app =
    getApps().length > 0
      ? getApp()
      : initializeApp({
          projectId: config.firebaseProjectId,
        });

  const auth = getAuth(app);
  const resolvedDbId = databaseId || '(default)';
  const db =
    resolvedDbId !== '(default)'
      ? getFirestore(app, resolvedDbId)
      : getFirestore(app);

  cachedHandle = {
    app,
    auth,
    db,
    databaseId: resolvedDbId,
    projectId: config.firebaseProjectId,
  };
  return cachedHandle;
}

export function createLiveAuthDeps(handle: AdminRuntimeHandle): AuthVerificationDeps {
  return {
    verifyIdToken: async (token: string) => {
      const decoded = await handle.auth.verifyIdToken(token);
      return {
        uid: decoded.uid,
        email: decoded.email,
        email_verified: decoded.email_verified,
        firebase: decoded.firebase,
      };
    },
    getAdminDoc: async (uid: string) => {
      const snap = await handle.db.doc(`admins/${uid}`).get();
      return {
        exists: snap.exists,
        data: snap.exists ? (snap.data() as Record<string, unknown>) : undefined,
      };
    },
  };
}

export function extractBearerFromHeader(headerValue?: string | null): string | null {
  if (!headerValue) return null;
  const match = /^Bearer\s+(.+)$/i.exec(headerValue.trim());
  const token = match?.[1]?.trim();
  return token && token.length >= 20 ? token : null;
}

export async function verifyCallerIdentity(
  authHeader: string | undefined | null,
  deps: AuthVerificationDeps,
  options: { requireVerifiedEmail?: boolean } = {}
): Promise<VerifiedCallerIdentity> {
  const token = extractBearerFromHeader(authHeader);
  if (!token) {
    throw new UnauthorizedError('Missing or malformed Authorization Bearer token.');
  }

  let decoded: Awaited<ReturnType<AuthVerificationDeps['verifyIdToken']>>;
  try {
    decoded = await deps.verifyIdToken(token);
  } catch {
    throw new UnauthorizedError('Invalid or expired Firebase ID token.');
  }

  if (!decoded.uid || typeof decoded.uid !== 'string') {
    throw new UnauthorizedError('Invalid caller identity token.');
  }

  const emailVerified = decoded.email_verified === true;
  if (options.requireVerifiedEmail && !emailVerified) {
    throw new ForbiddenError('Please verify your email address before continuing.');
  }

  const adminDoc = await deps.getAdminDoc(decoded.uid).catch(() => ({ exists: false, data: undefined }));
  const isAdmin = adminDoc.exists && adminDoc.data?.enabled === true;

  return {
    uid: decoded.uid,
    email: decoded.email,
    emailVerified,
    signInProvider: decoded.firebase?.sign_in_provider,
    isAdmin,
  };
}

/**
 * Requires an authenticated caller whose `/admins/{uid}` document exists
 * and has strictly boolean `enabled === true`.
 * Supports BOTH Google admin and manual email/password admin identically.
 */
export async function requireEnabledAdmin(
  authHeader: string | undefined | null,
  deps: AuthVerificationDeps
): Promise<VerifiedCallerIdentity> {
  const caller = await verifyCallerIdentity(authHeader, deps, { requireVerifiedEmail: false });
  if (!caller.isAdmin) {
    throw new ForbiddenError('Administrator access requires an enabled admin account.');
  }
  return caller;
}
