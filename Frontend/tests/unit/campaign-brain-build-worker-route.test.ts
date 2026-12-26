import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { processPendingCampaignBrainBuild, logServerError } = vi.hoisted(() => ({
  processPendingCampaignBrainBuild: vi.fn(),
  logServerError: vi.fn(),
}));

vi.mock("@/features/campaign-studio/campaign-brain-build-worker", () => ({
  processPendingCampaignBrainBuild,
}));

vi.mock("@/lib/logging/server", () => ({ logServerError }));

import { POST } from "@/app/api/internal/campaign-brain-build/route";

describe("Campaign Brain background worker route", () => {
  const originalServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  beforeEach(() => {
    process.env.SUPABASE_SERVICE_ROLE_KEY = "test-service-role-key";
    delete process.env.CAMPAIGN_BRAIN_WORKER_SECRET;
    processPendingCampaignBrainBuild.mockReset();
    logServerError.mockReset();
  });

  afterEach(() => {
    if (originalServiceRoleKey === undefined) {
      delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    } else {
      process.env.SUPABASE_SERVICE_ROLE_KEY = originalServiceRoleKey;
    }
  });

  it("does not expose the queue worker without the server-only credential", async () => {
    const response = await POST(new Request("https://app.bextudio.com/api/internal/campaign-brain-build", {
      method: "POST",
    }));

    expect(response.status).toBe(404);
    expect(processPendingCampaignBrainBuild).not.toHaveBeenCalled();
  });

  it("runs a claimed build for the configured worker credential", async () => {
    processPendingCampaignBrainBuild.mockResolvedValue({ status: "completed", buildId: "build-1" });

    const response = await POST(new Request("https://app.bextudio.com/api/internal/campaign-brain-build", {
      method: "POST",
      headers: { authorization: "Bearer test-service-role-key" },
    }));

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    await expect(response.json()).resolves.toEqual({ status: "completed", buildId: "build-1" });
  });
});
