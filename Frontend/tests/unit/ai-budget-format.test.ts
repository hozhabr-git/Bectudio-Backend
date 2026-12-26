import { describe, expect, it } from "vitest";

import {
  budgetUsedPercent,
  formatUsdFromCents,
} from "@/features/openrouter/format";

describe("AI budget formatting", () => {
  it("keeps sub-cent text usage visible", () => {
    expect(formatUsdFromCents(0.0635, { precise: true })).toBe("$0.0006");
  });

  it("includes active reservations in committed budget", () => {
    expect(
      budgetUsedPercent({
        monthlyBudgetCents: 1000,
        spentCents: 200,
        reservedCents: 100,
      }),
    ).toBe(30);
  });
});
