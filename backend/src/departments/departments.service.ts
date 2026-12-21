import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
} from '@nestjs/common';

import { PrismaService } from '../prisma/prisma.service';

import type { PublicUser } from '../auth/auth.types';

import {
  withOrganizationWrite,
} from '../organization/organization-write';

import {
  CreateDepartmentDto,
  UpdateDepartmentDto,
} from './dto/department.dto';

@Injectable()
export class DepartmentsService {
  constructor(
    private readonly prisma: PrismaService,
  ) {}

  async findAll(actor: PublicUser) {
    return this.prisma.department.findMany({
      where: {
        companyId: actor.companyId,
      },

      orderBy: [
        { isActive: 'desc' },
        { name: 'asc' },
      ],
    });
  }

  async findOne(
    actor: PublicUser,
    id: number,
  ) {
    const department =
      await this.prisma.department.findUnique({
        where: {
          companyId_id: {
            companyId: actor.companyId,
            id,
          },
        },
      });

    if (!department) {
      throw new NotFoundException(
        'Department not found',
      );
    }

    return department;
  }

  async create(
    actor: PublicUser,
    dto: CreateDepartmentDto,
  ) {
    return withOrganizationWrite(
      this.prisma,
      actor,
      async (tx, currentActor) => {
        return tx.department.create({
          data: {
            companyId: currentActor.companyId,
            name: dto.name,
          },
        });
      },
    );
  }

  async update(
    actor: PublicUser,
    id: number,
    dto: UpdateDepartmentDto,
  ) {
    if (
      dto.name === undefined &&
      dto.isActive === undefined
    ) {
      throw new BadRequestException(
        'At least one field must be provided',
      );
    }

    return withOrganizationWrite(
      this.prisma,
      actor,
      async (tx, currentActor) => {
        const scope = {
          companyId_id: {
            companyId: currentActor.companyId,
            id,
          },
        };

        const department =
          await tx.department.findUnique({
            where: scope,
          });

        if (!department) {
          throw new NotFoundException(
            'Department not found',
          );
        }

        if (
          department.isActive &&
          dto.isActive === false
        ) {
          const assignedUsers =
            await tx.user.count({
              where: {
                companyId: currentActor.companyId,
                departmentId: id,

                OR: [
                  { isActive: true },
                  {
                    passwordHash: null,
                    inviteTokenHash: {
                      not: null,
                    },
                  },
                ],
              },
            });

          if (assignedUsers > 0) {
            throw new ConflictException(
              'Department has active employees or pending invitations',
            );
          }

          const visibilityRules =
            await tx.processDepartmentVisibility.count({
              where: {
                companyId: currentActor.companyId,
                departmentId: id,
              },
            });

          if (visibilityRules > 0) {
            throw new ConflictException(
              'Department is referenced by process visibility rules',
            );
          }
        }

        return tx.department.update({
          where: scope,

          data: {
            name:
              dto.name ?? department.name,

            isActive:
              dto.isActive ?? department.isActive,
          },
        });
      },
    );
  }
}