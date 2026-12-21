import {
  BadRequestException,
  Injectable,
  OnModuleInit,
  UnauthorizedException,
} from '@nestjs/common';

import { JwtService } from '@nestjs/jwt';
import { randomUUID } from 'node:crypto';
import { isUUID } from 'class-validator';

import type { Prisma } from '../generated/prisma/client';

import { PrismaService } from '../prisma/prisma.service';
import { PasswordService } from './password.service';
import { LoginDto } from './dto/login.dto';

import { SESSION_DURATION_MS } from './auth.constants';

import type {
  AccessClaims,
  AuthContext,
  PublicUser,
} from './auth.types';

import {
  randomToken,
  hashToken,
  createRefreshToken,
  getRefreshSessionId,
  safeEqual,
} from './auth.tokens';

import { assertCsrfToken } from './auth.http';
import {
  AcceptInviteDto,
} from './dto/accept-invite.dto';
import { withCompanyWrite } from '../organization/organization-write';

const userSelect = {
  id: true,
  companyId: true,
  roleId: true,
  departmentId: true,
  name: true,
  email: true,
  isActive: true,
  authVersion: true,

  role: {
    select: {
      id: true,
      name: true,
      isActive: true,
      canManageUsers: true,
      canManageProcesses: true,
    },
  },
} satisfies Prisma.UserSelect;

const sessionInclude = {
  user: {
    select: userSelect,
  },
} satisfies Prisma.AuthSessionInclude;

type SessionWithUser =
  Prisma.AuthSessionGetPayload<{
    include: typeof sessionInclude;
  }>;

@Injectable()
export class AuthService implements OnModuleInit {
  private dummyHash!: string;

  constructor(
    private readonly prisma: PrismaService,
    private readonly passwords: PasswordService,
    private readonly jwt: JwtService,
  ) {}

  async onModuleInit() {
    this.dummyHash = await this.passwords.hashPassword(
      randomToken(),
    );
  }

  private toPublicUser(
    user: SessionWithUser['user'],
  ): PublicUser {
    return {
      id: user.id,
      companyId: user.companyId,
      roleId: user.roleId,
      departmentId: user.departmentId,
      name: user.name,
      email: user.email,

      role: {
        id: user.role.id,
        name: user.role.name,
        canManageUsers:
          user.role.canManageUsers,
        canManageProcesses:
          user.role.canManageProcesses,
      },
    };
  }
    private async issueCredentials(
    session: SessionWithUser,
    refreshToken: string,
  ) {
    const payload: AccessClaims = {
      sub: String(session.userId),
      sid: session.id,
      authVersion: session.authVersion,
    };

    const accessToken =
      await this.jwt.signAsync(payload);

    return {
      accessToken,
      refreshToken,
      csrfToken: session.csrfToken,
      expiresAt: session.expiresAt,
      user: this.toPublicUser(session.user),
    };
  }

  async login(dto: LoginDto) {
    const user = await this.prisma.user.findUnique({
      where: {
        email: dto.email,
      },

      select: {
        ...userSelect,
        passwordHash: true,
      },
    });

    const validPassword =
      await this.passwords.verifyPassword(
        dto.password,
        user?.passwordHash ?? this.dummyHash,
      );

    if (
      !user ||
      !user.passwordHash ||
      !validPassword ||
      !user.isActive ||
      !user.role.isActive
    ) {
      throw new UnauthorizedException(
        'Invalid email or password',
      );
    }

    const sessionId = randomUUID();

    const refreshToken =
      createRefreshToken(sessionId);

    const session =
      await this.prisma.authSession.create({
        data: {
          id: sessionId,
          companyId: user.companyId,
          userId: user.id,
          refreshTokenHash: hashToken(refreshToken),
          csrfToken: randomToken(),
          authVersion: user.authVersion,
          expiresAt: new Date(
            Date.now() + SESSION_DURATION_MS,
          ),
        },

        include: sessionInclude,
      });

    return this.issueCredentials(
      session,
      refreshToken,
    );
  }
    private async getActiveSession(
    sessionId: string,
  ): Promise<SessionWithUser> {
    const session =
      await this.prisma.authSession.findUnique({
        where: {
          id: sessionId,
        },

        include: sessionInclude,
      });

    if (
      !session ||
      session.revokedAt !== null ||
      session.expiresAt.getTime() <= Date.now() ||
      !session.user.isActive ||
      !session.user.role.isActive ||
      session.authVersion !==
        session.user.authVersion
    ) {
      throw new UnauthorizedException(
        'Session is invalid or expired',
      );
    }

    return session;
  }

