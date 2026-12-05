import {
  Injectable,
  CanActivate,
  ExecutionContext,
} from '@nestjs/common';

import { ConfigService } from '@nestjs/config';

import type {
  AuthenticatedRequest,
} from './auth.types';

import {
  ACCESS_COOKIE,
  CSRF_HEADER,
} from './auth.constants';

import {
  readCookie,
  assertOrigin,
  assertCsrfToken,
} from './auth.http';

import { AuthService } from './auth.service';

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly authService: AuthService,
    private readonly config: ConfigService,
  ) {}

  async canActivate(
    context: ExecutionContext,
  ): Promise<boolean> {
    const req = context
      .switchToHttp()
      .getRequest<AuthenticatedRequest>();

    const accessToken = readCookie(
      req,
      ACCESS_COOKIE,
    );

    const auth =
      await this.authService.authenticate(
        accessToken,
      );

    if (
      !['GET', 'HEAD', 'OPTIONS'].includes(
        req.method,
      )
    ) {
      assertOrigin(
        req,
        this.config.getOrThrow<string>('FRONTEND_ORIGIN'),
        this.config.get<string>('NODE_ENV') === 'development',
      );

      assertCsrfToken(
        req.get(CSRF_HEADER),
        auth.csrfToken,
      );
    }

    req.auth = auth;

    return true;
  }
}