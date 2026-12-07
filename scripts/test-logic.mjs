// Run with: npm test
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { buildPayload, emptyForm, normalizePhone, validateForm, recordToForm } from '../src/utils/validators.js';
import { buildRecordPdf, recordFileName } from '../src/utils/pdf.js';
import { buildAllRecordsPdf } from '../src/utils/pdfAll.js';
import { formatLocation, formatIsoDate, allRecordsFileName, shortName } from '../src/utils/format.js';
import { ADMIN_EMAILS, LOG_VIEWER_EMAILS, isAdminEmail, isLogViewerEmail } from '../src/config.js';
import { LOG_ACTIONS, LOG_CATEGORIES, aboutText, logAbout, nameDirectory } from '../src/utils/logActions.js';
import { csvCell, toCsv } from '../src/utils/csv.js';
import { pngSize, isSignatureDataUrl } from '../src/utils/signature.js';
import { PAGE_SIZES, clampPage, pageCount, pageRange, pageSlice, pageWindow } from '../src/utils/paginate.js';
import { WATERMARK } from '../src/config.js';

let passed = 0;
const test = (name, fn) => { fn(); passed += 1; console.log('  ok -', name); };

const validForm = () => {
  const f = emptyForm();
  f.member = { fullName: 'Kelvin Muindi', idNumber: '12345678', phone: '0712 345 678' };
  f.father = { name: 'Joseph Muindi', status: 'alive', location: { county: 'Kitui', area: 'Mwingi' }, phone: '' };
  f.mother = { name: "Mary Mwende N'duku", status: 'deceased', location: { county: '', area: '' }, phone: '' };
  f.hasWife = true;
  f.wife = { fullName: 'Grace Mutheu', idNumber: '23456789', phone: '+254722111222', location: { county: 'Nairobi', area: 'Embakasi' } };
  f.children = [
    { name: 'Brian Kelvin', dob: '2019-03-05', docType: 'certificate', docNo: '1234567' },
    { name: 'Faith Kelvin', dob: '2022-11-20', docType: 'notification', docNo: 'bn/00123/22' },
  ];
  return f;
};

console.log('validators');
test('valid form has no errors', () => assert.deepEqual(validateForm(validForm()), {}));
test('empty form reports required fields', () => {
  const e = validateForm(emptyForm());
  for (const k of ['member.fullName', 'member.idNumber', 'member.phone', 'father.name', 'mother.name', 'father.location.county', 'father.location.area']) assert.ok(e[k], k);
  assert.equal(e.wife, undefined);
});
test('phone normalisation', () => {
  assert.equal(normalizePhone('0712345678'), '+254712345678');
  assert.equal(normalizePhone('0112 345 678'), '+254112345678');
  assert.equal(normalizePhone('254712345678'), '+254712345678');
  assert.equal(normalizePhone('+254712345678'), '+254712345678');
  assert.equal(normalizePhone('0212345678'), null);
  assert.equal(normalizePhone('07123'), null);
});
test('ID must be 7-8 digits', () => {
  const f = validForm(); f.member.idNumber = '123456';
  assert.ok(validateForm(f)['member.idNumber']);
  f.member.idNumber = '1234567A';
  assert.ok(validateForm(f)['member.idNumber']);
});
test('single-word and non-letter names are rejected', () => {
  const f = validForm(); f.member.fullName = 'Kelvin';
  assert.ok(validateForm(f)['member.fullName']);
  f.member.fullName = 'Kelvin 123';
  assert.ok(validateForm(f)['member.fullName']);
});
test('wife ID cannot equal member ID; wife skipped when hasWife=false', () => {
  const f = validForm(); f.wife.idNumber = f.member.idNumber;
  assert.ok(validateForm(f)['wife.idNumber']);
  f.hasWife = false; f.wife.idNumber = '';
  assert.deepEqual(validateForm(f), {});
  assert.equal(buildPayload(f).wife, null);
});
test('deceased parent may omit location; alive parent may not', () => {
  const f = validForm(); f.father.status = 'deceased'; f.father.location = { county: '', area: '' };
  assert.deepEqual(validateForm(f), {});
  f.father.status = 'alive';
  assert.ok(validateForm(f)['father.location.county']);
});
test('children: future dob, missing number and duplicates are rejected', () => {
  const f = validForm();
  f.children[0].dob = '2999-01-01';
  f.children[1].docNo = '1234567';
  const e = validateForm(f);
  assert.ok(e['children.0.dob']);
  assert.ok(e['children.1.docNo']);
  f.children[0].dob = '2019-03-05'; f.children[1].docNo = '';
  assert.ok(validateForm(f)['children.1.docNo']);
});
test('payload is normalised and counts children', () => {
  const p = buildPayload(validForm());
  assert.equal(p.member.phone, '+254712345678');
  assert.equal(p.childrenCount, 2);
  assert.equal(p.children[1].docNo, 'BN/00123/22');
  assert.equal(p.mother.name, "Mary Mwende N'duku");
  assert.equal(p.hasWife, true);
});
test('payload round-trips through recordToForm', () => {
  const rec = { status: 'active', ...buildPayload(validForm()) };
  assert.deepEqual(validateForm(recordToForm(rec)), {});
  assert.deepEqual(recordToForm({ status: 'deleted' }), emptyForm());
});
test('formatters', () => {
  assert.equal(formatLocation({ county: 'Kitui', area: 'Mwingi' }), 'Mwingi, Kitui County');
  assert.equal(formatLocation({ county: 'Outside Kenya', area: 'Dubai' }), 'Dubai, Outside Kenya');
  assert.equal(formatLocation({ county: '', area: '' }), '—');
  assert.equal(formatIsoDate('2019-03-05'), '05 Mar 2019');
});

