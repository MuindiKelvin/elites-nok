import { collection, doc, getCountFromServer, getDoc, runTransaction, serverTimestamp } from 'firebase/firestore';
import { db } from '../firebase';
import { MEMBER_CAP } from '../config';

// counters/members = { count, updatedAt }: how many documents exist in /nextOfKin. firestore.rules cannot count
// documents, so the limit is enforced through this counter (see the "member counter" block in firestore.rules).
export const counterRef = () => doc(db, 'counters', 'members');

export class MemberCapError extends Error {}

export const CAP_FULL_MESSAGE = `Registration is closed: all ${MEMBER_CAP} places in the group are taken.`;
export const CAP_NOT_READY_MESSAGE = 'Registration is not open yet. Ask an administrator to sign in once, then try again.';

/** Current number of registered members according to the counter, or null if the counter does not exist (or cannot be read). */
export async function getMemberCount() {
  try {
    const snap = await getDoc(counterRef());
    return snap.exists() && Number.isInteger(snap.data().count) ? snap.data().count : null;
  } catch {
    return null;
  }
}

/** True when the counter says every place is taken. Unknown (null) is treated as not full: the transaction decides. */
export const isFull = (count) => Number.isInteger(count) && count >= MEMBER_CAP;

/**
 * Used INSIDE a transaction by a member creating their first record. Reads the counter and, when there is room, queues
 * the +1 write. Must be called before any other write of the transaction. Throws MemberCapError when full or missing.
 */
export async function claimPlace(tx) {
  const snap = await tx.get(counterRef());
  if (!snap.exists() || !Number.isInteger(snap.data().count)) throw new MemberCapError(CAP_NOT_READY_MESSAGE);
  const count = snap.data().count;
  if (count >= MEMBER_CAP) throw new MemberCapError(CAP_FULL_MESSAGE);
  tx.update(counterRef(), { count: count + 1, updatedAt: serverTimestamp() });
}

/**
 * Used INSIDE an admin transaction that is about to delete a record that exists: queues the -1 write.
 * Takes the counter snapshot read earlier in the same transaction (all reads must come before any write).
 */
export function releasePlace(tx, counterSnap) {
  if (counterSnap.exists() && Number.isInteger(counterSnap.data().count) && counterSnap.data().count > 0) {
    tx.update(counterRef(), { count: counterSnap.data().count - 1, updatedAt: serverTimestamp() });
  }
}

/**
 * Admin only. Makes the counter equal to the real number of records (creates it on first use, so existing members
 * are counted). Reads the real number from the server first; does nothing when the counter is already right.
 */
export async function syncMemberCount() {
  const actual = (await getCountFromServer(collection(db, 'nextOfKin'))).data().count;
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(counterRef());
    if (snap.exists() && snap.data().count === actual) return;
    tx.set(counterRef(), { count: actual, updatedAt: serverTimestamp() });
  });
}
