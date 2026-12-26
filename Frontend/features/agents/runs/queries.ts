import "server-only";

import {
  conversationAnswerFromOutput,
  extractAnswerExcerpt,
  extractOutputFileHtml,
  extractOutputFilePath,
  extractOutputImagePaths,
  extractOutputOverlayHtml,
  extractOutputPublicationFiles,
  extractOutputMediaPrompt,
  extractOutputVideoPaths,
  extractChatPreviews,
  extractEditImagePath,
  extractHistorySources,
  extractPromptExcerpt,
} from "@/features/agents/runs/schema";
import type { SkillConversationTurn } from "@/features/agents/skill-services/question-resolution";
import {
  emptyGeneratedMediaPage,
  GENERATED_MEDIA_PAGE_SIZE,
  pageGeneratedMediaItems,
  type AgentGeneratedMediaPage,
  type AgentGeneratedMediaRecord,
} from "@/features/agents/runs/region-edit";
import type { AgentRunHistoryItem } from "@/features/agents/runs/types";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  isMissingRelationInSchemaCacheError,
  isMissingTableError,
} from "@/lib/supabase/errors";

type AgentRunRow = {
  id: string;
  brand_id: string;
  agent_id: string;
  user_id: string | null;
  input: unknown;
  output: unknown;
  model: string | null;
  retrieved_sources: unknown;
  created_at: string | null;
  latency_ms?: number | null;
};

const HISTORY_COLUMNS =
  "id, brand_id, agent_id, user_id, input, output, model, retrieved_sources, created_at, latency_ms";

/** Send time: the stored sent_at, otherwise created_at minus how long the reply took. */
export function historyStartedAt(row: {
  input: unknown;
  created_at: string | null;
  latency_ms?: number | null;
}) {
  const sent = Date.parse(readRecordField(row.input, "sent_at"));
  if (Number.isFinite(sent)) return new Date(sent).toISOString();
  const created = Date.parse(row.created_at ?? "");
  if (!Number.isFinite(created)) return row.created_at;
  const latency = numericLatency(row.latency_ms);
  return new Date(created - Math.max(0, latency)).toISOString();
}

function numericLatency(value: number | string | null | undefined) {
  const parsed = typeof value === "string" ? Number(value) : value;
  return typeof parsed === "number" && Number.isFinite(parsed) ? parsed : 0;
}

export function laterTimestamp(left?: string | null, right?: string | null) {
  if (!left) return right ?? null;
  if (!right) return left;
  const leftTime = Date.parse(left);
  const rightTime = Date.parse(right);
  if (Number.isNaN(leftTime)) return right;
  if (Number.isNaN(rightTime)) return left;
  return leftTime >= rightTime ? left : right;
}

function scopeSkillContext<
  Q extends {
    filter: (column: string, operator: string, value: string) => Q;
    gte: (column: string, value: string) => Q;
  },
>(
  query: Q,
  {
    vipSkillKey,
    contextSince,
    brandChat = false,
  }: {
    vipSkillKey?: string | null;
    contextSince?: string | null;
    brandChat?: boolean;
  },
) {
  const skillScoped = brandChat
    ? query.filter("input->>brand_chat", "eq", "true")
    : vipSkillKey
      ? query.filter("input->>vip_skill_key", "eq", vipSkillKey)
      : query.filter("input->>vip_skill_key", "is", "null");
  const scoped = brandChat
    ? skillScoped
    : skillScoped.filter("input->>brand_chat", "is", "null");
  const dated = contextSince ? scoped.gte("created_at", contextSince) : scoped;
  return dated.filter("input->>uploaded_image", "is", "null");
}

export async function getAgentRunHistory({
  brandId,
  agentId,
  userId,
  vipSkillKey,
  contextSince,
  limit = 40,
}: {
  brandId: string;
  agentId: string;
  userId: string;
  vipSkillKey?: string | null;
  contextSince?: string | null;
  limit?: number;
}): Promise<AgentRunHistoryItem[]> {
  const admin = createAdminClient();
  let query = admin
    .from("agent_runs")
    .select(HISTORY_COLUMNS)
    .eq("brand_id", brandId)
    .eq("user_id", userId);
  if (!vipSkillKey) query = query.eq("agent_id", agentId);
  query = scopeSkillContext(query, { vipSkillKey, contextSince });
  const { data, error } = await query
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error) {
    throw error;
  }

  return attachPinnedPaths(
    brandId,
    ((data ?? []) as AgentRunRow[]).map((row) => toHistoryItem(row)),
  );
}

