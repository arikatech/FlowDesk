import {
  Link,
  Navigate,
  Route,
  Routes,
} from 'react-router-dom';

import { AuthProvider } from './auth/AuthContext';

import {
  GuestOnly,
  RequireAuth,
  RequireManageUsers,
  SessionGate,
} from './auth/guards';

import WorkspaceLayout from './layouts/WorkspaceLayout';

import {
  AcceptInvitePage,
  LoginPage,
  RegisterPage,
} from './pages/AuthPages';

import DashboardPage from './pages/DashboardPage';
import OrganizationPage from './pages/OrganizationPage';
import HealthPage from './pages/HealthPage';

export default function App() {
  return (
    <AuthProvider>
      <Routes>
        <Route path="/health" element={<HealthPage />} />

        <Route element={<SessionGate />}>
          <Route element={<GuestOnly />}>
            <Route path="/login" element={<LoginPage />} />

            <Route
              path="/register"
              element={<RegisterPage />}
            />
          </Route>

          <Route
            path="/accept-invite"
            element={<AcceptInvitePage />}
          />

          <Route element={<RequireAuth />}>
            <Route element={<WorkspaceLayout />}>
              <Route
                path="/dashboard"
                element={<DashboardPage />}
              />

              <Route element={<RequireManageUsers />}>
                <Route
                  path="/organization"
                  element={<OrganizationPage />}
                />
              </Route>
            </Route>
          </Route>

          <Route
            path="/"
            element={<Navigate to="/dashboard" replace />}
          />
        </Route>

        <Route
          path="*"
          element={
            <main className="space-y-4 p-8">
              <h1>Page not found</h1>

              <Link to="/" className="text-brand-600">
                Return home
              </Link>
            </main>
          }
        />
      </Routes>
    </AuthProvider>
  );
}