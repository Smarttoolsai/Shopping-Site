import fs from 'node:fs';
import path from 'node:path';
import { resolveFeatureFlags, type CommerceFeatureFlags } from '../../src/config/featureFlags';
import type { LogLevel } from './logger';

/**
 * SERVER-SIDE ONLY: Environment-based backend configuration.
 * Never exposes private credentials in health responses or browser bundles.
 */
export interface ServerBackendConfig {
  nodeEnv: string;
  firebaseProjectId: string;
  firestoreDatabaseId: string;
  allowDefaultDatabase: boolean;
  useEmulators: boolean;
  logLevel: LogLevel;
  featureFlags: CommerceFeatureFlags;
  reservationTtlMinutes: number;
  allowedOrigins: string[];
}

interface AppletFirebaseConfigShape {
  projectId?: string;
  firestoreDatabaseId?: string;
}

function readAppletFirebaseConfig(): AppletFirebaseConfigShape {
  try {
    const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (fs.existsSync(cfgPath)) {
      return JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as AppletFirebaseConfigShape;
    }
  } catch {
    // ignore read failure in isolated environments
  }
  return {};
}

export function loadServerBackendConfig(
  env: NodeJS.ProcessEnv = process.env
): ServerBackendConfig {
  const fileCfg = readAppletFirebaseConfig();
  const firebaseProjectId = (
    env.FIREBASE_PROJECT_ID ||
    env.GCLOUD_PROJECT ||
    env.VITE_FIREBASE_PROJECT_ID ||
    fileCfg.projectId ||
    ''
  ).trim();
  const firestoreDatabaseId = (
    env.FIREBASE_FIRESTORE_DATABASE_ID ||
    env.VITE_FIREBASE_FIRESTORE_DATABASE_ID ||
    fileCfg.firestoreDatabaseId ||
    ''
  ).trim();
  const allowDefaultDatabase = env.ALLOW_DEFAULT_FIRESTORE_DATABASE === 'true';

  const rawOrigins = (env.ALLOWED_CORS_ORIGINS || '').trim();
  const allowedOrigins = rawOrigins
    ? rawOrigins.split(',').map((s) => s.trim()).filter(Boolean)
    : [];

  const rawLevel = (env.LOG_LEVEL || 'info').trim().toLowerCase();
  const logLevel: LogLevel =
    rawLevel === 'debug' || rawLevel === 'warn' || rawLevel === 'error' ? rawLevel : 'info';

  const ttlRaw = Number(env.RESERVATION_TTL_MINUTES);
  const reservationTtlMinutes =
    Number.isFinite(ttlRaw) && ttlRaw >= 5 && ttlRaw <= 240 ? Math.round(ttlRaw) : 30;

  return {
    nodeEnv: (env.NODE_ENV || 'development').trim(),
    firebaseProjectId,
    firestoreDatabaseId,
    allowDefaultDatabase,
    useEmulators: Boolean(env.FIRESTORE_EMULATOR_HOST || env.FIREBASE_AUTH_EMULATOR_HOST),
    logLevel,
    featureFlags: resolveFeatureFlags(env),
    reservationTtlMinutes,
    allowedOrigins,
  };
}

export function toPublicHealthPayload(config: ServerBackendConfig): Record<string, unknown> {
  return {
    status: 'ok',
    service: 'BazarMart BD Backend Foundation',
    timestamp: new Date().toISOString(),
    environment: config.nodeEnv === 'production' ? 'production' : 'non-production',
    namedDatabaseConfigured:
      Boolean(config.firestoreDatabaseId) && config.firestoreDatabaseId !== '(default)',
    emulatorsActive: config.useEmulators,
    features: {
      secureCheckoutEnabled: config.featureFlags.secureCheckoutEnabled,
      inventoryReservationEnabled: config.featureFlags.inventoryReservationEnabled,
      supplierIntegrationEnabled: config.featureFlags.supplierIntegrationEnabled,
      autoSupplierSubmissionEnabled: config.featureFlags.autoSupplierSubmissionEnabled,
      onlinePaymentEnabled: config.featureFlags.onlinePaymentEnabled,
      manualFulfillmentEnabled: config.featureFlags.manualFulfillmentEnabled,
    },
  };
}
