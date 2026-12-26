import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/features/campaign-studio/media-plan-execution-tracks", () => ({
  assertExecutionTrackEnabled: vi.fn(),
}));
vi.mock("@/features/campaign-studio/proposal-builder/asset-brief", () => ({
  deriveAssetBrief: vi.fn(() => ({ title: "Copywriting" })),
}));
vi.mock("@/features/campaign-studio/proposal-builder/build-agent", () => ({
  draftCreativeAssetText: vi.fn(),
}));
vi.mock("@/features/campaign-studio/proposal-builder/creative-asset-catalog", () => ({
  getCreativeAssetType: vi.fn(),
}));
vi.mock("@/features/campaign-studio/proposal-builder/evaluator-6", () => ({
  evaluateCampaignExecutionAsset: vi.fn(),
}));
vi.mock("@/features/campaign-studio/proposal-builder/evaluator-6-scope", () => ({
  resolveEvaluator6KnowledgeScope: vi.fn(),
}));
vi.mock("@/features/campaign-studio/proposal-builder/execution-assets", () => ({
  registerUploadedCampaignExecutionAsset: vi.fn(),
}));
vi.mock(
  "@/features/campaign-studio/proposal-builder/execution-asset-revisions",
  () => ({
    executionAssetRevisionSchemaUnavailableCode:
      "EXECUTION_ASSET_REVISION_SCHEMA_UNAVAILABLE",
    getExecutionAssetRevisionContext: vi.fn(),
    preserveExecutionAssetRevisionAfterActionFailure: vi.fn(),
    requireExecutionAssetRevisionSchema: vi.fn(),
  }),
);
vi.mock("@/features/campaign-studio/proposal-builder/image-generator", () => ({
  generateCreativeAssetImage: vi.fn(),
}));
vi.mock("@/features/campaign-studio/proposal-builder/text-assets", () => ({
  finalizeCampaignCreativeAsset: vi.fn(),
  registerCampaignTextCreativeAsset: vi.fn(),
}));
vi.mock("@/lib/logging/server", () => ({ logServerError: vi.fn() }));

import { revalidatePath } from "next/cache";

import { getCreativeAssetType } from "@/features/campaign-studio/proposal-builder/creative-asset-catalog";
import {
  finalizeCreativeAssetAction,
  generateCreativeAssetAction,
  saveCreativeAssetAction,
} from "@/features/campaign-studio/proposal-builder/creative-assets-actions";
import { evaluateCampaignExecutionAsset } from "@/features/campaign-studio/proposal-builder/evaluator-6";
import { resolveEvaluator6KnowledgeScope } from "@/features/campaign-studio/proposal-builder/evaluator-6-scope";
import { registerUploadedCampaignExecutionAsset } from "@/features/campaign-studio/proposal-builder/execution-assets";
import {
  getExecutionAssetRevisionContext,
  preserveExecutionAssetRevisionAfterActionFailure,
  requireExecutionAssetRevisionSchema,
} from "@/features/campaign-studio/proposal-builder/execution-asset-revisions";
import { generateCreativeAssetImage } from "@/features/campaign-studio/proposal-builder/image-generator";
import {
  finalizeCampaignCreativeAsset,
  registerCampaignTextCreativeAsset,
} from "@/features/campaign-studio/proposal-builder/text-assets";
import { DomainError } from "@/lib/errors";

const CAMPAIGN_ID = "33333333-3333-4333-8333-333333333333";
const ASSET_ID = "44444444-4444-4444-8444-444444444444";
const CURRENT_ASSET_ID = "66666666-6666-4666-8666-666666666666";
const initialState = { status: "idle" as const, message: "" };

function textForm(
  intent: "save" | "evaluate",
  parentAssetVersionId?: string,
) {
  const data = new FormData();
  data.set("campaignId", CAMPAIGN_ID);
  data.set("assetType", "COPYWRITING");
  data.set("content", "A user-edited campaign message.");
  data.set("intent", intent);
  if (parentAssetVersionId) {
    data.set("parentAssetVersionId", parentAssetVersionId);
  }
  return data;
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(requireExecutionAssetRevisionSchema).mockResolvedValue(undefined);
  vi.mocked(getCreativeAssetType).mockResolvedValue({
    key: "COPYWRITING",
    label: "Copywriting",
    kind: "TEXT",
    guidance: "Campaign copy.",
    defaultTouchpoint: "CAMPAIGN_MESSAGING",
    sortOrder: 1,
    aspectRatio: "auto",
  });
  vi.mocked(resolveEvaluator6KnowledgeScope).mockResolvedValue({
    state: "READY",
    scope: {},
  } as never);
  vi.mocked(registerCampaignTextCreativeAsset).mockResolvedValue({
    executionAssetId: ASSET_ID,
  } as never);
  vi.mocked(generateCreativeAssetImage).mockResolvedValue({
    pngBytes: Buffer.from([137, 80, 78, 71]),
    referenceCount: 1,
    promptVersion: "admin-v1",
    promptContentHash: "a".repeat(64),
  });
  vi.mocked(registerUploadedCampaignExecutionAsset).mockResolvedValue({
    executionAssetId: ASSET_ID,
  } as never);
  vi.mocked(evaluateCampaignExecutionAsset).mockResolvedValue({
    route: "EVALUATOR_6",
    executionAssetId: ASSET_ID,
    runId: "55555555-5555-4555-8555-555555555555",
    status: "ALIGNED",
    findings: [],
  });
  vi.mocked(getExecutionAssetRevisionContext).mockResolvedValue({
    executionAssetId: ASSET_ID,
    logicalAssetId: "77777777-7777-4777-8777-777777777777",
    currentAssetId: CURRENT_ASSET_ID,
    versionState: "EVALUATION_FAILED",
  });
  vi.mocked(preserveExecutionAssetRevisionAfterActionFailure).mockResolvedValue({
    executionAssetId: ASSET_ID,
    logicalAssetId: "77777777-7777-4777-8777-777777777777",
    currentAssetId: CURRENT_ASSET_ID,
    versionState: "EVALUATION_FAILED",
  });
});

