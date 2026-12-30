import { beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ user: vi.fn(), access: vi.fn(), brand: vi.fn(), rate: vi.fn() }));
vi.mock("@/lib/backend/api", () => ({ readBackendUser: mocks.user }));
vi.mock("@/features/access/queries", () => ({ getBrandAccessSummaryForProfile: mocks.access }));
vi.mock("@/features/admin/brand-brain-information/queries", () => ({ getBrainBrand: mocks.brand }));
vi.mock("@/lib/rate-limit", () => ({ checkRequestRateLimit: mocks.rate }));
import { authorizeProviderSettings, readSettingsBody } from "@/features/provider-settings/auth";
const brand = "11111111-1111-4111-8111-111111111111";
function request(method = "PUT", origin: string | null = "https://nazari.bextudio.com") {
  return new Request("https://nazari.bextudio.com/api/settings", { method, headers: origin ? { Origin: origin } : {} });
}
beforeEach(() => {
  vi.resetAllMocks();
  mocks.user.mockResolvedValue({ id: "owner", globalRole: "registered_user", superAdmin: false });
  mocks.access.mockResolvedValue({ status: "ACTIVE_ACCESS", brandId: brand, membershipRole: "OWNER" });
  mocks.brand.mockResolvedValue({ id: brand });
  mocks.rate.mockResolvedValue({ allowed: true });
});
describe("provider settings permissions", () => {
  it("allows the current tenant's owner", async () => { expect((await authorizeProviderSettings(request(), brand)).user?.id).toBe("owner"); });
  it("rejects unauthenticated access", async () => { mocks.user.mockResolvedValue(null); expect((await authorizeProviderSettings(request(), brand)).error?.status).toBe(401); });
  it.each(["MEMBER", "brand_member", "ADMIN", null])("rejects non-owner membership %s", async role => {
    mocks.access.mockResolvedValue({ status: "ACTIVE_ACCESS", brandId: brand, membershipRole: role });
    expect((await authorizeProviderSettings(request(), brand)).error?.status).toBe(403);
  });
  it("rejects another tenant even when the submitted brand ID is valid", async () => {
    mocks.access.mockResolvedValue({ status: "ACTIVE_ACCESS", brandId: "22222222-2222-4222-8222-222222222222", membershipRole: "OWNER" });
    expect((await authorizeProviderSettings(request(), brand)).error?.status).toBe(403);
  });
  it("rejects inactive access", async () => { mocks.access.mockResolvedValue({ status: "NO_ACCESS", brandId: brand, membershipRole: "OWNER" }); expect((await authorizeProviderSettings(request(), brand)).error?.status).toBe(403); });
  it("prevents owners from changing the provider list", async () => { expect((await authorizeProviderSettings(request())).error?.status).toBe(403); });
  it("allows a verified platform owner to manage an existing brand", async () => {
    mocks.user.mockResolvedValue({ id: "admin", globalRole: "platform_owner" });
    expect((await authorizeProviderSettings(request(), brand)).user?.id).toBe("admin");
    expect(mocks.access).not.toHaveBeenCalled();
  });
  it("rejects nonexistent brands for admin", async () => { mocks.user.mockResolvedValue({ id: "admin", superAdmin: true }); mocks.brand.mockResolvedValue(null); expect((await authorizeProviderSettings(request(), brand)).error?.status).toBe(404); });
  it.each([null, "https://other.bextudio.com", "null", "not a url"])("rejects invalid mutation origin %s", async origin => {
    expect((await authorizeProviderSettings(request("PUT", origin), brand)).error?.status).toBe(403);
    expect(mocks.user).not.toHaveBeenCalled();
  });
  it("allows authenticated GET without Origin", async () => { expect((await authorizeProviderSettings(request("GET", null), brand)).error).toBeUndefined(); });
  it("validates IDs before querying storage", async () => { expect((await authorizeProviderSettings(request(), "invalid")).error?.status).toBe(400); expect(mocks.brand).not.toHaveBeenCalled(); });
  it("rate limits mutations", async () => { mocks.rate.mockResolvedValue({ allowed: false }); expect((await authorizeProviderSettings(request(), brand)).error?.status).toBe(429); });
  it("bounds bodies even without Content-Length", async () => {
    const req = new Request("https://example.com", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ apiKey: "x".repeat(9000) }) });
    await expect(readSettingsBody(req)).rejects.toThrow("Request too large");
  });
});
