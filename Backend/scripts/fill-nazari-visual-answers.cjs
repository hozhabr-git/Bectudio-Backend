// Fill only empty answers for the existing Nazari questionnaire; never replace user text.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { Client } = require('pg');
require('dotenv').config({ path: path.join(__dirname, '../.env'), quiet: true });
const input = JSON.parse(fs.readFileSync(path.join(__dirname, '../data/nazari-visual-answers.json'), 'utf8'));

async function main() {
  assert.equal(new Set(input.answers.map(a => a.number)).size, input.answers.length);
  assert(input.answers.every(a => a.number >= 69 && a.number <= 95 && a.text.trim()));
  if (!['localhost', '127.0.0.1'].includes(process.env.DB_HOST)) throw new Error('Local database only');
  const db = new Client({ host: process.env.DB_HOST, port: Number(process.env.DB_PORT),
    database: process.env.DB_NAME, user: process.env.DB_USER, password: process.env.DB_PASSWORD });
  await db.connect();
  try {
    await db.query('BEGIN');
    const targets = await db.query(`SELECT b.id, u.id AS owner_id FROM brands b
      JOIN brand_memberships m ON m.brand_id=b.id JOIN users u ON u.id=m.user_id
      WHERE lower(b.name) IN ('nazari','نظری') AND lower(u.email)='nazari@gmail.com'
      AND m.role IN ('brand_owner','OWNER') AND m.status='ACTIVE'`);
    assert.equal(targets.rows.length, 1, 'Expected exactly one Nazari brand and owner');
    const target = targets.rows[0];
    const session = (await db.query('SELECT id,status FROM intake_sessions WHERE brand_id=$1 ORDER BY created_at DESC LIMIT 1 FOR UPDATE', [target.id])).rows[0];
    assert(session && session.status === 'DRAFT', 'Expected editable existing questionnaire');
    const before = (await db.query('SELECT question_id,value FROM intake_answers WHERE session_id=$1', [session.id])).rows;
    const filledBefore = before.filter(a => a.value?.text?.trim());
    const questions = (await db.query("SELECT id,key,order_index FROM questions WHERE key LIKE 'BRAIN95_%'", [])).rows;
    assert.equal(questions.length, 95);
    const inserted = [];
    if (process.argv.includes('--apply')) {
      await db.query(`INSERT INTO questionnaire_import_backups(source,payload) VALUES($1,$2)`,
        [input.source, JSON.stringify({brandId:target.id,sessionId:session.id,answers:before})]);
    }
    for (const answer of input.answers) {
      const question = questions.find(q => q.key === `BRAIN95_${String(answer.number).padStart(3, '0')}`);
      assert(question);
      if (filledBefore.some(a => a.question_id === question.id)) continue;
      if (process.argv.includes('--apply')) {
        const result = await db.query(`INSERT INTO intake_answers(session_id,question_id,value,updated_by)
          VALUES($1,$2,$3,$4) ON CONFLICT(session_id,question_id) DO UPDATE
          SET value=EXCLUDED.value,updated_by=EXCLUDED.updated_by,updated_at=now()
          WHERE btrim(coalesce(intake_answers.value->>'text',''))='' RETURNING question_id`,
          [session.id,question.id,JSON.stringify({text:answer.text,source:input.source,sourceComponents:answer.components}),target.owner_id]);
        if (result.rowCount) inserted.push(answer.number);
      } else inserted.push(answer.number);
    }
    const after = (await db.query('SELECT question_id,value FROM intake_answers WHERE session_id=$1', [session.id])).rows;
    for (const old of filledBefore) assert.deepEqual(after.find(a => a.question_id === old.question_id)?.value, old.value, 'Existing answer changed');
    const answered = questions.filter(q => after.some(a => a.question_id===q.id && a.value?.text?.trim()));
    const completion = Math.round(answered.length / questions.length * 100);
    if (process.argv.includes('--apply')) {
      await db.query('UPDATE intake_sessions SET completion_percent=$1,updated_at=now() WHERE id=$2', [completion,session.id]);
      await db.query('COMMIT');
    } else await db.query('ROLLBACK');
    console.log(JSON.stringify({applied:process.argv.includes('--apply'),added:inserted,existingAnswersPreserved:filledBefore.length,
      answered:answered.length,completion,unanswered:questions.filter(q=>!answered.includes(q)).map(q=>q.order_index).sort((a,b)=>a-b)}));
  } catch (error) { await db.query('ROLLBACK'); throw error; }
  finally { await db.end(); }
}
main().catch(error=>{console.error(error);process.exitCode=1;});
