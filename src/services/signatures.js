import { deleteDoc, doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from '../firebase';
import { logEvent } from './logs';

// signatures/{uid}     the member's own signature (owner + admins can read; only the owner can write)
// settings/secretary   the secretary's signature (any signed-in member can read so it prints on their PDF; only admins write)
const memberRef = (uid) => doc(db, 'signatures', uid);
const secretaryRef = () => doc(db, 'settings', 'secretary');

const read = async (ref) => {
  const snap = await getDoc(ref);
  return snap.exists() ? snap.data() : null;
};

export const getMemberSignature = (uid) => read(memberRef(uid));
export const getSecretarySignature = () => read(secretaryRef());

// The signature image itself is never written to the logs, only the fact that it changed and how it was made.
export async function saveMemberSignature(uid, { dataUrl, method }) {
  await setDoc(memberRef(uid), { ownerId: uid, method, dataUrl, updatedAt: serverTimestamp() });
  logEvent('signature_save', { targetUid: uid, details: `Method: ${method}` });
}

export async function deleteMemberSignature(uid) {
  await deleteDoc(memberRef(uid));
  logEvent('signature_remove', { targetUid: uid });
}

export async function saveSecretarySignature({ dataUrl, method, name }, adminEmail) {
  await setDoc(secretaryRef(), { name: String(name || '').trim(), method, dataUrl, updatedAt: serverTimestamp(), updatedBy: adminEmail });
  logEvent('admin_secretary_signature_save', { details: `Method: ${method}` });
}

export async function deleteSecretarySignature() {
  await deleteDoc(secretaryRef());
  logEvent('admin_secretary_signature_remove');
}

export function signatureError(err) {
  if (err?.code === 'permission-denied') {
    return 'The signature could not be saved (not allowed). If you are the site owner, publish the latest firestore.rules with: firebase deploy --only firestore:rules';
  }
  if (err?.code === 'unavailable') return 'No connection. Check your internet and try again.';
  return err?.message || 'Something went wrong. Please try again.';
}
