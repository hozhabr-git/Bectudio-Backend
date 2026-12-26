"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { approveCampaignPilotDocumentAction } from "@/features/campaign-studio/actions";
import { initialCampaignDocumentApprovalFormState } from "@/features/campaign-studio/document-approval-form-state";
import type { CampaignPhaseTwoDocumentType } from "@/features/campaign-studio/document-approval-service";

export function CampaignDocumentApproval({
  campaignId,
  documentSlug,
  documentType,
  reviewStatus,
  executionTracks = [],
}: {
  campaignId: string;
  documentSlug: string;
  documentType: CampaignPhaseTwoDocumentType;
  reviewStatus: string;
  executionTracks?: Array<{
    key: string;
    label: string;
    selected: boolean;
    locked: boolean;
  }>;
}) {
  const [state, formAction] = useActionState(
    approveCampaignPilotDocumentAction,
    initialCampaignDocumentApprovalFormState,
  );
  const title =
    documentType === "CAMPAIGN_STRATEGY" ? "Campaign Strategy" : "Media Plan";

  return (
    <form
      action={formAction}
      className="mt-6 grid gap-3 border-t pt-5"
      data-testid="campaign-document-approval-form"
    >
      <input name="campaign_id" type="hidden" value={campaignId} />
      <input name="document_slug" type="hidden" value={documentSlug} />
      <input name="document_type" type="hidden" value={documentType} />
      <div>
        <h2 className="text-base font-semibold">Approve {title}</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Confirm that this document is final and ready to be used as a Campaign Brain input.
        </p>
      </div>
      {documentType === "MEDIA_PLAN" ? (
        <fieldset className="grid gap-3 rounded-lg border bg-muted/20 p-4">
          <legend className="px-1 text-sm font-semibold">
            Execution departments
          </legend>
          <p className="text-sm text-muted-foreground">
            All departments are selected by default. This choice becomes locked
            with Media Plan approval and controls which Execution Tracks can be used.
          </p>
          <div className="grid gap-2 sm:grid-cols-2">
            {executionTracks.map((track) => (
              <label className="flex items-center gap-2 text-sm" key={track.key}>
                <input
                  defaultChecked={track.selected}
                  disabled={reviewStatus === "APPROVED" || track.locked}
                  name="execution_track_keys"
                  type="checkbox"
                  value={track.key}
                />
                <span>{track.label}</span>
              </label>
            ))}
          </div>
        </fieldset>
      ) : null}
      {reviewStatus === "APPROVED" ? (
        <p className="text-sm font-medium text-emerald-700">
          {title} approved
          {documentType === "MEDIA_PLAN"
            ? " — execution departments are locked."
            : ""}
        </p>
      ) : null}
      {state.status === "error" ? (
        <Alert variant="destructive">
          <AlertDescription>{state.message}</AlertDescription>
        </Alert>
      ) : null}
      {reviewStatus !== "APPROVED" ? <ApprovalSubmitButton title={title} /> : null}
    </form>
  );
}

function ApprovalSubmitButton({ title }: { title: string }) {
  const { pending } = useFormStatus();

  return (
    <div className="flex flex-col items-center gap-2">
      <Button disabled={pending} size="lg" type="submit">
        {pending ? "Approving..." : `Approve ${title}`}
      </Button>
    </div>
  );
}
