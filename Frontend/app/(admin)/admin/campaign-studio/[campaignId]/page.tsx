import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { CampaignWorkspace } from "@/features/admin/campaign-studio/components/CampaignWorkspace";
import { getCampaignPilotById } from "@/features/admin/campaign-studio/services";
import {
  isCampaignWorkspaceTab,
  type CampaignWorkspaceTab,
} from "@/features/admin/campaign-studio/types";
import { requirePlatformOwner } from "@/features/auth/queries";

export const metadata: Metadata = {
  title: "Campaign Workspace | Campaign Studio Pilot",
};

export const dynamic = "force-dynamic";

export default async function CampaignWorkspacePage({
  params,
  searchParams,
}: {
  params: Promise<{ campaignId: string }>;
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requirePlatformOwner("/admin/campaign-studio");

  const [{ campaignId }, resolvedSearchParams] = await Promise.all([
    params,
    searchParams ??
      Promise.resolve<Record<string, string | string[] | undefined>>({}),
  ]);
  const workspace = await getCampaignPilotById(campaignId);

  if (!workspace) {
    notFound();
  }

  const tabParam = resolvedSearchParams.tab;
  const requestedTab = typeof tabParam === "string" ? tabParam : undefined;
  const activeTab: CampaignWorkspaceTab = isCampaignWorkspaceTab(requestedTab)
    ? requestedTab
    : "overview";

  return (
    <CampaignWorkspace
      activeTab={activeTab}
      basePath="/admin/campaign-studio"
      workspace={workspace}
    />
  );
}
