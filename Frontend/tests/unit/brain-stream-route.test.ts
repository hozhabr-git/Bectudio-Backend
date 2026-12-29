import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  open: vi.fn(), prepare: vi.fn(), finalize: vi.fn(), release: vi.fn(), log: vi.fn(),
}));
vi.mock("@/features/auth/queries", () => ({ requireUserProfile: async () => ({ profile: { id: "owner" } }) }));
vi.mock("@/lib/rate-limit", () => ({ checkRequestRateLimit: async () => ({ allowed: true }), RATE_LIMITED_MESSAGE: "Slow down" }));
vi.mock("@/features/agents/brain/services", () => ({
  prepareBrandBrainStream: mocks.prepare,
  finalizeBrandBrainRun: mocks.finalize,
  isBrandBrainServiceError: () => false,
}));
vi.mock("@/features/openrouter/usage", () => ({ isBudgetExceededError: () => false, releaseRunUsageReservation: mocks.release }));
vi.mock("@/lib/logging/server", () => ({ logServerError: mocks.log }));
vi.mock("@/features/agents/brain/llm", async (original) => ({
  ...await original<typeof import("@/features/agents/brain/llm")>(),
  openBrandBrainStream: mocks.open,
}));
import { POST } from "@/app/api/brain/stream/route";

beforeEach(() => {
  vi.clearAllMocks();
  mocks.prepare.mockResolvedValue({
    brandId: "brand", agentId: "agent", model: "anthropic/claude-sonnet-5.5",
    messages: [], instruction: "", knowledgeContext: "", retrievedSources: [],
    reservation: { id: "reservation" }, startedAt: Date.now(),
  });
  mocks.release.mockResolvedValue(undefined);
  mocks.finalize.mockResolvedValue("saved-run");
});
async function request() {
  return POST(new Request("https://brand.example/api/brain/stream", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ prompt: "What is our brand color?", history: [] }),
  }));
}
async function events(response: Response) {
  return (await response.text()).trim().split("\n").map(line => JSON.parse(line));
}
describe("Brain streaming route", () => {
  it("saves the answer and returns the provider/model used", async () => {
    mocks.open.mockResolvedValue((async function* () {
      yield { type: "response.output_text.delta", delta: "Purple" };
      yield { type: "response.completed", response: { id: "completion", usage: { input_tokens: 40, output_tokens: 3 } } };
    })());
    const result = await events(await request());
    expect(result).toEqual([
      { type: "delta", text: "Purple" },
      { type: "done", runId: "saved-run", sources: [], provider: "OpenRouter", model: "anthropic/claude-sonnet-5.5" },
    ]);
    expect(mocks.finalize).toHaveBeenCalledWith(expect.objectContaining({ answer: "Purple", model: "anthropic/claude-sonnet-5.5" }));
    expect(mocks.release).not.toHaveBeenCalled();
  });
  it("reports OpenRouter credit failures and releases the reservation without persisting a failed run", async () => {
    mocks.open.mockRejectedValue(Object.assign(new Error("Private upstream detail"), { code: 402 }));
    const result = await events(await request());
    expect(result).toHaveLength(1);
    expect(result[0].type).toBe("error");
    expect(result[0].message).toContain("OpenRouter has no remaining credits");
    expect(result[0].message).not.toContain("Private");
    expect(mocks.release).toHaveBeenCalledWith({ id: "reservation" });
    expect(mocks.finalize).not.toHaveBeenCalled();
    expect(mocks.log).toHaveBeenCalledWith(expect.objectContaining({ metadata: expect.objectContaining({ stage: "provider", model: "anthropic/claude-sonnet-5.5" }) }));
  });
});
