import { WATERMARK } from '../config';

const PT_TO_MM = 25.4 / 72;
const CAP_HEIGHT = 0.718; // Helvetica cap height as a fraction of the font size

/**
 * Stamps a faint diagonal watermark across EVERY page of a jsPDF document (call it last, once all pages exist).
 *
 * The watermark is drawn on top of the page content at a low opacity, so it cannot be hidden behind table
 * fills and it shows up on printouts and photocopies, while the text underneath stays readable.
 * Page size, page count and the content layout are not touched.
 *
 * jsPDF rotates text around the start of its baseline, and its `align` option does not combine reliably with
 * `angle`, so the centring is done here with plain geometry instead:
 *   text centre = baseline start + along * (width / 2) + up * (capHeight / 2)
 *
 * @param {import('jspdf').jsPDF} doc
 * @param {{text?: string, subtext?: string, opacity?: number, angle?: number, color?: number[]}} [options]
 */
export function addWatermark(doc, options = {}) {
  const { text, subtext, opacity, angle, color } = { ...WATERMARK, ...options };
  if (!text && !subtext) return doc;

  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const rad = (angle * Math.PI) / 180;
  const along = { x: Math.cos(rad), y: -Math.sin(rad) }; // direction the text runs (page y points down)
  const up = { x: -Math.sin(rad), y: -Math.cos(rad) }; // perpendicular, towards the top of the letters

  const MAIN_PT = 80;
  const SUB_PT = 19;
  const GAP = 5; // mm between the two lines
  const mainH = MAIN_PT * PT_TO_MM * CAP_HEIGHT;
  const subH = SUB_PT * PT_TO_MM * CAP_HEIGHT;
  const lines = [];
  if (text) lines.push({ str: text, pt: MAIN_PT, h: mainH });
  if (subtext) lines.push({ str: subtext, pt: SUB_PT, h: subH });

  // Stack the lines (the first is the top one) and centre the whole block on the page.
  const total = lines.reduce((n, l) => n + l.h, 0) + GAP * (lines.length - 1);
  let offset = total / 2; // distance of the top edge of the block above the page centre
  lines.forEach((l) => {
    l.centre = offset - l.h / 2; // this line's own centre, measured upwards from the page centre
    offset -= l.h + GAP;
  });

  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i += 1) {
    doc.setPage(i);
    doc.saveGraphicsState();
    doc.setGState(new doc.GState({ opacity }));
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(...color);
    lines.forEach((l) => {
      doc.setFontSize(l.pt);
      const w = doc.getTextWidth(l.str);
      const cx = W / 2 + up.x * l.centre;
      const cy = H / 2 + up.y * l.centre;
      const x = cx - along.x * (w / 2) - up.x * (l.h / 2);
      const y = cy - along.y * (w / 2) - up.y * (l.h / 2);
      doc.text(l.str, x, y, { angle });
    });
    doc.restoreGraphicsState();
  }
  return doc;
}
