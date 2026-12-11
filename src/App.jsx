import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { firebaseConfigured } from './firebase';
import { RequireAdmin, RequireAuth, RequireLogViewer } from './components/Guards';
import SetupNotice from './components/SetupNotice';
import AuthPage from './pages/AuthPage';
import Dashboard from './pages/Dashboard';
import RecordForm from './pages/RecordForm';
import AdminDashboard from './pages/AdminDashboard';
import AdminUsers from './pages/AdminUsers';
import SystemLogs from './pages/SystemLogs';
import Constitution from './pages/Constitution';

export default function App() {
  if (!firebaseConfigured) return <SetupNotice />;
  return (
    <HashRouter>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<AuthPage />} />
          <Route element={<RequireAuth />}>
            <Route index element={<Dashboard />} />
            <Route path="record" element={<RecordForm />} />
            <Route path="constitution" element={<Constitution />} />
            <Route element={<RequireAdmin />}>
              <Route path="admin" element={<AdminDashboard />} />
              <Route path="admin/users" element={<AdminUsers />} />
              <Route path="admin/records/:uid/edit" element={<RecordForm admin />} />
            </Route>
            <Route element={<RequireLogViewer />}>
              <Route path="admin/logs" element={<SystemLogs />} />
            </Route>
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AuthProvider>
    </HashRouter>
  );
}
