import type {
  Prisma,
} from '../generated/prisma/client';

export const directoryUserSelect = {
  id: true,
  companyId: true,
  name: true,
  email: true,
  roleId: true,
  departmentId: true,
  isActive: true,
  createdAt: true,
  inviteExpiresAt: true,

  // Internal use only: needed to derive account status.
  passwordHash: true,

  role: {
    select: {
      id: true,
      name: true,
      isActive: true,
      canManageUsers: true,
      canManageProcesses: true,
    },
  },

  department: {
    select: {
      id: true,
      name: true,
      isActive: true,
    },
  },
} satisfies Prisma.UserSelect;

export type DirectoryUserRecord =
  Prisma.UserGetPayload<{
    select: typeof directoryUserSelect;
  }>;

export type EmployeeStatus =
  | 'ACTIVE'
  | 'INVITED'
  | 'INVITATION_EXPIRED'
  | 'INVITATION_CANCELLED'
  | 'DEACTIVATED';

export function toDirectoryUser(
  user: DirectoryUserRecord,
) {
  const {
    passwordHash,
    ...publicFields
  } = user;

  let status: EmployeeStatus;

  if (user.isActive) {
    status = 'ACTIVE';
  } else if (passwordHash !== null) {
    status = 'DEACTIVATED';
  } else if (user.inviteExpiresAt === null) {
    status = 'INVITATION_CANCELLED';
  } else if (
    user.inviteExpiresAt.getTime() <= Date.now()
  ) {
    status = 'INVITATION_EXPIRED';
  } else {
    status = 'INVITED';
  }

  return {
    ...publicFields,
    status,
  };
}

export type DirectoryUser =
  ReturnType<typeof toDirectoryUser>;