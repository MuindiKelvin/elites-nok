import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Badge, Button, ButtonGroup, Card, Col, Form, InputGroup, Modal, Row, Spinner } from 'react-bootstrap';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  deleteRecordPermanently, friendlyError, grantExtraDelete, grantExtraEdit, subscribeAllRecords,
} from '../services/records';
import { syncMemberCount } from '../services/members';
import { downloadRecordPdf } from '../utils/pdfActions';
import { formatDateTime, memberName, toDate } from '../utils/format';
import { MEMBER_CAP } from '../config';
import PdfPreviewModal from '../components/PdfPreviewModal';
import AllRecordsPdf from '../components/AllRecordsPdf';
import SignatureCard from '../components/SignatureCard';
import CardGrid, { Fact } from '../components/CardGrid';
import Pager from '../components/Pager';
import { usePagination } from '../hooks/usePagination';
import { useAuth } from '../context/AuthContext';
import { deleteSecretarySignature, getSecretarySignature, saveSecretarySignature } from '../services/signatures';

function Stat({ icon, label, value, note }) {
  return (
    <Card className="stat-card h-100">
      <Card.Body className="d-flex align-items-center gap-3">
        <i className={`bi ${icon} fs-2 text-primary`} />
        <div>
          <div className="stat-value">{value}</div>
          <div className="text-muted small">{label}{note ? ` · ${note}` : ''}</div>
        </div>
      </Card.Body>
    </Card>
  );
}

