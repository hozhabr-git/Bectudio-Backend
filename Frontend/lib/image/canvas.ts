type ImageQualityId = "low" | "medium" | "high" | "xhigh" | "max";

export type ImageCanvasRequest = {
  aspectRatio?: string;
  resolution?: "512" | "1K" | "2K" | "4K";
  quality?: ImageQualityId;
};

type CanvasSpec = {
  aspectRatios: readonly string[];
  resolutions: Partial<Record<NonNullable<ImageCanvasRequest["resolution"]>, string>>;
  qualities?: readonly ImageQualityId[];
};

const MARKETING: CanvasSpec = {
  aspectRatios: ["1:1", "3:2", "2:3", "4:3", "3:4", "16:9", "9:16", "21:9"],
  resolutions: { "512": "1k", "1K": "1k", "2K": "2k", "4K": "4k" },
  qualities: ["low", "medium", "high", "xhigh", "max"],
};

const SEEDREAM: CanvasSpec = {
  aspectRatios: ["1:1", "4:3", "3:4", "16:9", "9:16", "3:2", "2:3", "21:9"],
  resolutions: { "512": "1k", "1K": "1k", "2K": "2k", "4K": "2k" },
};

const SOUL: CanvasSpec = {
  aspectRatios: ["9:16", "16:9", "4:3", "3:4", "1:1", "2:3", "3:2"],
  resolutions: { "512": "720p", "1K": "720p", "2K": "1080p", "4K": "1080p" },
};

const GROK: CanvasSpec = {
  aspectRatios: ["1:1", "1:2", "2:1", "3:2", "2:3", "4:3", "3:4", "16:9", "9:16"],
  resolutions: { "512": "1k", "1K": "1k", "2K": "2k", "4K": "2k" },
  qualities: ["low", "medium"],
};

const QWEN: CanvasSpec = {
  aspectRatios: ["1:1", "2:3", "3:2", "3:4", "4:3", "9:16", "16:9", "21:9"],
  resolutions: { "512": "1k", "1K": "1k", "2K": "2k", "4K": "2k" },
};

const RECRAFT: CanvasSpec = {
  aspectRatios: [
    "1:1",
    "2:1",
    "1:2",
    "3:2",
    "2:3",
    "4:3",
    "3:4",
    "5:4",
    "4:5",
    "16:9",
    "9:16",
  ],
  resolutions: { "512": "1k", "1K": "1k", "2K": "1k", "4K": "1k" },
};

const SHARED: CanvasSpec = {
  aspectRatios: ["1:1", "16:9", "9:16", "4:3", "3:4", "3:2", "2:3", "4:5", "5:4"],
  resolutions: { "512": "1k", "1K": "1k", "2K": "2k", "4K": "2k" },
};

const GPT_IMAGE: CanvasSpec = {
  aspectRatios: ["1:1", "3:2", "2:3", "4:3", "3:4", "4:5", "5:4", "16:9", "9:16", "21:9"],
  resolutions: { "512": "1k", "1K": "1k", "2K": "2k", "4K": "4k" },
  qualities: ["low", "medium", "high", "xhigh", "max"],
};

function specFor(model: string): CanvasSpec {
  if (model.includes("gpt_image")) return GPT_IMAGE;
  if (model.startsWith("marketing-studio/image/")) return MARKETING;
  if (model.includes("seedream")) return SEEDREAM;
  if (model.includes("soul")) return SOUL;
  if (model.includes("grok")) return GROK;
  if (model.includes("qwen") || model.includes("z-image")) return QWEN;
  if (model.includes("recraft")) return RECRAFT;
  return SHARED;
}

function ratioValue(ratio: string) {
  const [width, height] = ratio.split(":").map(Number);
  if (!Number.isFinite(width) || !Number.isFinite(height) || height === 0) return null;
  return width / height;
}

export function nearestAspectRatio(requested: string, allowed: readonly string[]) {
  if (allowed.includes(requested)) return requested;
  const target = ratioValue(requested);
  if (target == null) return allowed[0];
  let best = allowed[0];
  let bestDistance = Infinity;
  for (const candidate of allowed) {
    const value = ratioValue(candidate);
    if (value == null) continue;
    const distance = Math.abs(Math.log(value) - Math.log(target));
    if (distance < bestDistance) {
      best = candidate;
      bestDistance = distance;
    }
  }
  return best;
}

function nearestQuality(requested: ImageQualityId, allowed: readonly ImageQualityId[]) {
  if (allowed.includes(requested)) return requested;
  const rank: ImageQualityId[] = ["low", "medium", "high", "xhigh", "max"];
  const target = rank.indexOf(requested);
  let best = allowed[0];
  let bestDistance = Infinity;
  for (const candidate of allowed) {
    const distance = Math.abs(rank.indexOf(candidate) - target);
    if (distance < bestDistance) {
      best = candidate;
      bestDistance = distance;
    }
  }
  return best;
}

function configuredCanvasResolution(): "512" | "1K" | "2K" | "4K" {
  const raw = process.env.IMAGE_RESOLUTION?.trim().toUpperCase();
  if (raw === "512" || raw === "1K" || raw === "2K" || raw === "4K") return raw;
  return "2K";
}

export function higgsfieldImageCanvas(model: string, format: ImageCanvasRequest) {
  if (!format.aspectRatio && !format.resolution && !format.quality) return {};
  const spec = specFor(model);
  const fields: Record<string, string> = {};
  if (format.aspectRatio) {
    fields.aspect_ratio = nearestAspectRatio(format.aspectRatio, spec.aspectRatios);
  }
  const resolution =
    format.resolution ?? (format.aspectRatio ? configuredCanvasResolution() : undefined);
  if (resolution) {
    fields.resolution = spec.resolutions[resolution] ?? spec.resolutions["2K"] ?? "2k";
  }
  if (format.quality && spec.qualities) {
    fields.quality = nearestQuality(format.quality, spec.qualities);
  }
  return fields;
}
