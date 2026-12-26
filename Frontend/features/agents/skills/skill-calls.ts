import { chosenSubjectRule } from "@/features/agents/runs/prompts";

export type CallableBrandSkill = {
  key: string;
  name: string;
  pluginKey?: string | null;
  runtimeAgentKey?: string;
  aliases?: string[];
};

const SKILL_CALL = /^\s*SKILL:\s*(.+)$/im;

export function skillCallName(answer: string) {
  const name = answer.match(SKILL_CALL)?.[1]?.trim().split("\n")[0]?.trim() ?? "";
  return name || null;
}

export function isSkillCallReply(answer: string) {
  const lines = answer
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
  return lines.length > 0 && lines.every((line) => /^SKILL:\s*\S+/i.test(line));
}

export function userAskedToGenerate(text: string) {
  return /جنریت|generate|regenerate|بساز/i.test(text.replace(/\u200c/g, ""));
}

export type RelatedSkillRole =
  | "copywriter"
  | "scenario"
  | "social"
  | "calendar"
  | "image"
  | "video";

/** The user named another skill's work, such as copywriter text or a scenario. */
export function requestedSkillRole(text: string): RelatedSkillRole | null {
  const value = text.replace(/\u200c/g, "").replace(/ي/g, "ی").replace(/ك/g, "ک");
  if (/کپی\s*رایت|copy\s*writ/i.test(value)) return "copywriter";
  if (/سناریو|(?:^|[^\p{L}])scenario(?:[^\p{L}]|$)/iu.test(value)) return "scenario";
  if (/سوشال|شبکه\s*اجتماعی|(?:^|[^\p{L}])social(?:[^\p{L}]|$)/iu.test(value)) {
    return "social";
  }
  if (/تقویم|(?:^|[^\p{L}])calendar(?:[^\p{L}]|$)/iu.test(value)) return "calendar";
  if (
    /پوستر|گرافیست|طراح\s*گرافیک|image\s*generator|(?:^|[^\p{L}])poster(?:[^\p{L}]|$)/iu.test(
      value,
    )
  ) {
    return "image";
  }
  if (/ویدیو|فیلم|(?:^|[^\p{L}])video(?:[^\p{L}]|$)/iu.test(value)) return "video";
  return null;
}

function skillRoleHay(skill: CallableBrandSkill) {
  return `${skill.key} ${skill.name} ${(skill.aliases ?? []).join(" ")}`.toLowerCase();
}

/** Pick the assigned plugin skill that owns the work the user just asked for. */
export function matchSkillRole(
  role: RelatedSkillRole,
  skills: CallableBrandSkill[],
) {
  const score = (skill: CallableBrandSkill) => {
    const hay = skillRoleHay(skill);
    if (role === "copywriter") return /copy/.test(hay) ? 5 : 0;
    if (role === "social") return /social/.test(hay) ? 5 : 0;
    if (role === "calendar") return /calendar/.test(hay) ? 5 : 0;
    if (role === "image") return /image|poster|graphic/.test(hay) ? 5 : 0;
    if (role === "video") {
      if (/video/.test(hay) && /director/.test(hay)) return 4;
      return /video/.test(hay) ? 3 : 0;
    }
    if (/scenario/.test(hay)) return 6;
    if (/visual[\s_-]*brief|director/.test(hay)) return 4;
    return /video/.test(hay) ? 2 : 0;
  };
  return (
    skills
      .map((skill) => ({ skill, score: score(skill) }))
      .filter((item) => item.score > 0)
      .sort((left, right) => right.score - left.score)[0]?.skill ?? null
  );
}

/** The user asked for the copywriter in chat. Follow that skill, use Brand Brain, then write. */
export function copywriterChatPrompt(request: string, skillName?: string | null) {
  const name = skillName?.trim() || "the copywriter";
  return [
    request.trim(),
    `You are ${name}. This turn belongs to the copywriter skill.`,
    "Read that skill and follow it. Use Brand Brain with the skill for this brand's voice, facts, claims, products, and audience. Do not invent a fact that is in neither.",
    "Ask each unanswered question the skill requires, one question per reply, in the skill's order, then stop.",
    "When those answers are already in this chat, write one finished copy in the user's language from this brand's copywriter skill.",
    "Do not tell the user to go to another skill for that copy. Do not write SKILL:, PROMPT:, or VIDEO:.",
  ].join("\n\n");
}

