import type { CreativeFoundationSectionKey } from "@/features/campaign-studio/creative-ideation/types";
import {
  localizedWordLimitInstruction,
  resolveUserFacingLanguage,
  type ResolvedUserFacingLanguage,
} from "@/lib/ai/user-facing-language";

export type CreativeResponseKind = "BRAINSTORMER" | "EVALUATOR";

type SectionResponsePolicy = {
  brainstormMaxOutputTokens: number;
  evaluatorMaxOutputTokens: number;
  suggestionWords: readonly [number, number];
  explanationWords: readonly [number, number];
};

const SECTION_RESPONSE_POLICIES: Record<
  CreativeFoundationSectionKey,
  SectionResponsePolicy
> = {
  BIG_IDEA: {
    brainstormMaxOutputTokens: 1_200,
    evaluatorMaxOutputTokens: 1_200,
    suggestionWords: [45, 120],
    explanationWords: [35, 90],
  },
  CAMPAIGN_THEME: {
    brainstormMaxOutputTokens: 1_100,
    evaluatorMaxOutputTokens: 1_200,
    suggestionWords: [40, 110],
    explanationWords: [35, 90],
  },
  BRAND_NARRATIVE: {
    brainstormMaxOutputTokens: 1_800,
    evaluatorMaxOutputTokens: 1_400,
    suggestionWords: [100, 240],
    explanationWords: [45, 110],
  },
  STORYTELLING: {
    brainstormMaxOutputTokens: 2_200,
    evaluatorMaxOutputTokens: 1_500,
    suggestionWords: [140, 320],
    explanationWords: [50, 120],
  },
  MESSAGING_HIERARCHY: {
    brainstormMaxOutputTokens: 1_800,
    evaluatorMaxOutputTokens: 1_500,
    suggestionWords: [90, 220],
    explanationWords: [45, 110],
  },
  CREATIVE_TERRITORIES: {
    brainstormMaxOutputTokens: 2_000,
    evaluatorMaxOutputTokens: 1_500,
    suggestionWords: [120, 280],
    explanationWords: [50, 120],
  },
};

const FULL_FOUNDATION_EVALUATOR_MAX_OUTPUT_TOKENS = 4_000;
const MIN_CONFIGURED_OUTPUT_TOKENS = 256;
const MAX_CONFIGURED_OUTPUT_TOKENS = 8_000;

function configuredTokenLimit(
  kind: CreativeResponseKind,
  sectionKey: CreativeFoundationSectionKey | null,
  fallback: number,
) {
  const scope = sectionKey ?? "FULL_BRIEF";
  const value = process.env[
    `OPENAI_CREATIVE_${scope}_${kind}_MAX_OUTPUT_TOKENS`
  ]?.trim();
  if (!value) return fallback;
  const parsed = Number(value);
  return Number.isInteger(parsed) &&
    parsed >= MIN_CONFIGURED_OUTPUT_TOKENS &&
    parsed <= MAX_CONFIGURED_OUTPUT_TOKENS
    ? parsed
    : fallback;
}

export function creativeResponsePolicy(
  kind: CreativeResponseKind,
  sectionKey: CreativeFoundationSectionKey | null,
  outputLanguage: ResolvedUserFacingLanguage = resolveUserFacingLanguage({}),
) {
  if (sectionKey === null) {
    return {
      maxOutputTokens: configuredTokenLimit(
        kind,
        null,
        FULL_FOUNDATION_EVALUATOR_MAX_OUTPUT_TOKENS,
      ),
      lengthInstruction: `${localizedWordLimitInstruction({
        language: outputLanguage,
        field: "explanation",
        minimumWords: 35,
        maximumWords: 100,
      })} Apply this limit to every section and return no more than 6 actually violated criteria per section.`,
    };
  }

  const policy = SECTION_RESPONSE_POLICIES[sectionKey];
  const maxOutputTokens = configuredTokenLimit(
    kind,
    sectionKey,
    kind === "BRAINSTORMER"
      ? policy.brainstormMaxOutputTokens
      : policy.evaluatorMaxOutputTokens,
  );
  const [minimumWords, maximumWords] =
    kind === "BRAINSTORMER"
      ? policy.suggestionWords
      : policy.explanationWords;
  return {
    maxOutputTokens,
    lengthInstruction:
      kind === "BRAINSTORMER"
        ? localizedWordLimitInstruction({
            language: outputLanguage,
            field: "suggestion",
            minimumWords,
            maximumWords,
          })
        : `${localizedWordLimitInstruction({
            language: outputLanguage,
            field: "explanation",
            minimumWords,
            maximumWords,
          })} Return no more than 6 actually violated criteria.`,
  };
}

export function retryOutputTokenLimit(baseLimit: number) {
  return Math.min(
    MAX_CONFIGURED_OUTPUT_TOKENS,
    Math.max(baseLimit + 512, Math.ceil(baseLimit * 1.5)),
  );
}

/**
 * Keep only the field-ready section artifact. Models occasionally prefix a
 * valid Persian answer with a short instruction such as
 * "پیام اصلی کمپین را ... نگه دارید:". That meta copy is not campaign data
 * and must never be persisted or shown as part of the answer.
 */
export function creativeSectionAnswer(value: string) {
  let answer = value.trim().replace(/^```(?:text|markdown)?\s*/i, "").replace(/```$/, "").trim();
  answer = answer.replace(/^(?:#{1,6}\s*)?(?:پاسخ|پیشنهاد|خروجی نهایی|پاسخ نهایی)\s*[:：]\s*/u, "");

  const colon = answer.search(/[:：]/u);
  if (colon > 0 && colon <= 180) {
    const prefix = answer.slice(0, colon);
    const looksLikeMetaInstruction =
      /(?:کنید|نمایید|دهید|دارید|نگه دارید|بنویسید|بسازید|تعریف کنید|شرح دهید|توضیح دهید)\s*$/u.test(prefix) &&
      /(?:پیام|کمپین|ایده|روایت|داستان|قلمرو|سلسله|خروجی|پاسخ)/u.test(prefix);
    if (looksLikeMetaInstruction) answer = answer.slice(colon + 1).trim();
  }

  return answer;
}
