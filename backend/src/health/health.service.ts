import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { HealthResponseDto } from './health.dto';

@Injectable()
export class HealthService {
  private readonly logger = new Logger(HealthService.name);

  constructor(private readonly prisma: PrismaService) {}

  async check(verbose = false): Promise<HealthResponseDto> {
    try {
      const rows = await this.prisma.$queryRaw<{ database_time: Date }[]>`
        SELECT CURRENT_TIMESTAMP AS database_time
      `;
      if (!rows[0]) throw new Error('Missing database response');
      return {
        status: 'ok',
        service: 'FlowDesk API',
        database: 'connected',
        ...(verbose ? { databaseTime: rows[0].database_time.toISOString() } : {}),
      };
    } catch {
      this.logger.warn('PostgreSQL health query failed');
      throw new ServiceUnavailableException('Database unavailable');
    }
  }
}
