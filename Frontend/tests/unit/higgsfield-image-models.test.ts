import { describe, expect, it } from "vitest";

import {
  configuredImageModel,
  readHiggsfieldImageModel,
  readImageGeneratorProvider,
  resolveImageModelForProvider,
} from "@/lib/image/config";
import { higgsfieldImageReferenceLimit } from "@/lib/image/higgsfield";
import {
  higgsfieldGptImageCliArgs,
  higgsfieldSeedreamCliArgs,
  latestSeedreamJobType,
} from "@/lib/image/higgsfield-cli";
import { higgsfieldImageUrl } from "@/lib/video/higgsfield";
import {
  DEFAULT_IMAGE_MODEL,
  DEFAULT_VIDEO_MODEL,
  IMAGE_MODELS,
  VIDEO_MODELS,
  coerceImageModel,
  higgsfieldImageEndpoint,
  isImageModelId,
} from "@/lib/openrouter/models";

describe("Higgsfield generator models", () => {
  it("lists Seedream first and GPT Image 2.6 after it", () => {
    expect(DEFAULT_IMAGE_MODEL).toBe("bytedance-seed/seedream-5-5");
    expect(DEFAULT_VIDEO_MODEL).toBe("bytedance/seedance-2.5");
    expect(IMAGE_MODELS.map((model) => model.name)).toEqual([
      "Seedream",
      "Seedream 5.5",
      "GPT Image 2.6",
    ]);
    expect(VIDEO_MODELS.map((model) => model.name)).toEqual([
      "Seedance 2.5",
      "Seedance 2",
    ]);
    expect(isImageModelId("gpt_image_2_6")).toBe(true);
    expect(isImageModelId("marketing-studio/image/flare")).toBe(false);
    expect(coerceImageModel("marketing-studio/image/flare")).toBe("gpt_image_2_6");
    expect(isImageModelId("bytedance/seedream/v5/pro")).toBe(true);
    expect(isImageModelId("bytedance-seed/seedream-5-5")).toBe(true);
    expect(isImageModelId("openai/gpt-image-2")).toBe(false);
    expect(higgsfieldImageEndpoint("bytedance/seedream/v5/pro")).toBe(
      "bytedance/seedream/v5/pro",
    );
  });

  it("reads the image provider and model from env", () => {
    const snapshot = {
      AI_MODEL_IMAGE: process.env.AI_MODEL_IMAGE,
      IMAGE_MODEL: process.env.IMAGE_MODEL,
      IMAGE_PROVIDER: process.env.IMAGE_PROVIDER,
    };
    try {
      delete process.env.AI_MODEL_IMAGE;
      delete process.env.IMAGE_MODEL;
      delete process.env.IMAGE_PROVIDER;
      expect(() => readImageGeneratorProvider()).toThrow(/IMAGE_PROVIDER/);
      expect(configuredImageModel()).toBe("bytedance-seed/seedream-5-5");

      process.env.IMAGE_PROVIDER = "higgsfield";
      process.env.AI_MODEL_IMAGE = "gpt_image_2_6";
      expect(readImageGeneratorProvider()).toBe("higgsfield");
      expect(configuredImageModel()).toBe("gpt_image_2_6");
      expect(resolveImageModelForProvider("bytedance/seedream/v5/pro")).toBe(
        "bytedance-seed/seedream-5-5",
      );
      expect(resolveImageModelForProvider("gpt_image_2_6")).toBe("gpt_image_2_6");
      expect(resolveImageModelForProvider("bytedance-seed/seedream-5-5")).toBe(
        "bytedance-seed/seedream-5-5",
      );
    } finally {
      if (snapshot.AI_MODEL_IMAGE === undefined) delete process.env.AI_MODEL_IMAGE;
      else process.env.AI_MODEL_IMAGE = snapshot.AI_MODEL_IMAGE;
      if (snapshot.IMAGE_MODEL === undefined) delete process.env.IMAGE_MODEL;
      else process.env.IMAGE_MODEL = snapshot.IMAGE_MODEL;
      if (snapshot.IMAGE_PROVIDER === undefined) delete process.env.IMAGE_PROVIDER;
      else process.env.IMAGE_PROVIDER = snapshot.IMAGE_PROVIDER;
    }
  });

  it("maps AI_MODEL_IMAGE aliases onto OpenRouter GPT Image and Higgsfield Seedream", () => {
    const snapshot = {
      AI_MODEL_IMAGE: process.env.AI_MODEL_IMAGE,
      IMAGE_MODEL: process.env.IMAGE_MODEL,
      IMAGE_PROVIDER: process.env.IMAGE_PROVIDER,
    };
    try {
      process.env.IMAGE_PROVIDER = "higgsfield";
      delete process.env.IMAGE_MODEL;
      process.env.AI_MODEL_IMAGE = "gpt_image_2_6";
      expect(() => readHiggsfieldImageModel()).toThrow(/bytedance\/seedream\/v5\/pro/);
      expect(configuredImageModel()).toBe("gpt_image_2_6");

      process.env.AI_MODEL_IMAGE = "gpt_image_2_5";
      expect(configuredImageModel()).toBe("gpt_image_2_6");

      process.env.AI_MODEL_IMAGE = "seedream";
      expect(readHiggsfieldImageModel()).toBe("bytedance/seedream/v5/pro");
      expect(configuredImageModel()).toBe("bytedance-seed/seedream-5-5");
    } finally {
      if (snapshot.AI_MODEL_IMAGE === undefined) delete process.env.AI_MODEL_IMAGE;
      else process.env.AI_MODEL_IMAGE = snapshot.AI_MODEL_IMAGE;
      if (snapshot.IMAGE_MODEL === undefined) delete process.env.IMAGE_MODEL;
      else process.env.IMAGE_MODEL = snapshot.IMAGE_MODEL;
      if (snapshot.IMAGE_PROVIDER === undefined) delete process.env.IMAGE_PROVIDER;
      else process.env.IMAGE_PROVIDER = snapshot.IMAGE_PROVIDER;
    }
  });

  it("keeps Higgsfield Seedream CLI helpers for catalog args while image gen remaps to OpenRouter", () => {
    expect(higgsfieldImageEndpoint("bytedance/seedream/v5/pro")).toBe(
      "bytedance/seedream/v5/pro",
    );
    expect(higgsfieldImageReferenceLimit("bytedance/seedream/v5/pro")).toBe(10);
    expect(
      latestSeedreamJobType([
        "seedream_v4_5",
        "seedream_v5_lite",
        "seedream_5_0_flash",
        "seedream_v5_pro",
      ]),
    ).toBe("seedream_v5_pro");
    expect(
      higgsfieldSeedreamCliArgs({
        prompt: "poster",
        resolution: "2k",
        aspectRatio: "9:16",
        referencePaths: ["/tmp/front.png"],
      }),
    ).toEqual([
      "generate",
      "create",
      "seedream_v5_pro",
      "--prompt",
      "poster",
      "--resolution",
      "2k",
      "--aspect-ratio",
      "9:16",
      "--json",
      "--wait",
      "--wait-timeout",
      "10m",
      "--image-references",
      "/tmp/front.png",
    ]);
    expect(
      higgsfieldGptImageCliArgs({
        prompt: "poster",
        resolution: "2k",
        aspectRatio: "9:16",
        quality: "high",
        referencePaths: ["/tmp/front.png"],
      }),
    ).toEqual([
      "generate",
      "create",
      "gpt_image_2_6",
      "--prompt",
      "poster",
      "--resolution",
      "2k",
      "--aspect-ratio",
      "9:16",
      "--quality",
      "high",
      "--json",
      "--wait",
      "--wait-timeout",
      "10m",
      "--image-references",
      "/tmp/front.png",
    ]);
  });

  it("reads a completed Higgsfield image URL", () => {
    expect(
      higgsfieldImageUrl({
        status: "completed",
        images: [{ url: "https://cdn.example.com/pack.png" }],
      }),
    ).toBe("https://cdn.example.com/pack.png");
  });
});