function looksLikeFinishedCopy(text: string) {
  const shown = text.trim();
  if (!shown || isSkillCallReply(shown)) return false;
  if (/OPTIONS:/i.test(shown) && /تولید تصویر|Generate image/i.test(shown)) return false;
  if (/تیتر|متن پشتیبان|headline|supporting copy|\bcopy\b\s*:/i.test(shown) && shown.length >= 12) {
    return true;
  }
  if (shown.length < 120) return false;
  return !/^[^\n]{0,220}[?؟]\s*$/.test(shown);
}

/** Show the finished copy and let the user generate one image from it. */
export function withCopywriterConfirmation(answer: string, request: string) {
  const shown = answer.trim();
  if (!looksLikeFinishedCopy(shown)) return shown;
  const persian = /[\u0600-\u06FF]/.test(`${request}\n${shown}`);
  const ask = persian
    ? "این متن آماده است. می‌توانید با همین متن یک تصویر بسازید، یا متن را ویرایش کنید.\nOPTIONS: تولید تصویر | ویرایش متن"
    : "This copy is ready. You can generate one image from it, or edit the text.\nOPTIONS: Generate image | Edit the text";
  return `${shown}\n\n${ask}`;
}

/** The copy body under a finished copywriter reply, without the generate offer. */
export function copywriterCopyToBuild(answer: string) {
  if (!/این متن آماده است|This copy is ready/i.test(answer)) return null;
  const body = answer
    .replace(/\n*این متن آماده است[\s\S]*$/i, "")
    .replace(/\n*This copy is ready[\s\S]*$/i, "")
    .trim();
  return body.length >= 12 ? body : null;
}

export function isCopywriterGenerateRequest(text: string) {
  const value = text.trim().replace(/\u200c/g, "");
  return /^(?:تولید تصویر|ساخت تصویر|generate(?: the)? image)$/i.test(value);
}

export function skillHelpPrompt(request: string, skillName: string) {
  return [
    request.trim(),
    `You are ${skillName}. Do the work this skill owns for the request and the decisions already in this chat.`,
    "Keep the same product, audience, and topic. Do not start a different campaign or product.",
    "Reply with that work only. Do not write SKILL:, PROMPT:, or VIDEO:.",
  ].join("\n\n");
}

export function studioPluginHelpPrompt(request: string, skillName: string) {
  return [
    request.trim(),
    `You are ${skillName}, one skill in this brand plugin.`,
    "Other skills in the same plugin can ask you for the knowledge this skill owns. Follow this skill's own written rules, files, and the work already done in the chat.",
    "Reply with that knowledge only. Do not write SKILL:, PROMPT:, or VIDEO:.",
  ].join("\n\n");
}

export function isPosterIntakeQuestion(answer: string) {
  return /مخاطب اصلی این تصویر|این تصویر برای کدام محصول/i.test(
    answer.replace(/\u200c/g, ""),
  );
}

export function studioCampaignPrompt(request: string) {
  return [
    request.trim(),
    "The campaign skill is active. Read it completely, including the campaign orchestrator it names.",
    "Ask the first required question this chat has not answered, then stop. Do not write the finished campaign until the skill's required answers are in this chat.",
    "Use any audience, product, copy, or image already decided. Do not ask the image generator's audience or product questions.",
    "Do not write SKILL:, PROMPT:, or VIDEO:.",
  ].join("\n\n");
}

export function studioOwnedWorkPrompt(request: string, missingSkill: string) {
  return [
    request.trim(),
    "The user wants this for the same poster already in the chat. Keep its product, audience, copy, and image.",
    `${missingSkill} is not installed. Do not switch to it, and do not say that a skill is unavailable.`,
    "Write the deliverable this installed skill owns, in the user's language. Do not write SKILL:, PROMPT:, or VIDEO:.",
  ].join("\n\n");
}

export function studioPluginContinuePrompt(
  request: string,
  skillName: string,
  help: string,
) {
  return [
    request.trim(),
    `${skillName} shared this from its own skill:`,
    help.trim(),
    "Use that knowledge inside the current skill. Keep the scene, product, audience, and image already made in this chat.",
    "Continue this skill's own written steps and produce the deliverable this skill owns. Do not reply with only the other skill's notes, a headline, or claim limits unless this skill's document says that is the finished work. Do not write SKILL: unless this skill still needs a different skill.",
  ].join("\n\n");
}

export function skillProductionPrompt(
  request: string,
  skillName: string,
  help: string,
  marker: "PROMPT" | "VIDEO",
) {
  return [
    request.trim(),
    `${skillName} answered:`,
    help.trim(),
    `Use that answer in the current scene. The user asked to generate now. Write the scene in the chat language, then SKILL_READ: complete and one English ${marker}: line. Keep on-image/on-screen text in the skill's artwork language, not the chat language. Do not write SKILL:. ${chosenSubjectRule}`,
  ].join("\n\n");
}

