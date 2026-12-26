"use client";

import { PresentationBuilderController } from "@/features/campaign-studio/proposal-builder/components/PresentationBuilderController";
import {
  clonePresentationPreviewChecklist,
  clonePresentationPreviewFixture,
  initialPresentationPreviewAssetIds,
  presentationPreviewAssets,
  presentationPreviewReviewIssues,
  presentationPreviewTemplates,
} from "@/features/campaign-studio/proposal-builder/presentation-preview-fixtures";

export function PresentationBuilderPreview() {
  return (
    <PresentationBuilderController
      assets={presentationPreviewAssets}
      brandName="Northstar"
      developmentPreview
      initialChecklist={clonePresentationPreviewChecklist()}
      initialPresentation={clonePresentationPreviewFixture()}
      initialSelectedAssetIds={initialPresentationPreviewAssetIds}
      reviewIssues={presentationPreviewReviewIssues}
      templates={presentationPreviewTemplates}
    />
  );
}
