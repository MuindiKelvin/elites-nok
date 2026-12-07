import { jsPDF } from 'jspdf';
import { applyPlugin } from 'jspdf-autotable';

applyPlugin(jsPDF); // adds doc.autoTable() and doc.lastAutoTable (works in Vite and Node)
import { GROUP_NAME } from '../config';
import { DOC_TYPES, formatDate, formatDateTime, formatIsoDate, formatLocation, recordFileName, recordReference } from './format';
import { pngSize } from './signature';

export { recordFileName };

const TEAL = [14, 107, 104];
const INK = [33, 37, 41];
const SAND = [236, 227, 222]; // same colour as the logo background so it blends into the header
const PALE = [244, 246, 245];

// jsPDF's built-in fonts are WinAnsi only; swap typographic quotes/dashes for safe equivalents.
const clean = (s) =>
  String(s ?? '')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-');

const cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : '—');

/**
 * Builds the PDF for one active record. Returns a jsPDF document.
 * @param {object} record  Firestore record (status 'active')
 * @param {{logoDataUrl?: string, signatures?: {member?: object, secretary?: object}}} opts
 *   signatures.member    { dataUrl, updatedAt }        placed on the "Member signature" line
 *   signatures.secretary { dataUrl, name, updatedAt }  placed on the "Secretary signature" line
 *   A line without a signature stays blank so the page can still be printed and signed by hand.
 */
