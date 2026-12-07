import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import { auth } from '../firebase';
import { IDLE_FLAG, IDLE_TIMEOUT_MS, isAdminEmail, isLogViewerEmail } from '../config';
import { ensureProfile } from '../services/profiles';
import { syncMemberCount } from '../services/members';
import { logEvent, logEventQuick } from '../services/logs';

const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);

const providerLabel = (u) => (u.providerData?.[0]?.providerId === 'google.com' ? 'Google' : 'Email and password');

const SIGNED_OUT = { user: null, loading: false, verified: false, isAdmin: false, isLogViewer: false, suspended: false };

// One "Signed in" log entry per browser session (a page refresh or the e-mail verification re-check is not a new sign-in).
export const signInLoggedKey = (uid) => `elites_signin_logged_${uid}`;

export function AuthProvider({ children }) {
  const [state, setState] = useState({ ...SIGNED_OUT, loading: true });
  const run = useRef(0); // ignores results of an older sync when auth changes quickly

  /**
   * Works out what the signed-in person may do:
   *  - verified    : email confirmed (Google accounts always are)
   *  - isAdmin     : one of the five admin emails AND verified
   *  - isLogViewer : one of the TWO log-viewer emails AND verified (decides who sees System logs)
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
    const isLogViewer = verified && isLogViewerEmail(u.email);
    let suspended = false;
    let profileOk = false;
    let created = false;
    if (verified) {
      try {
        const res = await ensureProfile(u);
        suspended = res.suspended && !isAdmin;
        created = res.created === true;
        profileOk = true;
      } catch (err) {
        console.error('Could not save the user profile (are the latest Firestore rules deployed?)', err);
      }
    }
    if (profileOk) {
      const key = signInLoggedKey(u.uid);
      if (!sessionStorage.getItem(key)) {
        sessionStorage.setItem(key, '1'); // set first, so two overlapping syncs cannot both log
        // An admin signing in creates / corrects the member counter that enforces the member limit (members cannot register until it exists).
        if (isAdmin) syncMemberCount().catch((err) => console.error('Could not sync the member counter (are the latest Firestore rules deployed?)', err));
        const method = providerLabel(u);
        if (created) logEvent('account_created', { details: `Registered with ${method}` });
        logEvent('sign_in', { details: `${method}${suspended ? ' - account is suspended, access blocked' : ''}` });
      }
    }
    if (id === run.current) setState({ user: u, loading: false, verified, isAdmin, isLogViewer, suspended });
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
      sessionStorage.removeItem(signInLoggedKey(user.uid));
      // Log first (the entry needs the live session), but never keep the person signed in because of it.
      logEventQuick('idle_signout', { details: `Inactive for ${Math.round(IDLE_TIMEOUT_MS / 60000)} minutes` }).finally(() => signOut(auth));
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
