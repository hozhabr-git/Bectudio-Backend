import { chatItemSuggestionsEnabled } from "@/features/agents/runs/chat-suggestions";
import {
  skillReferenceFidelity,
  visibleChatPrompt,
} from "@/features/agents/runs/chat-attachment";
import {
  skillChatHistoryTurns,
  skillChatRecentTurns,
  skillChatSummaryChars,
  skillChatTurnChars,
} from "@/features/agents/runs/generation-limits";
import { campaignContinueDirection } from "@/features/agents/runs/skills-preparing-prompt/campaign";
import { publicationContinueDirection } from "@/features/agents/runs/skills-preparing-prompt/publication";
import { socialContinueDirection } from "@/features/agents/runs/skills-preparing-prompt/social";
import {
  avoidedWordingRule,
  stripForbiddenArtworkExamples,
} from "@/features/agents/runs/forbidden-artwork-text";
import { productPhotoLock } from "@/features/agents/runs/product-photo-lock";
import { textMentionsName } from "@/features/agents/skills/character-names";
import {
  resolveUserFacingLanguage,
  sheetLanguageRule,
} from "@/lib/ai/user-facing-language";

export type SkillConversationTurn = {
  prompt: string;
  answer: string;
  skillKey?: string;
};

export type SkillTurn =
  | { kind: "question"; question: string }
  | { kind: "reply"; reply: string }
  | { kind: "prompt"; prompt: string };

const QUESTION_PREFIX = /^(?:question|ask|سؤال)\s*:\s*/i;
const PROMPT_PREFIX = /^prompt\s*:\s*/i;
const PROMPT_LINE =
  /(?:^|\n)\s*(?:#{1,6}\s*)?(?:\*{1,2}|_{1,2})?\s*prompt\s*(?:\*{1,2}|_{1,2})?\s*:\s*(?:\*{1,2}|_{1,2})?\s*([\s\S]*)$/i;
const TOOL_QUESTION_TAIL =
  /\n+(?:I need access to|Provide the platform|Which tool should I use|Unfortunately\b|\[[^\]]*(?:generation in progress|already connected)[^\]]*\])[\s\S]*$/i;
