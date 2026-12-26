"use client";

import Link from "next/link";
import { ArrowLeftIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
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
import type { CityModelDistrictWorkspace } from "@/features/city-model-deliverables/types";
import { ROUTES } from "@/lib/routes";

export function CityModelDistrictView({
  workspace,
  currentUserId,
}: {
  workspace: CityModelDistrictWorkspace;
  currentUserId: string;
}) {
  const {
    district,
    markdown,
    comments,
    canReview,
    downloadUrl,
    signedUrl,
  } = workspace;
  const reviewUrl = signedUrl ?? downloadUrl;
  const backToCityModelAction = (
    <Button asChild size="lg" variant="outline">
      <Link href={ROUTES.brainRoadmapCityModel}>
        <ArrowLeftIcon className="size-4" />
        Back to City Model
      </Link>
    </Button>
  );

  const emptyState = (
    <RoadmapReviewPendingState
      actions={
        <RoadmapReviewAction href={ROUTES.brainRoadmapCityModel}>
          Back to City Model
        </RoadmapReviewAction>
      }
      body="Bextudio is preparing this district's strategic deliverable. Once uploaded, the PDF will appear here for review, and you will be notified by email and in-app notification. No action is required from you at this stage."
      description="This City Model district is now being prepared by the Bextudio team. Once the district deliverable is ready, you'll be able to review it here."
      eyebrow={ROADMAP_PHASE_LABELS.cityModelDistrict}
      headline={`${district.name} deliverable in preparation`}
      title={district.name}
    />
  );

  return (
    <ReviewSurface
      canComment={canReview}
      comments={comments}
      currentUserId={currentUserId}
      description={`${district.description} This district is a source document for the Brand Brain knowledge base. Read it through and comment on anything unclear.`}
      emptyState={emptyState}
      eyebrow={ROADMAP_PHASE_LABELS.cityModelDistrict}
      eyebrowVariant="roadmap"
      contentCardClassName={roadmapReviewContentCardClassName}
      contentCardStyle={roadmapReviewContentCardStyle}
      contentFrameClassName={roadmapReviewContentFrameClassName}
      emptyCommentsState={<RoadmapReviewEmptyCommentsHint />}
      enablePdfSearch
      footerAction={backToCityModelAction}
      introCard={
        reviewUrl ? (
          <RoadmapReviewReadyCard
            headline={`${district.name} deliverable ready for review`}
          />
        ) : null
      }
      inlineUrl={signedUrl}
      markdown={markdown}
      signedUrl={downloadUrl}
      showSelectionHint={false}
      showHeaderDownload={false}
      subjectId={district.slug}
      subjectType="CITY_MODEL_DISTRICT"
      title={district.name}
    />
  );
}
