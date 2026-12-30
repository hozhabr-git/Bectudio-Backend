const {Client}=require('pg');const {JwtService}=require('@nestjs/jwt');
(async()=>{
const db=new Client({host:process.env.DB_HOST,database:process.env.DB_NAME,user:process.env.DB_USER,password:process.env.DB_PASSWORD});await db.connect();
const user=(await db.query('SELECT id,"tokenVersion" FROM users WHERE "globalRole"=\'platform_owner\' LIMIT 1')).rows[0];
const token=await new JwtService().signAsync({sub:user.id,version:user.tokenVersion},{secret:process.env.JWT_SECRET,issuer:process.env.JWT_ISSUER||'nexus-api',audience:process.env.JWT_AUDIENCE||'nexus-web',algorithm:'HS256',expiresIn:120});
const api=await fetch('http://127.0.0.1:4000/api/v1/admin/brands?limit=100',{headers:{Authorization:'Bearer '+token}});const body=await api.json();if(!api.ok||body.data.length!==13)throw new Error('Admin brand list failed');
for(const path of ['/admin','/admin/brands','/admin/members','/admin/brain-canvas']){const r=await fetch('http://unified-web:3000'+path,{headers:{host:'app.bextudio.com',cookie:'bextudio_access='+token},redirect:'manual'});const text=await r.text();if(r.status!==200||/"digest":"\d+"/.test(text))throw new Error('Admin page failed '+path+': '+r.status);}
console.log(JSON.stringify({adminBrandCount:body.data.length,adminPages:4}));await db.end();
})().catch(e=>{console.error(e.message);process.exit(1)});
