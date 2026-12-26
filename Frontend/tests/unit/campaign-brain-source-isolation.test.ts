import { describe, expect, it } from "vitest";

import { assertCampaignBrainSourceIsolation } from "@/features/campaign-studio/campaign-brain-source-isolation";

const campaignA = "campaign-a";

describe("Campaign Brain source isolation", () => {
  it("rejects a document version owned by another Campaign before build work starts", () => {
    expect(() => assertCampaignBrainSourceIsolation(campaignA, [{
      documentVersionId: "version-b",
      inputFileId: "file-b",
      inputDocumentType: "CLIENT_BRIEF",
      versionFileId: "file-b",
      documentCampaignId: "campaign-b",
      documentType: "CLIENT_BRIEF",
    }])).toThrow("one or more source documents do not belong to this Campaign");
  });

  it("rejects a mismatched file snapshot even when the document belongs to the Campaign", () => {
    expect(() => assertCampaignBrainSourceIsolation(campaignA, [{
      documentVersionId: "version-a",
      inputFileId: "wrong-file",
      inputDocumentType: "CLIENT_BRIEF",
      versionFileId: "file-a",
      documentCampaignId: campaignA,
      documentType: "CLIENT_BRIEF",
    }])).toThrow();
  });

  it("accepts a valid Campaign-local snapshot", () => {
    expect(() => assertCampaignBrainSourceIsolation(campaignA, [{
      documentVersionId: "version-a",
      inputFileId: "file-a",
      inputDocumentType: "CLIENT_BRIEF",
      versionFileId: "file-a",
      documentCampaignId: campaignA,
      documentType: "CLIENT_BRIEF",
    }])).not.toThrow();
  });
});
