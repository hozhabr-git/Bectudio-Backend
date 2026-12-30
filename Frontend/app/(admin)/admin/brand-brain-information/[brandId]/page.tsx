import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { z } from "zod";
import { requirePlatformOwner } from "@/features/auth/queries";
import { ACCESS_COOKIE, backendFetch } from "@/lib/backend/api";
import { getBrainBrand } from "@/features/admin/brand-brain-information/queries";
import { BrandBrainInformation } from "@/features/admin/brand-brain-information/BrandBrainInformation";
import type { AdminBrainData } from "@/features/admin/brand-brain-information/types";
import { listBrandProviderSettings, getBrandGuestSetting } from "@/features/provider-settings/store";
export const dynamic = "force-dynamic";
export const metadata = { title: "Brand Brain Information | Bextudio" };
export default async function Page({ params, searchParams }: { params: Promise<{ brandId: string }>; searchParams: Promise<{ tab?: string }> }) {
  await requirePlatformOwner("/admin/brand-brain-information");
  const { brandId } = await params;
  if (!z.string().uuid().safeParse(brandId).success) notFound();
  const brand = await getBrainBrand(brandId);
  if (!brand) notFound();
  const token = (await cookies()).get(ACCESS_COOKIE)?.value;
  const result = await backendFetch<AdminBrainData>(`brands/${brandId}/intake/page`, { token });
  if (!result.ok || !result.data || result.data.session.brandId !== brandId)
    throw new Error("Could not load this brand's Brain information");
  const [providers, isGuest, query] = await Promise.all([listBrandProviderSettings(brandId), getBrandGuestSetting(brandId), searchParams]);
  const initialTab = ["answers", "attachments", "owner-notes", "api-keys"].includes(query.tab ?? "") ? query.tab : "answers";
  return <BrandBrainInformation key={`${brandId}:${initialTab}`} brand={brand} data={result.data} providers={providers} isGuest={isGuest} initialTab={initialTab} />;
}
