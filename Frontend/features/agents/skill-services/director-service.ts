import type { AgentSkillService } from "@/features/agents/skill-services/types";

export const directorSkillService: AgentSkillService = {
  agentKey: "VIDEO_GENERATOR",
    seeder:
    "Treat Brand Brain as the factual brief, the same way Graphic Designer does. Extract and embed palette hex values, visual style, lighting, photography, materials, composition, products, pillars, voice, sound, and scene defaults. Copy @FileName tags from this brand's project visual files into the film prompt so the runtime can attach those stills to the video API. Write one timed film prompt for the selected video model. Do not invent missing brand facts; name gaps, then continue. Generate the clip — Director is a generation workspace, not a text-only briefing tool.",
};
