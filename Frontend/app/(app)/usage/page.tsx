import type { Metadata } from "next";
import { redirect } from "next/navigation";
import {
  ImageIcon,
  MessageSquareTextIcon,
  TimerIcon,
} from "lucide-react";

import { PageShell } from "@/components/ds/PageShell";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { getBrandAccessSummaryForProfile } from "@/features/access/queries";
import { requireUserProfile } from "@/features/auth/queries";
import {
  budgetUsedPercent,
  formatUsdFromCents,
} from "@/features/openrouter/format";
import {
  getBrandAiBudgetSummary,
  getRecentMonthUsageRows,
  type UsageKind,
} from "@/features/openrouter/usage";
import { ROUTES } from "@/lib/routes";

export const metadata: Metadata = {
  title: "Usage & Budget",
};

export const dynamic = "force-dynamic";

const kindLabel: Record<UsageKind, string> = {
  TEXT: "Text",
  IMAGE: "Image",
  EMBEDDING: "Embedding",
};

function formatUsageDate(value: string) {
  return new Intl.DateTimeFormat("en", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

export default async function UsagePage() {
  const { profile } = await requireUserProfile(ROUTES.usage);
  const access = await getBrandAccessSummaryForProfile(profile.id);

  if (access.status !== "ACTIVE_ACCESS" || !access.brandId) {
    redirect(ROUTES.home);
  }

  const [summary, recentRows] = await Promise.all([
    getBrandAiBudgetSummary(access.brandId),
    getRecentMonthUsageRows(access.brandId, 50),
  ]);
  const visibleRecentRows = recentRows.filter((row) => row.kind !== "EMBEDDING");
  const usedPercent = budgetUsedPercent(summary);
  const breakdown = [
    {
      label: "Text",
      description: `${summary.textRequests.toLocaleString()} requests`,
      cost: summary.textCostCents,
      icon: MessageSquareTextIcon,
    },
    {
      label: "Images",
      description: `${summary.imageRequests.toLocaleString()} generations`,
      cost: summary.imageCostCents,
      icon: ImageIcon,
    },
  ];

  return (
    <PageShell
      eyebrow="AI operations"
      maxWidth="6xl"
      subtitle={`Track ${access.brandName}'s monthly AI consumption. Completed generations are charged at their final measured usage.`}
      title="Usage & Budget"
    >
      <Card className="overflow-hidden">
        <CardHeader className="border-b border-border bg-muted/25">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <CardTitle>Monthly budget</CardTitle>
              <CardDescription className="mt-1">
                Resets at the beginning of each UTC month. Your platform admin
                controls this limit.
              </CardDescription>
            </div>
            <Badge variant={summary.monthlyBudgetCents === null ? "secondary" : "outline"}>
              {summary.monthlyBudgetCents === null ? "Unlimited" : "Monthly cap"}
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-5 pt-6">
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <p className="text-xs uppercase tracking-[0.14em] text-muted-foreground">
                Used this month
              </p>
              <p className="mt-2 font-mono text-3xl font-semibold">
                {formatUsdFromCents(summary.spentCents, { precise: true })}
              </p>
            </div>
            <div>
              <p className="text-xs uppercase tracking-[0.14em] text-muted-foreground">
                Remaining
              </p>
              <p className="mt-2 font-mono text-3xl font-semibold">
                {summary.remainingCents === null
                  ? "Unlimited"
                  : formatUsdFromCents(summary.remainingCents)}
              </p>
            </div>
            <div>
              <p className="text-xs uppercase tracking-[0.14em] text-muted-foreground">
                Processing reserve
              </p>
              <p className="mt-2 font-mono text-3xl font-semibold">
                {formatUsdFromCents(summary.reservedCents)}
              </p>
            </div>
          </div>

          {usedPercent !== null ? (
            <div className="space-y-2">
              <div className="flex justify-between text-xs text-muted-foreground">
                <span>{usedPercent.toFixed(1)}% committed</span>
                <span>
                  {formatUsdFromCents(summary.monthlyBudgetCents ?? 0)} total
                </span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-muted">
                <div
                  aria-label={`${usedPercent.toFixed(1)} percent of budget committed`}
                  className="h-full rounded-full bg-primary transition-[width]"
                  role="progressbar"
                  style={{ width: `${usedPercent}%` }}
                />
              </div>
            </div>
          ) : null}

          {summary.reservedCents > 0 ? (
            <div className="flex items-start gap-2 rounded-lg border border-border bg-muted/30 p-3 text-sm text-muted-foreground">
              <TimerIcon className="mt-0.5 size-4 shrink-0" />
              A temporary reserve protects the budget while a generation is
              running. It is replaced by the exact measured charge as soon as
              the result finishes.
            </div>
          ) : null}
        </CardContent>
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        {breakdown.map((item) => (
          <Card key={item.label}>
            <CardContent className="flex items-center gap-4 pt-6">
              <span className="flex size-10 items-center justify-center rounded-lg bg-muted">
                <item.icon className="size-5" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="font-medium">{item.label}</p>
                <p className="text-xs text-muted-foreground">{item.description}</p>
              </div>
              <p className="font-mono text-sm font-medium">
                {formatUsdFromCents(item.cost, { precise: true })}
              </p>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Recent usage</CardTitle>
          <CardDescription>
            The latest settled text and image charges for this month.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {visibleRecentRows.length === 0 ? (
            <p className="rounded-lg border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
              No AI usage has been recorded this month.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-border text-xs uppercase tracking-wide text-muted-foreground">
                  <tr>
                    <th className="px-3 py-3 font-medium">Type</th>
                    <th className="px-3 py-3 font-medium">Model</th>
                    <th className="px-3 py-3 font-medium">Usage</th>
                    <th className="px-3 py-3 font-medium">Date</th>
                    <th className="px-3 py-3 text-right font-medium">Cost</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {visibleRecentRows.map((row) => (
                    <tr key={row.id}>
                      <td className="px-3 py-3">
                        <Badge variant="outline">{kindLabel[row.kind]}</Badge>
                      </td>
                      <td className="px-3 py-3 font-mono text-xs">{row.model}</td>
                      <td className="px-3 py-3 text-muted-foreground">
                        {row.kind === "IMAGE"
                          ? `${row.imageCount ?? 0} image`
                          : `${(row.promptTokens ?? 0).toLocaleString()} in / ${(row.completionTokens ?? 0).toLocaleString()} out`}
                      </td>
                      <td className="px-3 py-3 text-muted-foreground">
                        {formatUsageDate(row.createdAt)}
                      </td>
                      <td className="px-3 py-3 text-right font-mono">
                        {formatUsdFromCents(row.costCents, { precise: true })}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </PageShell>
  );
}