export default function AdminDashboard() {
  const { user } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [flash, setFlash] = useState(location.state?.flash || '');
  const [records, setRecords] = useState(null);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [preview, setPreview] = useState(null);
  const [toDelete, setToDelete] = useState(null);
  const [busyId, setBusyId] = useState('');

  useEffect(() => {
    if (location.state?.flash) navigate(location.pathname, { replace: true, state: null });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(
    () =>
      subscribeAllRecords(
        (rows) => setRecords(rows),
        (err) => { setError(friendlyError(err)); setRecords([]); },
      ),
    [],
  );

  // Keep the member counter (which enforces the member limit) equal to the real number of records.
  const loaded = records !== null;
  useEffect(() => {
    if (loaded) syncMemberCount().catch(() => {});
  }, [loaded]);

  const sorted = useMemo(
    () => [...(records || [])].sort((a, b) => (toDate(b.updatedAt)?.getTime() || 0) - (toDate(a.updatedAt)?.getTime() || 0)),
    [records],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return sorted;
    return sorted.filter((r) => `${memberName(r)} ${r.ownerEmail} ${r.member?.idNumber || ''}`.toLowerCase().includes(q));
  }, [sorted, query]);

  const listRef = useRef(null);
  const pager = usePagination(filtered, { resetKey: query });

  const active = (records || []).filter((r) => r.status === 'active');
  const stats = {
    total: records?.length || 0,
    active: active.length,
    children: active.reduce((n, r) => n + (r.children?.length || 0), 0),
    wives: active.filter((r) => r.hasWife).length,
  };

  const act = async (id, fn, okMessage) => {
    setBusyId(id);
    setError('');
    try {
      await fn();
      if (okMessage) setFlash(okMessage);
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setBusyId('');
    }
  };

  if (records === null) {
    return <div className="d-flex justify-content-center py-5"><Spinner animation="border" variant="primary" /></div>;
  }

  return (
    <>
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
        <h1 className="h3 mb-0">All member records</h1>
        <div className="d-flex flex-wrap gap-2"><AllRecordsPdf records={records} onError={setError} /></div>
      </div>
      {flash && <Alert variant="success" dismissible onClose={() => setFlash('')}>{flash}</Alert>}
      {error && <Alert variant="danger" dismissible onClose={() => setError('')}>{error}</Alert>}

      <Row className="g-3 mb-4">
        <Col xs={6} lg={3}><Stat icon="bi-people" label="Registered" value={`${stats.total} / ${MEMBER_CAP}`} note="member limit" /></Col>
        <Col xs={6} lg={3}><Stat icon="bi-file-earmark-check" label="Active records" value={stats.active} /></Col>
        <Col xs={6} lg={3}><Stat icon="bi-balloon-heart" label="Children recorded" value={stats.children} /></Col>
        <Col xs={6} lg={3}><Stat icon="bi-heart" label="Wives recorded" value={stats.wives} /></Col>
      </Row>

      <Row className="g-3 mb-4">
        <Col lg={6}>
          <SignatureCard
            icon="bi-patch-check"
            title="Secretary signature"
            help="Attached to the “Secretary signature” line of the PDFs that admins preview or download (one member or all records), with the name and date. Only admins can create, replace or even see it: members sign their own record on the form, and their own PDF keeps the Secretary line blank."
            nameLabel="Secretary’s full name (printed under the signature)"
            showName
            defaultName={user.displayName || ''}
            consent="I confirm this is the Secretary’s signature and that it may be printed on members’ next of kin record PDFs."
            load={getSecretarySignature}
            save={(p) => saveSecretarySignature(p, user.email)}
            remove={deleteSecretarySignature}
          />
        </Col>
      </Row>

      <Card ref={listRef}>
        <Card.Header>
          <InputGroup>
            <InputGroup.Text><i className="bi bi-search" /></InputGroup.Text>
            <Form.Control placeholder="Search by name, email or ID number" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search records" />
          </InputGroup>
        </Card.Header>
        <CardGrid empty={filtered.length === 0 ? (records.length ? 'No records match your search.' : 'No one has registered yet.') : null}>
          {pager.pageItems.map((r) => {
            const isActive = r.status === 'active';
            const busy = busyId === r.id;
            return (
              <div key={r.id} className={`user-card data-card${isActive ? '' : ' is-muted'}`}>
                <div className="d-flex justify-content-between align-items-start gap-2">
                  <div style={{ minWidth: 0 }}>
                    <div className="fw-medium text-break">{memberName(r)}</div>
                    <div className="small text-muted text-break">{r.ownerEmail}</div>
                  </div>
                  <div className="flex-shrink-0">{isActive ? <Badge bg="success">Active</Badge> : <Badge bg="secondary">Deleted by member</Badge>}</div>
                </div>

                <div className="facts">
                  <Fact label="Children">{isActive ? r.children?.length || 0 : '—'}</Fact>
                  <Fact label="Updated">{formatDateTime(r.updatedAt)}</Fact>
                  <Fact label="Edits">{r.editCount} / {r.maxEdits}</Fact>
                  <Fact label="Deletions">{r.deleteCount} / {r.maxDeletes}</Fact>
                </div>

                <div className="data-card-actions">
                  <ButtonGroup size="sm">
                    <Button variant="outline-primary" title="Preview PDF" aria-label="Preview PDF" disabled={!isActive} onClick={() => setPreview(r)}><i className="bi bi-eye" /></Button>
                    <Button variant="outline-primary" title="Download PDF" aria-label="Download PDF" disabled={!isActive || busy}
                      onClick={() => act(r.id, () => downloadRecordPdf(r, { admin: true }))}><i className="bi bi-download" /></Button>
                    <Link title="Edit record" aria-label="Edit record" to={`/admin/records/${r.id}/edit`} className={`btn btn-outline-primary${isActive ? '' : ' disabled'}`}
                      aria-disabled={!isActive} tabIndex={isActive ? undefined : -1}><i className="bi bi-pencil-square" /></Link>
                  </ButtonGroup>
                  <ButtonGroup size="sm">
                    <Button variant="outline-secondary" title="Grant one more edit" disabled={busy}
                      onClick={() => act(r.id, () => grantExtraEdit(r.id, r.ownerEmail), `Granted 1 extra edit to ${memberName(r)}.`)}>+1 edit</Button>
                    <Button variant="outline-secondary" title="Grant one more deletion" disabled={busy}
                      onClick={() => act(r.id, () => grantExtraDelete(r.id, r.ownerEmail), `Granted 1 extra deletion to ${memberName(r)}.`)}>+1 delete</Button>
                  </ButtonGroup>
                  <Button size="sm" variant="outline-danger" title="Delete permanently" aria-label="Delete permanently" disabled={busy} onClick={() => setToDelete(r)}>
                    <i className="bi bi-trash" />
                  </Button>
                </div>
              </div>
            );
          })}
        </CardGrid>
        <Pager {...pager} noun={filtered.length === 1 ? 'record' : 'records'} scrollRef={listRef} />
      </Card>

      <PdfPreviewModal show={!!preview} record={preview} onHide={() => setPreview(null)} admin />

      <Modal show={!!toDelete} onHide={() => setToDelete(null)} centered>
        <Modal.Header closeButton><Modal.Title className="h5">Delete permanently?</Modal.Title></Modal.Header>
        <Modal.Body>
          This removes <strong>{toDelete && memberName(toDelete)}</strong>’s record completely, including their edit and deletion history.
          The member can then register from scratch with fresh limits. This cannot be undone.
        </Modal.Body>
        <Modal.Footer>
          <Button variant="light" onClick={() => setToDelete(null)}>Cancel</Button>
          <Button variant="danger" onClick={() => { const r = toDelete; setToDelete(null); act(r.id, () => deleteRecordPermanently(r.id, r.ownerEmail), `Deleted the record for ${memberName(r)}.`); }}>
            Delete permanently
          </Button>
        </Modal.Footer>
      </Modal>
    </>
  );
}
