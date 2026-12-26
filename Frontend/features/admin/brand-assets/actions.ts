"use server";

import { revalidatePath } from "next/cache";

import type { BrandAssetFormState } from "@/features/admin/brand-assets/form-state";
import { parseProductTriggerTerms } from "@/features/brand-assets/selection";
import {
  removeBrandImageAsset,
  uploadBrandImageAsset,
} from "@/features/brand-assets/storage";
import { requirePlatformOwner } from "@/features/auth/queries";
import { createAdminClient } from "@/lib/supabase/admin";
import { logServerError } from "@/lib/logging/server";
import { validateSecureUpload } from "@/lib/security/file-upload";

const adminPath = "/admin/brand-icons";
const maxAssetBytes = 10 * 1024 * 1024;

function error(message: string): BrandAssetFormState {
  return { status: "error", message };
}

function pngFilesFromForm(formData: FormData) {
  return formData
    .getAll("image")
    .filter((item): item is File => item instanceof File && item.size > 0);
}

async function validatePngFiles(
  formData: FormData,
  { required }: { required: boolean },
): Promise<{ files: File[] } | { state: BrandAssetFormState }> {
  const files = pngFilesFromForm(formData);
  if (files.length === 0) {
    return required
      ? { state: error("Select at least one PNG image.") }
      : { files: [] };
  }
  for (const file of files) {
    const validation = await validateSecureUpload({
      file,
      allowedKinds: ["PNG"],
      maxBytes: maxAssetBytes,
    });
    if (!validation.ok) return { state: error(validation.message) };
  }
  return { files };
}

async function validatePng(formData: FormData): Promise<
  | { file: File }
  | { state: BrandAssetFormState }
> {
  const validated = await validatePngFiles(formData, { required: true });
  if ("state" in validated) return validated;
  return { file: validated.files[0] };
}

function assetNameFromFile(file: File, fallback: string) {
  const base = file.name.replace(/\.[^.]+$/, "").trim().slice(0, 120);
  return base || fallback;
}

async function syncBrandPatternPath(brandId: string) {
  const admin = createAdminClient();
  const { data } = await admin
    .from("brand_pattern_assets")
    .select("image_path")
    .eq("brand_id", brandId)
    .eq("is_active", true)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle<{ image_path: string }>();
  const { error: updateError } = await admin
    .from("brands")
    .update({ pattern_path: data?.image_path ?? null })
    .eq("id", brandId);
  if (updateError) throw updateError;
}

export async function createBrandPatternAssetAction(
  _previous: BrandAssetFormState,
  formData: FormData,
): Promise<BrandAssetFormState> {
  await requirePlatformOwner(adminPath);
  const brandId = String(formData.get("brand_id") ?? "").trim();
  const sharedName = String(formData.get("name") ?? "").trim().slice(0, 120);
  const promptHint =
    String(formData.get("prompt_hint") ?? "").trim().slice(0, 500) || null;
  const triggerTerms = parseProductTriggerTerms(
    String(formData.get("trigger_terms") ?? ""),
  );
  if (!brandId) return error("Brand is required.");

  const validated = await validatePngFiles(formData, { required: true });
  if ("state" in validated) return validated.state;

  const admin = createAdminClient();
  const { data: brand, error: brandError } = await admin
    .from("brands")
    .select("id")
    .eq("id", brandId)
    .maybeSingle();
  if (brandError || !brand) return error("Brand could not be loaded.");

  const uploaded: string[] = [];
  try {
    for (const [index, file] of validated.files.entries()) {
      const name =
        validated.files.length === 1
          ? sharedName || assetNameFromFile(file, "pattern")
          : assetNameFromFile(
              file,
              sharedName ? `${sharedName} ${index + 1}` : "pattern",
            );
      const storagePath = `${brandId}/patterns/${crypto.randomUUID()}.png`;
      await uploadBrandImageAsset({ storagePath, file });
      uploaded.push(storagePath);
      const { error: insertError } = await admin.from("brand_pattern_assets").insert({
        brand_id: brandId,
        name,
        image_path: storagePath,
        prompt_hint: promptHint,
        trigger_terms: triggerTerms,
      });
      if (insertError) throw insertError;
    }
    await syncBrandPatternPath(brandId);
  } catch (cause) {
    if (uploaded.length > 0) {
      await admin
        .from("brand_pattern_assets")
        .delete()
        .in("image_path", uploaded)
        .then(() => undefined, () => undefined);
    }
    await Promise.all(
      uploaded.map((storagePath) =>
        removeBrandImageAsset(storagePath).catch(() => undefined),
      ),
    );
    logServerError({
      label: "[brand-assets] pattern upload failed",
      error: cause,
      metadata: { brandId, fileCount: validated.files.length },
    });
    return error("Brand pattern could not be published.");
  }

  revalidatePath(adminPath);
  return {
    status: "success",
    message:
      validated.files.length === 1
        ? "Pattern published."
        : `${validated.files.length} patterns published.`,
  };
}

