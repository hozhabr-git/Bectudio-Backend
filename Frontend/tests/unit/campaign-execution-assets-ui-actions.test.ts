import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  evaluateCampaignExecutionAsset: vi.fn(),
  getExecutionAssetRevisionContext: vi.fn(),
  preserveExecutionAssetRevisionAfterActionFailure: vi.fn(),
  requireExecutionAssetRevisionSchema: vi.fn(),
  revalidatePath: vi.fn(),
}));

vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));
vi.mock("@/features/campaign-studio/proposal-builder/evaluator-6", () => ({
  evaluateCampaignExecutionAsset: mocks.evaluateCampaignExecutionAsset,
}));
vi.mock(
  "@/features/campaign-studio/proposal-builder/execution-asset-revisions",
  () => ({
    executionAssetRevisionSchemaUnavailableCode:
      "EXECUTION_ASSET_REVISION_SCHEMA_UNAVAILABLE",
    getExecutionAssetRevisionContext: mocks.getExecutionAssetRevisionContext,
    preserveExecutionAssetRevisionAfterActionFailure:
      mocks.preserveExecutionAssetRevisionAfterActionFailure,
    requireExecutionAssetRevisionSchema:
      mocks.requireExecutionAssetRevisionSchema,
  }),
);
import { evaluateExecutionAssetAction } from "@/features/campaign-studio/proposal-builder/execution-assets-ui-actions";

const CAMPAIGN_ID = "29342684-79dc-4072-a3ed-a218a7c65454";
const CURRENT_ID = "11111111-1111-4111-8111-111111111111";
const CANDIDATE_ID = "22222222-2222-4222-8222-222222222222";
const LOGICAL_ID = "33333333-3333-4333-8333-333333333333";
const initialState = { status: "idle" as const, message: "" };

function evaluationForm(executionAssetId: string) {
  const formData = new FormData();
  formData.set("campaignId", CAMPAIGN_ID);
  formData.set("executionAssetId", executionAssetId);
  return formData;
}

