import "server-only";

import { downloadVideoBytes } from "@/lib/video/download";
import {
  assertHiggsfieldTerminalSuccess,
  higgsfieldImageUrl,
} from "@/lib/video/higgsfield";
import { subscribeHiggsfield } from "@/lib/video/higgsfield-sdk";
import { resolveHiggsfieldMediaUrls } from "@/lib/video/higgsfield-upload";
import {
  bindSeedanceReferencePrompt,
  ensurePromptMentions,
} from "@/lib/video/prompt-tags";
import { DomainError } from "@/lib/errors";
import { logServerInfo } from "@/lib/logging/server";
import { higgsfieldImageCanvas, type ImageCanvasRequest } from "@/lib/image/canvas";
import {
  computeImageCostCents,
  higgsfieldImageEndpoint,
  OPENROUTER_SEEDREAM_IMAGE_MODEL,
  type HiggsfieldImageModelId,
} from "@/lib/openrouter/models";

export const HIGGSFIELD_IMAGE_URL_LIMIT = 16;
export const HIGGSFIELD_SEEDREAM_IMAGE_URL_LIMIT = 10;
/** Marketing Studio Image rejects prompts longer than this. */
export const HIGGSFIELD_PROMPT_MAX_CHARS = 5000;

/** Keep the scene brief; trim from the end (locks) at a safe boundary. */
export function fitHiggsfieldPrompt(
  prompt: string,
  maxChars = HIGGSFIELD_PROMPT_MAX_CHARS,
): string {
  const text = prompt.replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  if (text.length <= maxChars) return text;

  let cut = text.slice(0, maxChars);
  const minKeep = Math.floor(maxChars * 0.6);
  const newline = cut.lastIndexOf("\n");
  if (newline >= minKeep) {
    cut = cut.slice(0, newline);
  } else {
    const sentence = Math.max(
      cut.lastIndexOf(". "),
      cut.lastIndexOf("! "),
      cut.lastIndexOf("? "),
    );
    if (sentence >= minKeep) {
      cut = cut.slice(0, sentence + 1);
    } else {
      const partialTag = cut.search(/\[Image\d*$/i);
      if (partialTag >= 0) cut = cut.slice(0, partialTag);
    }
  }
  return cut.trim();
}

export type HiggsfieldImageStillInput = {
  id?: string;
  mimeType: "image/png" | "image/jpeg" | "image/webp";
  base64: string;
  role?: string;
};

export type HiggsfieldImageReference = {
  id: string;
  url: string;
  role?: string;
};

export function higgsfieldImageUsesImageUrls(model: string) {
  return (
    model.startsWith("marketing-studio/image/") ||
    model.includes("seedream") ||
    model.includes("gpt_image")
  );
}

export function higgsfieldImageReferenceLimit(model: string) {
  return model.includes("seedream") || model.includes("gpt_image")
    ? HIGGSFIELD_SEEDREAM_IMAGE_URL_LIMIT
    : HIGGSFIELD_IMAGE_URL_LIMIT;
}

export function buildHiggsfieldImageInput({
  model,
  prompt,
  references = [],
  format,
}: {
  model: string;
  prompt: string;
  references?: HiggsfieldImageReference[];
  format?: ImageCanvasRequest;
}): Record<string, unknown> {
  const canvas = higgsfieldImageCanvas(model, format ?? {});
  if (higgsfieldImageUsesImageUrls(model) && references.length > 0) {
    const limited = references.slice(0, higgsfieldImageReferenceLimit(model));
    const names = limited.map((reference) => reference.id);
    const input: Record<string, unknown> = {
      prompt: fitHiggsfieldPrompt(
        bindSeedanceReferencePrompt(
          ensurePromptMentions(prompt, names),
          names,
          limited.length,
          { keepNameTags: true, keepUnknownTags: true },
        ),
      ),
      image_urls: limited.map((reference) => reference.url),
      ...canvas,
    };
    if (model.startsWith("marketing-studio/image/") || model.includes("gpt_image")) {
      input.enhance_prompt = false;
    }
    return input;
  }

  return { prompt: fitHiggsfieldPrompt(prompt), ...canvas };
}

function stillsFromInputReferences(inputReferences: HiggsfieldImageStillInput[]) {
  return inputReferences.flatMap((reference, index) => {
    const base64 = reference.base64.trim();
    if (!base64) return [];
    return [
      {
        id: reference.id?.trim() || `image${index + 1}`,
        source: `data:${reference.mimeType};base64,${base64}`,
        role: reference.role,
      },
    ];
  });
}

export async function generateHiggsfieldImage({
  model,
  prompt,
  n = 1,
  inputReferences = [],
  format,
}: {
  model: HiggsfieldImageModelId;
  prompt: string;
  n?: number;
  inputReferences?: HiggsfieldImageStillInput[];
  format?: ImageCanvasRequest;
}) {
  const count = Math.max(1, Math.round(n));
  const endpoint = higgsfieldImageEndpoint(model);
  const stills = stillsFromInputReferences(inputReferences);
  // Seedream previously used `higgsfield` CLI OAuth (`hf auth login`). That path is
  // disabled — callers must go through OpenRouter via resolveImageModelForProvider.
  if (model.includes("seedream")) {
    throw new DomainError(
      "image_config",
      `Seedream image generation requires OpenRouter (${OPENROUTER_SEEDREAM_IMAGE_MODEL}).`,
    );
  }
  const uploaded = higgsfieldImageUsesImageUrls(model)
    ? await resolveHiggsfieldMediaUrls(stills)
    : [];
  const stillById = new Map(stills.map((still) => [still.id, still]));
  const references: HiggsfieldImageReference[] = uploaded
    .slice(0, higgsfieldImageReferenceLimit(model))
    .map((still) => ({
      id: still.id,
      url: still.url,
      role: stillById.get(still.id)?.role,
    }));
  const input = buildHiggsfieldImageInput({
    model,
    prompt,
    references,
    format,
  });
  const b64Images: string[] = [];

  logServerInfo({
    label: "[image] higgsfield generate",
    metadata: {
      endpoint,
      transport: "api",
      imageUrls: input.image_urls,
      aspectRatio: input.aspect_ratio,
      resolution: input.resolution,
      quality: input.quality,
      stillNames: stills.map((still) => still.id),
    },
  });

  for (let index = 0; index < count; index += 1) {
    const payload = await subscribeHiggsfield(endpoint, {
      input,
      withPolling: true,
    });
    assertHiggsfieldTerminalSuccess(payload);
    const url = higgsfieldImageUrl(payload);
    const bytes = await downloadVideoBytes(url);
    b64Images.push(bytes.toString("base64"));
  }

  return {
    b64Images,
    provider: "higgsfield" as const,
    usage: {
      imageCount: b64Images.length,
      costCents: computeImageCostCents({
        model,
        imageCount: b64Images.length,
      }),
      model,
      promptTokens: null,
      completionTokens: null,
    },
  };
}

