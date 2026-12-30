import "server-only";
import { withExecutionBrand } from "@/features/provider-settings/runtime";

import { logServerInfo } from "@/lib/logging/server";
import { readVideoGeneratorConfig } from "@/lib/video/config";
import { createVideoGeneratorStrategy } from "@/lib/video/factory";
import type {
  GenerateVideoInput,
  GenerateVideoResult,
  VideoStrategyDeps,
} from "@/lib/video/types";

export async function generateVideo(
  input: GenerateVideoInput,
  deps: VideoStrategyDeps = {},
): Promise<GenerateVideoResult> {
  const config = readVideoGeneratorConfig();
  const strategy = createVideoGeneratorStrategy(config, deps);
  logServerInfo({
    label: "[video] strategy",
    metadata: {
      provider: config.provider,
      transport: config.type,
      higgsfieldModel: config.model,
      requestedModel: input.model,
      quality: input.quality,
      durationSeconds: input.durationSeconds,
      aspectRatio: input.aspectRatio,
    },
  });
  return withExecutionBrand(input.brandId, () => strategy.generate(input));
}

export { createVideoGeneratorStrategy } from "@/lib/video/factory";
export { readVideoGeneratorConfig } from "@/lib/video/config";
export type {
  GenerateVideoInput,
  GenerateVideoResult,
  VideoGeneratorConfig,
  VideoGeneratorProvider,
  VideoGeneratorStrategy,
  VideoGeneratorType,
} from "@/lib/video/types";
