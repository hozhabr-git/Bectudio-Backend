import { visibleChatPrompt } from "@/features/agents/runs/chat-attachment";
import type {
  AgentKnowledgeModuleScope,
  AgentRunFormState,
  AgentRunRetrievedSource,
  AgentRunSource,
} from "@/features/agents/runs/types";
import type { CatalogAgentKey } from "@/features/agents/catalog/types";

export const initialAgentRunFormState: AgentRunFormState = {
  status: "idle",
  message: "",
};

export const agentRunProvider = "OPENROUTER";

function formString(formData: FormData, key: string) {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

/**
 * Bounds the current chat.
 * A New Chat timestamp wins, so that chat keeps its own answers and a new
 * chat does not inherit the previous one. Generated history is not bounded here.
 */
export function chatContextSince(
  chatSince?: string | null,
  skillUpdatedAt?: string | null,
) {
  if (chatSince) return chatSince;
  return skillUpdatedAt ?? null;
}

export function parseChatSince(value: unknown) {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!/^\d{4}-\d{2}-\d{2}T/.test(trimmed)) return null;
  const time = Date.parse(trimmed);
  if (!Number.isFinite(time)) return null;
  return new Date(time).toISOString();
}

/** Click time from the composer. Rejects a clock that is far from the server. */
export function parseSentAt(value: unknown, now = Date.now()) {
  const parsed = parseChatSince(value);
  if (!parsed) return null;
  const time = Date.parse(parsed);
  if (time > now + 5 * 60 * 1000) return null;
  if (time < now - 2 * 24 * 60 * 60 * 1000) return null;
  return parsed;
}

export function parseExcludedRunIds(value: unknown): string[] {
  if (typeof value !== "string" || !value.trim()) return [];
  try {
    const parsed = JSON.parse(value) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (id): id is string =>
          typeof id === "string" && id.trim().length > 0 && id.length <= 80,
      )
      .map((id) => id.trim())
      .slice(0, 200);
  } catch {
    return [];
  }
}

export function validateAgentRunFormData(
  formData: FormData,
  parseAgentKey: (value: string) => CatalogAgentKey | null,
): {
  agentKey: CatalogAgentKey | null;
  prompt: string | null;
  error: string | null;
} {
  const agentKey = parseAgentKey(formString(formData, "agent_key"));
  const prompt = formString(formData, "prompt");

  if (!agentKey) {
    return { agentKey: null, prompt: null, error: "Choose a valid agent." };
  }

  if (!prompt) {
    return { agentKey, prompt: null, error: "Enter a request for this agent." };
  }

  return { agentKey, prompt, error: null };
}

// Agent images are stored at `${brandId}/${runId}/${index}.jpg` (older runs
// used `.png`), so the first
// path segment is the owning brand. Only paths whose first segment matches the
// caller's brand may be signed — otherwise an authenticated user could mint
// signed URLs for another brand's private images by passing arbitrary paths
// (cross-tenant IDOR). Returns at most `limit` owned paths.
export function filterOwnedAgentImagePaths(
  imagePaths: string[],
  brandId: string | null,
  limit = 8,
): string[] {
  if (!brandId) {
    return [];
  }

  return imagePaths
    .filter((path) => path.split("/")[0] === brandId)
    .slice(0, limit);
}

export function parseOwnedAgentMediaPath(
  storagePath: string,
  brandId: string | null,
): { brandId: string; runId: string; fileName: string } | null {
  if (!brandId) return null;
  const path = storagePath.trim();
  if (
    !path ||
    path.includes("..") ||
    path.includes("\\") ||
    path.startsWith("/")
  ) {
    return null;
  }

  const parts = path.split("/");
  if (parts.length !== 3) return null;

  const [owner, runId, fileName] = parts;
  if (owner !== brandId) return null;
  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      runId,
    )
  ) {
    return null;
  }
  if (!isGeneratedStorageFileName(fileName)) {
    return null;
  }

  return { brandId: owner, runId, fileName };
}

/** Companion list thumbnail for a full generated image path (`0.jpg` → `0.thumb.jpg`). */
export function agentImageThumbnailPath(storagePath: string) {
  const path = storagePath.trim();
  const match = path.match(/^(.*\/\d+)\.(png|jpe?g|webp)$/i);
  if (!match || /\.thumb$/i.test(match[1] ?? "")) return null;
  return `${match[1]}.thumb.jpg`;
}

/** Companion list thumbnail for a generated video (`0.mp4` → `0.video.thumb.jpg`). */
export function agentVideoThumbnailPath(storagePath: string) {
  const path = storagePath.trim();
  const match = path.match(/^(.*\/\d+)\.mp4$/i);
  if (!match) return null;
  return `${match[1]}.video.thumb.jpg`;
}

export function agentMediaThumbnailPath(storagePath: string) {
  return agentImageThumbnailPath(storagePath) ?? agentVideoThumbnailPath(storagePath);
}

