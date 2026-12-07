import { useCallback, useState } from 'react';
import { Button, Spinner } from 'react-bootstrap';
import PdfPreviewModal from './PdfPreviewModal';
import { allRecordsFileName, downloadAllRecordsPdf, makeAllRecordsPdfBlob } from '../utils/pdfActions';

/** Admin buttons: preview / download ONE PDF holding every member's data. */
export default function AllRecordsPdf({ records, onError }) {
  const [preview, setPreview] = useState(null); // { records, name } - a snapshot taken when the preview opens
  const [busy, setBusy] = useState(false);
  const activeCount = (records || []).filter((r) => r.status === 'active').length;

  const makeBlob = useCallback(
    () => (preview ? makeAllRecordsPdfBlob(preview.records) : Promise.reject(new Error('No data'))),
    [preview],
  );

  const download = async () => {
    setBusy(true);
    try {
      await downloadAllRecordsPdf(records, allRecordsFileName());
    } catch {
      onError?.('The PDF could not be created. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Button variant="outline-primary" disabled={!activeCount || busy}
        title={activeCount ? 'Preview one PDF with every member\u2019s data' : 'No active records yet'}
        onClick={() => setPreview({ records, name: allRecordsFileName() })}>
        <i className="bi bi-eye me-1" />Preview all (PDF)
      </Button>
      <Button variant="primary" disabled={!activeCount || busy}
        title={activeCount ? 'Download one PDF with every member\u2019s data' : 'No active records yet'} onClick={download}>
        {busy ? <Spinner size="sm" className="me-1" /> : <i className="bi bi-file-earmark-pdf me-1" />}Download all (PDF)
      </Button>
      <PdfPreviewModal show={!!preview} makeBlob={makeBlob} fileName={preview?.name} onHide={() => setPreview(null)} />
    </>
  );
}
