import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";

export const brandImageAssetsBucket = "brand-image-assets";
export const brandIconsBucket = "brand-icons";

export async function uploadBrandImageAsset({
  storagePath,
  file,
}: {
  storagePath: string;
  file: File;
}) {
  const admin = createAdminClient();
  const { error } = await admin.storage
    .from(brandImageAssetsBucket)
    .upload(storagePath, await file.arrayBuffer(), {
      cacheControl: "3600",
      contentType: "image/png",
      upsert: false,
    });
  if (error) throw error;
}

export async function uploadBrandImageAssetBytes({
  storagePath,
  body,
}: {
  storagePath: string;
  body: ArrayBuffer | Uint8Array;
}) {
  const admin = createAdminClient();
  const { error } = await admin.storage
    .from(brandImageAssetsBucket)
    .upload(storagePath, body, {
      cacheControl: "31536000",
      contentType: "image/png",
      upsert: false,
    });
  if (error) throw error;
}

export async function removeBrandImageAsset(storagePath: string) {
  const admin = createAdminClient();
  const { error } = await admin.storage
    .from(brandImageAssetsBucket)
    .remove([storagePath]);
  if (error) throw error;
}

export async function createBrandImageAssetSignedUrl(
  storagePath: string | null,
): Promise<string | null> {
  if (!storagePath) return null;
  const admin = createAdminClient();
  const { data, error } = await admin.storage
    .from(brandImageAssetsBucket)
    .createSignedUrl(storagePath, 60 * 60);
  if (error) throw error;
  return data.signedUrl;
}

export async function downloadBrandAssetAsBase64({
  bucket,
  storagePath,
}: {
  bucket: typeof brandImageAssetsBucket | typeof brandIconsBucket;
  storagePath: string;
}): Promise<string> {
  const admin = createAdminClient();
  const { data, error } = await admin.storage.from(bucket).download(storagePath);
  if (error || !data) {
    throw error ?? new Error(`Brand image asset is missing: ${storagePath}`);
  }
  return Buffer.from(await data.arrayBuffer()).toString("base64");
}
