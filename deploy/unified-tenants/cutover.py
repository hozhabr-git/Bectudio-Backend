"""One-time production cutover after staging verification. Run on the server."""
import pathlib,subprocess,time,json,shutil,re
root=pathlib.Path('/opt/bextudio-unified');backup=pathlib.Path('/opt/backup/unified-tenants-20261230')
nginx=pathlib.Path('/opt/bextudio/docker/nginx/nginx.conf')
old=nginx.read_text();new=old.replace('# Isolated Nazari release; every existing tenant keeps its current application.','# All tenants use the same application and API; data remains tenant-scoped.')
new=new.replace('  default web:3000;\n  nazari.bextudio.com nazari-web:3000;', '  default unified-web:3000;')
new=new.replace('  default web:3000;\n  nazari.bextudio.com nazari-backend:4000;', '  default unified-backend:4000;')
assert new!=old and 'nazari-web:3000' not in new and 'nazari-backend:4000' not in new
(backup/'nginx-before-unified.conf').write_text(old)
for name in ['backend.env','web.env']:shutil.copy2(root/name,backup/(name+'.staging'))
old_containers=['bextudio-web-1','bextudio-nazari-nazari-web-1','bextudio-nazari-nazari-backend-1']
def run(args,**kw):return subprocess.run(args,check=True,**kw)
def sql(database,query):
 return subprocess.check_output(['docker','exec','-i','supabase-db','psql','-X','-At','-v','ON_ERROR_STOP=1','-U','postgres','-d',database],input=query,text=True).strip()
def dump(container,user,database,name):
 path=backup/name;path.touch(mode=0o600);path.chmod(0o600)
 with path.open('wb') as f:run(['docker','exec',container,'pg_dump','-U',user,'-d',database,'-Fc'],stdout=f)
 run(['docker','exec','-i',container,'pg_restore','--list'],input=path.read_bytes(),stdout=subprocess.DEVNULL)
def compose(*args):run(['docker','compose','--env-file','build.env',*args],cwd=root)
def healthy(container,port,path):
 for _ in range(60):
  p=subprocess.run(['docker','exec',container,'node','-e',f"fetch('http://127.0.0.1:{port}{path}',{{signal:AbortSignal.timeout(4000)}}).then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
  if p.returncode==0:return
  time.sleep(1)
 raise RuntimeError('Candidate health failed: '+container)
routed=False;stopped=False
try:
 # Pause all old application writers so both source snapshots and the merge agree.
 stopped=True
 run(['docker','stop','--time','30',*old_containers],stdout=subprocess.DEVNULL)
 dump('supabase-db','postgres','postgres','supabase-precutover.dump')
 dump('bextudio-nazari-nazari-db-1','nexus','bextudio','nazari-precutover.dump')
 before={table:int(sql('postgres',f'SELECT count(*) FROM public.{table}')) for table in ['brands','users_profile','brand_memberships','intake_answers','agent_runs','vip_skills']}
 (backup/'counts-before.json').write_text(json.dumps(before))
 run(['python3',str(backup/'migrate.py'),'--database','postgres','--output',str(backup/'production-migration.sql'),'--apply'])
 run(['python3',str(backup/'import-metadata.py'),'postgres'])
 after={table:int(sql('postgres',f'SELECT count(*) FROM public.{table}')) for table in before}
 assert all(after[t]>=before[t] for t in before),'A legacy table lost rows'
 assert int(sql('postgres',"SELECT count(*) FROM intake_answers WHERE session_id='0fbca199-a55f-4541-b53b-b5ea9fbee7f7'"))==95,'Nazari answers missing'
 (backup/'counts-after.json').write_text(json.dumps(after))
 f=root/'backend.env';f.write_text(re.sub(r'^DB_NAME=.*$', 'DB_NAME=postgres',f.read_text(),flags=re.M))
 f=root/'web.env';f.write_text('\n'.join(x for x in f.read_text().splitlines() if not x.startswith('SUPABASE_INTERNAL_URL='))+'\n')
 compose('up','-d','--no-build','--pull','never','unified-backend','unified-web')
 healthy('bextudio-unified-unified-backend-1',4000,'/api/v1/health')
 healthy('bextudio-unified-unified-web-1',3000,'/api/health')
 # Verify the application against production data before admitting public requests.
 for script in ['check-backend.cjs','check-frontend.cjs']:
  run(['docker','cp',str(backup/script),'bextudio-unified-unified-backend-1:/app/'+script],stdout=subprocess.DEVNULL)
  run(['docker','exec','bextudio-unified-unified-backend-1','node','/app/'+script])
 nginx.write_text(new)
 run(['docker','exec','bextudio-nginx-1','nginx','-t'])
 run(['docker','exec','bextudio-nginx-1','nginx','-s','reload']);routed=True
 print(json.dumps({'cutover':True,'before':before,'after':after,'originalContainersPreserved':True}),flush=True)
except Exception:
 if not routed:
  nginx.write_text(old)
  subprocess.run(['docker','exec','bextudio-nginx-1','nginx','-s','reload'])
  if stopped:subprocess.run(['docker','start',*old_containers],stdout=subprocess.DEVNULL)
  print('Cutover did not open public routing; original applications restarted. Additive database changes retained.',flush=True)
 raise
