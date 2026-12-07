import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';

const firebaseConfig = {
  apiKey: "AIzaSyDeAv4S2-ksLCOWFCQYVp4u4cpFQ2y7laI",
  authDomain: "elites-nok.firebaseapp.com",
  projectId: "elites-nok",
  storageBucket: "elites-nok.firebasestorage.app",
  messagingSenderId: "482774401001",
  appId: "1:482774401001:web:e7fffb1f1b74191d2c9578",
  measurementId: "G-Y2W1YCB294",
};

export const firebaseConfigured = Boolean(
  firebaseConfig.apiKey && firebaseConfig.projectId && firebaseConfig.appId
);

// Only initialise when the config values exist, so a missing config shows a setup page instead of a blank screen.
let auth = null;
let db = null;
if (firebaseConfigured) {
  const app = initializeApp(firebaseConfig);
  auth = getAuth(app);
  db = getFirestore(app);
}

export { auth, db };