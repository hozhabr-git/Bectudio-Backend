import { beforeEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ from: vi.fn(), audit: vi.fn(), encrypt: vi.fn(), select: vi.fn(), eq: vi.fn(), upsert: vi.fn(), delete: vi.fn() }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({ from: mocks.from }) }));
vi.mock("@/lib/audit/logAudit", () => ({ logAudit: mocks.audit }));
vi.mock("@/lib/crypto/encrypt", () => ({ encryptSecret: mocks.encrypt }));
import { saveBrandProviderKey, removeBrandProviderKey, listBrandProviderSettings, getBrandGuestSetting, setBrandGuestSetting } from "@/features/provider-settings/store";
beforeEach(() => {
  vi.resetAllMocks();
  mocks.encrypt.mockReturnValue("encrypted-value");
  mocks.upsert.mockResolvedValue({ error: null });
  mocks.from.mockReturnValue({ upsert: mocks.upsert, delete: mocks.delete, select: mocks.select });
  mocks.delete.mockReturnValue({ eq: mocks.eq });
  mocks.eq.mockReturnValue({ eq: mocks.eq, error: null });
});
it("encrypts into settings-only storage and audits only metadata", async () => {
  await saveBrandProviderKey("brand-a", "OPENAI", "test-key-example", "owner");
  expect(mocks.from).toHaveBeenCalledWith("brand_provider_credentials");
  expect(mocks.from).not.toHaveBeenCalledWith("brand_api_keys");
  expect(mocks.encrypt).toHaveBeenCalledWith("test-key-example");
  expect(mocks.upsert).toHaveBeenCalledWith(expect.objectContaining({ brand_id: "brand-a", provider: "OPENAI", encrypted_key: "encrypted-value" }), { onConflict: "brand_id,provider" });
  expect(JSON.stringify(mocks.upsert.mock.calls)).not.toContain("test-key-example");
  expect(JSON.stringify(mocks.audit.mock.calls)).not.toContain("test-key-example");
});
it("removes only the selected brand and provider without touching runtime keys", async () => {
  await removeBrandProviderKey("brand-a", "OPENAI", "owner");
  expect(mocks.from).toHaveBeenCalledWith("brand_provider_credentials");
  expect(mocks.eq.mock.calls).toEqual([["brand_id", "brand-a"], ["provider", "OPENAI"]]);
});
it("returns status only and never selects secret columns", async () => {
  mocks.select.mockImplementation(columns => columns === "provider,enabled"
    ? Promise.resolve({ data: [{ provider: "OPENAI", enabled: true }], error: null })
    : { eq: async () => ({ data: [{ provider: "OPENAI", updated_at: "2026-12-30", encrypted_key: "not-for-the-browser" }], error: null }) });
  const result = await listBrandProviderSettings("brand-a");
  expect(mocks.select.mock.calls).toEqual([["provider,enabled"], ["provider,updated_at"]]);
  expect(result.find(p => p.id === "OPENAI")).toMatchObject({ configured: true, enabled: true });
  expect(JSON.stringify(result)).not.toContain("not-for-the-browser");
});

it("defaults brands without a guest selection to their own keys", async () => {
  mocks.select.mockReturnValue({ eq: () => ({ maybeSingle: async () => ({ data: null, error: null }) }) });
  expect(await getBrandGuestSetting("brand-a")).toBe(false);
  expect(mocks.from).toHaveBeenCalledWith("brand_provider_preferences");
});
it("records guest selection without changing or deleting stored keys", async () => {
  await setBrandGuestSetting("brand-a", true, "admin");
  expect(mocks.upsert).toHaveBeenCalledWith(expect.objectContaining({ brand_id: "brand-a", is_guest: true, updated_by: "admin" }), { onConflict: "brand_id" });
  expect(mocks.from.mock.calls).toEqual([["brand_provider_preferences"]]);
  expect(mocks.audit).toHaveBeenCalledWith(expect.objectContaining({ brandId: "brand-a", after: { isGuest: true } }));
});
