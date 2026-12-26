"use client";

import { useEffect, useRef, useState } from "react";
import { FileTextIcon, HistoryIcon, UploadIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import type { CampaignPilotDocumentVersionHistoryItem } from "@/features/admin/campaign-studio/types";
import { CampaignDocumentUploadForm } from "@/features/campaign-studio/components/CampaignDocumentUploadForm";
import { CampaignDocumentVersionDownloadButton } from "@/features/campaign-studio/components/CampaignDocumentVersionDownloadButton";

const uploadDateFormatter = new Intl.DateTimeFormat("en-US", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "UTC",
});

function formatUploadDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Upload date unavailable"
    : `${uploadDateFormatter.format(date)} UTC`;
}

export function CampaignDocumentSecondaryActions({
  campaignId,
  currentVersion,
  documentSlug,
  historicalVersions,
}: {
  campaignId: string;
  currentVersion: CampaignPilotDocumentVersionHistoryItem;
  documentSlug: string;
  historicalVersions: CampaignPilotDocumentVersionHistoryItem[];
}) {
  const [updateDialogOpen, setUpdateDialogOpen] = useState(false);
  const currentVersionIdRef = useRef(currentVersion.id);

  useEffect(() => {
    if (currentVersionIdRef.current !== currentVersion.id) {
      currentVersionIdRef.current = currentVersion.id;
      setUpdateDialogOpen(false);
    }
  }, [currentVersion.id]);

  return (
    <div
      aria-label="Current version actions"
      className="flex min-w-0 flex-wrap items-center gap-2"
      role="group"
    >
      <CampaignDocumentVersionDownloadButton
        ariaLabel="Download PDF"
        campaignId={campaignId}
        documentSlug={documentSlug}
        label="Download PDF"
        versionId={currentVersion.id}
        versionNumber={currentVersion.versionNumber}
      />

      <Dialog onOpenChange={setUpdateDialogOpen} open={updateDialogOpen}>
        <DialogTrigger asChild>
          <Button className="gap-2" size="sm" type="button" variant="ghost">
            <UploadIcon className="size-4" />
            Update document
          </Button>
        </DialogTrigger>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Update document</DialogTitle>
            <DialogDescription>
              Upload a new PDF only if the document has changed. The current file will remain available in previous versions.
            </DialogDescription>
          </DialogHeader>
          <CampaignDocumentUploadForm
            campaignId={campaignId}
            documentSlug={documentSlug}
            expectedCurrentVersionId={currentVersion.id}
            helpText={"PDF only \u00b7 Maximum 10 MB"}
            mode="replacement"
            onCancel={() => setUpdateDialogOpen(false)}
            submitLabel="Upload PDF"
          />
        </DialogContent>
      </Dialog>

      {historicalVersions.length > 0 ? (
        <Sheet>
          <SheetTrigger asChild>
            <Button className="gap-2" size="sm" type="button" variant="ghost">
              <HistoryIcon className="size-4" />
              Previous versions ({historicalVersions.length})
            </Button>
          </SheetTrigger>
          <SheetContent className="w-full overflow-y-auto sm:max-w-md" side="right">
            <SheetHeader>
              <SheetTitle>
                Previous versions ({historicalVersions.length})
              </SheetTitle>
              <SheetDescription className="sr-only">
                Download an earlier version of this document.
              </SheetDescription>
            </SheetHeader>
            <ol className="divide-y divide-border px-4 pb-4">
              {historicalVersions.map((version) => (
                <li
                  className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between"
                  data-testid="campaign-historical-version-row"
                  key={version.id}
                >
                  <div className="flex min-w-0 items-start gap-3">
                    <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground">
                      <FileTextIcon className="size-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-foreground">
                        Version {version.versionNumber}
                      </p>
                      <p
                        className="mt-1 truncate text-[12px] text-muted-foreground"
                        title={version.fileName}
                      >
                        {version.fileName}
                      </p>
                      <p className="mt-1 text-[12px] text-muted-foreground">
                        Uploaded {formatUploadDate(version.uploadedAt)} by {version.uploadedBy.label}
                      </p>
                    </div>
                  </div>
                  <CampaignDocumentVersionDownloadButton
                    campaignId={campaignId}
                    documentSlug={documentSlug}
                    versionId={version.id}
                    versionNumber={version.versionNumber}
                  />
                </li>
              ))}
            </ol>
          </SheetContent>
        </Sheet>
      ) : null}
    </div>
  );
}
