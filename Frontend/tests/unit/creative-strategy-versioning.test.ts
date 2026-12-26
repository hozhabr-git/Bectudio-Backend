import { describe, expect, it } from "vitest";

import { deriveCreativeStrategyPendingChange } from "@/features/campaign-studio/creative-ideation/strategy-versioning";

const hash = (character: string) => character.repeat(64);

function candidate() {
  return {
    sectionKey: "BIG_IDEA" as const,
    approvedDirection: {
      id: "direction-current",
      title: "A durable idea",
      content: "Make the product feel unmistakably human.",
      contentHash: hash("a"),
    },
    readiness: {
      brainBuildId: "brain-7",
      ruleVersion: "foundation-v1",
      ruleContentHash: hash("b"),
    },
    snapshotItem: {
      directionId: "direction-v1",
      title: "A durable idea",
      content: "Make the product feel unmistakably human.",
      contentHash: hash("a"),
    },
    snapshotPins: {
      brainBuildId: "brain-7",
      ruleVersion: "foundation-v1",
      ruleContentHash: hash("b"),
    },
    currentBrainBuildNumber: 7,
  };
}

describe("derived Creative Strategy version changes", () => {
  it("does not store a change when content and the complete pin set match", () => {
    expect(deriveCreativeStrategyPendingChange(candidate())).toBeNull();
  });

  it("makes a pin-only Campaign Brain rebuild publishable", () => {
    const input = candidate();
    input.readiness.brainBuildId = "brain-8";
    input.currentBrainBuildNumber = 8;

    expect(deriveCreativeStrategyPendingChange(input)).toMatchObject({
      contentChanged: false,
      pinChanges: {
        brainBuild: true,
        ruleVersion: false,
        ruleContent: false,
      },
      currentPins: { brainBuildId: "brain-8", brainBuildNumber: 8 },
    });
  });

  it("detects rule content changes even when the rule label is unchanged", () => {
    const input = candidate();
    input.readiness.ruleContentHash = hash("c");

    expect(deriveCreativeStrategyPendingChange(input)).toMatchObject({
      contentChanged: false,
      pinChanges: {
        brainBuild: false,
        ruleVersion: false,
        ruleContent: true,
      },
    });
  });
});
