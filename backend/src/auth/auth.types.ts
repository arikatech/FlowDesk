import type { Request } from 'express';

export type AccessClaims = {
  sub: string;
  sid: string;
  authVersion: number;
  iat?: number;
  exp?: number;
};

export type PublicUser = {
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
};

//AuthContext will represent the identity that the backend has successfully authenticated.
// It will be attached to the request by our guard, 
//and future controllers will obtain the user's trusted company ID from it.
export type AuthContext = {
  user: PublicUser;
  sessionId: string;
  csrfToken: string;
};

export type AuthenticatedRequest = Request & {
  auth: AuthContext;
};