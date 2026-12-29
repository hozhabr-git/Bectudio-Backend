import { BrandStudioManager } from "@/features/admin/agent-access/BrandStudioManager";
import { getAdminRequestLocale } from "@/lib/i18n/get-locale";
import type { Metadata } from "next";
import Link from "next/link";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { setUserAgentAccessAction } from "@/features/admin/agent-access/actions";
import { getAdminAgentAccessWorkspace } from "@/features/admin/agent-access/queries";
import { requirePlatformOwner } from "@/features/auth/queries";

export const metadata: Metadata = {
  title: "Brand studios & access",
};

export const dynamic = "force-dynamic";

function memberLabel(fullName: string | null, email: string) {
  return fullName?.trim() || email;
}

export default async function AdminAgentAccessPage({
  searchParams,
}: {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requirePlatformOwner("/admin/agent-access");
  const fa = (await getAdminRequestLocale()) === "fa";
  const resolved = (await searchParams) ?? {};
  const brandIdParam = resolved.brandId;
  const selectedBrandId =
    typeof brandIdParam === "string" ? brandIdParam : undefined;
  let workspace;
  try {
    workspace = await getAdminAgentAccessWorkspace(selectedBrandId);
  } catch (reason) {
    return <main className="ds-page-gutter py-10"><h1 className="mb-6 text-3xl font-semibold">{fa ? "استودیوها و دسترسی اعضا" : "Studios & member access"}</h1>
      <Alert variant="destructive"><AlertTitle>{fa ? "بارگذاری تنظیمات انجام نشد" : "Could not load studio access"}</AlertTitle>
        <AlertDescription>{reason instanceof Error ? reason.message : "Please try again."}</AlertDescription></Alert>
      <Button asChild variant="outline" className="mt-4"><Link href="/admin/agent-access" prefetch={false}>{fa ? "تلاش دوباره" : "Try again"}</Link></Button>
    </main>;
  }

  return (
    <main dir={fa ? "rtl" : "ltr"} className="ds-page-gutter min-h-svh bg-background py-10 text-foreground">
      <section className="mx-auto w-full max-w-7xl space-y-6">
        <div>
          <p className="font-mono text-sm uppercase tracking-[0.2em] text-muted-foreground">
            {fa ? "مدیریت برند" : "Brand management"}
          </p>
          <h1 className="mt-3 text-3xl font-semibold tracking-normal">
            {fa ? "استودیوها و دسترسی اعضا" : "Studios & member access"}
          </h1>
          <p className="mt-2 max-w-3xl text-sm text-muted-foreground">
            {fa ? "برند را انتخاب کنید؛ نمایش استودیوها و اسکیل‌ها و دسترسی هر عضو را از همین‌جا مدیریت کنید." : "Choose a brand to manage its studios, assigned skills, and member access."}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {workspace.brands.length === 0 ? (
            <p className="text-sm text-muted-foreground">No brands found.</p>
          ) : (
            workspace.brands.map((brand) => {
              const isActive = workspace.selectedBrand?.id === brand.id;
              return (
                <Button
                  asChild
                  key={brand.id}
                  size="sm"
                  variant={isActive ? "default" : "outline"}
                >
                  <Link href={`/admin/agent-access?brandId=${brand.id}`} prefetch={false}>
                    {brand.name}
                  </Link>
                </Button>
              );
            })
          )}
        </div>

        {workspace.selectedBrand && workspace.supportsStudioVisibility && <BrandStudioManager key={`${workspace.selectedBrand.id}:${JSON.stringify(workspace.visibility)}`} brandId={workspace.selectedBrand.id} studios={workspace.studios} visibility={workspace.visibility} />}
        {workspace.selectedBrand && !workspace.supportsStudioVisibility && <Alert><AlertTitle>{fa ? "دسترسی اعضا" : "Member access"}</AlertTitle><AlertDescription>{fa ? "این برند از سامانه قدیمی استفاده می‌کند. کنترل نمایش استودیو برای برندهای متصل به سامانه جدید در دسترس است." : "This brand uses the legacy application. Studio visibility controls are available for brands connected to the current backend."}</AlertDescription></Alert>}
        {workspace.selectedBrand && <div><h2 className="text-xl font-semibold">{fa ? "دسترسی اعضا" : "Member access"}</h2><p className="mt-2 text-sm text-muted-foreground">{!workspace.defaultMemberAccess ? (fa ? "دسترسی هر عضو را برای این برند مدیریت کنید." : "Manage each member’s access for this brand.") : fa ? "دسترسی پیش‌فرض فعال است. غیرفعال‌سازی هر عضو فقط بر همان عضو اثر دارد؛ استودیوهای پنهان برای کل برند در دسترس نیستند." : "Access is enabled by default. Member restrictions apply individually; hidden studios remain unavailable to the whole brand."}</p></div>}
        {!workspace.selectedBrand ? (
          <p className="text-sm text-muted-foreground">
            Select a brand to manage per-user agent access.
          </p>
        ) : !workspace.supportsUserAgentOverrides ? (
          <Alert>
            <AlertTitle>Agent access is not available yet</AlertTitle>
            <AlertDescription>
              The brand agent access list could not be loaded from the API.
            </AlertDescription>
          </Alert>
        ) : workspace.members.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            This brand has no active members.
          </p>
        ) : workspace.agents.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No active catalog agents found.
          </p>
        ) : (
          <div className="overflow-x-auto rounded-xl border">
            <table className="min-w-full divide-y divide-border text-sm">
              <thead className="bg-muted/40">
                <tr>
                  <th className="px-3 py-2 text-start font-medium">{fa ? "کاربر" : "User"}</th>
                  <th className="px-3 py-2 text-start font-medium">{fa ? "نقش" : "Role"}</th>
                  {workspace.agents.map((agent) => (
                    <th className="px-3 py-2 text-start font-medium" key={agent.id}>
                      {agent.name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border bg-background">
                {workspace.members.map((member) => (
                  <tr key={member.userId}>
                    <td className="px-3 py-3 align-top">
                      <p className="font-medium">{memberLabel(member.fullName, member.email)}</p>
                      <p className="text-xs text-muted-foreground">{member.email}</p>
                    </td>
                    <td className="px-3 py-3 align-top">
                      <Badge variant="outline">{member.role}</Badge>
                    </td>
                    {workspace.agents.map((agent) => {
                      const key = `${member.userId}:${agent.id}`;
                      const isEnabled = workspace.overrides[key] ?? workspace.defaultMemberAccess;
                      return (
                        <td className="px-3 py-3 align-top" key={key}>
                          <form action={setUserAgentAccessAction} className="space-y-2">
                            <input name="brand_id" type="hidden" value={workspace.selectedBrand!.id} />
                            <input name="user_id" type="hidden" value={member.userId} />
                            <input name="agent_id" type="hidden" value={agent.id} />
                            <input name="agent_key" type="hidden" value={agent.key} />
                            <input
                              name="is_enabled"
                              type="hidden"
                              value={isEnabled ? "false" : "true"}
                            />
                            <Badge variant={isEnabled ? "secondary" : "destructive"}>
                              {isEnabled ? (fa ? "فعال" : "Active") : (fa ? "غیرفعال" : "Disabled")}
                            </Badge>
                            <Button
                              size="sm"
                              type="submit"
                              variant={isEnabled ? "outline" : "default"}
                            >
                              {isEnabled ? (fa ? "غیرفعال کردن" : "Disable") : (fa ? "فعال کردن" : "Enable")}
                            </Button>
                          </form>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
}
