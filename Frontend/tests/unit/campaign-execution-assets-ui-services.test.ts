import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  createAgentImageSignedUrls: vi.fn(),
  createAdminClient: vi.fn(),
  getCampaignPilotById: vi.fn(),
  getExecutionAssetRevisionSchemaState: vi.fn(),
  listCreativeAssetTypes: vi.fn(),
  resolveEvaluator6KnowledgeScope: vi.fn(),
}));

vi.mock("@/features/agents/runs/image-storage", () => ({
  createAgentImageSignedUrls: mocks.createAgentImageSignedUrls,
}));

vi.mock("@/features/admin/campaign-studio/services", () => ({
  getCampaignPilotById: mocks.getCampaignPilotById,
}));

vi.mock("@/features/campaign-studio/media-plan-execution-tracks", () => ({
  getApprovedExecutionTrackKeys: vi.fn().mockResolvedValue([
    "COPYWRITING",
    "ART_DIRECTION",
  ]),
}));

vi.mock(
  "@/features/campaign-studio/proposal-builder/creative-asset-catalog",
  () => ({ listCreativeAssetTypes: mocks.listCreativeAssetTypes }),
);

vi.mock(
  "@/features/campaign-studio/proposal-builder/execution-asset-revisions",
  () => ({
    getExecutionAssetRevisionSchemaState:
      mocks.getExecutionAssetRevisionSchemaState,
  }),
);

vi.mock(
  "@/features/campaign-studio/proposal-builder/evaluator-6-scope",
  () => ({ resolveEvaluator6KnowledgeScope: mocks.resolveEvaluator6KnowledgeScope }),
);

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: mocks.createAdminClient,
}));

import { getExecutionAssetsWorkspace } from "@/features/campaign-studio/proposal-builder/execution-assets-ui-services";

const CAMPAIGN_ID = "29342684-79dc-4072-a3ed-a218a7c65454";
const VISUAL_ID = "11111111-1111-4111-8111-111111111111";

function query(result: { data: unknown[]; error: null }) {
  const builder = {
    eq: vi.fn(),
    in: vi.fn(),
    order: vi.fn(),
    select: vi.fn(),
    then: (resolve: (value: typeof result) => unknown) =>
      Promise.resolve(result).then(resolve),
  };
  builder.eq.mockReturnValue(builder);
  builder.in.mockReturnValue(builder);
  builder.order.mockReturnValue(builder);
  builder.select.mockReturnValue(builder);
  return builder;
}

