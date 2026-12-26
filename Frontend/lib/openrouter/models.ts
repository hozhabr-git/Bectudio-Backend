import { DomainError } from "@/lib/errors";

/** An OpenRouter chat model id, such as anthropic/claude-sonnet-5.5. */
export type TextModelId = string;

export type HiggsfieldImageModelId = "bytedance/seedream/v5/pro";

/** ByteDance Seedream 5.5 on OpenRouter's image API. */
export const OPENROUTER_SEEDREAM_IMAGE_MODEL =
  "bytedance-seed/seedream-5-5" as const;

/** OpenAI GPT Image 2.6 (Sunburst) on OpenRouter's image API. */
export const OPENROUTER_GPT_IMAGE_MODEL = "gpt_image_2_6" as const;

/** OpenRouter Image API slug for GPT Image 2.6 Sunburst. */
export const OPENROUTER_GPT_IMAGE_API_MODEL =
  "openai/gpt-image-2.6-sunburst" as const;

export type OpenRouterImageModelId =
  | typeof OPENROUTER_SEEDREAM_IMAGE_MODEL
  | typeof OPENROUTER_GPT_IMAGE_MODEL;

export type ImageModelId = HiggsfieldImageModelId | OpenRouterImageModelId;

export type VideoModelId =
  | "bytedance/seedance-2.5"
  | "bytedance/seedance-2.0";

export type VideoQualityId = "480p" | "720p" | "1080p";

/** Higgsfield Seedance aspect_ratio values. */
export type VideoAspectRatioId =
  | "16:9"
  | "4:3"
  | "1:1"
  | "3:4"
  | "9:16"
  | "21:9";

export type ImageAspectRatioId =
  | "auto"
  | "1:1"
  | "1:2"
  | "2:1"
  | "2:3"
  | "3:2"
  | "3:4"
  | "4:3"
  | "4:5"
  | "5:4"
  | "9:16"
  | "16:9"
  | "9:19.5"
  | "19.5:9"
  | "9:20"
  | "20:9"
  | "9:21"
  | "21:9"
  | "1:4"
  | "1:8"
  | "4:1"
  | "8:1";

export type ImageResolutionId = "auto" | "512" | "1K" | "2K" | "4K";

export type ModelOption<TId extends string> = {
  id: TId;
  name: string;
  blurb: string;
  isDefault?: boolean;
};

export type ImageAspectRatioOption = {
  id: ImageAspectRatioId;
  name: string;
  promptHint: string;
};

export type ImageResolutionOption = {
  id: ImageResolutionId;
  name: string;
  promptHint: string;
};

export type VideoQualityOption = {
  id: VideoQualityId;
  name: string;
  promptHint: string;
};

export type VideoAspectRatioOption = {
  id: VideoAspectRatioId;
  name: string;
  promptHint: string;
};

export const TEXT_MODELS: readonly ModelOption<TextModelId>[] = [
  {
    id: "anthropic/claude-opus-5.5",
    name: "Claude Opus 5.5",
    blurb: "OpenRouter Claude Opus.",
  },
  {
    id: "anthropic/claude-sonnet-5.5",
    name: "Claude Sonnet 5.5",
    blurb: "OpenRouter Claude Sonnet for brand and campaign work.",
    isDefault: true,
  },
  {
    id: "openai/gpt-5.6-sol",
    name: "GPT 5.6 Sol",
    blurb: "OpenRouter GPT 5.",
  },
] as const;

export const IMAGE_MODELS: readonly ModelOption<ImageModelId>[] = [
  {
    id: "bytedance/seedream/v5/pro",
    name: "Seedream",
    blurb: "Higgsfield Seedream.",
  },
  {
    id: OPENROUTER_SEEDREAM_IMAGE_MODEL,
    name: "Seedream 5.5",
    blurb: "OpenRouter Seedream 5.5.",
    isDefault: true,
  },
  {
    id: OPENROUTER_GPT_IMAGE_MODEL,
    name: "GPT Image 2.6",
    blurb: "OpenRouter GPT Image 2.6 Sunburst.",
  },
] as const;

