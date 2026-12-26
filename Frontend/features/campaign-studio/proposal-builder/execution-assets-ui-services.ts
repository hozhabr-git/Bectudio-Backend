import "server-only";

import { createAgentImageSignedUrls } from "@/features/agents/runs/image-storage";
import { getCampaignPilotById } from "@/features/admin/campaign-studio/services";
import { getApprovedExecutionTrackKeys } from "@/features/campaign-studio/media-plan-execution-tracks";
import { listCreativeAssetTypes } from "@/features/campaign-studio/proposal-builder/creative-asset-catalog";
import {
  evaluator6CriterionIds,
  evaluator6Statuses,
  type CampaignExecutionAssetBrief,
  type Evaluator6Finding,
  type Evaluator6RightsStatus,
  type Evaluator6Status,
} from "@/features/campaign-studio/proposal-builder/evaluator-6-contract";
import { resolveEvaluator6KnowledgeScope } from "@/features/campaign-studio/proposal-builder/evaluator-6-scope";
import {
  getExecutionAssetRevisionSchemaState,
} from "@/features/campaign-studio/proposal-builder/execution-asset-revisions";
import type {
  ExecutionAssetEvaluationView,
  ExecutionAssetGroupView,
  ExecutionAssetsWorkspaceData,
  ExecutionAssetVersionState,
  ExecutionAssetVersionView,
} from "@/features/campaign-studio/proposal-builder/execution-assets-ui-types";
import { createAdminClient } from "@/lib/supabase/admin";

type JsonObject = Record<string, unknown>;

type ExecutionAssetRow = {
  id: string;
  logical_asset_id: string;
  version: number;
  origin: "UPLOADED" | "GENERATED" | "EDITED";
  visual_asset_id: string | null;
  content_text: string | null;
  content_hash: string;
  byte_size: number;
  width: number | null;
  height: number | null;
  rights_status: string;
  provenance: unknown;
  asset_type: string;
  touchpoint: string;
  asset_brief: unknown;
  evaluation_state: string;
  lifecycle_state: "DRAFT" | "FINALIZED_FOR_PROPOSAL" | "STALE";
  version_state?: unknown;
  stale_reason: string | null;
  created_at: string;
};

type ExecutionAssetEvaluationRow = {
  id: string;
  execution_asset_id: string;
  execution_asset_run_id: string;
  execution_asset_content_hash?: unknown;
  status: string;
  findings: unknown;
  evidence_refs: unknown;
  created_at: string;
};

const executionAssetSelect =
  "id,logical_asset_id,version,origin,visual_asset_id,content_text,content_hash,byte_size,width,height,rights_status,provenance,asset_type,touchpoint,asset_brief,evaluation_state,lifecycle_state,version_state,stale_reason,created_at";
const legacyExecutionAssetSelect =
  "id,logical_asset_id,version,origin,visual_asset_id,content_text,content_hash,byte_size,width,height,rights_status,provenance,asset_type,touchpoint,asset_brief,evaluation_state,lifecycle_state,stale_reason,created_at";
const executionAssetEvaluationSelect =
  "id,execution_asset_id,execution_asset_run_id,execution_asset_content_hash,status,findings,evidence_refs,created_at";
const legacyExecutionAssetEvaluationSelect =
  "id,execution_asset_id,execution_asset_run_id,status,findings,evidence_refs,created_at";

function isObject(value: unknown): value is JsonObject {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function text(value: unknown, fallback = "") {
  return typeof value === "string" ? value : fallback;
}

function isVersionState(value: unknown): value is ExecutionAssetVersionState {
  return (
    typeof value === "string" &&
    [
      "CURRENT",
      "HISTORICAL",
      "DRAFT_REVISION",
      "EVALUATION_PENDING",
      "EVALUATION_FAILED",
    ].includes(value)
  );
}

function brief(value: unknown, touchpoint: string): CampaignExecutionAssetBrief {
  const row = isObject(value) ? value : {};
  return {
    title: text(row.title, "Untitled execution Asset"),
    purpose: text(row.purpose),
    intended_message: text(row.intended_message),
    touchpoint: text(row.touchpoint, touchpoint),
    audience: typeof row.audience === "string" ? row.audience : null,
    constraints: Array.isArray(row.constraints)
      ? row.constraints.flatMap((item) => (typeof item === "string" ? [item] : []))
      : [],
  };
}

function findings(value: unknown): Evaluator6Finding[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    if (!isObject(item)) return [];
    if (
      typeof item.criterionId !== "string" ||
      !evaluator6CriterionIds.includes(
        item.criterionId as (typeof evaluator6CriterionIds)[number],
      ) ||
      typeof item.status !== "string" ||
      !evaluator6Statuses.includes(
        item.status as (typeof evaluator6Statuses)[number],
      ) ||
      !Array.isArray(item.evidenceRefs) ||
      typeof item.impact !== "string" ||
      typeof item.explanation !== "string"
    ) {
      return [];
    }
    return [
      {
        criterionId:
          item.criterionId as (typeof evaluator6CriterionIds)[number],
        status: item.status as Evaluator6Status,
        evidenceRefs: item.evidenceRefs.flatMap((reference) =>
          typeof reference === "string" ? [reference] : [],
        ),
        impact: item.impact,
        explanation: item.explanation,
      },
    ];
  });
}

