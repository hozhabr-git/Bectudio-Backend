import { describe, expect, it } from "vitest";

import {
  coerceVideoDurationSeconds,
  getVideoDurationOptions,
  coerceVideoModel,
  coerceVideoQuality,
  computeVideoCostCents,
  DEFAULT_VIDEO_MODEL,
  DEFAULT_VIDEO_QUALITY,
  getVideoQualityOptions,
} from "@/lib/openrouter/models";

describe("video model catalog", () => {
  it("defaults to Seedance 2.5 and also offers Seedance 2", () => {
    expect(DEFAULT_VIDEO_MODEL).toBe("bytedance/seedance-2.5");
    expect(coerceVideoModel("bytedance/seedance-2.0")).toBe("bytedance/seedance-2.0");
    expect(() => coerceVideoModel("not-a-model")).toThrow(/Unsupported video model/);
  });

  it("limits quality to 480, 720, and 1080 and falls back per model", () => {
    expect(
      getVideoQualityOptions("bytedance/seedance-2.5").map((option) => option.name),
    ).toEqual(["480", "720", "1080"]);
    expect(DEFAULT_VIDEO_QUALITY).toBe("480p");
    expect(coerceVideoQuality(undefined, "bytedance/seedance-2.5")).toBe("480p");
    expect(coerceVideoQuality("1080p", "bytedance/seedance-2.0")).toBe("1080p");
    expect(coerceVideoQuality("480p", "bytedance/seedance-2.0")).toBe("480p");
  });

  it("caps duration to the selected engine ceiling", () => {
    expect(coerceVideoDurationSeconds(undefined, "bytedance/seedance-2.5")).toBe(5);
    expect(coerceVideoDurationSeconds(60, "bytedance/seedance-2.5")).toBe(30);
    expect(coerceVideoDurationSeconds(60, "bytedance/seedance-2.0")).toBe(15);
    expect(getVideoDurationOptions("bytedance/seedance-2.5")).toEqual([
      5, 10, 15, 20, 25, 30,
    ]);
    expect(getVideoDurationOptions("bytedance/seedance-2.0")).toEqual([
      5, 10, 15,
    ]);
  });

  it("estimates video cost from quality and duration", () => {
    expect(
      computeVideoCostCents({
        model: "bytedance/seedance-2.5",
        quality: "480p",
        durationSeconds: 8,
      }),
    ).toBeCloseTo(82.4);
  });
});
