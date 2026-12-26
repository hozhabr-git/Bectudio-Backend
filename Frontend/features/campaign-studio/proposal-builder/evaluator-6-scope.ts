import "server-only";

import { createHash } from "node:crypto";
import { cache } from "react";

import {
  assessEvaluator6Gate,
  type Evaluator6EvidenceRef,
  type Evaluator6GateInput,
  type Evaluator6GateResult,
} from "@/features/campaign-studio/proposal-builder/evaluator-6-contract";
import {
  evaluator6PromptVersion,
  hasApprovedEvaluator6RuleManifest,
} from "@/features/campaign-studio/proposal-builder/evaluator-6-rule-manifest";
import { resolveEvaluator6VectorStores } from "@/features/campaign-studio/proposal-builder/evaluator-6-vector-stores";
import { getCurrentApplicableCampaignBrainBuild } from "@/features/campaign-studio/creative-ideation/services";
import { creativeFoundationSectionDefinitions } from "@/features/campaign-studio/creative-ideation/types";
import { createAdminClient } from "@/lib/supabase/admin";
import { loadReadyVisualDevelopmentKnowledge } from "@/features/campaign-studio/visual-development/approved-knowledge";

const requiredBrainDocumentTypes = [
  "CLIENT_BRIEF",
  "RESEARCH_REPORT",
  "STRATEGIC_DIAGNOSIS",
  "CAMPAIGN_STRATEGY",
  "MEDIA_PLAN",
] as const;

const acceptableRights = new Set([
  "OWNED",
  "LICENSED",
  "CLEARED",
  "PROVIDER_TERMS",
]);

type JsonObject = Record<string, unknown>;

export type Evaluator6BrainInput = {
  documentType: string;
  documentVersionId: string;
  fileId: string;
  openaiFileId: string;
  vectorStoreFileId: string;
};

export type Evaluator6FoundationSection = {
  key: string;
  title: string | null;
  content: string;
  contentHash: string;
};

export type Evaluator6SelectedKeyVisual = {
  id: string;
  version: number;
  selectionVersion: number;
  title: string;
  visualBrief: JsonObject;
  visionManifest: JsonObject;
  manifestHash: string;
  assetId: string;
  rightsStatus: string;
  provenance: JsonObject;
};

export type Evaluator6DependencySnapshot = {
  contractVersion: "campaign-execution-asset-v1";
  campaignBrain: {
    buildId: string;
    vectorStoreId: string;
    inputs: Evaluator6BrainInput[];
  };
  creativeFoundation: {
    snapshotId: string;
    version: number;
    snapshotHash: string;
    sections: Array<{ key: string; contentHash: string }>;
  };
  artDirection: { id: string; version: number; contentHash: string };
  selectedKeyVisuals: Array<{
    id: string;
    version: number;
    selectionVersion: number;
    manifestHash: string;
    assetId: string;
  }>;
  moodboard: {
    id: string;
    version: number;
    manifestHash: string;
    evaluationRunId: string;
  };
  approvedVisualKnowledge: {
    id: string;
    openaiFileId: string;
    vectorStoreFileId: string;
  };
  evaluator6Rules: {
    id: string;
    version: string;
    contentHash: string;
    vectorStoreId: string;
  };
};

export type Evaluator6KnowledgeScope = {
  campaignId: string;
  brandId: string;
  languageCode: string | null;
  brainBuildId: string;
  campaignVectorStoreId: string;
  ruleVectorStoreId: string;
  vectorStoreIds: [string, string];
  brainInputs: Evaluator6BrainInput[];
  foundation: {
    id: string;
    version: number;
    snapshotHash: string;
    sections: Evaluator6FoundationSection[];
  };
  artDirection: {
    id: string;
    version: number;
    contentHash: string;
    content: JsonObject;
  };
  selectedKeyVisuals: Evaluator6SelectedKeyVisual[];
  moodboard: {
    id: string;
    version: number;
    manifestHash: string;
    visualRationale: string;
    boardManifest: JsonObject;
    evaluationRunId: string;
    evaluationState: "ALIGNED" | "NEEDS_ATTENTION";
    evaluationFindings: JsonObject[];
    items: JsonObject[];
  };
  rules: {
    id: string;
    version: string;
    content: string;
    contentHash: string;
    sourceManifest: JsonObject;
  };
  dependencySnapshot: Evaluator6DependencySnapshot;
  dependencySnapshotHash: string;
  upstreamEvidenceRefs: Evaluator6EvidenceRef[];
};

