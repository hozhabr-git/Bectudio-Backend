import Link from "next/link";
import { requirePlatformOwner } from "@/features/auth/queries";
import { getBrandQuestions } from "@/features/admin/brand-questions/queries";
import { BrandQuestions } from "@/features/admin/brand-questions/BrandQuestions";
export const dynamic = "force-dynamic";
export const metadata = { title: "Shared Question Bank | Bextudio" };
export default async function Page() {
  await requirePlatformOwner("/admin/brand-brain-information/question-bank");
  return <><div className="mx-auto max-w-5xl px-6 pt-6"><Link className="text-sm underline" href="/admin/brand-brain-information">اطلاعات مغز برند / Brand Brain Information</Link></div><BrandQuestions sections={await getBrandQuestions()} /></>;
}
