import { validateEnvironment } from './environment';

const databaseUrl = 'postgresql://test:test@localhost:5432/flowdesk';
const jwtSecret = 'a'.repeat(64);

describe('environment validation', () => {
  it('sets defaults and preserves a valid URL', () => {
    expect(validateEnvironment({ DATABASE_URL: databaseUrl, JWT_SECRET: jwtSecret, })).toMatchObject({
      DATABASE_URL: databaseUrl, PORT: 3000, FRONTEND_ORIGIN: 'http://localhost:5173',
    });
  });
  it('rejects a missing database URL', () => {
    expect(() => validateEnvironment({})).toThrow('DATABASE_URL');
  });
  it('rejects an invalid port', () => {
    expect(() => validateEnvironment({ DATABASE_URL: databaseUrl, PORT: 'bad' })).toThrow('PORT');
  });
  it('rejects a non-origin URL', () => {
    expect(() => validateEnvironment({ DATABASE_URL: databaseUrl, FRONTEND_ORIGIN: 'http://localhost:5173/path' })).toThrow('FRONTEND_ORIGIN');
  });
  it('rejects a missing JWT secret', () => {
    expect(() =>
      validateEnvironment({
        DATABASE_URL: databaseUrl,
      }),
    ).toThrow('JWT_SECRET');
  });
});
