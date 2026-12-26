import "server-only";

import { DomainError } from "@/lib/errors";
import { logServerError } from "@/lib/logging/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isUuid } from "@/lib/utils";

const CODE = "campaign_brain_build_request";

type BrainBuildRequestRow = {
  brain_build_id: string;
  build_number: number;
  build_status: string;
  reused_existing_build: boolean;
};

function requestError(message: string): never {
  throw new DomainError(CODE, message);
}

function expectedMessage(error: { code?: string; message?: string }) {
  if (error.message?.includes("Campaign Brain source isolation violation")) {
    return "Campaign Brain could not be created because one or more source documents do not belong to this Campaign.";
  }
  if (error.code === "P0001") {
    return "Upload all five Campaign documents before building the Campaign Brain.";
  }
  if (error.code === "40001") {
    return "A Campaign Brain build is already being prepared. Refresh the page and try again.";
  }
  return "We couldn’t start the Campaign Brain build. Try again.";
}

export function isCampaignBrainBuildRequestError(
  error: unknown,
): error is DomainError {
  return error instanceof DomainError && error.code === CODE;
}

export async function requestCampaignPilotBrainBuild({
  campaignId,
  actorProfileId,
}: {
  campaignId: string;
  actorProfileId: string;
}) {
  if (!isUuid(campaignId) || !isUuid(actorProfileId)) {
    requestError("Campaign Brain build could not be verified.");
  }

  const admin = createAdminClient();
  const { data, error } = await admin.rpc(
    "request_campaign_pilot_brain_build_atomic",
    {
      p_campaign_pilot_id: campaignId,
      p_actor_id: actorProfileId,
    },
  );

  if (error) {
    logServerError({
      label: "[campaign-studio] brain build request RPC failed",
      error,
      metadata: { campaignId, actorProfileId },
    });
    requestError(expectedMessage(error));
  }

  const row = (Array.isArray(data) ? data[0] : data) as
    | Partial<BrainBuildRequestRow>
    | null;
  const buildId = row?.brain_build_id;
  const buildNumber = row?.build_number;
  const buildStatus = row?.build_status;
  const reusedExistingBuild = row?.reused_existing_build;
  if (
    !isUuid(buildId) ||
    typeof buildNumber !== "number" ||
    !Number.isInteger(buildNumber) ||
    buildNumber < 1 ||
    buildStatus !== "PENDING" ||
    typeof reusedExistingBuild !== "boolean"
  ) {
    requestError("We couldn’t start the Campaign Brain build. Try again.");
  }

  return {
    buildId,
    buildNumber,
    status: "PENDING" as const,
    reusedExistingBuild,
  };
}
