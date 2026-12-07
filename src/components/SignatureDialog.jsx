import { useEffect, useRef, useState } from 'react';
import { Alert, Button, ButtonGroup, Form, Modal, Spinner, Tab, Tabs } from 'react-bootstrap';
import SignaturePad from './SignaturePad';
import {
  INK_COLORS, SIGNATURE_FONTS, canvasToSignature, downloadDataUrl, imageFileToSignature, renderTypedSignature, signatureFileName,
} from '../utils/signature';

/**
 * Create a signature three ways: draw it, type it in a template style, or upload an image.
 * onSave({ dataUrl, method, name }) must return a promise; rejecting shows the message in the dialog.
 */
export default function SignatureDialog({ show, onHide, onSave, title = 'Your signature', nameLabel = 'Your full name', requireName = false, defaultName = '', consent }) {
  const pad = useRef(null);
  const [tab, setTab] = useState('draw');
  const [name, setName] = useState(defaultName);
  const [inkId, setInkId] = useState('black');
  const [thickness, setThickness] = useState('medium');
  const [fontId, setFontId] = useState(SIGNATURE_FONTS[0].id);
  const [upload, setUpload] = useState({ file: null, removeWhite: true, url: '', busy: false });
  const [agree, setAgree] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [hasInk, setHasInk] = useState(false);

  const ink = INK_COLORS.find((c) => c.id === inkId).value;
  const font = SIGNATURE_FONTS.find((f) => f.id === fontId);

  useEffect(() => {
    if (!show) return;
    setTab('draw'); setName(defaultName); setAgree(false); setError(''); setBusy(false); setHasInk(false);
    setUpload({ file: null, removeWhite: true, url: '', busy: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [show]);

  // Turn the upload into a signature whenever the file or the "remove white" option changes
  useEffect(() => {
    if (!upload.file) return undefined;
    let cancelled = false;
    setUpload((u) => ({ ...u, busy: true }));
    imageFileToSignature(upload.file, { removeWhite: upload.removeWhite })
      .then((url) => {
        if (cancelled) return;
        if (!url) setError('No signature was found in that image.');
        setUpload((u) => ({ ...u, url, busy: false }));
      })
      .catch((e) => { if (!cancelled) { setError(e.message); setUpload((u) => ({ ...u, url: '', busy: false })); } });
    return () => { cancelled = true; };
  }, [upload.file, upload.removeWhite]);

  const typedText = name.trim();

  // Builds the PNG for the active tab (or '' + an error message)
  const build = async () => {
    setError('');
    if (tab === 'draw') {
      if (!pad.current || pad.current.isEmpty()) { setError('Please draw your signature first.'); return null; }
      const url = canvasToSignature(pad.current.getCanvas());
      if (!url) setError('The drawing was empty. Please try again.');
      return url ? { dataUrl: url, method: 'draw' } : null;
    }
    if (tab === 'type') {
      if (typedText.length < 2) { setError('Type your name to create a signature.'); return null; }
      const url = await renderTypedSignature(typedText, font, ink);
      if (!url) setError('The signature could not be created. Please try another style.');
      return url ? { dataUrl: url, method: 'type' } : null;
    }
    if (!upload.url) { setError('Choose an image of your signature first.'); return null; }
    return { dataUrl: upload.url, method: 'upload' };
  };

  const exportPng = async () => {
    const result = await build();
    if (result) await downloadDataUrl(result.dataUrl, signatureFileName(name));
  };

  const save = async () => {
    if (!agree) { setError('Please tick the confirmation box.'); return; }
    if (requireName && typedText.length < 2) { setError(`${nameLabel} is required.`); return; }
    setBusy(true);
    try {
      const result = await build();
      if (!result) return;
      await onSave({ ...result, name: typedText });
    } catch (e) {
      setError(e?.message || 'The signature could not be saved.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal show={show} onHide={() => !busy && onHide()} size="lg" centered fullscreen="sm-down" scrollable>
      <Modal.Header closeButton>
        <Modal.Title className="h5"><i className="bi bi-pen me-2" />{title}</Modal.Title>
      </Modal.Header>
      <Modal.Body>
        <Form.Group className="mb-3" controlId="sig-name">
          <Form.Label className="fw-medium">{nameLabel}</Form.Label>
          <Form.Control value={name} maxLength={60} onChange={(e) => setName(e.target.value)} autoComplete="name" />
        </Form.Group>

        <Tabs activeKey={tab} onSelect={(k) => { setTab(k); setError(''); }} className="mb-3 sig-tabs" justify>
          <Tab eventKey="draw" title={<><i className="bi bi-vector-pen me-1" />Draw</>}>
            <SignaturePad ref={pad} color={ink} thickness={thickness} onChange={setHasInk} />
            <div className="d-flex flex-wrap gap-2 align-items-center mt-2">
              <InkPicker inkId={inkId} setInkId={setInkId} />
              <ButtonGroup size="sm" aria-label="Pen thickness">
                {['thin', 'medium', 'bold'].map((t) => (
                  <Button key={t} variant={thickness === t ? 'primary' : 'outline-primary'} onClick={() => setThickness(t)} className="text-capitalize">{t}</Button>
                ))}
              </ButtonGroup>
              <div className="ms-auto d-flex gap-2">
                <Button size="sm" variant="outline-secondary" disabled={!hasInk} onClick={() => pad.current?.undo()}><i className="bi bi-arrow-counterclockwise me-1" />Undo</Button>
                <Button size="sm" variant="outline-secondary" disabled={!hasInk} onClick={() => pad.current?.clear()}><i className="bi bi-eraser me-1" />Clear</Button>
              </div>
            </div>
          </Tab>

          <Tab eventKey="type" title={<><i className="bi bi-fonts me-1" />Type</>}>
            <div className="small text-muted mb-2">Pick a template. It uses the name typed above.</div>
            <div className="sig-templates" role="radiogroup" aria-label="Signature templates">
              {SIGNATURE_FONTS.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  role="radio"
                  aria-checked={fontId === f.id}
                  className={`sig-template${fontId === f.id ? ' is-selected' : ''}`}
                  onClick={() => setFontId(f.id)}
                >
                  <span className="sig-template-text" style={{ fontFamily: f.family, color: ink }}>{typedText || 'Your Name'}</span>
                  <span className="sig-template-label">{f.label}</span>
                </button>
              ))}
            </div>
            <div className="mt-2"><InkPicker inkId={inkId} setInkId={setInkId} /></div>
          </Tab>

          <Tab eventKey="upload" title={<><i className="bi bi-upload me-1" />Upload</>}>
            <Form.Group controlId="sig-file">
              <Form.Label className="small text-muted">
                Sign on white paper, take a clear photo or scan, and upload it (PNG or JPG).
              </Form.Label>
              <Form.Control type="file" accept="image/*" onChange={(e) => setUpload({ file: e.target.files?.[0] || null, removeWhite: upload.removeWhite, url: '', busy: false })} />
            </Form.Group>
            <Form.Check
              className="mt-2" id="sig-removewhite" type="switch" label="Remove the paper background"
              checked={upload.removeWhite} onChange={(e) => setUpload((u) => ({ ...u, removeWhite: e.target.checked }))}
            />
            <div className="sig-preview mt-2">
              {upload.busy ? <Spinner size="sm" /> : upload.url ? <img src={upload.url} alt="Your uploaded signature" /> : <span className="text-muted small">Your signature appears here.</span>}
            </div>
          </Tab>
        </Tabs>

        {error && <Alert variant="danger" className="py-2">{error}</Alert>}

        <Form.Check
          className="mt-3" id="sig-agree" type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)}
          label={consent || 'I confirm this is my own signature and I agree it may be printed on my next of kin record PDF.'}
        />
      </Modal.Body>
      <Modal.Footer className="justify-content-between">
        <Button variant="outline-primary" onClick={exportPng} disabled={busy}><i className="bi bi-download me-1" />Export PNG</Button>
        <div className="d-flex gap-2">
          <Button variant="light" onClick={onHide} disabled={busy}>Cancel</Button>
          <Button variant="primary" onClick={save} disabled={busy}>
            {busy ? <Spinner size="sm" className="me-2" /> : <i className="bi bi-check2-circle me-1" />}Save signature
          </Button>
        </div>
      </Modal.Footer>
    </Modal>
  );
}

function InkPicker({ inkId, setInkId }) {
  return (
    <div className="d-flex align-items-center gap-2" role="radiogroup" aria-label="Ink colour">
      <span className="small text-muted">Ink</span>
      {INK_COLORS.map((c) => (
        <button
          key={c.id} type="button" role="radio" aria-checked={inkId === c.id} aria-label={c.label} title={c.label}
          className={`sig-ink${inkId === c.id ? ' is-selected' : ''}`} style={{ background: c.value }} onClick={() => setInkId(c.id)}
        />
      ))}
    </div>
  );
}
