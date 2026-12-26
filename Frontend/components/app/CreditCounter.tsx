"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

import { AI_BUDGET_REFRESH_EVENT } from "@/features/openrouter/client-events";
import {
  budgetUsedPercent,
  formatUsdFromCents,
} from "@/features/openrouter/format";
import { ROUTES } from "@/lib/routes";

type AiBudget = {
  monthlyBudgetCents: number | null;
  spentCents: number;
  reservedCents: number;
  remainingCents: number | null;
};

type CreditCounterProps = {
  credits: number;
  aiBudget?: AiBudget | null;
};

export function CreditCounter({ credits, aiBudget }: CreditCounterProps) {
  const [liveBudget, setLiveBudget] = useState(aiBudget);

  useEffect(() => {
    const refresh = async () => {
      try {
        const response = await fetch("/api/usage/summary", {
          cache: "no-store",
        });
        if (!response.ok) return;

        const payload = (await response.json()) as { aiBudget?: AiBudget };
        if (payload.aiBudget) setLiveBudget(payload.aiBudget);
      } catch {
        // The server-rendered value remains visible if a background refresh fails.
      }
    };

    window.addEventListener(AI_BUDGET_REFRESH_EVENT, refresh);
    return () => window.removeEventListener(AI_BUDGET_REFRESH_EVENT, refresh);
  }, []);

  if (liveBudget) {
    const usedPercent = budgetUsedPercent(liveBudget);

    return (
      <Link
        className="block px-2.5 pb-2.5 transition-colors hover:bg-muted/50"
        href={ROUTES.usage}
      >
        <div className="flex items-center justify-between pt-2.5">
          <span className="text-sm font-medium text-foreground">AI Budget</span>
          {liveBudget.remainingCents !== null ? (
            <span className="text-sm text-muted-foreground">
              {formatUsdFromCents(liveBudget.remainingCents)} left
            </span>
          ) : null}
        </div>
        <div className="mt-1 flex items-center justify-between text-xs text-muted-foreground">
          <span>
            {formatUsdFromCents(liveBudget.spentCents, { precise: true })} used
          </span>
          <span>View usage</span>
        </div>
        {usedPercent !== null ? (
          <div className="mt-2 h-1 overflow-hidden rounded-full bg-muted">
            <div
              className="h-full rounded-full bg-primary/60 transition-[width]"
              style={{ width: `${usedPercent}%` }}
            />
          </div>
        ) : null}
      </Link>
    );
  }

  return (
    <div className="flex items-center justify-between px-2.5 py-2.5">
      <span className="text-sm font-medium text-foreground">Credits</span>
      <span className="text-sm text-muted-foreground">
        {credits.toLocaleString()}
      </span>
    </div>
  );
}
