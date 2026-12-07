import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Badge, Button, ButtonGroup, Card, Col, Form, InputGroup, Modal, Row, Spinner, Table } from 'react-bootstrap';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { removeUserData, setSuspended, subscribeAllProfiles } from '../services/profiles';
import { deleteRecordPermanently, friendlyError, subscribeAllRecords } from '../services/records';
import { downloadRecordPdf } from '../utils/pdfActions';
import { downloadCsv } from '../utils/csv';
import { formatDateTime, toDate } from '../utils/format';
import { isAdminEmail } from '../config';
import { logEvent } from '../services/logs';
import Avatar from '../components/Avatar';
import PdfPreviewModal from '../components/PdfPreviewModal';
import AllRecordsPdf from '../components/AllRecordsPdf';
import VerifiedBadge from '../components/VerifiedBadge';
import Pager from '../components/Pager';
import { usePagination } from '../hooks/usePagination';

const FILTERS = [
  ['all', 'All users'],
  ['registered', 'With a record'],
  ['none', 'No record yet'],
  ['suspended', 'Suspended'],
  ['admins', 'Admins'],
];

function Stat({ icon, label, value }) {
  return (
    <Card className="stat-card h-100">
      <Card.Body className="d-flex align-items-center gap-3">
        <i className={`bi ${icon} fs-2 text-primary`} />
        <div>
          <div className="stat-value">{value}</div>
          <div className="text-muted small">{label}</div>
        </div>
      </Card.Body>
    </Card>
  );
}

const recordLabel = (u) => {
  if (!u.record) return 'No record';
  return u.record.status === 'active' ? 'Registered' : 'Deleted by member';
};

function StatusBadges({ u }) {
  return (
    <>
      {u.isAdmin && <Badge bg="dark" className="me-1">Admin</Badge>}
      {u.suspended ? <Badge bg="danger">Suspended</Badge> : <Badge bg="success">Active</Badge>}
      {u.verified && <VerifiedBadge className="ms-1" />}
    </>
  );
}

function RecordBadge({ u }) {
  if (!u.record) return <Badge bg="light" text="dark" className="border">No record</Badge>;
  if (u.record.status === 'active') return <Badge bg="primary">Registered</Badge>;
  return <Badge bg="secondary">Deleted by member</Badge>;
}

