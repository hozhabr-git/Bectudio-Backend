import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const source = readFileSync(
  resolve(process.cwd(), "lib/openrouter/image.ts"),
  "utf8",
);

describe("image generation route", () => {
  it("does not fall back from Higgsfield to another image provider", () => {
    expect(source).toContain("generateHiggsfieldImage({");
    expect(source).not.toContain("generateOpenAIImage");
    expect(source).not.toContain("openrouter-with-openai-policy-fallback");
  });
});
