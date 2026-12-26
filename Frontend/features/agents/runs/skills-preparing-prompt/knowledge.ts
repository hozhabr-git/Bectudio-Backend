import {
  fileExportPreparing,
  vipPreparing,
} from "@/features/agents/runs/skills-preparing-prompt/read-vip-skill";
import type { SkillPreparingPrompt } from "@/features/agents/runs/skills-preparing-prompt/types";

export const knowledgePreparing: SkillPreparingPrompt = {
  id: "knowledge",
  matches: /KNOWLEDGE|knowledge/i,
  principles: vipPreparing(
    ["You are the brand knowledge skill for the assigned brand.", fileExportPreparing].join(
      " ",
    ),
  ),
};
