export function formatUsdFromCents(
  cents: number,
  options: { precise?: boolean } = {},
): string {
  const safeCents = Number.isFinite(cents) ? Math.max(0, cents) : 0;
  const dollars = safeCents / 100;
  const digits = options.precise && dollars > 0 && dollars < 0.01 ? 4 : 2;
  return `$${dollars.toFixed(digits)}`;
}

export function budgetUsedPercent({
  monthlyBudgetCents,
  spentCents,
  reservedCents = 0,
}: {
  monthlyBudgetCents: number | null;
  spentCents: number;
  reservedCents?: number;
}): number | null {
  if (monthlyBudgetCents === null || monthlyBudgetCents <= 0) return null;
  return Math.min(
    100,
    Math.max(0, ((spentCents + reservedCents) / monthlyBudgetCents) * 100),
  );
}
