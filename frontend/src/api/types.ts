export interface PublicUser {
  id: number;
  companyId: number;
  roleId: number;
  departmentId: number | null;
  name: string;
  email: string;
  role: {
    id: number;
    name: string;
    canManageUsers: boolean;
    canManageProcesses: boolean;
  };
}

export interface AuthResponse {
  user: PublicUser;
  csrfToken: string;
}

export interface Department {
  id: number;
  companyId: number;
  name: string;
  isActive: boolean;
}

export interface Role {
  id: number;
  companyId: number;
  name: string;
  isActive: boolean;
  canManageUsers: boolean;
  canManageProcesses: boolean;
}

export type UserStatus =
  | 'ACTIVE'
  | 'DEACTIVATED'
  | 'INVITED'
  | 'INVITATION_EXPIRED'
  | 'INVITATION_CANCELLED';

export interface UserRecord {
  id: number;
  companyId: number;
  roleId: number;
  departmentId: number | null;
  name: string;
  email: string;
  isActive: boolean;
  createdAt: string;
  inviteExpiresAt: string | null;
  status: UserStatus;
  role: Omit<Role, 'companyId'>;
  department: Omit<Department, 'companyId'> | null;
}

export interface InvitationResponse {
  invitationUrl: string;
}

export interface LoginInput {
  email: string;
  password: string;
}

export interface RegisterInput extends LoginInput {
  companyName: string;
  name: string;
}