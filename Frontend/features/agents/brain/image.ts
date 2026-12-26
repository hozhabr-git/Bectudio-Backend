import "server-only";

import {
  generateBrandBrainImageResponse,
  getBrandBrainModel,
} from "@/features/agents/brain/llm";
import { getBrandBrainWorkspace } from "@/features/agents/brain/queries";
import { getLayeredBrandInstruction } from "@/features/agents/instructions/queries";
import { brandBrainProvider } from "@/features/agents/brain/schema";
import type { BrandBrainImageRunResult } from "@/features/agents/brain/types";
import type { UserProfile } from "@/features/auth/types";
import {
  createAgentImageSignedUrls,
  uploadAgentHistoryImage,
} from "@/features/agents/runs/image-storage";
import { getBrandModelDefaults } from "@/features/agents/runs/services";
import {
  buildBrandImageReferenceInstructions,
  getBrandImageReferences,
} from "@/features/brand-assets/generation";
import {
  attachRunUsage,
  recordRunUsage,
  withRunUsageReservation,
} from "@/features/openrouter/usage";
import {
  coerceImageAspectRatio,
  coerceImageModel,
  coerceImageResolution,
  computeImageCostCents,
  isImageModelId,
  resolveGptImage2Size,
} from "@/lib/openrouter/models";
import { logAudit } from "@/lib/audit/logAudit";
import { DomainError, isDomainErrorWithCode } from "@/lib/errors";
import { createAdminClient } from "@/lib/supabase/admin";

const CODE = "brand_brain_image_service";

export function isBrandBrainImageServiceError(
  error: unknown,
): error is DomainError {
  return isDomainErrorWithCode(error, CODE);
}

function imageError(message: string): never {
  throw new DomainError(CODE, message);
}

// Kept for catalog compatibility. Prompt resolution now ignores per-agent
// overrides and returns the single OpenAI-style brand prompt.
async function resolveImageInstructionAgentId(
  fallbackAgentId: string,
): Promise<string> {
  const admin = createAdminClient();
  const { data } = await admin
    .from("agents")
    .select("id")
    .eq("key", "IMAGE_GENERATOR")
    .maybeSingle<{ id: string }>();
  return data?.id ?? fallbackAgentId;
}

