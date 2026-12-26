"use client";

import { useState } from "react";
import { UploadIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { CampaignDocumentUploadForm } from "@/features/campaign-studio/components/CampaignDocumentUploadForm";

export function CampaignDocumentUpdateCallout({
  campaignId,
  documentSlug,
  expectedCurrentVersionId,
}: {
  campaignId: string;
  documentSlug: string;
  expectedCurrentVersionId: string;
}) {
  const [isUploadFormOpen, setIsUploadFormOpen] = useState(false);

  return (
    <section
      aria-labelledby="campaign-document-update-title"
      className="rounded-[10px] border border-dashed border-border/60 bg-muted/25 p-4 sm:p-5"
      data-testid="campaign-document-update-callout"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h2
            className="text-sm font-medium text-foreground"
            id="campaign-document-update-title"
          >
            Update document
          </h2>
          <p className="mt-1 max-w-[620px] text-[12px] leading-5 text-muted-foreground">
            Upload a new PDF only if the document has changed. The current file will remain available in previous versions.
          </p>
        </div>
        <Button
          className="shrink-0 self-start sm:self-auto"
          onClick={() => setIsUploadFormOpen(true)}
          type="button"
          variant="outline"
        >
          <UploadIcon className="size-4" />
          Upload updated PDF
        </Button>
      </div>

      {isUploadFormOpen ? (
        <div className="mt-4 border-t border-border/80 pt-4">
          <CampaignDocumentUploadForm
            campaignId={campaignId}
            documentSlug={documentSlug}
            expectedCurrentVersionId={expectedCurrentVersionId}
            mode="replacement"
            onCancel={() => setIsUploadFormOpen(false)}
          />
        </div>
      ) : null}
    </section>
  );
}
