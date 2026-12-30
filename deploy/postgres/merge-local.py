"""Merge newer capabilities into the shared database, retaining legacy tables.

Local-only merge into an isolated copy. Original databases remain untouched.
SQL and snapshots contain private data and are written mode 0600.
"""
import argparse
import json
from pathlib import Path
import subprocess

p = argparse.ArgumentParser()
p.add_argument('--database', required=True)
p.add_argument('--output', required=True)
p.add_argument('--apply', action='store_true')
a = p.parse_args()
SOURCE = ('backend-db-1', 'nexus', 'bextudio')
assert a.database == 'bextudio_backend_local', 'Only the isolated local migration database is allowed'
TARGET = ('backend-db-1', 'nexus', a.database)

def command(db):
    c, u, d = db
    return ['docker', 'exec', '-i', c, 'psql', '-X', '-At', '-v', 'ON_ERROR_STOP=1', '-U', u, '-d', d]

def query(db, sql):
    return subprocess.check_output(command(db), input=sql, text=True).strip()

def rows(db, sql):
    return json.loads(query(db, f"SELECT coalesce(json_agg(t),'[]') FROM ({sql}) t"))

def ident(s):
    return '"' + s.replace('"', '""') + '"'

def literal(value):
    return "'" + value.replace("'", "''") + "'"

def tables(db):
    return {r['table_name'] for r in rows(db, "SELECT table_name FROM information_schema.tables WHERE table_schema='public' AND table_type='BASE TABLE'")}

target_tables = tables(TARGET)
source_tables = tables(SOURCE)
new_tables = sorted(source_tables - target_tables)
sql = ['BEGIN;', "SET LOCAL lock_timeout='10s';"]
enum_rows = rows(SOURCE, "SELECT t.typname,json_agg(e.enumlabel ORDER BY e.enumsortorder) AS labels FROM pg_type t JOIN pg_enum e ON e.enumtypid=t.oid JOIN pg_namespace n ON n.oid=t.typnamespace WHERE n.nspname='public' GROUP BY t.typname")
for enum in enum_rows:
    name = ident(enum['typname'])
    sql.append(f"DO $$ BEGIN CREATE TYPE public.{name} AS ENUM ({','.join(literal(s) for s in enum['labels'])}); EXCEPTION WHEN duplicate_object THEN NULL; END $$;")
if new_tables:
    args = ['docker', 'exec', SOURCE[0], 'pg_dump', '-U', SOURCE[1], '-d', SOURCE[2], '--schema-only', '--no-owner', '--no-acl']
    for table in new_tables:
        args += ['-t', 'public.' + table]
    schema = subprocess.check_output(args, text=True)
    # pg_dump's transaction-level session defaults are safe in this migration.
    sql.append(schema)
sql.append('SET LOCAL search_path=public,extensions;')
for table in new_tables:
    sql.append(f'ALTER TABLE public.{ident(table)} ENABLE ROW LEVEL SECURITY;')
    sql.append(f'REVOKE ALL ON public.{ident(table)} FROM PUBLIC,anon,authenticated;')
    sql.append(f'GRANT ALL ON public.{ident(table)} TO service_role;')

def columns(db):
    return rows(db, "SELECT c.relname AS tbl,a.attname AS name,format_type(a.atttypid,a.atttypmod) AS type,pg_get_expr(d.adbin,d.adrelid) AS def,a.attnotnull AS required FROM pg_attribute a JOIN pg_class c ON c.oid=a.attrelid JOIN pg_namespace n ON n.oid=c.relnamespace LEFT JOIN pg_attrdef d ON d.adrelid=a.attrelid AND d.adnum=a.attnum WHERE n.nspname='public' AND c.relkind='r' AND a.attnum>0 AND NOT a.attisdropped ORDER BY c.relname,a.attnum")
target_cols = columns(TARGET)
source_cols = columns(SOURCE)
existing = {(c['tbl'], c['name']) for c in target_cols}
for c in source_cols:
    if c['tbl'] in target_tables and (c['tbl'], c['name']) not in existing:
        definition = f"ALTER TABLE public.{ident(c['tbl'])} ADD COLUMN {ident(c['name'])} {c['type']}"
        if c['def'] is not None:
            definition += ' DEFAULT ' + c['def']
        if c['required']:
            definition += ' NOT NULL'
        sql.append(definition + ';')
sql += [
    'CREATE UNIQUE INDEX IF NOT EXISTS unified_vip_skills_id ON public.vip_skills(id);',
    'CREATE UNIQUE INDEX IF NOT EXISTS unified_brand_vip_skill_assignments_id ON public.brand_vip_skill_assignments(id);',
]

profiles = rows(TARGET, 'SELECT id,email,full_name,global_role FROM public.users_profile')
by_email = {r['email'].strip().lower(): r['id'] for r in profiles}
data = {table: rows(SOURCE, f'SELECT * FROM public.{ident(table)}') for table in source_tables}
mapping = {}
for user in data['users']:
    if user['email'].lower() in by_email:
        mapping[user['id']] = by_email[user['email'].lower()]
