import "server-only";

import { requireRuntimeChoice, readTrimmedRuntimeEnv } from "@/lib/env/runtime";
import { DomainError } from "@/lib/errors";
import {
  DEFAULT_IMAGE_MODEL,
  isHiggsfieldImageModel,
  isOpenRouterImageModel,
  OPENROUTER_GPT_IMAGE_MODEL,
  OPENROUTER_SEEDREAM_IMAGE_MODEL,
  type HiggsfieldImageModelId,
  type ImageModelId,
} from "@/lib/openrouter/models";

export type ImageGeneratorProvider = "higgsfield";

const IMAGE_ENV_MODELS: Record<string, ImageModelId> = {
  gpt_image_2_6: OPENROUTER_GPT_IMAGE_MODEL,
  "gpt-image-2.6": OPENROUTER_GPT_IMAGE_MODEL,
  "openai/gpt-image-2.6-sunburst": OPENROUTER_GPT_IMAGE_MODEL,
  "openai/gpt-image-2.6-flare": OPENROUTER_GPT_IMAGE_MODEL,
  "marketing-studio/image/flare": OPENROUTER_GPT_IMAGE_MODEL,
  gpt_image_2_5: OPENROUTER_GPT_IMAGE_MODEL,
  "gpt-image-2.5": OPENROUTER_GPT_IMAGE_MODEL,
  flare: OPENROUTER_GPT_IMAGE_MODEL,
  // Legacy Higgsfield Seedream id — image gen uses OpenRouter (no hf auth login).
  "bytedance/seedream/v5/pro": OPENROUTER_SEEDREAM_IMAGE_MODEL,
  seedream: OPENROUTER_SEEDREAM_IMAGE_MODEL,
  [OPENROUTER_SEEDREAM_IMAGE_MODEL]: OPENROUTER_SEEDREAM_IMAGE_MODEL,
};

export function readImageGeneratorProvider(): ImageGeneratorProvider {
  return requireRuntimeChoice(
    ["IMAGE_PROVIDER"],
    ["higgsfield"],
    "IMAGE_PROVIDER",
  );
}

export function readHiggsfieldImageModel(): HiggsfieldImageModelId {
  const raw = (
    readTrimmedRuntimeEnv("AI_MODEL_IMAGE") || readTrimmedRuntimeEnv("IMAGE_MODEL")
  ).toLowerCase();
  // Env aliases now resolve to OpenRouter Seedream; Higgsfield callers still need the CLI id.
  if (
    raw === "bytedance/seedream/v5/pro" ||
    raw === "seedream" ||
    raw === OPENROUTER_SEEDREAM_IMAGE_MODEL
  ) {
    return "bytedance/seedream/v5/pro";
  }
  const model = IMAGE_ENV_MODELS[raw];
  if (!model || !isHiggsfieldImageModel(model)) {
    throw new DomainError(
      "image_config",
      "Set AI_MODEL_IMAGE to bytedance/seedream/v5/pro.",
    );
  }
  return model;
}

export function configuredImageModel(): ImageModelId {
  const raw = (
    readTrimmedRuntimeEnv("AI_MODEL_IMAGE") || readTrimmedRuntimeEnv("IMAGE_MODEL")
  ).toLowerCase();
  if (!raw || raw === "openrouter-seedream") {
    return DEFAULT_IMAGE_MODEL;
  }
  const model = IMAGE_ENV_MODELS[raw];
  if (!model) {
    throw new DomainError(
      "image_config",
      "Set AI_MODEL_IMAGE to bytedance-seed/seedream-5-5, gpt_image_2_6, or bytedance/seedream/v5/pro.",
    );
  }
  return model;
}

export function resolveImageModelForProvider(model: ImageModelId): ImageModelId {
  // Seedream on Higgsfield needs interactive `hf auth login`. Production uses OpenRouter.
  if (model === "bytedance/seedream/v5/pro") {
    return OPENROUTER_SEEDREAM_IMAGE_MODEL;
  }
  if (isHiggsfieldImageModel(model) || isOpenRouterImageModel(model)) return model;
  throw new DomainError(
    "image_config",
    "Image model must be gpt_image_2_6, bytedance/seedream/v5/pro, or bytedance-seed/seedream-5-5.",
  );
}
