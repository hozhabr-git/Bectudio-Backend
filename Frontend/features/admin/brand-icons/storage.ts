import "server-only";

import { createDataClient } from "@/lib/backend/data";

export const brandIconsBucket = "brand-icons";

export async function uploadBrandIcon({
  storagePath,
  body,
}: {
  storagePath: string;
  body: ArrayBuffer | Uint8Array;
}) {
  const admin = createDataClient();
  const { error } = await admin.storage
    .from(brandIconsBucket)
    .upload(storagePath, body, {
      cacheControl: "31536000",
      contentType: "image/png",
      upsert: true,
    });

  if (error) {
    throw error;
  }
}

export async function removeBrandIcon(storagePath: string) {
  const admin = createDataClient();
  const { error } = await admin.storage
    .from(brandIconsBucket)
    .remove([storagePath]);

  if (error) {
    throw error;
  }
}

export function brandIconPublicUrl(iconPath: string | null) {
  if (!iconPath) return null;
  const admin = createDataClient();
  const { data } = admin.storage.from(brandIconsBucket).getPublicUrl(iconPath);
  return data.publicUrl;
}
