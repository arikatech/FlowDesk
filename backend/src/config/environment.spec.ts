import { validateEnvironment } from './environment';

const databaseUrl = 'postgresql://test:test@localhost:5432/flowdesk';

describe('environment validation', () => {
  it('sets defaults and preserves a valid URL', () => {
    expect(validateEnvironment({ DATABASE_URL: databaseUrl })).toMatchObject({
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
});
