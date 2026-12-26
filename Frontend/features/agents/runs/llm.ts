import "server-only";

import { skillChatMaxTokens, skillImageCount } from "@/features/agents/runs/generation-limits";
import { getAgentSystemPrompt } from "@/features/agents/runs/prompts";
import { skillProductionContract } from "@/features/agents/runs/skill-production-contract";
import { officialNamesRule } from "@/features/agents/runs/skills-preparing-prompt/read-vip-skill";
import {
  assignedVipPackageFeed,
  listBrandChatSkills,
  relatedBrandSkills,
  resolveRuntimeSkillPrompt,
} from "@/features/agents/skills/resolve";
import {
  toAgentRunDisplaySources,
} from "@/features/agents/runs/schema";
import {
  parseSkillTurn,
  recoverProductionPrompt,
  skillReadAllowsGeneration,
  skillReplyForConversation,
  toSkillConversationMessages,
  type SkillConversationTurn,
} from "@/features/agents/skill-services/question-resolution";
import {
  buildSkillBrainPrefeed,
  buildSkillRuntimeContract,
  buildStandaloneSkillPrefeed,
  buildStandaloneSkillRuntimeContract,
} from "@/features/agents/skill-services/services";
import { catalogAgentDefinitions } from "@/features/agents/catalog/schema";
import { choiceListsFromRoster } from "@/features/agents/skills/choice-buttons";
import {
  limitAnswerToRequestedProducts,
  listVipSkillDocuments,
  requestedProductInstruction,
  vipSkillPackageFeed,
} from "@/features/agents/skills/vip-files";
import { relatedSkillCallInstruction } from "@/features/agents/skills/skill-calls";
import { runOpenAISkillAgent } from "@/features/agents/runs/skill-agent-sdk";
import { skillVideoExceptionFor } from "@/features/agents/runs/skill-exception-handler";
import { resolveBrandVisualRoster } from "@/features/brand-assets/generation";
import type { AgentKnowledgeModuleScope } from "@/features/agents/runs/types";
import type { CatalogAgentKey } from "@/features/agents/catalog/types";
import { buildUntrustedKnowledgeContext } from "@/features/rag/prompt-context";
import {
  AGENT_BRAIN_FEED_TOP_K,
  searchOpenAIBrandKnowledgeQueries,
} from "@/features/rag/openai-file-search";
import { DomainError, isDomainErrorWithCode } from "@/lib/errors";
import {
  getOpenRouterClientForBrand,
  getOpenRouterModel,
} from "@/lib/openrouter/client";
import {
  computeTextCostCents,
  DEFAULT_VIDEO_DURATION_SECONDS,
  imageGeneratorLabel,
  providerCostCents,
  videoModelName,
} from "@/lib/openrouter/models";
import { preserveHiggsfieldMediaUrls } from "@/lib/video/prompt-tags";
import { resolveUserFacingLanguage } from "@/lib/ai/user-facing-language";

const CODE = "openrouter_agent_run_config";

export const VISUAL_IDENTITY_RETRIEVAL_QUERY =
  "brand visual identity color palette hex codes typography lighting photography style composition materials pattern logo scene defaults characters casting products packs SKU purpose promise audience voice values constraints";

export function visualBrandKnowledgeQuery(prompt: string) {
  return `${prompt.trim()}\n\n${VISUAL_IDENTITY_RETRIEVAL_QUERY}`;
}

export function agentBrainFeedQueries(prompt: string): string[] {
  const trimmed = prompt.trim();
  if (!trimmed) return [];
  return [trimmed, visualBrandKnowledgeQuery(trimmed)];
}

export async function loadSkillBrainKnowledge({
  brandId,
  prompt,
  moduleIds,
}: {
  brandId: string;
  prompt: string;
  moduleIds?: string[];
}) {
  return searchOpenAIBrandKnowledgeQueries({
    brandId,
    queries: agentBrainFeedQueries(prompt),
    topK: AGENT_BRAIN_FEED_TOP_K,
    moduleIds,
  });
}

