import type {
  BudgetThresholdConfig,
  DealCampaign,
  HomepageSectionConfig,
  MerchandisingBanner,
  MerchandisingState,
  PublicCollection,
  PublicDealCampaign,
  SeasonalScheduleConfig,
  StoreCollection,
} from '../types/merchandising';
import {
  isSafeInternalPath,
  isSafePublicBannerUrl,
  MAX_BANNERS,
  MAX_COLLECTION_PRODUCTS,
  MAX_HOMEPAGE_SECTIONS,
  sanitizePublicCollection,
  sanitizePublicDealCampaign,
} from './merchandising';
import { loadMerchandisingState } from './merchandisingStore';
import { buildDefaultMerchandisingState } from './merchandisingTemplates';
import { isSafeDocumentId } from './validation';

/**
 * Opt-in Firestore persistence adapter for BazarMart BD merchandising.
 *
 * STATUS:
 * - Adapter code is implemented and aligned 1:1 with `PROPOSED_merchandising_firestore.rules`
 *   and `PROPOSED_firestore.indexes.json`.
 * - Disabled by default (`VITE_MERCHANDISING_FIRESTORE_ENABLED !== 'true'`) so NO accidental
 *   reads or writes hit live Firestore while rules remain unpublished.
 * - Dynamically imports `firebase/firestore` and `../firebase` only when enabled & invoked,
 *   keeping the initial storefront bundle lighter and pure serializers testable in Node.
 * - Local browser preview (`merchandisingStore.ts`) remains the safe default fallback.
 */

export type MerchandisingPersistenceSource = 'local_preview' | 'firestore';

export interface MerchandisingLoadResult {
  state: MerchandisingState;
  source: MerchandisingPersistenceSource;
  rulesPending: boolean;
  error: string | null;
}

export interface MerchandisingWriteResult {
  ok: boolean;
  source: MerchandisingPersistenceSource;
  error?: string;
}

export function isMerchandisingFirestoreEnabled(
  envValue?: string | undefined
): boolean {
  const raw =
    envValue !== undefined
      ? envValue
      : typeof import.meta !== 'undefined' && import.meta.env
        ? String(import.meta.env.VITE_MERCHANDISING_FIRESTORE_ENABLED || '')
        : '';
  const normalized = raw.trim().toLowerCase();
  return normalized === 'true' || normalized === '1';
}

function stripUndefined<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) {
      out[k] = v;
    }
  }
  return out;
}

function isPermissionDeniedError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const msg = err instanceof Error ? err.message : String(err);
  const code = 'code' in err ? String((err as { code?: unknown }).code || '') : '';
  return (
    code === 'permission-denied' ||
    msg.includes('permission-denied') ||
    msg.includes('Missing or insufficient permissions')
  );
}

/**
 * Pure serializer matching `PROPOSED_merchandising_firestore.rules` for `/collections/{id}`.
 * Explicitly strips `internalNotes` so private notes never reach public collection documents.
 */
export function buildFirestoreCollectionDoc(col: StoreCollection): Record<string, unknown> {
  const isInternalTest = col.type === 'internal_test';
  const visibility = isInternalTest ? 'admin_only' : col.visibility;
  const coverImageUrl = isSafePublicBannerUrl(col.coverImageUrl) ? col.coverImageUrl : '';
  const desktopBannerUrl =
    col.desktopBannerUrl && isSafePublicBannerUrl(col.desktopBannerUrl)
      ? col.desktopBannerUrl
      : undefined;
  const mobileBannerUrl =
    col.mobileBannerUrl && isSafePublicBannerUrl(col.mobileBannerUrl)
      ? col.mobileBannerUrl
      : undefined;
  const ogImageUrl =
    col.ogImageUrl && isSafePublicBannerUrl(col.ogImageUrl) ? col.ogImageUrl : undefined;

  const { internalNotes: _privateNotes, ...publicFields } = col;
  void _privateNotes;

  return stripUndefined({
    ...publicFields,
    visibility,
    coverImageUrl,
    desktopBannerUrl,
    mobileBannerUrl,
    ogImageUrl,
    productIds: Array.isArray(col.productIds) ? col.productIds.slice(0, MAX_COLLECTION_PRODUCTS) : [],
  });
}