export async function createBrandProductAssetAction(
  _previous: BrandAssetFormState,
  formData: FormData,
): Promise<BrandAssetFormState> {
  await requirePlatformOwner(adminPath);
  const brandId = String(formData.get("brand_id") ?? "").trim();
  const name = String(formData.get("name") ?? "").trim().slice(0, 120);
  const sku = String(formData.get("sku") ?? "").trim().slice(0, 80) || null;
  const promptHint =
    String(formData.get("prompt_hint") ?? "").trim().slice(0, 500) || null;
  const triggerTerms = parseProductTriggerTerms(
    String(formData.get("trigger_terms") ?? ""),
  );
  if (!brandId || !name) return error("Brand and product name are required.");

  const validated = await validatePng(formData);
  if ("state" in validated) return validated.state;

  const admin = createAdminClient();
  const { data: brand, error: brandError } = await admin
    .from("brands")
    .select("id")
    .eq("id", brandId)
    .maybeSingle();
  if (brandError || !brand) return error("Brand could not be loaded.");

  const storagePath = `${brandId}/products/${crypto.randomUUID()}.png`;
  try {
    await uploadBrandImageAsset({ storagePath, file: validated.file });
    const { error: insertError } = await admin.from("brand_product_assets").insert({
      brand_id: brandId,
      name,
      sku,
      image_path: storagePath,
      prompt_hint: promptHint,
      trigger_terms: triggerTerms,
    });
    if (insertError) throw insertError;
  } catch (cause) {
    await removeBrandImageAsset(storagePath).catch(() => undefined);
    logServerError({
      label: "[brand-assets] product upload failed",
      error: cause,
      metadata: { brandId },
    });
    return error("Product reference could not be created. Check that the SKU is unique.");
  }

  revalidatePath(adminPath);
  return { status: "success", message: "Product reference added." };
}

export async function createBrandCharacterAssetAction(
  _previous: BrandAssetFormState,
  formData: FormData,
): Promise<BrandAssetFormState> {
  await requirePlatformOwner(adminPath);
  const brandId = String(formData.get("brand_id") ?? "").trim();
  const name = String(formData.get("name") ?? "").trim().slice(0, 120);
  const promptHint =
    String(formData.get("prompt_hint") ?? "").trim().slice(0, 500) || null;
  const triggerTerms = parseProductTriggerTerms(
    String(formData.get("trigger_terms") ?? ""),
  );
  if (!brandId || !name) return error("Brand and character name are required.");

  const validated = await validatePng(formData);
  if ("state" in validated) return validated.state;

  const admin = createAdminClient();
  const { data: brand, error: brandError } = await admin
    .from("brands")
    .select("id")
    .eq("id", brandId)
    .maybeSingle();
  if (brandError || !brand) return error("Brand could not be loaded.");

  const storagePath = `${brandId}/characters/${crypto.randomUUID()}.png`;
  try {
    await uploadBrandImageAsset({ storagePath, file: validated.file });
    const { error: insertError } = await admin
      .from("brand_character_assets")
      .insert({
        brand_id: brandId,
        name,
        image_path: storagePath,
        prompt_hint: promptHint,
        trigger_terms: triggerTerms,
      });
    if (insertError) throw insertError;
  } catch (cause) {
    await removeBrandImageAsset(storagePath).catch(() => undefined);
    logServerError({
      label: "[brand-assets] character upload failed",
      error: cause,
      metadata: { brandId },
    });
    return error("Character reference could not be created.");
  }

  revalidatePath(adminPath);
  return { status: "success", message: "Character reference added." };
}

