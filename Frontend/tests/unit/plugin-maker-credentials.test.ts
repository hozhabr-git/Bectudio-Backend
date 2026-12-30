import { afterEach, beforeEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ key: vi.fn(), create: vi.fn(), client: vi.fn() }));
vi.mock("@/features/provider-settings/runtime", () => ({ resolveProviderApiKey: mocks.key }));
vi.mock("@/lib/openrouter/client", () => ({ getOpenRouterRequestHeaders: () => ({}) }));
vi.mock("openai", () => ({ default: class {
  constructor(options: unknown) { mocks.client(options); }
  chat = { completions: { create: mocks.create } };
} }));
import { completePluginMakerText, currentProviderEnv } from "@/features/plugin-maker/providers";

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("OPENROUTER_API_KEY", "platform-key");
  mocks.create.mockResolvedValue({ choices: [{ message: { content: "package" } }] });
});
afterEach(() => vi.unstubAllEnvs());

it("does not allow a supplied environment key to bypass the brand policy", async () => {
  mocks.key.mockRejectedValue(new Error("Brand key missing"));
  await expect(completePluginMakerText({ providerId: "openrouter", model: "test", system: "test", env: { OPENROUTER_API_KEY: "platform-key" } })).rejects.toThrow("Brand key missing");
  expect(mocks.client).not.toHaveBeenCalled();
});

it("uses the resolved brand key and keeps credentials out of availability metadata", async () => {
  mocks.key.mockResolvedValue("brand-key");
  const env = await currentProviderEnv("openrouter");
  expect(env.OPENROUTER_API_KEY).toBe("brand-authorized");
  expect(Object.values(env)).not.toContain("platform-key");
  expect(Object.values(env)).not.toContain("brand-key");
  await completePluginMakerText({ providerId: "openrouter", model: "test", system: "test", env });
  expect(mocks.client).toHaveBeenCalledWith(expect.objectContaining({ apiKey: "brand-key" }));
});
