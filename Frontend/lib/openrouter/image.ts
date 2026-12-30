import "server-only";
import { withExecutionBrand } from "@/features/provider-settings/runtime";

import { resolveImageModelForProvider } from "@/lib/image/config";
import { generateHiggsfieldImage } from "@/lib/image/higgsfield";
import { generateOpenRouterImage } from "@/lib/image/openrouter";
import {
  applyImageCanvas,
  type ImageQualityId,
  type RequestedImageFormat,
} from "@/features/agents/runs/image-format";
import { logServerInfo } from "@/lib/logging/server";
import {
  coerceImageModel,
  isOpenRouterImageModel,
  type ImageAspectRatioId,
  type ImageModelId,
  type ImageResolutionId,
} from "@/lib/openrouter/models";

export type GenerateImageResult = {
  b64Images: string[];
  provider: "higgsfield" | "openrouter";
  usage: {
    imageCount: number;
    costCents: number;
    model: ImageModelId;
    promptTokens: number | null;
    completionTokens: number | null;
  };
};

export type ImageInputReference = {
  mimeType: "image/png" | "image/jpeg" | "image/webp";
  base64: string;
  id?: string;
  role?: "logo" | "pattern" | "character" | "product" | "reference";
};

export async function generateImage({
  brandId,
  model,
  prompt,
  aspectRatio,
  resolution,
  quality,
  n = 1,
  formats,
  inputReferences = [],
}: {
  brandId: string;
  model: ImageModelId;
  prompt: string;
  aspectRatio?: ImageAspectRatioId;
  resolution?: ImageResolutionId;
  quality?: ImageQualityId;
  n?: number;
  formats?: RequestedImageFormat[];
  inputReferences?: ImageInputReference[];
}): Promise<GenerateImageResult> {
  if (formats && formats.length > 1) {
    const results: GenerateImageResult[] = [];
    for (const item of formats) {
      results.push(
        await generateImage({
          brandId,
          model,
          prompt,
          aspectRatio: item.aspectRatio,
          resolution: item.resolution,
          quality: item.quality,
          n: 1,
          inputReferences,
        }),
      );
    }
    const [first] = results;
    return {
      b64Images: results.flatMap((result) => result.b64Images),
      provider: first.provider,
      usage: {
        imageCount: results.reduce((sum, result) => sum + result.usage.imageCount, 0),
        costCents: results.reduce((sum, result) => sum + result.usage.costCents, 0),
        model: first.usage.model,
        promptTokens: results.reduce<number | null>(
          (sum, result) =>
            result.usage.promptTokens == null
              ? sum
              : (sum ?? 0) + result.usage.promptTokens,
          null,
        ),
        completionTokens: results.reduce<number | null>(
          (sum, result) =>
            result.usage.completionTokens == null
              ? sum
              : (sum ?? 0) + result.usage.completionTokens,
          null,
        ),
      },
    };
  }

  const format: RequestedImageFormat = {
    aspectRatio:
      aspectRatio && aspectRatio !== "auto" ? aspectRatio : undefined,
    resolution: resolution && resolution !== "auto" ? resolution : undefined,
    quality,
  };
  const selectedModel = resolveImageModelForProvider(coerceImageModel(model));
  const canvasPrompt = applyImageCanvas(prompt, format);
  logServerInfo({
    label: "[image] provider",
    metadata: {
      brandId,
      requestedModel: model,
      selectedModel,
      stillCount: inputReferences.length,
    },
  });

  if (isOpenRouterImageModel(selectedModel)) {
    return generateOpenRouterImage({
      brandId,
      model: selectedModel,
      prompt: canvasPrompt,
      aspectRatio: format.aspectRatio,
      resolution: format.resolution,
      quality: format.quality,
      n,
      inputReferences,
    });
  }

  return withExecutionBrand(brandId, () => generateHiggsfieldImage({
    model: selectedModel,
    prompt: canvasPrompt,
    n,
    inputReferences,
    format,
  }));
}
