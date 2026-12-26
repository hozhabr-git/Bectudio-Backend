import { describe, expect, it } from "vitest";

import {
  buildHiggsfieldImageInput,
  fitHiggsfieldPrompt,
  HIGGSFIELD_PROMPT_MAX_CHARS,
  higgsfieldImageUsesImageUrls,
} from "@/lib/image/higgsfield";
import { stillsToImageInputReferences } from "@/features/brand-assets/generation";
import {
  characterSheetPrompt,
  ensurePromptMentions,
  parseHiggsfieldDataUrl,
} from "@/lib/video/prompt-tags";

describe("Higgsfield image element binding", () => {
  it("sends Marketing Studio character and pattern stills as image_urls and [ImageN]", () => {
    expect(higgsfieldImageUsesImageUrls("marketing-studio/image/flare")).toBe(
      true,
    );
    expect(
      buildHiggsfieldImageInput({
        model: "marketing-studio/image/flare",
        prompt: ensurePromptMentions("sofia and leo in a cafe", [
          "Sofia",
          "Leo",
        ]),
        references: [
          {
            id: "Sofia",
            url: "https://cdn.higgsfield.ai/files/sofia.png",
            role: "character",
          },
          {
            id: "Leo",
            url: "https://cdn.higgsfield.ai/files/leo.png",
            role: "character",
          },
        ],
      }),
    ).toEqual({
      prompt: "@Sofia [Image1] and @Leo [Image2] in a cafe",
      image_urls: [
        "https://cdn.higgsfield.ai/files/sofia.png",
        "https://cdn.higgsfield.ai/files/leo.png",
      ],
      enhance_prompt: false,
    });
  });

  it("sends Seedream references through the same Higgsfield image_urls path", () => {
    expect(higgsfieldImageUsesImageUrls("bytedance/seedream/v5/pro")).toBe(true);
    expect(
      buildHiggsfieldImageInput({
        model: "bytedance/seedream/v5/pro",
        prompt: ensurePromptMentions("memowell on a table", ["memowell-front"]),
        references: [
          {
            id: "memowell-front",
            url: "https://cdn.higgsfield.ai/files/memowell-front.png",
            role: "product",
          },
        ],
        format: { aspectRatio: "1:1", resolution: "2K" },
      }),
    ).toEqual({
      prompt: "memowell on a table @memowell-front [Image1]",
      image_urls: ["https://cdn.higgsfield.ai/files/memowell-front.png"],
      aspect_ratio: "1:1",
      resolution: "2k",
    });
  });

  it("omits image_urls when Soul 2 has no documented image reference field", () => {
    expect(
      buildHiggsfieldImageInput({
        model: "higgsfield-ai/soul/v2/standard",
        prompt: "@Sofia in a cafe",
        references: [
          {
            id: "Sofia",
            url: "https://cdn.higgsfield.ai/files/sofia.png",
            role: "character",
          },
        ],
      }),
    ).toEqual({ prompt: "@Sofia in a cafe" });
  });

  it("keeps the character tag beside the attached sheet", () => {
    expect(
      characterSheetPrompt("Leo in a cafe", [
        { id: "Leo", role: "character" },
        { id: "mark", role: "logo" },
      ]),
    ).toBe("Leo in a cafe\nCharacter sheets: @Leo.\nLogo: @mark.");
  });

  it("labels product-size files as size samples", () => {
    expect(
      characterSheetPrompt("Memowell poster", [
        { id: "memowell-front", role: "product" },
        { id: "shelf-scale", role: "reference", sample: "product-size" },
      ]),
    ).toBe(
      "Memowell poster\nProducts: @memowell-front.\nProduct size samples: @shelf-scale. These samples are the scale side. Before generating, editing, or making any new image, use only the size of the product in these samples. The hand is a size guide only.",
    );
  });

  it("reads a long character image without walking the file recursively", () => {
    const payload = "A".repeat(2_000_000);
    const parsed = parseHiggsfieldDataUrl(`data:image/png;base64,${payload}`);
    expect(parsed?.contentType).toBe("image/png");
    expect(parsed?.bytes.byteLength).toBeGreaterThan(1_000_000);
  });

  it("keeps still names on OpenAI/Higgsfield input references", () => {
    expect(
      stillsToImageInputReferences(
        [
          {
            id: "Sofia",
            role: "character",
            source: "data:image/png;base64,YQ==",
          },
        ],
        16,
      ),
    ).toEqual([
      {
        mimeType: "image/png",
        base64: "YQ==",
        id: "Sofia",
        role: "character",
      },
    ]);
  });

  it("fits oversized prompts under the Marketing Studio character limit", () => {
    const longPrompt = `Scene brief stays. ${"Lock line. ".repeat(600)}`;
    expect(longPrompt.length).toBeGreaterThan(HIGGSFIELD_PROMPT_MAX_CHARS);

    const fitted = fitHiggsfieldPrompt(longPrompt);
    expect(fitted.length).toBeLessThanOrEqual(HIGGSFIELD_PROMPT_MAX_CHARS);
    expect(fitted.startsWith("Scene brief stays.")).toBe(true);

    const input = buildHiggsfieldImageInput({
      model: "marketing-studio/image/flare",
      prompt: longPrompt,
      references: [
        {
          id: "strowell",
          url: "https://cdn.higgsfield.ai/files/strowell.png",
          role: "product",
        },
      ],
    });
    expect(String(input.prompt).length).toBeLessThanOrEqual(
      HIGGSFIELD_PROMPT_MAX_CHARS,
    );
  });
});
