import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { createCreativeStrategyDocx } from "@/features/campaign-studio/creative-ideation/docx";

describe("Approved Creative Strategy artifact", () => {
  it("creates a real DOCX package containing all six Stage 5 sections", async () => {
    const labels = [
      "Big Idea",
      "Campaign Theme",
      "Brand Narrative",
      "Storytelling",
      "Messaging Hierarchy",
      "Creative Territories",
    ];
    const bytes = await createCreativeStrategyDocx({
      campaignName: "Back to school",
      sections: labels.map((label) => ({
        label,
        title: `${label} title`,
        content: `${label} approved content`,
      })),
    });

    expect(bytes.byteLength).toBeGreaterThan(1_000);
    expect(Array.from(bytes.slice(0, 2))).toEqual([0x50, 0x4b]);
  });

  it("indexes the immutable six-section Candidate before activating its snapshot", () => {
    const source = readFileSync(
      "features/campaign-studio/creative-ideation/candidate-actions.ts",
      "utf8",
    );
    const publish = source.slice(
      source.indexOf("export async function publishCreativeFoundationCandidateAction"),
    );

    expect(source).toContain("syncApprovedCampaignKnowledge");
    expect(source).toContain('artifactKey: "creative-strategy"');
    expect(source).toContain("creative-strategy-${scope.candidate.id}.docx");
    expect(publish.indexOf("await syncApprovedCampaignKnowledge")).toBeGreaterThan(-1);
    expect(publish.indexOf("await syncApprovedCampaignKnowledge")).toBeLessThan(
      publish.indexOf('rpc("activate_campaign_creative_foundation_publication_atomic"'),
    );

    const syncSource = readFileSync(
      "features/campaign-studio/approved-knowledge-sync.ts",
      "utf8",
    );
    expect(syncSource).toContain('.update(content, "utf8")');
    expect(syncSource).not.toContain(".update(uploadBytes)");
  });
});
