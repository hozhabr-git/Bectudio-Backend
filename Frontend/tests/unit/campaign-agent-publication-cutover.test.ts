import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

function source(path: string) {
  return readFileSync(join(process.cwd(), path), "utf8");
}

describe("Campaign Studio evaluated-candidate cutover", () => {
  it("fails closed in legacy whole-evaluation and direct-publication actions", () => {
    const actions = source("features/campaign-studio/creative-ideation/actions.ts");
    const foundation = source("features/campaign-studio/creative-ideation/foundation-actions.ts");
    const updates = source("features/campaign-studio/creative-ideation/strategy-update-actions.ts");

    expect(actions).toContain("if (input.sectionKey === null)");
    expect(actions).toContain("immutable six-section Candidate");
    expect(foundation).not.toContain('.rpc("finalize_campaign_creative_foundation_atomic"');
    expect(foundation).not.toContain('.rpc("create_campaign_creative_foundation_snapshot_atomic"');
    expect(updates).not.toContain('.rpc("publish_campaign_creative_strategy_change_set_atomic"');
  });

  it("loads every image-generator prompt from the Admin control plane", () => {
    const keyVisual = source("features/campaign-studio/visual-development/key-visual-concepts.ts");
    const moodboard = source("features/campaign-studio/visual-development/key-visual-moodboard.ts");
    const images = source("features/campaign-studio/proposal-builder/image-generator.ts");
    const registry = source("features/campaign-studio/agent-system-prompts.ts");

    for (const [file, key] of [
      [keyVisual, "VISUAL_DEVELOPMENT_KEY_VISUAL_GENERATOR"],
      [moodboard, "VISUAL_DEVELOPMENT_MOODBOARD_GENERATOR"],
      [images, "CREATIVE_DEVELOPMENT_ASSET_IMAGE_GENERATOR"],
      [images, "CREATIVE_DEVELOPMENT_SLIDE_IMAGE_GENERATOR"],
    ] as const) {
      expect(file).toMatch(
        new RegExp(`resolveCampaignStudioAgentPrompt\\(\\s*"${key}"`),
      );
      expect(registry).toContain(`"${key}"`);
    }
  });

  it("keeps slide copy primary and the Moodboard style-only", () => {
    const workflow = source("features/campaign-studio/proposal-builder/presentation-workflow.ts");
    expect(workflow).toContain("Slide meaning: ${input.slideText}");
    expect(workflow).toContain("Moodboard image as STYLE DNA only");
    expect(workflow).toContain("Do not copy the Moodboard's subject, scene or composition");
  });
});
