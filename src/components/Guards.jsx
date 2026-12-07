import { Navigate, Outlet } from 'react-router-dom';
import { Spinner } from 'react-bootstrap';
import { useAuth } from '../context/AuthContext';
import AppLayout from './AppLayout';
import { SuspendedScreen, VerifyEmailScreen } from './GateScreens';

export function PageSpinner() {
  return (
    <div className="d-flex justify-content-center align-items-center py-5" style={{ minHeight: '40vh' }}>
      <Spinner animation="border" variant="primary" role="status">
        <span className="visually-hidden">Loading…</span>
      </Spinner>
    </div>
  );
}

export function RequireAuth() {
  const { user, loading, verified, suspended } = useAuth();
  if (loading) return <PageSpinner />;
  if (!user) return <Navigate to="/login" replace />;
  if (!verified) return <VerifyEmailScreen />;
  if (suspended) return <SuspendedScreen />;
  return <AppLayout />;
}

export function RequireAdmin() {
  const { isAdmin } = useAuth();
  return isAdmin ? <Outlet /> : <Navigate to="/" replace />;
}

/** System logs: only the two log-viewer emails. Everyone else (members and the other three admins) is sent home. */
export function RequireLogViewer() {
  const { isLogViewer } = useAuth();
  return isLogViewer ? <Outlet /> : <Navigate to="/" replace />;
}
