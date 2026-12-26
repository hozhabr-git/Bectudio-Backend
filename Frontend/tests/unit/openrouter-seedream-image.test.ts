import sharp from "sharp";
import { describe, expect, it } from "vitest";

import { openRouterSeedreamRequestBody } from "@/lib/image/openrouter";
import {
  fitSeedreamReferenceBytes,
  seedreamReferenceSize,
  SEEDREAM_REFERENCE_MAX_PIXELS,
} from "@/lib/image/reference-fit";
import {
  imageGeneratorLabel,
  isHiggsfieldImageModel,
  isOpenRouterImageModel,
} from "@/lib/openrouter/models";
import { imageModelChoices as pickerChoices, selectableImageModel } from "@/features/agents/runs/model-choices";

describe("OpenRouter Seedream image option", () => {
  it("appears in the image model picker beside the Higgsfield models", () => {
    expect(isOpenRouterImageModel("bytedance-seed/seedream-5-5")).toBe(true);
    expect(isHiggsfieldImageModel("bytedance-seed/seedream-5-5")).toBe(false);
    expect(imageGeneratorLabel("bytedance-seed/seedream-5-5")).toBe(
      "OpenRouter Seedream 5.5",
    );
    expect(pickerChoices().map((choice) => choice.label)).toEqual([
      "OpenRouter · Seedream 5.5",
      "OpenRouter · GPT Image 2.6",
    ]);
    expect(selectableImageModel("bytedance/seedream/v5/pro")).toBe(
      "bytedance-seed/seedream-5-5",
    );
  });

  it("asks OpenRouter for one png and up to ten reference images", () => {
    expect(
      openRouterSeedreamRequestBody({
        prompt: "campaign poster",
        aspectRatio: "9:16",
        resolution: "4K",
        inputReferences: [
          { mimeType: "image/png", base64: "abc" },
          { mimeType: "image/jpeg", base64: "  " },
        ],
      }),
    ).toEqual({
      model: "bytedance-seed/seedream-5-5",
      prompt: "campaign poster",
      response_format: "b64_json",
      output_format: "png",
      n: 1,
      aspect_ratio: "9:16",
      resolution: "2K",
      input_references: [
        {
          type: "image_url",
          image_url: { url: "data:image/png;base64,abc" },
        },
      ],
    });
  });

  it("shrinks a 6000x9000 reference under Seedream's pixel cap", async () => {
    const size = seedreamReferenceSize(6000, 9000);
    expect(size).not.toBeNull();
    expect(size!.width * size!.height).toBeLessThanOrEqual(
      SEEDREAM_REFERENCE_MAX_PIXELS,
    );
    expect(size!.width / size!.height).toBeCloseTo(6000 / 9000, 2);

    const source = await sharp({
      create: {
        width: 80,
        height: 120,
        channels: 3,
        background: { r: 20, g: 40, b: 60 },
      },
    })
      .png()
      .toBuffer();
    const fitted = await fitSeedreamReferenceBytes(source, 1_000);
    const metadata = await sharp(fitted.bytes).metadata();
    expect(fitted.resized).toBe(true);
    expect(fitted.contentType).toBe("image/jpeg");
    expect((metadata.width ?? 0) * (metadata.height ?? 0)).toBeLessThanOrEqual(
      1_000,
    );
  });
});
