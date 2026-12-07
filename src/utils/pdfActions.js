import { loadLogoDataUrl } from './logo';
import { allRecordsFileName, recordFileName } from './format';
import { getAllMemberSignatures, getMemberSignature, getSecretarySignature } from '../services/signatures';
import { logEvent } from '../services/logs';
import { auth } from '../firebase';

// jsPDF is large, so it is only downloaded when someone previews or downloads a PDF.
// Signatures are optional: if they cannot be read (no signature yet, offline, rules not published) the PDF
// is still produced, with blank signature lines.
const optional = (promise) => promise.catch(() => null);

/**
 * Who attaches which signature:
 *  - the MEMBER signs on the registration form, so their signature is on every copy of their PDF;
 *  - the SECRETARY's signature is attached only to PDFs that an admin generates (`admin: true`, used by the admin pages).
 *    A member's own PDF keeps a blank Secretary line, and firestore.rules stops members from reading that signature at all.
 */
async function build(record, { admin = false } = {}) {
  const [{ buildRecordPdf }, logoDataUrl, member, secretary] = await Promise.all([
    import('./pdf'),
    loadLogoDataUrl(),
    optional(getMemberSignature(record.ownerId)),
    admin ? optional(getSecretarySignature()) : Promise.resolve(null),
  ]);
  return buildRecordPdf(record, { logoDataUrl, signatures: { member, secretary } });
}

export async function makePdfBlob(record, opts) {
  return (await build(record, opts)).output('blob');
}

export async function downloadRecordPdf(record, opts) {
  (await build(record, opts)).save(recordFileName(record));
  // Own PDF -> member event; someone else's PDF -> admin event (the rules only accept that from admins).
  if (record.ownerId && record.ownerId === auth?.currentUser?.uid) logEvent('pdf_download', { targetUid: record.ownerId });
  else logEvent('admin_pdf_download', { targetUid: record.ownerId || record.id || '', targetEmail: record.ownerEmail || '' });
}

// ---- Admin: one PDF with every member's data (members' signatures + the Secretary's) ----
async function buildAll(records) {
  const [{ buildAllRecordsPdf }, logoDataUrl, byUid, secretary] = await Promise.all([
    import('./pdfAll'),
    loadLogoDataUrl(),
    optional(getAllMemberSignatures()),
    optional(getSecretarySignature()),
  ]);
  return buildAllRecordsPdf(records, { logoDataUrl, signatures: { byUid: byUid || {}, secretary } });
}

export async function makeAllRecordsPdfBlob(records) {
  return (await buildAll(records)).output('blob');
}

export async function downloadAllRecordsPdf(records, fileName) {
  (await buildAll(records)).save(fileName);
  logEvent('admin_export_all_pdf', { details: `${records.filter((r) => r.status === 'active').length} active records` });
}

export { allRecordsFileName };
