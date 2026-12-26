"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import {
  Building2Icon,
  CpuIcon,
  FileTextIcon,
  KeyRoundIcon,
  LayoutDashboardIcon,
  LogOutIcon,
  MailOpenIcon,
  ScrollTextIcon,
  ShieldCheckIcon,
  SparklesIcon,
  UsersIcon,
} from "lucide-react";

import { SignOutForm } from "@/features/auth/components/SignOutForm";
import { cn } from "@/lib/utils";

const PRIMARY = [
  { href: "/admin", label: "Overview", icon: LayoutDashboardIcon },
  { href: "/admin/brands", label: "Add brand", icon: Building2Icon },
  { href: "/admin/members", label: "Add member", icon: UsersIcon },
  { href: "/admin/brain-canvas", label: "Brain and canvas builder", icon: CpuIcon },
  { href: "/admin/skill-lines", label: "VIP skills", icon: SparklesIcon },
  { href: "/admin/activity", label: "Activity log", icon: ScrollTextIcon },
  { href: "/admin/activity?area=login", label: "Audit login", icon: ShieldCheckIcon },
];

const CURRENT = [
  { href: "/admin/access-keys", label: "Access keys" },
  { href: "/admin/entitlements", label: "Plan grants" },
  { href: "/admin/plans", label: "Pricing plans" },
  { href: "/admin/agent-access", label: "Agent access" },
  { href: "/admin/demo-requests", label: "Demo requests" },
  { href: "/admin/questionnaire-builder", label: "Questionnaire builder" },
  { href: "/admin/modules", label: "Modules" },
  { href: "/admin/campaign-studio", label: "Campaign studio" },
  { href: "/admin/stakeholder-interviews", label: "Stakeholder interviews" },
  { href: "/admin/futures-research", label: "Futures research" },
  { href: "/admin/city-model", label: "City model" },
  { href: "/admin/aesthetics", label: "Aesthetics" },
  { href: "/admin/change-requests", label: "Change requests" },
  { href: "/admin/brain-build", label: "Brain build" },
  { href: "/admin/documents", label: "Brain knowledge" },
  { href: "/admin/submissions", label: "Questionnaire submissions" },
  { href: "/admin/agent-instructions", label: "Brand prompts" },
  { href: "/admin/ai-studio", label: "AI studio" },
  { href: "/admin/brand-icons", label: "Brand image assets" },
  { href: "/admin/audit", label: "Audit logs" },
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

  return (
    <aside className="flex w-64 shrink-0 flex-col border-r border-border bg-background">
      <div className="border-b border-border px-4 py-4">
        <p className="font-mono text-xs uppercase tracking-[0.2em] text-muted-foreground">Admin</p>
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
                <span>{item.label}</span>
              </Link>
            );
          })}
        </div>
        <div>
          <p className="px-2.5 pb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
            Current features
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
                  {item.label}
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
            Sign out
          </button>
        </SignOutForm>
      </div>
    </aside>
  );
}
