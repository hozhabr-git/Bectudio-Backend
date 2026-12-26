import "server-only";

import { readTrimmedRuntimeEnv } from "@/lib/env/runtime";
import { installPublicDnsDispatcher, publicDnsFetch } from "@/lib/net/public-dns";
import { resolveHiggsfieldMcpAccessToken } from "@/lib/video/higgsfield-mcp-auth";
import { DomainError, isDomainErrorWithCode } from "@/lib/errors";
import type {
  VideoAspectRatioId,
  VideoModelId,
  VideoQualityId,
} from "@/lib/openrouter/models";
import {
  bindHiggsfieldVideoPrompt,
  collectHiggsfieldVideoReferences,
  extractHiggsfieldMediaUrls,
  hasHiggsfieldReferenceMedia,
  normalizeHiggsfieldElementName,
  type HiggsfieldElementRef,
  type HiggsfieldPromptBinding,
  type HiggsfieldPromptMedia,
} from "@/lib/video/prompt-tags";

export const HIGGSFIELD_API_BASE_URL = "https://api.higgsfield.ai";
export const HIGGSFIELD_MCP_URL = "https://mcp.higgsfield.ai/mcp";
export const HIGGSFIELD_TERMINAL_STATUSES = new Set([
  "completed",
  "failed",
  "nsfw",
  "canceled",
]);

export type HiggsfieldVideoWorkflow = "text-to-video" | "reference-to-video";

const HIGGSFIELD_TEXT_TO_VIDEO: Partial<Record<VideoModelId, string>> = {
  "bytedance/seedance-2.0": "bytedance/seedance-2.0/text-to-video",
};

export type HiggsfieldRequest = {
  status?: string;
  request_id?: string;
  status_url?: string;
  cancel_url?: string;
  video?: { url?: string };
  images?: Array<{ url?: string }>;
  error?: { code?: string | number; message?: string } | string;
  detail?: unknown;
  message?: string;
  usage?: unknown;
  jobs?: unknown;
  isCompleted?: boolean;
};

export function getHiggsfieldCredentials(): string {
  // HF_CREDENTIALS is KEY_ID:KEY_SECRET. When it is set, HIGGSFIELD_SECRET_KEY
  // and other split Higgsfield env vars are ignored.
  const combined =
    readTrimmedRuntimeEnv("HF_CREDENTIALS") ||
    readTrimmedRuntimeEnv("HF_KEY");
  if (combined) return combined;

  const keyId = readTrimmedRuntimeEnv("HF_API_KEY_ID");
  const secret = readTrimmedRuntimeEnv("HF_API_KEY_SECRET");
  if (keyId && secret) return `${keyId}:${secret}`;

  throw new DomainError(
    "higgsfield_config",
    "Higgsfield credentials are required. Set HF_CREDENTIALS to KEY_ID:KEY_SECRET.",
  );
}

export function isHiggsfieldRequestError(error: unknown): error is DomainError {
  return isDomainErrorWithCode(error, "higgsfield_request");
}

export function isHiggsfieldConfigError(error: unknown): error is DomainError {
  return isDomainErrorWithCode(error, "higgsfield_config");
}

export function getHiggsfieldWorkspaceId(): string {
  return (
    readTrimmedRuntimeEnv("HIGGSFIELD_WORKSPACE_ID") ||
    readTrimmedRuntimeEnv("HF_WORKSPACE_ID")
  );
}

export function getHiggsfieldAuthHeaders(): Record<string, string> {
  const headers: Record<string, string> = {
    Authorization: `Key ${getHiggsfieldCredentials()}`,
  };
  const workspaceId = getHiggsfieldWorkspaceId();
  if (workspaceId) headers["HF-Workspace-Id"] = workspaceId;
  return headers;
}

export function getHiggsfieldMcpUrl(): string {
  return readTrimmedRuntimeEnv("HF_MCP_URL") || HIGGSFIELD_MCP_URL;
}

export async function getHiggsfieldMcpAuthHeaders(): Promise<Record<string, string>> {
  installPublicDnsDispatcher();
  const accessToken = await resolveHiggsfieldMcpAccessToken(publicDnsFetch);
  return { Authorization: `Bearer ${accessToken}` };
}

export function higgsfieldSupportsReferenceMedia(model: VideoModelId) {
  return model === "bytedance/seedance-2.5" || model === "bytedance/seedance-2.0";
}

export function resolveHiggsfieldWorkflow(
  model: VideoModelId,
  promptOrMedia: string | HiggsfieldPromptMedia,
): HiggsfieldVideoWorkflow {
  if (!higgsfieldSupportsReferenceMedia(model)) return "text-to-video";
  const media =
    typeof promptOrMedia === "string"
      ? extractHiggsfieldMediaUrls(promptOrMedia)
      : promptOrMedia;
  return hasHiggsfieldReferenceMedia(media)
    ? "reference-to-video"
    : "text-to-video";
}

