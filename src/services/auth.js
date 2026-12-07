import {
  GoogleAuthProvider, createUserWithEmailAndPassword, sendEmailVerification, sendPasswordResetEmail,
  signInWithEmailAndPassword, signInWithPopup, signOut, updateProfile,
} from 'firebase/auth';
import { auth } from '../firebase';
import { logEventQuick } from './logs';

export const signInEmail = (email, password) => signInWithEmailAndPassword(auth, email.trim(), password);

// ---- Email verification -------------------------------------------------------------------------
// The verification email is sent automatically (once per browser session, so a page refresh does not
// send a second one) and the app notices the confirmation by itself - see VerifyEmailScreen.
const sentKey = (uid) => `elites_verification_sent_${uid}`;

/** When (ms since epoch) a verification email was last sent in this browser session, or 0. */
export const verificationSentAt = (uid) => Number(sessionStorage.getItem(sentKey(uid))) || 0;

async function deliverVerification(user) {
  try {
    // After clicking the link, Firebase offers a "Continue" button that returns the person to the app.
    await sendEmailVerification(user, { url: `${window.location.origin}${window.location.pathname}` });
  } catch (err) {
    // The address of this site is not in Firebase > Authentication > Settings > Authorized domains:
    // fall back to the plain link, which still verifies the email.
    if (err?.code === 'auth/unauthorized-continue-uri' || err?.code === 'auth/invalid-continue-uri') {
      await sendEmailVerification(user);
    } else {
      throw err;
    }
  }
}

/** Sends the verification email unless one was already sent this session (or force = true). Resolves to true if sent. */
export async function sendVerificationEmail(user, { force = false } = {}) {
  const key = sentKey(user.uid);
  if (!force && sessionStorage.getItem(key)) return false;
  const previous = sessionStorage.getItem(key);
  sessionStorage.setItem(key, String(Date.now())); // set first, so two quick calls cannot both send
  try {
    await deliverVerification(user);
    return true;
  } catch (err) {
    if (previous) sessionStorage.setItem(key, previous);
    else sessionStorage.removeItem(key);
    throw err;
  }
}

export const resendVerification = () => sendVerificationEmail(auth.currentUser, { force: true });

export async function signUpEmail(fullName, email, password) {
  const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
  await updateProfile(cred.user, { displayName: fullName.trim() });
  try {
    await sendVerificationEmail(cred.user);
  } catch {
    // The verification screen retries automatically and has a "Resend" button, so this is not fatal.
  }
  return cred;
}

export const signInGoogle = () => signInWithPopup(auth, new GoogleAuthProvider());
export const sendReset = (email) => sendPasswordResetEmail(auth, email.trim());
export async function logout() {
  const uid = auth.currentUser?.uid;
  await logEventQuick('sign_out'); // needs the live session, so it is written before signing out
  if (uid) sessionStorage.removeItem(`elites_signin_logged_${uid}`);
  return signOut(auth);
}

const MESSAGES = {
  'auth/invalid-credential': 'Incorrect email or password.',
  'auth/wrong-password': 'Incorrect email or password.',
  'auth/user-not-found': 'Incorrect email or password.',
  'auth/invalid-email': 'Enter a valid email address.',
  'auth/email-already-in-use': 'An account with this email already exists. Sign in instead.',
  'auth/weak-password': 'Choose a stronger password (at least 8 characters).',
  'auth/too-many-requests': 'Too many attempts. Wait a few minutes and try again.',
  'auth/network-request-failed': 'No connection. Check your internet and try again.',
  'auth/popup-blocked': 'Your browser blocked the Google pop-up. Allow pop-ups and try again.',
  'auth/unauthorized-domain': 'This website address is not authorised in Firebase (Authentication > Settings > Authorized domains).',
  'auth/operation-not-allowed': 'This sign-in method is not enabled in Firebase (Authentication > Sign-in method).',
};

export function authErrorMessage(err) {
  if (['auth/popup-closed-by-user', 'auth/cancelled-popup-request'].includes(err?.code)) return '';
  return MESSAGES[err?.code] || 'Something went wrong. Please try again.';
}
