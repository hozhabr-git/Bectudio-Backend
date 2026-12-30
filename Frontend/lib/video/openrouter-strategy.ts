import { backendProviderFetch } from "@/lib/backend/provider-fetch";
import "server-only";

import {
  getOpenRouterApiKeyForBrand,
  getOpenRouterRequestHeaders,
} from "@/lib/openrouter/client";
import { logServerInfo } from "@/lib/logging/server";
import {
  computeVideoCostCents,
  coerceVideoDurationSeconds,
  coerceVideoModel,
  coerceVideoQuality,
  DEFAULT_VIDEO_DURATION_SECONDS,
  providerCostCents,
} from "@/lib/openrouter/models";
import { downloadVideoBytes } from "@/lib/video/download";
import {
  VIDEO_POLL_INTERVAL_MS,
  VIDEO_POLL_TIMEOUT_MS,
  nextPollDelay,
  sleep as defaultSleep,
} from "@/lib/video/poll";
import type {
  GenerateVideoInput,
  GenerateVideoResult,
  VideoGeneratorStrategy,
  VideoStrategyDeps,
} from "@/lib/video/types";

const OPENROUTER_VIDEOS_URL = "https://openrouter.ai/api/v1/videos";

type OpenRouterVideoJob = {
  id?: string;
  polling_url?: string;
  status?: string;
  unsigned_urls?: string[];
  error?: { code?: string | number; message?: string } | string;
  message?: string;
  usage?: unknown;
};

export class OpenRouterVideoStrategy implements VideoGeneratorStrategy {
  readonly provider = "openrouter" as const;
  readonly type = "api" as const;

  constructor(private readonly deps: VideoStrategyDeps = {}) {}

  async generate({
    brandId,
    model,
    prompt,
    quality,
    durationSeconds = DEFAULT_VIDEO_DURATION_SECONDS,
    aspectRatio = "16:9",
  }: GenerateVideoInput): Promise<GenerateVideoResult> {
    const fetchImpl = this.deps.fetch ?? backendProviderFetch;
    const apiKey = await getOpenRouterApiKeyForBrand(brandId);
    const selectedModel = coerceVideoModel(model);
    const selectedQuality = coerceVideoQuality(quality, selectedModel);
    const selectedDuration = coerceVideoDurationSeconds(
      durationSeconds,
      selectedModel,
    );
    const headers = {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      ...getOpenRouterRequestHeaders(),
    };

    logServerInfo({
      label: "[video] openrouter submit",
      metadata: {
        url: OPENROUTER_VIDEOS_URL,
        requestedModel: model,
        selectedModel,
        resolution: selectedQuality,
        duration: selectedDuration,
        aspectRatio,
      },
    });

    const submitResponse = await fetchImpl(OPENROUTER_VIDEOS_URL, {
      method: "POST",
      headers,
      body: JSON.stringify({
        model: selectedModel,
        prompt,
        resolution: selectedQuality,
        duration: selectedDuration,
        aspect_ratio: aspectRatio,
        generate_audio: true,
      }),
    });

    const submitRaw = await submitResponse.text();
    const submitJob = parseVideoJob(submitRaw);
    logServerInfo({
      label: "[video] openrouter accepted",
      metadata: {
        httpStatus: submitResponse.status,
        jobId: submitJob.id,
        status: submitJob.status,
        pollingUrl: submitJob.polling_url,
      },
    });

    if (!submitResponse.ok && submitResponse.status !== 202) {
      throw new Error(
        openRouterVideoErrorMessage(submitJob, submitRaw, submitResponse.status),
      );
    }

    const jobId = submitJob.id?.trim();
    const pollingUrl =
      submitJob.polling_url?.trim() ||
      (jobId ? `${OPENROUTER_VIDEOS_URL}/${jobId}` : "");
    if (!jobId || !pollingUrl) {
      throw new Error("OpenRouter did not return a video job id.");
    }

    const completed = await this.pollVideoJob({
      pollingUrl,
      headers,
      startedAt: Date.now(),
      fetchImpl,
    });

    if (completed.status === "failed") {
      throw new Error(
        openRouterVideoErrorMessage(completed, "", 500) ||
          "Video generation failed.",
      );
    }

    const contentUrl =
      completed.unsigned_urls?.[0]?.trim() ||
      `${OPENROUTER_VIDEOS_URL}/${jobId}/content?index=0`;
    const videoBytes = await downloadVideoBytes(
      contentUrl,
      {
        Authorization: headers.Authorization,
        ...getOpenRouterRequestHeaders(),
      },
      fetchImpl,
    );
    if (videoBytes.length === 0) {
      throw new Error("OpenRouter returned an empty video file.");
    }

    const costCents = providerCostCents(
      completed.usage,
      computeVideoCostCents({
        model: selectedModel,
        quality: selectedQuality,
        durationSeconds: selectedDuration,
      }),
    );

    return {
      videoBytes,
      mimeType: "video/mp4",
      jobId,
      usage: {
        costCents,
        model: selectedModel,
        quality: selectedQuality,
        durationSeconds: selectedDuration,
      },
    };
  }

  private async pollVideoJob({
    pollingUrl,
    headers,
    startedAt,
    fetchImpl,
  }: {
    pollingUrl: string;
    headers: Record<string, string>;
    startedAt: number;
    fetchImpl: typeof fetch;
  }): Promise<OpenRouterVideoJob> {
    const timeoutMs = this.deps.pollTimeoutMs ?? VIDEO_POLL_TIMEOUT_MS;
    const sleep = this.deps.sleep ?? defaultSleep;
    let delay = this.deps.pollIntervalMs ?? VIDEO_POLL_INTERVAL_MS;

    while (Date.now() - startedAt < timeoutMs) {
      await sleep(delay);
      const response = await fetchImpl(pollingUrl, { method: "GET", headers });
      const raw = await response.text();
      const job = parseVideoJob(raw);
      if (!response.ok) {
        throw new Error(openRouterVideoErrorMessage(job, raw, response.status));
      }
      const status = (job.status ?? "").toLowerCase();
      if (status === "completed" || status === "failed") {
        return job;
      }
      delay = nextPollDelay(delay);
    }
    throw new Error(
      "Video generation timed out. Try a shorter clip or a lower quality.",
    );
  }
}

function parseVideoJob(rawBody: string): OpenRouterVideoJob {
  if (!rawBody) return {};
  try {
    const parsed = JSON.parse(rawBody) as unknown;
    return parsed && typeof parsed === "object"
      ? (parsed as OpenRouterVideoJob)
      : {};
  } catch {
    return {};
  }
}

function openRouterVideoErrorMessage(
  payload: OpenRouterVideoJob,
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
    ? `OpenRouter video request failed with status ${status}: ${trimmed}`
    : `OpenRouter video request failed with status ${status}.`;
}
