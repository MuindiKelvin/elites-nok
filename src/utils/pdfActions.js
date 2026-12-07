import { loadLogoDataUrl } from './logo';
import { allRecordsFileName, recordFileName } from './format';

// jsPDF is large, so it is only downloaded when someone previews or downloads a PDF.
async function build(record) {
  const [{ buildRecordPdf }, logoDataUrl] = await Promise.all([import('./pdf'), loadLogoDataUrl()]);
  return buildRecordPdf(record, { logoDataUrl });
}

export async function makePdfBlob(record) {
  return (await build(record)).output('blob');
}

export async function downloadRecordPdf(record) {
  (await build(record)).save(recordFileName(record));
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
}

export { allRecordsFileName };