export const VIDEO_MODELS: readonly ModelOption<VideoModelId>[] = [
  {
    id: "bytedance/seedance-2.5",
    name: "Seedance 2.5",
    blurb: "Higgsfield Seedance 2.5, with stills and identity, up to 30s.",
    isDefault: true,
  },
  {
    id: "bytedance/seedance-2.0",
    name: "Seedance 2",
    blurb: "Higgsfield Seedance 2.",
  },
] as const;

const IMAGE_ASPECT_RATIO_BY_ID: Record<
  ImageAspectRatioId,
  ImageAspectRatioOption
> = {
  auto: { id: "auto", name: "Auto", promptHint: "auto composition" },
  "1:1": { id: "1:1", name: "1:1", promptHint: "square 1:1 composition" },
  "1:2": { id: "1:2", name: "1:2", promptHint: "tall 1:2 composition" },
  "2:1": { id: "2:1", name: "2:1", promptHint: "wide 2:1 composition" },
  "2:3": { id: "2:3", name: "2:3", promptHint: "portrait 2:3 composition" },
  "3:2": { id: "3:2", name: "3:2", promptHint: "landscape 3:2 composition" },
  "3:4": { id: "3:4", name: "3:4", promptHint: "portrait 3:4 composition" },
  "4:3": { id: "4:3", name: "4:3", promptHint: "landscape 4:3 composition" },
  "4:5": { id: "4:5", name: "4:5", promptHint: "portrait 4:5 composition" },
  "5:4": { id: "5:4", name: "5:4", promptHint: "landscape 5:4 composition" },
  "9:16": { id: "9:16", name: "9:16", promptHint: "vertical 9:16 composition" },
  "16:9": { id: "16:9", name: "16:9", promptHint: "wide 16:9 composition" },
  "9:19.5": {
    id: "9:19.5",
    name: "9:19.5",
    promptHint: "mobile 9:19.5 composition",
  },
  "19.5:9": {
    id: "19.5:9",
    name: "19.5:9",
    promptHint: "wide 19.5:9 composition",
  },
  "9:20": { id: "9:20", name: "9:20", promptHint: "mobile 9:20 composition" },
  "20:9": { id: "20:9", name: "20:9", promptHint: "wide 20:9 composition" },
  "9:21": { id: "9:21", name: "9:21", promptHint: "mobile 9:21 composition" },
  "21:9": {
    id: "21:9",
    name: "21:9",
    promptHint: "cinematic 21:9 composition",
  },
  "1:4": { id: "1:4", name: "1:4", promptHint: "ultra-tall 1:4 composition" },
  "1:8": { id: "1:8", name: "1:8", promptHint: "panoramic vertical 1:8 composition" },
  "4:1": { id: "4:1", name: "4:1", promptHint: "ultra-wide 4:1 composition" },
  "8:1": { id: "8:1", name: "8:1", promptHint: "panoramic 8:1 composition" },
};

const IMAGE_RESOLUTION_BY_ID: Record<ImageResolutionId, ImageResolutionOption> =
  {
    auto: { id: "auto", name: "Auto", promptHint: "automatic resolution" },
    "512": { id: "512", name: "512", promptHint: "512 resolution" },
    "1K": { id: "1K", name: "1K", promptHint: "1K resolution" },
    "2K": { id: "2K", name: "2K", promptHint: "2K resolution" },
    "4K": { id: "4K", name: "4K", promptHint: "4K resolution" },
  };

const REQUESTABLE_IMAGE_ASPECT_RATIOS = [
  "auto",
  "1:1",
  "16:9",
  "9:16",
  "4:5",
  "5:4",
  "4:3",
  "3:4",
  "3:2",
  "2:3",
  "2:1",
  "1:2",
  "21:9",
] as const satisfies readonly ImageAspectRatioId[];

