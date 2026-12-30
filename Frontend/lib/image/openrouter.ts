import { backendProviderFetch } from "@/lib/backend/provider-fetch";
import "server-only";

import { nearestAspectRatio } from "@/lib/image/canvas";
import { fitSeedreamReferenceBytes } from "@/lib/image/reference-fit";
import { logServerInfo } from "@/lib/logging/server";
import {
  getOpenRouterApiKeyForBrand,
  getOpenRouterRequestHeaders,
} from "@/lib/openrouter/client";
import {
  computeImageCostCents,
  OPENROUTER_GPT_IMAGE_MODEL,
  OPENROUTER_SEEDREAM_IMAGE_MODEL,
  openRouterImageApiModel,
  providerCostCents,
  type OpenRouterImageModelId,
} from "@/lib/openrouter/models";

export const OPENROUTER_IMAGES_URL = "https://openrouter.ai/api/v1/images";
export const OPENROUTER_IMAGE_REFERENCE_LIMIT = 10;
export const OPENROUTER_GPT_IMAGE_REFERENCE_LIMIT = 16;
const OPENROUTER_IMAGE_TIMEOUT_MS = 120_000;

const OPENROUTER_SEEDREAM_ASPECT_RATIOS = [
  "1:1",
  "1:2",
  "2:1",
  "2:3",
  "3:2",
  "3:4",
  "4:3",
  "4:5",
  "5:4",
  "9:16",
  "16:9",
  "9:19.5",
  "19.5:9",
  "9:20",
  "20:9",
  "9:21",
  "21:9",
] as const;

const OPENROUTER_GPT_IMAGE_ASPECT_RATIOS = [
  "1:1",
  "3:2",
  "2:3",
  "4:3",
  "3:4",
  "16:9",
  "9:16",
  "21:9",
  "auto",
  "4:5",
  "5:4",
  "2:1",
  "1:2",
  "3:1",
  "1:3",
] as const;

const OPENROUTER_GPT_IMAGE_QUALITIES = new Set([
  "auto",
  "low",
  "medium",
  "high",
  "xhigh",
  "max",
]);

export type OpenRouterImageReference = {
  mimeType: "image/png" | "image/jpeg" | "image/webp";
  base64: string;
};

type OpenRouterImageResponse = {
  data?: Array<{ b64_json?: string; url?: string }>;
  error?: { message?: string } | string;
  message?: string;
  usage?: {
    cost?: number;
    prompt_tokens?: number;
    completion_tokens?: number;
  };
};

export function openRouterImageReferenceLimit(model: OpenRouterImageModelId) {
  return model === OPENROUTER_GPT_IMAGE_MODEL
    ? OPENROUTER_GPT_IMAGE_REFERENCE_LIMIT
    : OPENROUTER_IMAGE_REFERENCE_LIMIT;
}

export function openRouterSeedreamRequestBody({
  prompt,
  aspectRatio,
  resolution,
  inputReferences = [],
}: {
  prompt: string;
  aspectRatio?: string;
  resolution?: string;
  inputReferences?: OpenRouterImageReference[];
}): Record<string, unknown> {
  return openRouterImageRequestBody({
    model: OPENROUTER_SEEDREAM_IMAGE_MODEL,
    prompt,
    aspectRatio,
    resolution,
    inputReferences,
  });
}

export function openRouterImageRequestBody({
  model,
  prompt,
  aspectRatio,
  resolution,
  quality,
  inputReferences = [],
}: {
  model: OpenRouterImageModelId;
  prompt: string;
  aspectRatio?: string;
  resolution?: string;
  quality?: string;
  inputReferences?: OpenRouterImageReference[];
}): Record<string, unknown> {
  const gpt = model === OPENROUTER_GPT_IMAGE_MODEL;
  const body: Record<string, unknown> = {
    model: openRouterImageApiModel(model),
    prompt,
    response_format: "b64_json",
    output_format: "png",
    n: 1,
  };
  if (aspectRatio) {
    if (gpt) {
      body.aspect_ratio = nearestAspectRatio(
        aspectRatio,
        OPENROUTER_GPT_IMAGE_ASPECT_RATIOS,
      );
    } else if (aspectRatio !== "auto") {
      body.aspect_ratio = nearestAspectRatio(
        aspectRatio,
        OPENROUTER_SEEDREAM_ASPECT_RATIOS,
      );
    }
  }
  if (!gpt) {
    const mappedResolution = openRouterSeedreamResolution(resolution);
    if (mappedResolution) body.resolution = mappedResolution;
  }
  if (gpt && quality) {
    const normalized = quality.trim().toLowerCase();
    if (OPENROUTER_GPT_IMAGE_QUALITIES.has(normalized)) {
      body.quality = normalized;
    }
  }

  const references = inputReferences
    .filter((reference) => reference.base64.trim())
    .slice(0, openRouterImageReferenceLimit(model))
    .map((reference) => ({
      type: "image_url",
      image_url: {
        url: `data:${reference.mimeType};base64,${reference.base64.trim()}`,
      },
    }));
  if (references.length > 0) body.input_references = references;
  return body;
}

