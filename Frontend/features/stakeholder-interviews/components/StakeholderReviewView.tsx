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
import { approveStakeholderReportAction } from "@/features/stakeholder-interviews/actions";
import type { StakeholderInterviewWorkspace } from "@/features/stakeholder-interviews/types";
import { ROUTES } from "@/lib/routes";

function PreparingState() {
  return (
    <RoadmapReviewPendingState
      actions={
        <RoadmapReviewAction href={ROUTES.questionnaire}>
          Review Questionnaire
        </RoadmapReviewAction>
      }
      body="Bextudio is reviewing stakeholder input and preparing the report for your approval. Once uploaded, the PDF will appear here for review, and you will be notified by email and in-app notification. No action is required from you at this stage."
      description="Your questionnaire has been approved, and this phase is now being prepared by the Bextudio team. Once the stakeholder interview report is ready, you'll be able to review and approve it here."
      eyebrow={ROADMAP_PHASE_LABELS.stakeholderInterviews}
      headline="Stakeholder interview report in preparation"
      title="Stakeholder Interviews Report"
    />
  );
}

export function StakeholderReviewView({
  workspace,
  currentUserId,
}: {
  workspace: StakeholderInterviewWorkspace;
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
      description="This report summarizes stakeholder interviews conducted by the Bextudio team during brand research. Once approved, it becomes a source document for the Brand Brain knowledge base. Read it through, comment on anything unclear, and approve it once it's accurate."
      decision={{
        canDecide,
        isApproved: status === "APPROVED",
        onApprove: approveStakeholderReportAction,
        redirectTo: `${ROUTES.brainRoadmap}?open=active`,
      }}
      emptyState={<PreparingState />}
      eyebrow={ROADMAP_PHASE_LABELS.stakeholderInterviews}
      eyebrowVariant="roadmap"
      contentCardClassName={roadmapReviewContentCardClassName}
      contentCardStyle={roadmapReviewContentCardStyle}
      contentFrameClassName={roadmapReviewContentFrameClassName}
      emptyCommentsState={<RoadmapReviewEmptyCommentsHint />}
      enablePdfSearch
      introCard={
        downloadUrl ? (
          <RoadmapReviewReadyCard headline="Stakeholder interview report ready for review" />
        ) : null
      }
      inlineUrl={inlineUrl}
      markdown={markdown}
      signedUrl={signedUrl}
      showSelectionHint={false}
      showHeaderDownload={false}
      subjectId={report?.id ?? ""}
      subjectType="STAKEHOLDER_INTERVIEWS"
      title="Stakeholder Interviews Report"
    />
  );
}
