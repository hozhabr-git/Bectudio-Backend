import "server-only";
import { getStudioVisibility } from "@/features/agents/studio-queries";
import { studioVisible } from "@/features/agents/studio-visibility";

import { shownSkillName, skillsPrefixedName } from "@/features/admin/skill-lines/zip-skills";
import { catalogAgentDefinitionForKey } from "@/features/agents/catalog/schema";
import type { CatalogAgentKey } from "@/features/agents/catalog/types";
import {
  collectGenerationStills,
  collectVipSkillStills,
  composeVipSkillPrompt,
  listVipSkillMentionNames,
  readVipSkillFile,
  vipSkillDeclaredName,
  vipSkillPackageFeed,
} from "@/features/agents/skills/vip-files";
import {
  relatedPluginSkills,
  type CallableBrandSkill,
} from "@/features/agents/skills/skill-calls";
import { brandHostSlug } from "@/features/tenant/host";
import { readRequestTenantSlug } from "@/features/tenant/request";
import {
  isMissingRelationInSchemaCacheError,
  isMissingTableError,
} from "@/lib/supabase/errors";
import { cookies } from "next/headers";

import { ACCESS_COOKIE } from "@/lib/api";
import { backendFetch } from "@/lib/backend/api";
import { createAdminClient } from "@/lib/supabase/admin";

type VipSkillRow = {
  agent_key: string;
  service: string;
  name: string;
  body: string;
};

function isUnavailable(error: unknown) {
  return isMissingTableError(error) || isMissingRelationInSchemaCacheError(error);
}

type BackendVipSkill = {
  key: string;
  name: string;
  service: string;
  slug: string;
  body: string;
  runtimeAgentKey: string;
  pluginKey: string | null;
  pluginName: string | null;
  studio: boolean;
  updatedAt: string | null;
};

async function accessToken() {
  const jar = await cookies();
  return jar.get(ACCESS_COOKIE)?.value ?? null;
}

function assignedSkill(skill: BackendVipSkill): AssignedVipSkill {
  return {
    key: skill.key,
    name: skill.name,
    service: skill.service,
    slug: skill.slug,
    runtimeAgentKey: skill.runtimeAgentKey,
    pluginKey: skill.pluginKey,
    pluginName: skill.pluginName,
    studio: skill.studio,
    updatedAt: skill.updatedAt,
  };
}

async function brandVipSkills(brandId: string) {
  const token = await accessToken();
  if (!token) return [];
  const result = await backendFetch<BackendVipSkill[]>(`brands/${brandId}/vip-skills`, { token });
  return result.ok && result.data ? result.data : [];
}

export async function loadVipSkillRecord(agentKey: string) {
  const token = await accessToken();
  if (!token) return null;
  const result = await backendFetch<BackendVipSkill>(`vip-skills/${agentKey}`, { token });
  if (!result.ok || !result.data) return null;
  return {
    agent_key: result.data.key,
    service: result.data.service,
    name: result.data.name,
    body: result.data.body,
  };
}

export async function isVipSkillAssigned(brandId: string, agentKey: string) {
  const skills = await brandVipSkills(brandId);
  return skills.some((skill) => skill.key === agentKey);
}

function callableBrandSkill(skill: AssignedVipSkill): CallableBrandSkill {
  return {
    key: skill.key,
    name: skill.name,
    pluginKey: skill.pluginKey,
    runtimeAgentKey: skill.runtimeAgentKey,
    aliases: [
      skill.service,
      skill.slug,
      skill.key.replaceAll("_", " "),
      vipSkillDeclaredName(skill.key),
    ].filter(Boolean),
  };
}

export async function relatedBrandSkills(
  brandId: string,
  vipSkillKey?: string | null,
) {
  const skills = await pluginSkillsForBrand(brandId, vipSkillKey);
  return relatedPluginSkills(vipSkillKey, skills.map(callableBrandSkill));
}

export async function listAssignedVipAgentKeys(brandId: string) {
  const skills = await brandVipSkills(brandId);
  return new Set(skills.map((skill) => skill.key));
}

export type AssignedVipSkill = {
  key: string;
  name: string;
  service: string;
  slug: string;
  runtimeAgentKey: string;
  pluginKey: string | null;
  pluginName: string | null;
  studio: boolean;
  updatedAt: string | null;
};

const assignedSkillColumns =
  "agent_key, name, service, runtime_agent_key, plugin_key, updated_at";

function isMissingColumn(error: unknown) {
  if (!error || typeof error !== "object") return false;
  const code = (error as { code?: string }).code;
  return code === "42703" || code === "PGRST204";
}

