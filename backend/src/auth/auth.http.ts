import {
  ForbiddenException,
  UnauthorizedException,
} from '@nestjs/common';

import type {
  Request,
  Response,
  CookieOptions,
} from 'express';

import {
  ACCESS_COOKIE,
  REFRESH_COOKIE,
  ACCESS_TOKEN_SECONDS,
} from './auth.constants';

import { safeEqual } from './auth.tokens';

export function readCookie(
  req: Request,
  name: string,
): string {
  const cookies = req.cookies as
    | Record<string, unknown>
    | undefined;

  const value = cookies?.[name];

  if (typeof value !== 'string' || !value) {
    throw new UnauthorizedException(
      'Authentication required',
    );
  }

  return value;
}

export function assertOrigin(
  req: Request,
  allowedOrigin: string,
  isDevelopment = false,
): void {
  const origin = req.get('origin');

  const trustedOrigins = [allowedOrigin];

  if (isDevelopment) {
    trustedOrigins.push('http://localhost:3000');
  }

  if (!origin || !trustedOrigins.includes(origin)) {
    throw new ForbiddenException('Invalid request origin');
  }
}

export function assertCsrfToken(
  received: string | undefined,
  expected: string,
): void {
  if (!received || !safeEqual(received, expected)) {
    throw new ForbiddenException(
      'Invalid CSRF token',
    );
  }
}

export function setAuthCookies(
  res: Response,
  credentials: {
    accessToken: string;
    refreshToken: string;
    expiresAt: Date;
  },
  secure: boolean,
): void {
  const remaining = Math.max(
    0,
    credentials.expiresAt.getTime() - Date.now(),
  );

  const options: CookieOptions = {
    httpOnly: true,
    secure,
    sameSite: 'lax',
  };

  res.cookie(
    ACCESS_COOKIE,
    credentials.accessToken,
    {
      ...options,
      path: '/api',
      maxAge: Math.min(
        ACCESS_TOKEN_SECONDS * 1000,
        remaining,
      ),
    },
  );

  res.cookie(
    REFRESH_COOKIE,
    credentials.refreshToken,
    {
      ...options,
      path: '/api/auth',
      maxAge: remaining,
    },
  );
}

export function clearAuthCookies(
  res: Response,
  secure: boolean,
): void {
  const options: CookieOptions = {
    httpOnly: true,
    secure,
    sameSite: 'lax',
  };

  res.clearCookie(ACCESS_COOKIE, {
    ...options,
    path: '/api',
  });

  res.clearCookie(REFRESH_COOKIE, {
    ...options,
    path: '/api/auth',
  });
}