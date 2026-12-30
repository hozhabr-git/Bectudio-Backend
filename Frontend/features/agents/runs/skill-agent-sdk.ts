import "server-only";

import {
  resolveUserFacingLanguage,
  skillReplyLanguageInstruction,
} from "@/lib/ai/user-facing-language";
import { logServerError } from "@/lib/logging/server";
import { readLlmModel } from "@/lib/llm/config";
import {
  getOpenRouterClient,
  getOpenRouterClientForBrand,
} from "@/lib/openrouter/client";
import {
  computeTextCostCents,
  isTextModelId,
  providerCostCents,
  type TextModelId,
} from "@/lib/openrouter/models";
import {
  attachPersianUserFacingScene,
  attachUserFacingScene,
  chatContinuityInstruction,
  englishRewriteSource,
  persianRewriteSource,
  toSkillConversationMessages,
  type SkillConversationTurn,
} from "@/features/agents/skill-services/question-resolution";
import { skillChatMaxTokens, skillImageCount } from "@/features/agents/runs/generation-limits";
import { skillProductionContract } from "@/features/agents/runs/skill-production-contract";
import type { SkillAgentRuntime } from "@/features/agents/runs/skill-agent-runtimes";

export {
  parseSkillAgentRuntime,
  skillAgentGeneratesImages,
  SKILL_AGENT_RUNTIMES,
} from "@/features/agents/runs/skill-agent-runtimes";
export type { SkillAgentRuntime } from "@/features/agents/runs/skill-agent-runtimes";

function configuredTextModel(model?: string | null): TextModelId {
  return isTextModelId(model) ? model : readLlmModel();
}

function conversationInput(
  priorTurns: SkillConversationTurn[],
  prompt: string,
) {
  const reminder =
    priorTurns.length > 0
      ? "Keep the current chat conversation. Do not restart intake. Do not ask again for a product, audience, language, or decision already in the messages above."
      : "";
  return [
    ...toSkillConversationMessages(priorTurns),
    {
      role: "user" as const,
      content: [reminder, prompt].filter(Boolean).join("\n\n"),
    },
  ];
}

async function completeOpenRouterChat({
  brandId,
  model,
  instructions,
  input,
}: {
  brandId?: string;
  model: TextModelId;
  instructions: string;
  input: Array<{ role: "user" | "assistant"; content: string }>;
}) {
  const client = brandId
    ? await getOpenRouterClientForBrand(brandId)
    : await getOpenRouterClient();
  const completion = await client.chat.completions.create({
    model,
    messages: [{ role: "system", content: instructions }, ...input],
    max_tokens: skillChatMaxTokens(),
  });
  const promptTokens = completion.usage?.prompt_tokens ?? 0;
  const completionTokens = completion.usage?.completion_tokens ?? 0;
  return {
    text: completion.choices[0]?.message?.content?.trim() ?? "",
    id: completion.id ?? "",
    promptTokens,
    completionTokens,
    costCents: providerCostCents(
      completion.usage,
      computeTextCostCents({ model, promptTokens, completionTokens }),
    ),
  };
}

async function rewriteSceneInLanguage(
  brandId: string | undefined,
  model: TextModelId,
  source: string,
  language: "fa" | "en",
) {
  const spoken = language === "fa" ? "Persian" : "English";
  const response = await completeOpenRouterChat({
    brandId,
    model,
    instructions: [
      `Rewrite the question and scene the user will read into fluent, natural, contemporary professional ${spoken}.`,
      "It must feel originally written in that language, not like a word-for-word translation.",
      "Keep brand names, product names, character names, volumes, measurements, and @handles in their official spelling.",
      "If that spelling is English, do not transcribe it into Persian letters.",
      "Return only that scene. Do not add PROMPT:, VIDEO:, or SKILL_READ: lines.",
    ].join(" "),
    input: [{ role: "user", content: source }],
  });
  return response;
}

