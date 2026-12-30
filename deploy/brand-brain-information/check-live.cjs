// Run inside the backend container. Tokens and answer contents are never logged.
const assert = require('node:assert/strict');
const { Client } = require('pg');
const { JwtService } = require('@nestjs/jwt');
(async () => {
 const db = new Client({host:process.env.DB_HOST,database:process.env.DB_NAME,user:process.env.DB_USER,password:process.env.DB_PASSWORD});
 await db.connect();
 try {
  const user=(await db.query(`SELECT id,"tokenVersion" FROM users WHERE "globalRole"='platform_owner' LIMIT 1`)).rows[0];
  const token=await new JwtService().signAsync({sub:user.id,version:user.tokenVersion},{secret:process.env.JWT_SECRET,issuer:process.env.JWT_ISSUER||'nexus-api',audience:process.env.JWT_AUDIENCE||'nexus-web',algorithm:'HS256',expiresIn:600});
  const brands=(await db.query('SELECT id,name FROM brands ORDER BY name')).rows;
  const before=(await db.query(`SELECT md5(coalesce(jsonb_agg(to_jsonb(a) ORDER BY a.id)::text,'')) AS digest FROM intake_answers a`)).rows[0].digest;
  const web=async path=>fetch('http://unified-web:3000'+path,{headers:{host:'app.bextudio.com',cookie:'bextudio_access='+token},redirect:'manual'});
  const list=await web('/admin/brand-brain-information');assert.equal(list.status,200);
  const listHtml=await list.text();assert.ok(listHtml.includes('data-brain-brand='));
  let attachmentCount=0,answerCount=0;
  for(const brand of brands){
   const headers={Authorization:'Bearer '+token};
   const response=await fetch(`http://127.0.0.1:4000/api/v1/brands/${brand.id}/intake/page`,{headers});assert.equal(response.status,200);
   const {data}=await response.json();const questions=data.sections.flatMap(s=>s.questions);
   assert.equal(data.session.brandId,brand.id);assert.equal(questions.length,95);
   const saved=(await db.query(`SELECT question_id,value->>'text' AS text FROM intake_answers WHERE session_id=$1`,[data.session.id])).rows;
   for(const question of questions)assert.equal(data.answers[question.id]||'',(saved.find(a=>a.question_id===question.id)?.text||'').trim());
   answerCount+=Object.keys(data.answers).length;
   const attachments=await fetch(`http://127.0.0.1:4000/api/v1/brands/${brand.id}/brain-attachments`,{headers});assert.equal(attachments.status,200);
   const items=(await attachments.json()).data;assert.ok(items.every(item=>item.brandId===brand.id));attachmentCount+=items.length;
   const access=await fetch(`http://127.0.0.1:4000/api/v1/brands/${brand.id}/owner-notes/edit-access`,{headers});assert.equal(access.status,200);
   const page=await web('/admin/brand-brain-information/'+brand.id);assert.equal(page.status,200);
   const html=await page.text();assert.equal((html.match(/data-brain-question="/g)||[]).length,95);
  }
  const bank=await web('/admin/brand-brain-information/question-bank');assert.equal(bank.status,200);assert.equal(((await bank.text()).match(/data-brand-question="/g)||[]).length,95);
  const old=await web('/admin/brand-questions');assert.equal(old.status,307);assert.equal(old.headers.get('location'),'/admin/brand-brain-information/question-bank');
  const after=(await db.query(`SELECT md5(coalesce(jsonb_agg(to_jsonb(a) ORDER BY a.id)::text,'')) AS digest FROM intake_answers a`)).rows[0].digest;
  assert.equal(after,before,'Answers changed during read-only verification; investigate concurrent user activity.');
  console.log(JSON.stringify({brands:brands.length,questionsPerBrand:95,answersMatchedToDatabase:answerCount,attachments:attachmentCount,adminAttachmentAccess:true,answersUnchanged:true}));
 }finally{await db.end()}
})().catch(error=>{console.error(error.message);process.exitCode=1});
