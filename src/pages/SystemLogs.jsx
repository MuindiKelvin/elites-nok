import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Badge, Button, Card, Col, Form, InputGroup, Row, Spinner, Table } from 'react-bootstrap';
import { logEvent, logsError, subscribeLogs } from '../services/logs';
import { LOG_ACTIONS, LOG_CATEGORIES, aboutText, logAbout, logActionMeta, nameDirectory } from '../utils/logActions';
import { downloadCsv } from '../utils/csv';
import { formatDate, toDate } from '../utils/format';
import Pager from '../components/Pager';
import { usePagination } from '../hooks/usePagination';

const PAGE = 200; // entries loaded from the server at a time (the table itself shows them page by page, see Pager)

const PERIODS = [
  ['all', 'All loaded'],
  ['today', 'Today'],
  ['7d', 'Last 7 days'],
  ['30d', 'Last 30 days'],
];

const stamp = (value) => {
  const d = toDate(value);
  return d ? `${formatDate(d)}, ${d.toLocaleTimeString('en-GB')}` : '—';
};

const startOfToday = () => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d.getTime();
};

function periodStart(period) {
  const day = 24 * 60 * 60 * 1000;
  if (period === 'today') return startOfToday();
  if (period === '7d') return startOfToday() - 6 * day;
  if (period === '30d') return startOfToday() - 29 * day;
  return 0;
}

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

function EventBadge({ action }) {
  const meta = logActionMeta(action);
  return (
    <Badge bg={meta.variant} text={meta.variant === 'warning' ? 'dark' : undefined} className="fw-medium text-wrap text-start">
      <i className={`bi ${meta.icon} me-1`} />{meta.label}
    </Badge>
  );
}

function About({ about }) {
  if (!about.email && !about.name) return <span className="small">{about.note || '—'}</span>;
  return (
    <>
      {about.name && <div className="fw-medium">{about.name}</div>}
      <div className="small text-muted text-break">{about.email}</div>
      {about.note && <span className="badge text-bg-light border fw-normal mt-1">{about.note}</span>}
    </>
  );
}

function Person({ name, email }) {
  return (
    <>
      {name && <div className="fw-medium">{name}</div>}
      <div className="small text-muted text-break">{email || '—'}</div>
    </>
  );
}

