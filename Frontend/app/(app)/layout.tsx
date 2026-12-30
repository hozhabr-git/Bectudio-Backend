import { serverConfig } from "@/configuration/server";
import { getStudioVisibility } from "@/features/agents/studio-queries";
import { studioVisible } from "@/features/agents/studio-visibility";
import { cache, type CSSProperties } from "react";
import "@/features/brand-world/city-design.css";
import { redirect } from "next/navigation";

import { BreadcrumbLabelsProvider } from "@/components/app/breadcrumb-labels";
import { AuthOutlet } from "@/components/auth/AuthOutlet";
import { AppNavbar } from "@/components/app/AppNavbar";
import { Sidebar } from "@/components/app/Sidebar";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import {
  getActiveMembershipBrain,
  getActiveMembershipBrandId,
  getBrandAccessSummaryForProfile,
} from "@/features/access/queries";
import { getAgentCatalogWorkspace } from "@/features/agents/catalog/queries";
import { catalogAgentDefinitions } from "@/features/agents/catalog/schema";
import { frontendAgentSkills } from "@/features/admin/skill-lines/types";
import { listAssignedVipSkills } from "@/features/agents/skills/resolve";
import { requireUserProfile } from "@/features/auth/queries";
import { isPlatformOwnerProfile } from "@/features/auth/roles";
import { resolveCampaignStudioNavigationAccess } from "@/features/campaign-studio/access";
import {
  getUnreadNotificationCount,
  listNotificationsForProfile,
} from "@/features/notifications/queries";
import { getBrandAiBudgetSummary } from "@/features/openrouter/usage";
import { isDevelopmentUserBrand } from "@/features/development/access";
import { brandHostSlug } from "@/features/tenant/host";
import { readRequestTenantSlug } from "@/features/tenant/request";
import { createAdminClient } from "@/lib/supabase/admin";
import { brandIconPublicUrl } from "@/features/admin/brand-icons/storage";
import { BrandMediaProvider } from "@/features/brand-world/media-context";
import { loadBrandMedia } from "@/features/brand-world/media-server";

