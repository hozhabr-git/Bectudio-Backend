// Authorized live checks. Restore the original answer/settings in finally.
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { readFile, writeFile } = require('node:fs/promises');
const base = process.env.SMOKE_PUBLIC_ORIGIN || 'https://nazari.bextudio.com';
const brand = '861253a7-14f3-4c8b-b742-a851b3278ede';
const api = `${base}/api/v1`;
let headers, auth;
async function json(url, init = {}, expected = 200) {
  const r = await fetch(url, { ...init, signal: AbortSignal.timeout(150000) });
  const body = await r.json(); assert.equal(r.status, expected, `${url}: ${r.status} ${body.message || ''}`); return body;
}
async function page() { return (await json(`${api}/brands/${brand}/intake/page`, { headers: auth })).data; }
async function save(questionId, value, expectedText, status=200) { return json(`${base}/api/brain/answers`, { method: 'PATCH', headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify({ brandId: brand, questionId, value, expectedText }) }, status); }
async function importFile(bytes, name, type) {
  const form=new FormData(); form.set('file', new Blob([bytes], {type}), name);
  return json(`${base}/api/brain/import/${brand}`, {method:'POST', headers, body:form});
}
async function chat(prompt, history, attachment) {
  const r = await fetch(`${base}/api/brain/stream`, {method:'POST', headers:{...headers,'Content-Type':'application/json'}, body:JSON.stringify({ prompt, history, attachment, sessionId:session }),signal:AbortSignal.timeout(150000)});
  assert.equal(r.status,200); assert.match(r.headers.get('content-type'),/ndjson/);
  const events=(await r.text()).trim().split('\n').map(line=>JSON.parse(line));
  assert.ok(!events.some(e=>e.type==='error'),events.find(e=>e.type==='error')?.message);
  const done=events.find(e=>e.type==='done');assert.ok(done,'Response was not completed and saved');
  runIds.push(done.runId);
  return events.filter(e=>e.type==='delta').map(e=>e.text).join('');
}
const session=randomUUID(),runIds=[];
(async()=>{
  const login=(await json(`${api}/auth/login`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:'nazari-co@gmail.com',password:process.env.NAZARI_SMOKE_PASSWORD})})).data;
  headers={Cookie:`bextudio_access=${login.accessToken}; bextudio_locale=fa`,Origin:base};auth={Authorization:`Bearer ${login.accessToken}`};
  assert.equal(login.expiresIn,2592000);
  const before=await page(),question=before.sections.flatMap(s=>s.questions).find(q=>q.orderIndex===95),original=before.answers[question.id];
  let edited=false;
  try {
    await save(question.id, original+'\n\nآزمایش موقت ذخیره مستقیم پاسخ.',original);edited=true;
    await save(question.id,'Should not overwrite',original,409);
    await save(question.id,original,original+'\n\nآزمایش موقت ذخیره مستقیم پاسخ.');edited=false;
    assert.deepEqual((await page()).answers,before.answers);console.log('Direct edit, stale-edit conflict and exact restoration of all 95 answers: passed');
    const note=await importFile(Buffer.from('رنگ اصلی برند نظری بنفش است.\n'.repeat(100)),'answer.txt','text/plain');assert.match(note.text,/بنفش/);
    if(process.env.SMOKE_PDF){const pdf=await importFile(await readFile(process.env.SMOKE_PDF),'answer.pdf','application/pdf');assert.ok(pdf.text.length>100);console.log('PDF extraction:',pdf.text.length,'characters');}
    if(process.env.SMOKE_AUDIO){const audio=await importFile(await readFile(process.env.SMOKE_AUDIO),'answer.wav','audio/wav');assert.match(audio.text,/purple|بنفش/i);console.log('Audio transcription: passed');}
    const prompt='طبق مغز برند، رنگ اصلی برند چیست؟ با کد آن در دو مورد فهرست کن.';
    const first=await chat(prompt,[]);assert.match(first,/بنفش|purple/i);
    const second=await chat('این فایل را بخوان و ارتباط آن با پاسخ قبلی را در یک جمله بگو.',[{role:'user',content:prompt},{role:'assistant',content:first}],{name:note.name,content:note.text});assert.match(second,/بنفش|purple/i);
    console.log('Brain chat, follow-up, file context and persisted completion: passed');
    const denied=await fetch(`${api}/admin/brands/${brand}/agent-access/studios`,{method:'PATCH',headers:{...auth,'Content-Type':'application/json'},body:JSON.stringify({key:'SERVICE_ARCHITECTURE',visible:false})});assert.equal(denied.status,403);console.log('Brand owner cannot change admin studio settings: passed');
    assert.deepEqual((await page()).answers,before.answers);
  } finally {
    if(edited) await save(question.id,original,original+'\n\nآزمایش موقت ذخیره مستقیم پاسخ.');
    if(process.env.SMOKE_RUNS_FILE) await writeFile(process.env.SMOKE_RUNS_FILE,JSON.stringify(runIds),{mode:0o600});
  }
})().catch(error=>{console.error(error.message.slice(0,500));process.exitCode=1;});
