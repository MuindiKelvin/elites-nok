// Pure pagination helpers (no React), shared by the pager UI and the tests.
// Every list uses the same fixed page size, PAGE_SIZE (10 rows per page, see config.js).
import { PAGE_SIZE } from '../config';

export { PAGE_SIZE };

const toInt = (n, fallback) => (Number.isFinite(Number(n)) ? Math.floor(Number(n)) : fallback);

/** Number of pages for `total` items, never less than 1 (an empty list still has one, empty, page). */
export const pageCount = (total, size) => Math.max(1, Math.ceil(Math.max(0, toInt(total, 0)) / Math.max(1, toInt(size, PAGE_SIZE))));

/** Keeps a page number inside 1..pageCount (the list can shrink while someone is on the last page). */
export const clampPage = (page, total, size) => Math.min(Math.max(1, toInt(page, 1)), pageCount(total, size));

/** The items on one page. */
export function pageSlice(items, page, size) {
  const s = Math.max(1, toInt(size, PAGE_SIZE));
  const p = clampPage(page, items.length, s);
  return items.slice((p - 1) * s, p * s);
}

/** "Showing from–to of total": both are 0 for an empty list. */
export function pageRange(page, total, size) {
  if (!total) return { from: 0, to: 0 };
  const s = Math.max(1, toInt(size, PAGE_SIZE));
  const p = clampPage(page, total, s);
  return { from: (p - 1) * s + 1, to: Math.min(total, p * s) };
}

/**
 * The page buttons to show, always the same number of slots (7) so the bar does not jump around:
 *   1 2 3 4 5 … 20   |   1 … 8 9 10 … 20   |   1 … 16 17 18 19 20
 * '…' marks hidden pages.
 */
export function pageWindow(page, pages) {
  const all = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => from + i);
  if (pages <= 7) return all(1, pages);
  if (page <= 4) return [...all(1, 5), '…', pages];
  if (page >= pages - 3) return [1, '…', ...all(pages - 4, pages)];
  return [1, '…', page - 1, page, page + 1, '…', pages];
}
