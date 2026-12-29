import "server-only";
import { getStudioVisibility } from "@/features/agents/studio-queries";
import { serviceStudios, type StudioVisibility } from "@/features/agents/studio-visibility";
import { listAssignedVipSkills } from "@/features/agents/skills/resolve";
import { localizeAgentName } from "@/features/agents/catalog/agent-copy";

import { cookies } from "next/headers";

import { assignableUserAgentDefinitions } from "@/features/agents/catalog/schema";
import { ACCESS_COOKIE, backendFetch } from "@/lib/backend/api";

type BrandRow = {
  id: string;
  name: string;
  status: string;
};

type AgentRow = {
  id: string;
  key: string;
  name: string;
};

type TeamPayload = {
  members: Array<{ userId: string; email: string; name: string; role: string; agentKeys: string[] }>;
};

type OverrideRow = {
  userId: string;
  agentId: string;
  isEnabled: boolean;
};

export type AdminAgentAccessWorkspace = {
  studios: Array<{ key: string; name: string; fa: string; kind: string }>;
  visibility: StudioVisibility;
  brands: BrandRow[];
  selectedBrand: BrandRow | null;
  agents: AgentRow[];
  members: Array<{
    userId: string;
    email: string;
    fullName: string | null;
    role: string;
  }>;
  overrides: Record<string, boolean>;
  supportsUserAgentOverrides: boolean;
};

export async function getAdminAgentAccessWorkspace(
  selectedBrandId?: string,
): Promise<AdminAgentAccessWorkspace> {
  const token = (await cookies()).get(ACCESS_COOKIE)?.value ?? null;
  const empty: AdminAgentAccessWorkspace = {
    studios: [], visibility: {},
    brands: [],
    selectedBrand: null,
    agents: [],
    members: [],
    overrides: {},
    supportsUserAgentOverrides: true,
  };
  if (!token) return empty;

  const [brandResult, agentResult] = await Promise.all([
    backendFetch<BrandRow[]>("admin/brands?sortBy=name&sortOrder=ASC&page=1&limit=100", { token }),
    backendFetch<AgentRow[]>("catalog/agents", { token }),
  ]);
  const brands = brandResult.ok ? brandResult.data ?? [] : [];
  const selectedBrand =
    (selectedBrandId ? brands.find((brand) => brand.id === selectedBrandId) ?? null : null) ?? null;

  const assignableAgents = assignableUserAgentDefinitions();
  const agentByKey = new Map((agentResult.ok ? agentResult.data ?? [] : []).map((row) => [row.key, row]));
  const agents: AgentRow[] = [];
  for (const definition of assignableAgents) {
    const row = agentByKey.get(definition.key);
    if (!row) continue;
    agents.push({
      id: row.id,
      key: row.key,
      name: definition.name,
    });
  }

  if (!selectedBrand) {
    return {
      studios: [], visibility: {},
      brands,
      selectedBrand: null,
      agents,
      members: [],
      overrides: {},
      supportsUserAgentOverrides: true,
    };
  }

  const [teamResult, overrideResult, visibility, skills] = await Promise.all([
    backendFetch<TeamPayload>(`brands/${selectedBrand.id}/team`, {
      token,
      headers: { "X-Brand-Id": selectedBrand.id },
    }),
    backendFetch<OverrideRow[]>(`admin/brands/${selectedBrand.id}/agent-access`, { token }),
    getStudioVisibility(selectedBrand.id),
    listAssignedVipSkills(selectedBrand.id),
  ]);

  const members = (teamResult.ok ? teamResult.data?.members ?? [] : []).map((member) => ({
    userId: member.userId,
    email: member.email,
    fullName: member.name,
    role: member.role,
  }));

  const overrides = ((overrideResult.ok ? overrideResult.data : []) ?? []).reduce<Record<string, boolean>>(
    (accumulator, override) => {
      accumulator[`${override.userId}:${override.agentId}`] = override.isEnabled;
      return accumulator;
    },
    {},
  );

  const studios = new Map(agents.map(agent => [agent.key, { key: agent.key, name: agent.name, fa: localizeAgentName(agent.key, agent.name, "fa"), kind: "studio" }]));
  for (const studio of serviceStudios) studios.set(studio.key, { ...studio, kind: "studio" });
  for (const skill of skills) studios.set(skill.key, { key: skill.key, name: skill.name, fa: skill.name, kind: "skill" });
  return {
    studios: [...studios.values()], visibility,
    brands,
    selectedBrand,
    agents,
    members,
    overrides,
    supportsUserAgentOverrides: overrideResult.ok,
  };
}
