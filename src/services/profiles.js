import {
  collection, deleteField, doc, onSnapshot, runTransaction, serverTimestamp, updateDoc,
} from 'firebase/firestore';
import { db } from '../firebase';
import { logEvent } from './logs';
import { counterRef, releasePlace } from './members';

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
 * Resolves to { suspended, created } so the app can block suspended accounts and log new accounts.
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
      return { suspended: false, created: true };
    }
    const old = snap.data();
    tx.update(ref, {
      displayName: name || old.displayName || '',
      photoURL: photo || old.photoURL || '',
      provider,
      emailVerified: true,
      lastLoginAt: serverTimestamp(),
    });
    return { suspended: old.suspended === true, created: false };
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
export async function setSuspended(uid, suspended, adminEmail, targetEmail = '') {
  await updateDoc(
    profileRef(uid),
    suspended
      ? { suspended: true, suspendedAt: serverTimestamp(), suspendedBy: adminEmail }
      : { suspended: false, suspendedAt: deleteField(), suspendedBy: deleteField() },
  );
  logEvent(suspended ? 'admin_user_suspend' : 'admin_user_reactivate', { targetUid: uid, targetEmail });
}

/** Removes the user's profile, next of kin record and signature together. (The sign-in itself stays in Firebase Authentication.) */
export async function removeUserData(uid, targetEmail = '') {
  const recordDoc = doc(db, 'nextOfKin', uid);
  await runTransaction(db, async (tx) => {
    const record = await tx.get(recordDoc);
    const counter = await tx.get(counterRef());
    tx.delete(profileRef(uid));
    tx.delete(recordDoc);
    tx.delete(doc(db, 'signatures', uid));
    if (record.exists()) releasePlace(tx, counter); // the member's place is free again
  });
  logEvent('admin_user_remove', { targetUid: uid, targetEmail, details: 'Profile, record and signature removed' });
}