const LEADING_SKILL_TITLE =
  /^(?:#{1,6}\s*)?(?:\*{1,2}|_{1,2})?\s*(?:graphic|director(?:\s+skill)?)\s*(?:\*{1,2}|_{1,2})?\s*(?:\n+|$)/i;

function clipTurn(value: string) {
  const limit = skillChatTurnChars();
  const trimmed = value.trim();
  if (trimmed.length <= limit) return trimmed;
  return `${trimmed.slice(0, limit)}…`;
}

export function conversationMemoryText(
  turns: SkillConversationTurn[],
  current = "",
) {
  return [...turns.flatMap((turn) => [turn.prompt, turn.answer]), current]
    .map((part) => part.trim())
    .filter(Boolean)
    .join("\n");
}

function summaryLine(value: string) {
  const line = value.replace(/\s+/g, " ").trim();
  if (line.length <= 180) return line;
  return `${line.slice(0, 180)}…`;
}

/** Older sheet turns become one bounded summary so the request stays inside the context window. */
export function packSheetHistory(turns: SkillConversationTurn[]) {
  const recentCount = skillChatRecentTurns();
  const summaryChars = skillChatSummaryChars();
  const limited = turns.slice(-skillChatHistoryTurns());
  if (limited.length <= recentCount) return limited;
  const older = limited.slice(0, -recentCount);
  const recent = limited.slice(-recentCount);
  const lines = older.map((turn) => {
    const user = summaryLine(turn.prompt);
    const assistant = summaryLine(turn.answer);
    return [user ? `User: ${user}` : "", assistant ? `Assistant: ${assistant}` : ""]
      .filter(Boolean)
      .join("\n");
  });
  const text = lines.filter(Boolean).join("\n");
  const summary =
    text.length <= summaryChars
      ? text
      : `${text.slice(0, Math.floor(summaryChars * 0.45)).trim()}\n…\n${text.slice(-Math.floor(summaryChars * 0.45)).trim()}`;
  return [
    {
      prompt: `Summary of earlier messages in this chat:\n${summary}`,
      answer: "",
    },
    ...recent,
  ];
}

export function toSkillConversationMessages(turns: SkillConversationTurn[]) {
  const packed = packSheetHistory(turns);
  const last = packed.length - 1;
  return packed.flatMap((turn, index) => {
    const messages: Array<{ role: "user" | "assistant"; content: string }> = [];
    // Earlier turns are clipped. The latest assistant reply, including an A/B scenario, stays whole.
    const prompt = clipTurn(turn.prompt);
    const answer = index === last ? turn.answer.trim() : clipTurn(turn.answer);
    if (prompt) messages.push({ role: "user", content: prompt });
    if (answer) messages.push({ role: "assistant", content: answer });
    return messages;
  });
}

function isUnprefixedSkillQuestion(text: string) {
  if (text.length > 420) return false;
  const lines = text
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
  if (lines.length > 3) return false;
  return /[?؟]\s*$/.test(text);
}

export function productionPrompt(text: string) {
  const match = text.match(PROMPT_LINE);
  if (!match?.[1]) return null;
  const body = match[1].replace(TOOL_QUESTION_TAIL, "").trim();
  return body || null;
}

export function skillReplyForConversation(text: string, firstReply: boolean) {
  const trimmed = text.trim();
  if (firstReply || !trimmed) return trimmed;
  return trimmed.replace(LEADING_SKILL_TITLE, "").trim();
}

export function recoverProductionPrompt(
  raw: string,
  priorTurns: SkillConversationTurn[],
) {
  if (productionPrompt(raw)) return null;
  const status =
    /generation in progress|need access to|which tool should i use|provide the platform/i.test(
      raw,
    );
  if (!status) return null;
  for (const turn of [...priorTurns].reverse()) {
    const prompt = productionPrompt(turn.answer);
    if (prompt) return prompt;
  }
  return null;
}

const SKILL_READ_COMPLETE = /skill_read\s*:\s*complete/i;

export function skillReadAllowsGeneration(raw: string) {
  return SKILL_READ_COMPLETE.test(raw) && Boolean(productionPrompt(raw));
}

function stripGenerationTail(body: string) {
  return body
    .replace(/\n+---[\s\S]*$/i, "")
    .replace(/\n+(?:now,?\s+)?i will generate[\s\S]*$/i, "")
    .replace(/\n+please hold on[\s\S]*$/i, "")
    .trim();
}

function waitsForConfirmation(raw: string) {
  return (
    /would you like|shall i proceed|if this meets your needs|do you want me to/i.test(
      raw,
    ) && !/i will generate|please hold on|generating the (?:image|poster|film|video)/i.test(raw)
  );
}

const FINAL_VISUAL_SECTION =
  /(?:^|\n)\s*(?:#{1,6}\s*)?(?:\*{1,2})?\s*(?:final\s+(?:image|video)\s+prompt|پرامپت نهایی (?:تصویر|ویدیو|فیلم))\s*(?:\*{1,2})?\s*:?\s*\n+([\s\S]+)$/i;
const VIDEO_LINE = /(?:^|\n)\s*VIDEO:\s*([\s\S]+)/i;

const GENERATION_HOLD =
  /please hold on|i will generate|generating the (?:image|poster|film|video)|لحظ(?:ه|ه‌)?ای صبر|یک لحظه صبر|صبر کنید|در حال (?:ساخت|ایجاد|تولید)|به محض آماده شدن|تا (?:تصویر|ویدیو|فیلم).{0,80}(?:ایجاد|ساخته|تولید) شود/iu;

export function promptForGenerationHold(
  raw: string,
  priorTurns: SkillConversationTurn[],
  currentPrompt: string,
) {
  const text = raw.trim();
  if (!text || text.length > 600 || /[?؟]/.test(text) || !GENERATION_HOLD.test(text)) {
    return null;
  }
  for (const turn of [...priorTurns].reverse()) {
    const earlier = deliveredVisualPrompt(turn.answer);
    if (earlier) return withChatChange(earlier, currentPrompt);
  }
  const brief = [...priorTurns.map((turn) => turn.prompt), currentPrompt]
    .map((part) => part.trim())
    .filter(Boolean)
    .join("\n");
  if (brief.length < 8) return null;
  return withChatChange(
    `Create the requested image from this conversation. Show every selected product in the scene, matching its reference photo.\n${brief}`,
    currentPrompt,
  );
}

function withChatChange(prompt: string, currentPrompt: string) {
  const change = currentPrompt.trim();
  if (!isSceneRevision(change) || prompt.includes(change)) return prompt;
  return `${prompt}\n\nApply this chat change in the image: ${change}`;
}

/** A status line such as "please wait, I will design the video" is not a chat reply. */
export function promptForVideoGenerationHold(
  raw: string,
  priorTurns: SkillConversationTurn[],
  currentPrompt: string,
) {
  const text = raw.trim();
  if (!text || text.length > 1200 || /[?؟]/.test(text) || !GENERATION_HOLD.test(text)) {
    return null;
  }
  const brief = stripGenerationTail(text)
    .replace(/لطفاً?[^\n]{0,48}صبر کنید[^\n]*/gi, "")
    .replace(/حالا مرحله بعدی[\s\S]*$/i, "")
    .replace(/i will (?:now )?design[\s\S]*$/i, "")
    .trim();
  const conversation = [...priorTurns.map((turn) => turn.prompt), currentPrompt]
    .map((part) => part.trim())
    .filter((part) => part && !GENERATION_HOLD.test(part))
    .join("\n");
  const scene = [brief, conversation].filter(Boolean).join("\n");
  if (scene.length < 8) return null;
  return `Create the film from this confirmed brief. Keep the named audience, product, and format.\n${scene}`;
}

function isOptionalCloser(line: string) {
  const value = line.trim();
  if (!/[?؟]/.test(value)) return false;
  return /تنظیمات دیگر|اطلاعات بیشتر|تغییرات دیگر|تغییر دیگری|anything else|any other/i.test(
    value,
  ) || /^آیا\s+(?:نیاز|تنظیم|اطلاعات|تغییر|چیز)/.test(value);
}

function withoutOptionalClosers(raw: string) {
  return raw
    .split("\n")
    .filter((line) => !isOptionalCloser(line))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

type CreativeBrief = {
  concept?: string;
  headline?: string;
  copy?: string;
  claims?: string;
};

function briefFromAnswer(answer: string): CreativeBrief {
  const brief: CreativeBrief = {};
  const lines = answer.split("\n");
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index].trim().replace(/\*\*/g, "");
    const inline = line.match(
      /^(مفهوم خلاقانه|تیتر انتخاب‌شده|متن پشتیبان|حدود ادعا|محدودیت(?:‌ها|ها)?ی?\s*ادعا|creative concept|selected headline|supporting copy|claim limits?)\s*[:：]\s*(.+)$/i,
    );
    if (inline?.[2]?.trim()) {
      const kind = skillSectionKind(inline[1]);
      const value = inline[2].trim();
      if (kind === "concept") brief.concept = value;
      else if (kind === "headline") brief.headline = value;
      else if (kind === "copy") brief.copy = value;
      else if (kind === "claims") brief.claims = value;
      continue;
    }
    const heading = line.match(SKILL_SECTION_HEADING);
    if (!heading?.[1]) continue;
    const kind = skillSectionKind(heading[1]);
    if (kind === "prompt" || kind === "other") continue;
    const body: string[] = [];
    let cursor = index + 1;
    while (cursor < lines.length) {
      const next = lines[cursor].trim().replace(/\*\*/g, "");
      if (!next) {
        if (body.length > 0) break;
        cursor += 1;
        continue;
      }
      if (SKILL_SECTION_HEADING.test(next) || MACHINE_REPLY_LINE.test(next)) break;
      body.push(next);
      cursor += 1;
    }
    const value = body.join("\n").trim();
    if (!value) continue;
    if (kind === "concept") brief.concept = value;
    else if (kind === "headline") brief.headline = value;
    else if (kind === "copy") brief.copy = value;
    else if (kind === "claims") brief.claims = value;
    index = cursor - 1;
  }
  if (!brief.headline) {
    const first = lines
      .map((line) => line.trim().replace(/\*\*/g, ""))
      .find(
        (line) =>
          line.length >= 12 &&
          !SKILL_SECTION_HEADING.test(line) &&
          !MACHINE_REPLY_LINE.test(line) &&
          !/^\[LOCAL REGULATORY/i.test(line),
      );
    if (first) brief.headline = first;
  }
  return brief;
}

function applyChoiceToBrief(brief: CreativeBrief, userText: string): CreativeBrief {
  const next = { ...brief };
  for (const raw of userText.split("\n")) {
    const line = raw.trim().replace(/\*\*/g, "");
    if (!line) continue;
    const labeled = line.match(
      /^(مفهوم خلاقانه|تیتر انتخاب‌شده|متن پشتیبان|حدود ادعا|creative concept|selected headline|supporting copy|claim limits?)\s*[:：]\s*(.+)$/i,
    );
    if (labeled?.[2]?.trim()) {
      const kind = skillSectionKind(labeled[1]);
      const value = labeled[2].trim();
      if (kind === "concept") next.concept = value;
      else if (kind === "headline") next.headline = value;
      else if (kind === "copy") next.copy = value;
      else if (/ادعا|claim/i.test(labeled[1])) next.claims = value;
      continue;
    }
    next.concept = line;
  }
  return next;
}

export function creativeChoicePrompt(
  currentPrompt: string,
  priorTurns: SkillConversationTurn[],
) {
  const value = currentPrompt.trim();
  if (!value || value.length > 500 || /[?؟]/.test(value)) return null;
  if (isScenarioApproval(value) || /^(?:نه|no)(?:\s|$|[،,.!])/i.test(value)) return null;
  const latest = [...priorTurns].reverse().find((turn) => turn.answer.trim());
  if (!latest) return null;
  const questions = latest.answer
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => /[?؟]/.test(line));
  if (questions.some((line) => !isOptionalCloser(line))) return null;
  const brief = briefFromAnswer(latest.answer);
  if (!brief.concept || !brief.headline) return null;
  const chosen = applyChoiceToBrief(brief, value);
  if (!chosen.concept || !chosen.headline) return null;
  const lines = [
    `Creative concept: ${chosen.concept}`,
    `Selected headline (chat wording): ${chosen.headline}`,
    "On-image copy language follows the loaded skill artwork-language rules, not chat language. If the skill defaults to English artwork, put English headline and supporting copy in the image unless the user already chose Persian artwork.",
  ];
  if (chosen.copy) {
    lines.push(`Supporting copy (chat wording): ${chosen.copy}`);
  }
  if (chosen.claims) lines.push(`Claim limits: ${chosen.claims}`);
  return imageBuildPrompt(lines.join("\n"));
}

export function deliveredVisualPrompt(raw: string) {
  const text = withoutOptionalClosers(raw);
  if (waitsForConfirmation(text)) return null;
  const video = text.match(VIDEO_LINE);
  if (video?.[1]?.trim()) return stripGenerationTail(video[1]).trim() || null;
  const marked = productionPrompt(text);
  if (marked) return marked;
  const section = text.match(FINAL_VISUAL_SECTION);
  const body = section?.[1]?.replace(TOOL_QUESTION_TAIL, "").trim() ?? "";
  if (body.length < 40 || /[?؟]\s*$/.test(body)) return null;
  return stripGenerationTail(body) || null;
}

export function readyImagePrompt(raw: string) {
  if (!skillReadAllowsGeneration(raw) || waitsForConfirmation(raw)) return null;
  return productionPrompt(raw);
}

export function readyVideoPrompt(raw: string) {
  if (!SKILL_READ_COMPLETE.test(raw) || waitsForConfirmation(raw)) return null;
  const marked = raw.match(VIDEO_LINE);
  if (marked?.[1]?.trim()) return stripGenerationTail(marked[1]);
  return productionPrompt(raw);
}

const BARE_VIDEO_REQUEST =
  /^(?:(?:i\s+)?(?:want|need)\s+(?:a\s+)?(?:video|film)|(?:یه|یک)\s*(?:ویدیو|ویدئو|فیلم)(?:\s*می\s*خوام|\s*می‌خوام|\s*میخواهم)?)[.!?؟\s]*$/i;

function isVideoIntakeAnswer(text: string) {
  const value = text.trim();
  if (!value) return true;
  if (BARE_VIDEO_REQUEST.test(value)) return true;
  if (AUDIENCE_CHOICE_OPTION.test(value)) return true;
  if (/^(?:@)?(?:memowell|genuwell|strowell|kondor)(?:\s+pharma)?$/i.test(value)) {
    return true;
  }
  if (
    /^(?:ugc|directed|undirected|direct|cinematic|هدایت[\s‌-]*شده|بدون\s*هدایت|طبیعی)$/i.test(
      value,
    )
  ) {
    return true;
  }
  return value.length <= 16;
}

function proposesVideoScenario(answer: string) {
  const text = userFacingSkillText(answer);
  if (!text.trim()) return false;
  if (isSelectableChoiceQuestion(text) && !/سناریو|scenario/i.test(text)) return false;
  return /سناریو|scenario|مفهوم خلاقانه|creative concept|شات\s*\d|shot\s*\d|00:\d{2}|این سناریو مورد تأیید|does this scenario look right/i.test(
    text,
  );
}

function confirmsShownScenario(text: string) {
  return isScenarioApproval(text) || isBuildCommand(text);
}

function isSceneRevision(text: string) {
  const value = text.trim();
  if (!value || isGenerationChatter(value)) return false;
  if (BARE_VIDEO_REQUEST.test(value)) return false;
  if (AUDIENCE_CHOICE_OPTION.test(value) || TIME_CHOICE_OPTION.test(value)) return false;
  if (FORMAT_CHOICE_OPTION.test(value)) return false;
  if (/^(?:@)?(?:memowell|genuwell|strowell|kondor)(?:\s+pharma)?$/i.test(value)) {
    return false;
  }
  if (
    /^(?:ugc|directed|undirected|direct|cinematic|هدایت[\s‌-]*شده|بدون\s*هدایت|طبیعی)$/i.test(
      value,
    )
  ) {
    return false;
  }
  if (value.length <= 24 && !/\s/.test(value)) return false;
  return value.length >= 8;
}

function isGenerationChatter(text: string) {
  const value = text.trim();
  if (!value) return true;
  if (isScenarioApproval(value) || isBuildCommand(value)) return true;
  if (languageChoiceOnly(value)) return true;
  if (/^(?:نه|no)(?:\s|$|[،,.!])|^(?:نه،?\s*)?(?:تغییر|change)\b/i.test(value)) {
    return true;
  }
  return messageConfirmsGeneration(value) && value.length <= 40;
}

/** A confirmation covers only the scenario just shown. A later scene change needs a new one. */
function videoScenarioApproved(
  priorTurns: SkillConversationTurn[],
  currentPrompt: string,
) {
  if (isSceneRevision(currentPrompt)) return false;
  let proposal = -1;
  priorTurns.forEach((turn, index) => {
    if (proposesVideoScenario(turn.answer)) proposal = index;
  });
  if (proposal < 0) return false;
  let confirmed = false;
  for (const turn of priorTurns.slice(proposal + 1)) {
    if (!confirmed && confirmsShownScenario(turn.prompt)) {
      confirmed = true;
      continue;
    }
    if (confirmed && isSceneRevision(turn.prompt)) return false;
  }
  if (confirmed) return true;
  return confirmsShownScenario(currentPrompt);
}

function creativeConceptBody(raw: string) {
  const text = userFacingSkillText(raw);
  const match = text.match(
    /(?:مفهوم خلاقانه|creative concept)\s*[:：]?\s*([\s\S]+?)(?=\n\s*(?:#{1,6}\s*)?(?:\*{1,2}\s*)?(?:تیتر|متن پشتیبان|حدود ادعا|پرامپت|selected headline|supporting copy|claim limits|final |PROMPT:|VIDEO:)|\n\s*PROMPT:|\n\s*VIDEO:|$)/i,
  );
  const body = match?.[1]?.replace(/^["“]|["”]$/g, "").trim() ?? "";
  return body.length >= 24 ? body : "";
}

function labeledScenarioFields(text: string) {
  const brief = briefFromAnswer(text);
  const headlineLabeled =
    /(?:^|\n)\s*(?:#{1,6}\s*)?(?:\*{1,2}\s*)?(?:تیتر|selected headline|headline)\b/i.test(
      text,
    );
  return {
    concept: brief.concept ?? "",
    description: [brief.copy ?? "", headlineLabeled ? brief.headline ?? "" : ""]
      .filter(Boolean)
      .join("\n"),
  };
}

function pushScenarioPart(parts: string[], part: string) {
  const text = part.trim();
  if (!text) return;
  if (parts.some((item) => item.includes(text))) return;
  const contained = parts.findIndex((item) => text.includes(item));
  if (contained >= 0) {
    parts[contained] = text;
    return;
  }
  parts.push(text);
}

function sheetLanguageText(text: string, persian: boolean) {
  const value = text.trim();
  if (!value || isProductionBrief(value)) return "";
  return matchesSheetLanguage(value, persian) ? value : "";
}

const SHOWN_SCENARIO =
  /(?:این سناریو را برای [\s\S]+? در نظر می‌گیرم|I will use this scenario for the [\s\S]+?):\s*\n+([\s\S]+?)\n+\s*(?:این سناریو مورد تأیید شماست|Does this scenario look right)/i;

function shownScenarioBody(answer: string) {
  const match = userFacingSkillText(answer).match(SHOWN_SCENARIO);
  return match?.[1]?.replace(/\n*OPTIONS:.*$/i, "").trim() ?? "";
}

function earlierScenarioText(priorTurns: SkillConversationTurn[]) {
  for (const turn of [...priorTurns].reverse()) {
    const shown = shownScenarioBody(turn.answer);
    if (shown) return shown;
    const fields = labeledScenarioFields(turn.answer);
    const labeled = [fields.concept, fields.description].filter(Boolean).join("\n");
    if (labeled) return labeled;
  }
  return [...priorTurns].reverse().find((turn) => isSceneRevision(turn.prompt))?.prompt.trim() ?? "";
}

function visibleScenarioProse(answer: string) {
  if (/این سناریو مورد تأیید شماست|Does this scenario look right/i.test(answer)) return "";
  const facing = userFacingSkillText(answer)
    .split("\n")
    .map((line) => line.trim())
    .filter(
      (line) =>
        line &&
        !/^OPTIONS:/i.test(line) &&
        !/مورد تأیید شماست|Does this scenario look right/i.test(line),
    )
    .join("\n")
    .trim();
  if (facing.length < 80 || /[?؟]\s*$/.test(facing)) return "";
  return facing;
}

const ARTWORK_BRIEF_LABEL =
  /^(عنوان|توضیحات|سناریو|title|description|scenario)\s*(?:[:：]\s*(.*))?$/i;

function artworkBriefKind(label: string): "title" | "description" | "scenario" {
  const name = label.toLowerCase();
  if (name === "عنوان" || name === "title") return "title";
  if (name === "توضیحات" || name === "description") return "description";
  return "scenario";
}

/** Title, subtitle, and scenario. The value may be on the label line or on the lines under it. */
function stackedArtworkBrief(text: string) {
  const fields = {
    title: [] as string[],
    description: [] as string[],
    scenario: [] as string[],
  };
  let current: "title" | "description" | "scenario" | "" = "";
  for (const raw of text.split("\n")) {
    const line = raw.trim().replace(/\*\*/g, "");
    const label = line.match(ARTWORK_BRIEF_LABEL);
    if (label) {
      current = artworkBriefKind(label[1] ?? "");
      const inline = (label[2] ?? "").trim();
      if (inline && !isBriefMetaRequest(inline)) fields[current].push(inline);
      continue;
    }
    if (!current || !line) continue;
    if (
      /^(?:اگر |آیا |OPTIONS:|QUESTION:)/i.test(line) ||
      /مورد تأیید|look right/i.test(line)
    ) {
      break;
    }
    fields[current].push(raw.trim());
  }
  const clean = (lines: string[]) => lines.join("\n").replace(/\n{3,}/g, "\n\n").trim();
  return {
    title: clean(fields.title),
    description: clean(fields.description),
    scenario: clean(fields.scenario),
  };
}

/** The scene the user just confirmed: title, subtitle, and scenario, then any production line. */
function labeledImageBrief(text: string) {
  const fields = stackedArtworkBrief(text);
  return [fields.title, fields.description, fields.scenario].filter(Boolean).join("\n");
}

/** A reply that only asks to start generation. It is not shown in the chat. */
export function isGenerationConfirmQuestion(text: string) {
  const shown = presentUserQuestion(text).replace(/\s+/g, " ").trim();
  if (!shown || shown.length > 420 || !/[?؟]/.test(shown)) return false;
  return /(?:تولید|ساخت).{0,48}(?:تصویر|پوستر|ویدیو|فیلم)|confirm (?:this |the )?(?:image|poster|video|generation)|برای شروع تولید/i.test(
    shown,
  );
}

function confirmedSceneText(answer: string) {
  const shown = shownScenarioBody(answer) || labeledImageBrief(answer);
  const fields = labeledScenarioFields(answer);
  const produced = deliveredVisualPrompt(answer);
  const parts: string[] = [];
  pushScenarioPart(parts, shown);
  if (shown || produced) {
    pushScenarioPart(parts, fields.concept);
    pushScenarioPart(parts, fields.description);
    if (produced) pushScenarioPart(parts, visibleScenarioProse(answer));
  }
  const scene = parts.join("\n\n").trim();
  if (!scene) return produced;
  if (produced && !scene.includes(produced)) {
    return `${scene}\n\nThe image must show the scenario and description above.\n${produced}`;
  }
  return scene;
}

/** The newest title, description, and scenario already shown in the chat. */
export function latestShownScenario(priorTurns: SkillConversationTurn[]) {
  for (const turn of [...priorTurns].reverse()) {
    const scene = confirmedSceneText(turn.answer);
    if (scene) return scene;
  }
  return "";
}

function recordsGeneratedImage(answer: string) {
  return /generated\s+\d+\s+image|edited\s+\d+\s+|تصویر[\s\S]{0,120}(?:ساخته|ویرایش)\s*شد/i.test(
    answer,
  );
}

/** A request to add a title, description, or scenario is not itself the brief. */
function isBriefMetaRequest(text: string) {
  const value = text.replace(/\s+/g, " ").trim();
  if (!value || value.length > 220) return false;
  const asks =
    /(?:اضافه|بیفزا|بده|پیشنهاد|بنویس|بگو|بساز|include|add|give|propose|write|suggest)/i.test(
      value,
    );
  const about =
    /تیتر|عنوان|دیسکریپ|توضیح|description|scenario|سناریو|title/i.test(value);
  return asks && about;
}

function withoutBriefMetaLines(text: string) {
  return text
    .split("\n")
    .filter((line) => !isBriefMetaRequest(line))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function clipField(text: string, max: number) {
  const value = text.replace(/[ \t]+/g, " ").trim();
  if (!value) return "";
  return value.length <= max ? value : `${value.slice(0, max).trim()}…`;
}

function shortTitleFrom(text: string) {
  const value = text.replace(/\s+/g, " ").trim();
  if (!value) return "";
  const sentence = value.split(/(?<=[.!?؟])\s/)[0] ?? value;
  const words = sentence.split(/\s+/);
  return clipField(words.length > 12 ? words.slice(0, 12).join(" ") : sentence, 96);
}

export function parseProposedImageBrief(text: string) {
  const fields = { title: "", description: "", scenario: "" };
  const line =
    /(?:^|\n)\s*(?:#{1,6}\s*)?(?:\*{1,2}\s*)?(عنوان|توضیحات|سناریو|title|description|scenario)\s*[:：][ \t]*([^\n]+)/gi;
  for (const match of text.matchAll(line)) {
    const label = match[1]?.toLowerCase() ?? "";
    const value = (match[2] ?? "").replace(/\*\*/g, "").trim();
    if (!value || isBriefMetaRequest(value)) continue;
    if (label === "عنوان" || label === "title") fields.title = value;
    else if (label === "توضیحات" || label === "description") fields.description = value;
    else fields.scenario = value;
  }
  if (!fields.scenario) {
    const lines = text.split("\n");
    const start = lines.findIndex((line) => /^\s*(?:سناریو|scenario)\s*[:：]\s*$/i.test(line));
    if (start >= 0) {
      const body: string[] = [];
      for (const line of lines.slice(start + 1)) {
        if (!line.trim() || /مورد تأیید|look right|^OPTIONS:/i.test(line)) break;
        body.push(line.trim());
      }
      fields.scenario = body.join("\n");
    }
  }
  const scenarioLines = fields.scenario.split("\n").map((line) => line.trim()).filter(Boolean);
  const boldLead: string[] = [];
  while (/^\*\*[^*]+\*\*$/.test(scenarioLines[0] ?? "")) {
    boldLead.push(scenarioLines.shift()!.replace(/^\*\*|\*\*$/g, "").trim());
  }
  if (!fields.title && boldLead[0]) fields.title = boldLead[0];
  if (!fields.description && boldLead[1]) fields.description = boldLead[1];
  if (boldLead.length > 0) fields.scenario = scenarioLines.join("\n");
  if (
    fields.title.length < 2 ||
    fields.description.length < 8 ||
    fields.scenario.length < 8
  ) {
    return null;
  }
  return fields;
}

export function artworkCopyBeforeLanguage(
  messages: string[],
  reply: string,
  kind: "image" | "video" = "image",
) {
  if (readGenerationReadiness(messages).language) return null;
  if (
    !/(?:^|\n)\s*(?:\*\*)?(?:عنوان|Title|توضیحات|Description)\s*[:：]/i.test(reply) &&
    !/مفهوم\s+فارسی/.test(reply)
  ) {
    return null;
  }
  return artworkLanguageQuestion(messages, kind);
}

/** Drop a second-language gloss from a title or subtitle. */
export function keepChosenArtworkCopy(text: string, language: "fa" | "en" | null) {
  const cleaned = text
    .replace(/[（(]\s*مفهوم\s+فارسی\s*:[^)）]*[)）]/g, "")
    .replace(/[（(]\s*(?:Persian|English|فارسی|انگلیسی)[^)）]*[)）]/gi, "")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/[ \t]+\n/g, "\n")
    .trim();
  if (language !== "en") return cleaned;
  return cleaned
    .replace(/[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]+/g, " ")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

export function formatImageApproval(
  fields: { title: string; description: string; scenario: string },
  persian: boolean,
  artworkLanguage: "fa" | "en" | null = null,
) {
  const titleLabel = persian ? "عنوان" : "Title";
  const descriptionLabel = persian ? "توضیحات" : "Description";
  const scenarioLabel = persian ? "سناریو" : "Scenario";
  const intro = persian
    ? "این سناریو را برای تصویر در نظر می‌گیرم:"
    : "I will use this scenario for the image:";
  const ask = persian
    ? "این سناریو مورد تأیید شماست؟"
    : "Does this scenario look right?";
  const options = persian
    ? "OPTIONS: تأیید | نه، تغییر بده"
    : "OPTIONS: Approve | No, change it";
  const title = keepChosenArtworkCopy(fields.title, artworkLanguage);
  const description = keepChosenArtworkCopy(fields.description, artworkLanguage);
  return [
    intro,
    "",
    `${titleLabel}: ${clipField(title, 120)}`,
    `${descriptionLabel}: ${clipField(description, 420)}`,
    `${scenarioLabel}: ${clipField(fields.scenario, 700)}`,
    "",
    ask,
    options,
  ].join("\n");
}

/** Scenario approval when the user does not want a title or a description. */
export function formatSceneOnlyApproval(scenario: string, persian: boolean) {
  const scenarioLabel = persian ? "سناریو" : "Scenario";
  const intro = persian
    ? "این سناریو را برای تصویر در نظر می‌گیرم:"
    : "I will use this scenario for the image:";
  const ask = persian
    ? "این سناریو مورد تأیید شماست؟"
    : "Does this scenario look right?";
  const options = persian
    ? "OPTIONS: تأیید | نه، تغییر بده"
    : "OPTIONS: Approve | No, change it";
  const scene = scenario
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line && !/مورد تأیید|look right|^OPTIONS:/i.test(line))
    .join("\n");
  return [
    intro,
    "",
    `${scenarioLabel}: ${clipField(scene, 700)}`,
    "",
    ask,
    options,
  ].join("\n");
}

export function asksForFreshImage(text: string) {
  return /(?:تصویر|عکس)\s+جدید|از\s+(?:اول|نو)|شروع\s+از\s+اول|(?:^|[^\p{L}])(?:new|another)\s+image(?:[^\p{L}]|$)|from scratch|start over/iu.test(
    text,
  );
}

/** After an image exists, the next prompt edits it unless the user asks for a new one. */
export function promptEditsLatestImage(
  currentPrompt: string,
  priorTurns: SkillConversationTurn[],
) {
  const latestRequest = [...priorTurns.map((turn) => turn.prompt), currentPrompt]
    .reverse()
    .find((message) => message.trim() && !isGenerationChatter(message));
  if (latestRequest && asksForFreshImage(latestRequest)) return false;
  return priorTurns.some((turn) => recordsGeneratedImage(turn.answer));
}

function mediaScenarioQuestion(
  kind: "image" | "video",
  priorTurns: SkillConversationTurn[],
  currentPrompt: string,
  reply = "",
  productionText = "",
) {
  const messages = [...priorTurns.map((turn) => turn.prompt), currentPrompt];
  const persian =
    resolveUserFacingLanguage({
      currentRequest: currentPrompt,
      conversationText: priorTurns
        .map((turn) => `${turn.prompt}\n${turn.answer}`)
        .join("\n"),
    }).languageCode === "fa";
  const fromUser = [...messages]
    .reverse()
    .find((message) => !isVideoIntakeAnswer(message));
  const fields = labeledScenarioFields(`${reply}\n${productionText}`);
  const priorFields = priorTurns.map((turn) => labeledScenarioFields(turn.answer));
  const concept =
    fields.concept ||
    [...priorFields].reverse().find((item) => item.concept)?.concept ||
    creativeConceptBody(reply);
  const description =
    fields.description ||
    [...priorFields].reverse().find((item) => item.description)?.description ||
    "";
  const scene =
    sceneWithoutProductionLock(reply) || sceneWithoutProductionLock(productionText);
  const revision = isGenerationChatter(currentPrompt) ? "" : currentPrompt.trim();
  const parts: string[] = [];
  for (const part of [
    earlierScenarioText(priorTurns),
    concept,
    description,
    scene,
    isBriefMetaRequest(revision) ? "" : revision,
    revision ? "" : (fromUser ?? ""),
  ]) {
    pushScenarioPart(parts, withoutBriefMetaLines(sheetLanguageText(part, persian)));
  }
  if (parts.length === 0) {
    pushScenarioPart(
      parts,
      withoutBriefMetaLines(revision || (fromUser ?? "")),
    );
  }
  const story = parts.join("\n\n").trim();
  const media =
    kind === "video"
      ? persian
        ? "ویدیو"
        : "video"
      : persian
        ? "تصویر"
        : "image";
  if (!story) {
    return persian
      ? kind === "video"
        ? "ویدیو چه اتفاقی را نشان بدهد؟ سناریو یا ایده را بنویسید. قبل از ساخت، همان سناریو را برای تأیید برمی‌گردانم."
        : "تصویر چه چیزی را نشان بدهد؟ سناریو یا ایده را بنویسید. قبل از ساخت، همان سناریو را برای تأیید برمی‌گردانم."
      : kind === "video"
        ? "What should happen in the video? Write the scenario or idea. I will show it back for confirmation before generating."
        : "What should the image show? Write the scenario or idea. I will show it back for confirmation before generating.";
  }
  const shown = story.length > 700 ? `${story.slice(0, 700).trim()}…` : story;
  const options = persian
    ? "OPTIONS: تأیید | نه، تغییر بده"
    : "OPTIONS: Approve | No, change it";
  if (kind === "image") {
    const proposed = parseProposedImageBrief(`${reply}\n${productionText}\n${story}`);
    const scenario = clipField(
      [scene, shown].filter((part) => part && !isBriefMetaRequest(part)).join("\n\n") ||
        shown,
      700,
    );
    const title = clipField(
      proposed?.title || shortTitleFrom(concept || scenario || shown),
      96,
    );
    let imageDescription = clipField(
      proposed?.description || description || concept || "",
      420,
    );
    if (!imageDescription || imageDescription === title) imageDescription = scenario || shown;
    const change =
      revision && !isBriefMetaRequest(revision) ? revision : "";
    const baseScenario = proposed?.scenario || scenario || imageDescription;
    const nextScenario =
      change && !baseScenario.includes(change)
        ? clipField(`${baseScenario}\n${change}`, 700)
        : baseScenario;
    return formatImageApproval(
      {
        title: title || imageDescription,
        description: imageDescription,
        scenario: nextScenario,
      },
      persian,
      readGenerationReadiness(messages).language,
    );
  }
  return persian
    ? `این سناریو را برای ${media} در نظر می‌گیرم:\n\n${shown}\n\nاین سناریو مورد تأیید شماست؟\n${options}`
    : `I will use this scenario for the ${media}:\n\n${shown}\n\nDoes this scenario look right?\n${options}`;
}

function holdsVisualScenario(skillKey: string | null | undefined) {
  const key = skillKey ?? "";
  return !/calendar|copywriter|campaign|knowledge|social/i.test(key);
}

const PRODUCTION_BRIEF =
  /PRODUCT PHOTO LOCK|(?:^|\n)\s*Scene:|(?:^|\n)\s*Text panel:/i;

/** A production lock is for the image API. It is not the scenario the user confirms. */
export function isProductionBrief(text: string) {
  return PRODUCTION_BRIEF.test(text);
}

function sceneWithoutProductionLock(text: string) {
  const scene = text
    .match(/(?:^|\n)\s*Scene:\s*([\s\S]+?)(?=\n\s*Text panel:|$)/i)?.[1]
    ?.trim();
  if (scene && !PRODUCTION_BRIEF.test(scene)) return scene;
  const produced = deliveredVisualPrompt(text);
  if (produced && !isProductionBrief(produced)) return produced;
  return "";
}

function matchesSheetLanguage(text: string, persian: boolean) {
  const value = text.trim();
  if (!value) return false;
  return persian ? containsPersian(value) : !containsPersian(value);
}

function replyProducesVisual(
  kind: "image" | "video",
  reply: string,
  productionText: string,
) {
  if (isProductionBrief(reply) || isProductionBrief(productionText)) return true;
  if (kind === "video") {
    const videoLine = /(?:^|\n)\s*VIDEO:\s*\S/i.test(reply);
    if (videoLine && deliveredVisualPrompt(reply)) return true;
    return Boolean(productionText.trim());
  }
  if (productionText.trim()) return true;
  if (/(?:^|\n)\s*VIDEO:\s*\S/i.test(reply) && !readyImagePrompt(reply)) return false;
  return Boolean(readyImagePrompt(reply) || deliveredVisualPrompt(reply));
}

/** Image and video skills show a scenario and wait for confirmation before PROMPT: or VIDEO: can generate. */
export function visualScenarioHold({
  kind,
  skillKey,
  currentPrompt,
  priorTurns,
  reply,
  productionText = "",
}: {
  kind: "image" | "video";
  skillKey?: string | null;
  currentPrompt: string;
  priorTurns: SkillConversationTurn[];
  reply: string;
  productionText?: string;
}) {
  if (!holdsVisualScenario(skillKey)) return null;
  if (kind === "image" && promptEditsLatestImage(currentPrompt, priorTurns)) return null;
  if (!replyProducesVisual(kind, reply, productionText)) return null;
  if (videoScenarioApproved(priorTurns, currentPrompt)) return null;
  return mediaScenarioQuestion(
    kind,
    priorTurns,
    currentPrompt,
    reply,
    productionText,
  );
}

/**
 * After a scenario was confirmed or an image was generated, a new chat
 * description must be shown and confirmed before the next image.
 */
export function imageFollowUpScenarioHold({
  skillKey,
  currentPrompt,
  priorTurns,
}: {
  skillKey?: string | null;
  currentPrompt: string;
  priorTurns: SkillConversationTurn[];
}) {
  if (!holdsVisualScenario(skillKey) || isGenerationChatter(currentPrompt)) return null;
  if (promptEditsLatestImage(currentPrompt, priorTurns)) return null;
  const generated = priorTurns.some((turn) => recordsGeneratedImage(turn.answer));
  if (!generated && !isSceneRevision(currentPrompt)) return null;
  const confirmed = priorTurns.some((turn, index) => {
    if (!proposesVideoScenario(turn.answer)) return false;
    return priorTurns
      .slice(index + 1)
      .some((later) => confirmsShownScenario(later.prompt));
  });
  if (!confirmed && !generated) return null;
  const latest = [...priorTurns].reverse().find((turn) => turn.answer.trim());
  return mediaScenarioQuestion(
    "image",
    priorTurns,
    currentPrompt,
    latest?.answer ?? "",
    "",
  );
}

/** Video skills must collect a scenario and a confirmation before VIDEO: can generate. */
export function videoDirectorGenerationHold(
  skillKey: string | null | undefined,
  currentPrompt: string,
  priorTurns: SkillConversationTurn[],
  reply: string,
) {
  return visualScenarioHold({
    kind: "video",
    skillKey,
    currentPrompt,
    priorTurns,
    reply,
  });
}

export function parseSkillTurn(raw: string, fallbackPrompt: string): SkillTurn {
  const text = raw.trim();
  if (!text) return { kind: "prompt", prompt: fallbackPrompt };

  const produced = productionPrompt(text);
  if (produced) return { kind: "prompt", prompt: produced };

  if (QUESTION_PREFIX.test(text)) {
    const question = text.replace(QUESTION_PREFIX, "").trim();
    if (question) return { kind: "question", question };
  }

  if (PROMPT_PREFIX.test(text)) {
    const prompt = text.replace(PROMPT_PREFIX, "").trim();
    return { kind: "prompt", prompt: prompt || fallbackPrompt };
  }

  if (isUnprefixedSkillQuestion(text)) {
    return { kind: "question", question: text };
  }

  return { kind: "reply", reply: text };
}

export type ChatSuggestionGroup = {
  label: string;
  options: string[];
};

export const singleChoiceQuestionRule =
  "Add suggestion buttons for product choices, time of day, audience category, and format/platform. For time of day, add one final line with exactly these four options once each: OPTIONS: morning | afternoon | evening | night (or in Persian: صبح | بعدازظهر | عصر | شب). Never repeat night/شب, and never invent a fifth time. Prefer one of those times; if the user types another clear time, accept it. For audience category, add an OPTIONS line with the skill's audience choices (or Doctors & Specialists | Patients | Patient Caregivers | Healthy & Wellness Individuals / پزشکان و متخصصان | بیماران | همراهان و مراقبان بیمار | افراد سلامت‌محور و علاقه‌مند به تندرستی). Those OPTIONS are suggestions, not a closed whitelist — if the user types a different audience in chat or the custom field (for example ورزشکاران), accept that answer and continue. For format/platform, add an OPTIONS line such as Instagram Post | Instagram Story | Reel Cover | Square Post | Landscape Banner (or پست اینستاگرام | استوری اینستاگرام | کاور ریلز | پست مربعی | بنر افقی). Prefer one option; accept a clear typed format too. For products already named in the skill package or visual roster, ask with an OPTIONS line of every existing product name; write each product name once, such as memowell or strowell, and do not repeat it as Name — @name. The user may pick one or more products. Do not invent product names that are not already in the feed. After any non-empty user reply to a choice question, never ask that same question again. Do not add an OPTIONS line for any other question, including clothing, accessories, doctor appearance, character look, headline, copy, or open questions. For those questions, ask in words, name the real alternatives inside the sentence, and let the user type the answer. Never say choose from the options below, از گزینه‌های زیر, or یکی از گزینه‌ها unless this reply also includes a valid OPTIONS line.";

const PRODUCT_CHOICE_TOPIC =
  /which products?|what products?|products? should|کدام محصول(?:‌ها|ها)?|برای کدام محصول|محصول(?:‌ها|ها)?\s*(?:را|رو)?\s*(?:انتخاب|می‌خواه|میخواه)|packaging|بسته‌?بندی/i;

const TIME_CHOICE_TOPIC =
  /time of day|زمان(?:\s*روز)?|چه زمانی از روز|کدام زمان|در (?:چه|کدام) (?:زمان|ساعت)|صبح یا بعدازظهر|morning or afternoon/i;

export const AUDIENCE_CHOICE_TOPIC =
  /audience(?:\s+categor(?:y|ies))?|target audience|who is this for|which audience|نوع مخاطب|دسته(?:\s*بندی)?\s*مخاطب|مخاطب(?:\s*هدف)?|برای چه مخاطب|کدام مخاطب|پزشکان و متخصصان|بیماران|همراهان و مراقبان/i;

export const FORMAT_CHOICE_TOPIC =
  /(?:which|what|choose|select).{0,40}(?:format|platform|channel|deliverable|dimensions|aspect ratio)|(?:deliverable|output|image|post)\s*format|instagram(?:\s*(?:post|story|reel|poster))?|reel(?:\s*cover)?|square post|landscape banner|فرمت(?:\s*(?:خروجی|تصویر|پست|اینستا(?:گرام)?))?|قالب(?:\s*(?:خروجی|تصویر))?|پلتفرم|کانال انتشار|اینستاگرام|استوری اینستا(?:گرام)?|پست اینستا(?:گرام)?|کاور ریلز|بنر افقی|نسبت تصویر|ابعاد(?:\s*تصویر)?|کدام\s*(?:فرمت|قالب|پلتفرم|خروجی)/i;

const TIME_CHOICE_OPTION =
  /^(?:morning|afternoon|evening|night|صبح|بعدازظهر|ظهر|عصر|شب[\u064B-\u0652]*)$/i;

const AUDIENCE_CHOICE_OPTION =
  /^(?:doctors?\s*(?:&|and)?\s*specialists?|patients?|patient\s*caregivers?|caregivers?|healthy(?:\s*&?\s*wellness)?(?:\s*individuals?)?|پزشکان(?:\s*و\s*متخصصان)?|بیماران|همراهان(?:\s*و\s*مراقبان(?:\s*بیمار)?)?|مراقبان|افراد\s*سلامت[\u200c\-]?محور(?:\s*و\s*علاقه[\u200c\-]?مند\s*به\s*تندرستی)?)$/i;

const FORMAT_CHOICE_OPTION =
  /^(?:instagram\s*post|instagram\s*story|ig\s*post|ig\s*story|story|reel(?:\s*cover)?|square(?:\s*post)?|landscape(?:\s*(?:banner|presentation))?|banner|پست\s*اینستا(?:گرام)?|استوری(?:\s*اینستا(?:گرام)?)?|کاور\s*ریلز|پست\s*مربعی|بنر(?:\s*افقی)?|مربع)$/i;

export function allowsChatSuggestionButtons(
  text: string,
  options: string[] = [],
) {
  if (
    PRODUCT_CHOICE_TOPIC.test(text) ||
    TIME_CHOICE_TOPIC.test(text) ||
    AUDIENCE_CHOICE_TOPIC.test(text) ||
    FORMAT_CHOICE_TOPIC.test(text)
  ) {
    return true;
  }
  if (options.length < 2) return false;
  if (options.every((option) => TIME_CHOICE_OPTION.test(option.trim()))) {
    return true;
  }
  if (options.every((option) => AUDIENCE_CHOICE_OPTION.test(option.trim()))) {
    return true;
  }
  if (options.every((option) => FORMAT_CHOICE_OPTION.test(option.trim()))) {
    return true;
  }
  return false;
}

export function choiceSelectionMode(
  answer: string,
  options: string[] = extractChatSuggestions(answer).flatMap((group) => group.options),
): "single" | "multi" {
  if (
    TIME_CHOICE_TOPIC.test(answer) ||
    AUDIENCE_CHOICE_TOPIC.test(answer) ||
    FORMAT_CHOICE_TOPIC.test(answer)
  ) {
    return "single";
  }
  if (
    options.length >= 2 &&
    (options.every((option) => TIME_CHOICE_OPTION.test(option.trim())) ||
      options.every((option) => AUDIENCE_CHOICE_OPTION.test(option.trim())) ||
      options.every((option) => FORMAT_CHOICE_OPTION.test(option.trim())))
  ) {
    return "single";
  }
  return "multi";
}

function normalizeChoiceToken(value: string) {
  return value
    .trim()
    .toLowerCase()
    .replace(/[\u06F0-\u06F9]/g, (digit) =>
      String(digit.charCodeAt(0) - 0x06f0),
    )
    .replace(/[\u0660-\u0669]/g, (digit) =>
      String(digit.charCodeAt(0) - 0x0660),
    )
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Map typed "..." answers onto the canonical OPTIONS label when possible. */
export function resolveSuggestionInput(raw: string, options: string[]) {
  const typed = raw.trim();
  if (!typed || options.length === 0) return typed;
  const normalizedTyped = normalizeChoiceToken(typed);
  if (!normalizedTyped) return typed;

  const indexed = normalizedTyped.match(/^(?:option|گزینه)?\s*(\d{1,2})$/i);
  if (indexed) {
    const index = Number.parseInt(indexed[1] ?? "", 10) - 1;
    if (index >= 0 && index < options.length) return options[index]!;
  }

  const exact = options.find(
    (option) => normalizeChoiceToken(option) === normalizedTyped,
  );
  if (exact) return exact;

  const starts = options.filter((option) => {
    const normalized = normalizeChoiceToken(option);
    return (
      normalized.startsWith(normalizedTyped) ||
      normalizedTyped.startsWith(normalized)
    );
  });
  if (starts.length === 1) return starts[0]!;

  const contained = options.filter((option) => {
    const normalized = normalizeChoiceToken(option);
    return (
      normalized.includes(normalizedTyped) ||
      normalizedTyped.includes(normalized)
    );
  });
  if (contained.length === 1) return contained[0]!;

  return typed;
}

export function resolveSuggestionReply(
  selected: string[],
  typed: string,
  options: string[],
  joiner = ", ",
) {
  const parts = [
    ...selected.map((item) => resolveSuggestionInput(item, options)),
    ...(typed.trim() ? [resolveSuggestionInput(typed, options)] : []),
  ].filter(Boolean);
  return [...new Set(parts)].join(joiner).trim();
}

export const typedChatQuestionRule =
  "Ask that question in words and name the real alternatives in the sentence. Wait for the user to type the answer in chat. Do not add an OPTIONS line and do not offer choice buttons. Never say choose from the options below or از گزینه‌های زیر when no options are listed. If the user asks what exists, answer only the category they asked about. A product question lists only products. A character question lists only characters. A size question lists only sizes. A media-type question lists only media types. Do not add the other lists. Do not ask them to pick one for a poster or any other deliverable. Ask which ones to use only when the user wants a finished image, film, or poster and has not named one. Do not invent names that are not already in the feed.";

export function choiceQuestionRule() {
  return chatItemSuggestionsEnabled()
    ? singleChoiceQuestionRule
    : typedChatQuestionRule;
}

const OPTIONS_LINE = /^\s*OPTIONS:\s*(.+)\s*$/i;
const CHOICE_SPLIT = /\s*,\s*|،\s*|\s+\bor\b\s+|\s+یا\s+/i;
const MAX_SUGGESTION_GROUPS = 4;

function formatOptionsAsPlainText(raw: string, persian: boolean) {
  const options = normalizeSuggestionOptions(raw.split("|"));
  if (options.length < 2) return "";
  const joiner = persian ? "، " : ", ";
  const label = persian ? "گزینه‌ها" : "Options";
  return `${label}: ${options.join(joiner)}`;
}

function stripEmptyOptionPointers(text: string) {
  return text
    .split("\n")
    .map((line) => {
      if (!line.trim()) return "";
      return line
        .replace(
          /(?:لطفا[\u064B-\u0652\u0670]?\s*)?(?:یکی\s+)?(?:از\s+)?گزینه[\u200c]?های\s+زیر(?:\s+را)?\s*(?:انتخاب کنید|برگزینید)?\s*:?\s*/giu,
          "",
        )
        .replace(
          /(?:please\s+)?(?:choose|select|pick)(?:\s+one)?(?:\s+from)?(?:\s+the)?\s+options(?:\s+below)?\s*:?\s*/gi,
          "",
        )
        .replace(/^(?:از|لطفا[\u064B-\u0652\u0670]?)\s*$/u, "")
        .trim();
    })
    .filter((line, index, lines) => {
      if (line.length > 0) return true;
      // Keep intentional blank separators; drop blanks left by stripped pointer lines.
      const prev = lines[index - 1];
      const next = lines[index + 1];
      return Boolean(prev?.length) && Boolean(next?.length);
    })
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function hideChatSuggestionSource(text: string) {
  const parsed = parseSuggestionMessage(text);
  const options = parsed.groups.flatMap((group) => group.options);
  if (!allowsChatSuggestionButtons(text, options)) {
    const persian = containsPersian(text);
    const visible = text
      .split("\n")
      .map((line) => {
        const match = line.trim().match(OPTIONS_LINE);
        if (!match?.[1]) return line;
        const plain = formatOptionsAsPlainText(match[1], persian);
        return plain.length > 0 ? plain : null;
      })
      .filter((line): line is string => line !== null)
      .join("\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
    return stripEmptyOptionPointers(visible);
  }
  const hidden = new Set(parsed.hideLineIndexes);
  return text
    .split("\n")
    .filter((_, index) => !hidden.has(index))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function extractChatSuggestions(text: string): ChatSuggestionGroup[] {
  const groups = parseSuggestionMessage(text).groups;
  const options = groups.flatMap((group) => group.options);
  if (!allowsChatSuggestionButtons(text, options)) return [];
  return groups;
}

const SKILL_SECTION_HEADING =
  /^(?:#{1,6}\s*)?(?:\*{1,2}\s*)?(creative concept|selected headline|supporting copy|claim limits?|final (?:image|video) prompt|مفهوم خلاقانه|تیتر انتخاب‌شده|متن پشتیبان|حدود ادعا|محدودیت(?:‌ها|ها)?ی?\s*ادعا|پرامپت نهایی (?:تصویر|ویدیو|فیلم))\s*:?\s*(?:\*{1,2})?\s*$/i;
const PERSIAN_SKILL_HEADING: Record<string, string> = {
  "creative concept": "مفهوم خلاقانه",
  "selected headline": "تیتر انتخاب‌شده",
  "supporting copy": "متن پشتیبان",
  "claim limits": "محدودیت‌های ادعا",
  "claim limit": "محدودیت‌های ادعا",
  concept: "مفهوم خلاقانه",
  headline: "تیتر انتخاب‌شده",
  copy: "متن پشتیبان",
  claims: "محدودیت‌های ادعا",
};
const MACHINE_REPLY_LINE =
  /^\s*(?:[*_`>\-\d.)\s]*)?(?:(?:PROMPT|VIDEO|SKILL)\s*:|SKILL_READ\b)/i;
const MACHINE_REPLY_BLOCK =
  /(?:^|\n)\s*(?:SKILL_READ|PROMPT|VIDEO)\s*:[\s\S]*$/i;

function containsPersian(text: string) {
  return /[\u0600-\u06FF]/.test(text);
}

export function userFacingSkillText(text: string) {
  return text
    .split("\n")
    .filter((line) => !MACHINE_REPLY_LINE.test(line))
    .join("\n")
    .replace(/\bSKILL_READ\b\s*:?\s*(?:complete)?/gi, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function persianRewriteSource(text: string) {
  const facing = userFacingSkillText(text);
  if (containsPersian(facing)) return "";
  const lines = facing.split("\n").map((line) => line.trim()).filter(Boolean);
  if (lines.length === 1 && /^SKILL:\s*\S+/i.test(lines[0])) return "";
  if (facing.length >= 40) return facing;
  return deliveredVisualPrompt(text) || facing;
}

export function englishRewriteSource(text: string) {
  const facing = userFacingSkillText(text);
  if (!facing || !containsPersian(facing)) return "";
  const lines = facing.split("\n").map((line) => line.trim()).filter(Boolean);
  if (lines.length === 1 && /^SKILL:\s*\S+/i.test(lines[0])) return "";
  return facing;
}

export function attachUserFacingScene(raw: string, scene: string) {
  const next = scene.trim();
  if (!next) return raw.trim();
  const suffix = raw.match(MACHINE_REPLY_BLOCK)?.[0]?.trim() ?? "";
  if (suffix) return `${next}\n\n${suffix}`.replace(/\n{3,}/g, "\n\n").trim();
  const prompt = deliveredVisualPrompt(raw);
  if (!prompt) return next;
  return `${next}\n\nSKILL_READ: complete\nPROMPT: ${prompt}`.trim();
}

export function attachPersianUserFacingScene(raw: string, persianScene: string) {
  if (!containsPersian(persianScene)) return raw.trim();
  return attachUserFacingScene(raw, persianScene);
}

function skillSectionKind(label: string) {
  const key = label.toLowerCase();
  if (/final (?:image|video) prompt|پرامپت نهایی/.test(key)) return "prompt";
  if (/headline|تیتر/.test(key)) return "headline";
  if (/supporting|پشتیبان/.test(key)) return "copy";
  if (/claim|ادعا/.test(key)) return "claims";
  if (/concept|خلاقانه/.test(key)) return "concept";
  return "other";
}

function normalizeSkillParagraph(text: string) {
  return text
    .replace(/\u200c/g, "")
    .replace(
      /^(?:#{1,6}\s*)?(?:\*{1,2}\s*)?(?:مفهوم خلاقانه|تیتر انتخاب‌شده|متن پشتیبان|حدود ادعا|محدودیت(?:‌ها|ها)?ی?\s*ادعا|creative concept|selected headline|supporting copy|claim limits?)\s*:?\s*(?:\*{1,2})?\s*$/gim,
      "",
    )
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

const REVIEW_HEADING =
  /^(?:#{1,6}\s*)?(?:preflight|quality review|checklist|بازبینی|بررسی کیفیت)\b/i;

/** Drop a shared preflight that restates checks already written earlier in the reply. */
export function dropRepeatedReviewSections(text: string) {
  const lines = text.replace(/\n{3,}/g, "\n\n").split("\n");
  const headings = lines.flatMap((line, index) =>
    REVIEW_HEADING.test(line.trim()) ? [index] : [],
  );
  if (headings.length < 2) return text.trim();
  const start = headings[headings.length - 1] ?? 0;
  const heading = lines[start] ?? "";
  const level = heading.match(/^(#+)/)?.[1].length ?? 6;
  let end = lines.length;
  for (let index = start + 1; index < lines.length; index += 1) {
    const mark = lines[index]?.match(/^(#+)\s/);
    if (mark && mark[1].length <= level) {
      end = index;
      break;
    }
  }
  const recap = /مشترک|shared|common|مجموعه/i.test(heading);
  const earlier = normalizeSkillParagraph(lines.slice(0, start).join("\n"));
  const bullets = lines.slice(start + 1, end).filter((line) => /^\s*[-*]\s+/.test(line));
  const repeated = bullets.filter((line) => {
    const key = normalizeSkillParagraph(line.replace(/^\s*[-*]\s+/, ""));
    return key.length >= 12 && earlier.includes(key);
  });
  if (!recap && repeated.length < Math.ceil(Math.max(bullets.length, 1) * 0.6)) {
    return text.trim();
  }
  return [...lines.slice(0, start), ...lines.slice(end)]
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Collapse identical creative-brief blocks the model re-emitted in one reply. */
export function dedupeRepeatedSkillReply(text: string) {
  const parts = text
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .split(/\n{2,}/)
    .map((part) => part.trim())
    .filter(Boolean);
  if (parts.length < 2) return dropRepeatedReviewSections(text);
  const kept: string[] = [];
  const seen = new Set<string>();
  for (const part of parts) {
    const key = normalizeSkillParagraph(part);
    if (key.length >= 24 && seen.has(key)) continue;
    if (key.length >= 24) seen.add(key);
    kept.push(part);
  }
  return dropRepeatedReviewSections(kept.join("\n\n")).trim();
}

export function hasCreativeBrief(answer: string) {
  return /(?:مفهوم خلاقانه|تیتر انتخاب‌شده|متن پشتیبان|حدود ادعا|محدودیت(?:‌ها|ها)?ی?\s*ادعا|creative concept|selected headline|supporting copy|claim limits?)/i.test(
    answer,
  );
}

const COPY_DRAFT_HEADING =
  /(?:^|\n)\s*(?:#{1,6}\s*)?(?:\*\*)?(?:copy|rationale|review flags)\s*(?:\*\*)?\s*$|(?:^|\n)\s*CTA\s*:/im;

/** A finished copy block, such as Copy / Rationale / Review flags, before the next generation. */
export function isCopyDraft(answer: string) {
  const shown = userFacingSkillText(answer).trim();
  if (shown.length < 80 || deliveredVisualPrompt(answer)) return false;
  return COPY_DRAFT_HEADING.test(shown);
}

/** Drop the trailing confirm-or-edit question so the file keeps only the copy. */
export function withoutCopyNextStep(text: string) {
  const parts = text.trim().split(/\n{2,}/);
  const last = parts[parts.length - 1] ?? "";
  const ours = /گام بعدی:|Next step:/i.test(last);
  const asked =
    last.length < 280 &&
    /[?؟]/.test(last) &&
    /تأیید|تایید|confirm|ویرایش|edit/i.test(last);
  if (ours || asked) parts.pop();
  return parts.join("\n\n").trim();
}

export function copyNextStepKind(...keys: Array<string | null | undefined>) {
  const hay = keys.filter(Boolean).join(" ");
  if (/video/i.test(hay)) return "video" as const;
  if (/image|graphic|poster|visual[\s_-]*brief/i.test(hay)) return "image" as const;
  if (
    /copy|social|calendar|campaign|identity|knowledge|scientific|creative|orchestrat|publication/i.test(
      hay,
    )
  ) {
    return "file" as const;
  }
  return "next" as const;
}

export function copyNextStepQuestion(
  prompt: string,
  kind: "image" | "video" | "file" | "next",
  copy = "",
  conversationText = "",
) {
  const spoken = resolveUserFacingLanguage({
    currentRequest: prompt,
    conversationText,
  }).languageCode;
  const persian = conversationText
    ? spoken === "fa"
    : /[\u0600-\u06FF]/.test(copy) || spoken === "fa";
  if (persian) {
    if (kind === "image") {
      return "گام بعدی: ساخت تصویر است. این متن را تأیید می‌کنید؟ برای تغییر، متن را ویرایش کنید.";
    }
    if (kind === "video") {
      return "گام بعدی: ساخت ویدیو است. این متن را تأیید می‌کنید؟ برای تغییر، متن را ویرایش کنید.";
    }
    if (kind === "file") {
      return "گام بعدی: ساخت فایل دانلود است. این متن را تأیید می‌کنید؟ برای تغییر، متن را ویرایش کنید.";
    }
    return "گام بعدی پس از این متن است. این متن را تأیید می‌کنید؟ برای تغییر، متن را ویرایش کنید.";
  }
  if (kind === "image") {
    return "Next step: generate the image. Confirm this copy? To change it, edit the text.";
  }
  if (kind === "video") {
    return "Next step: generate the video. Confirm this copy? To change it, edit the text.";
  }
  if (kind === "file") {
    return "Next step: save the download file. Confirm this copy? To change it, edit the text.";
  }
  return "Next step: continue from this copy. Confirm this copy? To change it, edit the text.";
}

/** Keep the copy visible and add the confirm-or-edit question when the model stopped without one. */
export function withCopyNextStep(
  answer: string,
  prompt: string,
  kind: "image" | "video" | "file" | "next",
  conversationText = "",
) {
  const shown = userFacingSkillText(answer).trim();
  if (!isCopyDraft(shown) || deliveredVisualPrompt(answer)) return answer;
  if (/گام بعدی:|Next step:/i.test(shown)) return answer;
  const body = withoutCopyNextStep(shown);
  if (body.length < shown.length) return answer;
  return `${body}\n\n${copyNextStepQuestion(prompt, kind, shown, conversationText)}`;
}

export function creativeBriefFingerprint(text: string) {
  return normalizeSkillParagraph(userFacingSkillText(text)).slice(0, 480);
}

export function isRepeatedCreativeBrief(reply: string, priorAnswer: string) {
  if (!hasCreativeBrief(priorAnswer)) return false;
  if (deliveredVisualPrompt(reply)) return false;
  const next = creativeBriefFingerprint(reply);
  const prior = creativeBriefFingerprint(priorAnswer);
  if (next.length < 24 || prior.length < 24) return false;
  if (next === prior) return true;
  const needle = prior.slice(0, Math.min(160, prior.length));
  const head = next.slice(0, Math.min(160, next.length));
  return next.includes(needle) || prior.includes(head);
}

/**
 * When the user confirms a creative brief that still has no PROMPT/VIDEO line,
 * push the skill to production instead of re-printing the same brief.
 */
export function creativeBriefApprovalFollowUp(
  currentPrompt: string,
  priorTurns: SkillConversationTurn[],
) {
  if (!isScenarioApproval(currentPrompt)) return null;
  if (approvedVisualPrompt(currentPrompt, priorTurns)) return null;
  const latest = [...priorTurns].reverse().find((turn) => turn.answer.trim());
  if (!latest?.answer.trim()) return null;
  if (!hasCreativeBrief(latest.answer) && !isCopyDraft(latest.answer)) return null;
  if (deliveredVisualPrompt(latest.answer)) return null;
  return [
    "The user sent تأیید / yes / approve.",
    "Do not repeat the copy, concept, headline, supporting copy, or claim limits.",
    "تأیید counts only after skill reading is finished.",
    "If a required skill line is still unanswered, ask that line and do not write PROMPT: or VIDEO:.",
    "After skill reading is finished, continue from the approved copy and write SKILL_READ: complete plus one English PROMPT: or VIDEO: line.",
  ].join(" ");
}

export function isSelectableChoiceQuestion(text: string) {
  const trimmed = text.trim();
  if (!trimmed || deliveredVisualPrompt(trimmed)) return false;
  if (
    AUDIENCE_CHOICE_TOPIC.test(trimmed) ||
    TIME_CHOICE_TOPIC.test(trimmed) ||
    FORMAT_CHOICE_TOPIC.test(trimmed) ||
    PRODUCT_CHOICE_TOPIC.test(trimmed)
  ) {
    return true;
  }
  if (/^\s*OPTIONS\s*:/im.test(trimmed)) return true;
  return extractChatSuggestions(trimmed).some((group) => group.options.length >= 2);
}

function choiceQuestionTopic(
  text: string,
): "audience" | "time" | "format" | "product" | "other" | null {
  if (!isSelectableChoiceQuestion(text)) return null;
  if (AUDIENCE_CHOICE_TOPIC.test(text)) return "audience";
  if (TIME_CHOICE_TOPIC.test(text)) return "time";
  if (FORMAT_CHOICE_TOPIC.test(text)) return "format";
  if (PRODUCT_CHOICE_TOPIC.test(text)) return "product";
  return "other";
}

/** When the latest skill turn asked a choice and the user just answered, force progress. */
export function answeredChoiceFollowUp(
  currentPrompt: string,
  priorTurns: SkillConversationTurn[],
) {
  const answer = currentPrompt.trim();
  if (!answer) return null;
  if (isScenarioApproval(answer)) return null;
  // Retries already include this instruction — keep their CRITICAL wording.
  if (/already answered the previous choice question/i.test(answer)) return null;
  const latest = [...priorTurns].reverse().find((turn) => turn.answer.trim());
  if (!latest?.answer.trim() || !isSelectableChoiceQuestion(latest.answer)) {
    return null;
  }
  if (deliveredVisualPrompt(latest.answer)) return null;
  return [
    `The user already answered the previous choice question with: "${answer}".`,
    "Accept that answer even when it is not one of the OPTIONS labels — custom typed answers are valid.",
    "Do not ask the same choice question again.",
    "Continue to the next unanswered required skill step, or write SKILL_READ: complete plus PROMPT:/VIDEO: when production is allowed.",
  ].join(" ");
}

export function isRepeatedChoiceQuestion(reply: string, priorAnswer: string) {
  if (!isSelectableChoiceQuestion(priorAnswer) || !isSelectableChoiceQuestion(reply)) {
    return false;
  }
  const priorTopic = choiceQuestionTopic(priorAnswer);
  const nextTopic = choiceQuestionTopic(reply);
  if (priorTopic && nextTopic && priorTopic !== "other" && priorTopic === nextTopic) {
    return true;
  }
  const prior = normalizeSkillParagraph(presentUserQuestion(priorAnswer));
  const next = normalizeSkillParagraph(presentUserQuestion(reply));
  if (prior.length < 12 || next.length < 12) return false;
  const needle = prior.slice(0, Math.min(48, prior.length));
  return prior === next || next.includes(needle) || prior.includes(next.slice(0, 48));
}

export function shouldRetryAfterRepeatedChoice({
  currentPrompt,
  priorTurns,
  reply,
}: {
  currentPrompt: string;
  priorTurns: SkillConversationTurn[];
  reply: string;
}) {
  if (!answeredChoiceFollowUp(currentPrompt, priorTurns)) return false;
  if (deliveredVisualPrompt(reply) || readyImagePrompt(reply) || readyVideoPrompt(reply)) {
    return false;
  }
  const latest = [...priorTurns].reverse().find((turn) => turn.answer.trim());
  if (!latest?.answer.trim()) return false;
  return isRepeatedChoiceQuestion(reply, latest.answer);
}

/** True when approval should force a produce pass because the model only reprinted the brief. */
export function shouldForceProduceAfterBriefApproval({
  currentPrompt,
  priorTurns,
  reply,
}: {
  currentPrompt: string;
  priorTurns: SkillConversationTurn[];
  reply: string;
}) {
  if (!creativeBriefApprovalFollowUp(currentPrompt, priorTurns)) return false;
  if (deliveredVisualPrompt(reply) || readyImagePrompt(reply) || readyVideoPrompt(reply)) {
    return false;
  }
  const latest = [...priorTurns].reverse().find((turn) => turn.answer.trim());
  if (!latest?.answer.trim()) return false;
  return (
    isRepeatedCreativeBrief(reply, latest.answer) ||
    (hasCreativeBrief(reply) && !deliveredVisualPrompt(reply)) ||
    (isCopyDraft(latest.answer) &&
      isCopyDraft(reply) &&
      !deliveredVisualPrompt(reply))
  );
}

export function briefProductionSeed(priorTurns: SkillConversationTurn[]) {
  const latest = [...priorTurns].reverse().find((turn) => turn.answer.trim());
  if (!latest?.answer.trim()) return "";
  if (!hasCreativeBrief(latest.answer) && !isCopyDraft(latest.answer)) return "";
  if (isCopyDraft(latest.answer) && !hasCreativeBrief(latest.answer)) {
    return withoutCopyNextStep(userFacingSkillText(latest.answer));
  }
  const brief = briefFromAnswer(latest.answer);
  const lines = [
    brief.concept ? `Creative concept: ${brief.concept}` : "",
    brief.headline ? `Selected headline: ${brief.headline}` : "",
    brief.copy ? `Supporting copy: ${brief.copy}` : "",
    brief.claims ? `Claim limits: ${brief.claims}` : "",
    userFacingSkillText(latest.answer),
  ].filter(Boolean);
  return lines.join("\n\n").trim();
}

function normalizeUserText(text: string) {
  return text
    .trim()
    .replace(/\u200c/g, "")
    .replace(/ي/g, "ی")
    .replace(/ك/g, "ک");
}

export function imageEditPrompt(instruction: string) {
  const change = instruction.trim();
  const body = change.startsWith("Edit the attached current image.")
    ? change
    : `Edit the attached current image. Apply only this change: ${change}.`;
  const lock =
    "Keep the exact title and description already painted in the image. Change that painted text only when the user asked for new text, a new description, or another wording change. If the user names products, show those products and place them where the user described. Do not keep a different product. Do not write a new scenario. Do not add a Kondor logo or a product logo unless the user asked for that logo.";
  if (/Keep the exact title and description already painted/i.test(body)) return body;
  return `${body} ${lock}`;
}

export function isBuildCommand(text: string) {
  const value = normalizeUserText(text);
  if (!value || value.length > 48) return false;
  return (
    /^(?:لطفا\s+)?(?:الان\s+)?(?:اینو|همینو|همین|این|اون|آن)?\s*(?:تصویر|عکس)?\s*(?:را|رو)?\s*بساز(?:ش|ه|ید|ین|ن|یدش|ینش)?[.!?؟]*$/i.test(
      value,
    ) || /^(?:please\s+)?(?:make|build|generate|create)(?:\s+it)?[.!?]*$/i.test(value)
  );
}

/** "Give me this file to download" asks a file skill for the HTML file. */
export function asksForDownloadableFile(text: string) {
  const value = normalizeUserText(text);
  if (!value || value.length > 220) return false;
  return /(?:فایل|پرونده).{0,48}(?:دانلود|بده|بگیر)|دانلود.{0,32}(?:فایل|پرونده|بده)|(?:give|send|download).{0,40}(?:file|document)|(?:file|document).{0,24}(?:to\s+)?download/i.test(
    value,
  );
}

function fileLanguageDirection(prompt: string, conversationText = "") {
  const language = resolveUserFacingLanguage({
    currentRequest: prompt,
    conversationText,
  }).languageCode;
  return language === "fa"
    ? "This sheet started in Persian. Write the whole file in Persian. Do not switch to English unless the user explicitly asks for a new language."
    : "This sheet started in English. Write the whole file in English. Do not switch to Persian unless the user explicitly asks for a new language.";
}

export function imageBuildPrompt(scene: string) {
  return [
    productPhotoLock,
    avoidedWordingRule,
    "Create this image from the approved scene.",
    stripForbiddenArtworkExamples(scene.trim()),
  ].join("\n");
}

export function isImageGenerationRefusal(text: string) {
  const value = normalizeUserText(text);
  return /unable to execute the image generation|cannot execute the image|can(?:not|'t)\s+(?:generate|create|produce|make)|craft the prompt|prepare any additional details|design (?:it|them|the (?:poster|image|graphic)) yourself|مدل متنی|نمیتوانم.{0,40}(?:تصاویر|تصویر|پوستر|عکس|ویدیو|فیلم)|نمیتوانم.{0,20}(?:تولید|بسازم|ایجاد)|خودتان طراحی|ابزارهای طراحی/i.test(
    value,
  );
}

function usableSceneFromRefusal(text: string) {
  const cleaned = normalizeUserText(text)
    .replace(
      /^(?:متاسفانه|متأسفانه|متاسفم|متأسفم|sorry|unfortunately)[^.!?\n]*[.!?؟]?\s*/iu,
      "",
    )
    .replace(
      /(?:اما\s+)?میتوانم[^.!?\n]*(?:تهیه|آماده|کمک)[^.!?\n]*[.!?؟]\s*/iu,
      "",
    )
    .replace(
      /(?:however|but)\s+i can[^.!?\n]*(?:prepare|craft|help)[^.!?\n]*[.!?]\s*/iu,
      "",
    )
    .replace(/اگر سوال دیگری دارید[\s\S]*$/iu, "")
    .replace(
      /(?:if you have any (?:other )?questions|let me know if)[\s\S]*$/iu,
      "",
    )
    .trim();
  if (!cleaned || cleaned.length < 40 || isImageGenerationRefusal(cleaned)) {
    return null;
  }
  return cleaned;
}

function latestBuildInstruction(priorTurns: SkillConversationTurn[]) {
  for (const turn of [...priorTurns].reverse()) {
    const prompt = turn.prompt.trim();
    if (!prompt || isBuildCommand(prompt) || isScenarioApproval(prompt)) continue;
    return prompt;
  }
  return "";
}

export function promptReadyToBuild(priorTurns: SkillConversationTurn[]) {
  const latest = [...priorTurns].reverse().find((turn) => turn.answer.trim());
  if (!latest || isImageGenerationRefusal(latest.answer)) return null;
  const marked = deliveredVisualPrompt(latest.answer);
  if (marked) return marked;
  const facing = userFacingSkillText(latest.answer).trim();
  if (facing.length >= 80 && !/[?؟]\s*$/.test(facing)) return facing;
  return null;
}

/** بسازش builds an image only for the graphic designer, not for copy or campaign skills. */
export function buildCommandRunsImageSkill(
  vipSkillKey?: string | null,
  agentKey?: string | null,
) {
  if (agentKey === "IMAGE_GENERATOR" || agentKey === "VIDEO_GENERATOR") return true;
  return /image|video|graphic|poster|visual/i.test(vipSkillKey ?? "");
}

/** The reply only points at the copywriter. It is not approved copy and cannot be built yet. */
export function refersToCopywriterWithoutCopy(text: string) {
  const shown = userFacingSkillText(text).replace(/\u200c/g, "");
  if (!shown.trim() || deliveredVisualPrompt(text) || isCopyDraft(shown)) return false;
  if (/این متن کپی‌رایتر را تأیید|Confirm this copywriter text/i.test(shown)) return false;
  if (!/کپی\s*رایت|copy\s*writ/i.test(shown)) return false;
  return /نیاز به کپی|باید از طریق|تهیه شود|get the copy from|need(?:s|ed)? copy from the copywriter/i.test(
    shown,
  );
}

export function actionForBuildCommand(
  currentPrompt: string,
  priorTurns: SkillConversationTurn[],
): { kind: "scene"; prompt: string } | null {
  if (!isBuildCommand(currentPrompt)) return null;
  const latest = [...priorTurns].reverse().find((turn) => turn.answer.trim());
  if (latest && refersToCopywriterWithoutCopy(latest.answer)) return null;
  const scene = promptReadyToBuild(priorTurns);
  if (scene) return { kind: "scene", prompt: imageBuildPrompt(scene) };
  const instruction = latestBuildInstruction(priorTurns);
  if (instruction && instruction.length >= 12) {
    return { kind: "scene", prompt: imageBuildPrompt(instruction) };
  }
  return null;
}

export function recoverRefusedGeneration(
  currentPrompt: string,
  priorTurns: SkillConversationTurn[],
  refusedAnswer?: string,
): { kind: "scene"; prompt: string } | null {
  const built = actionForBuildCommand(currentPrompt, priorTurns);
  if (built) return built;
  const scene = promptReadyToBuild(priorTurns);
  if (scene) return { kind: "scene", prompt: imageBuildPrompt(scene) };
  const refusedScene = refusedAnswer
    ? usableSceneFromRefusal(refusedAnswer)
    : null;
  if (refusedScene) {
    return { kind: "scene", prompt: imageBuildPrompt(refusedScene) };
  }
  if (
    currentPrompt.trim().length >= 12 &&
    !isImageGenerationRefusal(currentPrompt)
  ) {
    return { kind: "scene", prompt: imageBuildPrompt(currentPrompt) };
  }
  return null;
}

function isScenarioApproval(text: string) {
  const value = visibleChatPrompt(text);
  if (!value || value.length > 80) return false;
  if (/^(?:نه|no)(?:\s|$|[،,.!])|تغییر|change/i.test(value)) return false;
  return /^(?:بله|آره|آری|اره|تایید|تأیید|موافقم|باشه|اوکی|ok|okay|yes|approve|approved|confirm|confirmed)(?:\s|$|[،,.!])/i.test(
    value,
  );
}

function publicationSkill(key?: string | null) {
  return /publication/i.test(key ?? "");
}

export function userConfirmedDeliverable(prompt: string) {
  return isScenarioApproval(prompt) || isBuildCommand(prompt);
}

function publicationGoAhead(prompt: string) {
  return userConfirmedDeliverable(prompt);
}

/** Document skills write a file only after the user confirms. */
export function documentExportAllowed(
  skillKey: string | null | undefined,
  prompt: string,
) {
  const key = skillKey ?? "";
  const savesFile =
    /campaign/i.test(key) ||
    /copy|social|calendar|identity|knowledge|scientific|visual[\s_-]*brief|brand[\s_-]*creative|orchestrat/i.test(
      key,
    );
  if (!savesFile) return true;
  if (asksForDownloadableFile(prompt)) return true;
  return userConfirmedDeliverable(prompt);
}

/** A poster or image-generator handoff before approval skips the publication's own questions. */
export function prematurePublicationBuild(
  skillKey: string | null | undefined,
  prompt: string,
  requestedSkill: string,
) {
  if (!publicationSkill(skillKey) || publicationGoAhead(prompt)) return false;
  return /poster(?:\s|-)?designer|image(?:\s|-)?generator/i.test(requestedSkill);
}

/** A short intake reply, not a finished production brief that happens to contain a question mark. */
export function replyAsksQuestion(text: string) {
  const shown = userFacingSkillText(text).trim();
  if (!shown) return false;
  if (/^\s*QUESTION:/im.test(text)) return true;
  if (
    shown.length > 700 &&
    /(?:production\s*brief|preflight|headline)/i.test(shown)
  ) {
    return false;
  }
  return /[?؟]\s*$/.test(shown) || (shown.length < 500 && /[?؟]/.test(shown));
}

/** Print-format notes alone are not a finished publication scene. */
function publicationPrintSpecOnly(text: string) {
  const shown = userFacingSkillText(text).trim();
  if (!shown) return false;
  const mentionsPrint =
    /CMYK|PDF\s*\/?\s*X|PDF\/X|300\s*dpi|TIFF|مناسب\s*چاپ|فرمت\s*نهایی/i.test(
      shown,
    );
  if (!mentionsPrint) return false;
  return !/production\s*brief|headline|supporting copy|تیتر|متن پشتیبان|استوری|creative concept|مفهوم خلاقانه/i.test(
    shown,
  );
}

/** A finished publication brief is ready to become one image. A question is not. */
export function publicationSceneReady(text: string) {
  const shown = userFacingSkillText(text).trim();
  if (shown.length < 180 || replyAsksQuestion(shown)) return false;
  if (publicationPrintSpecOnly(shown)) return false;
  return /production\s*brief|preflight|headline|supporting copy|تیتر|متن پشتیبان|استوری/i.test(
    shown,
  );
}

/** The user's latest short choice of an image export or a file export. */
export function publicationExportChoice(
  prompt: string,
  priorTurns: SkillConversationTurn[] = [],
): "image" | "file" | null {
  const messages = [...priorTurns.map((turn) => turn.prompt), prompt];
  let choice: "image" | "file" | null = null;
  for (const message of messages) {
    const line = message.trim();
    if (!line || line.length > 240) continue;
    const wantsFile =
      /(?:فایل|\bpdf\b|\bpptx\b|powerpoint|پاورپوینت|\bfile\b)/i.test(line);
    const wantsImage = /(?:تصویر|پوستر|\bimage\b|\bposter\b)/i.test(line);
    if (wantsFile && !wantsImage) choice = "file";
    else if (wantsImage && !wantsFile) choice = "image";
  }
  return choice;
}

export function publicationFileReady(
  vipSkillKey: string | null | undefined,
  prompt: string,
  priorTurns: SkillConversationTurn[],
  text: string,
) {
  if (!publicationSkill(vipSkillKey) || !userConfirmedDeliverable(prompt)) {
    return false;
  }
  if (publicationExportChoice(prompt, priorTurns) !== "file") return false;
  return publicationSceneReady(text);
}

export function approvedPublicationFile(
  vipSkillKey: string | null | undefined,
  prompt: string,
  priorTurns: SkillConversationTurn[],
) {
  const latest = [...priorTurns].reverse().find((turn) => turn.answer.trim());
  if (!latest) return null;
  const text = userFacingSkillText(latest.answer).trim();
  if (!publicationFileReady(vipSkillKey, prompt, priorTurns, text)) return null;
  return keepOpeningOnSheet(text, priorTurns);
}

export function approvedPublicationBuild(
  vipSkillKey: string | null | undefined,
  prompt: string,
  priorTurns: SkillConversationTurn[],
) {
  if (!publicationSkill(vipSkillKey) || !publicationGoAhead(prompt)) return null;
  if (publicationExportChoice(prompt, priorTurns) === "file") return null;
  const latest = [...priorTurns].reverse().find((turn) => turn.answer.trim());
  if (!latest) return null;
  const scene = userFacingSkillText(latest.answer).trim();
  if (!publicationSceneReady(scene)) return null;
  return { scene, count: 1 };
}

function campaignSkill(key?: string | null) {
  return /campaign/i.test(key ?? "");
}

const DOWNLOAD_LINK_LINE =
  /^\s*(?:[-*]\s*)?(?:\[(?:دانلود(?:\s+[\p{L}\p{N}_.-]+){0,6}|download(?:\s+\S+){0,6})\]\([^)\n]*\)|(?:دانلود(?:\s+کمپین|\s+فایل|\s+پرونده)(?:\s+[\p{L}\p{N}_.-]+){0,4}|download(?:\s+(?:the\s+)?(?:campaign|file|document))(?:\s+\S+){0,3}))\s*$/iu;

const DOWNLOAD_OFFER_PARAGRAPH =
  /(?:از\s*طریق\s*لینک|لینک\s*زیر|می\s*توانید\s*آن\s*را.{0,32}دانلود|download\s+(?:it|the\s+file|the\s+campaign)\s+(?:below|here|using)|via\s+the\s+(?:link|button)\s+below|(?:here(?:'s| is) (?:the|your) download link))/i;

function isDownloadLinkLine(line: string) {
  return DOWNLOAD_LINK_LINE.test(line.replace(/\s+/g, " ").trim());
}

function isDownloadOfferParagraph(part: string) {
  const line = part.replace(/\s+/g, " ").trim();
  return line.length > 0 && line.length < 320 && DOWNLOAD_OFFER_PARAGRAPH.test(line);
}

/** Drop a promised download link. That line is not a file. */
export function stripDownloadOffer(text: string) {
  const blocks = text.trim().split(/\n{2,}/);
  const kept = blocks.flatMap((block) => {
    const lines = block.split("\n").filter((line) => !isDownloadLinkLine(line));
    const next = lines.join("\n").trim();
    if (!next || isDownloadOfferParagraph(next)) return [];
    return [next];
  });
  return kept.join("\n\n").trim();
}

/** A short reply that points at a download instead of writing the document. */
export function offersBareDownloadLink(text: string) {
  const shown = userFacingSkillText(text).trim();
  if (!shown || shown.length > 700) return false;
  const kept = stripDownloadOffer(shown);
  if (kept.length >= 180) return false;
  return (
    kept.length < shown.length ||
    DOWNLOAD_OFFER_PARAGRAPH.test(shown) ||
    isDownloadLinkLine(shown)
  );
}

/**
 * The plain text that should become the on-page HTML file.
 * A bare "download the campaign" line uses the finished document already in the chat.
 */
export function downloadDocumentForPage(
  vipSkillKey: string | null | undefined,
  answer: string,
  earlierAnswers: string[] = [],
) {
  const facing = userFacingSkillText(answer);
  const cleaned = stripDownloadOffer(withoutCopyNextStep(facing));
  const offered = offersBareDownloadLink(facing);
  const trimmedOffer = cleaned.length < facing.trim().length;
  if (sectionDocumentReady(vipSkillKey, cleaned) && (offered || trimmedOffer)) {
    return cleaned;
  }
  if (!offered) return null;
  for (const earlier of [...earlierAnswers].reverse()) {
    const body = stripDownloadOffer(
      withoutCopyNextStep(userFacingSkillText(earlier)),
    );
    if (sectionDocumentReady(vipSkillKey, body)) return body;
  }
  return null;
}

function isBriefConfirmation(text: string) {
  return /brief را (?:تأیید|تایید)|(?:تأیید|تایید)\s*می\s*کنید|همین brief|confirm (?:this|the) brief|final brief/i.test(
    text.replace(/\u200c/g, ""),
  );
}

function campaignSectionKinds(text: string) {
  const kinds = new Set<string>();
  if (/هدف|objective/i.test(text)) kinds.add("goal");
  if (/مخاطب|audience/i.test(text)) kinds.add("audience");
  if (/پیام|message|استراتژی|strategy/i.test(text)) kinds.add("message");
  if (/کانال|رسانه|channel/i.test(text)) kinds.add("channel");
  if (/زمان|timeline|rollout|فاز|بودجه|budget/i.test(text)) kinds.add("plan");
  if (
    /(?:^|\n)\s*(?:#{1,3}\s*)?(?:یافته|بینش|insight|evidence)\b/i.test(text) ||
    (text.length > 900 && /پژوهش|intelligence/i.test(text))
  ) {
    kinds.add("research");
  }
  return kinds;
}

/** A recap of intake choices. It is not the campaign that belongs in the chat. */
function isCampaignDecisionSummary(text: string) {
  const compact = text.replace(/\u200c/g, "");
  if (
    /خلاصه[\s\u200c]*ی?[\s\u200c]*تصمیم|تصمیم[\s\u200c]*(?:ها|های)[\s\u200c]*این[\s\u200c]*چت|summary of (?:the )?(?:chat )?decisions/i.test(
      compact,
    )
  ) {
    return true;
  }
  const plain = compact.replace(/\*\*/g, "");
  const collectedInputs =
    compact.length < 1200 &&
    /تمام ورودی‌های لازم|all required inputs|inputs (?:are|were) collected/i.test(plain);
  const labels =
    plain.match(
      /(?:^|\n)\s*(?:[-*•]\s+)?(?:محصول|رویکرد|مخاطب|هدف|خروجی|بازار|زبان)/g,
    ) ?? [];
  return (
    (collectedInputs || labels.length >= 4) &&
    compact.length < 1200 &&
    !/(?:channel plan|timeline|rollout|insight|یافته|evidence)/i.test(compact)
  );
}

function withoutDownloadQuestion(text: string) {
  const parts = text.trim().split(/\n{2,}/);
  const last = parts[parts.length - 1] ?? "";
  if (
    last.length < 240 &&
    /دانلود می\s*کنید|می\s*خواهید.{0,40}دانلود|فایل آن را برای دانلود|do you want to download|file made for download|download this/i.test(
      last.replace(/\u200c/g, ""),
    )
  ) {
    parts.pop();
  }
  return parts.join("\n\n").trim();
}

/**
 * A finished campaign deliverable can become the Generated file.
 * A brief recap, a confirmation question, and a one-topic note are not a campaign.
 */
function withoutClosingQuestion(text: string) {
  const parts = text.trim().split(/\n{2,}/);
  if (parts.length < 2) return text.trim();
  const last = parts[parts.length - 1] ?? "";
  if (last.length < 240 && /[?؟]/.test(last)) parts.pop();
  return parts.join("\n\n").trim();
}

export function campaignDocumentReady(text: string) {
  const shown = withoutClosingQuestion(
    withoutDownloadQuestion(withoutCopyNextStep(userFacingSkillText(text).trim())),
  );
  if (
    shown.length < 180 ||
    replyAsksQuestion(shown) ||
    isBriefConfirmation(shown) ||
    isCampaignDecisionSummary(shown)
  ) {
    return false;
  }
  if (
    hasCreativeBrief(shown) &&
    !/(?:media\s*plan|rollout|channel\s*plan|برنامه\s*رسانه|نقشه\s*راه|فاز\s*\d|کمپین\s*کامل)/i.test(
      shown,
    )
  ) {
    return false;
  }
  return campaignSectionKinds(shown).size >= 3;
}

/** The written campaign stays in the chat until the user asks to download it. */
export function withCampaignDownloadQuestion(
  text: string,
  _prompt = "",
  _conversationText = "",
) {
  const body = withoutDownloadQuestion(
    stripDownloadOffer(userFacingSkillText(text)),
  );
  if (!campaignDocumentReady(body)) return text.trim();
  const persian = isPersianCampaignTextSafe(body);
  const ask = persian
    ? "این کمپین نوشته شد. فایل آن را برای دانلود بسازم؟"
    : "The campaign is written. Do you want a file made for download?";
  return `${body}\n\n${ask}`;
}

function isPersianCampaignTextSafe(text: string) {
  return /[\u0600-\u06FF]/.test(text);
}

/** Yes to a download question, or an explicit request for the file. */
export function wantsGeneratedDownload(
  prompt: string,
  priorTurns: SkillConversationTurn[],
) {
  const latest = [...priorTurns].reverse().find((turn) => turn.answer.trim());
  if (!latest || !campaignDocumentReady(latest.answer)) return false;
  if (asksForDownloadableFile(prompt)) return true;
  const value = normalizeUserText(prompt);
  if (
    value.length <= 80 &&
    /(?:^|\s)(?:دانلود(?:ش| کن| کنید)?)(?:\s|$|[.!?؟])/i.test(value)
  ) {
    return true;
  }
  const offered = /دانلود می\s*کنید|آن را دانلود|فایل آن را برای دانلود|do you want to download|file made for download/i.test(
    latest.answer.replace(/\u200c/g, ""),
  );
  if (!offered) return false;
  return isScenarioApproval(prompt);
}

/**
 * Finished copy, social, calendar, and the other document sections become a
 * Generated History file. Questions and skill handoffs stay in the chat.
 */
export function sectionDocumentReady(
  vipSkillKey: string | null | undefined,
  text: string,
) {
  if (campaignSkill(vipSkillKey)) return campaignDocumentReady(text);
  if (socialSkill(vipSkillKey)) return socialDocumentReady(text);
  if (/calendar/i.test(vipSkillKey ?? "")) return calendarDocumentReady(text);
  if (!/copy|social|identity|knowledge|scientific|visual[\s_-]*brief|brand[\s_-]*creative|orchestrat/i.test(vipSkillKey ?? "")) {
    return false;
  }
  const shown = withoutCopyNextStep(userFacingSkillText(text).trim());
  if (shown.length < 80 || replyAsksQuestion(shown)) return false;
  return !/^\s*SKILL:/im.test(shown);
}

/** Approved final campaign text becomes one HTML file, not an image. */
export function approvedCampaignDocument(
  vipSkillKey: string | null | undefined,
  prompt: string,
  priorTurns: SkillConversationTurn[],
) {
  if (
    !campaignSkill(vipSkillKey) ||
    (!publicationGoAhead(prompt) && !asksForDownloadableFile(prompt))
  ) {
    return null;
  }
  const latest = [...priorTurns].reverse().find((turn) => turn.answer.trim());
  if (!latest) return null;
  const text = withoutCopyNextStep(userFacingSkillText(latest.answer).trim());
  if (!campaignDocumentReady(text)) return null;
  return text;
}

function socialSkill(key?: string | null) {
  return /social/i.test(key ?? "");
}

/** A finished social deliverable. A calendar brief that still asks for confirmation is not one. */
export function socialDocumentReady(text: string) {
  const shown = withoutDownloadQuestion(
    withoutCopyNextStep(userFacingSkillText(text).trim()),
  );
  if (
    shown.length < 180 ||
    replyAsksQuestion(shown) ||
    isBriefConfirmation(shown) ||
    /^\s*SKILL:/im.test(shown)
  ) {
    return false;
  }
  if (/تقویم|\bcalendar\b/i.test(shown)) return looksLikeCalendar(shown);
  return true;
}

/** Yes to the social download question, or an explicit request for the file. */
export function wantsSocialDownload(
  prompt: string,
  priorTurns: SkillConversationTurn[],
) {
  const latest = [...priorTurns].reverse().find((turn) => turn.answer.trim());
  if (!latest || !socialDocumentReady(latest.answer)) return false;
  if (asksForDownloadableFile(prompt)) return true;
  const value = normalizeUserText(prompt);
  if (
    value.length <= 80 &&
    /(?:^|\s)(?:دانلود(?:ش| کن| کنید)?)(?:\s|$|[.!?؟])/i.test(value)
  ) {
    return true;
  }
  const offered = /دانلود می\s*کنید|آن را دانلود|فایل آن را برای دانلود|do you want to download|file made for download/i.test(
    latest.answer.replace(/\u200c/g, ""),
  );
  if (!offered) return false;
  return isScenarioApproval(prompt);
}

export function socialDownloadTitle(text: string, language: "fa" | "en") {
  if (/تقویم|\bcalendar\b/i.test(text)) {
    return language === "fa" ? "تقویم محتوایی" : "Content calendar";
  }
  return language === "fa" ? "محتوای اجتماعی" : "Social";
}

export function withSocialDownloadQuestion(
  text: string,
  language?: "fa" | "en",
) {
  const body = withoutDownloadQuestion(
    stripDownloadOffer(userFacingSkillText(text)),
  );
  if (!socialDocumentReady(body)) return text.trim();
  const persian =
    language === "fa" ||
    (language !== "en" && isPersianCampaignTextSafe(body));
  const calendar = /تقویم|\bcalendar\b/i.test(body);
  const ask = persian
    ? calendar
      ? "این تقویم نوشته شد. فایل آن را برای دانلود بسازم؟"
      : "این محتوای اجتماعی نوشته شد. فایل آن را برای دانلود بسازم؟"
    : calendar
      ? "The calendar is written. Do you want a file made for download?"
      : "This social content is written. Do you want a file made for download?";
  return `${body}\n\n${ask}`;
}

export function approvedSocialDocument(
  vipSkillKey: string | null | undefined,
  prompt: string,
  priorTurns: SkillConversationTurn[],
) {
  if (!socialSkill(vipSkillKey) || !wantsSocialDownload(prompt, priorTurns)) {
    return null;
  }
  const latest = [...priorTurns].reverse().find((turn) => turn.answer.trim());
  if (!latest) return null;
  const text = withoutDownloadQuestion(
    withoutCopyNextStep(userFacingSkillText(latest.answer).trim()),
  );
  if (!socialDocumentReady(text)) return null;
  return text;
}

export function socialContinuePrompt(
  vipSkillKey: string | null | undefined,
  prompt: string,
  conversationText = "",
  transcript = "",
) {
  if (
    !socialSkill(vipSkillKey) ||
    (!userConfirmedDeliverable(prompt) && !asksForDownloadableFile(prompt))
  ) {
    return null;
  }
  return withCurrentChat(
    [prompt.trim(), socialContinueDirection, fileLanguageDirection(prompt, conversationText)],
    transcript,
  );
}

export function socialContinueRetryPrompt(
  vipSkillKey: string | null | undefined,
  prompt: string,
  conversationText = "",
  transcript = "",
) {
  const first = socialContinuePrompt(
    vipSkillKey,
    prompt,
    conversationText,
    transcript,
  );
  if (!first) return null;
  return [
    first,
    "CRITICAL: Do not ask a question. The brief confirmation already happened.",
    "Write the requested social content in this reply. If it is a calendar, write the dated calendar. Do not stop at the brief and do not offer a download.",
  ].join("\n\n");
}

/** Social approval stalled when the reply is still a brief or a question. */
export function socialReplyStalled(
  vipSkillKey: string | null | undefined,
  prompt: string,
  reply: string,
) {
  if (!socialSkill(vipSkillKey)) return false;
  if (!userConfirmedDeliverable(prompt) && !asksForDownloadableFile(prompt)) {
    return false;
  }
  return !socialDocumentReady(reply);
}

const FILE_DOCUMENT_SKILL =
  /copy|calendar|identity|knowledge|scientific|visual[\s_-]*brief|brand[\s_-]*creative|orchestrat/i;

function fileDocumentSkill(key?: string | null) {
  return FILE_DOCUMENT_SKILL.test(key ?? "");
}

export const fileContinueDirection = [
  "The user approved the decisions already in this chat.",
  "Those questions are already on this sheet. Do not ask them again, and do not delete them. Do not restart intake.",
  "Write the finished document now as plain text. The app saves it as the HTML download.",
  "Do not write a download link, a URL, or a line such as دانلود کمپین. The app places the HTML file on the page.",
  "Do not write HTML tags, SKILL_READ, SKILL:, PROMPT:, or VIDEO:.",
].join("\n");

/** Approved copy, calendar, and the other document skills become one HTML file. */
export function approvedFileDocument(
  vipSkillKey: string | null | undefined,
  prompt: string,
  priorTurns: SkillConversationTurn[],
) {
  if (
    !fileDocumentSkill(vipSkillKey) ||
    (!userConfirmedDeliverable(prompt) && !asksForDownloadableFile(prompt))
  ) {
    return null;
  }
  const latest = [...priorTurns].reverse().find((turn) => turn.answer.trim());
  if (!latest) return null;
  const text = withoutCopyNextStep(userFacingSkillText(latest.answer).trim());
  if (!sectionDocumentReady(vipSkillKey, text)) return null;
  return text;
}

function looksLikeCalendar(text: string) {
  const dates =
    text.match(
      /(?:\d{4}[/\-.]\d{1,2}[/\-.]\d{1,2}|[۰-۹]{4}[/\-.][۰-۹]{1,2}[/\-.][۰-۹]{1,2})/g,
    ) ?? [];
  if (dates.length >= 2) return true;
  const titled = /تقویم|content calendar|\bcalendar\b/i.test(text);
  return titled && dates.length >= 1;
}

/** A dated content calendar. A tone or claim-limits brief is not one. */
export function calendarDocumentReady(text: string) {
  const shown = withoutCopyNextStep(userFacingSkillText(text).trim());
  if (shown.length < 80 || replyAsksQuestion(shown) || isBriefConfirmation(shown)) {
    return false;
  }
  if (/^\s*SKILL:/im.test(shown)) return false;
  return looksLikeCalendar(shown);
}

function calendarSkill(key?: string | null) {
  return /calendar/i.test(key ?? "");
}

export function fileContinuePrompt(
  vipSkillKey: string | null | undefined,
  prompt: string,
  conversationText = "",
  transcript = "",
) {
  if (
    !fileDocumentSkill(vipSkillKey) ||
    (!userConfirmedDeliverable(prompt) && !asksForDownloadableFile(prompt))
  ) {
    return null;
  }
  const direction = calendarSkill(vipSkillKey)
    ? [
        fileContinueDirection,
        "Write the content calendar now: the period, the channels, and the dated posts.",
        "Do not write a claim-limits brief, a tone note, or a question such as آیا این بریف را تأیید می‌کنید.",
      ].join("\n")
    : fileContinueDirection;
  return withCurrentChat(
    [prompt.trim(), direction, fileLanguageDirection(prompt, conversationText)],
    transcript,
  );
}

export function fileContinueRetryPrompt(
  vipSkillKey: string | null | undefined,
  prompt: string,
  conversationText = "",
  transcript = "",
) {
  const first = fileContinuePrompt(
    vipSkillKey,
    prompt,
    conversationText,
    transcript,
  );
  if (!first || !calendarSkill(vipSkillKey)) return null;
  return [
    first,
    "CRITICAL: Do not ask a question. The confirmation already happened.",
    "Write the finished content calendar in this reply. Do not stop at claim limits or a brief.",
  ].join("\n\n");
}

/** Calendar approval stalled when the reply is another brief instead of the calendar. */
export function fileReplyStalled(
  vipSkillKey: string | null | undefined,
  prompt: string,
  reply: string,
) {
  if (!calendarSkill(vipSkillKey)) return false;
  if (!userConfirmedDeliverable(prompt) && !asksForDownloadableFile(prompt)) {
    return false;
  }
  return !calendarDocumentReady(reply);
}

/** Keep the written conversation in the chat, then the short download line. */
export function chatTextWithDownloadNotice(document: string, notice: string) {
  const body = document.trim();
  const line = notice.trim();
  if (!body) return line;
  if (!line || body.includes(line)) return body;
  return `${body}\n\n${line}`;
}

function sheetAlreadyHas(body: string, line: string) {
  const needle = line.slice(0, Math.min(48, line.length)).trim();
  return needle.length > 0 && body.includes(needle);
}

/** Earlier questions stay on the sheet when a later deliverable would replace them. */
export function keepOpeningOnSheet(
  document: string,
  turns: SkillConversationTurn[],
) {
  const body = document.trim();
  const lines = turns.flatMap((turn) => {
    const user = turn.prompt.trim();
    const assistant = userFacingSkillText(turn.answer).trim();
    return [user, assistant].filter((line) => line && line !== body);
  });
  if (!body) return lines.join("\n\n");
  const missing = lines.filter((line) => !sheetAlreadyHas(body, line));
  if (missing.length === 0) return body;
  return [...missing, body].join("\n\n");
}

export function currentChatTranscript(turns: SkillConversationTurn[]) {
  return turns
    .flatMap((turn) => {
      const user = turn.prompt.trim();
      const assistant = turn.answer.trim();
      return [
        user ? `User: ${user}` : "",
        assistant ? `Assistant: ${assistant}` : "",
      ];
    })
    .filter(Boolean)
    .join("\n");
}

function withCurrentChat(parts: string[], transcript = "") {
  const history = transcript.trim();
  return [
    ...parts,
    history
      ? `Current chat:\n${history}\nKeep this conversation on the sheet. Do not hide or drop the earlier messages. Do not restart intake. Do not ask again for a product, audience, language, or decision already written above. ${sheetLanguageRule}`
      : "",
  ]
    .filter(Boolean)
    .join("\n\n");
}

export function fileDownloadNotice(prompt: string, conversationText = "") {
  const language = resolveUserFacingLanguage({
    currentRequest: prompt,
    conversationText,
  }).languageCode;
  return language === "fa"
    ? "فایل برای دانلود آماده است."
    : "The file is ready to download.";
}

export function campaignContinuePrompt(
  vipSkillKey: string | null | undefined,
  prompt: string,
  conversationText = "",
  transcript = "",
) {
  if (
    !campaignSkill(vipSkillKey) ||
    (!publicationGoAhead(prompt) && !asksForDownloadableFile(prompt))
  ) {
    return null;
  }
  return withCurrentChat(
    [prompt.trim(), campaignContinueDirection, fileLanguageDirection(prompt, conversationText)],
    transcript,
  );
}

export function campaignContinueRetryPrompt(
  vipSkillKey: string | null | undefined,
  prompt: string,
  conversationText = "",
  transcript = "",
) {
  const first = campaignContinuePrompt(
    vipSkillKey,
    prompt,
    conversationText,
    transcript,
  );
  if (!first) return null;
  return [
    first,
    "CRITICAL: Do not ask a question. The answers in this chat are final.",
    "Write the finished campaign document in this reply. Do not stop at a summary of decisions.",
  ].join("\n\n");
}

/** Campaign stalled when approval is followed by another question, or a prior question is asked again. */
export function campaignReplyStalled(
  vipSkillKey: string | null | undefined,
  prompt: string,
  reply: string,
  priorTurns: SkillConversationTurn[],
) {
  if (!campaignSkill(vipSkillKey)) return false;
  if (publicationGoAhead(prompt) || asksForDownloadableFile(prompt)) {
    return !campaignDocumentReady(reply) || /^\s*SKILL:/im.test(reply);
  }
  return repeatsEarlierQuestion(reply, priorTurns);
}

export function publicationContinuePrompt(
  vipSkillKey: string | null | undefined,
  prompt: string,
  transcript = "",
  conversationText = "",
) {
  if (!publicationSkill(vipSkillKey) || !publicationGoAhead(prompt)) return null;
  return withCurrentChat(
    [
      prompt.trim(),
      publicationContinueDirection,
      fileLanguageDirection(prompt, conversationText),
    ],
    transcript,
  );
}

export function publicationContinueRetryPrompt(
  vipSkillKey: string | null | undefined,
  prompt: string,
  transcript = "",
  conversationText = "",
) {
  const first = publicationContinuePrompt(
    vipSkillKey,
    prompt,
    transcript,
    conversationText,
  );
  if (!first) return null;
  return [
    first,
    "CRITICAL: Do not ask a question. The answers in this chat are final.",
    "Write the finished publication in this reply.",
  ].join("\n\n");
}

/** Keep this chat's answers, and start a new chat from the first question. */
export function chatContinuityInstruction(priorTurnCount: number) {
  if (priorTurnCount > 0) {
    return "Keep the current chat conversation. This chat's earlier questions and answers are final. Do not restart intake. Do not ask a question that already appears in this chat, and do not ask for a fact the user already gave. Continue from the next unanswered step.";
  }
  return "This is a new chat. Do not assume answers from any earlier chat. If the user has not asked for a finished result, welcome them in Persian with two lines only: خوش آمدید, then one sentence saying who this skill is for the assigned brand. Do not list responsibilities and do not add a توجه line. Keep the brand's official English name in English letters. Do not ask a skill question in that welcome. If the user already asked for a finished result, do that work instead of stopping at the introduction.";
}

export function repeatsEarlierQuestion(
  reply: string,
  priorTurns: SkillConversationTurn[],
) {
  if (!replyAsksQuestion(reply)) return false;
  const shown = normalizeSkillParagraph(userFacingSkillText(reply));
  if (shown.length < 12) return false;
  const head = shown.slice(0, Math.min(48, shown.length));
  return priorTurns.some((turn) => {
    const prior = normalizeSkillParagraph(userFacingSkillText(turn.answer));
    if (!/[?؟]/.test(prior) || prior.length < 12) return false;
    const needle = prior.slice(0, Math.min(48, prior.length));
    return shown.includes(needle) || prior.includes(head);
  });
}

/** Publication stalled when approval is followed by another question, or a prior question is asked again. */
export function publicationReplyStalled(
  vipSkillKey: string | null | undefined,
  prompt: string,
  reply: string,
  priorTurns: SkillConversationTurn[],
) {
  if (!publicationSkill(vipSkillKey)) return false;
  if (publicationGoAhead(prompt)) {
    return replyAsksQuestion(reply) || /^\s*SKILL:/im.test(reply);
  }
  return repeatsEarlierQuestion(reply, priorTurns);
}

export function localizePersianSkillReply(text: string) {
  if (!containsPersian(text)) return text.trim();
  const lines = text.split("\n");
  const kept: string[] = [];
  let index = 0;
  while (index < lines.length) {
    const heading = lines[index].trim().match(SKILL_SECTION_HEADING);
    if (!heading) {
      kept.push(lines[index]);
      index += 1;
      continue;
    }
    const kind = skillSectionKind(heading[1]);
    const title = PERSIAN_SKILL_HEADING[kind] ?? heading[1];
    const hashes = lines[index].match(/^(#{1,6})/)?.[1];
    index += 1;
    const body: string[] = [];
    while (index < lines.length && !SKILL_SECTION_HEADING.test(lines[index].trim())) {
      body.push(lines[index]);
      index += 1;
    }
    if (kind === "prompt") continue;
    kept.push(hashes ? `${hashes} ${title}` : title);
    kept.push(...body);
  }
  return kept.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

export function scenarioApprovalOptions(text: string) {
  if (/این سناریو مورد تأیید شماست|Does this scenario look right/i.test(text)) {
    return containsPersian(text)
      ? ["تایید", "نه، تغییر بده"]
      : ["Approve", "No, change it"];
  }
  // Production prompts generate through the API — no confirm step in chat.
  if (deliveredVisualPrompt(text)) return [];
  if (/(?:^|\n)#{1,6}\s*.*(?:preflight|production\s*brief|quality review|checklist)/i.test(text)) {
    return [];
  }
  if (!hasCreativeBrief(text)) return [];
  return containsPersian(text)
    ? ["تایید", "نه، تغییر بده"]
    : ["Approve", "No, change it"];
}

function artworkLanguageInMessage(text: string): "fa" | "en" | null {
  const fa = [...text.matchAll(/(?:^|[^\p{L}\p{N}])(?:فارسی|persian|farsi)(?![\p{L}\p{N}])/giu)].at(-1);
  const en = [...text.matchAll(/(?:^|[^\p{L}\p{N}])(?:انگلیسی|english)(?![\p{L}\p{N}])/giu)].at(-1);
  if (!fa && !en) return null;
  if (fa && en) return (fa.index ?? 0) >= (en.index ?? 0) ? "fa" : "en";
  return fa ? "fa" : "en";
}

function messageConfirmsGeneration(text: string) {
  const value = text.trim();
  if (!value || value.length > 160) return false;
  if (/^(?:نه|no)(?:\s|$|[،,.!])|تغییر|change/i.test(value)) return false;
  if (isScenarioApproval(value)) return true;
  return /تأیید|تایید|موافقم|approve|approved|confirm|confirmed/i.test(value);
}

function languageChoiceOnly(text: string) {
  const stripped = text
    .replace(/فارسی|persian|farsi|انگلیسی|english/giu, "")
    .replace(/[^\p{L}\p{N}]+/gu, "");
  return stripped.length === 0;
}

export function readGenerationReadiness(messages: string[]) {
  let language: "fa" | "en" | null = null;
  let confirmed = false;
  for (const message of messages) {
    const chosen = artworkLanguageInMessage(message);
    if (chosen) {
      language = chosen;
      confirmed =
        messageConfirmsGeneration(message) && !languageChoiceOnly(message);
    } else if (language && messageConfirmsGeneration(message)) {
      confirmed = true;
    }
  }
  return { language, confirmed };
}

export function artworkLanguageQuestion(
  messages: string[],
  kind: "image" | "video" = "image",
) {
  if (readGenerationReadiness(messages).language) return null;
  const persian =
    resolveUserFacingLanguage({
      currentRequest: messages.at(-1) ?? "",
      conversationText: messages.slice(0, -1).join("\n"),
    }).languageCode === "fa";
  if (kind === "video") {
    return persian
      ? "متن روی ویدیو فارسی باشد یا انگلیسی؟\nOPTIONS: فارسی | انگلیسی"
      : "Should the text on the video be Persian or English?\nOPTIONS: Persian | English";
  }
  return persian
    ? "متن روی تصویر، یعنی عنوان و توضیحات، فارسی باشد یا انگلیسی؟\nOPTIONS: فارسی | انگلیسی"
    : "Should the title and subtitle on the image be Persian or English?\nOPTIONS: Persian | English";
}

export function generationHoldQuestion(
  messages: string[],
  kind: "image" | "video",
) {
  const { language, confirmed } = readGenerationReadiness(messages);
  const persian =
    resolveUserFacingLanguage({
      currentRequest: messages.at(-1) ?? "",
      conversationText: messages.slice(0, -1).join("\n"),
    }).languageCode === "fa";
  const languageQuestion = artworkLanguageQuestion(messages, kind);
  if (!language || languageQuestion) {
    return languageQuestion;
  }
  if (!confirmed) {
    const languageName =
      language === "fa"
        ? persian
          ? "فارسی"
          : "Persian"
        : persian
          ? "انگلیسی"
          : "English";
    const media =
      kind === "video"
        ? persian
          ? "ویدیو"
          : "video"
        : persian
          ? "تصویر"
          : "image";
    return persian
      ? `تولید ${media} با متن ${languageName} را تأیید می‌کنید؟\nOPTIONS: تأیید | نه، تغییر بده`
      : `Confirm this ${media} with ${languageName} text?\nOPTIONS: Approve | No, change it`;
  }
  return null;
}

export function applyArtworkLanguage(prompt: string, language: "fa" | "en") {
  const line =
    language === "fa"
      ? "All on-image and on-screen text must be Persian. Do not use English artwork text."
      : "All on-image and on-screen text must be English. Do not use Persian artwork text.";
  if (prompt.includes(line)) return prompt;
  return `${prompt.trim()}\n${line}`;
}

export const scenarioBeforeGenerationRule =
  "Before writing a title, a subtitle, or a scenario, ask whether the words painted on the image should be Persian or English, and name both choices. Do not write the title, the subtitle, or the scenario in that same reply. After the user chooses, write the title and the subtitle only in that chosen language. Do not add a translation, a gloss, or the other language in parentheses. The scenario scene may stay in the chat language so the user can read it. If the user says they do not need a title or a description, do not write them and do not put them in the scenario. The scenario is only the scene. Then show the title, the subtitle, and the scenario and ask the user to confirm them. When the user does not need a title or a description, show only the scenario. For an image, use three labeled lines: عنوان, توضیحات, and سناریو when the chat is Persian, or Title, Description, and Scenario when the chat is English. عنوان and Title are the headline painted on the image. توضیحات and Description are the subtitle painted under it. Do not copy a request to add a title, description, or scenario. Do not write the production prompt, PRODUCT PHOTO LOCK, Text panel rules, PROMPT:, or VIDEO: in that reply. Do not write PROMPT: until the user confirms the scenario. Do not write VIDEO: until the user confirms the scenario. A تأیید, تایید, yes, or approve sent before that scenario was shown does not confirm it. That confirmation covers only the scenario just shown. A new image or video needs its title, description, and scenario shown again and a new confirmation before anything is generated. After an image exists, a later chat message edits that image. Do not ask the user to open edit mode. In that edit, do not write a title, a description, or a scenario. The user's message is the only change. Keep the exact title and description already painted on that image unless the user asked for new text, a new description, or another wording change. Do not add a Kondor logo or a product logo unless the user asked for that logo. " +
  skillReferenceFidelity;

export const generationApprovalRule =
  "Ask whether the painted title and subtitle should be Persian or English, and name both choices, before any title, subtitle, or scenario is written. After the user chooses, write the title and the subtitle only in that language, with no translation and no other language in parentheses. After the user confirms that scenario, generate. Do not ask a second confirmation. Do not show the production prompt in the chat. A تأیید, تایید, yes, or approve sent before skill reading is finished does not confirm generation and does not answer a skill line that was never asked. Do not write PROMPT: or VIDEO: in the chat. On-image and on-screen text must use the chosen language only.";

export function approvedVisualPrompt(
  currentPrompt: string,
  priorTurns: SkillConversationTurn[],
) {
  if (!isScenarioApproval(currentPrompt)) return null;
  const latest = [...priorTurns].reverse().find((turn) => turn.answer.trim());
  if (!latest) return null;
  return confirmedSceneText(latest.answer);
}

/**
 * Scene text for video generation after the user confirmed the shown scenario.
 * Prefers the just-approved reply, then the latest shown scenario once approval
 * is already in the chat (e.g. language choice or generate follow-up).
 * Used so VIDEO: rewrites cannot invent a different film.
 */
export function confirmedVideoScene(
  currentPrompt: string,
  priorTurns: SkillConversationTurn[],
) {
  const approved = approvedVisualPrompt(currentPrompt, priorTurns)?.trim();
  if (approved) return approved;
  if (!videoScenarioApproved(priorTurns, currentPrompt)) return null;
  const scene = latestShownScenario(priorTurns).trim();
  return scene || null;
}

const CAST_REMOVAL =
  /remove|without|drop|except|حذف|بدون|بردار|نمی‌خواهم|نمی\s*خوام/i;

function castMentioned(text: string, name: string) {
  return textMentionsName(text, name);
}

function stripCastName(text: string, name: string) {
  const escaped = name.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return text
    .replace(
      new RegExp(
        `(^|[^A-Za-z0-9_\\u0600-\\u06FF])@?${escaped}(?=$|[^A-Za-z0-9_\\u0600-\\u06FF])`,
        "giu",
      ),
      "$1",
    )
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\s+,/g, ",")
    .replace(/,\s*,/g, ",")
    .trim();
}

export function alignPromptToCurrentCast({
  prompt,
  scene,
  userMessages,
  names,
}: {
  prompt: string;
  scene: string;
  userMessages: string[];
  names: string[];
}) {
  const roster = names.map((name) => name.trim()).filter((name) => name.length >= 2);
  if (!prompt.trim() || roster.length === 0) return prompt;
  let chosen: string[] | null = null;
  for (const message of userMessages) {
    if (isScenarioApproval(message)) continue;
    const mentioned = roster.filter((name) => castMentioned(message, name));
    if (CAST_REMOVAL.test(message) && mentioned.length > 0 && chosen) {
      const dropped = new Set(mentioned.map((name) => name.toLowerCase()));
      chosen = chosen.filter((name) => !dropped.has(name.toLowerCase()));
      continue;
    }
    if (mentioned.length > 0 && !CAST_REMOVAL.test(message)) chosen = mentioned;
  }
  if (!chosen || chosen.length === 0) {
    let next = prompt;
    for (const name of roster) {
      if (castMentioned(next, name)) next = stripCastName(next, name);
    }
    const note =
      "The user did not name or choose a character. Do not include any registered character and do not mix in different characters from the roster.";
    if (next.includes("did not name or choose a character")) return next;
    return `${next}\n${note}`.trim();
  }
  const sceneCast = roster.filter((name) => castMentioned(scene, name));
  const promptCast = roster.filter((name) => castMentioned(prompt, name));
  let cast = promptCast;
  if (sceneCast.length > 0 && sceneCast.length < promptCast.length) cast = sceneCast;
  else if (chosen && chosen.length > 0 && chosen.length < promptCast.length) {
    cast = promptCast.filter((name) =>
      chosen?.some((item) => item.toLowerCase() === name.toLowerCase()),
    );
  }
  if (cast.length === 0 || cast.length === promptCast.length) return prompt;
  const kept = new Set(cast.map((name) => name.toLowerCase()));
  return promptCast.reduce(
    (next, name) => (kept.has(name.toLowerCase()) ? next : stripCastName(next, name)),
    prompt,
  );
}

type RosterTopic = "products" | "characters" | "sizes" | "media";

function askedRosterTopics(prompt: string): RosterTopic[] {
  const text = prompt.replace(/\u200c/g, "");
  const topics: RosterTopic[] = [];
  if (
    /چه محصول|محصولات(?:\s+دارید|\s+داری|\s+هستند)|what products|which products|products do you have/i.test(
      text,
    )
  ) {
    topics.push("products");
  }
  if (
    /چه کاراکتر|کاراکتر(?:ها|های)?(?:\s+دارید|\s+داری)|what characters|which characters|characters do you have/i.test(
      text,
    )
  ) {
    topics.push("characters");
  }
  if (
    /چه سایز|سایز(?:ها|های)?(?:\s+دارید|\s+داری)|what sizes|which sizes|sizes do you have/i.test(
      text,
    )
  ) {
    topics.push("sizes");
  }
  if (/چه نوع رسانه|what media types|which media types|media types do you have/i.test(text)) {
    topics.push("media");
  }
  return topics;
}

function lineRosterTopic(line: string): RosterTopic | null {
  const start = line.trim();
  if (/^(?:کاراکتر|characters?)/i.test(start)) return "characters";
  if (/^(?:سایز|sizes?|product[\s-]*sizes?)/i.test(start)) return "sizes";
  if (/^(?:نوع رسانه|media types?)/i.test(start)) return "media";
  if (/^(?:محصول|products?)/i.test(start)) return "products";
  return null;
}

/** A product question stays a product answer. Other roster lists are removed. */
export function scopeRosterAnswer(answer: string, prompt: string) {
  const asked = askedRosterTopics(prompt);
  if (asked.length !== 1 || !answer.trim()) return answer;
  const topic = asked[0];
  const kept = answer.split("\n").filter((line) => {
    const kind = lineRosterTopic(line);
    return !kind || kind === topic;
  });
  const next = kept.join("\n").replace(/\n{3,}/g, "\n\n").trim();
  return next || answer;
}

export function visibleAgentAnswer(answer: string) {
  if (/<!doctype html|<html[\s>]/i.test(answer)) return "";
  if (isProductionBrief(answer)) return "";
  const ask =
    answer.match(/(?:^|\n)((?:گام بعدی:|Next step:)[\s\S]*)$/)?.[1]?.trim() ?? "";
  const shown =
    presentUserQuestion(answer).trim() || userFacingSkillText(answer);
  // Strip any leftover English production body that is not meant for chat.
  if (deliveredVisualPrompt(answer) && shown === deliveredVisualPrompt(answer)) {
    return "";
  }
  const visible = dedupeRepeatedSkillReply(shown);
  if (ask && !visible.includes(ask.slice(0, 16))) {
    return `${visible}\n\n${ask}`.trim();
  }
  return visible;
}

const DISPLAY_QUESTION_PREFIX =
  /^(?:[*_]+)?(?:question|ask|سؤال|سوال)(?:[*_]+)?\s*[:：]\s*/i;

export function presentUserQuestion(text: string) {
  const shown = visibleChatQuestion(text)
    .split("\n")
    .map((line) => line.replace(DISPLAY_QUESTION_PREFIX, ""))
    .filter((line) => !MACHINE_REPLY_LINE.test(line))
    .join("\n");
  const localized = localizePersianSkillReply(shown).trim();
  // Never fall back to the English production prompt — that line is API-only.
  const scene = dedupeRepeatedSkillReply(localized);
  if (!scene) return "";
  const body = deliveredVisualPrompt(text)
    ? scene
        .replace(/\n*(?:این سناریو مورد تأیید شماست[^\n]*|Does this scenario look right[^\n]*)\s*$/i, "")
        .trim()
    : scene;
  return body;
}

export function visibleChatQuestion(text: string) {
  const trimmed = text.trim();
  if (!chatItemSuggestionsEnabled()) return trimmed;
  // Choice buttons are drawn separately. Every question stays in the sheet.
  const shown = hideChatSuggestionSource(trimmed);
  return shown.trim() || trimmed;
}

function parseSuggestionMessage(text: string): {
  groups: ChatSuggestionGroup[];
  hideLineIndexes: number[];
} {
  const groups: ChatSuggestionGroup[] = [];
  const hideLineIndexes: number[] = [];
  let explicitOptions: string[] = [];
  let pending: string[] = [];
  let pendingIndexes: number[] = [];

  function flushStackedChoices() {
    if (pending.length >= 2) {
      groups.push({ label: "", options: pending.slice(0, 24) });
      hideLineIndexes.push(...pendingIndexes);
    }
    pending = [];
    pendingIndexes = [];
  }

  text.split("\n").forEach((raw, index) => {
    const line = cleanChoiceLine(raw);
    if (!line) return;

    const explicit = line.match(OPTIONS_LINE);
    if (explicit?.[1]) {
      flushStackedChoices();
      explicitOptions = normalizeSuggestionOptions(explicit[1].split("|"));
      hideLineIndexes.push(index);
      return;
    }

    const question = parseQuestionExamples(line);
    if (question) {
      flushStackedChoices();
      groups.push(question);
      return;
    }

    const choices = parseChoiceLine(line);
    if (choices) {
      flushStackedChoices();
      groups.push(choices);
      return;
    }

    if (isStackedChoice(line)) {
      pending.push(line);
      pendingIndexes.push(index);
      return;
    }

    flushStackedChoices();
  });
  flushStackedChoices();

  if (groups.length === 0 && explicitOptions.length >= 2) {
    groups.push({ label: "", options: explicitOptions });
  }

  return { groups: groups.slice(0, MAX_SUGGESTION_GROUPS), hideLineIndexes };
}

function cleanChoiceLine(line: string) {
  return plainNamedChoice(
    line
      .replace(/^(?:[-*•]|\d+[.)])\s+/, "")
      .replace(/\*\*/g, "")
      .trim(),
  );
}

function plainNamedChoice(value: string) {
  const tagged = value.match(/^(.*?)\s+[—–-]\s+@([A-Za-z0-9][\w.-]*)$/);
  if (!tagged) return value;
  const display = tagged[1].replace(/[®™]/g, "").trim();
  const tag = tagged[2];
  const compact = (text: string) =>
    text.toLowerCase().replace(/[^a-z0-9\u0600-\u06ff]+/g, "");
  if (compact(display) === compact(tag)) return tag.toLowerCase();
  return display || tag.toLowerCase();
}

function parseQuestionExamples(line: string): ChatSuggestionGroup | null {
  if (!/[?؟]/.test(line)) return null;
  const example = line.match(
    /\((?:e\.g\.,?\s*|for example,?\s*)?([^)]+)\)\s*$/i,
  );
  if (!example?.[1]) return null;
  const options = normalizeSuggestionOptions(example[1].split(CHOICE_SPLIT));
  if (options.length < 2) return null;
  const label = line.replace(/\s*\([^)]*\)\s*$/, "").trim();
  return { label: label.length > 140 ? "" : label, options };
}

function isStackedChoice(line: string) {
  if (/[?؟]/.test(line) || /^OPTIONS:/i.test(line)) return false;
  if (/^(?:question|ask|سؤال)\s*:/i.test(line)) return false;
  if (
    /^آیا(?:\s|$)/.test(line) ||
    /^(?:which|what|who|where|when|how|do you|would you|should)\b/i.test(line)
  ) {
    return false;
  }
  if (/می‌خواهید|داشته باشید|تمایل دارید/.test(line)) return false;
  if (SKILL_SECTION_HEADING.test(line)) return false;
  if (/[:：.]$/.test(line)) return false;
  if (/^(?:i need|let me|here are|please)\b/i.test(line)) return false;
  const words = line.split(/\s+/);
  if (words.length > 14) return false;
  if (words.length > 8 && !/[()]/.test(line)) return false;
  return line.length >= 2 && line.length <= 96 && /\p{L}/u.test(line);
}

function parseChoiceLine(line: string): ChatSuggestionGroup | null {
  const trimmed = line.trim();
  if (!trimmed || !/\bor\b|\sیا\s/i.test(trimmed)) return null;

  const labelSplit = trimmed.split(/\s[—–]\s/);
  const label =
    labelSplit.length > 1
      ? labelSplit[0].replace(/[:：]\s*$/, "").trim()
      : "";
  const body = (
    labelSplit.length > 1 ? labelSplit.slice(1).join(" — ") : trimmed
  )
    .replace(/[?؟]+$/u, "")
    .trim();
  const parts = body
    .split(CHOICE_SPLIT)
    .map((part) => part.trim())
    .filter(Boolean);
  if (parts.length < 2) return null;

  parts[0] = stripChoiceLeadIn(parts[0]);
  const options = normalizeSuggestionOptions(parts);
  if (options.length < 2 || options.some((option) => !isDiscreteChoice(option))) {
    return null;
  }
  return { label: label.length > 48 ? "" : label, options };
}

function stripChoiceLeadIn(value: string) {
  const marker = value.match(/.*(?:—|–|:|\bfor)\s+/i);
  let rest = marker ? value.slice(marker[0].length).trim() : value;
  if (
    /^(?:is|are|do|does|did|should|would|could|can|which|what|who)\b/i.test(
      rest,
    )
  ) {
    rest = rest.split(/\s+/).at(-1) ?? rest;
  }
  return rest;
}

function normalizeSuggestionOptions(parts: string[]) {
  const seen = new Set<string>();
  const options: string[] = [];
  for (const part of parts) {
    const cleaned = plainNamedChoice(
      part
        .replace(/^(?:or|یا)\s+/i, "")
        .replace(/^(?:e\.g\.,?|for example,?)\s+/i, "")
        .replace(/^(?:a|an|the)\s+/i, "")
        .replace(/[?.!]+$/g, "")
        .trim(),
    );
    if (!isSuggestionChip(cleaned)) continue;
    const key = cleaned.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    options.push(cleaned);
    if (options.length >= 24) break;
  }
  return options;
}

function isDiscreteChoice(value: string) {
  const words = value.split(/\s+/).filter(Boolean);
  if (words.length > 6) return false;
  if (/[?؟]/.test(value)) return false;
  if (/آیا|می‌خواه|داشته باشید|تمایل دارید|would you|do you want/i.test(value)) {
    return false;
  }
  return true;
}

function isSuggestionChip(value: string) {
  const option = value.trim();
  if (option.length < 2 || option.length > 96) return false;
  if (/^another\b|something else$/i.test(option)) return false;
  if (
    /^(?:format|platform|channel|deliverable|فرمت|پلتفرم|قالب|کانال|خروجی)$/i.test(
      option,
    )
  ) {
    return false;
  }
  if (/چیست|چیه|(?:^|\s)چه(?:\s|$)|کدام|\bwhat\b|\bwhich\b|\bwho\b/i.test(option)) {
    return false;
  }
  return /\p{L}/u.test(option);
}