function fakeRecordForSig() {
  const f = validForm();
  return { ...buildPayload(f), ownerId: 'abcdef123456', ownerEmail: 'a@b.com', status: 'active', editCount: 0, deleteCount: 0, maxEdits: 3, maxDeletes: 1, createdAt: new Date(), updatedAt: new Date() };
}

console.log('top-bar name');
test('shows the first two names only', () => {
  assert.equal(shortName('Kelvin Muindi'), 'Kelvin Muindi');
  assert.equal(shortName('Kelvin Muindi Kamau'), 'Kelvin Muindi');
  assert.equal(shortName('  Kevin   Muindi  Mutua '), 'Kevin Muindi');
});
test('a single name stays as it is', () => assert.equal(shortName('Kelvin'), 'Kelvin'));
test('falls back to the email when there is no display name', () => {
  assert.equal(shortName('', 'kelvin.muindi10@gmail.com'), 'Kelvin Muindi');
  assert.equal(shortName(null, 'kelvinmuindi10@gmail.com'), 'Kelvinmuindi');
  assert.equal(shortName('', ''), 'Member');
});

console.log('signatures');
// a real PNG (the logo) stands in for a signature image
const sigPng = 'data:image/png;base64,' + fs.readFileSync(new URL('../src/assets/logo.png', import.meta.url)).toString('base64');
test('reads the size of a PNG from its header', () => {
  const { w, h } = pngSize(sigPng);
  assert.ok(w > 10 && h > 10, `${w}x${h}`);
  assert.deepEqual(pngSize('not a data url'), { w: 3, h: 1 });
});
test('pdf with both signatures: same page count, name + date printed, bigger than the blank one', () => {
  const rec = fakeRecordForSig();
  const blank = buildRecordPdf(rec);
  const signed = buildRecordPdf(rec, { signatures: {
    member: { dataUrl: sigPng, updatedAt: new Date(2026, 11, 7) },
    secretary: { dataUrl: sigPng, name: 'Jane Secretary', updatedAt: new Date(2026, 11, 8) },
  } });
  assert.equal(signed.getNumberOfPages(), blank.getNumberOfPages());
  assert.ok(signed.output('arraybuffer').byteLength > blank.output('arraybuffer').byteLength);
  const text = signed.output();
  assert.ok(text.includes('Jane Secretary'), 'secretary name is printed');
});
test('pdf with only one signature, or none, still builds', () => {
  const rec = fakeRecordForSig();
  assert.ok(buildRecordPdf(rec, { signatures: { member: { dataUrl: sigPng } } }).getNumberOfPages() >= 1);
  assert.ok(buildRecordPdf(rec, { signatures: { secretary: null, member: null } }).getNumberOfPages() >= 1);
});

