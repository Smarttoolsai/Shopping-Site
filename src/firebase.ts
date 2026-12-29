import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

const REQUIRED_FIREBASE_KEYS: Array<keyof typeof firebaseConfig> = [
  'projectId',
  'appId',
  'apiKey',
  'authDomain',
  'firestoreDatabaseId',
];

const missingFirebaseKeys = REQUIRED_FIREBASE_KEYS.filter(
  (key) => typeof firebaseConfig[key] !== 'string' || !firebaseConfig[key].trim()
);
if (missingFirebaseKeys.length > 0) {
  console.error(
    `[Firebase Config] Missing required field(s) in firebase-applet-config.json: ${missingFirebaseKeys.join(', ')}`
  );
}

export const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

// Opt-in Firebase App Check preparation (inactive until VITE_FIREBASE_APP_CHECK_SITE_KEY is set).
// Uses Fraud Defense / reCAPTCHA Enterprise by default since Firebase deprecated new Classic reCAPTCHA registrations.
// Does NOT enforce App Check on Firebase Console automatically.
const appCheckSiteKey = (import.meta.env.VITE_FIREBASE_APP_CHECK_SITE_KEY || '').trim();
const appCheckProviderType = String(import.meta.env.VITE_FIREBASE_APP_CHECK_PROVIDER || 'enterprise').trim().toLowerCase();
if (typeof window !== 'undefined' && appCheckSiteKey) {
  import('firebase/app-check')
    .then(({ initializeAppCheck, ReCaptchaEnterpriseProvider, ReCaptchaV3Provider }) => {
      const provider =
        appCheckProviderType === 'v3'
          ? new ReCaptchaV3Provider(appCheckSiteKey)
          : new ReCaptchaEnterpriseProvider(appCheckSiteKey);
      initializeAppCheck(app, {
        provider,
        isTokenAutoRefreshEnabled: true,
      });
    })
    .catch((err) => {
      console.warn('[Firebase App Check] Initialization skipped:', err);
    });
}

export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testFirestoreConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'settings', 'store'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

