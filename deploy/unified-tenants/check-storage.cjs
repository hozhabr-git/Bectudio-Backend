// Run inside the legacy web, with storage metadata JSON on stdin.
const {createHash}=require('node:crypto');
(async()=>{
 let input='';for await(const chunk of process.stdin) input+=chunk;
 const rows=JSON.parse(input); let bytes=0;
 const headers={apikey:process.env.SUPABASE_SERVICE_ROLE_KEY,Authorization:'Bearer '+process.env.SUPABASE_SERVICE_ROLE_KEY};
 for(const row of rows){
  const url='http://api-gw:8000/storage/v1/object/authenticated/'+row.bucket_id+'/'+row.name.split('/').map(encodeURIComponent).join('/');
  const response=await fetch(url,{headers});
  if(!response.ok)throw new Error('Stored object unavailable: '+response.status);
  const buffer=Buffer.from(await response.arrayBuffer());bytes+=buffer.length;
  if(row.metadata?.size!=null && buffer.length!==Number(row.metadata.size))throw new Error('Stored object length mismatch');
 }
 console.log(JSON.stringify({verifiedObjects:rows.length,verifiedBytes:bytes,storageApi:true}));
})().catch(e=>{console.error(e.message);process.exit(1)});
