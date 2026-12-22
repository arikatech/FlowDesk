import { useEffect, useState } from 'react';

import {
  api,
  ApiError,
  errorMessage,
  synchronizeUser,
} from '../api/client';

import type {
  Department,
  InvitationResponse,
  Role,
  UserRecord,
  UserStatus,
} from '../api/types';

import { useAuth } from '../auth/AuthContext';

import OrganizationEditor, {
  canManageRole,
} from '../components/OrganizationEditor';

import type { Editor } from '../components/OrganizationEditor';

import { ErrorMessage } from '../components/ui';

type Tab = 'employees' | 'departments' | 'roles';

interface OrganizationData {
  users: UserRecord[];
  roles: Role[];
  departments: Department[];
}

const statusLabels: Record<UserStatus, string> = {
  ACTIVE: 'Active',
  DEACTIVATED: 'Deactivated',
  INVITED: 'Invited',
  INVITATION_EXPIRED: 'Invitation expired',
  INVITATION_CANCELLED: 'Invitation cancelled',
};

function StatusBadge({
  status,
}: {
  status: UserStatus;
}) {
  const color =
    status === 'ACTIVE'
      ? 'bg-green-100 text-green-700'
      : status === 'INVITED'
        ? 'bg-indigo-100 text-indigo-700'
        : status === 'INVITATION_EXPIRED'
          ? 'bg-amber-100 text-amber-800'
          : 'bg-slate-100 text-slate-600';

  return (
    <span
      className={`inline-flex rounded-full px-2.5
        py-1 text-xs font-medium ${color}`}
    >
      {statusLabels[status]}
    </span>
  );
}

function isInvitation(status: UserStatus): boolean {
  return (
    status === 'INVITED' ||
    status === 'INVITATION_EXPIRED' ||
    status === 'INVITATION_CANCELLED'
  );
}

