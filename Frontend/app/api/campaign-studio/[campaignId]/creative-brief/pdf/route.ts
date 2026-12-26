import { requireCampaignStudioPilotUser } from "@/features/campaign-studio/access";
import { getApprovedCreativeBriefDownload } from "@/features/campaign-studio/creative-ideation/approval";

export async function GET(_request: Request, { params }: { params: Promise<{ campaignId: string }> }) {
  const { campaignId } = await params;
  await requireCampaignStudioPilotUser(`/campaign-studio/${campaignId}/creative-ideation`);
  const signedUrl = await getApprovedCreativeBriefDownload(campaignId);
  if (!signedUrl) return Response.json({ error: "Creative Brief PDF not found." }, { status: 404 });
  return Response.redirect(signedUrl, 307);
}
