// Run inside supabase-storage, where the installed SDK and credentials exist.
// Copies existing immutable file-backend objects without changing their keys.
const fs = require('node:fs/promises');
const path = require('node:path');
const {createHash} = require('node:crypto');
const {S3Client, CreateBucketCommand, PutObjectCommand, GetObjectCommand, HeadObjectCommand} = require('@aws-sdk/client-s3');
const xattr = require('fs-xattr');

(async () => {
  const bucket = process.env.GLOBAL_S3_BUCKET;
  if (!bucket || !process.env.AWS_ACCESS_KEY_ID || !process.env.AWS_SECRET_ACCESS_KEY) throw new Error('Missing storage configuration');
  const client = new S3Client({endpoint: process.env.GLOBAL_S3_ENDPOINT,region: process.env.REGION || 'us-east-1',forcePathStyle: true});
  try { await client.send(new CreateBucketCommand({Bucket:bucket})); }
  catch(e) { if (!['BucketAlreadyOwnedByYou','BucketAlreadyExists'].includes(e.name)) throw e; }
  const root = path.join(process.env.FILE_STORAGE_BACKEND_PATH || '/var/lib/storage',bucket);
  async function* walk(dir) {
    for (const entry of await fs.readdir(dir,{withFileTypes:true})) {
      const file = path.join(dir,entry.name);
      if (entry.isDirectory()) yield* walk(file);
      else if (entry.isFile()) yield file;
      else throw new Error('Unexpected non-file storage entry');
    }
  }
  let count=0,totalBytes=0;
  const hash = data => createHash('sha256').update(data).digest('hex');
  for await (const file of walk(root)) {
    const key = path.relative(root,file);
    const content = await fs.readFile(file);
    const contentType = await xattr.getAttribute(file,'user.supabase.content-type').then(v=>v.toString()).catch(()=> 'application/octet-stream');
    const cacheControl = await xattr.getAttribute(file,'user.supabase.cache-control').then(v=>v.toString()).catch(()=> 'no-cache');
    let existing;
    try { existing = await client.send(new HeadObjectCommand({Bucket:bucket,Key:key})); }
    catch(e) { if (e.$metadata?.httpStatusCode !== 404) throw e; }
    // Never replace an unrelated existing key silently.
    if (existing) {
      const old = await client.send(new GetObjectCommand({Bucket:bucket,Key:key}));
      if (hash(await old.Body.transformToByteArray()) !== hash(content)) throw new Error('Destination object differs: '+key);
    } else {
      await client.send(new PutObjectCommand({Bucket:bucket,Key:key,Body:content,ContentLength:content.length,ContentType:contentType,CacheControl:cacheControl}));
    }
    const copied = await client.send(new GetObjectCommand({Bucket:bucket,Key:key}));
    if (hash(await copied.Body.transformToByteArray()) !== hash(content)) throw new Error('Copy checksum mismatch');
    count++;totalBytes+=content.length;
  }
  console.log(JSON.stringify({verifiedObjects:count,verifiedBytes:totalBytes,bucket}));
  client.destroy();
})().catch(error=>{console.error(error.name,error.message);process.exitCode=1;});
