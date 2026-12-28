// Local, transactional import. Run from Backend: node scripts/import-nazari.cjs --apply
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { Client } = require('pg');
const argon2 = require('argon2');
require('dotenv').config({ path: path.join(__dirname, '../.env'), quiet: true });
const catalog = JSON.parse(fs.readFileSync(path.join(__dirname, '../data/brain95-catalog.json'), 'utf8'));
const source = JSON.parse(fs.readFileSync(path.join(__dirname, '../data/nazari-answers.json'), 'utf8'));

async function main() {
  if (catalog.questions.length !== 95 || source.answers.length !== 68 ||
      new Set(catalog.questions.map(q => q.key)).size !== 95 ||
      source.answers.some((a, i) => a.number !== i + 1 || !a.answer.trim())) {
    throw new Error('Invalid questionnaire import');
  }
  if (!process.argv.includes('--apply')) {
    console.log('Validated: 95 questions, 68 source answers; owner nazari@gmail.com; brand نظری. Use --apply to import.');
    return;
  }
  if (!['localhost', '127.0.0.1'].includes(process.env.DB_HOST)) throw new Error('Local database only');
  const db = new Client({ host: process.env.DB_HOST, port: Number(process.env.DB_PORT),
    database: process.env.DB_NAME, user: process.env.DB_USER, password: process.env.DB_PASSWORD });
  await db.connect();
  let initialPassword;
  try {
    await db.query('BEGIN');
    await db.query('LOCK TABLE questions, question_sections, intake_answers IN SHARE ROW EXCLUSIVE MODE');
    await db.query('CREATE TABLE IF NOT EXISTS questionnaire_import_backups (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), created_at timestamptz DEFAULT now(), source text NOT NULL, payload jsonb NOT NULL)');
    await db.query(`INSERT INTO questionnaire_import_backups(source,payload) SELECT $1,jsonb_build_object(
      'sections',(SELECT coalesce(jsonb_agg(s),'[]') FROM question_sections s),
      'questions',(SELECT coalesce(jsonb_agg(q),'[]') FROM questions q),
      'sessions',(SELECT coalesce(jsonb_agg(s),'[]') FROM intake_sessions s),
      'answers',(SELECT coalesce(jsonb_agg(a),'[]') FROM intake_answers a))`, [source.source]);
    // Keep old question IDs and answers intact. IntakeService selects the current catalog.
    const sections = new Map();
    for (const s of catalog.sections) {
      const result = await db.query(`INSERT INTO question_sections(key,title,order_index,is_required) VALUES($1,$2,$3,true)
        ON CONFLICT(key) DO UPDATE SET title=EXCLUDED.title,order_index=EXCLUDED.order_index RETURNING id`, [s.key,s.title,s.orderIndex]);
      sections.set(s.key,result.rows[0].id);
    }
    const questions = new Map();
    for (const q of catalog.questions) {
      const result = await db.query(`INSERT INTO questions(section_id,key,question_text,help_text,input_type,is_required,order_index)
        VALUES($1,$2,$3,$4,'textarea',true,$5) ON CONFLICT(key) DO UPDATE SET section_id=EXCLUDED.section_id,
        question_text=EXCLUDED.question_text,help_text=EXCLUDED.help_text,order_index=EXCLUDED.order_index RETURNING id`,
        [sections.get(q.sectionKey),q.key,q.questionText,q.helpText,q.orderIndex]);
      questions.set(q.orderIndex,result.rows[0].id);
    }
    let owner = (await db.query('SELECT id FROM users WHERE lower(email)=$1',['nazari@gmail.com'])).rows[0];
    if (!owner) {
      initialPassword = crypto.randomBytes(15).toString('base64url');
      const hash = await argon2.hash(initialPassword,{type:argon2.argon2id});
      owner = (await db.query(`INSERT INTO users(email,name,"passwordHash","passwordAlgo",role,"globalRole")
        VALUES($1,$2,$3,'argon2','user','registered_user') RETURNING id`,['nazari@gmail.com','مالک برند نظری',hash])).rows[0];
    }
    const brands = await db.query("SELECT id FROM brands WHERE name IN ('نظری','Nazari','nazari')");
    if (brands.rows.length > 1) throw new Error('Multiple Nazari brands; choose exact target');
    const brand = brands.rows[0] || (await db.query(`INSERT INTO brands(name,industry,status,created_by)
      VALUES('نظری','صنایع غذایی و بیکری','ACTIVE',$1) RETURNING id`,[owner.id])).rows[0];
    await db.query(`INSERT INTO brand_memberships(brand_id,user_id,role,status) VALUES($1,$2,'brand_owner','ACTIVE')
      ON CONFLICT(brand_id,user_id,role) DO UPDATE SET status='ACTIVE'`,[brand.id,owner.id]);
    await db.query(`INSERT INTO agent_entitlements(brand_id,agent_id,status,activated_at)
      SELECT $1,id,'ACTIVE',now() FROM agents WHERE is_active=true ON CONFLICT(brand_id,agent_id) DO NOTHING`,[brand.id]);
    let session = (await db.query('SELECT id,status FROM intake_sessions WHERE brand_id=$1 ORDER BY created_at DESC LIMIT 1',[brand.id])).rows[0];
    if (session && session.status !== 'DRAFT') throw new Error('Existing submitted questionnaire must not be overwritten');
    if (!session) session = (await db.query("INSERT INTO intake_sessions(brand_id,status) VALUES($1,'DRAFT') RETURNING id",[brand.id])).rows[0];
    for (const answer of source.answers) {
      await db.query(`INSERT INTO intake_answers(session_id,question_id,value,updated_by) VALUES($1,$2,$3,$4)
        ON CONFLICT(session_id,question_id) DO NOTHING`, [session.id,questions.get(answer.number),
        JSON.stringify({text:answer.answer,source:source.source,sourcePage:answer.sourcePage,sourceEndPage:answer.sourceEndPage}),owner.id]);
    }
    await db.query(`UPDATE intake_sessions s SET completion_percent=(SELECT round(count(*)*100.0/95) FROM intake_answers a
      JOIN questions q ON q.id=a.question_id WHERE a.session_id=s.id AND q.key LIKE 'BRAIN95_%' AND coalesce(a.value->>'text','') <> ''),updated_at=now()
      WHERE s.status='DRAFT'`);
    const count = (await db.query('SELECT count(*) FROM intake_answers WHERE session_id=$1',[session.id])).rows[0].count;
    await db.query('COMMIT');
    console.log(JSON.stringify({brandId:brand.id,ownerEmail:'nazari@gmail.com',questionCount:95,answerCount:Number(count),initialPassword}));
  } catch (error) {
    await db.query('ROLLBACK');
    throw error;
  } finally { await db.end(); }
}
main().catch(error => { console.error(error.message); process.exitCode=1; });
