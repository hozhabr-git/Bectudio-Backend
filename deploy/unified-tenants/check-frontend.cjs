// Run inside the backend against the candidate web; tokens remain in memory.
const {Client}=require('pg');const {JwtService}=require('@nestjs/jwt');
(async()=>{
const db=new Client({host:process.env.DB_HOST,database:process.env.DB_NAME,user:process.env.DB_USER,password:process.env.DB_PASSWORD});await db.connect();
const jwt=new JwtService();let pages=0;
const cases=(await db.query(`SELECT DISTINCT ON (b.id) b.id,b.name,u.id AS user_id,u."tokenVersion" FROM brands b JOIN brand_memberships m ON m.brand_id=b.id AND m.status='ACTIVE' JOIN users u ON u.id=m.user_id WHERE (u."authUserId" IS NULL OR EXISTS (SELECT 1 FROM auth.users a WHERE a.id=u."authUserId" AND a.deleted_at IS NULL AND (a.banned_until IS NULL OR a.banned_until<=now()))) AND lower(b.name) IN ('nazari','kondor','ariachic') ORDER BY b.id,(m.role IN ('OWNER','brand_owner')) DESC`)).rows;
if(cases.length<3)throw new Error('Expected three tenant fixtures');
for(const brand of cases){
 const token=await jwt.signAsync({sub:brand.user_id,version:brand.tokenVersion},{secret:process.env.JWT_SECRET,issuer:process.env.JWT_ISSUER||'nexus-api',audience:process.env.JWT_AUDIENCE||'nexus-web',algorithm:'HS256',expiresIn:600});
 const me=await fetch('http://127.0.0.1:4000/api/v1/auth/me',{headers:{Authorization:'Bearer '+token}}); if(!me.ok)throw new Error('Auth fixture '+brand.name+' '+me.status);
 const host=brand.name.toLowerCase()+'.bextudio.com';
 const headers={host,'x-forwarded-host':host,cookie:'bextudio_access='+token};
 for(const path of ['/home','/integrated-brand-brain/brand-brain','/settings','/brand-owner-note']){
  const r=await fetch('http://unified-web:3000'+path,{headers,redirect:'manual'});const text=await r.text();
  if(r.status!==200||text.includes('NEXT_HTTP_ERROR_FALLBACK;500')||/"digest":"\d+"/.test(text))throw new Error(host+path+' failed '+r.status+' location '+r.headers.get('location'));
  if(path==='/home'&&(!text.includes(brand.name)||!text.includes('bw-hub-page')))throw new Error('Missing tenant identity in home');
  pages++;
 }
 const r=await fetch('http://unified-web:3000/api/brand-media/library/city',{headers});
 if(brand.name.toLowerCase()==='nazari'){
  if(r.status!==200||r.headers.get('content-type')!=='image/webp')throw new Error('Nazari image unavailable: '+r.status);
  const video=await fetch('http://unified-web:3000/api/brand-media/library/cafe-story',{headers:{...headers,Range:'bytes=0-31'}});
  if(video.status!==206||(await video.arrayBuffer()).byteLength!==32)throw new Error('Video range failed');
 }else if(r.status!==404)throw new Error('Tenant received foreign media: '+r.status);
}
const headers={host:'app.bextudio.com'};
for(const host of ['app','nazari','kondor'])for(const path of ['/login','/manifest.webmanifest','/sw.js']){
 const r=await fetch('http://unified-web:3000'+path,{headers:{host:host+'.bextudio.com'},redirect:'manual'});if(r.status!==200)throw new Error('Public route failed '+host+path);pages++;
}
console.log(JSON.stringify({verifiedPages:pages,tenantHomes:true,nazariMedia:true,videoRange:true,foreignMediaDenied:true}));await db.end();
})().catch(e=>{console.error(e.message);process.exit(1)});
