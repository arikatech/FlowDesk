import { randomUUID } from 'node:crypto';

import {
  randomToken,
  hashToken,
  createRefreshToken,
  getRefreshSessionId,
  safeEqual,
} from './auth.tokens';

describe('Authentication token utilities', () => {
  it('generates random 256-bit tokens', () => {
    const first = randomToken();
    const second = randomToken();

    expect(first).toMatch(/^[a-f0-9]{64}$/);
    expect(first).not.toBe(second);
  });

  it('produces deterministic SHA-256 hashes', () => {
    const token = randomToken();

    expect(hashToken(token)).toHaveLength(64);

    expect(hashToken(token))
      .toBe(hashToken(token));

    expect(hashToken(token)).not.toBe(token);
  });

  it('extracts the session ID', () => {
    const sessionId = randomUUID();

    const token =
      createRefreshToken(sessionId);

    expect(getRefreshSessionId(token))
      .toBe(sessionId);
  });

  it('rejects malformed refresh tokens', () => {
    expect(getRefreshSessionId('invalid'))
      .toBeNull();

    expect(
      getRefreshSessionId(
        `${randomUUID()}.invalid`,
      ),
    ).toBeNull();
  });

  it('compares secret values', () => {
    expect(safeEqual('abc', 'abc')).toBe(true);
    expect(safeEqual('abc', 'abd')).toBe(false);
    expect(safeEqual('abc', 'ab')).toBe(false);
  });
});