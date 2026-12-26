import "server-only";

import { randomUUID } from "node:crypto";

import {
  agentImagesBucket,
  uploadAgentImagePng,
} from "@/features/agents/runs/image-storage";
import { requireCampaignStudioPilotUser } from "@/features/campaign-studio/access";
import {
  assessEvaluator6Gate,
  type CampaignExecutionAssetBrief,
  type Evaluator6RightsStatus,
} from "@/features/campaign-studio/proposal-builder/evaluator-6-contract";
import { resolveEvaluator6KnowledgeScope } from "@/features/campaign-studio/proposal-builder/evaluator-6-scope";
import { validateAndCanonicalizeExecutionAssetUpload } from "@/features/campaign-studio/proposal-builder/execution-asset-upload";
import { DomainError, isDomainError } from "@/lib/errors";
import {
  checkRequestRateLimit,
  RATE_LIMITED_MESSAGE,
} from "@/lib/rate-limit";
import { createAdminClient } from "@/lib/supabase/admin";
import { isUuid } from "@/lib/utils";
import { resolveUserFacingLanguage } from "@/lib/ai/user-facing-language";

const classificationPattern = /^[A-Z][A-Z0-9_]{1,63}$/;

type UploadedExecutionAssetInput = {
  campaignId: string;
  file: File;
  origin?: "UPLOADED" | "GENERATED" | "EDITED";
  parentAssetVersionId?: string | null;
  sourceAssetVersionId?: string | null;
  assetType: string;
  touchpoint: string;
  assetBrief: CampaignExecutionAssetBrief;
  rightsStatus: Evaluator6RightsStatus;
  provenance: Record<string, unknown>;
};

function validText(value: unknown, max: number): value is string {
  return (
    typeof value === "string" &&
    value.trim().length > 0 &&
    value.trim().length <= max
  );
}

function validateBrief(
  brief: CampaignExecutionAssetBrief,
  touchpoint: string,
) {
  return (
    validText(brief.purpose, 2_000) &&
    validText(brief.title, 200) &&
    validText(brief.intended_message, 4_000) &&
    (brief.audience === null || validText(brief.audience, 2_000)) &&
    brief.touchpoint === touchpoint &&
    Array.isArray(brief.constraints) &&
    brief.constraints.length <= 50 &&
    brief.constraints.every((item) => validText(item, 1_000))
  );
}

async function resolveLineage(input: UploadedExecutionAssetInput) {
  const origin = input.origin ?? "UPLOADED";
  if (origin === "EDITED" && !input.parentAssetVersionId) {
    throw new DomainError(
      "EXECUTION_ASSET_INVALID_LINEAGE",
      "An edited execution Asset requires its exact parent version.",
    );
  }
  if (
    (input.parentAssetVersionId && !isUuid(input.parentAssetVersionId)) ||
    (input.sourceAssetVersionId && !isUuid(input.sourceAssetVersionId))
  ) {
    throw new DomainError(
      "EXECUTION_ASSET_INVALID_LINEAGE",
      "Execution Asset lineage could not be verified.",
    );
  }
  if (!input.parentAssetVersionId) {
    if (input.sourceAssetVersionId) {
      const { data: source, error } = await createAdminClient()
        .from("campaign_execution_assets")
        .select("id")
        .eq("id", input.sourceAssetVersionId)
        .eq("campaign_pilot_id", input.campaignId)
        .maybeSingle();
      if (error) throw error;
      if (!source) {
        throw new DomainError(
          "EXECUTION_ASSET_INVALID_LINEAGE",
          "Execution Asset source is unavailable.",
        );
      }
    }
    return { origin, logicalAssetId: randomUUID() };
  }

  const { data: parent, error } = await createAdminClient()
    .from("campaign_execution_assets")
    .select("id,logical_asset_id,lifecycle_state,asset_type,touchpoint")
    .eq("id", input.parentAssetVersionId)
    .eq("campaign_pilot_id", input.campaignId)
    .maybeSingle();
  if (error) throw error;
  if (
    !parent ||
    parent.lifecycle_state !== "DRAFT" ||
    parent.asset_type !== input.assetType ||
    parent.touchpoint !== input.touchpoint
  ) {
    throw new DomainError(
      "EXECUTION_ASSET_INVALID_LINEAGE",
      "Execution Asset parent is unavailable or stale.",
    );
  }
  if (input.sourceAssetVersionId) {
    const { data: source, error: sourceError } = await createAdminClient()
      .from("campaign_execution_assets")
      .select("id")
      .eq("id", input.sourceAssetVersionId)
      .eq("campaign_pilot_id", input.campaignId)
      .maybeSingle();
    if (sourceError) throw sourceError;
    if (!source) {
      throw new DomainError(
        "EXECUTION_ASSET_INVALID_LINEAGE",
        "Execution Asset source is unavailable.",
      );
    }
  }
  return { origin, logicalAssetId: parent.logical_asset_id };
}

