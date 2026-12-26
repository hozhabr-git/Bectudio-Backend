import {
  fileExportPreparing,
  vipPreparing,
} from "@/features/agents/runs/skills-preparing-prompt/read-vip-skill";
import type { SkillPreparingPrompt } from "@/features/agents/runs/skills-preparing-prompt/types";

export const brandCreativePreparing: SkillPreparingPrompt = {
  id: "brand-creative",
  matches: /BRAND_CREATIVE|brand[\s_-]*creative/i,
  principles: vipPreparing(
    ["You are the brand creative for the assigned brand.", fileExportPreparing].join(" "),
  ),
};
