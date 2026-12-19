export type Permission =
  | 'canManageUsers'
  | 'canManageProcesses';

export type PermissionFlags = Record<Permission, boolean>;

export function canAssignRole(
  actor: PermissionFlags,
  target: PermissionFlags,
): boolean {
  return (
    (!target.canManageUsers ||
      actor.canManageUsers) &&
    (!target.canManageProcesses ||
      actor.canManageProcesses)
  );
}