export async function getBrandChatHistory({
  brandId,
  userId,
  contextSince,
  limit = 40,
}: {
  brandId: string;
  userId: string;
  contextSince?: string | null;
  limit?: number;
}): Promise<AgentRunHistoryItem[]> {
  const admin = createAdminClient();
  let query = admin
    .from("agent_runs")
    .select(HISTORY_COLUMNS)
    .eq("brand_id", brandId)
    .eq("user_id", userId);
  query = scopeSkillContext(query, { brandChat: true, contextSince });
  const { data, error } = await query
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error) {
    throw error;
  }

  return attachPinnedPaths(
    brandId,
    ((data ?? []) as AgentRunRow[]).map((row) => toHistoryItem(row)),
  );
}

export async function markBrandChatRun(runId: string) {
  if (!runId) return;
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("agent_runs")
    .select("input")
    .eq("id", runId)
    .maybeSingle();
  if (error || !data) return;
  const input =
    data.input && typeof data.input === "object" && !Array.isArray(data.input)
      ? (data.input as Record<string, unknown>)
      : {};
  const { error: updateError } = await admin
    .from("agent_runs")
    .update({ input: { ...input, brand_chat: true } })
    .eq("id", runId);
  if (updateError) throw updateError;
}

const MEDIA_HISTORY_PAGE_SIZE = 100;
const MEDIA_HISTORY_MAX_PAGES = 20;

export async function listAgentGeneratedMedia({
  brandId,
  agentId,
  userId,
  page = 1,
}: {
  brandId: string;
  agentId: string;
  userId: string;
  page?: number;
}): Promise<AgentGeneratedMediaPage> {
  const admin = createAdminClient();
  const safePage = Math.max(1, Math.floor(page) || 1);
  const offset = (safePage - 1) * GENERATED_MEDIA_PAGE_SIZE;
  const { data, error } = await admin.rpc("list_agent_generated_media", {
    p_brand_id: brandId,
    p_agent_id: agentId,
    p_user_id: userId,
    p_limit: GENERATED_MEDIA_PAGE_SIZE,
    p_offset: offset,
  });

  if (!error) {
    return pageFromGeneratedMediaPayload(data, safePage);
  }
  if (!isMissingFunctionError(error)) {
    throw error;
  }

  return listAgentGeneratedMediaByScan({
    brandId,
    agentId,
    userId,
    page: safePage,
  });
}

async function listAgentGeneratedMediaByScan({
  brandId,
  agentId,
  userId,
  page,
}: {
  brandId: string;
  agentId: string;
  userId: string;
  page: number;
}) {
  const admin = createAdminClient();
  const pins = await listGeneratedMediaPins({ brandId, agentId });
  const collected: AgentGeneratedMediaRecord[] = [];

  for (let index = 0; index < MEDIA_HISTORY_MAX_PAGES; index += 1) {
    const from = index * MEDIA_HISTORY_PAGE_SIZE;
    const { data, error } = await admin
      .from("agent_runs")
      .select("id, output, created_at")
      .eq("brand_id", brandId)
      .eq("agent_id", agentId)
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .range(from, from + MEDIA_HISTORY_PAGE_SIZE - 1);

    if (error) throw error;
    const rows = (data ?? []) as Array<{
      id: string;
      output: unknown;
      created_at: string | null;
    }>;
    for (const row of rows) {
      const createdAt = row.created_at;
      const generationPrompt = extractOutputMediaPrompt(row.output) || null;
      for (const path of extractOutputImagePaths(row.output)) {
        const pin = pins.get(path);
        collected.push({
          runId: row.id,
          path,
          type: "image",
          createdAt,
          pinned: Boolean(pin),
          pinnedAt: pin ?? null,
          generationPrompt,
        });
      }
      for (const path of extractOutputVideoPaths(row.output)) {
        const pin = pins.get(path);
        collected.push({
          runId: row.id,
          path,
          type: "video",
          createdAt,
          pinned: Boolean(pin),
          pinnedAt: pin ?? null,
          generationPrompt,
        });
      }
    }
    if (rows.length < MEDIA_HISTORY_PAGE_SIZE) break;
  }

  return pageGeneratedMediaItems(collected, page);
}

async function listGeneratedMediaPins({
  brandId,
  agentId,
}: {
  brandId: string;
  agentId: string;
}) {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("agent_generated_media_pins")
    .select("storage_path, pinned_at")
    .eq("brand_id", brandId)
    .eq("agent_id", agentId);
  if (error) {
    if (
      isMissingTableError(error) ||
      isMissingRelationInSchemaCacheError(error)
    ) {
      return new Map<string, string>();
    }
    throw error;
  }
  return new Map(
    ((data ?? []) as Array<{ storage_path: string; pinned_at: string }>).map(
      (row) => [row.storage_path, row.pinned_at],
    ),
  );
}

