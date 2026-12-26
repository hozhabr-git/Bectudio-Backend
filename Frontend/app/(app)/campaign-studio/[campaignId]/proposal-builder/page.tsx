import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { SetBreadcrumbLabels } from "@/components/app/breadcrumb-labels";
import { requireCampaignStudioPilotUser } from "@/features/campaign-studio/access";
import { ProposalBuilderWorkspace } from "@/features/campaign-studio/proposal-builder/components/ProposalBuilderWorkspace";
import { getExecutionAssetsWorkspace } from "@/features/campaign-studio/proposal-builder/execution-assets-ui-services";
import {
  ensureWorkflow,
  getProposalWorkflow,
} from "@/features/campaign-studio/proposal-builder/proposal-workflow";

export const metadata: Metadata = {
  title: "Creative Development | Campaign Studio",
};
export const dynamic = "force-dynamic";

export default async function CampaignProposalBuilderPage({
  params,
}: {
  params: Promise<{ campaignId: string }>;
}) {
  const { campaignId } = await params;
  const path = `/campaign-studio/${campaignId}/proposal-builder`;

  await requireCampaignStudioPilotUser(path);

  const proposal = await getExecutionAssetsWorkspace(campaignId);

  if (!proposal) notFound();

  await ensureWorkflow(campaignId);
  const workflow = await getProposalWorkflow(campaignId);

  return (
    <>
      <SetBreadcrumbLabels
        labels={{
          [`/campaign-studio/${campaignId}`]: proposal.campaignName,
          [path]: "Creative Development",
        }}
      />
      <ProposalBuilderWorkspace data={proposal} workflow={workflow} />
    </>
  );
}
