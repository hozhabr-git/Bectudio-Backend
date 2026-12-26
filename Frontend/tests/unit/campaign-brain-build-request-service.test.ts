import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: vi.fn(),
}));
vi.mock("@/lib/logging/server", () => ({ logServerError: vi.fn() }));

import { requestCampaignPilotBrainBuild } from "@/features/campaign-studio/brain-build-request-service";
import { createAdminClient } from "@/lib/supabase/admin";
import { logServerError } from "@/lib/logging/server";

const mockedCreateAdminClient = vi.mocked(createAdminClient);
const CAMPAIGN_ID = "33333333-3333-4333-8333-333333333333";
const ACTOR_ID = "22222222-2222-4222-8222-222222222222";
const BUILD_ID = "44444444-4444-4444-8444-444444444444";

describe("Campaign Brain build request service", () => {
  const rpc = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    mockedCreateAdminClient.mockReturnValue({ rpc } as never);
  });

  it("requests one PENDING build through the atomic RPC only", async () => {
    rpc.mockResolvedValue({
      data: {
        brain_build_id: BUILD_ID,
        build_number: 1,
        build_status: "PENDING",
        reused_existing_build: false,
      },
      error: null,
    });

    await expect(
      requestCampaignPilotBrainBuild({
        campaignId: CAMPAIGN_ID,
        actorProfileId: ACTOR_ID,
      }),
    ).resolves.toEqual({
      buildId: BUILD_ID,
      buildNumber: 1,
      status: "PENDING",
      reusedExistingBuild: false,
    });
    expect(rpc).toHaveBeenCalledWith(
      "request_campaign_pilot_brain_build_atomic",
      {
        p_campaign_pilot_id: CAMPAIGN_ID,
        p_actor_id: ACTOR_ID,
      },
    );
  });

  it("returns only safe missing-input and concurrency errors", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "P0001" } });
    await expect(
      requestCampaignPilotBrainBuild({
        campaignId: CAMPAIGN_ID,
        actorProfileId: ACTOR_ID,
      }),
    ).rejects.toMatchObject({
      message:
        "Upload all five Campaign documents before building the Campaign Brain.",
    });
    expect(logServerError).toHaveBeenCalledWith(
      expect.objectContaining({
        label: "[campaign-studio] brain build request RPC failed",
        metadata: { campaignId: CAMPAIGN_ID, actorProfileId: ACTOR_ID },
      }),
    );

    rpc.mockResolvedValue({ data: null, error: { code: "40001" } });
    await expect(
      requestCampaignPilotBrainBuild({
        campaignId: CAMPAIGN_ID,
        actorProfileId: ACTOR_ID,
      }),
    ).rejects.toMatchObject({
      message:
        "A Campaign Brain build is already being prepared. Refresh the page and try again.",
    });
  });

  it("returns a safe source-isolation message without database identifiers", async () => {
    rpc.mockResolvedValue({
      data: null,
      error: { code: "P0001", message: "Campaign Brain source isolation violation." },
    });
    await expect(
      requestCampaignPilotBrainBuild({ campaignId: CAMPAIGN_ID, actorProfileId: ACTOR_ID }),
    ).rejects.toMatchObject({
      message: "Campaign Brain could not be created because one or more source documents do not belong to this Campaign.",
    });
  });
});
