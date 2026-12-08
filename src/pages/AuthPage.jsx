import { useEffect, useState } from 'react';
import { Alert, Button, Form, InputGroup, Spinner } from 'react-bootstrap';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { authErrorMessage, sendReset, signInEmail, signInGoogle, signUpEmail } from '../services/auth';
import { GROUP_NAME, IDLE_FLAG } from '../config';
import logo from '../assets/logo.png';
import Credit from '../components/Credit';

export default function AuthPage() {
  const { user, loading } = useAuth();
  const [mode, setMode] = useState('signin'); // 'signin' | 'signup'
  const [idleNotice] = useState(() => sessionStorage.getItem(IDLE_FLAG) === '1');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  useEffect(() => {
    sessionStorage.removeItem(IDLE_FLAG);
  }, []);

  if (!loading && user) return <Navigate to="/" replace />;

  const run = async (fn) => {
    setError('');
    setInfo('');
    setBusy(true);
    try {
      await fn();
    } catch (err) {
      setError(authErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const submit = (e) => {
    e.preventDefault();
    if (mode === 'signup') {
      if (fullName.trim().split(/\s+/).filter(Boolean).length < 2) return setError('Enter your full name (at least two names).');
      if (password.length < 8) return setError('Use a password with at least 8 characters.');
      return run(() => signUpEmail(fullName, email, password));
    }
    return run(() => signInEmail(email, password));
  };

  const forgot = () => {
    if (!email.trim()) return setError('Enter your email above first, then select “Forgot password?”.');
    return run(async () => {
      await sendReset(email);
      setInfo('Password reset email sent. Check your inbox (and spam folder).');
    });
  };

  const switchMode = (m) => {
    setMode(m);
    setError('');
    setInfo('');
  };

  return (
    <div className="auth-shell">
      <section className="auth-brand">
        <div className="brand-row">
          <img src={logo} alt="" className="brand-logo" />
          <span className="brand-name">{GROUP_NAME}</span>
        </div>
        <h1>Know who stands with every member.</h1>
        <div className="auth-features">
          <div className="auth-feature"><i className="bi bi-people" /> Record parents, wife and children in one place</div>
          <div className="auth-feature"><i className="bi bi-pencil-square" /> Update your details within your edit allowance</div>
          <div className="auth-feature"><i className="bi bi-file-earmark-pdf" /> Download your record as a PDF ready to sign</div>
        </div>
      </section>

      <section className="auth-panel">
        <div className="auth-card">
          <h2 className="mb-1">{mode === 'signin' ? 'Welcome back' : 'Create your account'}</h2>
          <p className="text-muted mb-4">
            {mode === 'signin'
              ? 'Sign in to manage your next of kin record.'
              : 'Your email becomes your username. We verify it automatically with a link we email you.'}
          </p>

          <Button variant="outline-secondary" className="w-100 py-2 bg-white" disabled={busy} onClick={() => run(signInGoogle)}>
            <i className="bi bi-google me-2" /> Continue with Google
          </Button>
          <div className="divider-text">or use your email</div>

          <Form onSubmit={submit} noValidate>
            {mode === 'signup' && (
              <Form.Group className="mb-3" controlId="fullName">
                <Form.Label>Full name</Form.Label>
                <Form.Control value={fullName} onChange={(e) => setFullName(e.target.value)} autoComplete="name" />
              </Form.Group>
            )}
            <Form.Group className="mb-3" controlId="email">
              <Form.Label>Email</Form.Label>
              <Form.Control type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
            </Form.Group>
            <Form.Group className="mb-1" controlId="password">
              <Form.Label>Password</Form.Label>
              <InputGroup>
                <Form.Control
                  type={showPw ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                />
                <Button variant="outline-secondary" onClick={() => setShowPw((s) => !s)} aria-label={showPw ? 'Hide password' : 'Show password'}>
                  <i className={`bi ${showPw ? 'bi-eye-slash' : 'bi-eye'}`} />
                </Button>
              </InputGroup>
            </Form.Group>
            {mode === 'signin' && (
              <div className="text-end mb-3">
                <button type="button" className="btn btn-link btn-sm p-0" onClick={forgot} disabled={busy}>Forgot password?</button>
              </div>
            )}
            {mode === 'signup' && <div className="mb-3" />}

            {idleNotice && !error && !info && (
              <Alert variant="warning">You were signed out because the app was inactive for a while. Please sign in again.</Alert>
            )}
            {error && <Alert variant="danger">{error}</Alert>}
            {info && <Alert variant="success">{info}</Alert>}

            <Button type="submit" className="w-100 py-2" disabled={busy}>
              {busy && <Spinner size="sm" className="me-2" />}
              {mode === 'signin' ? 'Sign in' : 'Create account'}
            </Button>
          </Form>

          <p className="text-center mt-4 mb-0">
            {mode === 'signin' ? 'New here? ' : 'Already registered? '}
            <button type="button" className="btn btn-link p-0 align-baseline" onClick={() => switchMode(mode === 'signin' ? 'signup' : 'signin')}>
              {mode === 'signin' ? 'Create an account' : 'Sign in'}
            </button>
          </p>
          <Credit className="mt-4 text-center" />
        </div>
      </section>
    </div>
  );
}
