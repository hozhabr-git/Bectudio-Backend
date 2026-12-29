// Run once on the deployment host. Never prints credentials.
const fs = require('node:fs');
const crypto = require('node:crypto');
const path = require('node:path');
const target = path.join(__dirname, '.env');
if (fs.existsSync(target)) throw new Error('Deployment secrets already exist; refusing to replace');
const password = crypto.randomBytes(36).toString('hex');
fs.writeFileSync(target, [
  'POSTGRES_USER=nexus', 'POSTGRES_DB=bextudio',
  `POSTGRES_PASSWORD=${password}`, `DB_PASSWORD=${password}`,
  `JWT_SECRET=${crypto.randomBytes(48).toString('hex')}`,
  'JWT_ISSUER=nazari-api', 'JWT_AUDIENCE=nazari-web',
  'JWT_TTL_SECONDS=2592000', 'REFRESH_TTL_SECONDS=7776000',
  '',
].join('\n'), {mode:0o600, flag:'wx'});
console.log('Created isolated deployment credentials.');
