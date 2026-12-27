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
import { getI18n } from "@/lib/i18n/get-locale";
import { ROUTES } from "@/lib/routes";

export const metadata: Metadata = {
  title: "Usage & Budget",
};

export const dynamic = "force-dynamic";

function formatUsageDate(value: string, locale: string) {
  return new Intl.DateTimeFormat(locale === "fa" ? "fa-IR" : "en", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

export default async function UsagePage() {
  const { profile } = await requireUserProfile(ROUTES.usage);
  const { locale, t } = await getI18n();
  const access = await getBrandAccessSummaryForProfile(profile.id);
  const kindLabel: Record<UsageKind, string> = {
    TEXT: t("usage.text"),
    IMAGE: t("usage.image"),
    EMBEDDING: t("usage.embedding"),
  };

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
      label: t("usage.text"),
      description: t("usage.requests", { count: summary.textRequests.toLocaleString(locale === "fa" ? "fa-IR" : "en") }),
      cost: summary.textCostCents,
      icon: MessageSquareTextIcon,
    },
    {
      label: t("usage.images"),
      description: t("usage.generations", { count: summary.imageRequests.toLocaleString(locale === "fa" ? "fa-IR" : "en") }),
      cost: summary.imageCostCents,
      icon: ImageIcon,
    },
  ];

  return (
    <PageShell
      eyebrow={t("usage.eyebrow")}
      maxWidth="6xl"
      subtitle={t("usage.subtitle", { brand: access.brandName ?? "" })}
      title={t("usage.title")}
    >
      <Card className="overflow-hidden">
        <CardHeader className="border-b border-border bg-muted/25">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <CardTitle>{t("usage.monthlyBudget")}</CardTitle>
              <CardDescription className="mt-1">
                {t("usage.resets")}
              </CardDescription>
            </div>
            <Badge variant={summary.monthlyBudgetCents === null ? "secondary" : "outline"}>
              {summary.monthlyBudgetCents === null ? t("usage.unlimited") : t("usage.monthlyCap")}
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-5 pt-6">
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <p className="text-xs uppercase tracking-[0.14em] text-muted-foreground">
                {t("usage.used")}
              </p>
              <p className="mt-2 font-mono text-3xl font-semibold">
                {formatUsdFromCents(summary.spentCents, { precise: true })}
              </p>
            </div>
            <div>
              <p className="text-xs uppercase tracking-[0.14em] text-muted-foreground">
                {t("usage.remaining")}
              </p>
              <p className="mt-2 font-mono text-3xl font-semibold">
                {summary.remainingCents === null
                  ? t("usage.unlimited")
                  : formatUsdFromCents(summary.remainingCents)}
              </p>
            </div>
            <div>
              <p className="text-xs uppercase tracking-[0.14em] text-muted-foreground">
                {t("usage.reserve")}
              </p>
              <p className="mt-2 font-mono text-3xl font-semibold">
                {formatUsdFromCents(summary.reservedCents)}
              </p>
            </div>
          </div>

          {usedPercent !== null ? (
            <div className="space-y-2">
              <div className="flex justify-between text-xs text-muted-foreground">
                <span>{t("usage.committed", { percent: usedPercent.toFixed(1) })}</span>
                <span>
                  {t("usage.total", { amount: formatUsdFromCents(summary.monthlyBudgetCents ?? 0) })}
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
              {t("usage.reserveHint")}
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
          <CardTitle>{t("usage.recent")}</CardTitle>
          <CardDescription>
            {t("usage.recentLead")}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {visibleRecentRows.length === 0 ? (
            <p className="rounded-lg border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
              {t("usage.empty")}
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-start text-sm">
                <thead className="border-b border-border text-xs uppercase tracking-wide text-muted-foreground">
                  <tr>
                    <th className="px-3 py-3 font-medium">{t("usage.type")}</th>
                    <th className="px-3 py-3 font-medium">{t("usage.model")}</th>
                    <th className="px-3 py-3 font-medium">{t("usage.usage")}</th>
                    <th className="px-3 py-3 font-medium">{t("usage.date")}</th>
                    <th className="px-3 py-3 text-end font-medium">{t("usage.cost")}</th>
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
                          ? t("usage.imageCount", { count: row.imageCount ?? 0 })
                          : t("usage.tokens", {
                              input: (row.promptTokens ?? 0).toLocaleString(locale === "fa" ? "fa-IR" : "en"),
                              output: (row.completionTokens ?? 0).toLocaleString(locale === "fa" ? "fa-IR" : "en"),
                            })}
                      </td>
                      <td className="px-3 py-3 text-muted-foreground">
                        {formatUsageDate(row.createdAt, locale)}
                      </td>
                      <td className="px-3 py-3 text-end font-mono">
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
