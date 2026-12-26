export const GENERATED_MEDIA_PAGE_SIZE = 5;
export const EDIT_MARKED_AREAS_PROMPT = "Edit the marked areas.";

const MAX_REGION_COMMENTS = 6;
const MAX_REGION_COMMENT_LENGTH = 240;

export type ImageEditRegion = {
  x: number;
  y: number;
  width?: number;
  height?: number;
  comment: string;
};

export type AgentGeneratedMediaRecord = {
  runId: string;
  path: string;
  type: "image" | "video";
  createdAt: string | null;
  pinned: boolean;
  pinnedAt?: string | null;
  generationPrompt?: string | null;
};

export type AgentGeneratedMediaPage = {
  items: AgentGeneratedMediaRecord[];
  page: number;
  pageSize: number;
  totalCount: number;
  hasPreviousPage: boolean;
  hasNextPage: boolean;
};

export function emptyGeneratedMediaPage(
  page = 1,
): AgentGeneratedMediaPage {
  return {
    items: [],
    page,
    pageSize: GENERATED_MEDIA_PAGE_SIZE,
    totalCount: 0,
    hasPreviousPage: false,
    hasNextPage: false,
  };
}

export function clampGeneratedMediaPage(value: unknown) {
  const parsed = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(parsed) || parsed < 1) return 1;
  return Math.min(10_000, Math.floor(parsed));
}

export function pageGeneratedMediaItems(
  items: AgentGeneratedMediaRecord[],
  page = 1,
  pageSize = GENERATED_MEDIA_PAGE_SIZE,
): AgentGeneratedMediaPage {
  const safePage = clampGeneratedMediaPage(page);
  const sorted = [...items].sort(compareGeneratedMedia);
  const start = (safePage - 1) * pageSize;
  return {
    items: sorted.slice(start, start + pageSize),
    page: safePage,
    pageSize,
    totalCount: sorted.length,
    hasPreviousPage: safePage > 1,
    hasNextPage: start + pageSize < sorted.length,
  };
}

function compareGeneratedMedia(
  left: AgentGeneratedMediaRecord,
  right: AgentGeneratedMediaRecord,
) {
  if (left.pinned !== right.pinned) return left.pinned ? -1 : 1;
  if (left.pinned && right.pinned) {
    return (right.pinnedAt ?? "").localeCompare(left.pinnedAt ?? "");
  }
  return (right.createdAt ?? "").localeCompare(left.createdAt ?? "");
}

export function parseImageEditRegions(value: unknown): ImageEditRegion[] {
  let parsed = value;
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return [];
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(parsed)) return [];

  const regions: ImageEditRegion[] = [];
  for (const item of parsed) {
    if (!item || typeof item !== "object") continue;
    const record = item as Record<string, unknown>;
    const x = typeof record.x === "number" ? record.x : Number(record.x);
    const y = typeof record.y === "number" ? record.y : Number(record.y);
    const comment =
      typeof record.comment === "string" ? record.comment.trim() : "";
    const width = optionalSpan(record.width);
    const height = optionalSpan(record.height);
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    if (x < 0 || x > 1 || y < 0 || y > 1 || !comment) continue;
    regions.push({
      x,
      y,
      ...(width && height ? { width, height } : {}),
      comment: comment.slice(0, MAX_REGION_COMMENT_LENGTH),
    });
    if (regions.length >= MAX_REGION_COMMENTS) break;
  }
  return regions;
}

export function describeImageRegion(
  x: number,
  y: number,
  width?: number,
  height?: number,
) {
  const across = clampUnit(x);
  const down = clampUnit(y);
  const spanW =
    typeof width === "number" && width > 0 ? Math.min(width, 1 - across) : 0;
  const spanH =
    typeof height === "number" && height > 0 ? Math.min(height, 1 - down) : 0;
  const centerX = spanW > 0 ? across + spanW / 2 : across;
  const centerY = spanH > 0 ? down + spanH / 2 : down;
  const place = placeName(centerX, centerY);
  if (spanW >= 0.02 || spanH >= 0.02) {
    return {
      place,
      detail: `${place} of the picture, the outlined area from ${Math.round(across * 100)}% to ${Math.round((across + spanW) * 100)}% across and ${Math.round(down * 100)}% to ${Math.round((down + spanH) * 100)}% down`,
    };
  }
  return {
    place,
    detail: `${place} of the picture, about ${Math.round(across * 100)}% from the left and ${Math.round(down * 100)}% from the top`,
  };
}

export function composeImageRegionEditRequest(
  regions: ImageEditRegion[],
  note = "",
) {
  const lines = regions.map((region, index) => {
    const { detail } = describeImageRegion(
      region.x,
      region.y,
      region.width,
      region.height,
    );
    return `Region ${index + 1} is the ${detail}, marked ${index + 1}: ${region.comment.trim()}`;
  });
  const extra = note.trim();
  return [
    "Edit the attached current image.",
    "The outlined areas and numbered marks show the commented areas and must not appear in the result.",
    ...lines,
    extra ? `Also apply this note: ${extra}` : "",
    "Change only those commented areas and keep every other part of the image the same.",
  ]
    .filter(Boolean)
    .join("\n");
}

export function promptForRegionEdit(
  rawPrompt: string,
  regions: ImageEditRegion[],
) {
  const comments = parseImageEditRegions(regions);
  if (comments.length === 0) return rawPrompt.trim();
  const fromRegions = composeImageRegionEditRequest(comments);
  const note = rawPrompt.trim();
  if (
    !note ||
    note === EDIT_MARKED_AREAS_PROMPT ||
    note === fromRegions ||
    note.startsWith("Edit the attached current image.")
  ) {
    return fromRegions;
  }
  return composeImageRegionEditRequest(comments, note);
}

function optionalSpan(value: unknown) {
  const parsed = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(parsed) || parsed <= 0 || parsed > 1) return undefined;
  return parsed;
}

function placeName(x: number, y: number) {
  const horizontal = x < 0.34 ? "left" : x > 0.66 ? "right" : "center";
  const vertical = y < 0.34 ? "top" : y > 0.66 ? "bottom" : "middle";
  if (horizontal === "center" && vertical === "middle") return "center";
  if (horizontal === "center") return vertical;
  if (vertical === "middle") return horizontal;
  return `${vertical} ${horizontal}`;
}

function clampUnit(value: number) {
  if (!Number.isFinite(value)) return 0;
  return Math.min(1, Math.max(0, value));
}
