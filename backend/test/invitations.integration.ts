import {
  INestApplication,
} from '@nestjs/common';

import { Test } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';

import { randomUUID } from 'node:crypto';
import request from 'supertest';

import { AppModule } from '../src/app.module';
import { configureApp } from '../src/configure-app';

import {
  PrismaService,
} from '../src/prisma/prisma.service';

import {
  PasswordService,
} from '../src/auth/password.service';

import {
  ACCESS_COOKIE,
} from '../src/auth/auth.constants';

import {
  hashToken,
} from '../src/auth/auth.tokens';

jest.setTimeout(30000);

type Credentials = {
  cookie: string;
  csrf: string;
};

type InvitationResponse = {
  user: {
    id: number;
    companyId: number;
    roleId: number;
    email: string;
    isActive: boolean;
  };

  invitationUrl: string;
};

function extractToken(
  invitationUrl: string,
): string {
  const fragment =
    new URL(invitationUrl).hash.slice(1);

  const token =
    new URLSearchParams(fragment).get('token');

  if (!token) {
    throw new Error('Missing invitation token');
  }

  return token;
}

describe('Invitations and authorization', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let origin: string;

  const companyIds: number[] = [];

  let companyAId: number;
  let adminRoleId: number;
  let employeeRoleId: number;
  let foreignRoleId: number;
  let foreignDepartmentId: number;

  let admin: Credentials;
  let employee: Credentials;
  let manager: Credentials;
  let foreignAdmin: Credentials;

  const password = 'ExamplePassword2026!';

  const suffix = randomUUID();

  const adminEmail =
    `admin-${suffix}@example.test`;

  const employeeEmail =
    `employee-${suffix}@example.test`;

  const managerEmail =
    `manager-${suffix}@example.test`;

  const foreignEmail =
    `foreign-${suffix}@example.test`;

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

    const passwordHash =
      await app.get(PasswordService)
        .hashPassword(password);

    const a = await prisma.company.create({
      data: {
        name: `Invitation Test A ${suffix}`,
      },
    });

    companyIds.push(a.id);
    companyAId = a.id;

    const b = await prisma.company.create({
      data: {
        name: `Invitation Test B ${suffix}`,
      },
    });

    companyIds.push(b.id);

    const adminRole = await prisma.role.create({
      data: {
        companyId: a.id,
        name: 'Administrator',
        canManageUsers: true,
        canManageProcesses: true,
      },
    });

    adminRoleId = adminRole.id;

    const employeeRole = await prisma.role.create({
      data: {
        companyId: a.id,
        name: 'Employee',
      },
    });

    employeeRoleId = employeeRole.id;

    const managerRole = await prisma.role.create({
      data: {
        companyId: a.id,
        name: 'HR Manager',
        canManageUsers: true,
        canManageProcesses: false,
      },
    });

    const foreignRole = await prisma.role.create({
      data: {
        companyId: b.id,
        name: 'Administrator',
        canManageUsers: true,
        canManageProcesses: true,
      },
    });

    foreignRoleId = foreignRole.id;

    const foreignDepartment =
      await prisma.department.create({
        data: {
          companyId: b.id,
          name: 'Engineering',
        },
      });

    foreignDepartmentId =
      foreignDepartment.id;

    await prisma.user.createMany({
      data: [
        {
          companyId: a.id,
          roleId: adminRole.id,
          email: adminEmail,
          name: 'Admin',
          passwordHash,
          isActive: true,
        },
        {
          companyId: a.id,
          roleId: employeeRole.id,
          email: employeeEmail,
          name: 'Employee',
          passwordHash,
          isActive: true,
        },
        {
          companyId: a.id,
          roleId: managerRole.id,
          email: managerEmail,
          name: 'User Manager',
          passwordHash,
          isActive: true,
        },
        {
          companyId: b.id,
          roleId: foreignRole.id,
          email: foreignEmail,
          name: 'Foreign Admin',
          passwordHash,
          isActive: true,
        },
      ],
    });

    admin = await login(adminEmail);
    employee = await login(employeeEmail);
    manager = await login(managerEmail);
    foreignAdmin = await login(foreignEmail);
  });
    afterAll(async () => {
    try {
      if (prisma && companyIds.length > 0) {
        const scope = {
          companyId: {
            in: companyIds,
          },
        };

        await prisma.$transaction([
          prisma.authSession.deleteMany({
            where: scope,
          }),

          prisma.user.deleteMany({
            where: scope,
          }),

          prisma.role.deleteMany({
            where: scope,
          }),

          prisma.department.deleteMany({
            where: scope,
          }),

          prisma.company.deleteMany({
            where: {
              id: {
                in: companyIds,
              },
            },
          }),
        ]);
      }
    } finally {
      if (app) {
        await app.close();
      }
    }
  });

  async function login(
    email: string,
    loginPassword = password,
  ): Promise<Credentials> {
    const response =
      await request(app.getHttpServer())
        .post('/api/auth/login')
        .set('Origin', origin)
        .send({
          email,
          password: loginPassword,
        })
        .expect(200);

    const headers: unknown =
      response.headers['set-cookie'];

    const values: unknown[] =
      Array.isArray(headers)
        ? headers
        : [headers];

    const access = values.find(
      (value): value is string =>
        typeof value === 'string' &&
        value.startsWith(`${ACCESS_COOKIE}=`),
    );

    if (!access) {
      throw new Error('Missing access cookie');
    }

    const body = response.body as {
      csrfToken: string;
    };

    return {
      cookie: access.split(';')[0],
      csrf: body.csrfToken,
    };
  }

  function invitationData() {
    return {
      name: 'Invited Employee',
      email:
        `invite-${randomUUID()}@example.test`,
      roleId: employeeRoleId,
    };
  }

  function invite(
    credentials: Credentials,
    data: Record<string, unknown>,
  ) {
    return request(app.getHttpServer())
      .post('/api/invitations')
      .set('Origin', origin)
      .set('Cookie', credentials.cookie)
      .set(
        'X-CSRF-Token',
        credentials.csrf,
      )
      .send(data);
  }

  function accept(
    token: string,
    newPassword = password,
  ) {
    return request(app.getHttpServer())
      .post('/api/auth/accept-invite')
      .set('Origin', origin)
      .send({
        token,
        password: newPassword,
      });
  }

  function reissue(
    credentials: Credentials,
    userId: number,
  ) {
    return request(app.getHttpServer())
      .post(`/api/invitations/${userId}/reissue`)
      .set('Origin', origin)
      .set('Cookie', credentials.cookie)
      .set(
        'X-CSRF-Token',
        credentials.csrf,
      );
  }
    it('rejects unauthenticated invitations', async () => {
    await request(app.getHttpServer())
      .post('/api/invitations')
      .set('Origin', origin)
      .send(invitationData())
      .expect(401);
  });

  it('rejects invitations without CSRF protection', async () => {
    await request(app.getHttpServer())
      .post('/api/invitations')
      .set('Origin', origin)
      .set('Cookie', admin.cookie)
      .send(invitationData())
      .expect(403);
  });

  it('rejects invitations from ordinary employees', async () => {
    await invite(
      employee,
      invitationData(),
    ).expect(403);
  });

  it('rejects roles belonging to another company', async () => {
    await invite(admin, {
      ...invitationData(),
      roleId: foreignRoleId,
    }).expect(404);
  });

  it('rejects departments belonging to another company', async () => {
    await invite(admin, {
      ...invitationData(),
      departmentId: foreignDepartmentId,
    }).expect(404);
  });

  it('prevents privilege escalation', async () => {
    await invite(manager, {
      ...invitationData(),
      roleId: adminRoleId,
    }).expect(403);
  });

  it('rejects client-supplied tenant identifiers', async () => {
    await invite(admin, {
      ...invitationData(),
      companyId: companyIds[1],
    }).expect(400);
  });
    it('creates an inactive invited account', async () => {
    const data = invitationData();

    const response =
      await invite(admin, data).expect(201);

    const body =
      response.body as InvitationResponse;

    expect(body.user.companyId)
      .toBe(companyAId);

    expect(body.user.roleId)
      .toBe(employeeRoleId);

    expect(body.user.isActive).toBe(false);

    expect(body.user)
      .not.toHaveProperty('inviteTokenHash');

    expect(body.user)
      .not.toHaveProperty('passwordHash');

    const token = extractToken(
      body.invitationUrl,
    );

    const stored =
      await prisma.user.findUniqueOrThrow({
        where: {
          id: body.user.id,
        },
      });

    expect(stored.passwordHash).toBeNull();

    expect(stored.inviteTokenHash)
      .toBe(hashToken(token));

    expect(
      stored.inviteExpiresAt!.getTime(),
    ).toBeGreaterThan(Date.now());

    await invite(admin, data).expect(409);
  });

  it('activates the employee and consumes the invitation', async () => {
    const data = invitationData();

    const response =
      await invite(admin, data).expect(201);

    const body =
      response.body as InvitationResponse;

    const token =
      extractToken(body.invitationUrl);

    // Cannot log in before accepting.
    await request(app.getHttpServer())
      .post('/api/auth/login')
      .set('Origin', origin)
      .send({
        email: data.email,
        password,
      })
      .expect(401);

    await accept(token).expect(200);

    const activated =
      await prisma.user.findUniqueOrThrow({
        where: {
          id: body.user.id,
        },
      });

    expect(activated.isActive).toBe(true);

    expect(activated.passwordHash)
      .not.toBeNull();

    expect(activated.passwordHash)
      .not.toBe(password);

    expect(activated.inviteTokenHash)
      .toBeNull();

    expect(activated.inviteExpiresAt)
      .toBeNull();

    expect(activated.authVersion).toBe(1);

    // Single-use token.
    await accept(token).expect(400);

    const credentials =
      await login(data.email);

    await request(app.getHttpServer())
      .get('/api/auth/me')
      .set('Cookie', credentials.cookie)
      .expect(200);
  });
    it('rejects expired invitations and supports reissue', async () => {
    const response =
      await invite(
        admin,
        invitationData(),
      ).expect(201);

    const original =
      response.body as InvitationResponse;

    const oldToken = extractToken(
      original.invitationUrl,
    );

    await prisma.user.update({
      where: {
        id: original.user.id,
      },

      data: {
        inviteExpiresAt:
          new Date(Date.now() - 1000),
      },
    });

    await accept(oldToken).expect(400);

    // Another company's admin cannot reissue it.
    await reissue(
      foreignAdmin,
      original.user.id,
    ).expect(404);

    const renewedResponse =
      await reissue(
        admin,
        original.user.id,
      ).expect(200);

    const renewed =
      renewedResponse.body as InvitationResponse;

    const nextToken = extractToken(
      renewed.invitationUrl,
    );

    expect(nextToken).not.toBe(oldToken);

    expect(renewed.user.id)
      .toBe(original.user.id);

    await accept(oldToken).expect(400);

    await accept(nextToken).expect(200);

    // Active users cannot receive another invitation.
    await reissue(
      admin,
      original.user.id,
    ).expect(404);
  });

  it('allows only one concurrent activation', async () => {
    const response =
      await invite(
        admin,
        invitationData(),
      ).expect(201);

    const body =
      response.body as InvitationResponse;

    const token = extractToken(
      body.invitationUrl,
    );

    const passwords = [
      'FirstExamplePassword2026!',
      'SecondExamplePassword2026!',
    ];

    const responses = await Promise.all(
      passwords.map(value =>
        accept(token, value),
      ),
    );

    expect(
      responses.map(r => r.status).sort(),
    ).toEqual([200, 400]);

    const winner = responses.findIndex(
      r => r.status === 200,
    );

    await login(
      body.user.email,
      passwords[winner],
    );

    const stored =
      await prisma.user.findUniqueOrThrow({
        where: {
          id: body.user.id,
        },
      });

    expect(stored.isActive).toBe(true);

    expect(stored.inviteTokenHash)
      .toBeNull();

    expect(stored.authVersion).toBe(1);
  });
});