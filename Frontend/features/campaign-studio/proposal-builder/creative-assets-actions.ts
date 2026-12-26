"use server";

import { revalidatePath } from "next/cache";

import { deriveAssetBrief } from "@/features/campaign-studio/proposal-builder/asset-brief";
import { assertExecutionTrackEnabled } from "@/features/campaign-studio/media-plan-execution-tracks";
import type { CreativeAssetActionState } from "@/features/campaign-studio/proposal-builder/creative-assets-action-state";
import { getCreativeAssetType } from "@/features/campaign-studio/proposal-builder/creative-asset-catalog";
import { draftCreativeAssetText } from "@/features/campaign-studio/proposal-builder/build-agent";
import { evaluateCampaignExecutionAsset } from "@/features/campaign-studio/proposal-builder/evaluator-6";
import { generateCreativeAssetImage } from "@/features/campaign-studio/proposal-builder/image-generator";
import { resolveEvaluator6KnowledgeScope } from "@/features/campaign-studio/proposal-builder/evaluator-6-scope";
import {
  executionAssetRevisionSchemaUnavailableCode,
  getExecutionAssetRevisionContext,
  preserveExecutionAssetRevisionAfterActionFailure,
  requireExecutionAssetRevisionSchema,
} from "@/features/campaign-studio/proposal-builder/execution-asset-revisions";
import { registerUploadedCampaignExecutionAsset } from "@/features/campaign-studio/proposal-builder/execution-assets";
import {
  finalizeCampaignCreativeAsset,
  registerCampaignTextCreativeAsset,
} from "@/features/campaign-studio/proposal-builder/text-assets";
import { isDomainError } from "@/lib/errors";
import { logServerError } from "@/lib/logging/server";

function field(formData: FormData, key: string) {
  const candidate = formData.get(key);
  return typeof candidate === "string" ? candidate.trim() : "";
}

function pathFor(campaignId: string) {
  return `/campaign-studio/${campaignId}/proposal-builder`;
}

function failure(error: unknown, fallback: string): CreativeAssetActionState {
  if (isDomainError(error)) {
    return {
      status:
        error.code.includes("RULES_UNAVAILABLE") ||
        error.code === executionAssetRevisionSchemaUnavailableCode
          ? "blocked"
          : "error",
      message: error.message,
    };
  }
  return { status: "error", message: fallback };
}

async function completeSavedAssetAction({
  campaignId,
  evaluate,
  executionAssetId,
  isRevision,
  savedMessage,
}: {
  campaignId: string;
  evaluate: boolean;
  executionAssetId: string;
  isRevision: boolean;
  savedMessage: string;
}): Promise<CreativeAssetActionState> {
  revalidatePath(pathFor(campaignId));
  if (!evaluate) {
    return {
      status: "success",
      message: savedMessage,
      executionAssetId,
    };
  }

  try {
    const evaluation = await evaluateCampaignExecutionAsset({
      campaignId,
      executionAssetId,
    });
    revalidatePath(pathFor(campaignId));
    if (evaluation.route === "BLOCK") {
      if (isRevision) {
        const context = await getExecutionAssetRevisionContext({
          campaignId,
          executionAssetId,
        });
        return {
          status: "blocked",
          outcome: "REVISION_PRESERVED",
          message:
            "The Campaign Brain could not complete the request. Your edited revision has been preserved.",
          executionAssetId: context.currentAssetId,
          currentAssetId: context.currentAssetId,
          candidateAssetId: executionAssetId,
        };
      }
      return {
        status: "blocked",
        message: evaluation.message,
        executionAssetId,
      };
    }
    if (isRevision) {
      return {
        status: "success",
        outcome: "PROMOTED",
        message: "Asset updated and evaluation findings are ready.",
        executionAssetId,
        currentAssetId: executionAssetId,
      };
    }
    return {
      status: "success",
      message: "Asset saved and evaluation findings are ready.",
      executionAssetId,
    };
  } catch (error) {
    logServerError({ label: "[creative-assets] evaluation failed after save", error });
    const evaluationFailure = failure(
      error,
      "The saved Asset could not be evaluated.",
    );
    if (isRevision) {
      try {
        const context = await preserveExecutionAssetRevisionAfterActionFailure({
          campaignId,
          executionAssetId,
          message: evaluationFailure.message,
        });
        revalidatePath(pathFor(campaignId));
        if (
          context.versionState === "CURRENT" &&
          context.currentAssetId === executionAssetId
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
          ...evaluationFailure,
          outcome: "REVISION_PRESERVED",
          message:
            "The Campaign Brain could not complete the request. Your edited revision has been preserved.",
          executionAssetId: context.currentAssetId,
          currentAssetId: context.currentAssetId,
          candidateAssetId: executionAssetId,
        };
      } catch (preservationError) {
        logServerError({
          label: "[creative-assets] revision preservation failed",
          error: preservationError,
        });
      }
    }
    return {
      ...evaluationFailure,
      message: evaluationFailure.message,
      executionAssetId,
    };
  }
}

