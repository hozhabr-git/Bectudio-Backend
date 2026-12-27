import { EntityManager } from 'typeorm';
import dataSource from './data-source';
import { UserEntity } from './user.entity';
import { BrandEntitlementEntity, BrandEntity, BrandMembershipEntity, PlanEntity } from './brand.entity';
import { AgentEntity, QuestionEntity, QuestionSectionEntity } from './catalog.entity';
import { AgentEntitlementEntity, KnowledgeBaseEntity, KnowledgeFileEntity } from './knowledge.entity';
import { chunkText, embedText, toVectorLiteral } from '../helper/embedding';
import { hashPassword } from '../helper/password';
import { BRAND_OWNER_ROLE } from '../helper/access';
import { AGENTS, PLAN_NAMES, QUESTION_SECTIONS, QUESTIONS } from './seed/catalog';

const DEMO_BRAND_NAME = 'Bextudio';
const BRAND_OWNER_EMAIL = (process.env.SEED_BRAND_OWNER_EMAIL ?? 'brand-owner@example.com').trim().toLowerCase();

function assertPassword(value: string | undefined, name: string) {
  if (!value || value.length < 12 || value.length > 128 || value.includes('REPLACE'))
    throw new Error(`Set a unique ${name} (12–128 characters)`);
  return value;
}

function assertEmail(value: string, label: string) {
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value) || value.length > 254)
    throw new Error(`Invalid ${label}`);
  return value;
}

async function seedCatalog(manager: EntityManager) {
  const plans = manager.getRepository(PlanEntity);
  await plans
    .createQueryBuilder()
    .insert()
    .values(PLAN_NAMES.map((name) => ({ name, currency: 'USD', isActive: true })))
    .orIgnore()
    .execute();
  await manager
    .getRepository(AgentEntity)
    .createQueryBuilder()
    .insert()
    .values(AGENTS.map((agent) => ({ key: agent.key, name: agent.name, isActive: true })))
    .orUpdate(['name'], ['key'])
    .execute();
  await manager
    .getRepository(QuestionSectionEntity)
    .createQueryBuilder()
    .insert()
    .values(
      QUESTION_SECTIONS.map((section) => ({
        key: section.key,
        title: section.title,
        orderIndex: section.orderIndex,
        isRequired: true,
      })),
    )
    .orIgnore()
    .execute();
  const sections = await manager.getRepository(QuestionSectionEntity).find();
  const sectionId = new Map(sections.map((section) => [section.key, section.id]));
  const questions = QUESTIONS.map((question) => {
    const id = sectionId.get(question.sectionKey);
    if (!id) throw new Error(`Missing question section ${question.sectionKey}`);
    return {
      sectionId: id,
      key: question.key,
      questionText: question.questionText,
      helpText: question.helpText,
      inputType: question.inputType,
      orderIndex: question.orderIndex,
      isRequired: true,
    };
  });
  await manager.getRepository(QuestionEntity).createQueryBuilder().insert().values(questions).orIgnore().execute();
}

async function seedDemoBrand(manager: EntityManager, adminId: string, ownerId: string) {
  const brands = manager.getRepository(BrandEntity);
  let brand = await brands.findOne({ where: { name: DEMO_BRAND_NAME } });
  if (!brand) {
    brand = await brands.save(
      brands.create({
        name: DEMO_BRAND_NAME,
        industry: 'Studio',
        status: 'CREATED',
        createdBy: adminId,
      }),
    );
  }
  await manager
    .getRepository(BrandMembershipEntity)
    .createQueryBuilder()
    .insert()
    .values({
      brandId: brand.id,
      userId: ownerId,
      role: BRAND_OWNER_ROLE,
      status: 'ACTIVE',
      invitedBy: adminId,
    })
    .orIgnore()
    .execute();
  const plan = await manager.getRepository(PlanEntity).findOne({ where: { name: 'ENTERPRISE' } });
  if (!plan) throw new Error('ENTERPRISE plan was not seeded');
  const entitlements = manager.getRepository(BrandEntitlementEntity);
  const existing = await entitlements.findOne({ where: { brandId: brand.id, planId: plan.id, status: 'ACTIVE' } });
  if (!existing) {
    await entitlements.save(
      entitlements.create({
        brandId: brand.id,
        planId: plan.id,
        source: 'MANUAL',
        status: 'ACTIVE',
        startsAt: new Date(),
        grantedBy: adminId,
        manualReference: 'seed',
      }),
    );
  }
}

