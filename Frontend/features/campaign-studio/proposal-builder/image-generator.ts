import "server-only";

import { createHash } from "node:crypto";

import { agentImagesBucket } from "@/features/agents/runs/image-storage";
import { requireCampaignStudioPilotUser } from "@/features/campaign-studio/access";
import { resolveCampaignStudioAgentPrompt } from "@/features/campaign-studio/agent-system-prompts";
import type { CreativeAssetType } from "@/features/campaign-studio/proposal-builder/creative-asset-catalog";
import { resolveEvaluator6KnowledgeScope } from "@/features/campaign-studio/proposal-builder/evaluator-6-scope";
import type { Evaluator6KnowledgeScope } from "@/features/campaign-studio/proposal-builder/evaluator-6-scope";
import { resolvePresentationVisualScope } from "@/features/campaign-studio/proposal-builder/presentation-visual-scope";
import type { PresentationVisualScope } from "@/features/campaign-studio/proposal-builder/presentation-visual-scope";
import { DomainError } from "@/lib/errors";
import {
  configuredImageQuality,
  configuredImageResolution,
} from "@/features/agents/runs/image-format";
import { configuredImageModel } from "@/lib/image/config";
import { generateImage } from "@/lib/openrouter/image";
import type { ImageModelId } from "@/lib/openrouter/models";
import { checkRequestRateLimit, RATE_LIMITED_MESSAGE } from "@/lib/rate-limit";
import { createAdminClient } from "@/lib/supabase/admin";
import { isUuid } from "@/lib/utils";
import { buildSlideVisualPrompt } from "@/features/campaign-studio/proposal-builder/presentation-workflow";

/** Reference images the provider accepts in one image-to-image request. */
const maxReferenceImages = 4;

function imageModel(): ImageModelId {
  return configuredImageModel();
}

/**
 * Loads an approved Key Visual, refusing anything outside this Campaign's own
 * key-visual storage so a reference image can never cross campaigns.
 */
async function approvedKeyVisualBytes(
  scope: Pick<Evaluator6KnowledgeScope, "campaignId">,
  assetId: string,
) {
  const { data: row, error } = await createAdminClient()
    .from("campaign_visual_assets")
    .select("id,storage_path,sha256,mime_type")
    .eq("id", assetId)
    .eq("campaign_pilot_id", scope.campaignId)
    .maybeSingle();
  if (error) throw error;
  const allowed =
    row &&
    row.mime_type === "image/png" &&
    String(row.storage_path).startsWith(
      `campaigns/${scope.campaignId}/key-visuals/`,
    );
  if (!allowed) {
    throw new DomainError(
      "CREATIVE_ASSET_REFERENCE_BLOCKED",
      "The approved Key Visual could not be verified for this Campaign.",
    );
  }
  const { data: blob, error: downloadError } = await createAdminClient()
    .storage.from(agentImagesBucket)
    .download(String(row.storage_path));
  if (downloadError || !blob) {
    throw new DomainError(
      "CREATIVE_ASSET_REFERENCE_BLOCKED",
      "The approved Key Visual could not be read.",
    );
  }
  const bytes = Buffer.from(await blob.arrayBuffer());
  if (createHash("sha256").update(bytes).digest("hex") !== row.sha256) {
    throw new DomainError(
      "CREATIVE_ASSET_REFERENCE_BLOCKED",
      "The approved Key Visual changed after it was approved.",
    );
  }
  return bytes;
}

/** Reads only an immutable image belonging to the approved Campaign Moodboard. */
async function approvedMoodboardBytes(
  scope: Pick<PresentationVisualScope, "campaignId">,
  assetId: string,
) {
  const { data: row, error } = await createAdminClient()
    .from("campaign_visual_assets")
    .select("id,storage_path,sha256,mime_type")
    .eq("id", assetId)
    .eq("campaign_pilot_id", scope.campaignId)
    .maybeSingle();
  if (error) throw error;
  const allowed =
    row &&
    row.mime_type === "image/png" &&
    String(row.storage_path).startsWith(
      `campaigns/${scope.campaignId}/moodboards/`,
    );
  if (!allowed) {
    throw new DomainError(
      "PRESENTATION_VISUAL_MOODBOARD_UNAVAILABLE",
      "The approved Moodboard reference could not be verified for this Campaign.",
    );
  }
  const { data: blob, error: downloadError } = await createAdminClient()
    .storage.from(agentImagesBucket)
    .download(String(row.storage_path));
  if (downloadError || !blob) {
    throw new DomainError(
      "PRESENTATION_VISUAL_MOODBOARD_UNAVAILABLE",
      "The approved Moodboard reference could not be read.",
    );
  }
  const bytes = Buffer.from(await blob.arrayBuffer());
  if (createHash("sha256").update(bytes).digest("hex") !== row.sha256) {
    throw new DomainError(
      "PRESENTATION_VISUAL_MOODBOARD_UNAVAILABLE",
      "The approved Moodboard reference changed after confirmation.",
    );
  }
  return bytes;
}

