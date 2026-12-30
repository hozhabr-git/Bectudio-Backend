// Private short-lived sessions for read-only browser verification. Never print tokens.
const { Client } = require('pg'); const { JwtService } = require('@nestjs/jwt'); const fs = require('node:fs');
(async () => {
 const db = new Client({host:process.env.DB_HOST,database:process.env.DB_NAME,user:process.env.DB_USER,password:process.env.DB_PASSWORD}); await db.connect();
 const rows = (await db.query(`SELECT DISTINCT ON (b.id) lower(b.name) AS tenant,u.id,u."tokenVersion" FROM brands b JOIN brand_memberships m ON m.brand_id=b.id AND m.status='ACTIVE' JOIN users u ON u.id=m.user_id WHERE lower(b.name) IN ('nazari','kondor','vantori') AND m.role IN ('OWNER','brand_owner') AND (u."authUserId" IS NULL OR EXISTS (SELECT 1 FROM auth.users a WHERE a.id=u."authUserId" AND a.deleted_at IS NULL AND (a.banned_until IS NULL OR a.banned_until<=now()))) ORDER BY b.id`)).rows;
 if(rows.length!==3) throw new Error('Expected three active brand owners');
 rows.push((await db.query(`SELECT 'app' AS tenant,id,"tokenVersion",true AS admin FROM users WHERE "globalRole"='platform_owner' LIMIT 1`)).rows[0]);
 const sessions = [];
 for(const row of rows) sessions.push({tenant:row.tenant,admin:!!row.admin,token:await new JwtService().signAsync({sub:row.id,version:row.tokenVersion},{secret:process.env.JWT_SECRET,issuer:process.env.JWT_ISSUER||'nexus-api',audience:process.env.JWT_AUDIENCE||'nexus-web',algorithm:'HS256',expiresIn:600})});
 fs.writeFileSync('/tmp/brand-question-sessions.json',JSON.stringify(sessions),{mode:0o600});await db.end();
})().catch(error=>{console.error(error.message);process.exitCode=1});
