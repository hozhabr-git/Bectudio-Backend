import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const source = readFileSync(resolve(process.cwd(), "lib/openrouter/image.ts"), "utf8");

describe("image generation route", () => {
  it("sends Higgsfield models to Higgsfield and Seedream 5.5 to OpenRouter", () => {
    expect(source).toContain("generateHiggsfieldImage({");
    expect(source).toContain("generateOpenRouterImage({");
    expect(source).toContain("isOpenRouterImageModel(selectedModel)");
    expect(source).toContain("resolveImageModelForProvider(coerceImageModel(model))");
    expect(source).not.toContain("providerRoute");
    expect(source).not.toContain("generateOpenAIImage");
    expect(source).not.toContain("openrouter.ai/api/v1/images");
  });
});