const REQUESTABLE_IMAGE_RESOLUTIONS = [
  "auto",
  "1K",
  "2K",
  "4K",
] as const satisfies readonly ImageResolutionId[];

const IMAGE_MODEL_CAPABILITIES: Record<
  ImageModelId,
  {
    aspectRatios: readonly ImageAspectRatioId[];
    resolutions: readonly ImageResolutionId[];
  }
> = {
  gpt_image_2_6: {
    aspectRatios: REQUESTABLE_IMAGE_ASPECT_RATIOS,
    resolutions: REQUESTABLE_IMAGE_RESOLUTIONS,
  },
  "bytedance/seedream/v5/pro": {
    aspectRatios: REQUESTABLE_IMAGE_ASPECT_RATIOS,
    resolutions: REQUESTABLE_IMAGE_RESOLUTIONS,
  },
  [OPENROUTER_SEEDREAM_IMAGE_MODEL]: {
    aspectRatios: [
      "auto",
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
    ],
    resolutions: ["auto", "1K", "2K"],
  },
};

export const IMAGE_ASPECT_RATIOS: readonly ImageAspectRatioOption[] =
  Object.values(IMAGE_ASPECT_RATIO_BY_ID);
export const IMAGE_RESOLUTIONS: readonly ImageResolutionOption[] =
  Object.values(IMAGE_RESOLUTION_BY_ID);

export const DEFAULT_TEXT_MODEL: TextModelId = "anthropic/claude-sonnet-5.5";
export const DEFAULT_IMAGE_MODEL: ImageModelId = OPENROUTER_SEEDREAM_IMAGE_MODEL;
export const DEFAULT_IMAGE_ASPECT_RATIO: ImageAspectRatioId = "16:9";
export const DEFAULT_IMAGE_RESOLUTION: ImageResolutionId = "auto";
export const DEFAULT_VIDEO_MODEL: VideoModelId = "bytedance/seedance-2.5";
export const DEFAULT_VIDEO_QUALITY: VideoQualityId = "480p";
export const DEFAULT_VIDEO_DURATION_SECONDS = 5;
export const DEFAULT_VIDEO_ASPECT_RATIO: VideoAspectRatioId = "16:9";

const VIDEO_QUALITY_BY_ID: Record<VideoQualityId, VideoQualityOption> = {
  "480p": { id: "480p", name: "480", promptHint: "480p resolution" },
  "720p": { id: "720p", name: "720", promptHint: "720p resolution" },
  "1080p": { id: "1080p", name: "1080", promptHint: "1080p resolution" },
};

const HIGGSFIELD_VIDEO_ASPECT_RATIOS = [
  "16:9",
  "4:3",
  "1:1",
  "3:4",
  "9:16",
  "21:9",
] as const satisfies readonly VideoAspectRatioId[];

const VIDEO_ASPECT_RATIO_BY_ID: Record<
  VideoAspectRatioId,
  VideoAspectRatioOption
> = {
  "16:9": {
    id: "16:9",
    name: "16:9",
    promptHint: "landscape 16:9",
  },
  "4:3": {
    id: "4:3",
    name: "4:3",
    promptHint: "classic 4:3",
  },
  "1:1": {
    id: "1:1",
    name: "1:1",
    promptHint: "square 1:1",
  },
  "3:4": {
    id: "3:4",
    name: "3:4",
    promptHint: "portrait 3:4",
  },
  "9:16": {
    id: "9:16",
    name: "9:16",
    promptHint: "vertical 9:16",
  },
  "21:9": {
    id: "21:9",
    name: "21:9",
    promptHint: "ultrawide 21:9",
  },
};

const VIDEO_MODEL_CAPABILITIES: Record<
  VideoModelId,
  {
    qualities: readonly VideoQualityId[];
    aspectRatios: readonly VideoAspectRatioId[];
    maxDurationSeconds: number;
  }
