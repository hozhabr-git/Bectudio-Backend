// Run in the original Nazari web container. Copies bytes, never removes originals.
const fs = require('node:fs/promises');
const path = require('node:path');
const {createHash} = require('node:crypto');
async function storage(url, options = {}) {
  return fetch('http://api-gw:8000/storage/v1/'+url, {...options,headers:{apikey:process.env.SUPABASE_SERVICE_ROLE_KEY,Authorization:'Bearer '+process.env.SUPABASE_SERVICE_ROLE_KEY,...options.headers}});
}
const brandId = process.env.NAZARI_BRAND_ID;
const root = process.env.MEDIA_IMPORT_ROOT || '/app/assets/nazari';
const hash = data => createHash('sha256').update(data).digest('hex');
async function bucket(name) {
  const response = await storage('bucket/'+name);
  if (response.ok) { if ((await response.json()).public) throw new Error('Expected private bucket '+name); return; }
  if (![400,404].includes(response.status)) throw new Error('Bucket inspection failed: '+response.status);
  const created = await storage('bucket',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:name,name,public:false,file_size_limit:536870912})});
  if (!created.ok) throw new Error('Bucket creation failed: '+created.status);
}
async function copy(bucket,key,file,type) {
  const bytes = await fs.readFile(file);
  const encoded = key.split('/').map(encodeURIComponent).join('/');
  const existing = await storage('object/authenticated/'+bucket+'/'+encoded);
  if (existing.ok) {
    if (hash(Buffer.from(await existing.arrayBuffer())) !== hash(bytes)) throw new Error('Existing object differs');
  } else {
    if (![400,404].includes(existing.status)) throw new Error('Object inspection failed: '+existing.status);
    const result = await storage('object/'+bucket+'/'+encoded,{method:'POST',headers:{'Content-Type':type,'x-upsert':'false'},body:bytes});
    if (!result.ok) throw new Error('Object upload failed: '+result.status);
  }
  const downloaded = await storage('object/authenticated/'+bucket+'/'+encoded);
  if (!downloaded.ok || hash(Buffer.from(await downloaded.arrayBuffer())) !== hash(bytes)) throw new Error('Object verification failed');
}
(async()=>{
  if (!/^[0-9a-f-]{36}$/.test(brandId || '')) throw new Error('Missing Nazari identity');
  for(const name of ['brand-world','owner-notes','brain-canvases']) await bucket(name);
  const read = async file => JSON.parse(await fs.readFile(path.join(root,file),'utf8'));
  const catalog=await read('catalog.json'), videos=await read('videos.json'),world=await read('world-media.json');
  const assets=[];
  for (const item of [...catalog,...world.images]) assets.push({...item,mime_type:'image/webp',categories:[],poster_id:null});
  for (const item of [...videos,...world.videos]) {
    assets.push({...item,kind:'video',mime_type:'video/mp4',poster_id:item.id+'-poster'});
    assets.push({id:item.id+'-poster',file:item.poster,title:item.title,kind:'poster',width:item.width,height:item.height,mime_type:'image/webp',categories:[],poster_id:null});
  }
  const rows=[];
  for (const [index,item] of assets.entries()) {
    const key=brandId+'/'+item.file;
    await copy('brand-world',key,path.join(root,item.file),item.mime_type);
    rows.push({brand_id:brandId,id:item.id,title:item.title,kind:item.kind||'place',description:item.description||'',width:item.width||0,height:item.height||0,duration:item.duration||0,categories:item.categories||[],mime_type:item.mime_type,poster_id:item.poster_id,storage_path:key,sort_order:index});
  }
  const notesRoot='/app/data/owner-notes';
  let attachments=0;
  for (const brand of await fs.readdir(notesRoot).catch(e=>{if(e.code==='ENOENT')return [];throw e;})) {
    if (!/^[0-9a-f-]{36}$/.test(brand)) throw new Error('Invalid attachment directory');
    for (const id of await fs.readdir(path.join(notesRoot,brand))) {
      if (!/^[0-9a-f-]{36}$/.test(id)) throw new Error('Invalid attachment identity');
      await copy('owner-notes',brand+'/'+id,path.join(notesRoot,brand,id),'application/octet-stream');attachments++;
    }
  }
  await fs.writeFile('/tmp/unified-media.json',JSON.stringify({assets:rows,content:{brand_id:brandId,...await read('world-content.json')}}),{mode:0o600});
  console.log(JSON.stringify({verifiedBrandAssets:rows.length,verifiedAttachments:attachments,sourceFilesPreserved:true}));
})().catch(error=>{console.error(error.name,error.message);process.exitCode=1;});
