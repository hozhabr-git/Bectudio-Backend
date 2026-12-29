import "server-only";
import { getStudioVisibility } from "@/features/agents/studio-queries";
import { studioVisible } from "@/features/agents/studio-visibility";

import { cookies } from "next/headers";

import { frontendAgentSkills } from "@/features/admin/skill-lines/types";
import { getBrandBrainWorkspace } from "@/features/agents/brain/queries";
import {
  applyUserAgentAccessOverride,
  catalogAgentDefinitions,
  catalogAgentKeyFromRoute,
  catalogAgentKeys,
  deriveAgentDisplayState,
} from "@/features/agents/catalog/schema";
import type {
  AgentCatalogItem,
  AgentCatalogWorkspace,
  CatalogAgentKey,
} from "@/features/agents/catalog/types";
import { listAssignedVipSkills } from "@/features/agents/skills/resolve";
import { ACCESS_COOKIE } from "@/lib/api";
import { backendFetch } from "@/lib/backend/api";

type AgentRow = {
  id: string;
  key: string;
};

type AgentEntitlementRow = {
  id: string;
  agent_id: string;
  status: string;
  activated_at: string | null;
};

async function accessToken() {
  const jar = await cookies();
  return jar.get(ACCESS_COOKIE)?.value ?? null;
}

async function getActiveCatalogAgentRows(): Promise<AgentRow[]> {
  const token = await accessToken();
  if (!token) return [];
  const result = await backendFetch<AgentRow[]>("catalog/agents", { token });
  if (!result.ok || !result.data) {
    throw new Error(result.message);
  }
  const keys = new Set<string>(catalogAgentKeys);
  return result.data.filter((agent) => keys.has(agent.key));
}

async function getCatalogAgentsByKey() {
  const agents = await getActiveCatalogAgentRows();

  return new Map(
    agents.map((agent) => [
      agent.key as CatalogAgentKey,
      agent,
    ]),
  );
}

async function getEntitlementsByAgentId({
  brandId,
  agentIds,
}: {
  brandId: string;
  agentIds: string[];
}) {
  if (agentIds.length === 0) {
    return new Map<string, AgentEntitlementRow>();
  }

  const token = await accessToken();
  if (!token) return new Map<string, AgentEntitlementRow>();
  const result = await backendFetch<
    Array<{ id: string; agentId: string; status: string; activatedAt: string | null }>
  >(`brands/${brandId}/agent-entitlements`, { token });
  if (!result.ok || !result.data) {
    throw new Error(result.message);
  }
  const wanted = new Set(agentIds);
  return new Map(
    result.data
      .filter((entitlement) => wanted.has(entitlement.agentId))
      .map((entitlement) => [
        entitlement.agentId,
        {
          id: entitlement.id,
          agent_id: entitlement.agentId,
          status: entitlement.status,
          activated_at: entitlement.activatedAt,
        },
      ]),
  );
}

async function getUserAgentOverridesByAgentId({
  brandId,
  profileId,
  agentIds,
}: {
  brandId: string;
  profileId: string;
  agentIds: string[];
}) {
  void profileId;
  if (agentIds.length === 0) return new Map<string, boolean>();
  const token = await accessToken();
  if (!token) return new Map<string, boolean>();
  const result = await backendFetch<Array<{ agentId: string; isEnabled: boolean }>>(
    `brands/${brandId}/my-agent-overrides`,
    { token, headers: { "X-Brand-Id": brandId } },
  );
  if (!result.ok || !result.data) throw new Error("Studio access could not be loaded.");
  const wanted = new Set(agentIds);
  return new Map(
    result.data.filter((row) => wanted.has(row.agentId)).map((row) => [row.agentId, row.isEnabled]),
  );
}

