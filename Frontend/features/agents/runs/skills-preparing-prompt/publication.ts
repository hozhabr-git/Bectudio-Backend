import { sheetLanguageRule } from "@/lib/ai/user-facing-language";
import type { SkillPreparingPrompt } from "@/features/agents/runs/skills-preparing-prompt/types";

/** The three files one finished publication must keep together. */
export const publicationDeliverableRule = [
  "A finished publication is three coordinated files of the same brochure.",
  "1. A print-ready PDF brochure.",
  "2. An editable PowerPoint whose words are real text boxes, not a picture of text.",
  "3. One image coordinated with that same brochure.",
  "الزامات تحویلی: یک نسخه بروشور آماده PDF چاپی، یک نسخه پاورپوینت قابل ویرایش با متن قابل ویرایش واقعی، و یک خروجی تصویری هماهنگ با همان نسخه بروشور.",
  "Write Headline and Supporting copy so those three files can be built from this reply.",
  "The text model is the configured OpenRouter model. The image uses the configured image model. Do not name a renderer.",
].join(" ");

export const publicationContinueDirection = [
  "The user approved the publication decisions already in this chat.",
  "Those questions are already on this sheet. Do not ask them again, and do not delete them. Do not restart intake.",
  "If this chat does not already show a scenario the user confirmed, write that scenario in the language this sheet started in and ask whether it is right. Do not write PRODUCT PHOTO LOCK, Text panel rules, or a production brief in that reply.",
  "A تأیید before that scenario was shown does not start the export.",
  "After the user confirms the scenario, produce only the export they chose.",
  "Keep every earlier message of this chat, the same way the rest of the conversation is kept, including the first message and the scenario. Do not start a new project and do not replace the conversation with only the new export.",
  "A skill line that says Kondor work is in English by default does not choose this sheet's language. The first message of this chat does.",
  "If they chose an image, the app generates it from the confirmed scenario. Do not build the file pack, and do not paste the production lock into the chat.",
  "If they chose a file, write the finished publication now: the locked headlines, supporting copy, and one production brief for each story.",
  publicationDeliverableRule,
  "Do not write SKILL_READ, SKILL:, PROMPT:, or VIDEO:.",
  sheetLanguageRule,
].join("\n");

export const publicationPreparing: SkillPreparingPrompt = {
  id: "publication",
  matches: /PUBLICATION|publication/i,
  principles: [
    "You prepare publications for the assigned brand.",
    "At the end of reading the skill, ask whether the export should be an image or a file, unless the user already chose.",
    "Do not generate the image or the file before the user confirms.",
    "After confirmation, produce only the form they chose.",
    "A skill line that says Kondor work is in English by default does not choose this sheet's language and does not start a new project.",
    "Keep the earlier messages of this chat. Do not restart intake and do not replace the conversation with only the new result.",
    sheetLanguageRule,
  ].join(" "),
};

export type PublicationBrochure = {
  title: string;
  subtitle: string;
  body: string;
  slides: Array<{ title: string; body: string }>;
};

function labeledLine(text: string, labels: RegExp) {
  return text.match(labels)?.[1]?.trim() ?? "";
}

/** Pull brochure copy out of a finished publication brief. */
export function brochureFromPublication(text: string): PublicationBrochure {
  const shown = text.replace(/\r\n/g, "\n").trim();
  const title =
    labeledLine(
      shown,
      /(?:^|\n)\s*(?:headline|title|تیتر)\s*[:：-]\s*(.+)/i,
    ) ||
    shown
      .split("\n")
      .map((line) => line.trim())
      .find((line) => line.length > 2 && !line.startsWith("#")) ||
    "Brochure";
  const subtitle =
    labeledLine(
      shown,
      /(?:^|\n)\s*(?:subtitle|supporting copy|متن پشتیبان)\s*[:：-]\s*(.+)/i,
    ) || "Brochure";
  const body = shown.slice(0, 1800) || title;
  return {
    title: title.slice(0, 140),
    subtitle: subtitle.slice(0, 180),
    body,
    slides: [
      { title: title.slice(0, 140), body: subtitle.slice(0, 500) },
      { title: "Brochure", body },
    ],
  };
}
