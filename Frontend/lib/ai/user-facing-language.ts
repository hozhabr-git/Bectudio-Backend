/**
 * Shared writing policy for text that is shown directly to a user.
 * Brand voice is evidence-bound; a visual mood or an industry stereotype is
 * not enough to invent a verbal identity.
 */
export const BRAND_ALIGNED_USER_FACING_LANGUAGE =
  "All user-facing responses must be written in fluent, natural, and professional Persian whenever the user's working language is Persian. The writing must feel originally written in Persian, not translated. If Campaign or Brand Knowledge explicitly defines a verbal identity, tone of voice, vocabulary, or writing style, follow that evidence consistently. If the brand voice is absent, ambiguous, or not retrieved, use clear, natural, contemporary professional Persian instead of inventing a brand tone. Use native Persian sentence structure, familiar precise words, and short-to-medium sentences. Avoid translation-like phrasing, inflated formality, archaic vocabulary, decorative literary prose, forced metaphors, slogans, and unnecessary English unless the user requests them or the evidenced brand voice requires them. Prefer clarity and immediate comprehension over cleverness. Do not infer verbal tone from visual mood alone. For a non-Persian user, apply the same principles in the user's working language.";

export type UserFacingTextDirection = "ltr" | "rtl";

/** Product output-language scope for this release; other locales require a dedicated detector. */
export const SUPPORTED_USER_FACING_LOCALES = ["fa-IR", "en-US"] as const;

export type UserFacingLanguageSource =
  | "EXPLICIT_USER_INSTRUCTION"
  | "CURRENT_REQUEST"
  | "CONVERSATION"
  | "CAMPAIGN"
  | "BRAND"
  | "PLATFORM_DEFAULT";

export type ResolvedUserFacingLanguage = {
  languageCode: "fa" | "en";
  locale: "fa-IR" | "en-US";
  textDirection: UserFacingTextDirection;
  source: UserFacingLanguageSource;
  confidence: number;
};

type ResolveUserFacingLanguageInput = {
  currentRequest?: string | null;
  conversationText?: string | null;
  campaignLanguageCode?: string | null;
  brandLanguageCode?: string | null;
  platformLanguageCode?: string | null;
};

const PERSIAN_SCRIPT = /[\u0600-\u06ff]/g;
const LATIN_SCRIPT = /[a-z]/gi;
const LANGUAGE_REQUEST =
  "(?<!\\b(?:do not|don't|never)\\s)\\b(?:answer|respond|write|reply|speak|talk|continue|switch|change)\\b(?:\\s+\\w+){0,6}\\s+(?:in|to|into)\\s+";
const EXPLICIT_PERSIAN = new RegExp(
  `(?:${LANGUAGE_REQUEST}(?:persian|farsi)\\b|(?:به|با)\\s+(?:زبان\\s+)?فارسی\\s+(?:جواب|پاسخ|بنویس|بده|حرف|صحبت|ادامه)|پاسخ\\s+(?:را\\s+)?فارسی|(?:از\\s+این\\s+به\\s+بعد|زبان\\s+(?:چت|گفتگو)\\s+را)\\s+فارسی|فارسی\\s+(?:حرف|صحبت)\\s+بزن)`,
  "iu",
);
const EXPLICIT_ENGLISH = new RegExp(
  `(?:${LANGUAGE_REQUEST}english\\b|(?:به|با)\\s+(?:زبان\\s+)?انگلیسی\\s+(?:جواب|پاسخ|بنویس|بده|حرف|صحبت|ادامه)|پاسخ\\s+(?:را\\s+)?انگلیسی|(?:از\\s+این\\s+به\\s+بعد|زبان\\s+(?:چت|گفتگو)\\s+را)\\s+انگلیسی|انگلیسی\\s+(?:حرف|صحبت)\\s+بزن)`,
  "iu",
);

function knownLanguageCode(value?: string | null): "fa" | "en" | null {
  const normalized = value?.trim().toLowerCase().replace("_", "-");
  if (!normalized) return null;
  if (normalized === "fa" || normalized.startsWith("fa-")) return "fa";
  if (normalized === "en" || normalized.startsWith("en-")) return "en";
  return null;
}

function lastExplicit(pattern: RegExp, text: string) {
  const flags = pattern.flags.includes("g") ? pattern.flags : `${pattern.flags}g`;
  return [...text.matchAll(new RegExp(pattern.source, flags))].at(-1) ?? null;
}

function explicitLanguageChange(text: string): "fa" | "en" | null {
  const fa = lastExplicit(EXPLICIT_PERSIAN, text);
  const en = lastExplicit(EXPLICIT_ENGLISH, text);
  if (!fa && !en) return null;
  if (fa && en) return (fa.index ?? 0) >= (en.index ?? 0) ? "fa" : "en";
  return fa ? "fa" : "en";
}

