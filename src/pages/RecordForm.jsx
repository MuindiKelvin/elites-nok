import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Button, Card, Col, Form, Row, Spinner } from 'react-bootstrap';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { friendlyError, getRecord, saveRecord } from '../services/records';
import { getMemberSignature } from '../services/signatures';
import { CAP_FULL_MESSAGE, getMemberCount, isFull } from '../services/members';
import { DOC_NO_MAX_LENGTH, buildPayload, emptyChild, emptyForm, emptyParent, recordToForm, validateForm, PHONE_ERROR, PHONE_EXAMPLE, cleanPhoneInput, normalizePhone } from '../utils/validators';
import { memberName } from '../utils/format';
import { MAX_CHILDREN } from '../config';
import { PageSpinner } from '../components/Guards';
import { SelectField, TextField } from '../components/Fields';
import LocationFields from '../components/LocationFields';
import SignatureField from '../components/SignatureField';

function setIn(obj, path, value) {
  const next = structuredClone(obj);
  const keys = path.split('.');
  let cur = next;
  for (let i = 0; i < keys.length - 1; i += 1) cur = cur[keys[i]];
  cur[keys[keys.length - 1]] = value;
  return next;
}

const todayLocal = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const digits = (v, max) => v.replace(/\D/g, '').slice(0, max);