  async authenticate(
    accessToken: string,
  ): Promise<AuthContext> {
    let claims: AccessClaims;

    try {
      claims =
        await this.jwt.verifyAsync<AccessClaims>(
          accessToken,
        );
    } catch {
      throw new UnauthorizedException(
        'Invalid or expired access token',
      );
    }

    if (
      typeof claims.sub !== 'string' ||
      !Number.isSafeInteger(Number(claims.sub)) ||
      Number(claims.sub) <= 0 ||
      typeof claims.sid !== 'string' ||
      !isUUID(claims.sid, '4') ||
      !Number.isInteger(claims.authVersion) ||
      !Number.isInteger(claims.exp)
    ) {
      throw new UnauthorizedException(
        'Invalid token claims',
      );
    }

    const session =
      await this.getActiveSession(claims.sid);

    if (
      String(session.userId) !== claims.sub ||
      session.authVersion !== claims.authVersion
    ) {
      throw new UnauthorizedException(
        'Invalid authentication context',
      );
    }

    return {
      user: this.toPublicUser(session.user),
      sessionId: session.id,
      csrfToken: session.csrfToken,
    };
  }
    private async verifyRefreshToken(
    refreshToken: string,
  ): Promise<SessionWithUser> {
    const sessionId =
      getRefreshSessionId(refreshToken);

    if (!sessionId) {
      throw new UnauthorizedException(
        'Invalid refresh token',
      );
    }

    const session =
      await this.getActiveSession(sessionId);

    if (
      !safeEqual(
        session.refreshTokenHash,
        hashToken(refreshToken),
      )
    ) {
      throw new UnauthorizedException(
        'Invalid refresh token',
      );
    }

    return session;
  }

  async refresh(
    refreshToken: string,
    csrfToken: string | undefined,
  ) {
    const session =
      await this.verifyRefreshToken(refreshToken);

    assertCsrfToken(
      csrfToken,
      session.csrfToken,
    );

    const nextRefreshToken =
      createRefreshToken(session.id);

    const credentials =
      await this.issueCredentials(
        session,
        nextRefreshToken,
      );

    const now = new Date();

    const result =
      await this.prisma.authSession.updateMany({
        where: {
          id: session.id,
          refreshTokenHash:
            hashToken(refreshToken),

          revokedAt: null,

          expiresAt: {
            gt: now,
          },

          authVersion: session.authVersion,
        },

        data: {
          refreshTokenHash:
            hashToken(nextRefreshToken),

          rotatedAt: now,
        },
      });

    if (result.count !== 1) {
      throw new UnauthorizedException(
        'Session refresh failed',
      );
    }

    return credentials;
  }
    async getCsrfToken(
    refreshToken: string,
  ): Promise<string> {
    const session =
      await this.verifyRefreshToken(refreshToken);

    return session.csrfToken;
  }

  async logout(
    refreshToken: string,
    csrfToken: string | undefined,
  ): Promise<void> {
    const session =
      await this.verifyRefreshToken(refreshToken);

    assertCsrfToken(
      csrfToken,
      session.csrfToken,
    );

    const result =
      await this.prisma.authSession.updateMany({
        where: {
          id: session.id,
          revokedAt: null,
          refreshTokenHash:
            hashToken(refreshToken),
        },

        data: {
          revokedAt: new Date(),
        },
      });

    if (result.count !== 1) {
      throw new UnauthorizedException(
        'Session is no longer valid',
      );
    }
  }
  
  async acceptInvite(dto: AcceptInviteDto) {
    const tokenHash = hashToken(dto.token);

    const validInvitationWhere = (
      now: Date,
    ): Prisma.UserWhereInput => ({
      inviteTokenHash: tokenHash,

      inviteExpiresAt: {
        gt: now,
      },

      isActive: false,
      passwordHash: null,

      role: {
        is: {
          isActive: true,
        },
      },

      OR: [
        {
          departmentId: null,
        },
        {
          department: {
            is: {
              isActive: true,
            },
          },
        },
      ],
    });

    const pending = await this.prisma.user.findFirst({
      where: validInvitationWhere(new Date()),

      select: {
        id: true,
        companyId: true,
      },
    });

    if (!pending) {
      throw new BadRequestException(
        'Invitation is invalid or expired',
      );
    }

    // Hash outside the transaction.
    const passwordHash =
      await this.passwords.hashPassword(
        dto.password,
      );

    return withCompanyWrite(
      this.prisma,
      pending.companyId,
      async (tx) => {
        const result = await tx.user.updateMany({
          where: {
            ...validInvitationWhere(new Date()),
            id: pending.id,
            companyId: pending.companyId,
          },

          data: {
            passwordHash,
            isActive: true,

            inviteTokenHash: null,
            inviteExpiresAt: null,

            authVersion: {
              increment: 1,
            },
          },
        });

        if (result.count !== 1) {
          throw new BadRequestException(
            'Invitation is invalid or expired',
          );
        }

        return {
          message:
            'Account activated successfully',
        };
      },
    );
  }
}