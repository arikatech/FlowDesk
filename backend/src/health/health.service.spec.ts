import { ServiceUnavailableException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { HealthService } from './health.service';

describe('HealthService', () => {
  const query = jest.fn();
  const health = new HealthService({ $queryRaw: query } as unknown as PrismaService);

  beforeEach(() => query.mockReset());

  it('returns a connected status only after querying the database', async () => {
    query.mockResolvedValue([{ database_time: new Date('2026-01-01T00:00:00Z') }]);
    await expect(health.check(true)).resolves.toEqual({
      status: 'ok', service: 'FlowDesk API', database: 'connected',
      databaseTime: '2026-01-01T00:00:00.000Z',
    });
    expect(query).toHaveBeenCalledTimes(1);
  });
  it('omits the database time in basic mode', async () => {
    query.mockResolvedValue([{ database_time: new Date() }]);
    await expect(health.check()).resolves.not.toHaveProperty('databaseTime');
  });
  it('reports an unavailable database without leaking the original error', async () => {
    query.mockRejectedValue(new Error('private database connection details'));
    await expect(health.check()).rejects.toThrow(ServiceUnavailableException);
    await expect(health.check()).rejects.toThrow('Database unavailable');
  });
});