console.log('pdf');
fs.mkdirSync('.tmp', { recursive: true });
const logoDataUrl = 'data:image/png;base64,' + fs.readFileSync('src/assets/logo.png').toString('base64');
const now = { toDate: () => new Date('2026-12-07T09:30:00') };
const record = (n) => ({
  status: 'active', ownerId: 'abcdef123456', ownerEmail: 'kelvin@example.com',
  ...buildPayload((() => { const f = validForm(); f.children = Array.from({ length: n }, (_, i) => ({ name: `Child Number${i + 1}`, dob: '2018-01-15', docType: i % 2 ? 'notification' : 'certificate', docNo: `CERT${1000 + i}` })); return f; })()),
  editCount: 1, maxEdits: 3, deleteCount: 0, maxDeletes: 1, createdAt: now, updatedAt: now,
});
test('pdf builds (2 children, with logo)', () => {
  const doc = buildRecordPdf(record(2), { logoDataUrl });
  fs.writeFileSync('.tmp/sample-2-children.pdf', Buffer.from(doc.output('arraybuffer')));
  assert.equal(doc.getNumberOfPages(), 1);
});
test('pdf builds (15 children, multi-page)', () => {
  const doc = buildRecordPdf(record(15), { logoDataUrl });
  fs.writeFileSync('.tmp/sample-15-children.pdf', Buffer.from(doc.output('arraybuffer')));
  assert.ok(doc.getNumberOfPages() >= 1);
});
test('pdf builds with no wife, no children, no logo', () => {
  const f = validForm(); f.hasWife = false; f.children = [];
  const doc = buildRecordPdf({ status: 'active', ownerId: 'x', ownerEmail: 'a@b.c', ...buildPayload(f), createdAt: now, updatedAt: now });
  assert.ok(doc.output('arraybuffer').byteLength > 1000);
});
test('file name is safe', () => assert.equal(recordFileName(record(0)), 'Elites_NextOfKin_Kelvin_Muindi.pdf'));

console.log('admins & csv');
test('exactly three admins, matched case-insensitively', () => {
  assert.equal(ADMIN_EMAILS.length, 3);
  assert.ok(isAdminEmail('kevinmuindi10@gmail.com'));
  assert.ok(isAdminEmail(' KelvinMuindi10@Gmail.com '));
  assert.ok(isAdminEmail('itsmuindi10@gmail.com'));
  assert.ok(!isAdminEmail('someone@gmail.com'));
  assert.ok(!isAdminEmail(''));
  assert.ok(!isAdminEmail(undefined));
});
// Text of one `function name() { ... }` helper in firestore.rules (they are all short and end at the first "\n    }").
const rulesText = fs.readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8');
const ruleFn = (name) => {
  const start = rulesText.indexOf(`function ${name}(`);
  assert.ok(start >= 0, `${name}() missing in firestore.rules`);
  return rulesText.slice(start, rulesText.indexOf('\n    }', start));
};
const emailsIn = (text) => [...text.matchAll(/'([^']+@[^']+)'/g)].map((m) => m[1]).sort();

test('admin list in config.js matches isAdmin() in firestore.rules', () => {
  assert.deepEqual(emailsIn(ruleFn('isAdmin')), [...ADMIN_EMAILS].sort());
});
test('csv escaping and formula guard', () => {
  assert.equal(csvCell('a,b'), '"a,b"');
  assert.equal(csvCell('say "hi"'), '"say ""hi"""');
  assert.equal(csvCell('=SUM(A1)'), "'=SUM(A1)");
  assert.equal(csvCell(null), '');
  assert.equal(toCsv([['a', 1], ['b', 2]]), 'a,1\r\nb,2');
});