export async function getAgentCatalogWorkspace(
  profileId: string,
  includeHiddenRuntime = false,
): Promise<AgentCatalogWorkspace | null> {
  const brainWorkspace = await getBrandBrainWorkspace(profileId);

  if (!brainWorkspace.access) {
    return null;
  }

  const agentsByKey = await getCatalogAgentsByKey();
  const agentIds = Array.from(agentsByKey.values()).map((agent) => agent.id);
  const [entitlementsByAgentId, userOverridesByAgentId] = await Promise.all([
    getEntitlementsByAgentId({
      brandId: brainWorkspace.access.brandId,
      agentIds,
    }),
    getUserAgentOverridesByAgentId({
      brandId: brainWorkspace.access.brandId,
      profileId,
      agentIds,
    }),
  ]);
  const assignedSkills = await listAssignedVipSkills(
    brainWorkspace.access.brandId,
  ).catch(() => []);
  const visibility = await getStudioVisibility(brainWorkspace.access.brandId);
  const visibleSkills = assignedSkills.filter(skill => studioVisible(visibility, skill.key));
  const assignedVipKeys = new Set(visibleSkills.map((skill) => skill.key));
  const vipSkills = [
    ...frontendAgentSkills(visibleSkills.filter(skill => !skill.studio)),
    ...visibleSkills.filter(skill => skill.studio),
  ];
  const standaloneVipAgentKeys = catalogAgentDefinitions
    .map((definition) => definition.key)
    .filter((key) => assignedVipKeys.has(key));
  const agents: AgentCatalogItem[] = catalogAgentDefinitions.map(
    (definition) => {
      const agent = agentsByKey.get(definition.key) ?? null;
      const entitlement = agent
        ? entitlementsByAgentId.get(agent.id) ?? null
        : null;
      const state = deriveAgentDisplayState({
        entitlementStatus: entitlement?.status ?? null,
        brainReady: brainWorkspace.readiness.isReady,
        standalone: standaloneVipAgentKeys.includes(definition.key),
        vipWorkspace: assignedVipKeys.has(definition.key),
      });
      const item: AgentCatalogItem = {
        key: definition.key,
        slug: definition.slug,
        name: definition.name,
        description: definition.description,
        agentId: agent?.id ?? null,
        entitlementId: entitlement?.id ?? null,
        entitlementStatus: entitlement?.status ?? null,
        activatedAt: entitlement?.activated_at ?? null,
        ...state,
      };

      if (!agent) {
        return item;
      }

      const override = userOverridesByAgentId.get(agent.id);
      if (override === false) {
        return applyUserAgentAccessOverride(item, false);
      }
      if (assignedVipKeys.has(item.key)) {
        return item;
      }

      if (override === true) {
        return applyUserAgentAccessOverride(item, true);
      }

      return item;
    },
  );
  const access = await accessToken();
  const mine = access
    ? await backendFetch<{ unrestricted: boolean; agentKeys: string[] }>(
        `brands/${brainWorkspace.access.brandId}/my-agents`,
        { token: access, headers: { "X-Brand-Id": brainWorkspace.access.brandId } },
      )
    : null;
  if (!mine?.ok || !mine.data) throw new Error("Studio assignments could not be loaded.");
  const allowed =
    mine?.ok && mine.data && !mine.data.unrestricted ? new Set(mine.data.agentKeys) : null;
  const visibleAgents = agents.filter(agent => (includeHiddenRuntime || studioVisible(visibility, agent.key)) && (!allowed || allowed.has(agent.key)));

  return {
    access: brainWorkspace.access,
    brainReady: brainWorkspace.readiness.isReady,
    brainReadinessMessage: brainWorkspace.readiness.message,
    studioVisibility: visibility,
    standaloneVipAgentKeys,
    vipSkills,
    agents: visibleAgents,
  };
}

export async function getAgentCatalogDetail({
  profileId,
  agentKey,
  includeHiddenRuntime = false,
}: {
  profileId: string;
  agentKey: string;
  includeHiddenRuntime?: boolean;
}) {
  const normalizedAgentKey = catalogAgentKeyFromRoute(agentKey);

  if (!normalizedAgentKey) {
    return null;
  }

  const workspace = await getAgentCatalogWorkspace(profileId, includeHiddenRuntime);

  if (!workspace) {
    return null;
  }

  const agent =
    workspace.agents.find((item) => item.key === normalizedAgentKey) ?? null;

  return agent ? { workspace, agent } : null;
}
