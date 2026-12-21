import {
  Injectable,
  BadRequestException,
  NotFoundException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';

import { PrismaService } from '../prisma/prisma.service';

import type { PublicUser } from '../auth/auth.types';

import {
  canAssignRole,
} from '../auth/permissions';

import {
  withOrganizationWrite,
} from '../organization/organization-write';

import {
  CreateRoleDto,
  UpdateRoleDto,
} from './dto/role.dto';

@Injectable()
export class RolesService {
  constructor(
    private readonly prisma: PrismaService,
  ) {}

  async findAll(actor: PublicUser) {
    return this.prisma.role.findMany({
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
    const role = await this.prisma.role.findUnique({
      where: {
        companyId_id: {
          companyId: actor.companyId,
          id,
        },
      },
    });

    if (!role) {
      throw new NotFoundException(
        'Role not found',
      );
    }

    return role;
  }

  async create(
    actor: PublicUser,
    dto: CreateRoleDto,
  ) {
    return withOrganizationWrite(
      this.prisma,
      actor,
      async (tx, currentActor) => {
        const permissions = {
          canManageUsers:
            dto.canManageUsers ?? false,

          canManageProcesses:
            dto.canManageProcesses ?? false,
        };

        if (
          !canAssignRole(
            currentActor.role,
            permissions,
          )
        ) {
          throw new ForbiddenException(
            'Cannot grant permissions you do not possess',
          );
        }

        return tx.role.create({
          data: {
            companyId: currentActor.companyId,
            name: dto.name,
            ...permissions,
          },
        });
      },
    );
  }
    async update(
    actor: PublicUser,
    id: number,
    dto: UpdateRoleDto,
  ) {
    if (
      dto.name === undefined &&
      dto.canManageUsers === undefined &&
      dto.canManageProcesses === undefined &&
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

        const role = await tx.role.findUnique({
          where: scope,
        });

        if (!role) {
          throw new NotFoundException(
            'Role not found',
          );
        }

        // Check the existing role.
        if (
          !canAssignRole(currentActor.role, role)
        ) {
          throw new ForbiddenException(
            'Cannot manage a more privileged role',
          );
        }

        const next = {
          name: dto.name ?? role.name,

          canManageUsers:
            dto.canManageUsers ??
            role.canManageUsers,

          canManageProcesses:
            dto.canManageProcesses ??
            role.canManageProcesses,

          isActive:
            dto.isActive ?? role.isActive,
        };

        // Check the prospective permission flags.
        if (
          !canAssignRole(currentActor.role, next)
        ) {
          throw new ForbiddenException(
            'Cannot grant permissions you do not possess',
          );
        }

        // Prevent removing an in-use role.
        if (role.isActive && !next.isActive) {
          const assignedUsers =
            await tx.user.count({
              where: {
                companyId:
                  currentActor.companyId,

                roleId: id,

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
              'Role has active employees or pending invitations',
            );
          }

          const assignments =
            await tx.workflowStep.count({
              where: {
                companyId:
                  currentActor.companyId,

                assignedRoleId: id,
              },
            });

          const visibilityRules =
            await tx.processRoleVisibility.count({
              where: {
                companyId:
                  currentActor.companyId,

                roleId: id,
              },
            });

          if (
            assignments > 0 ||
            visibilityRules > 0
          ) {
            throw new ConflictException(
              'Role is referenced by workflow or visibility configuration',
            );
          }
        }

        // Protect the company's last full administrator.
        const wasFullAdminRole =
          role.isActive &&
          role.canManageUsers &&
          role.canManageProcesses;

        const willBeFullAdminRole =
          next.isActive &&
          next.canManageUsers &&
          next.canManageProcesses;

        if (
          wasFullAdminRole &&
          !willBeFullAdminRole
        ) {
          const otherAdmins =
            await tx.user.count({
              where: {
                companyId:
                  currentActor.companyId,

                isActive: true,

                roleId: {
                  not: id,
                },

                role: {
                  is: {
                    isActive: true,
                    canManageUsers: true,
                    canManageProcesses: true,
                  },
                },
              },
            });

          if (otherAdmins === 0) {
            throw new ConflictException(
              'Company must retain at least one active full administrator',
            );
          }
        }

        return tx.role.update({
          where: scope,
          data: next,
        });
      },
    );
  }
}