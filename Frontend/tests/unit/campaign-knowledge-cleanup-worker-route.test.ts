import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { processPendingCampaignKnowledgeCleanup, logServerError } = vi.hoisted(() => ({
  processPendingCampaignKnowledgeCleanup: vi.fn(),
  logServerError: vi.fn(),
}));

vi.mock("@/features/campaign-studio/campaign-knowledge-cleanup-worker", () => ({
  processPendingCampaignKnowledgeCleanup,
}));
vi.mock("@/lib/logging/server", () => ({ logServerError }));

import { POST } from "@/app/api/internal/campaign-knowledge-cleanup/route";

describe("Campaign knowledge cleanup worker route", () => {
  const originalServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  beforeEach(() => {
    process.env.SUPABASE_SERVICE_ROLE_KEY = "test-service-role-key";
    delete process.env.CAMPAIGN_BRAIN_WORKER_SECRET;
    processPendingCampaignKnowledgeCleanup.mockReset();
    logServerError.mockReset();
  });

  afterEach(() => {
    if (originalServiceRoleKey === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    else process.env.SUPABASE_SERVICE_ROLE_KEY = originalServiceRoleKey;
  });

  it("hides the worker without the server-only credential", async () => {
    const response = await POST(new Request("https://app.bextudio.com/api/internal/campaign-knowledge-cleanup", { method: "POST" }));
    expect(response.status).toBe(404);
    expect(processPendingCampaignKnowledgeCleanup).not.toHaveBeenCalled();
  });

  it("runs exactly one leased cleanup for an authorized request", async () => {
    processPendingCampaignKnowledgeCleanup.mockResolvedValue({ status: "idle" });
    const response = await POST(new Request("https://app.bextudio.com/api/internal/campaign-knowledge-cleanup", {
      method: "POST",
      headers: { authorization: "Bearer test-service-role-key" },
    }));
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(processPendingCampaignKnowledgeCleanup).toHaveBeenCalledTimes(1);
    await expect(response.json()).resolves.toEqual({ status: "idle" });
  });
});
