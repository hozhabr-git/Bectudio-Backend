import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getBrandAccessSummaryForProfile } from "@/features/access/queries";
import { campaignStudioAssignableAgent } from "@/features/agents/catalog/schema";
import { getStudioVisibility } from "@/features/agents/studio-queries";
import { studioVisible, userAgentEnabled } from "@/features/agents/studio-visibility";
import { requireUserProfile } from "@/features/auth/queries";
import { isPlatformOwnerProfile } from "@/features/auth/roles";
import type { UserProfile } from "@/features/auth/types";
import { ACCESS_COOKIE, backendFetch } from "@/lib/backend/api";

export const CAMPAIGN_STUDIO_AGENT_KEY = campaignStudioAssignableAgent.key;
export function canAccessCampaignStudioPilot(profile: Pick<UserProfile, "global_role">) {
  return isPlatformOwnerProfile(profile);
}
export const isCampaignStudioAssignedToUser = cache(async function (_profileId: string, brandId: string | null) {
  if (!brandId) return false;
  const token = (await cookies()).get(ACCESS_COOKIE)?.value;
  if (!token) return false;
  const [agents, overrides, visibility] = await Promise.all([
    backendFetch<Array<{ id: string; key: string }>>("catalog/agents", { token }),
    backendFetch<Array<{ agentId: string; isEnabled: boolean }>>(`brands/${brandId}/my-agent-overrides`, { token }),
    getStudioVisibility(brandId),
  ]);
  if (!agents.ok || !overrides.ok || !studioVisible(visibility, CAMPAIGN_STUDIO_AGENT_KEY)) return false;
  const agent = agents.data?.find(row => row.key === CAMPAIGN_STUDIO_AGENT_KEY);
  return !!agent && userAgentEnabled(overrides.data?.find(row => row.agentId === agent.id)?.isEnabled);
});
export async function resolveCampaignStudioNavigationAccess({ profile, brandId }: {
  profile: Pick<UserProfile, "id" | "global_role">; brandId: string | null;
}) {
  if (!brandId) return canAccessCampaignStudioPilot(profile);
  return isCampaignStudioAssignedToUser(profile.id, brandId);
}
export async function requireCampaignStudioPilotUser(nextPath = "/campaign-studio") {
  const { user, profile } = await requireUserProfile(nextPath);
  const access = await getBrandAccessSummaryForProfile(profile.id);
  if (!await resolveCampaignStudioNavigationAccess({ profile, brandId: access.brandId })) redirect("/home");
  return { user, profile };
}
