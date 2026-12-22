import { Link } from 'react-router-dom';

import { useAuth } from '../auth/AuthContext';

export default function DashboardPage() {
  const { user } = useAuth();

  if (!user) return null;

  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <h1>
          Welcome, {user.name.split(' ')[0]}
        </h1>

        <p className="text-slate-500">
          Here is your FlowDesk workspace.
        </p>
      </header>

      <div className="grid gap-4 lg:grid-cols-3">
        <section className="panel space-y-2">
          <p className="text-sm text-slate-500">
            Your role
          </p>

          <h2>{user.role.name}</h2>
        </section>

        <section className="panel space-y-2">
          <p className="text-sm text-slate-500">
            Workspace
          </p>

          <h2>Company #{user.companyId}</h2>
        </section>

        <section className="panel space-y-2">
          <p className="text-sm text-slate-500">
            Account status
          </p>

          <h2 className="text-green-700">
            Active
          </h2>
        </section>
      </div>

      <section className="panel space-y-4">
        <h2>Your permissions</h2>

        <ul className="space-y-2 text-slate-600">
          <li>
            Manage employees:{' '}
            {user.role.canManageUsers ? 'Allowed' : 'Not allowed'}
          </li>

          <li>
            Manage processes:{' '}
            {user.role.canManageProcesses
              ? 'Allowed'
              : 'Not allowed'}
          </li>
        </ul>
      </section>

      {user.role.canManageUsers && (
        <section className="panel space-y-4">
          <h2>Organization</h2>

          <p className="text-slate-500">
            Manage employees, departments and
            organizational roles.
          </p>

          <Link
            to="/organization"
            className="btn-primary"
          >
            Manage organization
          </Link>
        </section>
      )}
    </div>
  );
}