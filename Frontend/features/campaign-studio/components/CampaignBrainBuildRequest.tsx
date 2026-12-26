"use client";

import { useActionState } from "react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { requestCampaignPilotBrainBuildAction } from "@/features/campaign-studio/actions";
import { initialCampaignBrainBuildRequestFormState } from "@/features/campaign-studio/brain-build-request-form-state";
import { SubmitButton } from "@/features/auth/components/SubmitButton";

export function CampaignBrainBuildRequest({
  campaignId,
  missingDocumentCount,
  phaseTwoApprovedCount,
}: {
  campaignId: string;
  missingDocumentCount: number;
  phaseTwoApprovedCount: number;
}) {
  const [state, formAction] = useActionState(
    requestCampaignPilotBrainBuildAction,
    initialCampaignBrainBuildRequestFormState,
  );
  const canRequest = missingDocumentCount === 0 && phaseTwoApprovedCount === 2;
  const missingMessage =
    missingDocumentCount === 1
      ? "Upload the remaining Campaign document before building the Campaign Brain."
      : `Upload all ${missingDocumentCount} remaining Campaign documents before building the Campaign Brain.`;

  if (phaseTwoApprovedCount < 2) {
    return <p className="mt-4 text-[12px] leading-5 text-[var(--bv-ink-3)]">Approve Campaign Strategy and Media Plan to continue.</p>;
  }

  return (
    <form action={formAction} className="mt-4 grid gap-3">
      <input name="campaign_id" type="hidden" value={campaignId} />
      {!canRequest ? (
        <p className="text-[12px] leading-5 text-[var(--bv-ink-3)]">
          {missingMessage}
        </p>
      ) : null}
      {state.status === "error" ? (
        <Alert variant="destructive">
          <AlertDescription>{state.message}</AlertDescription>
        </Alert>
      ) : null}
      <SubmitButton
        disabled={!canRequest}
        idleLabel="Build Campaign Brain"
        pendingLabel="Approving & starting build…"
      />
    </form>
  );
}
