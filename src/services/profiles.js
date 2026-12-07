import {
  collection, deleteField, doc, onSnapshot, runTransaction, serverTimestamp, updateDoc, writeBatch,
} from 'firebase/firestore';
import { db } from '../firebase';

const COL = 'users';
export const profileRef = (uid) => doc(db, COL, uid);

const providerOf = (u) => {
  const id = u.providerData?.[0]?.providerId || 'password';
  return id === 'google.com' ? 'google' : 'password';
};

/**
 * Called after every successful, verified sign-in.
 * First time  -> creates users/{uid}: the email becomes the username, plus name, photo and provider.
 * Next times  -> refreshes the name/photo and stamps lastLoginAt.
 * Resolves to { suspended } so the app can block suspended accounts.
 */
export async function ensureProfile(u, displayName = '') {
  const ref = profileRef(u.uid);
  const name = String(displayName || u.displayName || '').trim().slice(0, 80);
  const photo = String(u.photoURL || '').slice(0, 500);
  const provider = providerOf(u);

  return runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) {
      tx.set(ref, {
        uid: u.uid,
        email: u.email,
        username: u.email.toLowerCase(),
        displayName: name,
        photoURL: photo,
        provider,
        emailVerified: true,
        suspended: false,
        createdAt: serverTimestamp(),
        lastLoginAt: serverTimestamp(),
      });
      return { suspended: false };
    }
    const old = snap.data();
    tx.update(ref, {
      displayName: name || old.displayName || '',
      photoURL: photo || old.photoURL || '',
      provider,
      emailVerified: true,
      lastLoginAt: serverTimestamp(),
    });
    return { suspended: old.suspended === true };
  });
}

/** Realtime list of every user profile (admins only - enforced by firestore.rules). */
export function subscribeAllProfiles(onData, onError) {
  return onSnapshot(
    collection(db, COL),
    (snap) => onData(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
    onError,
  );
}

// ---- Admin only ----
export const setSuspended = (uid, suspended, adminEmail) =>
  updateDoc(
    profileRef(uid),
    suspended
      ? { suspended: true, suspendedAt: serverTimestamp(), suspendedBy: adminEmail }
      : { suspended: false, suspendedAt: deleteField(), suspendedBy: deleteField() },
  );

/** Removes the user's profile and next of kin record together. (The sign-in itself stays in Firebase Authentication.) */
export async function removeUserData(uid) {
  const batch = writeBatch(db);
  batch.delete(profileRef(uid));
  batch.delete(doc(db, 'nextOfKin', uid));
  await batch.commit();
}
