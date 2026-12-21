import {
  Injectable,
  BadRequestException,
  NotFoundException,
  ForbiddenException,
  ConflictException,
} from '@nestjs/common';

import type {
  Prisma,
} from '../generated/prisma/client';

import {
  PrismaService,
} from '../prisma/prisma.service';

import type {
  PublicUser,
} from '../auth/auth.types';

import {
  canAssignRole,
} from '../auth/permissions';

import {
  withOrganizationWrite,
} from '../organization/organization-write';

import {
  UpdateUserDto,
  UpdateUserStatusDto,
} from './dto/user.dto';

import {
  directoryUserSelect,
  toDirectoryUser,
} from './user-directory';

import type {
  DirectoryUserRecord,
} from './user-directory';

type RoleState = {
  isActive: boolean;
  canManageUsers: boolean;
  canManageProcesses: boolean;
};

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
  ) {}

  async findAll(actor: PublicUser) {
    const users = await this.prisma.user.findMany({
      where: {
        companyId: actor.companyId,
      },

      select: directoryUserSelect,

      orderBy: [
        { name: 'asc' },
        { id: 'asc' },
      ],
    });

    return users.map(toDirectoryUser);
  }

  private async findTarget(
    db: Pick<Prisma.TransactionClient, 'user'>,
    actor: PublicUser,
    id: number,
  ): Promise<DirectoryUserRecord> {
    const user = await db.user.findUnique({
      where: {
        companyId_id: {
          companyId: actor.companyId,
          id,
        },
      },

      select: directoryUserSelect,
    });

    if (!user) {
      throw new NotFoundException(
        'Employee not found',
      );
    }

    return user;
  }

  async findOne(
    actor: PublicUser,
    id: number,
  ) {
    const user = await this.findTarget(
      this.prisma,
      actor,
      id,
    );

    return toDirectoryUser(user);
  }

  private assertManageable(
    actor: PublicUser,
    target: DirectoryUserRecord,
  ): void {
    if (
      !canAssignRole(
        actor.role,
        target.role,
      )
    ) {
      throw new ForbiddenException(
        'Cannot manage a more privileged employee',
      );
    }
  }

  private isFullAdmin(
    active: boolean,
    role: RoleState,
  ): boolean {
    return (
      active &&
      role.isActive &&
      role.canManageUsers &&
      role.canManageProcesses
    );
  }

  private async assertAdminRemains(
    tx: Prisma.TransactionClient,
    target: DirectoryUserRecord,
    nextActive: boolean,
    nextRole: RoleState,
  ): Promise<void> {
    const currentlyAdmin = this.isFullAdmin(
      target.isActive,
      target.role,
    );

    const willBeAdmin = this.isFullAdmin(
      nextActive,
      nextRole,
    );

    if (!currentlyAdmin || willBeAdmin) {
      return;
    }

    const remaining = await tx.user.count({
      where: {
        companyId: target.companyId,

        id: {
          not: target.id,
        },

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

    if (remaining === 0) {
      throw new ConflictException(
        'Company must retain at least one active full administrator',
      );
    }
  }
    private async persist(
    tx: Prisma.TransactionClient,
    target: DirectoryUserRecord,
    data: Prisma.UserUncheckedUpdateInput,
    revokeSessions: boolean,
  ) {
    const updated = await tx.user.update({
      where: {
        companyId_id: {
          companyId: target.companyId,
          id: target.id,
        },
      },

      data: {
        ...data,

        ...(revokeSessions
          ? {
              authVersion: {
                increment: 1,
              },
            }
          : {}),
      },

      select: directoryUserSelect,
    });

    if (revokeSessions) {
      await tx.authSession.updateMany({
        where: {
          companyId: target.companyId,
          userId: target.id,
          revokedAt: null,
        },

        data: {
          revokedAt: new Date(),
        },
      });
    }

    return toDirectoryUser(updated);
  }
    async update(
    actor: PublicUser,
    id: number,
    dto: UpdateUserDto,
  ) {
    if (
      dto.name === undefined &&
      dto.roleId === undefined &&
      dto.departmentId === undefined
    ) {
      throw new BadRequestException(
        'At least one field must be provided',
      );
    }

    return withOrganizationWrite(
      this.prisma,
      actor,
      async (tx, currentActor) => {
        const target = await this.findTarget(
          tx,
          currentActor,
          id,
        );

        this.assertManageable(
          currentActor,
          target,
        );

        const nextRole =
          dto.roleId === undefined
            ? target.role
            : await tx.role.findFirst({
                where: {
                  id: dto.roleId,
                  companyId:
                    currentActor.companyId,
                  isActive: true,
                },
              });

        if (!nextRole) {
          throw new NotFoundException(
            'Role not found',
          );
        }

        if (
          !canAssignRole(
            currentActor.role,
            nextRole,
          )
        ) {
          throw new ForbiddenException(
            'Cannot assign permissions you do not possess',
          );
        }

        const departmentId =
          dto.departmentId === undefined
            ? target.departmentId
            : dto.departmentId;

        if (
          dto.departmentId !== undefined &&
          departmentId !== null
        ) {
          const department =
            await tx.department.findFirst({
              where: {
                id: departmentId,
                companyId:
                  currentActor.companyId,
                isActive: true,
              },
            });

          if (!department) {
            throw new NotFoundException(
              'Department not found',
            );
          }
        }

        await this.assertAdminRemains(
          tx,
          target,
          target.isActive,
          nextRole,
        );

        const assignmentChanged =
          nextRole.id !== target.roleId ||
          departmentId !== target.departmentId;

        return this.persist(
          tx,
          target,
          {
            name: dto.name ?? target.name,
            roleId: nextRole.id,
            departmentId,
          },
          assignmentChanged,
        );
      },
    );
  }

  async updateStatus(
    actor: PublicUser,
    id: number,
    dto: UpdateUserStatusDto,
  ) {
    return withOrganizationWrite(
      this.prisma,
      actor,
      async (tx, currentActor) => {
        const target = await this.findTarget(
          tx,
          currentActor,
          id,
        );

        this.assertManageable(
          currentActor,
          target,
        );

        if (target.passwordHash === null) {
          throw new ConflictException(
            'Account must complete invitation activation first',
          );
        }

        if (target.isActive === dto.isActive) {
          return toDirectoryUser(target);
        }

        if (dto.isActive) {
          if (!target.role.isActive) {
            throw new ConflictException(
              'Employee role is inactive',
            );
          }

          if (
            target.department !== null &&
            !target.department.isActive
          ) {
            throw new ConflictException(
              'Employee department is inactive',
            );
          }
        }

        await this.assertAdminRemains(
          tx,
          target,
          dto.isActive,
          target.role,
        );

        return this.persist(
          tx,
          target,
          {
            isActive: dto.isActive,
          },
          true,
        );
      },
    );
  }
}