"use client";

import { useActionState } from "react";
import { DownloadIcon } from "lucide-react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { downloadCampaignPilotDocumentVersionAction } from "@/features/campaign-studio/actions";
import { initialCampaignDocumentDownloadFormState } from "@/features/campaign-studio/document-download-form-state";

export function CampaignDocumentVersionDownloadButton({
  ariaLabel,
  campaignId,
  documentSlug,
  label = "Download",
  versionId,
  versionNumber,
}: {
  ariaLabel?: string;
  campaignId: string;
  documentSlug: string;
  label?: string;
  versionId: string;
  versionNumber: number;
}) {
  const [state, formAction] = useActionState(
    downloadCampaignPilotDocumentVersionAction,
    initialCampaignDocumentDownloadFormState,
  );

  return (
    <form action={formAction} className="flex flex-col items-start gap-2">
      <input name="campaign_id" type="hidden" value={campaignId} />
      <input name="document_slug" type="hidden" value={documentSlug} />
      <input name="version_id" type="hidden" value={versionId} />
      <Button
        aria-label={ariaLabel ?? `Download Version ${versionNumber}`}
        className="h-9 shrink-0 gap-2 whitespace-nowrap"
        size="sm"
        type="submit"
        variant="outline"
      >
        <DownloadIcon className="size-4" />
        {label}
      </Button>
      {state.status === "error" ? (
        <Alert className="max-w-xs" variant="destructive">
          <AlertDescription>{state.message}</AlertDescription>
        </Alert>
      ) : null}
    </form>
  );
}
