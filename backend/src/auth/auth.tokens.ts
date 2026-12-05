import {
  randomBytes,
  createHash,
  timingSafeEqual,
} from 'node:crypto';

import { isUUID } from 'class-validator';

export function randomToken(): string {
  return randomBytes(32).toString('hex');
}

export function hashToken(token: string): string {
  return createHash('sha256')
    .update(token)
    .digest('hex');
}

export function createRefreshToken(
  sessionId: string,
): string {
  return `${sessionId}.${randomToken()}`;
}

export function getRefreshSessionId(
  token: string,
): string | null {
  const parts = token.split('.');

  if (
    parts.length !== 2 ||
    !isUUID(parts[0], '4') ||
    !/^[a-f0-9]{64}$/.test(parts[1])
  ) {
    return null;
  }

  return parts[0];
}

export function safeEqual(
  first: string,
  second: string,
): boolean {
  const a = Buffer.from(first, 'utf8');
  const b = Buffer.from(second, 'utf8');

  return (
    a.length === b.length &&
    timingSafeEqual(a, b)
  );
}