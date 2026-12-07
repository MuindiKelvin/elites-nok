// Run with: npm test
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { buildPayload, emptyForm, normalizePhone, validateForm, recordToForm } from '../src/utils/validators.js';
import { buildRecordPdf, recordFileName } from '../src/utils/pdf.js';
import { buildAllRecordsPdf } from '../src/utils/pdfAll.js';
import { formatLocation, formatIsoDate, allRecordsFileName, shortName } from '../src/utils/format.js';
import { ADMIN_EMAILS, isAdminEmail } from '../src/config.js';
import { csvCell, toCsv } from '../src/utils/csv.js';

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
test('admin list in config.js matches firestore.rules', () => {
  const rules = fs.readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8');
  for (const e of ADMIN_EMAILS) assert.ok(rules.includes(`'${e}'`), e);
  assert.equal((rules.match(/muindi10@gmail\.com'/g) || []).length, 3);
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

console.log(`\nAll ${passed} checks passed.`);
