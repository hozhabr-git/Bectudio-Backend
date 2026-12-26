import { isCatalogAgentKey } from "@/features/agents/catalog/schema";
import type { CatalogAgentKey } from "@/features/agents/catalog/types";
import {
  matchCallableSkill,
  type CallableBrandSkill,
} from "@/features/agents/skills/skill-calls";

export const BRAND_CHAT_DEMANDS = [
  "chat",
  "image",
  "video",
  "campaign",
  "visual",
] as const;

export type BrandChatDemand = (typeof BRAND_CHAT_DEMANDS)[number];

export type BrandPluginSkill = {
  key: string;
  name: string;
  service: string;
  runtimeAgentKey: string;
  pluginKey: string | null;
};

export function parseBrandChatDemand(value: unknown): BrandChatDemand {
  if (
    value === "image" ||
    value === "video" ||
    value === "campaign" ||
    value === "visual"
  ) {
    return value;
  }
  return "chat";
}

export function inferBrandDemand(text: string): BrandChatDemand {
  const value = text.replace(/\u200c/g, "");
  if (/ویدیو|فیلم|video|\bfilm\b/i.test(value)) return "video";
  if (/کمپین|campaign/i.test(value)) return "campaign";
  if (/پوستر|poster|تصویر|عکس|\bimage\b|picture|visual|ویژوال|طرح/i.test(value)) {
    return "image";
  }
  return "chat";
}

export function parseBrandRouteText(text: string) {
  const match = text.match(/\{[\s\S]*\}/);
  if (!match) return null;
  try {
    const parsed = JSON.parse(match[0]) as {
      skill_key?: unknown;
      demand?: unknown;
    };
    if (typeof parsed.skill_key !== "string" || !parsed.skill_key.trim()) {
      return null;
    }
    return {
      skillKey: parsed.skill_key.trim(),
      demand: parseBrandChatDemand(parsed.demand),
    };
  } catch {
    return null;
  }
}

function skillHaystack(skill: BrandPluginSkill) {
  return `${skill.key} ${skill.name} ${skill.service}`.toLowerCase();
}

export function pickSkillForDemand(
  skills: BrandPluginSkill[],
  demand: BrandChatDemand,
  requested = "",
) {
  const named = requested.trim()
    ? resolveBrandPluginSkill(requested, skills)
    : null;
  if (named) return named;
  let best: { skill: BrandPluginSkill; score: number } | null = null;
  for (const skill of skills) {
    const hay = skillHaystack(skill);
    let score = 0;
    if (demand === "video") {
      if (skill.runtimeAgentKey === "VIDEO_GENERATOR") score += 50;
      if (/video|film|director/.test(hay)) score += 30;
    } else if (demand === "campaign") {
      if (skill.runtimeAgentKey === "CAMPAIGN_MAKER") score += 50;
      if (/campaign/.test(hay)) score += 40;
    } else if (demand === "image" || demand === "visual") {
      if (skill.runtimeAgentKey === "IMAGE_GENERATOR") score += 50;
      if (/poster|image|visual|graphic/.test(hay)) score += 40;
      if (skill.runtimeAgentKey === "PLUGIN") score += 10;
      if (/copy|writer/.test(hay)) score -= 20;
    }
    if (!best || score > best.score) best = { skill, score };
  }
  return best && best.score > 0 ? best.skill : null;
}

function skillMatchesDemand(skill: BrandPluginSkill, demand: BrandChatDemand) {
  const hay = skillHaystack(skill);
  if (demand === "image" || demand === "visual") {
    return /poster|image|visual|graphic/.test(hay) || skill.runtimeAgentKey === "IMAGE_GENERATOR";
  }
  if (demand === "video") {
    return (
      /video|film|director/.test(hay) ||
      skill.runtimeAgentKey === "VIDEO_GENERATOR" ||
      skill.runtimeAgentKey === "VIDEO_DIRECTOR"
    );
  }
  if (demand === "campaign") {
    return /campaign/.test(hay) || skill.runtimeAgentKey === "CAMPAIGN_MAKER";
  }
  return false;
}