export function isLLMAgentRunConfigError(error: unknown): error is DomainError {
  return isDomainErrorWithCode(error, CODE);
}

export function getAgentRunModel(): string {
  return getOpenRouterModel();
}

export async function createAgentRunResponse({
  agentKey,
  prompt,
  brandId,
  brandName,
  moduleScope,
  priorTurns = [],
  model,
  vipSkillKey,
  purpose = "conversation",
  studio = false,
  withBrain = false,
}: {
  agentKey: CatalogAgentKey;
  prompt: string;
  brandId: string;
  brandName?: string;
  moduleScope: AgentKnowledgeModuleScope;
  priorTurns?: SkillConversationTurn[];
  model?: string;
  vipSkillKey?: string | null;
  purpose?: "conversation" | "helper" | "produce";
  studio?: boolean;
  /** Load Brand Brain even when a VIP skill package is also loaded. */
  withBrain?: boolean;
}) {
  const vipPrompt = await resolveRuntimeSkillPrompt({
    agentKey,
    brandId,
    brandName,
    vipSkillKey,
    studio,
  });
  const standalone = Boolean(vipPrompt?.trim());
  const useBrain = !standalone || withBrain;
  const searchResult = useBrain
    ? await loadSkillBrainKnowledge({
        brandId,
        prompt,
        moduleIds:
          moduleScope.filteredModuleIds.length > 0
            ? moduleScope.filteredModuleIds
            : undefined,
      })
    : { context: "", retrievedSources: [], displaySources: [] };

  const context = searchResult.context;
  const systemPrompt = getAgentSystemPrompt(
    agentKey,
    vipPrompt,
    standalone ? "vip" : "general",
    vipSkillKey,
  );
  const packageFeed = standalone
    ? vipSkillKey
      ? await assignedVipPackageFeed(brandId, vipSkillKey)
      : vipSkillPackageFeed(agentKey)
    : "";
  const brandRoster = useBrain
    ? await resolveBrandVisualRoster({
        brandId,
        brandName,
      })
    : "";
  const brainPrefeed = useBrain
    ? buildSkillBrainPrefeed({
        agentKey,
        brainContext: context,
        projectAssetRoster: brandRoster,
      })
    : "";
  const skillBrainPrefeed = [
    standalone ? buildStandaloneSkillPrefeed(packageFeed) : "",
    brainPrefeed,
    withBrain
      ? "This reply uses the loaded skill and Brand Brain together. Follow the skill's questions and writing rules. Take brand voice, facts, claims, products, and audience from Brand Brain and the skill."
      : "",
  ]
    .filter(Boolean)
    .join("\n\n");
  const userProductText = [...priorTurns.map((turn) => turn.prompt), prompt]
    .filter(Boolean)
    .join("\n");
  const rosterProducts = choiceListsFromRoster(
    useBrain ? brandRoster : packageFeed,
  ).products;
  const productFocus = requestedProductInstruction(userProductText, rosterProducts);
  const runtimeContract =
    standalone && !withBrain
      ? buildStandaloneSkillRuntimeContract({ agentKey })
      : buildSkillRuntimeContract({ agentKey });
  const outputLanguage = resolveUserFacingLanguage({
    currentRequest: prompt,
    conversationText: (priorTurns ?? []).map((turn) => turn.prompt).join("\n"),
  });
  const brandSkillNames = catalogAgentDefinitions
    .map((agent) => agent.name)
    .join(", ");
  const callableSkills = studio
    ? (await listBrandChatSkills(brandId)).map((skill) => ({
        key: skill.key,
        name: skill.name,
        pluginKey: skill.pluginKey,
        runtimeAgentKey: skill.runtimeAgentKey,
        aliases: [skill.service, skill.name],
      }))
    : await relatedBrandSkills(brandId, vipSkillKey);
  const relatedSkills =
    purpose === "helper"
      ? "Answer as this skill. Do not call another skill."
      : relatedSkillCallInstruction(callableSkills);
  const videoException = skillVideoExceptionFor({ brandName, vipSkillKey });
  const produced = await runOpenAISkillAgent({
    instructions: [
      systemPrompt,
      officialNamesRule(brandName),
      videoException?.chatRule ?? "",
      productFocus,
      skillBrainPrefeed,
      runtimeContract,
      purpose === "helper"
        ? relatedSkills
        : `Brand skills you can call by name: ${brandSkillNames}.\n${relatedSkills}`,
      studio
        ? "This chat is one plugin studio. Product, audience, scene, copy, and the poster already in the conversation are settled; do not ask for them again. Reply with SKILL: and an exact installed skill name only when that name is in the installed list and this skill's own rules name that skill, or the user explicitly asked for it. Do not mention the copywriter unless one of those is true. If the skill document names a skill that is not installed, do this skill's own work now. Do not tell the user a skill is missing."
        : "",
    ].join("\n\n"),
    prompt,
    priorTurns: priorTurns ?? [],
    runtime: "openai-responses",
    skillDocuments: vipSkillKey ? listVipSkillDocuments(vipSkillKey) : [],
    visual: false,
    purpose,
    model: model ?? getOpenRouterModel(),
    brandId,
  });
  const retrievedSources = searchResult.retrievedSources;

  return {
    responseId: produced.responseId,
    answer: limitAnswerToRequestedProducts(
      videoException?.rewriteReply?.(produced.text) ?? produced.text,
      userProductText,
      rosterProducts,
    ),
    retrievedSources,
    displaySources: toAgentRunDisplaySources(retrievedSources),
    outputLanguage,
    usage: {
      promptTokens: produced.promptTokens,
      completionTokens: produced.completionTokens,
      costCents: produced.costCents,
      model: produced.model,
    },
  };
}

