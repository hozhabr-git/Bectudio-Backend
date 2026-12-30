// Short-lived test sessions for existing authorized users, written privately; never print.
const {Client}=require('pg');const {JwtService}=require('@nestjs/jwt');const fs=require('fs');
(async()=>{
const db=new Client({host:process.env.DB_HOST,database:process.env.DB_NAME,user:process.env.DB_USER,password:process.env.DB_PASSWORD});await db.connect();
const rows=(await db.query(`SELECT DISTINCT ON (b.id) b.name,u.id,u."tokenVersion" FROM brands b JOIN brand_memberships m ON m.brand_id=b.id AND m.status='ACTIVE' JOIN users u ON u.id=m.user_id WHERE lower(b.name) IN ('nazari','kondor','ariachic') AND (u."authUserId" IS NULL OR EXISTS(SELECT 1 FROM auth.users a WHERE a.id=u."authUserId")) ORDER BY b.id,(m.role IN ('OWNER','brand_owner')) DESC`)).rows;
const sessions=[];for(const u of rows)sessions.push({tenant:u.name.toLowerCase(),token:await new JwtService().signAsync({sub:u.id,version:u.tokenVersion},{secret:process.env.JWT_SECRET,issuer:process.env.JWT_ISSUER||'nexus-api',audience:process.env.JWT_AUDIENCE||'nexus-web',algorithm:'HS256',expiresIn:600})});
fs.writeFileSync('/tmp/unified-browser-sessions.json',JSON.stringify(sessions),{mode:0o600});await db.end();
})().catch(e=>{console.error(e.message);process.exit(1)});
