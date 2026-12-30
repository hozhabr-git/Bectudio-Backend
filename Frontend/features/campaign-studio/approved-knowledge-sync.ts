import "server-only";

import { createHash } from "node:crypto";
import { toFile } from "openai";

import { getCurrentApplicableCampaignBrainBuild } from "@/features/campaign-studio/creative-ideation/services";
import { logServerError } from "@/lib/logging/server";
import { getOpenAIClientForCampaign } from "@/lib/openai/client";
import { createAdminClient } from "@/lib/supabase/admin";

export type ApprovedKnowledgeStage = "CREATIVE_STRATEGY" | "VISUAL_DEVELOPMENT" | "CREATIVE_DEVELOPMENT";

type ApprovedKnowledgeIdentity = {
  campaignId: string;
  brainBuildId: string;
  vectorStoreId: string;
  stage: ApprovedKnowledgeStage;
  artifactKey: string;
  keepLedgerId: string;
};

function isAlreadyDeletedProviderError(error: unknown) {
  if (!error || typeof error !== "object") return false;
  const candidate = error as { status?: unknown; code?: unknown };
  return candidate.status === 404 || candidate.code === "404" || candidate.code === "not_found";
}

async function deleteProviderFileIfPresent(input: {
  campaignId: string;
  vectorStoreId: string;
  vectorStoreFileId?: string | null;
  openAIFileId?: string | null;
}) {
  const client = await getOpenAIClientForCampaign(input.campaignId);
  if (input.vectorStoreFileId) {
    try {
      await client.vectorStores.files.delete(input.vectorStoreFileId, {
        vector_store_id: input.vectorStoreId,
      });
    } catch (error) {
      if (!isAlreadyDeletedProviderError(error)) throw error;
    }
  }
  if (input.openAIFileId) {
    try {
      await client.files.delete(input.openAIFileId);
    } catch (error) {
      if (!isAlreadyDeletedProviderError(error)) throw error;
    }
  }
}

export async function supersedeApprovedCampaignKnowledge(
  input: ApprovedKnowledgeIdentity,
) {
  const admin = createAdminClient();
  const { data: superseded, error } = await admin
    .from("campaign_approved_knowledge_artifacts")
    .select("id,openai_file_id,vector_store_file_id")
    .eq("campaign_pilot_id", input.campaignId)
    .eq("brain_build_id", input.brainBuildId)
    .eq("stage_key", input.stage)
    .eq("artifact_key", input.artifactKey)
    .eq("ingestion_status", "READY")
    .neq("id", input.keepLedgerId);
  if (error) throw error;
  for (const old of superseded ?? []) {
    try {
      await deleteProviderFileIfPresent({
        campaignId: input.campaignId,
        vectorStoreId: input.vectorStoreId,
        vectorStoreFileId: old.vector_store_file_id,
        openAIFileId: old.openai_file_id,
      });
      const { error: updateError } = await admin
        .from("campaign_approved_knowledge_artifacts")
        .update({
          ingestion_status: "SUPERSEDED",
          ready_at: null,
          updated_at: new Date().toISOString(),
        })
        .eq("id", old.id);
      if (updateError) throw updateError;
    } catch (cleanupError) {
      logServerError({
        label: "[campaign-studio] Superseded approved knowledge cleanup failed",
        error: cleanupError,
        metadata: {
          campaignId: input.campaignId,
          stage: input.stage,
          artifactKey: input.artifactKey,
          ledgerId: old.id,
        },
      });
      throw cleanupError;
    }
  }
}

function safeSegment(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9_-]+/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "").slice(0, 80) || "approved-output";
}

/**
 * Adds a human-approved stage output to the current Campaign Vector Store.
 * The ledger makes retries idempotent and keeps provider IDs out of client data.
 */
