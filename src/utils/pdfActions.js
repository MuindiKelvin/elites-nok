import { loadLogoDataUrl } from './logo';
import { allRecordsFileName, recordFileName } from './format';
import { getMemberSignature, getSecretarySignature } from '../services/signatures';
import { logEvent } from '../services/logs';
import { auth } from '../firebase';

// jsPDF is large, so it is only downloaded when someone previews or downloads a PDF.
// Signatures are optional: if they cannot be read (no signature yet, offline, rules not published) the PDF
// is still produced, with blank signature lines.
const optional = (promise) => promise.catch(() => null);

async function build(record) {
  const [{ buildRecordPdf }, logoDataUrl, member, secretary] = await Promise.all([
    import('./pdf'),
    loadLogoDataUrl(),
    optional(getMemberSignature(record.ownerId)),
    optional(getSecretarySignature()),
  ]);
  return buildRecordPdf(record, { logoDataUrl, signatures: { member, secretary } });
}

export async function makePdfBlob(record) {
  return (await build(record)).output('blob');
}

export async function downloadRecordPdf(record) {
  (await build(record)).save(recordFileName(record));
  // Own PDF -> member event; someone else's PDF -> admin event (the rules only accept that from admins).
  if (record.ownerId && record.ownerId === auth?.currentUser?.uid) logEvent('pdf_download', { targetUid: record.ownerId });
  else logEvent('admin_pdf_download', { targetUid: record.ownerId || record.id || '', targetEmail: record.ownerEmail || '' });
}

// ---- Admin: one PDF with every member's data ----
async function buildAll(records) {
  const [{ buildAllRecordsPdf }, logoDataUrl] = await Promise.all([import('./pdfAll'), loadLogoDataUrl()]);
  return buildAllRecordsPdf(records, { logoDataUrl });
}

export async function makeAllRecordsPdfBlob(records) {
  return (await buildAll(records)).output('blob');
}

export async function downloadAllRecordsPdf(records, fileName) {
  (await buildAll(records)).save(fileName);
  logEvent('admin_export_all_pdf', { details: `${records.filter((r) => r.status === 'active').length} active records` });
}

export { allRecordsFileName };
