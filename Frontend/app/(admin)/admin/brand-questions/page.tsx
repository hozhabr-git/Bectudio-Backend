import { redirect } from "next/navigation";
import { requirePlatformOwner } from "@/features/auth/queries";
export const dynamic = "force-dynamic";
export default async function BrandQuestionsPage() {
  await requirePlatformOwner("/admin/brand-brain-information");
  redirect("/admin/brand-brain-information/question-bank");
}
