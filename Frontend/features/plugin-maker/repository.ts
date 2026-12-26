import "server-only";

import {
  isPluginMakerKind,
  isPluginMakerPlatform,
  preparePackage,
  type AccountMakerChat,
  type PluginMakerFile,
  type PluginMakerKind,
  type PluginMakerPlatform,
  type PluginMakerProject,
  type PluginMakerProjectSummary,
} from "@/features/plugin-maker/schema";
import { DomainError, wrapSupabaseError } from "@/lib/errors";
import { createAdminClient } from "@/lib/supabase/admin";

type ProjectRow = {
  id: string;
  title: string;
  slug: string;
  kind: string;
  platform: string;
  provider: string;
  model: string;
  brief: string;
  summary: string;
  files: unknown;
  updated_at: string;
};

type ProjectListRow = {
  id: string;
  title: string;
  kind: string;
  platform: string;
  updated_at: string;
};

const PROJECT_ID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isPluginMakerProjectId(value: string) {
  return PROJECT_ID.test(value);
}

function readFiles(value: unknown): PluginMakerFile[] {
  if (!Array.isArray(value)) {
    throw new DomainError(
      "plugin_maker_package",
      "This saved package could not be read.",
    );
  }
  return value.flatMap((entry) => {
    if (!entry || typeof entry !== "object") return [];
    const record = entry as { path?: unknown; content?: unknown };
    if (typeof record.path !== "string" || typeof record.content !== "string") {
      return [];
    }
    return [{ path: record.path, content: record.content }];
  });
}

function toSummary(row: ProjectRow): PluginMakerProjectSummary | null {
  if (!isPluginMakerKind(row.kind) || !isPluginMakerPlatform(row.platform)) {
    return null;
  }
  return {
    id: row.id,
    title: row.title,
    kind: row.kind,
    platform: row.platform,
    updatedLabel: row.updated_at.slice(0, 10),
  };
}

export async function listPluginMakerProjects(brandId: string, profileId?: string) {
  const admin = createAdminClient();
  let query = admin
    .from("plugin_maker_projects")
    .select("id, title, kind, platform, updated_at")
    .eq("brand_id", brandId);
  if (profileId) query = query.eq("created_by", profileId);
  const { data, error } = await query
    .order("updated_at", { ascending: false })
    .limit(40);

  if (error) {
    throw wrapSupabaseError(error, "plugin maker list failed");
  }

  return ((data ?? []) as ProjectListRow[])
    .map((row) =>
      toSummary({
        ...row,
        slug: "",
        provider: "",
        model: "",
        brief: "",
        summary: "",
        files: [],
      }),
    )
    .filter((project): project is PluginMakerProjectSummary => Boolean(project));
}

export async function getPluginMakerProject(
  brandId: string,
  projectId: string,
  profileId?: string,
) {
  if (!isPluginMakerProjectId(projectId)) return null;
  const admin = createAdminClient();
  let query = admin
    .from("plugin_maker_projects")
    .select("id, title, slug, kind, platform, provider, model, brief, summary, files, updated_at")
    .eq("brand_id", brandId)
    .eq("id", projectId);
  if (profileId) query = query.eq("created_by", profileId);
  const { data, error } = await query.maybeSingle();

  if (error) {
    throw wrapSupabaseError(error, "plugin maker read failed");
  }
  if (!data) return null;
  const row = data as ProjectRow;
  const summary = toSummary(row);
  if (!summary) return null;
  return {
    ...summary,
    slug: row.slug,
    provider: row.provider,
    model: row.model,
    brief: row.brief,
    summary: row.summary,
    files: readFiles(row.files),
  } satisfies PluginMakerProject;
}

export async function savePluginMakerProject(input: {
  brandId: string;
  profileId: string;
  projectId?: string | null;
  kind: PluginMakerKind;
  platform: PluginMakerPlatform;
  provider: string;
  model: string;
  brief: string;
  title: string;
  summary: string;
  files: PluginMakerFile[];
}) {
  const prepared = preparePackage({
    kind: input.kind,
    platform: input.platform,
    title: input.title,
    summary: input.summary,
    files: input.files,
  });
  const brief = input.brief.trim();
  if (brief.length < 1 || brief.length > 12_000) {
    throw new DomainError("plugin_maker_brief", "Add a description before saving.");
  }
  if (!input.provider.trim() || !input.model.trim()) {
    throw new DomainError(
      "plugin_maker_provider",
      "Generate the package before saving it.",
    );
  }
  const admin = createAdminClient();
  const record = {
    title: prepared.title,
    slug: prepared.slug,
    kind: input.kind,
    platform: input.platform,
    provider: input.provider.slice(0, 40),
    model: input.model.slice(0, 120),
    brief,
    summary: prepared.summary,
    files: prepared.files,
    updated_at: new Date().toISOString(),
  };

  if (input.projectId) {
    if (!isPluginMakerProjectId(input.projectId)) {
      throw new DomainError("plugin_maker_package", "This package could not be saved.");
    }
    const { data, error } = await admin
      .from("plugin_maker_projects")
      .update(record)
      .eq("id", input.projectId)
      .eq("brand_id", input.brandId)
      .eq("created_by", input.profileId)
      .select("id")
      .maybeSingle();
    if (error) throw wrapSupabaseError(error, "plugin maker update failed");
    if (!data) {
      throw new DomainError(
        "plugin_maker_package",
        "This package is not in the current brand.",
      );
    }
    return (data as { id: string }).id;
  }

  const { data, error } = await admin
    .from("plugin_maker_projects")
    .insert({
      ...record,
      brand_id: input.brandId,
      created_by: input.profileId,
    })
    .select("id")
    .single();
  if (error) throw wrapSupabaseError(error, "plugin maker insert failed");
  return (data as { id: string }).id;
}

