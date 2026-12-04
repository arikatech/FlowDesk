import {
  ConflictException,
  Injectable,
} from '@nestjs/common';

import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { PasswordService } from '../auth/password.service';
import { RegisterCompanyDto } from './dto/register-company.dto';

@Injectable()
export class CompaniesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly passwordService: PasswordService,
  ) {}

  async register(dto: RegisterCompanyDto) {
    const passwordHash =
      await this.passwordService.hashPassword(dto.password);    //Here we calculate the password hash before starting the transaction

    // Password hashing is computationally expensive. We don't want to hold a database transaction open unnecessarily while calculating a hash.

    try {
      return await this.prisma.$transaction(async (tx) => {
        const company = await tx.company.create({
          data: {
            name: dto.companyName,
          },
        });

        const adminRole = await tx.role.create({
          data: {
            companyId: company.id,
            name: 'Administrator',
            canManageProcesses: true,
            canManageUsers: true,
            isActive: true,
          },
        });

        const admin = await tx.user.create({
          data: {
            companyId: company.id,
            roleId: adminRole.id,
            name: dto.name,
            email: dto.email,
            passwordHash,
            isActive: true,
          },

          // this instructs Prisma to return only these attributes down.
          // we deliberately exclude passwordHash, inviteTokenHash, inviteExpiresAt and authVersion
          select: {    
            id: true,
            companyId: true,
            roleId: true,
            name: true,
            email: true,
            isActive: true,
            createdAt: true,
          },
        });

        return {
          company,
          admin,
          role: {
            id: adminRole.id,
            name: adminRole.name,
            canManageProcesses:
              adminRole.canManageProcesses,
            canManageUsers:
              adminRole.canManageUsers,
          },
        };
      });
    } catch (error) {
      if (
        error instanceof
          Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException(
          'Registration could not be completed with these details',
        );
      }

      throw error;
    }
  }
}