export function agentKeyForBrandDemand(
  runtimeAgentKey: string,
  demand: BrandChatDemand,
): CatalogAgentKey {
  if (runtimeAgentKey === "VIDEO_DIRECTOR") return "VIDEO_GENERATOR";
  if (isCatalogAgentKey(runtimeAgentKey) && runtimeAgentKey !== "SECURE_CHAT") {
    return runtimeAgentKey;
  }
  if (demand === "video") return "VIDEO_GENERATOR";
  if (demand === "campaign") return "CAMPAIGN_MAKER";
  if (demand === "image" || demand === "visual") return "IMAGE_GENERATOR";
  return "SECURE_CHAT";
}

export function brandPluginCatalog(skills: BrandPluginSkill[]) {
  const groups = new Map<string, BrandPluginSkill[]>();
  for (const skill of skills) {
    const plugin = skill.pluginKey?.trim() || "Ungrouped";
    const list = groups.get(plugin) ?? [];
    list.push(skill);
    groups.set(plugin, list);
  }
  return [...groups.entries()]
    .map(([plugin, list]) => {
      const lines = list.map(
        (skill) =>
          `- ${skill.key}: ${skill.name} (runtime ${skill.runtimeAgentKey}, service ${skill.service})`,
      );
      return `Plugin ${plugin}\n${lines.join("\n")}`;
    })
    .join("\n\n");
}

export function brandChatRoute(options: {
  prompt: string;
  skills: BrandPluginSkill[];
  activeSkillKey?: string | null;
  requestedSkillKey?: string | null;
  requestedDemand?: BrandChatDemand | null;
}) {
  const named = skillMentionedInPrompt(options.prompt, options.skills);
  const demand = inferBrandDemand(options.prompt);
  if (named) {
    return {
      skill: named,
      demand: skillMatchesDemand(named, demand)
        ? demand
        : ("chat" as const),
    };
  }
  const active = options.activeSkillKey
    ? options.skills.find((skill) => skill.key === options.activeSkillKey)
    : undefined;
  const requested = options.requestedSkillKey
    ? resolveBrandPluginSkill(options.requestedSkillKey, options.skills)
    : null;
  if (
    requested &&
    requested.key !== active?.key &&
    (demand === "chat" || skillMatchesDemand(requested, demand))
  ) {
    return {
      skill: requested,
      demand: demand === "chat" ? ("chat" as const) : demand,
    };
  }
  if (active && demand === "chat") {
    return {
      skill: active,
      demand: skillMatchesDemand(active, "campaign")
        ? ("campaign" as const)
        : ("chat" as const),
    };
  }
  if (requested && (demand === "chat" || skillMatchesDemand(requested, demand))) {
    return {
      skill: requested,
      demand: demand === "chat" ? (options.requestedDemand ?? "chat") : demand,
    };
  }
  const skill = pickSkillForDemand(
    options.skills,
    demand === "chat" ? (options.requestedDemand ?? "chat") : demand,
  );
  if (!skill) return null;
  return {
    skill,
    demand: demand === "chat" ? (options.requestedDemand ?? "chat") : demand,
  };
}

export function skillMentionedInPrompt(
  prompt: string,
  skills: BrandPluginSkill[],
) {
  const hay = prompt.toLowerCase();
  let best: { skill: BrandPluginSkill; length: number } | null = null;
  for (const skill of skills) {
    const labels = [skill.name, skill.service, skill.key.replaceAll("_", " ")];
    for (const label of labels) {
      const token = label.trim().toLowerCase();
      if (token.length < 6 || !hay.includes(token)) continue;
      if (!best || token.length > best.length) best = { skill, length: token.length };
    }
  }
  return best?.skill ?? resolveBrandPluginSkill(prompt, skills);
}

export function resolveBrandPluginSkill(
  requested: string,
  skills: BrandPluginSkill[],
) {
  const trimmed = requested.trim();
  const exact = skills.find((skill) => skill.key === trimmed);
  if (exact) return exact;
  const callable: CallableBrandSkill[] = skills.map((skill) => ({
    key: skill.key,
    name: skill.name,
    pluginKey: skill.pluginKey,
    runtimeAgentKey: skill.runtimeAgentKey,
    aliases: [skill.service, skill.name],
  }));
  const matched = matchCallableSkill(trimmed, callable);
  if (!matched) return null;
  return skills.find((skill) => skill.key === matched.key) ?? null;
}
