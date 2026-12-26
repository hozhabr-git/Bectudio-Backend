"use server";

import { revalidatePath } from "next/cache";

import { evaluateCampaignExecutionAsset } from "@/features/campaign-studio/proposal-builder/evaluator-6";
import {
  executionAssetRevisionSchemaUnavailableCode,
  getExecutionAssetRevisionContext,
  preserveExecutionAssetRevisionAfterActionFailure,
  requireExecutionAssetRevisionSchema,
} from "@/features/campaign-studio/proposal-builder/execution-asset-revisions";
import type { ExecutionAssetActionState } from "@/features/campaign-studio/proposal-builder/execution-assets-ui-types";
import { isDomainError } from "@/lib/errors";

function value(formData: FormData, key: string) {
  const candidate = formData.get(key);
  return typeof candidate === "string" ? candidate.trim() : "";
}

function pathFor(campaignId: string) {
  return `/campaign-studio/${campaignId}/proposal-builder`;
}

function actionError(error: unknown): ExecutionAssetActionState {
  if (isDomainError(error)) {
    return {
      status:
        error.code === "EVALUATOR_6_RULES_UNAVAILABLE" ||
        error.code === executionAssetRevisionSchemaUnavailableCode
          ? "blocked"
          : "error",
      message: error.message,
    };
  }
  return {
    status: "error",
    message: "The execution Asset request could not be completed safely.",
  };
}

export async function evaluateExecutionAssetAction(
  _previousState: ExecutionAssetActionState,
  formData: FormData,
): Promise<ExecutionAssetActionState> {
  const campaignId = value(formData, "campaignId");
  const executionAssetId = value(formData, "executionAssetId");
  let revisionContext: Awaited<
    ReturnType<typeof getExecutionAssetRevisionContext>
  > | null = null;
  try {
    await requireExecutionAssetRevisionSchema();
    revisionContext = await getExecutionAssetRevisionContext({
      campaignId,
      executionAssetId,
    });
    if (revisionContext.versionState === "HISTORICAL") {
      return {
        status: "error",
        message: "This Asset version is no longer active.",
        executionAssetId: revisionContext.currentAssetId,
        currentAssetId: revisionContext.currentAssetId,
      };
    }
    if (revisionContext.versionState === "EVALUATION_PENDING") {
      return {
        status: "blocked",
        outcome: "REVISION_PRESERVED",
        message: "This Asset revision is already being evaluated.",
        executionAssetId: revisionContext.currentAssetId,
        currentAssetId: revisionContext.currentAssetId,
        candidateAssetId: executionAssetId,
      };
    }
    const isCandidate = [
      "DRAFT_REVISION",
      "EVALUATION_FAILED",
    ].includes(revisionContext.versionState);
    const result = await evaluateCampaignExecutionAsset({
      campaignId,
      executionAssetId,
    });
    revalidatePath(pathFor(campaignId));
    if (result.route === "BLOCK") {
      return isCandidate
        ? {
            status: "blocked",
            outcome: "REVISION_PRESERVED",
            message:
              "The Campaign Brain could not complete the request. Your edited revision has been preserved.",
            executionAssetId: revisionContext.currentAssetId,
            currentAssetId: revisionContext.currentAssetId,
            candidateAssetId: executionAssetId,
          }
        : {
            status: "blocked",
            message: result.message,
            executionAssetId,
            currentAssetId: executionAssetId,
          };
    }
    return {
      status: "success",
      outcome: isCandidate ? "PROMOTED" : "CURRENT_REEVALUATED",
      message: isCandidate
        ? "Asset updated and evaluation findings are ready."
        : "The Campaign Brain response is ready.",
      executionAssetId,
      currentAssetId: executionAssetId,
    };
  } catch (error) {
    const failure = actionError(error);
    if (
      revisionContext &&
      ["DRAFT_REVISION", "EVALUATION_FAILED"].includes(
        revisionContext.versionState,
      )
    ) {
      try {
        const preserved = await preserveExecutionAssetRevisionAfterActionFailure({
          campaignId,
          executionAssetId,
          message: failure.message,
        });
        revalidatePath(pathFor(campaignId));
        if (
          preserved.versionState === "CURRENT" &&
          preserved.currentAssetId === executionAssetId
        ) {
          return {
            status: "success",
            outcome: "PROMOTED",
            message: "Asset updated and evaluation findings are ready.",
            executionAssetId,
            currentAssetId: executionAssetId,
          };
        }
        return {
          ...failure,
          outcome: "REVISION_PRESERVED",
          message:
            "The Campaign Brain could not complete the request. Your edited revision has been preserved.",
          executionAssetId: preserved.currentAssetId,
          currentAssetId: preserved.currentAssetId,
          candidateAssetId: executionAssetId,
        };
      } catch {
        // Return the original sanitized evaluation failure if preservation
        // itself could not be confirmed.
      }
    }
    return { ...failure, executionAssetId };
  }
}