describe("Campaign execution Asset evaluation actions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.requireExecutionAssetRevisionSchema.mockResolvedValue(undefined);
    mocks.evaluateCampaignExecutionAsset.mockResolvedValue({
      route: "EVALUATOR_6",
      runId: "44444444-4444-4444-8444-444444444444",
      executionAssetId: CURRENT_ID,
      status: "ALIGNED",
      findings: [],
    });
  });

  it("re-evaluates the exact current version without replacing it", async () => {
    mocks.getExecutionAssetRevisionContext.mockResolvedValue({
      executionAssetId: CURRENT_ID,
      logicalAssetId: LOGICAL_ID,
      currentAssetId: CURRENT_ID,
      versionState: "CURRENT",
    });

    const result = await evaluateExecutionAssetAction(
      initialState,
      evaluationForm(CURRENT_ID),
    );

    expect(mocks.evaluateCampaignExecutionAsset).toHaveBeenCalledWith({
      campaignId: CAMPAIGN_ID,
      executionAssetId: CURRENT_ID,
    });
    expect(result).toEqual({
      status: "success",
      outcome: "CURRENT_REEVALUATED",
      message: "The Campaign Brain response is ready.",
      executionAssetId: CURRENT_ID,
      currentAssetId: CURRENT_ID,
    });
  });

  it("keeps the current version selected when re-evaluation fails technically", async () => {
    mocks.getExecutionAssetRevisionContext.mockResolvedValue({
      executionAssetId: CURRENT_ID,
      logicalAssetId: LOGICAL_ID,
      currentAssetId: CURRENT_ID,
      versionState: "CURRENT",
    });
    mocks.evaluateCampaignExecutionAsset.mockRejectedValueOnce(
      new Error("provider unavailable"),
    );

    const result = await evaluateExecutionAssetAction(
      initialState,
      evaluationForm(CURRENT_ID),
    );

    expect(
      mocks.preserveExecutionAssetRevisionAfterActionFailure,
    ).not.toHaveBeenCalled();
    expect(result).toEqual({
      status: "error",
      message: "The execution Asset request could not be completed safely.",
      executionAssetId: CURRENT_ID,
    });
  });

  it("retries the same preserved candidate ID and promotes that exact version", async () => {
    mocks.getExecutionAssetRevisionContext.mockResolvedValue({
      executionAssetId: CANDIDATE_ID,
      logicalAssetId: LOGICAL_ID,
      currentAssetId: CURRENT_ID,
      versionState: "EVALUATION_FAILED",
    });
    mocks.evaluateCampaignExecutionAsset.mockResolvedValueOnce({
      route: "EVALUATOR_6",
      runId: "44444444-4444-4444-8444-444444444444",
      executionAssetId: CANDIDATE_ID,
      status: "NEEDS_ATTENTION",
      findings: [],
    });

    const result = await evaluateExecutionAssetAction(
      initialState,
      evaluationForm(CANDIDATE_ID),
    );

    expect(mocks.evaluateCampaignExecutionAsset).toHaveBeenCalledWith({
      campaignId: CAMPAIGN_ID,
      executionAssetId: CANDIDATE_ID,
    });
    expect(result).toEqual({
      status: "success",
      outcome: "PROMOTED",
      message: "Asset updated and evaluation findings are ready.",
      executionAssetId: CANDIDATE_ID,
      currentAssetId: CANDIDATE_ID,
    });
  });

  it("keeps the current ID selected when a candidate retry is blocked", async () => {
    mocks.getExecutionAssetRevisionContext.mockResolvedValue({
      executionAssetId: CANDIDATE_ID,
      logicalAssetId: LOGICAL_ID,
      currentAssetId: CURRENT_ID,
      versionState: "EVALUATION_FAILED",
    });
    mocks.evaluateCampaignExecutionAsset.mockResolvedValueOnce({
      route: "BLOCK",
      runId: null,
      executionAssetId: CANDIDATE_ID,
      code: "EVALUATOR_6_RULES_UNAVAILABLE",
      message: "Evaluation rules are unavailable.",
    });

    const result = await evaluateExecutionAssetAction(
      initialState,
      evaluationForm(CANDIDATE_ID),
    );

    expect(result).toEqual({
      status: "blocked",
      outcome: "REVISION_PRESERVED",
      message:
        "The Campaign Brain could not complete the request. Your edited revision has been preserved.",
      executionAssetId: CURRENT_ID,
      currentAssetId: CURRENT_ID,
      candidateAssetId: CANDIDATE_ID,
    });
  });

  it("preserves a candidate after a technical retry failure", async () => {
    mocks.getExecutionAssetRevisionContext.mockResolvedValue({
      executionAssetId: CANDIDATE_ID,
      logicalAssetId: LOGICAL_ID,
      currentAssetId: CURRENT_ID,
      versionState: "EVALUATION_FAILED",
    });
    mocks.evaluateCampaignExecutionAsset.mockRejectedValueOnce(
      new Error("provider unavailable"),
    );
    mocks.preserveExecutionAssetRevisionAfterActionFailure.mockResolvedValue({
      executionAssetId: CANDIDATE_ID,
      logicalAssetId: LOGICAL_ID,
      currentAssetId: CURRENT_ID,
      versionState: "EVALUATION_FAILED",
    });

    const result = await evaluateExecutionAssetAction(
      initialState,
      evaluationForm(CANDIDATE_ID),
    );

    expect(
      mocks.preserveExecutionAssetRevisionAfterActionFailure,
    ).toHaveBeenCalledWith({
      campaignId: CAMPAIGN_ID,
      executionAssetId: CANDIDATE_ID,
      message: "The execution Asset request could not be completed safely.",
    });
    expect(result).toMatchObject({
      status: "error",
      outcome: "REVISION_PRESERVED",
      executionAssetId: CURRENT_ID,
      currentAssetId: CURRENT_ID,
      candidateAssetId: CANDIDATE_ID,
    });
  });

  it("rejects historical versions before invoking evaluation", async () => {
    mocks.getExecutionAssetRevisionContext.mockResolvedValue({
      executionAssetId: CANDIDATE_ID,
      logicalAssetId: LOGICAL_ID,
      currentAssetId: CURRENT_ID,
      versionState: "HISTORICAL",
    });

    const result = await evaluateExecutionAssetAction(
      initialState,
      evaluationForm(CANDIDATE_ID),
    );

    expect(mocks.evaluateCampaignExecutionAsset).not.toHaveBeenCalled();
    expect(result).toEqual({
      status: "error",
      message: "This Asset version is no longer active.",
      executionAssetId: CURRENT_ID,
      currentAssetId: CURRENT_ID,
    });
  });

  it("does not start a duplicate retry while a candidate is pending", async () => {
    mocks.getExecutionAssetRevisionContext.mockResolvedValue({
      executionAssetId: CANDIDATE_ID,
      logicalAssetId: LOGICAL_ID,
      currentAssetId: CURRENT_ID,
      versionState: "EVALUATION_PENDING",
    });

    const result = await evaluateExecutionAssetAction(
      initialState,
      evaluationForm(CANDIDATE_ID),
    );

    expect(mocks.evaluateCampaignExecutionAsset).not.toHaveBeenCalled();
    expect(result).toEqual({
      status: "blocked",
      outcome: "REVISION_PRESERVED",
      message: "This Asset revision is already being evaluated.",
      executionAssetId: CURRENT_ID,
      currentAssetId: CURRENT_ID,
      candidateAssetId: CANDIDATE_ID,
    });
  });
});
