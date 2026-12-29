// Temporary live references and owner commands are removed in finally.
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { readFile, writeFile } = require('node:fs/promises');
const base = process.env.SMOKE_PUBLIC_ORIGIN || 'https://nazari.bextudio.com';
const brand = '861253a7-14f3-4c8b-b742-a851b3278ede';
const endpoint = `${base}/api/brain/attachments/${brand}`;
const pending = new Map(), notes = new Map(), runs = [];
const title = `مرجع آزمون اتصال ${Date.now()}`;
const code = 'LILAC-4827';
let headers, auth;
async function json(url, init = {}, expected = 200) {
  const response = await fetch(url, { ...init, signal: AbortSignal.timeout(150000) });
  const body = await response.json();
  assert.equal(response.status, expected, `${url}: ${response.status} ${body.message || body.error?.message || ''}`);
  return body;
}
async function page() { return (await json(`${base}/api/v1/brands/${brand}/intake/page`, { headers: auth })).data; }
async function upload(name, kind, bytes, mimeType, questionId) {
  const form = new FormData();
  form.set('title', name); form.set('kind', kind); form.set('description', 'مرجع موقت برای آزمون اتصال؛ پس از آزمون حذف می‌شود.');
  form.set('questionId', questionId || ''); form.set('file', new Blob([bytes], { type: mimeType }), mimeType.startsWith('image/') ? 'reference.webp' : 'reference.txt');
  const result = await json(endpoint, { method: 'POST', headers, body: form }, 201);
  pending.set(result.id, result); return result;
}
async function remove(item) {
  await json(`${endpoint}/${item.id}?revision=${item.revision}`, { method: 'DELETE', headers }); pending.delete(item.id);
}
(async () => {
  const login = (await json(`${base}/api/v1/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'nazari-co@gmail.com', password: process.env.NAZARI_SMOKE_PASSWORD }) })).data;
  headers = { Cookie: `bextudio_access=${login.accessToken}; bextudio_locale=fa`, Origin: base };
  auth = { Authorization: `Bearer ${login.accessToken}` };
  const before = await page(), question = before.sections.flatMap(s => s.questions).find(q => q.orderIndex === 95);
  try {
    let item = await upload(title, 'document', Buffer.from(`شناسه نمونه آزمایشی: ${code}. این شناسه فقط برای تست اتصال است.`), 'text/plain', question.id);
    assert.ok(item.extractedText.includes(code));
    assert.ok((await json(endpoint, { headers })).some(row => row.id === item.id && row.questionId === question.id));
    const file = await fetch(`${endpoint}/${item.id}/file`, { headers }); assert.equal(file.status, 200); assert.ok((await file.text()).includes(code));
    assert.equal((await fetch(`${endpoint}/${item.id}/file`)).status, 401);
    const patch = { title, kind: 'document', description: 'مرجع موقت اصلاح‌شده', questionId: question.id, revision: item.revision };
    item = await json(`${endpoint}/${item.id}`, { method: 'PATCH', headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify(patch) }); pending.set(item.id, item);
    await json(`${endpoint}/${item.id}`, { method: 'PATCH', headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify(patch) }, 409);
    console.log('Titled upload, question link, persistence, private download, editing and stale-edit protection passed');
    if (process.env.SMOKE_IMAGE) {
      const image = await upload('کاراکتر موقت آزمون', 'character', await readFile(process.env.SMOKE_IMAGE), 'image/webp');
      assert.ok(image.extractedText.length > 30);
      const response = await fetch(`${endpoint}/${image.id}/file`, { headers }); assert.equal(response.headers.get('content-type'), 'image/webp');
      console.log('Visual reference extraction and authenticated image delivery passed');
    }
    const prompt = `در فایل «${title}» شناسه نمونه آزمایشی چیست؟ فقط همان شناسه را بگو و هیچ پاسخ ذخیره‌شده‌ای را تغییر نده.`;
    const response = await fetch(`${base}/api/brain/stream`, { method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify({ prompt, history: [], sessionId: randomUUID() }), signal: AbortSignal.timeout(150000) });
    assert.equal(response.status, 200);
    const events = (await response.text()).trim().split('\n').map(line => JSON.parse(line));
    assert.ok(!events.some(event => event.type === 'error'), events.find(event => event.type === 'error')?.message);
    const done = events.find(event => event.type === 'done'); assert.ok(done); runs.push(done.runId);
    assert.ok(events.filter(event => event.type === 'delta').map(event => event.text).join('').includes(code));
    console.log('Brain chat used the newly uploaded reference without an admin sync');
    const noteId = randomUUID(); notes.set(noteId, 1);
    const form = new FormData(); form.set('id', noteId); form.set('revision', '0'); form.set('source', 'text');
    form.set('text', `فقط به انتهای پاسخ سؤال ۹۵ یک خط با عنوان «شناسه نمونه آزمایشی» و مقدار آن از فایل «${title}» اضافه کن. بقیه پاسخ و تمام سؤال‌های دیگر را حفظ کن.`);
    const note = await json(`${base}/api/owner-notes/${brand}`, { method: 'POST', headers, body: form });
    notes.set(noteId, note.revision); assert.equal(note.status, 'APPLIED', note.error || note.reply);
    assert.ok((await page()).answers[question.id].includes(code));
    await json(`${base}/api/owner-notes/${brand}/${noteId}?revision=${note.revision}`, { method: 'DELETE', headers }); notes.delete(noteId);
    assert.deepEqual((await page()).answers, before.answers);
    console.log('Owner command applied the titled reference; deleting that command restored all 95 answers');
    await remove(item); assert.equal((await fetch(`${endpoint}/${item.id}/file`, { headers })).status, 404);
  } finally {
    for (const [id, revision] of notes) await json(`${base}/api/owner-notes/${brand}/${id}?revision=${revision}`, { method: 'DELETE', headers });
    for (const item of pending.values()) await remove(item);
    assert.deepEqual((await page()).answers, before.answers);
    if (process.env.SMOKE_RUNS_FILE) await writeFile(process.env.SMOKE_RUNS_FILE, JSON.stringify(runs), { mode: 0o600 });
    console.log('Temporary references and commands removed; all original answers preserved');
  }
})().catch(error => { console.error(error.message.slice(0, 500)); process.exitCode = 1; });