export async function deleteBrandProductAssetAction(
  formData: FormData,
): Promise<void> {
  await requirePlatformOwner(adminPath);
  const assetId = String(formData.get("asset_id") ?? "").trim();
  if (!assetId) return;

  const admin = createAdminClient();
  const { data: asset, error: lookupError } = await admin
    .from("brand_product_assets")
    .select("id, image_path")
    .eq("id", assetId)
    .maybeSingle<{ id: string; image_path: string }>();
  if (lookupError || !asset) return;

  const { error: deleteError } = await admin
    .from("brand_product_assets")
    .delete()
    .eq("id", assetId);
  if (deleteError) throw deleteError;
  await removeBrandImageAsset(asset.image_path).catch(() => undefined);
  revalidatePath(adminPath);
}

export async function setBrandProductAssetActiveAction(
  formData: FormData,
): Promise<void> {
  await requirePlatformOwner(adminPath);
  const assetId = String(formData.get("asset_id") ?? "").trim();
  const isActive = String(formData.get("is_active") ?? "") === "true";
  if (!assetId) return;

  const admin = createAdminClient();
  const { error: updateError } = await admin
    .from("brand_product_assets")
    .update({ is_active: isActive, updated_at: new Date().toISOString() })
    .eq("id", assetId);
  if (updateError) throw updateError;
  revalidatePath(adminPath);
}

export async function deleteBrandCharacterAssetAction(
  formData: FormData,
): Promise<void> {
  await requirePlatformOwner(adminPath);
  const assetId = String(formData.get("asset_id") ?? "").trim();
  if (!assetId) return;

  const admin = createAdminClient();
  const { data: asset, error: lookupError } = await admin
    .from("brand_character_assets")
    .select("id, image_path")
    .eq("id", assetId)
    .maybeSingle<{ id: string; image_path: string }>();
  if (lookupError || !asset) return;

  const { error: deleteError } = await admin
    .from("brand_character_assets")
    .delete()
    .eq("id", assetId);
  if (deleteError) throw deleteError;
  await removeBrandImageAsset(asset.image_path).catch(() => undefined);
  revalidatePath(adminPath);
}

export async function setBrandCharacterAssetActiveAction(
  formData: FormData,
): Promise<void> {
  await requirePlatformOwner(adminPath);
  const assetId = String(formData.get("asset_id") ?? "").trim();
  const isActive = String(formData.get("is_active") ?? "") === "true";
  if (!assetId) return;

  const admin = createAdminClient();
  const { error: updateError } = await admin
    .from("brand_character_assets")
    .update({ is_active: isActive, updated_at: new Date().toISOString() })
    .eq("id", assetId);
  if (updateError) throw updateError;
  revalidatePath(adminPath);
}

