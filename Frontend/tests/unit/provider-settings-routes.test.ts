import { beforeEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ auth: vi.fn(), settings: vi.fn(), save: vi.fn(), remove: vi.fn(), toggle: vi.fn(), clear: vi.fn(), list: vi.fn(), guest: vi.fn() }));
vi.mock("@/features/provider-settings/auth", async importOriginal => ({ ...await importOriginal<typeof import("@/features/provider-settings/auth")>(), authorizeProviderSettings: mocks.auth }));
vi.mock("@/features/provider-settings/store", () => ({ saveBrandProviderKey: mocks.save, listProviderSettings: mocks.settings, removeBrandProviderKey: mocks.remove, setProviderEnabled: mocks.toggle, listBrandProviderSettings: mocks.list, setBrandGuestSetting: mocks.guest }));
import { PUT, DELETE } from "@/app/api/settings/brands/[brandId]/keys/[provider]/route";
import { GET } from "@/app/api/settings/brands/[brandId]/keys/route";
import { PATCH } from "@/app/api/settings/providers/[provider]/route";
import { PATCH as PATCH_GUEST } from "@/app/api/settings/brands/[brandId]/guest/route";
import { providers } from "@/features/provider-settings/catalog";
const context = (provider = "OPENROUTER") => ({ params: Promise.resolve({ brandId: "brand", provider }) });
const request = (body: unknown, method = "PUT") => new Request("https://example.com/api", { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
beforeEach(() => { vi.clearAllMocks(); mocks.auth.mockResolvedValue({ user: { id: "owner" }, admin: false }); mocks.settings.mockResolvedValue(providers.map(p => ({ ...p, enabled: true }))); });
it.each(providers.map(p => p.id))("saves %s under the authorized brand without returning secrets", async provider => {
  const key = provider === "HIGGSFIELD" ? "test-id:test-secret" : "test-key-example";
  const result = await PUT(request({ apiKey: key }), context(provider));
  expect(result.status).toBe(200);
  expect(mocks.save).toHaveBeenCalledWith("brand", provider, key, "owner");
  expect(await result.text()).not.toContain(key);
  expect(result.headers.get("cache-control")).toBe("private, no-store");
});
it("blocks disabled providers", async () => { mocks.settings.mockResolvedValue([{ id: "OPENROUTER", enabled: false }]); expect((await PUT(request({ apiKey: "test-key-example" }), context())).status).toBe(403); expect(mocks.save).not.toHaveBeenCalled(); });
it.each(["", "short", "a b c d e f g", "x".repeat(4097), 123, null])("rejects malformed keys", async apiKey => { expect((await PUT(request({ apiKey }), context())).status).toBe(400); expect(mocks.save).not.toHaveBeenCalled(); });
it("requires both Higgsfield credential parts", async () => { expect((await PUT(request({ apiKey: "only-one-part" }), context("HIGGSFIELD"))).status).toBe(400); });
it("rejects unknown providers", async () => { expect((await PUT(request({ apiKey: "test-key-example" }), context("UNTRUSTED"))).status).toBe(400); expect(mocks.save).not.toHaveBeenCalled(); });
it("does not write when authorization fails", async () => { mocks.auth.mockResolvedValue({ error: new Response(null, { status: 403 }) }); expect((await PUT(request({ apiKey: "test-key-example" }), context())).status).toBe(403); expect(mocks.save).not.toHaveBeenCalled(); });
it("allows removal when a provider is disabled", async () => { const result = await DELETE(new Request("https://example.com", { method: "DELETE" }), context()); expect(result.status).toBe(200); expect(mocks.remove).toHaveBeenCalledWith("brand", "OPENROUTER", "owner"); });
it("never returns storage errors containing secrets", async () => { mocks.save.mockRejectedValueOnce(new Error("test-key-example")); const result = await PUT(request({ apiKey: "test-key-example" }), context()); expect(result.status).toBe(500); expect(await result.text()).not.toContain("test-key-example"); });
it("validates the provider toggle", async () => { expect((await PATCH(request({ enabled: "true" }, "PATCH"), context())).status).toBe(400); expect(mocks.toggle).not.toHaveBeenCalled(); });
it("saves provider availability after authorization", async () => { expect((await PATCH(request({ enabled: false }, "PATCH"), context())).status).toBe(200); expect(mocks.toggle).toHaveBeenCalledWith("OPENROUTER", false, "owner"); });
it("lists only available or previously configured providers for owners", async () => {
  mocks.list.mockResolvedValue([{ id: "OPENAI", enabled: true, configured: false }, { id: "ANTHROPIC", enabled: false, configured: false }, { id: "HIGGSFIELD", enabled: false, configured: true }]);
  const response = await GET(new Request("https://example.com"), context());
  expect((await response.json()).providers.map((p: { id: string }) => p.id)).toEqual(["OPENAI", "HIGGSFIELD"]);
});

it("prevents owners from granting themselves guest access", async () => {
  expect((await PATCH_GUEST(request({ isGuest: true }, "PATCH"), context())).status).toBe(403);
  expect(mocks.guest).not.toHaveBeenCalled();
});
it("stores guest status for only the authorized brand", async () => {
  mocks.auth.mockResolvedValue({ user: { id: "admin" }, admin: true });
  const response = await PATCH_GUEST(request({ isGuest: true }, "PATCH"), context());
  expect(response.status).toBe(200);
  expect(mocks.guest).toHaveBeenCalledWith("brand", true, "admin");
  expect(response.headers.get("cache-control")).toBe("private, no-store");
});
it.each([null, {}, { isGuest: "true" }, { isGuest: 1 }])("rejects malformed guest settings", async body => {
  mocks.auth.mockResolvedValue({ user: { id: "admin" }, admin: true });
  expect((await PATCH_GUEST(request(body, "PATCH"), context())).status).toBe(400);
  expect(mocks.guest).not.toHaveBeenCalled();
});
it("does not write guest status after authorization fails", async () => {
  mocks.auth.mockResolvedValue({ error: new Response(null, { status: 401 }) });
  expect((await PATCH_GUEST(request({ isGuest: true }, "PATCH"), context())).status).toBe(401);
  expect(mocks.guest).not.toHaveBeenCalled();
});
