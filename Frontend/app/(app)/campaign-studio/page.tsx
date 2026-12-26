import type { Metadata } from "next";
import { Building2Icon } from "lucide-react";

import { PageShell } from "@/components/ds/PageShell";
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@/components/ui/alert";
import { CampaignPilotList } from "@/features/admin/campaign-studio/components/CampaignPilotList";
import { CreateCampaignDialog } from "@/features/admin/campaign-studio/components/CreateCampaignDialog";
import {
  listCampaignPilotBrands,
  listCampaignPilots,
} from "@/features/admin/campaign-studio/services";
import { requireCampaignStudioPilotUser } from "@/features/campaign-studio/access";
import { ROUTES } from "@/lib/routes";

export const metadata: Metadata = {
  title: "Campaign Studio",
};

export const dynamic = "force-dynamic";

export default async function CampaignStudioPage() {
  const { profile } = await requireCampaignStudioPilotUser(
    ROUTES.campaignStudio,
  );

  const [campaigns, brands] = await Promise.all([
    listCampaignPilots(),
    listCampaignPilotBrands(),
  ]);

  return (
    <PageShell
      actions={<CreateCampaignDialog brands={brands} />}
      actionsAlignment="title"
      maxWidth="6xl"
      subtitle="Create and manage campaigns from strategy documents through creative development and proposal."
      title="Campaign Studio"
    >
      {!brands.length ? (
        <Alert>
          <Building2Icon />
          <AlertTitle>A Client Brand is required</AlertTitle>
          <AlertDescription>
            Create a Client Brand before starting a Campaign.
          </AlertDescription>
        </Alert>
      ) : null}

      <CampaignPilotList
        agencyWorkflowActions
        actorProfileId={profile.id}
        basePath={ROUTES.campaignStudio}
        canDeleteAllCampaigns={profile.global_role === "PLATFORM_OWNER"}
        campaigns={campaigns}
      />
    </PageShell>
  );
}
