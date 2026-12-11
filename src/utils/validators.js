import { COUNTIES, OUTSIDE_KENYA } from './counties';
import { MAX_CHILDREN } from '../config';

const NAME_RE = /^[\p{L}][\p{L}\s'.\-]{1,79}$/u;
const ID_RE = /^\d{7,8}$/;
// Birth certificate number / birth notification serial number: letters and digits in groups joined by a single "/" or "-"
// (e.g. 4829167, A123456, BN/00123/22, 1234/2019). No leading, trailing or doubled separators, no spaces.
const DOC_NO_RE = /^[A-Za-z0-9]+(?:[\/-][A-Za-z0-9]+)*$/;
export const DOC_NO_MIN_DIGITS = 5;
export const DOC_NO_MAX_DIGITS = 14;
const DOC_NO_MAX_LETTERS = 6;
export const DOC_NO_MAX_LENGTH = 25;

// A mother is alive or deceased. A father can also be 'unavailable': the member never knew him, so NO father details
// are asked for, validated or stored (see buildPayload).
export const PARENT_STATUSES = ['alive', 'deceased'];
export const FATHER_STATUSES = [...PARENT_STATUSES, 'unavailable'];

export const emptyLocation = () => ({ county: '', area: '' });
export const emptyParent = () => ({ name: '', status: 'alive', location: emptyLocation(), phone: '' });
export const emptyChild = () => ({ name: '', dob: '', docType: 'certificate', docNo: '' });
export const emptyForm = () => ({
  member: { fullName: '', idNumber: '', phone: '' },
  father: emptyParent(),
  mother: emptyParent(),
  hasWife: false,
  wife: { fullName: '', idNumber: '', phone: '', location: emptyLocation() },
  children: [],
});

export const PHONE_EXAMPLE = '+254 712 345 678';
export const PHONE_ERROR = `Enter 9 digits after +254, starting with 7 or 1, e.g. ${PHONE_EXAMPLE}.`;

/**
 * Accepts only +254 followed by 9 digits starting with 7 or 1 (spaces allowed).
 * Returns it as +254XXXXXXXXX, or null if invalid.
 */
export function normalizePhone(raw) {
  const s = String(raw || '').replace(/\s/g, '');
  return /^\+254[17]\d{8}$/.test(s) ? s : null;
}

/**
 * Formats a phone field while typing: adds +254 automatically (07..., 01..., 7..., 1..., 254...),
 * keeps digits only and never allows more than 9 digits after +254.
 */
export function cleanPhoneInput(raw) {
  const text = String(raw || '');
  const plus = text.trimStart().startsWith('+');
  let d = text.replace(/\D/g, '');
  if (!plus) {
    if (/^0[17]/.test(d)) d = `254${d.slice(1)}`;
    else if (/^[17]/.test(d)) d = `254${d}`;
    else if (!d.startsWith('254')) return d.slice(0, 10); // e.g. a lone "0": wait for the next digit
  }
  d = d.replace(/^2540/, '254').slice(0, 12);
  return plus || d.startsWith('254') ? `+${d}` : d;
}

const wordCount = (s) => s.trim().split(/\s+/).filter(Boolean).length;

function checkName(value, label) {
  const v = (value || '').trim();
  if (!v) return `${label} is required.`;
  if (!NAME_RE.test(v)) return 'Use letters only (spaces, hyphens and apostrophes allowed).';
  if (wordCount(v) < 2) return 'Enter at least two names, e.g. first and last name.';
  return null;
}

function checkLocation(loc, required) {
  const errs = {};
  const county = (loc?.county || '').trim();
  const area = (loc?.area || '').trim();
  if (required || county || area) {
    if (!county) errs.county = 'Select a county.';
    else if (county !== OUTSIDE_KENYA && !COUNTIES.includes(county)) errs.county = 'Select a valid county.';
    if (!area) errs.area = 'Enter the town, village or country.';
    else if (area.length < 2 || area.length > 80) errs.area = 'Must be 2 to 80 characters.';
  }
  return errs;
}

/**
 * Checks a Kenyan National ID number. Returns an error message, or null when it is acceptable.
 * Kenyan ID numbers are plain sequential numbers of 7 or 8 digits and never start with 0. Like checkDocNo, it cannot prove
 * that the number was issued, but it refuses numbers nobody holds: 00000000, 11111111, 12345678, 87654321, 12341234 ...
 */
export function checkNationalId(value, label = 'National ID number') {
  const v = String(value ?? '').trim();
  if (!v) return `${label} is required.`;
  if (!ID_RE.test(v)) return 'National ID must be 7 or 8 digits.';
  if (v[0] === '0') return 'A National ID number does not start with 0. Copy it exactly as printed on the ID card.';
  if (new Set(v).size < 3 || isRepeatedBlock(v, 4) || isDigitRun(v)) {
    return 'This does not look like a real National ID number. Copy it exactly as printed on the ID card.';
  }
  return null;
}

/** True when every digit is the previous one +1 (or every digit is the previous one -1), wrapping 9 -> 0: 12345, 98765, 78901. */
function isDigitRun(d) {
  if (d.length < 2) return false;
  let up = true;
  let down = true;
  for (let i = 1; i < d.length; i += 1) {
    const diff = (Number(d[i]) - Number(d[i - 1]) + 10) % 10;
    if (diff !== 1) up = false;
    if (diff !== 9) down = false;
  }
  return up || down;
}

/** True when the digits are one short block (1 to maxBlock digits) repeated to fill the whole string: 111111, 121212, 123123. */
function isRepeatedBlock(d, maxBlock = 3) {
  for (let size = 1; size <= maxBlock; size += 1) {
    if (d.length >= size * 2 && d.length % size === 0 && d === d.slice(0, size).repeat(d.length / size)) return true;
  }
  return false;
}

/**
 * Checks a birth certificate number or birth notification serial number. Returns an error message, or null when it is
 * acceptable. It cannot prove a number exists, but it refuses numbers that nobody was ever issued: placeholders, keyboard
 * mashing, runs (1234567), repeats (1111111, 123123), too few or too many digits, and malformed separators.
 */
export function checkDocNo(value) {
  const v = String(value ?? '').trim();
  if (!v) return 'Enter the certificate number or notification serial number.';
  if (v.length > DOC_NO_MAX_LENGTH) return `Must be at most ${DOC_NO_MAX_LENGTH} characters.`;
  if (!DOC_NO_RE.test(v)) return 'Use only letters, numbers, / or -, with no spaces (e.g. BN/00123/22).';

  const digits = v.replace(/\D/g, '');
  const letters = v.replace(/[^A-Za-z]/g, '');
  if (digits.length < DOC_NO_MIN_DIGITS) return `Must contain at least ${DOC_NO_MIN_DIGITS} digits. Copy the number exactly as printed on the document.`;
  if (digits.length > DOC_NO_MAX_DIGITS) return `Must contain at most ${DOC_NO_MAX_DIGITS} digits.`;
  if (letters.length > DOC_NO_MAX_LETTERS || letters.length > digits.length) return 'This has too many letters to be a document number. Copy it exactly as printed.';
  if (new Set(digits).size < 3 || isRepeatedBlock(digits) || isDigitRun(digits)) {
    return 'This does not look like a real document number. Copy it exactly as printed on the document.';
  }
  return null;
}

/** Returns an object of { 'path.to.field': 'message' }. Empty object means the form is valid. */
export function validateForm(f, today = new Date()) {
  const e = {};
  const put = (key, msg) => { if (msg) e[key] = msg; };

  // Principal member
  put('member.fullName', checkName(f.member.fullName, 'Your full name'));
  put('member.idNumber', checkNationalId(f.member.idNumber, 'Your ID number'));
  if (!f.member.phone.trim()) put('member.phone', 'Your phone number is required.');
  else if (!normalizePhone(f.member.phone)) put('member.phone', PHONE_ERROR);

  // Parents
  for (const key of ['father', 'mother']) {
    const p = f[key];
    const label = key === 'father' ? "Father's name" : "Mother's name";
    if (!(key === 'father' ? FATHER_STATUSES : PARENT_STATUSES).includes(p.status)) put(`${key}.status`, 'Select a status.');
    // Father unavailable (never known): nothing about him is required, checked or kept.
    if (key === 'father' && p.status === 'unavailable') continue;
    put(`${key}.name`, checkName(p.name, label));
    for (const [k, msg] of Object.entries(checkLocation(p.location, p.status === 'alive'))) {
      put(`${key}.location.${k}`, msg);
    }
    if (p.phone.trim() && !normalizePhone(p.phone)) put(`${key}.phone`, PHONE_ERROR);
  }

  // Wife (only one)
  if (f.hasWife) {
    const w = f.wife;
    put('wife.fullName', checkName(w.fullName, "Wife's full name"));
    put('wife.idNumber', checkNationalId(w.idNumber, "Wife's ID number"));
    if (!e['wife.idNumber'] && !e['member.idNumber'] && w.idNumber.trim() === f.member.idNumber.trim()) {
      put('wife.idNumber', 'This is the same as your own ID number.');
    }
    if (w.phone.trim() && !normalizePhone(w.phone)) put('wife.phone', PHONE_ERROR);
    for (const [k, msg] of Object.entries(checkLocation(w.location, true))) put(`wife.location.${k}`, msg);
  }

  // Children
  if (f.children.length > MAX_CHILDREN) put('children', `A maximum of ${MAX_CHILDREN} children can be recorded.`);
  const seen = new Map();
  f.children.forEach((c, i) => {
    put(`children.${i}.name`, checkName(c.name, "Child's full name"));
    if (!c.dob) put(`children.${i}.dob`, 'Date of birth is required.');
    else {
      const d = new Date(`${c.dob}T12:00:00`);
      if (Number.isNaN(d.getTime())) put(`children.${i}.dob`, 'Enter a valid date.');
      else if (d > today) put(`children.${i}.dob`, 'Date of birth cannot be in the future.');
      else if (d.getFullYear() < 1950) put(`children.${i}.dob`, 'Enter a valid date of birth.');
    }
    if (!['certificate', 'notification'].includes(c.docType)) put(`children.${i}.docType`, 'Select a document type.');
    const no = c.docNo.trim();
    const noErr = checkDocNo(no);
    if (noErr) put(`children.${i}.docNo`, noErr);
    else {
      const k = no.toUpperCase();
      if (seen.has(k)) {
        put(`children.${i}.docNo`, `Same number as child ${seen.get(k) + 1}.`);
      } else seen.set(k, i);
    }
  });

  return e;
}

const trimLoc = (l) => ({ county: (l?.county || '').trim(), area: (l?.area || '').trim() });
const squash = (s) => String(s || '').trim().replace(/\s+/g, ' ');

/** Turns validated form values into the exact shape stored in Firestore. */
export function buildPayload(f) {
  const parent = (p, mayBeUnavailable = false) => {
    // An unavailable father is stored as an empty, fixed shape - whatever was typed before is discarded.
    if (mayBeUnavailable && p.status === 'unavailable') return { name: '', status: 'unavailable', location: emptyLocation(), phone: '' };
    return {
      name: squash(p.name),
      status: p.status,
      location: trimLoc(p.location),
      phone: p.phone.trim() ? normalizePhone(p.phone) : '',
    };
  };
  return {
    member: {
      fullName: squash(f.member.fullName),
      idNumber: f.member.idNumber.trim(),
      phone: normalizePhone(f.member.phone),
    },
    father: parent(f.father, true),
    mother: parent(f.mother),
    hasWife: !!f.hasWife,
    wife: f.hasWife
      ? {
          fullName: squash(f.wife.fullName),
          idNumber: f.wife.idNumber.trim(),
          phone: f.wife.phone.trim() ? normalizePhone(f.wife.phone) : '',
          location: trimLoc(f.wife.location),
        }
      : null,
    childrenCount: f.children.length,
    children: f.children.map((c) => ({
      name: squash(c.name),
      dob: c.dob,
      docType: c.docType,
      docNo: c.docNo.trim().toUpperCase(),
    })),
  };
}

/** Firestore record -> editable form values. */
export function recordToForm(r) {
  const base = emptyForm();
  if (!r || r.status !== 'active') return base;
  return {
    member: { ...base.member, ...r.member },
    father: { ...base.father, ...r.father, location: { ...emptyLocation(), ...r.father?.location } },
    mother: { ...base.mother, ...r.mother, location: { ...emptyLocation(), ...r.mother?.location } },
    hasWife: !!r.hasWife,
    wife: r.wife ? { ...base.wife, ...r.wife, location: { ...emptyLocation(), ...r.wife.location } } : base.wife,
    children: (r.children || []).map((c) => ({ ...emptyChild(), ...c })),
  };
}
