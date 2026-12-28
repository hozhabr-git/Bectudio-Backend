// Scoped, backed-up questionnaire completion. Does not submit or lock the session.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { Client } = require('pg');
require('dotenv').config({ path: path.join(__dirname, '../.env'), quiet: true });
const input = JSON.parse(fs.readFileSync(path.join(__dirname, '../data/nazari-final-answers.json'), 'utf8'));
const apply = process.argv.includes('--apply');
const colorNote = 'تطبیق با لوگوهای ارسالی مالک (1.png و 1.JPG): بنفش غالب نمونه دیجیتال تقریباً #4E2C8B با RGB(78, 44, 139) است و در این نسخه جایگزین کد قبلی #542E91 می‌شود. سفید همراه اصلی لوگو است. رنگ‌های تأکیدی قبلی از قواعد پیشین برند حفظ شده‌اند، نه از این لوگوی تک‌رنگ. این عدد نمونه‌برداری از فایل تصویری است، نه کد قطعی چاپ؛ تطبیق چاپ با فایل مرجع و نمونه رنگ انجام شود.';
const logoNote = 'مرجع تصویری این نسخه لوگوی ارسالی مالک با نوشته فارسی «نظری» در بالا و «Nazari» در پایین است؛ فرم حروف گرد، بنفش و دارای مرزبندی سفید است. برای اجرا خود فایل لوگو با تناسبات اصلی استفاده شود، نه بازنویسی آن با فونت متن. رنگ دیجیتال نمونه تقریباً #4E2C8B است.';

async function main() {
  assert.equal(new Set(input.answers.map(a => a.number)).size, 11);
  assert(input.answers.every(a => a.text.startsWith('پیشنهاد تکمیلی')));
  assert(['localhost', '127.0.0.1'].includes(process.env.DB_HOST), 'Local database only');
  const db = new Client({ host: process.env.DB_HOST, port: +process.env.DB_PORT,
    database: process.env.DB_NAME, user: process.env.DB_USER, password: process.env.DB_PASSWORD });
  await db.connect();
  try {
    await db.query('BEGIN');
    const targets = await db.query(`SELECT b.id,u.id AS owner_id FROM brands b
      JOIN brand_memberships m ON m.brand_id=b.id JOIN users u ON u.id=m.user_id
      WHERE lower(b.name) IN ('nazari','نظری') AND lower(u.email)='nazari@gmail.com'
      AND m.role IN ('brand_owner','OWNER') AND m.status='ACTIVE'`);
    assert.equal(targets.rowCount, 1);
    const target = targets.rows[0];
    const session = (await db.query('SELECT * FROM intake_sessions WHERE brand_id=$1 ORDER BY created_at DESC LIMIT 1 FOR UPDATE', [target.id])).rows[0];
    assert.equal(session.status, 'DRAFT', 'Do not change a submitted questionnaire');
    const questions = (await db.query("SELECT id,key FROM questions WHERE key LIKE 'BRAIN95_%' ORDER BY key")).rows;
    assert.equal(questions.length, 95);
    const before = (await db.query('SELECT * FROM intake_answers WHERE session_id=$1 FOR UPDATE', [session.id])).rows;
    const changes = [];
    for (const q of questions) {
      const number = +q.key.slice(-3);
      const old = before.find(a => a.question_id === q.id);
      const existing = old?.value?.text?.trim() || '';
      const proposed = input.answers.find(a => a.number === number);
      if (!existing && proposed) {
        changes.push({ question: q, value: { text: proposed.text, source: input.source, inferred: true } });
      } else if (existing && [73, 74, 88].includes(number)) {
        const addition = number === 73 ? logoNote : colorNote;
        if (!existing.includes(addition)) {
          const text = number === 73 ? existing : existing.replaceAll('#542E91', '#4E2C8B');
          changes.push({ question: q, value: { ...old.value, text: `${text}\n\n${addition}`, logoReference: ['1.png', '1.JPG'], colorSample: '#4E2C8B' } });
        }
      }
    }
    // Both dry-run and apply exercise the real SQL and verification; dry-run rolls back.
    await db.query('INSERT INTO questionnaire_import_backups(source,payload) VALUES($1,$2)',
      [input.source, JSON.stringify({ brandId: target.id, sessionId: session.id, session, answers: before })]);
    for (const change of changes) {
      await db.query(`INSERT INTO intake_answers(session_id,question_id,value,updated_by)
        VALUES($1,$2,$3,$4) ON CONFLICT(session_id,question_id) DO UPDATE
        SET value=EXCLUDED.value,updated_by=EXCLUDED.updated_by,updated_at=now()`,
        [session.id, change.question.id, JSON.stringify(change.value), target.owner_id]);
    }
    const after = (await db.query('SELECT question_id,value FROM intake_answers WHERE session_id=$1', [session.id])).rows;
    const missing = questions.filter(q => !after.some(a => a.question_id === q.id && a.value?.text?.trim()));
    assert.equal(missing.length, 0, 'Every current question must have an answer');
    for (const old of before) {
      if (!changes.some(c => c.question.id === old.question_id)) {
        assert.deepEqual(after.find(a => a.question_id === old.question_id)?.value, old.value);
      }
    }
    await db.query('UPDATE intake_sessions SET completion_percent=100,updated_at=now() WHERE id=$1', [session.id]);
    await db.query(apply ? 'COMMIT' : 'ROLLBACK');
    console.log(JSON.stringify({ applied: apply, brandId: target.id, sessionId: session.id,
      answered: 95, missing: [], completion: 100, status: session.status,
      changed: changes.map(c => c.question.key), untouched: before.filter(a => !changes.some(c => c.question.id === a.question_id)).length }));
  } catch (error) { await db.query('ROLLBACK'); throw error; }
  finally { await db.end(); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
