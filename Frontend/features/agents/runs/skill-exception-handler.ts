import "server-only";

import fs from "node:fs";
import path from "node:path";

import {
  referenceImageLegend,
  skillReferenceFidelity,
} from "@/features/agents/runs/chat-attachment";
import {
  avoidedWordingRule,
  stripRegulatoryReviewMark,
} from "@/features/agents/runs/forbidden-artwork-text";
import { productPhotoLock } from "@/features/agents/runs/product-photo-lock";
import {
  configuredImageQuality,
  configuredImageResolution,
  type ImageQualityId,
  type RequestedImageFormat,
} from "@/features/agents/runs/image-format";
import { higgsfieldImageReferenceLimit } from "@/lib/image/higgsfield";
import { openRouterImageReferenceLimit } from "@/lib/image/openrouter";
import { logServerInfo } from "@/lib/logging/server";
import {
  generateImage,
  type GenerateImageResult,
  type ImageInputReference,
} from "@/lib/openrouter/image";
import {
  isOpenRouterImageModel,
  OPENROUTER_SEEDREAM_IMAGE_MODEL,
  type ImageAspectRatioId,
  type ImageModelId,
  type ImageResolutionId,
  type VideoQualityId,
} from "@/lib/openrouter/models";

/** One API call in a brand's multi-step image sequence. */
export type SkillExceptionApiCall =
  | {
      api: "image.generate";
      model: ImageModelId;
    }
  | {
      api: "image.colorize";
      model: ImageModelId;
    }
  | {
      api: "image.text";
    };

/** Brand-named prompt exception: extra instructions for each API in the sequence. */
export type SkillPromptException = {
  brand: string;
  prompt: {
    generate: string;
    colorize: string;
    text: string;
  };
  sequence: readonly SkillExceptionApiCall[];
  emphasizeCopy?: (text: string, userText?: string) => string;
  packReferences?: <T extends { id?: string; role?: string }>(
    references: T[],
    scenePrompt: string,
    limit: number,
    lead?: T[],
  ) => T[];
};

/**
 * Multi-level image API sequences that replace a single generate call.
 * Keyed by brand name.
 */
/** Memowell, Strowell, and Genuwell are small packs that fit in one hand. */
export const kondorProductScale =
  "Kondor product scale: Memowell, Strowell, and Genuwell are small packs. Paint each one smaller than the supplied product photos, at a normal size a person can hold easily in one hand. The product photos are close to the camera and look larger than the real pack. Do not copy that large crop.";

/** Repeat the handheld size for Memowell, Strowell, and Genuwell. */
export function kondorScaleCheck(sizeIds: string[] = [], scene = "") {
  const samples = sizeIds.filter((id) => id && !/ruler/i.test(id));
  const named = (samples.length > 0 ? samples : sizeIds.filter(Boolean))
    .map((id) => `@${id}`)
    .join(", ");
  const which = named
    ? `The product photos ${named} are close to the camera and look larger than the real pack.`
    : "The product photos are close to the camera and look larger than the real pack.";
  const packs = kondorNamedPackLabels(scene);
  const packLine =
    packs.length > 0
      ? `Paint and mention only ${packs.join(", ")}.`
      : "Paint Memowell, Strowell, and Genuwell only when this request names that pack.";
  return `Kondor size check: ${which} ${packLine} Paint each named pack smaller, at a normal size a person can hold easily in one hand. Do not copy the large crop.`;
}

/** Title and description are painted only when the scenario includes them. */
export const kondorPanelText =
  "Kondor panel text: paint a title and a description only when the scenario includes them. If the user does not need a title or a description, leave both out of the scenario and do not paint them. Do not invent a title or a description. When they are present, paint them inside the panel curve, the description directly under the title, in the chosen artwork language only. Do not paint a translation or the other language. Match the letter color, weight, style, and size to the supplied type-and-logo-scale reference. Do not enlarge or shrink them away from that reference. Do not force bold. If that reference is light, paint light letters at that size. English letters use Prompt. Persian letters use Dubai. The weight and the size come from the reference, not from a heavier style. Do not add a drop shadow behind the letters or behind the panel. Do not underline them. Asterisks in the chat scenario are emphasis for the user. Paint the words, not the asterisks.";

/** The language chosen for the image is not the chat language. */
export function kondorArtworkLanguageRule(language: "fa" | "en") {
  if (language === "en") {
    return "ARTWORK_LANGUAGE is English. CHAT_LANGUAGE does not choose the letters on this image. Paint the English title and the English description only when the scenario includes them. Do not paint the Persian chat scenario or any Persian word. Use Prompt at the weight and size of the type-and-logo-scale reference. Do not force bold. Do not use Dubai.";
  }
  return "ARTWORK_LANGUAGE is Persian. CHAT_LANGUAGE does not choose the letters on this image. Paint the Persian title and the Persian description only when the scenario includes them. Do not paint English sentences from the chat. Use Dubai at the weight and size of the type-and-logo-scale reference. Do not force bold. Do not use Prompt for the panel text.";
}

export type KondorVideoLanguage = "fa" | "en" | "ar";

const KONDOR_PACKS = [
  { key: "memowell", label: "Memowell", pattern: /memowell|مموول|ممول/iu },
  { key: "strowell", label: "Strowell", pattern: /strowell|استروول|استرول/iu },
  { key: "genuwell", label: "Genuwell", pattern: /genuwell|جنوول|جنول/iu },
] as const;

const KONDOR_LANGUAGE_NAME: Record<KondorVideoLanguage, string> = {
  fa: "Persian",
  en: "English",
  ar: "Arabic",
};

const KONDOR_DOCTOR_MENTION_SOURCE =
  "خانم[\\s\\u200c-]*دکتر|خانم[\\s\\u200c-]*دکت|@dr\\b|female doctor";