export async function registerUploadedCampaignExecutionAsset(
  input: UploadedExecutionAssetInput,
) {
  if (
    !isUuid(input.campaignId) ||
    !classificationPattern.test(input.assetType) ||
    !classificationPattern.test(input.touchpoint) ||
    !validateBrief(input.assetBrief, input.touchpoint) ||
    !input.provenance ||
    typeof input.provenance !== "object" ||
    Array.isArray(input.provenance) ||
    !validText(input.provenance.source_note, 2_000)
  ) {
    throw new DomainError(
      "EXECUTION_ASSET_INVALID_INPUT",
      "Execution Asset details could not be verified.",
    );
  }

  const { profile } = await requireCampaignStudioPilotUser(
    `/campaign-studio/${input.campaignId}/proposal-builder`,
  );
  const rate = await checkRequestRateLimit({
    bucket: "file.upload",
    identifiers: [profile.id, input.campaignId],
    limit: 30,
    windowSeconds: 3_600,
  });
  if (!rate.allowed) {
    throw new DomainError("EXECUTION_ASSET_RATE_LIMITED", RATE_LIMITED_MESSAGE);
  }

  let uploadedStoragePath: string | null = null;
  try {
    const scopeResult = await resolveEvaluator6KnowledgeScope(input.campaignId);
    if (scopeResult.state === "BLOCK") {
      throw new DomainError(scopeResult.code, scopeResult.message);
    }
    const scope = scopeResult.scope;
    const assetGate = assessEvaluator6Gate({
      campaignBrain: "READY",
      foundation: "READY",
      artDirection: "READY",
      keyVisualSelection: "READY",
      moodboard: "READY",
      rules: "READY",
      assetRightsStatus: input.rightsStatus,
      provenanceComplete: true,
      assetLifecycle: "DRAFT",
      dependencySnapshotMatches: true,
    });
    if (assetGate.state === "BLOCK") {
      throw new DomainError(assetGate.code, assetGate.message);
    }

    const lineage = await resolveLineage(input);
    const upload = await validateAndCanonicalizeExecutionAssetUpload(input.file);
    const executionAssetId = randomUUID();
    const visualAssetId = randomUUID();
    const storagePath = `campaigns/${input.campaignId}/execution-assets/${executionAssetId}/${visualAssetId}.png`;
    // A caller with a real source of its own (the model-generation path, for
    // one) states it explicitly; only a bare file upload defaults here.
    const declaredSource =
      typeof input.provenance.source === "string" &&
      input.provenance.source.trim().length > 0
        ? input.provenance.source
        : "user_upload";
    const provenance = {
      ...input.provenance,
      source: declaredSource,
      original_name: upload.original.name,
      original_mime_type: upload.original.mimeType,
      original_byte_size: upload.original.byteSize,
      original_content_hash: upload.original.contentHash,
      canonical_mime_type: "image/png",
    };

    await uploadAgentImagePng({ storagePath, pngBytes: upload.pngBytes });
    uploadedStoragePath = storagePath;
    const { data, error } = await createAdminClient().rpc(
      "create_campaign_execution_asset_version_atomic",
      {
        p_execution_asset_id: executionAssetId,
        p_campaign_pilot_id: input.campaignId,
        p_logical_asset_id: lineage.logicalAssetId,
        p_parent_asset_version_id: input.parentAssetVersionId ?? null,
        p_source_asset_version_id: input.sourceAssetVersionId ?? null,
        p_origin: lineage.origin,
        p_visual_asset_id: visualAssetId,
        p_asset_bucket_id: agentImagesBucket,
        p_asset_storage_path: storagePath,
        p_content_hash: upload.contentHash,
        p_mime_type: "image/png",
        p_byte_size: upload.byteSize,
        p_width: upload.width,
        p_height: upload.height,
        p_rights_status: input.rightsStatus,
        p_provenance: provenance,
        p_asset_type: input.assetType,
        p_touchpoint: input.touchpoint,
        p_asset_brief: input.assetBrief,
        p_brain_build_id: scope.brainBuildId,
        p_campaign_vector_store_id: scope.campaignVectorStoreId,
        p_rule_vector_store_id: scope.ruleVectorStoreId,
        p_brain_input_snapshot: scope.brainInputs,
        p_foundation_snapshot_id: scope.foundation.id,
        p_foundation_snapshot_hash: scope.foundation.snapshotHash,
        p_art_direction_id: scope.artDirection.id,
        p_art_direction_version: scope.artDirection.version,
        p_art_direction_content_hash: scope.artDirection.contentHash,
        p_selected_key_visual_concept_ids: scope.selectedKeyVisuals.map(
          (item) => item.id,
        ),
        p_selected_key_visual_snapshot: scope.selectedKeyVisuals,
        p_moodboard_id: scope.moodboard.id,
        p_moodboard_version: scope.moodboard.version,
        p_moodboard_manifest_hash: scope.moodboard.manifestHash,
        p_moodboard_evaluation_run_id: scope.moodboard.evaluationRunId,
        p_rule_version_id: scope.rules.id,
        p_rule_version: scope.rules.version,
        p_rule_content_hash: scope.rules.contentHash,
        p_dependency_snapshot: scope.dependencySnapshot,
        p_dependency_snapshot_hash: scope.dependencySnapshotHash,
        p_created_by: profile.id,
      },
    );
    if (error || data !== executionAssetId) {
      throw error ?? new Error("Execution Asset persistence did not complete.");
    }
    const outputLanguage = resolveUserFacingLanguage({
      currentRequest: JSON.stringify(input.assetBrief),
      campaignLanguageCode: scope.languageCode,
    });
    const localeUpdate = await createAdminClient()
      .from("campaign_execution_assets")
      .update({ output_locale: outputLanguage.locale, text_direction: outputLanguage.textDirection, locale_source: outputLanguage.source })
      .eq("id", executionAssetId);
    if (localeUpdate.error) throw localeUpdate.error;
    return {
      executionAssetId,
      logicalAssetId: lineage.logicalAssetId,
      visualAssetId,
      contentHash: upload.contentHash,
      origin: lineage.origin,
      lifecycleState: "DRAFT" as const,
      evaluationState: "NOT_EVALUATED" as const,
    };
  } catch (error) {
    if (uploadedStoragePath) {
      await createAdminClient()
        .storage.from(agentImagesBucket)
        .remove([uploadedStoragePath]);
    }
    if (isDomainError(error)) throw error;
    throw new DomainError(
      "EXECUTION_ASSET_PERSISTENCE_FAILED",
      "The execution Asset could not be stored safely.",
    );
  }
}
