import { NextResponse } from "next/server";

import { requireCampaignStudioPilotUser } from "@/features/campaign-studio/access";
import { processPendingCampaignBrainBuild } from "@/features/campaign-studio/campaign-brain-build-worker";
import { ROUTES } from "@/lib/routes";
import { isUuid } from "@/lib/utils";

export const maxDuration = 300;

export async function POST(
  _request: Request,
  { params }: { params: Promise<{ campaignId: string }> },
) {
  const { campaignId } = await params;
  if (!isUuid(campaignId)) {
    return NextResponse.json({ error: "Campaign could not be verified." }, { status: 400 });
  }

  await requireCampaignStudioPilotUser(`${ROUTES.campaignStudio}/${campaignId}`);
  const result = await processPendingCampaignBrainBuild(campaignId);
  return NextResponse.json(result);
}