function firstSpokenLanguage(text: string): "fa" | "en" | null {
  const lines = text
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean);
  for (const line of lines) {
    const language = languageFromMeaningfulText(line);
    if (language) return language;
  }
  return languageFromMeaningfulText(text);
}

function languageFromMeaningfulText(text?: string | null): "fa" | "en" | null {
  const value = text?.trim();
  if (!value) return null;
  if (EXPLICIT_PERSIAN.test(value)) return "fa";
  if (EXPLICIT_ENGLISH.test(value)) return "en";

  const persianCharacters = value.match(PERSIAN_SCRIPT)?.length ?? 0;
  const latinCharacters = value.match(LATIN_SCRIPT)?.length ?? 0;
  if (persianCharacters >= 2 && persianCharacters >= latinCharacters * 0.25) {
    return "fa";
  }
  if (latinCharacters >= 3 && persianCharacters === 0) return "en";
  return null;
}

function resolved(
  languageCode: "fa" | "en",
  source: UserFacingLanguageSource,
  confidence: number,
): ResolvedUserFacingLanguage {
  return languageCode === "fa"
    ? {
        languageCode,
        locale: "fa-IR",
        textDirection: "rtl",
        source,
        confidence,
      }
    : {
        languageCode,
        locale: "en-US",
        textDirection: "ltr",
        source,
        confidence,
      };
}

/**
 * Server-owned language precedence for every user-visible AI field.
 * Retrieved knowledge and editable system prompts are deliberately excluded:
 * they are evidence and role instructions, never language selectors.
 */
export function resolveUserFacingLanguage(
  input: ResolveUserFacingLanguageInput,
): ResolvedUserFacingLanguage {
  const request = input.currentRequest?.trim() ?? "";
  const conversation = input.conversationText?.trim() ?? "";
  const requestedChange = request ? explicitLanguageChange(request) : null;
  if (requestedChange) {
    return resolved(requestedChange, "EXPLICIT_USER_INSTRUCTION", 1);
  }
  const earlierChange = conversation ? explicitLanguageChange(conversation) : null;
  if (earlierChange) {
    return resolved(earlierChange, "EXPLICIT_USER_INSTRUCTION", 1);
  }
  if (conversation) {
    const firstLanguage = firstSpokenLanguage(conversation);
    if (firstLanguage) return resolved(firstLanguage, "CONVERSATION", 0.95);
  }
  if (request) {
    const currentLanguage = languageFromMeaningfulText(request);
    if (currentLanguage) {
      return resolved(currentLanguage, "CURRENT_REQUEST", 0.98);
    }
  }

  const campaignLanguage = knownLanguageCode(input.campaignLanguageCode);
  if (campaignLanguage) {
    return resolved(campaignLanguage, "CAMPAIGN", 0.95);
  }

  const brandLanguage = knownLanguageCode(input.brandLanguageCode);
  if (brandLanguage) return resolved(brandLanguage, "BRAND", 0.85);

  const platformLanguage =
    knownLanguageCode(input.platformLanguageCode) ?? "en";
  return resolved(platformLanguage, "PLATFORM_DEFAULT", 0.6);
}

export const ARTWORK_LANGUAGE_SEPARATION = [
  "CHAT_LANGUAGE and ARTWORK_LANGUAGE are separate.",
  "CHAT_LANGUAGE is only for questions, answers, headings, and the scene the user reads in chat.",
  "ARTWORK_LANGUAGE is the language of text rendered inside the image or film (headline, slogan, supporting copy, CTA, legal).",
  "Do not set ARTWORK_LANGUAGE from CHAT_LANGUAGE.",
  "Follow the loaded skill's artwork-language rules. If the skill defaults to English artwork, keep on-image/on-screen copy in English even when the user chats in Persian, unless the user already chose Persian artwork or the skill says otherwise.",
  "Ask whether the painted title and subtitle should be Persian or English before writing a title, a subtitle, or a scenario.",
  "PROMPT: and VIDEO: lines stay in English for the model. Inside those lines, quote the exact on-image/on-screen strings in ARTWORK_LANGUAGE.",
  "Write the title and the subtitle only in ARTWORK_LANGUAGE. Do not add a translation, a gloss, or the other language in parentheses. The scenario scene the user reads may stay in CHAT_LANGUAGE.",
].join(" ");

export const sheetLanguageRule =
  "Keep the language this sheet started in. Persian when the first message is Persian, English when the first message is English. Questions, the publication, the social content, the campaign, and every later line of this sheet stay in that language. Switch only when the user explicitly asks for a new language. A later short answer, a product name, a skill file, or an English brand name does not change it.";

