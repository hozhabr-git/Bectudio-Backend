import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { SetBreadcrumbLabels } from "@/components/app/breadcrumb-labels";
import { getCampaignPilotDocumentBySlug } from "@/features/admin/campaign-studio/services";
import { requireCampaignStudioPilotUser } from "@/features/campaign-studio/access";
import { CampaignDocumentWorkspace } from "@/features/campaign-studio/components/CampaignDocumentWorkspace";
import { ROUTES } from "@/lib/routes";

export const metadata: Metadata = {
  title: "Campaign Document | Campaign Studio",
};

export const dynamic = "force-dynamic";

export default async function CampaignDocumentPage({
  params,
}: {
  params: Promise<{ campaignId: string; documentSlug: string }>;
}) {
  const { campaignId, documentSlug } = await params;
  const campaignPath = `${ROUTES.campaignStudio}/${campaignId}`;
  const documentPath = `${campaignPath}/documents/${documentSlug}`;

  await requireCampaignStudioPilotUser(documentPath);

  const data = await getCampaignPilotDocumentBySlug(
    campaignId,
    documentSlug,
  );

  if (!data) {
    notFound();
  }

  return (
    <>
      <SetBreadcrumbLabels
        labels={{
          [campaignPath]: data.workspace.campaign.name,
          [documentPath]: data.document.title,
        }}
      />
      <CampaignDocumentWorkspace data={data} />
    </>
  );
}
