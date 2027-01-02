import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { extractPhoneFromSyntheticEmail } from './phoneAuth';
import type { CustomerAddressBookEntry, CustomerProfile } from '../types/commerce';

const sanitizeString = (val: string | null | undefined, maxLen: number): string =>
  (val || '').trim().slice(0, maxLen);

const isSafeId = (id: string): boolean => /^[a-zA-Z0-9_-]{1,128}$/.test(id);

const inFlightProfileSyncs = new Map<string, Promise<CustomerProfile>>();

async function performProfileSync(
  user: User,
  options?: { initialMobile?: string; displayNameOverride?: string }
): Promise<CustomerProfile> {
  const uid = user.uid;
  const userPath = `users/${uid}`;
  const ref = doc(db, 'users', uid);

  // Ensure the auth token is ready for Firestore security rules evaluation right after popup/redirect sign-in.
  const tokenResult = await user.getIdTokenResult(false).catch(() => null);
  const tokenEmail =
    typeof tokenResult?.claims?.email === 'string' ? tokenResult.claims.email : '';

  const safeDisplayName =
    sanitizeString(
      options?.displayNameOverride || user.displayName || extractPhoneFromSyntheticEmail(user.email) || user.email?.split('@')[0],
      120
    ) || 'Customer';
  const safeEmail = sanitizeString(tokenEmail || user.email, 180);
  const derivedPhone = sanitizeString(
    options?.initialMobile || extractPhoneFromSyntheticEmail(safeEmail) || '',
    24
  );
  if (!safeEmail) {
    throw new Error('Verified email address is required before syncing your profile.');
  }
  const safePhoto =
    user.photoURL && user.photoURL.startsWith('https://')
      ? sanitizeString(user.photoURL, 500)
      : '';

  let existingMobile = '';
  let existingPreferredLanguage: 'en' | 'bn' | undefined;
  let existingCreatedAt = new Date().toISOString();

  let snap;
  try {
    snap = await getDoc(ref);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, userPath);
  }

  if (snap.exists()) {
    const data = snap.data();
    const existingDisplayName = typeof data.displayName === 'string' ? data.displayName : '';
    const existingEmail = typeof data.email === 'string' ? data.email : '';
    const existingPhoto = typeof data.photoURL === 'string' ? data.photoURL : '';
    existingMobile = typeof data.mobile === 'string' ? data.mobile : '';
    if (data.preferredLanguage === 'en' || data.preferredLanguage === 'bn') {
      existingPreferredLanguage = data.preferredLanguage;
    }
    if (data.createdAt && typeof data.createdAt.toDate === 'function') {
      existingCreatedAt = data.createdAt.toDate().toISOString();
    }

    const profileChanged =
      existingDisplayName !== safeDisplayName ||
      existingEmail !== safeEmail ||
      existingPhoto !== safePhoto ||
      (!existingMobile && Boolean(derivedPhone));

    if (profileChanged) {
      const updates: Record<string, unknown> = {
        displayName: safeDisplayName,
        email: safeEmail,
        photoURL: safePhoto,
        updatedAt: serverTimestamp(),
      };
      if (!existingMobile && derivedPhone) {
        updates.mobile = derivedPhone;
        existingMobile = derivedPhone;
      }
      try {
        await updateDoc(ref, updates);
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, userPath);
      }
    }
  } else {
    existingMobile = derivedPhone;
    try {
      await setDoc(ref, {
        uid,
        displayName: safeDisplayName,
        email: safeEmail,
        photoURL: safePhoto,
        mobile: derivedPhone,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, userPath);
    }
  }

  const savedAddresses = await loadFirebaseAddresses(uid);

  return {
    id: uid,
    fullName: safeDisplayName,
    email: safeEmail,
    mobile: existingMobile,
    preferredLanguage: existingPreferredLanguage,
    createdAt: existingCreatedAt,
    savedAddresses,
  };
}

export function syncFirebaseUserProfile(
  user: User,
  options?: { initialMobile?: string; displayNameOverride?: string }
): Promise<CustomerProfile> {
  const existingPromise = inFlightProfileSyncs.get(user.uid);
  if (existingPromise) return existingPromise;

  const promise = performProfileSync(user, options).finally(() => {
    inFlightProfileSyncs.delete(user.uid);
  });
  inFlightProfileSyncs.set(user.uid, promise);
  return promise;
}

export async function updateFirebaseUserMobile(uid: string, mobile: string): Promise<void> {
  const userPath = `users/${uid}`;
  const safeMobile = sanitizeString(mobile, 24);
  try {
    await updateDoc(doc(db, 'users', uid), {
      mobile: safeMobile,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, userPath);
  }
}

export async function updateFirebaseUserLanguage(
  uid: string,
  preferredLanguage: 'en' | 'bn'
): Promise<void> {
  const userPath = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      preferredLanguage,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, userPath);
  }
}

export async function loadFirebaseAddresses(uid: string): Promise<CustomerAddressBookEntry[]> {
  const listPath = `users/${uid}/addresses`;
  try {
    const q = query(
      collection(db, 'users', uid, 'addresses'),
      where('ownerId', '==', uid),
      limit(25)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        label: String(data.label || 'Home'),
        recipientName: String(data.recipientName || ''),
        mobile: String(data.mobile || ''),
        division: String(data.division || 'Dhaka'),
        district: String(data.district || 'Dhaka'),
        upazila: String(data.upazila || ''),
        fullAddress: String(data.fullAddress || ''),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, listPath);
  }
}

export async function saveFirebaseAddress(
  uid: string,
  input: Omit<CustomerAddressBookEntry, 'id'>
): Promise<CustomerAddressBookEntry[]> {
  const addressId = `addr_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  if (!isSafeId(addressId)) {
    throw new Error('Invalid address identifier.');
  }
  const docPath = `users/${uid}/addresses/${addressId}`;
  try {
    await setDoc(doc(db, 'users', uid, 'addresses', addressId), {
      id: addressId,
      ownerId: uid,
      label: sanitizeString(input.label, 40) || 'Home',
      recipientName: sanitizeString(input.recipientName, 120),
      mobile: sanitizeString(input.mobile, 24),
      division: sanitizeString(input.division, 60) || 'Dhaka',
      district: sanitizeString(input.district, 60) || 'Dhaka',
      upazila: sanitizeString(input.upazila, 80),
      fullAddress: sanitizeString(input.fullAddress, 300),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, docPath);
  }
  return loadFirebaseAddresses(uid);
}

export async function deleteFirebaseAddress(
  uid: string,
  addressId: string
): Promise<CustomerAddressBookEntry[]> {
  if (!isSafeId(addressId)) {
    throw new Error('Invalid address identifier.');
  }
  const docPath = `users/${uid}/addresses/${addressId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'addresses', addressId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, docPath);
  }
  return loadFirebaseAddresses(uid);
}

/**
 * Deletes all saved address documents under /users/{uid}/addresses before removing
 * /users/{uid} so no orphaned address documents remain after account deletion.
 */
export async function deleteCustomerProfileWithAddresses(uid: string): Promise<number> {
  if (!isSafeId(uid)) {
    throw new Error('Invalid user identifier.');
  }
  const addresses = await loadFirebaseAddresses(uid);
  const { writeBatch } = await import('firebase/firestore');
  const batch = writeBatch(db);
  for (const addr of addresses) {
    if (isSafeId(addr.id)) {
      batch.delete(doc(db, 'users', uid, 'addresses', addr.id));
    }
  }
  batch.delete(doc(db, 'users', uid));
  try {
    await batch.commit();
    return addresses.length;
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `users/${uid}`);
  }
}