export default function OrganizationPage() {
  const { user } = useAuth();

  const [tab, setTab] = useState<Tab>('employees');
  const [data, setData] =
    useState<OrganizationData | null>(null);

  const [loading, setLoading] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);

  const [editor, setEditor] =
    useState<Editor | null>(null);

  const [working, setWorking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [invitationUrl, setInvitationUrl] = useState('');

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] =
    useState<UserStatus | 'ALL'>('ALL');

  useEffect(() => {
    let active = true;

    setLoading(true);
    setData(null);

    async function loadOrganization() {
      try {
        const [users, roles, departments] =
          await Promise.all([
            api<UserRecord[]>('/users'),
            api<Role[]>('/roles'),
            api<Department[]>('/departments'),
          ]);

        if (active) {
          setData({ users, roles, departments });
        }
      } catch (error) {
        if (active) {
          setError(errorMessage(error));
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    void loadOrganization();

    return () => {
      active = false;
    };
  }, [reloadKey]);

  if (!user) return null;

  const tabs: { value: Tab; label: string }[] = [
    { value: 'employees', label: 'Employees' },
    { value: 'departments', label: 'Departments' },
    { value: 'roles', label: 'Roles' },
  ];

  const filteredUsers = (data?.users ?? []).filter(
    (employee) => {
      const query = search.trim().toLowerCase();

      const matchesSearch =
        employee.name.toLowerCase().includes(query) ||
        employee.email.toLowerCase().includes(query);

      const matchesStatus =
        statusFilter === 'ALL' ||
        employee.status === statusFilter;

      return matchesSearch && matchesStatus;
    },
  );

  async function mutate(
    operation: () => Promise<void>,
    message: string,
  ) {
    setWorking(true);
    setError(null);
    setNotice(null);

    try {
      await operation();

      setNotice(message);
      setEditor(null);
      setReloadKey((previous) => previous + 1);

      // Our own role or name may have changed.
      try {
        await synchronizeUser();
      } catch (error) {
        if (
          !(error instanceof ApiError) ||
          error.status !== 401
        ) {
          setError(
            'Changes saved, but account information ' +
            'could not be refreshed. Reload the page.',
          );
        }
      }
    } finally {
      setWorking(false);
    }
  }

  async function runAction(
    operation: () => Promise<void>,
    message: string,
  ) {
    try {
      await mutate(operation, message);
    } catch (error) {
      setError(errorMessage(error));
    }
  }

  async function saveEditor(form: FormData) {
    if (!editor) return;

    const name = String(form.get('name') ?? '').trim();

    if (!name) {
      throw new Error('Name is required.');
    }

    if (
      editor.kind === 'employee' ||
      editor.kind === 'invite'
    ) {
      const roleId = Number(form.get('roleId'));

      const departmentValue =
        String(form.get('departmentId') ?? '');

      const departmentId = departmentValue
        ? Number(departmentValue)
        : null;

      if (!Number.isInteger(roleId) || roleId <= 0) {
        throw new Error('Select a valid role.');
      }

      if (editor.kind === 'invite') {
        await mutate(async () => {
          const result = await api<InvitationResponse>(
            '/invitations',
            {
              method: 'POST',
              body: {
                name,
                email: String(
                  form.get('email') ?? '',
                ).trim(),
                roleId,
                departmentId,
              },
            },
          );

          setInvitationUrl(result.invitationUrl);
        }, 'Invitation created.');

        return;
      }

      const employee = editor.item;

      // Send only changed organizational assignments.
      const body: {
        name: string;
        roleId?: number;
        departmentId?: number | null;
      } = { name };

      if (roleId !== employee.roleId) {
        body.roleId = roleId;
      }

      if (departmentId !== employee.departmentId) {
        body.departmentId = departmentId;
      }

      await mutate(async () => {
        await api(`/users/${employee.id}`, {
          method: 'PATCH',
          body,
        });
      }, 'Employee updated.');

      return;
    }

    if (editor.kind === 'department') {
      const item = editor.item;

      await mutate(async () => {
        await api(
          item ? `/departments/${item.id}` : '/departments',
          {
            method: item ? 'PATCH' : 'POST',
            body: { name },
          },
        );
      }, item ? 'Department updated.' : 'Department created.');

      return;
    }

    const item = editor.item;

    await mutate(async () => {
      await api(
        item ? `/roles/${item.id}` : '/roles',
        {
          method: item ? 'PATCH' : 'POST',
          body: {
            name,
            canManageUsers: form.has('canManageUsers'),
            canManageProcesses: form.has('canManageProcesses'),
          },
        },
      );
    }, item ? 'Role updated.' : 'Role created.');
  }

  function toggleEmployee(employee: UserRecord) {
    const isActive = !employee.isActive;

    if (
      !isActive &&
      !window.confirm(`Deactivate ${employee.name}?`)
    ) {
      return;
    }

    void runAction(async () => {
      await api(`/users/${employee.id}/status`, {
        method: 'PATCH',
        body: { isActive },
      });
    }, isActive ? 'Employee activated.' : 'Employee deactivated.');
  }

  function reissueInvitation(employee: UserRecord) {
    void runAction(async () => {
      const result = await api<InvitationResponse>(
        `/invitations/${employee.id}/reissue`,
        { method: 'POST' },
      );

      setInvitationUrl(result.invitationUrl);
    }, 'Invitation reissued. The previous link is invalid.');
  }

  function cancelInvitation(employee: UserRecord) {
    if (!window.confirm(`Cancel ${employee.name}'s invitation?`)) {
      return;
    }

    void runAction(async () => {
      await api(`/invitations/${employee.id}/cancel`, {
        method: 'POST',
      });

      setInvitationUrl('');
    }, 'Invitation cancelled.');
  }

  function toggleOrganizationItem(
    type: 'departments' | 'roles',
    item: Department | Role,
  ) {
    const isActive = !item.isActive;

    if (
      !isActive &&
      !window.confirm(`Deactivate ${item.name}?`)
    ) {
      return;
    }

    void runAction(async () => {
      await api(`/${type}/${item.id}`, {
        method: 'PATCH',
        body: { isActive },
      });
    }, isActive ? 'Activated successfully.' : 'Deactivated successfully.');
  }

  function openCreateEditor() {
    setEditor(
      tab === 'employees'
        ? { kind: 'invite' }
        : tab === 'departments'
          ? { kind: 'department' }
          : { kind: 'role' },
    );
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start
        justify-between gap-4"
      >
        <div className="space-y-2">
          <h1>Organization</h1>

          <p className="text-slate-500">
            Manage employees, departments and
            organizational roles.
          </p>
        </div>

        <button
          className="btn-primary"
          disabled={loading || working || !data}
          onClick={openCreateEditor}
        >
          {tab === 'employees'
            ? '+ Invite employee'
            : tab === 'departments'
              ? '+ Create department'
              : '+ Create role'}
        </button>
      </header>

      <nav className="flex gap-6 border-b border-slate-200">
        {tabs.map((item) => (
          <button
            key={item.value}
            aria-pressed={tab === item.value}
            onClick={() => setTab(item.value)}
            className={`border-b-2 px-1 pb-3 font-medium ${
              tab === item.value
                ? 'border-brand-600 text-brand-600'
                : 'border-transparent text-slate-500'
            }`}
          >
            {item.label}
          </button>
        ))}
      </nav>

      <ErrorMessage message={error} />

      {notice && (
        <p role="status" className="success-message">
          {notice}
        </p>
      )}

      {invitationUrl && (
        <section className="panel space-y-3">
          <h2>Invitation link</h2>

          <p className="text-slate-500">
            Privately share this link with the intended employee.
          </p>

          <input
            aria-label="Invitation link"
            className="field"
            value={invitationUrl}
            readOnly
            onFocus={(event) =>
              event.currentTarget.select()
            }
          />

          <div className="flex gap-2">
            <button
              className="btn-primary"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(
                    invitationUrl,
                  );

                  setNotice('Invitation link copied.');
                } catch {
                  setError(
                    'Unable to copy automatically. ' +
                    'Select and copy the link manually.',
                  );
                }
              }}
            >
              Copy link
            </button>

            <button
              className="btn-secondary"
              onClick={() => setInvitationUrl('')}
            >
              Dismiss
            </button>
          </div>
        </section>
      )}

      {loading && (
        <p className="text-slate-500">
          Loading organization...
        </p>
      )}

      {!loading && !data && (
        <button
          className="btn-secondary"
          onClick={() => {
            setError(null);
            setReloadKey((previous) => previous + 1);
          }}
        >
          Retry
        </button>
      )}

      {data && tab === 'employees' && (
        <>
          <div className="flex flex-wrap gap-3">
            <input
              aria-label="Search employees"
              placeholder="Search employees"
              value={search}
              onChange={(event) =>
                setSearch(event.target.value)
              }
              className="field max-w-xs"
            />

            <select
              aria-label="Filter employee status"
              className="field max-w-52"
              value={statusFilter}
              onChange={(event) =>
                setStatusFilter(
                  event.target.value as UserStatus | 'ALL',
                )
              }
            >
              <option value="ALL">All statuses</option>

              {Object.entries(statusLabels).map(
                ([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ),
              )}
            </select>
          </div>

          <div className="overflow-x-auto rounded-xl
            border border-slate-200 bg-white"
          >
            <table className="w-full">
              <thead>
                <tr>
                  <th>Employee</th>
                  <th>Department</th>
                  <th>Role</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>

              <tbody>
                {filteredUsers.map((employee) => {
                  const manageable =
                    canManageRole(user, employee.role);

                  return (
                    <tr key={employee.id}>
                      <td>
                        <p className="font-medium">
                          {employee.name}
                        </p>

                        <p className="text-xs text-slate-500">
                          {employee.email}
                        </p>
                      </td>

                      <td>
                        {employee.department?.name ?? '—'}
                      </td>

                      <td>{employee.role.name}</td>

                      <td>
                        <StatusBadge status={employee.status} />
                      </td>

                      <td>
                        {manageable ? (
                          <div className="flex flex-wrap gap-2">
                            <button
                              className="btn-secondary"
                              disabled={working}
                              aria-label={`Edit ${employee.name}`}
                              onClick={() =>
                                setEditor({
                                  kind: 'employee',
                                  item: employee,
                                })
                              }
                            >
                              Edit
                            </button>

                            {isInvitation(employee.status) ? (
                              <>
                                <button
                                  className="btn-secondary"
                                  disabled={working}
                                  onClick={() =>
                                    reissueInvitation(employee)
                                  }
                                >
                                  Reissue
                                </button>

                                {employee.status !==
                                  'INVITATION_CANCELLED' && (
                                  <button
                                    className="btn-danger"
                                    disabled={working}
                                    onClick={() =>
                                      cancelInvitation(employee)
                                    }
                                  >
                                    Cancel invitation
                                  </button>
                                )}
                              </>
                            ) : (
                              <button
                                className={
                                  employee.isActive
                                    ? 'btn-danger'
                                    : 'btn-secondary'
                                }
                                disabled={working}
                                onClick={() =>
                                  toggleEmployee(employee)
                                }
                              >
                                {employee.isActive
                                  ? 'Deactivate'
                                  : 'Activate'}
                              </button>
                            )}
                          </div>
                        ) : (
                          <span className="text-xs text-slate-500">
                            Restricted
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}

                {filteredUsers.length === 0 && (
                  <tr>
                    <td
                      colSpan={5}
                      className="py-8 text-center text-slate-500"
                    >
                      No employees found.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>

            <p className="border-t border-slate-100
              px-4 py-3 text-xs text-slate-500"
            >
              Showing {filteredUsers.length} employees
            </p>
          </div>
        </>
      )}

      {data && tab === 'departments' && (
        <div className="overflow-x-auto rounded-xl
          border border-slate-200 bg-white"
        >
          <table className="w-full">
            <thead>
              <tr>
                <th>Department</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>

            <tbody>
              {data.departments.map((department) => (
                <tr key={department.id}>
                  <td className="font-medium">
                    {department.name}
                  </td>

                  <td>
                    <StatusBadge
                      status={
                        department.isActive
                          ? 'ACTIVE'
                          : 'DEACTIVATED'
                      }
                    />
                  </td>

                  <td>
                    <div className="flex gap-2">
                      <button
                        className="btn-secondary"
                        disabled={working}
                        onClick={() =>
                          setEditor({
                            kind: 'department',
                            item: department,
                          })
                        }
                      >
                        Edit
                      </button>

                      <button
                        className={
                          department.isActive
                            ? 'btn-danger'
                            : 'btn-secondary'
                        }
                        disabled={working}
                        onClick={() =>
                          toggleOrganizationItem(
                            'departments',
                            department,
                          )
                        }
                      >
                        {department.isActive
                          ? 'Deactivate'
                          : 'Activate'}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}

              {data.departments.length === 0 && (
                <tr>
                  <td colSpan={3} className="text-slate-500">
                    No departments yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {data && tab === 'roles' && (
        <div className="overflow-x-auto rounded-xl
          border border-slate-200 bg-white"
        >
          <table className="w-full">
            <thead>
              <tr>
                <th>Role</th>
                <th>Manage users</th>
                <th>Manage processes</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>

            <tbody>
              {data.roles.map((role) => (
                <tr key={role.id}>
                  <td className="font-medium">
                    {role.name}
                  </td>

                  <td>
                    {role.canManageUsers ? 'Yes' : 'No'}
                  </td>

                  <td>
                    {role.canManageProcesses ? 'Yes' : 'No'}
                  </td>

                  <td>
                    <StatusBadge
                      status={
                        role.isActive
                          ? 'ACTIVE'
                          : 'DEACTIVATED'
                      }
                    />
                  </td>

                  <td>
                    {canManageRole(user, role) ? (
                      <div className="flex gap-2">
                        <button
                          className="btn-secondary"
                          disabled={working}
                          onClick={() =>
                            setEditor({
                              kind: 'role',
                              item: role,
                            })
                          }
                        >
                          Edit
                        </button>

                        <button
                          className={
                            role.isActive
                              ? 'btn-danger'
                              : 'btn-secondary'
                          }
                          disabled={working}
                          onClick={() =>
                            toggleOrganizationItem('roles', role)
                          }
                        >
                          {role.isActive
                            ? 'Deactivate'
                            : 'Activate'}
                        </button>
                      </div>
                    ) : (
                      <span className="text-slate-500">
                        Restricted
                      </span>
                    )}
                  </td>
                </tr>
              ))}

              {data.roles.length === 0 && (
                <tr>
                  <td colSpan={5} className="text-slate-500">
                    No roles found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {editor && data && (
        <OrganizationEditor
          editor={editor}
          actor={user}
          roles={data.roles}
          departments={data.departments}
          onClose={() => setEditor(null)}
          onSave={saveEditor}
        />
      )}
    </div>
  );
}