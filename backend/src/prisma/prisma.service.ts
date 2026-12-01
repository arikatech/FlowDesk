import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleDestroy {
  constructor(config: ConfigService) {
    super({
      adapter: new PrismaPg({
        connectionString: config.getOrThrow<string>('DATABASE_URL'),
        connectionTimeoutMillis: 3000,
      }),
    });
  }

  // Prisma connects on the first query. Keep the API available to report a 503
  // when the database is temporarily down, instead of crashing on startup.
  async onModuleDestroy() {
    await this.$disconnect();
  }
}
