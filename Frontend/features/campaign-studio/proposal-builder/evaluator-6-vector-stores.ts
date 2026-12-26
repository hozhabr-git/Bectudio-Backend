import "server-only";

export type Evaluator6VectorStores = {
  campaignVectorStoreId: string;
  ruleVectorStoreId: string;
  vectorStoreIds: [string, string];
};

export function resolveEvaluator6VectorStores(
  campaignVectorStoreId: string,
): Evaluator6VectorStores | null {
  const campaign = campaignVectorStoreId.trim();
  const rules =
    process.env.OPENAI_PROPOSAL_EVALUATOR_RULES_VECTOR_STORE_ID?.trim() ?? "";
  if (!campaign || !rules || campaign === rules) return null;
  return {
    campaignVectorStoreId: campaign,
    ruleVectorStoreId: rules,
    vectorStoreIds: [campaign, rules],
  };
}
