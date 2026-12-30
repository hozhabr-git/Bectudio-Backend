// Exercise the real ORM and service only in the dedicated staging database.
const assert = require('node:assert/strict');
const AppDataSource = require('/app/dist/database/data-source').default;
const { IntakeService } = require('/app/dist/components/intake/intake.service');
const { IntakeSessionEntity, IntakeAnswerEntity } = require('/app/dist/database/intake.entity');
const { QuestionEntity, QuestionSectionEntity } = require('/app/dist/database/catalog.entity');
const { BrandMembershipEntity } = require('/app/dist/database/brand.entity');
(async () => {
  assert.equal(process.env.DB_NAME, 'bextudio_brand_questions_stage');
  await AppDataSource.initialize();
  const runner = AppDataSource.createQueryRunner();
  await runner.connect(); await runner.startTransaction();
  try {
    const [brand] = await runner.query("INSERT INTO brands(id,name) VALUES(gen_random_uuid(),'shared-bank-stage') RETURNING id");
    const repo = type => runner.manager.getRepository(type);
    const service = new IntakeService(repo(IntakeSessionEntity), repo(IntakeAnswerEntity), repo(QuestionSectionEntity), repo(QuestionEntity), repo(BrandMembershipEntity));
    const page = await service.page(brand.id);
    const questions = page.sections.flatMap(section => section.questions);
    assert.equal(questions.length, 95);
    assert.ok(questions.every(q => q.key.startsWith('SHARED_BRAND95_')));
    assert.equal(Object.keys(page.answers).length, 0);
    console.log('PASS: first-access ORM session reads 95 shared admin questions');
  } finally { await runner.rollbackTransaction(); await runner.release(); await AppDataSource.destroy(); }
})().catch(error => { console.error(error.message); process.exitCode = 1; });
