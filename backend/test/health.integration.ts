import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/configure-app';

describe('Health API (real PostgreSQL)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
  });
  afterAll(async () => { if (app) await app.close(); });

  it('executes a real PostgreSQL query and returns its timestamp', async () => {
    const res = await request(app.getHttpServer()).get('/api/health?verbose=true').expect(200);
    expect(res.body).toMatchObject({ status: 'ok', database: 'connected' });
    expect(Number.isNaN(Date.parse(res.body.databaseTime))).toBe(false);
  });
  it('rejects invalid query input', async () => {
    await request(app.getHttpServer()).get('/api/health?verbose=wrong').expect(400);
    await request(app.getHttpServer()).get('/api/health?unknown=1').expect(400);
  });
  it('exposes an OpenAPI contract', async () => {
    const res = await request(app.getHttpServer()).get('/api/docs-json').expect(200);
    expect(res.body.paths['/api/health']).toBeDefined();
  });
});