async function seedBrain(manager: EntityManager, brandId: string, adminId: string) {
  const agents = await manager.getRepository(AgentEntity).find({ where: { isActive: true } });
  const entitlements = manager.getRepository(AgentEntitlementEntity);
  for (const agent of agents) {
    const existing = await entitlements.findOne({ where: { brandId, agentId: agent.id } });
    if (!existing) {
      await entitlements.save(
        entitlements.create({ brandId, agentId: agent.id, status: 'ACTIVE', activatedAt: new Date() }),
      );
      continue;
    }
    if (existing.status !== 'ACTIVE' && existing.status !== 'SUSPENDED') {
      existing.status = 'ACTIVE';
      existing.activatedAt = existing.activatedAt ?? new Date();
      await entitlements.save(existing);
    }
  }
  const files = manager.getRepository(KnowledgeFileEntity);
  if (await files.findOne({ where: { brandId, title: 'Bextudio overview' } })) return;
  const text =
    'Bextudio builds brand systems for studios. The brand brain answers from approved brand knowledge about positioning, audience, and voice.';
  const embedded = await embedText(text);
  const bases = manager.getRepository(KnowledgeBaseEntity);
  if (!(await bases.findOne({ where: { brandId, provider: 'LOCAL_PGVECTOR' } }))) {
    await bases.save(bases.create({ brandId, provider: 'LOCAL_PGVECTOR', status: 'READY' }));
  }
  const file = await files.save(
    files.create({
      brandId,
      title: 'Bextudio overview',
      sourceText: text,
      ragStatus: 'RAG_SYNCED',
      approvedByPlatformOwner: adminId,
      syncedAt: new Date(),
    }),
  );
  for (const [index, chunk] of chunkText(text).entries()) {
    await manager.query(
      `INSERT INTO knowledge_chunks (knowledge_file_id, brand_id, chunk_index, chunk_text, token_count, embedding, embedding_model) VALUES ($1, $2, $3, $4, $5, $6::vector, $7)`,
      [file.id, brandId, index, chunk, chunk.split(/\s+/).length, toVectorLiteral(embedded.vector), embedded.model],
    );
  }
}

async function seed() {
  if (process.env.NODE_ENV === 'production' && process.env.ALLOW_PRODUCTION_SEED !== 'true')
    throw new Error('Production seeding requires ALLOW_PRODUCTION_SEED=true');
  const adminPassword = assertPassword(process.env.SEED_ADMIN_PASSWORD, 'SEED_ADMIN_PASSWORD');
  const userPassword = assertPassword(process.env.SEED_USER_PASSWORD, 'SEED_USER_PASSWORD');
  const directoryAdmin = assertEmail(
    (process.env.SEED_ADMIN_EMAIL ?? 'admin@example.com').trim().toLowerCase(),
    'SEED_ADMIN_EMAIL',
  );
  if (/^member\d+@example.com$/.test(directoryAdmin) || directoryAdmin === BRAND_OWNER_EMAIL)
    throw new Error('SEED_ADMIN_EMAIL conflicts with a seeded member or brand owner');
  const superAdminEmail = (process.env.SUPERADMIN_EMAIL ?? '').trim().toLowerCase();
  if (superAdminEmail) assertEmail(superAdminEmail, 'SUPERADMIN_EMAIL');
  const adminEmails = [...new Set([directoryAdmin, superAdminEmail].filter(Boolean))];
  await dataSource.initialize();
  try {
    const adminHash = await hashPassword(adminPassword);
    const userHash = await hashPassword(userPassword);
    await dataSource.transaction(async (manager) => {
      const users = manager.getRepository(UserEntity);
      await users
        .createQueryBuilder()
        .insert()
        .values(
          adminEmails.map((email) => ({
            email,
            name: email === directoryAdmin ? 'Alex Morgan' : 'Super Admin',
            role: 'admin' as const,
            globalRole: 'platform_owner' as const,
            passwordAlgo: 'argon2' as const,
            passwordHash: adminHash,
          })),
        )
        .orIgnore()
        .execute();
      const names = [
        'Jordan Lee',
        'Sam Rivera',
        'Taylor Brooks',
        'Casey Chen',
        'Riley Patel',
        'Morgan Blake',
        'Jamie Reed',
        'Avery Kim',
        'Quinn Davis',
        'Drew Ellis',
        'Skyler Adams',
        'Robin Singh',
      ];
      await users
        .createQueryBuilder()
        .insert()
        .values([
          {
            email: BRAND_OWNER_EMAIL,
            name: 'Brand Owner',
            role: 'user' as const,
            globalRole: 'registered_user' as const,
            passwordAlgo: 'argon2' as const,
            passwordHash: userHash,
          },
          ...names.map((name, index) => ({
            email: `member${index + 1}@example.com`,
            name,
            role: 'user' as const,
            globalRole: 'registered_user' as const,
            passwordAlgo: 'argon2' as const,
            passwordHash: userHash,
          })),
        ])
        .orIgnore()
        .execute();
      await seedCatalog(manager);
      const admin = await users.findOne({ where: { email: directoryAdmin } });
      const owner = await users.findOne({ where: { email: BRAND_OWNER_EMAIL } });
      if (!admin || !owner) throw new Error('Seeded admin or brand owner is missing');
      await seedDemoBrand(manager, admin.id, owner.id);
      const brand = await manager.getRepository(BrandEntity).findOne({ where: { name: 'Bextudio' } });
      if (brand) await seedBrain(manager, brand.id, admin.id);
    });
    const superAdminNote = superAdminEmail
      ? `Superadmin is ${superAdminEmail}.`
      : 'SUPERADMIN_EMAIL is empty, so no account has superadmin access yet.';
    console.log(
      `Seed complete: ${adminEmails.length} admin account(s), brand owner ${BRAND_OWNER_EMAIL}, 12 members, plans, agents, intake questions, and the Bextudio brand brain. Existing records were kept. ${superAdminNote}`,
    );
  } finally {
    await dataSource.destroy();
  }
}

seed().catch((error) => {
  console.error(error instanceof Error ? error.message : 'Seed failed');
  process.exitCode = 1;
});
