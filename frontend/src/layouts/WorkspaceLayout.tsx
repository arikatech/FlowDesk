import { useState } from 'react';

import {
  NavLink,
  Outlet,
  useLocation,
} from 'react-router-dom';

import { useAuth } from '../auth/AuthContext';
import { errorMessage } from '../api/client';

import {
  Brand,
  ErrorMessage,
} from '../components/ui';

function navigationClass({
  isActive,
}: {
  isActive: boolean;
}) {
  return `block rounded-md px-3 py-2.5 font-medium ${
    isActive
      ? 'bg-brand-50 text-brand-600'
      : 'text-slate-600 hover:bg-slate-100'
  }`;
}

export default function WorkspaceLayout() {
  const { user, signOut } = useAuth();
  const location = useLocation();

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!user) return null;

  const initials = user.name
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase();

  const title = location.pathname.startsWith('/organization')
    ? 'Organization'
    : 'Dashboard';

  async function handleLogout() {
    setBusy(true);
    setError(null);

    try {
      await signOut();
    } catch (error) {
      setError(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen md:flex">
      <aside className="flex w-full flex-col border-b
        border-slate-200 bg-white p-4
        md:sticky md:top-0 md:h-screen md:w-60
        md:shrink-0 md:border-r md:border-b-0"
      >
        <Brand />

        <div className="mt-7 rounded-lg border
          border-slate-200 bg-slate-50 p-3"
        >
          <p className="font-semibold">
            Workspace
          </p>

          <p className="text-xs text-slate-500">
            Company #{user.companyId}
          </p>
        </div>

        <nav className="mt-6 flex-1 space-y-5">
          <div className="space-y-1">
            <p className="px-3 text-xs font-semibold
              uppercase tracking-wide text-slate-400"
            >
              Workspace
            </p>

            <NavLink
              to="/dashboard"
              className={navigationClass}
            >
              Dashboard
            </NavLink>
          </div>

          {user.role.canManageUsers && (
            <div className="space-y-1">
              <p className="px-3 text-xs font-semibold
                uppercase tracking-wide text-slate-400"
              >
                Administration
              </p>

              <NavLink
                to="/organization"
                className={navigationClass}
              >
                Organization
              </NavLink>
            </div>
          )}
        </nav>

        <div className="mt-6 space-y-3
          border-t border-slate-200 pt-4"
        >
          <div className="flex items-center gap-3">
            <span className="grid size-10 shrink-0
              place-items-center rounded-full bg-brand-50
              font-semibold text-brand-600"
            >
              {initials}
            </span>

            <div className="min-w-0">
              <p className="truncate font-semibold">
                {user.name}
              </p>

              <p className="truncate text-xs text-slate-500">
                {user.role.name}
              </p>
            </div>
          </div>

          <button
            onClick={handleLogout}
            disabled={busy}
            className="btn-secondary w-full"
          >
            {busy ? 'Signing out...' : 'Sign out'}
          </button>

          <ErrorMessage message={error} />
        </div>
      </aside>

      <div className="min-w-0 flex-1">
        <header className="flex h-16 items-center
          justify-between gap-4 border-b
          border-slate-200 bg-white px-6"
        >
          <p className="font-medium text-slate-600">
            {title}
          </p>

          <p className="truncate text-sm text-slate-500">
            {user.email}
          </p>
        </header>

        <main className="mx-auto max-w-7xl p-6 lg:p-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}