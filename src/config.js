export const GROUP_NAME = 'The Elites Group';

// Copyright & credit. Shown in the app footer, the sign-in page, the verification/gate screens and every PDF footer.
export const COPYRIGHT_YEAR = 2026;
export const DEVELOPER = { name: 'MuindiKelvin', site: 'muindikelvin.github.io', url: 'https://muindikelvin.github.io' };
export const COPYRIGHT_TEXT = `\u00A9 ${COPYRIGHT_YEAR} ${GROUP_NAME}. All rights reserved.`;
export const CREDIT_TEXT = `Designed and developed by ${DEVELOPER.name} (${DEVELOPER.site})`;

// IMPORTANT: maxEdits / maxDeletes must match the numbers in firestore.rules
export const LIMITS = { maxEdits: 3, maxDeletes: 1 };

export const MAX_CHILDREN = 15;
export const MEMBER_CAP = 25; // maximum number of members

// Every paginated list (All records, Users, System logs) shows exactly this many rows per page.
export const PAGE_SIZE = 10;
export const IDLE_TIMEOUT_MS = 15 * 60 * 1000; // auto sign-out after 15 minutes idle
export const IDLE_FLAG = 'elites_idle_signout';

// Watermark stamped diagonally across every page of every PDF (single record and all-records).
// `text` is the big word, `subtext` the smaller line under it; opacity 0..1 (keep it low so the page stays readable).
export const WATERMARK = {
  text: 'CONFIDENTIAL',
  subtext: GROUP_NAME.toUpperCase(),
  opacity: 0.09,
  angle: 45, // degrees, counter-clockwise
  color: [14, 107, 104], // brand teal
};

// The five administrators. IMPORTANT: keep this list identical to isAdmin() in firestore.rules.
// The rules are what actually enforce admin power; this list only decides which screens the app shows.
// An admin must have a VERIFIED email (Google sign-in is verified automatically).
export const ADMIN_EMAILS = [
  'kevinmuindi10@gmail.com',
  'kelvinmuindi10@gmail.com',
  'itsmuindi10@gmail.com',
  'dmbithih@gmail.com',
  'roymuli0015@gmail.com',
];

export const isAdminEmail = (email) => ADMIN_EMAILS.includes(String(email || '').trim().toLowerCase());

// Only these two people may open "System logs". IMPORTANT: keep this list identical to isLogViewer() in
// firestore.rules. The rules are what actually protect the data; this list only decides what the app shows.
// (A subset of ADMIN_EMAILS on purpose: the other three admins - itsmuindi10@gmail.com, dmbithih@gmail.com and
// roymuli0015@gmail.com - can manage records and users but cannot see the logs.)
export const LOG_VIEWER_EMAILS = [
  'kevinmuindi10@gmail.com',
  'kelvinmuindi10@gmail.com',
];

export const isLogViewerEmail = (email) => LOG_VIEWER_EMAILS.includes(String(email || '').trim().toLowerCase());
