import { useEffect, useRef, useState } from 'react';
import { Button, Spinner } from 'react-bootstrap';

// Phones (Android Chrome, iOS Safari) cannot show a PDF inside an <iframe>/<embed> - it just stays blank.
// So we draw every page onto a <canvas> with pdf.js, which behaves the same on every device.

const MIN_ZOOM = 0.6;
const MAX_ZOOM = 3;
const MAX_CANVAS_PIXELS = 12_000_000; // iOS Safari refuses canvases much bigger than ~16M pixels

function blobToArrayBuffer(blob) {
  // Older Safari versions have no Blob.arrayBuffer()
  if (blob.arrayBuffer) return blob.arrayBuffer();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsArrayBuffer(blob);
  });
}

// pdf.js (and its worker) are big, so they are only downloaded the first time a preview is opened.
let pdfjsPromise;
function loadPdfJs() {
  if (!pdfjsPromise) {
    pdfjsPromise = Promise.all([
      import('pdfjs-dist/build/pdf'),
      import('pdfjs-dist/build/pdf.worker.min.js?url'),
    ]).then(([pdfjs, worker]) => {
      pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
      return pdfjs;
    });
    pdfjsPromise.catch(() => { pdfjsPromise = undefined; }); // allow a retry after a network failure
  }
  return pdfjsPromise;
}

export default function PdfCanvasViewer({ blob, onError }) {
  const scrollRef = useRef(null);
  const pagesRef = useRef(null);
  const [doc, setDoc] = useState(null);
  const [width, setWidth] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [rendered, setRendered] = useState(0);

  // 1. open the PDF
  useEffect(() => {
    let cancelled = false;
    let loaded = null;
    setDoc(null);
    setRendered(0);
    setZoom(1);
    (async () => {
      try {
        const [pdfjs, data] = await Promise.all([loadPdfJs(), blobToArrayBuffer(blob)]);
        const task = pdfjs.getDocument({ data });
        loaded = await task.promise;
        if (cancelled) { loaded.destroy(); return; }
        setDoc(loaded);
      } catch (e) {
        if (!cancelled) onError?.(e);
      }
    })();
    return () => {
      cancelled = true;
      if (loaded) loaded.destroy();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [blob]);

  // 2. follow the width of the viewer (rotate phone, resize window)
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return undefined;
    const measure = () => {
      const w = Math.floor(el.clientWidth - 24); // 12px gutter each side
      setWidth((prev) => (Math.abs(prev - w) > 2 ? w : prev));
    };
    measure();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', measure);
      return () => window.removeEventListener('resize', measure);
    }
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // 3. draw the pages (again whenever the width or zoom changes)
  useEffect(() => {
    if (!doc || width < 50) return undefined;
    const holder = pagesRef.current;
    let cancelled = false;
    let task = null;
    holder.replaceChildren();
    setRendered(0);

    (async () => {
      try {
        for (let n = 1; n <= doc.numPages; n += 1) {
          const page = await doc.getPage(n);
          if (cancelled) return;
          const base = page.getViewport({ scale: 1 });
          const cssWidth = Math.floor(width * zoom);
          const cssScale = cssWidth / base.width;
          let ratio = Math.min(window.devicePixelRatio || 1, 2);
          const cssHeight = base.height * cssScale;
          while (ratio > 1 && cssWidth * ratio * cssHeight * ratio > MAX_CANVAS_PIXELS) ratio -= 0.25;

          const canvas = document.createElement('canvas');
          canvas.width = Math.floor(cssWidth * ratio);
          canvas.height = Math.floor(cssHeight * ratio);
          canvas.style.width = `${cssWidth}px`;
          canvas.style.height = `${Math.floor(cssHeight)}px`;
          canvas.className = 'pdf-page';
          canvas.setAttribute('role', 'img');
          canvas.setAttribute('aria-label', `Page ${n} of ${doc.numPages}`);
          holder.appendChild(canvas);

          const viewport = page.getViewport({ scale: cssScale * ratio });
          task = page.render({ canvasContext: canvas.getContext('2d'), viewport, background: '#ffffff' });
          await task.promise;
          page.cleanup();
          if (cancelled) return;
          canvas.classList.add('is-ready');
          setRendered(n);
        }
      } catch (e) {
        if (!cancelled && e?.name !== 'RenderingCancelledException') onError?.(e);
      }
    })();

    return () => {
      cancelled = true;
      if (task) task.cancel();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc, width, zoom]);

  const step = (d) => setZoom((z) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round((z + d) * 100) / 100)));

  return (
    <div className="pdf-viewer">
      <div className="pdf-toolbar">
        <small className="text-muted">
          {doc ? `${doc.numPages} page${doc.numPages === 1 ? '' : 's'}` : 'Loading…'}
        </small>
        <div className="btn-group btn-group-sm" role="group" aria-label="Zoom">
          <Button variant="outline-primary" aria-label="Zoom out" disabled={!doc || zoom <= MIN_ZOOM} onClick={() => step(-0.25)}>
            <i className="bi bi-dash-lg" />
          </Button>
          <Button variant="outline-primary" aria-label="Fit to width" disabled={!doc || zoom === 1} onClick={() => setZoom(1)} className="pdf-zoom-label">
            {Math.round(zoom * 100)}%
          </Button>
          <Button variant="outline-primary" aria-label="Zoom in" disabled={!doc || zoom >= MAX_ZOOM} onClick={() => step(0.25)}>
            <i className="bi bi-plus-lg" />
          </Button>
        </div>
      </div>
      <div className="pdf-scroll" ref={scrollRef}>
        {(!doc || rendered === 0) && (
          <div className="pdf-loading"><Spinner animation="border" variant="primary" /></div>
        )}
        <div className="pdf-pages" ref={pagesRef} />
      </div>
    </div>
  );
}
