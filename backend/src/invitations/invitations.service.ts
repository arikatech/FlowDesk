import {
  Injectable,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';

import { ConfigService } from '@nestjs/config';

import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';

import type { PublicUser } from '../auth/auth.types';

import {
  randomToken,
  hashToken,
} from '../auth/auth.tokens';

import { canAssignRole } from '../auth/permissions';

import {
  CreateInvitationDto,
} from './dto/create-invitation.dto';
import {
  withOrganizationWrite,
} from '../organization/organization-write';

const INVITATION_DURATION_MS =
  48 * 60 * 60 * 1000;

const invitationSelect = {
  id: true,
  companyId: true,
  roleId: true,
  departmentId: true,
  name: true,
  email: true,
  isActive: true,
  inviteExpiresAt: true,
} satisfies Prisma.UserSelect;

@Injectable()
export class InvitationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  private issueInvitation() {
    const token = randomToken();

    return {
      token,
      tokenHash: hashToken(token),
      expiresAt: new Date(
        Date.now() + INVITATION_DURATION_MS,
      ),
    };
  }

  private buildInvitationUrl(
    token: string,
  ): string {
    const frontendOrigin =
      this.config.getOrThrow<string>(
        'FRONTEND_ORIGIN',
      );

    const url = new URL(
      '/accept-invite',
      frontendOrigin,
    );

    url.hash = new URLSearchParams({
      token,
    }).toString();

    return url.toString();
  }

  private async assertAssignable(
    tx: Prisma.TransactionClient,
    actor: PublicUser,
    roleId: number,
    departmentId: number | null,
  ): Promise<void> {
    const role = await tx.role.findFirst({
      where: {
        id: roleId,
        companyId: actor.companyId,
        isActive: true,
      },

      select: {
        canManageUsers: true,
        canManageProcesses: true,
      },
    });

    if (!role) {
      throw new NotFoundException(
        'Role not found',
      );
    }

    if (!canAssignRole(actor.role, role)) {
      throw new ForbiddenException(
        'Cannot assign permissions you do not possess',
      );
    }

    if (departmentId !== null) {
      const department =
        await tx.department.findFirst({
          where: {
            id: departmentId,
            companyId: actor.companyId,
            isActive: true,
          },

          select: {
            id: true,
          },
        });

      if (!department) {
        throw new NotFoundException(
          'Department not found',
        );
      }
    }
  }
    async invite(
    actor: PublicUser,
    dto: CreateInvitationDto,
  ) {
    const invitation = this.issueInvitation();

    const invitationUrl = this.buildInvitationUrl(
      invitation.token,
    );

    const departmentId =
      dto.departmentId ?? null;

    try {
      const user = await withOrganizationWrite(
        this.prisma,
        actor,
        async (tx, actor) => {
          await this.assertAssignable(
            tx,
            actor,
            dto.roleId,
            departmentId,
          );

          return tx.user.create({
            data: {
              companyId: actor.companyId,
              roleId: dto.roleId,
              departmentId,
              name: dto.name,
              email: dto.email,

              passwordHash: null,
              isActive: false,

              inviteTokenHash:
                invitation.tokenHash,

              inviteExpiresAt:
                invitation.expiresAt,
            },

            select: invitationSelect,
          });
        },
      );

      return {
        user,
        invitationUrl,
      };
    } catch (error) {
      if (
        error instanceof
          Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException(
          'Invitation could not be created with these details',
        );
      }

      throw error;
    }
  }

  async cancel(
    actor: PublicUser,
    userId: number,
  ) {
    return withOrganizationWrite(
      this.prisma,
      actor,
      async (tx, currentActor) => {
        const pending = await tx.user.findFirst({
          where: {
            id: userId,
            companyId: currentActor.companyId,
            isActive: false,
            passwordHash: null,

            inviteTokenHash: {
              not: null,
            },
          },

          select: {
            id: true,
            inviteTokenHash: true,

            role: {
              select: {
                canManageUsers: true,
                canManageProcesses: true,
              },
            },
          },
        });

        if (!pending) {
          throw new NotFoundException(
            'Pending invitation not found',
          );
        }

        if (
          !canAssignRole(
            currentActor.role,
            pending.role,
          )
        ) {
          throw new ForbiddenException(
            'Cannot manage a more privileged employee',
          );
        }

        const result = await tx.user.updateMany({
          where: {
            id: pending.id,
            companyId: currentActor.companyId,
            isActive: false,
            passwordHash: null,
            inviteTokenHash:
              pending.inviteTokenHash,
          },

          data: {
            inviteTokenHash: null,
            inviteExpiresAt: null,
          },
        });

        if (result.count !== 1) {
          throw new ConflictException(
            'Invitation has changed',
          );
        }

        return {
          userId: pending.id,
          status: 'INVITATION_CANCELLED',
          message:
            'Invitation cancelled successfully',
        };
      },
    );
  }

  async reissue(
    actor: PublicUser,
    userId: number,
  ) {
    const invitation = this.issueInvitation();

    const invitationUrl = this.buildInvitationUrl(
      invitation.token,
    );

    const user = await withOrganizationWrite(
      this.prisma,
      actor,
      async (tx, currentActor) => {
        const pending = await tx.user.findFirst({
          where: {
            id: userId,
            companyId: currentActor.companyId,
            isActive: false,
            passwordHash: null,
          },

          select: {
            id: true,
            roleId: true,
            departmentId: true,
            inviteTokenHash: true,
          },
        });

        if (!pending) {
          throw new NotFoundException(
            'Pending invitation account not found',
          );
        }

        await this.assertAssignable(
          tx,
          currentActor,
          pending.roleId,
          pending.departmentId,
        );

        const updated = await tx.user.updateMany({
          where: {
            id: pending.id,
            companyId: currentActor.companyId,
            roleId: pending.roleId,
            departmentId: pending.departmentId,
            isActive: false,
            passwordHash: null,
            inviteTokenHash:
              pending.inviteTokenHash,
          },

          data: {
            inviteTokenHash:
              invitation.tokenHash,

            inviteExpiresAt:
              invitation.expiresAt,
          },
        });

        if (updated.count !== 1) {
          throw new ConflictException(
            'Invitation has changed',
          );
        }

        return tx.user.findFirstOrThrow({
          where: {
            id: pending.id,
            companyId: currentActor.companyId,
          },

          select: invitationSelect,
        });
      },
    );

    return {
      user,
      invitationUrl,
    };
  }
}