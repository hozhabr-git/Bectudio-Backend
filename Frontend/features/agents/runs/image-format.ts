import { skillImageCount } from "@/features/agents/runs/generation-limits";
import type {
  ImageAspectRatioId,
  ImageResolutionId,
} from "@/lib/openrouter/models";

export type ImageQualityId = "low" | "medium" | "high" | "xhigh" | "max";

export type RequestedImageFormat = {
  aspectRatio?: Exclude<ImageAspectRatioId, "auto">;
  resolution?: Exclude<ImageResolutionId, "auto">;
  quality?: ImageQualityId;
};

const RATIO_IDS: Array<Exclude<ImageAspectRatioId, "auto">> = [
  "9:19.5",
  "19.5:9",
  "21:9",
  "9:21",
  "9:20",
  "20:9",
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
  "4:1",
  "1:4",
  "8:1",
  "1:8",
  "1:1",
];

const NAMED_RATIOS: Array<{
  pattern: RegExp;
  ratio: Exclude<ImageAspectRatioId, "auto">;
}> = [
  {
    pattern:
      /(?:^|[^\p{L}\p{N}])(?:stories|story|reels|reel|استوری)(?![\p{L}\p{N}])/giu,
    ratio: "9:16",
  },
  {
    pattern:
      /(?:^|[^\p{L}\p{N}])(?:instagram\s*post|ig\s*post|feed\s*post|instagram\s*feed|instagram\s*carousel|پست\s*اینستا(?:گرام)?|کاروسل\s*اینستا(?:گرام)?)(?![\p{L}\p{N}])/giu,
    ratio: "4:5",
  },
  {
    pattern:
      /(?:^|[^\p{L}\p{N}])(?:instagram\s*poster|ig\s*poster|پوستر\s*اینستا(?:گرام)?)(?![\p{L}\p{N}])/giu,
    ratio: "4:5",
  },
  {
    pattern:
      /(?:^|[^\p{L}\p{N}])(?:reel(?:\s*cover)?|کاور\s*ریلز)(?![\p{L}\p{N}])/giu,
    ratio: "9:16",
  },
  {
    pattern:
      /(?:^|[^\p{L}\p{N}])(?:landscape(?:\s*(?:banner|presentation))?|widescreen|banner|بنر(?:\s*افقی)?)(?![\p{L}\p{N}])/giu,
    ratio: "16:9",
  },
  {
    pattern:
      /(?:^|[^\p{L}\p{N}])(?:square(?:\s*post)?|پست\s*مربعی|مربع)(?![\p{L}\p{N}])/giu,
    ratio: "1:1",
  },
  {
    pattern:
      /(?:^|[^\p{L}\p{N}])(?:vertical|portrait|عمودی)(?![\p{L}\p{N}])/giu,
    ratio: "9:16",
  },
  {
    pattern:
      /(?:^|[^\p{L}\p{N}])(?:horizontal|افقی)(?![\p{L}\p{N}])/giu,
    ratio: "16:9",
  },
];

const RESOLUTIONS: Array<{
  pattern: RegExp;
  resolution: Exclude<ImageResolutionId, "auto">;
}> = [
  { pattern: /(?:^|[^\d])4\s*k\b/giu, resolution: "4K" },
  { pattern: /(?:^|[^\d])2\s*k\b/giu, resolution: "2K" },
  { pattern: /(?:^|[^\d])1\s*k\b/giu, resolution: "1K" },
];

const QUALITIES: Array<{ pattern: RegExp; quality: ImageQualityId }> = [
  { pattern: /\b(?:xhigh|extra\s*high)\b|خیلی\s*بالا/giu, quality: "xhigh" },
  { pattern: /\bmax(?:imum)?\s*quality\b|کیفیت\s*حداکثر/giu, quality: "max" },
  { pattern: /\b(?:high\s*quality|quality\s*high)\b|کیفیت\s*بالا/giu, quality: "high" },
  { pattern: /\bmedium\s*quality\b|کیفیت\s*متوسط/giu, quality: "medium" },
  { pattern: /\blow\s*quality\b|کیفیت\s*پایین/giu, quality: "low" },
];

function normalizeDigits(text: string) {
  return text
    .replace(/[\u06F0-\u06F9]/g, (digit) => String(digit.charCodeAt(0) - 0x06f0))
    .replace(/[\u0660-\u0669]/g, (digit) => String(digit.charCodeAt(0) - 0x0660));
}

function latestMatch<T>(
  text: string,
  items: Array<{ pattern: RegExp; value: T }>,
) {
  let latest: { index: number; value: T } | null = null;
  for (const item of items) {
    for (const match of text.matchAll(item.pattern)) {
      const index = match.index ?? 0;
      if (!latest || index >= latest.index) latest = { index, value: item.value };
    }
  }
  return latest;
}

type RatioId = Exclude<ImageAspectRatioId, "auto">;

