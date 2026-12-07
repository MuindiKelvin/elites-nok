import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import { auth } from '../firebase';
import { IDLE_FLAG, IDLE_TIMEOUT_MS, isAdminEmail } from '../config';
import { ensureProfile } from '../services/profiles';

const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);

const SIGNED_OUT = { user: null, loading: false, verified: false, isAdmin: false, suspended: false };

export function AuthProvider({ children }) {
  const [state, setState] = useState({ ...SIGNED_OUT, loading: true });
  const run = useRef(0); // ignores results of an older sync when auth changes quickly

  /**
   * Works out what the signed-in person may do:
   *  - verified    : email confirmed (Google accounts always are)
   *  - isAdmin     : one of the three admin emails AND verified
   *  - suspended   : an admin switched the account off
   * Verified users also get their profile (email = username) created / refreshed in Firestore.
   */
  const sync = useCallback(async (u) => {
    const id = ++run.current;
    if (!u) {
      setState(SIGNED_OUT);
      return;
    }
    const verified = u.emailVerified === true;
    const isAdmin = verified && isAdminEmail(u.email);
    let suspended = false;
    if (verified) {
      try {
        const res = await ensureProfile(u);
        suspended = res.suspended && !isAdmin;
      } catch (err) {
        console.error('Could not save the user profile (are the latest Firestore rules deployed?)', err);
      }
    }
    if (id === run.current) setState({ user: u, loading: false, verified, isAdmin, suspended });
  }, []);

  useEffect(() => onAuthStateChanged(auth, (u) => { sync(u); }), [sync]);

  /** Re-reads the account from Firebase (e.g. after the person clicked the verification link). */
  const refreshUser = useCallback(async () => {
    const u = auth.currentUser;
    if (!u) return false;
    await u.reload();
    if (u.emailVerified) await u.getIdToken(true); // the new token carries email_verified = true for the rules
    await sync(auth.currentUser);
    return auth.currentUser?.emailVerified === true;
  }, [sync]);

  const { user } = state;

  // Sign out automatically after IDLE_TIMEOUT_MS without any interaction.
  useEffect(() => {
    if (!user) return undefined;
    let last = Date.now();
    const expire = () => {
      sessionStorage.setItem(IDLE_FLAG, '1');
      signOut(auth);
    };
    const onActivity = () => {
      if (Date.now() - last > IDLE_TIMEOUT_MS) expire(); // e.g. laptop was asleep
      else last = Date.now();
    };
    const events = ['mousemove', 'mousedown', 'keydown', 'scroll', 'touchstart'];
    events.forEach((e) => window.addEventListener(e, onActivity, { passive: true }));
    const timer = setInterval(() => {
      if (Date.now() - last > IDLE_TIMEOUT_MS) expire();
    }, 15000);
    return () => {
      events.forEach((e) => window.removeEventListener(e, onActivity));
      clearInterval(timer);
    };
  }, [user]);

  const value = useMemo(() => ({ ...state, refreshUser }), [state, refreshUser]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