export async function getExecutionAssetsWorkspace(
  campaignId: string,
): Promise<ExecutionAssetsWorkspaceData | null> {
  const campaign = await getCampaignPilotById(campaignId);
  if (!campaign) return null;

  const scopeResult = await resolveEvaluator6KnowledgeScope(campaignId);
  const gate =
    scopeResult.state === "READY"
      ? ({
          state: "READY" as const,
          message: "Campaign knowledge is current.",
        })
      : scopeResult;

  const admin = createAdminClient();
  const revisionWorkflow = await getExecutionAssetRevisionSchemaState(admin);
  const assetResult = await admin
    .from("campaign_execution_assets")
    .select(
      revisionWorkflow.state === "READY"
        ? executionAssetSelect
        : legacyExecutionAssetSelect,
    )
    .eq("campaign_pilot_id", campaignId)
    .order("created_at", { ascending: false });
  if (assetResult.error) throw assetResult.error;
  const assets = (assetResult.data ?? []) as unknown as ExecutionAssetRow[];

  const assetIds = assets.map((asset) => asset.id);
  const visualIds = Array.from(
    new Set(
      assets.flatMap((asset) =>
        typeof asset.visual_asset_id === "string" && asset.visual_asset_id
          ? [asset.visual_asset_id]
          : [],
      ),
    ),
  );
  let evaluationRows: ExecutionAssetEvaluationRow[] = [];
  if (assetIds.length) {
    const evaluationResult = await admin
      .from("campaign_execution_asset_evaluations")
      .select(
        revisionWorkflow.state === "READY"
          ? executionAssetEvaluationSelect
          : legacyExecutionAssetEvaluationSelect,
      )
      .in("execution_asset_id", assetIds)
      .order("created_at", { ascending: false });
    if (evaluationResult.error) throw evaluationResult.error;
    evaluationRows = (evaluationResult.data ??
      []) as unknown as ExecutionAssetEvaluationRow[];
  }

  const [visualResult, runResult] = await Promise.all([
    visualIds.length
      ? admin
          .from("campaign_visual_assets")
          .select("id,storage_path")
          .eq("campaign_pilot_id", campaignId)
          .in("id", visualIds)
      : Promise.resolve({ data: [], error: null }),
    assetIds.length
      ? admin
          .from("campaign_execution_asset_runs")
          .select("id,execution_asset_id,status,block_code,sanitized_error,created_at,completed_at")
          .eq("campaign_pilot_id", campaignId)
          .in("execution_asset_id", assetIds)
          .order("created_at", { ascending: false })
      : Promise.resolve({ data: [], error: null }),
  ]);
  for (const result of [visualResult, runResult]) {
    if (result.error) throw result.error;
  }

  const visualRows = visualResult.data ?? [];
  const signedUrls = await createAgentImageSignedUrls(
    visualRows.map((visual) => visual.storage_path),
  );
  const previews = new Map(
    visualRows.map((visual, index) => [visual.id, signedUrls[index] ?? null]),
  );
  const contentHashByAssetId = new Map(
    assets.map((asset) => [asset.id, asset.content_hash]),
  );
  const evaluationsByAsset = new Map<string, ExecutionAssetEvaluationView[]>();
  for (const evaluation of evaluationRows) {
    const persistedContentHash = evaluation.execution_asset_content_hash;
    const view: ExecutionAssetEvaluationView = {
      id: evaluation.id,
      runId: evaluation.execution_asset_run_id,
      contentHash:
        typeof persistedContentHash === "string"
          ? persistedContentHash
          : contentHashByAssetId.get(evaluation.execution_asset_id) ?? "",
      status: evaluation.status as Evaluator6Status,
      findings: findings(evaluation.findings),
      evidenceCount: Array.isArray(evaluation.evidence_refs)
        ? evaluation.evidence_refs.length
        : 0,
      createdAt: evaluation.created_at,
    };
    evaluationsByAsset.set(evaluation.execution_asset_id, [
      ...(evaluationsByAsset.get(evaluation.execution_asset_id) ?? []),
      view,
    ]);
  }

  const runsByAsset = new Map<
    string,
    ExecutionAssetVersionView["runs"]
  >();
  for (const run of runResult.data ?? []) {
    runsByAsset.set(run.execution_asset_id, [
      ...(runsByAsset.get(run.execution_asset_id) ?? []),
      {
        id: run.id,
        status: run.status,
        blockCode: run.block_code,
        message: run.sanitized_error,
        createdAt: run.created_at,
        completedAt: run.completed_at,
      },
    ]);
  }

  const [assetTypes, enabledAssetTypeKeys] = await Promise.all([
    listCreativeAssetTypes(),
    getApprovedExecutionTrackKeys(campaignId),
  ]);

  const latestVersionByLogicalAsset = new Map<string, number>();
  for (const asset of assets) {
    latestVersionByLogicalAsset.set(
      asset.logical_asset_id,
      Math.max(
        latestVersionByLogicalAsset.get(asset.logical_asset_id) ?? 0,
        asset.version,
      ),
    );
  }

  const assetViews = assets.map((asset) => {
    const assetBrief = brief(asset.asset_brief, asset.touchpoint);
    const provenance = isObject(asset.provenance) ? asset.provenance : {};
    const exactEvaluations = (
      evaluationsByAsset.get(asset.id) ?? []
    ).filter((evaluation) => evaluation.contentHash === asset.content_hash);
    const persistedVersionState = asset.version_state;
    const versionState =
      isVersionState(persistedVersionState)
        ? persistedVersionState
        : asset.version === latestVersionByLogicalAsset.get(asset.logical_asset_id)
          ? "CURRENT"
          : "HISTORICAL";
    return {
      id: asset.id,
      logicalAssetId: asset.logical_asset_id,
      version: asset.version,
      origin: asset.origin,
      title: assetBrief.title,
      assetType: asset.asset_type,
      touchpoint: asset.touchpoint,
      brief: assetBrief,
      rightsStatus: asset.rights_status as Evaluator6RightsStatus,
      provenanceNote: text(provenance.source_note),
      width: asset.width,
      height: asset.height,
      byteSize: asset.byte_size,
      contentHash: asset.content_hash,
      contentText:
        typeof asset.content_text === "string" ? asset.content_text : null,
      previewUrl: asset.visual_asset_id
        ? previews.get(asset.visual_asset_id) ?? null
        : null,
      evaluationState: exactEvaluations[0]?.status ?? "NOT_EVALUATED",
      lifecycleState: asset.lifecycle_state,
      versionState,
      staleReason: asset.stale_reason,
      createdAt: asset.created_at,
      evaluations: exactEvaluations,
      runs: runsByAsset.get(asset.id) ?? [],
    } satisfies ExecutionAssetVersionView;
  });

  const versionsByLogicalAsset = new Map<string, ExecutionAssetVersionView[]>();
  for (const asset of assetViews) {
    versionsByLogicalAsset.set(asset.logicalAssetId, [
      ...(versionsByLogicalAsset.get(asset.logicalAssetId) ?? []),
      asset,
    ]);
  }
  const assetGroups = [...versionsByLogicalAsset.entries()]
    .map(([logicalAssetId, versions]) => {
      const current = versions.find((asset) => asset.versionState === "CURRENT");
      if (!current) {
        throw new Error("Current execution Asset version is unavailable.");
      }
      const candidate =
        versions.find((asset) =>
          [
            "DRAFT_REVISION",
            "EVALUATION_PENDING",
            "EVALUATION_FAILED",
          ].includes(asset.versionState),
        ) ?? null;
      return {
        logicalAssetId,
        current,
        candidate,
        history: versions
          .filter((asset) => asset.versionState === "HISTORICAL")
          .sort((left, right) => right.version - left.version),
      } satisfies ExecutionAssetGroupView;
    })
    .sort((left, right) =>
      (right.candidate?.createdAt ?? right.current.createdAt).localeCompare(
        left.candidate?.createdAt ?? left.current.createdAt,
      ),
    );

  return {
    campaignId,
    campaignName: campaign.campaign.name,
    brandName: campaign.brand.name,
    assetTypes,
    enabledAssetTypeKeys,
    revisionWorkflow,
    gate,
    assets: assetViews,
    assetGroups,
  };
}
