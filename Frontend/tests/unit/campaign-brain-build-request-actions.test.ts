import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("@/features/campaign-studio/access", () => ({
  requireCampaignStudioPilotUser: vi.fn(),
}));
vi.mock("@/features/campaign-studio/brain-build-request-service", () => ({
  isCampaignBrainBuildRequestError: vi.fn(() => false),
  requestCampaignPilotBrainBuild: vi.fn(),
}));
vi.mock("@/features/campaign-studio/document-upload-service", () => ({
  isCampaignDocumentUploadError: vi.fn(() => false),
  uploadCampaignPilotDocument: vi.fn(),
}));
vi.mock("@/features/admin/campaign-studio/services", () => ({
  createCampaignPilot: vi.fn(),
}));
vi.mock("@/lib/logging/server", () => ({ logServerError: vi.fn() }));
vi.mock("@/lib/rate-limit", () => ({
  checkRequestRateLimit: vi.fn(),
  RATE_LIMITED_MESSAGE: "Too many attempts. Please try again later.",
}));

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { requestCampaignPilotBrainBuildAction } from "@/features/campaign-studio/actions";
import { requireCampaignStudioPilotUser } from "@/features/campaign-studio/access";
import {
  isCampaignBrainBuildRequestError,
  requestCampaignPilotBrainBuild,
} from "@/features/campaign-studio/brain-build-request-service";

const CAMPAIGN_ID = "33333333-3333-4333-8333-333333333333";
const ACTOR_ID = "22222222-2222-4222-8222-222222222222";
const mockedRequire = vi.mocked(requireCampaignStudioPilotUser);
const mockedRequest = vi.mocked(requestCampaignPilotBrainBuild);
const mockedIsRequestError = vi.mocked(isCampaignBrainBuildRequestError);

function formData() {
  const data = new FormData();
  data.set("campaign_id", CAMPAIGN_ID);
  return data;
}

beforeEach(() => {
  vi.clearAllMocks();
  mockedRequire.mockResolvedValue({ profile: { id: ACTOR_ID } } as never);
  mockedRequest.mockResolvedValue({
    buildId: "44444444-4444-4444-8444-444444444444",
    buildNumber: 1,
    status: "PENDING",
    reusedExistingBuild: false,
  });
  mockedIsRequestError.mockReturnValue(false);
});

describe("Campaign Brain build request action", () => {
  it("authorizes the Pilot user and refreshes the Campaign after one PENDING request", async () => {
    await requestCampaignPilotBrainBuildAction(
      { status: "idle", message: "" },
      formData(),
    );

    const path = `/campaign-studio/${CAMPAIGN_ID}`;
    expect(mockedRequire).toHaveBeenCalledWith(path);
    expect(mockedRequest).toHaveBeenCalledWith({
      campaignId: CAMPAIGN_ID,
      actorProfileId: ACTOR_ID,
    });
    expect(revalidatePath).toHaveBeenCalledWith(path);
    expect(redirect).toHaveBeenCalledWith(path);
  });

  it("does not call the atomic RPC when authorization is denied", async () => {
    mockedRequire.mockRejectedValue(new Error("denied"));

    await expect(
      requestCampaignPilotBrainBuildAction(
        { status: "idle", message: "" },
        formData(),
      ),
    ).rejects.toThrow("denied");
    expect(mockedRequest).not.toHaveBeenCalled();
    expect(redirect).not.toHaveBeenCalled();
  });

  it("returns a safe transaction error inline without refreshing the Campaign", async () => {
    const error = new Error(
      "A Campaign Brain build is already being prepared. Refresh the page and try again.",
    );
    mockedRequest.mockRejectedValue(error);
    mockedIsRequestError.mockReturnValue(true);

    await expect(
      requestCampaignPilotBrainBuildAction(
        { status: "idle", message: "" },
        formData(),
      ),
    ).resolves.toEqual({
      status: "error",
      message:
        "A Campaign Brain build is already being prepared. Refresh the page and try again.",
    });
    expect(revalidatePath).not.toHaveBeenCalled();
    expect(redirect).not.toHaveBeenCalled();
  });
});
