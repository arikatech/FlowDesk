import {
  createParamDecorator,
  ExecutionContext,
  UnauthorizedException,
} from '@nestjs/common';

import type {
  AuthenticatedRequest,
  PublicUser,
} from '../auth.types';

export const CurrentUser = createParamDecorator(
  (
    _data: unknown,
    context: ExecutionContext,
  ): PublicUser => {
    const req = context
      .switchToHttp()
      .getRequest<AuthenticatedRequest>();

    if (!req.auth) {
      throw new UnauthorizedException(
        'Authentication required',
      );
    }

    return req.auth.user;
  },
);