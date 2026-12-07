export const GROUP_NAME = 'The Elites Group';

// IMPORTANT: maxEdits / maxDeletes must match the numbers in firestore.rules
export const LIMITS = { maxEdits: 3, maxDeletes: 1 };

export const MAX_CHILDREN = 15;
export const MEMBER_CAP = 20; // Constitution, clause 1
export const IDLE_TIMEOUT_MS = 15 * 60 * 1000; // auto sign-out after 15 minutes idle
export const IDLE_FLAG = 'elites_idle_signout';

// The three administrators. IMPORTANT: keep this list identical to isAdmin() in firestore.rules.
// The rules are what actually enforce admin power; this list only decides which screens the app shows.
// An admin must have a VERIFIED email (Google sign-in is verified automatically).
export const ADMIN_EMAILS = [
  'kevinmuindi10@gmail.com',
  'kelvinmuindi10@gmail.com',
  'itsmuindi10@gmail.com',
];

export const isAdminEmail = (email) => ADMIN_EMAILS.includes(String(email || '').trim().toLowerCase());

// Only these two people may open "System logs". IMPORTANT: keep this list identical to isLogViewer() in
// firestore.rules. The rules are what actually protect the data; this list only decides what the app shows.
// (A subset of ADMIN_EMAILS on purpose: the third admin, itsmuindi10@gmail.com, cannot see the logs.)
export const LOG_VIEWER_EMAILS = [
  'kevinmuindi10@gmail.com',
  'kelvinmuindi10@gmail.com',
];

export const isLogViewerEmail = (email) => LOG_VIEWER_EMAILS.includes(String(email || '').trim().toLowerCase());
