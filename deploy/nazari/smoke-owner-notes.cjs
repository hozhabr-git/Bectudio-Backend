// Run against an authorized tenant. Temporary notes are removed in finally.
// Tokens and credentials are never written to disk or printed.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { randomUUID } = require('node:crypto');
const brand = '861253a7-14f3-4c8b-b742-a851b3278ede';
const base = process.env.SMOKE_PUBLIC_ORIGIN || 'https://nazari.bextudio.com';
const api = process.env.SMOKE_API || `${base}/api/v1`;
const pending = new Set();
let webHeaders, apiHeaders;
async function read(url,init) {
 const response=await fetch(url,{...init,signal:AbortSignal.timeout(240000)});
 const body=await response.json();
 assert.ok(response.ok,`HTTP ${response.status}: ${body.message || body.error?.message || 'request failed'}`);
 return body;
}
async function page(){return (await read(`${api}/brands/${brand}/intake/page`,{headers:apiHeaders})).data;}
async function create({text='',file,source='text'}){
 const id=randomUUID();pending.add(id);
 const form=new FormData();form.set('id',id);form.set('revision','0');form.set('text',text);form.set('source',source);
 if(file)form.append('files',new File([fs.readFileSync(file.path)],file.name,{type:file.type}));
 const result=await read(`${base}/api/owner-notes/${brand}`,{method:'POST',headers:webHeaders,body:form});
 assert.equal(result.status,'APPLIED',`${source}: ${result.status}: ${result.error || 'no match'}`);
 assert.ok(result.matches.length>0);
 console.log(`${source}: saved, ${result.matches.length} question matches; note ${id}`);
 return result;
}
async function remove(note){
 await read(`${base}/api/owner-notes/${brand}/${note.id}?revision=${note.revision}`,{method:'DELETE',headers:webHeaders});pending.delete(note.id);
}
async function main(){
 const auth=await read(`${api}/auth/login`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:'nazari-co@gmail.com',password:process.env.NAZARI_SMOKE_PASSWORD})});
 const token=auth.data.accessToken;
 apiHeaders={Authorization:`Bearer ${token}`,'X-Brand-Id':brand};
 webHeaders={Cookie:`bextudio_access=${token}; bextudio_refresh=${auth.data.refreshToken}; bextudio_locale=fa`,Origin:base};
 const before=await page();
 assert.equal(Object.keys(before.answers).length,95);
 const color=before.sections.flatMap(s=>s.questions).find(q=>q.orderIndex===73);
 const unauthorized=await fetch(`${base}/api/owner-notes/${brand}`);assert.equal(unauthorized.status,401);
 const forgedOrigin=await fetch(`${base}/api/owner-notes/${brand}`,{method:'POST',headers:{...webHeaders,Origin:'https://outside.example'},body:'blocked'});assert.equal(forgedOrigin.status,403);
 try{
  const typed=await create({text:'رنگ اصلی برند نظری بنفش است.'});
  assert.ok(typed.matches.some(m=>m.questionId===color.id),'Typed color note did not match color question');
  const history=await read(`${base}/api/owner-notes/${brand}`,{headers:webHeaders});assert.ok(history.items.some(n=>n.id===typed.id));
  const edit=new FormData();edit.set('id',typed.id);edit.set('revision',String(typed.revision));edit.set('source','text');edit.set('text','رنگ اصلی برند نظری بنفش است و زرد عسلی فقط رنگ تأکید است.');
  const edited=await read(`${base}/api/owner-notes/${brand}`,{method:'POST',headers:webHeaders,body:edit});
  assert.equal(edited.status,'APPLIED',edited.error);assert.equal(edited.revision,2);
  await remove(edited);
  assert.deepEqual((await page()).answers,before.answers,'Deleting edited note did not restore original answers');
  for(const file of [
   {path:process.env.SMOKE_PDF,name:'nazari-color-reference.pdf',type:'application/pdf',label:'PDF attachment'},
   {path:process.env.SMOKE_AUDIO,name:'spoken-color.wav',type:'audio/wav',label:'spoken recording'},
  ].filter(f=>f.path)){
   const note=await create({file,source:'attachment'});
   assert.ok(note.matches.some(m=>m.questionId===color.id),`${file.label} did not match color question`);
   const attachment=note.attachments[0];
   const url=`${base}/api/owner-notes/${brand}/${note.id}/attachments/${attachment.id}`;
   const download=await fetch(url,{headers:webHeaders});assert.equal(download.status,200);
   assert.deepEqual(Buffer.from(await download.arrayBuffer()),fs.readFileSync(file.path));
   assert.equal((await fetch(url)).status,401);
   await remove(note);assert.equal((await fetch(url,{headers:webHeaders})).status,404);
   assert.deepEqual((await page()).answers,before.answers,`${file.label} cleanup changed original answers`);
   console.log(`${file.label}: extraction, automatic matching, private download, deletion and answer restoration verified`);
  }
  console.log('Owner-note workflow passed; all 95 PDF answers remain unchanged.');
 }finally{
  for(const id of pending){
   const result=await fetch(`${api}/brands/${brand}/owner-notes/${id}`,{headers:apiHeaders});
   if(result.status===404){pending.delete(id);continue;}
   const note=(await result.json()).data;
   if(note)await remove(note);
  }
 }
}
main().catch(error=>{console.error(error.message);process.exitCode=1;});
