import "server-only";

import { requireRuntimeChoice, readTrimmedRuntimeEnv } from "@/lib/env/runtime";
import { DomainError } from "@/lib/errors";
import type { VideoModelId, VideoQualityId } from "@/lib/openrouter/models";
import type {
  VideoGeneratorConfig,
  VideoGeneratorProvider,
  VideoGeneratorType,
} from "@/lib/video/types";

export const DEFAULT_HIGGSFIELD_MODEL = "bytedance/seedance-2.5/text-to-video";

export type HiggsfieldCatalogId = "seedance_2_5" | "seedance_2_mini";

export function readVideoGeneratorConfig(): VideoGeneratorConfig {
  return {
    provider: requireRuntimeChoice(
      ["VIDEO_PROVIDER", "VIDEO_GENERATOR_PROVIDER"],
      ["higgsfield"],
      "VIDEO_PROVIDER",
    ),
    type: readHiggsfieldTransport(),
    model: readHiggsfieldModel(),
  };
}

/** Shared Higgsfield transport for image and video generation (API only). */
export function readHiggsfieldTransport(): VideoGeneratorType {
  return requireRuntimeChoice(
    ["HIGGSFIELD_TRANSPORT", "VIDEO_GENERATOR_TYPE"],
    ["api"],
    "HIGGSFIELD_TRANSPORT",
  );
}

export function readHiggsfieldCatalog(): HiggsfieldCatalogId {
  const raw = (
    readTrimmedRuntimeEnv("AI_MODEL_VIDEO") ||
    readTrimmedRuntimeEnv("HIGGSFIELD_MODEL")
  ).toLowerCase();
  if (raw === "seedance_2_5" || raw.includes("seedance-2.5")) {
    return "seedance_2_5";
  }
  if (
    raw === "seedance_2_mini" ||
    raw === "seedance_2" ||
    raw.includes("seedance-2.0")
  ) {
    return "seedance_2_mini";
  }
  throw new DomainError(
    "video_config",
    "Set AI_MODEL_VIDEO to seedance_2_5 or seedance_2_mini.",
  );
}

export function higgsfieldVideoModelFromCatalog(
  catalog = readHiggsfieldCatalog(),
): VideoModelId {
  return catalog === "seedance_2_mini"
    ? "bytedance/seedance-2.0"
    : "bytedance/seedance-2.5";
}

export function readDefaultVideoQuality(): VideoQualityId {
  const raw = readTrimmedRuntimeEnv("VIDEO_QUALITY").toLowerCase();
  if (raw === "480p" || raw === "720p" || raw === "1080p") return raw;
  return "480p";
}

export function configuredVideoModel(): VideoModelId {
  return higgsfieldVideoModelFromCatalog();
}

export function readHiggsfieldModel(): string {
  const model = higgsfieldVideoModelFromCatalog();
  return `${model}/text-to-video`;
}

export function higgsfieldWorkflowFromModel(
  endpoint = readHiggsfieldModel(),
): "text-to-video" | "reference-to-video" {
  return endpoint.endsWith("/reference-to-video")
    ? "reference-to-video"
    : "text-to-video";
}

export function coerceVideoGeneratorProvider(
  value: unknown,
): VideoGeneratorProvider {
  const normalized =
    typeof value === "string" ? value.trim().toLowerCase() : "";
  if (normalized === "higgsfield") return "higgsfield";
  throw new DomainError("video_config", "VIDEO_PROVIDER must be higgsfield.");
}

export function coerceVideoGeneratorType(value: unknown): VideoGeneratorType {
  const normalized =
    typeof value === "string" ? value.trim().toLowerCase() : "";
  if (normalized === "api") return "api";
  throw new DomainError("video_config", "HIGGSFIELD_TRANSPORT must be api.");
}
