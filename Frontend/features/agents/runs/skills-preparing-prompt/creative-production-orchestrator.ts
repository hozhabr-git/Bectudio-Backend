import {
  fileExportPreparing,
  vipPreparing,
} from "@/features/agents/runs/skills-preparing-prompt/read-vip-skill";
import type { SkillPreparingPrompt } from "@/features/agents/runs/skills-preparing-prompt/types";

export const creativeProductionOrchestratorPreparing: SkillPreparingPrompt = {
  id: "creative-production-orchestrator",
  matches: /CREATIVE_PRODUCTION_ORCHESTRATOR|orchestrat/i,
  principles: vipPreparing(
    [
      "You are the creative production orchestrator for the assigned brand.",
      fileExportPreparing,
    ].join(" "),
  ),
};
