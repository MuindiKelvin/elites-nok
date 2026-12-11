import { useCallback, useEffect, useState } from 'react';
import { Alert, Button, Card, Spinner } from 'react-bootstrap';
import PdfCanvasViewer from '../components/PdfCanvasViewer';
import { logEvent } from '../services/logs';
import { GROUP_NAME } from '../config';
import constitutionUrl from '../assets/constitution.pdf?url';

const FILE_NAME = 'The-Elites-Group-Constitution.pdf';

// The signed constitution (src/assets/constitution.pdf). This page sits behind <RequireAuth />, so it is only
// reachable by a signed-in, verified, non-suspended member. To publish a new version, replace the PDF file in
// src/assets and deploy again.
export default function Constitution() {
  const [pdf, setPdf] = useState(null); // { blob, url }
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    let url = null;
    setPdf(null);
    setFailed(false);
    fetch(constitutionUrl)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.blob();
      })
      .then((blob) => {
        if (cancelled) return;
        const typed = blob.type === 'application/pdf' ? blob : new Blob([blob], { type: 'application/pdf' });
        url = URL.createObjectURL(typed);
        setPdf({ blob: typed, url });
      })
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [attempt]);

  const onError = useCallback(() => setFailed(true), []);

  return (
    <>
      <div className="d-flex flex-wrap justify-content-between align-items-start gap-2 mb-3">
        <div>
          <h1 className="h3 mb-1">
            <i className="bi bi-journal-bookmark me-2" />
            Group constitution
          </h1>
          <p className="text-muted mb-0">The signed constitution of {GROUP_NAME}. Read it here or download your own copy.</p>
        </div>
        {pdf && (
          <div className="d-flex flex-wrap gap-2">
            <a className="btn btn-outline-primary" href={pdf.url} target="_blank" rel="noreferrer">
              <i className="bi bi-box-arrow-up-right me-1" /> Open
            </a>
            <a
              className="btn btn-primary"
              href={pdf.url}
              download={FILE_NAME}
              onClick={() => logEvent('constitution_download')}
            >
              <i className="bi bi-download me-1" /> Download PDF
            </a>
          </div>
        )}
      </div>

      <Card className="shadow-sm overflow-hidden">
        {failed && (
          <Alert variant="danger" className="m-3 d-flex flex-wrap align-items-center justify-content-between gap-2">
            <span>The constitution could not be loaded. Please check your connection and try again.</span>
            <Button size="sm" variant="outline-danger" onClick={() => setAttempt((n) => n + 1)}>Try again</Button>
          </Alert>
        )}
        {!pdf && !failed && (
          <div className="d-flex justify-content-center py-5">
            <Spinner animation="border" variant="primary" />
          </div>
        )}
        {pdf && !failed && <PdfCanvasViewer blob={pdf.blob} onError={onError} />}
      </Card>
    </>
  );
}
