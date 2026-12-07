import { useCallback, useEffect, useState } from 'react';
import { Alert, Button, Card, Col, Form, Modal, Row, Spinner } from 'react-bootstrap';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { deleteMyRecord, friendlyError, getRecord } from '../services/records';
import { downloadRecordPdf } from '../utils/pdfActions';
import { formatDateTime, recordReference } from '../utils/format';
import { PageSpinner } from '../components/Guards';
import PdfPreviewModal from '../components/PdfPreviewModal';
import QuotaMeter from '../components/QuotaMeter';
import RecordSummary from '../components/RecordSummary';
import SignatureField from '../components/SignatureField';
import { getMemberSignature } from '../services/signatures';
import { CAP_FULL_MESSAGE, getMemberCount, isFull } from '../services/members';
import { LIMITS } from '../config';

export default function Dashboard() {
  const { user } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [flash, setFlash] = useState(location.state?.flash || '');
  const [record, setRecord] = useState(undefined); // undefined = still loading
  const [error, setError] = useState('');
  const [full, setFull] = useState(false); // every place is taken and this member has no record
  const [showPreview, setShowPreview] = useState(false);
  const [showDelete, setShowDelete] = useState(false);
  const [understood, setUnderstood] = useState(false);
  const [busy, setBusy] = useState(false);
  const [sig, setSig] = useState(undefined); // the signature the member made on the form: undefined = loading, null = none

  useEffect(() => {
    if (location.state?.flash) navigate(location.pathname, { replace: true, state: null });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const load = useCallback(async () => {
    try {
      const r = await getRecord(user.uid);
      // A member with no record at all (never registered) cannot register once every place is taken.
      setFull(!r && isFull(await getMemberCount()));
      setRecord(r);
    } catch (err) {
      setError(friendlyError(err));
      setRecord(null);
    }
  }, [user.uid]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    let cancelled = false;
    getMemberSignature(user.uid)
      .then((d) => { if (!cancelled) setSig(d?.dataUrl ? d : null); })
      .catch(() => { if (!cancelled) setSig(null); });
    return () => { cancelled = true; };
  }, [user.uid]);

  const download = async () => {
    setBusy(true);
    try {
      await downloadRecordPdf(record);
    } catch {
      setError('The PDF could not be created. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const confirmDelete = async () => {
    setBusy(true);
    try {
      await deleteMyRecord(user.uid);
      setShowDelete(false);
      setUnderstood(false);
      setFlash('Your record was deleted. You can register again at any time.');
      await load();
    } catch (err) {
      setShowDelete(false);
      setError(friendlyError(err));
    } finally {
      setBusy(false);
    }
  };

  if (record === undefined) return <PageSpinner />;

  const active = record?.status === 'active';
  const editsLeft = active ? record.maxEdits - record.editCount : 0;
  const deletesLeft = active ? record.maxDeletes - record.deleteCount : 0;

  return (
    <>
      {flash && <Alert variant="success" dismissible onClose={() => setFlash('')}><i className="bi bi-check-circle me-2" />{flash}</Alert>}
      {error && <Alert variant="danger" dismissible onClose={() => setError('')}>{error}</Alert>}

      {!active && (
        <Card className="text-center py-5">
          <Card.Body>
            <i className="bi bi-people display-4 text-primary" />
            <h1 className="h4 mt-3">{record ? 'Your record was deleted' : 'You have not registered your next of kin yet'}</h1>
            <p className="text-muted mx-auto" style={{ maxWidth: 520 }}>
              Record your parents, your wife and your children so the group can support you under the welfare provisions of the constitution.
              {record && ` Your edit and deletion counts carry over (${record.editCount} of ${record.maxEdits} edits and ${record.deleteCount} of ${record.maxDeletes} deletions used).`}
            </p>
            {full
              ? <Alert variant="warning" className="mx-auto mb-0" style={{ maxWidth: 520 }}><i className="bi bi-lock me-2" />{CAP_FULL_MESSAGE}</Alert>
              : <Link to="/record" className="btn btn-primary btn-lg"><i className="bi bi-plus-circle me-2" />Register next of kin</Link>}
            {!record && !full && (
              <p className="small text-muted mt-3 mb-0">
                You sign the form on the registration page. After registering you can edit the record up to {LIMITS.maxEdits} times and delete it {LIMITS.maxDeletes} time.
              </p>
            )}
          </Card.Body>
        </Card>
      )}

      {active && (
        <>
          <div className="d-flex flex-wrap justify-content-between align-items-start gap-3 mb-3">
            <div>
              <h1 className="h3 mb-1">My next of kin record</h1>
              <div className="text-muted small">
                Reference {recordReference(user.uid)} · Last updated {formatDateTime(record.updatedAt)}
              </div>
            </div>
            <div className="d-flex flex-wrap gap-2">
              <Button variant="outline-primary" onClick={() => setShowPreview(true)}><i className="bi bi-eye me-1" />Preview PDF</Button>
              <Button variant="outline-primary" onClick={download} disabled={busy}>
                {busy ? <Spinner size="sm" className="me-1" /> : <i className="bi bi-download me-1" />}Download PDF
              </Button>
              <Link to="/record" className={`btn btn-primary${editsLeft <= 0 ? ' disabled' : ''}`} aria-disabled={editsLeft <= 0}
                tabIndex={editsLeft <= 0 ? -1 : undefined} title={editsLeft <= 0 ? 'No edits left' : 'Edit your record'}>
                <i className="bi bi-pencil-square me-1" />Edit
              </Link>
              <Button variant="outline-danger" disabled={deletesLeft <= 0} title={deletesLeft <= 0 ? 'No deletions left' : 'Delete your record'} onClick={() => setShowDelete(true)}>
                <i className="bi bi-trash me-1" />Delete
              </Button>
            </div>
          </div>

          <Card className="mb-3">
            <Card.Body>
              <Row className="g-3">
                <Col md={6}><QuotaMeter label="Edits" used={record.editCount} max={record.maxEdits} /></Col>
                <Col md={6}><QuotaMeter label="Deletions" used={record.deleteCount} max={record.maxDeletes} /></Col>
              </Row>
              {(editsLeft <= 0 || deletesLeft <= 0) && (
                <div className="small text-muted mt-3">
                  <i className="bi bi-info-circle me-1" />Need a change after your allowance is used up? Ask a group official (admin) to grant more.
                </div>
              )}
            </Card.Body>
          </Card>

          {sig === null && (
            <Alert variant="warning">
              <i className="bi bi-pen me-2" />Your record has no signature yet. {editsLeft > 0
                ? 'Edit your record and sign at the bottom of the form.'
                : 'Ask a group official (admin) to grant you an edit so you can sign it.'}
            </Alert>
          )}
          <SignatureField
            readOnly
            title="My signature"
            help="You sign your record on the registration form. It is printed on the “Member signature” line of your PDF. To change it, edit your record and sign again."
            emptyText="No signature yet."
            value={sig}
          />
          <div className="mb-3" />

          <RecordSummary record={record} emailVerified={user.emailVerified} />
          <PdfPreviewModal show={showPreview} record={record} onHide={() => setShowPreview(false)} />

          <Modal show={showDelete} onHide={() => !busy && setShowDelete(false)} centered>
            <Modal.Header closeButton><Modal.Title className="h5">Delete your record?</Modal.Title></Modal.Header>
            <Modal.Body>
              <p>
                This erases your parents, wife and children details. It uses <strong>1 of your {record.maxDeletes}</strong> deletion
                {record.maxDeletes === 1 ? '' : 's'} ({deletesLeft} left). You can register again afterwards, but your used edits are not reset.
              </p>
              <Form.Check id="understood" type="checkbox" label="I understand this cannot be undone." checked={understood} onChange={(e) => setUnderstood(e.target.checked)} />
            </Modal.Body>
            <Modal.Footer>
              <Button variant="light" onClick={() => setShowDelete(false)} disabled={busy}>Cancel</Button>
              <Button variant="danger" onClick={confirmDelete} disabled={!understood || busy}>
                {busy && <Spinner size="sm" className="me-2" />}Delete record
              </Button>
            </Modal.Footer>
          </Modal>
        </>
      )}
    </>
  );
}