// Multimodal message type for the vision-capable art-director step.
// The OpenAI SDK types only expose the text variant; we bypass with a cast.
type VisionMessage = {
  role: "user";
  content: Array<
    | { type: "text"; text: string }
    | { type: "image_url"; image_url: { url: string; detail: "low" } }
  >;
};

export async function rewritePromptForImage({
  brandId,
  brandName,
  brandPrompt,
  model,
  brandContext,
  logoUrl,
  imageModel,
  priorTurns = [],
  vipSkillKey,
}: {
  brandId: string;
  brandName?: string;
  brandPrompt: string;
  model: string;
  brandContext: string;
  logoUrl?: string | null;
  imageModel: string;
  priorTurns?: SkillConversationTurn[];
  vipSkillKey?: string | null;
}) {
  const vipPrompt = await resolveRuntimeSkillPrompt({
    agentKey: "IMAGE_GENERATOR",
    brandId,
    brandName,
    vipSkillKey,
  });
  const standalone = Boolean(vipPrompt?.trim());
  const systemContent = getAgentSystemPrompt(
    "IMAGE_GENERATOR",
    vipPrompt,
    standalone ? "vip" : "general",
    vipSkillKey,
  );
  const titleRule =
    priorTurns.length === 0
      ? "This is the first reply. The display title may appear once at the top."
      : "This is a later reply. Do not repeat the display title.";
  const runtimeInput = [
    standalone
      ? buildStandaloneSkillRuntimeContract({ agentKey: "IMAGE_GENERATOR" })
      : buildSkillRuntimeContract({ agentKey: "IMAGE_GENERATOR" }),
    titleRule,
    officialNamesRule(brandName),
    skillProductionContract(true),
    `Image generator already connected: ${imageGeneratorLabel(imageModel)}. If a skill line asks which platform or tool, that line is already answered by this generator. ${standalone ? "Continue the loaded skill." : "Continue to the next skill line."} Do not ask the user to name a renderer. Do not write that generation is in progress. One image is generated unless the user asked for more. Several images are generated up to ${skillImageCount()}.`,
  ].join("\n\n");
  const skillBrainPrefeed = standalone
    ? buildStandaloneSkillPrefeed(
        vipSkillKey
          ? await assignedVipPackageFeed(brandId, vipSkillKey)
          : vipSkillPackageFeed("IMAGE_GENERATOR"),
      )
    : buildSkillBrainPrefeed({
        agentKey: "IMAGE_GENERATOR",
        brainContext: brandContext,
        projectAssetRoster: await resolveBrandVisualRoster({
          brandId,
          brandName,
        }),
      });

  // If a brand logo URL is available, include it as a vision message so the
  // art director can factor the logo's colors and shapes into the output prompt.
  const logoMessage: VisionMessage | null = logoUrl
    ? {
        role: "user",
        content: [
          { type: "image_url", image_url: { url: logoUrl, detail: "low" } },
          {
            type: "text",
            text: "Attached input image. It is not part of the skill.",
          },
        ],
      }
    : null;

  const client = await getOpenRouterClientForBrand(brandId);
  const completion = await client.chat.completions.create({
    model,
    messages: [
      { role: "system", content: systemContent },
      { role: "user" as const, content: skillBrainPrefeed },
      { role: "user" as const, content: runtimeInput },
      ...toSkillConversationMessages(priorTurns),
      ...(logoMessage ? [logoMessage as unknown as { role: "user"; content: string }] : []),
      { role: "user", content: brandPrompt },
    ],
    max_tokens: skillChatMaxTokens(),
  });

  const raw = completion.choices[0]?.message?.content?.trim() ?? "";
  const turn = presentSkillTurn(raw, brandPrompt, priorTurns, standalone);
  const optimized = turn.kind === "prompt" ? turn.prompt : brandPrompt;
  const promptTokens = completion.usage?.prompt_tokens ?? 0;
  const completionTokens = completion.usage?.completion_tokens ?? 0;
  const estimatedCostCents = computeTextCostCents({
    model,
    promptTokens,
    completionTokens,
  });
  const costCents = providerCostCents(completion.usage, estimatedCostCents);

  return {
    optimizedPrompt: optimized,
    question:
      turn.kind === "question"
        ? skillReplyForConversation(turn.question, priorTurns.length === 0)
        : null,
    reply:
      turn.kind === "reply"
        ? skillReplyForConversation(turn.reply, priorTurns.length === 0)
        : null,
    usage: { promptTokens, completionTokens, costCents, model },
  };
}

