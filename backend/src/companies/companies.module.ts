import { Module } from '@nestjs/common';
import { ThrottlerModule } from '@nestjs/throttler';

import { PrismaModule } from '../prisma/prisma.module';
import { PasswordModule } from '../auth/password.module';

import { CompaniesController } from './companies.controller';
import { CompaniesService } from './companies.service';

@Module({
  imports: [
    PrismaModule,
    PasswordModule,

    // Five registration request per 60-second window for the default IP-based tracker
    ThrottlerModule.forRoot([
      {
        ttl: 60000,  
        limit: 5,
      },
    ]),
  ],

  controllers: [CompaniesController],
  providers: [CompaniesService],
})
export class CompaniesModule {}