> = {
  "bytedance/seedance-2.5": {
    qualities: ["480p", "720p", "1080p"],
    aspectRatios: HIGGSFIELD_VIDEO_ASPECT_RATIOS,
    maxDurationSeconds: 30,
  },
  "bytedance/seedance-2.0": {
    qualities: ["480p", "720p", "1080p"],
    aspectRatios: HIGGSFIELD_VIDEO_ASPECT_RATIOS,
    maxDurationSeconds: 15,
  },
};

export const VIDEO_QUALITIES: readonly VideoQualityOption[] = Object.values(
  VIDEO_QUALITY_BY_ID,
);

export const VIDEO_ASPECT_RATIOS: readonly VideoAspectRatioOption[] =
  Object.values(VIDEO_ASPECT_RATIO_BY_ID);

type TextPrice = { promptPerMillion: number; completionPerMillion: number };
type ImagePrice = { perImage: number };
type VideoPrice = Partial<Record<VideoQualityId, number>>;

const TEXT_PRICES: Partial<Record<string, TextPrice>> = {
  "anthropic/claude-opus-5.5": {
    promptPerMillion: 400,
    completionPerMillion: 2000,
  },
  "anthropic/claude-sonnet-4.5": {
    promptPerMillion: 300,
    completionPerMillion: 1500,
  },
  "anthropic/claude-sonnet-5.5": {
    promptPerMillion: 200,
    completionPerMillion: 1000,
  },
  "openai/gpt-5.3-chat": {
    promptPerMillion: 175,
    completionPerMillion: 1400,
  },
  "openai/gpt-5.6-sol": {
    promptPerMillion: 400,
    completionPerMillion: 2000,
  },
};

const IMAGE_PRICES: Record<ImageModelId, ImagePrice> = {
  gpt_image_2_6: { perImage: 20 },
  "bytedance/seedream/v5/pro": { perImage: 20 },
  // Published floor is $0.02/image. Prefer providerCostCents when OpenRouter
  // returns usage.cost.
  [OPENROUTER_SEEDREAM_IMAGE_MODEL]: { perImage: 2 },
};

// Cents per second of generated video. Used only when the provider does not
// return a usage cost. Prefer providerCostCents when OpenRouter reports one.
const VIDEO_PRICES: Record<VideoModelId, VideoPrice> = {
  "bytedance/seedance-2.5": { "480p": 10.3, "720p": 25 },
  "bytedance/seedance-2.0": { "480p": 7, "720p": 7, "1080p": 18 },
};

/**
 * The canvas shapes GPT Image 2 can actually be asked for.
 *
 * The image endpoints take a pixel `size`, not an arbitrary ratio, so a
 * requested ratio is resolved to the closest canvas the provider offers rather
 * than being dropped on the floor. The ratio still reaches the model as a
 * composition instruction, so a 9:16 request composes vertically even though
 * the canvas it lands on is 1024x1536.
 */
const GPT_IMAGE_2_SIZES = {
  square: "1024x1024",
  landscape: "1536x1024",
  portrait: "1024x1536",
} as const;

export type GptImage2Size =
  | (typeof GPT_IMAGE_2_SIZES)[keyof typeof GPT_IMAGE_2_SIZES]
  | "auto";

export function resolveGptImage2Size(
  aspectRatio: ImageAspectRatioId | undefined,
): GptImage2Size {
  if (!aspectRatio || aspectRatio === "auto") return "auto";
  const [width, height] = aspectRatio.split(":").map(Number);
  if (!Number.isFinite(width) || !Number.isFinite(height) || height === 0) {
    return "auto";
  }
  const ratio = width / height;
  // A tolerance rather than an equality test so an operator can type a nearly
  // square ratio and get the square canvas. Everything with a real orientation
  // keeps it: 4:5 is a portrait social cut, not a square one.
  if (ratio > 1.15) return GPT_IMAGE_2_SIZES.landscape;
  if (ratio < 0.87) return GPT_IMAGE_2_SIZES.portrait;
  return GPT_IMAGE_2_SIZES.square;
}

