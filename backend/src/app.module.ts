import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ThrottlerModule } from '@nestjs/throttler';

import { validateEnvironment } from './config/environment';

import { HealthModule } from './health/health.module';
import { CompaniesModule } from './companies/companies.module';
import { AuthModule } from './auth/auth.module';
import { InvitationsModule,} from './invitations/invitations.module';
import { DepartmentsModule,} from './departments/departments.module';
import {RolesModule,} from './roles/roles.module';
import { UsersModule } from './users/users.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      validate: validateEnvironment,
    }),

    ThrottlerModule.forRoot([
      {
        ttl: 60000,
        limit: 5,
      },
    ]),

    HealthModule,
    CompaniesModule,
    AuthModule,
    InvitationsModule,
    DepartmentsModule,
    RolesModule,
    UsersModule
  ],
})
export class AppModule {}