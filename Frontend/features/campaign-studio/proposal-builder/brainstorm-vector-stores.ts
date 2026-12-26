import "server-only";

export function resolveProposalBrainstormVectorStores(campaignVectorStoreId: string) {
  const campaign = campaignVectorStoreId.trim();
  const rules = process.env.OPENAI_PROPOSAL_BRAINSTORM_RULES_VECTOR_STORE_ID?.trim() ?? "";
  if (!campaign || !rules || campaign === rules) return null;
  return { campaignVectorStoreId: campaign, ruleVectorStoreId: rules, vectorStoreIds: [campaign, rules] as [string, string] };
}
