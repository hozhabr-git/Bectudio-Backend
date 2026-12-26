"use server";

import { revalidatePath } from "next/cache";

import { requireCampaignStudioPilotUser } from "@/features/campaign-studio/access";
import { isDomainError } from "@/lib/errors";
import { logServerError } from "@/lib/logging/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isUuid } from "@/lib/utils";

const pathFor = (campaignId: string) => `/campaign-studio/${campaignId}/creative-ideation`;

export async function publishCreativeStrategyUpdateAction(input: { campaignId: string; changeSetId: string }) {
  if (!isUuid(input.campaignId) || !isUuid(input.changeSetId)) return { ok: false as const, message: "This Strategy update could not be verified." };
  return {
    ok: false as const,
    message:
      "Direct Strategy update publication is disabled. Run Final Coherence Review on the complete six-section Candidate, then confirm that evaluated Candidate.",
  };
}

export async function discardCreativeStrategyUpdateAction(input: { campaignId: string; changeSetId: string }) {
  if (!isUuid(input.campaignId) || !isUuid(input.changeSetId)) return { ok: false as const, message: "This Strategy update could not be verified." };
  try {
    const { profile } = await requireCampaignStudioPilotUser(pathFor(input.campaignId));
    const { error } = await createAdminClient().rpc("discard_campaign_creative_strategy_change_set_atomic", {
      p_change_set_id: input.changeSetId,
      p_discarded_by: profile.id,
    });
    if (error) throw error;
    revalidatePath(pathFor(input.campaignId));
    return { ok: true as const };
  } catch (error) {
    logServerError({ label: "[creative-ideation] discard Strategy update failed", error, metadata: input });
    return { ok: false as const, message: isDomainError(error) ? error.message : "We couldn’t discard this Strategy update. Try again." };
  }
}