export default function RecordForm({ admin = false }) {
  const { user } = useAuth();
  const params = useParams();
  const navigate = useNavigate();
  const targetUid = admin ? params.uid : user.uid;
  const initialName = useRef(user.displayName || '');

  const [loading, setLoading] = useState(true);
  const [record, setRecord] = useState(null);
  const [form, setForm] = useState(emptyForm());
  const [errors, setErrors] = useState({});
  const [confirmed, setConfirmed] = useState(false);
  // The member signs on this page. undefined = still loading the saved signature, null = none yet,
  // otherwise { dataUrl, method, updatedAt, changed }. Stored together with the record when the form is saved.
  const [sig, setSig] = useState(undefined);
  const [saving, setSaving] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [loadError, setLoadError] = useState('');

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        // The saved signature is optional to read: if it cannot be read the member simply signs again.
        const [r, saved, count] = await Promise.all([
          getRecord(targetUid),
          getMemberSignature(targetUid).catch(() => null),
          admin ? Promise.resolve(null) : getMemberCount(),
        ]);
        if (cancelled) return;
        // Every place is taken and this member has never registered: the server would refuse the save, so say so up front.
        if (!admin && !r && isFull(count)) {
          setLoadError(CAP_FULL_MESSAGE);
          return;
        }
        setSig(saved?.dataUrl ? { dataUrl: saved.dataUrl, method: saved.method, updatedAt: saved.updatedAt, changed: false } : null);
        if (admin && (!r || r.status !== 'active')) {
          setLoadError('This record does not exist or has been deleted by the member.');
        }
        setRecord(r);
        if (r?.status === 'active') setForm(recordToForm(r));
        else setForm((f) => ({ ...f, member: { ...f.member, fullName: initialName.current } }));
      } catch (err) {
        if (!cancelled) setLoadError(friendlyError(err));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [targetUid, admin]);

  const isEdit = record?.status === 'active';
  const editsLeft = isEdit ? record.maxEdits - record.editCount : null;
  const quotaBlocked = !admin && isEdit && editsLeft <= 0;
  const backTo = admin ? '/admin' : '/';

  const clearErrors = (test) =>
    setErrors((prev) => {
      const keys = Object.keys(prev).filter(test);
      if (!keys.length) return prev;
      const next = { ...prev };
      keys.forEach((k) => delete next[k]);
      return next;
    });

  const setVal = (path, value) => {
    setForm((f) => setIn(f, path, value));
    clearErrors((k) => k === path);
  };
  const on = (path) => (e) => setVal(path, e.target.value);
  const onDigits = (path, max) => (e) => setVal(path, digits(e.target.value, max));
  const onPhone = (path) => (e) => setVal(path, cleanPhoneInput(e.target.value));
  // Show a wrong number as soon as the user leaves the field (an empty required field is reported on save).
  const checkPhone = (path) => (e) => {
    const v = e.target.value.trim();
    if (v && !normalizePhone(v)) setErrors((prev) => ({ ...prev, [path]: PHONE_ERROR }));
  };
  const setLocation = (path) => (loc) => {
    setForm((f) => setIn(f, path, loc));
    clearErrors((k) => k.startsWith(`${path}.`));
  };

  const setChildCount = (n) => {
    setForm((f) => {
      const kids = f.children.slice(0, n);
      while (kids.length < n) kids.push(emptyChild());
      return { ...f, children: kids };
    });
    clearErrors((k) => k.startsWith('children'));
  };

  const err = (k) => errors[k];
  const locErrors = (path) => ({ county: errors[`${path}.county`], area: errors[`${path}.area`] });
  const childOptions = useMemo(() => Array.from({ length: MAX_CHILDREN + 1 }, (_, i) => ({ value: String(i), label: String(i) })), []);

  const submit = async (e) => {
    e.preventDefault();
    setSubmitError('');
    const found = validateForm(form);
    if (!admin && !sig?.dataUrl) found.signature = 'Please sign your record before saving.';
    if (!confirmed) found.confirm = 'Please confirm the details are correct.';
    setErrors(found);
    if (Object.keys(found).length) {
      setTimeout(() => {
        const el = document.querySelector('.is-invalid');
        el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        el?.focus({ preventScroll: true });
      }, 50);
      return;
    }
    setSaving(true);
    try {
      await saveRecord({
        uid: targetUid,
        ownerEmail: record?.ownerEmail || user.email,
        payload: buildPayload(form),
        asAdmin: admin,
        signature: admin ? null : sig, // an admin cannot sign for a member; members must sign
      });
      navigate(backTo, { state: { flash: isEdit ? 'Changes saved.' : 'Next of kin registered.' } });
    } catch (e2) {
      setSubmitError(friendlyError(e2));
      setSaving(false);
    }
  };

  if (loading) return <PageSpinner />;
  if (loadError) {
    return (
      <>
        <Alert variant="danger">{loadError}</Alert>
        <Link to={backTo} className="btn btn-light">Back</Link>
      </>
    );
  }
  if (quotaBlocked) {
    return (
      <>
        <Alert variant="warning">
          <i className="bi bi-lock me-2" />You have used all {record.maxEdits} edits for this record. Ask a group official (admin) to grant more.
        </Alert>
        <Link to="/" className="btn btn-light">Back to my record</Link>
      </>
    );
  }

  const parentBlock = (key, title) => {
    const p = form[key];
    const isFather = key === 'father';
    const unavailable = isFather && p.status === 'unavailable';
    const statusOptions = [
      { value: 'alive', label: 'Alive' },
      { value: 'deceased', label: 'Deceased' },
      ...(isFather ? [{ value: 'unavailable', label: 'Unavailable (never known)' }] : []),
    ];
    const onStatus = (e) => {
      const status = e.target.value;
      if (status === 'unavailable') {
        // Nothing about an unavailable father is asked or kept: wipe anything typed before and any pending errors.
        setForm((f) => ({ ...f, [key]: { ...emptyParent(), status } }));
        clearErrors((k) => k.startsWith(`${key}.`));
      } else {
        setVal(`${key}.status`, status);
        clearErrors((k) => k.startsWith(`${key}.location`));
      }
    };
    const statusField = (
      <SelectField label="Status" required value={p.status} error={err(`${key}.status`)} options={statusOptions} onChange={onStatus} />
    );
    return (
      <Card className="mb-3">
        <Card.Header><i className={`bi ${isFather ? 'bi-person' : 'bi-person-heart'} me-2`} />{title}</Card.Header>
        <Card.Body>
          {/* The Status select keeps the same position in this row in both layouts, so it keeps keyboard focus when it changes. */}
          <Row className={`g-3 ${unavailable ? 'align-items-end' : 'mb-3'}`}>
            {!unavailable && <Col md={6}><TextField label="Full name" required value={p.name} error={err(`${key}.name`)} maxLength={80} onChange={on(`${key}.name`)} /></Col>}
            <Col md={unavailable ? 4 : 3}>{statusField}</Col>
            {unavailable ? (
              <Col md={8}>
                <div className="text-muted small">
                  <i className="bi bi-info-circle me-1" />
                  Your father will be recorded as unavailable. You do not need to enter any details about him.
                </div>
              </Col>
            ) : (
              <Col md={3}><TextField label="Phone (optional)" inputMode="tel" value={p.phone} error={err(`${key}.phone`)} maxLength={20} placeholder={PHONE_EXAMPLE} onChange={onPhone(`${key}.phone`)} onBlur={checkPhone(`${key}.phone`)} /></Col>
            )}
          </Row>
          {!unavailable && (
            <LocationFields label={p.status === 'deceased' ? 'Last known ' : ''} required={p.status === 'alive'} value={p.location} errors={locErrors(`${key}.location`)} onChange={setLocation(`${key}.location`)} />
          )}
        </Card.Body>
      </Card>
    );
  };

  return (
    <Form onSubmit={submit} noValidate>
      <div className="mb-3">
        <Link to={backTo} className="text-decoration-none small"><i className="bi bi-arrow-left me-1" />Back</Link>
        <h1 className="h3 mt-1">
          {admin ? `Edit record: ${memberName(record)}` : isEdit ? 'Edit next of kin' : 'Register next of kin'}
        </h1>
        <p className="text-muted mb-0">
          Fields marked <span className="text-danger">*</span> are required.
          {!admin && ' You sign your record at the bottom of this page.'}
        </p>
      </div>

      {admin && <Alert variant="info"><i className="bi bi-shield-check me-2" />Admin edit: this does not use any of the member’s edits.</Alert>}
      {!admin && isEdit && (
        <Alert variant="warning">
          <i className="bi bi-exclamation-triangle me-2" />Saving uses <strong>1 of your {editsLeft}</strong> remaining edit{editsLeft === 1 ? '' : 's'} (whole form counts as one edit).
        </Alert>
      )}

      <Card className="mb-3">
        <Card.Header><i className="bi bi-person-badge me-2" />Principal member (you)</Card.Header>
        <Card.Body>
          <Row className="g-3">
            <Col md={5}><TextField label="Full name" required value={form.member.fullName} error={err('member.fullName')} maxLength={80} autoComplete="name" onChange={on('member.fullName')} /></Col>
            <Col md={3}><TextField label="National ID no." required inputMode="numeric" value={form.member.idNumber} error={err('member.idNumber')} hint="7 or 8 digits, as printed on the ID card" onChange={onDigits('member.idNumber', 8)} /></Col>
            <Col md={4}><TextField label="Phone" required inputMode="tel" value={form.member.phone} error={err('member.phone')} maxLength={20} placeholder={PHONE_EXAMPLE} autoComplete="tel" onChange={onPhone('member.phone')} onBlur={checkPhone('member.phone')} /></Col>
          </Row>
        </Card.Body>
      </Card>

      {parentBlock('father', 'Father')}
      {parentBlock('mother', 'Mother')}

      <Card className="mb-3">
        <Card.Header className="d-flex justify-content-between align-items-center">
          <span><i className="bi bi-heart me-2" />Wife (only one can be recorded)</span>
          <Form.Check type="switch" id="hasWife" label="I have a wife" checked={form.hasWife}
            onChange={(e) => { setForm((f) => ({ ...f, hasWife: e.target.checked })); clearErrors((k) => k.startsWith('wife')); }} />
        </Card.Header>
        {form.hasWife && (
          <Card.Body>
            <Row className="g-3 mb-3">
              <Col md={5}><TextField label="Full name" required value={form.wife.fullName} error={err('wife.fullName')} maxLength={80} onChange={on('wife.fullName')} /></Col>
              <Col md={3}><TextField label="National ID no." required inputMode="numeric" value={form.wife.idNumber} error={err('wife.idNumber')} hint="7 or 8 digits, as printed on the ID card" onChange={onDigits('wife.idNumber', 8)} /></Col>
              <Col md={4}><TextField label="Phone (optional)" inputMode="tel" value={form.wife.phone} error={err('wife.phone')} maxLength={20} placeholder={PHONE_EXAMPLE} onChange={onPhone('wife.phone')} onBlur={checkPhone('wife.phone')} /></Col>
            </Row>
            <LocationFields required value={form.wife.location} errors={locErrors('wife.location')} onChange={setLocation('wife.location')} />
          </Card.Body>
        )}
      </Card>

      <Card className="mb-3">
        <Card.Header><i className="bi bi-balloon-heart me-2" />Children</Card.Header>
        <Card.Body>
          <Row className="mb-3">
            <Col sm={5} md={4}>
              <SelectField label="How many children do you have?" options={childOptions} value={String(form.children.length)} error={err('children')}
                onChange={(e) => setChildCount(Number(e.target.value))} />
            </Col>
          </Row>
          {form.children.length === 0 && <p className="text-muted mb-0">No children to record.</p>}
          <div className="d-grid gap-3">
            {form.children.map((c, i) => (
              <div className="child-row" key={i}>
                <div className="fw-medium mb-2">Child {i + 1}</div>
                <Row className="g-3">
                  <Col md={6}><TextField label="Full name" required value={c.name} error={err(`children.${i}.name`)} maxLength={80} onChange={on(`children.${i}.name`)} /></Col>
                  <Col md={6}><TextField label="Date of birth" required type="date" value={c.dob} error={err(`children.${i}.dob`)} max={todayLocal} onChange={on(`children.${i}.dob`)} /></Col>
                  <Col md={6}>
                    <SelectField label="Document" required value={c.docType} error={err(`children.${i}.docType`)}
                      options={[{ value: 'certificate', label: 'Birth certificate' }, { value: 'notification', label: 'Birth notification' }]}
                      onChange={on(`children.${i}.docType`)} />
                  </Col>
                  <Col md={6}>
                    <TextField label={c.docType === 'certificate' ? 'Birth certificate number' : 'Birth notification serial number'} required value={c.docNo}
                      error={err(`children.${i}.docNo`)} maxLength={DOC_NO_MAX_LENGTH} onChange={on(`children.${i}.docNo`)}
                      hint="Copy it exactly as printed on the document, e.g. 4829167 or BN/00123/22." />
                  </Col>
                </Row>
              </div>
            ))}
          </div>
        </Card.Body>
      </Card>

      <SignatureField
        value={sig}
        readOnly={admin}
        memberName={form.member.fullName.trim()}
        error={err('signature')}
        onChange={(next) => { setSig(next); clearErrors((k) => k === 'signature'); }}
      />

      <Form.Check id="confirm" className="mb-3" type="checkbox" isInvalid={!!err('confirm')} feedback={err('confirm')} feedbackType="invalid"
        label="I confirm the details above are true and correct." checked={confirmed}
        onChange={(e) => { setConfirmed(e.target.checked); clearErrors((k) => k === 'confirm'); }} />

      {submitError && <Alert variant="danger">{submitError}</Alert>}
      {Object.keys(errors).length > 0 && <Alert variant="danger">Some details need attention. Fix the highlighted fields and save again.</Alert>}

      <div className="d-flex gap-2 mb-4">
        <Button type="submit" size="lg" disabled={saving}>
          {saving ? <Spinner size="sm" className="me-2" /> : <i className="bi bi-check2-circle me-2" />}
          {isEdit ? 'Save changes' : 'Register'}
        </Button>
        <Link to={backTo} className={`btn btn-light btn-lg${saving ? ' disabled' : ''}`}>Cancel</Link>
      </div>
    </Form>
  );
}
