import {
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';

import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import type { PublicUser } from '../auth/auth.types';

export async function withOrganizationWrite<T>(
  prisma: PrismaService,
  actor: PublicUser,
  operation: (
    tx: Prisma.TransactionClient,
    currentActor: PublicUser,
  ) => Promise<T>,
): Promise<T> {
  try {
    return await prisma.$transaction(
      async (tx) => {
        // Serialize organizational writes for this company.
        const companies = await tx.$queryRaw<
          { id: number }[]
        >`
          SELECT id
          FROM companies
          WHERE id = ${actor.companyId}
          FOR NO KEY UPDATE
        `;

        if (companies.length !== 1) {
          throw new ForbiddenException(
            'Company is unavailable',
          );
        }

        // Recheck the actor after acquiring the lock.
        const currentActor = await tx.user.findFirst({
          where: {
            id: actor.id,
            companyId: actor.companyId,
            isActive: true,

            role: {
              is: {
                isActive: true,
                canManageUsers: true,
              },
            },
          },

          select: {
            id: true,
            companyId: true,
            roleId: true,
            departmentId: true,
            name: true,
            email: true,

            role: {
              select: {
                id: true,
                name: true,
                canManageUsers: true,
                canManageProcesses: true,
              },
            },
          },
        });

        if (!currentActor) {
          throw new ForbiddenException(
            'Insufficient permissions',
          );
        }

        return operation(tx, currentActor);
      },
      {
        isolationLevel:
          Prisma.TransactionIsolationLevel.ReadCommitted,

        maxWait: 5000,
        timeout: 10000,
      },
    );
  } catch (error) {
    if (
      error instanceof
      Prisma.PrismaClientKnownRequestError
    ) {
      if (error.code === 'P2002') {
        throw new ConflictException(
          'An organization record with these details already exists',
        );
      }

      if (error.code === 'P2034') {
        throw new ConflictException(
          'Concurrent organization update. Please retry.',
        );
      }
    }

    throw error;
  }
}