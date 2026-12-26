"use server";

import { revalidatePath } from "next/cache";
import sharp from "sharp";

import { requirePlatformOwner } from "@/features/auth/queries";
import { createAdminClient } from "@/lib/supabase/admin";
import type { BrandIconUploadFormState } from "@/features/admin/brand-icons/form-state";
import {
  removeBrandIcon,
  uploadBrandIcon,
} from "@/features/admin/brand-icons/storage";
import { logServerError } from "@/lib/logging/server";
import { validateSecureUpload } from "@/lib/security/file-upload";
import {
  removeBrandImageAsset,
  uploadBrandImageAssetBytes,
} from "@/features/brand-assets/storage";

const maxLogoBytes = 12 * 1024 * 1024;
const optimizedLogoEdge = 256;

export async function uploadBrandIconAction(
  _prev: BrandIconUploadFormState,
  formData: FormData,
): Promise<BrandIconUploadFormState> {
  await requirePlatformOwner("/admin/brand-icons");

  const brandId = String(formData.get("brand_id") ?? "").trim();
  const file = formData.get("icon");

  if (!brandId) {
    return { status: "error", message: "Brand is required." };
  }
  if (!(file instanceof File) || file.size === 0) {
    return { status: "error", message: "Select a PNG file to upload." };
  }
  if (file.type !== "image/png") {
    return { status: "error", message: "Only PNG files are supported." };
  }
  if (file.size > maxLogoBytes) {
    return { status: "error", message: "Logo must be 12 MB or smaller." };
  }
  const validation = await validateSecureUpload({
    file,
    allowedKinds: ["PNG"],
    maxBytes: maxLogoBytes,
  });
  if (!validation.ok) {
    return { status: "error", message: validation.message };
  }

  const admin = createAdminClient();
  const { data: brandRow, error: brandError } = await admin
    .from("brands")
    .select("id, icon_path, logo_source_path")
    .eq("id", brandId)
    .maybeSingle();

  if (brandError) {
    logServerError({
      label: "[brand-icons] brand lookup failed",
      error: brandError,
      metadata: { brandId },
    });
    return { status: "error", message: "Brand could not be loaded." };
  }
  if (!brandRow) {
    return { status: "error", message: "Brand not found." };
  }

  const uploadId = crypto.randomUUID();
  const sourcePath = `${brandId}/logos/${uploadId}.png`;
  const optimizedPath = `${brandId}/${uploadId}.png`;

  try {
    const source = Buffer.from(await file.arrayBuffer());
    const optimized = await sharp(source, { limitInputPixels: 40_000_000 })
      .rotate()
      .resize({
        width: optimizedLogoEdge,
        height: optimizedLogoEdge,
        fit: "inside",
        withoutEnlargement: true,
      })
      .png({ compressionLevel: 9, adaptiveFiltering: true })
      .toBuffer();

    await uploadBrandImageAssetBytes({ storagePath: sourcePath, body: source });
    await uploadBrandIcon({ storagePath: optimizedPath, body: optimized });
  } catch (error) {
    await Promise.allSettled([
      removeBrandImageAsset(sourcePath),
      removeBrandIcon(optimizedPath),
    ]);
    logServerError({
      label: "[brand-icons] upload failed",
      error,
      metadata: { brandId },
    });
    return {
      status: "error",
      message: "Icon upload failed.",
    };
  }

  const { error: updateError } = await admin
    .from("brands")
    .update({ icon_path: optimizedPath, logo_source_path: sourcePath })
    .eq("id", brandId)
    .select("id")
    .single();

  if (updateError) {
    await Promise.allSettled([
      removeBrandIcon(optimizedPath),
      removeBrandImageAsset(sourcePath),
    ]);
    logServerError({
      label: "[brand-icons] brand update failed",
      error: updateError,
      metadata: { brandId },
    });
    return { status: "error", message: "Brand icon could not be updated." };
  }

  const previous = brandRow as {
    icon_path: string | null;
    logo_source_path: string | null;
  };
  await Promise.allSettled([
    previous.icon_path && previous.icon_path !== optimizedPath
      ? removeBrandIcon(previous.icon_path)
      : Promise.resolve(),
    previous.logo_source_path && previous.logo_source_path !== sourcePath
      ? removeBrandImageAsset(previous.logo_source_path)
      : Promise.resolve(),
  ]);

  revalidatePath("/admin/brand-icons");
  revalidatePath("/home");

  return {
    status: "success",
    message: "Logo saved. A lightweight navigation copy was created automatically.",
  };
}
