import { afterEach, describe, expect, it, vi } from "vitest";

import { creativeIdeationGate } from "@/features/campaign-studio/creative-ideation/gate";
import type { CampaignPilotWorkspaceData } from "@/features/admin/campaign-studio/types";

function workspace(statuses: Array<"APPROVED" | "NOT_REQUIRED" | "DRAFT">, brainStatus: "READY" | "PENDING" | "STALE" | null = null) {
  return {
    documents: statuses.map((status, index) => ({
      id: `document-${index}`,
      type: "CLIENT_BRIEF",
      title: `Document ${index + 1}`,
      phase: 1,
      phaseLabel: "Phase",
      requirementLabel: "PDF",
      approvalRequired: true,
      hasCurrentVersion: true,
      currentVersion: { id: `version-${index}`, fileId: `file-${index}`, versionNumber: 1, reviewStatus: status },
    })),
    brainBuild: brainStatus ? { id: "build-1", buildNumber: 1, status: brainStatus, completedAt: null } : null,
  } as unknown as CampaignPilotWorkspaceData;
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("Creative Ideation approval gate", () => {
  it("unlocks only when a published Campaign Brain is ready", () => {
    const result = creativeIdeationGate(workspace(["NOT_REQUIRED", "NOT_REQUIRED", "NOT_REQUIRED", "DRAFT", "APPROVED"], "READY"));
    expect(result.unlocked).toBe(true);
    expect(result.missingDocumentTitles).toEqual([]);
  });

  it("allows an explicit local test bypass", () => {
    vi.stubEnv("NODE_ENV", "test");
    vi.stubEnv("CREATIVE_IDEATION_TEST_BYPASS_APPROVALS", "true");
    const result = creativeIdeationGate(workspace(["DRAFT"]));
    expect(result.unlocked).toBe(true);
    expect(result.testBypassActive).toBe(true);
  });

  it("never honors the bypass in production", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("CREATIVE_IDEATION_TEST_BYPASS_APPROVALS", "true");
    expect(creativeIdeationGate(workspace(["DRAFT"])).unlocked).toBe(false);
  });

  it("keeps Agents locked while a stale Brain is rebuilt", () => {
    const result = creativeIdeationGate(workspace(["APPROVED", "APPROVED", "APPROVED", "APPROVED", "APPROVED"], "STALE"));
    expect(result.unlocked).toBe(false);
    expect(result.missingDocumentTitles).toEqual([]);
  });
});