function pageFromGeneratedMediaPayload(data: unknown, page: number) {
  const payload = (
    typeof data === "string" ? JSON.parse(data) : data
  ) as {
    total?: number | string;
    items?: Array<{
      run_id?: string;
      storage_path?: string;
      media_type?: string;
      created_at?: string | null;
      pinned?: boolean;
      generation_prompt?: string | null;
    }>;
  } | null;
  const totalCount = Number(payload?.total ?? 0);
  const items: AgentGeneratedMediaRecord[] = (payload?.items ?? []).flatMap(
    (item) => {
      if (
        !item?.storage_path ||
        (item.media_type !== "image" && item.media_type !== "video")
      ) {
        return [];
      }
      const generationPrompt =
        typeof item.generation_prompt === "string"
          ? item.generation_prompt.trim()
          : "";
      return [
        {
          runId: item.run_id ?? "",
          path: item.storage_path,
          type: item.media_type,
          createdAt: item.created_at ?? null,
          pinned: Boolean(item.pinned),
          generationPrompt: generationPrompt || null,
        },
      ];
    },
  );
  if (!Number.isFinite(totalCount)) return emptyGeneratedMediaPage(page);
  return {
    items,
    page,
    pageSize: GENERATED_MEDIA_PAGE_SIZE,
    totalCount,
    hasPreviousPage: page > 1,
    hasNextPage: page * GENERATED_MEDIA_PAGE_SIZE < totalCount,
  };
}

function isMissingFunctionError(error: { code?: string; message?: string }) {
  return (
    error.code === "PGRST202" ||
    error.code === "42883" ||
    (/list_agent_generated_media/i.test(error.message ?? "") &&
      /not find|does not exist/i.test(error.message ?? ""))
  );
}

function historyStoragePaths(item: AgentRunHistoryItem) {
  const documentPath =
    item.filePath ||
    (item.fileHtml ? `${item.brandId}/${item.id}/document.html` : "");
  return [
    ...item.imagePaths,
    ...item.videoPaths,
    ...(documentPath ? [documentPath] : []),
    ...(item.publicationFiles ?? []).map((file) => file.path),
  ];
}

async function listPinsForStoragePaths(brandId: string, paths: string[]) {
  if (paths.length === 0) return new Map<string, string>();
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("agent_generated_media_pins")
    .select("storage_path, pinned_at")
    .eq("brand_id", brandId)
    .in("storage_path", paths);
  if (error) {
    if (
      isMissingTableError(error) ||
      isMissingRelationInSchemaCacheError(error)
    ) {
      return new Map<string, string>();
    }
    throw error;
  }
  return new Map(
    ((data ?? []) as Array<{ storage_path: string; pinned_at: string }>).map(
      (row) => [row.storage_path, row.pinned_at],
    ),
  );
}

async function attachPinnedPaths(
  brandId: string,
  items: AgentRunHistoryItem[],
) {
  const paths = Array.from(
    new Set(items.flatMap((item) => historyStoragePaths(item))),
  );
  const pins = await listPinsForStoragePaths(brandId, paths);
  return items.map((item) => ({
    ...item,
    pinnedPaths: historyStoragePaths(item).filter((path) => pins.has(path)),
  }));
}

function toHistoryItem(row: AgentRunRow): AgentRunHistoryItem {
  return {
    id: row.id,
    brandId: row.brand_id,
    agentId: row.agent_id,
    userId: row.user_id,
    promptExcerpt: extractPromptExcerpt(row.input),
    chatPreviews: extractChatPreviews(row.input),
    editImagePath: extractEditImagePath(row.input) || undefined,
    answerExcerpt: extractAnswerExcerpt(row.output),
    model: row.model,
    sources: extractHistorySources(row.retrieved_sources),
    createdAt: row.created_at,
    startedAt: historyStartedAt(row),
    imagePaths: extractOutputImagePaths(row.output),
    videoPaths: extractOutputVideoPaths(row.output),
    mediaPrompt: extractOutputMediaPrompt(row.output) || undefined,
    fileHtml: extractOutputFileHtml(row.output) || undefined,
    filePath: extractOutputFilePath(row.output) || undefined,
    overlayHtml: extractOutputOverlayHtml(row.output) || undefined,
    publicationFiles: extractOutputPublicationFiles(row.output),
  };
}

