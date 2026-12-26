"use client";

export const AI_BUDGET_REFRESH_EVENT = "bextudio:ai-budget-refresh";

export function notifyAiBudgetRefresh() {
  window.dispatchEvent(new Event(AI_BUDGET_REFRESH_EVENT));
}
