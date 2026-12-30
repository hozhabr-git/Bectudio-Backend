// Private storage uses the existing Supabase Storage API backed by MinIO.
export const objectStorageEnabled = () => process.env.OBJECT_STORAGE_ENABLED === 'true';
async function request(path: string, init?: RequestInit) {
  const base = process.env.STORAGE_API_URL;
  const key = process.env.STORAGE_SERVICE_KEY;
  if (!base || !key) throw new Error('Private object storage is not configured');
  return fetch(`${base.replace(/\/$/,'')}/${path}`, {
    ...init,
    headers: { apikey:key, Authorization:`Bearer ${key}`, ...init?.headers },
    signal: AbortSignal.timeout(60000),
  });
}
const objectPath = (key: string) => 'brain-canvases/'+key.split('/').map(encodeURIComponent).join('/');
export async function writeCanvasObject(key: string, bytes: Buffer, mimeType: string) {
  const response = await request('object/'+objectPath(key), {method:'POST',headers:{'Content-Type':mimeType,'x-upsert':'false'},body:new Uint8Array(bytes)});
  if (!response.ok) throw new Error('Could not store the canvas file');
}
export async function readCanvasObject(key: string) {
  const response = await request('object/authenticated/'+objectPath(key));
  if (!response.ok) throw new Error('Could not read the canvas file');
  return Buffer.from(await response.arrayBuffer());
}

export async function deleteCanvasObject(key: string) {
  const response = await request('object/brain-canvases', {
    method: 'DELETE', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ prefixes: [key] }),
  });
  if (!response.ok) throw new Error('Could not delete the canvas file');
}
