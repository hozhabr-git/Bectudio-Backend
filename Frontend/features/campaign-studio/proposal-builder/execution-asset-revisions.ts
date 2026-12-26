import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";
import { DomainError } from "@/lib/errors";

export const executionAssetRevisionSchemaUnavailableMessage =
  "Asset updates are temporarily unavailable. Existing work remains available to review.";
export const executionAssetRevisionSchemaUnavailableCode =
  "EXECUTION_ASSET_REVISION_SCHEMA_UNAVAILABLE";

type SupabaseSchemaError = {
  code?: string;
  message?: string;
};

export function isExecutionAssetRevisionSchemaUnavailable(error: unknown) {
  if (!error || typeof error !== "object") return false;
  const candidate = error as SupabaseSchemaError;
  if (candidate.code !== "42703" && candidate.code !== "PGRST204") return false;

  const message = candidate.message?.toLowerCase() ?? "";
  return (
    (message.includes("campaign_execution_assets") &&
      message.includes("version_state")) ||
    (message.includes("campaign_execution_asset_evaluations") &&
      message.includes("execution_asset_content_hash"))
  );
}

export async function getExecutionAssetRevisionSchemaState(
  admin: ReturnType<typeof createAdminClient> = createAdminClient(),
): Promise<
  | { state: "READY" }
  | { state: "READ_ONLY"; message: string }
> {
  const [assetProbe, evaluationProbe] = await Promise.all([
    admin
      .from("campaign_execution_assets")
      .select("id,version_state")
      .limit(1),
    admin
      .from("campaign_execution_asset_evaluations")
      .select("id,execution_asset_content_hash")
      .limit(1),
  ]);

  for (const probe of [assetProbe, evaluationProbe]) {
    if (!probe.error) continue;
    if (isExecutionAssetRevisionSchemaUnavailable(probe.error)) {
      return {
        state: "READ_ONLY",
        message: executionAssetRevisionSchemaUnavailableMessage,
      };
    }
    throw probe.error;
  }

  return { state: "READY" };
}

export async function requireExecutionAssetRevisionSchema() {
  const state = await getExecutionAssetRevisionSchemaState();
  if (state.state === "READ_ONLY") {
    throw new DomainError(
      executionAssetRevisionSchemaUnavailableCode,
      state.message,
    );
  }
}

export type ExecutionAssetRevisionContext = {
  executionAssetId: string;
  logicalAssetId: string;
  currentAssetId: string;
  versionState:
    | "CURRENT"
    | "HISTORICAL"
    | "DRAFT_REVISION"
    | "EVALUATION_PENDING"
    | "EVALUATION_FAILED";
};

export async function getExecutionAssetRevisionContext(input: {
  campaignId: string;
  executionAssetId: string;
}): Promise<ExecutionAssetRevisionContext> {
  const admin = createAdminClient();
  const { data: asset, error } = await admin
    .from("campaign_execution_assets")
    .select("id,logical_asset_id,version_state")
    .eq("id", input.executionAssetId)
    .eq("campaign_pilot_id", input.campaignId)
    .maybeSingle();
  if (error || !asset) {
    throw error ?? new Error("Execution Asset revision was not found.");
  }

  const { data: current, error: currentError } = await admin
    .from("campaign_execution_assets")
    .select("id")
    .eq("campaign_pilot_id", input.campaignId)
    .eq("logical_asset_id", asset.logical_asset_id)
    .eq("version_state", "CURRENT")
    .maybeSingle();
  if (currentError || !current) {
    throw currentError ?? new Error("Current execution Asset was not found.");
  }

  return {
    executionAssetId: asset.id,
    logicalAssetId: asset.logical_asset_id,
    currentAssetId: current.id,
    versionState: asset.version_state,
  } as ExecutionAssetRevisionContext;
}

export async function settleExecutionAssetEvaluationFailure(input: {
  campaignId: string;
  executionAssetId: string;
  runId?: string | null;
  status: "FAILED" | "BLOCKED";
  blockCode?: string | null;
  message: string;
  markStale?: boolean;
  usage?: Record<string, unknown> | null;
  providerResponseId?: string | null;
}) {
  const { data, error } = await createAdminClient().rpc(
    "fail_campaign_execution_asset_evaluation_atomic",
    {
      p_run_id: input.runId ?? null,
      p_campaign_pilot_id: input.campaignId,
      p_execution_asset_id: input.executionAssetId,
      p_run_status: input.status,
      p_block_code: input.blockCode ?? null,
      p_usage: input.usage ?? null,
      p_provider_response_id: input.providerResponseId ?? null,
      p_sanitized_error: input.message,
      p_mark_stale: input.markStale ?? false,
    },
  );
  if (error || data !== input.executionAssetId) {
    throw error ?? new Error("Execution Asset failure state was not preserved.");
  }
}

export async function preserveExecutionAssetRevisionAfterActionFailure(input: {
  campaignId: string;
  executionAssetId: string;
  message: string;
}) {
  const before = await getExecutionAssetRevisionContext(input);
  if (
    before.versionState === "DRAFT_REVISION" ||
    before.versionState === "EVALUATION_PENDING"
  ) {
    let runId: string | null = null;
    if (before.versionState === "EVALUATION_PENDING") {
      const { data: run, error: runError } = await createAdminClient()
        .from("campaign_execution_asset_runs")
        .select("id")
        .eq("campaign_pilot_id", input.campaignId)
        .eq("execution_asset_id", input.executionAssetId)
        .eq("status", "RUNNING")
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (runError) throw runError;
      runId = run?.id ?? null;
    }
    try {
      await settleExecutionAssetEvaluationFailure({
        ...input,
        runId,
        status: "FAILED",
      });
    } catch (error) {
      const after = await getExecutionAssetRevisionContext(input);
      if (
        after.versionState === "CURRENT" &&
        after.currentAssetId === input.executionAssetId
      ) {
        return after;
      }
      if (after.versionState === "EVALUATION_FAILED") return after;
      throw error;
    }
  }
  return getExecutionAssetRevisionContext(input);
}
