import json,subprocess,pathlib
root=pathlib.Path('/opt/bextudio-unified')
def inspect(name):return json.loads(subprocess.check_output(['docker','inspect',name]))[0]
c=inspect('supabase-rest');env=dict(x.split('=',1) for x in c['Config']['Env'])
from urllib.parse import urlsplit,urlunsplit
u=urlsplit(env['PGRST_DB_URI']);env['PGRST_DB_URI']=urlunsplit((u.scheme,u.netloc,'/bextudio_unified_stage',u.query,u.fragment))
f=root/'stage-rest.env';f.touch(mode=0o600);f.chmod(0o600);f.write_text('\n'.join(k+'='+v for k,v in env.items())+'\n')
subprocess.run(['docker','run','-d','--name','unified-stage-rest','--network','bextudio_default','--env-file',str(f),c['Config']['Image']],check=True,stdout=subprocess.DEVNULL)
f=root/'stage-nginx.conf';f.write_text('''events {}\nhttp { server { listen 80; client_max_body_size 256m; location /rest/v1/ { proxy_pass http://unified-stage-rest:3000/; } location /storage/v1/ { proxy_pass http://supabase-storage:5000/; } } }\n''')
c=inspect('bextudio-nginx-1')
subprocess.run(['docker','run','-d','--name','unified-stage-api','--network','bextudio_default','-v',str(f)+':/etc/nginx/nginx.conf:ro',c['Config']['Image']],check=True,stdout=subprocess.DEVNULL)
f=root/'web.env';f.write_text(f.read_text()+'SUPABASE_INTERNAL_URL=http://unified-stage-api\n')
print('Private staging API started; production routing unchanged')
