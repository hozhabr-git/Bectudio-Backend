import "server-only";

import type {
  VideoGeneratorConfig,
  VideoGeneratorStrategy,
  VideoStrategyDeps,
} from "@/lib/video/types";
import { HiggsfieldApiVideoStrategy } from "@/lib/video/higgsfield-api-strategy";

export function createVideoGeneratorStrategy(
  _config: VideoGeneratorConfig,
  deps: VideoStrategyDeps = {},
): VideoGeneratorStrategy {
  return new HiggsfieldApiVideoStrategy(deps);
}
