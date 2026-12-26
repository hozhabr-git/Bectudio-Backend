import type { CatalogAgentKey } from "@/features/agents/catalog/types";
import { bexlogixSkillService } from "@/features/agents/skill-services/bexlogix-service";
import { brandDigitalTwinSkillService } from "@/features/agents/skill-services/brand-digital-twin-service";
import { brandPromoterSkillService } from "@/features/agents/skill-services/brand-promoter-service";
import { campaignDesignerSkillService } from "@/features/agents/skill-services/campaign-designer-service";
import { detailDesignSkillService } from "@/features/agents/skill-services/detail-design-service";
import { directorSkillService } from "@/features/agents/skill-services/director-service";
import { graphicDesignerSkillService } from "@/features/agents/skill-services/graphic-designer-service";
import { secureChatSkillService } from "@/features/agents/skill-services/secure-chat-service";
import { storyTellerSkillService } from "@/features/agents/skill-services/story-teller-service";
import type { AgentSkillService } from "@/features/agents/skill-services/types";

const skillServices: AgentSkillService[] = [
  graphicDesignerSkillService,
  directorSkillService,
  campaignDesignerSkillService,
  brandDigitalTwinSkillService,
  storyTellerSkillService,
  brandPromoterSkillService,
  detailDesignSkillService,
  secureChatSkillService,
  bexlogixSkillService,
];

export const skillSeederByAgentKey: Record<CatalogAgentKey, string> =
  skillServices.reduce<Record<CatalogAgentKey, string>>((accumulator, service) => {
    accumulator[service.agentKey] = service.seeder;
    return accumulator;
  }, {} as Record<CatalogAgentKey, string>);
