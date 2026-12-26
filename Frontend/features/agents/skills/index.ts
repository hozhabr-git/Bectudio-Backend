import "server-only";

import type { CatalogAgentKey } from "@/features/agents/catalog/types";
import { agentSkillsByKey } from "@/features/agents/skills/generated";

export function getAgentSkillPrompt(agentKey: CatalogAgentKey): string {
  return agentSkillsByKey[agentKey]?.trim() ?? "";
}
