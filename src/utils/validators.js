import { COUNTIES, OUTSIDE_KENYA } from './counties';
import { MAX_CHILDREN } from '../config';

const NAME_RE = /^[\p{L}][\p{L}\s'.\-]{1,79}$/u;
const ID_RE = /^\d{7,8}$/;
const DOC_NO_RE = /^[A-Za-z0-9][A-Za-z0-9\/\-]{2,24}$/;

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

/** Normalise a Kenyan mobile number to +254XXXXXXXXX, or return null if invalid. */
export function normalizePhone(raw) {
  const s = String(raw || '').replace(/[\s\-()]/g, '');
  if (/^\+254[17]\d{8}$/.test(s)) return s;
  if (/^254[17]\d{8}$/.test(s)) return `+${s}`;
  if (/^0[17]\d{8}$/.test(s)) return `+254${s.slice(1)}`;
  return null;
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

function checkId(value, label) {
  const v = (value || '').trim();
  if (!v) return `${label} is required.`;
  if (!ID_RE.test(v)) return 'National ID must be 7 or 8 digits.';
  return null;
}

/** Returns an object of { 'path.to.field': 'message' }. Empty object means the form is valid. */
export function validateForm(f, today = new Date()) {
  const e = {};
  const put = (key, msg) => { if (msg) e[key] = msg; };

  // Principal member
  put('member.fullName', checkName(f.member.fullName, 'Your full name'));
  put('member.idNumber', checkId(f.member.idNumber, 'Your ID number'));
  if (!f.member.phone.trim()) put('member.phone', 'Your phone number is required.');
  else if (!normalizePhone(f.member.phone)) put('member.phone', 'Enter a valid Kenyan number, e.g. 0712 345 678.');

  // Parents
  for (const key of ['father', 'mother']) {
    const p = f[key];
    const label = key === 'father' ? "Father's name" : "Mother's name";
    put(`${key}.name`, checkName(p.name, label));
    if (!['alive', 'deceased'].includes(p.status)) put(`${key}.status`, 'Select a status.');
    for (const [k, msg] of Object.entries(checkLocation(p.location, p.status === 'alive'))) {
      put(`${key}.location.${k}`, msg);
    }
    if (p.phone.trim() && !normalizePhone(p.phone)) put(`${key}.phone`, 'Enter a valid Kenyan number or leave blank.');
  }

  // Wife (only one)
  if (f.hasWife) {
    const w = f.wife;
    put('wife.fullName', checkName(w.fullName, "Wife's full name"));
    put('wife.idNumber', checkId(w.idNumber, "Wife's ID number"));
    if (!e['wife.idNumber'] && !e['member.idNumber'] && w.idNumber.trim() === f.member.idNumber.trim()) {
      put('wife.idNumber', 'This is the same as your own ID number.');
    }
    if (w.phone.trim() && !normalizePhone(w.phone)) put('wife.phone', 'Enter a valid Kenyan number or leave blank.');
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
    if (!no) put(`children.${i}.docNo`, 'Enter the certificate number or notification serial number.');
    else if (!DOC_NO_RE.test(no)) put(`children.${i}.docNo`, '3 to 25 characters: letters, numbers, / or -.');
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
  const parent = (p) => ({
    name: squash(p.name),
    status: p.status,
    location: trimLoc(p.location),
    phone: p.phone.trim() ? normalizePhone(p.phone) : '',
  });
  return {
    member: {
      fullName: squash(f.member.fullName),
      idNumber: f.member.idNumber.trim(),
      phone: normalizePhone(f.member.phone),
    },
    father: parent(f.father),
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
