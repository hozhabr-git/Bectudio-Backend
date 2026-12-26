import "server-only";

import { cache } from "react";
import { redirect } from "next/navigation";

import { getBrandAccessSummaryForProfile } from "@/features/access/queries";
import { campaignStudioAssignableAgent } from "@/features/agents/catalog/schema";
import { requireUserProfile } from "@/features/auth/queries";
import { isPlatformOwnerProfile } from "@/features/auth/roles";
import type { UserProfile } from "@/features/auth/types";
import {
  isMissingRelationInSchemaCacheError,
  isMissingTableError,
} from "@/lib/supabase/errors";
import { createAdminClient } from "@/lib/supabase/admin";

export const CAMPAIGN_STUDIO_AGENT_KEY = campaignStudioAssignableAgent.key;

export function canAccessCampaignStudioPilot(
  profile: Pick<UserProfile, "global_role">,
) {
  return isPlatformOwnerProfile(profile);
}

function isUnavailableOverrideError(error: unknown) {
  return (
    isMissingTableError(error) || isMissingRelationInSchemaCacheError(error)
  );
}

export const isCampaignStudioAssignedToUser = cache(
  async function isCampaignStudioAssignedToUser(
    profileId: string,
    brandId: string | null,
  ) {
    if (!brandId) return false;

    const admin = createAdminClient();
    const { data: agent, error: agentError } = await admin
      .from("agents")
      .select("id")
      .eq("key", CAMPAIGN_STUDIO_AGENT_KEY)
      .eq("is_active", true)
      .maybeSingle();

    if (agentError || !agent) return false;

    const { data: membership, error: membershipError } = await admin
      .from("brand_memberships")
      .select("id")
      .eq("brand_id", brandId)
      .eq("user_id", profileId)
      .eq("status", "ACTIVE")
      .maybeSingle();

    if (membershipError || !membership) return false;

    const { data: override, error: overrideError } = await admin
      .from("user_agent_overrides")
      .select("is_enabled")
      .eq("brand_id", brandId)
      .eq("user_id", profileId)
      .eq("agent_id", agent.id)
      .maybeSingle();

    if (overrideError) {
      if (isUnavailableOverrideError(overrideError)) return false;
      throw overrideError;
    }

    return override?.is_enabled === true;
  },
);

export async function resolveCampaignStudioNavigationAccess({
  profile,
  brandId,
}: {
  profile: Pick<UserProfile, "id" | "global_role">;
  brandId: string | null;
}) {
  if (canAccessCampaignStudioPilot(profile)) return true;

  return isCampaignStudioAssignedToUser(profile.id, brandId);
}

/**
 * Campaign Studio is available to platform owners and to brand members who
 * have Campaign Studio enabled in User Agent Access.
 */
export async function requireCampaignStudioPilotUser(
  nextPath = "/campaign-studio",
) {
  const { user, profile } = await requireUserProfile(nextPath);

  if (canAccessCampaignStudioPilot(profile)) {
    return { user, profile };
  }

  const access = await getBrandAccessSummaryForProfile(profile.id);
  const assigned = await isCampaignStudioAssignedToUser(
    profile.id,
    access.brandId,
  );

  if (!assigned) {
    redirect("/home");
  }

  return { user, profile };
}