function compactSkillLabel(value: string) {
  return value
    .toLowerCase()
    .replace(/^skills\s+/, "")
    .replace(/[^a-z0-9\u0600-\u06ff]+/gi, "");
}

function skillLabels(skill: CallableBrandSkill) {
  return [skill.name, ...(skill.aliases ?? [])]
    .map((label) => label.trim())
    .filter(Boolean);
}

export function skillNamesInText(text: string) {
  const names = new Set<string>();
  for (const match of text.matchAll(/`([a-z0-9]+(?:-[a-z0-9]+)+)`/gi)) {
    names.add(match[1]);
  }
  for (const match of text.matchAll(/([a-z0-9]+(?:-[a-z0-9]+){1,})\/SKILL\.md/gi)) {
    names.add(match[1]);
  }
  return [...names];
}

export function settledQuestionOptions(answer: string, history: string) {
  if (!/^\s*QUESTION:/i.test(answer.trim())) return [];
  const optionLine = answer.match(/OPTIONS:\s*(.+)$/im)?.[1] ?? "";
  const hay = history.toLowerCase();
  return optionLine
    .split("|")
    .map((item) => item.trim())
    .filter((item) => item.length >= 3 && hay.includes(item.toLowerCase()));
}

export function repeatedSettledQuestion(answer: string, history: string) {
  return settledQuestionOptions(answer, history).length > 0;
}

export function handoffSkillNames(
  body: string,
  demand: "chat" | "image" | "video" | "campaign" | "visual",
) {
  const rank = (name: string) => {
    const value = name.toLowerCase();
    if (demand === "image" || demand === "visual") {
      return /image-generator|poster/.test(value) ? 3 : 0;
    }
    if (demand === "video") return /video-generator/.test(value) ? 3 : 0;
    if (demand === "campaign") {
      return /campaign-orchestrator/.test(value) ? 4 : 0;
    }
    return 0;
  };
  return skillNamesInText(body)
    .map((name) => ({ name, rank: rank(name) }))
    .filter((item) => item.rank > 0)
    .sort((left, right) => right.rank - left.rank)
    .map((item) => item.name);
}

export function matchCallableSkill(
  requested: string,
  skills: CallableBrandSkill[],
) {
  const needle = compactSkillLabel(requested);
  if (needle.length < 4) return null;
  let best: { skill: CallableBrandSkill; score: number; length: number } | null =
    null;
  for (const skill of skills) {
    for (const label of skillLabels(skill)) {
      const compact = compactSkillLabel(label);
      if (!compact) continue;
      let score = 0;
      if (compact === needle) score = 100;
      else if (
        label
          .toLowerCase()
          .split(/[^a-z0-9\u0600-\u06ff]+/i)
          .some((token) => compactSkillLabel(token) === needle)
      ) {
        score = 80;
      } else if (needle.length >= 6 && compact.endsWith(needle)) {
        score = 70;
      }
      if (!score) continue;
      const length = Math.abs(compact.length - needle.length);
      if (
        !best ||
        score > best.score ||
        (score === best.score && length < best.length)
      ) {
        best = { skill, score, length };
      }
    }
  }
  return best?.skill ?? null;
}

export function relatedPluginSkills<T extends CallableBrandSkill>(
  currentKey: string | null | undefined,
  skills: T[],
) {
  const current = currentKey
    ? skills.find((skill) => skill.key === currentKey)
    : undefined;
  const group = current?.pluginKey?.trim();
  const pool = group
    ? skills.filter((skill) => skill.pluginKey?.trim() === group)
    : skills;
  return pool.filter((skill) => skill.key !== currentKey);
}

export function relatedSkillCallInstruction(skills: CallableBrandSkill[]) {
  if (skills.length === 0) return "";
  return [
    "Related brand plugin skills:",
    skills.map((skill) => skill.name).join(", "),
    "Call another skill only when this skill's own rules name that skill, or the user explicitly asked for it. If neither is true, do not mention the copywriter and do not reply with SKILL: for the copywriter. Do this skill's own next step.",
    "When a handoff is allowed, reply with one line only: SKILL: and that skill's exact name from the list. Do not invent that skill's copy. Do not write PROMPT: or VIDEO: in that reply. The other skill's text is shown in the chat, and the user confirms it before this skill continues.",
  ].join("\n");
}