export async function runOpenAISkillAgent({
  instructions,
  prompt,
  priorTurns,
  runtime,
  skillDocuments = [],
  visual = true,
  purpose = "conversation",
  model: requestedModel,
  brandId,
}: {
  instructions: string;
  prompt: string;
  priorTurns: SkillConversationTurn[];
  runtime: Exclude<SkillAgentRuntime, "claude">;
  skillDocuments?: string[];
  visual?: boolean;
  purpose?: "conversation" | "helper" | "produce";
  model?: string | null;
  brandId?: string;
}) {
  const model = configuredTextModel(requestedModel);
  const reader =
    runtime === "openai-agents"
      ? "You are an OpenAI agent running this skill like ChatGPT's skill runner. Read the loaded skill carefully and follow it before answering."
      : "You are ChatGPT running an installed skill. Read the loaded skill carefully like ChatGPT skill mode and follow it before answering.";
  void skillDocuments;
  const followThisSkill =
    "The skill documents are already loaded in these instructions. Follow this skill's own rules from the first line, the same way ChatGPT follows an installed skill. Do not switch to another skill's rules.";
  const userRequest = prompt.split(/\n\s*\n/)[0] ?? prompt;
  const conversationText = priorTurns
    .map((turn) => turn.prompt.split(/\n\s*\n/)[0] ?? turn.prompt)
    .join("\n");
  const language = resolveUserFacingLanguage({
    currentRequest: userRequest,
    conversationText,
  });
  const closing =
    purpose === "helper"
      ? [
          "Another skill called you for help. Do only the work this skill owns for the request and the decisions already in the chat.",
          "Keep the same product, audience, and topic. Do not start a different campaign or product from the reference files.",
          "Do not reply with SKILL:, PROMPT:, or VIDEO:.",
          "Do not ask the user to call this skill again.",
        ]
      : purpose === "produce"
        ? [
            "The requested skill has already answered in the user message.",
            "Do not reply with SKILL:.",
            "Write the scene in the chat language, then SKILL_READ: complete and one English PROMPT: or VIDEO: line that uses that answer. Keep on-image/on-screen text in the skill's artwork language, not the chat language.",
            skillProductionContract(true),
            "The user asked to generate now.",
          ]
        : visual === false
      ? [
          followThisSkill,
          skillProductionContract(false),
          "Answer the user's latest request with the work this skill owns. A copywriter follows its skill and Brand Brain, asks each unanswered skill question one per reply, and writes the copy only after those answers are in this chat. A campaign skill asks its own required questions first, one per reply, and writes the campaign only after those answers are in this chat. A graphic designer writes the visual. Do not reply with another skill's document.",
          "Keep the product, audience, message, and topic already in this chat. Do not switch to a different product or campaign found in the reference files.",
          "Read this skill and the files it links. When its rules say another named skill owns the next step, start the reply with SKILL: and that skill's exact name, and stop. After the user approves, do not hand off: write this skill's finished result instead. For the publication skill, choosing poster, brochure, catalogue, or presentation answers only the format. Do not reply with SKILL: for the poster designer or the image generator until the other required answers are in this chat and the user has approved.",
          "Do not write SKILL_READ. Do not write PROMPT: or VIDEO: unless this skill's own rules say this skill writes that line.",
          "Do not repeat a preflight, quality-review, or checklist already written in this chat or earlier in this reply. One review list is enough.",
          "Do not ask for a character, product, size, media type, audience, or format unless this skill's own rules ask for that choice.",
        ]
      : [
          followThisSkill,
          skillProductionContract(true),
          "Reply with SKILL: and another skill's exact name only when this skill's own rules name that skill, or the user explicitly asked for it. Do not mention the copywriter unless one of those is true. Do not write PROMPT: in a handoff reply. The other skill's text is shown for the user to confirm before this skill continues.",
          "After the user confirms the scenario and both generation answers are in the chat, add SKILL_READ: complete and one English line starting with PROMPT:. That English PROMPT line is only for the image API — never paste it into the chat-facing sections. Keep on-image text in the language the user chose. Do not output image bytes yourself. One image is generated unless the user asked for more. Several images are generated up to " +
            skillImageCount() +
            ". If the user says to build it, including بساز or بسازش, or asks to change the latest image, the PROMPT line should describe that image or only that change. If the previous reply only sent the user to the copywriter and no copywriter text has been shown and confirmed, do not write PROMPT:; continue this skill's own next step and do not mention the copywriter unless this skill names it or the user asked for it. Never say you are a text model, and never say you cannot create or edit images.",
        ];
  const response = await completeOpenRouterChat({
    brandId,
    model,
    instructions: [
      instructions,
      reader,
      chatContinuityInstruction(priorTurns.length),
      ...closing,
      skillReplyLanguageInstruction({
        currentRequest: userRequest,
        conversationText,
      }),
    ].join("\n\n"),
    input: conversationInput(priorTurns, prompt),
  });

  let text = response.text;
  let promptTokens = response.promptTokens;
  let completionTokens = response.completionTokens;
  let costCents = response.costCents;
  const mismatchedScene =
    language.languageCode === "fa"
      ? persianRewriteSource(text)
      : englishRewriteSource(text);
  if (mismatchedScene && mismatchedScene.length <= 1200) {
    try {
      const rewritten = await rewriteSceneInLanguage(
        brandId,
        model,
        mismatchedScene,
        language.languageCode,
      );
      text =
        language.languageCode === "fa"
          ? attachPersianUserFacingScene(text, rewritten.text)
          : attachUserFacingScene(text, rewritten.text);
      promptTokens += rewritten.promptTokens;
      completionTokens += rewritten.completionTokens;
      costCents += rewritten.costCents;
    } catch (error) {
      logServerError({
        label: "[skill] scene language rewrite failed",
        error,
      });
    }
  }

  return {
    text,
    model,
    responseId: response.id,
    promptTokens,
    completionTokens,
    costCents,
  };
}