export function getImageAspectRatioOptions(
  model: ImageModelId,
): ImageAspectRatioOption[] {
  return IMAGE_MODEL_CAPABILITIES[model].aspectRatios.map(
    (id) => IMAGE_ASPECT_RATIO_BY_ID[id],
  );
}

export function getImageResolutionOptions(
  model: ImageModelId,
  aspectRatio: ImageAspectRatioId = "auto",
): ImageResolutionOption[] {
  // Kept in the public signature so callers can supply the selected aspect
  // ratio when more image providers are reintroduced.
  void aspectRatio;
  const resolutions = IMAGE_MODEL_CAPABILITIES[model].resolutions;

  return resolutions.map(
    (id) => IMAGE_RESOLUTION_BY_ID[id],
  );
}

export function computeTextCostCents({
  model,
  promptTokens,
  completionTokens,
}: {
  model: string;
  promptTokens: number;
  completionTokens: number;
}): number {
  const price = TEXT_PRICES[model] ?? null;
  if (!price) return 0;
  const promptCost = (promptTokens / 1_000_000) * price.promptPerMillion;
  const completionCost =
    (completionTokens / 1_000_000) * price.completionPerMillion;
  return Math.max(0, promptCost + completionCost);
}

export function computeImageCostCents({
  model,
  imageCount,
}: {
  model: string;
  imageCount: number;
}): number {
  const price =
    model in IMAGE_PRICES ? IMAGE_PRICES[model as ImageModelId] : null;
  if (!price) return 0;
  return Math.max(0, imageCount * price.perImage);
}

export function imageModelName(model: string): string {
  return IMAGE_MODELS.find((item) => item.id === model)?.name ?? "Seedream";
}

export function imageGeneratorLabel(model: string): string {
  const provider = isOpenRouterImageModel(model) ? "OpenRouter" : "Higgsfield";
  return `${provider} ${imageModelName(model)}`;
}

export function videoModelName(model: string): string {
  return VIDEO_MODELS.find((item) => item.id === model)?.name ?? "Seedance 2.5";
}

const HIGGSFIELD_IMAGE_MODEL_IDS = new Set<HiggsfieldImageModelId>([
  "bytedance/seedream/v5/pro",
]);

const OPENROUTER_IMAGE_MODEL_IDS = new Set<OpenRouterImageModelId>([
  OPENROUTER_SEEDREAM_IMAGE_MODEL,
  OPENROUTER_GPT_IMAGE_MODEL,
]);

export function isHiggsfieldImageModel(
  value: unknown,
): value is HiggsfieldImageModelId {
  return (
    typeof value === "string" &&
    HIGGSFIELD_IMAGE_MODEL_IDS.has(value as HiggsfieldImageModelId)
  );
}

export function isOpenRouterImageModel(
  value: unknown,
): value is OpenRouterImageModelId {
  return (
    typeof value === "string" &&
    OPENROUTER_IMAGE_MODEL_IDS.has(value as OpenRouterImageModelId)
  );
}

export function openRouterImageApiModel(model: OpenRouterImageModelId): string {
  return model === OPENROUTER_GPT_IMAGE_MODEL
    ? OPENROUTER_GPT_IMAGE_API_MODEL
    : model;
}

export function higgsfieldImageEndpoint(model: HiggsfieldImageModelId): string {
  return model;
}

export function computeVideoCostCents({
  model,
  quality,
  durationSeconds,
}: {
  model: string;
  quality: VideoQualityId;
  durationSeconds: number;
}): number {
  const price = isVideoModelId(model) ? VIDEO_PRICES[model] : null;
  if (!price) return 0;
  const perSecond = price[quality] ?? price["720p"] ?? price["480p"] ?? 0;
  return Math.max(0, perSecond * Math.max(0, durationSeconds));
}

