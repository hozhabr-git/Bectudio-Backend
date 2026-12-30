// Run inside the candidate backend. Read-only integration probes; no tokens logged.
const {Client}=require('pg');
const {JwtService}=require('@nestjs/jwt');
(async()=>{
const db=new Client({host:process.env.DB_HOST,port:5432,database:process.env.DB_NAME,user:process.env.DB_USER,password:process.env.DB_PASSWORD});await db.connect();
const users=(await db.query('SELECT u.id,u."tokenVersion",u."globalRole",(u."authUserId" IS NOT NULL AND NOT EXISTS(SELECT 1 FROM auth.users a JOIN users_profile p ON p.auth_user_id=a.id WHERE a.id=u."authUserId" AND p.id=u.id AND a.deleted_at IS NULL AND (a.banned_until IS NULL OR a.banned_until<=now()))) AS disabled FROM public.users u')).rows;
const brands=(await db.query('SELECT id,name FROM public.brands')).rows;
const jwt=new JwtService(); let verified=0,denied=0,disabledDenied=0;
for(const user of users){
 const token=await jwt.signAsync({sub:user.id,version:user.tokenVersion},{secret:process.env.JWT_SECRET,issuer:process.env.JWT_ISSUER||'nexus-api',audience:process.env.JWT_AUDIENCE||'nexus-web',algorithm:'HS256',expiresIn:300});
 const headers={Authorization:'Bearer '+token};
 const response=await fetch('http://127.0.0.1:4000/api/v1/me/brands?page=1&limit=100',{headers});
 const body=await response.json();
 if(user.disabled){if(response.status!==401)throw new Error("Unavailable imported account accepted");disabledDenied++;continue;}
 if(!response.ok||!body.success)throw new Error('Membership API failed: '+response.status+' '+JSON.stringify(body));
 const expected=(await db.query("SELECT brand_id FROM public.brand_memberships WHERE user_id=$1 AND status='ACTIVE'",[user.id])).rows.map(x=>x.brand_id).sort();
 const actual=body.data.map(x=>x.id).sort();
 if(JSON.stringify(expected)!==JSON.stringify(actual))throw new Error('Membership mismatch');
 for(const id of actual){const r=await fetch('http://127.0.0.1:4000/api/v1/brands/'+id,{headers});if(!r.ok)throw new Error('Brand detail failed: '+r.status);verified++;}
 if(user.globalRole!=='platform_owner'){
  const other=brands.find(b=>!actual.includes(b.id));
  if(other){const r=await fetch('http://127.0.0.1:4000/api/v1/brands/'+other.id,{headers});if(![403,404].includes(r.status))throw new Error('Cross tenant brand access: '+r.status);denied++;}
 }
}
const anonymous=await fetch('http://127.0.0.1:4000/api/v1/me/brands');if(anonymous.status!==401)throw new Error('Anonymous access allowed');
console.log(JSON.stringify({users:users.length,brands:brands.length,verifiedMemberships:verified,crossTenantDenied:denied,disabledDenied,anonymousDenied:true}));await db.end();
})().catch(e=>{console.error(e.message);process.exit(1)});
