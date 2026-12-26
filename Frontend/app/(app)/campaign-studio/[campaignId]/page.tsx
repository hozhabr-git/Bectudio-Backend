import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { SetBreadcrumbLabels } from "@/components/app/breadcrumb-labels";
import { getCampaignPilotById } from "@/features/admin/campaign-studio/services";
import { requireCampaignStudioPilotUser } from "@/features/campaign-studio/access";
import { CampaignRoadmapWorkspace } from "@/features/campaign-studio/components/CampaignRoadmapWorkspace";
import { ROUTES } from "@/lib/routes";

export const metadata: Metadata = {
  title: "Campaign Workspace | Campaign Studio",
};

export const dynamic = "force-dynamic";

export default async function CampaignWorkspacePage({
  params,
}: {
  params: Promise<{ campaignId: string }>;
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { campaignId } = await params;

  await requireCampaignStudioPilotUser(
    `${ROUTES.campaignStudio}/${campaignId}`,
  );

  const workspace = await getCampaignPilotById(campaignId);

  if (!workspace) {
    notFound();
  }

  return (
    <>
      <SetBreadcrumbLabels
        labels={{
          [`${ROUTES.campaignStudio}/${campaignId}`]:
            workspace.campaign.name,
        }}
      />
      <CampaignRoadmapWorkspace workspace={workspace} />
    </>
  );
}
