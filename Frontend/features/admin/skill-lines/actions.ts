"use server";

import { revalidatePath } from "next/cache";

import { isCatalogAgentKey } from "@/features/agents/catalog/schema";
import { requirePlatformOwner } from "@/features/auth/queries";
import {
  assertVipSkillKey,
  normalizeVipSkillBody,
  readVipSkillFile,
  listVipSkillFiles,
  vipSkillIdentityFromName,
  allocateVipSkillIdentity,
  writeVipSkillFile,
  writeVipSkillPackage,
  writeVipPluginPackage,
  removeVipSkillPackage,
} from "@/features/agents/skills/vip-files";
import {
  PLUGIN_AGENT_TYPE,
  coreStudioAssignOption,
  resolveTypedAgentType,
  type SkillLineFormState,
} from "@/features/admin/skill-lines/types";
import {
  isZipFile,
  namedPluginSkills,
  pluginFromZips,
  pluginSharedFiles,
  matchStoredPluginSkill,
  pluginSkillName,
  skillsPrefixedName,
  type VipZipSkill,
} from "@/features/admin/skill-lines/zip-skills";
import { writeSkillProjectPackage } from "@/features/agents/skills/project-assets";
import { cookies } from "next/headers";

import { ACCESS_COOKIE } from "@/lib/api";
import { backendFetch } from "@/lib/backend/api";
import { logAudit } from "@/lib/audit/logAudit";
import { createAdminClient } from "@/lib/supabase/admin";

const ADMIN_PATH = "/admin/skill-lines";

