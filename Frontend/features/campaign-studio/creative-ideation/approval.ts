"use server";

import { randomUUID } from "node:crypto";

import { revalidatePath } from "next/cache";

import { requireCampaignStudioPilotUser } from "@/features/campaign-studio/access";
import { syncApprovedCampaignKnowledge } from "@/features/campaign-studio/approved-knowledge-sync";
import { createCreativeStrategyDocx } from "@/features/campaign-studio/creative-ideation/docx";
import { createCreativeBriefPdf } from "@/features/campaign-studio/creative-ideation/pdf";
import {
  getCreativeIdeationWorkspaceAfterEditableGate,
  requireEditableCreativeBrief,
} from "@/features/campaign-studio/creative-ideation/services";
import { creativeFoundationSectionDefinitions } from "@/features/campaign-studio/creative-ideation/types";
import { buildStoragePath } from "@/features/documents/schema";
import { createPrivateFileSignedDownloadUrl, removePrivateFile, uploadPrivateFile } from "@/features/documents/storage";
import { logServerError } from "@/lib/logging/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isUuid } from "@/lib/utils";

function cleanFileBase(name: string) {
  const cleaned = name.replace(/[^a-zA-Z0-9\u0600-\u06ff_-]+/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "");
  return cleaned || "campaign";
}

export async function approveCreativeBriefAction(campaignId: string) {
  if (!isUuid(campaignId)) return { ok: false as const, message: "Campaign could not be verified." };
  const path = `/campaign-studio/${campaignId}/creative-ideation`;
  const { profile } = await requireCampaignStudioPilotUser(path);
  await requireEditableCreativeBrief(campaignId);
  const workspace = await getCreativeIdeationWorkspaceAfterEditableGate(campaignId);
  const admin = createAdminClient();
  const approvedSections = creativeFoundationSectionDefinitions.flatMap(({ key, label }) => {
    const direction = workspace.approvedDirectionsBySection[key];
    return direction?.content.trim()
      ? [{ key, label, title: direction.title, content: direction.content.trim() }]
      : [];
  });
  if (approvedSections.length !== creativeFoundationSectionDefinitions.length) {
    return {
      ok: false as const,
      message: "Approve one current direction in every Creative Strategy section first.",
    };
  }

  let pdfBytes: Uint8Array;
  let docxBytes: Uint8Array;
  try {
    const approvedByKey = new Map(approvedSections.map((section) => [section.key, section]));
    pdfBytes = await createCreativeBriefPdf({
      campaignName: workspace.campaign.name,
      sections: workspace.sections.map((section) => ({
        ...section,
        content: approvedByKey.get(section.key)?.content ?? section.content,
      })),
    });
    docxBytes = await createCreativeStrategyDocx({
      campaignName: workspace.campaign.name,
      sections: approvedSections.map(({ label, title, content }) => ({ label, title, content })),
    });
  } catch (error) {
    logServerError({ label: "[creative-ideation] approved artifact generation failed", error, metadata: { campaignId } });
    return { ok: false as const, message: "The approved Creative Strategy files could not be generated." };
  }

  const fileId = randomUUID();
  const fileBase = cleanFileBase(workspace.campaign.name);
  const filename = `${fileBase}-creative-strategy-approved.pdf`;
  const storagePath = buildStoragePath({ brandId: workspace.brand.id, fileId, originalName: filename });
  await uploadPrivateFile({
    storagePath,
    file: new File([Uint8Array.from(pdfBytes).buffer], filename, { type: "application/pdf" }),
    mimeType: "application/pdf",
  });

  const { error } = await admin.rpc("approve_campaign_creative_brief_atomic", {
    p_campaign_pilot_id: campaignId,
    p_creative_brief_id: workspace.brief.id,
    p_approved_by: profile.id,
    p_file_id: fileId,
    p_storage_path: storagePath,
    p_original_name: filename,
    p_size_bytes: pdfBytes.byteLength,
  });
  if (error) {
    await removePrivateFile(storagePath);
    return { ok: false as const, message: error.message || "Creative Brief could not be approved." };
  }

  let knowledgeWarning: string | undefined;
  try {
    await syncApprovedCampaignKnowledge({
      campaignId,
      stage: "CREATIVE_STRATEGY",
      artifactKey: "creative-strategy",
      artifactVersion: workspace.brief.id,
      approvedBy: profile.id,
      content: approvedSections
        .map(({ label, title, content }) => `${label}${title?.trim() ? ` — ${title.trim()}` : ""}:\n${content}`)
        .join("\n\n"),
      artifact: {
        bytes: docxBytes,
        filename: `${fileBase}-creative-strategy-approved.docx`,
        mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      },
    });
  } catch (error) {
    knowledgeWarning = "Creative Strategy was approved, but its Campaign Brain file is still being prepared. Visual Development remains locked until indexing succeeds.";
    logServerError({
      label: "[creative-ideation] Approved Creative Strategy indexing failed",
      error,
      metadata: { campaignId, creativeBriefId: workspace.brief.id },
    });
  }
  revalidatePath(path);
  revalidatePath(`/campaign-studio/${campaignId}`);
  return {
    ok: true as const,
    downloadPath: `/api/campaign-studio/${campaignId}/creative-brief/pdf`,
    ...(knowledgeWarning ? { warning: knowledgeWarning } : {}),
  };
}

export async function getApprovedCreativeBriefDownload(campaignId: string) {
  if (!isUuid(campaignId)) return null;
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("campaign_creative_briefs")
    .select("pdf_file_id")
    .eq("campaign_pilot_id", campaignId)
    .eq("status", "APPROVED")
    .maybeSingle();
  if (error || !data || !(data as { pdf_file_id: string | null }).pdf_file_id) return null;
  const { data: file, error: fileError } = await admin
    .from("files")
    .select("storage_path, original_name")
    .eq("id", (data as { pdf_file_id: string }).pdf_file_id)
    .maybeSingle();
  if (fileError || !file) return null;
  const row = file as { storage_path: string; original_name: string };
  return createPrivateFileSignedDownloadUrl({ storagePath: row.storage_path, downloadName: row.original_name });
}
