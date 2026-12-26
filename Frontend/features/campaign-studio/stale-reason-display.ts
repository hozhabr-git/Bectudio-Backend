const strategySectionReasonValues = new Set([
  "A selected Creative Direction dependency changed.",
  "An Approved Direction dependency changed.",
  "Creative Direction human readiness was invalidated.",
  "Superseded by a new human readiness confirmation.",
  "Superseded by a new Approved Direction confirmation.",
]);

const strategyBrainReasonValues = new Set([
  "The applicable Campaign Brain build changed.",
  "A Campaign Brain input dependency changed.",
  "A current Campaign document dependency changed.",
]);

const strategyRuleReasonValues = new Set([
  "The Creative Foundation rule dependency changed.",
]);

export type StrategyStaleReasonKind =
  | "SECTION"
  | "CAMPAIGN_BRAIN"
  | "RULE"
  | "UNKNOWN";

export function classifyStrategyStaleReason(
  value: string | null,
): StrategyStaleReasonKind {
  if (!value) return "UNKNOWN";
  if (strategySectionReasonValues.has(value)) return "SECTION";
  if (strategyBrainReasonValues.has(value)) return "CAMPAIGN_BRAIN";
  if (strategyRuleReasonValues.has(value)) return "RULE";
  return "UNKNOWN";
}

export const visualStaleReasonLabels = {
  FOUNDATION_SNAPSHOT_STALE: "The Approved Strategy changed",
  ART_DIRECTION_STALE: "Visual Language changed",
  ART_DIRECTION_CHANGED: "Visual Language changed",
  SELECTED_KEY_VISUAL_STALE: "A selected Key Visual changed",
  SELECTED_KEY_VISUAL_SET_CHANGED: "The selected Key Visuals changed",
} as const;

export function isMappedVisualStaleReason(
  value: string | null,
): value is keyof typeof visualStaleReasonLabels {
  return Boolean(value && value in visualStaleReasonLabels);
}

export function formatStaleDate(value: string | null) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;

  return new Intl.DateTimeFormat("en-US", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  }).format(date);
}

export function formatVisualStaleReason(
  reason: string | null,
  staleAt: string | null,
) {
  if (!isMappedVisualStaleReason(reason)) return null;
  const date = formatStaleDate(staleAt);
  return `${visualStaleReasonLabels[reason]}${date ? ` on ${date}` : ""}`;
}