function readRecordField(value: unknown, key: string) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return "";
  const field = (value as Record<string, unknown>)[key];
  return typeof field === "string" ? field.trim() : "";
}

export async function listRecentAgentTurns({
  brandId,
  agentId,
  userId,
  excludeRunIds = [],
  chatSince,
  vipSkillKey,
  brandChat = false,
  limit = 200,
}: {
  brandId: string;
  agentId: string;
  userId: string;
  excludeRunIds?: string[];
  chatSince?: string | null;
  vipSkillKey?: string | null;
  brandChat?: boolean;
  limit?: number;
}): Promise<SkillConversationTurn[]> {
  const admin = createAdminClient();
  let query = admin
    .from("agent_runs")
    .select("id, input, output, created_at, latency_ms")
    .eq("brand_id", brandId)
    .eq("user_id", userId);
  if (!brandChat && !vipSkillKey) query = query.eq("agent_id", agentId);
  query = scopeSkillContext(query, {
    vipSkillKey,
    contextSince: chatSince,
    brandChat,
  });
  if (chatSince) {
    query = query
      .gte("created_at", chatSince)
      .order("created_at", { ascending: true })
      .limit(limit);
  } else {
    query = query.order("created_at", { ascending: false }).limit(limit);
  }
  const { data, error } = await query;

  if (error) {
    throw error;
  }

  const excluded = new Set(excludeRunIds);
  const rows = (
    (data ?? []) as Array<{
      id: string;
      input: unknown;
      output: unknown;
      created_at: string | null;
      latency_ms?: number | null;
    }>
  ).filter((row) => !excluded.has(row.id));
  const ordered = [...rows].sort((left, right) => {
    const bySent =
      Date.parse(historyStartedAt(left) ?? "") -
      Date.parse(historyStartedAt(right) ?? "");
    if (Number.isFinite(bySent) && bySent !== 0) return bySent;
    return Date.parse(left.created_at ?? "") - Date.parse(right.created_at ?? "");
  });
  return ordered.flatMap((row) => {
      const prompt = readRecordField(row.input, "prompt");
      const answer = conversationAnswerFromOutput(row.output);
      const skillKey = readRecordField(row.input, "vip_skill_key");
      if (!prompt && !answer) return [];
      return [{ prompt, answer, ...(skillKey ? { skillKey } : {}) }];
    });
}

async function chatImagePaths({
  brandId,
  agentId,
  userId,
  excludeRunIds = [],
  chatSince,
  limit,
}: {
  brandId: string;
  agentId: string;
  userId: string;
  excludeRunIds?: string[];
  chatSince?: string | null;
  limit: number;
}) {
  const admin = createAdminClient();
  let query = admin
    .from("agent_runs")
    .select("id, output")
    .eq("brand_id", brandId)
    .eq("agent_id", agentId)
    .eq("user_id", userId)
    .filter("input->>uploaded_image", "is", "null");
  if (chatSince) {
    query = query
      .gte("created_at", chatSince)
      .order("created_at", { ascending: true })
      .limit(200);
  } else {
    query = query.order("created_at", { ascending: false }).limit(200);
  }
  const { data, error } = await query;
  if (error) throw error;
  const excluded = new Set(excludeRunIds);
  const rows = ((data ?? []) as Array<{ id: string; output: unknown }>).filter(
    (row) => !excluded.has(row.id),
  );
  const ordered = chatSince ? rows : rows.reverse();
  const paths: string[] = [];
  for (let index = ordered.length - 1; index >= 0 && paths.length < limit; index -= 1) {
    const images = [...extractOutputImagePaths(ordered[index]?.output)].reverse();
    for (const path of images) {
      if (paths.length >= limit || paths.includes(path)) continue;
      paths.push(path);
    }
  }
  return paths;
}

export async function latestChatImagePath({
  brandId,
  agentId,
  userId,
  excludeRunIds = [],
  chatSince,
}: {
  brandId: string;
  agentId: string;
  userId: string;
  excludeRunIds?: string[];
  chatSince?: string | null;
}) {
  const [path] = await chatImagePaths({
    brandId,
    agentId,
    userId,
    excludeRunIds,
    chatSince,
    limit: 1,
  });
  return path ?? "";
}

export async function recentChatImagePaths({
  brandId,
  agentId,
  userId,
  excludeRunIds = [],
  chatSince,
  limit = 3,
}: {
  brandId: string;
  agentId: string;
  userId: string;
  excludeRunIds?: string[];
  chatSince?: string | null;
  limit?: number;
}) {
  return chatImagePaths({
    brandId,
    agentId,
    userId,
    excludeRunIds,
    chatSince,
    limit,
  });
}