export default function SystemLogs() {
  const [max, setMax] = useState(PAGE);
  const [logs, setLogs] = useState(null);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('all');
  const [period, setPeriod] = useState('all');

  // Realtime. When "Load more" raises `max` the old rows stay on screen until the bigger list arrives.
  useEffect(
    () => subscribeLogs(max, (rows) => { setLogs(rows); setError(''); }, (err) => { setError(logsError(err)); setLogs((prev) => prev || []); }),
    [max],
  );

  const stats = useMemo(() => {
    const since = startOfToday();
    const today = (logs || []).filter((l) => (toDate(l.createdAt)?.getTime() || 0) >= since);
    return {
      events: today.length,
      signIns: today.filter((l) => l.action === 'sign_in').length,
      admin: today.filter((l) => l.category === 'admin').length,
      people: new Set(today.map((l) => l.actorUid)).size,
    };
  }, [logs]);

  const names = useMemo(() => nameDirectory(logs || []), [logs]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const from = periodStart(period);
    return (logs || []).filter((l) => {
      if (category !== 'all' && l.category !== category) return false;
      if (from && (toDate(l.createdAt)?.getTime() || 0) < from) return false;
      if (!q) return true;
      const label = LOG_ACTIONS[l.action]?.label || l.action;
      return `${label} ${l.action} ${l.actorName} ${l.actorEmail} ${aboutText(logAbout(l, names))} ${l.details}`.toLowerCase().includes(q);
    });
  }, [logs, query, category, period, names]);

  const listRef = useRef(null);
  const pager = usePagination(filtered, { initialSize: 25, resetKey: `${query}|${category}|${period}` });

  if (logs === null) {
    return <div className="d-flex justify-content-center py-5"><Spinner animation="border" variant="primary" /></div>;
  }

  const exportCsv = () => {
    const head = ['Time', 'Event', 'Category', 'Done by (name)', 'Done by (email)', 'About', 'Details', 'Log ID'];
    const body = filtered.map((l) => [
      stamp(l.createdAt), logActionMeta(l.action).label, LOG_CATEGORIES[l.category] || l.category,
      l.actorName, l.actorEmail, aboutText(logAbout(l, names)), l.details, l.id,
    ]);
    downloadCsv(`Elites_System_Logs_${new Date().toISOString().slice(0, 10)}.csv`, [head, ...body]);
    logEvent('logs_export', { details: `${body.length} entries` });
  };

  const hasMore = logs.length >= max;

  return (
    <>
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-1">
        <h1 className="h3 mb-0">System logs</h1>
        <Button variant="outline-primary" onClick={exportCsv} disabled={!filtered.length}>
          <i className="bi bi-filetype-csv me-1" />Export CSV
        </Button>
      </div>
      <p className="text-muted small mb-3">
        <i className="bi bi-lock me-1" />Restricted page. A record of who signed in and what was changed, newest first, updating live.
        Entries cannot be edited or deleted from the app.
      </p>
      {error && <Alert variant="danger" dismissible onClose={() => setError('')}>{error}</Alert>}

      <Row className="g-3 mb-4">
        <Col xs={6} lg={3}><Stat icon="bi-activity" label="Events today" value={stats.events} /></Col>
        <Col xs={6} lg={3}><Stat icon="bi-box-arrow-in-right" label="Sign-ins today" value={stats.signIns} /></Col>
        <Col xs={6} lg={3}><Stat icon="bi-shield-check" label="Admin actions today" value={stats.admin} /></Col>
        <Col xs={6} lg={3}><Stat icon="bi-people" label="People active today" value={stats.people} /></Col>
      </Row>

      <Card ref={listRef}>
        <Card.Header>
          <Row className="g-2">
            <Col md={5}>
              <InputGroup>
                <InputGroup.Text><i className="bi bi-search" /></InputGroup.Text>
                <Form.Control placeholder="Search name, email, event or details" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search logs" />
              </InputGroup>
            </Col>
            <Col sm={6} md={4}>
              <Form.Select value={category} onChange={(e) => setCategory(e.target.value)} aria-label="Filter by category">
                <option value="all">All categories</option>
                {Object.entries(LOG_CATEGORIES).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </Form.Select>
            </Col>
            <Col sm={6} md={3}>
              <Form.Select value={period} onChange={(e) => setPeriod(e.target.value)} aria-label="Filter by period">
                {PERIODS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </Form.Select>
            </Col>
          </Row>
        </Card.Header>

        {/* Tablet / desktop: table */}
        <div className="table-responsive d-none d-md-block">
          <Table hover className="mb-0">
            <thead>
              <tr><th className="text-nowrap">Time</th><th>Event</th><th>Done by</th><th>About</th><th>Details</th></tr>
            </thead>
            <tbody>
              {filtered.length === 0 && (
                <tr><td colSpan={5} className="text-center text-muted py-4">{logs.length ? 'No entries match your filters.' : 'Nothing has been logged yet.'}</td></tr>
              )}
              {pager.pageItems.map((l) => (
                <tr key={l.id}>
                  <td className="small text-nowrap">{stamp(l.createdAt)}</td>
                  <td><EventBadge action={l.action} /></td>
                  <td><Person name={l.actorName} email={l.actorEmail} /></td>
                  <td><About about={logAbout(l, names)} /></td>
                  <td className="small text-break">{l.details || '—'}</td>
                </tr>
              ))}
            </tbody>
          </Table>
        </div>

        {/* Phones: cards */}
        <div className="d-md-none p-2 d-grid gap-2">
          {filtered.length === 0 && <div className="text-center text-muted py-3">{logs.length ? 'No entries match your filters.' : 'Nothing has been logged yet.'}</div>}
          {pager.pageItems.map((l) => (
            <div key={l.id} className="user-card">
              <div className="d-flex justify-content-between align-items-start gap-2 mb-2">
                <EventBadge action={l.action} />
                <span className="small text-muted text-end">{stamp(l.createdAt)}</span>
              </div>
              <Person name={l.actorName} email={l.actorEmail} />
              <div className="small mt-1"><span className="text-muted">About:</span> <span className="text-break">{aboutText(logAbout(l, names))}</span></div>
              {l.details && <div className="small mt-1 text-break">{l.details}</div>}
            </div>
          ))}
        </div>

        <Pager {...pager} noun={filtered.length === 1 ? 'entry' : 'entries'} scrollRef={listRef} />

        <Card.Footer className="d-flex flex-wrap justify-content-between align-items-center gap-2 small text-muted">
          <span>{logs.length} {logs.length === 1 ? 'entry' : 'entries'} loaded from the server, newest first.</span>
          {hasMore && (
            <Button size="sm" variant="outline-secondary" onClick={() => setMax((m) => m + PAGE)}>
              <i className="bi bi-arrow-down-circle me-1" />Load {PAGE} older
            </Button>
          )}
        </Card.Footer>
      </Card>

      <p className="small text-muted mt-3 mb-0">
        Not recorded: failed or mistyped sign-in attempts (nobody is signed in yet, so there is no one to attribute them to).
        Page views and PDF previews are not recorded either.
      </p>
    </>
  );
}
