import { useEffect, useState } from 'react';
import { Alert, Button, Card, Spinner } from 'react-bootstrap';
import SignatureDialog from './SignatureDialog';
import { formatDate } from '../utils/format';
import { downloadDataUrl, signatureFileName } from '../utils/signature';
import { signatureError } from '../services/signatures';

/**
 * A card to see, create/replace, export and remove one signature.
 *  load()          -> the saved signature document or null
 *  save(payload)   -> store { dataUrl, method, name }
 *  remove()        -> delete it
 */
export default function SignatureCard({
  icon = 'bi-pen', title, help, load, save, remove, defaultName, nameLabel, showName = false, consent, canEdit = true,
}) {
  const [sig, setSig] = useState(undefined); // undefined = loading
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');

  const refresh = async () => {
    try { setSig(await load()); } catch (e) { setSig(null); setError(signatureError(e)); }
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { refresh(); }, []);

  const onSave = async (payload) => {
    try {
      await save(payload);
    } catch (e) {
      throw new Error(signatureError(e));
    }
    setOpen(false);
    setOk('Signature saved. It will appear on the next PDF you preview or download.');
    setError('');
    await refresh();
  };

  const onRemove = async () => {
    if (!window.confirm('Remove this signature? The PDF will show a blank line again.')) return;
    setBusy(true); setOk(''); setError('');
    try { await remove(); setOk('Signature removed.'); await refresh(); } catch (e) { setError(signatureError(e)); } finally { setBusy(false); }
  };

  const exportPng = () => downloadDataUrl(sig.dataUrl, signatureFileName(sig.name || defaultName));

  return (
    <Card className="signature-card">
      <Card.Header className="d-flex align-items-center gap-2"><i className={`bi ${icon}`} />{title}</Card.Header>
      <Card.Body>
        {help && <p className="small text-muted mb-3">{help}</p>}
        {error && <Alert variant="danger" className="py-2" dismissible onClose={() => setError('')}>{error}</Alert>}
        {ok && <Alert variant="success" className="py-2" dismissible onClose={() => setOk('')}>{ok}</Alert>}

        {sig === undefined && <div className="text-center py-3"><Spinner size="sm" /></div>}

        {sig === null && (
          <div className="sig-preview mb-3"><span className="text-muted small"><i className="bi bi-info-circle me-1" />No signature yet. The line on the PDF stays blank.</span></div>
        )}
        {sig && (
          <div className="mb-3">
            <div className="sig-preview"><img src={sig.dataUrl} alt={`${title} preview`} /></div>
            <div className="small text-muted mt-1">
              {showName && sig.name ? <>{sig.name} · </> : null}Saved {formatDate(sig.updatedAt)}
            </div>
          </div>
        )}

        {sig !== undefined && canEdit && (
          <div className="d-flex flex-wrap gap-2">
            <Button variant="primary" onClick={() => setOpen(true)} disabled={busy}>
              <i className={`bi ${sig ? 'bi-arrow-repeat' : 'bi-plus-circle'} me-1`} />{sig ? 'Change signature' : 'Create signature'}
            </Button>
            {sig && <Button variant="outline-primary" onClick={exportPng}><i className="bi bi-download me-1" />Export PNG</Button>}
            {sig && <Button variant="outline-danger" onClick={onRemove} disabled={busy}><i className="bi bi-trash me-1" />Remove</Button>}
          </div>
        )}
      </Card.Body>
      <SignatureDialog
        show={open} onHide={() => setOpen(false)} onSave={onSave} title={title}
        nameLabel={nameLabel} requireName={showName} defaultName={sig?.name || defaultName} consent={consent}
      />
    </Card>
  );
}
