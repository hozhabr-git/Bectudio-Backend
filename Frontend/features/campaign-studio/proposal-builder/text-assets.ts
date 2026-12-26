import "server-only";

import { createHash, randomUUID } from "node:crypto";

import { requireCampaignStudioPilotUser } from "@/features/campaign-studio/access";
import {
  assessEvaluator6Gate,
  type CampaignExecutionAssetBrief,
  type Evaluator6RightsStatus,
} from "@/features/campaign-studio/proposal-builder/evaluator-6-contract";
import { resolveEvaluator6KnowledgeScope } from "@/features/campaign-studio/proposal-builder/evaluator-6-scope";
import { getCreativeAssetType } from "@/features/campaign-studio/proposal-builder/creative-asset-catalog";
import { DomainError } from "@/lib/errors";
import { checkRequestRateLimit, RATE_LIMITED_MESSAGE } from "@/lib/rate-limit";
import { createAdminClient } from "@/lib/supabase/admin";
import { isUuid } from "@/lib/utils";
import { resolveUserFacingLanguage } from "@/lib/ai/user-facing-language";

const classificationPattern = /^[A-Z][A-Z0-9_]{1,63}$/;
export const maxCreativeTextAssetChars = 40_000;

export type TextCreativeAssetInput = {
  campaignId: string;
  assetType: string;
  touchpoint: string;
  content: string;
  assetBrief: CampaignExecutionAssetBrief;
  rightsStatus: Evaluator6RightsStatus;
  provenance: { source: string; source_note: string } & Record<string, unknown>;
  origin?: "UPLOADED" | "GENERATED" | "EDITED";
  parentAssetVersionId?: string | null;
  sourceAssetVersionId?: string | null;
};

function validText(value: unknown, max: number) {
  return typeof value === "string" && value.trim().length > 0 && value.length <= max;
}

function validateBrief(brief: CampaignExecutionAssetBrief, touchpoint: string) {
  return (
    Boolean(brief) &&
    typeof brief === "object" &&
    validText(brief.purpose, 2_000) &&
    validText(brief.intended_message, 2_000) &&
    brief.touchpoint === touchpoint &&
    (brief.audience === null || validText(brief.audience, 2_000)) &&
    Array.isArray(brief.constraints)
  );
}

/**
 * Resolves the version chain for a text Asset. A new Asset starts its own
 * chain; an edit continues its parent's, so history stays traceable.
 */
async function resolveLineage(input: TextCreativeAssetInput) {
  const origin = input.origin ?? "UPLOADED";
  if (origin === "EDITED" && !input.parentAssetVersionId) {
    throw new DomainError(
      "CREATIVE_ASSET_INVALID_LINEAGE",
      "An edited Creative Asset requires its exact parent version.",
    );
  }
  if (
    (input.parentAssetVersionId && !isUuid(input.parentAssetVersionId)) ||
    (input.sourceAssetVersionId && !isUuid(input.sourceAssetVersionId))
  ) {
    throw new DomainError(
      "CREATIVE_ASSET_INVALID_LINEAGE",
      "Creative Asset lineage could not be verified.",
    );
  }
  if (!input.parentAssetVersionId) {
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
      "CREATIVE_ASSET_INVALID_LINEAGE",
      "Creative Asset parent is unavailable or stale.",
    );
  }
  return { origin, logicalAssetId: parent.logical_asset_id as string };
}

/**
 * Writes a text Creative Asset version through the same dependency gate,
 * snapshotting and immutability rules that image Assets go through.
 */
export async function registerCampaignTextCreativeAsset(
  input: TextCreativeAssetInput,
) {
  if (
    !isUuid(input.campaignId) ||
    !classificationPattern.test(input.assetType) ||
    !classificationPattern.test(input.touchpoint) ||
    !validText(input.content, maxCreativeTextAssetChars) ||
    !validateBrief(input.assetBrief, input.touchpoint) ||
    !input.provenance ||
    typeof input.provenance !== "object" ||
    Array.isArray(input.provenance) ||
    !validText(input.provenance.source, 200) ||
    !validText(input.provenance.source_note, 2_000)
  ) {
    throw new DomainError(
      "CREATIVE_ASSET_INVALID_INPUT",
      "Creative Asset details could not be verified.",
    );
  }

  const assetType = await getCreativeAssetType(input.assetType);
  if (!assetType || assetType.kind !== "TEXT") {
    throw new DomainError(
      "CREATIVE_ASSET_INVALID_TYPE",
      "This Creative Asset type does not accept written content.",
    );
  }

  const { profile } = await requireCampaignStudioPilotUser(
    `/campaign-studio/${input.campaignId}/proposal-builder`,
  );
  const rate = await checkRequestRateLimit({
    bucket: "proposal.asset.write",
    identifiers: [profile.id, input.campaignId],
    limit: 60,
    windowSeconds: 3_600,
  });
  if (!rate.allowed) {
    throw new DomainError("CREATIVE_ASSET_RATE_LIMITED", RATE_LIMITED_MESSAGE);
  }

  const scopeResult = await resolveEvaluator6KnowledgeScope(input.campaignId);
  if (scopeResult.state === "BLOCK") {
    throw new DomainError(scopeResult.code, scopeResult.message);
  }
  const scope = scopeResult.scope;

  const gate = assessEvaluator6Gate({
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
  if (gate.state === "BLOCK") {
    throw new DomainError(gate.code, gate.message);
  }

  const body = input.content.trim();
  const contentHash = createHash("sha256").update(body, "utf8").digest("hex");
  const lineage = await resolveLineage(input);
  const executionAssetId = randomUUID();

  const { data, error } = await createAdminClient().rpc(
    "create_campaign_execution_text_asset_atomic",
    {
      p_execution_asset_id: executionAssetId,
      p_campaign_pilot_id: input.campaignId,
      p_logical_asset_id: lineage.logicalAssetId,
      p_parent_asset_version_id: input.parentAssetVersionId ?? null,
      p_source_asset_version_id: input.sourceAssetVersionId ?? null,
      p_origin: lineage.origin,
      p_content_text: body,
      p_content_hash: contentHash,
      p_rights_status: input.rightsStatus,
      p_provenance: input.provenance,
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
    throw error ?? new Error("Creative Asset persistence did not complete.");
  }
  const outputLanguage = resolveUserFacingLanguage({
    currentRequest: body,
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
    contentHash,
    origin: lineage.origin,
    lifecycleState: "DRAFT" as const,
    evaluationState: "NOT_EVALUATED" as const,
  };
}

/** Hands the selected current Creative Asset to the Proposal Builder. */
export async function finalizeCampaignCreativeAsset(input: {
  campaignId: string;
  executionAssetId: string;
}) {
  if (!isUuid(input.campaignId) || !isUuid(input.executionAssetId)) {
    throw new DomainError(
      "CREATIVE_ASSET_INVALID_INPUT",
      "Creative Asset could not be verified.",
    );
  }
  const { profile } = await requireCampaignStudioPilotUser(
    `/campaign-studio/${input.campaignId}/proposal-builder`,
  );
  const { error } = await createAdminClient().rpc(
    "finalize_campaign_execution_asset_atomic",
    {
      p_campaign_pilot_id: input.campaignId,
      p_execution_asset_id: input.executionAssetId,
      p_finalized_by: profile.id,
    },
  );
  if (error) {
    throw new DomainError(
      "CREATIVE_ASSET_FINALIZE_REJECTED",
      "Use the latest Asset version and make sure another version has not already been sent.",
    );
  }
  return { executionAssetId: input.executionAssetId };
}
