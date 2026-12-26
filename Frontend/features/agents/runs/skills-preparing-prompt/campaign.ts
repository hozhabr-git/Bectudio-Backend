import { vipPreparing } from "@/features/agents/runs/skills-preparing-prompt/read-vip-skill";
import { sheetLanguageRule } from "@/lib/ai/user-facing-language";
import type { SkillPreparingPrompt } from "@/features/agents/runs/skills-preparing-prompt/types";

export const campaignContinueDirection = [
  "The user approved the campaign decisions already in this chat.",
  "Those questions are already on this sheet. Do not ask them again, and do not delete them. Do not restart intake.",
  "Write the finished campaign file in the chat as plain text.",
  "Read the loaded skill and write the campaign stage the user confirmed.",
  "A summary of decisions is not the campaign. Do not stop at خلاصه‌ی تصمیم‌ها or a list of product, audience, market, and language.",
  "If the confirmed stage is research, write that research in the chat. Do not skip ahead to strategy, ideas, or production.",
  "Do not ask what the campaign output should be. Do not ask خروجی کمپین چه باشد, and do not offer posters, brochures, catalogs, presentations, social posts, carousels, or films. The export is one campaign file.",
  "Do not ask the user to confirm the brief again, and do not ask whether they want to download it.",
  "The app asks about the download after the campaign is in the chat. Do not write a download link or say the file is ready.",
  "Do not write SKILL_READ, SKILL:, PROMPT:, or VIDEO:.",
  sheetLanguageRule,
].join("\n");

export const campaignPreparing: SkillPreparingPrompt = {
  id: "campaign",
  matches: /CAMPAIGN|campaign/i,
  principles: vipPreparing(
    [
      "You are the campaign manager for the assigned brand.",
      "The export is a file.",
      "Do not ask what the campaign output should be. Do not ask خروجی کمپین چه باشد, and do not offer posters, brochures, catalogs, presentations, social posts, carousels, or films. The export is only the campaign file: research, strategy, creative idea, messages, activation, and measurement.",
      "Do not write that file while the skill is still being read.",
      "After the user confirms, write the finished campaign in the chat as plain text. A summary of the decisions is not the campaign.",
      "Ask about downloading only after that campaign is written in the chat.",
      "Write that text in the language this sheet started in: Persian when the first message is Persian, English when the first message is English.",
      sheetLanguageRule,
      "The download is one HTML file. Do not put HTML tags, a URL, or a download link in the chat.",
      "Do not write a line such as دانلود کمپین. The app places the HTML file on the page.",
    ].join(" "),
  ),
};
