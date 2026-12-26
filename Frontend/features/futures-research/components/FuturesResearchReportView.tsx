"use client";

import {
  RoadmapReviewAction,
  RoadmapReviewEmptyCommentsHint,
  RoadmapReviewPendingState,
  RoadmapReviewReadyCard,
  roadmapReviewContentCardClassName,
  roadmapReviewContentCardStyle,
  roadmapReviewContentFrameClassName,
} from "@/components/review/RoadmapReviewCards";
import { ReviewSurface } from "@/components/review/ReviewSurface";
import { ROADMAP_PHASE_LABELS } from "@/features/app/roadmap-phase-labels";
import { approveFuturesResearchReportAction } from "@/features/futures-research/actions";
import type { FuturesResearchWorkspace } from "@/features/futures-research/types";
import { ROUTES } from "@/lib/routes";

function PreparingState() {
  return (
    <RoadmapReviewPendingState
      actions={
        <RoadmapReviewAction href={ROUTES.brainRoadmapStakeholderInterviews}>
          Review Interviews Report
        </RoadmapReviewAction>
      }
      body="Bextudio strategists are mapping market signals, future scenarios, and competitive shifts for your brand. Once uploaded, this source document will appear here for review before it feeds the Brand Brain knowledge base. No action is required from you at this stage."
      description="Your stakeholder interview report has been approved, and this source document is now being prepared by the Bextudio team. Once the futures research is ready, you'll be able to review and approve it here."
      eyebrow={ROADMAP_PHASE_LABELS.futuresResearch}
      headline="Futures research report in preparation"
      title="Futures Research"
    />
  );
}

export function FuturesResearchReportView({
  workspace,
  currentUserId,
}: {
  workspace: FuturesResearchWorkspace;
  currentUserId: string;
}) {
  const { report, markdown, comments, canReview, signedUrl, inlineUrl } =
    workspace;
  const status = report?.status ?? "PENDING_UPLOAD";
  const canDecide =
    canReview && (status === "CLIENT_REVIEW" || status === "CHANGES_REQUESTED");
  const downloadUrl = signedUrl ?? inlineUrl;

  return (
    <ReviewSurface
      canComment={canReview}
      comments={comments}
      currentUserId={currentUserId}
      description="A forward-looking analysis prepared by Bextudio strategists from market, industry, and competitor research. Once approved, it becomes a source document for the Brand Brain knowledge base. Read it through, comment on anything unclear, and approve it once it's accurate."
      decision={{
        canDecide,
        isApproved: status === "APPROVED",
        onApprove: approveFuturesResearchReportAction,
        redirectTo: `${ROUTES.brainRoadmap}?open=active`,
      }}
      emptyState={<PreparingState />}
      eyebrow={ROADMAP_PHASE_LABELS.futuresResearch}
      eyebrowVariant="roadmap"
      contentCardClassName={roadmapReviewContentCardClassName}
      contentCardStyle={roadmapReviewContentCardStyle}
      contentFrameClassName={roadmapReviewContentFrameClassName}
      emptyCommentsState={<RoadmapReviewEmptyCommentsHint />}
      enablePdfSearch
      introCard={
        downloadUrl ? (
          <RoadmapReviewReadyCard headline="Futures research report ready for review" />
        ) : null
      }
      inlineUrl={inlineUrl}
      markdown={markdown}
      signedUrl={signedUrl}
      showSelectionHint={false}
      showHeaderDownload={false}
      subjectId={report?.id ?? ""}
      subjectType="FUTURES_RESEARCH"
      title="Futures Research"
    />
  );
}
