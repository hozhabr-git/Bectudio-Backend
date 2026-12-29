// Authorized functional checks. Temporary canvas commands are undone in finally.
const assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');
const {readFile}=require('node:fs/promises');
const base=process.env.SMOKE_PUBLIC_ORIGIN||'https://nazari.bextudio.com';
const api=process.env.SMOKE_API||`${base}/api/v1`;
const brand='861253a7-14f3-4c8b-b742-a851b3278ede';
const pending=new Set();let headers,apiHeaders;
async function read(url,init){const r=await fetch(url,{...init,signal:AbortSignal.timeout(240000)});const body=await r.json();assert.ok(r.ok,`HTTP ${r.status}: ${body.message||body.error?.message||'failed'}`);return body;}
async function page(){return(await read(`${api}/brands/${brand}/intake/page`,{headers:apiHeaders})).data;}
async function command(text,previous,attachment){const id=previous?.id||randomUUID();pending.add(id);const form=new FormData();form.set('id',id);form.set('revision',String(previous?.revision||0));form.set('text',text);form.set('source',attachment?(text?'mixed':'attachment'):'text');if(attachment)form.append('files',new Blob([attachment.bytes],{type:attachment.type}),attachment.name);const result=await read(`${base}/api/owner-notes/${brand}`,{method:'POST',headers,body:form});assert.equal(result.status,'APPLIED',result.error||result.reply);assert.ok(result.reply);console.log('Command applied:',result.matches.map(m=>m.operation).join(', '));return result;}
async function remove(note){await read(`${base}/api/owner-notes/${brand}/${note.id}?revision=${note.revision}`,{method:'DELETE',headers});pending.delete(note.id);}
(async()=>{
const session=(await read(`${api}/auth/login`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:'nazari-co@gmail.com',password:process.env.NAZARI_SMOKE_PASSWORD})})).data;
if(process.env.SMOKE_LONG_SESSION==='1'){assert.equal(session.expiresIn,2592000);assert.equal(session.refreshExpiresIn,7776000);console.log('Access token: 30 days; renewal token: 90 days.');}
headers={Cookie:`bextudio_access=${session.accessToken}; bextudio_refresh=${session.refreshToken}; bextudio_locale=fa`,Origin:base};apiHeaders={Authorization:`Bearer ${session.accessToken}`};
const before=await page(),color=before.sections.flatMap(s=>s.questions).find(q=>q.orderIndex===73);
try{
let note=await command('پاسخ سؤال ۷۳ را دقیقاً با این جمله جایگزین کن: رنگ اصلی برند آبی است.');
assert.equal((await page()).answers[color.id],'رنگ اصلی برند آبی است.');
const clear=await command('فقط پاسخ سؤال ۷۳ را پاک کن.');assert.equal((await page()).answers[color.id]||'','');
await remove(clear);assert.equal((await page()).answers[color.id],'رنگ اصلی برند آبی است.');
note=await command('پاسخ سؤال ۷۳ را دقیقاً با این جمله جایگزین کن: رنگ اصلی برند سبز است.',note);assert.equal((await page()).answers[color.id],'رنگ اصلی برند سبز است.');
if(process.env.SMOKE_ATTACHMENTS==='1'){
 const attachment=await command('',null,{name:'owner-command.txt',type:'text/plain',bytes:Buffer.from('پاسخ سؤال ۷۳ را دقیقاً با این جمله جایگزین کن: رنگ اصلی برند آبی است.')});
 assert.equal((await page()).answers[color.id],'رنگ اصلی برند آبی است.');
 await remove(attachment);assert.equal((await page()).answers[color.id],'رنگ اصلی برند سبز است.');
 console.log('Attached text command applied and undone.');
}
if(process.env.SMOKE_AUDIO){
 const voice=await command('پاسخ سؤال ۷۳ را طبق تصمیم صاحب برند در فایل صوتی به‌روزرسانی کن.',null,{name:'owner-decision.wav',type:'audio/wav',bytes:await readFile(process.env.SMOKE_AUDIO)});
 assert.match((await page()).answers[color.id],/بنفش|purple/i);
 await remove(voice);assert.equal((await page()).answers[color.id],'رنگ اصلی برند سبز است.');
 console.log('Spoken color decision applied and undone.');
}
if(process.env.SMOKE_CHAT==='1'){
 const r=await fetch(`${base}/api/brain/stream`,{method:'POST',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify({prompt:'طبق آخرین پاسخ ذخیره‌شده سؤال ۷۳، رنگ اصلی برند چیست؟ فقط نام رنگ را بگو.',history:[]}),signal:AbortSignal.timeout(240000)});assert.equal(r.status,200);const events=(await r.text()).trim().split('\n').map(line=>JSON.parse(line));assert.ok(!events.some(e=>e.type==='error'),events.find(e=>e.type==='error')?.message);assert.ok(events.some(e=>e.type==='done'),'Chat did not persist its completed response');const answer=events.filter(e=>e.type==='delta').map(e=>e.text).join('');assert.ok(answer.includes('سبز'),`Chat did not use updated answer: ${answer.slice(0,100)}`);console.log('Brain chat used the updated canvas and saved the response.');
}
await remove(note);assert.deepEqual((await page()).answers,before.answers);console.log('Replace, clear, edit and delete verified; all original answers restored.');
}finally{
for(const id of pending){const response=await fetch(`${api}/brands/${brand}/owner-notes/${id}`,{headers:apiHeaders});if(response.status===404)continue;const record=(await response.json()).data;if(record)await remove(record);}
}
})().catch(error=>{console.error(error.message.slice(0,500));process.exitCode=1;});
