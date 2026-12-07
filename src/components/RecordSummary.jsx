import { Badge, Card, Col, Row, Table } from 'react-bootstrap';
import { DOC_TYPES, formatIsoDate, formatLocation, isUnavailable } from '../utils/format';
import VerifiedBadge from './VerifiedBadge';

function Info({ rows }) {
  return (
    <dl className="info-list">
      {rows.map(([k, v]) => (
        <div key={k} style={{ display: 'contents' }}>
          <dt>{k}</dt>
          <dd>{v || '—'}</dd>
        </div>
      ))}
    </dl>
  );
}

function Parent({ title, icon, p = {} }) {
  if (isUnavailable(p)) {
    // The member never knew him: there are no details to show.
    return (
      <Card className="h-100">
        <Card.Header><i className={`bi ${icon} me-2`} />{title}</Card.Header>
        <Card.Body>
          <Info rows={[['Status', <Badge bg="warning" text="dark">Unavailable</Badge>]]} />
          <span className="text-muted small">Never known to the member. No details recorded.</span>
        </Card.Body>
      </Card>
    );
  }
  return (
    <Card className="h-100">
      <Card.Header><i className={`bi ${icon} me-2`} />{title}</Card.Header>
      <Card.Body>
        <Info
          rows={[
            ['Name', p.name],
            ['Status', p.status === 'deceased' ? <Badge bg="secondary">Deceased</Badge> : <Badge bg="success">Alive</Badge>],
            ['Location', formatLocation(p.location)],
            ['Phone', p.phone],
          ]}
        />
      </Card.Body>
    </Card>
  );
}

export default function RecordSummary({ record, emailVerified = false }) {
  const kids = record.children || [];
  return (
    <div className="d-grid gap-3">
      <Card>
        <Card.Header><i className="bi bi-person-badge me-2" />Principal member</Card.Header>
        <Card.Body>
          <Info rows={[['Full name', record.member?.fullName], ['National ID no.', record.member?.idNumber], ['Phone', record.member?.phone], ['Email', <>{record.ownerEmail}{emailVerified && <VerifiedBadge className="ms-2" />}</>]]} />
        </Card.Body>
      </Card>

      <Row className="g-3">
        <Col md={6}><Parent title="Father" icon="bi-person" p={record.father} /></Col>
        <Col md={6}><Parent title="Mother" icon="bi-person-heart" p={record.mother} /></Col>
      </Row>

      <Card>
        <Card.Header><i className="bi bi-heart me-2" />Wife</Card.Header>
        <Card.Body>
          {record.hasWife && record.wife ? (
            <Info rows={[['Full name', record.wife.fullName], ['National ID no.', record.wife.idNumber], ['Phone', record.wife.phone], ['Location', formatLocation(record.wife.location)]]} />
          ) : (
            <span className="text-muted">No wife recorded.</span>
          )}
        </Card.Body>
      </Card>

      <Card>
        <Card.Header><i className="bi bi-balloon-heart me-2" />Children ({kids.length})</Card.Header>
        {kids.length ? (
          <div className="table-responsive">
            <Table className="mb-0">
              <thead>
                <tr><th>#</th><th>Full name</th><th>Date of birth</th><th>Document</th><th>Number</th></tr>
              </thead>
              <tbody>
                {kids.map((c, i) => (
                  <tr key={`${c.docNo}-${i}`}>
                    <td>{i + 1}</td><td>{c.name}</td><td>{formatIsoDate(c.dob)}</td><td>{DOC_TYPES[c.docType]}</td><td>{c.docNo}</td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </div>
        ) : (
          <Card.Body className="text-muted">No children recorded.</Card.Body>
        )}
      </Card>
    </div>
  );
}
