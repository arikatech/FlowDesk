import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';

import { randomUUID } from 'node:crypto';
import request from 'supertest';

import { AppModule } from '../src/app.module';
import { configureApp } from '../src/configure-app';

import { PrismaService } from '../src/prisma/prisma.service';
import { PasswordService } from '../src/auth/password.service';

import {
  ACCESS_COOKIE,
  REFRESH_COOKIE,
} from '../src/auth/auth.constants';

import {
  jest,
  describe,
  beforeAll,
  afterAll,
  it,
  expect,
} from '@jest/globals';

jest.setTimeout(60000);

type Credentials = {
  access: string;
  refresh: string;
  csrf: string;
};

type InvitationResponse = {
  user: {
    id: number;
    email: string;
  };

  invitationUrl: string;
};

function cookiePair(
  headers: unknown,
  name: string,
): string {
  const values: unknown[] =
    Array.isArray(headers)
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

describe('Employee management', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let origin: string;

  let companyId: number;
  let adminRoleId: number;
  let managerRoleId: number;
  let employeeRoleId: number;
  let departmentId: number;

  let adminId: number;
  let employeeId: number;

  let foreignUserId: number;
  let foreignRoleId: number;
  let foreignDepartmentId: number;

  let admin: Credentials;
  let manager: Credentials;
  let employee: Credentials;

  const companyIds: number[] = [];

  const password = 'ExamplePassword2026!';
  let passwordHash: string;

  const suffix = randomUUID();

  async function createEmployee(
    roleId = employeeRoleId,
    deptId: number | null = null,
    company = companyId,
  ) {
    return prisma.user.create({
      data: {
        companyId: company,
        roleId,
        departmentId: deptId,
        name: 'Test Employee',
        email:
          `employee-${randomUUID()}@example.test`,
        passwordHash,
        isActive: true,
      },
    });
  }

  async function login(
    email: string,
  ): Promise<Credentials> {
    const response =
      await request(app.getHttpServer())
        .post('/api/auth/login')
        .set('Origin', origin)
        .send({ email, password })
        .expect(200);

    const body = response.body as {
      csrfToken: string;
    };

    return {
      access: cookiePair(
        response.headers['set-cookie'],
        ACCESS_COOKIE,
      ),

      refresh: cookiePair(
        response.headers['set-cookie'],
        REFRESH_COOKIE,
      ),

      csrf: body.csrfToken,
    };
  }

  function api(
    credentials: Credentials,
    method: 'get' | 'post' | 'patch',
    path: string,
  ) {
    const client = request(app.getHttpServer());
    const url = `/api${path}`;

    const req =
      method === 'get'
        ? client.get(url)
        : method === 'post'
          ? client.post(url)
          : client.patch(url);

    return req
      .set('Origin', origin)
      .set('Cookie', credentials.access)
      .set('X-CSRF-Token', credentials.csrf);
  }

  function refresh(credentials: Credentials) {
    return request(app.getHttpServer())
      .post('/api/auth/refresh')
      .set('Origin', origin)
      .set('Cookie', credentials.refresh)
      .set('X-CSRF-Token', credentials.csrf);
  }

  function accept(token: string) {
    return request(app.getHttpServer())
      .post('/api/auth/accept-invite')
      .set('Origin', origin)
      .send({ token, password });
  }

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

    passwordHash =
      await app.get(PasswordService)
        .hashPassword(password);

    const company = await prisma.company.create({
      data: {
        name: `Users Test A ${suffix}`,
      },
    });

    companyIds.push(company.id);
    companyId = company.id;

    const foreign = await prisma.company.create({
      data: {
        name: `Users Test B ${suffix}`,
      },
    });

    companyIds.push(foreign.id);

    const adminRole = await prisma.role.create({
      data: {
        companyId,
        name: 'Administrator',
        canManageUsers: true,
        canManageProcesses: true,
      },
    });

    adminRoleId = adminRole.id;

    const managerRole =
      await prisma.role.create({
        data: {
          companyId,
          name: 'HR Manager',
          canManageUsers: true,
        },
      });

    managerRoleId = managerRole.id;

    const employeeRole =
      await prisma.role.create({
        data: {
          companyId,
          name: 'Employee',
        },
      });

    employeeRoleId = employeeRole.id;

    const department =
      await prisma.department.create({
        data: {
          companyId,
          name: 'Engineering',
        },
      });

    departmentId = department.id;

    const foreignRole =
      await prisma.role.create({
        data: {
          companyId: foreign.id,
          name: 'Employee',
        },
      });

    foreignRoleId = foreignRole.id;

    const foreignDepartment =
      await prisma.department.create({
        data: {
          companyId: foreign.id,
          name: 'Engineering',
        },
      });

    foreignDepartmentId = foreignDepartment.id;

    const adminUser =
      await createEmployee(adminRoleId);

    adminId = adminUser.id;

    const managerUser =
      await createEmployee(managerRoleId);

    const employeeUser =
      await createEmployee(employeeRoleId);

    employeeId = employeeUser.id;

    const foreignUser = await createEmployee(
      foreignRoleId,
      foreignDepartmentId,
      foreign.id,
    );

    foreignUserId = foreignUser.id;

    admin = await login(adminUser.email);
    manager = await login(managerUser.email);
    employee = await login(employeeUser.email);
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
    it('returns a tenant-scoped and sanitized employee directory', async () => {
    const response =
      await api(admin, 'get', '/users')
        .expect(200);

    const users = response.body as Array<{
      id: number;
      companyId: number;
      status: string;
    }>;

    expect(users.length).toBeGreaterThan(0);

    for (const user of users) {
      expect(user.companyId).toBe(companyId);

      expect(user)
        .not.toHaveProperty('passwordHash');

      expect(user)
        .not.toHaveProperty('inviteTokenHash');

      expect(user)
        .not.toHaveProperty('authVersion');
    }

    expect(users.map(user => user.id))
      .not.toContain(foreignUserId);

    const ownEmployee = await api(
      admin,
      'get',
      `/users/${employeeId}`,
    ).expect(200);

    expect(ownEmployee.body).toMatchObject({
      id: employeeId,
      status: 'ACTIVE',
    });

    await api(
      admin,
      'get',
      `/users/${foreignUserId}`,
    ).expect(404);
  });

  it('rejects unauthenticated and unauthorized access', async () => {
    await request(app.getHttpServer())
      .get('/api/users')
      .expect(401);

    await api(employee, 'get', '/users')
      .expect(403);

    await api(
      employee,
      'patch',
      `/users/${employeeId}`,
    )
      .send({ name: 'Unauthorized Rename' })
      .expect(403);

    await request(app.getHttpServer())
      .patch(`/api/users/${employeeId}`)
      .set('Origin', origin)
      .set('Cookie', admin.access)
      .send({ name: 'Missing CSRF' })
      .expect(403);
  });

  it('rejects cross-company employee and assignment changes', async () => {
    await api(
      admin,
      'patch',
      `/users/${foreignUserId}`,
    )
      .send({ name: 'Forbidden Rename' })
      .expect(404);

    await api(
      admin,
      'patch',
      `/users/${employeeId}`,
    )
      .send({ roleId: foreignRoleId })
      .expect(404);

    await api(
      admin,
      'patch',
      `/users/${employeeId}`,
    )
      .send({
        departmentId: foreignDepartmentId,
      })
      .expect(404);
  });

  it('prevents administrative privilege escalation', async () => {
    await api(
      manager,
      'patch',
      `/users/${employeeId}`,
    )
      .send({ roleId: adminRoleId })
      .expect(403);

    await api(
      manager,
      'patch',
      `/users/${adminId}`,
    )
      .send({ roleId: employeeRoleId })
      .expect(403);

    await api(
      manager,
      'patch',
      `/users/${adminId}/status`,
    )
      .send({ isActive: false })
      .expect(403);
  });

  it('rejects invalid and forbidden input fields', async () => {
    await api(
      admin,
      'patch',
      `/users/${employeeId}`,
    )
      .send({})
      .expect(400);

    await api(
      admin,
      'patch',
      `/users/${employeeId}`,
    )
      .send({ roleId: null })
      .expect(400);

    await api(
      admin,
      'patch',
      `/users/${employeeId}`,
    )
      .send({
        companyId: companyIds[1],
      })
      .expect(400);

    await api(
      admin,
      'patch',
      `/users/${employeeId}`,
    )
      .send({
        email: 'changed@example.test',
      })
      .expect(400);

    await api(
      admin,
      'patch',
      `/users/${employeeId}/status`,
    )
      .send({ isActive: 'false' })
      .expect(400);
  });

  it('updates names without revocation and revokes sessions on reassignment', async () => {
    const target = await createEmployee();

    const credentials =
      await login(target.email);

    await api(
      admin,
      'patch',
      `/users/${target.id}`,
    )
      .send({ name: 'Renamed Employee' })
      .expect(200);

    await api(credentials, 'get', '/auth/me')
      .expect(200);

    const updated = await api(
      admin,
      'patch',
      `/users/${target.id}`,
    )
      .send({
        roleId: managerRoleId,
        departmentId,
      })
      .expect(200);

    expect(updated.body).toMatchObject({
      roleId: managerRoleId,
      departmentId,
      name: 'Renamed Employee',
    });

    await api(credentials, 'get', '/auth/me')
      .expect(401);

    await refresh(credentials)
      .expect(401);

    const stored =
      await prisma.user.findUniqueOrThrow({
        where: { id: target.id },
      });

    expect(stored.authVersion)
      .toBe(target.authVersion + 1);

    const activeSessions =
      await prisma.authSession.count({
        where: {
          userId: target.id,
          companyId,
          revokedAt: null,
        },
      });

    expect(activeSessions).toBe(0);

    const departmentRemoved = await api(
      admin,
      'patch',
      `/users/${target.id}`,
    )
      .send({ departmentId: null })
      .expect(200);

    expect(departmentRemoved.body)
      .toMatchObject({
        departmentId: null,
      });
  });

  it('protects the last full administrator', async () => {
    await api(
      admin,
      'patch',
      `/users/${adminId}/status`,
    )
      .send({ isActive: false })
      .expect(409);

    await api(
      admin,
      'patch',
      `/users/${adminId}`,
    )
      .send({ roleId: employeeRoleId })
      .expect(409);

    const user =
      await prisma.user.findUniqueOrThrow({
        where: { id: adminId },
      });

    expect(user.isActive).toBe(true);
    expect(user.roleId).toBe(adminRoleId);
  });
    it('revokes all sessions when deactivated and requires a new login after reactivation', async () => {
    const target = await createEmployee();

    const first = await login(target.email);
    const second = await login(target.email);

    const disabled = await api(
      admin,
      'patch',
      `/users/${target.id}/status`,
    )
      .send({ isActive: false })
      .expect(200);

    expect(disabled.body).toMatchObject({
      isActive: false,
      status: 'DEACTIVATED',
    });

    for (const credentials of [first, second]) {
      await api(credentials, 'get', '/auth/me')
        .expect(401);

      await refresh(credentials)
        .expect(401);
    }

    await request(app.getHttpServer())
      .post('/api/auth/login')
      .set('Origin', origin)
      .send({
        email: target.email,
        password,
      })
      .expect(401);

    const enabled = await api(
      admin,
      'patch',
      `/users/${target.id}/status`,
    )
      .send({ isActive: true })
      .expect(200);

    expect(enabled.body).toMatchObject({
      isActive: true,
      status: 'ACTIVE',
    });

    // Old sessions must remain revoked.
    await api(first, 'get', '/auth/me')
      .expect(401);

    const renewed = await login(target.email);

    await api(renewed, 'get', '/auth/me')
      .expect(200);
  });

  it('requires active organizational assignments before reactivation', async () => {
    const inactiveRole =
      await prisma.role.create({
        data: {
          companyId,
          name: 'Inactive Employee Role',
          isActive: false,
        },
      });

    const inactiveDepartment =
      await prisma.department.create({
        data: {
          companyId,
          name: 'Inactive Department',
          isActive: false,
        },
      });

    const target = await prisma.user.create({
      data: {
        companyId,
        roleId: inactiveRole.id,
        departmentId: inactiveDepartment.id,
        name: 'Inactive Employee',
        email:
          `inactive-${randomUUID()}@example.test`,
        passwordHash,
        isActive: false,
      },
    });

    await api(
      admin,
      'patch',
      `/users/${target.id}/status`,
    )
      .send({ isActive: true })
      .expect(409);

    await api(
      admin,
      'patch',
      `/users/${target.id}`,
    )
      .send({
        roleId: employeeRoleId,
        departmentId: null,
      })
      .expect(200);

    await api(
      admin,
      'patch',
      `/users/${target.id}/status`,
    )
      .send({ isActive: true })
      .expect(200);
  });

  it('cancels invitations, invalidates old links and supports reissue', async () => {
    const response = await api(
      admin,
      'post',
      '/invitations',
    )
      .send({
        name: 'Invited Employee',
        email:
          `invite-${randomUUID()}@example.test`,
        roleId: employeeRoleId,
      })
      .expect(201);

    const original =
      response.body as InvitationResponse;

    const id = original.user.id;

    const token = extractToken(
      original.invitationUrl,
    );

    const pending = await api(
      admin,
      'get',
      `/users/${id}`,
    ).expect(200);

    expect(pending.body).toMatchObject({
      status: 'INVITED',
    });

    // Cannot bypass invitation activation.
    await api(
      admin,
      'patch',
      `/users/${id}/status`,
    )
      .send({ isActive: true })
      .expect(409);

    await api(
      admin,
      'post',
      `/invitations/${id}/cancel`,
    ).expect(200);

    await accept(token).expect(400);

    const cancelled = await api(
      admin,
      'get',
      `/users/${id}`,
    ).expect(200);

    expect(cancelled.body).toMatchObject({
      isActive: false,
      status: 'INVITATION_CANCELLED',
      inviteExpiresAt: null,
    });

    const renewedResponse = await api(
      admin,
      'post',
      `/invitations/${id}/reissue`,
    ).expect(200);

    const renewed =
      renewedResponse.body as InvitationResponse;

    const nextToken = extractToken(
      renewed.invitationUrl,
    );

    expect(nextToken).not.toBe(token);
    expect(renewed.user.id).toBe(id);

    await accept(token).expect(400);
    await accept(nextToken).expect(200);

    const active = await api(
      admin,
      'get',
      `/users/${id}`,
    ).expect(200);

    expect(active.body).toMatchObject({
      isActive: true,
      status: 'ACTIVE',
    });
  });

  it('cannot simultaneously accept and cancel one invitation', async () => {
    const response = await api(
      admin,
      'post',
      '/invitations',
    )
      .send({
        name: 'Concurrent Invite',
        email:
          `race-${randomUUID()}@example.test`,
        roleId: employeeRoleId,
      })
      .expect(201);

    const invitation =
      response.body as InvitationResponse;

    const token = extractToken(
      invitation.invitationUrl,
    );

    const id = invitation.user.id;

    const [activation, cancellation] =
      await Promise.all([
        accept(token),

        api(
          admin,
          'post',
          `/invitations/${id}/cancel`,
        ),
      ]);

    expect([
      [200, 404],
      [400, 200],
    ]).toContainEqual([
      activation.status,
      cancellation.status,
    ]);

    const stored =
      await prisma.user.findUniqueOrThrow({
        where: { id },
      });

    expect(stored.inviteTokenHash)
      .toBeNull();

    expect(stored.inviteExpiresAt)
      .toBeNull();

    if (activation.status === 200) {
      expect(stored.isActive).toBe(true);
      expect(stored.passwordHash)
        .not.toBeNull();
    } else {
      expect(stored.isActive).toBe(false);
      expect(stored.passwordHash)
        .toBeNull();
    }
  });

  it('prevents concurrent deactivation of the last two full administrators', async () => {
    const secondAdmin =
      await createEmployee(adminRoleId);

    const secondCredentials =
      await login(secondAdmin.email);

    const results = await Promise.all([
      api(
        admin,
        'patch',
        `/users/${adminId}/status`,
      ).send({
        isActive: false,
      }),

      api(
        secondCredentials,
        'patch',
        `/users/${secondAdmin.id}/status`,
      ).send({
        isActive: false,
      }),
    ]);

    expect(
      results.map(result => result.status).sort(),
    ).toEqual([200, 409]);

    const remainingAdmins =
      await prisma.user.count({
        where: {
          companyId,
          isActive: true,

          role: {
            is: {
              isActive: true,
              canManageUsers: true,
              canManageProcesses: true,
            },
          },
        },
      });

    expect(remainingAdmins).toBe(1);
  });
});

