/** Shown next to an email address that has been verified.
 *  `compact` shows only a green tick (no text) - used in the top bar. */
export default function VerifiedBadge({ className = '', compact = false }) {
  if (compact) {
    return (
      <i
        className={`bi bi-patch-check-fill verified-tick ${className}`}
        role="img"
        aria-label="Verified"
        title="Verified"
      />
    );
  }
  return (
    <span className={`badge badge-verified ${className}`} title="This email address has been verified">
      <i className="bi bi-patch-check-fill me-1" />Verified
    </span>
  );
}
