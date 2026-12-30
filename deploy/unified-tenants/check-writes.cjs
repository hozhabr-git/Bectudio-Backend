// Staging only. Exercise native sign-up/login, identity sync and MinIO file lifecycle.
const {Client}=require('pg');const {JwtService}=require('@nestjs/jwt');const {randomUUID,randomBytes}=require('crypto');
(async()=>{
 if(process.env.DB_NAME!=='bextudio_unified_stage')throw new Error('Staging database required');
 const db=new Client({host:process.env.DB_HOST,database:process.env.DB_NAME,user:process.env.DB_USER,password:process.env.DB_PASSWORD});await db.connect();
 const base='http://127.0.0.1:4000/api/v1/';let uid,canvasId,objectKey,token;
 async function api(path,method='GET',body,auth=token){const response=await fetch(base+path,{method,headers:{...(auth?{Authorization:'Bearer '+auth}:{}),...(body && !(body instanceof FormData)?{'Content-Type':'application/json'}:{})},body:body instanceof FormData?body:body?JSON.stringify(body):undefined});const data=await response.json();if(!response.ok||!data.success)throw new Error(path+': '+response.status+' '+JSON.stringify(data));return data.data;}
 try {
  const email='unified-test-'+randomUUID()+'@example.invalid',password=randomBytes(24).toString('hex');
  const session=await api('auth/register','POST',{email,password,name:'Unified staging test'},null);uid=session.user.id;
  if(!(await db.query('SELECT 1 FROM users_profile WHERE id=$1 AND email=$2',[uid,email])).rowCount)throw new Error('Profile sync failed');
  await api('auth/login','POST',{email,password},null);
  const admin=(await db.query('SELECT id,"tokenVersion" FROM users WHERE "globalRole"=\'platform_owner\' LIMIT 1')).rows[0];
  token=await new JwtService().signAsync({sub:admin.id,version:admin.tokenVersion},{secret:process.env.JWT_SECRET,issuer:process.env.JWT_ISSUER||'nexus-api',audience:process.env.JWT_AUDIENCE||'nexus-web',algorithm:'HS256',expiresIn:300});
  const canvas=await api('admin/brain-canvases','POST',{name:'Temporary unified storage verification'});canvasId=canvas.id;
  const form=new FormData();form.append('partName','Storage test');form.append('file',new Blob(['Unified MinIO staging verification'],{type:'text/plain'}),'verification.txt');
  await api('admin/brain-canvases/'+canvasId+'/files','POST',form);
  const file=(await db.query('SELECT storage_path,content FROM brain_canvas_files WHERE canvas_id=$1',[canvasId])).rows[0];
  if(!file?.storage_path||file.content!==null)throw new Error('File was not stored in object storage');objectKey=file.storage_path;
  const headers={apikey:process.env.STORAGE_SERVICE_KEY,Authorization:'Bearer '+process.env.STORAGE_SERVICE_KEY};
  const url=process.env.STORAGE_API_URL+'/object/authenticated/brain-canvases/'+objectKey;
  const download=await fetch(url,{headers});if(!download.ok||await download.text()!=='Unified MinIO staging verification')throw new Error('Object readback failed');
  await api('admin/brain-canvases/'+canvasId,'DELETE');canvasId=null;
  const missing=await fetch(url,{headers});if(missing.ok)throw new Error('Deleted canvas object remains accessible');objectKey=null;
  console.log(JSON.stringify({registration:true,passwordLogin:true,profileSync:true,minioUpload:true,minioReadback:true,minioDelete:true}));
 } finally {
  if(canvasId)await api('admin/brain-canvases/'+canvasId,'DELETE').catch(()=>{});
  if(uid){await db.query('DELETE FROM users WHERE id=$1',[uid]);await db.query('DELETE FROM users_profile WHERE id=$1',[uid]);}
  await db.end();
 }
})().catch(e=>{console.error(e.message);process.exit(1)});