function envChoice<T extends string>(raw: string | undefined, allowed: readonly T[], fallback: T): T {
  const value = raw?.trim() ?? "";
  return allowed.includes(value as T) ? (value as T) : fallback;
}

export function configuredImageResolution(): Exclude<ImageResolutionId, "auto"> {
  return envChoice(process.env.IMAGE_RESOLUTION?.toUpperCase(), ["512", "1K", "2K", "4K"] as const, "2K");
}

export function configuredImageQuality(): ImageQualityId {
  return envChoice(
    process.env.IMAGE_QUALITY?.toLowerCase(),
    ["low", "medium", "high", "xhigh", "max"] as const,
    "high",
  );
}

export function configuredImageAspectRatio(): RatioId {
  return envChoice(
    process.env.IMAGE_ASPECT_RATIO,
    IMAGE_SIZE_OPTIONS.map((option) => option.id),
    "16:9",
  );
}

export const IMAGE_SIZE_OPTIONS: Array<{ id: RatioId; label: string }> = [
  { id: "16:9", label: "افقی 16:9" },
  { id: "9:16", label: "عمودی 9:16" },
  { id: "1:1", label: "مربع 1:1" },
  { id: "4:5", label: "4:5" },
  { id: "3:4", label: "3:4" },
  { id: "4:3", label: "4:3" },
  { id: "3:2", label: "3:2" },
  { id: "2:3", label: "2:3" },
  { id: "21:9", label: "21:9" },
];

const DROPDOWN_RATIO_IDS = new Set(
  IMAGE_SIZE_OPTIONS.map((option) => option.id),
);

/** Latest platform/format cue that maps to a size-dropdown ratio. */
export function preferredImageAspectRatio(text: string): RatioId | null {
  const format = requestedImageFormat(text);
  const ratio = format.aspectRatio ?? null;
  if (!ratio || !DROPDOWN_RATIO_IDS.has(ratio)) return null;
  return ratio;
}

function ratioMatchers(source: string) {
  return [
    ...RATIO_IDS.map((id) => ({
      pattern: new RegExp(
        `(?:^|[^\\d])${id.replaceAll(".", "\\.")}(?!\\d)`,
        "g",
      ),
      value: id,
    })),
    ...NAMED_RATIOS.map((item) => ({
      pattern: new RegExp(item.pattern.source, item.pattern.flags),
      value: item.ratio,
    })),
  ].flatMap((item) =>
    [...source.matchAll(item.pattern)].map((match) => ({
      index: match.index ?? 0,
      value: item.value,
    })),
  );
}

export function requestedImageFormat(text: string): RequestedImageFormat {
  const source = normalizeDigits(text);
  const ratio = ratioMatchers(source).reduce<{ index: number; value: RatioId } | null>(
    (latest, match) =>
      !latest || match.index >= latest.index ? match : latest,
    null,
  );
  const resolution = latestMatch(
    source,
    RESOLUTIONS.map((item) => ({ pattern: item.pattern, value: item.resolution })),
  );
  const quality = latestMatch(
    source,
    QUALITIES.map((item) => ({ pattern: item.pattern, value: item.quality })),
  );
  if (!ratio && !resolution && !quality) return {};
  return {
    aspectRatio: ratio?.value,
    resolution: resolution?.value ?? (ratio ? configuredImageResolution() : undefined),
    quality: quality?.value ?? (ratio || resolution ? configuredImageQuality() : undefined),
  };
}

export function requestedImageFormats(text: string): RequestedImageFormat[] {
  const source = normalizeDigits(text);
  const shared = requestedImageFormat(text);
  const ratios: RatioId[] = [];
  for (const match of ratioMatchers(source).sort((a, b) => a.index - b.index)) {
    if (!ratios.includes(match.value)) ratios.push(match.value);
  }
  if (ratios.length === 0) {
    return shared.aspectRatio || shared.resolution || shared.quality ? [shared] : [];
  }
  return ratios.map((aspectRatio) => ({
    aspectRatio,
    resolution: shared.resolution ?? configuredImageResolution(),
    quality: shared.quality ?? configuredImageQuality(),
  }));
}

function ratiosIn(text: string) {
  return requestedImageFormats(text).filter((format) => format.aspectRatio);
}

function selectedFormat(ratio: RatioId): RequestedImageFormat {
  return {
    aspectRatio: ratio,
    resolution: configuredImageResolution(),
    quality: configuredImageQuality(),
  };
}

function latestFormatCue(lines: string[]) {
  for (let index = lines.length - 1; index >= 0; index -= 1) {
    const found = ratiosIn(lines[index] ?? "");
    if (found.length > 0) return found[found.length - 1] ?? null;
  }
  return null;
}