export function higgsfieldEndpointId(
  model: VideoModelId,
  workflow: HiggsfieldVideoWorkflow = "text-to-video",
): string {
  if (workflow === "reference-to-video" && higgsfieldSupportsReferenceMedia(model)) {
    return `${model}/reference-to-video`;
  }
  return HIGGSFIELD_TEXT_TO_VIDEO[model] ?? `${model}/text-to-video`;
}

export function higgsfieldVideoEndpoint(
  model: VideoModelId,
  hasReferences: boolean,
) {
  return higgsfieldEndpointId(
    model,
    hasReferences ? "reference-to-video" : "text-to-video",
  );
}

export function higgsfieldStatusUrl(requestId: string, statusUrl?: string) {
  const trimmedId = requestId.trim();
  const fromResponse = statusUrl?.trim() ?? "";
  if (fromResponse && !fromResponse.includes("platform.higgsfield.ai")) {
    return fromResponse;
  }
  return `${HIGGSFIELD_API_BASE_URL}/requests/${trimmedId}/status`;
}

export function higgsfieldResolution(
  model: VideoModelId,
  quality: VideoQualityId,
): VideoQualityId {
  if (model === "bytedance/seedance-2.5" && quality === "1080p") {
    return "720p";
  }
  return quality;
}

export function higgsfieldDurationSeconds(
  model: VideoModelId,
  durationSeconds: number,
): number {
  const minimum = model.startsWith("bytedance/seedance") ? 4 : 1;
  return Math.max(minimum, durationSeconds);
}

export function higgsfieldVideoInput({
  prompt,
  duration,
  resolution,
  aspectRatio,
  workflow = "text-to-video",
  imageUrls = [],
  videoUrls = [],
  audioUrls = [],
}: {
  prompt: string;
  duration: number;
  resolution: VideoQualityId;
  aspectRatio: VideoAspectRatioId;
  workflow?: HiggsfieldVideoWorkflow;
  imageUrls?: string[];
  videoUrls?: string[];
  audioUrls?: string[];
}) {
  const input: Record<string, unknown> = {
    prompt,
    duration,
    resolution,
    aspect_ratio: aspectRatio,
    bitrate_mode: "high",
    generate_audio: true,
  };

  if (workflow === "text-to-video") {
    input.output_format = "mp4";
  }

  if (workflow === "reference-to-video") {
    if (imageUrls.length > 0) input.image_urls = imageUrls;
    if (videoUrls.length > 0) input.video_urls = videoUrls;
    if (audioUrls.length > 0) input.audio_urls = audioUrls;
  }

  return input as {
    prompt: string;
    duration: number;
    resolution: VideoQualityId;
    aspect_ratio: string;
    bitrate_mode: string;
    generate_audio: boolean;
    output_format?: string;
    image_urls?: string[];
    video_urls?: string[];
    audio_urls?: string[];
  };
}

export function buildHiggsfieldVideoInput({
  prompt,
  model,
  duration,
  aspectRatio,
  resolution,
  references = [],
  videoUrls = [],
  audioUrls = [],
}: {
  prompt: string;
  model: string;
  duration: number;
  aspectRatio: VideoAspectRatioId;
  resolution: VideoQualityId;
  references?: string[];
  videoUrls?: string[];
  audioUrls?: string[];
}) {
  const workflow: HiggsfieldVideoWorkflow = model.endsWith("/reference-to-video")
    ? "reference-to-video"
    : "text-to-video";
  return higgsfieldVideoInput({
    prompt,
    duration,
    resolution,
    aspectRatio,
    workflow,
    imageUrls: references,
    videoUrls,
    audioUrls,
  });
}