describe("Creative Asset build and evaluate action", () => {
  it("persists the exact text version before evaluating that returned ID", async () => {
    const result = await saveCreativeAssetAction(initialState, textForm("evaluate"));

    expect(registerCampaignTextCreativeAsset).toHaveBeenCalledOnce();
    expect(registerCampaignTextCreativeAsset).toHaveBeenCalledWith(
      expect.objectContaining({
        provenance: {
          source: "creative_development_editor",
          source_note: "Written in Creative Development for Copywriting.",
        },
      }),
    );
    expect(evaluateCampaignExecutionAsset).toHaveBeenCalledWith({
      campaignId: CAMPAIGN_ID,
      executionAssetId: ASSET_ID,
    });
    expect(result).toEqual({
      status: "success",
      message: "Asset saved and evaluation findings are ready.",
      executionAssetId: ASSET_ID,
    });
    expect(revalidatePath).toHaveBeenCalledWith(
      `/campaign-studio/${CAMPAIGN_ID}/proposal-builder`,
    );
  });

  it("does not evaluate when the user chooses Save Asset", async () => {
    const result = await saveCreativeAssetAction(initialState, textForm("save"));

    expect(evaluateCampaignExecutionAsset).not.toHaveBeenCalled();
    expect(result.executionAssetId).toBe(ASSET_ID);
  });

  it("evaluates the exact persisted version produced by AI generation", async () => {
    vi.mocked(getCreativeAssetType).mockResolvedValueOnce({
      key: "ART_DIRECTION",
      label: "Art Direction",
      kind: "IMAGE",
      guidance: "A visual direction.",
      defaultTouchpoint: "CAMPAIGN_VISUAL_SYSTEM",
      sortOrder: 2,
      aspectRatio: "16:9",
    });
    const data = new FormData();
    data.set("campaignId", CAMPAIGN_ID);
    data.set("assetType", "ART_DIRECTION");
    data.set("intent", "evaluate");

    const result = await generateCreativeAssetAction(initialState, data);

    expect(registerUploadedCampaignExecutionAsset).toHaveBeenCalledOnce();
    expect(evaluateCampaignExecutionAsset).toHaveBeenCalledWith({
      campaignId: CAMPAIGN_ID,
      executionAssetId: ASSET_ID,
    });
    expect(result.executionAssetId).toBe(ASSET_ID);
  });

  it("declares the model as the source of a generated Asset's provenance", async () => {
    vi.mocked(getCreativeAssetType).mockResolvedValueOnce({
      key: "ART_DIRECTION",
      label: "Art Direction",
      kind: "IMAGE",
      guidance: "A visual direction.",
      defaultTouchpoint: "CAMPAIGN_VISUAL_SYSTEM",
      sortOrder: 2,
      aspectRatio: "16:9",
    });
    const data = new FormData();
    data.set("campaignId", CAMPAIGN_ID);
    data.set("assetType", "ART_DIRECTION");
    data.set("intent", "save");

    await generateCreativeAssetAction(initialState, data);

    // registerUploadedCampaignExecutionAsset defaults an unstated source to
    // "user_upload", which is wrong for an Asset a model produced. The
    // generate action must state its own source rather than rely on that
    // default.
    expect(registerUploadedCampaignExecutionAsset).toHaveBeenCalledWith(
      expect.objectContaining({
        origin: "GENERATED",
        provenance: expect.objectContaining({
          source: "creative_development_generator",
        }),
      }),
    );
  });

  it("keeps the saved version addressable when evaluation is blocked", async () => {
    vi.mocked(evaluateCampaignExecutionAsset).mockResolvedValue({
      route: "BLOCK",
      executionAssetId: ASSET_ID,
      runId: null,
      code: "EVALUATOR_6_RULES_UNAVAILABLE",
      message: "Evaluation rules and rubric are required.",
    });

    const result = await saveCreativeAssetAction(initialState, textForm("evaluate"));

    expect(result).toEqual({
      status: "blocked",
      message: "Evaluation rules and rubric are required.",
      executionAssetId: ASSET_ID,
    });
  });

  it("rejects saving an edited revision without evaluating it", async () => {
    const result = await saveCreativeAssetAction(
      initialState,
      textForm("save", CURRENT_ASSET_ID),
    );

    expect(result).toEqual({
      status: "error",
      message: "Edited Assets must be updated and evaluated together.",
    });
    expect(registerCampaignTextCreativeAsset).not.toHaveBeenCalled();
    expect(evaluateCampaignExecutionAsset).not.toHaveBeenCalled();
  });

  it.each(["ALIGNED", "NEEDS_ATTENTION", "INSUFFICIENT_EVIDENCE"] as const)(
    "promotes the exact evaluated revision after a %s result",
    async (status) => {
      vi.mocked(evaluateCampaignExecutionAsset).mockResolvedValueOnce({
        route: "EVALUATOR_6",
        executionAssetId: ASSET_ID,
        runId: "55555555-5555-4555-8555-555555555555",
        status,
        findings: [],
      });

      const result = await saveCreativeAssetAction(
        initialState,
        textForm("evaluate", CURRENT_ASSET_ID),
      );

      expect(registerCampaignTextCreativeAsset).toHaveBeenCalledWith(
        expect.objectContaining({ parentAssetVersionId: CURRENT_ASSET_ID }),
      );
      expect(evaluateCampaignExecutionAsset).toHaveBeenCalledWith({
        campaignId: CAMPAIGN_ID,
        executionAssetId: ASSET_ID,
      });
      expect(result).toEqual({
        status: "success",
        outcome: "PROMOTED",
        message: "Asset updated and evaluation findings are ready.",
        executionAssetId: ASSET_ID,
        currentAssetId: ASSET_ID,
      });
    },
  );

  it("preserves the candidate and keeps the prior current when evaluation is blocked", async () => {
    vi.mocked(evaluateCampaignExecutionAsset).mockResolvedValueOnce({
      route: "BLOCK",
      executionAssetId: ASSET_ID,
      runId: null,
      code: "EVALUATOR_6_RULES_UNAVAILABLE",
      message: "Evaluation rules and rubric are required.",
    });

    const result = await saveCreativeAssetAction(
      initialState,
      textForm("evaluate", CURRENT_ASSET_ID),
    );

    expect(result).toEqual({
      status: "blocked",
      outcome: "REVISION_PRESERVED",
      message:
        "The Campaign Brain could not complete the request. Your edited revision has been preserved.",
      executionAssetId: CURRENT_ASSET_ID,
      currentAssetId: CURRENT_ASSET_ID,
      candidateAssetId: ASSET_ID,
    });
  });

  it("preserves the candidate when evaluation fails technically", async () => {
    vi.mocked(evaluateCampaignExecutionAsset).mockRejectedValueOnce(
      new Error("provider unavailable"),
    );

    const result = await saveCreativeAssetAction(
      initialState,
      textForm("evaluate", CURRENT_ASSET_ID),
    );

    expect(preserveExecutionAssetRevisionAfterActionFailure).toHaveBeenCalledWith({
      campaignId: CAMPAIGN_ID,
      executionAssetId: ASSET_ID,
      message: "The saved Asset could not be evaluated.",
    });
    expect(result).toMatchObject({
      status: "error",
      outcome: "REVISION_PRESERVED",
      executionAssetId: CURRENT_ASSET_ID,
      currentAssetId: CURRENT_ASSET_ID,
      candidateAssetId: ASSET_ID,
    });
  });

  it("sends the exact aligned Asset version through the existing finalization boundary", async () => {
    const data = new FormData();
    data.set("campaignId", CAMPAIGN_ID);
    data.set("executionAssetId", ASSET_ID);

    const result = await finalizeCreativeAssetAction(initialState, data);

    expect(finalizeCampaignCreativeAsset).toHaveBeenCalledWith({
      campaignId: CAMPAIGN_ID,
      executionAssetId: ASSET_ID,
    });
    expect(result).toEqual({
      status: "success",
      message: "Sent to Proposal Builder.",
      executionAssetId: ASSET_ID,
    });
    expect(revalidatePath).toHaveBeenCalledWith(
      `/campaign-studio/${CAMPAIGN_ID}/proposal-builder`,
    );
  });

  it("blocks writes before persistence when the revision schema is unavailable", async () => {
    vi.mocked(requireExecutionAssetRevisionSchema).mockRejectedValueOnce(
      new DomainError(
        "EXECUTION_ASSET_REVISION_SCHEMA_UNAVAILABLE",
        "Asset updates are temporarily unavailable. Existing work remains available to review.",
      ),
    );

    const result = await saveCreativeAssetAction(
      initialState,
      textForm("evaluate", CURRENT_ASSET_ID),
    );

    expect(registerCampaignTextCreativeAsset).not.toHaveBeenCalled();
    expect(evaluateCampaignExecutionAsset).not.toHaveBeenCalled();
    expect(result).toEqual({
      status: "blocked",
      message:
        "Asset updates are temporarily unavailable. Existing work remains available to review.",
    });
  });
});
