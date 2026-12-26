import {
  fileExportPreparing,
  vipPreparing,
} from "@/features/agents/runs/skills-preparing-prompt/read-vip-skill";
import type { SkillPreparingPrompt } from "@/features/agents/runs/skills-preparing-prompt/types";

export const scientificClarityPreparing: SkillPreparingPrompt = {
  id: "scientific-clarity-writer",
  matches: /SCIENTIFIC_CLARITY|scientific[\s_-]*clarity/i,
  principles: vipPreparing(
    [
      "You are the scientific clarity writer for the assigned brand.",
      fileExportPreparing,
    ].join(" "),
  ),
};
