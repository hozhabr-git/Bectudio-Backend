import {
  CANONICAL_PRESENTATION_SCHEMA_VERSION,
  type CanonicalPresentation,
} from "@/features/campaign-studio/proposal-builder/presentation-contract";
import type { PresentationPreviewAsset } from "@/features/campaign-studio/proposal-builder/presentation-preview-types";
import { campaignPresentationTemplates } from "@/features/campaign-studio/proposal-builder/presentation-templates";

const template = campaignPresentationTemplates[0];

export function createCampaignPresentationDraft({
  assets,
  campaignId,
  campaignName,
}: {
  assets: PresentationPreviewAsset[];
  campaignId: string;
  campaignName: string;
}): CanonicalPresentation {
  const cover = template.layouts.find((layout) => layout.layoutKey === "cover")!;
  const narrative = template.layouts.find(
    (layout) => layout.layoutKey === "narrative",
  )!;
  const now = new Date(0).toISOString();

  return {
    presentationId: `draft-presentation-${campaignId}`,
    campaignId,
    version: 1,
    schemaVersion: CANONICAL_PRESENTATION_SCHEMA_VERSION,
    contentHash: `draft-presentation-${campaignId}`,
    createdAt: now,
    updatedAt: now,
    lifecycle: "DRAFT",
    setup: {
      title: campaignName,
      purpose: "CLIENT_PRESENTATION",
      audience: "Client leadership and campaign stakeholders",
      language: "en-US",
      textDirection: "AUTO",
      deckDepth: "STANDARD",
      tone: "Clear, confident and evidence-led",
      template: {
        templateId: template.templateId,
        templateKey: template.templateKey,
        version: template.version,
      },
      selectedSectionKeys: [],
    },
    upstreamSnapshots: {
      finalizedExecutionAssets: assets.map((asset) => ({
        assetVersionId: asset.assetVersionId,
        assetHash: asset.assetHash,
        evaluationId: asset.evaluationId,
        evaluationRunId: asset.evaluationRunId,
      })),
    },
    slides: [
      {
        slideId: `draft-slide-cover-${campaignId}`,
        order: 1,
        slideKind: cover.slideKind,
        layout: { layoutId: cover.layoutId, layoutKey: cover.layoutKey },
        narrativeRole: "Opening",
        title: campaignName,
        subtitle: "Campaign proposal",
        visualIntent: "NO_VISUAL",
        assetPlacements: [],
        evidenceReferenceIds: [],
        lock: { state: "UNLOCKED", fields: [] },
        contentHash: `draft-slide-cover-${campaignId}`,
      },
      {
        slideId: `draft-slide-content-${campaignId}`,
        order: 2,
        slideKind: narrative.slideKind,
        layout: {
          layoutId: narrative.layoutId,
          layoutKey: narrative.layoutKey,
        },
        narrativeRole: "Campaign story",
        title: "Campaign story",
        body: "Use finalized Campaign Assets to build the client narrative.",
        visualIntent: "NO_VISUAL",
        assetPlacements: [],
        evidenceReferenceIds: [],
        lock: { state: "UNLOCKED", fields: [] },
        contentHash: `draft-slide-content-${campaignId}`,
      },
    ],
    assetBindings: assets.map((asset) => ({
      assetBindingId: asset.assetBindingId,
      assetSourceType: asset.assetSourceType,
      assetVersionId: asset.assetVersionId,
      assetHash: asset.assetHash,
    })),
    evidenceReferences: assets.map((asset) => ({
      evidenceReferenceId: asset.evidenceReferenceId!,
      sourceType: "FINALIZED_EXECUTION_ASSET",
      sourceArtifactVersionId: asset.assetVersionId,
    })),
  };
}
