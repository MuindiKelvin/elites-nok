import { Form, Pagination } from 'react-bootstrap';
import { PAGE_SIZES, pageWindow } from '../utils/paginate';

/**
 * Footer bar for a paginated list: "Showing 11–20 of 57", a rows-per-page picker and the page buttons.
 * Use it with usePagination():  <Pager {...pager} noun="records" scrollRef={cardRef} />
 *  - scrollRef: after changing page the list scrolls back into view when its top has moved off screen.
 * On phones the page numbers collapse into  Previous · Page 3 of 12 · Next.
 */
export default function Pager({ page, pages, size, total, from, to, setPage, setSize, noun = 'items', sizes = PAGE_SIZES, scrollRef }) {
  if (!total) return null;

  const go = (p) => {
    if (p < 1 || p > pages || p === page) return;
    setPage(p);
    const el = scrollRef?.current;
    if (el && el.getBoundingClientRect().top < 0) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const atFirst = page <= 1;
  const atLast = page >= pages;

  return (
    <nav className="pager d-flex flex-wrap justify-content-between align-items-center gap-2 px-3 py-2 border-top" aria-label={`${noun} pages`}>
      <div className="small text-muted" aria-live="polite">Showing {from}–{to} of {total} {noun}</div>

      <div className="d-flex flex-wrap align-items-center justify-content-end gap-3">
        {total > sizes[0] && (
          <label className="d-flex align-items-center gap-2 small text-muted mb-0">
            <span className="text-nowrap">Rows per page</span>
            <Form.Select size="sm" value={size} onChange={(e) => setSize(Number(e.target.value))} style={{ width: 'auto' }} aria-label="Rows per page">
              {sizes.map((n) => <option key={n} value={n}>{n}</option>)}
            </Form.Select>
          </label>
        )}

        {pages > 1 && (
          <>
            {/* tablet / desktop: numbered buttons */}
            <Pagination size="sm" className="mb-0 d-none d-sm-flex">
              <Pagination.First disabled={atFirst} onClick={() => go(1)} aria-label="First page" />
              <Pagination.Prev disabled={atFirst} onClick={() => go(page - 1)} aria-label="Previous page" />
              {pageWindow(page, pages).map((n, i) => (n === '…'
                ? <Pagination.Ellipsis key={`gap-${i}`} disabled />
                : <Pagination.Item key={n} active={n === page} onClick={() => go(n)} aria-label={`Page ${n}`} aria-current={n === page ? 'page' : undefined}>{n}</Pagination.Item>))}
              <Pagination.Next disabled={atLast} onClick={() => go(page + 1)} aria-label="Next page" />
              <Pagination.Last disabled={atLast} onClick={() => go(pages)} aria-label="Last page" />
            </Pagination>

            {/* phones: compact */}
            <Pagination size="sm" className="mb-0 d-flex d-sm-none align-items-center">
              <Pagination.Prev disabled={atFirst} onClick={() => go(page - 1)} aria-label="Previous page" />
              <li className="page-item disabled"><span className="page-link">Page {page} of {pages}</span></li>
              <Pagination.Next disabled={atLast} onClick={() => go(page + 1)} aria-label="Next page" />
            </Pagination>
          </>
        )}
      </div>
    </nav>
  );
}
