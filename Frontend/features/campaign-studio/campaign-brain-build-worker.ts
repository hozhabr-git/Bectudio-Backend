import "server-only";

import { toFile } from "openai";

import { downloadPrivateFile } from "@/features/documents/storage";
import {
  isNonRetryableCampaignBrainBuildError,
  nextCampaignBrainBuildRetry,
} from "@/features/campaign-studio/campaign-brain-build-retry";
import {
  assertCampaignBrainSourceIsolation,
  type CampaignBrainSourceSnapshot,
} from "@/features/campaign-studio/campaign-brain-source-isolation";
import { sanitizeOpenAIError } from "@/features/rag/openai-file-search";
import { getOpenAIClientForCampaign } from "@/lib/openai/client";
import { createAdminClient } from "@/lib/supabase/admin";

type BuildRow = {
  id: string;
  campaign_pilot_id: string;
  build_number: number;
  status: "PENDING" | "BUILDING" | "READY" | "FAILED" | "STALE";
  attempt_count: number;
};

type BuildInputRow = {
  id: string;
  document_type: string;
  file_id: string;
  document_version_id: string;
};

type DocumentVersionRow = {
  id: string;
  document_id: string;
  file_id: string;
};

type CampaignDocumentRow = {
  id: string;
  campaign_pilot_id: string;
  document_type: string;
};

type FileRow = {
  id: string;
  storage_path: string;
  original_name: string;
  mime_type: string | null;
};

export type CampaignBrainBuildResult =
  | { status: "idle" }
  | { status: "ready"; buildId: string; vectorStoreId: string }
  | { status: "failed"; buildId: string };

function now() {
  return new Date().toISOString();
}

async function failBuild(build: BuildRow, error: unknown) {
  const admin = createAdminClient();
  const sanitizedError = sanitizeOpenAIError(error);
  const retryAt = isNonRetryableCampaignBrainBuildError(error)
    ? null
    : nextCampaignBrainBuildRetry(build.attempt_count);
  const status = retryAt ? "PENDING" : "FAILED";
  await Promise.all([
    admin
      .from("campaign_pilot_brain_builds")
      .update({
        status,
        next_attempt_at: retryAt ?? now(),
        lease_expires_at: null,
        sanitized_error: sanitizedError,
        updated_at: now(),
      })
      .eq("id", build.id)
      .eq("status", "BUILDING"),
    admin
      .from("campaign_pilot_brain_build_inputs")
      .update({
        ingestion_status: status === "PENDING" ? "PENDING" : "FAILED",
        sanitized_error: sanitizedError,
        updated_at: now(),
      })
      .eq("brain_build_id", build.id)
      .in("ingestion_status", ["PENDING", "UPLOADING", "INDEXING"]),
  ]);
}

async function claimNextPendingBuild(campaignId?: string): Promise<BuildRow | null> {
  const admin = createAdminClient();
  const { data, error } = await admin.rpc(
    "claim_next_campaign_pilot_brain_build",
    { p_campaign_pilot_id: campaignId ?? null },
  );
  if (error) throw error;
  const row = Array.isArray(data) ? data[0] : data;
  if (!row) return null;
  return {
    id: row.brain_build_id,
    campaign_pilot_id: row.campaign_pilot_id,
    build_number: row.build_number,
    attempt_count: row.attempt_count,
    status: "BUILDING",
  } as BuildRow;
}

/**
 * Builds one queued Campaign Brain. The caller is responsible for authentication;
 * the database update claim keeps concurrent browser/cron requests idempotent.
 */
