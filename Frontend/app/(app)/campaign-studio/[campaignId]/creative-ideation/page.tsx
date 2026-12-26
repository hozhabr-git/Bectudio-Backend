import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";

import { SetBreadcrumbLabels } from "@/components/app/breadcrumb-labels";
import { requireCampaignStudioPilotUser } from "@/features/campaign-studio/access";
import { CreativeIdeationWorkspace } from "@/features/campaign-studio/creative-ideation/components/CreativeIdeationWorkspace";
import { getCreativeIdeationWorkspace } from "@/features/campaign-studio/creative-ideation/services";

export const metadata: Metadata = { title: "Creative Brief | Campaign Studio" };
export const dynamic = "force-dynamic";

export default async function CreativeIdeationPage({
  params,
  searchParams,
}: {
  params: Promise<{ campaignId: string }>;
  searchParams: Promise<{ workspace?: string }>;
}) {
  const { campaignId } = await params;
  const { workspace: requestedWorkspace } = await searchParams;
  if (requestedWorkspace === "visual-development") {
    redirect(`/campaign-studio/${campaignId}/visual-development`);
  }
  const path = `/campaign-studio/${campaignId}/creative-ideation`;
  await requireCampaignStudioPilotUser(path);
  const workspace = await getCreativeIdeationWorkspace(campaignId);
  if (!workspace) notFound();
  return (
    <>
      <SetBreadcrumbLabels labels={{ [`/campaign-studio/${campaignId}`]: workspace.campaign.name, [path]: "Creative Brief" }} />
      <CreativeIdeationWorkspace workspace={workspace} />
    </>
  );
}