export async function syncApprovedCampaignKnowledge(input: {
  campaignId: string;
  stage: ApprovedKnowledgeStage;
  artifactKey: string;
  artifactVersion: string;
  approvedBy: string;
  content: string;
  artifact?: {
    bytes: Uint8Array;
    filename: string;
    mimeType: string;
  };
  supersedeExisting?: boolean;
}) {
  const content = input.content.trim();
  if (!content) return { status: "SKIPPED" as const };
  const build = await getCurrentApplicableCampaignBrainBuild(input.campaignId);
  if (!build?.vector_store_id) throw new Error("Current Campaign Brain Vector Store is unavailable.");
  const admin = createAdminClient();
  const uploadBytes = input.artifact?.bytes ?? Buffer.from(content, "utf8");
  // Hash the approved semantic content rather than container bytes. DOCX/PDF
  // packages can carry changing metadata, so byte hashing would create a new
  // ledger row and provider file for an otherwise identical retry.
  const contentHash = createHash("sha256").update(content, "utf8").digest("hex");
  const identity = {
    campaign_pilot_id: input.campaignId,
    brain_build_id: build.brain_build_id,
    stage_key: input.stage,
    artifact_key: input.artifactKey,
    content_hash: contentHash,
  };
  const { data: prior } = await admin.from("campaign_approved_knowledge_artifacts")
    .select("id,ingestion_status").match(identity).maybeSingle();
  if (prior?.ingestion_status === "READY") {
    return {
      status: "READY" as const,
      id: prior.id as string,
      contentHash,
      brainBuildId: build.brain_build_id,
      vectorStoreId: build.vector_store_id,
    };
  }

  const now = new Date().toISOString();
  const { data: ledger, error: ledgerError } = await admin.from("campaign_approved_knowledge_artifacts")
    .upsert({ ...identity, artifact_version: input.artifactVersion, approved_by: input.approvedBy, ingestion_status: "UPLOADING", sanitized_error: null, updated_at: now }, { onConflict: "campaign_pilot_id,brain_build_id,stage_key,artifact_key,content_hash" })
    .select("id").single();
  if (ledgerError || !ledger?.id) throw ledgerError ?? new Error("Approved knowledge ledger could not be created.");

  let uploadedFileId: string | null = null;
  try {
    const client = await getOpenAIClientForCampaign(input.campaignId);
    const filename = input.artifact?.filename ?? `${safeSegment(input.stage)}-${safeSegment(input.artifactKey)}-${safeSegment(input.artifactVersion)}.md`;
    const uploaded = await client.files.create({
      file: await toFile(uploadBytes, filename, {
        type: input.artifact?.mimeType ?? "text/markdown",
      }),
      purpose: "assistants",
    });
    uploadedFileId = uploaded.id;
    await admin.from("campaign_approved_knowledge_artifacts").update({ openai_file_id: uploaded.id, ingestion_status: "INDEXING", updated_at: new Date().toISOString() }).eq("id", ledger.id);
    const vectorFile = await client.vectorStores.files.createAndPoll(build.vector_store_id, { file_id: uploaded.id });
    if (vectorFile.status !== "completed") throw new Error("Approved knowledge indexing did not complete.");
    const readyAt = new Date().toISOString();
    await admin.from("campaign_approved_knowledge_artifacts").update({ vector_store_file_id: vectorFile.id, ingestion_status: "READY", sanitized_error: null, ready_at: readyAt, updated_at: readyAt }).eq("id", ledger.id);

    if (input.supersedeExisting !== false) {
      await supersedeApprovedCampaignKnowledge({
        campaignId: input.campaignId,
        brainBuildId: build.brain_build_id,
        vectorStoreId: build.vector_store_id,
        stage: input.stage,
        artifactKey: input.artifactKey,
        keepLedgerId: String(ledger.id),
      });
    }
    return {
      status: "READY" as const,
      id: ledger.id as string,
      contentHash,
      brainBuildId: build.brain_build_id,
      vectorStoreId: build.vector_store_id,
    };
  } catch (error) {
    if (uploadedFileId) {
      try {
        const client = await getOpenAIClientForCampaign(input.campaignId);
        await client.files.delete(uploadedFileId);
      } catch (cleanupError) {
        logServerError({
          label: "[campaign-studio] Failed approved artifact cleanup",
          error: cleanupError,
          metadata: { campaignId: input.campaignId, uploadedFileId },
        });
      }
    }
    await admin.from("campaign_approved_knowledge_artifacts").update({ ingestion_status: "FAILED", sanitized_error: "Approved knowledge indexing needs retry.", ready_at: null, updated_at: new Date().toISOString() }).eq("id", ledger.id);
    logServerError({ label: "[campaign-studio] Approved knowledge sync failed", error, metadata: { campaignId: input.campaignId, stage: input.stage, artifactKey: input.artifactKey, uploadedFileId } });
    throw error;
  }
}