export function buildRecordPdf(record, { logoDataUrl, signatures = {} } = {}) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const M = 14;
  const uid = record.ownerId || '';

  // ---------- Header ----------
  doc.setFillColor(...SAND);
  doc.rect(0, 0, W, 40, 'F');
  if (logoDataUrl) doc.addImage(logoDataUrl, 'PNG', M - 2, 5, 30, 30);
  doc.setTextColor(...INK);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.text(GROUP_NAME, M + 34, 18);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(11.5);
  doc.text('Next of kin registration record', M + 34, 25);
  doc.setFontSize(8.5);
  doc.text(`Reference: ${recordReference(uid)}`, W - M, 15, { align: 'right' });
  doc.text(`Generated: ${formatDateTime(new Date())}`, W - M, 20, { align: 'right' });
  doc.setDrawColor(...TEAL);
  doc.setLineWidth(0.8);
  doc.line(0, 40, W, 40);

  let y = 48;

  const baseStyles = {
    theme: 'grid',
    margin: { left: M, right: M, bottom: 20 },
    styles: { fontSize: 9, cellPadding: 2.1, textColor: INK, lineColor: [215, 219, 218], lineWidth: 0.2, font: 'helvetica' },
    headStyles: { fillColor: TEAL, textColor: 255, fontStyle: 'bold', fontSize: 10 },
  };
  const labelCell = { fontStyle: 'bold', fillColor: PALE, cellWidth: 32 };

  // Label/value pairs laid out two per row: [label | value | label | value]
  const gridSection = (title, pairs) => {
    const body = [];
    for (let i = 0; i < pairs.length; i += 2) {
      const [k1, v1] = pairs[i];
      const [k2, v2] = pairs[i + 1] || ['', ''];
      body.push([clean(k1), clean(v1 || '-'), clean(k2), k2 ? clean(v2 || '-') : '']);
    }
    doc.autoTable({
      ...baseStyles,
      startY: y,
      head: [[{ content: clean(title), colSpan: 4 }]],
      body,
      columnStyles: { 0: labelCell, 1: { cellWidth: 59 }, 2: labelCell, 3: { cellWidth: 59 } },
    });
    y = doc.lastAutoTable.finalY + 5;
  };

  // Table with a title row, a column-header row and data rows
  const tableSection = (title, columns, body, columnStyles = {}) => {
    doc.autoTable({
      ...baseStyles,
      startY: y,
      head: [[{ content: clean(title), colSpan: columns.length }], columns],
      body,
      columnStyles,
      didParseCell: (d) => {
        if (d.section === 'head' && d.row.index === 1) {
          d.cell.styles.fillColor = [222, 235, 234];
          d.cell.styles.textColor = INK;
        }
      },
    });
    y = doc.lastAutoTable.finalY + 5;
  };

  // ---------- Sections ----------
  gridSection('Principal member', [
    ['Full name', record.member?.fullName],
    ['National ID no.', record.member?.idNumber],
    ['Phone', record.member?.phone],
    ['Email', record.ownerEmail],
  ]);

  const parentRow = (label, p = {}) => [label, clean(p.name || '-'), cap(p.status), clean(formatLocation(p.location)), clean(p.phone || '-')];
  tableSection(
    'Parents',
    ['Relationship', 'Full name', 'Status', 'Location', 'Phone'],
    [parentRow('Father', record.father), parentRow('Mother', record.mother)],
    { 0: { cellWidth: 26, fontStyle: 'bold' }, 2: { cellWidth: 22 }, 4: { cellWidth: 32 } },
  );

  if (record.hasWife && record.wife) {
    gridSection('Wife', [
      ['Full name', record.wife.fullName],
      ['National ID no.', record.wife.idNumber],
      ['Phone', record.wife.phone],
      ['Location', formatLocation(record.wife.location)],
    ]);
  } else {
    gridSection('Wife', [['Wife', 'None recorded']]);
  }

  const kids = record.children || [];
  tableSection(
    `Children (${kids.length})`,
    ['#', 'Full name', 'Date of birth', 'Document', 'Number'],
    kids.length
      ? kids.map((c, i) => [String(i + 1), clean(c.name), formatIsoDate(c.dob), DOC_TYPES[c.docType] || '-', clean(c.docNo)])
      : [[{ content: 'No children recorded', colSpan: 5, styles: { halign: 'center', textColor: [110, 117, 124] } }]],
    { 0: { cellWidth: 10, halign: 'center' }, 2: { cellWidth: 30 }, 3: { cellWidth: 48 }, 4: { cellWidth: 34 } },
  );

  gridSection('Record details', [
    ['Registered on', formatDateTime(record.createdAt)],
    ['Last updated', formatDateTime(record.updatedAt)],
    ['Edits used', `${record.editCount ?? 0} of ${record.maxEdits ?? '-'}`],
    ['Deletions used', `${record.deleteCount ?? 0} of ${record.maxDeletes ?? '-'}`],
  ]);

  // ---------- Declaration + signatures ----------
  if (y > H - 80) {
    doc.addPage();
    y = 20;
  }
  y += 4;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(...INK);
  doc.text('Declaration', M, y);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  const decl = doc.splitTextToSize(
    `I declare that the information above is true and complete to the best of my knowledge. I understand that it is used by ${GROUP_NAME} to support members under the welfare provisions of the Group Constitution (clauses 7 and 9), and that changes to this record are limited.`,
    W - 2 * M,
  );
  doc.text(decl, M, y + 5);
  const memberSig = signatures.member?.dataUrl ? signatures.member : null;
  const secretarySig = signatures.secretary?.dataUrl ? signatures.secretary : null;
  const sy = y + 5 + decl.length * 4 + (memberSig || secretarySig ? 22 : 14);
  const LINE = 72;
  const xMember = M;
  const xSecretary = W - M - LINE;
  doc.setDrawColor(90, 90, 90);
  doc.setLineWidth(0.3);
  doc.line(xMember, sy, xMember + LINE, sy);
  doc.line(xSecretary, sy, xSecretary + LINE, sy);
  doc.setFontSize(8.5);
  doc.setTextColor(...INK);
  doc.text('Member signature and date', xMember, sy + 5);
  doc.text('Secretary signature and date', xSecretary, sy + 5);

  // The signature image sits on the line; the printed name and date go under the caption.
  const place = (sig, x, who) => {
    if (!sig) return;
    const { w, h } = pngSize(sig.dataUrl);
    let dw = LINE - 10;
    let dh = (dw * h) / w;
    if (dh > 15) { dh = 15; dw = (dh * w) / h; }
    doc.addImage(sig.dataUrl, 'PNG', x + 3, sy - dh - 0.6, dw, dh);
    const when = sig.updatedAt ? formatDate(sig.updatedAt) : '';
    const line = [clean(who || ''), when].filter(Boolean).join(' - ');
    if (line) {
      doc.setFontSize(8);
      doc.setTextColor(110, 117, 124);
      doc.text(line, x, sy + 9.5);
      doc.setTextColor(...INK);
    }
  };
  place(memberSig, xMember, record.member?.fullName);
  place(secretarySig, xSecretary, signatures.secretary?.name);

  // ---------- Footer on every page ----------
  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i += 1) {
    doc.setPage(i);
    doc.setDrawColor(200, 200, 200);
    doc.setLineWidth(0.2);
    doc.line(M, H - 12, W - M, H - 12);
    doc.setFontSize(8);
    doc.setTextColor(110, 117, 124);
    doc.text(`${GROUP_NAME} - Confidential member record`, M, H - 7);
    doc.text(`Page ${i} of ${pages}`, W - M, H - 7, { align: 'right' });
  }

  doc.setProperties({
    title: `Next of kin record - ${clean(record.member?.fullName || '')}`,
    subject: 'Next of kin registration record',
    author: GROUP_NAME,
  });
  return doc;
}