export async function prepareHiggsfieldSubscribeJob({
  model,
  prompt,
  quality,
  durationSeconds,
  aspectRatio = "16:9",
  referenceImages,
  referenceAssetNames,
  promptBinding = "api",
  elements = [],
  fetchImpl = fetch,
}: {
  model: VideoModelId;
  prompt: string;
  quality: VideoQualityId;
  durationSeconds: number;
  aspectRatio?: VideoAspectRatioId;
  referenceImages?: string[];
  referenceAssetNames?: string[];
  promptBinding?: HiggsfieldPromptBinding;
  elements?: HiggsfieldElementRef[];
  fetchImpl?: typeof fetch;
}) {
  const media = extractHiggsfieldMediaUrls(prompt);
  const collected = collectHiggsfieldVideoReferences(prompt, {
    images: referenceImages,
    names: referenceAssetNames,
  });
  const boundElementNames = new Set(
    elements
      .filter((element) => !element.status || element.status === "completed")
      .map((element) => normalizeHiggsfieldElementName(element.name)),
  );
  const stillsForUpload = collected.stills.filter(
    (still) => !boundElementNames.has(normalizeHiggsfieldElementName(still.id)),
  );
  const { resolveHiggsfieldMediaUrls } = await import("@/lib/video/higgsfield-upload");
  const resolved = await resolveHiggsfieldMediaUrls(stillsForUpload, fetchImpl);
  const references = resolved.map((still) => still.url);
  const hasReferences =
    references.length > 0 ||
    media.videoUrls.length > 0 ||
    media.audioUrls.length > 0;
  const useReferenceToVideo =
    higgsfieldSupportsReferenceMedia(model) && hasReferences;
  const endpointId = higgsfieldVideoEndpoint(model, useReferenceToVideo);
  const jobPrompt = bindHiggsfieldVideoPrompt({
    prompt,
    stillNames: resolved.map((still) => still.id),
    stillCount: references.length,
    binding: promptBinding,
    elements,
  });
  const input = buildHiggsfieldVideoInput({
    prompt: jobPrompt,
    model: endpointId,
    duration: higgsfieldDurationSeconds(model, durationSeconds),
    aspectRatio,
    resolution: higgsfieldResolution(model, quality),
    references,
    videoUrls: media.videoUrls,
    audioUrls: media.audioUrls,
  });

  return {
    media,
    workflow: useReferenceToVideo
      ? ("reference-to-video" as const)
      : ("text-to-video" as const),
    endpointId,
    input,
    prompt: jobPrompt,
    references,
  };
}

export function higgsfieldTextToVideoInput({
  prompt,
  duration,
  resolution,
  aspectRatio,
}: {
  prompt: string;
  duration: number;
  resolution: VideoQualityId;
  aspectRatio: VideoAspectRatioId;
}) {
  return higgsfieldVideoInput({
    prompt,
    duration,
    resolution,
    aspectRatio,
  });
}

export function parseHiggsfieldRequest(rawBody: string): HiggsfieldRequest {
  if (!rawBody) return {};
  try {
    const parsed = JSON.parse(rawBody) as unknown;
    return parsed && typeof parsed === "object"
      ? normalizeHiggsfieldRequest(parsed as HiggsfieldRequest)
      : {};
  } catch {
    return {};
  }
}

export function normalizeHiggsfieldRequest(
  payload: HiggsfieldRequest,
): HiggsfieldRequest {
  const record = payload as Record<string, unknown>;
  const jobs = Array.isArray(payload.jobs) ? payload.jobs : [];
  const firstJob =
    jobs[0] && typeof jobs[0] === "object"
      ? (jobs[0] as Record<string, unknown>)
      : null;
  const results =
    firstJob?.results && typeof firstJob.results === "object"
      ? (firstJob.results as Record<string, unknown>)
      : {};
  const raw =
    results.raw && typeof results.raw === "object"
      ? (results.raw as Record<string, unknown>)
      : {};
  const nestedVideo =
    asUrl(payload.video?.url) ||
    asUrl(raw.url) ||
    asUrl(
      results.min && typeof results.min === "object"
        ? (results.min as { url?: unknown }).url
        : undefined,
    ) ||
    asUrl(
      results.video && typeof results.video === "object"
        ? (results.video as { url?: unknown }).url
        : undefined,
    );

  const nestedStatus = [
    payload.status,
    firstJob && typeof firstJob.status === "string" ? firstJob.status : "",
    typeof record.state === "string" ? record.state : "",
  ]
    .find((value) => typeof value === "string" && value.trim())
    ?.toLowerCase();

  const completed =
    payload.isCompleted === true || Boolean(nestedVideo) || nestedStatus === "completed";

  return {
    ...payload,
    status: completed ? "completed" : nestedStatus || payload.status,
    request_id:
      payload.request_id?.trim() ||
      (typeof firstJob?.id === "string" ? firstJob.id : undefined),
    video: nestedVideo ? { url: nestedVideo } : payload.video,
  };
}

function asUrl(value: unknown): string {
  return typeof value === "string" && /^https?:\/\//i.test(value.trim())
    ? value.trim()
    : "";
}

export function higgsfieldVideoUrl(payload: HiggsfieldRequest): string {
  const url = payload.video?.url?.trim();
  if (url) return url;
  throw new Error("Higgsfield did not return a video URL.");
}