/**
 * Pure serializer matching `PROPOSED_merchandising_firestore.rules` for `/campaigns/{id}`.
 * Hard privacy lock forces `test` / `isInternalTest` campaigns to `admin_only` and strips `internalNotes`.
 */
export function buildFirestoreCampaignDoc(campaign: DealCampaign): Record<string, unknown> {
  const isInternalTest = campaign.type === 'test' || Boolean(campaign.isInternalTest);
  const visibility = isInternalTest ? 'admin_only' : campaign.visibility;
  const desktopBannerUrl =
    campaign.desktopBannerUrl && isSafePublicBannerUrl(campaign.desktopBannerUrl)
      ? campaign.desktopBannerUrl
      : undefined;
  const mobileBannerUrl =
    campaign.mobileBannerUrl && isSafePublicBannerUrl(campaign.mobileBannerUrl)
      ? campaign.mobileBannerUrl
      : undefined;
  const internalDestination =
    campaign.internalDestination && isSafeInternalPath(campaign.internalDestination)
      ? campaign.internalDestination
      : `/deals/${campaign.slug}`;

  const { internalNotes: _privateNotes, ...publicFields } = campaign;
  void _privateNotes;

  return stripUndefined({
    ...publicFields,
    isInternalTest,
    visibility,
    desktopBannerUrl,
    mobileBannerUrl,
    internalDestination,
  });
}

export function buildFirestoreBannerDoc(banner: MerchandisingBanner): Record<string, unknown> {
  return stripUndefined({
    ...banner,
    desktopImageUrl: isSafePublicBannerUrl(banner.desktopImageUrl) ? banner.desktopImageUrl : '',
    mobileImageUrl:
      banner.mobileImageUrl && isSafePublicBannerUrl(banner.mobileImageUrl)
        ? banner.mobileImageUrl
        : undefined,
    internalDestination: isSafeInternalPath(banner.internalDestination)
      ? banner.internalDestination
      : '/collections',
    secondaryDestination:
      banner.secondaryDestination && isSafeInternalPath(banner.secondaryDestination)
        ? banner.secondaryDestination
        : undefined,
  });
}

async function loadFirebaseRuntime() {
  const [fs, fb] = await Promise.all([
    import('firebase/firestore'),
    import('../firebase'),
  ]);
  return { fs, fb };
}

async function ensureEnabledAdminUid(
  fs: Awaited<ReturnType<typeof loadFirebaseRuntime>>['fs'],
  fb: Awaited<ReturnType<typeof loadFirebaseRuntime>>['fb']
): Promise<string> {
  const user = fb.auth.currentUser;
  if (!user || !user.uid) {
    throw new Error('Admin authentication required.');
  }
  const adminSnap = await fs.getDoc(fs.doc(fb.db, 'admins', user.uid));
  const data = adminSnap.data() as { enabled?: boolean } | undefined;
  if (!adminSnap.exists() || data?.enabled !== true) {
    throw new Error('Unauthorized: enabled admin UID record not found.');
  }
  return user.uid;
}

export async function fetchPublicCollectionsFromFirestore(
  nowMs: number = Date.now(),
  maxLimit = 50
): Promise<PublicCollection[]> {
  if (!isMerchandisingFirestoreEnabled()) return [];
  const { fs, fb } = await loadFirebaseRuntime();
  const bounded = Math.min(80, Math.max(1, Math.floor(maxLimit)));
  const q = fs.query(
    fs.collection(fb.db, 'collections'),
    fs.where('visibility', '==', 'public'),
    fs.where('status', '==', 'published'),
    fs.where('isActive', '==', true),
    fs.limit(bounded)
  );
  const snap = await fs.getDocs(q);
  const out: PublicCollection[] = [];
  for (const d of snap.docs) {
    const pub = sanitizePublicCollection(d.data() as StoreCollection, nowMs);
    if (pub) out.push(pub);
  }
  return out;
}

