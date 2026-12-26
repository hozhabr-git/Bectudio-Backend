import { describe, expect, it } from "vitest";

import type { ExecutionAssetVersionView } from "@/features/campaign-studio/proposal-builder/execution-assets-ui-types";
import { toFinalizedPresentationAssets } from "@/features/campaign-studio/proposal-builder/presentation-assets";
import { createCampaignPresentationDraft } from "@/features/campaign-studio/proposal-builder/presentation-draft";
import { campaignPresentationTemplates } from "@/features/campaign-studio/proposal-builder/presentation-templates";
import { validateCanonicalPresentation } from "@/features/campaign-studio/proposal-builder/presentation-validation";

function asset(
  overrides: Partial<ExecutionAssetVersionView> = {},
): ExecutionAssetVersionView {
  return {
    id: "11111111-1111-4111-8111-111111111111",
    logicalAssetId: "22222222-2222-4222-8222-222222222222",
    version: 2,
    origin: "EDITED",
    title: "Launch social hero",
    assetType: "SOCIAL_POST",
    touchpoint: "SOCIAL",
    brief: {
      title: "Launch social hero",
      purpose: "Create launch awareness.",
      intended_message: "Move with confidence.",
      touchpoint: "SOCIAL",
      audience: "Brand leaders",
      constraints: [],
    },
    rightsStatus: "OWNED",
    provenanceNote: "Created from owned Campaign materials.",
    width: 1200,
    height: 628,
    byteSize: 48_000,
    contentHash: "a".repeat(64),
    contentText: null,
    previewUrl: "https://example.test/signed-preview.png",
    evaluationState: "ALIGNED",
    lifecycleState: "FINALIZED_FOR_PROPOSAL",
    versionState: "CURRENT",
    staleReason: null,
    createdAt: "2026-08-13T08:30:00.000Z",
    evaluations: [],
    runs: [],
    ...overrides,
  };
}

describe("finalized Campaign Assets Presentation boundary", () => {
  it("admits only human-finalized immutable Asset versions", () => {
    const finalized = asset({ evaluationState: "NEEDS_ATTENTION" });
    const draft = asset({
      id: "33333333-3333-4333-8333-333333333333",
      lifecycleState: "DRAFT",
    });

    const result = toFinalizedPresentationAssets([draft, finalized]);

    expect(result).toHaveLength(1);
    expect(result[0]).toEqual(
      expect.objectContaining({
        id: finalized.id,
        library: "FINALIZED_CAMPAIGN_ASSETS",
        assetSourceType: "FINALIZED_CAMPAIGN_ASSET",
        assetVersionId: finalized.id,
        assetHash: finalized.contentHash,
        previewUrl: finalized.previewUrl,
        finalizedState: "Sent to Proposal Builder",
        evaluationState: "Needs attention",
      }),
    );
  });

  it.each([
    ["ALIGNED", "Aligned"],
    ["NEEDS_ATTENTION", "Needs attention"],
    ["INSUFFICIENT_EVIDENCE", "Evidence is limited"],
    ["NOT_EVALUATED", "Not evaluated"],
  ] as const)("preserves %s as %s", (evaluationState, label) => {
    expect(
      toFinalizedPresentationAssets([asset({ evaluationState })])[0]
        .evaluationState,
    ).toBe(label);
  });

  it("keeps signed delivery URLs out of the canonical Presentation draft", () => {
    const assets = toFinalizedPresentationAssets([asset()]);
    const presentation = createCampaignPresentationDraft({
      assets,
      campaignId: "44444444-4444-4444-8444-444444444444",
      campaignName: "Autumn Launch",
    });

    expect(presentation.assetBindings).toEqual([
      expect.objectContaining({
        assetVersionId: assets[0].assetVersionId,
        assetHash: assets[0].assetHash,
      }),
    ]);
    expect(presentation.upstreamSnapshots.finalizedExecutionAssets).toEqual([
      expect.objectContaining({ assetVersionId: assets[0].assetVersionId }),
    ]);
    expect(JSON.stringify(presentation)).not.toContain("signed-preview");
    expect(
      validateCanonicalPresentation(
        presentation,
        campaignPresentationTemplates[0],
      ),
    ).toEqual({ valid: true, value: presentation });
  });

  it("carries finalized written content for explicit slide insertion", () => {
    const written = toFinalizedPresentationAssets([
      asset({
        contentText: "The exact finalized campaign message.",
        height: null,
        previewUrl: null,
        width: null,
      }),
    ])[0];

    expect(written.contentText).toBe("The exact finalized campaign message.");
    expect(written.aspectRatio).toBe("Text");
    expect(written.evidenceReferenceId).toContain(written.id);
  });
});
