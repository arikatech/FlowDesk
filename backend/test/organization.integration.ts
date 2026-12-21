import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';

import { randomUUID } from 'node:crypto';
import request from 'supertest';

import { AppModule } from '../src/app.module';
import { configureApp } from '../src/configure-app';

import { PrismaService } from '../src/prisma/prisma.service';
import { PasswordService } from '../src/auth/password.service';
import { ACCESS_COOKIE } from '../src/auth/auth.constants';
import {
  jest,
  describe,
  beforeAll,
  afterAll,
  it,
  expect,
} from '@jest/globals';

jest.setTimeout(30000);

type Credentials = {
  cookie: string;
  csrf: string;
};

describe('Organization management', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let origin: string;

  const companyIds: number[] = [];

  let companyId: number;
  let adminRoleId: number;
  let employeeRoleId: number;
  let managerRoleId: number;
  let departmentId: number;

  let foreignRoleId: number;
  let foreignDepartmentId: number;

  let admin: Credentials;
  let manager: Credentials;
  let employee: Credentials;

  const suffix = randomUUID();
  const password = 'ExamplePassword2026!';

  async function login(
    email: string,
  ): Promise<Credentials> {
    const response =
      await request(app.getHttpServer())
        .post('/api/auth/login')
        .set('Origin', origin)
        .send({ email, password })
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

    return {
      cookie: access.split(';')[0],
      csrf: response.body.csrfToken as string,
    };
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

    const passwordHash =
      await app.get(PasswordService)
        .hashPassword(password);

    const company = await prisma.company.create({
      data: {
        name: `Organization Test A ${suffix}`,
      },
    });

    companyIds.push(company.id);
    companyId = company.id;

    const foreign = await prisma.company.create({
      data: {
        name: `Organization Test B ${suffix}`,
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

    const employeeRole = await prisma.role.create({
      data: {
        companyId,
        name: 'Employee',
      },
    });

    employeeRoleId = employeeRole.id;

    const managerRole = await prisma.role.create({
      data: {
        companyId,
        name: 'HR Manager',
        canManageUsers: true,
      },
    });

    managerRoleId = managerRole.id;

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

    foreignDepartmentId =
      foreignDepartment.id;

    const adminEmail =
      `admin-${suffix}@example.test`;

    const managerEmail =
      `manager-${suffix}@example.test`;

    const employeeEmail =
      `employee-${suffix}@example.test`;

    await prisma.user.createMany({
      data: [
        {
          companyId,
          roleId: adminRoleId,
          name: 'Admin',
          email: adminEmail,
          passwordHash,
          isActive: true,
        },
        {
          companyId,
          roleId: managerRoleId,
          name: 'Manager',
          email: managerEmail,
          passwordHash,
          isActive: true,
        },
        {
          companyId,
          roleId: employeeRoleId,
          departmentId,
          name: 'Employee',
          email: employeeEmail,
          passwordHash,
          isActive: true,
        },
      ],
    });

    admin = await login(adminEmail);
    manager = await login(managerEmail);
    employee = await login(employeeEmail);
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

          prisma.processRoleVisibility.deleteMany({
            where: scope,
          }),

          prisma.processDepartmentVisibility.deleteMany({
            where: scope,
          }),

          prisma.workflowStep.deleteMany({
            where: scope,
          }),

          prisma.processVersion.deleteMany({
            where: scope,
          }),

          prisma.process.deleteMany({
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

  function api(
    credentials: Credentials,
    method: 'get' | 'post' | 'patch',
    path: string,
  ) {
    return request(app.getHttpServer())[method](`/api${path}`)
      .set('Origin', origin)
      .set('Cookie', credentials.cookie)
      .set('X-CSRF-Token', credentials.csrf);
  }

  it('creates, renames, deactivates and reactivates departments', async () => {
    const created = await api(
      admin,
      'post',
      '/departments',
    )
      .send({ name: '  Finance  ' })
      .expect(201);

    expect(created.body).toMatchObject({
      companyId,
      name: 'Finance',
      isActive: true,
    });

    const id = created.body.id as number;

    await api(admin, 'post', '/departments')
      .send({ name: 'Finance' })
      .expect(409);

    await api(admin, 'patch', `/departments/${id}`)
      .send({ name: 'Financial Operations' })
      .expect(200);

    const deactivated = await api(
      admin,
      'patch',
      `/departments/${id}`,
    )
      .send({ isActive: false })
      .expect(200);

    expect(deactivated.body.isActive).toBe(false);

    const reactivated = await api(
      admin,
      'patch',
      `/departments/${id}`,
    )
      .send({ isActive: true })
      .expect(200);

    expect(reactivated.body.isActive).toBe(true);
  });

  it('creates and updates custom roles', async () => {
    const created = await api(admin, 'post', '/roles')
      .send({ name: 'Process Designer' })
      .expect(201);

    expect(created.body).toMatchObject({
      companyId,
      name: 'Process Designer',
      canManageUsers: false,
      canManageProcesses: false,
      isActive: true,
    });

    const id = created.body.id as number;

    await api(admin, 'post', '/roles')
      .send({ name: 'Process Designer' })
      .expect(409);

    const updated = await api(
      admin,
      'patch',
      `/roles/${id}`,
    )
      .send({
        canManageProcesses: true,
      })
      .expect(200);

    expect(updated.body.canManageProcesses)
      .toBe(true);

    const inactive = await api(
      admin,
      'patch',
      `/roles/${id}`,
    )
      .send({ isActive: false })
      .expect(200);

    expect(inactive.body.isActive).toBe(false);

    await api(admin, 'patch', `/roles/${id}`)
      .send({ isActive: true })
      .expect(200);
  });

  it('rejects unauthenticated and unauthorized access', async () => {
    await request(app.getHttpServer())
      .get('/api/departments')
      .expect(401);

    await api(employee, 'get', '/departments')
      .expect(403);

    await api(employee, 'get', '/roles')
      .expect(403);

    await api(employee, 'post', '/roles')
      .send({ name: 'Unauthorized Role' })
      .expect(403);
  });

  it('rejects mutations without a CSRF token', async () => {
    await request(app.getHttpServer())
      .post('/api/departments')
      .set('Origin', origin)
      .set('Cookie', admin.cookie)
      .send({ name: 'Without CSRF' })
      .expect(403);
  });

  it('rejects invalid input and tenant injection', async () => {
    await api(admin, 'post', '/departments')
      .send({ name: '' })
      .expect(400);

    await api(admin, 'post', '/roles')
      .send({
        name: 'Injected Role',
        companyId: companyIds[1],
      })
      .expect(400);

    await api(
      admin,
      'patch',
      `/departments/${departmentId}`,
    )
      .send({ name: null })
      .expect(400);

    await api(admin, 'patch', `/roles/${employeeRoleId}`)
      .send({ isActive: 'false' })
      .expect(400);

    await api(admin, 'patch', `/roles/${employeeRoleId}`)
      .send({})
      .expect(400);

    await api(admin, 'get', '/roles/-1')
      .expect(400);
  });

  it('isolates department and role reads and updates by tenant', async () => {
    const departments = await api(
      admin,
      'get',
      '/departments',
    ).expect(200);

    expect(departments.body).not.toContainEqual(
      expect.objectContaining({
        id: foreignDepartmentId,
      }),
    );

    const roles = await api(
      admin,
      'get',
      '/roles',
    ).expect(200);

    expect(roles.body).not.toContainEqual(
      expect.objectContaining({
        id: foreignRoleId,
      }),
    );

    await api(
      admin,
      'get',
      `/departments/${foreignDepartmentId}`,
    ).expect(404);

    await api(
      admin,
      'patch',
      `/departments/${foreignDepartmentId}`,
    )
      .send({ name: 'Unauthorized Rename' })
      .expect(404);

    await api(
      admin,
      'get',
      `/roles/${foreignRoleId}`,
    ).expect(404);

    await api(
      admin,
      'patch',
      `/roles/${foreignRoleId}`,
    )
      .send({ name: 'Unauthorized Role Rename' })
      .expect(404);
  });

  it('prevents deactivation of roles and departments with active employees', async () => {
    await api(
      admin,
      'patch',
      `/departments/${departmentId}`,
    )
      .send({ isActive: false })
      .expect(409);

    await api(
      admin,
      'patch',
      `/roles/${employeeRoleId}`,
    )
      .send({ isActive: false })
      .expect(409);
  });

  it('protects roles and departments referenced by process configurations', async () => {
    const role = await prisma.role.create({
      data: {
        companyId,
        name: 'Workflow Reviewer',
      },
    });

    const department =
      await prisma.department.create({
        data: {
          companyId,
          name: 'Workflow Department',
        },
      });

    const process = await prisma.process.create({
      data: {
        companyId,
        name: 'Organization Test Process',
      },
    });

    const version =
      await prisma.processVersion.create({
        data: {
          companyId,
          processId: process.id,
          versionNumber: 1,
          visibilityMode: 'RESTRICTED',
        },
      });

    await prisma.processDepartmentVisibility.create({
      data: {
        companyId,
        processVersionId: version.id,
        departmentId: department.id,
      },
    });

    await prisma.processRoleVisibility.create({
      data: {
        companyId,
        processVersionId: version.id,
        roleId: role.id,
      },
    });

    await prisma.workflowStep.create({
      data: {
        companyId,
        processVersionId: version.id,
        stepKey: 'review',
        name: 'Review',
        stepType: 'APPROVAL',
        assignmentStrategy: 'COMPANY',
        assignedRoleId: role.id,
        isStart: true,
      },
    });

    await api(
      admin,
      'patch',
      `/roles/${role.id}`,
    )
      .send({ isActive: false })
      .expect(409);

    await api(
      admin,
      'patch',
      `/departments/${department.id}`,
    )
      .send({ isActive: false })
      .expect(409);
  });

  it('prevents role-based privilege escalation', async () => {
    await api(manager, 'post', '/roles')
      .send({
        name: 'Escalated Role',
        canManageProcesses: true,
      })
      .expect(403);

    await api(
      manager,
      'patch',
      `/roles/${employeeRoleId}`,
    )
      .send({ canManageProcesses: true })
      .expect(403);

    await api(
      manager,
      'patch',
      `/roles/${adminRoleId}`,
    )
      .send({ canManageProcesses: false })
      .expect(403);

    // HR Manager can still create an ordinary role.
    await api(manager, 'post', '/roles')
      .send({ name: 'HR Assistant' })
      .expect(201);
  });

  it('protects the last full administrator', async () => {
    await api(
      admin,
      'patch',
      `/roles/${adminRoleId}`,
    )
      .send({ canManageProcesses: false })
      .expect(409);

    const role =
      await prisma.role.findUniqueOrThrow({
        where: { id: adminRoleId },
      });

    expect(role.canManageUsers).toBe(true);
    expect(role.canManageProcesses).toBe(true);
  });

  it('applies updated permissions to existing sessions', async () => {
    await api(manager, 'get', '/roles')
      .expect(200);

    try {
      await api(
        admin,
        'patch',
        `/roles/${managerRoleId}`,
      )
        .send({ canManageUsers: false })
        .expect(200);

      // Reuse the same access cookie.
      await api(manager, 'get', '/roles')
        .expect(403);
    } finally {
      await api(
        admin,
        'patch',
        `/roles/${managerRoleId}`,
      )
        .send({ canManageUsers: true })
        .expect(200);
    }

    await api(manager, 'get', '/roles')
      .expect(200);
  });

  it('cannot concurrently invite into and deactivate the same department', async () => {
    const created = await api(
      admin,
      'post',
      '/departments',
    )
      .send({
        name: 'Concurrent Department',
      })
      .expect(201);

    const id = created.body.id as number;

    const [invitation, deactivation] =
      await Promise.all([
        api(admin, 'post', '/invitations')
          .send({
            name: 'Concurrent Employee',
            email:
              `concurrent-${suffix}@example.test`,
            roleId: employeeRoleId,
            departmentId: id,
          }),

        api(admin, 'patch', `/departments/${id}`)
          .send({ isActive: false }),
      ]);

    expect([
      [201, 409],
      [404, 200],
    ]).toContainEqual([
      invitation.status,
      deactivation.status,
    ]);

    const department =
      await prisma.department.findUniqueOrThrow({
        where: { id },
      });

    const pending = await prisma.user.count({
      where: {
        companyId,
        departmentId: id,
        inviteTokenHash: {
          not: null,
        },
      },
    });

    if (invitation.status === 201) {
      expect(department.isActive).toBe(true);
      expect(pending).toBe(1);
    } else {
      expect(department.isActive).toBe(false);
      expect(pending).toBe(0);
    }
  });
});
