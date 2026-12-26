export type StoredAsset = {
  path: string;
  mediaType: string;
  bytes: Uint8Array;
};

const packs = new Map<string, Map<string, StoredAsset>>();

function packFor(key: string) {
  const existing = packs.get(key);
  if (existing) return existing;
  const created = new Map<string, StoredAsset>();
  packs.set(key, created);
  return created;
}

export function createAssetPack() {
  const key = crypto.randomUUID();
  packs.set(key, new Map());
  return key;
}

export function writeAsset(key: string, asset: StoredAsset) {
  if (!key) return;
  packFor(key).set(asset.path, asset);
}

export function readAsset(key: string, path: string) {
  return packs.get(key)?.get(path);
}

export function deleteAsset(key: string, path: string) {
  packs.get(key)?.delete(path);
}

function openAssetDb() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("plugin-maker-assets", 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains("packs")) db.createObjectStore("packs");
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function persistAssetPack(id: string, key: string) {
  const pack = packs.get(key);
  if (!id || !pack || pack.size === 0) return;
  const db = await openAssetDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction("packs", "readwrite");
    tx.objectStore("packs").put([...pack.values()], id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

export async function restoreAssetPack(id: string) {
  if (!id || typeof indexedDB === "undefined") return null;
  const db = await openAssetDb();
  const records = await new Promise<StoredAsset[] | undefined>((resolve, reject) => {
    const tx = db.transaction("packs", "readonly");
    const request = tx.objectStore("packs").get(id);
    request.onsuccess = () => resolve(request.result as StoredAsset[] | undefined);
    request.onerror = () => reject(request.error);
  });
  db.close();
  if (!records?.length) return null;
  const key = createAssetPack();
  for (const asset of records) writeAsset(key, asset);
  return {
    key,
    assets: records.map((asset) => ({
      path: asset.path,
      mediaType: asset.mediaType,
      size: asset.bytes.byteLength,
    })),
  };
}