const KONDOR_DOCTOR_MENTION = new RegExp(KONDOR_DOCTOR_MENTION_SOURCE, "giu");
const KONDOR_DOCTOR_REJECTION_BEFORE =
  /(?:بدون|بی|نه|نیست|نمی‌?خوام|نمی\s*خوام|نمی‌?خواهم|لازم نیست|حذف|without|no|not|don'?t|do not)(?:[\s\u200c،,]+(?:\S+)){0,4}[\s\u200c،,]*$/iu;
const KONDOR_DOCTOR_REJECTION_AFTER =
  /^[\s\u200c،,]*(?:را[\s\u200c]+)?(?:نباشد|نباشه|نخواهم|نمی‌?خوام|نمی\s*خوام|لازم نیست|حذف(?:\s+(?:کن|شود))?)/u;

function kondorDoctorMentionRejected(text: string, index: number, length: number) {
  const before = text.slice(Math.max(0, index - 48), index);
  const clause = before.split(/[.!?؟\n؛;]/u).at(-1) ?? before;
  const earlierMention = new RegExp(KONDOR_DOCTOR_MENTION_SOURCE, "iu");
  const earlier = earlierMention.exec(clause);
  const tail = earlier ? clause.slice(earlier.index + earlier[0].length) : clause;
  const after = text.slice(index + length, index + length + 24);
  return (
    KONDOR_DOCTOR_REJECTION_BEFORE.test(tail) ||
    KONDOR_DOCTOR_REJECTION_AFTER.test(after)
  );
}

/** خانم دکتر is included only when the user asks for her. بدون خانم دکتر is a refusal. */
export function kondorRequestsDoctor(text: string) {
  let requested = false;
  for (const match of text.matchAll(KONDOR_DOCTOR_MENTION)) {
    const index = match.index ?? 0;
    requested = !kondorDoctorMentionRejected(text, index, match[0].length);
  }
  return requested;
}

export function kondorNamedPacks(text: string) {
  return KONDOR_PACKS.filter((pack) => pack.pattern.test(text)).map((pack) => pack.key);
}

function kondorNamedPackLabels(text: string) {
  return KONDOR_PACKS.filter((pack) => pack.pattern.test(text)).map((pack) => pack.label);
}

function kondorChatIsPersian(messages: string[]) {
  return messages.some(
    (message) => /[\u0600-\u06FF]/.test(message) && !kondorLanguageChoiceOnly(message),
  );
}

function kondorLanguageInMessage(text: string): KondorVideoLanguage | null {
  const marks: Array<{ language: KondorVideoLanguage; index: number }> = [];
  const take = (language: KondorVideoLanguage, pattern: RegExp) => {
    const found = [...text.matchAll(pattern)].at(-1);
    if (found) marks.push({ language, index: found.index ?? 0 });
  };
  take("fa", /(?:^|[^\p{L}\p{N}])(?:فارسی|persian|farsi)(?![\p{L}\p{N}])/giu);
  take("en", /(?:^|[^\p{L}\p{N}])(?:انگلیسی|english)(?![\p{L}\p{N}])/giu);
  take("ar", /(?:^|[^\p{L}\p{N}])(?:عربی|عربي|arabic)(?![\p{L}\p{N}])/giu);
  marks.sort((left, right) => left.index - right.index);
  return marks.at(-1)?.language ?? null;
}

function kondorMessageConfirms(text: string) {
  const value = text.trim();
  if (!value || value.length > 160) return false;
  if (/^(?:نه|no)(?:\s|$|[،,.!])|تغییر|change/i.test(value)) return false;
  return /تأیید|تایید|موافقم|approve|approved|confirm|confirmed|این سناریو مورد تأیید/i.test(
    value,
  );
}

function kondorLanguageChoiceOnly(text: string) {
  const stripped = text
    .replace(/فارسی|persian|farsi|انگلیسی|english|عربی|عربي|arabic/giu, "")
    .replace(/[^\p{L}\p{N}]+/gu, "");
  return stripped.length === 0;
}

export type KondorSubtitleChoice = KondorVideoLanguage | "none";

function kondorDeclinesSubtitles(text: string) {
  return /(?:بدون|بی)[\s\u200c]*زیرنویس|زیرنویس(?:[\s\u200c]+(?:را|رو))?[\s\u200c]*(?:لازم نیست|نمی\s*خوام|نمی‌خوام|نمی\s*خواهم|نمی‌خواهم)|(?:no|without|none)(?:\s+burned-in)?\s+subtitles?/iu.test(
    text,
  );
}

function kondorExplicitSubtitle(text: string): KondorVideoLanguage | null {
  let language: KondorVideoLanguage | null = null;
  for (const part of text.match(/((?:زیرنویس|subtitles?).{0,40})/giu) ?? []) {
    const chosen = kondorLanguageInMessage(part);
    if (chosen) language = chosen;
  }
  return language;
}

function kondorSpokenLanguage(text: string): KondorVideoLanguage | null {
  return kondorLanguageInMessage(text.replace(/(?:زیرنویس|subtitles?).{0,40}/giu, " "));
}

export function kondorVideoReadiness(messages: string[]) {
  let artwork: KondorVideoLanguage | null = null;
  let language: KondorVideoLanguage | null = null;
  let subtitles: KondorSubtitleChoice | null = null;
  let confirmed = false;
  for (const message of messages) {
    const hadArtwork = Boolean(artwork);
    const hadLanguage = Boolean(language);
    const spoken = kondorSpokenLanguage(message);
    const explicit = kondorExplicitSubtitle(message);
    const declined = kondorDeclinesSubtitles(message);
    const subtitleOnly = /زیرنویس|subtitle/iu.test(message) && !spoken;
    if (!hadArtwork && spoken && !subtitleOnly && !explicit) artwork = spoken;
    else if (hadArtwork && !hadLanguage && spoken && !subtitleOnly) language = spoken;
    if (declined) subtitles = "none";
    else if (explicit) subtitles = explicit;
    else if (hadLanguage && spoken && kondorLanguageChoiceOnly(message)) subtitles = spoken;
    if (
      artwork &&
      language &&
      subtitles &&
      kondorMessageConfirms(message) &&
      !kondorLanguageChoiceOnly(message)
    ) {
      confirmed = true;
    }
  }
  return { artwork, language, subtitles, confirmed };
}

export function kondorOnScreenTextQuestion(persian: boolean) {
  return persian
    ? "متن روی تصویر در ویدیو (عنوان و زیرعنوان) به فارسی نوشته شود، به انگلیسی، یا به عربی؟\nOPTIONS: فارسی | انگلیسی | عربی"
    : "Should the title and subtitle on the video be Persian, English, or Arabic?\nOPTIONS: Persian | English | Arabic";
}

/** The title question must offer Arabic. A Persian-or-English-only version is replaced. */
export function kondorRewriteVideoReply(answer: string) {
  const asksLanguage =
    /متن روی|عنوان و زیرعنوان|title and subtitle/i.test(answer) &&
    /فارسی|persian/i.test(answer) &&
    /انگلیسی|english/i.test(answer) &&
    !/عربی|عربي|arabic/i.test(answer) &&
    /[?؟]/.test(answer);
  if (!asksLanguage) return answer;
  return kondorOnScreenTextQuestion(/[\u0600-\u06FF]/.test(answer));
}

export const kondorVideoChatRule = [
  "For the words painted on this video, ask whether the title and subtitle should be Persian, English, or Arabic.",
  "Name all three choices. Do not ask a Persian-or-English-only question.",
  "Use this question in a Persian chat: متن روی تصویر در ویدیو (عنوان و زیرعنوان) به فارسی نوشته شود، به انگلیسی، یا به عربی؟ OPTIONS: فارسی | انگلیسی | عربی.",
  "When the user chooses Arabic, write that title and subtitle in Arabic and use an Arabic font, Noto Naskh Arabic.",
  "Do not use Prompt, Dubai, or a Latin font for Arabic letters.",
  "Persian title letters use Dubai. English title letters use Prompt.",
].join(" ");

export function kondorVideoLanguageQuestion(messages: string[]) {
  const { artwork, language, subtitles } = kondorVideoReadiness(messages);
  const persian = kondorChatIsPersian(messages);
  if (!artwork) return kondorOnScreenTextQuestion(persian);
  if (!language) {
    return persian
      ? "گفتار و پرسش‌های داخل ویدیو فارسی باشد، انگلیسی، یا عربی؟\nOPTIONS: فارسی | انگلیسی | عربی"
      : "Should the video speak and ask its questions in Persian, English, or Arabic?\nOPTIONS: Persian | English | Arabic";
  }
  if (!subtitles) {
    return persian
      ? "هنگام حرف زدن در ویدیو زیرنویس لازم است؟ فارسی، انگلیسی، عربی، یا بدون زیرنویس؟\nOPTIONS: فارسی | انگلیسی | عربی | بدون زیرنویس"
      : "During the talking, which subtitles should the video show? Persian, English, Arabic, or none?\nOPTIONS: Persian | English | Arabic | No subtitles";
  }
  return null;
}

function kondorLanguageLabel(language: KondorVideoLanguage, persian: boolean) {
  if (!persian) return KONDOR_LANGUAGE_NAME[language];
  if (language === "fa") return "فارسی";
  if (language === "ar") return "عربی";
  return "انگلیسی";
}

/** Kondor video waits for a spoken language, then the subtitle for the talking, then a confirmation. */
export function kondorVideoHoldQuestion(messages: string[]) {
  const { language, subtitles, confirmed } = kondorVideoReadiness(messages);
  const question = kondorVideoLanguageQuestion(messages);
  if (!language || !subtitles || question) return question;
  if (confirmed) return null;
  const persian = kondorChatIsPersian(messages);
  const spoken = kondorLanguageLabel(language, persian);
  const caption =
    subtitles === "none"
      ? persian
        ? "بدون زیرنویس"
        : "no subtitles"
      : persian
        ? `زیرنویس ${kondorLanguageLabel(subtitles, true)}`
        : `${kondorLanguageLabel(subtitles, false)} subtitles`;
  return persian
    ? `تولید ویدیو با گفتار و پرسش ${spoken} و ${caption} هنگام حرف زدن را تأیید می‌کنید؟\nOPTIONS: تأیید | نه، تغییر بده`
    : `Confirm this video with ${spoken} speech and questions, and ${caption} during the talking?\nOPTIONS: Approve | No, change it`;
}

export function kondorVideoDurationSeconds(
  userText: string,
  fallback: number,
  max: number,
) {
  const normalized = userText.replace(/[۰-۹]/g, (digit) =>
    String("۰۱۲۳۴۵۶۷۸۹".indexOf(digit)),
  );
  let seconds: number | null = null;
  for (const match of normalized.matchAll(
    /(\d+)\s*(ثانیه|دقیقه|seconds?|secs?|minutes?|mins?)/giu,
  )) {
    const amount = Number(match[1]);
    if (!Number.isFinite(amount) || amount <= 0) continue;
    const unit = match[2].toLowerCase();
    seconds = /دقیقه|minute|min/.test(unit) ? amount * 60 : amount;
  }
  const chosen = seconds ?? fallback;
  return Math.min(Math.max(1, Math.round(chosen)), Math.max(1, max));
}

export function kondorSubjectRule(text: string) {
  const packs = kondorNamedPackLabels(text);
  const doctor = kondorRequestsDoctor(text);
  const packLine =
    packs.length > 0
      ? `Mention and show only these products: ${packs.join(", ")}. Do not mention, show, or compare any other pack.`
      : "Do not mention Memowell, Strowell, or Genuwell unless this request names that pack.";
  const doctorLine = doctor
    ? "The user asked for خانم دکتر. Include @dr from assets/characters/dr.png and keep that person."
    : "The user did not ask for خانم دکتر. Do not include her, do not tag @dr, and do not use assets/characters/dr.png.";
  return `Kondor subjects: ${packLine} ${doctorLine} Mention only the products and characters this request names.`;
}

export function kondorLimitReferences<T extends { id?: string; role?: string }>(
  references: T[],
  text: string,
) {
  const packs = kondorNamedPacks(text);
  const doctor = kondorRequestsDoctor(text);
  return references.filter((item) => {
    const id = (item.id ?? "").toLowerCase();
    if (id === "dr" || (item.role === "character" && id === "dr")) return doctor;
    if (item.role === "product" && packs.length > 0) {
      if (!id) return true;
      return packs.some((pack) => id.includes(pack));
    }
    return true;
  });
}

function withoutGenericArtworkLanguage(prompt: string) {
  return prompt
    .replace(
      /\n?All on-image and on-screen text must be Persian\. Do not use English artwork text\./g,
      "",
    )
    .replace(
      /\n?All on-image and on-screen text must be English\. Do not use Persian artwork text\./g,
      "",
    )
    .trim();
}

function stripUnrequestedKondorCast(prompt: string, userText: string) {
  let next = prompt;
  if (!kondorRequestsDoctor(userText)) {
    next = next
      .replace(/@[Dd]r\b/g, "")
      .replace(/\bDr\b/g, "")
      .replace(/خانم[\s\u200c-]*دکتر/g, "")
      .replace(/assets\/characters\/dr\.png/gi, "");
  }
  const named = kondorNamedPacks(userText);
  if (named.length > 0) {
    for (const pack of KONDOR_PACKS) {
      if (named.includes(pack.key)) continue;
      next = next.replace(new RegExp(`@?${pack.label}`, "gi"), "");
    }
  }
  return next.replace(/[ \t]{2,}/g, " ").replace(/\n{3,}/g, "\n\n").trim();
}

export function kondorPrepareVideo({
  prompt,
  userText,
  messages,
  durationSeconds,
  quality,
  maxDuration,
}: {
  prompt: string;
  userText: string;
  messages: string[];
  durationSeconds: number;
  quality: VideoQualityId;
  maxDuration: number;
}) {
  const duration = kondorVideoDurationSeconds(userText, durationSeconds, maxDuration);
  const { artwork, language, subtitles } = kondorVideoReadiness(messages);
  const artworkLine =
    artwork === "ar"
      ? "Kondor on-screen text: the title and subtitle painted on the video are Arabic. Use an Arabic font, Noto Naskh Arabic. Do not use Prompt, Dubai, or a Latin font for those Arabic letters."
      : artwork === "fa"
        ? "Kondor on-screen text: the title and subtitle painted on the video are Persian. Use Dubai. Do not use Prompt or an Arabic font for those letters."
        : artwork === "en"
          ? "Kondor on-screen text: the title and subtitle painted on the video are English. Use Prompt. Do not use Dubai or an Arabic font for those letters."
          : "";
  const spoken = language
    ? `Kondor video language: spoken dialogue and questions asked in the film are ${KONDOR_LANGUAGE_NAME[language]} only. Do not speak or ask in another language.`
    : "";
  const caption =
    subtitles === "none"
      ? "Kondor video subtitles: do not burn in subtitles during the talking."
      : subtitles
        ? `Kondor video subtitles: while people are talking, burn in ${KONDOR_LANGUAGE_NAME[subtitles]} subtitles only. Do not subtitle in another language.`
        : "";
  const brief = [
    stripUnrequestedKondorCast(withoutGenericArtworkLanguage(prompt), userText),
    duration === 5
      ? "Kondor video duration: 5 seconds."
      : `Kondor video duration: ${duration} seconds. Generate the full ${duration} seconds. Do not shorten this film to 5 seconds.`,
    `Kondor video quality: ${quality}. Render at this quality. Do not switch to another resolution.`,
    artworkLine,
    spoken,
    caption,
    kondorSubjectRule(userText),
  ]
    .filter(Boolean)
    .join("\n");
  return { prompt: brief, durationSeconds: duration, quality };
}

function plainCopy(value: string) {
  return value.replace(/\*\*/g, "").trim();
}

function withoutLanguageGloss(value: string) {
  return plainCopy(value)
    .replace(/[（(]\s*مفهوم\s+فارسی\s*:[^)）]*[)）]/g, "")
    .replace(/[（(]\s*(?:Persian|English|فارسی|انگلیسی)[^)）]*[)）]/gi, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}

