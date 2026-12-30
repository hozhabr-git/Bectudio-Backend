import { PlatformStorageService } from '../components/platform/storage.service';
const storage = new PlatformStorageService();
export const objectStorageEnabled = () => process.env.OBJECT_STORAGE_ENABLED === 'true';
export async function writeCanvasObject(key: string, bytes: Buffer, mimeType: string) {
  await storage.execute({operation:'upload',bucket:'brain-canvases',path:key,bytes:bytes.toString('base64'),contentType:mimeType,upsert:false});
}
export async function readCanvasObject(key: string) {
  const object = await storage.read('brain-canvases',key);
  return Buffer.from(await object.Body!.transformToByteArray());
}
export async function deleteCanvasObject(key: string) {
  await storage.execute({operation:'remove',bucket:'brain-canvases',paths:[key]});
}