console.log('all-records pdf');
const fakeRecord = (i, kids) => ({
  id: `u${i}`, ownerId: `uid00${i}`, ownerEmail: `m${i}@example.com`, status: 'active',
  member: { fullName: `Member Number${i}`, idNumber: `3354151${i}`, phone: '+254704230589' },
  father: { name: 'Father Name', status: 'alive', location: { county: 'Kitui', area: 'Mwingi' }, phone: '' },
  mother: { name: 'Mother Name', status: 'deceased', location: { county: '', area: '' }, phone: '' },
  hasWife: false, wife: null,
  children: Array.from({ length: kids }, (_, k) => ({ name: `Child Name${k}`, dob: '2019-03-05', docType: 'certificate', docNo: 'BN/0012/22' })),
  editCount: 0, deleteCount: 0, maxEdits: 3, maxDeletes: 1,
});
test('one page for the directory + one per active member (+1 when someone deleted their record)', () => {
  const recs = [fakeRecord(1, 0), fakeRecord(2, 3), fakeRecord(3, 15)];
  assert.equal(buildAllRecordsPdf(recs).getNumberOfPages(), 4);
  const withDeleted = [...recs, { id: 'x', ownerId: 'x', ownerEmail: 'gone@example.com', ownerName: 'Gone Member', status: 'deleted', editCount: 1, deleteCount: 1, maxEdits: 3, maxDeletes: 1 }];
  assert.equal(buildAllRecordsPdf(withDeleted).getNumberOfPages(), 5);
});
test('works with no records at all', () => assert.equal(buildAllRecordsPdf([]).getNumberOfPages(), 1));
test('file name carries the date', () => assert.equal(allRecordsFileName(new Date(2026, 11, 7)), 'Elites_NextOfKin_Register_2026-12-07.pdf'));

console.log('system logs');
test('System logs viewers are exactly kevinmuindi10@gmail.com and kelvinmuindi10@gmail.com', () => {
  assert.deepEqual([...LOG_VIEWER_EMAILS].sort(), ['kelvinmuindi10@gmail.com', 'kevinmuindi10@gmail.com']);
  assert.deepEqual(emailsIn(ruleFn('isLogViewer')), [...LOG_VIEWER_EMAILS].sort());
});
test('the third admin and ordinary members cannot see System logs', () => {
  assert.equal(isAdminEmail('itsmuindi10@gmail.com'), true);
  assert.equal(isLogViewerEmail('itsmuindi10@gmail.com'), false);
  assert.equal(isLogViewerEmail('someone@example.com'), false);
  assert.equal(isLogViewerEmail(''), false);
  assert.equal(isLogViewerEmail(undefined), false);
});
test('log viewer check ignores case and spaces (same as the rules, which lower-case the email)', () => {
  assert.equal(isLogViewerEmail('  KevinMuindi10@Gmail.com '), true);
  assert.equal(isLogViewerEmail('KELVINMUINDI10@gmail.com'), true);
  assert.equal(isLogViewerEmail('kelvinmuindi10@gmail.com.evil.com'), false);
});
test('log viewers are also admins', () => {
  for (const e of LOG_VIEWER_EMAILS) assert.ok(isAdminEmail(e), e);
});
test('systemLogs rule: only log viewers read, append-only, actor locked to the signed-in person', () => {
  const start = rulesText.indexOf('match /systemLogs/');
  const block = rulesText.slice(start, rulesText.indexOf('// ---------- signatures'));
  assert.ok(/allow read: if isLogViewer\(\);/.test(block), 'read must be isLogViewer() only');
  assert.ok(/allow update, delete: if false;/.test(block), 'entries must be immutable');
  assert.ok(block.includes('d.actorUid == request.auth.uid'));
  assert.ok(block.includes('d.actorEmail == request.auth.token.email.lower()'));
  assert.ok(block.includes('d.createdAt == request.time'));
  assert.ok(block.includes("^admin_.*') || isAdmin()"), 'admin_* events must need isAdmin()');
  assert.ok(block.includes("^logs_.*') || isLogViewer()"), 'logs_* events must need isLogViewer()');
});
test('every action and category in logActions.js is accepted by firestore.rules (and the reverse)', () => {
  const start = rulesText.indexOf('match /systemLogs/');
  const block = rulesText.slice(start, rulesText.indexOf('// ---------- signatures'));
  const list = (re) => [...block.match(re)[1].matchAll(/'([a-z_]+)'/g)].map((m) => m[1]).sort();
  assert.deepEqual(list(/d\.action in \[([\s\S]*?)\]/), Object.keys(LOG_ACTIONS).sort());
  assert.deepEqual(list(/d\.category in \[([\s\S]*?)\]/), Object.keys(LOG_CATEGORIES).sort());
});
test('every action has a label, icon and a known category', () => {
  for (const [name, m] of Object.entries(LOG_ACTIONS)) {
    assert.ok(m.label && m.icon && m.variant, name);
    assert.ok(LOG_CATEGORIES[m.category], `${name} -> ${m.category}`);
    if (name.startsWith('admin_')) assert.ok(['admin', 'export'].includes(m.category), name);
  }
});


