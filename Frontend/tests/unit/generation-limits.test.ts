import { afterEach, describe, expect, it } from "vitest";

import {
  requestedImageCount,
  skillImageCount,
  skillVideoDurationSeconds,
} from "@/features/agents/runs/generation-limits";

const originalImageCount = process.env.SKILL_IMAGE_COUNT;
const originalVideoSeconds = process.env.SKILL_VIDEO_DURATION_SECONDS;

afterEach(() => {
  if (originalImageCount === undefined) delete process.env.SKILL_IMAGE_COUNT;
  else process.env.SKILL_IMAGE_COUNT = originalImageCount;
  if (originalVideoSeconds === undefined) {
    delete process.env.SKILL_VIDEO_DURATION_SECONDS;
  } else {
    process.env.SKILL_VIDEO_DURATION_SECONDS = originalVideoSeconds;
  }
});

describe("skill generation limits", () => {
  it("defaults the maximum to four images and video to five seconds", () => {
    delete process.env.SKILL_IMAGE_COUNT;
    delete process.env.SKILL_VIDEO_DURATION_SECONDS;

    expect(skillImageCount()).toBe(4);
    expect(skillVideoDurationSeconds()).toBe(5);
  });

  it("reads a positive count and duration from the environment", () => {
    process.env.SKILL_IMAGE_COUNT = "3";
    process.env.SKILL_VIDEO_DURATION_SECONDS = "8";

    expect(skillImageCount()).toBe(3);
    expect(skillVideoDurationSeconds()).toBe(8);
  });

  it("keeps the defaults when the environment value is not a positive integer", () => {
    process.env.SKILL_IMAGE_COUNT = "0";
    process.env.SKILL_VIDEO_DURATION_SECONDS = "nope";

    expect(skillImageCount()).toBe(4);
    expect(skillVideoDurationSeconds()).toBe(5);
  });

  it("generates one image by default and more only when the user asks", () => {
    process.env.SKILL_IMAGE_COUNT = "4";

    expect(requestedImageCount("یک پوستر بساز")).toBe(1);
    expect(requestedImageCount("تایید")).toBe(1);
    expect(requestedImageCount("memowell\nتایید")).toBe(1);
    expect(requestedImageCount("چند تا محصول")).toBe(1);
    expect(requestedImageCount("دو تا عکس بساز")).toBe(2);
    expect(requestedImageCount("چهار تصویر از محصول")).toBe(4);
    expect(requestedImageCount("شش تا عکس")).toBe(4);
    expect(requestedImageCount("چند تا عکس بساز")).toBe(4);
    expect(requestedImageCount("make two images")).toBe(2);
    // Older multi-image asks must not keep forcing extras on later turns.
    expect(requestedImageCount("چند تا عکس بساز\nهمین را دوباره بساز")).toBe(1);
  });
});
