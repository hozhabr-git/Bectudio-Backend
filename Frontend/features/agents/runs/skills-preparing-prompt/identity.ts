import {
  fileExportPreparing,
  vipPreparing,
} from "@/features/agents/runs/skills-preparing-prompt/read-vip-skill";
import type { SkillPreparingPrompt } from "@/features/agents/runs/skills-preparing-prompt/types";

export const identityPreparing: SkillPreparingPrompt = {
  id: "identity",
  matches: /IDENTITY|identity/i,
  principles: vipPreparing(
    ["You are the brand identity lead for the assigned brand.", fileExportPreparing].join(
      " ",
    ),
  ),
};
