import { collection, deleteDoc, doc, getDoc, getDocs, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from '../firebase';
import { logEvent } from './logs';

// signatures/{uid}     the member's own signature. It is captured on the registration / edit form and saved together with
//                      the record (see saveRecord in records.js). Owner + admins can read; only the owner can write.
// settings/secretary   the Secretary's signature. ADMINS ONLY (read and write): it is attached to the PDFs that admins
//                      generate and members can never read it. Their own PDFs keep a blank Secretary line.
export const memberSignatureRef = (uid) => doc(db, 'signatures', uid);
const memberRef = memberSignatureRef;
const secretaryRef = () => doc(db, 'settings', 'secretary');

const read = async (ref) => {
  const snap = await getDoc(ref);
  return snap.exists() ? snap.data() : null;
};

export const getMemberSignature = (uid) => read(memberRef(uid));
/** Admins only (enforced by firestore.rules). */
export const getSecretarySignature = () => read(secretaryRef());

/** Admins only: every member's signature keyed by member uid, for the all-records PDF. */
export async function getAllMemberSignatures() {
  const snap = await getDocs(collection(db, 'signatures'));
  const byUid = {};
  snap.forEach((d) => { byUid[d.id] = d.data(); });
  return byUid;
}

// The signature image itself is never written to the logs, only the fact that it changed and how it was made.
// (The registration form does not call this: it writes the signature inside the record's transaction.)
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