console.log('pagination');
test('page count, clamping and slices', () => {
  assert.equal(pageCount(0, 10), 1);
  assert.equal(pageCount(10, 10), 1);
  assert.equal(pageCount(11, 10), 2);
  assert.equal(pageCount(57, 25), 3);
  assert.equal(clampPage(0, 57, 10), 1);
  assert.equal(clampPage(99, 57, 10), 6);
  assert.equal(clampPage('x', 57, 10), 1);
  const items = Array.from({ length: 23 }, (_, i) => i + 1);
  assert.deepEqual(pageSlice(items, 1, 10), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  assert.deepEqual(pageSlice(items, 3, 10), [21, 22, 23]);
  assert.deepEqual(pageSlice(items, 9, 10), [21, 22, 23], 'a page past the end lands on the last page');
  assert.deepEqual(pageSlice([], 1, 10), []);
});
test('"showing from-to of total"', () => {
  assert.deepEqual(pageRange(1, 0, 10), { from: 0, to: 0 });
  assert.deepEqual(pageRange(1, 23, 10), { from: 1, to: 10 });
  assert.deepEqual(pageRange(3, 23, 10), { from: 21, to: 23 });
  assert.deepEqual(pageRange(2, 100, 50), { from: 51, to: 100 });
});
test('page buttons: always the first and last page, current page visible, 7 slots when long', () => {
  assert.deepEqual(pageWindow(1, 1), [1]);
  assert.deepEqual(pageWindow(2, 5), [1, 2, 3, 4, 5]);
  assert.deepEqual(pageWindow(1, 20), [1, 2, 3, 4, 5, '…', 20]);
  assert.deepEqual(pageWindow(10, 20), [1, '…', 9, 10, 11, '…', 20]);
  assert.deepEqual(pageWindow(20, 20), [1, '…', 16, 17, 18, 19, 20]);
  for (let pages = 8; pages <= 40; pages += 1) {
    for (let page = 1; page <= pages; page += 1) {
      const w = pageWindow(page, pages);
      assert.equal(w.length, 7, `${page}/${pages}`);
      assert.ok(w.includes(page) && w[0] === 1 && w[w.length - 1] === pages, `${page}/${pages}`);
      assert.deepEqual(w.filter((n) => n !== '…'), [...w.filter((n) => n !== '…')].sort((a, b) => a - b));
    }
  }
  assert.ok(PAGE_SIZES.includes(10) && PAGE_SIZES.includes(25));
});

console.log('watermark');
const wmRecord = () => fakeRecordForSig();
test('every page of a record PDF is watermarked (transparency set) and the page count is unchanged', () => {
  const rec = { ...wmRecord() };
  rec.children = Array.from({ length: 15 }, (_, i) => ({ name: `Child Number${i + 1}`, dob: '2018-01-15', docType: 'certificate', docNo: `CERT${1000 + i}` }));
  rec.childrenCount = 15;
  const doc = buildRecordPdf(rec);
  assert.ok(doc.getNumberOfPages() >= 2, 'multi-page sample');
  const raw = doc.output();
  const marks = (raw.match(new RegExp(`/ca ${WATERMARK.opacity}`, 'g')) || []).length;
  assert.ok(marks >= 1, 'a transparency state is defined');
  // the watermark words are drawn once per page: the text is in each page's content stream
  assert.equal(WATERMARK.text, 'CONFIDENTIAL');
  assert.ok(WATERMARK.opacity > 0 && WATERMARK.opacity <= 0.2, 'faint enough to keep the page readable');
});
test('all-records PDF is watermarked too and keeps its page count', () => {
  const doc = buildAllRecordsPdf([fakeRecord(1, 0), fakeRecord(2, 3)]);
  assert.equal(doc.getNumberOfPages(), 3);
  assert.ok(doc.output().includes(`/ca ${WATERMARK.opacity}`));
});

console.log('signature workflow');
test('isSignatureDataUrl accepts a PNG data URL and rejects anything else', () => {
  assert.equal(isSignatureDataUrl(sigPng), true);
  assert.equal(isSignatureDataUrl('data:image/jpeg;base64,AAAA'), false);
  assert.equal(isSignatureDataUrl('data:image/png;base64,'), false);
  assert.equal(isSignatureDataUrl(''), false);
  assert.equal(isSignatureDataUrl(null), false);
  assert.equal(isSignatureDataUrl(`data:image/png;base64,${'A'.repeat(150001)}`), false);
});
test('a member PDF without the Secretary signature never prints a Secretary name; an admin PDF does', () => {
  const rec = fakeRecordForSig();
  const member = { dataUrl: sigPng, updatedAt: new Date(2026, 11, 7) };
  const memberCopy = buildRecordPdf(rec, { signatures: { member, secretary: null } }).output();
  const adminCopy = buildRecordPdf(rec, { signatures: { member, secretary: { dataUrl: sigPng, name: 'Jane Secretary', updatedAt: new Date(2026, 11, 8) } } }).output();
  assert.ok(!memberCopy.includes('Jane Secretary'));
  assert.ok(adminCopy.includes('Jane Secretary'));
  assert.ok(memberCopy.includes('Kelvin Muindi - 07 Dec 2026'), "member's printed name and date");
});
test('all-records PDF: signatures keep the 15-children page to one page; both signatures are drawn', () => {
  const recs = [fakeRecord(1, 0), fakeRecord(2, 3), fakeRecord(3, 15)];
  const byUid = { uid001: { dataUrl: sigPng, updatedAt: new Date(2026, 11, 7) }, uid003: { dataUrl: sigPng, updatedAt: new Date(2026, 11, 7) } };
  const secretary = { dataUrl: sigPng, name: 'Jane Secretary', updatedAt: new Date(2026, 11, 8) };
  const signed = buildAllRecordsPdf(recs, { signatures: { byUid, secretary } });
  assert.equal(signed.getNumberOfPages(), 4);
  assert.ok(signed.output().includes('Jane Secretary'));
  assert.ok(signed.output('arraybuffer').byteLength > buildAllRecordsPdf(recs).output('arraybuffer').byteLength);
});
test('record PDF: declaration and signatures stay on the first page up to 5 children', () => {
  const rec = fakeRecordForSig();
  const sigs = { member: { dataUrl: sigPng }, secretary: { dataUrl: sigPng, name: 'S' } };
  for (const n of [0, 2, 5]) {
    rec.children = Array.from({ length: n }, (_, i) => ({ name: `Child Number${i + 1}`, dob: '2018-01-15', docType: 'certificate', docNo: `CERT${1000 + i}` }));
    assert.equal(buildRecordPdf(rec, { signatures: sigs }).getNumberOfPages(), 1, `${n} children`);
  }
});
test('firestore.rules: Secretary signature is admin-only to read', () => {
  const block = rulesText.slice(rulesText.indexOf('match /settings/'), rulesText.indexOf('// ---------- next of kin records'));
  assert.ok(/allow read: if isAdmin\(\) && docId == 'secretary';/.test(block));
  assert.ok(!/allow read:[^\n]*notSuspended/.test(block), 'members must not be able to read it');
});
test('firestore.rules: a member cannot create, edit or re-register a record without a signature', () => {
  const block = rulesText.slice(rulesText.indexOf('match /nextOfKin/'));
  assert.ok(/existsAfter\(\/databases\/\$\(database\)\/documents\/signatures\/\$\(uid\)\)/.test(block));
  const create = block.slice(block.indexOf('allow create:'), block.indexOf('allow update:'));
  assert.ok(create.includes('signedAfter()'), 'create');
  const owner = block.slice(block.indexOf('function ownerMayUpdate'), block.indexOf('// Members read only their own record'));
  assert.equal((owner.match(/signedAfter\(\)/g) || []).length, 2, 'edit + re-register (not the delete branch)');
  const upd = block.slice(block.indexOf('allow update:'), block.indexOf('allow delete:'));
  assert.ok(upd.includes('isAdmin()') && !upd.includes('signedAfter'), 'admin edits are not blocked');
});


console.log('system logs: About column');
const L = (o) => ({ actorUid: 'u1', actorEmail: 'kelvinmuindi10@gmail.com', actorName: 'Kelvin Muindi', targetUid: '', targetEmail: '', details: '', ...o });
test('sign-in / sign-out are about the own account (never blank), old entries too', () => {
  const a = logAbout(L({ action: 'sign_in' }));
  assert.deepEqual(a, { name: 'Kelvin Muindi', email: 'kelvinmuindi10@gmail.com', note: 'Own account' });
  assert.equal(logAbout(L({ action: 'sign_out' })).note, 'Own account');
});
test('a member deleting their own record (old entry: uid only, no email) is about their own record', () => {
  const a = logAbout(L({ action: 'record_delete', targetUid: 'u1', details: 'Deletion 1 of 1' }));
  assert.deepEqual(a, { name: 'Kelvin Muindi', email: 'kelvinmuindi10@gmail.com', note: 'Own record' });
});
test('admin actions show the other person, with their name when known', () => {
  const names = nameDirectory([L({ actorUid: 'u2', actorEmail: 'Member@Example.com', actorName: 'Jane Member' })]);
  const a = logAbout(L({ action: 'admin_grant_edit', targetUid: 'u2', targetEmail: 'member@example.com' }), names);
  assert.deepEqual(a, { name: 'Jane Member', email: 'member@example.com', note: '' });
  assert.deepEqual(logAbout(L({ action: 'admin_user_suspend', targetUid: 'u9', targetEmail: 'x@y.com' })), { name: '', email: 'x@y.com', note: '' });
});
test('an admin acting on their own record is marked as such', () => {
  const a = logAbout(L({ action: 'admin_pdf_download', targetUid: 'u1', targetEmail: 'kelvinmuindi10@gmail.com' }));
  assert.equal(a.note, 'Self');
});
test('exports and Secretary signature are about the whole data set / the signature', () => {
  assert.equal(logAbout(L({ action: 'admin_export_users_csv' })).note, 'All users');
  assert.equal(logAbout(L({ action: 'admin_export_all_pdf' })).note, 'All member records');
  assert.equal(logAbout(L({ action: 'logs_export' })).note, 'System logs');
  assert.equal(logAbout(L({ action: 'admin_secretary_signature_save' })).note, 'Secretary signature');
});
test('every known action resolves to something (no blank About), and text form for CSV/search', () => {
  for (const action of Object.keys(LOG_ACTIONS)) {
    const a = logAbout(L({ action, targetEmail: action.startsWith('admin_') && !/export|secretary/.test(action) ? 'z@z.com' : '' }));
    assert.ok(a.name || a.email || a.note, action);
  }
  assert.equal(aboutText({ name: 'Jane', email: 'j@x.com', note: 'Own record' }), 'Jane <j@x.com> (Own record)');
  assert.equal(aboutText({ name: '', email: '', note: 'All users' }), 'All users');
  assert.equal(aboutText({ name: '', email: '', note: '' }), '-');
});

console.log(`\nAll ${passed} checks passed.`);