function readString(formData: FormData, key: string) {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

function failure(message: string): SkillLineFormState {
  return { status: "error", message };
}

function uploadedFiles(formData: FormData) {
  return formData
    .getAll("skill_file")
    .filter((file): file is File => file instanceof File && file.size > 0);
}

function skillLineFromForm(formData: FormData) {
  return readString(formData, "skill_line") === "general" ? "general" : "vip";
}

async function skillToken() {
  const jar = await cookies();
  return jar.get(ACCESS_COOKIE)?.value ?? null;
}

async function saveSkillOnBackend(input: {
  name?: string;
  body?: string;
  agentKey?: string;
  runtimeAgentKey?: string;
  studio?: boolean;
  line?: "vip" | "general";
}) {
  const result = await backendFetch<{ key: string; name: string }>("admin/vip-skills", {
    method: "POST",
    token: await skillToken(),
    body: JSON.stringify(input),
  });
  if (!result.ok || !result.data) throw new Error(result.message);
  return result.data;
}

async function skillBodyFromForm(formData: FormData) {
  const file = uploadedFiles(formData).find((item) => !isZipFile(item));
  if (file) {
    return normalizeVipSkillBody(await file.text());
  }
  return normalizeVipSkillBody(readString(formData, "body"));
}

async function pluginFromUploadedZips(files: File[]) {
  const zips = files.filter((file) => isZipFile(file));
  if (zips.length === 0) return null;
  return pluginFromZips(
    await Promise.all(
      zips.map(async (file) => ({
        name: file.name,
        data: await file.arrayBuffer(),
      })),
    ),
  );
}

function readRuntimeAgentKey(formData: FormData) {
  const value = resolveTypedAgentType(readString(formData, "runtime_agent_key"));
  if (!value) {
    throw new Error("Choose an agent type from the general skill list.");
  }
  return value;
}

async function saveVipSkill({
  actorId,
  agentKey,
  name,
  service,
  body,
  runtimeAgentKey,
  studio,
  files,
  pluginKey,
  pluginName,
  zipGroup,
  persistFiles = true,
}: {
  actorId: string;
  agentKey: string;
  name: string;
  service: string;
  body: string;
  runtimeAgentKey: string;
  studio?: boolean;
  files?: Array<{ path: string; bytes: Uint8Array }>;
  pluginKey?: string;
  pluginName?: string;
  zipGroup?: string | null;
  persistFiles?: boolean;
}) {
  if (persistFiles) {
    try {
      if (files) {
        writeVipSkillPackage({
          agentKey,
          name,
          service,
          body,
          files,
        });
      } else {
        writeVipSkillFile({
          agentKey,
          name,
          service,
          body,
        });
      }
    } catch {
      throw new Error(
        "The vip-skills directory could not be updated. Fix folder permissions and try again so removed product files are not left behind.",
      );
    }
  }

  const admin = createAdminClient();
  const record: Record<string, unknown> = {
    agent_key: agentKey,
    service,
    name,
    body,
    runtime_agent_key: runtimeAgentKey,
    ...(typeof studio === "boolean" ? { studio } : {}),
    ...(pluginKey
      ? { plugin_key: pluginKey, plugin_name: pluginName ?? name }
      : {}),
    ...(zipGroup ? { zip_group: zipGroup } : {}),
    updated_by: actorId,
    updated_at: new Date().toISOString(),
  };
  let { error } = await admin
    .from("vip_skills")
    .upsert(record, { onConflict: "agent_key" });
  if (error && zipGroup && isMissingPluginColumn(error)) {
    delete record.zip_group;
    ({ error } = await admin
      .from("vip_skills")
      .upsert(record, { onConflict: "agent_key" }));
  }

  if (error) {
    throw new Error("The VIP skill could not be saved. Apply the latest database migration and try again.");
  }

  return { name, directorySaved: true };
}

type StoredPluginSkill = {
  agent_key: string;
  name: string;
  service: string;
  runtime_agent_key?: string | null;
};

function isMissingPluginColumn(error: unknown) {
  if (!error || typeof error !== "object") return false;
  const code = (error as { code?: string }).code;
  return code === "42703" || code === "PGRST204";
}

async function takenSkillKeys() {
  const admin = createAdminClient();
  const { data, error } = await admin.from("vip_skills").select("agent_key, plugin_key");
  if (error && isMissingPluginColumn(error)) {
    const fallback = await admin.from("vip_skills").select("agent_key");
    if (fallback.error) {
      throw new Error("The VIP skill could not be saved. Apply the latest database migration and try again.");
    }
    return [
      ...((fallback.data ?? []) as Array<{ agent_key: string }>).map((row) => row.agent_key),
      ...listVipSkillFiles().map((file) => file.key),
    ];
  }
  if (error) {
    throw new Error("The VIP skill could not be saved. Apply the latest database migration and try again.");
  }
  const rows = (data ?? []) as Array<{ agent_key: string; plugin_key?: string | null }>;
  return [
    ...rows.flatMap((row) => [row.agent_key, row.plugin_key ?? ""]),
    ...listVipSkillFiles().map((file) => file.key),
  ].filter(Boolean);
}

async function identityForNewSkill(name: string) {
  return allocateVipSkillIdentity(name, await takenSkillKeys());
}

async function skillsFromPluginUpload(files: File[]) {
  const plugin = await pluginFromUploadedZips(files);
  if (!plugin) {
    throw new Error("Choose the plugin zip files.");
  }
  const packageFiles = [...plugin.files];
  if (
    plugin.body.trim() &&
    !packageFiles.some((file) => /(?:^|\/)skill\.md$/i.test(file.path))
  ) {
    packageFiles.push({
      path: "skill.md",
      bytes: new TextEncoder().encode(plugin.body),
    });
  }
  const skills = namedPluginSkills(packageFiles);
  if (skills.length === 0) {
    throw new Error("The zip files do not contain a skill package.");
  }
  return { skills, sharedFiles: pluginSharedFiles(packageFiles) };
}

async function listPluginSkillRows(pluginKey: string) {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("vip_skills")
    .select("agent_key, name, service, runtime_agent_key, plugin_key")
    .or(`plugin_key.eq.${pluginKey},and(plugin_key.is.null,agent_key.eq.${pluginKey})`);
  if (error && isMissingPluginColumn(error)) {
    const fallback = await admin
      .from("vip_skills")
      .select("agent_key, name, service, runtime_agent_key")
      .eq("agent_key", pluginKey);
    if (fallback.error) {
      throw new Error("That plugin could not be found. Apply the latest database migration and try again.");
    }
    return (fallback.data ?? []) as StoredPluginSkill[];
  }
  if (error) {
    throw new Error("That plugin could not be found. Apply the latest database migration and try again.");
  }
  return (data ?? []) as StoredPluginSkill[];
}

async function savePluginSkills({
  actorId,
  pluginKey,
  pluginName,
  typedName,
  skills,
  sharedFiles,
  existing,
}: {
  actorId: string;
  pluginKey: string;
  pluginName: string;
  typedName: string;
  skills: VipZipSkill[];
  sharedFiles: Array<{ path: string; bytes: Uint8Array }>;
  existing: StoredPluginSkill[];
}) {
  const taken = await takenSkillKeys();
  if (!taken.includes(pluginKey)) taken.push(pluginKey);
  const savedNames: string[] = [];
  const kept = new Set<string>();
  const unmatched = [...existing];
  const packaged: Array<{
    agentKey: string;
    name: string;
    service: string;
    folder: string;
    body: string;
    files: Array<{ path: string; bytes: Uint8Array }>;
    runtimeAgentKey: string;
    studio?: boolean;
    zipGroup: string;
  }> = [];
  for (const skill of skills) {
    const name = pluginSkillName(typedName, skill.name, skills.length);
    const match = matchStoredPluginSkill(unmatched, name, skill.folder);
    if (match) {
      const index = unmatched.findIndex((row) => row.agent_key === match.agent_key);
      if (index >= 0) unmatched.splice(index, 1);
    }
    const identity = match
      ? {
          key: match.agent_key,
          name: vipSkillIdentityFromName(name).name,
          service: match.service,
        }
      : allocateVipSkillIdentity(name, taken);
    if (!match) taken.push(identity.key);
    const previousRuntime = match?.runtime_agent_key?.trim() ?? "";
    const runtimeAgentKey =
      resolveTypedAgentType(previousRuntime) ??
      (isCatalogAgentKey(previousRuntime) ? previousRuntime : PLUGIN_AGENT_TYPE);
    packaged.push({
      agentKey: identity.key,
      name: identity.name,
      service: identity.service,
      folder: skill.folder,
      body: skill.body,
      files: skill.files,
      runtimeAgentKey,
      zipGroup: skill.zipGroup || skill.folder,
    });
    kept.add(identity.key);
    savedNames.push(identity.name);
  }
  try {
    writeVipPluginPackage({ pluginKey, sharedFiles, skills: packaged });
  } catch {
    throw new Error(
      "The plugin files could not be written to vip-skills. Fix folder permissions and try again so removed product files are not left behind.",
    );
  }
  for (const skill of packaged) {
    await saveVipSkill({
      actorId,
      agentKey: skill.agentKey,
      name: skill.name,
      service: skill.service,
      body: skill.body,
      runtimeAgentKey: skill.runtimeAgentKey,
      pluginKey,
      pluginName,
      zipGroup: skill.zipGroup,
      ...(typeof skill.studio === "boolean" ? { studio: skill.studio } : {}),
      persistFiles: false,
    });
  }
  return { savedNames, kept };
}

async function deletePluginSkills(rows: StoredPluginSkill[], kept: Set<string>) {
  const admin = createAdminClient();
  for (const row of rows) {
    if (kept.has(row.agent_key)) continue;
    const { error } = await admin.from("vip_skills").delete().eq("agent_key", row.agent_key);
    if (error) {
      throw new Error("The plugin could not be updated.");
    }
    try {
      removeVipSkillPackage(row.agent_key);
    } catch {
      // The database row is already gone. A leftover folder can be removed later.
    }
  }
}

function refreshSkillSurfaces(brandId?: string) {
  revalidatePath(ADMIN_PATH);
  revalidatePath("/agents", "layout");
  revalidatePath("/studio", "layout");
  revalidatePath("/home", "layout");
  if (brandId) revalidatePath(`/admin/skill-lines?brandId=${brandId}`);
}

export async function importVipSkillAction(
  _previous: SkillLineFormState,
  formData: FormData,
): Promise<SkillLineFormState> {
  const { profile } = await requirePlatformOwner(ADMIN_PATH);
  try {
    const files = uploadedFiles(formData);
    const typedName = readString(formData, "name");
    const line = skillLineFromForm(formData);
    const pluginType =
      line === "vip" &&
      resolveTypedAgentType(readString(formData, "runtime_agent_key")) ===
        PLUGIN_AGENT_TYPE;
    if (!typedName) {
      throw new Error(pluginType ? "Enter a plugin name." : "Enter a skill name.");
    }
    if (line === "vip") {
      let body = await skillBodyFromForm(formData);
      if (!body.trim()) {
        const plugin = await pluginFromUploadedZips(files);
        body = plugin?.body?.trim() ?? "";
      }
      if (!body.trim()) throw new Error("Paste the VIP skill or include its skill file in the zip.");
      const saved = await saveSkillOnBackend({ name: typedName, body, line: "vip" });
      refreshSkillSurfaces();
      return {
        status: "success" as const,
        message: `${saved.name} saved. Assign it to a brand from the skill board.`,
      };
    }
    if (pluginType) {
      const uploaded = await skillsFromPluginUpload(files);
      const pluginIdentity = await identityForNewSkill(skillsPrefixedName(typedName));
      const { savedNames } = await savePluginSkills({
        actorId: profile.id,
        pluginKey: pluginIdentity.key,
        pluginName: pluginIdentity.name,
        typedName,
        skills: uploaded.skills,
        sharedFiles: uploaded.sharedFiles,
        existing: [],
      });
      await logAudit({
        actorUserId: profile.id,
        actorRole: profile.global_role,
        action: "vip_skill_saved",
        entityType: "vip_skills",
        entityId: pluginIdentity.key,
        after: {
          plugin_key: pluginIdentity.key,
          names: savedNames,
          source: "plugin",
          zips: files.filter((file) => isZipFile(file)).length,
        },
      });
      refreshSkillSurfaces();
      return {
        status: "success",
        message: `${pluginIdentity.name} added. Use Update on that plugin to replace the whole zip.`,
      };
    }
    const plugin = await pluginFromUploadedZips(files);
    if (line === "general") {
      if (!plugin) {
        throw new Error("A general skill plugin needs one or more zip files.");
      }
      const textFile = files.find((file) => !isZipFile(file));
      const body = textFile
        ? normalizeVipSkillBody(await textFile.text())
        : plugin.body;
      const saved = writeSkillProjectPackage({
        name: typedName,
        files: [
          { path: "skill.md", bytes: new TextEncoder().encode(body) },
          ...plugin.files,
        ],
      });
      await logAudit({
        actorUserId: profile.id,
        actorRole: profile.global_role,
        action: "general_skill_plugin_saved",
        entityType: "skill_projects",
        entityId: saved.key,
        after: {
          key: saved.key,
          name: saved.name,
          files: plugin.files.length + 1,
          zips: files.filter((file) => isZipFile(file)).length,
        },
      });
      refreshSkillSurfaces();
      return {
        status: "success",
        message: `${saved.name} imported as one general skill plugin. Its zip files stay in that plugin for the matching brand.`,
      };
    }
    const runtimeAgentKey = readRuntimeAgentKey(formData);
    if (plugin) {
      const textFile = files.find((file) => !isZipFile(file));
      const identity = await identityForNewSkill(typedName);
      const body = textFile
        ? normalizeVipSkillBody(await textFile.text())
        : normalizeVipSkillBody(plugin.body);
      const saved = await saveVipSkill({
        actorId: profile.id,
        agentKey: identity.key,
        name: identity.name,
        service: identity.service,
        body,
        runtimeAgentKey,
        files: plugin.files,
      });
      await logAudit({
        actorUserId: profile.id,
        actorRole: profile.global_role,
        action: "vip_skill_saved",
        entityType: "vip_skills",
        entityId: identity.key,
        after: {
          agent_key: identity.key,
          name: identity.name,
          characters: body.length,
          source: "zip",
          zips: files.filter((file) => isZipFile(file)).length,
        },
      });
      refreshSkillSurfaces();
      return {
        status: "success",
        message: `${saved.name} imported as one VIP skill from ${files.filter((file) => isZipFile(file)).length} zip file${files.filter((file) => isZipFile(file)).length === 1 ? "" : "s"}. Its characters, patterns, and logos stay inside that skill.`,
      };
    }

    const identity = await identityForNewSkill(typedName);
    const body = await skillBodyFromForm(formData);
    const saved = await saveVipSkill({
      actorId: profile.id,
      agentKey: identity.key,
      name: identity.name,
      service: identity.service,
      body,
      runtimeAgentKey,
    });
    await logAudit({
      actorUserId: profile.id,
      actorRole: profile.global_role,
      action: "vip_skill_saved",
      entityType: "vip_skills",
      entityId: identity.key,
      after: {
        agent_key: identity.key,
        name: identity.name,
        service: identity.service,
        characters: body.length,
        directory_saved: saved.directorySaved,
      },
    });
    refreshSkillSurfaces();
    return {
      status: "success",
      message: `${saved.name} VIP skill added.`,
    };
  } catch (error) {
    return failure(error instanceof Error ? error.message : "VIP skill import failed.");
  }
}

export async function updatePluginAction(
  _previous: SkillLineFormState,
  formData: FormData,
): Promise<SkillLineFormState> {
  const { profile } = await requirePlatformOwner(ADMIN_PATH);
  try {
    const pluginKey = assertVipSkillKey(readString(formData, "plugin_key"));
    const typedName = readString(formData, "name");
    if (!typedName) {
      throw new Error("Enter a plugin name.");
    }
    const files = uploadedFiles(formData);
    const uploaded = await skillsFromPluginUpload(files);
    const existing = await listPluginSkillRows(pluginKey);
    if (existing.length === 0) {
      throw new Error("That plugin could not be found.");
    }
    const pluginName = skillsPrefixedName(typedName);
    const { savedNames, kept } = await savePluginSkills({
      actorId: profile.id,
      pluginKey,
      pluginName,
      typedName,
      skills: uploaded.skills,
      sharedFiles: uploaded.sharedFiles,
      existing,
    });
    await deletePluginSkills(existing, kept);
    await logAudit({
      actorUserId: profile.id,
      actorRole: profile.global_role,
      action: "vip_skill_saved",
      entityType: "vip_skills",
      entityId: pluginKey,
      after: {
        plugin_key: pluginKey,
        names: savedNames,
        source: "plugin-update",
        zips: files.filter((file) => isZipFile(file)).length,
      },
    });
    refreshSkillSurfaces(readString(formData, "brand_id"));
    return {
      status: "success",
      message: `${pluginName} updated from the zip files.`,
    };
  } catch (error) {
    return failure(error instanceof Error ? error.message : "Plugin update failed.");
  }
}

export async function removePluginAction(
  _previous: SkillLineFormState,
  formData: FormData,
): Promise<SkillLineFormState> {
  const { profile } = await requirePlatformOwner(ADMIN_PATH);
  try {
    const pluginKey = assertVipSkillKey(readString(formData, "plugin_key"));
    const existing = await listPluginSkillRows(pluginKey);
    if (existing.length === 0) {
      throw new Error("That plugin could not be found.");
    }
    const name = existing.find((row) => row.agent_key === pluginKey)?.name ?? existing[0]?.name ?? pluginKey;
    await deletePluginSkills(existing, new Set());
    await logAudit({
      actorUserId: profile.id,
      actorRole: profile.global_role,
      action: "vip_skill_removed",
      entityType: "vip_skills",
      entityId: pluginKey,
      before: { plugin_key: pluginKey, skills: existing.map((row) => row.agent_key) },
      after: { removed: true },
    });
    refreshSkillSurfaces(readString(formData, "brand_id"));
    return {
      status: "success",
      message: `${name} removed from the VIP list.`,
    };
  } catch (error) {
    return failure(error instanceof Error ? error.message : "Plugin removal failed.");
  }
}

export async function updateVipSkillAction(
  _previous: SkillLineFormState,
  formData: FormData,
): Promise<SkillLineFormState> {
  const { profile } = await requirePlatformOwner(ADMIN_PATH);
  try {
    const agentKey = assertVipSkillKey(readString(formData, "agent_key"));
    const runtimeAgentKey = readRuntimeAgentKey(formData);
    const submittedName = readString(formData, "name");
    const identity = vipSkillIdentityFromName(
      runtimeAgentKey === PLUGIN_AGENT_TYPE
        ? skillsPrefixedName(submittedName)
        : submittedName,
    );
    const uploads = uploadedFiles(formData);
    let body = normalizeVipSkillBody(readString(formData, "body"));
    let files: Array<{ path: string; bytes: Uint8Array }> | undefined;
    const plugin = await pluginFromUploadedZips(uploads);
    const textFile = uploads.find((file) => !isZipFile(file));
    if (plugin) {
      body = textFile
        ? normalizeVipSkillBody(await textFile.text())
        : normalizeVipSkillBody(plugin.body);
      files = plugin.files;
    } else if (textFile) {
      body = normalizeVipSkillBody(await textFile.text());
    }
    const saved = await saveSkillOnBackend({
      agentKey,
      name: identity.name,
      body,
      runtimeAgentKey,
      studio: formData.get("studio") === "true",
      line: "vip",
    });
    void profile;
    void files;
    refreshSkillSurfaces(readString(formData, "brand_id"));
    return {
      status: "success",
      message: `${saved.name} VIP skill updated.`,
    };
  } catch (error) {
    return failure(error instanceof Error ? error.message : "VIP skill update failed.");
  }
}

export async function removeVipSkillAction(
  _previous: SkillLineFormState,
  formData: FormData,
): Promise<SkillLineFormState> {
  await requirePlatformOwner(ADMIN_PATH);
  try {
    const agentKey = assertVipSkillKey(readString(formData, "agent_key"));
    const removed = await backendFetch<{ name: string }>(
      `admin/vip-skills/${encodeURIComponent(agentKey)}`,
      { method: "DELETE", token: await skillToken() },
    );
    if (!removed.ok) throw new Error(removed.message || "The VIP skill could not be removed.");
    try {
      removeVipSkillPackage(agentKey);
    } catch {
      /* The database row is already gone. */
    }
    refreshSkillSurfaces(readString(formData, "brand_id"));
    return {
      status: "success",
      message: `${removed.data?.name || agentKey} removed from the VIP list.`,
    };
  } catch (error) {
    return failure(error instanceof Error ? error.message : "VIP skill removal failed.");
  }
}

export async function setVipSkillRuntimeAction(formData: FormData) {
  await requirePlatformOwner(ADMIN_PATH);
  const agentKeys = assignmentKeys(formData);
  const typedRuntime = readString(formData, "runtime_agent_key");
  const runtimeAgentKey = resolveTypedAgentType(typedRuntime);
  if (agentKeys.length === 0) return;
  if (!runtimeAgentKey) {
    throw new Error("That agent type was not recognized. Choose a type from the list.");
  }
  const submittedName = readString(formData, "name");
  const coreRole = coreStudioAssignOption(typedRuntime);
  for (const agentKey of agentKeys) {
    const name =
      submittedName ||
      (coreRole && agentKeys.length === 1 ? coreRole.name : "") ||
      agentKey;
    await saveSkillOnBackend({
      agentKey,
      name: name.slice(0, 200),
      runtimeAgentKey,
      studio: formData.getAll("studio").includes("true"),
      line: "vip",
    });
  }
  refreshSkillSurfaces(readString(formData, "brand_id"));
}

export async function assignBrandVipSkillAction(formData: FormData) {
  await requirePlatformOwner(ADMIN_PATH);
  const brandId = readString(formData, "brand_id");
  const agentKeys = assignmentKeys(formData);
  if (!brandId || agentKeys.length === 0) return;

  const typedRuntime = readString(formData, "runtime_agent_key");
  const runtimeAgentKey = resolveTypedAgentType(typedRuntime);
  if (typedRuntime && !runtimeAgentKey) {
    throw new Error("That agent type was not recognized. Choose a type from the list.");
  }
  const token = await skillToken();
  for (const agentKey of agentKeys) {
    let assigned = await backendFetch(`brands/${brandId}/vip-skills`, {
      method: "POST",
      token,
      body: JSON.stringify({ agentKey }),
    });
    if (!assigned.ok) {
      const file = readVipSkillFile(agentKey);
      if (!file?.body) throw new Error(assigned.message || "VIP assignment was not saved.");
      await saveSkillOnBackend({
        agentKey,
        name: file.name,
        body: file.body,
        runtimeAgentKey: runtimeAgentKey ?? (isCatalogAgentKey(agentKey) ? agentKey : "SECURE_CHAT"),
        line: "vip",
      });
      assigned = await backendFetch(`brands/${brandId}/vip-skills`, {
        method: "POST",
        token,
        body: JSON.stringify({ agentKey }),
      });
      if (!assigned.ok) throw new Error(assigned.message || "VIP assignment was not saved.");
    }
    if (runtimeAgentKey) {
      const roleName = agentKeys.length === 1 ? coreStudioAssignOption(typedRuntime)?.name : undefined;
      await saveSkillOnBackend({
        agentKey,
        name: roleName,
        runtimeAgentKey,
        studio: formData.getAll("studio").includes("true"),
        line: "vip",
      });
    }
  }
  refreshSkillSurfaces(brandId);
}

function assignmentKeys(formData: FormData) {
  const keys: string[] = [];
  for (const value of formData.getAll("agent_key")) {
    if (typeof value !== "string") continue;
    for (const part of value.split(",")) {
      const key = part.trim();
      if (!key) continue;
      try {
        keys.push(assertVipSkillKey(key));
      } catch {
        return [];
      }
    }
  }
  return [...new Set(keys)];
}

export async function omitBrandVipSkillAction(formData: FormData) {
  await requirePlatformOwner(ADMIN_PATH);
  const brandId = readString(formData, "brand_id");
  const agentKeys = assignmentKeys(formData);
  if (!brandId || agentKeys.length === 0) return;

  const token = await skillToken();
  for (const agentKey of agentKeys) {
    const omitted = await backendFetch(
      `brands/${brandId}/vip-skills/${encodeURIComponent(agentKey)}`,
      { method: "DELETE", token },
    );
    if (!omitted.ok) throw new Error(omitted.message || "VIP assignment was not removed.");
  }
  refreshSkillSurfaces(brandId);
}
