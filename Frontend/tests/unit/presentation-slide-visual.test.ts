import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  resolvePresentationVisualScope: vi.fn(),
  resolveEvaluator6KnowledgeScope: vi.fn(),
  generateImage: vi.fn(),
  maybeSingle: vi.fn(),
  download: vi.fn(),
}));

vi.mock("@/features/campaign-studio/access", () => ({
  requireCampaignStudioPilotUser: vi.fn().mockResolvedValue({ profile: { id: "user-1" } }),
}));
vi.mock("@/features/campaign-studio/proposal-builder/evaluator-6-scope", () => ({
  resolveEvaluator6KnowledgeScope: mocks.resolveEvaluator6KnowledgeScope,
}));
vi.mock("@/features/campaign-studio/proposal-builder/presentation-visual-scope", () => ({
  resolvePresentationVisualScope: mocks.resolvePresentationVisualScope,
}));
vi.mock("@/lib/openrouter/image", () => ({ generateImage: mocks.generateImage }));
vi.mock("@/lib/rate-limit", () => ({
  checkRequestRateLimit: vi.fn().mockResolvedValue({ allowed: true }),
  RATE_LIMITED_MESSAGE: "Rate limited",
}));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: vi.fn(() => ({
    from: () => ({
      select: () => ({
        eq: () => ({
          eq: () => ({ maybeSingle: mocks.maybeSingle }),
        }),
      }),
    }),
    storage: { from: () => ({ download: mocks.download }) },
  })),
}));

import { generatePresentationSlideVisual } from "@/features/campaign-studio/proposal-builder/image-generator";

const campaignId = "33333333-3333-4333-8333-333333333333";

beforeEach(() => {
  vi.clearAllMocks();
  process.env.IMAGE_PROVIDER = "higgsfield";
  process.env.AI_MODEL_IMAGE = "gpt_image_2_5";
  mocks.resolvePresentationVisualScope.mockResolvedValue({
    state: "READY",
    scope: {
      campaignId,
      brandId: "brand-1",
      artDirection: { id: "art-1", version: 1, contentHash: "art-hash", content: { palette: "warm neutrals" } },
      selectedKeyVisuals: [{ id: "key-1", version: 1, selectionVersion: 1, title: "Everyday confidence", assetId: "asset-1", visualBrief: {}, manifestHash: "key-hash" }],
      moodboard: {
        id: "board-1",
        version: 1,
        manifestHash: "board-hash",
        references: [{ itemId: "item-1", assetId: "moodboard-asset-1", caption: "Warm everyday scenes", visualRationale: "Natural light and tactile material" }],
      },
      dependencySnapshotHash: "presentation-visual-hash",
    },
  });
  mocks.maybeSingle
    .mockResolvedValueOnce({
      data: { id: "moodboard-asset-1", storage_path: `campaigns/${campaignId}/moodboards/board-1/composite.png`, sha256: "039058c6f2c0cb492c533b0a4d14ef77cc0f78abccced5287d84a1a2011cfb81", mime_type: "image/png" },
      error: null,
    })
    .mockResolvedValueOnce({
      data: { id: "asset-1", storage_path: `campaigns/${campaignId}/key-visuals/asset-1.png`, sha256: "039058c6f2c0cb492c533b0a4d14ef77cc0f78abccced5287d84a1a2011cfb81", mime_type: "image/png" },
      error: null,
    });
  mocks.download.mockResolvedValue({ data: new Blob([Buffer.from([1, 2, 3])]), error: null });
  mocks.generateImage.mockResolvedValue({ b64Images: [Buffer.from([137, 80, 78, 71]).toString("base64")] });
});

describe("Presentation slide visual generation", () => {
  it("uses the dedicated visual scope and never requests Evaluator 6 rules", async () => {
    const result = await generatePresentationSlideVisual({
      campaignId,
      slideText: "Digital Marketing Role\nA clear paid and owned journey.",
      visualBrief: "A calm lifestyle montage that conveys everyday confidence.",
      aspectRatio: "16:9",
    });

    expect(mocks.resolvePresentationVisualScope).toHaveBeenCalledWith(campaignId);
    expect(mocks.resolveEvaluator6KnowledgeScope).not.toHaveBeenCalled();
    expect(mocks.generateImage).toHaveBeenCalledWith(expect.objectContaining({
      brandId: "brand-1",
      inputReferences: [
        expect.objectContaining({ mimeType: "image/png" }),
        expect.objectContaining({ mimeType: "image/png" }),
      ],
      prompt: expect.stringContaining("Warm everyday scenes"),
    }));
    expect(result).toEqual(expect.objectContaining({ dependencySnapshotHash: "presentation-visual-hash" }));
  });
});
