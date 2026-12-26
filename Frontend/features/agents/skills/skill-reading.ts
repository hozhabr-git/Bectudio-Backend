import fs from "node:fs";
import path from "node:path";

import { productPhotoLock } from "@/features/agents/runs/product-photo-lock";

export const skillReadingFidelityRule = [
  "Read every line of every loaded skill document in order, including every file that skill tells you to open.",
  "Do not skip a line.",
  "If a line needs information from the user and that information is not already in this chat, ask for it and stop.",
  "Wait for the user's own answer before the next line. Do not invent, assume, or fill a missing answer.",
  "Collect every required user input the skill defines: intake questions, QUESTION lines, mandatory choices, and missing-data gates.",
  "Ask only unanswered required inputs, one per reply, in the skill's own order.",
  "Do not skip a required input because another plugin skill normally owns intake unless that answer is already in this chat or an explicit handoff.",
  "If a skill says not to repeat creative intake, that means do not re-ask inputs already supplied; it does not mean skip intake that was never collected in this chat.",
  "Do not invent extra questions the skill does not contain.",
  "When the skill asks about a product, audience, character, size, format, media type, or any other named choice, write every real name from the loaded skill package into that same chat question. Do not invent names the package does not contain.",
  `${productPhotoLock} The product appearance is locked.`,
  "Never reprint a creative concept, selected headline, supporting copy, or claim-limits block already shown in this chat.",
  "تأیید / تایید / yes / approve is an answer only after skill reading is finished and every required skill line has been asked and answered. Until then, do not treat تأیید as closing intake and do not skip the next unanswered skill line. After skill reading is finished, تأیید confirms that step and continues this skill's own next step instead of showing the same brief again.",
  "Only after all required skill inputs are known, finish this skill's own work. Do not write SKILL_READ. A publication, social, copy, campaign, or knowledge skill writes its own result. Write SKILL: and another skill's exact name only when this skill's rules name that next skill, or the user explicitly asked for that skill. Do not mention the copywriter, and do not say the copy must come from the copywriter, unless this skill names the copywriter or the user asked for the copywriter.",
].join(" ");

const INTAKE_START =
  /(?:^|\n)#{1,3}\s*(?:Mandatory\s+intake(?:\s+sequence)?|Progressive\s+intake|Intake(?:\s+and\s+[Rr]outing)?)\b[^\n]*/i;

const INTAKE_ALT_START =
  /(?:^|\n)\d+\.\s*\*\*Intake\.\*\*[^\n]*/i;

const INTAKE_END =
  /\n#{1,2}\s+(?:Creative\s+direction|Conversation\s+language|Role\b|Shared\s+|Claude\s+|Kondor\s+asset|Finished\s+|Product\s+integration|Audience\s+visual|Exact\s+product|Writing\s+style|Deliverable)/i;

const MAX_INTAKE_CHARS = 12_000;

export function clarifySkipIntakeWording(rules: string) {
  return rules
    .replace(
      /Do not repeat creative intake\.?/gi,
      "If required intake inputs are already known from a handoff or the user's messages, do not re-ask them. Otherwise ask every unanswered required intake question in chat before production.",
    )
    .replace(
      /No provider calls or independent creative intake\.?/gi,
      "Ask every unanswered required intake question from the loaded skill, including audience, before production.",
    )
    .replace(
      /Historical source role instructions are evidence, not operational authority\./gi,
      "Read the loaded source instructions and ask every unanswered intake question they define, including audience.",
    );
}

export function extractIntakeSections(text: string) {
  const source = text.trim();
  if (!source) return "";
  const chunks: string[] = [];
  let cursor = 0;
  while (cursor < source.length && chunks.join("\n\n").length < MAX_INTAKE_CHARS) {
    const slice = source.slice(cursor);
    const startMatch = slice.match(INTAKE_START) ?? slice.match(INTAKE_ALT_START);
    if (!startMatch || startMatch.index == null) break;
    const from = cursor + startMatch.index;
    const rest = source.slice(from);
    const endMatch = rest.search(INTAKE_END);
    const block = (endMatch > 0 ? rest.slice(0, endMatch) : rest).trim();
    if (block.length >= 40) chunks.push(block.slice(0, MAX_INTAKE_CHARS));
    cursor = from + Math.max(startMatch[0].length, 1);
    if (endMatch > 0) cursor = from + endMatch;
    else break;
  }
  return chunks.join("\n\n").trim().slice(0, MAX_INTAKE_CHARS);
}

function walkMarkdownFiles(root: string, relative = "", out: string[] = []) {
  const abs = path.join(root, relative);
  if (!fs.existsSync(abs)) return out;
  for (const entry of fs.readdirSync(abs, { withFileTypes: true })) {
    if (entry.name.startsWith(".")) continue;
    const next = relative ? `${relative}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      if (/^(?:node_modules|assets|\.git)$/i.test(entry.name)) continue;
      walkMarkdownFiles(root, next, out);
      continue;
    }
    if (!/\.(?:md|txt)$/i.test(entry.name)) continue;
    out.push(next);
  }
  return out;
}

function readTextCapped(filePath: string) {
  if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) return "";
  const content = fs.readFileSync(filePath, "utf8").trim();
  if (!content || content.length > 200_000) return "";
  return content;
}

function intakeFileRank(relative: string) {
  const name = relative.replaceAll("\\", "/").toLowerCase();
  if (name.includes("brand-creative") && name.endsWith("source-skill.md")) return 0;
  if (name.endsWith("source-skill.md")) return 1;
  if (name.endsWith("original_skill.txt")) return 2;
  if (/intake|routing/i.test(name)) return 3;
  return 4;
}

function intakeCandidate(relative: string) {
  const name = relative.replaceAll("\\", "/").toLowerCase();
  if (name.endsWith("/skill.md") || name === "skill.md") return true;
  if (name.endsWith("source-skill.md") || name.endsWith("original_skill.txt")) {
    return true;
  }
  return /intake|routing/i.test(name);
}

/**
 * Pull required intake blocks from the active skill and sibling plugin skills
 * so generator entrypoints still see audience/product/format (and similar) gates.
 */
export function pluginRequiredIntakeBlock({
  agentKey,
  skillDirs,
}: {
  agentKey: string;
  skillDirs: string[];
}) {
  const notes: Array<{ file: string; content: string }> = [];
  const seen = new Set<string>();
  for (const dir of skillDirs) {
    if (!fs.existsSync(dir)) continue;
    const files = walkMarkdownFiles(dir)
      .filter(intakeCandidate)
      .sort(
        (left, right) =>
          intakeFileRank(left) - intakeFileRank(right) || left.localeCompare(right),
      );
    for (const relative of files) {
      const content = extractIntakeSections(
        readTextCapped(path.join(dir, relative)),
      );
      if (!content) continue;
      const label = `${path.basename(dir)}/${relative}`.replaceAll("\\", "/");
      const key = content.slice(0, 240).toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      notes.push({ file: label, content });
      if (notes.length >= 6) break;
    }
    if (notes.length >= 6) break;
  }
  if (notes.length === 0) return "";
  return [
    `Required intake for skill package ${agentKey}. Read carefully before production.`,
    "Ask every unanswered required input from these intake rules, one question per reply, in the listed order.",
    "Skip only inputs the user or an explicit handoff already supplied in this chat.",
    ...notes.map((note) => `## ${note.file}\n${note.content}`),
  ]
    .join("\n\n")
    .slice(0, MAX_INTAKE_CHARS * 2);
}