export async function fetchPublicCampaignsFromFirestore(
  nowMs: number = Date.now(),
  maxLimit = 30
): Promise<PublicDealCampaign[]> {
  if (!isMerchandisingFirestoreEnabled()) return [];
  const { fs, fb } = await loadFirebaseRuntime();
  const bounded = Math.min(50, Math.max(1, Math.floor(maxLimit)));
  const q = fs.query(
    fs.collection(fb.db, 'campaigns'),
    fs.where('visibility', '==', 'public'),
    fs.where('status', '==', 'published'),
    fs.where('isActive', '==', true),
    fs.limit(bounded)
  );
  const snap = await fs.getDocs(q);
  const out: PublicDealCampaign[] = [];
  for (const d of snap.docs) {
    const pub = sanitizePublicDealCampaign(d.data() as DealCampaign, nowMs);
    if (pub) out.push(pub);
  }
  return out;
}

export async function fetchPublicBannersFromFirestore(
  maxLimit = MAX_BANNERS
): Promise<MerchandisingBanner[]> {
  if (!isMerchandisingFirestoreEnabled()) return [];
  const { fs, fb } = await loadFirebaseRuntime();
  const bounded = Math.min(MAX_BANNERS, Math.max(1, Math.floor(maxLimit)));
  const q = fs.query(
    fs.collection(fb.db, 'banners'),
    fs.where('status', '==', 'active'),
    fs.limit(bounded)
  );
  const snap = await fs.getDocs(q);
  return snap.docs.map((d) => d.data() as MerchandisingBanner);
}

/**
 * Loads merchandising state from Firestore when explicitly enabled; otherwise
 * safely falls back to local browser preview without touching production data.
 */
export async function loadMerchandisingStateWithSource(): Promise<MerchandisingLoadResult> {
  const localFallback = loadMerchandisingState();
  if (!isMerchandisingFirestoreEnabled()) {
    return {
      state: localFallback,
      source: 'local_preview',
      rulesPending: true,
      error: null,
    };
  }

  try {
    const { fs, fb } = await loadFirebaseRuntime();
    const defaults = buildDefaultMerchandisingState();
    const [colSnap, cmpSnap, bnrSnap, hpSnap, seasonSnap, budgetSnap] = await Promise.all([
      fs.getDocs(
        fs.query(
          fs.collection(fb.db, 'collections'),
          fs.where('visibility', '==', 'public'),
          fs.where('status', '==', 'published'),
          fs.where('isActive', '==', true),
          fs.limit(60)
        )
      ),
      fs.getDocs(
        fs.query(
          fs.collection(fb.db, 'campaigns'),
          fs.where('visibility', '==', 'public'),
          fs.where('status', '==', 'published'),
          fs.where('isActive', '==', true),
          fs.limit(40)
        )
      ),
      fs.getDocs(
        fs.query(
          fs.collection(fb.db, 'banners'),
          fs.where('status', '==', 'active'),
          fs.limit(MAX_BANNERS)
        )
      ),
      fs.getDoc(fs.doc(fb.db, 'storefrontConfig', 'homepage')),
      fs.getDoc(fs.doc(fb.db, 'storefrontConfig', 'seasonal')),
      fs.getDoc(fs.doc(fb.db, 'storefrontConfig', 'budgets')),
    ]);

    const collections = colSnap.docs
      .map((d) => d.data() as StoreCollection)
      .filter((c) => c.type !== 'internal_test');
    const campaigns = cmpSnap.docs
      .map((d) => d.data() as DealCampaign)
      .filter((c) => c.type !== 'test' && !c.isInternalTest);
    const banners = bnrSnap.docs.map((d) => d.data() as MerchandisingBanner);
    const homepageSections =
      hpSnap.exists() && Array.isArray(hpSnap.data().sections)
        ? (hpSnap.data().sections as HomepageSectionConfig[]).slice(0, MAX_HOMEPAGE_SECTIONS)
        : defaults.homepageSections;
    const seasonalConfig = seasonSnap.exists()
      ? {
          ...defaults.seasonalConfig,
          ...(seasonSnap.data() as SeasonalScheduleConfig),
          timezone: 'Asia/Dhaka' as const,
        }
      : defaults.seasonalConfig;
    const budgetThresholds =
      budgetSnap.exists() && Array.isArray(budgetSnap.data().thresholds)
        ? (budgetSnap.data().thresholds as BudgetThresholdConfig[])
        : defaults.budgetThresholds;

    return {
      state: {
        ...defaults,
        collections,
        campaigns,
        banners,
        homepageSections,
        seasonalConfig,
        budgetThresholds,
        updatedAt: new Date().toISOString(),
      },
      source: 'firestore',
      rulesPending: false,
      error: null,
    };
  } catch (err) {
    return {
      state: localFallback,
      source: 'local_preview',
      rulesPending: isPermissionDeniedError(err),
      error: err instanceof Error ? err.message : 'Could not load merchandising from Firestore.',
    };
  }
}