export async function processPendingCampaignBrainBuild(
  campaignId?: string,
): Promise<CampaignBrainBuildResult> {
  const build = await claimNextPendingBuild(campaignId);
  if (!build) return { status: "idle" };

  let vectorStoreId: string | null = null;
  try {
    const admin = createAdminClient();
    const { data: inputData, error: inputError } = await admin
      .from("campaign_pilot_brain_build_inputs")
      .select("id, document_type, file_id, document_version_id")
      .eq("brain_build_id", build.id)
      .order("document_type");
    if (inputError) throw inputError;
    const inputs = (inputData ?? []) as BuildInputRow[];
    if (inputs.length !== 5) {
      throw new Error("Campaign Brain build does not have five source documents.");
    }

    // This is deliberately before the OpenAI client/vector-store creation. The
    // database trigger prevents bad snapshots; this guard also protects any
    // legacy PENDING build that pre-dates that invariant.
    const { data: versionData, error: versionError } = await admin
      .from("campaign_pilot_document_versions")
      .select("id, document_id, file_id")
      .in("id", inputs.map((input) => input.document_version_id));
    if (versionError) throw versionError;
    const versions = new Map(
      ((versionData ?? []) as DocumentVersionRow[]).map((version) => [version.id, version]),
    );
    const documentIds = Array.from(new Set(Array.from(versions.values()).map((version) => version.document_id)));
    const { data: documentData, error: documentError } = await admin
      .from("campaign_pilot_documents")
      .select("id, campaign_pilot_id, document_type")
      .in("id", documentIds);
    if (documentError) throw documentError;
    const documents = new Map(
      ((documentData ?? []) as CampaignDocumentRow[]).map((document) => [document.id, document]),
    );
    const sourceSnapshot: CampaignBrainSourceSnapshot[] = inputs.map((input) => {
      const version = versions.get(input.document_version_id);
      const document = version ? documents.get(version.document_id) : undefined;
      return {
        documentVersionId: input.document_version_id,
        inputFileId: input.file_id,
        inputDocumentType: input.document_type,
        versionFileId: version?.file_id ?? null,
        documentCampaignId: document?.campaign_pilot_id ?? null,
        documentType: document?.document_type ?? null,
      };
    });
    assertCampaignBrainSourceIsolation(build.campaign_pilot_id, sourceSnapshot);

    const { data: fileData, error: fileError } = await admin
      .from("files")
      .select("id, storage_path, original_name, mime_type")
      .in("id", inputs.map((input) => input.file_id));
    if (fileError) throw fileError;
    const files = new Map(
      ((fileData ?? []) as FileRow[]).map((file) => [file.id, file]),
    );
    if (files.size !== inputs.length) {
      throw new Error("A Campaign Brain source file could not be found.");
    }

    const client = await getOpenAIClientForCampaign(build.campaign_pilot_id);
    const vectorStore = await client.vectorStores.create({
      name: `campaign-${build.campaign_pilot_id}-build-${build.build_number}`,
      description: "Approved Campaign Knowledge for Creative Ideation.",
      metadata: {
        campaign_id: build.campaign_pilot_id,
        campaign_build_id: build.id,
      },
    });
    vectorStoreId = vectorStore.id;

    // Persist provider ownership before uploading inputs. A timed-out worker can
    // then be recovered or cleaned up without leaving an untraceable store.
    const { error: vectorStoreLedgerError } = await admin
      .from("campaign_pilot_brain_builds")
      .update({ vector_store_id: vectorStore.id, updated_at: now() })
      .eq("id", build.id)
      .eq("status", "BUILDING");
    if (vectorStoreLedgerError) throw vectorStoreLedgerError;

    for (const input of inputs) {
      const file = files.get(input.file_id);
      if (!file) throw new Error("A Campaign Brain source file could not be found.");
      const { error: uploadingError } = await admin
        .from("campaign_pilot_brain_build_inputs")
        .update({ ingestion_status: "UPLOADING", updated_at: now() })
        .eq("id", input.id);
      if (uploadingError) throw uploadingError;

      const blob = await downloadPrivateFile(file.storage_path);
      const upload = await toFile(Buffer.from(await blob.arrayBuffer()), file.original_name, {
        type: file.mime_type ?? "application/pdf",
      });
      const openAIFile = await client.files.create({ file: upload, purpose: "assistants" });
      const { error: indexingError } = await admin
        .from("campaign_pilot_brain_build_inputs")
        .update({ openai_file_id: openAIFile.id, ingestion_status: "INDEXING", updated_at: now() })
        .eq("id", input.id);
      if (indexingError) throw indexingError;

      const vectorFile = await client.vectorStores.files.createAndPoll(
        vectorStore.id,
        {
          file_id: openAIFile.id,
          attributes: {
            campaign_id: build.campaign_pilot_id,
            campaign_build_id: build.id,
            document_type: input.document_type,
            file_id: input.file_id,
          },
        },
        { pollIntervalMs: 1500 },
      );
      if (vectorFile.status !== "completed") {
        throw new Error(vectorFile.last_error?.message ?? "Campaign source indexing did not complete.");
      }
      const { error: readyInputError } = await admin
        .from("campaign_pilot_brain_build_inputs")
        .update({
          vector_store_file_id: vectorFile.id,
          ingestion_status: "READY",
          sanitized_error: null,
          updated_at: now(),
        })
        .eq("id", input.id);
      if (readyInputError) throw readyInputError;
    }

    const { data: completedBuild, error: completeError } = await admin
      .from("campaign_pilot_brain_builds")
      .update({
        status: "READY",
        completed_at: now(),
        lease_expires_at: null,
        sanitized_error: null,
        updated_at: now(),
      })
      .eq("id", build.id)
      .eq("status", "BUILDING")
      .select("id")
      .maybeSingle();
    if (completeError) throw completeError;
    if (!completedBuild) return { status: "idle" };
    return { status: "ready", buildId: build.id, vectorStoreId: vectorStore.id };
  } catch (error) {
    if (vectorStoreId) {
      const client = await getOpenAIClientForCampaign(build.campaign_pilot_id).catch(() => null);
      await client?.vectorStores.delete(vectorStoreId).catch(() => undefined);
    }
    await failBuild(build, error);
    return { status: "failed", buildId: build.id };
  }
}
