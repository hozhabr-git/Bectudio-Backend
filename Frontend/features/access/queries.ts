import "server-only";

import { cache } from "react";

import { resolveBrandAccessSummary } from "@/features/access/access-summary";
import type { BrandAccessEntitlement, BrandAccessMembership } from "@/features/access/types";
import { filterMembershipsForTenant } from "@/features/tenant/host";
import { readRequestTenantSlug } from "@/features/tenant/request";
import { ACCESS_COOKIE, backendFetch } from "@/lib/backend/api";
import { cookies } from "next/headers";

type BackendBrand = {
  id: string;
  name: string;
  membershipRole: string | null;
  accessActive: boolean;
  planName?: string | null;
  credits?: number;
};

async function listMyBrands() {
  const token = (await cookies()).get(ACCESS_COOKIE)?.value;
  if (!token) return [];
  const result = await backendFetch<BackendBrand[]>(
    "me/brands?page=1&limit=50&sortBy=name&sortOrder=ASC",
    { token },
  );
  return result.ok && result.data ? result.data : [];
}

export const getActiveMembershipBrain = cache(async (_profileId: string) => {
  const tenantSlug = await readRequestTenantSlug();
  const brand = filterMembershipsForTenant((await listMyBrands()).map(brand => ({ ...brand, brandName: brand.name })), tenantSlug)[0];
  return brand ? { id: brand.id, name: brand.name } : null;
});

export const getActiveMembershipBrandId = cache(async (_profileId: string) => {
  return (await getActiveMembershipBrain(_profileId))?.id ?? null;
});

export const getBrandAccessSummaryForProfile = cache(async (_profileId: string) => {
  const brands = await listMyBrands();
  const memberships: BrandAccessMembership[] = brands.map((brand) => ({
    brandId: brand.id,
    brandName: brand.name,
    role: brand.membershipRole ?? "brand_owner",
  }));
  const entitlements: BrandAccessEntitlement[] = brands
    .filter((brand) => brand.accessActive)
    .map((brand) => ({
      brandId: brand.id,
      status: "ACTIVE",
      startsAt: null,
      expiresAt: null,
      planName: brand.planName ?? "ACTIVE",
      credits: brand.credits ?? 0,
    }));
  const tenantSlug = await readRequestTenantSlug();
  return resolveBrandAccessSummary({
    memberships: filterMembershipsForTenant(memberships, tenantSlug),
    entitlements,
  });
});