async function fitOpenRouterReferences(
  inputReferences: OpenRouterImageReference[],
) {
  const fitted: OpenRouterImageReference[] = [];
  for (const reference of inputReferences) {
    const encoded = reference.base64.trim();
    if (!encoded) continue;
    const bytes = Buffer.from(encoded, "base64");
    const result = await fitSeedreamReferenceBytes(bytes);
    if (result.resized) {
      logServerInfo({
        label: "[image] openrouter seedream reference resized",
        metadata: {
          width: result.width,
          height: result.height,
          pixels: result.width * result.height,
        },
      });
    }
    fitted.push({
      mimeType: result.resized ? result.contentType : reference.mimeType,
      base64: result.resized ? result.bytes.toString("base64") : encoded,
    });
  }
  return fitted;
}

function openRouterSeedreamResolution(resolution: string | undefined) {
  if (!resolution || resolution === "auto") return undefined;
  if (resolution === "2K" || resolution === "4K") return "2K";
  return "1K";
}

export async function generateOpenRouterImage({
  brandId,
  model,
  prompt,
  aspectRatio,
  resolution,
  quality,
  n = 1,
  inputReferences = [],
  fetchImpl = backendProviderFetch,
}: {
  brandId: string;
  model: OpenRouterImageModelId;
  prompt: string;
  aspectRatio?: string;
  resolution?: string;
  quality?: string;
  n?: number;
  inputReferences?: OpenRouterImageReference[];
  fetchImpl?: typeof fetch;
}) {
  const count = Math.max(1, Math.round(n));
  const apiKey = await getOpenRouterApiKeyForBrand(brandId);
  const headers = {
    Authorization: `Bearer ${apiKey}`,
    "Content-Type": "application/json",
    ...getOpenRouterRequestHeaders(),
  };
  const fittedReferences = await fitOpenRouterReferences(inputReferences);
  const body = openRouterImageRequestBody({
    model,
    prompt,
    aspectRatio,
    resolution,
    quality,
    inputReferences: fittedReferences,
  });
  const b64Images: string[] = [];
  let costCents = 0;
  let promptTokens = 0;
  let completionTokens = 0;
  let sawTokens = false;

  logServerInfo({
    label:
      model === OPENROUTER_GPT_IMAGE_MODEL
        ? "[image] openrouter gpt-image"
        : "[image] openrouter seedream",
    metadata: {
      brandId,
      model,
      apiModel: body.model,
      count,
      aspectRatio: body.aspect_ratio ?? "auto",
      resolution: body.resolution ?? "auto",
      quality: body.quality ?? "auto",
      referenceCount: Array.isArray(body.input_references)
        ? body.input_references.length
        : 0,
    },
  });

  for (let index = 0; index < count; index += 1) {
    const response = await fetchImpl(OPENROUTER_IMAGES_URL, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(OPENROUTER_IMAGE_TIMEOUT_MS),
    });
    const raw = await response.text();
    const payload = parseImageResponse(raw);
    if (!response.ok) {
      throw new Error(openRouterImageErrorMessage(payload, raw, response.status));
    }
    const image = payload.data?.[0];
    const encoded = image?.b64_json?.trim();
    if (encoded) {
      b64Images.push(encoded);
    } else if (image?.url) {
      b64Images.push(await downloadImageBase64(image.url, fetchImpl));
    } else {
      throw new Error("OpenRouter returned no image.");
    }
    costCents += providerCostCents(
      payload.usage,
      computeImageCostCents({ model, imageCount: 1 }),
    );
    if (typeof payload.usage?.prompt_tokens === "number") {
      promptTokens += payload.usage.prompt_tokens;
      sawTokens = true;
    }
    if (typeof payload.usage?.completion_tokens === "number") {
      completionTokens += payload.usage.completion_tokens;
      sawTokens = true;
    }
  }

  return {
    b64Images,
    provider: "openrouter" as const,
    usage: {
      imageCount: b64Images.length,
      costCents,
      model,
      promptTokens: sawTokens ? promptTokens : null,
      completionTokens: sawTokens ? completionTokens : null,
    },
  };
}

function parseImageResponse(rawBody: string): OpenRouterImageResponse {
  if (!rawBody) return {};
  try {
    const parsed = JSON.parse(rawBody) as unknown;
    return parsed && typeof parsed === "object"
      ? (parsed as OpenRouterImageResponse)
      : {};
  } catch {
    return {};
  }
}

function openRouterImageErrorMessage(
  payload: OpenRouterImageResponse,
  rawBody: string,
  status: number,
): string {
  if (typeof payload.error === "string" && payload.error.trim()) {
    return payload.error.trim();
  }
  if (
    payload.error &&
    typeof payload.error === "object" &&
    typeof payload.error.message === "string" &&
    payload.error.message.trim()
  ) {
    return payload.error.message.trim();
  }
  if (typeof payload.message === "string" && payload.message.trim()) {
    return payload.message.trim();
  }
  const trimmed = rawBody.trim().replace(/\s+/g, " ").slice(0, 240);
  return trimmed
    ? `OpenRouter image request failed with status ${status}: ${trimmed}`
    : `OpenRouter image request failed with status ${status}.`;
}

async function downloadImageBase64(url: string, fetchImpl: typeof fetch) {
  const response = await fetchImpl(url, {
    method: "GET",
    signal: AbortSignal.timeout(OPENROUTER_IMAGE_TIMEOUT_MS),
  });
  if (!response.ok) {
    throw new Error(
      `OpenRouter image download failed with status ${response.status}.`,
    );
  }
  return Buffer.from(await response.arrayBuffer()).toString("base64");
}
