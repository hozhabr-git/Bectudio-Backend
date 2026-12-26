import "server-only";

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
  assertHiggsfieldTerminalSuccess,
  higgsfieldVideoUrl,
  parseHiggsfieldRequest,
  prepareHiggsfieldSubscribeJob,
} from "@/lib/video/higgsfield";
import { subscribeHiggsfield } from "@/lib/video/higgsfield-sdk";
import type {
  GenerateVideoInput,
  GenerateVideoResult,
  VideoGeneratorStrategy,
  VideoStrategyDeps,
} from "@/lib/video/types";

export class HiggsfieldApiVideoStrategy implements VideoGeneratorStrategy {
  readonly provider = "higgsfield" as const;
  readonly type = "api" as const;

  constructor(private readonly deps: VideoStrategyDeps = {}) {}

  async generate({
    model,
    prompt,
    quality,
    durationSeconds = DEFAULT_VIDEO_DURATION_SECONDS,
    aspectRatio = "16:9",
    referenceImages,
    referenceAssetNames,
  }: GenerateVideoInput): Promise<GenerateVideoResult> {
    const fetchImpl = this.deps.fetch ?? fetch;
    const selectedModel = coerceVideoModel(model);
    const selectedQuality = coerceVideoQuality(quality, selectedModel);
    const selectedDuration = coerceVideoDurationSeconds(
      durationSeconds,
      selectedModel,
    );
    const { workflow, endpointId, input } = await prepareHiggsfieldSubscribeJob({
      model: selectedModel,
      prompt,
      quality: selectedQuality,
      durationSeconds: selectedDuration,
      aspectRatio,
      referenceImages,
      referenceAssetNames,
      promptBinding: "api",
      fetchImpl,
    });

    logServerInfo({
      label: "[video] higgsfield subscribe",
      metadata: {
        requestedModel: model,
        selectedModel,
        workflow,
        endpointId,
        imageUrls: input.image_urls,
        videoUrls: input.video_urls,
        audioUrls: input.audio_urls,
        duration: input.duration,
        resolution: input.resolution,
        aspectRatio: input.aspect_ratio,
        outputFormat: input.output_format,
        generateAudio: input.generate_audio,
      },
    });

    const rawResult = await (this.deps.subscribe
      ? this.deps.subscribe(endpointId, { input, withPolling: true })
      : subscribeHiggsfield(endpointId, {
          input,
          withPolling: true,
          pollIntervalMs: this.deps.pollIntervalMs,
          pollTimeoutMs: this.deps.pollTimeoutMs,
        }));
    const completed =
      rawResult && typeof rawResult === "object"
        ? parseHiggsfieldRequest(JSON.stringify(rawResult))
        : {};
    logServerInfo({
      label: "[video] higgsfield complete",
      metadata: {
        requestId: completed.request_id,
        status: completed.status,
        hasVideoUrl: Boolean(completed.video?.url),
      },
    });
    assertHiggsfieldTerminalSuccess(completed, JSON.stringify(rawResult ?? {}));
    const videoUrl = higgsfieldVideoUrl(completed);
    const videoBytes = await downloadVideoBytes(videoUrl, {}, fetchImpl);
    if (videoBytes.length === 0) {
      throw new Error("Higgsfield returned an empty video file.");
    }

    return {
      videoBytes,
      mimeType: "video/mp4",
      jobId: completed.request_id?.trim() || selectedModel,
      usage: {
        costCents: providerCostCents(
          completed.usage,
          computeVideoCostCents({
            model: selectedModel,
            quality: selectedQuality,
            durationSeconds: selectedDuration,
          }),
        ),
        model: selectedModel,
        quality: selectedQuality,
        durationSeconds: selectedDuration,
      },
    };
  }
}
