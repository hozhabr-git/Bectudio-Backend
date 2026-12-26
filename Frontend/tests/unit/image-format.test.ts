import { describe, expect, it } from "vitest";

import { higgsfieldImageCanvas } from "@/lib/image/canvas";
import {
  applyImageCanvas,
  configuredImageAspectRatio,
  configuredImageQuality,
  configuredImageResolution,
  describeImageSize,
  imageFormatsForRequest,
  preferredImageAspectRatio,
  requestedImageFormat,
} from "@/features/agents/runs/image-format";
import { buildHiggsfieldImageInput } from "@/lib/image/higgsfield";

describe("requested image ratio and quality", () => {
  it("reads story, square, and widescreen answers", () => {
    expect(requestedImageFormat("story")).toMatchObject({
      aspectRatio: "9:16",
      resolution: "2K",
      quality: "high",
    });
    expect(requestedImageFormat("استوری")).toMatchObject({ aspectRatio: "9:16" });
    expect(requestedImageFormat("1:1")).toMatchObject({ aspectRatio: "1:1" });
    expect(requestedImageFormat("۱۶:۹")).toMatchObject({ aspectRatio: "16:9" });
    expect(requestedImageFormat("4:5")).toMatchObject({ aspectRatio: "4:5" });
    expect(preferredImageAspectRatio("Instagram story")).toBe("9:16");
    expect(preferredImageAspectRatio("instagram post")).toBe("4:5");
    expect(preferredImageAspectRatio("Instagram poster")).toBe("4:5");
    expect(preferredImageAspectRatio("پوستر اینستاگرام")).toBe("4:5");
    expect(preferredImageAspectRatio("پست اینستاگرام")).toBe("4:5");
    expect(preferredImageAspectRatio("Reel Cover")).toBe("9:16");
    expect(preferredImageAspectRatio("Square Post")).toBe("1:1");
    expect(preferredImageAspectRatio("Landscape Banner")).toBe("16:9");
    expect(preferredImageAspectRatio("بنر افقی")).toBe("16:9");
    expect(preferredImageAspectRatio("مربع")).toBe("1:1");
    expect(preferredImageAspectRatio("عمودی")).toBe("9:16");
    expect(preferredImageAspectRatio("افقی")).toBe("16:9");
    expect(preferredImageAspectRatio("یک پوستر بساز")).toBeNull();
  });

  it("keeps the ratio the user chose last when only one ratio was asked", () => {
    expect(
      requestedImageFormat("options: story, 1:1, 16:9\nstory").aspectRatio,
    ).toBe("9:16");
    expect(requestedImageFormat("یک پوستر بساز")).toEqual({});
  });

  it("builds one canvas per requested ratio instead of repeating the last one", () => {
    const prompt =
      "A blurred image with an aspect ratio of 9:16.\nPROMPT: A blurred square image.";

    expect(
      imageFormatsForRequest("one 9:16 and one 1:1", prompt, 1).map(
        (format) => format.aspectRatio,
      ),
    ).toEqual(["9:16", "1:1"]);
    expect(
      imageFormatsForRequest("9:16", prompt, 1).map((format) => format.aspectRatio),
    ).toEqual(["9:16"]);
    expect(applyImageCanvas(prompt, { aspectRatio: "9:16", resolution: "2K", quality: "high" }))
      .toContain("Canvas: 9:16 at 2K");
    expect(applyImageCanvas(prompt, { aspectRatio: "9:16", resolution: "2K", quality: "high" }))
      .not.toMatch(/\bsquare\b/i);
    expect(applyImageCanvas(prompt, { aspectRatio: "1:1", resolution: "2K", quality: "high" }))
      .toContain("Canvas: 1:1 at 2K");
    expect(
      imageFormatsForRequest(
        "یک پوستر",
        "A blurred square image with an aspect ratio of 9:16.",
        1,
        "16:9",
      ).map((format) => format.aspectRatio),
    ).toEqual(["16:9"]);
    // Older chat ratios must not spawn extra images on a later confirm.
    expect(
      imageFormatsForRequest(
        "story\ninstagram poster\nتایید",
        "Instagram poster, 4:5 vertical for doctors",
        1,
      ).map((format) => format.aspectRatio),
    ).toEqual(["4:5"]);
  });

  it("sends each model's own ratio, resolution, and quality fields", () => {
    const story = requestedImageFormat("story");

    expect(higgsfieldImageCanvas("gpt_image_2_6", story)).toEqual({
      aspect_ratio: "9:16",
      resolution: "2k",
      quality: "high",
    });
    expect(higgsfieldImageCanvas("marketing-studio/image/flare", story)).toEqual({
      aspect_ratio: "9:16",
      resolution: "2k",
      quality: "high",
    });
    expect(higgsfieldImageCanvas("marketing-studio/image/sunburst", story)).toEqual({
      aspect_ratio: "9:16",
      resolution: "2k",
      quality: "high",
    });
    expect(higgsfieldImageCanvas("bytedance/seedream/v5/pro", story)).toEqual({
      aspect_ratio: "9:16",
      resolution: "2k",
    });
    expect(higgsfieldImageCanvas("higgsfield-ai/soul/v2/standard", story)).toEqual({
      aspect_ratio: "9:16",
      resolution: "1080p",
    });
    expect(higgsfieldImageCanvas("xai/grok-imagine-image-2.0", story)).toEqual({
      aspect_ratio: "9:16",
      resolution: "2k",
      quality: "medium",
    });
    expect(higgsfieldImageCanvas("alibaba/qwen-image-3/text-to-image", story)).toEqual({
      aspect_ratio: "9:16",
      resolution: "2k",
    });
    expect(higgsfieldImageCanvas("recraft/v4.1/text-to-image", story)).toEqual({
      aspect_ratio: "9:16",
      resolution: "1k",
    });
    expect(higgsfieldImageCanvas("ideogram/v4.0", requestedImageFormat("1:1"))).toEqual({
      aspect_ratio: "1:1",
      resolution: "2k",
    });
    expect(
      higgsfieldImageCanvas("marketing-studio/image/flare", requestedImageFormat("16:9 4k")),
    ).toEqual({
      aspect_ratio: "16:9",
      resolution: "4k",
      quality: "high",
    });
  });

  it("puts the chosen canvas on the Higgsfield request for every model", () => {
    expect(
      buildHiggsfieldImageInput({
        model: "marketing-studio/image/flare",
        prompt: "a poster",
        format: requestedImageFormat("story"),
      }),
    ).toMatchObject({
      aspect_ratio: "9:16",
      resolution: "2k",
      quality: "high",
    });
    expect(
      buildHiggsfieldImageInput({
        model: "bytedance/seedream/v5/pro",
        prompt: "a poster",
        format: requestedImageFormat("1:1"),
      }),
    ).toMatchObject({
      prompt: "a poster",
      aspect_ratio: "1:1",
      resolution: "2k",
    });
  });

  it("labels the file by its real pixels", () => {
    expect(describeImageSize(1080, 1920)).toBe("1080×1920 · 9:16 · 2K");
    expect(describeImageSize(1920, 1080)).toBe("1920×1080 · 16:9 · 2K");
    expect(describeImageSize(2048, 2048)).toBe("2048×2048 · 1:1 · 2K");
  });

  it("reads ratio, resolution, and quality from the environment", () => {
    const snapshot = {
      IMAGE_ASPECT_RATIO: process.env.IMAGE_ASPECT_RATIO,
      IMAGE_RESOLUTION: process.env.IMAGE_RESOLUTION,
      IMAGE_QUALITY: process.env.IMAGE_QUALITY,
    };
    try {
      process.env.IMAGE_ASPECT_RATIO = "16:9";
      process.env.IMAGE_RESOLUTION = "4k";
      process.env.IMAGE_QUALITY = "max";
      expect(configuredImageAspectRatio()).toBe("16:9");
      expect(configuredImageResolution()).toBe("4K");
      expect(configuredImageQuality()).toBe("max");
      expect(
        imageFormatsForRequest("make a poster", "square poster", 1),
      ).toEqual([
        { aspectRatio: "1:1", resolution: "4K", quality: "max" },
      ]);

      process.env.IMAGE_ASPECT_RATIO = "poster";
      process.env.IMAGE_RESOLUTION = "8K";
      process.env.IMAGE_QUALITY = "ultra";
      expect(configuredImageAspectRatio()).toBe("16:9");
      expect(configuredImageResolution()).toBe("2K");
      expect(configuredImageQuality()).toBe("high");
    } finally {
      for (const [key, value] of Object.entries(snapshot)) {
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
      }
    }
  });
});
