export function validateEnvironment(config: Record<string, unknown>) {
  const databaseUrl = config.DATABASE_URL;
  if (typeof databaseUrl !== 'string' || !/^postgres(?:ql)?:\/\//.test(databaseUrl)) {
    throw new Error('DATABASE_URL must be a PostgreSQL connection URL');
  }
  const port = Number(config.PORT ?? 3000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('PORT must be an integer from 1 to 65535');
  }
  const origin = config.FRONTEND_ORIGIN ?? 'http://localhost:5173';
  if (typeof origin !== 'string') throw new Error('FRONTEND_ORIGIN must be a URL');
  const parsed = new URL(origin);
  if (!['http:', 'https:'].includes(parsed.protocol) || parsed.origin !== origin) {
    throw new Error('FRONTEND_ORIGIN must be an HTTP(S) origin without a trailing slash');
  }
  const jwtSecret = config.JWT_SECRET;
  if (
    typeof jwtSecret !== 'string' ||
    !/^[a-f0-9]{64}$/i.test(jwtSecret)
  ) {
    throw new Error(
      'JWT_SECRET must be a 32-byte hexadecimal secret',
    );
  } 
  return { ...config, DATABASE_URL: databaseUrl, PORT: port, FRONTEND_ORIGIN: origin };
}
