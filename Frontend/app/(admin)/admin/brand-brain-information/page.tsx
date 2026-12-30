import { requirePlatformOwner } from "@/features/auth/queries";
import { listBrainBrands } from "@/features/admin/brand-brain-information/queries";
import { BrainBrandList } from "@/features/admin/brand-brain-information/BrainBrandList";
export const dynamic = "force-dynamic";
export const metadata = { title: "Brand Brain Information | Bextudio" };
export default async function Page({ searchParams }: { searchParams: Promise<{ page?: string; q?: string }> }) {
  await requirePlatformOwner("/admin/brand-brain-information");
  const params = await searchParams;
  const search = typeof params.q === "string" ? params.q.trim().slice(0, 100) : "";
  const { rows, pagination } = await listBrainBrands(params.page, search);
  return <BrainBrandList brands={rows} pagination={pagination} search={search} />;
}