const ARTWORK_COPY_LINE = /^\s*(?:عنوان|توضیحات|title|description)\s*[:：]/i;

/** The user asked for a scene without a painted title or description. */
export function userSkipsArtworkCopy(text: string) {
  return /(?:بدون|بی)[\s\u200c]*(?:عنوان|تیتر|توضیح|متن)|(?:عنوان|تیتر|توضیحات).{0,40}(?:لازم نیست|نیازی نیست|نمی\s*خوام|نمی‌خوام|نمی\s*خواهم|نمی‌خواهم)|(?:لازم نیست|نیازی نیست|نمی\s*خوام|نمی‌خوام).{0,40}(?:عنوان|تیتر|توضیح)|(?:no|without|skip)\s+(?:a\s+|the\s+)?(?:title|subtitle|description|headline)|don'?t\s+(?:need|want)\s+(?:a\s+|the\s+)?(?:title|subtitle|description|headline)|(?:title|subtitle|description)\s+(?:is\s+)?not\s+needed/iu.test(
    text,
  );
}

function omitArtworkCopy(text: string) {
  return text
    .split("\n")
    .filter((line) => !ARTWORK_COPY_LINE.test(line))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Put the image title and description inside the scenario when the user wants them. */
export function emphasizeKondorScenarioCopy(text: string, userText = "") {
  const lines = text.split("\n");
  let title = "";
  let description = "";
  let scenarioIndex = -1;
  let scenarioLabel = "";
  let scenarioBody = "";
  const drop = new Set<number>();
  lines.forEach((line, index) => {
    const titleMatch = line.match(/^\s*(?:عنوان|title)\s*[:：]\s*(.+)$/i);
    const descriptionMatch = line.match(/^\s*(?:توضیحات|description)\s*[:：]\s*(.+)$/i);
    const scenarioMatch = line.match(/^(\s*)(سناریو|scenario)\s*[:：]\s*(.*)$/i);
    if (titleMatch) {
      title = withoutLanguageGloss(titleMatch[1]);
      drop.add(index);
    } else if (descriptionMatch) {
      description = withoutLanguageGloss(descriptionMatch[1]);
      drop.add(index);
    } else if (scenarioMatch && scenarioIndex < 0) {
      scenarioIndex = index;
      scenarioLabel = scenarioMatch[2];
      scenarioBody = plainCopy(scenarioMatch[3]);
    }
  });
  if (userSkipsArtworkCopy(`${userText}\n${text}`)) return omitArtworkCopy(text);
  if (!title && !description) return text;
  const lead = [title, description]
    .filter((line) => line && !scenarioBody.includes(line))
    .map((line) => `**${line}**`);
  const body = [...lead, scenarioBody].filter(Boolean).join("\n");
  const label =
    scenarioLabel || (/[\u0600-\u06FF]/.test(`${title} ${description}`) ? "سناریو" : "Scenario");
  const scene = `${label}:\n${body}`;
  if (scenarioIndex >= 0) {
    return lines
      .flatMap((line, index) => {
        if (drop.has(index)) return [];
        if (index === scenarioIndex) return [scene];
        return [line];
      })
      .join("\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
  }
  const kept = lines.filter((_, index) => !drop.has(index));
  const ask = kept.findIndex((line) => /مورد تأیید شماست|look right/i.test(line));
  const block = ["", scene, ""];
  if (ask >= 0) kept.splice(ask, 0, ...block);
  else kept.push(...block);
  return kept.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

/** The Kondor logo is the default mark. Product logos stay off unless requested. */
export const kondorLogoRule =
  "Kondor logo: paste the supplied Kondor logo file once. Do not draw, invent, or restyle a logo. Do not show a separate product logo unless the user asked for that product's logo. Showing the product is not a request for its logo. A file name in the prompt is not a request for that logo. Keep the printing that is already on the product photograph.";

export const skillExceptionHandler = {
  name: "skill-exception-handler",
  exceptions: {
    kondor: {
      brand: "kondor",
      prompt: {
        generate:
          `Kondor scene pass on OpenRouter Seedream. Build the composition and the people around the products. ${productPhotoLock} ${avoidedWordingRule} ${kondorProductScale} ${kondorLogoRule} ${kondorPanelText} Leave a calm area for the panel shown in the reference images. Carry a title and a description through to the color pass only when the scenario includes them.`,
        colorize:
          `Kondor color pass on OpenRouter GPT Image 2.6. Colorize the supplied Seedream picture. ${productPhotoLock} ${avoidedWordingRule} ${kondorProductScale} ${kondorLogoRule} Keep the same composition, subjects, and framing, including the slightly wider and smaller product scale. Apply the Kondor color and light around the products, not on the product photograph. Paint one colourless, softly frosted, transparent panel that follows the panel shape in the supplied reference images. ${kondorPanelText} When the scenario includes a title and a description, paint them during this generation. Do not leave that copy for a later overlay. Do not invent a title or a description.`,
        text: "When the scenario includes a title and a description, paint them inside the panel curve. Match the letter weight, style, and size to the type reference. Do not force bold. Paint them in the chosen artwork language only. Do not write on the picture after generation. English text in Prompt. Persian text in Dubai.",
      },
      sequence: [
        {
          api: "image.generate",
          model: OPENROUTER_SEEDREAM_IMAGE_MODEL,
        },
        {
          api: "image.colorize",
          model: "gpt_image_2_6",
        },
      ],
      emphasizeCopy: emphasizeKondorScenarioCopy,
      packReferences: packKondorReferences,
    },
  } satisfies Record<string, SkillPromptException>,
} as const;

export type SkillExceptionHandlerName = typeof skillExceptionHandler.name;

/** The publication panel curve. Image-generator and publication posters use this same silhouette. */
export const publicationCurveAppearance =
  "Panel curve for this image: follow the publication panel appearance. Use the supplied panel-curve reference as the exact silhouette, orientation, and proportions. Scale it only so it fits the reserved empty area. Do not turn it, mirror it, stretch it, or redraw the curve, and do not replace it with a rectangle, rounded box, pill, circle, or bubble.";

/** Panel shape and letter style come from the supplied reference images. */
export function kondorCurvePlacement() {
  return [
    "Paint one colourless, softly frosted panel in the style of the supplied canonical panel.",
    "The panel is flat. It is a flat frosted halo, and it is transparent.",
    "Do not paint a bold panel, a thick edge, a raised rim, or a 3D border.",
    "The panel itself stays flat.",
    "Do not paint clear glass, a glossy rim, a specular highlight, or a glass bubble.",
    "Do not take the panel shape from a product label curve.",
    "If the scenario calls the panel clear glass or shaped like a label, ignore that and use the panel in the supplied images.",
    "Panel shape comes from the supplied panel images.",
    "Match the silhouette, orientation, and proportions of the supplied panel-shape reference.",
    "Keep the frosted material of the canonical panel.",
    "Scale the panel only so the copy fits inside it.",
    "Do not turn it, mirror it, or invent a new curve.",
    "Keep every text line fully inside the panel.",
    "Keep the Kondor logo inside the frosted panel.",
    "Match the letter weight, style, and size to the supplied type-and-logo-scale reference.",
    "Do not force bold. If that reference is light, paint light letters at that size.",
    "English letters use Prompt and Persian letters use Dubai, at the weight shown in that reference.",
    "Paint only the chosen artwork language.",
    "Do not replace the panel with a rectangle, rounded box, pill, circle, or bubble.",
    "The panel appearance comes from the supplied canonical panel: colourless, translucent, and soft.",
    "Do not paint a solid shape, a bold silhouette, or a drop shadow.",
    skillReferenceFidelity,
  ].join(" ");
}

/** An edit keeps the type already in the picture. A new image still follows the skill references. */
export const kondorEditTypeLock = [
  "Edit the supplied current image.",
  "Do not write a new scenario. The user's message is the only change.",
  "Keep the exact title and description already painted in that image unless the user asked for new text, a new description, or another wording change.",
  "If the user names products, show those products and place them where the user described. Do not keep a different product.",
  "Keep the letter size, letter weight, letter style, and letter color already in that image unless the request changes them.",
  "Keep the panel shape, material, and placement already in that image unless the request changes them.",
  "Do not add a Kondor logo unless the user asked for the Kondor logo.",
  "Do not add a product logo unless the user asked for that product logo.",
  "If that image has no Kondor logo, do not add one.",
].join(" ");

/** The chat scenario does not choose the Kondor panel. The canonical panel does. */
export function kondorScenePrompt(scene: string, options?: { editing?: boolean }) {
  const editing = options?.editing === true || /Edit the attached current image/i.test(scene);
  const withoutLocks = stripRegulatoryReviewMark(scene)
    .replace(
      /Place the promotional copy inside the translucent organic text-panel halo[\s\S]*?Do not omit the panel halo behind the text\.?/g,
      "",
    )
    .replace(
      /Panel curve:[\s\S]*?Do not turn it, mirror it, or redraw the curve, and do not replace it with a rectangle, rounded box, pill, circle, or bubble\./g,
      "",
    )
    .replace(
      /Product size samples:[\s\S]*?from a product size sample\./g,
      "",
    );
  return withoutLocks
    .split("\n")
    .map((line) =>
      line
        .split(/(?<=[.!?؟])\s+/)
        .filter((sentence) => {
          if (
            /6\.6\s*%|71\s*px|10\s*[–-]\s*13\s*%|extra\s*bold|extrabold/i.test(sentence) ||
            (/headline/i.test(sentence) &&
              /bold|heavy|large|% of the frame|frame height/i.test(sentence))
          ) {
            return false;
          }
          if (
            editing &&
            /type-and-logo|canonical panel|exact brand marks|Kondor logo:|Match the supplied reference images accurately|Match the letter (?:color|weight|style|size)|Keep the Kondor logo/i.test(
              sentence,
            )
          ) {
            return false;
          }
          if (!/پنل|panel/i.test(sentence)) return true;
          return !/شفاف|transparent|clear glass|منحنی|برچسب|label curve|label shape|exact silhouette|exact curved/i.test(
            sentence,
          );
        })
        .join(" "),
    )
    .join("\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

const FONT_FILE = /\.(?:ttf|otf|woff2?)$/i;

/** Prompt for English and Dubai for Persian, from the Kondor skill font folders. */
export function kondorSkillFont(lines: string[]): Buffer | null {
  const persian = lines.some((line) => /[\u0600-\u06FF]/.test(line));
  const family = persian ? "dubai" : "prompt";
  const fontsDir = path.join(
    process.cwd(),
    "vip-skills/skills/kondors/kondor-knowledge/assets/fonts",
    family,
  );
  if (!fs.existsSync(fontsDir)) return null;
  const files = fs
    .readdirSync(fontsDir)
    .filter((name) => FONT_FILE.test(name))
    .map((name) => path.join(fontsDir, name));
  const chosen = files.find((file) => /bold/i.test(file)) ?? files[0];
  if (!chosen) return null;
  return fs.readFileSync(chosen);
}

/** Kondor edits use the same two calls as a new image: Seedream, then GPT Image 2.6. */
export function editOnlyException(
  exception: SkillPromptException,
): SkillPromptException {
  if (exception.brand !== "kondor") {
    const generate = exception.sequence.find((step) => step.api === "image.generate");
    return {
      ...exception,
      sequence: generate ? [generate] : exception.sequence,
    };
  }
  const scale =
    "Paint Memowell, Strowell, and Genuwell smaller, at a normal size a person can hold easily in one hand. Do not copy the large size in the product photos.";
  return {
    ...exception,
    prompt: {
      ...exception.prompt,
      generate: `Kondor edit on OpenRouter Seedream. Edit the supplied current image as asked. Keep this image's frame size. ${kondorEditTypeLock} ${kondorProductScale} ${scale} Keep the products and the text panel unless the user asked to change them. ${productPhotoLock} ${avoidedWordingRule}`,
      colorize: `Kondor edit color pass on OpenRouter GPT Image 2.6. Colorize the supplied Seedream edit. Keep the same composition, subjects, and framing. ${kondorEditTypeLock} ${kondorProductScale} ${scale} Apply the Kondor color and light around the products, not on the product photograph. Do not add a Kondor logo or a product logo unless the user asked for that logo. ${productPhotoLock} ${avoidedWordingRule}`,
    },
  };
}

export function skillExceptionGenerateModel(
  exception: SkillPromptException,
): ImageModelId {
  const step = exception.sequence.find((item) => item.api === "image.generate");
  if (step?.api !== "image.generate") {
    throw new Error("Skill exception is missing an image.generate call.");
  }
  return step.model;
}

export function skillExceptionFor({
  brandName = "",
  vipSkillKey = "",
}: {
  brandName?: string;
  vipSkillKey?: string | null;
}): SkillPromptException | null {
  const haystack = `${brandName} ${vipSkillKey ?? ""}`.toLowerCase();
  for (const exception of Object.values(skillExceptionHandler.exceptions)) {
    if (haystack.includes(exception.brand)) return exception;
  }
  return null;
}

export type SkillVideoPreparation = {
  prompt: string;
  durationSeconds: number;
  quality: VideoQualityId;
};

/** Brand video behavior that replaces the shared video skill. Null means no exception. */
export type SkillVideoException = {
  hidesDurationChoice: boolean;
  chatRule?: string;
  rewriteReply?(answer: string): string;
  languageQuestion(messages: string[]): string | null;
  holdQuestion(messages: string[]): string | null;
  languageChosen(messages: string[]): boolean;
  limitReferences<T extends { id?: string; role?: string }>(
    references: T[],
    text: string,
  ): T[];
  prepare(input: {
    prompt: string;
    userText: string;
    messages: string[];
    durationSeconds: number;
    quality: VideoQualityId;
    maxDuration: number;
  }): SkillVideoPreparation;
};

const skillVideoExceptions: Record<string, SkillVideoException> = {
  kondor: {
    hidesDurationChoice: true,
    chatRule: kondorVideoChatRule,
    rewriteReply: kondorRewriteVideoReply,
    languageQuestion: kondorVideoLanguageQuestion,
    holdQuestion: kondorVideoHoldQuestion,
    languageChosen: (messages) => {
      const { artwork, language, subtitles } = kondorVideoReadiness(messages);
      return Boolean(artwork && language && subtitles);
    },
    limitReferences: kondorLimitReferences,
    prepare: kondorPrepareVideo,
  },
};

export function skillVideoExceptionFor({
  brandName = "",
  vipSkillKey = "",
}: {
  brandName?: string;
  vipSkillKey?: string | null;
}): SkillVideoException | null {
  const matched = skillExceptionFor({ brandName, vipSkillKey });
  if (!matched) return null;
  return skillVideoExceptions[matched.brand] ?? null;
}

export type SkillExceptionImageResult = GenerateImageResult & {
  textWritten: boolean;
};

type GenerateImageFn = typeof generateImage;

export async function runSkillExceptionSequence({
  exception,
  brandId,
  scenePrompt,
  aspectRatio,
  resolution,
  quality,
  formats,
  inputReferences = [],
  artworkLanguage = null,
  generate = generateImage,
}: {
  exception: SkillPromptException;
  brandId: string;
  scenePrompt: string;
  aspectRatio?: ImageAspectRatioId;
  resolution?: ImageResolutionId;
  quality?: ImageQualityId;
  formats?: RequestedImageFormat[];
  inputReferences?: ImageInputReference[];
  artworkLanguage?: "fa" | "en" | null;
  generate?: GenerateImageFn;
}): Promise<SkillExceptionImageResult> {
  const jobs =
    formats && formats.length > 0
      ? formats
      : [{ aspectRatio, resolution, quality }];
  const images: string[] = [];
  let costCents = 0;
  let imageCount = 0;
  let promptTokens: number | null = null;
  let completionTokens: number | null = null;
  const generateStep = exception.sequence.find(
    (step) => step.api === "image.generate",
  );
  let model: ImageModelId =
    generateStep?.api === "image.generate"
      ? generateStep.model
      : OPENROUTER_SEEDREAM_IMAGE_MODEL;
  let provider: GenerateImageResult["provider"] = "higgsfield";
  let textWritten = false;

  for (const job of jobs) {
    let current = "";
    const editingPicture = inputReferences.some((item) =>
      PRIOR_IMAGE_ID.test(item.id ?? ""),
    );
    const curvePlacement =
      exception.brand === "kondor" && !editingPicture ? kondorCurvePlacement() : "";
    const kondor = exception.brand === "kondor";
    const scene = kondor
      ? kondorScenePrompt(scenePrompt, { editing: editingPicture })
      : scenePrompt;
    const scaleCheck = kondor
      ? kondorScaleCheck(
          inputReferences
            .map((item) => item.id ?? "")
            .filter((id) => isScaleSideReference({ id }) && !/ruler/i.test(id)),
          scenePrompt,
        )
      : "";
    const subjectRule = kondor ? kondorSubjectRule(scenePrompt) : "";
    const artworkRule =
      kondor && artworkLanguage ? kondorArtworkLanguageRule(artworkLanguage) : "";
    const requestedResolution =
      job.resolution ?? resolution ?? configuredImageResolution();
    const imageResolution = kondor
      ? requestedResolution === "512" || requestedResolution === "1K"
        ? "2K"
        : requestedResolution
      : requestedResolution;
    const imageQuality = kondor
      ? "high"
      : (job.quality ?? quality ?? configuredImageQuality());
    for (const step of exception.sequence) {
      if (step.api === "image.generate") {
        const generateReferences = kondor
          ? packKondorReferences(
              inputReferences,
              scenePrompt,
              imageReferenceLimit(step.model),
            )
          : referencesWithScaleSide(
              inputReferences,
              imageReferenceLimit(step.model),
            );
        const generated = await generate({
          brandId,
          model: step.model,
          prompt: [
            referenceImageLegend(generateReferences),
            exception.prompt.generate,
            kondor ? scene.replace(/\*\*/g, "") : scene,
            scaleCheck,
            curvePlacement,
            subjectRule,
            artworkRule,
          ]
            .filter(Boolean)
            .join("\n"),
          aspectRatio: job.aspectRatio ?? aspectRatio,
          resolution: imageResolution,
          quality: imageQuality,
          n: 1,
          inputReferences: generateReferences,
        });
        current = generated.b64Images[0] ?? "";
        if (!current) throw new Error("Seedream returned no Kondor image.");
        costCents += generated.usage.costCents;
        imageCount += generated.usage.imageCount;
        promptTokens = addTokens(promptTokens, generated.usage.promptTokens);
        completionTokens = addTokens(
          completionTokens,
          generated.usage.completionTokens,
        );
        model = generated.usage.model;
        provider = generated.provider;
        logServerInfo({
          label: "[image] skill-exception-handler generate",
          metadata: {
            brand: exception.brand,
            model: step.model,
            references: generateReferences.map((item) => item.id),
          },
        });
      } else if (step.api === "image.colorize") {
        const colorReferences = kondor
          ? packKondorReferences(
              inputReferences,
              scenePrompt,
              imageReferenceLimit(step.model),
              [
                {
                  mimeType: "image/png",
                  base64: current,
                  id: "seedream-scene",
                  role: "reference",
                } satisfies ImageInputReference,
              ],
            )
          : referencesWithScaleSide(
              inputReferences,
              imageReferenceLimit(step.model),
              [
                {
                  mimeType: "image/png",
                  base64: current,
                  id: "seedream-scene",
                  role: "reference",
                } satisfies ImageInputReference,
              ],
            );
        const colored = await generate({
          brandId,
          model: step.model,
          prompt: [
            referenceImageLegend(colorReferences),
            exception.prompt.colorize,
            kondor ? scene.replace(/\*\*/g, "") : scene,
            scaleCheck,
            curvePlacement,
            subjectRule,
            artworkRule,
          ]
            .filter(Boolean)
            .join("\n"),
          aspectRatio: job.aspectRatio ?? aspectRatio,
          resolution: imageResolution,
          quality: imageQuality,
          n: 1,
          inputReferences: colorReferences,
        });
        current = colored.b64Images[0] ?? "";
        if (!current) throw new Error("GPT Image 2.6 returned no colorized Kondor image.");
        costCents += colored.usage.costCents;
        imageCount += colored.usage.imageCount;
        promptTokens = addTokens(promptTokens, colored.usage.promptTokens);
        completionTokens = addTokens(
          completionTokens,
          colored.usage.completionTokens,
        );
        model = colored.usage.model;
        provider = colored.provider;
        logServerInfo({
          label: "[image] skill-exception-handler colorize",
          metadata: {
            brand: exception.brand,
            model: step.model,
            references: colorReferences.map((item) => item.id),
          },
        });
      }
    }
    if (current) images.push(current);
  }

  return {
    b64Images: images,
    provider,
    textWritten,
    usage: {
      imageCount,
      costCents,
      model,
      promptTokens,
      completionTokens,
    },
  };
}

const PRODUCT_LOGO_ID =
  /(?:memowell|strowell|genuwell|مموول|استروول|جنوول|product)[-_\s]*logo|logo[-_\s]*(?:memowell|strowell|genuwell)/i;
const KONDOR_MEDICAL_LOGO_ID = /kondor[-_\s]*medical|medical[-_\s]*logo/i;

function asksForProductLogo(text: string) {
  const prose = text.replace(/@[a-z0-9][\w.-]*/gi, " ");
  return /(?:product|pack|memowell|strowell|genuwell|مموول|استروول|جنوول|محصول).{0,48}(?:logo|لوگو)|(?:logo|لوگو).{0,48}(?:product|pack|memowell|strowell|genuwell|مموول|استروول|جنوول|محصول)/iu.test(
    prose,
  );
}

function asksForKondorMedicalLogo(text: string) {
  return /kondor\s+medical|medical\s+logo|لوگوی?\s*(?:کندور\s*)?مدیکال/iu.test(text);
}

/** A file name or a generic "logos" line is not a request to add the Kondor logo. */
function asksForKondorLogo(text: string) {
  const prose = text.replace(/@[a-z0-9][\w.-]*/gi, " ");
  return /(?:kondor|کندور).{0,32}(?:logo|لوگو)|(?:logo|لوگو).{0,32}(?:kondor|کندور)/iu.test(
    prose,
  );
}

function isSeparateLogo(reference: { id?: string; role?: string }) {
  const id = reference.id ?? "";
  if (/type-and-logo|logo-scale/i.test(id)) return false;
  return reference.role === "logo" || /logo/i.test(id);
}

/** Keep the Kondor logo. Drop product logos unless the scene asks for one. */
export function kondorGenerationReferences<T extends { id?: string; role?: string }>(
  references: T[],
  scenePrompt: string,
): T[] {
  const productLogo = asksForProductLogo(scenePrompt);
  const medicalLogo = asksForKondorMedicalLogo(scenePrompt);
  return references.filter((reference) => {
    if (!isSeparateLogo(reference)) return true;
    const id = reference.id ?? "";
    if (PRODUCT_LOGO_ID.test(id) || !/kondor/i.test(id)) return productLogo;
    if (KONDOR_MEDICAL_LOGO_ID.test(id)) return medicalLogo;
    return true;
  });
}

function isScaleSideReference(reference: { id?: string }) {
  const id = reference.id ?? "";
  return /product-size|(?:^|[^a-z0-9])size(?:[^a-z0-9]|$)/i.test(id);
}

const PANEL_SHAPE_ID = /panel-shape/i;
const CANONICAL_PANEL_ID = /canonical[-_]?panel/i;
const TYPE_SCALE_ID = /type-and-logo|logo-scale/i;
const PRIOR_IMAGE_ID = /^(?:current-image|previous-\d+)$/i;

function isPanelShapeReference(reference: { id?: string }) {
  return PANEL_SHAPE_ID.test(reference.id ?? "");
}

function isCanonicalPanelReference(reference: { id?: string }) {
  return CANONICAL_PANEL_ID.test(reference.id ?? "");
}

function isKondorBrandLogo(
  reference: { id?: string; role?: string },
  scenePrompt: string,
) {
  if (!isSeparateLogo(reference)) return false;
  const id = reference.id ?? "";
  if (PRODUCT_LOGO_ID.test(id) || !/kondor/i.test(id)) return false;
  if (KONDOR_MEDICAL_LOGO_ID.test(id)) return asksForKondorMedicalLogo(scenePrompt);
  return true;
}

function referenceKey(reference: { id?: string }) {
  return (reference.id ?? "").trim().toLowerCase();
}

function panelShapePreference(id: string, scene: string) {
  const sceneText = scene.toLowerCase();
  const tokens = id
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((token) => token.length >= 4 && token !== "panel" && token !== "shape");
  return tokens.some((token) => sceneText.includes(token)) ? 0 : 1;
}

/**
 * Kondor sends the product photos, the Kondor logo, the canonical panel,
 * one panel-shape image, and the type-and-logo-scale board.
 */
export function packKondorReferences<T extends { id?: string; role?: string }>(
  references: T[],
  scenePrompt: string,
  limit: number,
  lead: T[] = [],
): T[] {
  references = kondorLimitReferences(references, scenePrompt);
  const heads: T[] = [];
  const seenHead = new Set<string>();
  const prior = references.filter((item) => PRIOR_IMAGE_ID.test(item.id ?? ""));
  for (const item of [...lead, ...prior]) {
    const key = referenceKey(item);
    if (!key || seenHead.has(key) || heads.length >= limit) continue;
    seenHead.add(key);
    heads.push(item);
  }
  const pool = kondorGenerationReferences(references, scenePrompt).filter((item) => {
    const key = referenceKey(item);
    return !key || !seenHead.has(key);
  });
  const room = Math.max(0, limit - heads.length);
  const used = new Set<T>();
  const take = (items: T[], count: number) => {
    const picked: T[] = [];
    for (const item of items) {
      if (picked.length >= count || used.has(item)) continue;
      used.add(item);
      picked.push(item);
    }
    return picked;
  };
  const products = pool.filter((item) => item.role === "product");
  const logos = pool
    .filter((item) => isKondorBrandLogo(item, scenePrompt))
    .sort(
      (left, right) =>
        Number(/pharma/i.test(right.id ?? "")) - Number(/pharma/i.test(left.id ?? "")),
    );
  const canonical = pool
    .filter((item) => isCanonicalPanelReference(item))
    .sort((left, right) => {
      const leftNumber = Number((left.id ?? "").match(/(\d+)\s*$/)?.[1] ?? 99);
      const rightNumber = Number((right.id ?? "").match(/(\d+)\s*$/)?.[1] ?? 99);
      return leftNumber - rightNumber;
    });
  const sizes = pool.filter((item) => isScaleSideReference(item));
  const held = sizes.filter((item) => !/ruler/i.test(item.id ?? ""));
  const scalePool = held.length > 0 ? held : sizes;
  const panelShapes = [...pool.filter((item) => isPanelShapeReference(item))].sort(
    (leftItem, rightItem) =>
      panelShapePreference(leftItem.id ?? "", scenePrompt) -
      panelShapePreference(rightItem.id ?? "", scenePrompt),
  );
  const typeScale = pool.filter((item) => TYPE_SCALE_ID.test(item.id ?? ""));
  const editing = references.some((item) => PRIOR_IMAGE_ID.test(item.id ?? ""));
  const namedProductIds = new Set(
    products.flatMap((item) => {
      const id = item.id ?? "";
      const tokens = id
        .toLowerCase()
        .split(/[^a-z0-9\u0600-\u06ff]+/)
        .filter(
          (token) =>
            token.length >= 4 &&
            !["front", "back", "logo", "size", "pack", "product"].includes(token),
        );
      const named = tokens.some((token) =>
        new RegExp(`(^|[^A-Za-z0-9_])@?${token}(?=$|[^A-Za-z0-9_])`, "i").test(
          scenePrompt,
        ),
      );
      return named ? [id.toLowerCase()] : [];
    }),
  );
  const editProducts = editing
    ? products.filter((item) => namedProductIds.has((item.id ?? "").toLowerCase()))
    : products;
  const namedProductTokens = new Set(
    [...namedProductIds].flatMap((id) =>
      id
        .toLowerCase()
        .split(/[^a-z0-9\u0600-\u06ff]+/)
        .filter(
          (token) =>
            token.length >= 4 &&
            !["front", "back", "logo", "size", "pack", "product"].includes(token),
        ),
    ),
  );
  const namedScale =
    namedProductTokens.size === 0
      ? scalePool
      : scalePool.filter((item) => {
          const id = (item.id ?? "").toLowerCase();
          return [...namedProductTokens].some((token) => id.includes(token));
        });
  const logoSlots = editing && !asksForKondorLogo(scenePrompt)
    ? 0
    : Math.min(asksForKondorMedicalLogo(scenePrompt) ? 2 : 1, logos.length);
  const canonicalSlots = editing ? 0 : Math.min(1, canonical.length);
  const panelSlots = editing ? 0 : Math.min(1, panelShapes.length);
  const typeSlots = editing ? 0 : Math.min(1, typeScale.length);
  const reserved = Math.min(
    room,
    logoSlots + canonicalSlots + panelSlots + typeSlots,
  );
  const left = () => Math.max(0, room - used.size);
  const productKeep = take(editProducts, Math.max(0, room - reserved));
  const logoKeep = take(logos, Math.min(logoSlots, left()));
  const canonicalKeep = take(canonical, Math.min(canonicalSlots, left()));
  const panelKeep = take(panelShapes, Math.min(panelSlots, left()));
  const typeKeep = take(typeScale, Math.min(typeSlots, left()));
  const scaleKeep = take(namedScale, Math.min(2, left()));
  const rest = pool.filter(
    (item) =>
      !used.has(item) &&
      !isCanonicalPanelReference(item) &&
      !isScaleSideReference(item) &&
      !isPanelShapeReference(item) &&
      !TYPE_SCALE_ID.test(item.id ?? "") &&
      !isKondorBrandLogo(item, scenePrompt),
  );
  const otherKeep = take(
    editing
      ? rest.filter((item) => item.role === "logo" || item.role === "character")
      : rest,
    Math.max(0, room - used.size),
  );
  return [
    ...heads,
    ...productKeep,
    ...logoKeep,
    ...canonicalKeep,
    ...panelKeep,
    ...typeKeep,
    ...scaleKeep,
    ...otherKeep,
  ];
}

/** Keep product-size samples inside the model limit, after the product photos. */
export function referencesWithScaleSide<T extends { id?: string; role?: string }>(
  references: T[],
  limit: number,
  lead: T[] = [],
) {
  const room = Math.max(0, limit - lead.length);
  const scale = references.filter(isScaleSideReference);
  const rest = references.filter((item) => !isScaleSideReference(item));
  const products = rest.filter((item) => item.role === "product");
  const others = rest.filter((item) => item.role !== "product");
  const scaleKeep = scale.slice(0, room);
  const productKeep = products.slice(0, Math.max(0, room - scaleKeep.length));
  const otherKeep = others.slice(
    0,
    Math.max(0, room - scaleKeep.length - productKeep.length),
  );
  return [...lead, ...productKeep, ...scaleKeep, ...otherKeep];
}

function imageReferenceLimit(model: ImageModelId | string) {
  if (isOpenRouterImageModel(model)) return openRouterImageReferenceLimit(model);
  return higgsfieldImageReferenceLimit(model);
}

function addTokens(sum: number | null, next: number | null) {
  if (next == null) return sum;
  return (sum ?? 0) + next;
}
