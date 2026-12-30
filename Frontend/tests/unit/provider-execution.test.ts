import { beforeEach, expect, it, vi } from "vitest";
const m = vi.hoisted(() => ({ guest: vi.fn(), global: vi.fn(), from: vi.fn(), decrypt: vi.fn(), user: vi.fn(), access: vi.fn() }));
vi.mock("@/features/provider-settings/store", () => ({ getBrandGuestSetting: m.guest }));
vi.mock("@/features/brands/api-keys", () => ({ getGlobalProviderApiKey: m.global }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({ from: m.from }) }));
vi.mock("@/lib/crypto/encrypt", () => ({ decryptSecret: m.decrypt }));
vi.mock("@/lib/backend/api", () => ({ readBackendUser: m.user }));
vi.mock("@/features/access/queries", () => ({ getBrandAccessSummaryForProfile: m.access }));
import { resolveProviderApiKey, requireGuestExecution, withExecutionBrand } from "@/features/provider-settings/runtime";
const credentials = new Map<string, string>();
beforeEach(() => {
  vi.resetAllMocks(); credentials.clear(); m.guest.mockResolvedValue(false); m.global.mockResolvedValue(null);
  m.user.mockResolvedValue(null); m.decrypt.mockImplementation(value => `decrypted-${value}`);
  m.from.mockImplementation(table => {
    const filters: Record<string, string> = {};
    const query = { select: () => query, eq: (k: string, v: string) => { filters[k] = v; return query; }, maybeSingle: async () => ({ error: null, data: table === "provider_settings" ? { enabled: true } : credentials.has(`${filters.brand_id}:${filters.provider}`) ? { encrypted_key: credentials.get(`${filters.brand_id}:${filters.provider}`) } : null }) };
    return query;
  });
  vi.stubEnv("OPENROUTER_API_KEY", "platform-env-key");
});
it("blocks a non-guest without a saved key even when a platform key exists", async () => {
  await expect(resolveProviderApiKey("OPENROUTER", "nazari")).rejects.toThrow("own OpenRouter API key");
  expect(m.global).not.toHaveBeenCalled();
});
it("uses only the selected brand and provider credential", async () => {
  credentials.set("nazari:OPENROUTER", "nazari-key"); credentials.set("other:OPENROUTER", "other-key");
  expect(await resolveProviderApiKey("OPENROUTER", "nazari")).toBe("decrypted-nazari-key");
  await expect(resolveProviderApiKey("OPENAI", "nazari")).rejects.toThrow("own OpenAI API key");
  expect(m.global).not.toHaveBeenCalled();
});
it("uses platform keys for guests even when the brand has its own", async () => {
  m.guest.mockResolvedValue(true); m.global.mockResolvedValue("platform-stored-key"); credentials.set("nazari:OPENROUTER", "brand-key");
  expect(await resolveProviderApiKey("OPENROUTER", "nazari")).toBe("platform-stored-key");
  expect(m.guest.mock.invocationCallOrder[0]).toBeLessThan(m.global.mock.invocationCallOrder[0]);
  expect(m.from).not.toHaveBeenCalled();
  expect(m.decrypt).not.toHaveBeenCalled();
});
it("does not read a guest's brand keys even when the general key is missing", async () => {
  m.guest.mockResolvedValue(true);
  vi.stubEnv("OPENROUTER_API_KEY", "");
  credentials.set("guest:OPENROUTER", "brand-key");
  await expect(resolveProviderApiKey("OPENROUTER", "guest")).rejects.toThrow("platform OpenRouter key is not configured");
  expect(m.from).not.toHaveBeenCalled();
  expect(m.decrypt).not.toHaveBeenCalled();
});
it("allows platform environment keys only for guests", async () => {
  m.guest.mockResolvedValue(true);
  expect(await resolveProviderApiKey("OPENROUTER", "guest")).toBe("platform-env-key");
});
it("never falls back after an unreadable key or unavailable settings", async () => {
  credentials.set("nazari:OPENROUTER", "bad-ciphertext");m.decrypt.mockImplementation(() => { throw Error("sensitive encryption details"); });
  await expect(resolveProviderApiKey("OPENROUTER", "nazari")).rejects.toThrow("cannot be read");
  m.guest.mockRejectedValue(new Error("storage unavailable"));
  await expect(resolveProviderApiKey("OPENROUTER", "nazari")).rejects.toThrow("storage unavailable");
  expect(m.global).not.toHaveBeenCalled();
});
it("rechecks guest status and key changes on every call", async () => {
  m.guest.mockResolvedValueOnce(true).mockResolvedValue(false);
  expect(await resolveProviderApiKey("OPENROUTER", "nazari")).toBe("platform-env-key");
  await expect(resolveProviderApiKey("OPENROUTER", "nazari")).rejects.toThrow("own OpenRouter");
  credentials.set("nazari:OPENROUTER", "first");expect(await resolveProviderApiKey("OPENROUTER", "nazari")).toBe("decrypted-first");
  credentials.set("nazari:OPENROUTER", "replacement");expect(await resolveProviderApiKey("OPENROUTER", "nazari")).toBe("decrypted-replacement");
});
it("fails closed with no brand context and uses authenticated tenant context", async () => {
  await expect(resolveProviderApiKey("OPENROUTER")).rejects.toThrow("authorized brand");
  m.user.mockResolvedValue({ id: "owner" }); m.access.mockResolvedValue({ status: "ACTIVE_ACCESS", brandId: "nazari" });
  credentials.set("nazari:OPENROUTER", "tenant-key");expect(await resolveProviderApiKey("OPENROUTER")).toBe("decrypted-tenant-key");
});
it("isolates concurrent background brand contexts", async () => {
  credentials.set("a:OPENROUTER", "a-key");credentials.set("b:OPENROUTER", "b-key");
  const results = await Promise.all(["a", "b"].map(id => withExecutionBrand(id, async () => { await Promise.resolve(); return resolveProviderApiKey("OPENROUTER"); })));
  expect(results).toEqual(["decrypted-a-key", "decrypted-b-key"]);
  await expect(resolveProviderApiKey("OPENROUTER")).rejects.toThrow("authorized brand");
});
it("restricts shared OAuth/CLI integrations to guest brands", async () => {
  await expect(requireGuestExecution("nazari")).rejects.toThrow("only to guest brands");
  m.guest.mockResolvedValue(true);await expect(requireGuestExecution("guest")).resolves.toBeUndefined();
});
it("does not run a disabled brand provider", async () => {
  m.from.mockReturnValue({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { enabled: false }, error: null }) }) }) });
  await expect(resolveProviderApiKey("OPENROUTER", "nazari")).rejects.toThrow("disabled");
  expect(m.global).not.toHaveBeenCalled();
});