export function providerCostCents(
  usage: unknown,
  fallbackCostCents: number,
): number {
  if (typeof usage !== "object" || usage === null) {
    return fallbackCostCents;
  }
  const cost = (usage as { cost?: unknown }).cost;
  return typeof cost === "number" && Number.isFinite(cost) && cost >= 0
    ? cost * 100
    : fallbackCostCents;
}

const TEXT_MODEL_IDS = new Set(TEXT_MODELS.map((m) => m.id));
const IMAGE_MODEL_IDS = new Set(IMAGE_MODELS.map((m) => m.id));
const VIDEO_MODEL_IDS = new Set(VIDEO_MODELS.map((m) => m.id));
const IMAGE_ASPECT_RATIO_IDS = new Set(Object.keys(IMAGE_ASPECT_RATIO_BY_ID));
const IMAGE_RESOLUTION_IDS = new Set(Object.keys(IMAGE_RESOLUTION_BY_ID));
const VIDEO_QUALITY_IDS = new Set(Object.keys(VIDEO_QUALITY_BY_ID));
const VIDEO_ASPECT_RATIO_IDS = new Set(
  Object.keys(VIDEO_ASPECT_RATIO_BY_ID),
);

const TEXT_MODEL_FAMILY =
  /^(?:anthropic\/claude-(?:opus|sonnet)|openai\/gpt-5)(?:[./:_-]|$)/i;

export function isTextModelId(value: unknown): value is TextModelId {
  if (typeof value !== "string") return false;
  const id = value.trim();
  if (!id || id.length > 120) return false;
  if (TEXT_MODEL_IDS.has(id)) return true;
  if (!TEXT_MODEL_FAMILY.test(id)) return false;
  return !/:(?:free|extended|thinking|nitro|floor|online|beta|batch)\b/i.test(id);
}

export function isImageModelId(value: unknown): value is ImageModelId {
  return (
    typeof value === "string" && IMAGE_MODEL_IDS.has(value as ImageModelId)
  );
}

export function isVideoModelId(value: unknown): value is VideoModelId {
  return (
    typeof value === "string" && VIDEO_MODEL_IDS.has(value as VideoModelId)
  );
}

export function isVideoQualityId(value: unknown): value is VideoQualityId {
  return (
    typeof value === "string" && VIDEO_QUALITY_IDS.has(value as VideoQualityId)
  );
}

export function isVideoAspectRatioId(
  value: unknown,
): value is VideoAspectRatioId {
  return (
    typeof value === "string" &&
    VIDEO_ASPECT_RATIO_IDS.has(value as VideoAspectRatioId)
  );
}

export function isImageAspectRatioId(
  value: unknown,
): value is ImageAspectRatioId {
  return (
    typeof value === "string" &&
    IMAGE_ASPECT_RATIO_IDS.has(value as ImageAspectRatioId)
  );
}

export function isImageResolutionId(value: unknown): value is ImageResolutionId {
  return (
    typeof value === "string" &&
    IMAGE_RESOLUTION_IDS.has(value as ImageResolutionId)
  );
}

export function coerceTextModel(value: unknown): TextModelId {
  if (isTextModelId(value)) return value;
  throw new DomainError("llm_config", "Unsupported text model.");
}

const LEGACY_GPT_IMAGE_MODELS = new Set([
  "marketing-studio/image/flare",
  "gpt_image_2_5",
  "gpt-image-2.5",
  "flare",
]);

export function coerceImageModel(value: unknown): ImageModelId {
  if (typeof value === "string" && LEGACY_GPT_IMAGE_MODELS.has(value.trim().toLowerCase())) {
    return "gpt_image_2_6";
  }
  if (isImageModelId(value)) return value;
  throw new DomainError("image_config", "Unsupported image model.");
}

export function coerceImageAspectRatio(
  value: unknown,
  model: ImageModelId = DEFAULT_IMAGE_MODEL,
): ImageAspectRatioId {
  const options = IMAGE_MODEL_CAPABILITIES[model].aspectRatios;
  return isImageAspectRatioId(value) && options.includes(value)
    ? value
    : options[0];
}