async function executionAssetReferenceBytes(
  scope: Evaluator6KnowledgeScope,
  executionAssetId: string,
  assetType: CreativeAssetType,
) {
  if (!isUuid(executionAssetId)) {
    throw new DomainError(
      "CREATIVE_ASSET_INVALID_LINEAGE",
      "The Creative Asset revision source could not be verified.",
    );
  }
  const admin = createAdminClient();
  const { data: asset, error } = await admin
    .from("campaign_execution_assets")
    .select(
      "id,visual_asset_id,content_hash,mime_type,lifecycle_state,asset_type,touchpoint",
    )
    .eq("id", executionAssetId)
    .eq("campaign_pilot_id", scope.campaignId)
    .maybeSingle();
  if (
    error ||
    !asset ||
    asset.mime_type !== "image/png" ||
    asset.lifecycle_state !== "DRAFT" ||
    asset.asset_type !== assetType.key ||
    asset.touchpoint !== assetType.defaultTouchpoint ||
    !asset.visual_asset_id
  ) {
    throw new DomainError(
      "CREATIVE_ASSET_INVALID_LINEAGE",
      "The Creative Asset revision source is unavailable.",
    );
  }
  const { data: visual, error: visualError } = await admin
    .from("campaign_visual_assets")
    .select("id,bucket_id,storage_path,sha256,mime_type")
    .eq("id", asset.visual_asset_id)
    .eq("campaign_pilot_id", scope.campaignId)
    .maybeSingle();
  const expectedPrefix = `campaigns/${scope.campaignId}/execution-assets/${asset.id}/`;
  if (
    visualError ||
    !visual ||
    visual.bucket_id !== agentImagesBucket ||
    visual.mime_type !== "image/png" ||
    visual.sha256 !== asset.content_hash ||
    !String(visual.storage_path).startsWith(expectedPrefix) ||
    String(visual.storage_path).includes("..") ||
    String(visual.storage_path).includes("\\")
  ) {
    throw new DomainError(
      "CREATIVE_ASSET_INVALID_LINEAGE",
      "The Creative Asset revision source failed its integrity check.",
    );
  }
  const { data: blob, error: downloadError } = await admin.storage
    .from(agentImagesBucket)
    .download(String(visual.storage_path));
  if (downloadError || !blob) {
    throw new DomainError(
      "CREATIVE_ASSET_INVALID_LINEAGE",
      "The Creative Asset revision source could not be read.",
    );
  }
  const bytes = Buffer.from(await blob.arrayBuffer());
  if (createHash("sha256").update(bytes).digest("hex") !== asset.content_hash) {
    throw new DomainError(
      "CREATIVE_ASSET_INVALID_LINEAGE",
      "The Creative Asset revision source changed after it was saved.",
    );
  }
  return bytes;
}

/**
 * Generates an image Creative Asset from the Key Visual approved in the
 * previous phase.
 *
 * This is image-to-image, not a fresh render: the approved Key Visual is passed
 * as the reference so every execution descends visibly from the same master
 * visual, which is the whole point of having approved one. The Art Direction
 * supplies the rules, and the campaign supplies the meaning — the model is
 * never asked to invent either.
 */
