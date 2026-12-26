import { describe, expect, it } from "vitest";

import { agentPath, studioPath } from "@/lib/routes";

describe("studio skill paths", () => {
  it("keeps agents under /agents and studio skills under /studio", () => {
    expect(agentPath("campaign")).toBe("/agents/campaign");
    expect(studioPath("campaign")).toBe("/studio/campaign");
    expect(studioPath("kondor-image-generator")).toBe(
      "/studio/kondor-image-generator",
    );
  });
});
