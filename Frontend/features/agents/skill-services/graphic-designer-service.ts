import type { AgentSkillService } from "@/features/agents/skill-services/types";

export const graphicDesignerSkillService: AgentSkillService = {
  agentKey: "IMAGE_GENERATOR",
  seeder:
    "Prioritize visual specificity and on-brand consistency. Validate subject, composition, light, color system, and mood before final output. Copy @FileName tags from this brand's project visual files so the runtime can attach those stills to the image API.",
};
