import {
  collection, doc, getDoc, increment, onSnapshot, runTransaction, serverTimestamp, updateDoc,
} from 'firebase/firestore';
import { db } from '../firebase';
import { LIMITS } from '../config';
import { logEvent } from './logs';
import { MemberCapError, claimPlace, counterRef, releasePlace } from './members';
import { memberSignatureRef } from './signatures';
import { SIG_METHODS, isSignatureDataUrl } from '../utils/signature';

const COL = 'nextOfKin';
export const recordRef = (uid) => doc(db, COL, uid);

export class QuotaError extends Error {}
export class SignatureRequiredError extends Error {}

export async function getRecord(uid) {
  const snap = await getDoc(recordRef(uid));
  return snap.exists() ? { id: snap.id, ...snap.data() } : null;
}

/** Realtime list of every record (admins only – enforced by firestore.rules). */
export function subscribeAllRecords(onData, onError) {
  return onSnapshot(
    collection(db, COL),
    (snap) => onData(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
    onError,
  );
}

/**
 * Create / edit / re-register a record inside a transaction so the edit counter can never be bypassed.
 *  - no record yet        -> create (counters start at 0)
 *  - previously deleted   -> re-register (counters are kept, not reset)
 *  - active record        -> edit (+1 edit, refused when the quota is used up)
 * Admins editing someone else's record do not consume the member's quota.
 *
 * The member's signature is part of the same save: members must sign on the form, and the signature is written in
 * the SAME transaction as the record, so either both are stored or neither is (a refused edit never changes the
 * signature, and a record never exists without one). firestore.rules enforces the same thing on the server.
 *  signature = { dataUrl, method, changed }  required for members, ignored for admins (an admin cannot sign for a member).
 *  Every member save re-stamps the signature date, so the date printed under it is the date they last confirmed the record.
 */
export async function saveRecord({ uid, ownerEmail, payload, asAdmin = false, signature = null }) {
  if (!asAdmin && !(signature && isSignatureDataUrl(signature.dataUrl) && SIG_METHODS.includes(signature.method))) {
    throw new SignatureRequiredError('Please add your signature before saving.');
  }
  const ref = recordRef(uid);
  const sigRef = memberSignatureRef(uid);
  let logged = null; // what happened, filled in by the transaction and written to System logs once it has committed
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    const now = serverTimestamp();
    const sign = () => tx.set(sigRef, { ownerId: uid, method: signature.method, dataUrl: signature.dataUrl, updatedAt: now });

    if (!snap.exists()) {
      if (asAdmin) throw new Error('This record no longer exists.');
      await claimPlace(tx); // member limit: reads the counter and queues +1 (throws when all places are taken)
      tx.set(ref, {
        ...payload,
        ownerId: uid,
        ownerEmail,
        status: 'active',
        editCount: 0,
        deleteCount: 0,
        maxEdits: LIMITS.maxEdits,
        maxDeletes: LIMITS.maxDeletes,
        createdAt: now,
        updatedAt: now,
        lastEditedBy: 'member',
      });
      sign();
      logged = { action: 'record_create', details: 'First registration' };
      return;
    }

    const old = snap.data();
    const keep = {
      ownerId: old.ownerId,
      ownerEmail: old.ownerEmail,
      status: 'active',
      deleteCount: old.deleteCount,
      maxEdits: old.maxEdits,
      maxDeletes: old.maxDeletes,
      createdAt: old.createdAt,
      updatedAt: now,
      lastEditedBy: asAdmin ? 'admin' : 'member',
    };

    if (old.status === 'deleted') {
      if (asAdmin) throw new Error('A deleted record cannot be edited.');
      tx.set(ref, { ...payload, ...keep, editCount: old.editCount });
      sign();
      logged = { action: 'record_reregister', details: `Counters kept: ${old.editCount} of ${old.maxEdits} edits used` };
      return;
    }

    if (asAdmin) {
      tx.set(ref, { ...payload, ...keep, editCount: old.editCount });
      logged = { action: 'admin_record_edit', details: "Admin edit - did not use the member's edits" };
      return;
    }
    if (old.editCount >= old.maxEdits) {
      throw new QuotaError('You have used all your edits for this record. Ask an admin to grant more.');
    }
    tx.set(ref, { ...payload, ...keep, editCount: old.editCount + 1 });
    sign();
    logged = { action: 'record_edit', details: `Edit ${old.editCount + 1} of ${old.maxEdits}` };
  });
  if (logged) logEvent(logged.action, { targetUid: uid, targetEmail: ownerEmail, details: logged.details });
  // Only when the member actually made or replaced the signature (the image itself is never logged).
  if (logged && !asAdmin && signature.changed) {
    logEvent('signature_save', { targetUid: uid, targetEmail: ownerEmail, details: `Method: ${signature.method} (saved with the record)` });
  }
}

/**
 * Member-initiated delete. The personal data is erased; only a stub with the counters stays,
 * so the deletion/edit limits cannot be dodged by deleting and starting over.
 */
export async function deleteMyRecord(uid) {
  const ref = recordRef(uid);
  let used = '';
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists() || snap.data().status !== 'active') throw new Error('There is no active record to delete.');
    const old = snap.data();
    if (old.deleteCount >= old.maxDeletes) {
      throw new QuotaError('You have used all your deletions for this record. Ask an admin to grant more.');
    }
    const now = serverTimestamp();
    tx.set(ref, {
      ownerId: old.ownerId,
      ownerEmail: old.ownerEmail,
      ownerName: old.member?.fullName || '',
      status: 'deleted',
      editCount: old.editCount,
      deleteCount: old.deleteCount + 1,
      maxEdits: old.maxEdits,
      maxDeletes: old.maxDeletes,
      createdAt: old.createdAt,
      updatedAt: now,
      deletedAt: now,
    });
    used = `Deletion ${old.deleteCount + 1} of ${old.maxDeletes}`;
  });
  logEvent('record_delete', { targetUid: uid, details: used });
}

// ---- Admin only ----
export async function grantExtraEdit(uid, targetEmail = '') {
  await updateDoc(recordRef(uid), { maxEdits: increment(1) });
  logEvent('admin_grant_edit', { targetUid: uid, targetEmail, details: '+1 edit allowed' });
}
export async function grantExtraDelete(uid, targetEmail = '') {
  await updateDoc(recordRef(uid), { maxDeletes: increment(1) });
  logEvent('admin_grant_delete', { targetUid: uid, targetEmail, details: '+1 deletion allowed' });
}
export async function deleteRecordPermanently(uid, targetEmail = '') {
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(recordRef(uid));
    const counter = await tx.get(counterRef());
    if (!snap.exists()) return;
    tx.delete(recordRef(uid));
    releasePlace(tx, counter); // the place is free again for a new member
  });
  logEvent('admin_record_delete', { targetUid: uid, targetEmail, details: 'Record and its edit/deletion history erased' });
}

export function friendlyError(err) {
  if (err instanceof QuotaError || err instanceof SignatureRequiredError || err instanceof MemberCapError) return err.message;
  if (err?.code === 'permission-denied') {
    return 'Not allowed. You may have used all your edits or deletions, the group may be full, or your session has expired.';
  }
  if (err?.code === 'unavailable') return 'No connection. Check your internet and try again.';
  return err?.message || 'Something went wrong. Please try again.';
}
