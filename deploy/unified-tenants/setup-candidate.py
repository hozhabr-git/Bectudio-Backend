"""Create private candidate environment from existing running services; never print secrets."""
import json,subprocess,pathlib
root=pathlib.Path('/opt/bextudio-unified');root.mkdir(exist_ok=True)
def env(container):
 c=json.loads(subprocess.check_output(['docker','inspect',container]))[0]
 return dict(x.split('=',1) for x in c['Config']['Env'])
def write(name,values):
 p=root/name;p.touch(mode=0o600);p.chmod(0o600)
 p.write_text('\n'.join(k+'='+v for k,v in values.items() if '\n' not in v)+'\n')
b=env('bextudio-nazari-nazari-backend-1');w=env('bextudio-nazari-nazari-web-1');pg=env('supabase-db')
b.update(LEGACY_AUTH_ENABLED='true',DB_HOST='supabase-db',DB_NAME='bextudio_unified_stage',DB_USER='postgres',DB_PASSWORD=pg['POSTGRES_PASSWORD'],CORS_ORIGINS='https://app.bextudio.com',APP_BASE_URL='https://app.bextudio.com',OBJECT_STORAGE_ENABLED='true',STORAGE_API_URL='http://api-gw:8000/storage/v1',STORAGE_SERVICE_KEY=w['SUPABASE_SERVICE_ROLE_KEY'])
# Retain the current Nazari audit database independently of main data migration.
b.update(LOG_DB_HOST='bextudio-nazari-nazari-db-1',LOG_DB_USER=env('bextudio-nazari-nazari-backend-1')['DB_USER'],LOG_DB_PASSWORD=env('bextudio-nazari-nazari-backend-1')['DB_PASSWORD'])
w.update(BACKEND_URL='http://unified-backend:4000/api/v1',NEXT_PUBLIC_BACKEND_URL='/api/v1',APP_BASE_URL='https://app.bextudio.com',ADMIN_BASE_URL='https://app.bextudio.com/admin')
write('backend.env',b);write('web.env',w)
write('build.env',{k:w[k] for k in ['NEXT_PUBLIC_SUPABASE_URL','NEXT_PUBLIC_SUPABASE_ANON_KEY','NEXT_PUBLIC_TENANT_ROOT_DOMAIN']})
print('Private candidate environments written')
