import { useState } from 'react';
import { Button, Card } from 'react-bootstrap';
import SignatureDialog from './SignatureDialog';
import { formatDate } from '../utils/format';

export const DECLARATION =
  'I declare that the information above is true and complete to the best of my knowledge. By signing I confirm it, and I agree my signature may be printed on my next of kin record PDF.';

/**
 * The signature section of the registration / edit form: the member signs on the page where they fill in their data.
 *
 *  value     undefined while the saved signature is loading, null when there is none, otherwise
 *            { dataUrl, method, updatedAt, changed }  (changed = made or replaced on this page and not stored yet)
 *  onChange  receives { dataUrl, method, changed: true } when the member signs; nothing is stored until the form is
 *            saved (the record and the signature are written together).
 *  error     message shown under the signature box (the form refuses to save without a signature)
 *  readOnly  only shows the signature (admins editing a member's record, and the member's dashboard): nobody can sign
 *            for a member, and a member changes their signature by editing the record.
 *  title / help / emptyText  optional wording for the read-only view.
 */
export default function SignatureField({
  value, onChange, error, memberName = '', readOnly = false, title, help, emptyText,
}) {
  const [open, setOpen] = useState(false);

  const onSave = async ({ dataUrl, method }) => {
    onChange?.({ dataUrl, method, changed: true });
    setOpen(false);
  };

  const loading = value === undefined;
  let note = '';
  if (value?.changed) note = 'New signature. It is saved when you save this form.';
  else if (value?.updatedAt) {
    note = readOnly ? `Signed on ${formatDate(value.updatedAt)}.` : `Saved signature from ${formatDate(value.updatedAt)}. Keep it, or change it if you prefer.`;
  }
  else if (value) note = 'Saved signature.';

  return (
    <Card className="mb-3 signature-field">
      <Card.Header>
        <i className="bi bi-pen me-2" />{title || (readOnly ? 'Member signature' : 'Your signature')}
        {!readOnly && <span className="text-danger"> *</span>}
      </Card.Header>
      <Card.Body>
        {(readOnly ? help : DECLARATION) && <p className="small text-muted mb-3">{readOnly ? help : DECLARATION}</p>}

        <div className={`sig-preview${error ? ' is-invalid' : ''}`} tabIndex={-1}>
          {loading && <span className="text-muted small">Loading your signature…</span>}
          {!loading && value && <img src={value.dataUrl} alt="Signature preview" />}
          {!loading && !value && (
            <span className="text-muted small">
              <i className="bi bi-info-circle me-1" />
              {readOnly ? (emptyText || 'The member has not signed yet.') : 'No signature yet. Sign here to save your record.'}
            </span>
          )}
        </div>
        {error && <div className="invalid-feedback">{error}</div>}
        {!loading && value && <div className="small text-muted mt-1">{note}</div>}

        {!readOnly && !loading && (
          <div className="mt-3">
            <Button variant={value ? 'outline-primary' : 'primary'} onClick={() => setOpen(true)}>
              <i className={`bi ${value ? 'bi-arrow-repeat' : 'bi-pen'} me-1`} />{value ? 'Change signature' : 'Sign here'}
            </Button>
          </div>
        )}
      </Card.Body>

      {!readOnly && (
        <SignatureDialog
          show={open}
          onHide={() => setOpen(false)}
          onSave={onSave}
          title="Sign your record"
          nameLabel="Your full name"
          defaultName={memberName}
          consent="I confirm this is my own signature and I agree it may be printed on my next of kin record PDF."
        />
      )}
    </Card>
  );
}
