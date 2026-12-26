import "server-only";

import {
  createSkillChatIndex,
  forgetUnownedSkillChatRuns,
  parseSkillChatIndex,
  skillChatRunsFromHistory,
  syncSkillChats,
  type SkillChatIndex,
} from "@/features/agents/runs/skill-chats";
import type { AgentRunHistoryItem } from "@/features/agents/runs/types";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  isMissingRelationInSchemaCacheError,
  isMissingTableError,
} from "@/lib/supabase/errors";

export { skillChatMemoryKey, skillChatRunsFromHistory } from "@/features/agents/runs/skill-chats";

export async function getSkillChatIndex({
  brandId,
  userId,
  memoryKey,
}: {
  brandId: string;
  userId: string;
  memoryKey: string;
}): Promise<SkillChatIndex | null> {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("agent_skill_chat_indexes")
    .select("index_json")
    .eq("brand_id", brandId)
    .eq("user_id", userId)
    .eq("memory_key", memoryKey)
    .maybeSingle();

  if (error) {
    if (isMissingTableError(error) || isMissingRelationInSchemaCacheError(error)) {
      return null;
    }
    throw error;
  }
  if (!data?.index_json) return null;
  return parseSkillChatIndex(JSON.stringify(data.index_json));
}

export async function saveSkillChatIndex({
  brandId,
  userId,
  memoryKey,
  index,
}: {
  brandId: string;
  userId: string;
  memoryKey: string;
  index: SkillChatIndex;
}): Promise<void> {
  const admin = createAdminClient();
  const { error } = await admin.from("agent_skill_chat_indexes").upsert(
    {
      brand_id: brandId,
      user_id: userId,
      memory_key: memoryKey,
      index_json: index,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "brand_id,user_id,memory_key" },
  );
  if (error) {
    if (isMissingTableError(error) || isMissingRelationInSchemaCacheError(error)) {
      return;
    }
    throw error;
  }
}

export async function loadOrCreateSkillChatIndex({
  brandId,
  userId,
  memoryKey,
  runs,
}: {
  brandId: string;
  userId: string;
  memoryKey: string;
  runs: readonly AgentRunHistoryItem[];
}): Promise<SkillChatIndex> {
  const chatRuns = skillChatRunsFromHistory(runs);
  const existing = await getSkillChatIndex({ brandId, userId, memoryKey });
  if (existing) {
    const owned = await ownedSkillChatRunIds({
      brandId,
      userId,
      runIds: existing.chats.flatMap((chat) => chat.runIds),
    });
    const scoped = forgetUnownedSkillChatRuns(existing, owned, chatRuns);
    const synced = syncSkillChats(scoped, chatRuns);
    if (synced !== existing) {
      await saveSkillChatIndex({ brandId, userId, memoryKey, index: synced });
    }
    return synced;
  }
  const created = createSkillChatIndex(chatRuns);
  await saveSkillChatIndex({ brandId, userId, memoryKey, index: created });
  return created;
}

async function ownedSkillChatRunIds({
  brandId,
  userId,
  runIds,
}: {
  brandId: string;
  userId: string;
  runIds: string[];
}) {
  const unique = [...new Set(runIds.filter(Boolean))];
  const owned = new Set<string>();
  if (unique.length === 0) return owned;
  const admin = createAdminClient();
  for (let index = 0; index < unique.length; index += 100) {
    const chunk = unique.slice(index, index + 100);
    const { data, error } = await admin
      .from("agent_runs")
      .select("id")
      .eq("brand_id", brandId)
      .eq("user_id", userId)
      .in("id", chunk);
    if (error) throw error;
    for (const row of (data ?? []) as Array<{ id: string }>) {
      if (row.id) owned.add(row.id);
    }
  }
  return owned;
}