/**
 * Drafts a text Creative Asset from Campaign Knowledge. Nothing is persisted:
 * the draft goes back to the editor so a person decides what is kept.
 */
export async function draftCreativeAssetAction(
  _previous: CreativeAssetActionState,
  formData: FormData,
): Promise<CreativeAssetActionState> {
  const campaignId = field(formData, "campaignId");
  try {
    const assetTypeKey = field(formData, "assetType");
    const assetType = await getCreativeAssetType(assetTypeKey);
    if (!assetType || assetType.kind !== "TEXT") {
      return { status: "error", message: "Choose a written Asset type to draft." };
    }
    await assertExecutionTrackEnabled(campaignId, assetType.key);
    const result = await draftCreativeAssetText({
      campaignId,
      assetType,
      instruction: field(formData, "instruction"),
    });
    return {
      status: "success",
      message: "Draft ready. Edit it, then save when it says what you mean.",
      draft: result.draft,
    };
  } catch (error) {
    logServerError({ label: "[creative-assets] draft failed", error });
    return failure(error, "The draft could not be produced.");
  }
}

/**
 * Generates an image Creative Asset from the Key Visual approved in the
 * previous phase and saves it as a GENERATED version, so its provenance
 * records that a model produced it from an approved reference.
 */
export async function generateCreativeAssetAction(
  _previous: CreativeAssetActionState,
  formData: FormData,
): Promise<CreativeAssetActionState> {
  const campaignId = field(formData, "campaignId");
  try {
    await requireExecutionAssetRevisionSchema();
    const parentAssetVersionId = field(formData, "parentAssetVersionId");
    const evaluate = field(formData, "intent") === "evaluate";
    if (parentAssetVersionId && !evaluate) {
      return {
        status: "error",
        message: "Edited Assets must be updated and evaluated together.",
      };
    }
    const assetType = await getCreativeAssetType(field(formData, "assetType"));
    if (!assetType || assetType.kind !== "IMAGE") {
      return { status: "error", message: "Choose a visual Asset type to generate." };
    }
    await assertExecutionTrackEnabled(campaignId, assetType.key);

    const scopeResult = await resolveEvaluator6KnowledgeScope(campaignId);
    if (scopeResult.state === "BLOCK") {
      return { status: "blocked", message: scopeResult.message };
    }

    const generated = await generateCreativeAssetImage({
      campaignId,
      assetType,
      instruction: field(formData, "instruction"),
      sourceExecutionAssetId: parentAssetVersionId || undefined,
    });

    const result = await registerUploadedCampaignExecutionAsset({
      campaignId,
      file: new File(
        [new Uint8Array(generated.pngBytes)],
        `${assetType.key.toLowerCase()}.png`,
        { type: "image/png" },
      ),
      origin: parentAssetVersionId ? "EDITED" : "GENERATED",
      parentAssetVersionId: parentAssetVersionId || null,
      sourceAssetVersionId: parentAssetVersionId || null,
      assetType: assetType.key,
      touchpoint: assetType.defaultTouchpoint,
      assetBrief: deriveAssetBrief(scopeResult.scope, assetType),
      rightsStatus: "PROVIDER_TERMS",
      provenance: {
        source: "creative_development_generator",
        admin_prompt_version: generated.promptVersion,
        admin_prompt_content_hash: generated.promptContentHash,
        source_note: parentAssetVersionId
          ? `AI revision of the prior ${assetType.label} version, grounded in the approved Key Visual.`
          : `Generated from ${generated.referenceCount} approved Key Visual reference${generated.referenceCount === 1 ? "" : "s"} for ${assetType.label}.`,
      },
    });

    return completeSavedAssetAction({
      campaignId,
      evaluate,
      executionAssetId: result.executionAssetId,
      isRevision: Boolean(parentAssetVersionId),
      savedMessage: parentAssetVersionId
        ? `${assetType.label} revision generated. Evaluate the new version with Brain next.`
        : `${assetType.label} generated. Evaluate it with Brain next.`,
    });
  } catch (error) {
    logServerError({ label: "[creative-assets] generate failed", error });
    return failure(error, "The Asset could not be generated.");
  }
}

