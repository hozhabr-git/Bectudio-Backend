"use server";

import { revalidatePath } from "next/cache";

import { requireCampaignStudioPilotUser } from "@/features/campaign-studio/access";
import { requireEditableCreativeBrief } from "@/features/campaign-studio/creative-ideation/services";
import { createAdminClient } from "@/lib/supabase/admin";
import { isUuid } from "@/lib/utils";

export type CreativeAssetFormState = { status: "idle" | "error" | "success"; message: string };

const ALLOWED = new Set(["image/jpeg", "image/png", "image/webp"]);
const MAX_BYTES = 10 * 1024 * 1024;

function value(formData: FormData, key: string) {
  const raw = formData.get(key);
  return typeof raw === "string" ? raw.trim() : "";
}

export async function uploadCreativeAssetAction(
  _previous: CreativeAssetFormState,
  formData: FormData,
): Promise<CreativeAssetFormState> {
  const campaignId = value(formData, "campaign_id");
  if (!isUuid(campaignId)) return { status: "error", message: "Campaign could not be verified." };
  const { profile } = await requireCampaignStudioPilotUser(`/campaign-studio/${campaignId}/creative-ideation`);
  const editableBrief = await requireEditableCreativeBrief(campaignId);
  const admin = createAdminClient();
  const { count: assetCount, error: countError } = await admin
    .from("campaign_creative_assets")
    .select("id", { count: "exact", head: true })
    .eq("creative_brief_id", editableBrief.brief.id);
  if (countError) return { status: "error", message: "Visual references could not be verified." };
  if ((assetCount ?? 0) >= 6) return { status: "error", message: "You can upload up to 6 visual references." };
  const file = formData.get("file");
  if (!(file instanceof File) || !ALLOWED.has(file.type) || file.size <= 0 || file.size > MAX_BYTES) {
    return { status: "error", message: "Choose a JPG, PNG, or WebP image up to 10 MB." };
  }
  const extension = file.type === "image/jpeg" ? "jpg" : file.type.split("/")[1];
  const storagePath = `${campaignId}/${editableBrief.brief.id}/${crypto.randomUUID()}.${extension}`;
  const bytes = new Uint8Array(await file.arrayBuffer());
  const { error: uploadError } = await admin.storage
    .from("campaign-creative-assets")
    .upload(storagePath, bytes, { contentType: file.type, upsert: false });
  if (uploadError) return { status: "error", message: "The visual reference could not be uploaded." };
  const { error } = await admin.from("campaign_creative_assets").insert({
    creative_brief_id: editableBrief.brief.id,
    storage_path: storagePath,
    original_name: file.name.slice(0, 240),
    mime_type: file.type,
    size_bytes: file.size,
    caption: value(formData, "caption").slice(0, 500) || null,
    alt_text: value(formData, "alt_text").slice(0, 500) || null,
    sort_order: (assetCount ?? 0) + 1,
    uploaded_by: profile.id,
  });
  if (error) {
    await admin.storage.from("campaign-creative-assets").remove([storagePath]);
    return { status: "error", message: "The visual reference could not be saved." };
  }
  revalidatePath(`/campaign-studio/${campaignId}/creative-ideation`);
  return { status: "success", message: "Visual reference added." };
}

export async function removeCreativeAssetAction(input: { campaignId: string; assetId: string }) {
  if (!isUuid(input.campaignId) || !isUuid(input.assetId)) return { ok: false as const };
  await requireCampaignStudioPilotUser(`/campaign-studio/${input.campaignId}/creative-ideation`);
  const editableBrief = await requireEditableCreativeBrief(input.campaignId);
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("campaign_creative_assets")
    .select("storage_path")
    .eq("id", input.assetId)
    .eq("creative_brief_id", editableBrief.brief.id)
    .maybeSingle();
  if (error || !data) return { ok: false as const };
  const { error: storageError } = await admin.storage
    .from("campaign-creative-assets")
    .remove([String((data as { storage_path: string }).storage_path)]);
  if (storageError) return { ok: false as const };
  const { error: deleteError } = await admin
    .from("campaign_creative_assets")
    .delete()
    .eq("id", input.assetId);
  if (deleteError) return { ok: false as const };
  revalidatePath(`/campaign-studio/${input.campaignId}/creative-ideation`);
  return { ok: true as const };
}
