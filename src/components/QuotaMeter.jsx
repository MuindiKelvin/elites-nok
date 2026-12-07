import { ProgressBar } from 'react-bootstrap';

export default function QuotaMeter({ label, used, max }) {
  const left = Math.max(max - used, 0);
  return (
    <div className="quota">
      <div className="d-flex justify-content-between small mb-1">
        <span className="fw-medium">{label}</span>
        <span className={left === 0 ? 'text-danger fw-medium' : 'text-muted'}>
          {used} of {max} used · {left} left
        </span>
      </div>
      <ProgressBar now={max ? (used / max) * 100 : 100} variant={left === 0 ? 'danger' : 'primary'} />
    </div>
  );
}
