import "server-only";

import type {
  VideoAspectRatioId,
  VideoModelId,
  VideoQualityId,
} from "@/lib/openrouter/models";

export type VideoGeneratorProvider = "openrouter" | "higgsfield";
/** Higgsfield video/image jobs use the platform API only (no MCP). */
export type VideoGeneratorType = "api";

export type VideoGeneratorConfig = {
  provider: VideoGeneratorProvider;
  type: VideoGeneratorType;
  model: string;
};

export type GenerateVideoInput = {
  brandId: string;
  model: VideoModelId;
  prompt: string;
  quality: VideoQualityId;
  durationSeconds?: number;
  aspectRatio?: VideoAspectRatioId;
  referenceImages?: string[];
  referenceAssetNames?: string[];
};

export type GenerateVideoResult = {
  videoBytes: Buffer;
  mimeType: "video/mp4";
  jobId: string;
  usage: {
    costCents: number;
    model: VideoModelId;
    quality: VideoQualityId;
    durationSeconds: number;
  };
};

export interface VideoGeneratorStrategy {
  readonly provider: VideoGeneratorProvider;
  readonly type: VideoGeneratorType;
  generate(input: GenerateVideoInput): Promise<GenerateVideoResult>;
}

export type VideoStrategyDeps = {
  fetch?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
  pollIntervalMs?: number;
  pollTimeoutMs?: number;
  subscribe?: (
    endpoint: string,
    options: {
      input: Record<string, unknown>;
      withPolling?: boolean;
    },
  ) => Promise<unknown>;
};
