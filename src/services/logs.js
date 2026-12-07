import {
  addDoc, collection, limit, onSnapshot, orderBy, query, serverTimestamp,
} from 'firebase/firestore';
import { auth, db } from '../firebase';
import { LOG_ACTIONS } from '../utils/logActions';

const COL = 'systemLogs';
const clip = (value, max) => String(value ?? '').slice(0, max);

/**
 * Appends one entry to System logs for the person who is signed in right now.
 *  - The actor (uid, email, name) is always taken from the Firebase session, never passed in, and
 *    firestore.rules rejects any entry whose actor is not the signed-in person.
 *  - Never throws and never blocks the real action: a failed log write is only reported in the console.
 *  - Do NOT put personal record data (ID numbers, phones, children's details) in `details`.
 * Resolves to true when the entry was stored.
 */
export async function logEvent(action, { targetUid = '', targetEmail = '', details = '' } = {}) {
  try {
    const meta = LOG_ACTIONS[action];
    const u = auth?.currentUser;
    if (!meta || !u?.email || !db) return false;
    await addDoc(collection(db, COL), {
      actorUid: u.uid,
      actorEmail: u.email.toLowerCase(),
      actorName: clip(u.displayName, 80),
      action,
      category: meta.category,
      targetUid: clip(targetUid, 128),
      // an action on your own account/record is about you: store your email so the "About" column is never blank
      targetEmail: clip(targetEmail || (targetUid && targetUid === u.uid ? u.email : ''), 120).toLowerCase(),
      details: clip(details, 300),
      createdAt: serverTimestamp(),
    });
    return true;
  } catch (err) {
    console.warn('Could not write the system log entry', action, err);
    return false;
  }
}

/** Like logEvent, but gives up waiting after `ms` so sign-out is never held up by a slow connection. */
export const logEventQuick = (action, opts, ms = 1500) =>
  Promise.race([logEvent(action, opts), new Promise((resolve) => setTimeout(() => resolve(false), ms))]);

/**
 * Realtime list of the newest `max` entries, newest first. Only the two log viewers can read this
 * (enforced by firestore.rules). A single-field orderBy needs no composite index.
 */
export function subscribeLogs(max, onData, onError) {
  return onSnapshot(
    query(collection(db, COL), orderBy('createdAt', 'desc'), limit(max)),
    (snap) => onData(snap.docs.map((d) => ({ id: d.id, ...d.data({ serverTimestamps: 'estimate' }) }))),
    onError,
  );
}

export function logsError(err) {
  if (err?.code === 'permission-denied') {
    return 'Not allowed to read the system logs. If you are the site owner, publish the latest rules: firebase deploy --only firestore:rules';
  }
  if (err?.code === 'unavailable') return 'No connection. Check your internet and try again.';
  return err?.message || 'Something went wrong. Please try again.';
}
