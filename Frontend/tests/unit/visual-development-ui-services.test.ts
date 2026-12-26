import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  createAgentImageSignedUrls: vi.fn(),
  getCampaignPilotById: vi.fn(),
  getCurrentApplicableCampaignBrainBuild: vi.fn(),
  createAdminClient: vi.fn(),
}));

vi.mock("@/features/agents/runs/image-storage", () => ({
  createAgentImageSignedUrls: mocks.createAgentImageSignedUrls,
}));

vi.mock("@/features/admin/campaign-studio/services", () => ({
  getCampaignPilotById: mocks.getCampaignPilotById,
}));

vi.mock("@/features/campaign-studio/creative-ideation/services", () => ({
  getCurrentApplicableCampaignBrainBuild: mocks.getCurrentApplicableCampaignBrainBuild,
}));

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: mocks.createAdminClient,
}));

import { getVisualDevelopmentWorkspace } from "@/features/campaign-studio/visual-development/ui-services";

let rows: Record<string, unknown[]>;

function query(data: unknown[]) {
  const builder = {
    select: vi.fn(() => builder),
    eq: vi.fn(() => builder),
    in: vi.fn(() => builder),
    order: vi.fn(() => builder),
    then: (resolve: (value: { data: unknown[]; error: null }) => unknown) =>
      Promise.resolve({ data, error: null }).then(resolve),
  };
  return builder;
}

describe("Visual Development workspace loader", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getCampaignPilotById.mockResolvedValue({
      campaign: { name: "QA Campaign" },
      brand: { name: "Bextudio" },
    });
    mocks.getCurrentApplicableCampaignBrainBuild.mockResolvedValue({
      brain_build_id: "brain-7",
      build_number: 7,
      vector_store_id: "existing-store",
    });
    mocks.createAgentImageSignedUrls.mockResolvedValue([
      "https://private.test/candidate",
      "https://private.test/board-item",
    ]);

    rows = {
      campaign_creative_foundation_snapshots: [{ id: "snapshot-1", version_number: 1, status: "READY", brain_build_id: "brain-7", stale_reason: null, stale_at: null, created_at: "2026-08-10T08:00:00Z" }],
      campaign_creative_foundation_snapshot_items: [
        { foundation_snapshot_id: "snapshot-1", section_key: "BIG_IDEA" },
        { foundation_snapshot_id: "snapshot-1", section_key: "CAMPAIGN_THEME" },
        { foundation_snapshot_id: "snapshot-1", section_key: "BRAND_NARRATIVE" },
        { foundation_snapshot_id: "snapshot-1", section_key: "STORYTELLING" },
        { foundation_snapshot_id: "snapshot-1", section_key: "MESSAGING_HIERARCHY" },
        { foundation_snapshot_id: "snapshot-1", section_key: "CREATIVE_TERRITORIES" },
      ],
      campaign_art_directions: [{ id: "art-1", version: 1, content: {}, status: "READY_FOR_KEY_VISUALS", foundation_snapshot_id: "snapshot-1", stale_reason: null, stale_at: null, created_at: "2026-08-10T08:01:00Z" }],
      campaign_key_visual_concepts: [{ id: "candidate-1", version: 1, title: "Concept", visual_brief: {}, vision_manifest: {}, origin: "COPILOT", route: "TEXT_TO_IMAGE", rights_status: "PROVIDER_TERMS", evaluation_state: "ALIGNED", selected_for_moodboard: true, selection_version: 1, status: "ACTIVE", stale_reason: null, stale_at: null, asset_id: "asset-candidate", created_at: "2026-08-10T08:02:00Z" }],
      campaign_key_visual_moodboards: [{ id: "board-1", version: 1, visual_rationale: "Rationale", status: "DRAFT", evaluation_state: "ALIGNED", rights_status: "ACCEPTABLE", selected_key_visual_concept_ids: ["candidate-1"], stale_reason: null, stale_at: null, created_at: "2026-08-10T08:03:00Z" }],
      campaign_art_direction_evaluations: [],
      campaign_key_visual_evaluations: [],
      campaign_visual_assets: [
        { id: "asset-candidate", storage_path: "campaign/candidate.png", width: 1536, height: 1024 },
        { id: "asset-board-item", storage_path: "campaign/board-item.png", width: 1024, height: 1024 },
      ],
      campaign_key_visual_moodboard_items: [{ id: "item-1", moodboard_id: "board-1", position: 1, source_kind: "GENERATED", source_key_visual_concept_id: "candidate-1", asset_id: "asset-board-item", caption: "Board item", visual_rationale: "Continuity" }],
      campaign_key_visual_moodboard_evaluations: [],
    };
    mocks.createAdminClient.mockReturnValue({
      from: vi.fn((table: string) => query(rows[table] ?? [])),
    });
  });

  it("uses backend readiness and resolves independently versioned Moodboard assets through private signed URLs", async () => {
    const result = await getVisualDevelopmentWorkspace("campaign-1");

    // The board is a DRAFT that has already been evaluated, so it waits on a
    // human rather than on more work.
    expect(result?.stages).toEqual({
      ART_DIRECTION: "READY",
      KEY_VISUALS: "READY",
      MOODBOARD: "AWAITING_APPROVAL",
    });
    expect(result?.brain).toEqual({ buildId: "brain-7", buildNumber: 7, applicable: true });
    expect(result?.artDirections[0].staleAt).toBeNull();
    expect(result?.candidates[0].asset.signedUrl).toBe("https://private.test/candidate");
    expect(result?.moodboards[0].items[0].asset.signedUrl).toBe("https://private.test/board-item");
    expect(mocks.createAgentImageSignedUrls).toHaveBeenCalledWith([
      "campaign/candidate.png",
      "campaign/board-item.png",
    ]);
  });

  it("holds a Moodboard in progress until it has been evaluated", async () => {
    rows.campaign_key_visual_moodboards = [
      { ...(rows.campaign_key_visual_moodboards[0] as Record<string, unknown>), evaluation_state: "NOT_EVALUATED" },
    ];

    const result = await getVisualDevelopmentWorkspace("campaign-1");

    expect(result?.stages.MOODBOARD).toBe("IN_PROGRESS");
  });

  it("unlocks Art Direction only from a READY snapshot containing the exact six active sections", async () => {
    rows.campaign_art_directions = [];
    rows.campaign_key_visual_concepts = [];
    rows.campaign_key_visual_moodboards = [];

    const result = await getVisualDevelopmentWorkspace("campaign-1");

    expect(result?.foundation).toEqual({
      id: "snapshot-1",
      version: 1,
      status: "READY",
      staleReason: null,
      staleAt: null,
    });
    expect(result?.stages).toEqual({
      ART_DIRECTION: "AVAILABLE",
      KEY_VISUALS: "LOCKED",
      MOODBOARD: "LOCKED",
    });
  });

  it("does not reuse a historical seven-section snapshot to unlock Art Direction", async () => {
    rows.campaign_art_directions = [];
    rows.campaign_key_visual_concepts = [];
    rows.campaign_key_visual_moodboards = [];
    rows.campaign_creative_foundation_snapshot_items.push({
      foundation_snapshot_id: "snapshot-1",
      section_key: "CREATIVE_PLATFORM",
    });

    const result = await getVisualDevelopmentWorkspace("campaign-1");

    expect(result?.foundation?.status).toBe("STALE");
    expect(result?.stages).toEqual({
      ART_DIRECTION: "STALE",
      KEY_VISUALS: "LOCKED",
      MOODBOARD: "LOCKED",
    });
  });
});
