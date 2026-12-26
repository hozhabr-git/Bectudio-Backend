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
import { AESTHETICS_PHASE_LABELS } from "@/features/app/roadmap-phase-labels";
import { approveAestheticsDeliverableAction } from "@/features/aesthetics/actions";
import type { AestheticsWorkspace } from "@/features/aesthetics/types";
import { ROUTES, type AestheticsKind } from "@/lib/routes";

const kindMeta: Record<
  AestheticsKind,
  {
    title: string;
    description: string;
    pendingDescription: string;
    pendingBody: string;
    previousHref: string;
    previousLabel: string;
  }
> = {
  VISUAL_DIRECTION: {
    title: "Visual Direction",
    description:
      "The brand's core visual aesthetic direction: mood, inspiration, and tone. Once approved, it becomes a source document for the Brand Brain knowledge base. Read it through, comment on anything unclear, and approve it once it's accurate.",
    pendingDescription:
      "The strategy phase is moving forward, and this visual direction is now being prepared by the Bextudio team. Once the direction board is ready, you'll be able to review and approve it here.",
    pendingBody:
      "Bextudio is shaping the brand's mood, inspiration, and visual tone. Once uploaded, the PDF will appear here for review, and you will be notified by email and in-app notification. No action is required from you at this stage.",
    previousHref: ROUTES.brainRoadmapCityModel,
    previousLabel: "Review City Model",
  },
  COLOR_TYPE_SYSTEM: {
    title: "Color & Type System",
    description:
      "The brand's color palette and typographic system. Once approved, it becomes a source document for the Brand Brain knowledge base. Read it through, comment on anything unclear, and approve it once it's accurate.",
    pendingDescription:
      "Your visual direction has been approved, and the color and type system is now being prepared by the Bextudio team. Once it is ready, you'll be able to review and approve it here.",
    pendingBody:
      "Bextudio is refining the palette, typography, and practical usage guidance for your brand. Once uploaded, the PDF will appear here for review, and you will be notified by email and in-app notification. No action is required from you at this stage.",
    previousHref: ROUTES.brainRoadmapVisualDirection,
    previousLabel: "Review Visual Direction",
  },
  ASSET_LIBRARY: {
    title: "Asset Library",
    description:
      "The brand's core visual asset collection: icons, textures, illustrations, and photography. Once approved, it becomes a source document for the Brand Brain knowledge base. Read it through, comment on anything unclear, and approve it once it's accurate.",
    pendingDescription:
      "Your color and type system has been approved, and the asset library is now being prepared by the Bextudio team. Once the library is ready, you'll be able to review and approve it here.",
    pendingBody:
      "Bextudio is preparing the core visual asset collection, including icons, textures, illustrations, and photography. Once uploaded, the PDF will appear here for review, and you will be notified by email and in-app notification. No action is required from you at this stage.",
    previousHref: ROUTES.brainRoadmapColorTypeSystem,
    previousLabel: "Review Color & Type System",
  },
};

function PreparingState({ kind }: { kind: AestheticsKind }) {
  const { title, pendingDescription, pendingBody, previousHref, previousLabel } =
    kindMeta[kind];

  return (
    <RoadmapReviewPendingState
      actions={
        <RoadmapReviewAction href={previousHref}>
          {previousLabel}
        </RoadmapReviewAction>
      }
      body={pendingBody}
      description={pendingDescription}
      eyebrow={AESTHETICS_PHASE_LABELS[kind]}
      headline={`${title} in preparation`}
      title={title}
    />
  );
}

export function AestheticsDeliverableView({
  workspace,
  currentUserId,
}: {
  workspace: AestheticsWorkspace;
  currentUserId: string;
}) {
  const { report, markdown, comments, canReview, signedUrl, inlineUrl, kind } =
    workspace;
  const status = report?.status ?? "PENDING_UPLOAD";
  const canDecide =
    canReview && (status === "CLIENT_REVIEW" || status === "CHANGES_REQUESTED");
  const meta = kindMeta[kind];
  const downloadUrl = signedUrl ?? inlineUrl;

  return (
    <ReviewSurface
      canComment={canReview}
      comments={comments}
      currentUserId={currentUserId}
      description={meta.description}
      decision={{
        canDecide,
        isApproved: status === "APPROVED",
        onApprove: () => approveAestheticsDeliverableAction({ kind }),
        redirectTo: `${ROUTES.brainRoadmap}?open=active`,
      }}
      emptyState={<PreparingState kind={kind} />}
      eyebrow={AESTHETICS_PHASE_LABELS[kind]}
      eyebrowVariant="roadmap"
      contentCardClassName={roadmapReviewContentCardClassName}
      contentCardStyle={roadmapReviewContentCardStyle}
      contentFrameClassName={roadmapReviewContentFrameClassName}
      emptyCommentsState={<RoadmapReviewEmptyCommentsHint />}
      enablePdfSearch
      introCard={
        downloadUrl ? (
          <RoadmapReviewReadyCard headline={`${meta.title} ready for review`} />
        ) : null
      }
      inlineUrl={inlineUrl}
      markdown={markdown}
      signedUrl={signedUrl}
      showSelectionHint={false}
      showHeaderDownload={false}
      subjectId={report?.id ?? ""}
      subjectType={kind}
      title={meta.title}
    />
  );
}
