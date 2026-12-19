import {
  canAssignRole,
} from './permissions';

describe('Role assignment policy', () => {
  const fullAdmin = {
    canManageUsers: true,
    canManageProcesses: true,
  };

  const userManager = {
    canManageUsers: true,
    canManageProcesses: false,
  };

  const employee = {
    canManageUsers: false,
    canManageProcesses: false,
  };

  it('allows administrators to assign employee roles', () => {
    expect(
      canAssignRole(fullAdmin, employee),
    ).toBe(true);
  });

  it('allows administrators to grant their own permissions', () => {
    expect(
      canAssignRole(fullAdmin, fullAdmin),
    ).toBe(true);
  });

  it('allows user managers to assign employee roles', () => {
    expect(
      canAssignRole(userManager, employee),
    ).toBe(true);
  });

  it('prevents privilege escalation', () => {
    expect(
      canAssignRole(userManager, fullAdmin),
    ).toBe(false);
  });

  it('prevents employees from granting admin permissions', () => {
    expect(
      canAssignRole(employee, fullAdmin),
    ).toBe(false);
  });
});