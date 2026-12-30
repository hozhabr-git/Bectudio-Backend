// Run in the backend container. Read-only; access tokens remain in memory.
const assert = require('node:assert/strict');
const { Client } = require('pg');
const { JwtService } = require('@nestjs/jwt');
(async () => {
  const db = new Client({ host: process.env.DB_HOST, database: process.env.DB_NAME, user: process.env.DB_USER, password: process.env.DB_PASSWORD });
  await db.connect();
  try {
    const user = (await db.query(`SELECT id,"tokenVersion" FROM users WHERE "globalRole"='platform_owner' LIMIT 1`)).rows[0];
    const token = await new JwtService().signAsync({ sub: user.id, version: user.tokenVersion }, {
      secret: process.env.JWT_SECRET, issuer: process.env.JWT_ISSUER || 'nexus-api', audience: process.env.JWT_AUDIENCE || 'nexus-web', algorithm: 'HS256', expiresIn: 300,
    });
    const brands = (await db.query('SELECT id,name FROM brands ORDER BY name')).rows;
    const expected = (await db.query(`SELECT question_text,help_text,input_type,is_required,order_index,validation_schema FROM questions WHERE key LIKE 'SHARED_BRAND95_%' ORDER BY order_index`)).rows;
    assert.equal(expected.length, 95);
    let total = 0;
    for (const brand of brands) {
      const response = await fetch(`http://127.0.0.1:4000/api/v1/brands/${brand.id}/intake/page`, { headers: { Authorization: 'Bearer ' + token } });
      assert.equal(response.status, 200, brand.name);
      const { data } = await response.json();
      const questions = data.sections.flatMap(section => section.questions).sort((a,b) => a.orderIndex-b.orderIndex);
      assert.equal(questions.length, 95, brand.name);
      assert.deepEqual(questions.map(q => ({ question_text: q.questionText, help_text: q.helpText, input_type: q.inputType, is_required: q.isRequired, order_index: q.orderIndex, validation_schema: q.validationSchema })), expected, brand.name);
      if (brand.name.toLowerCase() === 'nazari') {
        assert.ok(questions.every(q => q.key.startsWith('NAZARI_BRAIN_202612_')));
        assert.equal(Object.keys(data.answers).length, 95);
      } else {
        assert.ok(questions.every(q => q.key.startsWith('SHARED_BRAND95_')));
        assert.equal(Object.keys(data.answers).length, 0, 'No copied answers: '+brand.name);
      }
      total++;
    }
    const response = await fetch('http://unified-web:3000/admin/brand-brain-information/question-bank', { headers: { host: 'app.bextudio.com', cookie: 'bextudio_access='+token }, redirect: 'manual' });
    const html = await response.text();
    assert.equal(response.status, 200);
    assert.equal((html.match(/data-brand-question="/g) || []).length, 95);
    assert.ok(html.includes('data-question-count="95"'));
    const nav = html.match(/<nav\b[^>]*>([\s\S]*?)<\/nav>/)?.[1];
    assert.ok(nav?.match(/<a\b[^>]*href="\/admin\/brand-brain-information"/));
    console.log(JSON.stringify({ brandsChecked: total, questionsPerBrand: 95, adminQuestions: 95, nazariAnswersPreserved: 95, copiedAnswers: 0 }));
  } finally { await db.end(); }
})().catch(error => { console.error(error.message); process.exitCode = 1; });