const getBrandIconUrl = cache(async (brandId: string) => {
  const { data } = await createAdminClient().from("brands").select("icon_path").eq("id", brandId).maybeSingle();
  return brandIconPublicUrl(data?.icon_path ?? null);
});

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { user, profile } = await requireUserProfile("/home");
  const accessSummaryPromise = getBrandAccessSummaryForProfile(profile.id);
  const catalogWorkspacePromise = getAgentCatalogWorkspace(profile.id).catch(
    () => null,
  );
  const accessSummary = await accessSummaryPromise;
  const tenantSlug = await readRequestTenantSlug();
  const onThisBrand =
    Boolean(tenantSlug) &&
    accessSummary.status === "ACTIVE_ACCESS" &&
    brandHostSlug(accessSummary.brandName ?? "") === tenantSlug;

  if (tenantSlug && !onThisBrand) {
    redirect(
      `/login?reason=tenant-access&message=${encodeURIComponent(`This account does not belong to ${tenantSlug}.`)}`,
    );
  }
  const assignedBrain =
    accessSummary.brandId && accessSummary.brandName
      ? {
          id: accessSummary.brandId,
          name: accessSummary.brandName,
        }
      : await getActiveMembershipBrain(profile.id);
  const campaignStudioBrandId =
    accessSummary.brandId ??
    assignedBrain?.id ??
    (await getActiveMembershipBrandId(profile.id));
  const campaignStudioPilotAccess = await resolveCampaignStudioNavigationAccess({
    profile,
    brandId: campaignStudioBrandId,
  }).catch(() => false);

  if (
    accessSummary.status !== "ACTIVE_ACCESS" &&
    !campaignStudioPilotAccess
  ) {
    return <>{children}</>;
  }

  const [catalogWorkspace, brandIconUrl, notifications, unreadCount, aiBudget] =
    await Promise.all([
      catalogWorkspacePromise,
      assignedBrain?.id
        ? getBrandIconUrl(assignedBrain.id).catch(() => null)
        : null,
      listNotificationsForProfile({
        profileId: profile.id,
        globalRole: profile.global_role,
        brandId: accessSummary.brandId ?? null,
        // This is a brand's client workspace: show only this brand's inbox, not
        // the cross-brand INTERNAL_TEAM inbox (which lives in /admin) — even if
        // the signed-in user also holds an internal/platform-owner role.
        includeInternalTeamInbox: false,
      }).catch(() => []),
      getUnreadNotificationCount({
        profileId: profile.id,
        globalRole: profile.global_role,
        brandId: accessSummary.brandId ?? null,
        includeInternalTeamInbox: false,
      }).catch(() => 0),
      accessSummary.brandId
        ? getBrandAiBudgetSummary(accessSummary.brandId).catch(() => null)
        : null,
    ]);
  const defByKey = new Map(
    catalogAgentDefinitions.map((definition) => [
      definition.key,
      definition,
    ]),
  );
  const catalogAgents = (catalogWorkspace?.agents ?? []).map((agent) => ({
    key: agent.key,
    name: defByKey.get(agent.key)?.name ?? agent.name,
    slug: agent.slug,
    state: agent.displayState,
  }));
  const brandId = accessSummary.brandId ?? assignedBrain?.id ?? null;
  const vipSkills = brandId
    ? await listAssignedVipSkills(brandId).catch(() => [])
    : [];
  const studioVisibility = brandId ? await getStudioVisibility(brandId) : {};
  const availableSkills = vipSkills.filter(skill => studioVisible(studioVisibility, skill.key));
  const studioSkills = availableSkills
    .filter((skill) => skill.studio)
    .map((skill) => ({ key: skill.key, name: skill.name, slug: skill.slug }));
  const vipAgents = frontendAgentSkills(availableSkills.filter((skill) => !skill.studio)).map(
    (skill) => ({
      key: skill.key,
      name: skill.name,
      slug: skill.slug,
      state: "ACTIVE",
    }),
  );
  const canManageTeam =
    isPlatformOwnerProfile(profile) ||
    accessSummary.membershipRole === "brand_owner" ||
    accessSummary.membershipRole === "OWNER";
  const sidebarProps = {
    email: user.email ?? profile.email,
    fullName: profile.full_name,
    role: profile.global_role,
    canAccessCampaignStudioPilot: campaignStudioPilotAccess && studioVisible(studioVisibility, "CAMPAIGN_STUDIO"),
    studioVisibility,
    planName: accessSummary.planName,
    credits: accessSummary.credits,
    aiBudget: aiBudget ?? null,
    agents: [...catalogAgents.filter(agent => !vipAgents.some(skill => skill.key === agent.key)), ...vipAgents].filter(agent => studioVisible(studioVisibility, agent.key)),
    studioSkills,
    brandName: assignedBrain?.name ?? accessSummary.brandName ?? null,
    showBrandName: serverConfig().showSidebarBrandName,
    showPluginMaker: isDevelopmentUserBrand(
      assignedBrain?.name ?? accessSummary.brandName,
    ),
    canManageTeam,
  };

  return (
    <AuthOutlet nextPath="/home">
      <BrandMediaProvider assets={brandId ? await loadBrandMedia(brandId) : []}>
      <SidebarProvider className="bextudio-city-shell" style={{ "--sidebar-width": "clamp(17.5rem, 22vw, 19.5rem)" } as CSSProperties}>
      <Sidebar {...sidebarProps} />
      <BreadcrumbLabelsProvider>
        <SidebarInset>
          <AppNavbar
            brandIconUrl={brandIconUrl}
            brandName={assignedBrain?.name ?? null}
            notifications={notifications}
            unreadCount={unreadCount}
            userName={profile.full_name ?? user.email ?? profile.email}
          />
          {/* overflow-x-clip (not hidden) prevents horizontal overflow without
              establishing a scroll container, so descendant `position: sticky`
              headers resolve against the document scroll. */}
          <div className="flex-1 overflow-x-clip p-4">{children}</div>
        </SidebarInset>
      </BreadcrumbLabelsProvider>
      </SidebarProvider>
      </BrandMediaProvider>
    </AuthOutlet>
  );
}
