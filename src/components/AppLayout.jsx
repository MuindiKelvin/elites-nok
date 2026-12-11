import { useEffect, useState } from 'react';
import { Container, Nav, Navbar } from 'react-bootstrap';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { logout } from '../services/auth';
import { GROUP_NAME } from '../config';
import { shortName } from '../utils/format';
import Avatar from './Avatar';
import VerifiedBadge from './VerifiedBadge';
import Credit from './Credit';
import logo from '../assets/logo.png';

// Exactly ONE tab is active at a time. (NavLink matches by prefix, so "/admin" used to light up
// together with "/admin/users"; here every tab decides for itself from the full path.)
function activeTab(pathname) {
  if (pathname.startsWith('/constitution')) return 'constitution';
  if (pathname.startsWith('/admin/users')) return 'users';
  if (pathname.startsWith('/admin/logs')) return 'logs';
  if (pathname.startsWith('/admin')) return 'records'; // /admin and /admin/records/:uid/edit
  return 'mine'; // "/" and "/record"
}

export default function AppLayout() {
  const { user, isAdmin, isLogViewer } = useAuth();
  const { pathname } = useLocation();
  const [expanded, setExpanded] = useState(false);
  const tab = activeTab(pathname);

  // Close the mobile menu after navigating.
  useEffect(() => setExpanded(false), [pathname]);

  return (
    <div className="d-flex flex-column min-vh-100">
      <Navbar expand="lg" className="eg-nav" variant="dark" expanded={expanded} onToggle={setExpanded}>
        <Container>
          <Navbar.Brand as={Link} to="/" className="d-flex align-items-center gap-2">
            <img src={logo} alt="" className="nav-logo" />
            <span>{GROUP_NAME}</span>
          </Navbar.Brand>
          <Navbar.Toggle aria-controls="main-nav" />
          <Navbar.Collapse id="main-nav">
            <Nav className="me-auto">
              <Nav.Link as={Link} to="/" active={tab === 'mine'} aria-current={tab === 'mine' ? 'page' : undefined}>
                <i className="bi bi-person-lines-fill me-1" /> My record
              </Nav.Link>
              <Nav.Link as={Link} to="/constitution" active={tab === 'constitution'} aria-current={tab === 'constitution' ? 'page' : undefined}>
                <i className="bi bi-journal-bookmark me-1" /> Constitution
              </Nav.Link>
              {isAdmin && (
                <Nav.Link as={Link} to="/admin" active={tab === 'records'} aria-current={tab === 'records' ? 'page' : undefined}>
                  <i className="bi bi-shield-check me-1" /> All records
                </Nav.Link>
              )}
              {isAdmin && (
                <Nav.Link as={Link} to="/admin/users" active={tab === 'users'} aria-current={tab === 'users' ? 'page' : undefined}>
                  <i className="bi bi-people me-1" /> Users
                </Nav.Link>
              )}
              {isLogViewer && (
                <Nav.Link as={Link} to="/admin/logs" active={tab === 'logs'} aria-current={tab === 'logs' ? 'page' : undefined}>
                  <i className="bi bi-journal-text me-1" /> System logs
                </Nav.Link>
              )}
            </Nav>
            <div className="d-flex flex-wrap align-items-center gap-2 gap-lg-3 text-white-50 small mt-2 mt-lg-0">
              <span className="d-flex align-items-center gap-2" style={{ minWidth: 0, maxWidth: '100%' }} title={user.email}>
                <Avatar name={user.displayName} email={user.email} photoURL={user.photoURL} size={28} />
                <span className="text-truncate nav-username">{shortName(user.displayName, user.email)}</span>
                {user.emailVerified && <VerifiedBadge compact className="flex-shrink-0" />}
                {isAdmin && <span className="badge text-bg-light flex-shrink-0">Admin</span>}
              </span>
              <button type="button" className="btn btn-sm btn-outline-light" onClick={logout}>
                <i className="bi bi-box-arrow-right me-1" /> Sign out
              </button>
            </div>
          </Navbar.Collapse>
        </Container>
      </Navbar>

      <main className="flex-grow-1 py-4">
        <Container>
          {/* keyed by path so every page change replays the enter animation */}
          <div key={pathname} className="page-enter">
            <Outlet />
          </div>
        </Container>
      </main>

      <footer className="text-center text-muted small py-3 border-top bg-white">
        <div>{GROUP_NAME} · Next of kin register · Information is confidential to the group officials.</div>
        <Credit className="mt-1" />
      </footer>
    </div>
  );
}