export async function updateBrandProductAssetAction(
  _previous: BrandAssetFormState,
  formData: FormData,
): Promise<BrandAssetFormState> {
  await requirePlatformOwner(adminPath);
  const assetId = String(formData.get("asset_id") ?? "").trim();
  const name = String(formData.get("name") ?? "").trim().slice(0, 120);
  const sku = String(formData.get("sku") ?? "").trim().slice(0, 80) || null;
  const promptHint =
    String(formData.get("prompt_hint") ?? "").trim().slice(0, 500) || null;
  const triggerTerms = parseProductTriggerTerms(
    String(formData.get("trigger_terms") ?? ""),
  );
  if (!assetId || !name) return error("Product name is required.");

  const validated = await validatePngFiles(formData, { required: false });
  if ("state" in validated) return validated.state;

  const admin = createAdminClient();
  const { data: asset, error: lookupError } = await admin
    .from("brand_product_assets")
    .select("id, brand_id, image_path")
    .eq("id", assetId)
    .maybeSingle<{ id: string; brand_id: string; image_path: string }>();
  if (lookupError || !asset) return error("Product could not be loaded.");

  let storagePath = asset.image_path;
  try {
    if (validated.files[0]) {
      storagePath = `${asset.brand_id}/products/${crypto.randomUUID()}.png`;
      await uploadBrandImageAsset({ storagePath, file: validated.files[0] });
    }
    const { error: updateError } = await admin
      .from("brand_product_assets")
      .update({
        name,
        sku,
        prompt_hint: promptHint,
        trigger_terms: triggerTerms,
        image_path: storagePath,
        updated_at: new Date().toISOString(),
      })
      .eq("id", assetId);
    if (updateError) throw updateError;
  } catch (cause) {
    if (storagePath !== asset.image_path) {
      await removeBrandImageAsset(storagePath).catch(() => undefined);
    }
    logServerError({
      label: "[brand-assets] product update failed",
      error: cause,
      metadata: { assetId },
    });
    return error("Product could not be updated. Check that the SKU is unique.");
  }

  if (storagePath !== asset.image_path) {
    await removeBrandImageAsset(asset.image_path).catch(() => undefined);
  }
  revalidatePath(adminPath);
  return { status: "success", message: "Product updated." };
}

export async function updateBrandCharacterAssetAction(
  _previous: BrandAssetFormState,
  formData: FormData,
): Promise<BrandAssetFormState> {
  await requirePlatformOwner(adminPath);
  const assetId = String(formData.get("asset_id") ?? "").trim();
  const name = String(formData.get("name") ?? "").trim().slice(0, 120);
  const promptHint =
    String(formData.get("prompt_hint") ?? "").trim().slice(0, 500) || null;
  const triggerTerms = parseProductTriggerTerms(
    String(formData.get("trigger_terms") ?? ""),
  );
  if (!assetId || !name) return error("Character name is required.");

  const validated = await validatePngFiles(formData, { required: false });
  if ("state" in validated) return validated.state;

  const admin = createAdminClient();
  const { data: asset, error: lookupError } = await admin
    .from("brand_character_assets")
    .select("id, brand_id, image_path")
    .eq("id", assetId)
    .maybeSingle<{ id: string; brand_id: string; image_path: string }>();
  if (lookupError || !asset) return error("Character could not be loaded.");

  let storagePath = asset.image_path;
  try {
    if (validated.files[0]) {
      storagePath = `${asset.brand_id}/characters/${crypto.randomUUID()}.png`;
      await uploadBrandImageAsset({ storagePath, file: validated.files[0] });
    }
    const { error: updateError } = await admin
      .from("brand_character_assets")
      .update({
        name,
        prompt_hint: promptHint,
        trigger_terms: triggerTerms,
        image_path: storagePath,
        updated_at: new Date().toISOString(),
      })
      .eq("id", assetId);
    if (updateError) throw updateError;
  } catch (cause) {
    if (storagePath !== asset.image_path) {
      await removeBrandImageAsset(storagePath).catch(() => undefined);
    }
    logServerError({
      label: "[brand-assets] character update failed",
      error: cause,
      metadata: { assetId },
    });
    return error("Character could not be updated.");
  }

  if (storagePath !== asset.image_path) {
    await removeBrandImageAsset(asset.image_path).catch(() => undefined);
  }
  revalidatePath(adminPath);
  return { status: "success", message: "Character updated." };
}