export async function adminSaveCollectionToFirestore(
  col: StoreCollection
): Promise<MerchandisingWriteResult> {
  if (!isMerchandisingFirestoreEnabled()) {
    return {
      ok: false,
      source: 'local_preview',
      error:
        'Firestore merchandising persistence is disabled until proposed rules are published and VITE_MERCHANDISING_FIRESTORE_ENABLED=true is set.',
    };
  }
  if (!isSafeDocumentId(col.id)) {
    return { ok: false, source: 'firestore', error: 'Invalid collection document ID.' };
  }
  const { fs, fb } = await loadFirebaseRuntime();
  try {
    await ensureEnabledAdminUid(fs, fb);
    const publicPayload = buildFirestoreCollectionDoc(col);
    const batch = fs.writeBatch(fb.db);
    batch.set(
      fs.doc(fb.db, 'collections', col.id),
      { ...publicPayload, updatedAt: fs.serverTimestamp() },
      { merge: true }
    );
    if (typeof col.internalNotes === 'string') {
      batch.set(
        fs.doc(fb.db, 'collectionPrivateNotes', col.id),
        { id: col.id, internalNotes: col.internalNotes.slice(0, 2000), updatedAt: fs.serverTimestamp() },
        { merge: true }
      );
    }
    await batch.commit();
    return { ok: true, source: 'firestore' };
  } catch (err) {
    if (isPermissionDeniedError(err)) {
      return { ok: false, source: 'firestore', error: 'Permission denied by Firestore rules.' };
    }
    fb.handleFirestoreError(err, fb.OperationType.WRITE, `collections/${col.id}`);
  }
}

export async function adminSaveCampaignToFirestore(
  campaign: DealCampaign
): Promise<MerchandisingWriteResult> {
  if (!isMerchandisingFirestoreEnabled()) {
    return {
      ok: false,
      source: 'local_preview',
      error:
        'Firestore merchandising persistence is disabled until proposed rules are published and VITE_MERCHANDISING_FIRESTORE_ENABLED=true is set.',
    };
  }
  if (!isSafeDocumentId(campaign.id)) {
    return { ok: false, source: 'firestore', error: 'Invalid campaign document ID.' };
  }
  const { fs, fb } = await loadFirebaseRuntime();
  try {
    await ensureEnabledAdminUid(fs, fb);
    const publicPayload = buildFirestoreCampaignDoc(campaign);
    const batch = fs.writeBatch(fb.db);
    batch.set(
      fs.doc(fb.db, 'campaigns', campaign.id),
      { ...publicPayload, updatedAt: fs.serverTimestamp() },
      { merge: true }
    );
    if (typeof campaign.internalNotes === 'string') {
      batch.set(
        fs.doc(fb.db, 'collectionPrivateNotes', `campaign_${campaign.id}`),
        {
          id: `campaign_${campaign.id}`,
          internalNotes: campaign.internalNotes.slice(0, 2000),
          updatedAt: fs.serverTimestamp(),
        },
        { merge: true }
      );
    }
    await batch.commit();
    return { ok: true, source: 'firestore' };
  } catch (err) {
    if (isPermissionDeniedError(err)) {
      return { ok: false, source: 'firestore', error: 'Permission denied by Firestore rules.' };
    }
    fb.handleFirestoreError(err, fb.OperationType.WRITE, `campaigns/${campaign.id}`);
  }
}

