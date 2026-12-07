import { useEffect, useState } from 'react';
import { Alert, Button, Modal, Spinner } from 'react-bootstrap';
import { makePdfBlob } from '../utils/pdfActions';
import { recordFileName } from '../utils/format';
import PdfCanvasViewer from './PdfCanvasViewer';

// Pass `record` for one member's PDF, or `makeBlob` (must be stable, e.g. useCallback) + `fileName` for any other PDF.
// `admin` is set only by the admin pages: it attaches the Secretary's signature to the PDF (members' own PDFs never get it).
export default function PdfPreviewModal({ show, record, onHide, makeBlob, fileName, admin = false }) {
  const [pdf, setPdf] = useState(null); // { blob, url, name }
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!show || (!record && !makeBlob)) return undefined;
    let cancelled = false;
    let url = null;
    setPdf(null);
    setFailed(false);
    (makeBlob ? makeBlob() : makePdfBlob(record, { admin }))
      .then((blob) => {
        if (cancelled) return;
        url = URL.createObjectURL(blob);
        setPdf({ blob, url, name: fileName || recordFileName(record) });
      })
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [show, record, makeBlob, fileName, admin]);

  return (
    <Modal show={show} onHide={onHide} size="xl" centered scrollable fullscreen="md-down" dialogClassName="pdf-modal">
      <Modal.Header closeButton>
        <Modal.Title className="h5">
          <i className="bi bi-file-earmark-pdf me-2" />
          PDF preview
        </Modal.Title>
      </Modal.Header>
      <Modal.Body className="p-0">
        {failed && <Alert variant="danger" className="m-3">The PDF could not be created. Please try again.</Alert>}
        {!pdf && !failed && (
          <div className="d-flex justify-content-center py-5">
            <Spinner animation="border" variant="primary" />
          </div>
        )}
        {pdf && <PdfCanvasViewer blob={pdf.blob} onError={() => setFailed(true)} />}
      </Modal.Body>
      <Modal.Footer className="pdf-footer">
        {pdf && (
          <>
            <a className="btn btn-outline-primary" href={pdf.url} target="_blank" rel="noreferrer">
              <i className="bi bi-box-arrow-up-right me-1" /> Open
            </a>
            <a className="btn btn-primary" href={pdf.url} download={pdf.name}>
              <i className="bi bi-download me-1" /> Download PDF
            </a>
          </>
        )}
        <Button variant="light" onClick={onHide}>Close</Button>
      </Modal.Footer>
    </Modal>
  );
}
