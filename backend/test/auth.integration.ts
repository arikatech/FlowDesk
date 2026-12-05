import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';

import { randomUUID } from 'node:crypto';
import request from 'supertest';

import { AppModule } from '../src/app.module';
import { configureApp } from '../src/configure-app';

import { PrismaService } from '../src/prisma/prisma.service';

import {
  ACCESS_COOKIE,
  REFRESH_COOKIE,
} from '../src/auth/auth.constants';

jest.setTimeout(30000);

function cookiePair(
  headers: unknown,
  name: string,
): string {
  const values = Array.isArray(headers)
    ? headers
    : [headers];

  const entry = values.find(
    (value): value is string =>
      typeof value === 'string' &&
      value.startsWith(`${name}=`),
  );

  if (!entry) {
    throw new Error(`Missing cookie: ${name}`);
  }

  return entry.split(';')[0];
}

describe('Authentication integration', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let companyId: number | undefined;
  let origin: string;

  const suffix = randomUUID();

  const email =
    `auth-${suffix}@example.test`;

  const password = 'ExamplePassword2026!';

  beforeAll(async () => {
    const moduleRef =
      await Test.createTestingModule({
        imports: [AppModule],
      }).compile();

    app = moduleRef.createNestApplication();

    configureApp(app);

    await app.init();

    prisma = app.get(PrismaService);

    origin = app.get(ConfigService)
      .getOrThrow<string>('FRONTEND_ORIGIN');

    const response =
      await request(app.getHttpServer())
        .post('/api/companies')
        .send({
          companyName: `Auth Test ${suffix}`,
          name: 'Authentication Tester',
          email,
          password,
        })
        .expect(201);

    companyId = response.body.company.id;
  });

  afterAll(async () => {
    try {
      if (prisma && companyId !== undefined) {
        await prisma.$transaction([
          prisma.authSession.deleteMany({
            where: { companyId },
          }),

          prisma.user.deleteMany({
            where: { companyId },
          }),

          prisma.role.deleteMany({
            where: { companyId },
          }),

          prisma.company.deleteMany({
            where: { id: companyId },
          }),
        ]);
      }
    } finally {
      if (app) {
        await app.close();
      }
    }
  });

  async function login() {
    const response =
      await request(app.getHttpServer())
        .post('/api/auth/login')
        .set('Origin', origin)
        .send({ email, password })
        .expect(200);

    return {
      access: cookiePair(
        response.headers['set-cookie'],
        ACCESS_COOKIE,
      ),

      refresh: cookiePair(
        response.headers['set-cookie'],
        REFRESH_COOKIE,
      ),

      csrf: response.body.csrfToken as string,

      body: response.body,
    };
  }
    it('rejects unauthenticated requests', async () => {
    await request(app.getHttpServer())
      .get('/api/auth/me')
      .expect(401);
  });

  it('rejects login with an incorrect password', async () => {
    await request(app.getHttpServer())
      .post('/api/auth/login')
      .set('Origin', origin)
      .send({
        email,
        password: 'IncorrectPassword',
      })
      .expect(401);
  });

  it('rejects an untrusted login origin', async () => {
    await request(app.getHttpServer())
      .post('/api/auth/login')
      .set('Origin', 'https://untrusted.example')
      .send({ email, password })
      .expect(403);
  });

  it('logs in and authenticates a protected request', async () => {
    const session = await login();

    expect(session.body)
      .not.toHaveProperty('accessToken');

    expect(session.body)
      .not.toHaveProperty('refreshToken');

    expect(session.body.user)
      .not.toHaveProperty('passwordHash');

    expect(session.csrf)
      .toMatch(/^[a-f0-9]{64}$/);

    const response =
      await request(app.getHttpServer())
        .get('/api/auth/me')
        .set('Cookie', session.access)
        .expect(200);

    expect(response.body.email).toBe(email);
    expect(response.body.companyId)
      .toBe(companyId);

    await request(app.getHttpServer())
      .get('/api/auth/me')
      .set(
        'Cookie',
        `${ACCESS_COOKIE}=invalid-token`,
      )
      .expect(401);

    const csrfResponse =
      await request(app.getHttpServer())
        .get('/api/auth/csrf')
        .set('Cookie', session.refresh)
        .expect(200);

    expect(csrfResponse.body.csrfToken)
      .toBe(session.csrf);
  });
    it('rotates refresh tokens and revokes sessions on logout', async () => {
    const session = await login();

    const server = app.getHttpServer();

    await request(server)
      .post('/api/auth/refresh')
      .set('Origin', origin)
      .set('Cookie', session.refresh)
      .expect(403);

    await request(server)
      .post('/api/auth/refresh')
      .set('Origin', 'https://untrusted.example')
      .set('Cookie', session.refresh)
      .set('X-CSRF-Token', session.csrf)
      .expect(403);

    const refresh = () =>
      request(server)
        .post('/api/auth/refresh')
        .set('Origin', origin)
        .set('Cookie', session.refresh)
        .set('X-CSRF-Token', session.csrf);

    const responses = await Promise.all([
      refresh(),
      refresh(),
    ]);

    expect(
      responses.map(r => r.status).sort(),
    ).toEqual([200, 401]);

    const successful = responses.find(
      r => r.status === 200,
    )!;

    const nextRefresh = cookiePair(
      successful.headers['set-cookie'],
      REFRESH_COOKIE,
    );

    const nextAccess = cookiePair(
      successful.headers['set-cookie'],
      ACCESS_COOKIE,
    );

    expect(nextRefresh)
      .not.toBe(session.refresh);

    // Reusing the old refresh credential must fail.
    await refresh().expect(401);

    await request(server)
      .post('/api/auth/logout')
      .set('Origin', origin)
      .set('Cookie', nextRefresh)
      .set('X-CSRF-Token', session.csrf)
      .expect(204);

    // Replay the saved JWT after server-side logout.
    await request(server)
      .get('/api/auth/me')
      .set('Cookie', nextAccess)
      .expect(401);

    await request(server)
      .post('/api/auth/refresh')
      .set('Origin', origin)
      .set('Cookie', nextRefresh)
      .set('X-CSRF-Token', session.csrf)
      .expect(401);
  });
    it('invalidates all sessions when authVersion changes', async () => {
    const first = await login();
    const second = await login();

    await prisma.user.update({
      where: { email },

      data: {
        authVersion: {
          increment: 1,
        },
      },
    });

    for (const session of [first, second]) {
      await request(app.getHttpServer())
        .get('/api/auth/me')
        .set('Cookie', session.access)
        .expect(401);

      await request(app.getHttpServer())
        .post('/api/auth/refresh')
        .set('Origin', origin)
        .set('Cookie', session.refresh)
        .set('X-CSRF-Token', session.csrf)
        .expect(401);
    }

    const renewedSession = await login();

    await request(app.getHttpServer())
      .get('/api/auth/me')
      .set('Cookie', renewedSession.access)
      .expect(200);
  });

  it('rejects expired server-side sessions', async () => {
    const session = await login();

    const rawRefresh =
      session.refresh.slice(
        REFRESH_COOKIE.length + 1,
      );

    const sessionId =
      rawRefresh.split('.')[0];

    await prisma.authSession.update({
      where: { id: sessionId },

      data: {
        expiresAt: new Date(Date.now() - 1000),
      },
    });

    await request(app.getHttpServer())
      .get('/api/auth/me')
      .set('Cookie', session.access)
      .expect(401);

    await request(app.getHttpServer())
      .post('/api/auth/refresh')
      .set('Origin', origin)
      .set('Cookie', session.refresh)
      .set('X-CSRF-Token', session.csrf)
      .expect(401);
  });
});