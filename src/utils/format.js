import { OUTSIDE_KENYA } from './counties';

export function formatLocation(loc) {
  if (!loc || (!loc.area && !loc.county)) return '—';
  const place = loc.county === OUTSIDE_KENYA ? OUTSIDE_KENYA : loc.county ? `${loc.county} County` : '';
  return [loc.area, place].filter(Boolean).join(', ');
}

/** A father the member never knew: no details are recorded for him (see validators.js). */
export const isUnavailable = (parent) => parent?.status === 'unavailable';

export function toDate(value) {
  if (!value) return null;
  if (typeof value.toDate === 'function') return value.toDate();
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function formatDate(value) {
  const d = toDate(value);
  return d ? d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';
}

export function formatDateTime(value) {
  const d = toDate(value);
  if (!d) return '—';
  return `${formatDate(d)}, ${d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}`;
}

// 'YYYY-MM-DD' (from <input type="date">) -> '05 Mar 2019'. Parsed manually to avoid timezone shifts.
export function formatIsoDate(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
  if (!m) return '—';
  return formatDate(new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], 12)));
}

export const DOC_TYPES = {
  certificate: 'Birth certificate no.',
  notification: 'Birth notification serial no.',
};

export function recordReference(uid = '') {
  return `EG-NOK-${uid.slice(0, 6).toUpperCase()}`;
}

export function memberName(record) {
  return record?.member?.fullName || record?.ownerName || record?.ownerEmail || 'Member';
}

export function recordFileName(record) {
  const name = (record?.member?.fullName || 'member').replace(/[^A-Za-z0-9]+/g, '_').replace(/^_|_$/g, '');
  return `Elites_NextOfKin_${name || 'member'}.pdf`;
}

export function allRecordsFileName(date = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `Elites_NextOfKin_Register_${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}.pdf`;
}

// Display name for the top bar: the first TWO names of the member ("Kelvin Muindi Kamau" -> "Kelvin Muindi").
// Accounts with no display name fall back to the part of the email before the "@"
// ("kelvin.muindi10@gmail.com" -> "Kelvin Muindi"; "kelvinmuindi10@gmail.com" -> "Kelvinmuindi").
export function shortName(displayName, email = '') {
  const clean = (v) => String(v || '').trim().split(/\s+/).filter(Boolean);
  let words = clean(displayName);
  if (!words.length) {
    const local = String(email || '').split('@')[0].replace(/\d+/g, ' ').replace(/[._+-]+/g, ' ');
    words = clean(local).map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase());
  }
  return words.slice(0, 2).join(' ') || 'Member';
}
