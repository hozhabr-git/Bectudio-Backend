import { expect, it, vi } from "vitest";
import Page from "@/app/(admin)/admin/brand-brain-information/page";
import DetailPage from "@/app/(admin)/admin/brand-brain-information/[brandId]/page";
import { requirePlatformOwner } from "@/features/auth/queries";
import { listBrainBrands, getBrainBrand } from "@/features/admin/brand-brain-information/queries";
vi.mock("@/features/auth/queries", () => ({ requirePlatformOwner: vi.fn() }));
vi.mock("@/features/admin/brand-brain-information/queries", () => ({ listBrainBrands: vi.fn(), getBrainBrand: vi.fn() }));
vi.mock("@/lib/backend/api", () => ({ ACCESS_COOKIE: "access", backendFetch: vi.fn() }));
vi.mock("next/headers", () => ({ cookies: vi.fn() }));
vi.mock("@/features/admin/brand-brain-information/BrainBrandList", () => ({ BrainBrandList: () => null }));
vi.mock("@/features/admin/brand-brain-information/BrandBrainInformation", () => ({ BrandBrainInformation: () => null }));
it("requires platform-owner access before reading brands or answers", async () => {
  vi.mocked(requirePlatformOwner).mockRejectedValue(new Error("Forbidden"));
  await expect(Page({ searchParams: Promise.resolve({}) })).rejects.toThrow("Forbidden");
  await expect(DetailPage({ params: Promise.resolve({ brandId: "11111111-1111-4111-8111-111111111111" }), searchParams: Promise.resolve({}) })).rejects.toThrow("Forbidden");
  expect(listBrainBrands).not.toHaveBeenCalled();
  expect(getBrainBrand).not.toHaveBeenCalled();
});
