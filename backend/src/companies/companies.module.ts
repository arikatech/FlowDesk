import { Module } from '@nestjs/common';

import { PrismaModule } from '../prisma/prisma.module';
import { PasswordModule } from '../auth/password.module';

import { CompaniesController } from './companies.controller';
import { CompaniesService } from './companies.service';

@Module({
  imports: [
    PrismaModule,
    PasswordModule,
  ],

  controllers: [CompaniesController],

  providers: [CompaniesService],
})
export class CompaniesModule {}