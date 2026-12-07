import { jsPDF } from 'jspdf';
import { applyPlugin } from 'jspdf-autotable';

applyPlugin(jsPDF); // adds doc.autoTable() and doc.lastAutoTable (safe to apply more than once)
import { GROUP_NAME } from '../config';
import { DOC_TYPES, formatDateTime, formatIsoDate, formatLocation, recordReference } from './format';

const TEAL = [14, 107, 104];
const INK = [33, 37, 41];
const SAND = [236, 227, 222];
const PALE = [244, 246, 245];

// jsPDF's built-in fonts are WinAnsi only; swap typographic quotes/dashes for safe equivalents.
const clean = (s) =>
  String(s ?? '')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-');

const cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : '-');

const nameOf = (r) => r.member?.fullName || r.ownerName || r.ownerEmail || '';
const byName = (a, b) => nameOf(a).localeCompare(nameOf(b), 'en', { sensitivity: 'base' });

/**
 * Builds ONE PDF with every member's data:
 *   page 1      summary + member directory
 *   next pages  one page per member (principal member, parents, wife, children, record details)
 *   last page   members who deleted their record (only if there are any)
 * @param {object[]} records  Firestore records (active and/or deleted)
 * @param {{logoDataUrl?: string}} opts
 */
export function buildAllRecordsPdf(records, { logoDataUrl } = {}) {
  const active = records.filter((r) => r.status === 'active').sort(byName);
  const deleted = records.filter((r) => r.status === 'deleted').sort(byName);

  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const M = 14;

  // ---------- Cover header ----------
  doc.setFillColor(...SAND);
  doc.rect(0, 0, W, 40, 'F');
  if (logoDataUrl) doc.addImage(logoDataUrl, 'PNG', M - 2, 5, 30, 30);
  doc.setTextColor(...INK);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.text(GROUP_NAME, M + 34, 18);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(11.5);
  doc.text('Complete next of kin register', M + 34, 25);
  doc.setFontSize(8.5);
  doc.text(`Members: ${active.length}`, W - M, 15, { align: 'right' });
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

  // Start a new page when a section would not fit, so a title row is never left alone at the bottom.
  const ensureSpace = (needed) => {
    if (y + needed > H - 20) {
      doc.addPage();
      y = 20;
    }
  };

  const gridSection = (title, pairs) => {
    ensureSpace(10 + Math.ceil(pairs.length / 2) * 9);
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

  // opts: { fontSize, cellPadding } for denser tables. A table that is too long is split across pages with its header repeated.
  const tableSection = (title, columns, body, columnStyles = {}, opts = {}) => {
    ensureSpace(34);
    doc.autoTable({
      ...baseStyles,
      styles: { ...baseStyles.styles, ...opts },
      startY: y,
      head: [[{ content: clean(title), colSpan: columns.length }], columns],
      body,
      columnStyles,
      didParseCell: (d) => {
        if (d.section === 'head' && d.row.index === 1) {
          d.cell.styles.fillColor = [222, 235, 234];
          d.cell.styles.textColor = INK;
          d.cell.styles.fontSize = opts.fontSize || 9;
        }
      },
    });
    y = doc.lastAutoTable.finalY + 5;
  };

  const empty = (text, span) => [[{ content: text, colSpan: span, styles: { halign: 'center', textColor: [110, 117, 124] } }]];

  // ---------- Page 1: summary + directory ----------
  gridSection('Summary', [
    ['Active records', String(active.length)],
    ['Children recorded', String(active.reduce((n, r) => n + (r.children?.length || 0), 0))],
    ['Wives recorded', String(active.filter((r) => r.hasWife).length)],
    ['Deleted by members', String(deleted.length)],
  ]);

  tableSection(
    'Member directory',
    ['#', 'Member', 'ID no.', 'Phone', 'Children', 'Wife', 'Last updated'],
    active.length
      ? active.map((r, i) => [
        String(i + 1),
        clean(`${r.member?.fullName || '-'}\n${r.ownerEmail || ''}`),
        clean(r.member?.idNumber || '-'),
        clean(r.member?.phone || '-'),
        String(r.children?.length || 0),
        r.hasWife ? 'Yes' : 'No',
        formatDateTime(r.updatedAt),
      ])
      : empty('No active records', 7),
    {
      0: { cellWidth: 9, halign: 'center' },
      2: { cellWidth: 22 },
      3: { cellWidth: 28 },
      4: { cellWidth: 16, halign: 'center' },
      5: { cellWidth: 12, halign: 'center' },
      6: { cellWidth: 34 },
    },
    { fontSize: 8.5 },
  );

  // ---------- One page per member ----------
  active.forEach((r, i) => {
    doc.addPage();

    doc.setFillColor(...TEAL);
    doc.rect(0, 0, W, 18, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    const title = clean(`${i + 1}. ${r.member?.fullName || 'Member'}`);
    let fs = 13;
    doc.setFontSize(fs);
    while (doc.getTextWidth(title) > W - 2 * M - 52 && fs > 8) {
      fs -= 0.5;
      doc.setFontSize(fs);
    }
    doc.text(title, M, 11.5);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.text(`Reference: ${recordReference(r.ownerId || r.id || '')}`, W - M, 8, { align: 'right' });
    doc.text(`Member ${i + 1} of ${active.length}`, W - M, 13, { align: 'right' });
    y = 26;

    gridSection('Principal member', [
      ['Full name', r.member?.fullName],
      ['National ID no.', r.member?.idNumber],
      ['Phone', r.member?.phone],
      ['Email', r.ownerEmail],
    ]);

    const parentRow = (label, p = {}) => [label, clean(p.name || '-'), cap(p.status), clean(formatLocation(p.location)), clean(p.phone || '-')];
    tableSection(
      'Parents',
      ['Relationship', 'Full name', 'Status', 'Location', 'Phone'],
      [parentRow('Father', r.father), parentRow('Mother', r.mother)],
      { 0: { cellWidth: 26, fontStyle: 'bold' }, 2: { cellWidth: 22 }, 4: { cellWidth: 32 } },
    );

    if (r.hasWife && r.wife) {
      gridSection('Wife', [
        ['Full name', r.wife.fullName],
        ['National ID no.', r.wife.idNumber],
        ['Phone', r.wife.phone],
        ['Location', formatLocation(r.wife.location)],
      ]);
    } else {
      gridSection('Wife', [['Wife', 'None recorded']]);
    }

    const kids = r.children || [];
    tableSection(
      `Children (${kids.length})`,
      ['#', 'Full name', 'Date of birth', 'Document', 'Number'],
      kids.length
        ? kids.map((c, k) => [String(k + 1), clean(c.name), formatIsoDate(c.dob), DOC_TYPES[c.docType] || '-', clean(c.docNo)])
        : empty('No children recorded', 5),
      { 0: { cellWidth: 10, halign: 'center' }, 2: { cellWidth: 30 }, 3: { cellWidth: 48 }, 4: { cellWidth: 34 } },
      kids.length > 8 ? { fontSize: 8.5, cellPadding: 1.3 } : {},
    );

    gridSection('Record details', [
      ['Registered on', formatDateTime(r.createdAt)],
      ['Last updated', formatDateTime(r.updatedAt)],
      ['Edits used', `${r.editCount ?? 0} of ${r.maxEdits ?? '-'}`],
      ['Deletions used', `${r.deleteCount ?? 0} of ${r.maxDeletes ?? '-'}`],
    ]);
  });

  // ---------- Appendix: deleted records ----------
  if (deleted.length) {
    doc.addPage();
    y = 20;
    tableSection(
      'Records deleted by members (personal data erased)',
      ['#', 'Member', 'Email', 'Deleted on', 'Edits used'],
      deleted.map((r, i) => [
        String(i + 1),
        clean(r.ownerName || '-'),
        clean(r.ownerEmail || '-'),
        formatDateTime(r.deletedAt),
        `${r.editCount ?? 0} of ${r.maxEdits ?? '-'}`,
      ]),
      { 0: { cellWidth: 10, halign: 'center' }, 3: { cellWidth: 36 }, 4: { cellWidth: 24 } },
    );
  }

  // ---------- Footer on every page ----------
  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i += 1) {
    doc.setPage(i);
    doc.setDrawColor(200, 200, 200);
    doc.setLineWidth(0.2);
    doc.line(M, H - 12, W - M, H - 12);
    doc.setFontSize(8);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(110, 117, 124);
    doc.text(`${GROUP_NAME} - Confidential member register`, M, H - 7);
    doc.text(`Page ${i} of ${pages}`, W - M, H - 7, { align: 'right' });
  }

  doc.setProperties({ title: 'Complete next of kin register', subject: 'All member records', author: GROUP_NAME });
  return doc;
}
