export type CampaignBrainSourceSnapshot = {
  documentVersionId: string;
  inputFileId: string;
  inputDocumentType: string;
  versionFileId: string | null;
  documentCampaignId: string | null;
  documentType: string | null;
};

/**
 * Defensive runtime counterpart to the database trigger. It intentionally
 * exposes no identifiers because its error can reach a user-facing workflow.
 */
export function assertCampaignBrainSourceIsolation(
  campaignId: string,
  sources: CampaignBrainSourceSnapshot[],
) {
  const valid = sources.every(
    (source) =>
      source.documentCampaignId === campaignId &&
      source.versionFileId === source.inputFileId &&
      source.documentType === source.inputDocumentType,
  );
  if (!valid) {
    throw new Error(
      "Campaign Brain could not be created because one or more source documents do not belong to this Campaign.",
    );
  }
}