function resolveSkillTurn(
  raw: string,
  fallbackPrompt: string,
  priorTurns: SkillConversationTurn[],
) {
  const turn = parseSkillTurn(raw, fallbackPrompt);
  if (turn.kind === "prompt") return turn;
  const recovered = recoverProductionPrompt(raw, priorTurns);
  if (!recovered) return turn;
  return { kind: "prompt" as const, prompt: recovered };
}

function presentSkillTurn(
  raw: string,
  fallbackPrompt: string,
  priorTurns: SkillConversationTurn[],
  requireSkillRead: boolean,
) {
  const turn = resolveSkillTurn(raw, fallbackPrompt, priorTurns);
  if (!requireSkillRead || turn.kind !== "prompt" || skillReadAllowsGeneration(raw)) {
    return turn;
  }
  return { kind: "reply" as const, reply: raw };
}

export async function rewritePromptForVideo({
  brandId,
  brandName,
  brandPrompt,
  model,
  brandContext,
  videoModel,
  quality,
  durationSeconds = DEFAULT_VIDEO_DURATION_SECONDS,
  priorTurns = [],
  vipSkillKey,
}: {
  brandId: string;
  brandName?: string;
  brandPrompt: string;
  model: string;
  brandContext: string;
  videoModel: string;
  quality: string;
  durationSeconds?: number;
  priorTurns?: SkillConversationTurn[];
  vipSkillKey?: string | null;
}) {
  const vipPrompt = await resolveRuntimeSkillPrompt({
    agentKey: "VIDEO_GENERATOR",
    brandId,
    brandName,
    vipSkillKey,
  });
  const standalone = Boolean(vipPrompt?.trim());
  const systemContent = getAgentSystemPrompt(
    "VIDEO_GENERATOR",
    vipPrompt,
    standalone ? "vip" : "general",
    vipSkillKey,
  );
  const titleRule =
    priorTurns.length === 0
      ? "This is the first reply. The display title may appear once at the top."
      : "This is a later reply. Do not repeat the display title.";
  const runtimeInput = [
    standalone
      ? buildStandaloneSkillRuntimeContract({ agentKey: "VIDEO_GENERATOR" })
      : buildSkillRuntimeContract({ agentKey: "VIDEO_GENERATOR" }),
    titleRule,
    officialNamesRule(brandName),
    skillProductionContract(true),
    `Video generator already connected: Higgsfield ${videoModelName(videoModel)}. Resolution: ${quality}. Duration: ${durationSeconds} seconds. This skill makes video, never a still image. If a skill line asks which platform or tool, that line is already answered by this generator. ${standalone ? "Continue the loaded skill." : "Continue to the next skill line."} Do not ask the user to name a renderer. Do not write that generation is in progress, and do not tell the user to wait or that you will design the video next. Never send a status such as لطفاً یک لحظه صبر کنید. Audience, product, and format do not allow production. One film is generated from that prompt. If the user asks for another length, accept the request and produce this duration only after the scenario is confirmed.`,
  ].join("\n\n");
  const skillBrainPrefeed = standalone
    ? buildStandaloneSkillPrefeed(
        vipSkillKey
          ? await assignedVipPackageFeed(brandId, vipSkillKey)
          : vipSkillPackageFeed("VIDEO_GENERATOR"),
      )
    : buildSkillBrainPrefeed({
        agentKey: "VIDEO_GENERATOR",
        brainContext: brandContext,
        projectAssetRoster: await resolveBrandVisualRoster({
          brandId,
          brandName,
        }),
      });

  const client = await getOpenRouterClientForBrand(brandId);
  const completion = await client.chat.completions.create({
    model,
    messages: [
      { role: "system", content: systemContent },
      { role: "user" as const, content: skillBrainPrefeed },
      { role: "user" as const, content: runtimeInput },
      ...toSkillConversationMessages(priorTurns),
      { role: "user", content: brandPrompt },
    ],
    max_tokens: skillChatMaxTokens(),
  });

  const raw = completion.choices[0]?.message?.content?.trim() ?? "";
  const turn = presentSkillTurn(raw, brandPrompt, priorTurns, standalone);
  const optimized = turn.kind === "prompt" ? turn.prompt : brandPrompt;
  const promptTokens = completion.usage?.prompt_tokens ?? 0;
  const completionTokens = completion.usage?.completion_tokens ?? 0;
  const estimatedCostCents = computeTextCostCents({
    model,
    promptTokens,
    completionTokens,
  });
  const costCents = providerCostCents(completion.usage, estimatedCostCents);

  return {
    optimizedPrompt: preserveHiggsfieldMediaUrls(optimized, brandPrompt),
    question:
      turn.kind === "question"
        ? skillReplyForConversation(turn.question, priorTurns.length === 0)
        : null,
    reply:
      turn.kind === "reply"
        ? skillReplyForConversation(turn.reply, priorTurns.length === 0)
        : null,
    usage: { promptTokens, completionTokens, costCents, model },
  };
}

export function buildBrandContextBlock(
  chunks: { chunkText: string; fileName: string; score: number }[],
) {
  return buildUntrustedKnowledgeContext(chunks);
}
