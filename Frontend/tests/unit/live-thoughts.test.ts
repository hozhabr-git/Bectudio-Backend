import { describe, expect, it } from "vitest";

import { liveThoughts } from "@/features/agents/runs/live-thoughts";

describe("live thoughts", () => {
  it("walks the copywriter skill lines for a new scenario", () => {
    const lines = liveThoughts({
      label: "Reading",
      prompt: "یه کپی رایتر بهم بده که سناریو جدید باشه",
      skillLines: ["Ask who the audience is before writing."],
    });

    expect(lines[0]).toBe("Reading the request.");
    expect(lines).toContain("Opening the copywriter skill.");
    expect(lines).toContain("This request asks for a new scenario.");
    expect(lines).toContain(
      "Reading skill line: Ask who the audience is before writing.",
    );
    expect(lines.at(-1)).toBe("Writing a new scenario from the skill.");
  });

  it("still names skill lines when the package has not loaded them", () => {
    const lines = liveThoughts({
      label: "Reading",
      prompt: "یه کپی رایتر بهم بده که سناریو جدید باشه",
    });

    expect(lines).toContain("Reading the first skill line.");
    expect(lines).toContain("Reading the next skill line.");
    expect(lines).toContain("Checking that line against the request.");
  });
});