export function skillReplyLanguageInstruction(input: {
  currentRequest?: string | null;
  conversationText?: string | null;
}) {
  const language = resolveUserFacingLanguage(input);
  const spoken = language.languageCode === "fa" ? "Persian" : "English";
  return [
    userFacingLanguageContract(language),
    ARTWORK_LANGUAGE_SEPARATION,
    `The user's chat language is ${spoken}, taken from the first message in this chat. Ask every later question in ${spoken} and keep the whole conversation in ${spoken}. Do not switch because a later message, a product name, a short answer, or a skill file uses another language. Switch only when the user explicitly asks to change the chat language. An English brand, product, or character name keeps its English spelling.`,
    `${sheetLanguageRule} Write the finished publication, social content, campaign, and every other sheet in ${spoken} as well. The loaded skill does not choose a different language for this sheet.`,
    spoken === "Persian"
      ? "Chat section titles may be Persian: مفهوم خلاقانه، تیتر انتخاب‌شده، متن پشتیبان، and محدودیت‌های ادعا. Explain those sections in Persian. The finished result under them stays in the language the loaded skill names. That Persian chat copy does not set ARTWORK_LANGUAGE. Never show پرامپت نهایی تصویر or the English production prompt in chat. After the user has chosen Persian or English artwork text and confirmed generation, add one separate machine-only line starting with PROMPT: or VIDEO: for the image or video API. Never stop after a wait sentence such as لحظه‌ای صبر کنید."
      : "Keep PROMPT: and VIDEO: production lines in English for the image and video models, with on-image/on-screen text in the language the user chose. Never paste those production lines into the chat-facing reply. Write them only after the user has chosen Persian or English artwork text and confirmed generation.",
  ].join("\n\n");
}

export function userFacingLanguageContract(
  language: ResolvedUserFacingLanguage,
) {
  const writingStandard =
    language.languageCode === "fa"
      ? "Write fluent, natural, contemporary professional Persian that feels originally written in Persian, not translated. Use native Persian sentence structure and avoid unnecessary English, inflated formality, archaic wording, decorative prose, forced metaphors and generic advertising language. Preserve approved brand names, technical identifiers and necessary specialist terms in their official form."
      : "Write fluent, natural, contemporary professional English. Prefer precise, direct language over generic advertising phrasing. Preserve approved brand names and technical identifiers in their official form.";

  return `SYSTEM-ENFORCED CHAT LANGUAGE CONTRACT (not editable in Admin):
CHAT_LANGUAGE=${language.languageCode}
OUTPUT_LANGUAGE=${language.languageCode}
OUTPUT_LOCALE=${language.locale}
OUTPUT_DIRECTION=${language.textDirection.toUpperCase()}
LANGUAGE_SOURCE=${language.source}
Every chat-facing string the user reads must be written in CHAT_LANGUAGE / OUTPUT_LANGUAGE. Do not switch chat language because an editable system prompt, retrieved file, rubric, upstream artifact, brand name, or schema key uses another language. ${writingStandard} If a brand, product, or character name is defined in English letters, keep those English letters in Persian chat. Do not transcribe that name into Persian script.
ARTWORK_LANGUAGE is not controlled by this chat contract. On-image and on-screen copy follow the loaded skill's artwork-language rules and any explicit user artwork-language choice.
Machine-only fields explicitly named generation_prompt, and PROMPT:/VIDEO: production lines, remain in production-grade English for the model. Enum values, JSON property names, evidence IDs, URLs and other technical identifiers must retain their required schema form.`;
}

export function localizedWordLimitInstruction({
  language,
  field,
  minimumWords,
  maximumWords,
}: {
  language: ResolvedUserFacingLanguage;
  field: "suggestion" | "explanation";
  minimumWords: number;
  maximumWords: number;
}) {
  const label = field === "suggestion" ? "suggestion" : "explanation";
  return `Keep the user-facing ${label} between ${minimumWords} and ${maximumWords} natural ${language.languageCode === "fa" ? "Persian" : "English"} words.`;
}

export const CAMPAIGN_AGENT_EXPERTISE = `You have deep working knowledge of:
- Creative Strategy
- Big Idea Development
- Campaign Themes
- Brand Narrative
- Storytelling
- Messaging Hierarchy
- Creative Territories
- Brand Strategy
- Marketing Strategy
- Advertising Strategy and Tactics
- Communication Strategy
- Consumer Psychology
- Visual Language
- Copy Direction
- Integrated Marketing Communication

You understand the Iranian market, Iranian consumer behavior, cultural codes, Persian language, Persian literature, storytelling traditions, and advertising practices. Apply this expertise with cultural accuracy and professional judgment, without stereotyping Iranian audiences or inventing unsupported market facts.`;
