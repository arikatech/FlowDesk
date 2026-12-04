import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';

import request from 'supertest';

import { AppModule } from '../src/app.module';
import { configureApp } from '../src/configure-app';
import { PrismaService } from '../src/prisma/prisma.service';
import { PasswordService } from '../src/auth/password.service';

describe('Company registration', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  const suffix = randomUUID();

  const registration = {
    companyName: `Test Company ${suffix}`,
    name: 'Test Administrator',
    email: `test-${suffix}@example.test`,
    password: 'ExamplePassword2026!',
  };

  const duplicateCompanyName = `Duplicate ${suffix}`;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();

    configureApp(app);

    await app.init();

    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    try {
      if (prisma) {
        const companies = await prisma.company.findMany({
          where: {
            name: {
              in: [
                registration.companyName,
                duplicateCompanyName,
              ],
            },
          },
          select: {
            id: true,
          },
        });

        const companyIds = companies.map(
          company => company.id,
        );

        await prisma.$transaction([
          prisma.user.deleteMany({
            where: {
              companyId: { in: companyIds },
            },
          }),

          prisma.role.deleteMany({
            where: {
              companyId: { in: companyIds },
            },
          }),

          prisma.company.deleteMany({
            where: {
              id: { in: companyIds },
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

  it('creates a company and its administrator', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/companies')
      .send(registration)
      .expect(201);

    expect(response.body.company.name)
      .toBe(registration.companyName);

    expect(response.body.admin.email)
      .toBe(registration.email);

    expect(response.body.admin.isActive).toBe(true);

    expect(response.body.role).toMatchObject({
      name: 'Administrator',
      canManageUsers: true,
      canManageProcesses: true,
    });

    expect(response.body.admin)
      .not.toHaveProperty('passwordHash');

    expect(response.body.admin)
      .not.toHaveProperty('inviteTokenHash');

    const user = await prisma.user.findUniqueOrThrow({
      where: {
        email: registration.email,
      },
      include: {
        role: true,
      },
    });

    expect(user.companyId)
      .toBe(response.body.company.id);

    expect(user.role.canManageUsers).toBe(true);
    expect(user.role.canManageProcesses).toBe(true);

    expect(user.passwordHash)
      .not.toBe(registration.password);

    expect(user.passwordHash).not.toBeNull();

    const passwordService = new PasswordService();

    await expect(
      passwordService.verifyPassword(
        registration.password,
        user.passwordHash!,
      ),
    ).resolves.toBe(true);
  });

  it('rolls back registration on duplicate email', async () => {
    await request(app.getHttpServer())
      .post('/api/companies')
      .send({
        ...registration,
        companyName: duplicateCompanyName,
      })
      .expect(409);

    const orphanedCompanies = await prisma.company.count({
      where: {
        name: duplicateCompanyName,
      },
    });

    expect(orphanedCompanies).toBe(0);
  });

  it('rejects invalid email addresses', async () => {
    await request(app.getHttpServer())
      .post('/api/companies')
      .send({
        ...registration,
        email: 'invalid-email',
      })
      .expect(400);
  });

  it('rejects client-supplied administrative attributes', async () => {
    await request(app.getHttpServer())
      .post('/api/companies')
      .send({
        ...registration,
        companyId: 1,
        roleId: 1,
      })
      .expect(400);
  });
});