import {
  fileExportPreparing,
  vipPreparing,
} from "@/features/agents/runs/skills-preparing-prompt/read-vip-skill";
import type { SkillPreparingPrompt } from "@/features/agents/runs/skills-preparing-prompt/types";

export const visualBriefDirectorPreparing: SkillPreparingPrompt = {
  id: "visual-brief-director",
  matches: /VISUAL_BRIEF|visual[\s_-]*brief/i,
  principles: vipPreparing(
    [
      "You are the visual brief director for the assigned brand.",
      fileExportPreparing,
    ].join(" "),
  ),
};