// In-chat image generation uses one OpenAI Responses request. GPT-5.4 mini sees
// the raw user request, searches the brand vector store, receives the selected
// visual references, and calls GPT Image 2 directly. There is deliberately no
// intermediate prompt optimizer that can expand the user's requested content.
export async function runBrandBrainImage({
  profile,
  prompt,
  imageModel,
  imageAspectRatio,
  imageResolution,
}: {
  profile: UserProfile;
  prompt: string;
  // Optional user-selected image model. Falls back to the brand default when
  // omitted or when the supplied id is not a recognised image model.
  imageModel?: string;
  imageAspectRatio?: string;
  imageResolution?: string;
}): Promise<BrandBrainImageRunResult> {
  const workspace = await getBrandBrainWorkspace(profile.id);
  const { access, agent, readiness } = workspace;

  if (!access || !agent || !readiness.isReady) {
    imageError(readiness.message);
  }

  const brandId = access.brandId;

  const instructionAgentId = await resolveImageInstructionAgentId(agent.id);
  const [instruction, defaults, imageReferences] = await Promise.all([
    // Full brand identity (brand-wide) plus any image-specific override, layered.
    getLayeredBrandInstruction({ brandId, agentId: instructionAgentId }),
    getBrandModelDefaults(brandId),
    getBrandImageReferences({ brandId, prompt }).catch(() =>
      imageError(
        "Brand visual references could not be loaded. Ask an admin to verify the brand assets.",
      ),
    ),
  ]);
  const visualAssetInstructions = buildBrandImageReferenceInstructions(
    imageReferences,
  );

  // Honour the user's image controls from the chat composer; fall back to the
  // brand defaults for unknown or omitted ids.
  const selectedImageModel =
    imageModel && isImageModelId(imageModel)
      ? coerceImageModel(imageModel)
      : defaults.image;
  const selectedAspectRatio = coerceImageAspectRatio(
    imageAspectRatio,
    selectedImageModel,
  );
  const selectedResolution = coerceImageResolution(
    imageResolution,
    selectedImageModel,
    selectedAspectRatio,
  );
  const orchestrationModel = getBrandBrainModel();

  const startedAt = Date.now();
  const generationStage = await withRunUsageReservation({
    brandId,
    kind: "IMAGE",
    operation: async (reservation) => {
      const result = await generateBrandBrainImageResponse({
        prompt,
        brandId,
        instruction,
        visualAssetInstructions,
        imageReferences,
        aspectRatio: selectedAspectRatio,
        resolution: selectedResolution,
        imageSize: resolveGptImage2Size(selectedAspectRatio),
        model: orchestrationModel,
      });
      const imageCostCents = computeImageCostCents({
        model: selectedImageModel,
        imageCount: result.b64Images.length,
      });
      const usageId = await recordRunUsage({
        reservation,
        kind: "IMAGE",
        model: result.usage.model,
        promptTokens: result.usage.promptTokens,
        completionTokens: result.usage.completionTokens,
        imageCount: result.b64Images.length,
        costCents: result.usage.costCents + imageCostCents,
      });
      return { ...result, usageId };
    },
  });
  const { b64Images, retrievedSources, displaySources } = generationStage;
  const latencyMs = Math.max(0, Date.now() - startedAt);

  if (b64Images.length === 0) {
    imageError("Image model did not return any images.");
  }

  const answer = `Generated ${b64Images.length} image(s).`;
  const responseId = generationStage.responseId;
  const admin = createAdminClient();

  // Insert first to obtain the run id, which scopes the storage path.
  const { data: inserted, error: insertError } = await admin
    .from("agent_runs")
    .insert({
      brand_id: brandId,
      agent_id: agent.id,
      user_id: profile.id,
      input: {
        prompt,
        mode: "image",
        image_model: selectedImageModel,
        image_aspect_ratio: selectedAspectRatio,
        image_resolution: selectedResolution,
        orchestration_model: orchestrationModel,
        generation_pipeline: "responses_direct",
        image_reference_roles: imageReferences.map(({ role, name }) => ({
          role,
          name,
        })),
      },
      output: { answer, response_id: responseId },
      provider: brandBrainProvider,
      model: selectedImageModel,
      retrieved_sources: retrievedSources,
      cost: null,
      latency_ms: latencyMs,
    })
    .select("id")
    .single();

  if (insertError) {
    throw insertError;
  }

  const runId = (inserted as { id: string }).id;

  const imagePaths: string[] = [];
  for (let i = 0; i < b64Images.length; i += 1) {
    const storagePath = `${brandId}/${runId}/${i}.jpg`;
    await uploadAgentHistoryImage({
      storagePath,
      imageBytes: Buffer.from(b64Images[i], "base64"),
    });
    imagePaths.push(storagePath);
  }

  const { error: outputError } = await admin
    .from("agent_runs")
    .update({
      output: {
        answer,
        response_id: responseId,
        image_prompt: prompt,
        image_prompt_source: "user",
        image_paths: imagePaths,
        image_model: selectedImageModel,
        image_aspect_ratio: selectedAspectRatio,
        image_resolution: selectedResolution,
        generation_pipeline: "responses_direct",
        image_reference_roles: imageReferences.map(({ role, name }) => ({
          role,
          name,
        })),
        text_model: generationStage.usage.model,
      },
    })
    .eq("id", runId);
  if (outputError) {
    throw outputError;
  }

  await attachRunUsage({
    runId,
    usageIds: [generationStage.usageId],
  });

  await logAudit({
    actorUserId: profile.id,
    actorRole: profile.global_role,
    brandId,
    action: "agent_run_created",
    entityType: "agent_run",
    entityId: runId,
    before: null,
    after: {
      brand_id: brandId,
      agent_id: agent.id,
      run_id: runId,
      mode: "image",
      model: selectedImageModel,
      image_aspect_ratio: selectedAspectRatio,
      image_resolution: selectedResolution,
    },
  });

  const images = await createAgentImageSignedUrls(imagePaths);

  return { runId, imagePrompt: prompt, images, imagePaths, sources: displaySources };
}
