import "server-only";

import { assignableUserAgentDefinitions } from "@/features/agents/catalog/schema";
import {
  isMissingRelationInSchemaCacheError,
  isMissingTableError,
} from "@/lib/supabase/errors";
import { createAdminClient } from "@/lib/supabase/admin";

type BrandRow = {
  id: string;
  name: string;
  status: string;
};

type MembershipRow = {
  user_id: string;
  role: string;
};

type ProfileRow = {
  id: string;
  email: string;
  full_name: string | null;
};

type AgentRow = {
  id: string;
  key: string;
  name: string;
};

type UserAgentOverrideRow = {
  user_id: string;
  agent_id: string;
  is_enabled: boolean;
};

export type AdminAgentAccessWorkspace = {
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
  const admin = createAdminClient();
  const { data: brandData, error: brandError } = await admin
    .from("brands")
    .select("id, name, status")
    .order("name", { ascending: true });

  if (brandError) {
    throw brandError;
  }

  const brands = (brandData ?? []) as BrandRow[];
  const selectedBrand =
    (selectedBrandId
      ? brands.find((brand) => brand.id === selectedBrandId) ?? null
      : null) ?? null;

  const assignableAgents = assignableUserAgentDefinitions();
  const { data: agentData, error: agentError } = await admin
    .from("agents")
    .select("id, key, name")
    .in(
      "key",
      assignableAgents.map((agent) => agent.key),
    )
    .eq("is_active", true);

  if (agentError) {
    throw agentError;
  }

  const activeRows = (agentData ?? []) as AgentRow[];
  const agentByKey = new Map(activeRows.map((row) => [row.key, row]));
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
      brands,
      selectedBrand: null,
      agents,
      members: [],
      overrides: {},
      supportsUserAgentOverrides: true,
    };
  }

  const { data: membershipData, error: membershipError } = await admin
    .from("brand_memberships")
    .select("user_id, role")
    .eq("brand_id", selectedBrand.id)
    .eq("status", "ACTIVE")
    .order("created_at", { ascending: true });

  if (membershipError) {
    throw membershipError;
  }

  const memberships = (membershipData ?? []) as MembershipRow[];
  const memberUserIds = Array.from(
    new Set(memberships.map((membership) => membership.user_id)),
  );

  const profileMap = new Map<string, ProfileRow>();
  if (memberUserIds.length > 0) {
    const { data: profileData, error: profileError } = await admin
      .from("users_profile")
      .select("id, email, full_name")
      .in("id", memberUserIds);

    if (profileError) {
      throw profileError;
    }

    for (const profile of (profileData ?? []) as ProfileRow[]) {
      profileMap.set(profile.id, profile);
    }
  }

  const members = memberships.map((membership) => {
    const profile = profileMap.get(membership.user_id);
    return {
      userId: membership.user_id,
      email: profile?.email ?? "Unknown user",
      fullName: profile?.full_name ?? null,
      role: membership.role,
    };
  });

  const { data: overrideData, error: overrideError } = await admin
    .from("user_agent_overrides")
    .select("user_id, agent_id, is_enabled")
    .eq("brand_id", selectedBrand.id);

  if (
    overrideError &&
    !isMissingTableError(overrideError) &&
    !isMissingRelationInSchemaCacheError(overrideError)
  ) {
    throw overrideError;
  }
  const supportsUserAgentOverrides = !Boolean(
    overrideError &&
      (isMissingTableError(overrideError) ||
        isMissingRelationInSchemaCacheError(overrideError)),
  );

  const overrides = ((overrideData ?? []) as UserAgentOverrideRow[]).reduce<
    Record<string, boolean>
  >((accumulator, override) => {
    accumulator[`${override.user_id}:${override.agent_id}`] =
      override.is_enabled;
    return accumulator;
  }, {});

  return {
    brands,
    selectedBrand,
    agents,
    members,
    overrides,
    supportsUserAgentOverrides,
  };
}
