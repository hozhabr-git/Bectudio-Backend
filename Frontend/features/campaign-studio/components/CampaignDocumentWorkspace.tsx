import {
  FileTextIcon,
} from "lucide-react";

import { PdfTextLayerViewer } from "@/components/review/PdfTextLayerViewer";
import {
  RoadmapReviewPendingState,
  roadmapReviewContentCardClassName,
  roadmapReviewContentCardStyle,
  roadmapReviewContentFrameClassName,
  RoadmapStatusGlassBadge,
} from "@/components/review/RoadmapReviewCards";
import type {
  CampaignPilotDocumentReviewStatus,
  CampaignPilotDocumentWorkspaceData,
} from "@/features/admin/campaign-studio/types";
import { CampaignDocumentSecondaryActions } from "@/features/campaign-studio/components/CampaignDocumentSecondaryActions";
import { CampaignDocumentUploadForm } from "@/features/campaign-studio/components/CampaignDocumentUploadForm";
import { CampaignDocumentApproval } from "@/features/campaign-studio/components/CampaignDocumentApproval";

const reviewStatusLabels: Record<
  CampaignPilotDocumentReviewStatus,
  string
> = {
  NOT_REQUIRED: "Reference ready",
  DRAFT: "Draft",
  SUBMITTED_FOR_REVIEW: "Ready for review",
  CHANGES_REQUESTED: "Changes requested",
  APPROVED: "Approved",
};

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

function currentFileTitle(fileName: string) {
  return fileName.replace(/\.pdf$/i, "").replace(/-v\d+$/i, "");
}

function documentEyebrow(data: CampaignPilotDocumentWorkspaceData) {
  return data.document.phase === 2
    ? "PHASE 2 · STRATEGY DOCUMENT"
    : "PHASE 1 · REFERENCE DOCUMENT";
}

function documentDescription(data: CampaignPilotDocumentWorkspaceData) {
  if (data.document.type === "CAMPAIGN_STRATEGY") {
    return "The strategic direction for the campaign, including the core idea, messaging, and activation logic.";
  }

  if (data.document.type === "MEDIA_PLAN") {
    return "The channel and media plan that turns the campaign strategy into an executable rollout.";
  }

  return (
    data.document.description ??
    "This Campaign document is part of the Campaign Brain source set."
  );
}

function documentStateHeadline(
  title: string,
  reviewStatus: CampaignPilotDocumentReviewStatus,
) {
  switch (reviewStatus) {
    case "NOT_REQUIRED":
      return `${title} ready to read`;
    case "SUBMITTED_FOR_REVIEW":
      return `${title} ready for review`;
    case "CHANGES_REQUESTED":
      return `${title} changes requested`;
    case "APPROVED":
      return `${title} approved`;
    default:
      return `${title} in preparation`;
  }
}

function PreparingState({
  data,
}: {
  data: CampaignPilotDocumentWorkspaceData;
}) {
  return (
    <RoadmapReviewPendingState
      actions={
        <CampaignDocumentUploadForm
          campaignId={data.workspace.campaign.id}
          documentSlug={data.document.slug ?? ""}
        />
      }
      body="Choose the PDF your team will use for this Campaign Brain step. After upload, the document opens here in the focused PDF viewer."
      description={documentDescription(data)}
      eyebrow={documentEyebrow(data)}
      headline={`Upload ${data.document.title}`}
      statusLabel="Awaiting upload"
      title={data.document.title}
    />
  );
}

export function CampaignDocumentWorkspace({
  data,
}: {
  data: CampaignPilotDocumentWorkspaceData;
}) {
  if (!data.document.currentVersion) {
    return <PreparingState data={data} />;
  }

  const currentVersion = data.versionHistory.find(
    (version) => version.isCurrent,
  );
  if (!currentVersion) {
    throw new Error("Campaign document current version metadata is missing.");
  }

  const reviewStatus = data.document.currentVersion?.reviewStatus;
  const fileName = data.fileName ?? data.document.title;
  const previousVersions = data.versionHistory.filter(
    (version) => !version.isCurrent,
  );

  return (
    <main className="w-full pt-[15px]">
      <div className="flex w-full flex-col items-center gap-6">
        <div className="flex w-full max-w-[1057px] flex-col gap-4">
            <div className="flex flex-col gap-3">
              <div className="flex min-w-0 flex-col">
                <div className="flex flex-wrap items-center gap-4">
                  <span className="font-mono text-[10.5px] uppercase tracking-[0.16em] text-[var(--bv-ink-3)]">
                    {documentEyebrow(data)}
                  </span>
                </div>
                <h1 className="mt-1.5 text-2xl font-semibold tracking-[-0.02em] text-[var(--bv-ink)]">
                  {data.document.title}
                </h1>
                <p className="mt-2 max-w-[640px] text-sm leading-relaxed text-[var(--bv-ink-3)]">
                  {documentDescription(data)}
                </p>
              </div>
            </div>

            <div
              className={`rounded-[12px] border p-6 ${roadmapReviewContentCardClassName}`}
              style={roadmapReviewContentCardStyle}
            >
              <div className="flex flex-col gap-5">
                {reviewStatus ? (
                  <div className="flex flex-wrap items-center gap-3">
                    <RoadmapStatusGlassBadge
                      label={reviewStatusLabels[reviewStatus]}
                    />
                  </div>
                ) : null}

                <section aria-label="Current version summary">
                  <h2 className="text-[18px] font-semibold tracking-[-0.01em] text-[var(--bv-ink)]">
                    {documentStateHeadline(data.document.title, reviewStatus)}
                  </h2>
                  <div className="mt-3 flex min-w-0 items-center gap-3">
                    <FileTextIcon className="size-4 shrink-0" />
                    <div className="min-w-0">
                      <p className="truncate text-base font-semibold text-foreground">
                        {currentFileTitle(fileName)}
                      </p>
                      <p className="mt-1 text-[12px] leading-5 text-muted-foreground">
                        Uploaded by {currentVersion.uploadedBy.label} · {formatUploadDate(currentVersion.uploadedAt)}
                      </p>
                    </div>
                  </div>
                </section>

                <div
                  aria-label="Document toolbar"
                  className="border-t pt-4"
                  style={{ borderColor: "rgba(15,15,20,0.08)" }}
                >
                  <CampaignDocumentSecondaryActions
                    campaignId={data.workspace.campaign.id}
                    currentVersion={currentVersion}
                    documentSlug={data.document.slug ?? ""}
                    historicalVersions={previousVersions}
                  />
                </div>

                <div
                  className={`w-full overflow-hidden rounded-[10px] border border-border bg-card shadow-xs ${roadmapReviewContentFrameClassName}`}
                >
                  <div className="review-doc-surface relative max-h-[70vh] min-h-[479px] overflow-auto bg-white">
                    {data.inlineUrl ? (
                      <PdfTextLayerViewer fileUrl={data.inlineUrl} />
                    ) : null}
                  </div>
                </div>
                {data.document.phase === 2 && (data.document.type === "CAMPAIGN_STRATEGY" || data.document.type === "MEDIA_PLAN") ? (
                  <CampaignDocumentApproval
                    campaignId={data.workspace.campaign.id}
                    documentSlug={data.document.slug ?? ""}
                    documentType={data.document.type}
                    reviewStatus={reviewStatus}
                    executionTracks={data.mediaPlanExecutionTracks}
                  />
                ) : null}
              </div>
            </div>

        </div>
      </div>
    </main>
  );
}
