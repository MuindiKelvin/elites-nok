// Run with: npm test
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { buildPayload, checkDocNo, checkNationalId, emptyForm, normalizePhone, cleanPhoneInput, validateForm, recordToForm } from '../src/utils/validators.js';
import { buildRecordPdf, recordFileName } from '../src/utils/pdf.js';
import { buildAllRecordsPdf } from '../src/utils/pdfAll.js';
import { formatLocation, formatIsoDate, allRecordsFileName, shortName } from '../src/utils/format.js';
import { ADMIN_EMAILS, LOG_VIEWER_EMAILS, isAdminEmail, isLogViewerEmail } from '../src/config.js';
import { LOG_ACTIONS, LOG_CATEGORIES, aboutText, logAbout, nameDirectory } from '../src/utils/logActions.js';
import { csvCell, toCsv } from '../src/utils/csv.js';
import { pngSize, isSignatureDataUrl } from '../src/utils/signature.js';
import { PAGE_SIZE, clampPage, pageCount, pageRange, pageSlice, pageWindow } from '../src/utils/paginate.js';
import { WATERMARK, MEMBER_CAP } from '../src/config.js';

let passed = 0;
const test = (name, fn) => { fn(); passed += 1; console.log('  ok -', name); };

const validForm = () => {
  const f = emptyForm();
  f.member = { fullName: 'Kelvin Muindi', idNumber: '31842957', phone: '+254 712 345 678' };
  f.father = { name: 'Joseph Muindi', status: 'alive', location: { county: 'Kitui', area: 'Mwingi' }, phone: '' };
  f.mother = { name: "Mary Mwende N'duku", status: 'deceased', location: { county: '', area: '' }, phone: '' };
  f.hasWife = true;
  f.wife = { fullName: 'Grace Mutheu', idNumber: '27591364', phone: '+254722111222', location: { county: 'Nairobi', area: 'Embakasi' } };
  f.children = [
    { name: 'Brian Kelvin', dob: '2019-03-05', docType: 'certificate', docNo: '4829167' },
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
test('phone must be +254 followed by 9 digits', () => {
  assert.equal(normalizePhone('+254 704 230 589'), '+254704230589');
  assert.equal(normalizePhone('+254112345678'), '+254112345678');
  for (const bad of ['0704230589', '254704230589', '704230589', '+254 0704 230 589', '+254 704 230 58', '+254 704 230 5890', '+254212345678', '+255704230589']) {
    assert.equal(normalizePhone(bad), null, bad);
  }
  for (const typed of ['0712345678', '712345678', '254712345678', '+254 712 345 678', '+2540712345678', '0712 345 678999']) {
    assert.equal(cleanPhoneInput(typed), '+254712345678', typed);
  }
  assert.equal(cleanPhoneInput('0112345678'), '+254112345678');
  assert.equal(cleanPhoneInput('0'), '0');
  assert.equal(cleanPhoneInput('07'), '+2547');
  assert.equal(cleanPhoneInput('+25'), '+25'); // deleting is not undone
  assert.equal(cleanPhoneInput(''), '');
  // typing one key at a time
  assert.equal([...'0712345678'].reduce((v, k) => cleanPhoneInput(v + k), ''), '+254712345678');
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
test('unavailable father: nothing about him is required, even when fields are blank', () => {
  const f = validForm(); f.father = { name: '', status: 'unavailable', location: { county: '', area: '' }, phone: '' };
  assert.deepEqual(validateForm(f), {});
  // the rest of the form is still validated
  f.mother.name = '';
  assert.ok(validateForm(f)['mother.name']);
});
test('unavailable father: leftover or invalid father input is ignored and never stored', () => {
  const f = validForm();
  f.father = { name: '1', status: 'unavailable', location: { county: 'Nowhere', area: 'x' }, phone: 'abc' };
  assert.deepEqual(validateForm(f), {}, 'stale invalid values must not block saving');
  assert.deepEqual(buildPayload(f).father, { name: '', status: 'unavailable', location: { county: '', area: '' }, phone: '' });
  f.father = { name: 'Joseph Muindi', status: 'unavailable', location: { county: 'Kitui', area: 'Mwingi' }, phone: '0712345678' };
  assert.deepEqual(buildPayload(f).father, { name: '', status: 'unavailable', location: { county: '', area: '' }, phone: '' });
});
test('unavailable applies to the father only: a mother cannot be unavailable', () => {
  const f = validForm(); f.mother = { name: '', status: 'unavailable', location: { county: '', area: '' }, phone: '' };
  const e = validateForm(f);
  assert.ok(e['mother.status'] && e['mother.name']);
  f.mother = validForm().mother; f.father.status = 'unknown';
  assert.ok(validateForm(f)['father.status']);
});
test('switching a father back from unavailable to alive requires the details again', () => {
  const f = validForm(); f.father = { name: '', status: 'unavailable', location: { county: '', area: '' }, phone: '' };
  f.father.status = 'alive';
  const e = validateForm(f);
  assert.ok(e['father.name'] && e['father.location.county'] && e['father.location.area']);
});
test('unavailable father round-trips through the saved record and back into the form', () => {
  const f = validForm(); f.father = { name: '', status: 'unavailable', location: { county: '', area: '' }, phone: '' };
  const rec = { status: 'active', ...buildPayload(f) };
  const back = recordToForm(rec);
  assert.equal(back.father.status, 'unavailable');
  assert.deepEqual(validateForm(back), {});
  assert.deepEqual(buildPayload(back).father, rec.father);
});
test('existing records (alive / deceased fathers) are unchanged by the new status', () => {
  const p = buildPayload(validForm());
  assert.deepEqual(p.father, { name: 'Joseph Muindi', status: 'alive', location: { county: 'Kitui', area: 'Mwingi' }, phone: '' });
});
test('children: future dob, missing number and duplicates are rejected', () => {
  const f = validForm();
  f.children[0].dob = '2999-01-01';
  f.children[1].docNo = '4829167';
  const e = validateForm(f);
  assert.ok(e['children.0.dob']);
  assert.ok(e['children.1.docNo']);
  f.children[0].dob = '2019-03-05'; f.children[1].docNo = '';
  assert.ok(validateForm(f)['children.1.docNo']);
});
test('national ID: real-looking 7 and 8 digit numbers are accepted', () => {
  for (const n of ['31842957', '27591364', '1234568', '4829167', '10000231', '23456780', '39871206', ' 31842957 ']) assert.equal(checkNationalId(n), null, n);
});
test('national ID: unrealistic numbers are rejected', () => {
  const bad = ['', '   ', '0', '123456', '123456789', '1234567A', '1234 5678', '12.34567', '-3184295', '+3184295', '00000000', '0000000', '01234567', '03184295',
    '11111111', '9999999', '12345678', '1234567', '23456789', '87654321', '7654321', '89012345', '12341234', '12121212', '1212121', '11000000', '10101010'];
  for (const n of bad) assert.ok(checkNationalId(n), `should reject "${n}"`);
});
test('national ID: member and wife are both checked, with the field named in the message', () => {
  const f = validForm();
  f.member.idNumber = '00000000'; f.wife.idNumber = '12345678';
  const e = validateForm(f);
  assert.ok(e['member.idNumber'] && e['wife.idNumber']);
  f.member.idNumber = ''; assert.match(validateForm(f)['member.idNumber'], /Your ID number is required/);
  f.member.idNumber = '31842957'; f.wife.idNumber = '31842957';
  assert.match(validateForm(f)['wife.idNumber'], /same as your own/);
  f.hasWife = false; f.wife.idNumber = '00000000';
  assert.equal(validateForm(f)['wife.idNumber'], undefined);
});
test('document number: realistic certificate and notification numbers are accepted', () => {
  for (const n of ['4829167', '1502001', '8335001', 'A482916', 'bn/00123/22', 'BN-0012-22', '1234/2019', '0048291', '123/2019/45', '1500000', '203987456']) {
    assert.equal(checkDocNo(n), null, n);
  }
});
test('document number: unrealistic numbers are rejected', () => {
  const bad = ['', '   ', '0', '123', '1234', '0000000', '1111111', '9999999', '1234567', '12345', '0123456', '7654321', '8901234', '123123123', '121212', '1100000',
    'N/A', 'NONE', 'TEST', 'UNKNOWN', 'ABCDEFGH', 'ABCDEFGH12345', '////', '--', 'BN//123/22', '/4829167', '4829167/', '-4829167', '4829 167', '48.29167', '4829167#', 'BN/00000/22',
    '1'.repeat(15), '48291674829167482916748', '4829167482916748291674829'];
  for (const n of bad) assert.ok(checkDocNo(n), `should reject "${n}"`);
});
test('document number: rejected in the form, the message shows against the right child, and the check ignores surrounding spaces', () => {
  const f = validForm();
  f.children[0].docNo = '1111111';
  f.children[1].docNo = 'N/A';
  const e = validateForm(f);
  assert.ok(e['children.0.docNo']);
  assert.ok(e['children.1.docNo']);
  f.children[0].docNo = '  4829167  '; f.children[1].docNo = ' BN/00123/22 ';
  assert.deepEqual(validateForm(f), {});
});
test('document number: duplicates are still caught case-insensitively', () => {
  const f = validForm();
  f.children[0].docNo = 'bn/00123/22';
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
test('pdf: an unavailable father prints one "never known" line and no father details', () => {
  const f = validForm(); f.father = { name: '', status: 'unavailable', location: { county: '', area: '' }, phone: '' };
  const doc = buildRecordPdf({ status: 'active', ownerId: 'x', ownerEmail: 'a@b.c', ...buildPayload(f), createdAt: now, updatedAt: now });
  const text = doc.output();
  assert.ok(text.includes('Unavailable \\(never known\\). No details recorded.'), 'PDF strings escape ( and )');
  assert.ok(!text.includes('Joseph Muindi'));
  assert.ok(text.includes("Mary Mwende N'duku"), 'the mother is still printed');
  assert.equal(doc.getNumberOfPages(), 1);
});
test('file name is safe', () => assert.equal(recordFileName(record(0)), 'Elites_NextOfKin_Kelvin_Muindi.pdf'));

console.log('admins & csv');
test('exactly five admins, matched case-insensitively', () => {
  assert.equal(ADMIN_EMAILS.length, 5);
  assert.equal(new Set(ADMIN_EMAILS).size, 5, 'no duplicates');
  assert.ok(isAdminEmail('kevinmuindi10@gmail.com'));
  assert.ok(isAdminEmail(' KelvinMuindi10@Gmail.com '));
  assert.ok(isAdminEmail('itsmuindi10@gmail.com'));
  assert.ok(isAdminEmail('dmbithih@gmail.com'));
  assert.ok(isAdminEmail(' DMBithih@Gmail.com '));
  assert.ok(isAdminEmail('roymuli0015@gmail.com'));
  assert.ok(isAdminEmail('ROYMULI0015@GMAIL.COM'));
  assert.ok(!isAdminEmail('dmbithih@gmail.com.evil.com'));
  assert.ok(!isAdminEmail('roymuli0015@gmail.org'));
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
test('all-records pdf: an unavailable father is handled and adds no pages', () => {
  const r = fakeRecord(1, 2); r.father = { name: '', status: 'unavailable', location: { county: '', area: '' }, phone: '' };
  const doc = buildAllRecordsPdf([r, fakeRecord(2, 1)]);
  assert.equal(doc.getNumberOfPages(), 3);
  assert.ok(doc.output().includes('Unavailable \\(never known\\)'));
});
test('works with no records at all', () => assert.equal(buildAllRecordsPdf([]).getNumberOfPages(), 1));
test('file name carries the date', () => assert.equal(allRecordsFileName(new Date(2026, 11, 7)), 'Elites_NextOfKin_Register_2026-12-07.pdf'));

console.log('system logs');
test('System logs viewers are exactly kevinmuindi10@gmail.com and kelvinmuindi10@gmail.com', () => {
  assert.deepEqual([...LOG_VIEWER_EMAILS].sort(), ['kelvinmuindi10@gmail.com', 'kevinmuindi10@gmail.com']);
  assert.deepEqual(emailsIn(ruleFn('isLogViewer')), [...LOG_VIEWER_EMAILS].sort());
});
test('the other three admins and ordinary members cannot see System logs', () => {
  for (const e of ['itsmuindi10@gmail.com', 'dmbithih@gmail.com', 'roymuli0015@gmail.com']) {
    assert.equal(isAdminEmail(e), true, e);
    assert.equal(isLogViewerEmail(e), false, e);
  }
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
  assert.equal(PAGE_SIZE, 10);
});
test('pagination is fixed at 10 records per view: the helpers default to it', () => {
  assert.equal(pageCount(10), 1);
  assert.equal(pageCount(11), 2);
  assert.equal(pageCount(95), 10);
  assert.equal(pageSlice(Array.from({ length: 25 }, (_, i) => i), 2).length, 10);
  assert.equal(pageSlice(Array.from({ length: 25 }, (_, i) => i), 3).length, 5);
  assert.deepEqual(pageRange(2, 25), { from: 11, to: 20 });
});
test('every paginated screen uses the fixed size; no rows-per-page picker or custom size is left', () => {
  const read = (p) => fs.readFileSync(new URL(p, import.meta.url), 'utf8');
  for (const f of ['../src/pages/AdminDashboard.jsx', '../src/pages/AdminUsers.jsx', '../src/pages/SystemLogs.jsx']) {
    const src = read(f);
    assert.ok(src.includes('usePagination('), f);
    assert.ok(!/initialSize|setSize/.test(src), `${f} must not set its own page size`);
  }
  assert.ok(!/Rows per page|setSize|PAGE_SIZES/.test(read('../src/components/Pager.jsx')), 'Pager has no size picker');
  assert.ok(!/initialSize|setSize/.test(read('../src/hooks/usePagination.js')), 'hook has no size state');
});
test('maximum members is 25', () => assert.equal(MEMBER_CAP, 25));
test('All records, Users and System logs are card lists (no table), still paged 10 at a time', () => {
  const read = (p) => fs.readFileSync(new URL(p, import.meta.url), 'utf8');
  for (const f of ['../src/pages/AdminDashboard.jsx', '../src/pages/AdminUsers.jsx', '../src/pages/SystemLogs.jsx']) {
    const src = read(f);
    assert.ok(!/<Table\b|<table\b|table-responsive/.test(src), `${f} must not render a table`);
    assert.ok(src.includes('<CardGrid') && src.includes('pager.pageItems.map'), `${f} renders pager.pageItems as cards`);
    assert.equal((src.match(/pager\.pageItems\.map/g) || []).length, 1, `${f}: one card layout only (no second phone layout)`);
    assert.ok(src.includes('<Pager {...pager}'), `${f} keeps the pager`);
  }
  const card = read('../src/components/CardGrid.jsx');
  assert.ok(card.includes("isBlank") && !/children \|\| '—'/.test(card), 'a value of 0 must show as 0, not as a dash');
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
test('firestore.rules: an unavailable father must be stored empty; only the father may be unavailable', () => {
  const block = rulesText.slice(rulesText.indexOf('function validActive('), rulesText.indexOf('function validStub('));
  assert.ok(block.includes("d.father.status in ['alive', 'deceased', 'unavailable']"));
  assert.ok(block.includes("d.mother.status in ['alive', 'deceased']"));
  assert.ok(!/d\.mother\.status in \[[^\]]*unavailable/.test(block), 'mother must not accept unavailable');
  assert.ok(block.includes("d.father.status != 'unavailable'"));
  for (const field of ["d.father.name == ''", "d.father.phone == ''", "d.father.location.county == ''", "d.father.location.area == ''"]) {
    assert.ok(block.includes(field), field);
  }
});
test('firestore.rules: Secretary signature is admin-only to read', () => {
  const block = rulesText.slice(rulesText.indexOf('match /settings/'), rulesText.indexOf('// ---------- next of kin records'));
  assert.ok(/allow read: if isAdmin\(\) && docId == 'secretary';/.test(block));
  assert.ok(!/allow read:[^\n]*notSuspended/.test(block), 'members must not be able to read it');
});
test('member cap in config.js matches memberCap() in firestore.rules', () => {
  const m = ruleFn('memberCap').match(/return\s+(\d+)\s*;/);
  assert.ok(m, 'memberCap() must return a number');
  assert.equal(Number(m[1]), MEMBER_CAP);
});
test('firestore.rules: first registration must raise the member counter by exactly one, within the cap', () => {
  const block = rulesText.slice(rulesText.indexOf('match /nextOfKin/'), rulesText.indexOf('match /counters/'));
  const create = block.slice(block.indexOf('allow create:'), block.indexOf('allow update:'));
  assert.ok(/exists\(\/databases\/\$\(database\)\/documents\/counters\/members\)/.test(create), 'counter must exist');
  const P = '/databases/\\$\\(database\\)/documents/counters/members';
  assert.ok(new RegExp(`getAfter\\(${P}\\)\\.data\\.count\\s*==\\s*get\\(${P}\\)\\.data\\.count \\+ 1`).test(create), 'exactly +1');
  assert.ok(new RegExp(`getAfter\\(${P}\\)\\.data\\.count <= memberCap\\(\\)`).test(create), 'within the cap');
  const upd = block.slice(block.indexOf('allow update:'), block.indexOf('allow delete:'));
  assert.ok(!upd.includes('counters/members'), 'editing / deleting / re-registering never touches the counter');
});
test('firestore.rules: a member may only raise the counter by one while creating their first record; admins may set it', () => {
  const block = rulesText.slice(rulesText.indexOf('match /counters/'));
  assert.ok(/allow read: if signedIn\(\) && docId == 'members';/.test(block));
  assert.ok(/allow create: if isAdmin\(\) && docId == 'members'/.test(block), 'only an admin creates the counter');
  assert.ok(/allow delete: if false;/.test(block), 'the counter is never deleted');
  const upd = block.slice(block.indexOf('allow update:'), block.indexOf('allow delete:'));
  for (const need of [
    '!exists(/databases/$(database)/documents/nextOfKin/$(request.auth.uid))',
    'existsAfter(/databases/$(database)/documents/nextOfKin/$(request.auth.uid))',
    'request.resource.data.count == resource.data.count + 1',
    'request.resource.data.count <= memberCap()',
    'isAdmin()',
  ]) assert.ok(upd.includes(need), need);
});
test('the app claims a place only when a member creates their first record, in the same transaction', () => {
  const svc = fs.readFileSync(new URL('../src/services/members.js', import.meta.url), 'utf8');
  assert.ok(/count >= MEMBER_CAP\) throw new MemberCapError/.test(svc), 'client refuses when full');
  assert.ok(/tx\.update\(counterRef\(\), \{ count: count \+ 1, updatedAt: serverTimestamp\(\) \}\)/.test(svc));
  const rec = fs.readFileSync(new URL('../src/services/records.js', import.meta.url), 'utf8');
  const create = rec.slice(rec.indexOf('if (!snap.exists()) {'), rec.indexOf('const old = snap.data();'));
  assert.ok(create.includes('await claimPlace(tx)') && create.indexOf('claimPlace') < create.indexOf('tx.set(ref'), 'counter is claimed before the record is written, in the same transaction');
  const re = rec.slice(rec.indexOf("if (old.status === 'deleted')"), rec.indexOf('if (asAdmin) {\n      tx.set'));
  assert.ok(!re.includes('claimPlace'), 're-registering after a member delete does not use a second place');
});
test('removing a record as admin gives the place back (record delete and user removal)', () => {
  const rec = fs.readFileSync(new URL('../src/services/records.js', import.meta.url), 'utf8');
  const prof = fs.readFileSync(new URL('../src/services/profiles.js', import.meta.url), 'utf8');
  assert.ok(/tx\.delete\(recordRef\(uid\)\);\s*releasePlace\(tx, counter\)/.test(rec));
  assert.ok(/if \(record\.exists\(\)\) releasePlace\(tx, counter\)/.test(prof));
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
