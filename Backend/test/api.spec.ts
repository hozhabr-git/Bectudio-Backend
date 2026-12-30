import { CanvasObjectStorage1700000000016 } from '../src/database/migrations/1700000000016-CanvasObjectStorage';
import { BrainAttachments1700000000015 } from '../src/database/migrations/1700000000015-BrainAttachments';
import { BrandStudioVisibility1700000000014 } from '../src/database/migrations/1700000000014-BrandStudioVisibility';
import { OwnerCommands1700000000013 } from '../src/database/migrations/1700000000013-OwnerCommands';
import { OwnerNoteHistory1700000000012 } from '../src/database/migrations/1700000000012-OwnerNoteHistory';
import 'reflect-metadata';
import { randomBytes, randomUUID } from 'node:crypto';
import { Test } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { getStorageToken, ThrottlerStorageService } from '@nestjs/throttler';
import { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';
import request from 'supertest';
import { UserEntity } from '../src/database/user.entity';
import { RefreshTokenEntity } from '../src/database/refresh-token.entity';
import {
  AccessKeyEntity,
  BrandEntity,
  BrandEntitlementEntity,
  BrandMembershipEntity,
  PlanEntity,
} from '../src/database/brand.entity';
import { InitialUsers1700000000000 } from '../src/database/migrations/1700000000000-InitialUsers';
import { AddGoogleAuth1700000000001 } from '../src/database/migrations/1700000000001-AddGoogleAuth';
import { ProductIdentity1700000000002 } from '../src/database/migrations/1700000000002-ProductIdentity';
import { ProductCatalog1700000000003 } from '../src/database/migrations/1700000000003-ProductCatalog';
import { Intake1700000000004 } from '../src/database/migrations/1700000000004-Intake';
import { Brain1700000000005 } from '../src/database/migrations/1700000000005-Brain';
import { DemoRequests1700000000006 } from '../src/database/migrations/1700000000006-DemoRequests';
import { VipSkills1700000000007 } from '../src/database/migrations/1700000000007-VipSkills';
import { TeamAgents1700000000008 } from '../src/database/migrations/1700000000008-TeamAgents';
import { BrainCanvas1700000000009 } from '../src/database/migrations/1700000000009-BrainCanvas';
import { AgentAccess1700000000010 } from '../src/database/migrations/1700000000010-AgentAccess';
import { BrandOwnerNote1700000000011 } from '../src/database/migrations/1700000000011-BrandOwnerNote';
import { hashPassword } from '../src/helper/password';
import { setup } from '../src/setup';
import { TokenService } from '../src/helper/token.service';
import { QUESTIONS } from '../src/database/seed/brain95';

// Deliberately require an isolated test database; never fall back to the application DB.
const url = process.env.TEST_DATABASE_URL;
if (!url || !new URL(url).pathname.endsWith('_test'))
  throw new Error('Set TEST_DATABASE_URL to an isolated database ending in _test');
process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = url;
// Explicit fields take precedence over DATABASE_URL; isolate both connections
// even when the developer's .env contains DB_* or LOG_DB_* settings.
const testDb = new URL(url);
for (const prefix of ['DB_', 'LOG_DB_']) {
  process.env[prefix+'HOST'] = testDb.hostname;
  process.env[prefix+'PORT'] = testDb.port || '5432';
  process.env[prefix+'NAME'] = decodeURIComponent(testDb.pathname.slice(1));
  process.env[prefix+'USER'] = decodeURIComponent(testDb.username);
  process.env[prefix+'PASSWORD'] = decodeURIComponent(testDb.password);
  process.env[prefix+'SSL'] = 'false';
}

process.env.DB_SSL = 'false';
process.env.JWT_TTL_SECONDS = '2592000';
process.env.REFRESH_TTL_SECONDS = '7776000';
process.env.JWT_SECRET = randomBytes(48).toString('hex');
process.env.SUPERADMIN_EMAIL = 'admin@test.example';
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
      entities: [
        UserEntity,
        RefreshTokenEntity,
        BrandEntity,
        PlanEntity,
        BrandMembershipEntity,
        BrandEntitlementEntity,
        AccessKeyEntity,
      ],
      migrations: [
        InitialUsers1700000000000,
        AddGoogleAuth1700000000001,
        ProductIdentity1700000000002,
        ProductCatalog1700000000003,
        Intake1700000000004,
        Brain1700000000005,
        DemoRequests1700000000006,
        VipSkills1700000000007,
        TeamAgents1700000000008,
        BrainCanvas1700000000009,
        AgentAccess1700000000010,
        BrandOwnerNote1700000000011,
        OwnerNoteHistory1700000000012,
        OwnerCommands1700000000013,
        BrandStudioVisibility1700000000014,
    BrainAttachments1700000000015,
        CanvasObjectStorage1700000000016,
      ],
      synchronize: false,
    });
    await db.initialize();
    await db.runMigrations();
    await db.query('TRUNCATE TABLE users, plans, question_sections CASCADE');
    const users = db.getRepository(UserEntity),
      passwordHash = await hashPassword(password);
    const admin = await users.save(
      users.create({
        name: 'Admin Tester',
        email: 'admin@test.example',
        role: 'admin',
        globalRole: 'platform_owner',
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
  beforeEach(() => {
    // Each scenario gets a fresh budget while exercising the real guard.
    // In particular, the rate-limit test must not pass on earlier tests' hits.
    const storage = app.get<ThrottlerStorageService>(getStorageToken());
    storage.onApplicationShutdown();
    storage.storage.clear();
  });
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
    expect(res.body.data.expiresIn).toBe(2592000);
    expect(res.body.data.refreshExpiresIn).toBe(7776000);
    const member = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: 'member@test.example', password })
      .expect(200);
    memberToken = member.body.data.accessToken;
  });
  it('keeps authenticated session checks available across repeated navigation', async () => {
    for (let i=0;i<105;i++) {
      await request(app.getHttpServer()).get('/api/v1/auth/me').auth(memberToken,{type:'bearer'}).expect(200);
    }
    await request(app.getHttpServer()).get('/api/v1/auth/me').expect(401);
  });
  it('rejects invalid login without revealing account existence', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .set('Accept-Language', 'en')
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
      .send({ password: 'a'.repeat(2 * 1024 * 1024) })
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
    const demoted = await db.getRepository(UserEntity).save(
      db.getRepository(UserEntity).create({
        name: 'Demoted Admin',
        email: 'demoted@test.example',
        role: 'admin',
        passwordHash: await hashPassword(password),
      }),
    );
    const demotedToken = await app.get(TokenService).sign(demoted.id, 0);
    await request(app.getHttpServer())
      .get('/api/v1/admin/users')
      .auth(demotedToken, { type: 'bearer' })
      .expect(200);
    await db.getRepository(UserEntity).update(demoted.id, { role: 'user' });
    await request(app.getHttpServer())
      .get('/api/v1/admin/users')
      .auth(demotedToken, { type: 'bearer' })
      .expect(403);
    await db.getRepository(UserEntity).update(adminId, { role: 'user' });
    await request(app.getHttpServer())
      .get('/api/v1/admin/users')
      .auth(adminToken, { type: 'bearer' })
      .expect(200);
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
  it('registers, rotates refresh tokens, and redeems a brand key', async () => {
    const admin = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: 'admin@test.example', password })
      .expect(200);
    const ownerToken = admin.body.data.accessToken as string;
    const registered = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({ email: 'new.user@test.example', password, name: 'New User' })
      .expect(200);
    expect(registered.body.data.user.globalRole).toBe('registered_user');
    expect(registered.body.data.refreshToken).toEqual(expect.any(String));
    await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({ email: 'new.user@test.example', password, name: 'New User' })
      .expect(409);
    const refreshed = await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: registered.body.data.refreshToken })
      .expect(200);
    await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: registered.body.data.refreshToken })
      .expect(401);
    await request(app.getHttpServer())
      .post('/api/v1/admin/plans')
      .auth(memberToken, { type: 'bearer' })
      .send({ name: 'Studio', durationDays: 30 })
      .expect(403);
    const plan = await request(app.getHttpServer())
      .post('/api/v1/admin/plans')
      .auth(ownerToken, { type: 'bearer' })
      .send({ name: 'Studio', durationDays: 30 })
      .expect(201);
    const issued = await request(app.getHttpServer())
      .post('/api/v1/admin/access-keys')
      .auth(ownerToken, { type: 'bearer' })
      .send({ type: 'CREATE_BRAND', targetEmail: 'member@test.example', planId: plan.body.data.id, expiresInDays: 7 })
      .expect(201);
    expect(issued.body.data.rawKey).toContain('bext_');
    const created = await request(app.getHttpServer())
      .post('/api/v1/me/brands')
      .auth(memberToken, { type: 'bearer' })
      .send({ accessKey: issued.body.data.rawKey, name: 'Acme', industry: 'Design', website: 'https://acme.example' })
      .expect(201);
    expect(created.body.data.accessActive).toBe(true);
    expect(created.body.data.membershipRole).toBe('brand_owner');
    const renamed = await request(app.getHttpServer())
      .patch(`/api/v1/brands/${created.body.data.id}`)
      .set('X-Brand-Id', created.body.data.id)
      .auth(memberToken, { type: 'bearer' })
      .send({ name: 'Acme Studio' })
      .expect(200);
    expect(renamed.body.data.name).toBe('Acme Studio');
    await request(app.getHttpServer())
      .post('/api/v1/me/brands')
      .auth(memberToken, { type: 'bearer' })
      .send({ accessKey: issued.body.data.rawKey, name: 'Acme Again', industry: 'Design' })
      .expect(400);
    const list = await request(app.getHttpServer())
      .get('/api/v1/me/brands')
      .query({ search: 'acme', sortBy: 'name', sortOrder: 'ASC' })
      .auth(memberToken, { type: 'bearer' })
      .expect(200);
    expect(list.body.data).toHaveLength(1);
    expect(list.body.meta.pagination.total).toBe(1);
    await request(app.getHttpServer())
      .get(`/api/v1/brands/${created.body.data.id}`)
      .set('X-Brand-Id', created.body.data.id)
      .auth(memberToken, { type: 'bearer' })
      .expect(200);
    await request(app.getHttpServer())
      .get(`/api/v1/brands/${created.body.data.id}`)
      .set('X-Brand-Id', created.body.data.id)
      .auth(refreshed.body.data.accessToken, { type: 'bearer' })
      .expect(403);
    await request(app.getHttpServer())
      .patch(`/api/v1/brands/${created.body.data.id}`)
      .set('X-Brand-Id', created.body.data.id)
      .auth(refreshed.body.data.accessToken, { type: 'bearer' })
      .send({ name: 'Taken' })
      .expect(403);
    const staffHash = await hashPassword(password);
    await db.getRepository(UserEntity).save(
      db.getRepository(UserEntity).create({
        name: 'Staff Owner',
        email: 'staff@test.example',
        role: 'admin',
        globalRole: 'platform_owner',
        passwordHash: staffHash,
      }),
    );
    const staff = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: 'staff@test.example', password })
      .expect(200);
    expect(staff.body.data.user.superAdmin).toBe(false);
    await request(app.getHttpServer())
      .post('/api/v1/admin/plans')
      .auth(staff.body.data.accessToken, { type: 'bearer' })
      .send({ name: 'Staff Plan', durationDays: 30 })
      .expect(403);
    const fixtureQuestion = QUESTIONS[0];
    await db.query(
      `INSERT INTO question_sections (key, title, order_index) VALUES ($1, 'Test section', 1) ON CONFLICT (key) DO NOTHING`,
      [fixtureQuestion.sectionKey],
    );
    const [section] = await db.query(`SELECT id FROM question_sections WHERE key = $1`, [fixtureQuestion.sectionKey]);
    await db.query(
      `INSERT INTO questions (section_id, key, question_text, help_text, input_type, order_index) VALUES ($1, $2, 'Company overview', 'Introduce the brand', 'textarea', 1) ON CONFLICT (key) DO NOTHING`,
      [section.id, fixtureQuestion.key],
    );
    const brandId = created.body.data.id as string;
    const intake = await request(app.getHttpServer())
      .get(`/api/v1/brands/${brandId}/intake`)
      .set('X-Brand-Id', brandId)
      .auth(memberToken, { type: 'bearer' })
      .expect(200);
    expect(intake.body.data.sections.some((item: { key: string }) => item.key === fixtureQuestion.sectionKey)).toBe(true);
    const detail = await request(app.getHttpServer())
      .get(`/api/v1/brands/${brandId}/intake/sections/${fixtureQuestion.sectionKey.toLowerCase()}`)
      .set('X-Brand-Id', brandId)
      .auth(memberToken, { type: 'bearer' })
      .expect(200);
    const questionId = detail.body.data.questions[0].id as string;
    const saved = await request(app.getHttpServer())
      .patch(`/api/v1/brands/${brandId}/intake/answers`)
      .set('X-Brand-Id', brandId)
      .auth(memberToken, { type: 'bearer' })
      .send({ questionId, value: 'A design studio' })
      .expect(200);
    expect(saved.body.data.value).toBe('A design studio');
    await request(app.getHttpServer())
      .patch(`/api/v1/brands/${brandId}/intake/answers`)
      .set('X-Brand-Id', brandId)
      .auth(refreshed.body.data.accessToken, { type: 'bearer' })
      .send({ questionId, value: 'Not allowed' })
      .expect(403);
    await db.query(
      `INSERT INTO agents (key, name) VALUES ('BRAND_INTEGRATOR_BRAIN', 'Brand Integrator Brain') ON CONFLICT (key) DO NOTHING`,
    );
    const source = await request(app.getHttpServer())
      .post(`/api/v1/admin/brands/${brandId}/brain/sources`)
      .auth(ownerToken, { type: 'bearer' })
      .send({ title: 'Studio', text: 'Bextudio builds brand systems for studios' })
      .expect(201);
    expect(source.body.data.ragStatus).toBe('RAG_SYNCED');
    const asked = await request(app.getHttpServer())
      .post(`/api/v1/brands/${brandId}/brain/ask`)
      .set('X-Brand-Id', brandId)
      .auth(memberToken, { type: 'bearer' })
      .send({ question: 'What does Bextudio build for studios' })
      .expect(201);
    expect(asked.body.data.sources.length).toBeGreaterThan(0);
    expect(asked.body.data.answer).toContain('brand systems');
    await request(app.getHttpServer())
      .post(`/api/v1/brands/${brandId}/brain/ask`)
      .set('X-Brand-Id', brandId)
      .auth(refreshed.body.data.accessToken, { type: 'bearer' })
      .send({ question: 'What does Bextudio build' })
      .expect(403);
    await request(app.getHttpServer())
      .post(`/api/v1/admin/brands/${brandId}/brain/sources`)
      .auth(staff.body.data.accessToken, { type: 'bearer' })
      .send({ title: 'Denied', text: 'This should not be stored' })
      .expect(403);
    await request(app.getHttpServer())
      .get('/api/v1/me/brands?sortBy=passwordHash')
      .auth(memberToken, { type: 'bearer' })
      .expect(400);
  });
  it('isolates custom catalogs and persists reversible owner-note history', async () => {
    const owner = await db.getRepository(UserEntity).findOneByOrFail({ email: 'member@test.example' });
    const [brand] = await db.query(`INSERT INTO brands (name,created_by) VALUES ('Note test',$1) RETURNING id`,[owner.id]);
    const [other] = await db.query(`INSERT INTO brands (name) VALUES ('Other note test') RETURNING id`);
    await db.query(`INSERT INTO brand_memberships (brand_id,user_id,role) VALUES ($1,$2,'brand_owner')`,[brand.id,owner.id]);
    const [section] = await db.query(`INSERT INTO question_sections (key,title,order_index) VALUES ('CUSTOM_NOTE_SECTION','Color',1) RETURNING id`);
    const [question] = await db.query(`INSERT INTO questions (section_id,key,question_text,input_type,order_index) VALUES ($1,'CUSTOM_NOTE_COLOR','رنگ برند','textarea',1) RETURNING id`,[section.id]);
    const [session] = await db.query(`INSERT INTO intake_sessions (brand_id,question_keys) VALUES ($1,'["CUSTOM_NOTE_COLOR"]') RETURNING id`,[brand.id]);
    await db.query(`INSERT INTO intake_answers (session_id,question_id,value) VALUES ($1,$2,'{"text":"PDF baseline"}')`,[session.id,question.id]);
    const base = `/api/v1/brands/${brand.id}`;
    const call = (method: 'get'|'post'|'patch'|'delete', path: string, body?: unknown) => {
      const test = request(app.getHttpServer())[method](base+path).auth(memberToken,{type:'bearer'});
      return body === undefined ? test : test.send(body as object);
    };
    const page = await call('get','/intake/page').expect(200);
    expect(page.body.data.sections.flatMap((s: {questions: unknown[]})=>s.questions)).toHaveLength(1);
    await call('get','/intake/sections/custom_note_section').expect(200);
    await call('get','/intake/sections/'+QUESTIONS[0].sectionKey).expect(404);
    const payload = (id: string, revision: number, text: string) => ({id,revision,text,source:'text',attachments:[]});
    const first = randomUUID(), second = randomUUID();
    await call('post','/owner-notes',payload(first,0,'Purple')).expect(201);
    const process = (id: string, revision: number, text: string) => call('post',`/owner-notes/${id}/process`,{revision,sourceText:text,matches:[{questionId:question.id,text}]});
    await process(first,1,'Purple').expect(201);
    await process(first,1,'Purple').expect(201); // idempotent retry
    await call('post','/owner-notes',payload(second,0,'Gold accent')).expect(201);
    await process(second,1,'Gold accent').expect(201);
    const readAnswer = async () => (await db.query(`SELECT value FROM intake_answers WHERE session_id=$1 AND question_id=$2`,[session.id,question.id]))[0].value;
    expect((await readAnswer()).ownerNoteContributions).toHaveLength(2);
    await call('post','/owner-notes',payload(first,1,'Violet')).expect(201);
    await process(first,1,'Stale').expect(409);
    await call('post',`/owner-notes/${first}/process`,{revision:2,sourceText:'Violet',matches:[{questionId:question.id,text:'Invented'}]}).expect(400);
    await process(first,2,'Violet').expect(201);
    expect((await readAnswer()).text).toContain('Gold accent');
    expect((await readAnswer()).text).not.toContain('Purple');
    await call('delete',`/owner-notes/${first}?revision=1`).expect(409);
    await call('delete',`/owner-notes/${first}?revision=2`).expect(200);
    expect((await readAnswer()).text).toContain('Gold accent');
    expect((await readAnswer()).text).not.toContain('Violet');
    const history = await call('get','/owner-notes').expect(200);
    expect(history.body.data.total).toBe(1);
    expect(history.body.data.items[0].matches[0].questionText).toBe('رنگ برند');
    expect(history.body.data.items[0].matches[0].before).toBeUndefined();
    await request(app.getHttpServer()).get(`/api/v1/brands/${other.id}/owner-notes/${second}`).auth(memberToken,{type:'bearer'}).expect(403);
    await db.query(`UPDATE brand_memberships SET role='MEMBER' WHERE brand_id=$1`,[brand.id]);
    await call('get','/owner-notes').expect(200);
    await call('get','/owner-notes/edit-access').expect(403);
    await call('post','/owner-notes',payload(randomUUID(),0,'Denied')).expect(403);
    await call('delete',`/owner-notes/${second}?revision=1`).expect(403);
    await db.query(`UPDATE brand_memberships SET role='brand_owner' WHERE brand_id=$1`,[brand.id]);
    await call('patch','/intake/answers',{questionId:question.id,value:'Manual rewrite'}).expect(200);
    await call('delete',`/owner-notes/${second}?revision=1`).expect(200);
    expect(await readAnswer()).toEqual({text:'Manual rewrite'});
    expect((await db.query('SELECT owner_note FROM brands WHERE id=$1',[brand.id]))[0].owner_note).toBeNull();
    const command=randomUUID();
    const requestText='Replace the color with blue';
    await call('post','/owner-notes',payload(command,0,requestText)).expect(201);
    const commandResult={revision:1,sourceText:requestText,reply:'The color is now blue',matches:[{questionId:question.id,operation:'replace',text:'Blue',evidence:requestText,expectedText:'Manual rewrite'}]};
    await call('post',`/owner-notes/${command}/process`,{...commandResult,matches:[{...commandResult.matches[0],expectedText:'Stale answer'}]}).expect(409);
    expect((await readAnswer()).text).toBe('Manual rewrite');
    const applied=await call('post',`/owner-notes/${command}/process`,commandResult).expect(201);
    expect(applied.body.data.reply).toBe('The color is now blue');
    expect(applied.body.data.matches[0]).toMatchObject({operation:'replace',before:'Manual rewrite',after:'Blue'});
    expect((await readAnswer()).text).toBe('Blue');
    await call('post','/owner-notes',payload(command,1,'Clear the color answer')).expect(201);
    await call('post',`/owner-notes/${command}/process`,{revision:2,sourceText:'Clear the color answer',matches:[{questionId:question.id,operation:'clear',text:'',evidence:'Clear the color answer',expectedText:'Manual rewrite'}]}).expect(201);
    expect((await readAnswer()).text).toBe('');
    await call('delete',`/owner-notes/${command}?revision=2`).expect(200);
    expect((await readAnswer()).text).toBe('Manual rewrite');
    await db.query(`UPDATE intake_sessions SET status='SUBMITTED' WHERE id=$1`,[session.id]);
    await call('patch','/intake/answers',{questionId:question.id,value:'Owner updated after submission',expectedText:'Manual rewrite'}).expect(200);
    await call('patch','/intake/answers',{questionId:question.id,value:'Stale overwrite',expectedText:'Manual rewrite'}).expect(409);
    expect((await readAnswer()).text).toBe('Owner updated after submission');
    const submittedCommand=randomUUID();
    await call('post','/owner-notes',payload(submittedCommand,0,'Update submitted answer')).expect(201);
    await call('post',`/owner-notes/${submittedCommand}/process`,{revision:1,sourceText:'Update submitted answer',matches:[{questionId:question.id,operation:'replace',text:'Purple',evidence:'Update submitted answer',expectedText:'Owner updated after submission'}]}).expect(201);
    expect((await readAnswer()).text).toBe('Purple');
    await db.query(`UPDATE brand_memberships SET role='MEMBER' WHERE brand_id=$1`,[brand.id]);
    await call('patch','/intake/answers',{questionId:question.id,value:'Denied'}).expect(403);
    await db.query(`UPDATE brand_memberships SET role='brand_owner' WHERE brand_id=$1`,[brand.id]);
    await call('post','/owner-notes',payload(randomUUID(),0,'   ')).expect(400);
  });
  it('keeps brand studios visible by default and enforces admin-only isolated settings', async () => {
    const owner=await db.getRepository(UserEntity).findOneByOrFail({email:'member@test.example'});
    const [brand]=await db.query(`INSERT INTO brands (name) VALUES ('Studio settings') RETURNING id`);
    const [other]=await db.query(`INSERT INTO brands (name) VALUES ('Other studio settings') RETURNING id`);
    await db.query(`INSERT INTO brand_memberships (brand_id,user_id,role) VALUES ($1,$2,'brand_owner')`,[brand.id,owner.id]);
    const get=()=>request(app.getHttpServer()).get(`/api/v1/brands/${brand.id}/studio-visibility`).auth(memberToken,{type:'bearer'});
    const admin=await db.getRepository(UserEntity).createQueryBuilder('u').addSelect('u.tokenVersion').where('u.id = :id',{id:adminId}).getOneOrFail();
    const freshAdminToken=await app.get(TokenService).sign(adminId,admin.tokenVersion);
    const patch=(token:string,key:string,visible:boolean)=>request(app.getHttpServer()).patch(`/api/v1/admin/brands/${brand.id}/agent-access/studios`).auth(token,{type:'bearer'}).send({key,visible});
    expect((await get().expect(200)).body.data).toEqual({});
    await patch(memberToken,'SERVICE_ARCHITECTURE',false).expect(403);
    await patch(freshAdminToken,'NOT_ASSIGNED',false).expect(404);
    await patch(freshAdminToken,'SERVICE_ARCHITECTURE',false).expect(200);
    expect((await get().expect(200)).body.data.SERVICE_ARCHITECTURE).toBe(false);
    expect((await db.query('SELECT studio_visibility FROM brands WHERE id=$1',[other.id]))[0].studio_visibility).toEqual({});
    await request(app.getHttpServer()).get(`/api/v1/brands/${other.id}/studio-visibility`).auth(memberToken,{type:'bearer'}).expect(403);
    await patch(freshAdminToken,'SERVICE_ARCHITECTURE',true).expect(200);
    expect((await get().expect(200)).body.data.SERVICE_ARCHITECTURE).toBe(true);
  });
  it('lets verified central admins manage live studios and members without granting native admin access', async () => {
    const config = app.get(ConfigService);
    config.set('CENTRAL_ADMIN_SUPABASE_URL', 'https://central-auth.test');
    config.set('CENTRAL_ADMIN_SUPABASE_SERVICE_KEY', 'test-service-key');
    const authId = randomUUID(), profileId = randomUUID();
    let globalRole = 'REGISTERED_USER';
    const upstream = jest.spyOn(global, 'fetch').mockImplementation(async (url, init) => {
      if (String(url).endsWith('/auth/v1/user')) {
        return new Response(JSON.stringify({ id: authId }), { status: (init?.headers as Record<string,string>).Authorization === 'Bearer central-session' ? 200 : 401 });
      }
      return new Response(JSON.stringify([{ id: profileId, global_role: globalRole }]));
    });
    try {
      const owner = await db.getRepository(UserEntity).findOneByOrFail({ email: 'member@test.example' });
      const [brand] = await db.query(`INSERT INTO brands (name) VALUES ('Central studio settings') RETURNING id`);
      const [other] = await db.query(`INSERT INTO brands (name) VALUES ('Central isolation') RETURNING id`);
      await db.query(`INSERT INTO brand_memberships (brand_id,user_id,role) VALUES ($1,$2,'brand_owner')`, [brand.id, owner.id]);
      const [agent] = await db.query(`SELECT id, key FROM agents WHERE is_active=true LIMIT 1`);
      const root = `/api/v1/central-admin/studio-access/brands`;
      const call = (method: 'get'|'patch', path: string, body?: object) => {
        const req = request(app.getHttpServer())[method](root + path).auth('central-session', { type: 'bearer' });
        return body ? req.send(body) : req;
      };
      await request(app.getHttpServer()).get(root).expect(401);
      await request(app.getHttpServer()).get(root).auth(memberToken, { type: 'bearer' }).expect(401);
      await call('get', '').expect(403);
      globalRole = 'PLATFORM_OWNER';
      const brands = await call('get', '').expect(200);
      expect(brands.body.data).toEqual(expect.arrayContaining([expect.objectContaining({ id: brand.id })]));
      const workspace = await call('get', `/${brand.id}`).expect(200);
      expect(workspace.body.data.members).toEqual([expect.objectContaining({ userId: owner.id })]);
      await call('patch', `/${brand.id}/studios`, { key: 'SERVICE_METAVERSE', visible: true }).expect(200);
      const visible = await request(app.getHttpServer()).get(`/api/v1/brands/${brand.id}/studio-visibility`).auth(memberToken, { type: 'bearer' }).expect(200);
      expect(visible.body.data.SERVICE_METAVERSE).toBe(true);
      await call('patch', `/${brand.id}/studios`, { key: 'SERVICE_METAVERSE', visible: false }).expect(200);
      expect((await call('get', `/${brand.id}`).expect(200)).body.data.visibility.SERVICE_METAVERSE).toBe(false);
      expect((await db.query('SELECT studio_visibility FROM brands WHERE id=$1', [other.id]))[0].studio_visibility).toEqual({});
      await call('patch', `/${brand.id}/studios`, { key: 'NOT_ASSIGNED', visible: true }).expect(404);
      await call('patch', `/${brand.id}/studios`, { key: 'SERVICE_METAVERSE', visible: 'false' }).expect(400);
      await call('patch', `/${brand.id}/members`, { userId: owner.id, agentId: agent.id, agentKey: agent.key, isEnabled: false }).expect(200);
      const overrides = await request(app.getHttpServer()).get(`/api/v1/brands/${brand.id}/my-agent-overrides`).auth(memberToken, { type: 'bearer' }).expect(200);
      expect(overrides.body.data).toEqual(expect.arrayContaining([expect.objectContaining({ agentId: agent.id, isEnabled: false })]));
      await call('patch', `/${other.id}/members`, { userId: owner.id, agentId: agent.id, agentKey: agent.key, isEnabled: false }).expect(404);
      await call('patch', `/${brand.id}/members`, { userId: owner.id, agentId: agent.id, agentKey: agent.key, isEnabled: true }).expect(200);
      await request(app.getHttpServer()).get('/api/v1/admin/users').auth('central-session', { type: 'bearer' }).expect(401);
      globalRole = 'REGISTERED_USER';
      await call('patch', `/${brand.id}/studios`, { key: 'SERVICE_METAVERSE', visible: true }).expect(403);
    } finally {
      upstream.mockRestore();
      config.set('CENTRAL_ADMIN_SUPABASE_URL', '');
      config.set('CENTRAL_ADMIN_SUPABASE_SERVICE_KEY', '');
    }
  });
  it('stores scoped Brain attachments and guards editing, deletion and stale revisions', async () => {
    const owner=await db.getRepository(UserEntity).findOneByOrFail({email:'member@test.example'});
    const [brand]=await db.query(`INSERT INTO brands (name) VALUES ('Attachment test') RETURNING id`);
    const [other]=await db.query(`INSERT INTO brands (name) VALUES ('Other attachment test') RETURNING id`);
    await db.query(`INSERT INTO brand_memberships (brand_id,user_id,role) VALUES ($1,$2,'brand_owner')`,[brand.id,owner.id]);
    const id=randomUUID();
    const payload={id,revision:1,title:'Logo reference',kind:'logo',description:'Use exact proportions',questionId:null,extractedText:'Purple logo',file:{id,name:'logo.png',mimeType:'image/png',size:100}};
    const root=`/api/v1/brands/${brand.id}/brain-attachments`;
    const call=(method:'get'|'post'|'patch'|'delete',path='',body?:unknown)=>{const req=request(app.getHttpServer())[method](root+path).auth(memberToken,{type:'bearer'});return body===undefined?req:req.send(body as object);};
    await call('post','',{...payload,questionId:randomUUID()}).expect(400);
    const created=await call('post','',payload).expect(201);expect(created.body.data.title).toBe('Logo reference');
    expect((await call('get').expect(200)).body.data).toHaveLength(1);
    await request(app.getHttpServer()).get(`/api/v1/brands/${other.id}/brain-attachments/${id}`).auth(memberToken,{type:'bearer'}).expect(403);
    const edit={revision:1,title:'Primary logo',kind:'logo',description:'Owner caption',questionId:null};
    expect((await call('patch','/'+id,edit).expect(200)).body.data.revision).toBe(2);
    await call('patch','/'+id,edit).expect(409);
    await call('delete',`/${id}?revision=1`).expect(409);
    await db.query(`UPDATE brand_memberships SET role='MEMBER' WHERE brand_id=$1`,[brand.id]);
    await call('get').expect(200);await call('post','',{...payload,id:randomUUID()}).expect(403);await call('patch','/'+id,{...edit,revision:2}).expect(403);await call('delete',`/${id}?revision=2`).expect(403);
    await db.query(`UPDATE brand_memberships SET role='brand_owner' WHERE brand_id=$1`,[brand.id]);
    expect((await call('delete',`/${id}?revision=2`).expect(200)).body.data.file.id).toBe(id);
    expect((await call('get').expect(200)).body.data).toHaveLength(0);
  });
  it('rate limits repeated login attempts', async () => {
    let status = 0;
    for (let i = 0; i < 6; i++) {
      status = (
        await request(app.getHttpServer())
          .post('/api/v1/auth/login')
          .send({ email: 'missing@test.example', password })
      ).status;
      if (i < 5) expect(status).toBe(401);
    }
    expect(status).toBe(429);
  });
});