export async function updateBrandPatternAssetAction(
  _previous: BrandAssetFormState,
  formData: FormData,
): Promise<BrandAssetFormState> {
  await requirePlatformOwner(adminPath);
  const assetId = String(formData.get("asset_id") ?? "").trim();
  const name = String(formData.get("name") ?? "").trim().slice(0, 120);
  const promptHint =
    String(formData.get("prompt_hint") ?? "").trim().slice(0, 500) || null;
  const triggerTerms = parseProductTriggerTerms(
    String(formData.get("trigger_terms") ?? ""),
  );
  if (!assetId || !name) return error("Pattern name is required.");

  const validated = await validatePngFiles(formData, { required: false });
  if ("state" in validated) return validated.state;

  const admin = createAdminClient();
  const { data: asset, error: lookupError } = await admin
    .from("brand_pattern_assets")
    .select("id, brand_id, image_path")
    .eq("id", assetId)
    .maybeSingle<{ id: string; brand_id: string; image_path: string }>();
  if (lookupError || !asset) return error("Pattern could not be loaded.");

  let storagePath = asset.image_path;
  try {
    if (validated.files[0]) {
      storagePath = `${asset.brand_id}/patterns/${crypto.randomUUID()}.png`;
      await uploadBrandImageAsset({ storagePath, file: validated.files[0] });
    }
    const { error: updateError } = await admin
      .from("brand_pattern_assets")
      .update({
        name,
        prompt_hint: promptHint,
        trigger_terms: triggerTerms,
        image_path: storagePath,
        updated_at: new Date().toISOString(),
      })
      .eq("id", assetId);
    if (updateError) throw updateError;
    await syncBrandPatternPath(asset.brand_id);
  } catch (cause) {
    if (storagePath !== asset.image_path) {
      await removeBrandImageAsset(storagePath).catch(() => undefined);
    }
    logServerError({
      label: "[brand-assets] pattern update failed",
      error: cause,
      metadata: { assetId },
    });
    return error("Pattern could not be updated.");
  }

  if (storagePath !== asset.image_path) {
    await removeBrandImageAsset(asset.image_path).catch(() => undefined);
  }
  revalidatePath(adminPath);
  return { status: "success", message: "Pattern updated." };
}

export async function deleteBrandPatternAssetAction(
  formData: FormData,
): Promise<void> {
  await requirePlatformOwner(adminPath);
  const assetId = String(formData.get("asset_id") ?? "").trim();
  if (!assetId) return;

  const admin = createAdminClient();
  const { data: asset, error: lookupError } = await admin
    .from("brand_pattern_assets")
    .select("id, brand_id, image_path")
    .eq("id", assetId)
    .maybeSingle<{ id: string; brand_id: string; image_path: string }>();
  if (lookupError || !asset) return;

  const { error: deleteError } = await admin
    .from("brand_pattern_assets")
    .delete()
    .eq("id", assetId);
  if (deleteError) throw deleteError;
  await removeBrandImageAsset(asset.image_path).catch(() => undefined);
  await syncBrandPatternPath(asset.brand_id);
  revalidatePath(adminPath);
}

export async function setBrandPatternAssetActiveAction(
  formData: FormData,
): Promise<void> {
  await requirePlatformOwner(adminPath);
  const assetId = String(formData.get("asset_id") ?? "").trim();
  const isActive = String(formData.get("is_active") ?? "") === "true";
  if (!assetId) return;

  const admin = createAdminClient();
  const { data: asset, error: lookupError } = await admin
    .from("brand_pattern_assets")
    .select("id, brand_id")
    .eq("id", assetId)
    .maybeSingle<{ id: string; brand_id: string }>();
  if (lookupError || !asset) return;

  const { error: updateError } = await admin
    .from("brand_pattern_assets")
    .update({ is_active: isActive, updated_at: new Date().toISOString() })
    .eq("id", assetId);
  if (updateError) throw updateError;
  await syncBrandPatternPath(asset.brand_id);
  revalidatePath(adminPath);
}