export async function adminSaveBannerToFirestore(
  banner: MerchandisingBanner
): Promise<MerchandisingWriteResult> {
  if (!isMerchandisingFirestoreEnabled()) {
    return {
      ok: false,
      source: 'local_preview',
      error: 'Firestore merchandising persistence is disabled.',
    };
  }
  if (!isSafeDocumentId(banner.id)) {
    return { ok: false, source: 'firestore', error: 'Invalid banner document ID.' };
  }
  const { fs, fb } = await loadFirebaseRuntime();
  try {
    await ensureEnabledAdminUid(fs, fb);
    await fs.setDoc(
      fs.doc(fb.db, 'banners', banner.id),
      { ...buildFirestoreBannerDoc(banner), updatedAt: fs.serverTimestamp() },
      { merge: true }
    );
    return { ok: true, source: 'firestore' };
  } catch (err) {
    if (isPermissionDeniedError(err)) {
      return { ok: false, source: 'firestore', error: 'Permission denied by Firestore rules.' };
    }
    fb.handleFirestoreError(err, fb.OperationType.WRITE, `banners/${banner.id}`);
  }
}

export async function adminSaveHomepageConfigToFirestore(
  sections: HomepageSectionConfig[]
): Promise<MerchandisingWriteResult> {
  if (!isMerchandisingFirestoreEnabled()) {
    return {
      ok: false,
      source: 'local_preview',
      error: 'Firestore merchandising persistence is disabled.',
    };
  }
  const { fs, fb } = await loadFirebaseRuntime();
  try {
    await ensureEnabledAdminUid(fs, fb);
    await fs.setDoc(
      fs.doc(fb.db, 'storefrontConfig', 'homepage'),
      { sections: sections.slice(0, MAX_HOMEPAGE_SECTIONS), updatedAt: fs.serverTimestamp() },
      { merge: true }
    );
    return { ok: true, source: 'firestore' };
  } catch (err) {
    if (isPermissionDeniedError(err)) {
      return { ok: false, source: 'firestore', error: 'Permission denied by Firestore rules.' };
    }
    fb.handleFirestoreError(err, fb.OperationType.WRITE, 'storefrontConfig/homepage');
  }
}

export async function adminSaveSeasonalConfigToFirestore(
  seasonalConfig: SeasonalScheduleConfig
): Promise<MerchandisingWriteResult> {
  if (!isMerchandisingFirestoreEnabled()) {
    return {
      ok: false,
      source: 'local_preview',
      error: 'Firestore merchandising persistence is disabled.',
    };
  }
  const { fs, fb } = await loadFirebaseRuntime();
  try {
    await ensureEnabledAdminUid(fs, fb);
    await fs.setDoc(
      fs.doc(fb.db, 'storefrontConfig', 'seasonal'),
      { ...seasonalConfig, timezone: 'Asia/Dhaka', updatedAt: fs.serverTimestamp() },
      { merge: true }
    );
    return { ok: true, source: 'firestore' };
  } catch (err) {
    if (isPermissionDeniedError(err)) {
      return { ok: false, source: 'firestore', error: 'Permission denied by Firestore rules.' };
    }
    fb.handleFirestoreError(err, fb.OperationType.WRITE, 'storefrontConfig/seasonal');
  }
}
