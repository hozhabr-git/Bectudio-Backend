import { beforeEach, expect, it, vi } from "vitest";
const access = vi.hoisted(() => vi.fn());
vi.mock("@/features/auth/queries", () => ({ requireUserProfile: vi.fn().mockResolvedValue({ profile: { id: "profile" } }) }));
vi.mock("@/features/access/queries", () => ({ getBrandAccessSummaryForProfile: access }));
vi.mock("@/lib/i18n/get-locale", () => ({ getI18n: async () => ({ t: (key: string) => key }) }));
import ServicePage from "@/app/(app)/services/[serviceKey]/page";
beforeEach(() => vi.stubEnv("NAZARI_BRAND_ID", "nazari-id"));
it.each(["metaverse", "content-calendar"])("does not disclose %s content to a similarly named tenant", async serviceKey => {
  access.mockResolvedValue({ status: "ACTIVE_ACCESS", brandName: "Nazari", brandId: "another-id" });
  const page = await ServicePage({ params: Promise.resolve({ serviceKey }), searchParams: Promise.resolve({}) });
  expect(page.props[serviceKey === "metaverse" ? "destinations" : "entries"]).toEqual([]);
});
it.each([["metaverse", "destinations", 15], ["content-calendar", "entries", 92]])("loads %s for the authorized Nazari tenant", async (serviceKey, field, count) => {
  access.mockResolvedValue({ status: "ACTIVE_ACCESS", brandName: "Nazari", brandId: "nazari-id" });
  const page = await ServicePage({ params: Promise.resolve({ serviceKey: String(serviceKey) }), searchParams: Promise.resolve({}) });
  expect(page.props[field]).toHaveLength(Number(count));
});
