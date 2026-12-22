import {
  Link,
  Navigate,
  Outlet,
  useLocation,
} from 'react-router-dom';

import { useAuth } from './AuthContext';

export function SessionGate() {
  const { status, error, retry } = useAuth();

  if (status === 'loading') {
    return (
      <main className="grid min-h-screen place-items-center">
        <p>Loading your workspace...</p>
      </main>
    );
  }

  if (status === 'error') {
    return (
      <main className="grid min-h-screen place-items-center p-6">
        <div className="panel max-w-md space-y-4">
          <h1>Unable to connect</h1>
          <p role="alert">{error}</p>
          <button className="btn-primary" onClick={retry}>
            Try again
          </button>
        </div>
      </main>
    );
  }

  return <Outlet />;
}

export function RequireAuth() {
  const { user } = useAuth();
  const location = useLocation();

  if (!user) {
    return (
      <Navigate
        to="/login"
        replace
        state={{ from: location.pathname }}
      />
    );
  }

  return <Outlet />;
}

export function GuestOnly() {
  const { user } = useAuth();

  return user
    ? <Navigate to="/dashboard" replace />
    : <Outlet />;
}

export function RequireManageUsers() {
  const { user } = useAuth();

  if (!user?.role.canManageUsers) {
    return (
      <section className="panel space-y-3">
        <h1>Access denied</h1>
        <p>
          You do not have permission to manage
          your organization.
        </p>

        <Link className="text-brand-600" to="/dashboard">
          Return to dashboard
        </Link>
      </section>
    );
  }

  return <Outlet />;
}