// Export only Nazari and its referenced catalog into a private deployment artifact.
// Existing production brand data is never exported or replaced.
const fs = require('node:fs');
const path = require('node:path');
const {execFileSync} = require('node:child_process');
const brand = '861253a7-14f3-4c8b-b742-a851b3278ede';
const owner = '6d9f4bae-cb0a-4d99-93af-00993a46c788';
function rows(sql) {
  return JSON.parse(execFileSync('docker', ['exec','backend-db-1','psql','-X','-At','-v','ON_ERROR_STOP=1','-U','nexus','-d','bextudio','-c', `SELECT coalesce(json_agg(t),'[]') FROM (${sql}) t`], {encoding:'utf8',maxBuffer:32*1024*1024}));
}
const remote = JSON.parse(execFileSync('ssh',['-o','BatchMode=yes','root@185.194.188.197',`docker exec supabase-db psql -X -At -U postgres -d postgres -c 'SELECT json_agg(t) FROM (SELECT id,key FROM public.agents) t'`],{encoding:'utf8'}));
const localAgents=rows('SELECT * FROM agents');
const ids=new Map(localAgents.map(a=>[a.id,remote.find(r=>r.key===a.key)?.id]));
if([...ids.values()].some(id=>!id)) throw new Error('Production agent catalog is incomplete');
function remap(value) {
  if(typeof value==='string') return ids.get(value)||value;
  if(Array.isArray(value)) return value.map(remap);
  if(value && typeof value==='object') return Object.fromEntries(Object.entries(value).map(([k,v])=>[k,remap(v)]));
  return value;
}
const data={};
for(const table of ['plans','agents','question_sections','questions']) data[table]=rows(`SELECT * FROM ${table}`);
for(const table of ['brands','brand_memberships','brand_entitlements','agent_entitlements','user_agent_overrides','intake_sessions','knowledge_bases','knowledge_files','knowledge_chunks','agent_runs','brand_member_agents','brand_vip_skill_assignments']) {
 data[table]=rows(`SELECT * FROM ${table} WHERE ${table==='brands'?'id':'brand_id'}='${brand}'`);
}
data.intake_answers=rows(`SELECT * FROM intake_answers WHERE session_id IN(SELECT id FROM intake_sessions WHERE brand_id='${brand}')`);
data.vip_skills=rows(`SELECT * FROM vip_skills WHERE agent_key IN(SELECT agent_key FROM brand_vip_skill_assignments WHERE brand_id='${brand}')`);
const referenced=new Set(JSON.stringify(data).match(/[0-9a-f]{8}-[0-9a-f-]{27}/g));
data.users=rows('SELECT * FROM users').filter(u=>referenced.has(u.id)||u.id===owner).map(u=>u.id===owner?{...u,googleId:null,authUserId:null}:{...u,passwordHash:null,googleId:null,authUserId:null,role:'user',globalRole:'registered_user',tokenVersion:u.tokenVersion+1});
if(data.brands.length!==1 || data.intake_answers.length!==95 || !data.users.some(u=>u.id===owner&&u.email==='nazari-co@gmail.com')) throw new Error('Nazari export validation failed');
const order=['users','plans','agents','question_sections','questions','brands','brand_memberships','brand_entitlements','agent_entitlements','user_agent_overrides','intake_sessions','intake_answers','knowledge_bases','knowledge_files','knowledge_chunks','agent_runs','brand_member_agents','vip_skills','brand_vip_skill_assignments'];
const literal=s=>"'"+s.replaceAll("'","''")+"'";
const sql=['BEGIN;',"DO $$ BEGIN IF EXISTS(SELECT 1 FROM brands) THEN RAISE EXCEPTION 'Target database must be empty'; END IF; END $$;"];
for(const table of order) {
 if(!data[table].length)continue;
 sql.push(`INSERT INTO public.${table} SELECT * FROM json_populate_recordset(NULL::public.${table},${literal(JSON.stringify(remap(data[table])))});`);
}
sql.push('COMMIT;');
const dir=path.join(__dirname,'private');fs.mkdirSync(dir,{recursive:true,mode:0o700});
fs.writeFileSync(path.join(dir,'nazari.sql'),sql.join('\n'),{mode:0o600});
fs.writeFileSync(path.join(dir,'nazari.json'),JSON.stringify(remap(data)),{mode:0o600});
const mirror=['BEGIN;',`DO $$ BEGIN IF EXISTS(SELECT 1 FROM public.brands WHERE id='${brand}' OR lower(name)='nazari') THEN RAISE EXCEPTION 'Nazari already exists in legacy storage'; END IF; END $$;`];
for(const u of data.users.filter(u=>u.id===owner)) mirror.push(`INSERT INTO public.users_profile(id,auth_user_id,email,full_name,global_role) VALUES(${literal(u.id)},${literal(u.id)},${literal(u.email)},${literal(u.name)},'REGISTERED_USER');`);
const b=data.brands[0];
mirror.push(`INSERT INTO public.brands(id,name,industry,website,status,created_by) VALUES(${literal(brand)},${literal(b.name)},${b.industry?literal(b.industry):'NULL'},${b.website?literal(b.website):'NULL'},'ACTIVE',${literal(owner)});`);
mirror.push(`INSERT INTO public.brand_memberships(brand_id,user_id,role,status) VALUES('${brand}','${owner}','OWNER','ACTIVE');`);
for(const e of remap(data.agent_entitlements)) {
 mirror.push(`INSERT INTO public.agent_entitlements(brand_id,agent_id,status,activated_at) VALUES('${brand}','${e.agent_id}',${literal(e.status)},${e.activated_at?literal(e.activated_at):'NULL'});`);
 if(e.status==='ACTIVE')mirror.push(`INSERT INTO public.user_agent_overrides(brand_id,user_id,agent_id,is_enabled,updated_by) VALUES('${brand}','${owner}','${e.agent_id}',true,'${owner}');`);
}
mirror.push('COMMIT;');
fs.writeFileSync(path.join(dir,'legacy-mirror.sql'),mirror.join('\n'),{mode:0o600});
console.log(`Exported Nazari: ${data.intake_answers.length} answers, ${data.users.length} referenced users (only owner can sign in).`);
