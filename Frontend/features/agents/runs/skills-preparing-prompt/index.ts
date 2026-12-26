import { brandCreativePreparing } from "@/features/agents/runs/skills-preparing-prompt/brand-creative";
import { calendarPreparing } from "@/features/agents/runs/skills-preparing-prompt/calendar";
import { campaignPreparing } from "@/features/agents/runs/skills-preparing-prompt/campaign";
import { copywriterPreparing } from "@/features/agents/runs/skills-preparing-prompt/copywriter";
import { creativeProductionOrchestratorPreparing } from "@/features/agents/runs/skills-preparing-prompt/creative-production-orchestrator";
import { identityPreparing } from "@/features/agents/runs/skills-preparing-prompt/identity";
import { imageGeneratorPreparing } from "@/features/agents/runs/skills-preparing-prompt/image-generator";
import { knowledgePreparing } from "@/features/agents/runs/skills-preparing-prompt/knowledge";
import { publicationPreparing } from "@/features/agents/runs/skills-preparing-prompt/publication";
import { scientificClarityPreparing } from "@/features/agents/runs/skills-preparing-prompt/scientific-clarity-writer";
import { socialPreparing } from "@/features/agents/runs/skills-preparing-prompt/social";
import { readVipSkillRule } from "@/features/agents/runs/skills-preparing-prompt/read-vip-skill";
import type { SkillPreparingPrompt } from "@/features/agents/runs/skills-preparing-prompt/types";
import { videoDirectorPreparing } from "@/features/agents/runs/skills-preparing-prompt/video-director";
import { videoGeneratorPreparing } from "@/features/agents/runs/skills-preparing-prompt/video-generator";
import { visualBriefDirectorPreparing } from "@/features/agents/runs/skills-preparing-prompt/visual-brief-director";

const preparingPrompts: readonly SkillPreparingPrompt[] = [
  publicationPreparing,
  videoDirectorPreparing,
  videoGeneratorPreparing,
  imageGeneratorPreparing,
  campaignPreparing,
  copywriterPreparing,
  socialPreparing,
  calendarPreparing,
  identityPreparing,
  knowledgePreparing,
  scientificClarityPreparing,
  visualBriefDirectorPreparing,
  brandCreativePreparing,
  creativeProductionOrchestratorPreparing,
];

export function preparingPromptFor(...keys: Array<string | null | undefined>) {
  for (const key of keys) {
    const hay = key?.trim() ?? "";
    if (!hay) continue;
    const match = preparingPrompts.find((skill) => skill.matches.test(hay));
    if (match) return match.principles;
  }
  return readVipSkillRule;
}

export function preparingPromptId(...keys: Array<string | null | undefined>) {
  for (const key of keys) {
    const hay = key?.trim() ?? "";
    if (!hay) continue;
    const match = preparingPrompts.find((skill) => skill.matches.test(hay));
    if (match) return match.id;
  }
  return null;
}
