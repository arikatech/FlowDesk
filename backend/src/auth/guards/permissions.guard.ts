import {
  Injectable,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  UnauthorizedException,
} from '@nestjs/common';

import { Reflector } from '@nestjs/core';

import {
  PERMISSIONS_KEY,
} from '../decorators/require-permissions.decorator';

import type { Permission } from '../permissions';
import type {
  AuthenticatedRequest,
} from '../auth.types';

@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
  ) {}

  canActivate(
    context: ExecutionContext,
  ): boolean {
    const required =
      this.reflector.getAllAndMerge<Permission[]>(
        PERMISSIONS_KEY,
        [
          context.getHandler(),
          context.getClass(),
        ],
      );

    const req = context
      .switchToHttp()
      .getRequest<AuthenticatedRequest>();

    if (!req.auth) {
      throw new UnauthorizedException(
        'Authentication required',
      );
    }

    if (!required?.length) {
      throw new ForbiddenException(
        'Permission policy is missing',
      );
    }

    const allowed = required.every(
      permission =>
        req.auth.user.role[permission] === true,
    );

    if (!allowed) {
      throw new ForbiddenException(
        'Insufficient permissions',
      );
    }

    return true;
  }
}