describe("Campaign execution Assets read model", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getCampaignPilotById.mockResolvedValue({
      campaign: { name: "Campaign" },
      brand: { name: "Bextudio" },
    });
    mocks.resolveEvaluator6KnowledgeScope.mockResolvedValue({
      state: "BLOCK",
      code: "EVALUATOR_6_RULES_UNAVAILABLE",
      message: "Evaluation rules and rubric are required.",
    });
    mocks.listCreativeAssetTypes.mockResolvedValue([]);
    mocks.getExecutionAssetRevisionSchemaState.mockResolvedValue({
      state: "READY",
    });
    mocks.createAgentImageSignedUrls.mockResolvedValue(["https://example.test/visual.png"]);
  });

  it("excludes text Asset nulls from the Visual Asset UUID lookup", async () => {
    const assetQuery = query({
      data: [
        {
          id: "22222222-2222-4222-8222-222222222222",
          logical_asset_id: "33333333-3333-4333-8333-333333333333",
          version: 1,
          origin: "GENERATED",
          visual_asset_id: VISUAL_ID,
          content_text: null,
          content_hash: "a".repeat(64),
          byte_size: 100,
          width: 1200,
          height: 628,
          rights_status: "PROVIDER_TERMS",
          provenance: {},
          asset_type: "SOCIAL_POST",
          touchpoint: "SOCIAL",
          asset_brief: {},
          evaluation_state: "NOT_EVALUATED",
          lifecycle_state: "DRAFT",
          version_state: "CURRENT",
          stale_reason: null,
          created_at: "2026-08-13T08:00:00.000Z",
        },
        {
          id: "44444444-4444-4444-8444-444444444444",
          logical_asset_id: "55555555-5555-4555-8555-555555555555",
          version: 1,
          origin: "GENERATED",
          visual_asset_id: null,
          content_text: "A saved text draft",
          content_hash: "b".repeat(64),
          byte_size: 18,
          width: null,
          height: null,
          rights_status: "OWNED",
          provenance: {},
          asset_type: "COPYWRITING",
          touchpoint: "SOCIAL",
          asset_brief: {},
          evaluation_state: "NOT_EVALUATED",
          lifecycle_state: "DRAFT",
          version_state: "CURRENT",
          stale_reason: null,
          created_at: "2026-08-13T09:00:00.000Z",
        },
        {
          id: "66666666-6666-4666-8666-666666666666",
          logical_asset_id: "55555555-5555-4555-8555-555555555555",
          version: 2,
          origin: "EDITED",
          visual_asset_id: null,
          content_text: "A preserved edited text draft",
          content_hash: "c".repeat(64),
          byte_size: 29,
          width: null,
          height: null,
          rights_status: "OWNED",
          provenance: {},
          asset_type: "COPYWRITING",
          touchpoint: "SOCIAL",
          asset_brief: {},
          evaluation_state: "NOT_EVALUATED",
          lifecycle_state: "DRAFT",
          version_state: "EVALUATION_FAILED",
          stale_reason: null,
          created_at: "2026-08-13T10:00:00.000Z",
        },
      ],
      error: null,
    });
    const visualQuery = query({
      data: [{ id: VISUAL_ID, storage_path: "campaigns/visual.png" }],
      error: null,
    });
    const runQuery = query({ data: [], error: null });
    const evaluationQuery = query({
      data: [
        {
          id: "77777777-7777-4777-8777-777777777777",
          execution_asset_id: "44444444-4444-4444-8444-444444444444",
          execution_asset_run_id: "88888888-8888-4888-8888-888888888888",
          execution_asset_content_hash: "f".repeat(64),
          status: "ALIGNED",
          findings: [],
          evidence_refs: [],
          created_at: "2026-08-13T09:05:00.000Z",
        },
      ],
      error: null,
    });
    const from = vi.fn((table: string) => {
      if (table === "campaign_execution_assets") return assetQuery;
      if (table === "campaign_visual_assets") return visualQuery;
      if (table === "campaign_execution_asset_runs") return runQuery;
      if (table === "campaign_execution_asset_evaluations") return evaluationQuery;
      throw new Error(`Unexpected table ${table}`);
    });
    mocks.createAdminClient.mockReturnValue({ from });

    const workspace = await getExecutionAssetsWorkspace(CAMPAIGN_ID);

    expect(visualQuery.in).toHaveBeenCalledWith("id", [VISUAL_ID]);
    expect(visualQuery.in).not.toHaveBeenCalledWith("id", expect.arrayContaining([null]));
    expect(workspace?.assets).toHaveLength(3);
    expect(workspace?.assetGroups).toHaveLength(2);
    expect(workspace?.assets[1]?.previewUrl).toBeNull();
    expect(workspace?.assets[1]?.contentText).toBe("A saved text draft");
    expect(workspace?.assets[1]?.evaluationState).toBe("NOT_EVALUATED");
    expect(workspace?.assets[1]?.evaluations).toEqual([]);
    const textGroup = workspace?.assetGroups.find(
      (group) => group.logicalAssetId === "55555555-5555-4555-8555-555555555555",
    );
    expect(textGroup?.current.id).toBe(
      "44444444-4444-4444-8444-444444444444",
    );
    expect(textGroup?.candidate?.id).toBe(
      "66666666-6666-4666-8666-666666666666",
    );
  });

  it("loads legacy rows read-only and derives the current version without new columns", async () => {
    mocks.getExecutionAssetRevisionSchemaState.mockResolvedValueOnce({
      state: "READ_ONLY",
      message:
        "Asset updates are temporarily unavailable. Existing work remains available to review.",
    });
    const logicalAssetId = "33333333-3333-4333-8333-333333333333";
    const currentId = "22222222-2222-4222-8222-222222222222";
    const historicalId = "44444444-4444-4444-8444-444444444444";
    const base = {
      logical_asset_id: logicalAssetId,
      origin: "EDITED",
      visual_asset_id: null,
      byte_size: 20,
      width: null,
      height: null,
      rights_status: "OWNED",
      provenance: {},
      asset_type: "COPYWRITING",
      touchpoint: "CAMPAIGN_MESSAGING",
      asset_brief: { title: "Campaign copy" },
      evaluation_state: "NOT_EVALUATED",
      lifecycle_state: "DRAFT",
      stale_reason: null,
    };
    const assetQuery = query({
      data: [
        {
          ...base,
          id: currentId,
          version: 2,
          content_text: "Current campaign copy",
          content_hash: "b".repeat(64),
          created_at: "2026-08-13T10:00:00.000Z",
        },
        {
          ...base,
          id: historicalId,
          version: 1,
          content_text: "Prior campaign copy",
          content_hash: "a".repeat(64),
          created_at: "2026-08-13T09:00:00.000Z",
        },
      ],
      error: null,
    });
    const runQuery = query({ data: [], error: null });
    const evaluationQuery = query({
      data: [
        {
          id: "77777777-7777-4777-8777-777777777777",
          execution_asset_id: currentId,
          execution_asset_run_id: "88888888-8888-4888-8888-888888888888",
          status: "ALIGNED",
          findings: [],
          evidence_refs: [],
          created_at: "2026-08-13T10:05:00.000Z",
        },
      ],
      error: null,
    });
    mocks.createAdminClient.mockReturnValue({
      from: vi.fn((table: string) => {
        if (table === "campaign_execution_assets") return assetQuery;
        if (table === "campaign_execution_asset_runs") return runQuery;
        if (table === "campaign_execution_asset_evaluations") {
          return evaluationQuery;
        }
        throw new Error(`Unexpected table ${table}`);
      }),
    });

    const workspace = await getExecutionAssetsWorkspace(CAMPAIGN_ID);

    expect(workspace?.revisionWorkflow.state).toBe("READ_ONLY");
    expect(assetQuery.select).toHaveBeenCalledWith(
      expect.not.stringContaining("version_state"),
    );
    expect(evaluationQuery.select).toHaveBeenCalledWith(
      expect.not.stringContaining("execution_asset_content_hash"),
    );
    expect(workspace?.assetGroups[0]?.current.id).toBe(currentId);
    expect(workspace?.assetGroups[0]?.candidate).toBeNull();
    expect(workspace?.assetGroups[0]?.history[0]?.id).toBe(historicalId);
    expect(workspace?.assetGroups[0]?.current.evaluationState).toBe("ALIGNED");
  });
});
