import { useState } from 'react';
import type { FormEvent } from 'react';

import { errorMessage } from '../api/client';

import type {
  Department,
  PublicUser,
  Role,
  UserRecord,
} from '../api/types';

import {
  Dialog,
  ErrorMessage,
  Field,
} from './ui';

export type Editor =
  | { kind: 'invite' }
  | { kind: 'employee'; item: UserRecord }
  | { kind: 'department'; item?: Department }
  | { kind: 'role'; item?: Role };

export function canManageRole(
  actor: PublicUser,
  role: Pick<
    Role,
    'canManageUsers' | 'canManageProcesses'
  >,
): boolean {
  return (
    (!role.canManageUsers || actor.role.canManageUsers) &&
    (!role.canManageProcesses ||
      actor.role.canManageProcesses)
  );
}

interface EditorProps {
  editor: Editor;
  actor: PublicUser;
  roles: Role[];
  departments: Department[];
  onClose: () => void;
  onSave: (data: FormData) => Promise<void>;
}

export default function OrganizationEditor({
  editor,
  actor,
  roles,
  departments,
  onClose,
  onSave,
}: EditorProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const employee =
    editor.kind === 'employee'
      ? editor.item
      : undefined;

  const role =
    editor.kind === 'role'
      ? editor.item
      : undefined;

  const department =
    editor.kind === 'department'
      ? editor.item
      : undefined;

  const title =
    editor.kind === 'invite'
      ? 'Invite employee'
      : editor.kind === 'employee'
        ? 'Edit employee'
        : editor.kind === 'department'
          ? department
            ? 'Edit department'
            : 'Create department'
          : role
            ? 'Edit role'
            : 'Create role';

  const selectableRoles = roles.filter(
    (item) =>
      (item.isActive && canManageRole(actor, item)) ||
      item.id === employee?.roleId,
  );

  const selectableDepartments = departments.filter(
    (item) =>
      item.isActive ||
      item.id === employee?.departmentId,
  );

  async function handleSubmit(
    event: FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();

    if (busy) return;

    const data = new FormData(event.currentTarget);

    setBusy(true);
    setError(null);

    try {
      await onSave(data);
    } catch (error) {
      setError(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      title={title}
      busy={busy}
      onClose={onClose}
    >
      <form
        className="space-y-5"
        onSubmit={handleSubmit}
      >
        <ErrorMessage message={error} />

        <fieldset
          disabled={busy}
          className="space-y-4"
        >
          <Field
            label={
              editor.kind === 'department'
                ? 'Department name'
                : editor.kind === 'role'
                  ? 'Role name'
                  : 'Full name'
            }
            name="name"
            defaultValue={
              employee?.name ??
              department?.name ??
              role?.name ??
              ''
            }
            required
          />

          {editor.kind === 'invite' && (
            <Field
              label="Work email"
              name="email"
              type="email"
              required
            />
          )}

          {employee && (
            <Field
              label="Work email"
              name="email"
              type="email"
              value={employee.email}
              readOnly
            />
          )}

          {(editor.kind === 'invite' ||
            editor.kind === 'employee') && (
            <>
              <label className="block space-y-1.5">
                <span className="font-medium">Role</span>

                <select
                  className="field"
                  name="roleId"
                  aria-label="Role"
                  defaultValue={employee?.roleId ?? ''}
                  required
                >
                  <option value="" disabled>
                    Select a role
                  </option>

                  {selectableRoles.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                      {!item.isActive ? ' (inactive)' : ''}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1.5">
                <span className="font-medium">
                  Department
                </span>

                <select
                  className="field"
                  name="departmentId"
                  aria-label="Department"
                  defaultValue={
                    employee?.departmentId ?? ''
                  }
                >
                  <option value="">No department</option>

                  {selectableDepartments.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                      {!item.isActive ? ' (inactive)' : ''}
                    </option>
                  ))}
                </select>
              </label>
            </>
          )}

          {editor.kind === 'role' && (
            <div className="space-y-3">
              <p className="font-medium">Permissions</p>

              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  name="canManageUsers"
                  defaultChecked={
                    role?.canManageUsers ?? false
                  }
                  disabled={!actor.role.canManageUsers}
                  className="accent-brand-600"
                />

                Manage users
              </label>

              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  name="canManageProcesses"
                  defaultChecked={
                    role?.canManageProcesses ?? false
                  }
                  disabled={!actor.role.canManageProcesses}
                  className="accent-brand-600"
                />

                Manage processes
              </label>
            </div>
          )}

          {editor.kind === 'invite' && (
            <p className="text-sm text-slate-500">
              After creating the invitation, share
              the private activation link with the employee.
            </p>
          )}
        </fieldset>

        <div className="flex justify-end gap-3">
          <button
            type="button"
            className="btn-secondary"
            disabled={busy}
            onClick={onClose}
          >
            Cancel
          </button>

          <button
            type="submit"
            className="btn-primary"
            disabled={busy}
          >
            {busy
              ? 'Saving...'
              : editor.kind === 'invite'
                ? 'Create invitation'
                : 'Save'}
          </button>
        </div>
      </form>
    </Dialog>
  );
}