export function vipSkillPublicSlug(service: string, key: string) {
  const slug = service.trim().toLowerCase();
  if (/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) return slug;
  return key.trim().toLowerCase().replaceAll("_", "-");
}

async function selectAssignedSkillRows(keys: string[]) {
  const admin = createAdminClient();
  const attempts = [
    `${assignedSkillColumns}, plugin_name, studio`,
    `${assignedSkillColumns}, plugin_name`,
    `${assignedSkillColumns}, studio`,
    assignedSkillColumns,
  ];
  let result = await admin
    .from("vip_skills")
    .select(attempts[0]!)
    .in("agent_key", keys);
  for (const columns of attempts.slice(1)) {
    if (!result.error || !isMissingColumn(result.error)) break;
    result = await admin.from("vip_skills").select(columns).in("agent_key", keys);
  }
  return result;
}

export async function listAssignedVipSkills(brandId: string) {
  return (await brandVipSkills(brandId))
    .map(assignedSkill)
    .sort((left, right) => left.name.localeCompare(right.name));
}

export async function listBrandChatSkills(brandId: string) {
  const [skills, visibility] = await Promise.all([listAssignedVipSkills(brandId), getStudioVisibility(brandId)]);
  return skills.filter(skill => studioVisible(visibility, skill.key));
}

async function pluginKeyForSkill(agentKey: string) {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("vip_skills")
    .select("plugin_key")
    .eq("agent_key", agentKey)
    .maybeSingle();
  if (error) {
    if (isUnavailable(error)) return "";
    throw error;
  }
  return (data as { plugin_key?: string | null } | null)?.plugin_key?.trim() ?? "";
}

async function pluginSkillsForBrand(brandId: string, vipSkillKey?: string | null) {
  const visibility = await getStudioVisibility(brandId);
  const assigned = (await listAssignedVipSkills(brandId)).filter(skill => studioVisible(visibility, skill.key));
  const current = vipSkillKey
    ? assigned.find((skill) => skill.key === vipSkillKey)
    : undefined;
  let pluginKey = current?.pluginKey?.trim() ?? "";
  if (!pluginKey && vipSkillKey) {
    const stored = await pluginKeyForSkill(vipSkillKey);
    if (stored && assigned.some((skill) => skill.pluginKey === stored)) {
      pluginKey = stored;
    }
  }
  if (!pluginKey) return assigned;
  const admin = createAdminClient();
  const withStudio = await admin
    .from("vip_skills")
    .select(`${assignedSkillColumns}, studio`)
    .eq("plugin_key", pluginKey);
  const result =
    withStudio.error && isMissingColumn(withStudio.error)
      ? await admin
          .from("vip_skills")
          .select(assignedSkillColumns)
          .eq("plugin_key", pluginKey)
      : withStudio;
  const { data, error } = result;
  if (error) {
    if (isUnavailable(error)) return assigned;
    throw error;
  }
  const grouped = new Map(assigned.map((skill) => [skill.key, skill]));
  for (const skill of mapVipSkillRows(
    (data ?? []) as Parameters<typeof mapVipSkillRows>[0],
  )) {
    grouped.set(skill.key, skill);
  }
  return [...grouped.values()].filter(skill => studioVisible(visibility, skill.key));
}

function mapVipSkillRows(
  rows: Array<{
    agent_key: string;
    name: string;
    service: string;
    runtime_agent_key?: string | null;
    plugin_key?: string | null;
    plugin_name?: string | null;
    studio?: boolean | null;
    updated_at?: string | null;
  }>,
) {
  return rows.map((row) => ({
    key: row.agent_key,
    name:
      row.runtime_agent_key?.trim() === "PLUGIN"
        ? skillsPrefixedName(shownSkillName(row.name))
        : shownSkillName(row.name),
    service: row.service,
    slug: vipSkillPublicSlug(row.service, row.agent_key),
    runtimeAgentKey: row.runtime_agent_key?.trim() || "SECURE_CHAT",
    pluginKey: row.plugin_key?.trim() || null,
    pluginName: row.plugin_name?.trim() || null,
    studio: row.studio === true,
    updatedAt: row.updated_at ?? null,
  }));
}

export async function vipSkillContextSince(
  brandId: string,
  vipSkillKey?: string | null,
) {
  const admin = createAdminClient();
  if (vipSkillKey) {
    const { data, error } = await admin
      .from("vip_skills")
      .select("updated_at")
      .eq("agent_key", vipSkillKey)
      .maybeSingle();
    if (error || !data) return null;
    return (data as { updated_at?: string | null }).updated_at ?? null;
  }
  const keys = [...(await listAssignedVipAgentKeys(brandId))];
  if (keys.length === 0) return null;
  const { data, error } = await admin
    .from("vip_skills")
    .select("updated_at")
    .in("agent_key", keys)
    .order("updated_at", { ascending: false })
    .limit(1);
  if (error) return null;
  return (data?.[0] as { updated_at?: string | null } | undefined)?.updated_at ?? null;
}

