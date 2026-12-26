import type { CampaignPilotWorkspaceData } from "@/features/admin/campaign-studio/types";

export function isCreativeIdeationTestBypassEnabled() {
  return (
    process.env.NODE_ENV !== "production" &&
    process.env.CREATIVE_IDEATION_TEST_BYPASS_APPROVALS?.trim().toLowerCase() ===
      "true"
  );
}

export function creativeIdeationGate(
  workspace: CampaignPilotWorkspaceData,
  hasApplicableBrainBuild = workspace.brainBuild?.status === "READY",
) {
  const missingDocumentTitles = hasApplicableBrainBuild
    ? []
    : workspace.documents
        .filter((document) =>
          !document.currentVersion ||
          (document.approvalRequired && document.currentVersion.reviewStatus !== "APPROVED"),
        )
        .map((document) => document.title);
  const testBypassActive = isCreativeIdeationTestBypassEnabled();

  return {
    unlocked: hasApplicableBrainBuild || testBypassActive,
    testBypassActive,
    missingDocumentTitles,
  };
}
