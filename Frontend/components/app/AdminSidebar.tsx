"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import {
  Building2Icon,
  CpuIcon,
  FileTextIcon,
  LayoutDashboardIcon,
  LogOutIcon,
  ScrollTextIcon,
  SettingsIcon,
  ShieldCheckIcon,
  SparklesIcon,
  UsersIcon,
} from "lucide-react";

import { SignOutForm } from "@/features/auth/components/SignOutForm";
import { useI18n } from "@/lib/i18n/locale-provider";
import type { MessageKey } from "@/lib/i18n/messages";
import { cn } from "@/lib/utils";

const PRIMARY: Array<{ href: string; labelKey: MessageKey; icon: typeof LayoutDashboardIcon }> = [
  { href: "/admin", labelKey: "admin.overview", icon: LayoutDashboardIcon },
  { href: "/admin/brand-brain-information", labelKey: "admin.brandBrainInformation", icon: FileTextIcon },
  { href: "/admin/brands", labelKey: "admin.addBrand", icon: Building2Icon },
  { href: "/admin/members", labelKey: "admin.addMember", icon: UsersIcon },
  { href: "/admin/agent-access", labelKey: "admin.agentAccess", icon: ShieldCheckIcon },
  { href: "/admin/brain-canvas", labelKey: "admin.brainCanvas", icon: CpuIcon },
  { href: "/admin/skill-lines", labelKey: "admin.vipSkills", icon: SparklesIcon },
  { href: "/admin/activity", labelKey: "admin.activity", icon: ScrollTextIcon },
  { href: "/admin/activity?area=login", labelKey: "admin.auditLogin", icon: ShieldCheckIcon },
  { href: "/admin/settings", labelKey: "nav.settings", icon: SettingsIcon },
];

const CURRENT: Array<{ href: string; labelKey: MessageKey }> = [
  { href: "/admin/access-keys", labelKey: "admin.accessKeys" },
  { href: "/admin/entitlements", labelKey: "admin.planGrants" },
  { href: "/admin/plans", labelKey: "admin.plans" },
  { href: "/admin/demo-requests", labelKey: "admin.demoRequests" },
  { href: "/admin/questionnaire-builder", labelKey: "admin.questionnaireBuilder" },
  { href: "/admin/modules", labelKey: "admin.modules" },
  { href: "/admin/campaign-studio", labelKey: "admin.campaignStudio" },
  { href: "/admin/stakeholder-interviews", labelKey: "admin.stakeholder" },
  { href: "/admin/futures-research", labelKey: "admin.futures" },
  { href: "/admin/city-model", labelKey: "admin.cityModel" },
  { href: "/admin/aesthetics", labelKey: "admin.aesthetics" },
  { href: "/admin/change-requests", labelKey: "admin.changeRequests" },
  { href: "/admin/brain-build", labelKey: "admin.brainBuild" },
  { href: "/admin/documents", labelKey: "admin.documents" },
  { href: "/admin/submissions", labelKey: "admin.submissions" },
  { href: "/admin/agent-instructions", labelKey: "admin.prompts" },
  { href: "/admin/ai-studio", labelKey: "admin.aiStudio" },
  { href: "/admin/brand-icons", labelKey: "admin.brandIcons" },
  { href: "/admin/audit", labelKey: "admin.audit" },
];

function isActive(pathname: string, search: string, href: string) {
  const [path, query] = href.split("?");
  if (path === "/admin") return pathname === "/admin";
  if (query === "area=login") return pathname === "/admin/activity" && search.includes("area=login");
  if (path === "/admin/activity") return pathname === "/admin/activity" && !search.includes("area=login");
  return pathname === path || pathname.startsWith(`${path}/`);
}

export function AdminSidebar() {
  const pathname = usePathname();
  const search = useSearchParams().toString();
  const { t } = useI18n();

  return (
    <>
    <details className="border-b border-border bg-background p-3 md:hidden">
      <summary className="cursor-pointer rounded-xl px-3 py-2 text-sm font-semibold">Bextudio · {t("admin.admin")}</summary>
      <nav className="mt-3 grid max-h-[60vh] gap-1 overflow-y-auto" aria-label={t("admin.admin")}>
        {[...PRIMARY, ...CURRENT].map(item => <Link key={item.href} href={item.href} onClick={event => event.currentTarget.closest("details")?.removeAttribute("open")} className={cn("rounded-xl px-3 py-2 text-sm", isActive(pathname, search, item.href) ? "bg-muted font-semibold" : "text-muted-foreground")}>
          {t(item.labelKey)}
        </Link>)}
      </nav>
    </details>
    <aside className="hidden w-64 shrink-0 flex-col border-e border-border bg-background md:flex">
      <div className="border-b border-border px-4 py-4">
        <p className="font-mono text-xs uppercase tracking-[0.2em] text-muted-foreground">{t("admin.admin")}</p>
        <p className="mt-1 text-sm font-semibold">Bextudio</p>
      </div>
      <nav className="flex-1 space-y-6 overflow-y-auto px-3 py-4">
        <div className="space-y-1">
          {PRIMARY.map((item) => {
            const active = isActive(pathname, search, item.href);
            return (
              <Link
                className={cn(
                  "flex items-center gap-2 rounded-md px-2.5 py-2 text-sm",
                  active ? "bg-muted font-medium text-foreground" : "text-muted-foreground hover:bg-muted/70 hover:text-foreground",
                )}
                href={item.href}
                key={item.href}
              >
                <item.icon className="size-4 shrink-0" />
                <span>{t(item.labelKey)}</span>
              </Link>
            );
          })}
        </div>
        <div>
          <p className="px-2.5 pb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
            {t("admin.current")}
          </p>
          <div className="space-y-0.5">
            {CURRENT.map((item) => {
              const active = isActive(pathname, search, item.href);
              return (
                <Link
                  className={cn(
                    "block rounded-md px-2.5 py-1.5 text-sm",
                    active ? "bg-muted font-medium text-foreground" : "text-muted-foreground hover:bg-muted/70 hover:text-foreground",
                  )}
                  href={item.href}
                  key={item.href}
                >
                  {t(item.labelKey)}
                </Link>
              );
            })}
          </div>
        </div>
      </nav>
      <div className="border-t border-border p-3">
        <SignOutForm>
          <button
            className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-sm text-muted-foreground hover:bg-muted/70 hover:text-foreground"
            type="submit"
          >
            <LogOutIcon className="size-4" />
            {t("nav.signOut")}
          </button>
        </SignOutForm>
      </div>
    </aside>
    </>
  );
}
