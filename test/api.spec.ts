import 'reflect-metadata';
import { randomBytes } from 'node:crypto';
import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';
import request from 'supertest';
import { UserEntity } from '../src/database/user.entity';
import { InitialUsers1700000000000 } from '../src/database/migrations/1700000000000-InitialUsers';
import { hashPassword } from '../src/helper/password';
import { setup } from '../src/setup';
import { TokenService } from '../src/helper/token.service';

// Deliberately require an isolated test database; never fall back to the application DB.
const url = process.env.TEST_DATABASE_URL;
if (!url || !new URL(url).pathname.endsWith('_test'))
  throw new Error('Set TEST_DATABASE_URL to an isolated database ending in _test');
process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = url;
process.env.DB_SSL = 'false';
process.env.JWT_SECRET = randomBytes(48).toString('hex');
process.env.CORS_ORIGINS = 'http://localhost:3000';

describe('API integration with real PostgreSQL', () => {
  let app: INestApplication,
    db: DataSource,
    adminToken: string,
    memberToken: string,
    adminId: string;
  const password = 'Test-only-password-872!';
  beforeAll(async () => {
    db = new DataSource({
      type: 'postgres',
      installExtensions: false,
      url,
      entities: [UserEntity],
      migrations: [InitialUsers1700000000000],
      synchronize: false,
    });
    await db.initialize();
    await db.runMigrations();
    await db.query('TRUNCATE TABLE users');
    const users = db.getRepository(UserEntity),
      passwordHash = await hashPassword(password);
    const admin = await users.save(
      users.create({
        name: 'Admin Tester',
        email: 'admin@test.example',
        role: 'admin',
        passwordHash,
      }),
    );
    adminId = admin.id;
    await users.save(
      users.create({
        name: 'Member Tester',
        email: 'member@test.example',
        role: 'user',
        passwordHash,
      }),
    );
    await users.save(
      users.create({
        name: 'Literal % underscore_',
        email: 'literal@test.example',
        role: 'user',
        passwordHash,
      }),
    );
    const { AppModule } = await import('../src/app.module');
    const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = module.createNestApplication({ bodyParser: false });
    setup(app);
    await app.init();
  }, 30000);
  afterAll(async () => {
    if (app) await app.close();
    if (db?.isInitialized) await db.destroy();
  });
  it('checks database health and a consistent response envelope', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/health').expect(200);
    expect(res.body).toMatchObject({
      success: true,
      data: { status: 'ok' },
      error: null,
      meta: { pagination: null },
    });
    expect(res.body.meta.requestId).toBe(res.headers['x-request-id']);
  });
  it('rejects unauthenticated requests and hides implementation errors', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/admin/users').expect(401);
    expect(res.body).toMatchObject({
      success: false,
      data: null,
      error: { code: 'UNAUTHORIZED' },
      meta: { pagination: null },
    });
  });
  it('logs in with normalized email and never exposes password hashes', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: ' ADMIN@test.example ', password })
      .expect(200);
    adminToken = res.body.data.accessToken;
    expect(res.body.data.user).not.toHaveProperty('passwordHash');
    expect(res.body.data.user).not.toHaveProperty('tokenVersion');
    expect(res.body.data.expiresIn).toBe(900);
    const member = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: 'member@test.example', password })
      .expect(200);
    memberToken = member.body.data.accessToken;
  });
  it('rejects invalid login without revealing account existence', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: 'missing@test.example', password })
      .expect(401);
    expect(res.body.error.message).toBe('Invalid email or password');
  });
  it('enforces roles while allowing the member to read their own profile', async () => {
    await request(app.getHttpServer())
      .get('/api/v1/admin/users')
      .auth(memberToken, { type: 'bearer' })
      .expect(403);
    const res = await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .auth(memberToken, { type: 'bearer' })
      .expect(200);
    expect(res.body.data.role).toBe('user');
  });
  it('filters, sorts and paginates with correct totals', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/admin/users?role=user&sortBy=name&sortOrder=ASC&page=1&limit=1')
      .auth(adminToken, { type: 'bearer' })
      .expect(200);
    expect(res.body.data[0].name).toBe('Literal % underscore_');
    expect(res.body.meta.pagination).toEqual({
      page: 1,
      limit: 1,
      total: 2,
      totalPages: 2,
      hasNextPage: true,
      hasPreviousPage: false,
    });
    expect(JSON.stringify(res.body)).not.toContain('passwordHash');
  });
  it('treats wildcard and SQL injection inputs literally', async () => {
    const wildcard = await request(app.getHttpServer())
      .get('/api/v1/admin/users')
      .query({ search: '%' })
      .auth(adminToken, { type: 'bearer' })
      .expect(200);
    expect(wildcard.body.data).toHaveLength(1);
    const injection = await request(app.getHttpServer())
      .get('/api/v1/admin/users')
      .query({ search: "' OR 1=1 --" })
      .auth(adminToken, { type: 'bearer' })
      .expect(200);
    expect(injection.body.data).toHaveLength(0);
  });
  it('validates pagination, sort allowlists, and unknown query parameters', async () => {
    for (const query of [
      'page=0',
      'limit=101',
      'sortBy=passwordHash',
      'sortOrder=DROP',
      'role=owner',
      'unknown=true',
    ]) {
      const res = await request(app.getHttpServer())
        .get(`/api/v1/admin/users?${query}`)
        .auth(adminToken, { type: 'bearer' })
        .expect(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
      expect(res.body.meta.pagination).toBeNull();
    }
  });
  it('rejects malformed and oversized JSON consistently', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .set('Content-Type', 'application/json')
      .send('{')
      .expect(400);
    expect(res.body.success).toBe(false);
    expect(res.body.meta.requestId).toBeTruthy();
    await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ password: 'a'.repeat(20000) })
      .expect(413);
  });
  it('restricts CORS to configured origins', async () => {
    const allowed = await request(app.getHttpServer())
      .get('/api/v1/health')
      .set('Origin', 'http://localhost:3000')
      .expect(200);
    expect(allowed.headers['access-control-allow-origin']).toBe('http://localhost:3000');
    const blocked = await request(app.getHttpServer())
      .get('/api/v1/health')
      .set('Origin', 'https://attacker.example')
      .expect(200);
    expect(blocked.headers['access-control-allow-origin']).toBeUndefined();
  });
  it('rejects tampered JWTs and applies database role changes immediately', async () => {
    await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .auth(adminToken + 'tampered', { type: 'bearer' })
      .expect(401);
    await db.getRepository(UserEntity).update(adminId, { role: 'user' });
    await request(app.getHttpServer())
      .get('/api/v1/admin/users')
      .auth(adminToken, { type: 'bearer' })
      .expect(403);
    await db.getRepository(UserEntity).update(adminId, { role: 'admin' });
  });
  it('revokes all existing tokens on logout', async () => {
    const second = await app.get(TokenService).sign(adminId, 0);
    await request(app.getHttpServer())
      .post('/api/v1/auth/logout')
      .auth(adminToken, { type: 'bearer' })
      .send({})
      .expect(200);
    await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .auth(adminToken, { type: 'bearer' })
      .expect(401);
    await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .auth(second, { type: 'bearer' })
      .expect(401);
  });
  it('rate limits repeated login attempts', async () => {
    let status = 0;
    for (let i = 0; i < 6; i++) {
      status = (
        await request(app.getHttpServer())
          .post('/api/v1/auth/login')
          .send({ email: 'missing@test.example', password })
      ).status;
    }
    expect(status).toBe(429);
  });
});
