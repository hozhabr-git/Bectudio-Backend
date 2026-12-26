import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { SetBreadcrumbLabels } from "@/components/app/breadcrumb-labels";
import { requireCampaignStudioPilotUser } from "@/features/campaign-studio/access";
import { VisualDevelopmentWorkspace } from "@/features/campaign-studio/visual-development/components/VisualDevelopmentWorkspace";
import { getVisualDevelopmentWorkspace } from "@/features/campaign-studio/visual-development/ui-services";

export const metadata: Metadata = { title: "Visual Development | Campaign Studio" };
export const dynamic = "force-dynamic";

export default async function VisualDevelopmentPage({
  params,
}: {
  params: Promise<{ campaignId: string }>;
}) {
  const { campaignId } = await params;
  const path = `/campaign-studio/${campaignId}/visual-development`;
  await requireCampaignStudioPilotUser(path);

  const workspace = await getVisualDevelopmentWorkspace(campaignId);
  if (!workspace) notFound();

  return (
    <>
      <SetBreadcrumbLabels
        labels={{
          [`/campaign-studio/${campaignId}`]: workspace.campaignName,
          [path]: "Visual Development",
        }}
      />
      <VisualDevelopmentWorkspace data={workspace} />
    </>
  );
}
