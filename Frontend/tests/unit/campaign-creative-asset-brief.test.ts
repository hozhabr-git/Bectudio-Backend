import { describe, expect, it } from "vitest";

import { deriveAssetBrief } from "@/features/campaign-studio/proposal-builder/asset-brief";
import type { CreativeAssetType } from "@/features/campaign-studio/proposal-builder/creative-asset-catalog";
import type { Evaluator6KnowledgeScope } from "@/features/campaign-studio/proposal-builder/evaluator-6-scope";

const assetType: CreativeAssetType = {
  key: "COPYWRITING",
  label: "Copywriting",
  kind: "TEXT",
  guidance: "Write the campaign copy for this touchpoint.",
  defaultTouchpoint: "SOCIAL",
  sortOrder: 1,
  aspectRatio: "auto",
};

function scope(): Evaluator6KnowledgeScope {
  return {
    foundation: {
      sections: [
        { key: "MESSAGING_HIERARCHY", content: "Move differently, every day." },
        { key: "CREATIVE_TERRITORIES", content: "Urban commuters aged 25-40." },
      ],
    },
    artDirection: { content: { dont: ["No stock photography.", 42] } },
  } as unknown as Evaluator6KnowledgeScope;
}

describe("deriveAssetBrief", () => {
  it("derives every field from approved Campaign Knowledge", () => {
    const brief = deriveAssetBrief(scope(), assetType);

    expect(brief.intended_message).toBe("Move differently, every day.");
    expect(brief.touchpoint).toBe("SOCIAL");
    expect(brief.audience).toBe("Urban commuters aged 25-40.");
    expect(brief.constraints).toEqual(["No stock photography."]);
  });

  it("falls back to the Asset type label when there is no content", () => {
    expect(deriveAssetBrief(scope(), assetType).title).toBe("Copywriting");
    expect(deriveAssetBrief(scope(), assetType, { content: "   " }).title).toBe(
      "Copywriting",
    );
  });

  it("titles a written Asset after its first meaningful line", () => {
    const brief = deriveAssetBrief(scope(), assetType, {
      content: "\n\n## **Move Differently**\n\nBody copy follows here.",
    });

    expect(brief.title).toBe("Move Differently");
  });

  it("strips list markers so a bulleted Asset is still recognisable", () => {
    const brief = deriveAssetBrief(scope(), assetType, {
      content: "- Headline: the city is yours\n- Second line",
    });

    expect(brief.title).toBe("Headline: the city is yours");
  });

  it("truncates a long opening line so the saved-Assets rail stays readable", () => {
    const brief = deriveAssetBrief(scope(), assetType, {
      content: "x".repeat(200),
    });

    expect(brief.title).toHaveLength(72);
    expect(brief.title.endsWith("…")).toBe(true);
  });

  it("gives two Assets of the same type distinct titles", () => {
    const first = deriveAssetBrief(scope(), assetType, {
      content: "Launch post for the city campaign",
    });
    const second = deriveAssetBrief(scope(), assetType, {
      content: "Retention email for lapsed riders",
    });

    expect(first.title).not.toBe(second.title);
  });
});
