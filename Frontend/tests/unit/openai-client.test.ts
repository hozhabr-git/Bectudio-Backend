import { beforeEach, expect, it, vi } from "vitest";
const resolveKey = vi.hoisted(() => vi.fn());
vi.mock("@/features/provider-settings/runtime", () => ({ resolveProviderApiKey: resolveKey }));
vi.mock("openai", () => ({ default: vi.fn(function(options) { return { options }; }) }));
vi.mock("@/lib/net/public-dns", () => ({ installPublicDnsDispatcher: vi.fn(), publicDnsFetch: vi.fn() }));
import OpenAI from "openai";
import { getOpenAIClient, hasOpenAIKey } from "@/lib/openai/client";
import { getOpenRouterClientForBrand } from "@/lib/openrouter/client";
beforeEach(() => vi.clearAllMocks());
it.each(["OPENAI", "OPENROUTER"])("rechecks %s credentials instead of reusing a formerly allowed client", async provider => {
  const getClient = provider === "OPENAI" ? getOpenAIClient : getOpenRouterClientForBrand;
  resolveKey.mockResolvedValueOnce("brand-key").mockRejectedValueOnce(new Error("Brand key missing"));
  await getClient("nazari");
  expect(OpenAI).toHaveBeenLastCalledWith(expect.objectContaining({ apiKey: "brand-key" }));
  expect(resolveKey).toHaveBeenLastCalledWith(provider, "nazari");
  await expect(getClient("nazari")).rejects.toThrow("Brand key missing");
  expect(OpenAI).toHaveBeenCalledTimes(1);
});
it("checks OpenAI availability for the requested brand", async () => {
  resolveKey.mockResolvedValueOnce("key").mockRejectedValueOnce(new Error("missing"));
  await expect(hasOpenAIKey("guest")).resolves.toBe(true);
  await expect(hasOpenAIKey("nazari")).resolves.toBe(false);
});