export default function AdminUsers() {
  const { user: me } = useAuth();
  const [profiles, setProfiles] = useState(null);
  const [records, setRecords] = useState(null);
  const [error, setError] = useState('');
  const [flash, setFlash] = useState('');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');
  const [preview, setPreview] = useState(null);
  const [confirm, setConfirm] = useState(null); // { type: 'record' | 'user', u }
  const [busyId, setBusyId] = useState('');

  useEffect(() => subscribeAllProfiles(setProfiles, (err) => { setError(friendlyError(err)); setProfiles([]); }), []);
  useEffect(() => subscribeAllRecords(setRecords, (err) => { setError(friendlyError(err)); setRecords([]); }), []);

  // One row per person: their profile plus their record. Records of people who registered before profiles
  // existed (and have not signed in since) still appear, so admins really see ALL users.
  const rows = useMemo(() => {
    if (!profiles || !records) return null;
    const map = new Map();
    profiles.forEach((p) => map.set(p.id, {
      uid: p.id, email: p.email || '', name: p.displayName || '', photoURL: p.photoURL || '', provider: p.provider || '',
      createdAt: p.createdAt, lastLoginAt: p.lastLoginAt, suspended: p.suspended === true, hasProfile: true, verified: p.emailVerified === true, record: null,
    }));
    records.forEach((r) => {
      const hit = map.get(r.id);
      if (hit) {
        hit.record = r;
        if (!hit.name) hit.name = r.member?.fullName || r.ownerName || '';
      } else {
        map.set(r.id, {
          uid: r.id, email: r.ownerEmail || '', name: r.member?.fullName || r.ownerName || '', photoURL: '', provider: '',
          createdAt: r.createdAt, lastLoginAt: null, suspended: false, hasProfile: false, verified: false, record: r,
        });
      }
    });
    return [...map.values()]
      .map((u) => ({ ...u, isAdmin: isAdminEmail(u.email) }))
      .sort((a, b) => (toDate(b.lastLoginAt || b.createdAt)?.getTime() || 0) - (toDate(a.lastLoginAt || a.createdAt)?.getTime() || 0));
  }, [profiles, records]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (rows || []).filter((u) => {
      if (filter === 'registered' && u.record?.status !== 'active') return false;
      if (filter === 'none' && u.record?.status === 'active') return false;
      if (filter === 'suspended' && !u.suspended) return false;
      if (filter === 'admins' && !u.isAdmin) return false;
      if (!q) return true;
      return `${u.name} ${u.email} ${u.record?.member?.idNumber || ''}`.toLowerCase().includes(q);
    });
  }, [rows, query, filter]);

  const listRef = useRef(null);
  const pager = usePagination(filtered, { initialSize: 10, resetKey: `${query}|${filter}` });

  if (rows === null) {
    return <div className="d-flex justify-content-center py-5"><Spinner animation="border" variant="primary" /></div>;
  }

  const stats = {
    total: rows.length,
    registered: rows.filter((u) => u.record?.status === 'active').length,
    none: rows.filter((u) => u.record?.status !== 'active').length,
    suspended: rows.filter((u) => u.suspended).length,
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

  const label = (u) => u.name || u.email;

  const exportCsv = () => {
    const head = ['Name', 'Username (email)', 'Email verified', 'Sign-in method', 'Role', 'Account status', 'Joined', 'Last sign-in',
      'Record status', 'Children', 'Has wife', 'Edits used', 'Edits allowed', 'Deletions used', 'Deletions allowed'];
    const body = filtered.map((u) => {
      const r = u.record;
      const active = r?.status === 'active';
      return [
        u.name, u.email, u.hasProfile ? (u.verified ? 'Yes' : 'No') : 'Unknown', u.provider || '', u.isAdmin ? 'Admin' : 'Member', u.suspended ? 'Suspended' : 'Active',
        formatDateTime(u.createdAt), formatDateTime(u.lastLoginAt), recordLabel(u),
        active ? r.children?.length || 0 : '', active ? (r.hasWife ? 'Yes' : 'No') : '',
        r ? r.editCount : '', r ? r.maxEdits : '', r ? r.deleteCount : '', r ? r.maxDeletes : '',
      ];
    });
    downloadCsv(`Elites_Users_${new Date().toISOString().slice(0, 10)}.csv`, [head, ...body]);
    logEvent('admin_export_users_csv', { details: `${body.length} users` });
  };

  const runConfirm = () => {
    const { type, u } = confirm;
    setConfirm(null);
    if (type === 'record') act(u.uid, () => deleteRecordPermanently(u.uid, u.email), `Deleted the record for ${label(u)}.`);
    else act(u.uid, () => removeUserData(u.uid, u.email), `Removed ${label(u)} (profile and record).`);
  };

  const actions = (u) => {
    const active = u.record?.status === 'active';
    const busy = busyId === u.uid;
    return (
      <div className="d-flex flex-wrap gap-2 justify-content-md-end">
        <ButtonGroup size="sm">
          <Button variant="outline-primary" title="Preview PDF" aria-label="Preview PDF" disabled={!active} onClick={() => setPreview(u.record)}><i className="bi bi-eye" /></Button>
          <Button variant="outline-primary" title="Download PDF" aria-label="Download PDF" disabled={!active || busy}
            onClick={() => act(u.uid, () => downloadRecordPdf(u.record, { admin: true }))}><i className="bi bi-download" /></Button>
          <Link title="Edit record" aria-label="Edit record" to={`/admin/records/${u.uid}/edit`}
            className={`btn btn-outline-primary${active ? '' : ' disabled'}`} aria-disabled={!active} tabIndex={active ? undefined : -1}>
            <i className="bi bi-pencil-square" />
          </Link>
        </ButtonGroup>
        {!u.isAdmin && (
          <>
            <Button size="sm" variant={u.suspended ? 'outline-success' : 'outline-warning'} disabled={busy || !u.hasProfile}
              title={u.hasProfile ? (u.suspended ? 'Let this user sign in again' : 'Block this user from the app') : 'Available after the user signs in once'}
              onClick={() => act(u.uid, () => setSuspended(u.uid, !u.suspended, me.email, u.email),
                u.suspended ? `${label(u)} can use the app again.` : `${label(u)} is suspended.`)}>
              <i className={`bi ${u.suspended ? 'bi-play-circle' : 'bi-slash-circle'} me-1`} />{u.suspended ? 'Reactivate' : 'Suspend'}
            </Button>
            <Button size="sm" variant="outline-danger" title="Delete record permanently" aria-label="Delete record permanently"
              disabled={busy || !u.record} onClick={() => setConfirm({ type: 'record', u })}><i className="bi bi-file-earmark-x" /></Button>
            <Button size="sm" variant="outline-danger" title="Remove user (profile and record)" aria-label="Remove user"
              disabled={busy} onClick={() => setConfirm({ type: 'user', u })}><i className="bi bi-person-x" /></Button>
          </>
        )}
      </div>
    );
  };

  return (
    <>
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
        <h1 className="h3 mb-0">All users</h1>
        <div className="d-flex flex-wrap gap-2">
          <AllRecordsPdf records={records} onError={setError} />
          <Button variant="outline-primary" onClick={exportCsv} disabled={!filtered.length}>
            <i className="bi bi-filetype-csv me-1" />Export CSV
          </Button>
        </div>
      </div>
      {flash && <Alert variant="success" dismissible onClose={() => setFlash('')}>{flash}</Alert>}
      {error && <Alert variant="danger" dismissible onClose={() => setError('')}>{error}</Alert>}

      <Row className="g-3 mb-4">
        <Col xs={6} lg={3}><Stat icon="bi-people" label="Users" value={stats.total} /></Col>
        <Col xs={6} lg={3}><Stat icon="bi-file-earmark-check" label="With a record" value={stats.registered} /></Col>
        <Col xs={6} lg={3}><Stat icon="bi-hourglass-split" label="No record yet" value={stats.none} /></Col>
        <Col xs={6} lg={3}><Stat icon="bi-slash-circle" label="Suspended" value={stats.suspended} /></Col>
      </Row>

      <Card ref={listRef}>
        <Card.Header>
          <Row className="g-2">
            <Col md={8}>
              <InputGroup>
                <InputGroup.Text><i className="bi bi-search" /></InputGroup.Text>
                <Form.Control placeholder="Search by name, email or ID number" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search users" />
              </InputGroup>
            </Col>
            <Col md={4}>
              <Form.Select value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="Filter users">
                {FILTERS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </Form.Select>
            </Col>
          </Row>
        </Card.Header>

        {/* Tablet / desktop: table */}
        <div className="table-responsive d-none d-md-block">
          <Table hover className="mb-0">
            <thead>
              <tr><th>User</th><th>Status</th><th>Record</th><th>Joined</th><th>Last sign-in</th><th className="text-end">Actions</th></tr>
            </thead>
            <tbody>
              {filtered.length === 0 && <tr><td colSpan={6} className="text-center text-muted py-4">No users match.</td></tr>}
              {pager.pageItems.map((u) => (
                <tr key={u.uid} className={u.suspended ? 'text-muted' : ''}>
                  <td>
                    <div className="d-flex align-items-center gap-2">
                      <Avatar name={u.name} email={u.email} photoURL={u.photoURL} size={36} />
                      <div className="min-w-0">
                        <div className="fw-medium">{u.name || '—'}</div>
                        <div className="small text-muted text-break">
                          {u.email}{u.provider && <i className={`bi ${u.provider === 'google' ? 'bi-google' : 'bi-envelope'} ms-2`} title={u.provider === 'google' ? 'Google sign-in' : 'Email and password'} />}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td><StatusBadges u={u} /></td>
                  <td><RecordBadge u={u} /></td>
                  <td className="small">{formatDateTime(u.createdAt)}</td>
                  <td className="small">{u.hasProfile ? formatDateTime(u.lastLoginAt) : 'Not since update'}</td>
                  <td className="table-actions">{actions(u)}</td>
                </tr>
              ))}
            </tbody>
          </Table>
        </div>

        {/* Phones: cards */}
        <div className="d-md-none p-2 d-grid gap-2">
          {filtered.length === 0 && <div className="text-center text-muted py-3">No users match.</div>}
          {pager.pageItems.map((u) => (
            <div key={u.uid} className="user-card">
              <div className="d-flex align-items-center gap-2 mb-2">
                <Avatar name={u.name} email={u.email} photoURL={u.photoURL} size={40} />
                <div style={{ minWidth: 0 }}>
                  <div className="fw-medium text-break">{u.name || '—'}</div>
                  <div className="small text-muted text-break">{u.email}</div>
                </div>
              </div>
              <div className="d-flex flex-wrap gap-1 mb-2"><StatusBadges u={u} /><RecordBadge u={u} /></div>
              <div className="small text-muted mb-2">
                Joined {formatDateTime(u.createdAt)} · Last sign-in {u.hasProfile ? formatDateTime(u.lastLoginAt) : 'not since update'}
              </div>
              {actions(u)}
            </div>
          ))}
        </div>
        <Pager {...pager} noun={filtered.length === 1 ? 'user' : 'users'} scrollRef={listRef} />
      </Card>

      <PdfPreviewModal show={!!preview} record={preview} onHide={() => setPreview(null)} admin />

      <Modal show={!!confirm} onHide={() => setConfirm(null)} centered>
        <Modal.Header closeButton>
          <Modal.Title className="h5">{confirm?.type === 'record' ? 'Delete record permanently?' : 'Remove this user?'}</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          {confirm?.type === 'record' ? (
            <>This deletes <strong>{confirm && label(confirm.u)}</strong>’s record completely, including their edit and deletion history.
              They can register again from scratch. This cannot be undone.</>
          ) : (
            <>
              This deletes the profile and the record of <strong>{confirm && label(confirm.u)}</strong>. This cannot be undone.
              <div className="small text-muted mt-2">
                Their sign-in still exists in Firebase Authentication, so they could sign in again and start fresh. To block someone, use
                <strong> Suspend</strong> instead. To erase the sign-in itself, delete it in Firebase console → Authentication → Users.
              </div>
            </>
          )}
        </Modal.Body>
        <Modal.Footer>
          <Button variant="light" onClick={() => setConfirm(null)}>Cancel</Button>
          <Button variant="danger" onClick={runConfirm}>{confirm?.type === 'record' ? 'Delete record' : 'Remove user'}</Button>
        </Modal.Footer>
      </Modal>
    </>
  );
}
