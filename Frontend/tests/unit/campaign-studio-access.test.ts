import { beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("next/navigation", () => ({ redirect: vi.fn((path: string) => { throw new Error(`REDIRECT:${path}`); }) }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => ({ value: "token" }) }) }));
vi.mock("@/features/auth/queries", () => ({ requireUserProfile: vi.fn() }));
vi.mock("@/features/access/queries", () => ({ getBrandAccessSummaryForProfile: vi.fn() }));
vi.mock("@/lib/backend/api", () => ({ ACCESS_COOKIE: "access", backendFetch: vi.fn() }));
vi.mock("@/features/agents/studio-queries", () => ({ getStudioVisibility: vi.fn() }));
import { backendFetch } from "@/lib/backend/api";
import { getStudioVisibility } from "@/features/agents/studio-queries";
import { requireUserProfile } from "@/features/auth/queries";
import { getBrandAccessSummaryForProfile } from "@/features/access/queries";
import { resolveCampaignStudioNavigationAccess, requireCampaignStudioPilotUser } from "@/features/campaign-studio/access";
const profile = { id: "owner", global_role: "REGISTERED_USER" as const };
function setup(override?: boolean, visibility = { CAMPAIGN_STUDIO: true }, ok = true) {
  vi.mocked(getStudioVisibility).mockResolvedValue(visibility);
  vi.mocked(backendFetch).mockImplementation(async path => ({ ok, status: ok ? 200 : 403, data: path === "catalog/agents" ? [{ id: "a", key: "CAMPAIGN_STUDIO" }] : override === undefined ? [] : [{ agentId: "a", isEnabled: override }] }) as never);
}
beforeEach(() => { vi.clearAllMocks(); setup(); });
describe("Campaign Studio brand access", () => {
  it("is available to authenticated brand members without an override", async () => {
    expect(await resolveCampaignStudioNavigationAccess({ profile, brandId: "brand" })).toBe(true);
  });
  it("requires brand selection even when the member has an override", async () => {
    vi.mocked(getStudioVisibility).mockResolvedValue({});
    expect(await resolveCampaignStudioNavigationAccess({ profile, brandId: "brand" })).toBe(false);
  });
  it("honors explicit member and brand restrictions", async () => {
    setup(false); expect(await resolveCampaignStudioNavigationAccess({ profile, brandId: "brand" })).toBe(false);
    setup(true, { CAMPAIGN_STUDIO: false }); expect(await resolveCampaignStudioNavigationAccess({ profile, brandId: "brand" })).toBe(false);
  });
  it("fails closed when membership cannot be verified", async () => {
    setup(undefined, { CAMPAIGN_STUDIO: true }, false); expect(await resolveCampaignStudioNavigationAccess({ profile, brandId: "brand" })).toBe(false);
  });
  it("redirects direct navigation to a hidden studio", async () => {
    setup(true, { CAMPAIGN_STUDIO: false });
    vi.mocked(requireUserProfile).mockResolvedValue({ user: { id: "owner" }, profile } as never);
    vi.mocked(getBrandAccessSummaryForProfile).mockResolvedValue({ brandId: "brand" } as never);
    await expect(requireCampaignStudioPilotUser()).rejects.toThrow("REDIRECT:/home");
  });
});
