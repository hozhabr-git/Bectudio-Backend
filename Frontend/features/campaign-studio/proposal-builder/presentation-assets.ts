import type { ExecutionAssetVersionView } from "@/features/campaign-studio/proposal-builder/execution-assets-ui-types";
import type { PresentationPreviewAsset } from "@/features/campaign-studio/proposal-builder/presentation-preview-types";

const swatches = ["teal", "coral", "indigo", "gold", "graphite"] as const;

const evaluationLabels: Record<
  ExecutionAssetVersionView["evaluationState"],
  string
> = {
  ALIGNED: "Aligned",
  NEEDS_ATTENTION: "Needs attention",
  INSUFFICIENT_EVIDENCE: "Evidence is limited",
  NOT_EVALUATED: "Not evaluated",
};

function displayValue(value: string) {
  return value
    .toLowerCase()
    .replaceAll("_", " ")
    .replace(/(^|\s)\S/g, (character) => character.toUpperCase());
}

function aspectRatio(asset: ExecutionAssetVersionView) {
  if (!asset.width || !asset.height) return asset.contentText ? "Text" : "Auto";
  const divisor = greatestCommonDivisor(asset.width, asset.height);
  return `${asset.width / divisor}:${asset.height / divisor}`;
}

function greatestCommonDivisor(left: number, right: number): number {
  return right === 0 ? left : greatestCommonDivisor(right, left % right);
}

/**
 * Maps only human-finalized immutable versions into the Presentation library.
 * Signed preview URLs remain delivery metadata and never enter canonical refs.
 */
export function toFinalizedPresentationAssets(
  assets: ExecutionAssetVersionView[],
): PresentationPreviewAsset[] {
  return assets
    .filter((asset) => asset.lifecycleState === "FINALIZED_FOR_PROPOSAL")
    .map((asset, index) => ({
      id: asset.id,
      library: "FINALIZED_CAMPAIGN_ASSETS",
      title: asset.title,
      assetType: displayValue(asset.assetType),
      touchpoint: displayValue(asset.touchpoint),
      origin: "Creative Development",
      evaluationState: evaluationLabels[asset.evaluationState],
      finalizedState: "Sent to Proposal Builder",
      version: asset.version,
      aspectRatio: aspectRatio(asset),
      swatch: swatches[index % swatches.length],
      altText: asset.contentText
        ? `${asset.title} finalized written Asset`
        : `${asset.title} finalized campaign Asset`,
      assetBindingId: `execution-asset-binding-${asset.id}`,
      assetSourceType: "FINALIZED_CAMPAIGN_ASSET",
      assetVersionId: asset.id,
      assetHash: asset.contentHash,
      previewUrl: asset.previewUrl,
      contentText: asset.contentText,
      evidenceReferenceId: `execution-asset-evidence-${asset.id}`,
      evaluationId: asset.evaluations[0]?.id,
      evaluationRunId: asset.evaluations[0]?.runId,
    }));
}
