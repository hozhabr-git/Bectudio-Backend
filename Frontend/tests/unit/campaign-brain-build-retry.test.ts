import { describe, expect, it } from "vitest";

import {
  isNonRetryableCampaignBrainBuildError,
  MAX_CAMPAIGN_BRAIN_BUILD_ATTEMPTS,
  nextCampaignBrainBuildRetry,
} from "@/features/campaign-studio/campaign-brain-build-retry";

describe("Campaign Brain build retry policy", () => {
  const now = new Date("2026-08-18T15:00:00.000Z");

  it("backs off transient failures and stops after the configured attempt limit", () => {
    expect(nextCampaignBrainBuildRetry(1, now)).toBe("2026-08-18T15:01:00.000Z");
    expect(nextCampaignBrainBuildRetry(2, now)).toBe("2026-08-18T15:05:00.000Z");
    expect(nextCampaignBrainBuildRetry(MAX_CAMPAIGN_BRAIN_BUILD_ATTEMPTS, now)).toBeNull();
  });

  it("does not retry source-snapshot errors that a user must correct", () => {
    expect(
      isNonRetryableCampaignBrainBuildError(
        new Error("Campaign Brain build does not have five source documents."),
      ),
    ).toBe(true);
    expect(isNonRetryableCampaignBrainBuildError(new Error("OpenAI temporarily failed."))).toBe(false);
  });
});