export function imageFormatsForRequest(
  userText: string,
  promptText: string,
  count: number,
  selectedRatio?: RatioId | null,
) {
  const max = skillImageCount();
  const lines = userText
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
  const latest = lines.at(-1) ?? "";
  const fromLatest = ratiosIn(latest);
  // Multiple canvases only when the user asked for more than one image, or the
  // latest line clearly requests more than one ratio (e.g. "one 9:16 and one 1:1").
  // A ratio menu or brief that lists many sizes must not spawn extra images.
  const multiCanvasAsk =
    count > 1 ||
    /\b(?:and|plus|also)\b|و\s+(?:یکی|یک|one)|one\s+.+\s+and\s+one\b/iu.test(
      latest,
    );
  if (fromLatest.length > 1 && multiCanvasAsk) {
    const total = Math.min(max, Math.max(1, count, fromLatest.length));
    return Array.from(
      { length: total },
      (_, index) => fromLatest[Math.min(index, fromLatest.length - 1)]!,
    );
  }
  const primary =
    fromLatest[0] ??
    latestFormatCue(lines) ??
    (selectedRatio ? selectedFormat(selectedRatio) : null) ??
    ratiosIn(promptText).at(-1) ??
    requestedImageFormat(`${promptText}\n${userText}`);
  const total = Math.min(max, Math.max(1, count));
  return Array.from({ length: total }, () => primary);
}

function lockPromptToRatio(prompt: string, ratio: RatioId) {
  let next = prompt;
  if (ratio !== "1:1") {
    next = next.replace(/(^|[^\p{L}\p{N}])square(?![\p{L}\p{N}])/giu, `$1${ratio}`);
    next = next.replace(/(^|[^\p{L}\p{N}])مربع(?![\p{L}\p{N}])/gu, `$1${ratio}`);
  }
  if (ratio !== "9:16") {
    next = next.replace(
      /(^|[^\p{L}\p{N}])(?:stories|story|reels|reel|استوری)(?![\p{L}\p{N}])/giu,
      `$1${ratio}`,
    );
  }
  for (const id of RATIO_IDS) {
    if (id === ratio) continue;
    next = next.replace(
      new RegExp(`(^|[^\\d])${id.replaceAll(".", "\\.")}(?!\\d)`, "g"),
      `$1${ratio}`,
    );
  }
  return next;
}

export function imageCanvasLine(format: RequestedImageFormat) {
  if (!format.aspectRatio && !format.resolution) return "";
  const ratio = format.aspectRatio ?? "the requested ratio";
  const resolution = format.resolution ?? configuredImageResolution();
  const quality = format.quality ? ` Quality: ${format.quality}.` : "";
  return `Canvas: ${ratio} at ${resolution}.${quality} Fill the entire frame at this exact ratio and resolution. Do not letterbox, pad, or crop the composition into another shape.`;
}

export function applyImageCanvas(prompt: string, format: RequestedImageFormat) {
  const locked = format.aspectRatio ? lockPromptToRatio(prompt, format.aspectRatio) : prompt;
  const line = imageCanvasLine(format);
  if (!line || locked.includes("Fill the entire frame at this exact ratio")) {
    return locked;
  }
  return `${locked.trim()}\n${line}`;
}

const KNOWN_RATIOS: Array<{ id: string; value: number }> = [
  { id: "9:16", value: 9 / 16 },
  { id: "16:9", value: 16 / 9 },
  { id: "1:1", value: 1 },
  { id: "4:5", value: 4 / 5 },
  { id: "5:4", value: 5 / 4 },
  { id: "3:4", value: 3 / 4 },
  { id: "4:3", value: 4 / 3 },
  { id: "2:3", value: 2 / 3 },
  { id: "3:2", value: 3 / 2 },
  { id: "9:19.5", value: 9 / 19.5 },
  { id: "21:9", value: 21 / 9 },
];

function closestKnownRatio(width: number, height: number) {
  const value = width / height;
  let best = KNOWN_RATIOS[0];
  let bestDistance = Infinity;
  for (const ratio of KNOWN_RATIOS) {
    const distance = Math.abs(Math.log(value) - Math.log(ratio.value));
    if (distance < bestDistance) {
      best = ratio;
      bestDistance = distance;
    }
  }
  return bestDistance < 0.06 ? best.id : simplifiedRatio(width, height);
}

function simplifiedRatio(width: number, height: number) {
  const divisor = greatestDivisor(width, height);
  return `${Math.round(width / divisor)}:${Math.round(height / divisor)}`;
}

function greatestDivisor(a: number, b: number) {
  let x = Math.abs(Math.round(a));
  let y = Math.abs(Math.round(b));
  while (y) {
    const next = x % y;
    x = y;
    y = next;
  }
  return x || 1;
}

function qualityTier(width: number, height: number) {
  const longEdge = Math.max(width, height);
  if (longEdge >= 3000) return "4K";
  if (longEdge >= 1800) return "2K";
  if (longEdge >= 1000) return "1K";
  return "512";
}

export function describeImageSize(width: number, height: number) {
  if (!width || !height) return "";
  return `${width}×${height} · ${closestKnownRatio(width, height)} · ${qualityTier(width, height)}`;
}
