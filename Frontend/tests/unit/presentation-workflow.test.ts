import { describe, expect, it } from "vitest";

import {
  buildSlideVisualPrompt,
  createPublicToken,
  executionTrackKeys,
  hashPublicToken,
  presentationTextDirection,
  presentationWorkflowStages,
} from "@/features/campaign-studio/proposal-builder/presentation-workflow";

describe("presentation workflow contract", () => {
  it("keeps the approved fourteen execution tracks in their fixed order", () => {
    expect(executionTrackKeys).toHaveLength(14);
    expect(executionTrackKeys).toEqual([
      "DIGITAL_MARKETING", "FILM_PRODUCTION", "STRATEGY", "GRAPHIC_ATELIER",
      "ENVIRONMENTAL_MEDIA", "EVENT_MANAGEMENT", "INTERIOR_DESIGN",
      "ADVERTISING_PHOTOGRAPHY", "VFX", "SOUND_MUSIC", "IN_PERSON_MEDIA",
      "SPORTS_SPONSORSHIP", "DIGITAL_PRINT", "THINK_TANK",
    ]);
  });

  it("uses the four client-facing workflow stages", () => {
    expect(presentationWorkflowStages.map((stage) => stage.label)).toEqual([
      "Execution Tracks", "Proposal Architecture", "Slide Visual Build", "Review & Publish",
    ]);
  });

  it("makes the exact slide text semantic input but prohibits rendering copy or logos", () => {
    const prompt = buildSlideVisualPrompt({
      slideText: "A fast, frictionless purchase experience",
      visualBrief: "A confident movement from choice to completion",
      visualDirection: { palette: "teal", lighting: "soft" },
    });
    expect(prompt).toContain("A fast, frictionless purchase experience");
    expect(prompt).toContain("Do not render text, logos");
    expect(prompt).toContain("STYLE DNA only");
    expect(prompt).toContain("Do not copy the Moodboard's subject");
  });

  it("detects Persian and English presentation copy direction", () => {
    expect(presentationTextDirection("ایده اصلی کمپین")).toBe("rtl");
    expect(presentationTextDirection("Campaign platform")).toBe("ltr");
    expect(presentationTextDirection("Active Dot — ایده اصلی")).toBe("ltr");
    expect(presentationTextDirection("Active Dot — ایده اصلی کمپین برای زندگی روزمره")).toBe("rtl");
  });

  it("creates public tokens that are opaque and stored as hashes", () => {
    const token = createPublicToken();
    expect(token).toMatch(/^[A-Za-z0-9_-]{40,}$/);
    expect(hashPublicToken(token)).not.toBe(token);
    expect(hashPublicToken(token)).toHaveLength(64);
  });
});
