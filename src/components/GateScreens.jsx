import { useEffect, useState } from 'react';
import { Alert, Button, Spinner } from 'react-bootstrap';
import { useAuth } from '../context/AuthContext';
import { authErrorMessage, logout, resendVerification, sendVerificationEmail, verificationSentAt } from '../services/auth';
import { GROUP_NAME } from '../config';
import logo from '../assets/logo.png';
import Credit from './Credit';

function GateCard({ icon, title, children }) {
  return (
    <div className="d-flex align-items-center justify-content-center min-vh-100 p-3">
      <div className="card gate-card w-100">
        <div className="card-body p-4 p-md-5 text-center">
          <img src={logo} alt="" className="mb-3" width="84" height="84" style={{ borderRadius: '50%' }} />
          <div className="small text-muted mb-3">{GROUP_NAME}</div>
          <i className={`bi ${icon} display-5 text-primary`} />
          <h1 className="h4 mt-3">{title}</h1>
          {children}
          <Credit className="mt-4" />
        </div>
      </div>
    </div>
  );
}

/** Shown to email/password accounts until the emailed link has been opened. */
export function VerifyEmailScreen() {
  const { user, refreshUser } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [cooldown, setCooldown] = useState(() => {
    const sent = verificationSentAt(user.uid);
    return sent ? Math.max(0, 60 - Math.floor((Date.now() - sent) / 1000)) : 0;
  });

  // 1) Send the verification email automatically (skipped if one was just sent, e.g. right after sign-up).
  useEffect(() => {
    sendVerificationEmail(user)
      .then((sent) => {
        if (!sent) return;
        setInfo(`We sent a verification email to ${user.email}. Open the link in it and this page will continue by itself.`);
        setCooldown(60);
      })
      .catch((err) => setError(authErrorMessage(err)));
  }, [user]);

  // 2) Notice the confirmation automatically: every 5 seconds, and the moment the person returns to this tab.
  useEffect(() => {
    const check = () => { refreshUser().catch(() => {}); };
    const timer = setInterval(check, 5000);
    const onVisible = () => { if (document.visibilityState === 'visible') check(); };
    window.addEventListener('focus', check);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', check);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [refreshUser]);

  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const check = async () => {
    setBusy(true);
    setError('');
    setInfo('');
    try {
      const ok = await refreshUser();
      if (!ok) setInfo('Not verified yet. Open the link in the email we sent, then try again.');
    } catch (err) {
      setError(authErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const resend = async () => {
    setError('');
    setInfo('');
    try {
      await resendVerification();
      setInfo('Verification email sent. Check your inbox (and spam folder).');
      setCooldown(60);
    } catch (err) {
      setError(authErrorMessage(err));
    }
  };

  return (
    <GateCard icon="bi-envelope-check" title="Verify your email">
      <p className="text-muted">
        We sent a verification link to <strong className="text-break">{user.email}</strong>. Open it and this page continues
        automatically. Your email address becomes your username.
      </p>
      <p className="mb-3"><span className="badge text-bg-warning"><i className="bi bi-exclamation-circle me-1" />Not verified yet</span></p>
      {error && <Alert variant="danger">{error}</Alert>}
      {info && <Alert variant="info">{info}</Alert>}
      <div className="d-grid gap-2">
        <Button onClick={check} disabled={busy}>
          {busy && <Spinner size="sm" className="me-2" />}Check now
        </Button>
        <Button variant="outline-primary" onClick={resend} disabled={cooldown > 0}>
          {cooldown > 0 ? `Resend email (${cooldown}s)` : 'Resend verification email'}
        </Button>
        <Button variant="link" onClick={logout}>Sign out</Button>
      </div>
    </GateCard>
  );
}

/** Shown when an admin has suspended the account. */
export function SuspendedScreen() {
  const { user } = useAuth();
  return (
    <GateCard icon="bi-slash-circle" title="Account suspended">
      <p className="text-muted">
        The account <strong className="text-break">{user.email}</strong> has been suspended by a group administrator.
        Please contact a group official if you think this is a mistake.
      </p>
      <Button variant="outline-primary" onClick={logout}>Sign out</Button>
    </GateCard>
  );
}