for table, key in [('plans', 'name'), ('agents', 'key'), ('question_sections', 'key'), ('questions', 'key')]:
    present = {r[key]: r['id'] for r in rows(TARGET, f'SELECT id,{ident(key)} FROM public.{ident(table)}')}
    for r in data[table]:
        if r[key] in present:
            mapping[r['id']] = present[r[key]]

def remap(value):
    if isinstance(value, str):
        return mapping.get(value, value)
    if isinstance(value, list):
        return [remap(v) for v in value]
    if isinstance(value, dict):
        return {k: remap(v) for k, v in value.items()}
    return value

def insert(table, records, cols=None, conflict='DO NOTHING'):
    if not records:
        return
    cols = cols or list(records[0])
    names = ','.join(ident(c) for c in cols)
    payload = literal(json.dumps(records, ensure_ascii=False))
    sql.append(f'INSERT INTO public.{ident(table)} ({names}) SELECT {names} FROM json_populate_recordset(NULL::public.{ident(table)},{payload}) ON CONFLICT {conflict};')

# The old questionnaire must retain its exact questions and saved answers.
legacy_keys = [r['key'] for r in rows(TARGET, 'SELECT key FROM public.questions ORDER BY order_index,key')]
sql.append('UPDATE public.intake_sessions SET question_keys=' + literal(json.dumps(legacy_keys)) + '::jsonb WHERE question_keys IS NULL;')
# Keep existing passwords; bcrypt is supported by the newer authentication service.
sql.append('''INSERT INTO public.users (id,email,name,"passwordHash","passwordAlgo",role,"globalRole","authUserId","createdAt")
SELECT p.id,lower(p.email),left(coalesce(nullif(p.full_name,''),split_part(p.email,'@',1)),100),nullif(a.encrypted_password,''),'bcrypt',
CASE WHEN p.global_role='PLATFORM_OWNER' THEN 'admin' ELSE 'user' END::public.users_role_enum,
lower(p.global_role)::public.users_global_role_enum,p.auth_user_id,p.created_at
FROM public.users_profile p LEFT JOIN auth.users a ON a.id=p.auth_user_id
ON CONFLICT(id) DO NOTHING;''')
new_profiles = [dict(id=mapping.get(u['id'],u['id']),auth_user_id=mapping.get(u['id'],u['id']),email=u['email'],full_name=u['name'],global_role=u['globalRole'].upper()) for u in data['users']]
insert('users_profile', new_profiles)
source_users = remap(data['users'])
insert('users', source_users, conflict='(id) DO UPDATE SET "passwordHash"=EXCLUDED."passwordHash","passwordAlgo"=EXCLUDED."passwordAlgo","tokenVersion"=EXCLUDED."tokenVersion","authUserId"=CASE WHEN EXISTS(SELECT 1 FROM auth.users a WHERE a.id=users."authUserId") THEN users."authUserId" ELSE EXCLUDED."authUserId" END')

order = ['plans','agents','question_sections','questions','brands','brand_memberships','brand_entitlements','agent_entitlements','user_agent_overrides','intake_sessions','intake_answers','knowledge_bases','knowledge_files','knowledge_chunks','agent_runs','vip_skills','brand_vip_skill_assignments','brand_member_agents','access_keys','demo_requests','brain_canvases','brain_canvas_parts','brain_canvas_files','brain_canvas_brands','brain_canvas_syncs','team_invites','brand_owner_notes','brain_attachments','refresh_tokens','activity_events','questionnaire_import_backups','migrations']
assert set(order)|{'users'} == source_tables, 'Review newly added source tables before migrating'
for table in order:
    records = remap(data[table])
    if table == 'brand_memberships':
        for r in records:
            r['role'] = {'brand_owner':'OWNER','brand_member':'MEMBER'}.get(r['role'],r['role'])
    insert(table, records)
    if table == 'brands':
        for r in records:
            updates = ','.join(ident(k)+'='+literal(json.dumps(r[k]) if isinstance(r[k],dict) else str(r[k]))+('::jsonb' if isinstance(r[k],dict) else '') for k in ['owner_note','owner_note_updated_at','owner_note_updated_by','studio_visibility'] if r.get(k) is not None)
            if updates:
                sql.append(f'UPDATE public.brands SET {updates} WHERE id={literal(r["id"])};')

sql.append((Path(__file__).parent.parent/'unified-tenants'/'identity-sync.sql').read_text())

sql.append('COMMIT;')
output = Path(a.output)
output.touch(mode=0o600,exist_ok=True)
output.chmod(0o600)
output.write_text('\n'.join(sql)+'\n')
print(f'Prepared migration: {len(new_tables)} new tables, {len(mapping)} identity/catalog mappings; private SQL saved.')
if a.apply:
    with output.open() as f:
        subprocess.run(command(TARGET),stdin=f,stdout=subprocess.DEVNULL,check=True)
    print('Migration committed to '+a.database)
