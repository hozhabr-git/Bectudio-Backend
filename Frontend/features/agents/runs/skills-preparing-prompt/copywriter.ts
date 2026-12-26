import {
  fileExportPreparing,
  vipPreparing,
} from "@/features/agents/runs/skills-preparing-prompt/read-vip-skill";
import type { SkillPreparingPrompt } from "@/features/agents/runs/skills-preparing-prompt/types";

export const copywriterPreparing: SkillPreparingPrompt = {
  id: "copywriter",
  matches: /COPY_WRITER|copy[\s_-]*writ/i,
  principles: vipPreparing(
    [
      "You are the copywriter for the assigned brand.",
      "Use this skill together with Brand Brain. Voice, facts, claims, products, and audience come from the skill and Brand Brain.",
      "Ask each unanswered question this skill requires, one question per reply, then stop.",
      "When those answers are in this chat, write the copy.",
      fileExportPreparing,
    ].join(" "),
  ),
};