async function vipPromptForAgent(agentKey: string, studio = false) {
  const record = await loadVipSkillRecord(agentKey as CatalogAgentKey);
  const file = readVipSkillFile(agentKey);
  const definition = catalogAgentDefinitionForKey(agentKey as CatalogAgentKey);
  const body = record?.body?.trim() || file?.body || "";
  if (!body) return "";
  const service = record?.service || file?.service || definition?.slug || agentKey.toLowerCase();
  return composeVipSkillPrompt({ service, body, agentKey, studio });
}

async function assignedVipKeys(brandId: string) {
  return [...(await listAssignedVipAgentKeys(brandId))];
}

export async function assignedVipPackageFeed(
  brandId: string,
  vipSkillKey?: string | null,
) {
  const keys = vipSkillKey ? [vipSkillKey] : await assignedVipKeys(brandId);
  return keys
    .map((key) => vipSkillPackageFeed(key))
    .filter((feed) => feed.trim().length > 0)
    .join("\n");
}

export async function assignedVipSkillStills(
  brandId: string,
  prompt: string,
  vipSkillKey?: string | null,
  productPrompt = prompt,
  userSelection = "",
) {
  const keys = vipSkillKey ? [vipSkillKey] : await assignedVipKeys(brandId);
  return (
    await Promise.all(
      keys.map((key) =>
        collectVipSkillStills(key, prompt, productPrompt, userSelection),
      ),
    )
  ).flat();
}

export async function generationVipSkillKeys(
  brandId: string,
  vipSkillKey?: string | null,
) {
  if (!vipSkillKey) return [];
  const skills = await listBrandChatSkills(brandId);
  const current =
    skills.find((skill) => skill.key === vipSkillKey) ??
    (await pluginSkillsForBrand(brandId, vipSkillKey)).find(
      (skill) => skill.key === vipSkillKey,
    );
  if (!current?.pluginKey) return [vipSkillKey];
  const siblings = skills
    .filter((skill) => skill.pluginKey === current.pluginKey)
    .map((skill) => skill.key);
  if (!siblings.includes(vipSkillKey)) siblings.unshift(vipSkillKey);
  return siblings;
}

export async function assignedGenerationStills(
  brandId: string,
  prompt: string,
  vipSkillKey?: string | null,
  productPrompt = prompt,
  userSelection = "",
  editing = false,
) {
  const keys = vipSkillKey
    ? await generationVipSkillKeys(brandId, vipSkillKey)
    : await assignedVipKeys(brandId);
  if (keys.length === 0) return [];
  return collectGenerationStills(
    keys,
    prompt,
    productPrompt,
    userSelection,
    editing,
  );
}

export async function assignedVipMentionNames(brandId: string) {
  const keys = await assignedVipKeys(brandId);
  return [...new Set(keys.flatMap((key) => listVipSkillMentionNames(key)))];
}

export async function resolveRuntimeSkillPrompt({
  agentKey,
  brandId,
  brandName,
  vipSkillKey,
  studio = false,
}: {
  agentKey: CatalogAgentKey;
  brandId: string;
  brandName?: string | null;
  vipSkillKey?: string | null;
  studio?: boolean;
}) {
  const tenantSlug = await readRequestTenantSlug();
  if (tenantSlug && brandHostSlug(brandName ?? "") !== tenantSlug) {
    return undefined;
  }
  if (vipSkillKey) {
    const assigned = await isVipSkillAssigned(brandId, vipSkillKey as CatalogAgentKey);
    const inPlugin = assigned
      ? true
      : (await pluginSkillsForBrand(brandId, vipSkillKey)).some(
          (skill) => skill.key === vipSkillKey,
        );
    if (!assigned && !inPlugin) return undefined;
    const prompt = (await vipPromptForAgent(vipSkillKey, studio)).trim();
    return prompt || undefined;
  }
  const keys = await assignedVipKeys(brandId);
  if (keys.length === 0) return undefined;
  const ordered = keys.includes(agentKey)
    ? [agentKey, ...keys.filter((key) => key !== agentKey)]
    : keys;
  const prompts: string[] = [];
  for (const key of ordered) {
    const prompt = await vipPromptForAgent(key, studio);
    if (prompt.trim()) prompts.push(prompt);
  }
  const vip = prompts.join("\n\n").trim();
  return vip || undefined;
}