export async function generateCreativeAssetImage(input: {
  campaignId: string;
  assetType: CreativeAssetType;
  instruction: string;
  sourceExecutionAssetId?: string;
}) {
  if (!isUuid(input.campaignId)) {
    throw new DomainError(
      "CREATIVE_ASSET_INVALID_INPUT",
      "Campaign could not be verified.",
    );
  }

  const { profile } = await requireCampaignStudioPilotUser(
    `/campaign-studio/${input.campaignId}/proposal-builder`,
  );
  const rate = await checkRequestRateLimit({
    bucket: "proposal.asset.build",
    identifiers: [profile.id, input.campaignId],
    limit: 40,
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

  const revisionReference = input.sourceExecutionAssetId
    ? await executionAssetReferenceBytes(
        scope,
        input.sourceExecutionAssetId,
        input.assetType,
      )
    : null;
  const keyVisualReferences = await Promise.all(
    scope.selectedKeyVisuals
      .slice(0, maxReferenceImages - (revisionReference ? 1 : 0))
      .map(async (visual) => ({
      mimeType: "image/png" as const,
      base64: (await approvedKeyVisualBytes(scope, visual.assetId)).toString(
        "base64",
      ),
      })),
  );
  const references = [
    ...(revisionReference
      ? [
          {
            mimeType: "image/png" as const,
            base64: revisionReference.toString("base64"),
          },
        ]
      : []),
    ...keyVisualReferences,
  ];
  if (!references.length) {
    throw new DomainError(
      "MISSING_KEY_VISUAL_SELECTION",
      "An approved Key Visual is required before generating an Asset.",
    );
  }

  const art = scope.artDirection.content;
  const editablePrompt = await resolveCampaignStudioAgentPrompt(
    "CREATIVE_DEVELOPMENT_ASSET_IMAGE_GENERATOR",
  );
  const prompt = [
    editablePrompt.instruction,
    `Produce one presentation-ready ${input.assetType.label} execution for this campaign.`,
    input.assetType.guidance,
    "Use the supplied approved Key Visual as the master visual DNA: keep its palette, materials, lighting, composition logic and campaign meaning recognisably intact.",
    revisionReference
      ? "The first supplied image is the exact prior execution Asset. Revise that execution rather than starting over, while keeping the approved Key Visual references authoritative."
      : "",
    `Art Direction to obey:\n${JSON.stringify(art)}`,
    "Do not add logos, invented claims, unreadable body copy, watermarks, UI chrome or unrelated stock imagery. Do not restate the brief as text inside the image.",
    input.instruction ? `What the team asked for: ${input.instruction}` : "",
  ]
    .filter(Boolean)
    .join("\n\n");

  const generated = await generateImage({
    brandId: scope.brandId,
    model: imageModel(),
    prompt,
    inputReferences: references,
    aspectRatio: input.assetType.aspectRatio,
    resolution: configuredImageResolution(),
    quality: configuredImageQuality(),
    n: 1,
  });

  const base64 = generated.b64Images[0];
  if (!base64) {
    throw new DomainError(
      "CREATIVE_ASSET_GENERATION_FAILED",
      "The image provider returned no Asset. Please try again.",
    );
  }

  return {
    pngBytes: Buffer.from(base64, "base64"),
    referenceCount: keyVisualReferences.length,
    promptVersion: editablePrompt.version,
    promptContentHash: editablePrompt.contentHash,
  };
}

/**
 * Presentation-only visual generation.  Unlike text Brainstorm/Evaluate
 * flows, this is the sole Presentation Builder path permitted to consume the
 * approved visual-development scope.
 */
export async function generatePresentationSlideVisual(input: {
  campaignId: string;
  slideText: string;
  visualBrief: string;
  aspectRatio: string;
}) {
  if (!isUuid(input.campaignId) || !input.slideText.trim() || !input.visualBrief.trim()) {
    throw new DomainError("PRESENTATION_VISUAL_INVALID_INPUT", "Slide content could not be verified.");
  }
  const { profile } = await requireCampaignStudioPilotUser(`/campaign-studio/${input.campaignId}/proposal-builder`);
  const rate = await checkRequestRateLimit({ bucket: "proposal.asset.build", identifiers: [profile.id, input.campaignId], limit: 40, windowSeconds: 3_600 });
  if (!rate.allowed) throw new DomainError("PRESENTATION_VISUAL_RATE_LIMITED", RATE_LIMITED_MESSAGE);
  const scopeResult = await resolvePresentationVisualScope(input.campaignId);
  if (scopeResult.state === "BLOCK") throw new DomainError(scopeResult.code, scopeResult.message);
  const scope = scopeResult.scope;
  const moodboardReferences = await Promise.all(
    scope.moodboard.references.slice(0, maxReferenceImages).map(async (reference) => ({
      mimeType: "image/png" as const,
      base64: (await approvedMoodboardBytes(scope, reference.assetId)).toString("base64"),
    })),
  );
  const keyVisualReferences = await Promise.all(scope.selectedKeyVisuals.slice(0, Math.max(0, maxReferenceImages - moodboardReferences.length)).map(async (visual) => ({
    mimeType: "image/png" as const,
    base64: (await approvedKeyVisualBytes(scope, visual.assetId)).toString("base64"),
  })));
  const references = [...moodboardReferences, ...keyVisualReferences];
  if (!moodboardReferences.length) throw new DomainError("PRESENTATION_VISUAL_MOODBOARD_UNAVAILABLE", "An approved Moodboard image is required before generating a slide visual.");
  const editablePrompt = await resolveCampaignStudioAgentPrompt(
    "CREATIVE_DEVELOPMENT_SLIDE_IMAGE_GENERATOR",
  );
  const generated = await generateImage({
    brandId: scope.brandId,
    model: imageModel(),
    prompt: `${editablePrompt.instruction}\n\n${buildSlideVisualPrompt({
      slideText: input.slideText,
      visualBrief: input.visualBrief,
      visualDirection: scope.artDirection.content,
      moodboardGuidance: scope.moodboard.references.map((reference) => ({
        caption: reference.caption,
        visualRationale: reference.visualRationale,
      })),
    })}`,
    inputReferences: references,
    aspectRatio: input.aspectRatio as Parameters<typeof generateImage>[0]["aspectRatio"],
    resolution: configuredImageResolution(),
    quality: configuredImageQuality(),
    n: 1,
  });
  const base64 = generated.b64Images[0];
  if (!base64) throw new DomainError("PRESENTATION_VISUAL_GENERATION_FAILED", "The image provider returned no slide visual.");
  return {
    pngBytes: Buffer.from(base64, "base64"),
    dependencySnapshotHash: scope.dependencySnapshotHash,
    promptVersion: editablePrompt.version,
    promptContentHash: editablePrompt.contentHash,
  };
}