export type Evaluator6ScopeResult =
  | { state: "READY"; scope: Evaluator6KnowledgeScope }
  | Extract<Evaluator6GateResult, { state: "BLOCK" }>;

const readyGate: Evaluator6GateInput = {
  campaignBrain: "READY",
  foundation: "READY",
  artDirection: "READY",
  keyVisualSelection: "READY",
  moodboard: "READY",
  rules: "READY",
  assetRightsStatus: "OWNED",
  provenanceComplete: true,
  assetLifecycle: "DRAFT",
  dependencySnapshotMatches: true,
};

function upstreamBlock(
  patch: Partial<Evaluator6GateInput>,
): Extract<Evaluator6GateResult, { state: "BLOCK" }> {
  const result = assessEvaluator6Gate({ ...readyGate, ...patch });
  if (result.state !== "BLOCK") {
    throw new Error("Campaign Brain gate did not produce the expected BLOCK state.");
  }
  return result;
}

function isObject(value: unknown): value is JsonObject {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function hasProvenance(value: unknown) {
  return isObject(value) && Object.keys(value).length > 0;
}

function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map(canonicalJson).join(",")}]`;
  }
  const object = value as JsonObject;
  return `{${Object.keys(object)
    .sort()
    .map((key) => `${JSON.stringify(key)}:${canonicalJson(object[key])}`)
    .join(",")}}`;
}

export function hashEvaluator6DependencySnapshot(value: unknown) {
  return createHash("sha256").update(canonicalJson(value)).digest("hex");
}

function sameIds(left: string[], right: string[]) {
  return (
    left.length === right.length &&
    [...left].sort().every((value, index) => value === [...right].sort()[index])
  );
}

function upstreamRef(id: string, filename: string): Evaluator6EvidenceRef {
  return { id, kind: "UPSTREAM", filename, score: null };
}

async function resolveEvaluator6KnowledgeScopeUncached(
  campaignId: string,
): Promise<Evaluator6ScopeResult> {
  const admin = createAdminClient();
  const applicable = await getCurrentApplicableCampaignBrainBuild(campaignId);
  if (!applicable) {
    const { data: latestBrain, error } = await admin
      .from("campaign_pilot_brain_builds")
      .select("id,status")
      .eq("campaign_pilot_id", campaignId)
      .order("build_number", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error) throw error;
    return upstreamBlock({
      campaignBrain: latestBrain?.status === "READY" ? "INCOMPLETE" : "MISSING",
    });
  }

  const { data: campaign, error: campaignError } = await admin
    .from("campaign_pilots")
    .select("id,brand_id")
    .eq("id", campaignId)
    .maybeSingle();
  if (campaignError) throw campaignError;
  if (!campaign) return upstreamBlock({ campaignBrain: "MISSING" });

  const { data: brainInputRows, error: brainInputError } = await admin
    .from("campaign_pilot_brain_build_inputs")
    .select(
      "document_type,document_version_id,file_id,openai_file_id,vector_store_file_id,ingestion_status",
    )
    .eq("brain_build_id", applicable.brain_build_id)
    .order("document_type");
  if (brainInputError) throw brainInputError;
  const brainInputs: Evaluator6BrainInput[] = (brainInputRows ?? []).flatMap(
    (row) =>
      row.ingestion_status === "READY" &&
      typeof row.openai_file_id === "string" &&
      row.openai_file_id.trim() &&
      typeof row.vector_store_file_id === "string" &&
      row.vector_store_file_id.trim()
        ? [
            {
              documentType: row.document_type,
              documentVersionId: row.document_version_id,
              fileId: row.file_id,
              openaiFileId: row.openai_file_id,
              vectorStoreFileId: row.vector_store_file_id,
            },
          ]
        : [],
  );
  if (
    brainInputs.length !== requiredBrainDocumentTypes.length ||
    requiredBrainDocumentTypes.some(
      (type) => !brainInputs.some((input) => input.documentType === type),
    )
  ) {
    return upstreamBlock({ campaignBrain: "INCOMPLETE" });
  }
  brainInputs.sort(
    (left, right) =>
      requiredBrainDocumentTypes.indexOf(
        left.documentType as (typeof requiredBrainDocumentTypes)[number],
      ) -
      requiredBrainDocumentTypes.indexOf(
        right.documentType as (typeof requiredBrainDocumentTypes)[number],
      ),
  );

  const { data: foundation, error: foundationError } = await admin
    .from("campaign_creative_foundation_snapshots")
    .select(
      "id,version_number,status,brain_build_id,brain_vector_store_id,snapshot_hash,creative_brief_id",
    )
    .eq("campaign_pilot_id", campaignId)
    .order("version_number", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (foundationError) throw foundationError;
  if (!foundation) return upstreamBlock({ foundation: "MISSING" });
  if (
    foundation.status !== "READY" ||
    foundation.brain_build_id !== applicable.brain_build_id ||
    foundation.brain_vector_store_id !== applicable.vector_store_id
  ) {
    return upstreamBlock({ foundation: "STALE" });
  }

  const { data: foundationRows, error: foundationItemError } = await admin
    .from("campaign_creative_foundation_snapshot_items")
    .select("section_key,title_snapshot,content_snapshot,content_hash")
    .eq("foundation_snapshot_id", foundation.id);
  if (foundationItemError) throw foundationItemError;
  const foundationByKey = new Map(
    (foundationRows ?? []).map((row) => [row.section_key, row]),
  );
  if (
    foundationByKey.size !== creativeFoundationSectionDefinitions.length ||
    creativeFoundationSectionDefinitions.some(
      ({ key }) => !foundationByKey.has(key),
    )
  ) {
    return upstreamBlock({ foundation: "INCOMPLETE" });
  }
  const foundationSections: Evaluator6FoundationSection[] =
    creativeFoundationSectionDefinitions.map(({ key }) => {
      const row = foundationByKey.get(key)!;
      return {
        key,
        title: row.title_snapshot,
        content: row.content_snapshot,
        contentHash: row.content_hash,
      };
    });

  const { data: creativeBrief, error: creativeBriefError } =
    foundation.creative_brief_id
      ? await admin
          .from("campaign_creative_briefs")
          .select("language_code")
          .eq("id", foundation.creative_brief_id)
          .maybeSingle()
      : { data: null, error: null };
  if (creativeBriefError) throw creativeBriefError;

  const { data: artRows, error: artError } = await admin
    .from("campaign_art_directions")
    .select(
      "id,version,status,brain_build_id,campaign_vector_store_id,foundation_snapshot_id,foundation_snapshot_hash,content_hash,content",
    )
    .eq("campaign_pilot_id", campaignId)
    .order("version", { ascending: false });
  if (artError) throw artError;
  if (!artRows?.length) return upstreamBlock({ artDirection: "MISSING" });
  const art = artRows.find(
    (row) =>
      row.status === "READY_FOR_KEY_VISUALS" &&
      row.brain_build_id === applicable.brain_build_id &&
      row.campaign_vector_store_id === applicable.vector_store_id &&
      row.foundation_snapshot_id === foundation.id &&
      row.foundation_snapshot_hash === foundation.snapshot_hash,
  );
  if (!art) {
    return upstreamBlock({
      artDirection: artRows.some((row) => row.status === "STALE")
        ? "STALE"
        : "NOT_READY",
    });
  }

  const { data: selectedRows, error: selectedError } = await admin
    .from("campaign_key_visual_concepts")
    .select(
      "id,version,selection_version,title,visual_brief,vision_manifest,manifest_hash,asset_id,rights_status,provenance,status,selected_for_moodboard,selected_by,selected_at,art_direction_id,foundation_snapshot_id",
    )
    .eq("campaign_pilot_id", campaignId)
    .eq("art_direction_id", art.id)
    .eq("foundation_snapshot_id", foundation.id)
    .eq("selected_for_moodboard", true)
    .order("id");
  if (selectedError) throw selectedError;
  if (!selectedRows?.length) {
    return upstreamBlock({ keyVisualSelection: "MISSING" });
  }
  if (
    selectedRows.some(
      (row) =>
        row.status !== "ACTIVE" ||
        row.art_direction_id !== art.id ||
        row.foundation_snapshot_id !== foundation.id ||
        !row.selected_by ||
        !row.selected_at ||
        row.selection_version <= 0,
    )
  ) {
    return upstreamBlock({ keyVisualSelection: "STALE" });
  }
  if (
    selectedRows.some(
      (row) =>
        !acceptableRights.has(row.rights_status) ||
        !hasProvenance(row.provenance) ||
        !isObject(row.vision_manifest) ||
        !isObject(row.visual_brief),
    )
  ) {
    return upstreamBlock({ keyVisualSelection: "INVALID_RIGHTS" });
  }

  const selectedAssetIds = selectedRows.map((row) => row.asset_id);
  const { data: selectedAssets, error: selectedAssetError } = await admin
    .from("campaign_visual_assets")
    .select("id,rights_status,provenance,mime_type,sha256")
    .eq("campaign_pilot_id", campaignId)
    .in("id", selectedAssetIds);
  if (selectedAssetError) throw selectedAssetError;
  if (
    selectedAssets?.length !== selectedAssetIds.length ||
    selectedAssets.some(
      (asset) =>
        asset.mime_type !== "image/png" ||
        !acceptableRights.has(asset.rights_status) ||
        !hasProvenance(asset.provenance),
    )
  ) {
    return upstreamBlock({ keyVisualSelection: "INVALID_RIGHTS" });
  }
  const selectedKeyVisuals: Evaluator6SelectedKeyVisual[] = selectedRows.map(
    (row) => ({
      id: row.id,
      version: row.version,
      selectionVersion: row.selection_version,
      title: row.title,
      visualBrief: row.visual_brief as JsonObject,
      visionManifest: row.vision_manifest as JsonObject,
      manifestHash: row.manifest_hash,
      assetId: row.asset_id,
      rightsStatus: row.rights_status,
      provenance: row.provenance as JsonObject,
    }),
  );
  const selectedIds = selectedKeyVisuals.map((item) => item.id);

  const { data: moodboardRows, error: moodboardError } = await admin
    .from("campaign_key_visual_moodboards")
    .select(
      "id,version,status,brain_build_id,campaign_vector_store_id,foundation_snapshot_id,foundation_snapshot_hash,art_direction_id,art_direction_version,art_direction_content_hash,selected_key_visual_concept_ids,selected_key_visual_selection_versions,visual_rationale,board_manifest,manifest_hash,evaluation_state,rights_status,ready_by,ready_at",
    )
    .eq("campaign_pilot_id", campaignId)
    .order("version", { ascending: false });
  if (moodboardError) throw moodboardError;
  if (!moodboardRows?.length) {
    return upstreamBlock({ moodboard: "MISSING" });
  }
  const moodboard = moodboardRows.find(
    (row) =>
      row.status === "READY_FOR_PROPOSAL" &&
      row.brain_build_id === applicable.brain_build_id &&
      row.campaign_vector_store_id === applicable.vector_store_id &&
      row.foundation_snapshot_id === foundation.id &&
      row.foundation_snapshot_hash === foundation.snapshot_hash &&
      row.art_direction_id === art.id &&
      row.art_direction_version === art.version &&
      row.art_direction_content_hash === art.content_hash &&
      sameIds(row.selected_key_visual_concept_ids, selectedIds) &&
      selectedKeyVisuals.every(
        (item) =>
          row.selected_key_visual_selection_versions?.[item.id] ===
          item.selectionVersion,
      ),
  );
  if (!moodboard) {
    return upstreamBlock({
      moodboard: moodboardRows.some((row) => row.status === "STALE")
        ? "STALE"
        : "NOT_CONFIRMED",
    });
  }
  if (
    !moodboard.ready_by ||
    !moodboard.ready_at ||
    moodboard.rights_status !== "ACCEPTABLE" ||
    !["ALIGNED", "NEEDS_ATTENTION"].includes(moodboard.evaluation_state)
  ) {
    return upstreamBlock({ moodboard: "NOT_CONFIRMED" });
  }

  const { data: moodboardRun, error: moodboardRunError } = await admin
    .from("campaign_key_visual_moodboard_runs")
    .select(
      "id,evidence_refs,brain_build_id,campaign_vector_store_id,foundation_snapshot_id,art_direction_id,selected_key_visual_concept_ids",
    )
    .eq("campaign_pilot_id", campaignId)
    .eq("moodboard_id", moodboard.id)
    .eq("agent_kind", "VISION_EVALUATOR")
    .eq("status", "COMPLETED")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (moodboardRunError) throw moodboardRunError;
  if (!moodboardRun) {
    return upstreamBlock({ moodboard: "NOT_CONFIRMED" });
  }
  if (
    moodboardRun.brain_build_id !== applicable.brain_build_id ||
    moodboardRun.campaign_vector_store_id !== applicable.vector_store_id ||
    moodboardRun.foundation_snapshot_id !== foundation.id ||
    moodboardRun.art_direction_id !== art.id ||
    !sameIds(moodboardRun.selected_key_visual_concept_ids, selectedIds)
  ) {
    return upstreamBlock({ moodboard: "STALE" });
  }

  const [moodboardEvaluationResult, moodboardItemsResult] = await Promise.all([
    admin
      .from("campaign_key_visual_moodboard_evaluations")
      .select(
        "id,scope,moodboard_item_id,criterion,status,evidence,impact,explanation",
      )
      .eq("moodboard_id", moodboard.id)
      .eq("moodboard_run_id", moodboardRun.id),
    admin
      .from("campaign_key_visual_moodboard_items")
      .select(
        "id,source_kind,source_key_visual_concept_id,source_key_visual_concept_version,asset_id,group_key,position,caption,visual_rationale,item_manifest",
      )
      .eq("campaign_pilot_id", campaignId)
      .eq("moodboard_id", moodboard.id)
      .order("position"),
  ]);
  if (moodboardEvaluationResult.error) throw moodboardEvaluationResult.error;
  if (moodboardItemsResult.error) throw moodboardItemsResult.error;
  if (
    !moodboardEvaluationResult.data?.length ||
    !moodboardItemsResult.data?.length
  ) {
    return upstreamBlock({ moodboard: "NOT_CONFIRMED" });
  }

  const approvedVisualKnowledgeSet = await loadReadyVisualDevelopmentKnowledge({
    campaignId,
    brainBuildId: applicable.brain_build_id,
  });
  if (!approvedVisualKnowledgeSet) {
    return upstreamBlock({ moodboard: "NOT_CONFIRMED" });
  }
  const approvedVisualKnowledge = approvedVisualKnowledgeSet.anchor;

  const { data: rule, error: ruleError } = await admin
    .from("campaign_execution_asset_rule_versions")
    .select(
      "id,version,content,content_hash,source_manifest,vector_store_id",
    )
    .eq("is_current", true)
    .maybeSingle();
  if (ruleError) throw ruleError;
  const vectorStores = resolveEvaluator6VectorStores(
    applicable.vector_store_id,
  );
  if (
    !rule ||
    !hasApprovedEvaluator6RuleManifest(rule.source_manifest, {
      vectorStoreId: vectorStores?.ruleVectorStoreId ?? "",
      ruleVersion: rule.version,
      ruleContentHash: rule.content_hash,
      promptVersion:
        process.env.OPENAI_EVALUATOR_6_PROMPT_VERSION?.trim() ||
        evaluator6PromptVersion,
    }) ||
    !vectorStores ||
    rule.vector_store_id !== vectorStores.ruleVectorStoreId
  ) {
    return upstreamBlock({ rules: "MISSING" });
  }

  const selectedSnapshot = selectedKeyVisuals.map((item) => ({
    id: item.id,
    version: item.version,
    selectionVersion: item.selectionVersion,
    title: item.title,
    visualBrief: item.visualBrief,
    visionManifest: item.visionManifest,
    manifestHash: item.manifestHash,
    assetId: item.assetId,
    rightsStatus: item.rightsStatus,
    provenance: item.provenance,
  }));
  const dependencySnapshot: Evaluator6DependencySnapshot = {
    contractVersion: "campaign-execution-asset-v1",
    campaignBrain: {
      buildId: applicable.brain_build_id,
      vectorStoreId: applicable.vector_store_id,
      inputs: brainInputs,
    },
    creativeFoundation: {
      snapshotId: foundation.id,
      version: foundation.version_number,
      snapshotHash: foundation.snapshot_hash,
      sections: foundationSections.map((section) => ({
        key: section.key,
        contentHash: section.contentHash,
      })),
    },
    artDirection: {
      id: art.id,
      version: art.version,
      contentHash: art.content_hash,
    },
    selectedKeyVisuals: selectedSnapshot.map((item) => ({
      id: item.id,
      version: item.version,
      selectionVersion: item.selectionVersion,
      manifestHash: item.manifestHash,
      assetId: item.assetId,
    })),
    moodboard: {
      id: moodboard.id,
      version: moodboard.version,
      manifestHash: moodboard.manifest_hash,
      evaluationRunId: moodboardRun.id,
    },
    approvedVisualKnowledge: {
      id: approvedVisualKnowledge.id,
      openaiFileId: approvedVisualKnowledge.openai_file_id!,
      vectorStoreFileId: approvedVisualKnowledge.vector_store_file_id!,
    },
    evaluator6Rules: {
      id: rule.id,
      version: rule.version,
      contentHash: rule.content_hash,
      vectorStoreId: vectorStores.ruleVectorStoreId,
    },
  };

  const upstreamEvidenceRefs = [
    ...foundationSections.map((section) =>
      upstreamRef(
        `foundation:${foundation.id}:${section.key}`,
        `Approved Strategy - ${section.key}`,
      ),
    ),
    upstreamRef(`art-direction:${art.id}`, "READY Art Direction"),
    upstreamRef(
      `approved-visual-knowledge:${approvedVisualKnowledge.id}`,
      "Approved Visual Development Knowledge",
    ),
    ...selectedKeyVisuals.map((item) =>
      upstreamRef(`key-visual:${item.id}`, `Key Visual - ${item.title}`),
    ),
    upstreamRef(`moodboard:${moodboard.id}`, "READY_FOR_PROPOSAL Moodboard"),
    upstreamRef(
      `moodboard-evaluation:${moodboardRun.id}`,
      "Moodboard Vision evaluation",
    ),
    upstreamRef(`rules:${rule.id}`, `Campaign Brain rules - ${rule.version}`),
  ];

  return {
    state: "READY",
    scope: {
      campaignId,
      brandId: campaign.brand_id,
      languageCode: creativeBrief?.language_code ?? null,
      brainBuildId: applicable.brain_build_id,
      campaignVectorStoreId: vectorStores.campaignVectorStoreId,
      ruleVectorStoreId: vectorStores.ruleVectorStoreId,
      vectorStoreIds: vectorStores.vectorStoreIds,
      brainInputs,
      foundation: {
        id: foundation.id,
        version: foundation.version_number,
        snapshotHash: foundation.snapshot_hash,
        sections: foundationSections,
      },
      artDirection: {
        id: art.id,
        version: art.version,
        contentHash: art.content_hash,
        content: art.content as JsonObject,
      },
      selectedKeyVisuals,
      moodboard: {
        id: moodboard.id,
        version: moodboard.version,
        manifestHash: moodboard.manifest_hash,
        visualRationale: moodboard.visual_rationale,
        boardManifest: moodboard.board_manifest as JsonObject,
        evaluationRunId: moodboardRun.id,
        evaluationState: moodboard.evaluation_state as
          | "ALIGNED"
          | "NEEDS_ATTENTION",
        evaluationFindings: moodboardEvaluationResult.data as JsonObject[],
        items: moodboardItemsResult.data as JsonObject[],
      },
      rules: {
        id: rule.id,
        version: rule.version,
        content: rule.content,
        contentHash: rule.content_hash,
        sourceManifest: rule.source_manifest as JsonObject,
      },
      dependencySnapshot,
      dependencySnapshotHash:
        hashEvaluator6DependencySnapshot(dependencySnapshot),
      upstreamEvidenceRefs,
    },
  };
}

const resolveEvaluator6KnowledgeScopeForRequest = cache(
  resolveEvaluator6KnowledgeScopeUncached,
);

export async function resolveEvaluator6KnowledgeScope(
  campaignId: string,
): Promise<Evaluator6ScopeResult> {
  return resolveEvaluator6KnowledgeScopeForRequest(campaignId);
}

export async function resolveEvaluator6KnowledgeScopeFresh(
  campaignId: string,
): Promise<Evaluator6ScopeResult> {
  return resolveEvaluator6KnowledgeScopeUncached(campaignId);
}