/**
 * Saves a Creative Asset. The user supplies the type and the content; the
 * Asset Brief, touchpoint, rights and provenance are derived from the Campaign.
 */
export async function saveCreativeAssetAction(
  _previous: CreativeAssetActionState,
  formData: FormData,
): Promise<CreativeAssetActionState> {
  const campaignId = field(formData, "campaignId");
  try {
    await requireExecutionAssetRevisionSchema();
    const parentAssetVersionId = field(formData, "parentAssetVersionId");
    const evaluate = field(formData, "intent") === "evaluate";
    if (parentAssetVersionId && !evaluate) {
      return {
        status: "error",
        message: "Edited Assets must be updated and evaluated together.",
      };
    }
    const assetTypeKey = field(formData, "assetType");
    const assetType = await getCreativeAssetType(assetTypeKey);
    if (!assetType) {
      return { status: "error", message: "Choose a Creative Asset type." };
    }
    await assertExecutionTrackEnabled(campaignId, assetType.key);

    const scopeResult = await resolveEvaluator6KnowledgeScope(campaignId);
    if (scopeResult.state === "BLOCK") {
      return { status: "blocked", message: scopeResult.message };
    }
    if (assetType.kind === "TEXT") {
      const content = String(formData.get("content") ?? "");
      if (!content.trim()) {
        return { status: "error", message: "Write the Asset before saving it." };
      }
      const result = await registerCampaignTextCreativeAsset({
        campaignId,
        assetType: assetType.key,
        touchpoint: assetType.defaultTouchpoint,
        content,
        assetBrief: deriveAssetBrief(scopeResult.scope, assetType, { content }),
        // Written in this workspace from approved Campaign Knowledge, so the
        // campaign owns it outright.
        rightsStatus: "OWNED",
        provenance: {
          source: "creative_development_editor",
          source_note: parentAssetVersionId
            ? `Edited in Creative Development from the prior ${assetType.label} version.`
            : `Written in Creative Development for ${assetType.label}.`,
        },
        origin: parentAssetVersionId ? "EDITED" : "UPLOADED",
        parentAssetVersionId: parentAssetVersionId || null,
      });
      return completeSavedAssetAction({
        campaignId,
        evaluate,
        executionAssetId: result.executionAssetId,
        isRevision: Boolean(parentAssetVersionId),
        savedMessage: parentAssetVersionId
          ? `${assetType.label} saved as a new version. Evaluate it with Brain next.`
          : `${assetType.label} saved. Evaluate it with Brain next.`,
      });
    }

    const file = formData.get("file");
    if (!(file instanceof File) || file.size === 0) {
      return { status: "error", message: "Choose an image for this Asset." };
    }
    const result = await registerUploadedCampaignExecutionAsset({
      campaignId,
      file,
      assetType: assetType.key,
      touchpoint: assetType.defaultTouchpoint,
      assetBrief: deriveAssetBrief(scopeResult.scope, assetType),
      rightsStatus: "OWNED",
      provenance: {
        source_note: parentAssetVersionId
          ? `Replacement uploaded in Creative Development for ${assetType.label}.`
          : `Uploaded in Creative Development for ${assetType.label}.`,
      },
      origin: parentAssetVersionId ? "EDITED" : "UPLOADED",
      parentAssetVersionId: parentAssetVersionId || null,
    });
    return completeSavedAssetAction({
      campaignId,
      evaluate,
      executionAssetId: result.executionAssetId,
      isRevision: Boolean(parentAssetVersionId),
      savedMessage: parentAssetVersionId
        ? `${assetType.label} saved as a new version. Evaluate it with Brain next.`
        : `${assetType.label} saved. Evaluate it with Brain next.`,
    });
  } catch (error) {
    logServerError({ label: "[creative-assets] save failed", error });
    return failure(error, "The Creative Asset could not be saved.");
  }
}

/** Hands a human-selected Asset version to the Proposal Builder. */
export async function finalizeCreativeAssetAction(
  _previous: CreativeAssetActionState,
  formData: FormData,
): Promise<CreativeAssetActionState> {
  const campaignId = field(formData, "campaignId");
  const executionAssetId = field(formData, "executionAssetId");
  try {
    await requireExecutionAssetRevisionSchema();
    await finalizeCampaignCreativeAsset({
      campaignId,
      executionAssetId,
    });
    revalidatePath(pathFor(campaignId));
    return {
      status: "success",
      message: "Sent to Proposal Builder.",
      executionAssetId,
    };
  } catch (error) {
    logServerError({ label: "[creative-assets] finalize failed", error });
    return {
      ...failure(error, "This Creative Asset could not be sent."),
      executionAssetId,
    };
  }
}
