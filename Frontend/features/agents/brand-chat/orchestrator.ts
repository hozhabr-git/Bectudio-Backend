import "server-only";

import { getOpenRouterClient, getOpenRouterModel } from "@/lib/openrouter/client";
import { DomainError } from "@/lib/errors";
import { logServerInfo } from "@/lib/logging/server";
import { listRecentAgentTurns } from "@/features/agents/runs/queries";
import { listBrandChatSkills } from "@/features/agents/skills/resolve";
import {
  toSkillConversationMessages,
  type SkillConversationTurn,
} from "@/features/agents/skill-services/question-resolution";
import type { CatalogAgentKey } from "@/features/agents/catalog/types";
import {
  agentKeyForBrandDemand,
  brandChatRoute,
  brandPluginCatalog,
  inferBrandDemand,
  parseBrandRouteText,
  pickSkillForDemand,
  type BrandPluginSkill,
} from "@/features/agents/brand-chat/demand";

function conversationMessages(priorTurns: SkillConversationTurn[], prompt: string) {
  const messages = [
    ...toSkillConversationMessages(priorTurns),
    { role: "user" as const, content: prompt.trim() },
  ];
  const merged: Array<{ role: "user" | "assistant"; content: string }> = [];
  for (const message of messages) {
    const previous = merged[merged.length - 1];
    if (previous && previous.role === message.role) {
      previous.content = `${previous.content}\n\n${message.content}`;
      continue;
    }
    merged.push({ ...message });
  }
  return merged;
}

function asPluginSkills(
  skills: Awaited<ReturnType<typeof listBrandChatSkills>>,
): BrandPluginSkill[] {
  return skills.map((skill) => ({
    key: skill.key,
    name: skill.name,
    service: skill.service,
    runtimeAgentKey: skill.runtimeAgentKey,
    pluginKey: skill.pluginKey,
  }));
}

export async function routeBrandChatDemand({
  brandId,
  brandName,
  prompt,
  userId,
  chatSince,
  excludeRunIds = [],
}: {
  brandId: string;
  brandName: string;
  prompt: string;
  userId: string;
  chatSince?: string | null;
  excludeRunIds?: string[];
}): Promise<{ skillKey: string; agentKey: CatalogAgentKey; demand: string }> {
  const skills = asPluginSkills(await listBrandChatSkills(brandId));
  if (skills.length === 0) {
    throw new DomainError(
      "brand_chat",
      "This brand does not have a plugin yet.",
    );
  }

  const priorTurns = await listRecentAgentTurns({
    brandId,
    agentId: "",
    userId,
    excludeRunIds,
    chatSince,
    brandChat: true,
  });
  let reply = "";
  try {
    const client = await getOpenRouterClient(brandId);
    const completion = await client.chat.completions.create({
      model: getOpenRouterModel(),
      max_tokens: 400,
      messages: [
        {
          role: "system",
          content: [
            `You connect ${brandName}'s installed plugins to one chat.`,
            "Choose the single skill that should handle this turn.",
            "demand is image for a still, poster, picture, or key visual.",
            "demand is video for a film, motion piece, or video.",
            "demand is campaign for a campaign, media plan, or market action.",
            "demand is visual for art direction or visual identity work.",
            "demand is chat for a question, rewrite, or decision that is not asking to produce media yet.",
            "If the user names a skill, choose that skill.",
            "Stay with the skill already working in the conversation unless the user changes the job.",
            'Reply with one JSON object only: {"skill_key":"<key>","demand":"image|video|campaign|visual|chat"}.',
            brandPluginCatalog(skills),
          ].join("\n"),
        },
        ...conversationMessages(priorTurns, prompt),
      ],
    });
    reply = completion.choices[0]?.message?.content?.trim() ?? "";
  } catch (error) {
    const local = localBrandRoute(prompt, skills);
    if (local) return local;
    const message =
      error instanceof Error && error.message.trim()
        ? error.message
        : "The chat could not route this message.";
    throw new DomainError("openrouter_config", message);
  }

  const parsed = parseBrandRouteText(reply);
  const activeSkillKey = [...priorTurns]
    .reverse()
    .find((turn) => turn.skillKey)?.skillKey;
  const routed =
    brandChatRoute({
      prompt,
      skills,
      activeSkillKey,
      requestedSkillKey: parsed?.skillKey,
      requestedDemand: parsed?.demand ?? inferBrandDemand(prompt),
    }) ?? null;
  const skill = routed?.skill ?? skills[0];
  const demand = routed?.demand ?? "chat";
  const agentKey = agentKeyForBrandDemand(skill.runtimeAgentKey, demand);
  logServerInfo({
    label: "[brand-chat] routed",
    metadata: {
      brandId,
      skillKey: skill.key,
      agentKey,
      demand,
    },
  });
  return { skillKey: skill.key, agentKey, demand };
}

function localBrandRoute(prompt: string, skills: BrandPluginSkill[]) {
  const demand = inferBrandDemand(prompt);
  const skill = pickSkillForDemand(skills, demand);
  if (!skill) return null;
  return {
    skillKey: skill.key,
    agentKey: agentKeyForBrandDemand(skill.runtimeAgentKey, demand),
    demand,
  };
}
