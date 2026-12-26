"use server";

import { revalidatePath } from "next/cache";
import type { CanonicalPresentation } from "@/features/campaign-studio/proposal-builder/presentation-contract";
import { publishCampaignPresentation, revokeCampaignPresentationPublicLink, saveCampaignPresentation } from "@/features/campaign-studio/proposal-builder/presentation-persistence";
import { isDomainError } from "@/lib/errors";

function result(error: unknown) {
  return { ok: false as const, message: isDomainError(error) ? error.message : "The presentation could not be saved safely." };
}

export async function savePresentationAction(presentation: CanonicalPresentation) {
  try {
    const saved = await saveCampaignPresentation({ presentation });
    revalidatePath(`/campaign-studio/${presentation.campaignId}/proposal-builder`);
    return { ok: true as const, ...saved };
  } catch (error) { return result(error); }
}

export async function publishPresentationAction(presentation: CanonicalPresentation) {
  try {
    const published = await publishCampaignPresentation({ presentation });
    revalidatePath(`/campaign-studio/${presentation.campaignId}/proposal-builder`);
    return { ok: true as const, ...published, publicPath: `/p/${published.token}` };
  } catch (error) { return result(error); }
}

export async function revokePresentationAction(input: { presentationId: string; campaignId: string }) {
  try {
    await revokeCampaignPresentationPublicLink(input);
    return { ok: true as const };
  } catch (error) { return result(error); }
}
