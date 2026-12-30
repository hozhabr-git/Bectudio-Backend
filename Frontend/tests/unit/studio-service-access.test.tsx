import { beforeEach, expect, it, vi } from "vitest";
import { serviceStudios, studioVisible } from "@/features/agents/studio-visibility";

const { visibility, redirect } = vi.hoisted(() => ({
  visibility: vi.fn(), redirect: vi.fn(() => { throw new Error("redirect:/home"); }),
}));
vi.mock("@/features/agents/studio-queries", () => ({ getStudioVisibility: visibility }));
vi.mock("@/features/auth/queries", () => ({ requireUserProfile: vi.fn(async () => ({ profile: { id: "profile" } })) }));
vi.mock("@/features/access/queries", () => ({ getBrandAccessSummaryForProfile: vi.fn(async () => ({ brandId: "brand-a", brandName: "Brand A" })) }));
vi.mock("@/lib/i18n/get-locale", () => ({ getI18n: async () => ({ t: (key: string) => key }) }));
vi.mock("next/navigation", () => ({ redirect }));
vi.mock("@/features/brand-world/media-server", () => ({ loadBrandWorldContent: vi.fn(async () => ({ media: [], videos: [], events: [] })) }));
import ServicePage from "@/app/(app)/services/[serviceKey]/page";

beforeEach(() => { vi.clearAllMocks(); visibility.mockResolvedValue({}); });

it.each(serviceStudios)("requires explicit activation of $slug, including direct route access", async ({ key, slug }) => {
  expect(studioVisible({}, key)).toBe(false);
  expect(studioVisible({ [key]: false }, key)).toBe(false);
  expect(studioVisible({ [key]: true }, key)).toBe(true);
  const props = { params: Promise.resolve({ serviceKey: slug }), searchParams: Promise.resolve({}) };
  await expect(ServicePage(props)).rejects.toThrow("redirect:/home");
  expect(visibility).toHaveBeenCalledWith("brand-a");
  visibility.mockResolvedValue({ [key]: true });
  await expect(ServicePage(props)).resolves.toBeTruthy();
});

it("requires explicit brand selection for all catalog agents and assigned skills", () => {
  for (const key of ["IMAGE_GENERATOR", "VIDEO_GENERATOR", "CAMPAIGN_MAKER", "BRAND_DIGITAL_ACTIVATION", "STORY_TELLER", "AVATAR", "DETAIL_DESIGN", "SECURE_CHAT", "BEXLOGIX", "CAMPAIGN_STUDIO", "CUSTOM_SKILL"]) {
    expect(studioVisible({}, key)).toBe(false);
    expect(studioVisible({ [key]: true }, key)).toBe(true);
    expect(studioVisible({ [key]: false }, key)).toBe(false);
  }
});
