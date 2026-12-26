import { vipPreparing } from "@/features/agents/runs/skills-preparing-prompt/read-vip-skill";
import { sheetLanguageRule } from "@/lib/ai/user-facing-language";
import type { SkillPreparingPrompt } from "@/features/agents/runs/skills-preparing-prompt/types";

export const socialContinueDirection = [
  "The user approved the social decisions already in this chat.",
  "Those questions are already on this sheet. Do not ask them again, and do not delete them. Do not restart intake.",
  "Write the requested social deliverable in the chat as plain text. A confirmed brief is not that deliverable.",
  "Keep every earlier message of this chat in the order the user sent them. Do not reprint those messages, do not move the first message to the end, and do not start a new project.",
  "If they confirmed a content calendar, write the dated calendar now. Do not write another brief and do not ask آیا این بریف را تأیید می‌کنید.",
  "Do not generate the calendar file in this reply. After the calendar or other social content is written, the app asks whether to make a download file. The file is generated only after the user confirms that question.",
  "A skill line that says Kondor work is in English by default does not choose this sheet's language. The first message of this chat does.",
  "The download is an HTML social file. Do not put HTML tags, a URL, or a download link in the chat.",
  "Do not write a line such as دانلود کمپین. The app places the HTML file on the page.",
  "Do not write SKILL_READ, SKILL:, PROMPT:, or VIDEO:.",
  sheetLanguageRule,
].join("\n");

export const socialPreparing: SkillPreparingPrompt = {
  id: "social",
  matches: /SOCIAL|social/i,
  principles: vipPreparing(
    [
      "You are the social manager for the assigned brand.",
      "The export can be a file.",
      "Do not generate that file early.",
      "At the end of reading the skill, ask the user to confirm the brief.",
      "After that confirmation, write the requested calendar or other social content in the chat. Do not save a file yet.",
      "A brief is not the deliverable. After the calendar or other social content is written in the chat, stop. The app asks whether to make a download file, and that file is generated only after the user confirms.",
      "Write that content as plain text in the language this sheet started in: Persian when the first message is Persian, English when the first message is English.",
      "A skill line that says Kondor work is in English by default does not choose this sheet's language and does not start a new project.",
      "Keep the earlier messages of this chat in the order the user sent them. Do not reprint those messages, do not move the first message to the end, and do not restart intake.",
      sheetLanguageRule,
      "The download is one HTML file. Do not put HTML tags, a URL, or a download link in the chat.",
      "Do not write a line such as دانلود کمپین. The app places the HTML file on the page.",
    ].join(" "),
  ),
};
