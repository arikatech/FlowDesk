import { Module } from '@nestjs/common';

import {
  ConfigModule,
  ConfigService,
} from '@nestjs/config';

import { JwtModule } from '@nestjs/jwt';

import { PrismaModule } from '../prisma/prisma.module';
import { PasswordModule } from './password.module';

import { AuthService } from './auth.service';
import { AuthController } from './auth.controller';
import { AuthGuard } from './auth.guard';
import {PermissionsGuard } from './guards/permissions.guard';

import {
  ACCESS_TOKEN_SECONDS,
} from './auth.constants';

@Module({
  imports: [
    PrismaModule,
    PasswordModule,

    JwtModule.registerAsync({
      imports: [ConfigModule],

      inject: [ConfigService],

      useFactory: (
        config: ConfigService,
      ) => ({
        secret:
          config.getOrThrow<string>(
            'JWT_SECRET',
          ),

        signOptions: {
          algorithm: 'HS256',
          expiresIn: ACCESS_TOKEN_SECONDS,
          issuer: 'flowdesk-api',
          audience: 'flowdesk-web',
        },

        verifyOptions: {
          algorithms: ['HS256'],
          issuer: 'flowdesk-api',
          audience: 'flowdesk-web',
        },
      }),
    }),
  ],

  controllers: [AuthController],

  providers: [
    AuthService,
    AuthGuard,
    PermissionsGuard,
  ],

  exports: [
    AuthService,
    AuthGuard,
    PermissionsGuard,
  ],
})
export class AuthModule {}