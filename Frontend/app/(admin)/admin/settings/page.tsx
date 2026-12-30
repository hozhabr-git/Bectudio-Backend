import Link from "next/link";
import { requirePlatformOwner } from "@/features/auth/queries";
import { ProviderAvailability } from "@/features/provider-settings/ProviderAvailability";
import { listProviderSettings } from "@/features/provider-settings/store";
import { getAdminRequestLocale } from "@/lib/i18n/get-locale";
import { Button } from "@/components/ui/button";
export const dynamic = "force-dynamic";
export const metadata = { title: "Provider settings | Bextudio" };
export default async function Page() {
  await requirePlatformOwner("/admin/settings");
  const fa = (await getAdminRequestLocale()) === "fa";
  const providers = await listProviderSettings();
  return <main className="mx-auto max-w-6xl space-y-8 p-4 sm:p-6 lg:p-10" dir={fa ? "rtl" : "ltr"}>
    <header className="space-y-2"><h1 className="text-3xl font-semibold">{fa ? "تنظیمات" : "Settings"}</h1><p className="text-sm leading-7 text-muted-foreground">{fa ? "مدیریت ارائه‌دهندگان مجاز برای برندها" : "Manage the providers available to brands"}</p></header>
    <ProviderAvailability providers={providers} />
    <section className="space-y-3 rounded-2xl border bg-card p-5 text-card-foreground">
      <h2 className="text-xl font-semibold">{fa ? "کلیدهای API برندها" : "Brand API keys"}</h2>
      <p className="text-sm leading-7 text-muted-foreground">{fa ? "برای مدیریت کلیدها و وضعیت مهمان، برند را در اطلاعات مغز برند انتخاب کنید و تب کلیدهای API برند را باز کنید." : "Choose a brand in Brand Brain Information, then open its Brand API keys tab to manage keys and guest status."}</p>
      <Button asChild variant="outline"><Link href="/admin/brand-brain-information">{fa ? "اطلاعات مغز برند" : "Brand Brain Information"}</Link></Button>
    </section>
  </main>;
}
