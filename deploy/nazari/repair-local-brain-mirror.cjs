// Local development repair only. No production connection and no password/key copying.
const { execFileSync } = require('node:child_process');
const { writeFileSync, mkdirSync } = require('node:fs');
const path = require('node:path');
const brandId = '861253a7-14f3-4c8b-b742-a851b3278ede';
const ownerId = '6d9f4bae-cb0a-4d99-93af-00993a46c788';
const legacyDb = 'supabase_db_bextudio-platform';
const literal = value => value == null ? 'NULL' : "'" + String(value).replaceAll("'", "''") + "'";
function sql(container, user, database, query) {
  try {
    return execFileSync('docker', ['exec', '-i', container, 'psql', '-X', '-At', '-v', 'ON_ERROR_STOP=1', '-U', user, '-d', database], { input: query, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  } catch (error) {
    // Child-process errors include captured rows; never print private history.
    throw new Error(`Local database operation failed (${error.code ?? error.status ?? 'unknown'}).`);
  }
}
function rows(container, user, database, query) {
  return JSON.parse(sql(container, user, database, `SELECT coalesce(json_agg(t),'[]') FROM (${query}) t;`));
}
const backend = q => rows('backend-db-1', 'nexus', 'bextudio', q);
const legacy = q => rows(legacyDb, 'postgres', 'postgres', q);
const [brand] = backend(`SELECT id,name,industry,website FROM brands WHERE id=${literal(brandId)}`);
const [owner] = backend(`SELECT id,email,name FROM users WHERE id=${literal(ownerId)}`);
const agents = backend("SELECT id,key,name FROM agents");
const agent = agents.find(row => row.key === 'BRAND_INTEGRATOR_BRAIN');
if (!brand || !owner || !agent) throw Error('Local backend Nazari records are incomplete');
const oldAgents = legacy("SELECT * FROM agents");
const oldAgent = oldAgents.find(row => row.key === 'BRAND_INTEGRATOR_BRAIN');
if (!oldAgent) throw Error('Local legacy catalog is missing the Brain agent');
const mismatchedAgents = agents.flatMap(current => {
  const previous = oldAgents.find(row => row.key === current.key);
  return previous && previous.id !== current.id ? [{ current, previous }] : [];
});
const references = ['agent_entitlements', 'agent_runs', 'brand_agent_settings', 'user_agent_overrides', 'agent_generated_media_pins'];
const [oldOwner] = legacy(`SELECT * FROM users_profile WHERE auth_user_id=${literal(ownerId)}`);
const ownerReferences = legacy("SELECT quote_ident(n.nspname)||'.'||quote_ident(t.relname) AS relation, quote_ident(a.attname) AS column_name FROM pg_constraint c JOIN pg_class t ON t.oid=c.conrelid JOIN pg_namespace n ON n.oid=t.relnamespace JOIN pg_attribute a ON a.attrelid=c.conrelid AND a.attnum=c.conkey[1] WHERE c.contype='f' AND c.confrelid='public.users_profile'::regclass AND array_length(c.conkey,1)=1");
const snapshot = { oldOwner, ownerReferences: {}, brand: legacy(`SELECT * FROM brands WHERE id=${literal(brandId)}`), owner: legacy(`SELECT * FROM users_profile WHERE id=${literal(ownerId)}`), agents: oldAgents, references: {} };
for (const { previous } of mismatchedAgents) {
  snapshot.references[previous.key] = {};
  for (const table of references) snapshot.references[previous.key][table] = legacy(`SELECT * FROM ${table} WHERE agent_id=${literal(previous.id)}`);
}
if (oldOwner) for (const ref of ownerReferences) snapshot.ownerReferences[`${ref.relation}.${ref.column_name}`] = legacy(`SELECT * FROM ${ref.relation} WHERE ${ref.column_name}=${literal(oldOwner.id)}`);
const privateDir = path.join(__dirname, 'private');
mkdirSync(privateDir, { recursive: true, mode: 0o700 });
const backup = path.join(privateDir, `local-brain-mirror-before-${Date.now()}.json`);
writeFileSync(backup, JSON.stringify(snapshot, null, 2), { mode: 0o600 });
const statements = ['BEGIN;'];
for (const { current, previous } of mismatchedAgents) {
  if (oldAgents.some(row => row.id === current.id)) throw Error('Target agent ID already belongs to another catalog entry');
  // Preserve all references while aligning the independently seeded catalogs.
  statements.push(`INSERT INTO agents(id,key,name,description,required_modules,is_active,created_at)
    SELECT ${literal(current.id)},key||'-local-sync',name,description,required_modules,is_active,created_at FROM agents WHERE id=${literal(previous.id)};`);
  for (const table of references) statements.push(`UPDATE ${table} SET agent_id=${literal(current.id)} WHERE agent_id=${literal(previous.id)};`);
  statements.push(`DELETE FROM agents WHERE id=${literal(previous.id)};`, `UPDATE agents SET key=${literal(current.key)} WHERE id=${literal(current.id)};`);
}
if (oldOwner && oldOwner.id !== owner.id) {
  if (legacy(`SELECT id FROM users_profile WHERE id=${literal(owner.id)}`).length) throw Error('Target profile ID already exists');
  statements.push(`INSERT INTO users_profile(id,auth_user_id,email,full_name,global_role,created_at,updated_at) SELECT ${literal(owner.id)},gen_random_uuid(),${literal(owner.email)},${literal(owner.name)},global_role,created_at,updated_at FROM users_profile WHERE id=${literal(oldOwner.id)};`);
  for (const ref of ownerReferences) statements.push(`UPDATE ${ref.relation} SET ${ref.column_name}=${literal(owner.id)} WHERE ${ref.column_name}=${literal(oldOwner.id)};`);
  statements.push(`DELETE FROM users_profile WHERE id=${literal(oldOwner.id)};`, `UPDATE users_profile SET auth_user_id=${literal(owner.id)} WHERE id=${literal(owner.id)};`);
}
statements.push(
  `INSERT INTO users_profile(id,auth_user_id,email,full_name,global_role) VALUES(${literal(owner.id)},${literal(owner.id)},${literal(owner.email)},${literal(owner.name)},'REGISTERED_USER') ON CONFLICT(id) DO NOTHING;`,
  `INSERT INTO brands(id,name,industry,website,status,created_by) VALUES(${literal(brand.id)},${literal(brand.name)},${literal(brand.industry)},${literal(brand.website)},'ACTIVE',${literal(owner.id)}) ON CONFLICT(id) DO NOTHING;`,
  `INSERT INTO brand_memberships(brand_id,user_id,role,status) SELECT ${literal(brand.id)},${literal(owner.id)},'OWNER','ACTIVE' WHERE NOT EXISTS(SELECT 1 FROM brand_memberships WHERE brand_id=${literal(brand.id)} AND user_id=${literal(owner.id)});`,
  'COMMIT;',
);
sql(legacyDb, 'postgres', 'postgres', statements.join('\n'));
console.log(`Local Nazari brand/owner mirror and ${mismatchedAgents.length} catalog IDs aligned. Backup: ${backup}`);