export function coerceImageResolution(
  value: unknown,
  model: ImageModelId = DEFAULT_IMAGE_MODEL,
  aspectRatio: ImageAspectRatioId = "auto",
): ImageResolutionId {
  const options = getImageResolutionOptions(model, aspectRatio).map(
    (option) => option.id,
  );
  return isImageResolutionId(value) && options.includes(value)
    ? value
    : options[0];
}

export function coerceVideoModel(value: unknown): VideoModelId {
  if (isVideoModelId(value)) return value;
  throw new DomainError("video_config", "Unsupported video model.");
}

export function getVideoQualityOptions(
  model: VideoModelId,
): VideoQualityOption[] {
  return VIDEO_MODEL_CAPABILITIES[model].qualities.map(
    (id) => VIDEO_QUALITY_BY_ID[id],
  );
}

export function getVideoAspectRatioOptions(
  model: VideoModelId,
): VideoAspectRatioOption[] {
  return VIDEO_MODEL_CAPABILITIES[model].aspectRatios.map(
    (id) => VIDEO_ASPECT_RATIO_BY_ID[id],
  );
}

export function getVideoMaxDurationSeconds(model: VideoModelId): number {
  return VIDEO_MODEL_CAPABILITIES[model].maxDurationSeconds;
}

/** Duration choices for the video composer, capped by the selected model. */
export function getVideoDurationOptions(model: VideoModelId): number[] {
  const max = getVideoMaxDurationSeconds(model);
  const steps = [5, 10, 15, 20, 25, 30].filter((seconds) => seconds <= max);
  if (steps.length > 0) return steps;
  return [Math.min(DEFAULT_VIDEO_DURATION_SECONDS, max)];
}

export function coerceVideoQuality(
  value: unknown,
  model: VideoModelId = DEFAULT_VIDEO_MODEL,
): VideoQualityId {
  const options = VIDEO_MODEL_CAPABILITIES[model].qualities;
  if (isVideoQualityId(value) && options.includes(value)) {
    return value;
  }
  if (value === "1080p" && options.includes("720p")) return "720p";
  if (value === "480p" && options.includes("480p")) return "480p";
  if (options.includes(DEFAULT_VIDEO_QUALITY)) return DEFAULT_VIDEO_QUALITY;
  return options[0];
}

export function coerceVideoAspectRatio(
  value: unknown,
  model: VideoModelId = DEFAULT_VIDEO_MODEL,
): VideoAspectRatioId {
  const options = VIDEO_MODEL_CAPABILITIES[model].aspectRatios;
  if (isVideoAspectRatioId(value) && options.includes(value)) {
    return value;
  }
  if (options.includes(DEFAULT_VIDEO_ASPECT_RATIO)) {
    return DEFAULT_VIDEO_ASPECT_RATIO;
  }
  return options[0];
}

export function coerceVideoDurationSeconds(
  value: unknown,
  model: VideoModelId = DEFAULT_VIDEO_MODEL,
): number {
  const max = getVideoMaxDurationSeconds(model);
  const parsed =
    typeof value === "number"
      ? value
      : typeof value === "string"
        ? Number.parseInt(value, 10)
        : DEFAULT_VIDEO_DURATION_SECONDS;
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return Math.min(DEFAULT_VIDEO_DURATION_SECONDS, max);
  }
  return Math.min(Math.max(1, Math.round(parsed)), max);
}

export function supportsImageAspectRatio(
  model: ImageModelId,
  aspectRatio: ImageAspectRatioId,
): boolean {
  return (
    aspectRatio !== "auto" &&
    IMAGE_MODEL_CAPABILITIES[model].aspectRatios.includes(aspectRatio)
  );
}

export function supportsImageResolution(
  model: ImageModelId,
  resolution: ImageResolutionId,
): boolean {
  return (
    resolution !== "auto" &&
    IMAGE_MODEL_CAPABILITIES[model].resolutions.includes(resolution)
  );
}