type ChatRow = {
  id: string;
  title: string;
  model: string;
  skill_name: string;
  messages: unknown;
  updated_at: string;
};

function chatMessages(value: unknown) {
  if (!Array.isArray(value)) {
    throw new DomainError("plugin_maker_chat", "This chat could not be read.");
  }
  return value.slice(-40);
}

export async function listPluginMakerChats(
  profileId: string,
  maker: "plugin" | "presentation",
) {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("plugin_maker_chats")
    .select("id, title, model, skill_name, messages, updated_at")
    .eq("created_by", profileId)
    .eq("maker", maker)
    .order("updated_at", { ascending: false })
    .limit(40);
  if (error) throw wrapSupabaseError(error, "plugin maker chat list failed");
  return ((data ?? []) as ChatRow[]).map(
    (row) =>
      ({
        id: row.id,
        title: row.title,
        skillName: row.skill_name,
        modelId: row.model,
        messages: chatMessages(row.messages),
        updatedAt: row.updated_at,
      }) satisfies AccountMakerChat,
  );
}

export async function savePluginMakerChats(input: {
  brandId: string;
  profileId: string;
  maker: "plugin" | "presentation";
  chats: AccountMakerChat[];
}) {
  const admin = createAdminClient();
  const chats = input.chats.filter((chat) => isPluginMakerProjectId(chat.id)).slice(0, 40);
  for (const chat of chats) {
    const messages = chatMessages(chat.messages);
    const payload = JSON.stringify(messages);
    if (payload.length > 8_000_000) {
      throw new DomainError("plugin_maker_chat", "This chat is too large to save.");
    }
    const record = {
      brand_id: input.brandId,
      created_by: input.profileId,
      maker: input.maker,
      title: chat.title.trim().slice(0, 160) || "New chat",
      model: chat.modelId.trim().slice(0, 120),
      skill_name: chat.skillName.trim().slice(0, 80),
      messages,
      updated_at: chat.updatedAt || new Date().toISOString(),
    };
    const { data: existing, error: readError } = await admin
      .from("plugin_maker_chats")
      .select("id")
      .eq("id", chat.id)
      .eq("created_by", input.profileId)
      .maybeSingle();
    if (readError) throw wrapSupabaseError(readError, "plugin maker chat read failed");
    if (existing) {
      const { error } = await admin
        .from("plugin_maker_chats")
        .update({
          title: record.title,
          model: record.model,
          skill_name: record.skill_name,
          messages: record.messages,
          updated_at: record.updated_at,
        })
        .eq("id", chat.id)
        .eq("created_by", input.profileId);
      if (error) throw wrapSupabaseError(error, "plugin maker chat update failed");
      continue;
    }
    const { error } = await admin.from("plugin_maker_chats").insert({ id: chat.id, ...record });
    if (error) throw wrapSupabaseError(error, "plugin maker chat insert failed");
  }
}

export async function deletePluginMakerChat(profileId: string, chatId: string) {
  if (!isPluginMakerProjectId(chatId)) return;
  const admin = createAdminClient();
  const { error } = await admin
    .from("plugin_maker_chats")
    .delete()
    .eq("id", chatId)
    .eq("created_by", profileId);
  if (error) throw wrapSupabaseError(error, "plugin maker chat delete failed");
}

export async function deletePluginMakerProject(
  brandId: string,
  projectId: string,
  profileId?: string,
) {
  if (!isPluginMakerProjectId(projectId)) return;
  const admin = createAdminClient();
  let query = admin
    .from("plugin_maker_projects")
    .delete()
    .eq("brand_id", brandId)
    .eq("id", projectId);
  if (profileId) query = query.eq("created_by", profileId);
  const { error } = await query;
  if (error) throw wrapSupabaseError(error, "plugin maker delete failed");
}
