import "server-only";

export type VisualRuleAgentKind = "BRAINSTORMER" | "EVALUATOR";

export function visualAgentVectorStoreIds(
  kind: VisualRuleAgentKind,
  campaignVectorStoreId: string,
) {
  const ruleVectorStoreId = process.env[
    kind === "BRAINSTORMER"
      ? "OPENAI_VISUAL_BRAINSTORM_RULES_VECTOR_STORE_ID"
      : "OPENAI_VISUAL_EVALUATOR_RULES_VECTOR_STORE_ID"
  ]?.trim();
  const campaign = campaignVectorStoreId.trim();
  if (!campaign || !ruleVectorStoreId || campaign === ruleVectorStoreId)
    throw new Error("Campaign Knowledge and the dedicated Visual Development rules are both required.");
  return [campaign, ruleVectorStoreId] as [string, string];
}