export function higgsfieldImageUrl(payload: HiggsfieldRequest): string {
  const imageUrl = payload.images?.find((image) => image.url?.trim())?.url?.trim();
  if (imageUrl) return imageUrl;
  const rawUrl = payload.video?.url?.trim();
  if (rawUrl) return rawUrl;
  throw new Error("Higgsfield did not return an image URL.");
}

export const HIGGSFIELD_PROMPT_TOO_LONG_MESSAGE =
  "This generation prompt is too long for the image model. Shorten the brief and try again.";

export const HIGGSFIELD_INPUT_REJECTED_MESSAGE =
  "Higgsfield rejected this generation request. Check the prompt and references, then try again.";

/** Turn raw BadInput / validation dumps into a short user-facing message. */
export function semanticHiggsfieldInputError(message: string): string {
  const text = message.trim().replace(/\s+/g, " ");
  if (!text) return HIGGSFIELD_INPUT_REJECTED_MESSAGE;

  const lower = text.toLowerCase();
  const mentionsPrompt = /\bprompt\b/.test(lower) || /^prompt\s*[:=]/i.test(text);
  const lengthHint =
    /(too long|at most \d+|max(?:imum)?(?:\s+length)?|maxlength|ensure this value has at most|characters?)/i.test(
      text,
    );

  if (mentionsPrompt && lengthHint) {
    return HIGGSFIELD_PROMPT_TOO_LONG_MESSAGE;
  }

  // Higgsfield often echoes `prompt: '...entire brief...'` on BadInputError.
  if (
    /^prompt\s*[:=]/i.test(text) ||
    (text.length > 280 &&
      (/@[A-Za-z0-9_-]+/.test(text) || /\[Image\d+\]/i.test(text)))
  ) {
    return HIGGSFIELD_PROMPT_TOO_LONG_MESSAGE;
  }

  if (text.length > 280) {
    return HIGGSFIELD_INPUT_REJECTED_MESSAGE;
  }

  return text;
}

export function higgsfieldErrorMessage(
  payload: HiggsfieldRequest,
  rawBody: string,
  status: number,
): string {
  const statusLabel = (payload.status ?? "").toLowerCase();
  if (statusLabel === "nsfw") {
    return "Video generation was rejected by content moderation.";
  }
  if (statusLabel === "canceled") {
    return "Video generation was canceled.";
  }
  if (typeof payload.error === "string" && payload.error.trim()) {
    const errorText = payload.error.trim();
    if (/^generation failed\.?$/i.test(errorText)) {
      return "Higgsfield could not generate this image. Try again with smaller product reference photos.";
    }
    return semanticHiggsfieldInputError(errorText);
  }
  if (
    payload.error &&
    typeof payload.error === "object" &&
    typeof payload.error.message === "string" &&
    payload.error.message.trim()
  ) {
    const errorText = payload.error.message.trim();
    if (/^generation failed\.?$/i.test(errorText)) {
      return "Higgsfield could not generate this image. Try again with smaller product reference photos.";
    }
    return semanticHiggsfieldInputError(errorText);
  }
  if (typeof payload.message === "string" && payload.message.trim()) {
    return semanticHiggsfieldInputError(payload.message.trim());
  }
  if (typeof payload.detail === "string" && payload.detail.trim()) {
    return semanticHiggsfieldInputError(payload.detail.trim());
  }
  if (Array.isArray(payload.detail)) {
    const parts = payload.detail
      .map((item) => {
        if (typeof item === "string" && item.trim()) return item.trim();
        if (!item || typeof item !== "object") return "";
        const record = item as { loc?: unknown; msg?: unknown; message?: unknown };
        const msg =
          typeof record.msg === "string"
            ? record.msg.trim()
            : typeof record.message === "string"
              ? record.message.trim()
              : "";
        const loc = Array.isArray(record.loc)
          ? record.loc.filter((part) => typeof part === "string").join(".")
          : "";
        if (loc && msg) return `${loc}: ${msg}`;
        return msg;
      })
      .filter(Boolean);
    if (parts.length > 0) {
      return semanticHiggsfieldInputError(parts.join("; "));
    }
  }
  const trimmed = rawBody.trim().replace(/\s+/g, " ").slice(0, 240);
  return trimmed
    ? `Higgsfield request failed with status ${status}: ${trimmed}`
    : `Higgsfield request failed with status ${status}.`;
}

export function assertHiggsfieldTerminalSuccess(
  payload: HiggsfieldRequest,
  rawBody = "",
) {
  const status = (payload.status ?? "").toLowerCase();
  if (status === "completed") return;
  if (HIGGSFIELD_TERMINAL_STATUSES.has(status)) {
    throw new DomainError(
      "higgsfield_request",
      higgsfieldErrorMessage(payload, rawBody, 500),
    );
  }
}
