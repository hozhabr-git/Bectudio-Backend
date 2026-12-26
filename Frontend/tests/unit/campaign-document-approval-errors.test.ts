import { describe, expect, it } from "vitest";

import { campaignDocumentApprovalErrorMessage } from "@/features/campaign-studio/document-approval-service";

describe("Campaign document approval error messages", () => {
  it.each([
    "The current document version is required.",
    "Complete the three Campaign Reference Documents before approving Phase 02.",
    "Select at least one execution department before approving the Media Plan.",
    "Approved Media Plan execution departments are locked.",
  ])("preserves the known P0001 conflict: %s", (message) => {
    expect(campaignDocumentApprovalErrorMessage({ code: "P0001", message })).toBe(message);
  });

  it("preserves the known invalid execution department response", () => {
    const message = "The Media Plan contains an unavailable execution department.";
    expect(campaignDocumentApprovalErrorMessage({ code: "22023", message })).toBe(message);
  });

  it("does not expose unknown database errors", () => {
    expect(campaignDocumentApprovalErrorMessage({ code: "P0001", message: "internal detail" }))
      .toBe("We couldn’t approve this document. Try again.");
  });
});
