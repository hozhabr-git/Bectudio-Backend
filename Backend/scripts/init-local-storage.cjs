// Run from Backend with: node scripts/init-local-storage.cjs
require('dotenv').config({ quiet: true });
const { S3Client, HeadBucketCommand, CreateBucketCommand } = require('@aws-sdk/client-s3');

async function main() {
  const endpoint = new URL(process.env.S3_ENDPOINT);
  if (!['localhost', '127.0.0.1', '[::1]'].includes(endpoint.hostname)) {
    throw new Error('This setup script only initializes local object storage.');
  }
  const Bucket = process.env.S3_BUCKET;
  if (!Bucket) throw new Error('S3_BUCKET is required.');
  const client = new S3Client({
    endpoint: endpoint.href,
    region: process.env.S3_REGION || 'us-east-1',
    forcePathStyle: true,
    credentials: {
      accessKeyId: process.env.S3_ACCESS_KEY,
      secretAccessKey: process.env.S3_SECRET_KEY,
    },
  });
  try {
    await client.send(new HeadBucketCommand({ Bucket }));
    console.log('Local storage bucket is ready.');
  } catch (error) {
    if (error.$metadata?.httpStatusCode !== 404) throw error;
    await client.send(new CreateBucketCommand({ Bucket }));
    console.log('Created local storage bucket.');
  } finally {
    client.destroy();
  }
}
main().catch(error => { console.error(error.message); process.exitCode = 1; });
