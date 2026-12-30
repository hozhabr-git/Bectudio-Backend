import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { requirePlatformOwner } from "@/features/auth/queries";
export const dynamic = "force-dynamic";
export default async function Page({ params }: { params: Promise<{ brandId: string }> }) {
  await requirePlatformOwner("/admin/brand-brain-information");
  const { brandId } = await params;
  if (!z.string().uuid().safeParse(brandId).success) notFound();
  redirect(`/admin/brand-brain-information/${brandId}?tab=api-keys`);
}