/** Sign in batches. A single request used to keep only the first 40 and treat the rest as missing. */
export function chunkMediaPaths(paths: string[], size = 40) {
  const chunks: string[][] = [];
  const step = Math.max(1, size);
  for (let index = 0; index < paths.length; index += step) {
    chunks.push(paths.slice(index, index + step));
  }
  return chunks;
}

export function filterOwnedAgentMediaPaths(
  mediaPaths: string[],
  brandId: string | null,
  limit = 40,
): string[] {
  if (!brandId) {
    return [];
  }

  return mediaPaths
    .filter((path) => Boolean(parseOwnedAgentMediaPath(path, brandId)))
    .slice(0, limit);
}

export function parseRequiredModuleTypes(value: unknown) {
  if (!Array.isArray(value)) {
    return [];
  }

  return Array.from(
    new Set(
      value
        .filter((item): item is string => typeof item === "string")
        .map((item) => item.trim())
        .filter(Boolean),
    ),
  );
}

export function buildAgentKnowledgeModuleScope({
  requiredModuleTypes,
  syncedModuleIds,
}: {
  requiredModuleTypes: string[];
  syncedModuleIds: string[];
}): AgentKnowledgeModuleScope {
  const filteredModuleIds = Array.from(new Set(syncedModuleIds));

  if (requiredModuleTypes.length === 0) {
    return {
      requiredModuleTypes,
      filteredModuleIds: [],
      filter: null,
    };
  }

  if (filteredModuleIds.length === 1) {
    return {
      requiredModuleTypes,
      filteredModuleIds,
      filter: {
        key: "module_id",
        type: "eq",
        value: filteredModuleIds[0],
      },
    };
  }

  return {
    requiredModuleTypes,
    filteredModuleIds,
    filter: {
      key: "module_id",
      type: "in",
      value: filteredModuleIds,
    },
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function toSafeFileName(value: unknown) {
  return typeof value === "string" && value.trim()
    ? value.trim().slice(0, 200)
    : "Knowledge file";
}

function toSafeScore(value: unknown) {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function toSafeProviderFileId(value: unknown) {
  return typeof value === "string" && value.trim()
    ? value.trim().slice(0, 200)
    : null;
}

function toSafeAttributes(value: unknown) {
  if (!isRecord(value)) {
    return null;
  }

  return Object.entries(value).reduce<Record<string, string | number | boolean>>(
    (attributes, [key, attributeValue]) => {
      if (
        typeof attributeValue === "string" ||
        typeof attributeValue === "number" ||
        typeof attributeValue === "boolean"
      ) {
        attributes[key.slice(0, 64)] =
          typeof attributeValue === "string"
            ? attributeValue.slice(0, 512)
            : attributeValue;
      }

      return attributes;
    },
    {},
  );
}

export function extractAgentRunSources(response: unknown) {
  if (!isRecord(response) || !Array.isArray(response.output)) {
    return [];
  }

  const sourcesByKey = new Map<string, AgentRunRetrievedSource>();

  response.output.forEach((item) => {
    if (!isRecord(item) || item.type !== "file_search_call") {
      return;
    }

    const results = Array.isArray(item.results) ? item.results : [];

    results.forEach((result) => {
      if (!isRecord(result)) {
        return;
      }

      const providerFileId = toSafeProviderFileId(result.file_id);
      const fileName = toSafeFileName(result.filename);
      const key = providerFileId ?? fileName;

      if (!sourcesByKey.has(key)) {
        sourcesByKey.set(key, {
          fileName,
          score: toSafeScore(result.score),
          providerFileId,
          attributes: toSafeAttributes(result.attributes),
        });
      }
    });
  });

  return Array.from(sourcesByKey.values()).slice(0, 10);
}

export function toAgentRunDisplaySources(sources: AgentRunRetrievedSource[]) {
  return sources.map<AgentRunSource>(({ fileName, score }) => ({
    fileName,
    score,
  }));
}

export function extractPromptExcerpt(value: unknown) {
  if (!isRecord(value) || typeof value.prompt !== "string") {
    return "Prompt not recorded";
  }
  if (value.prompt_hidden === true) return "";

  return visibleChatPrompt(value.prompt) || "Prompt not recorded";
}

export function extractChatPreviews(value: unknown) {
  if (!isRecord(value) || !Array.isArray(value.chat_previews)) return [];
  return value.chat_previews.flatMap((item) =>
    typeof item === "string" && item.startsWith("data:image/") ? [item] : [],
  );
}

export function extractEditImagePath(value: unknown) {
  if (!isRecord(value) || typeof value.edit_image_path !== "string") return "";
  const path = value.edit_image_path.trim();
  if (!path || path.length > 300 || path.includes("..") || path.includes("\\")) {
    return "";
  }
  return path;
}

function htmlToPlainText(html: string) {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/\s+/g, " ")
    .trim();
}

function isDownloadNotice(answer: string) {
  return (
    answer === "فایل برای دانلود آماده است." ||
    answer === "The file is ready to download."
  );
}

/** The words of this chat turn. A download notice keeps the saved document behind it. */
export function conversationAnswerFromOutput(value: unknown) {
  if (!isRecord(value) || typeof value.answer !== "string") return "";
  const answer = value.answer.trim();
  const fileHtml = typeof value.file_html === "string" ? value.file_html : "";
  if (!answer || !fileHtml || !isDownloadNotice(answer)) return answer;
  const plain = htmlToPlainText(fileHtml);
  return plain ? `${plain}\n\n${answer}` : answer;
}

export function extractAnswerExcerpt(value: unknown) {
  if (!isRecord(value) || typeof value.answer !== "string") {
    return "Answer not recorded";
  }

  return conversationAnswerFromOutput(value) || "Answer not recorded";
}

export function extractOutputImagePaths(value: unknown): string[] {
  if (!isRecord(value) || !Array.isArray(value.image_paths)) {
    return [];
  }
  return value.image_paths.filter(
    (path): path is string => typeof path === "string" && path.trim().length > 0,
  );
}

export function extractOutputVideoPaths(value: unknown): string[] {
  if (!isRecord(value) || !Array.isArray(value.video_paths)) {
    return [];
  }
  return value.video_paths.filter(
    (path): path is string => typeof path === "string" && path.trim().length > 0,
  );
}

export function extractOutputFileHtml(value: unknown): string {
  if (!isRecord(value) || typeof value.file_html !== "string") return "";
  return value.file_html.trim();
}

export function extractOutputFilePath(value: unknown): string {
  if (!isRecord(value) || typeof value.file_path !== "string") return "";
  return value.file_path.trim();
}

export function isGeneratedStorageFileName(fileName: string) {
  return (
    /^\d+\.(?:png|jpe?g|webp|mp4)$/i.test(fileName) ||
    /^\d+\.thumb\.jpe?g$/i.test(fileName) ||
    /^\d+\.video\.thumb\.jpe?g$/i.test(fileName) ||
    /^document\.html$/i.test(fileName) ||
    /^brochure\.(pdf|pptx)$/i.test(fileName)
  );
}

export function outputOwnsStoragePath(value: unknown, storagePath: string) {
  const path = storagePath.trim();
  if (!path) return false;
  if (extractOutputImagePaths(value).includes(path)) return true;
  if (extractOutputVideoPaths(value).includes(path)) return true;
  const filePath = extractOutputFilePath(value);
  if (filePath && filePath === path) return true;
  if (extractOutputFileHtml(value) && /\/document\.html$/i.test(path)) return true;
  return extractOutputPublicationFiles(value).some((file) => file.path === path);
}

export function extractOutputPublicationFiles(value: unknown): Array<{
  kind: "pdf" | "pptx";
  path: string;
  label: string;
}> {
  if (!isRecord(value) || !Array.isArray(value.publication_files)) return [];
  return value.publication_files.flatMap((item) => {
    if (!isRecord(item)) return [];
    const kind: "pdf" | "pptx" | "" =
      item.kind === "pptx" ? "pptx" : item.kind === "pdf" ? "pdf" : "";
    const path = typeof item.path === "string" ? item.path.trim() : "";
    const label = typeof item.label === "string" ? item.label.trim() : "";
    if (!kind || !path) return [];
    return [{ kind, path, label: label || (kind === "pdf" ? "Print brochure" : "Editable presentation") }];
  });
}

export function extractOutputOverlayHtml(value: unknown): string {
  if (!isRecord(value) || typeof value.overlay_html !== "string") return "";
  return value.overlay_html.trim();
}

export function extractOutputMediaPrompt(value: unknown): string {
  if (!isRecord(value)) return "";
  const imagePrompt =
    typeof value.image_prompt === "string" ? value.image_prompt.trim() : "";
  if (imagePrompt) return imagePrompt;
  const videoPrompt =
    typeof value.video_prompt === "string" ? value.video_prompt.trim() : "";
  return videoPrompt;
}

export function extractHistorySources(value: unknown) {
  if (!Array.isArray(value)) {
    return [];
  }

  return value.flatMap<AgentRunSource>((source) => {
    if (!isRecord(source)) {
      return [];
    }

    return [
      {
        fileName: toSafeFileName(source.fileName),
        score: toSafeScore(source.score),
      },
    ];
  });
}

export function toAgentRunAuditMetadata({
  brandId,
  agentId,
  agentKey,
  runId,
  userId,
  model,
}: {
  brandId: string;
  agentId: string;
  agentKey: CatalogAgentKey;
  runId: string;
  userId: string;
  model: string;
}) {
  return {
    brand_id: brandId,
    agent_id: agentId,
    agent_key: agentKey,
    run_id: runId,
    user_id: userId,
    model,
  };
}

