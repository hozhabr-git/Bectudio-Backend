import { describe, expect, it } from "vitest";

import {
  classifyStrategyStaleReason,
  formatVisualStaleReason,
} from "@/features/campaign-studio/stale-reason-display";

describe("campaign stale reason display", () => {
  it.each([
    ["FOUNDATION_SNAPSHOT_STALE", "The Approved Strategy changed on Aug 14"],
    ["ART_DIRECTION_STALE", "Visual Language changed on Aug 14"],
    ["ART_DIRECTION_CHANGED", "Visual Language changed on Aug 14"],
    ["SELECTED_KEY_VISUAL_STALE", "A selected Key Visual changed on Aug 14"],
    [
      "SELECTED_KEY_VISUAL_SET_CHANGED",
      "The selected Key Visuals changed on Aug 14",
    ],
  ])("maps %s without exposing the stored value", (reason, expected) => {
    expect(
      formatVisualStaleReason(reason, "2026-08-14T07:00:00.000Z"),
    ).toBe(expected);
  });

  it("returns no display copy for an unmapped code or database sentence", () => {
    expect(formatVisualStaleReason("UNKNOWN_CODE", null)).toBeNull();
    expect(
      formatVisualStaleReason(
        "A selected Creative Direction dependency changed.",
        "2026-08-15T07:17:00.000Z",
      ),
    ).toBeNull();
  });

  it("distinguishes Section, Campaign Brain, rule, and unknown Strategy causes", () => {
    expect(
      classifyStrategyStaleReason(
        "A selected Creative Direction dependency changed.",
      ),
    ).toBe("SECTION");
    expect(
      classifyStrategyStaleReason(
        "The applicable Campaign Brain build changed.",
      ),
    ).toBe("CAMPAIGN_BRAIN");
    expect(
      classifyStrategyStaleReason(
        "The Creative Foundation rule dependency changed.",
      ),
    ).toBe("RULE");
    expect(classifyStrategyStaleReason("UNHANDLED")).toBe("UNKNOWN");
  });
});
