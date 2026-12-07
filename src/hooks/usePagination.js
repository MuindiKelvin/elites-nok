import { useMemo, useState } from 'react';
import { PAGE_SIZE, clampPage, pageCount, pageRange, pageSlice } from '../utils/paginate';

/**
 * Client-side pagination for a list that is already filtered. The page size is fixed: PAGE_SIZE (10) rows per page.
 *  - `resetKey` (e.g. the search text + filters): when it changes the list goes back to page 1, in the same render,
 *    so there is no flash of a wrong page.
 *  - The page follows the list: if live data shrinks while someone is on the last page, they land on the new last page.
 */
export function usePagination(items, { resetKey = '' } = {}) {
  const [page, setPage] = useState(1);
  const size = PAGE_SIZE;
  const [seenKey, setSeenKey] = useState(resetKey);
  if (seenKey !== resetKey) { // adjusting state while rendering is the documented way to reset on a prop change
    setSeenKey(resetKey);
    setPage(1);
  }

  const total = items.length;
  const current = clampPage(page, total, size);
  const pageItems = useMemo(() => pageSlice(items, current, size), [items, current, size]);
  const { from, to } = pageRange(current, total, size);

  return {
    page: current,
    pages: pageCount(total, size),
    size,
    total,
    from,
    to,
    pageItems,
    setPage,
  };
}
