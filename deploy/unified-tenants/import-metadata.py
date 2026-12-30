import json,sys,subprocess,pathlib
root=pathlib.Path('/opt/backup/unified-tenants-20261230')
data=json.loads((root/'unified-media.json').read_text())
def lit(x):return "'"+json.dumps(x,ensure_ascii=False).replace("'","''")+"'"
sql='BEGIN;\n'
sql+='INSERT INTO public.brand_media_assets SELECT * FROM jsonb_populate_recordset(NULL::public.brand_media_assets,'+lit([{**x,'created_at':'2026-12-30T00:00:00Z'} for x in data['assets']])+'::jsonb) ON CONFLICT(brand_id,id) DO NOTHING;\n'
content={k:data['content'][k] for k in ['brand_id','destinations','calendar']}
sql+='INSERT INTO public.brand_world_content SELECT * FROM jsonb_populate_record(NULL::public.brand_world_content,'+lit(content)+'::jsonb) ON CONFLICT(brand_id) DO NOTHING;\nCOMMIT;\nNOTIFY pgrst, \'reload schema\';'
subprocess.run(['docker','exec','-i','supabase-db','psql','-U','postgres','-d',sys.argv[1],'-v','ON_ERROR_STOP=1'],input=sql,text=True,check=True,stdout=subprocess.DEVNULL)
print('Tenant-scoped media metadata imported:',len(data['assets']),'assets')
